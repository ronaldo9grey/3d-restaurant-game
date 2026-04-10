// ==========================================
// 食材数据定义
// ==========================================

import type { IngredientDef } from '../types/index.ts';

export const INGREDIENTS: Record<string, IngredientDef> = {
  egg: {
    id: 'egg',
    name: '鸡蛋',
    icon: '🥚',
    cost: 1,
    shelfLife: 7,
    category: 'protein',
  },
  tomato: {
    id: 'tomato',
    name: '番茄',
    icon: '🍅',
    cost: 1,
    shelfLife: 5,
    category: 'vegetable',
  },
  lettuce: {
    id: 'lettuce',
    name: '生菜',
    icon: '🥬',
    cost: 1,
    shelfLife: 4,
    category: 'vegetable',
  },
  bread: {
    id: 'bread',
    name: '面包',
    icon: '🍞',
    cost: 1,
    shelfLife: 3,
    category: 'grain',
  },
  cheese: {
    id: 'cheese',
    name: '奶酪',
    icon: '🧀',
    cost: 2,
    shelfLife: 10,
    category: 'dairy',
  },
  patty: {
    id: 'patty',
    name: '肉饼',
    icon: '🥩',
    cost: 3,
    shelfLife: 3,
    category: 'protein',
  },
  pasta: {
    id: 'pasta',
    name: '意面',
    icon: '🍝',
    cost: 2,
    shelfLife: 30,
    category: 'grain',
  },
  rice: {
    id: 'rice',
    name: '米饭',
    icon: '🍚',
    cost: 1,
    shelfLife: 30,
    category: 'grain',
  },
  fish: {
    id: 'fish',
    name: '鱼',
    icon: '🐟',
    cost: 4,
    shelfLife: 2,
    category: 'protein',
  },
  steak: {
    id: 'steak',
    name: '牛排',
    icon: '🥩',
    cost: 8,
    shelfLife: 3,
    category: 'protein',
  },
  onion: {
    id: 'onion',
    name: '洋葱',
    icon: '🧅',
    cost: 1,
    shelfLife: 14,
    category: 'vegetable',
  },
  potato: {
    id: 'potato',
    name: '土豆',
    icon: '🥔',
    cost: 1,
    shelfLife: 14,
    category: 'vegetable',
  },
  oil: {
    id: 'oil',
    name: '食用油',
    icon: '🫒',
    cost: 1,
    shelfLife: 30,
    category: 'condiment',
  },
  salt: {
    id: 'salt',
    name: '盐',
    icon: '🧂',
    cost: 0.5,
    shelfLife: 90,
    category: 'condiment',
  },
  soy_sauce: {
    id: 'soy_sauce',
    name: '酱油',
    icon: '🫗',
    cost: 1,
    shelfLife: 60,
    category: 'condiment',
  },
};

/** 获取食材成本 */
export function getIngredientCost(ingredientId: string): number {
  return INGREDIENTS[ingredientId]?.cost ?? 0;
}

/** 计算菜谱的食材总成本 */
export function calculateRecipeCost(ingredientList: { ingredientId: string; amount: number }[]): number {
  return ingredientList.reduce((total, item) => {
    return total + getIngredientCost(item.ingredientId) * item.amount;
  }, 0);
}
