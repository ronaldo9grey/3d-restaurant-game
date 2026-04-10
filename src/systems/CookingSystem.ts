// ==========================================
// 烹饪系统 - 管理厨房烹饪流程
// ==========================================

import type { RecipeDef, FoodQuality, StationType, KitchenStationState } from '../types/index.ts';
import { FoodQuality as FoodQualityEnum, StationType as StationTypeEnum, EventType } from '../types/index.ts';
import { EventBus } from '../core/EventBus.ts';
import { GameStore } from '../core/GameStore.ts';
import { RECIPES } from '../data/recipes.ts';
import { INGREDIENTS, calculateRecipeCost } from '../data/ingredients.ts';

// ==========================================
// 烹饪系统内部类型
// ==========================================

/** 烹饪阶段 */
export enum CookingPhase {
  Preparation = 'preparation',   // 准备阶段（切配板）
  Cooking = 'cooking',           // 烹饪阶段（灶台/烤箱/炸锅/蒸锅）
  Plating = 'plating',           // 摆盘阶段
}

/** 烹饪任务状态 */
export enum CookingTaskStatus {
  Pending = 'pending',           // 等待开始
  Preparing = 'preparing',       // 准备中
  Cooking = 'cooking',           // 烹饪中
  ReadyToPlate = 'readyToPlate', // 等待摆盘
  Plating = 'plating',           // 摆盘中
  Completed = 'completed',       // 已完成
  Failed = 'failed',             // 失败（烧焦等）
  Cancelled = 'cancelled',       // 已取消
}

/** 烹饪任务 */
export interface CookingTask {
  id: string;
  recipeId: string;
  recipe: RecipeDef;
  phase: CookingPhase;
  status: CookingTaskStatus;
  stationId: string | null;
  progress: number;              // 当前阶段进度（秒）
  totalPrepTime: number;         // 准备阶段总时间
  totalCookTime: number;         // 烹饪阶段总时间
  totalPlateTime: number;        // 摆盘阶段总时间
  quality: FoodQuality;
  assignedEmployeeId: string | null;
  orderId: string | null;        // 关联的顾客订单
  startedAt: number;             // 开始时间戳
  qualityDetermined: boolean;    // 品质是否已确定
}

/** 保温站存储的菜品 */
export interface HoldingStationItem {
  taskId: string;
  recipeId: string;
  quality: FoodQuality;
  placedAt: number;              // 放入保温站的时间戳
  decayTimer: number;            // 衰减计时器（秒）
  maxHoldTime: number;           // 最大保温时间（秒）
  isSpoiled: boolean;            // 是否已变质
}

/** 品质对应的数值 */
export interface QualityStats {
  satisfactionMultiplier: number;
  priceMultiplier: number;
  tipMultiplier: number;
}

// ==========================================
// 常量配置
// ==========================================

/** 基础准备时间（秒），根据菜谱复杂度计算 */
const BASE_PREP_TIME = 2;

/** 摆盘时间（秒） */
const PLATE_TIME = 1.5;

/** 保温站最大容量 */
const HOLDING_STATION_MAX_CAPACITY = 6;

/** 保温站基础衰减时间（秒） */
const BASE_HOLD_TIME = 60;

/** 品质统计表 */
const QUALITY_STATS: Record<FoodQuality, QualityStats> = {
  [FoodQualityEnum.Raw]: {
    satisfactionMultiplier: 0.1,
    priceMultiplier: 0.3,
    tipMultiplier: 0.0,
  },
  [FoodQualityEnum.Undercooked]: {
    satisfactionMultiplier: 0.5,
    priceMultiplier: 0.7,
    tipMultiplier: 0.3,
  },
  [FoodQualityEnum.Perfect]: {
    satisfactionMultiplier: 1.0,
    priceMultiplier: 1.3,
    tipMultiplier: 1.5,
  },
  [FoodQualityEnum.Overcooked]: {
    satisfactionMultiplier: 0.6,
    priceMultiplier: 0.8,
    tipMultiplier: 0.4,
  },
  [FoodQualityEnum.Burnt]: {
    satisfactionMultiplier: 0.0,
    priceMultiplier: 0.0,
    tipMultiplier: 0.0,
  },
};

// ==========================================
// 烹饪系统
// ==========================================

export class CookingSystem {
  private eventBus: EventBus;
  private gameStore: GameStore;

  /** 当前活跃的烹饪任务 */
  private activeTasks: Map<string, CookingTask> = new Map();

  /** 保温站存储 */
  private holdingStation: HoldingStationItem[] = [];

  /** 任务ID计数器 */
  private taskIdCounter = 0;

  constructor(eventBus: EventBus, gameStore: GameStore) {
    this.eventBus = eventBus;
    this.gameStore = gameStore;
  }

  // ==========================================
  // 公共方法 - 烹饪流程
  // ==========================================

  /**
   * 开始一个新的烹饪任务
   * @returns 烹饪任务ID，如果失败返回null
   */
  startCooking(
    recipeId: string,
    stationId: string,
    options?: {
      employeeId?: string;
      orderId?: string;
    }
  ): string | null {
    const recipe = RECIPES[recipeId];
    if (!recipe) {
      this.eventBus.emit(EventType.CookingFailed, {
        reason: 'recipe_not_found',
        recipeId,
      });
      return null;
    }

    // 检查库存是否有足够食材
    if (!this.checkIngredients(recipe)) {
      this.eventBus.emit(EventType.CookingFailed, {
        reason: 'insufficient_ingredients',
        recipeId,
      });
      return null;
    }

    // 检查工位是否可用
    const station = this.getStation(stationId);
    if (!station || station.isOccupied) {
      this.eventBus.emit(EventType.CookingFailed, {
        reason: 'station_unavailable',
        stationId,
        recipeId,
      });
      return null;
    }

    // 扣除食材
    this.deductIngredients(recipe);

    // 计算各阶段时间
    const prepTime = BASE_PREP_TIME * recipe.complexity;
    const cookTime = recipe.cookTime;

    // 创建烹饪任务
    const taskId = `cook_${++this.taskIdCounter}`;
    const task: CookingTask = {
      id: taskId,
      recipeId,
      recipe,
      phase: CookingPhase.Preparation,
      status: CookingTaskStatus.Preparing,
      stationId,
      progress: 0,
      totalPrepTime: prepTime,
      totalCookTime: cookTime,
      totalPlateTime: PLATE_TIME,
      quality: FoodQualityEnum.Raw,
      assignedEmployeeId: options?.employeeId ?? null,
      orderId: options?.orderId ?? null,
      startedAt: performance.now(),
      qualityDetermined: false,
    };

    this.activeTasks.set(taskId, task);

    // 更新工位状态
    this.gameStore.updateKitchenStation(stationId, {
      isOccupied: true,
      currentDish: recipeId,
      cookProgress: 0,
      assignedEmployeeId: options?.employeeId ?? null,
    });

    this.eventBus.emit(EventType.CookingStarted, {
      taskId,
      recipeId,
      stationId,
      orderId: options?.orderId,
    });

    return taskId;
  }

  /**
   * 更新所有活跃的烹饪任务（每帧调用）
   * @param deltaTime 帧间隔时间（秒）
   */
  update(deltaTime: number): void {
    for (const [taskId, task] of this.activeTasks) {
      if (task.status === CookingTaskStatus.Failed || task.status === CookingTaskStatus.Cancelled) {
        continue;
      }

      this.updateTask(task, deltaTime);

      // 发布进度事件
      const totalProgress = this.getTaskTotalProgress(task);
      this.eventBus.emit(EventType.CookingProgress, {
        taskId,
        recipeId: task.recipeId,
        phase: task.phase,
        status: task.status,
        progress: totalProgress,
        quality: task.quality,
      });
    }

    // 更新保温站衰减
    this.updateHoldingStation(deltaTime);

    // 清理已完成的任务
    this.cleanupCompletedTasks();
  }

  /**
   * 手动完成当前阶段（提前进入下一阶段）
   */
  advancePhase(taskId: string): boolean {
    const task = this.activeTasks.get(taskId);
    if (!task) return false;

    switch (task.phase) {
      case CookingPhase.Preparation:
        // 提前完成准备阶段，进入烹饪阶段
        task.progress = task.totalPrepTime;
        task.phase = CookingPhase.Cooking;
        task.status = CookingTaskStatus.Cooking;
        task.progress = 0;
        break;

      case CookingPhase.Cooking:
        // 提前完成烹饪阶段，进入摆盘阶段
        // 品质根据当前进度确定
        task.quality = this.determineQuality(task.progress, task.recipe);
        task.qualityDetermined = true;
        task.phase = CookingPhase.Plating;
        task.status = CookingTaskStatus.Plating;
        task.progress = 0;
        break;

      case CookingPhase.Plating:
        // 提前完成摆盘
        task.progress = task.totalPlateTime;
        task.status = CookingTaskStatus.Completed;
        this.onTaskCompleted(task);
        break;

      default:
        return false;
    }

    return true;
  }

  /**
   * 取消烹饪任务
   */
  cancelCooking(taskId: string): boolean {
    const task = this.activeTasks.get(taskId);
    if (!task) return false;

    task.status = CookingTaskStatus.Cancelled;

    // 释放工位
    if (task.stationId) {
      this.gameStore.updateKitchenStation(task.stationId, {
        isOccupied: false,
        currentDish: null,
        cookProgress: 0,
        assignedEmployeeId: null,
      });
    }

    this.eventBus.emit(EventType.CookingFailed, {
      taskId,
      recipeId: task.recipeId,
      reason: 'cancelled',
    });

    return true;
  }

  /**
   * 将完成的菜品放入保温站
   */
  moveToHoldingStation(taskId: string): boolean {
    const task = this.activeTasks.get(taskId);
    if (!task || task.status !== CookingTaskStatus.Completed) return false;

    // 检查保温站容量
    if (this.holdingStation.length >= HOLDING_STATION_MAX_CAPACITY) {
      return false;
    }

    const item: HoldingStationItem = {
      taskId: task.id,
      recipeId: task.recipeId,
      quality: task.quality,
      placedAt: performance.now(),
      decayTimer: 0,
      maxHoldTime: BASE_HOLD_TIME + (task.recipe.complexity * 10),
      isSpoiled: false,
    };

    this.holdingStation.push(item);

    // 释放工位
    if (task.stationId) {
      this.gameStore.updateKitchenStation(task.stationId, {
        isOccupied: false,
        currentDish: null,
        cookProgress: 0,
        assignedEmployeeId: null,
      });
    }

    // 从活跃任务中移除
    this.activeTasks.delete(taskId);

    return true;
  }

  /**
   * 从保温站取出菜品
   * @returns 取出的菜品，如果保温站为空返回null
   */
  retrieveFromHoldingStation(taskId: string): HoldingStationItem | null {
    const index = this.holdingStation.findIndex(item => item.taskId === taskId);
    if (index === -1) return null;

    const item = this.holdingStation[index];
    this.holdingStation.splice(index, 1);
    return item;
  }

  /**
   * 从保温站取出指定菜谱的最新菜品
   */
  retrieveByRecipe(recipeId: string): HoldingStationItem | null {
    // 找到品质最好的且未变质的菜品
    const candidates = this.holdingStation
      .filter(item => item.recipeId === recipeId && !item.isSpoiled)
      .sort((a, b) => this.qualityToRank(b.quality) - this.qualityToRank(a.quality));

    if (candidates.length === 0) return null;

    const item = candidates[0];
    const index = this.holdingStation.indexOf(item);
    this.holdingStation.splice(index, 1);
    return item;
  }

  // ==========================================
  // 公共方法 - 查询
  // ==========================================

  /**
   * 获取指定烹饪任务
   */
  getTask(taskId: string): CookingTask | undefined {
    return this.activeTasks.get(taskId);
  }

  /**
   * 获取所有活跃的烹饪任务
   */
  getActiveTasks(): CookingTask[] {
    return Array.from(this.activeTasks.values());
  }

  /**
   * 获取保温站所有菜品
   */
  getHoldingStationItems(): ReadonlyArray<HoldingStationItem> {
    return this.holdingStation;
  }

  /**
   * 获取保温站剩余容量
   */
  getHoldingStationCapacity(): { used: number; max: number } {
    return {
      used: this.holdingStation.length,
      max: HOLDING_STATION_MAX_CAPACITY,
    };
  }

  /**
   * 获取品质统计信息
   */
  static getQualityStats(quality: FoodQuality): QualityStats {
    return { ...QUALITY_STATS[quality] };
  }

  /**
   * 检查是否有足够食材制作指定菜谱
   */
  checkIngredients(recipe: RecipeDef): boolean {
    const inventory = this.gameStore.getSection('inventory');
    for (const ingredient of recipe.ingredients) {
      const item = inventory.items[ingredient.ingredientId];
      if (!item || item.count < ingredient.amount) {
        return false;
      }
    }
    return true;
  }

  /**
   * 检查指定菜谱是否可以开始烹饪（食材+工位）
   */
  canStartCooking(recipeId: string, stationId: string): boolean {
    const recipe = RECIPES[recipeId];
    if (!recipe) return false;

    const station = this.getStation(stationId);
    if (!station || station.isOccupied) return false;

    return this.checkIngredients(recipe);
  }

  // ==========================================
  // 内部方法 - 任务更新
  // ==========================================

  /**
   * 更新单个烹饪任务
   */
  private updateTask(task: CookingTask, deltaTime: number): void {
    switch (task.phase) {
      case CookingPhase.Preparation:
        this.updatePreparation(task, deltaTime);
        break;
      case CookingPhase.Cooking:
        this.updateCooking(task, deltaTime);
        break;
      case CookingPhase.Plating:
        this.updatePlating(task, deltaTime);
        break;
    }
  }

  /**
   * 更新准备阶段
   */
  private updatePreparation(task: CookingTask, deltaTime: number): void {
    task.progress += deltaTime;

    if (task.progress >= task.totalPrepTime) {
      // 准备完成，进入烹饪阶段
      task.phase = CookingPhase.Cooking;
      task.status = CookingTaskStatus.Cooking;
      task.progress = 0;
    }
  }

  /**
   * 更新烹饪阶段
   */
  private updateCooking(task: CookingTask, deltaTime: number): void {
    task.progress += deltaTime;

    // 更新工位进度
    if (task.stationId) {
      const cookProgress = task.progress / task.totalCookTime;
      this.gameStore.updateKitchenStation(task.stationId, {
        cookProgress: Math.min(cookProgress, 1),
      });
    }

    // 检查是否烧焦
    if (task.progress >= task.recipe.burnTime) {
      task.quality = FoodQualityEnum.Burnt;
      task.qualityDetermined = true;
      task.status = CookingTaskStatus.Failed;
      this.onTaskFailed(task, 'burnt');
      return;
    }

    // 检查是否烹饪完成（超过cookTime即完成，进入摆盘）
    if (task.progress >= task.recipe.cookTime) {
      // 确定品质
      task.quality = this.determineQuality(task.progress, task.recipe);
      task.qualityDetermined = true;
      task.phase = CookingPhase.Plating;
      task.status = CookingTaskStatus.Plating;
      task.progress = 0;
    }
  }

  /**
   * 更新摆盘阶段
   */
  private updatePlating(task: CookingTask, deltaTime: number): void {
    task.progress += deltaTime;

    if (task.progress >= task.totalPlateTime) {
      task.status = CookingTaskStatus.Completed;
      this.onTaskCompleted(task);
    }
  }

  /**
   * 根据烹饪时间确定食物品质
   */
  private determineQuality(cookTime: number, recipe: RecipeDef): FoodQuality {
    const [perfectMin, perfectMax] = recipe.perfectWindow;

    if (cookTime < perfectMin * 0.5) {
      return FoodQualityEnum.Raw;
    }

    if (cookTime < perfectMin) {
      return FoodQualityEnum.Undercooked;
    }

    if (cookTime >= perfectMin && cookTime <= perfectMax) {
      return FoodQualityEnum.Perfect;
    }

    if (cookTime > perfectMax && cookTime < recipe.burnTime) {
      return FoodQualityEnum.Overcooked;
    }

    return FoodQualityEnum.Burnt;
  }

  /**
   * 烹饪任务完成回调
   */
  private onTaskCompleted(task: CookingTask): void {
    this.eventBus.emit(EventType.CookingCompleted, {
      taskId: task.id,
      recipeId: task.recipeId,
      quality: task.quality,
      orderId: task.orderId,
      status: 'completed',
    });
  }

  /**
   * 烹饪任务失败回调
   */
  private onTaskFailed(task: CookingTask, reason: string): void {
    // 释放工位
    if (task.stationId) {
      this.gameStore.updateKitchenStation(task.stationId, {
        isOccupied: false,
        currentDish: null,
        cookProgress: 0,
        assignedEmployeeId: null,
      });
    }

    this.eventBus.emit(EventType.CookingFailed, {
      taskId: task.id,
      recipeId: task.recipeId,
      reason,
      quality: task.quality,
    });
  }

  // ==========================================
  // 内部方法 - 保温站管理
  // ==========================================

  /**
   * 更新保温站衰减
   */
  private updateHoldingStation(deltaTime: number): void {
    for (const item of this.holdingStation) {
      if (item.isSpoiled) continue;

      item.decayTimer += deltaTime;

      // 超过保温时间，品质降级
      const decayRatio = item.decayTimer / item.maxHoldTime;

      if (decayRatio >= 1.0) {
        item.isSpoiled = true;
        item.quality = FoodQualityEnum.Burnt;
      } else if (decayRatio >= 0.7) {
        item.quality = FoodQualityEnum.Overcooked;
      } else if (decayRatio >= 0.4) {
        item.quality = FoodQualityEnum.Undercooked;
      }
      // decayRatio < 0.4 时保持原品质
    }
  }

  /**
   * 清理已完成的任务
   */
  private cleanupCompletedTasks(): void {
    const toRemove: string[] = [];

    for (const [taskId, task] of this.activeTasks) {
      if (
        task.status === CookingTaskStatus.Completed ||
        task.status === CookingTaskStatus.Failed ||
        task.status === CookingTaskStatus.Cancelled
      ) {
        toRemove.push(taskId);
      }
    }

    for (const taskId of toRemove) {
      this.activeTasks.delete(taskId);
    }
  }

  // ==========================================
  // 内部方法 - 辅助
  // ==========================================

  /**
   * 扣除食材库存
   */
  private deductIngredients(recipe: RecipeDef): void {
    const updates: Record<string, { count: number }> = {};

    for (const ingredient of recipe.ingredients) {
      const currentCount = this.gameStore.getSection('inventory').items[ingredient.ingredientId]?.count ?? 0;
      updates[ingredient.ingredientId] = {
        count: currentCount - ingredient.amount,
      };
    }

    this.gameStore.updateInventory(updates);

    // 记录食材成本到经济系统
    const ingredientCost = calculateRecipeCost(recipe.ingredients);
    const currentCosts = this.gameStore.getSection('economy').ingredientCosts;
    this.gameStore.updateEconomy({
      ingredientCosts: currentCosts + ingredientCost,
    });
  }

  /**
   * 获取工位状态
   */
  private getStation(stationId: string): KitchenStationState | undefined {
    return this.gameStore.getSection('kitchenStations').find(s => s.id === stationId);
  }

  /**
   * 获取任务总进度（0-1）
   */
  private getTaskTotalProgress(task: CookingTask): number {
    const prepWeight = 0.2;
    const cookWeight = 0.7;
    const plateWeight = 0.1;

    let progress = 0;

    switch (task.phase) {
      case CookingPhase.Preparation:
        progress = (task.progress / task.totalPrepTime) * prepWeight;
        break;
      case CookingPhase.Cooking:
        progress = prepWeight + (task.progress / task.totalCookTime) * cookWeight;
        break;
      case CookingPhase.Plating:
        progress = prepWeight + cookWeight + (task.progress / task.totalPlateTime) * plateWeight;
        break;
    }

    return Math.min(progress, 1);
  }

  /**
   * 品质转排名（用于排序）
   */
  private qualityToRank(quality: FoodQuality): number {
    const rankMap: Record<FoodQuality, number> = {
      [FoodQualityEnum.Perfect]: 5,
      [FoodQualityEnum.Overcooked]: 4,
      [FoodQualityEnum.Undercooked]: 3,
      [FoodQualityEnum.Raw]: 2,
      [FoodQualityEnum.Burnt]: 1,
    };
    return rankMap[quality] ?? 0;
  }

  /**
   * 重置系统状态
   */
  reset(): void {
    this.activeTasks.clear();
    this.holdingStation = [];
    this.taskIdCounter = 0;
  }
}
