// ==========================================
// 经济系统 - 管理餐厅财务、定价、声誉
// ==========================================

import type {
  FoodQuality,
  EconomyState,
  ReputationState,
  EmployeeStateData,
  RecipeDef,
} from '../types/index.ts';
import { FoodQuality as FoodQualityEnum, EventType } from '../types/index.ts';
import { EventBus } from '../core/EventBus.ts';
import { GameStore } from '../core/GameStore.ts';
import { RECIPES } from '../data/recipes.ts';
import { INGREDIENTS, calculateRecipeCost } from '../data/ingredients.ts';

// ==========================================
// 经济系统内部类型
// ==========================================

/** 每日财务记录 */
export interface DailyFinanceRecord {
  day: number;
  earnings: number;
  expenses: number;
  profit: number;
  customersServed: number;
  customersLost: number;
  avgSatisfaction: number;
}

/** 采购结果 */
export interface PurchaseResult {
  success: boolean;
  ingredientId: string;
  amount: number;
  totalCost: number;
  discountApplied: boolean;
  reason?: string;
}

/** 定价结果 */
export interface PricingResult {
  basePrice: number;
  ingredientCost: number;
  qualityFactor: number;
  reputationFactor: number;
  finalPrice: number;
}

/** 小费计算结果 */
export interface TipResult {
  baseTip: number;
  patienceBonus: number;
  qualityBonus: number;
  finalTip: number;
}

/** 满意度记录（用于声誉计算） */
export interface SatisfactionRecord {
  day: number;
  speed: number;        // 出餐速度满意度 (0-1)
  quality: number;      // 食物品质满意度 (0-1)
  service: number;      // 服务满意度 (0-1)
  environment: number;  // 环境满意度 (0-1)
  overall: number;      // 综合满意度 (0-1)
}

/** 星级对应的数值 */
export interface StarEffects {
  customerFlowMultiplier: number;
  priceMultiplier: number;
  tipMultiplier: number;
  reputationDecayRate: number;
}

// ==========================================
// 常量配置
// ==========================================

/** 利润倍率范围 */
const MIN_PROFIT_MULTIPLIER = 1.5;
const MAX_PROFIT_MULTIPLIER = 4.0;
const DEFAULT_PROFIT_MULTIPLIER = 2.0;

/** 品质因子范围 */
const QUALITY_FACTORS: Record<FoodQuality, number> = {
  [FoodQualityEnum.Raw]: 0.7,
  [FoodQualityEnum.Undercooked]: 0.85,
  [FoodQualityEnum.Perfect]: 1.3,
  [FoodQualityEnum.Overcooked]: 0.9,
  [FoodQualityEnum.Burnt]: 0.7,
};

/** 批量折扣阈值 */
const BULK_DISCOUNT_THRESHOLD = 10;
const BULK_DISCOUNT_RATE = 0.85; // 85折

/** 声誉满意度记录上限（最近30天） */
const MAX_SATISFACTION_RECORDS = 30;

/** 满意度权重 */
const SATISFACTION_WEIGHTS = {
  speed: 0.3,
  quality: 0.4,
  service: 0.2,
  environment: 0.1,
} as const;

/** 星级效果表 */
const STAR_EFFECTS: Record<number, StarEffects> = {
  1: {
    customerFlowMultiplier: 0.5,
    priceMultiplier: 0.8,
    tipMultiplier: 0.5,
    reputationDecayRate: 0.1,
  },
  2: {
    customerFlowMultiplier: 0.75,
    priceMultiplier: 0.9,
    tipMultiplier: 0.75,
    reputationDecayRate: 0.08,
  },
  3: {
    customerFlowMultiplier: 1.0,
    priceMultiplier: 1.0,
    tipMultiplier: 1.0,
    reputationDecayRate: 0.05,
  },
  4: {
    customerFlowMultiplier: 1.3,
    priceMultiplier: 1.1,
    tipMultiplier: 1.25,
    reputationDecayRate: 0.03,
  },
  5: {
    customerFlowMultiplier: 1.6,
    priceMultiplier: 1.2,
    tipMultiplier: 1.5,
    reputationDecayRate: 0.02,
  },
};

/** 星级阈值 */
const STAR_THRESHOLDS = [
  0.0,   // 0-0.2: 1星
  0.2,   // 0.2-0.4: 2星
  0.4,   // 0.4-0.6: 3星
  0.6,   // 0.6-0.8: 4星
  0.8,   // 0.8-1.0: 5星
];

// ==========================================
// 经济系统
// ==========================================

export class EconomySystem {
  private eventBus: EventBus;
  private gameStore: GameStore;

  /** 每日财务记录 */
  private dailyRecords: DailyFinanceRecord[] = [];

  /** 满意度记录 */
  private satisfactionRecords: SatisfactionRecord[] = [];

  /** 当前利润倍率 */
  private profitMultiplier: number = DEFAULT_PROFIT_MULTIPLIER;

  constructor(eventBus: EventBus, gameStore: GameStore) {
    this.eventBus = eventBus;
    this.gameStore = gameStore;
  }

  // ==========================================
  // 公共方法 - 金钱管理
  // ==========================================

  /**
   * 增加收入
   */
  addEarnings(amount: number, source?: string): void {
    if (amount <= 0) return;

    const economy = this.gameStore.getSection('economy');
    this.gameStore.updateEconomy({
      money: economy.money + amount,
      totalEarnings: economy.totalEarnings + amount,
      dailyEarnings: economy.dailyEarnings + amount,
      dailyProfit: economy.dailyProfit + amount,
    });
  }

  /**
   * 增加支出
   */
  addExpense(amount: number, category?: string): void {
    if (amount <= 0) return;

    const economy = this.gameStore.getSection('economy');
    this.gameStore.updateEconomy({
      money: economy.money - amount,
      totalExpenses: economy.totalExpenses + amount,
      dailyExpenses: economy.dailyExpenses + amount,
      dailyProfit: economy.dailyProfit - amount,
    });
  }

  /**
   * 获取当前金钱
   */
  getCurrentMoney(): number {
    return this.gameStore.getSection('economy').money;
  }

  /**
   * 检查是否有足够金钱
   */
  canAfford(amount: number): boolean {
    return this.gameStore.getSection('economy').money >= amount;
  }

  /**
   * 获取经济状态
   */
  getEconomyState(): Readonly<EconomyState> {
    return this.gameStore.getSection('economy');
  }

  // ==========================================
  // 公共方法 - 食材采购
  // ==========================================

  /**
   * 购买食材
   * @param ingredientId 食材ID
   * @param amount 购买数量
   * @returns 采购结果
   */
  purchaseIngredient(ingredientId: string, amount: number): PurchaseResult {
    const ingredientDef = INGREDIENTS[ingredientId];
    if (!ingredientDef) {
      return {
        success: false,
        ingredientId,
        amount,
        totalCost: 0,
        discountApplied: false,
        reason: 'ingredient_not_found',
      };
    }

    if (amount <= 0) {
      return {
        success: false,
        ingredientId,
        amount,
        totalCost: 0,
        discountApplied: false,
        reason: 'invalid_amount',
      };
    }

    // 计算成本（含批量折扣）
    const discountApplied = amount >= BULK_DISCOUNT_THRESHOLD;
    const unitCost = discountApplied
      ? ingredientDef.cost * BULK_DISCOUNT_RATE
      : ingredientDef.cost;
    const totalCost = unitCost * amount;

    // 检查是否有足够金钱
    if (!this.canAfford(totalCost)) {
      return {
        success: false,
        ingredientId,
        amount,
        totalCost,
        discountApplied: false,
        reason: 'insufficient_funds',
      };
    }

    // 扣除金钱
    this.addExpense(totalCost, 'ingredient_purchase');

    // 更新库存
    const currentCount = this.gameStore.getSection('inventory').items[ingredientId]?.count ?? 0;
    this.gameStore.updateInventory({
      [ingredientId]: {
        count: currentCount + amount,
        shelfLifeRemaining: ingredientDef.shelfLife,
      },
    });

    return {
      success: true,
      ingredientId,
      amount,
      totalCost,
      discountApplied,
    };
  }

  /**
   * 批量购买多种食材
   * @returns 每种食材的采购结果
   */
  purchaseIngredients(
    items: Array<{ ingredientId: string; amount: number }>
  ): PurchaseResult[] {
    return items.map(item => this.purchaseIngredient(item.ingredientId, item.amount));
  }

  /**
   * 获取食材单价（含折扣信息）
   */
  getIngredientPrice(ingredientId: string, amount: number = 1): {
    unitCost: number;
    totalCost: number;
    bulkDiscount: boolean;
  } {
    const ingredientDef = INGREDIENTS[ingredientId];
    if (!ingredientDef) {
      return { unitCost: 0, totalCost: 0, bulkDiscount: false };
    }

    const bulkDiscount = amount >= BULK_DISCOUNT_THRESHOLD;
    const unitCost = bulkDiscount
      ? ingredientDef.cost * BULK_DISCOUNT_RATE
      : ingredientDef.cost;

    return {
      unitCost,
      totalCost: unitCost * amount,
      bulkDiscount,
    };
  }

  // ==========================================
  // 公共方法 - 定价系统
  // ==========================================

  /**
   * 计算菜品价格
   * 公式: price = ingredientCost * profitMultiplier * qualityFactor * reputationFactor
   */
  calculatePrice(
    recipeId: string,
    quality: FoodQuality = FoodQualityEnum.Perfect
  ): PricingResult {
    const recipe = RECIPES[recipeId];
    if (!recipe) {
      return {
        basePrice: 0,
        ingredientCost: 0,
        qualityFactor: 1,
        reputationFactor: 1,
        finalPrice: 0,
      };
    }

    const ingredientCost = calculateRecipeCost(recipe.ingredients);
    const qualityFactor = QUALITY_FACTORS[quality] ?? 1.0;
    const reputationState = this.gameStore.getSection('reputation');
    const starEffects = STAR_EFFECTS[reputationState.stars] ?? STAR_EFFECTS[3];
    const reputationFactor = starEffects.priceMultiplier;

    const basePrice = ingredientCost * this.profitMultiplier;
    const finalPrice = Math.round(
      basePrice * qualityFactor * reputationFactor * 100
    ) / 100;

    return {
      basePrice,
      ingredientCost,
      qualityFactor,
      reputationFactor,
      finalPrice,
    };
  }

  /**
   * 设置利润倍率
   */
  setProfitMultiplier(multiplier: number): void {
    this.profitMultiplier = Math.max(
      MIN_PROFIT_MULTIPLIER,
      Math.min(MAX_PROFIT_MULTIPLIER, multiplier)
    );
  }

  /**
   * 获取当前利润倍率
   */
  getProfitMultiplier(): number {
    return this.profitMultiplier;
  }

  // ==========================================
  // 公共方法 - 小费计算
  // ==========================================

  /**
   * 计算小费
   * 基于剩余耐心比例和食物品质
   */
  calculateTip(
    mealPrice: number,
    remainingPatienceRatio: number,
    quality: FoodQuality
  ): TipResult {
    // 基础小费（餐费的10%）
    const baseTip = mealPrice * 0.1;

    // 耐心加成（剩余耐心越多，小费越高）
    const patienceBonus = baseTip * remainingPatienceRatio * 0.5;

    // 品质加成
    const qualityMultipliers: Record<FoodQuality, number> = {
      [FoodQualityEnum.Perfect]: 1.5,
      [FoodQualityEnum.Overcooked]: 0.4,
      [FoodQualityEnum.Undercooked]: 0.3,
      [FoodQualityEnum.Raw]: 0.0,
      [FoodQualityEnum.Burnt]: 0.0,
    };
    const qualityBonus = baseTip * (qualityMultipliers[quality] ?? 0);

    // 应用星级小费倍率
    const reputationState = this.gameStore.getSection('reputation');
    const starEffects = STAR_EFFECTS[reputationState.stars] ?? STAR_EFFECTS[3];

    const finalTip = Math.round(
      (baseTip + patienceBonus + qualityBonus) * starEffects.tipMultiplier * 100
    ) / 100;

    return {
      baseTip: Math.round(baseTip * 100) / 100,
      patienceBonus: Math.round(patienceBonus * 100) / 100,
      qualityBonus: Math.round(qualityBonus * 100) / 100,
      finalTip: Math.max(0, finalTip),
    };
  }

  // ==========================================
  // 公共方法 - 员工薪资
  // ==========================================

  /**
   * 支付所有员工薪资
   * @returns 总薪资支出
   */
  paySalaries(): number {
    const employees = this.gameStore.getSection('employees');
    let totalSalary = 0;

    for (const employee of employees) {
      totalSalary += employee.salary;
    }

    if (totalSalary > 0) {
      this.addExpense(totalSalary, 'salary');

      const economy = this.gameStore.getSection('economy');
      this.gameStore.updateEconomy({
        salaryCosts: economy.salaryCosts + totalSalary,
      });
    }

    return totalSalary;
  }

  /**
   * 支付单个员工薪资
   */
  payEmployeeSalary(employeeId: string): number {
    const employees = this.gameStore.getSection('employees');
    const employee = employees.find(e => e.id === employeeId);

    if (!employee) return 0;

    this.addExpense(employee.salary, 'salary');

    const economy = this.gameStore.getSection('economy');
    this.gameStore.updateEconomy({
      salaryCosts: economy.salaryCosts + employee.salary,
    });

    return employee.salary;
  }

  // ==========================================
  // 公共方法 - 声誉/星级系统
  // ==========================================

  /**
   * 记录顾客满意度
   */
  recordSatisfaction(record: SatisfactionRecord): void {
    this.satisfactionRecords.push(record);

    // 保持最近30条记录
    if (this.satisfactionRecords.length > MAX_SATISFACTION_RECORDS) {
      this.satisfactionRecords = this.satisfactionRecords.slice(-MAX_SATISFACTION_RECORDS);
    }

    // 同时更新 ReputationState 的 recentSatisfactions
    const reputation = this.gameStore.getSection('reputation');
    const updatedSatisfactions = [...reputation.recentSatisfactions, record.overall];
    if (updatedSatisfactions.length > MAX_SATISFACTION_RECORDS) {
      updatedSatisfactions.splice(0, updatedSatisfactions.length - MAX_SATISFACTION_RECORDS);
    }

    this.gameStore.updateReputation({
      recentSatisfactions: updatedSatisfactions,
      totalCustomersServed: reputation.totalCustomersServed + 1,
    });
  }

  /**
   * 计算加权平均满意度
   * 权重: 速度30%, 品质40%, 服务20%, 环境10%
   */
  calculateWeightedSatisfaction(): number {
    if (this.satisfactionRecords.length === 0) return 0.5; // 默认中等满意度

    let totalWeighted = 0;
    for (const record of this.satisfactionRecords) {
      totalWeighted +=
        record.speed * SATISFACTION_WEIGHTS.speed +
        record.quality * SATISFACTION_WEIGHTS.quality +
        record.service * SATISFACTION_WEIGHTS.service +
        record.environment * SATISFACTION_WEIGHTS.environment;
    }

    return totalWeighted / this.satisfactionRecords.length;
  }

  /**
   * 根据满意度计算星级
   */
  calculateStars(): number {
    const satisfaction = this.calculateWeightedSatisfaction();

    for (let i = STAR_THRESHOLDS.length - 1; i >= 0; i--) {
      if (satisfaction >= STAR_THRESHOLDS[i]) {
        return i + 1;
      }
    }

    return 1;
  }

  /**
   * 更新星级（每日调用）
   * @returns 星级变化 { oldStars, newStars, changed }
   */
  updateStars(): { oldStars: number; newStars: number; changed: boolean } {
    const oldStars = this.gameStore.getSection('reputation').stars;
    const newStars = this.calculateStars();

    if (newStars !== oldStars) {
      this.gameStore.updateReputation({ stars: newStars });

      this.eventBus.emit(EventType.Toast, {
        message: newStars > oldStars
          ? `餐厅升级到 ${newStars} 星！`
          : `餐厅降级到 ${newStars} 星...`,
        type: newStars > oldStars ? 'success' : 'warning',
      });
    }

    return {
      oldStars,
      newStars,
      changed: newStars !== oldStars,
    };
  }

  /**
   * 获取星级效果
   */
  getStarEffects(stars?: number): StarEffects {
    const actualStars = stars ?? this.gameStore.getSection('reputation').stars;
    return STAR_EFFECTS[actualStars] ?? STAR_EFFECTS[3];
  }

  /**
   * 获取当前星级
   */
  getCurrentStars(): number {
    return this.gameStore.getSection('reputation').stars;
  }

  /**
   * 获取声誉状态
   */
  getReputationState(): Readonly<ReputationState> {
    return this.gameStore.getSection('reputation');
  }

  // ==========================================
  // 公共方法 - 每日结算
  // ==========================================

  /**
   * 结束一天，进行日结算
   */
  endDay(): DailyFinanceRecord {
    const economy = this.gameStore.getSection('economy');
    const dayCycle = this.gameStore.getSection('dayCycle');

    // 支付薪资
    const salaryPaid = this.paySalaries();

    // 更新星级
    const starResult = this.updateStars();

    // 计算平均满意度
    const dayRecords = this.satisfactionRecords.filter(
      r => r.day === dayCycle.day
    );
    const avgSatisfaction = dayRecords.length > 0
      ? dayRecords.reduce((sum, r) => sum + r.overall, 0) / dayRecords.length
      : 0;

    // 创建每日记录
    const record: DailyFinanceRecord = {
      day: dayCycle.day,
      earnings: economy.dailyEarnings,
      expenses: economy.dailyExpenses,
      profit: economy.dailyProfit,
      customersServed: dayCycle.customersSatisfied,
      customersLost: dayCycle.customersLost,
      avgSatisfaction,
    };

    this.dailyRecords.push(record);

    // 重置每日计数器
    this.gameStore.updateEconomy({
      dailyEarnings: 0,
      dailyExpenses: 0,
      dailyProfit: 0,
      ingredientCosts: 0,
      salaryCosts: 0,
    });

    this.eventBus.emit(EventType.DayEnded, {
      day: dayCycle.day,
      record,
      starResult,
    });

    return record;
  }

  /**
   * 开始新的一天
   */
  startDay(): void {
    const dayCycle = this.gameStore.getSection('dayCycle');
    const newDay = dayCycle.day + 1;

    this.gameStore.updateDayCycle({
      day: newDay,
      customersToday: 0,
      customersSatisfied: 0,
      customersLost: 0,
    });

    this.eventBus.emit(EventType.DayStarted, { day: newDay });
  }

  /**
   * 获取每日财务记录
   */
  getDailyRecords(): ReadonlyArray<DailyFinanceRecord> {
    return this.dailyRecords;
  }

  /**
   * 获取最近N天的财务汇总
   */
  getRecentSummary(days: number = 7): {
    totalEarnings: number;
    totalExpenses: number;
    totalProfit: number;
    avgDailyProfit: number;
    avgSatisfaction: number;
  } {
    const recent = this.dailyRecords.slice(-days);

    if (recent.length === 0) {
      return {
        totalEarnings: 0,
        totalExpenses: 0,
        totalProfit: 0,
        avgDailyProfit: 0,
        avgSatisfaction: 0,
      };
    }

    const totalEarnings = recent.reduce((sum, r) => sum + r.earnings, 0);
    const totalExpenses = recent.reduce((sum, r) => sum + r.expenses, 0);
    const totalProfit = recent.reduce((sum, r) => sum + r.profit, 0);
    const avgSatisfaction = recent.reduce((sum, r) => sum + r.avgSatisfaction, 0) / recent.length;

    return {
      totalEarnings,
      totalExpenses,
      totalProfit,
      avgDailyProfit: totalProfit / recent.length,
      avgSatisfaction,
    };
  }

  // ==========================================
  // 公共方法 - 顾客付款处理
  // ==========================================

  /**
   * 处理顾客付款
   * 包含餐费、小费计算、满意度记录
   */
  processCustomerPayment(params: {
    recipeId: string;
    quality: FoodQuality;
    remainingPatienceRatio: number;
    speedSatisfaction: number;
    serviceSatisfaction: number;
    environmentSatisfaction: number;
    customerTypeMultiplier?: number;
  }): {
    mealPrice: number;
    tip: number;
    totalReceived: number;
    satisfaction: SatisfactionRecord;
  } {
    const {
      recipeId,
      quality,
      remainingPatienceRatio,
      speedSatisfaction,
      serviceSatisfaction,
      environmentSatisfaction,
      customerTypeMultiplier = 1.0,
    } = params;

    // 计算餐费
    const pricing = this.calculatePrice(recipeId, quality);
    const mealPrice = Math.round(pricing.finalPrice * customerTypeMultiplier * 100) / 100;

    // 计算小费
    const tipResult = this.calculateTip(mealPrice, remainingPatienceRatio, quality);

    // 总收入
    const totalReceived = mealPrice + tipResult.finalTip;

    // 增加收入
    this.addEarnings(totalReceived, 'customer_payment');

    // 品质满意度
    const qualitySatisfactionMap: Record<FoodQuality, number> = {
      [FoodQualityEnum.Perfect]: 1.0,
      [FoodQualityEnum.Overcooked]: 0.6,
      [FoodQualityEnum.Undercooked]: 0.5,
      [FoodQualityEnum.Raw]: 0.2,
      [FoodQualityEnum.Burnt]: 0.0,
    };
    const qualitySatisfaction = qualitySatisfactionMap[quality] ?? 0.5;

    // 综合满意度
    const overall =
      speedSatisfaction * SATISFACTION_WEIGHTS.speed +
      qualitySatisfaction * SATISFACTION_WEIGHTS.quality +
      serviceSatisfaction * SATISFACTION_WEIGHTS.service +
      environmentSatisfaction * SATISFACTION_WEIGHTS.environment;

    const dayCycle = this.gameStore.getSection('dayCycle');
    const satisfaction: SatisfactionRecord = {
      day: dayCycle.day,
      speed: speedSatisfaction,
      quality: qualitySatisfaction,
      service: serviceSatisfaction,
      environment: environmentSatisfaction,
      overall,
    };

    // 记录满意度
    this.recordSatisfaction(satisfaction);

    // 更新每日顾客统计
    this.gameStore.updateDayCycle({
      customersSatisfied: dayCycle.customersSatisfied + 1,
    });

    return {
      mealPrice,
      tip: tipResult.finalTip,
      totalReceived,
      satisfaction,
    };
  }

  // ==========================================
  // 公共方法 - 重置
  // ==========================================

  /**
   * 重置系统状态
   */
  reset(): void {
    this.dailyRecords = [];
    this.satisfactionRecords = [];
    this.profitMultiplier = DEFAULT_PROFIT_MULTIPLIER;
  }
}
