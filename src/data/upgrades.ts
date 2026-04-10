// ==========================================
// 升级数据定义
// ==========================================

import type { UpgradeDef } from '../types/index.ts';
import { UpgradeCategory } from '../types/index.ts';

export const UPGRADES: Record<string, UpgradeDef> = {
  // ===== 设备升级 =====
  cutting_board_1: {
    id: 'cutting_board_1',
    name: '不锈钢砧板',
    description: '切菜速度提升 25%',
    category: UpgradeCategory.Equipment,
    level: 1,
    maxLevel: 3,
    cost: 200,
    effect: { cuttingSpeedBonus: 0.25 },
  },
  cutting_board_2: {
    id: 'cutting_board_2',
    name: '电动切菜机',
    description: '切菜速度提升 50%',
    category: UpgradeCategory.Equipment,
    level: 2,
    maxLevel: 3,
    cost: 800,
    effect: { cuttingSpeedBonus: 0.5 },
    prerequisite: 'cutting_board_1',
  },
  cutting_board_3: {
    id: 'cutting_board_3',
    name: '智能切菜系统',
    description: '切菜速度提升 80%',
    category: UpgradeCategory.Equipment,
    level: 3,
    maxLevel: 3,
    cost: 2500,
    effect: { cuttingSpeedBonus: 0.8 },
    prerequisite: 'cutting_board_2',
  },
  stove_1: {
    id: 'stove_1',
    name: '双口灶台',
    description: '可同时烹饪 2 道菜',
    category: UpgradeCategory.Equipment,
    level: 1,
    maxLevel: 3,
    cost: 500,
    effect: { stoveSlots: 2 },
  },
  stove_2: {
    id: 'stove_2',
    name: '四口灶台',
    description: '可同时烹饪 4 道菜',
    category: UpgradeCategory.Equipment,
    level: 2,
    maxLevel: 3,
    cost: 1500,
    effect: { stoveSlots: 4 },
    prerequisite: 'stove_1',
  },
  stove_3: {
    id: 'stove_3',
    name: '工业灶台',
    description: '可同时烹饪 6 道菜，烹饪速度 +20%',
    category: UpgradeCategory.Equipment,
    level: 3,
    maxLevel: 3,
    cost: 4000,
    effect: { stoveSlots: 6, cookingSpeedBonus: 0.2 },
    prerequisite: 'stove_2',
  },
  oven_1: {
    id: 'oven_1',
    name: '对流烤箱',
    description: '烤箱烹饪时间 -20%',
    category: UpgradeCategory.Equipment,
    level: 1,
    maxLevel: 3,
    cost: 600,
    effect: { ovenSpeedBonus: 0.2 },
  },
  oven_2: {
    id: 'oven_2',
    name: '速烤烤箱',
    description: '烤箱烹饪时间 -40%',
    category: UpgradeCategory.Equipment,
    level: 2,
    maxLevel: 3,
    cost: 1800,
    effect: { ovenSpeedBonus: 0.4 },
    prerequisite: 'oven_1',
  },
  holding_station_1: {
    id: 'holding_station_1',
    name: '保温台 (4格)',
    description: '可提前准备 4 道菜',
    category: UpgradeCategory.Equipment,
    level: 1,
    maxLevel: 3,
    cost: 400,
    effect: { holdingSlots: 4 },
  },
  holding_station_2: {
    id: 'holding_station_2',
    name: '保温台 (6格)',
    description: '可提前准备 6 道菜',
    category: UpgradeCategory.Equipment,
    level: 2,
    maxLevel: 3,
    cost: 1200,
    effect: { holdingSlots: 6 },
    prerequisite: 'holding_station_1',
  },

  // ===== 装修升级 =====
  comfortable_seats: {
    id: 'comfortable_seats',
    name: '舒适座椅',
    description: '顾客耐心恢复 +1/秒',
    category: UpgradeCategory.Decoration,
    level: 1,
    maxLevel: 1,
    cost: 300,
    effect: { patienceRecovery: 1 },
  },
  wall_paintings: {
    id: 'wall_paintings',
    name: '壁画装饰',
    description: '顾客耐心恢复 +0.5/秒',
    category: UpgradeCategory.Decoration,
    level: 1,
    maxLevel: 1,
    cost: 200,
    effect: { patienceRecovery: 0.5 },
  },
  aquarium: {
    id: 'aquarium',
    name: '水族箱',
    description: '顾客耐心恢复 +2/秒，小费 +10%',
    category: UpgradeCategory.Decoration,
    level: 1,
    maxLevel: 1,
    cost: 1000,
    effect: { patienceRecovery: 2, tipBonus: 0.1 },
    unlockDay: 10,
  },
  music_system: {
    id: 'music_system',
    name: '背景音乐系统',
    description: '全局耐心恢复 +1/秒',
    category: UpgradeCategory.Decoration,
    level: 1,
    maxLevel: 1,
    cost: 500,
    effect: { patienceRecovery: 1 },
  },
  extra_tables_1: {
    id: 'extra_tables_1',
    name: '扩建大厅 (+2桌)',
    description: '增加 2 张餐桌',
    category: UpgradeCategory.Expansion,
    level: 1,
    maxLevel: 3,
    cost: 800,
    effect: { extraTables: 2 },
  },
  extra_tables_2: {
    id: 'extra_tables_2',
    name: '扩建大厅 (+4桌)',
    description: '再增加 2 张餐桌',
    category: UpgradeCategory.Expansion,
    level: 2,
    maxLevel: 3,
    cost: 2000,
    effect: { extraTables: 4 },
    prerequisite: 'extra_tables_1',
  },
};

/** 获取可购买的升级列表 */
export function getAvailableUpgrades(
  day: number,
  purchased: Record<string, number>,
  money: number
): UpgradeDef[] {
  return Object.values(UPGRADES).filter(u => {
    // 检查天数解锁
    if (u.unlockDay && u.unlockDay > day) return false;
    // 检查前置条件
    if (u.prerequisite && !purchased[u.prerequisite]) return false;
    // 检查是否已购买
    if (purchased[u.id]) return false;
    // 检查金钱
    if (u.cost > money) return false;
    return true;
  });
}
