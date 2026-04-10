// ==========================================
// 随机事件数据定义
// ==========================================

import type { RandomEventDef } from '../types/index.ts';

export const RANDOM_EVENTS: Record<string, RandomEventDef> = {
  // ===== 正面事件 =====
  food_critic_visit: {
    id: 'food_critic_visit',
    name: '🍽️ 美食评论家来访',
    description: '一位知名美食评论家来到了你的餐厅！今天的评分影响将翻倍。',
    type: 'positive',
    effect: { reputationMultiplier: 2 },
    duration: 1,
  },
  ingredient_sale: {
    id: 'ingredient_sale',
    name: '🛒 食材打折',
    description: '供应商今天有特惠活动，采购成本降低 30%！',
    type: 'positive',
    effect: { ingredientCostMultiplier: 0.7 },
    duration: 1,
  },
  holiday_rush: {
    id: 'holiday_rush',
    name: '🎉 节假日客流高峰',
    description: '今天是节假日，客流量增加 50%！',
    type: 'positive',
    effect: { customerFrequencyMultiplier: 1.5 },
    duration: 1,
  },
  employee_inspiration: {
    id: 'employee_inspiration',
    name: '💡 员工灵感爆发',
    description: '员工们今天状态极佳，获得双倍经验值！',
    type: 'positive',
    effect: { experienceMultiplier: 2 },
    duration: 1,
  },
  vip_visit: {
    id: 'vip_visit',
    name: '⭐ VIP 客人到访',
    description: '一位 VIP 客人将到访，好好招待可获得丰厚奖励！',
    type: 'positive',
    effect: { vipChance: 1 },
    duration: 1,
  },

  // ===== 负面事件 =====
  health_inspection: {
    id: 'health_inspection',
    name: '🔍 卫生检查',
    description: '卫生检查员来了！必须保持厨房清洁，否则会被罚款。',
    type: 'negative',
    effect: { cleanlinessRequired: true },
    duration: 1,
  },
  equipment_breakdown: {
    id: 'equipment_breakdown',
    name: '🔧 设备故障',
    description: '一台设备出了故障，今天无法使用！',
    type: 'negative',
    effect: { brokenStation: true },
    duration: 1,
  },
  bad_weather: {
    id: 'bad_weather',
    name: '🌧️ 恶劣天气',
    description: '今天天气不好，客流量减少 30%。',
    type: 'negative',
    effect: { customerFrequencyMultiplier: 0.7 },
    duration: 1,
  },
  ingredient_price_hike: {
    id: 'ingredient_price_hike',
    name: '📈 食材涨价',
    description: '供应商提高了价格，采购成本增加 40%。',
    type: 'negative',
    effect: { ingredientCostMultiplier: 1.4 },
    duration: 1,
  },
  employee_sick: {
    id: 'employee_sick',
    name: '🤒 员工生病',
    description: '一名员工今天请了病假。',
    type: 'negative',
    effect: { employeeAbsent: 1 },
    duration: 1,
  },

  // ===== 选择事件 =====
  competitor_challenge: {
    id: 'competitor_challenge',
    name: '🏆 竞争对手挑战',
    description: '隔壁新开了一家餐厅，你要接受挑战吗？',
    type: 'choice',
    effect: {},
    choiceOptions: [
      {
        label: '接受挑战',
        effect: { customerFrequencyMultiplier: 1.3, moneyReward: 500 },
      },
      {
        label: '保守经营',
        effect: { customerFrequencyMultiplier: 0.9 },
      },
    ],
  },
  special_order: {
    id: 'special_order',
    name: '📋 特殊订单',
    description: '一位神秘客人点了一道特殊菜品，完成可获得稀有奖励！',
    type: 'choice',
    effect: {},
    choiceOptions: [
      {
        label: '接受订单',
        effect: { specialOrder: true, moneyReward: 300 },
      },
      {
        label: '婉拒',
        effect: {},
      },
    ],
  },
};

/** 随机获取一个事件 */
export function getRandomEvent(day: number): RandomEventDef | null {
  // 根据天数筛选可用事件
  const available = Object.values(RANDOM_EVENTS).filter(event => {
    // 前几天不触发复杂事件
    if (day < 3 && event.type === 'choice') return false;
    if (day < 2) return false;
    return true;
  });

  if (available.length === 0) return null;
  return available[Math.floor(Math.random() * available.length)];
}
