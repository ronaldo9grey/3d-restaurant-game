// ==========================================
// 升级系统 - 购买与应用升级效果
// ==========================================

import { UpgradeCategory, EventType } from '../types/index.ts';
import type { UpgradeDef, UpgradeState } from '../types/index.ts';
import type { EventBus } from '../core/EventBus.ts';
import type { GameStore } from '../core/GameStore.ts';
import { UPGRADES, getAvailableUpgrades } from '../data/upgrades.ts';
import { RECIPES } from '../data/recipes.ts';

/** 升级效果应用记录 */
export interface AppliedEffects {
  cuttingSpeedBonus: number;
  cookingSpeedBonus: number;
  ovenSpeedBonus: number;
  stoveSlots: number;
  holdingSlots: number;
  patienceRecovery: number;
  tipBonus: number;
  extraTables: number;
}

export class UpgradeSystem {
  private eventBus: EventBus;
  private store: GameStore;

  constructor(eventBus: EventBus, store: GameStore) {
    this.eventBus = eventBus;
    this.store = store;
  }

  // ==========================================
  // 查询接口
  // ==========================================

  /**
   * 获取所有升级定义
   */
  getAllUpgrades(): ReadonlyArray<UpgradeDef> {
    return Object.values(UPGRADES);
  }

  /**
   * 获取指定升级定义
   */
  getUpgradeDef(upgradeId: string): UpgradeDef | undefined {
    return UPGRADES[upgradeId];
  }

  /**
   * 获取当前可购买的升级列表
   */
  getAvailableUpgrades(): UpgradeDef[] {
    const state = this.store.getState();
    return getAvailableUpgrades(
      state.dayCycle.day,
      state.upgrades.purchased,
      state.economy.money,
    );
  }

  /**
   * 获取已购买的升级列表
   */
  getPurchasedUpgrades(): Array<{ id: string; level: number; def: UpgradeDef }> {
    const state = this.store.getState();
    const result: Array<{ id: string; level: number; def: UpgradeDef }> = [];

    for (const [id, level] of Object.entries(state.upgrades.purchased)) {
      const def = UPGRADES[id];
      if (def) {
        result.push({ id, level, def });
      }
    }

    return result;
  }

  /**
   * 检查升级是否已购买
   */
  isPurchased(upgradeId: string): boolean {
    const state = this.store.getState();
    return (state.upgrades.purchased[upgradeId] ?? 0) > 0;
  }

  /**
   * 获取升级当前等级
   */
  getUpgradeLevel(upgradeId: string): number {
    const state = this.store.getState();
    return state.upgrades.purchased[upgradeId] ?? 0;
  }

  // ==========================================
  // 购买逻辑
  // ==========================================

  /**
   * 购买升级
   */
  purchaseUpgrade(upgradeId: string): boolean {
    const def = UPGRADES[upgradeId];
    if (!def) {
      this.eventBus.emit(EventType.Toast, {
        message: '未找到该升级项目',
        type: 'error',
      });
      return false;
    }

    const state = this.store.getState();

    // 检查是否已购买
    if (state.upgrades.purchased[upgradeId]) {
      this.eventBus.emit(EventType.Toast, {
        message: '该升级已购买',
        type: 'warning',
      });
      return false;
    }

    // 检查前置条件
    if (def.prerequisite && !state.upgrades.purchased[def.prerequisite]) {
      this.eventBus.emit(EventType.Toast, {
        message: `需要先购买前置升级: ${UPGRADES[def.prerequisite]?.name ?? def.prerequisite}`,
        type: 'error',
      });
      return false;
    }

    // 检查天数解锁
    if (def.unlockDay && def.unlockDay > state.dayCycle.day) {
      this.eventBus.emit(EventType.Toast, {
        message: `该升级将在第 ${def.unlockDay} 天解锁`,
        type: 'warning',
      });
      return false;
    }

    // 检查金钱
    if (state.economy.money < def.cost) {
      this.eventBus.emit(EventType.Toast, {
        message: '资金不足',
        type: 'error',
      });
      return false;
    }

    // 扣除金钱
    this.store.updateEconomy({
      money: state.economy.money - def.cost,
      dailyExpenses: state.economy.dailyExpenses + def.cost,
      totalExpenses: state.economy.totalExpenses + def.cost,
    });

    // 记录购买
    const newPurchased: Record<string, number> = {
      ...state.upgrades.purchased,
      [upgradeId]: def.level,
    };
    this.store.updateUpgrades({ purchased: newPurchased });

    // 应用升级效果
    this.applyUpgradeEffects(def);

    // 触发事件
    this.eventBus.emit(EventType.UpgradePurchased, {
      upgradeId,
      name: def.name,
      cost: def.cost,
    });

    this.eventBus.emit(EventType.Toast, {
      message: `已购买: ${def.name}`,
      type: 'success',
    });

    return true;
  }

  // ==========================================
  // 效果应用
  // ==========================================

  /**
   * 应用升级效果到游戏状态
   */
  private applyUpgradeEffects(def: UpgradeDef): void {
    const effects = def.effect;

    // 设备升级效果
    if ('cuttingSpeedBonus' in effects) {
      this.applyEquipmentEffect('cuttingSpeedBonus', effects.cuttingSpeedBonus);
    }

    if ('stoveSlots' in effects) {
      this.applyEquipmentEffect('stoveSlots', effects.stoveSlots);
    }

    if ('cookingSpeedBonus' in effects) {
      this.applyEquipmentEffect('cookingSpeedBonus', effects.cookingSpeedBonus);
    }

    if ('ovenSpeedBonus' in effects) {
      this.applyEquipmentEffect('ovenSpeedBonus', effects.ovenSpeedBonus);
    }

    if ('holdingSlots' in effects) {
      this.applyEquipmentEffect('holdingSlots', effects.holdingSlots);
    }

    // 装修效果
    if ('patienceRecovery' in effects) {
      this.applyDecorationEffect('patienceRecovery', effects.patienceRecovery);
    }

    if ('tipBonus' in effects) {
      this.applyDecorationEffect('tipBonus', effects.tipBonus);
    }

    // 扩建效果
    if ('extraTables' in effects) {
      this.applyExpansionEffect(effects.extraTables);
    }

    // 菜单解锁效果
    if ('unlockRecipe' in effects) {
      const recipeId = String(effects.unlockRecipe);
      this.store.unlockRecipe(recipeId);
    }
  }

  /**
   * 应用设备升级效果
   */
  private applyEquipmentEffect(key: string, value: number): void {
    // 设备效果通过 getAppliedEffects() 聚合查询
    // 实际效果在厨房工位系统中读取
    this.eventBus.emit(EventType.Toast, {
      message: `设备升级: ${key} +${value}`,
      type: 'info',
    });
  }

  /**
   * 应用装修效果
   */
  private applyDecorationEffect(key: string, value: number): void {
    // 装修效果通过 getAppliedEffects() 聚合查询
    // 实际效果在顾客系统中读取
    this.eventBus.emit(EventType.Toast, {
      message: `装修升级: ${key} +${value}`,
      type: 'info',
    });
  }

  /**
   * 应用扩建效果 - 增加餐桌
   */
  private applyExpansionEffect(extraTables: number): void {
    const state = this.store.getState();
    const existingCount = state.tables.length;

    for (let i = 0; i < extraTables; i++) {
      const tableId = `table_${existingCount + i + 1}`;
      // 新餐桌放置在餐厅边缘
      const row = Math.floor((existingCount + i) / 4);
      const col = (existingCount + i) % 4;

      this.store.addTable({
        id: tableId,
        position: {
          x: -3 + col * 2.5,
          y: 0,
          z: 2 + row * 2.5,
        },
        capacity: 4,
        currentCustomers: [],
        isAvailable: true,
        comfortLevel: 5,
      });
    }
  }

  // ==========================================
  // 效果聚合查询
  // ==========================================

  /**
   * 获取所有已应用升级的聚合效果
   */
  getAppliedEffects(): AppliedEffects {
    const state = this.store.getState();
    const effects: AppliedEffects = {
      cuttingSpeedBonus: 0,
      cookingSpeedBonus: 0,
      ovenSpeedBonus: 0,
      stoveSlots: 1, // 默认1个灶位
      holdingSlots: 0,
      patienceRecovery: 0,
      tipBonus: 0,
      extraTables: 0,
    };

    for (const [id, level] of Object.entries(state.upgrades.purchased)) {
      const def = UPGRADES[id];
      if (!def) continue;

      for (const [key, value] of Object.entries(def.effect)) {
        const numValue = value as number;
        switch (key) {
          case 'cuttingSpeedBonus':
            effects.cuttingSpeedBonus = Math.max(effects.cuttingSpeedBonus, numValue);
            break;
          case 'cookingSpeedBonus':
            effects.cookingSpeedBonus += numValue;
            break;
          case 'ovenSpeedBonus':
            effects.ovenSpeedBonus = Math.max(effects.ovenSpeedBonus, numValue);
            break;
          case 'stoveSlots':
            effects.stoveSlots = Math.max(effects.stoveSlots, numValue);
            break;
          case 'holdingSlots':
            effects.holdingSlots = Math.max(effects.holdingSlots, numValue);
            break;
          case 'patienceRecovery':
            effects.patienceRecovery += numValue;
            break;
          case 'tipBonus':
            effects.tipBonus += numValue;
            break;
          case 'extraTables':
            effects.extraTables += numValue;
            break;
        }
      }
    }

    return effects;
  }

  /**
   * 获取切配速度倍率（1.0 + bonus）
   */
  getCuttingSpeedMultiplier(): number {
    return 1 + this.getAppliedEffects().cuttingSpeedBonus;
  }

  /**
   * 获取灶台可用槽数
   */
  getStoveSlotCount(): number {
    return this.getAppliedEffects().stoveSlots;
  }

  /**
   * 获取烹饪速度倍率
   */
  getCookingSpeedMultiplier(): number {
    return 1 + this.getAppliedEffects().cookingSpeedBonus;
  }

  /**
   * 获取烤箱速度倍率
   */
  getOvenSpeedMultiplier(): number {
    return 1 + this.getAppliedEffects().ovenSpeedBonus;
  }

  /**
   * 获取保温台槽数
   */
  getHoldingSlotCount(): number {
    return this.getAppliedEffects().holdingSlots;
  }

  /**
   * 获取耐心恢复速率（每秒）
   */
  getPatienceRecoveryRate(): number {
    return this.getAppliedEffects().patienceRecovery;
  }

  /**
   * 获取小费加成倍率
   */
  getTipMultiplier(): number {
    return 1 + this.getAppliedEffects().tipBonus;
  }

  // ==========================================
  // 菜单管理
  // ==========================================

  /**
   * 解锁菜谱（通过升级或购买）
   */
  unlockRecipe(recipeId: string): boolean {
    const recipe = RECIPES[recipeId];
    if (!recipe) {
      this.eventBus.emit(EventType.Toast, {
        message: '未找到该菜谱',
        type: 'error',
      });
      return false;
    }

    const state = this.store.getState();
    if (state.unlockedRecipes.includes(recipeId)) {
      this.eventBus.emit(EventType.Toast, {
        message: '该菜谱已解锁',
        type: 'warning',
      });
      return false;
    }

    // 检查解锁费用
    const cost = recipe.unlockCost ?? 0;
    if (cost > 0 && state.economy.money < cost) {
      this.eventBus.emit(EventType.Toast, {
        message: '资金不足，无法解锁该菜谱',
        type: 'error',
      });
      return false;
    }

    // 扣除费用
    if (cost > 0) {
      this.store.updateEconomy({
        money: state.economy.money - cost,
        dailyExpenses: state.economy.dailyExpenses + cost,
        totalExpenses: state.economy.totalExpenses + cost,
      });
    }

    this.store.unlockRecipe(recipeId);

    this.eventBus.emit(EventType.Toast, {
      message: `新菜谱已解锁: ${recipe.name}`,
      type: 'success',
    });

    return true;
  }

  /**
   * 获取可解锁的菜谱列表
   */
  getUnlockableRecipes(): Array<{ id: string; name: string; cost: number; complexity: number }> {
    const state = this.store.getState();
    return Object.values(RECIPES)
      .filter(r => !state.unlockedRecipes.includes(r.id))
      .map(r => ({
        id: r.id,
        name: r.name,
        cost: r.unlockCost ?? 0,
        complexity: r.complexity,
      }));
  }

  // ==========================================
  // 前置条件检查
  // ==========================================

  /**
   * 检查升级的前置条件是否满足
   */
  checkPrerequisites(upgradeId: string): {
    met: boolean;
    missing: string[];
  } {
    const def = UPGRADES[upgradeId];
    if (!def) {
      return { met: false, missing: ['升级不存在'] };
    }

    const state = this.store.getState();
    const missing: string[] = [];

    // 检查前置升级
    if (def.prerequisite && !state.upgrades.purchased[def.prerequisite]) {
      const prereqName = UPGRADES[def.prerequisite]?.name ?? def.prerequisite;
      missing.push(`需要: ${prereqName}`);
    }

    // 检查天数
    if (def.unlockDay && def.unlockDay > state.dayCycle.day) {
      missing.push(`需要第 ${def.unlockDay} 天`);
    }

    // 检查金钱
    if (def.cost > state.economy.money) {
      missing.push(`需要 $${def.cost}（当前 $${state.economy.money}）`);
    }

    return {
      met: missing.length === 0,
      missing,
    };
  }

  /**
   * 获取指定类别的升级列表
   */
  getUpgradesByCategory(category: UpgradeCategory): UpgradeDef[] {
    return Object.values(UPGRADES).filter(u => u.category === category);
  }
}
