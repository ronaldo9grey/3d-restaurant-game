// ==========================================
// 菜谱数据定义
// ==========================================

import type { RecipeDef } from '../types/index.ts';
import { StationType } from '../types/index.ts';

export const RECIPES: Record<string, RecipeDef> = {
  // ===== 入门级菜品 =====
  fried_egg: {
    id: 'fried_egg',
    name: '煎蛋',
    icon: '🍳',
    ingredients: [{ ingredientId: 'egg', amount: 2 }, { ingredientId: 'oil', amount: 1 }],
    station: StationType.Stove,
    cookTime: 5,
    perfectWindow: [3, 4],
    burnTime: 7,
    basePrice: 8,
    unlockDay: 1,
    complexity: 1,
  },
  salad: {
    id: 'salad',
    name: '蔬菜沙拉',
    icon: '🥗',
    ingredients: [
      { ingredientId: 'lettuce', amount: 2 },
      { ingredientId: 'tomato', amount: 1 },
    ],
    station: StationType.CuttingBoard,
    cookTime: 3,
    perfectWindow: [2, 3],
    burnTime: 10,
    basePrice: 10,
    unlockDay: 1,
    complexity: 1,
  },

  // ===== 进阶级菜品 =====
  hamburger: {
    id: 'hamburger',
    name: '汉堡',
    icon: '🍔',
    ingredients: [
      { ingredientId: 'bread', amount: 1 },
      { ingredientId: 'patty', amount: 1 },
      { ingredientId: 'lettuce', amount: 1 },
      { ingredientId: 'tomato', amount: 1 },
      { ingredientId: 'cheese', amount: 1 },
    ],
    station: StationType.Stove,
    cookTime: 8,
    perfectWindow: [6, 7],
    burnTime: 11,
    basePrice: 18,
    unlockDay: 3,
    complexity: 2,
  },
  pasta_tomato: {
    id: 'pasta_tomato',
    name: '番茄意面',
    icon: '🍝',
    ingredients: [
      { ingredientId: 'pasta', amount: 1 },
      { ingredientId: 'tomato', amount: 2 },
      { ingredientId: 'onion', amount: 1 },
      { ingredientId: 'oil', amount: 1 },
    ],
    station: StationType.Stove,
    cookTime: 10,
    perfectWindow: [8, 9],
    burnTime: 13,
    basePrice: 20,
    unlockDay: 5,
    complexity: 2,
  },
  french_fries: {
    id: 'french_fries',
    name: '炸薯条',
    icon: '🍟',
    ingredients: [
      { ingredientId: 'potato', amount: 2 },
      { ingredientId: 'oil', amount: 1 },
      { ingredientId: 'salt', amount: 1 },
    ],
    station: StationType.Fryer,
    cookTime: 6,
    perfectWindow: [4, 5.5],
    burnTime: 8,
    basePrice: 12,
    unlockDay: 5,
    complexity: 2,
  },
  fish_and_chips: {
    id: 'fish_and_chips',
    name: '炸鱼薯条',
    icon: '🐟',
    ingredients: [
      { ingredientId: 'fish', amount: 1 },
      { ingredientId: 'potato', amount: 1 },
      { ingredientId: 'oil', amount: 1 },
      { ingredientId: 'salt', amount: 1 },
    ],
    station: StationType.Fryer,
    cookTime: 8,
    perfectWindow: [6, 7],
    burnTime: 10,
    basePrice: 22,
    unlockDay: 8,
    complexity: 3,
  },

  // ===== 高级菜品 =====
  steak: {
    id: 'steak',
    name: '牛排',
    icon: '🥩',
    ingredients: [
      { ingredientId: 'steak', amount: 1 },
      { ingredientId: 'salt', amount: 1 },
      { ingredientId: 'oil', amount: 1 },
    ],
    station: StationType.Stove,
    cookTime: 12,
    perfectWindow: [9, 10.5],
    burnTime: 14,
    basePrice: 35,
    unlockDay: 12,
    complexity: 3,
  },
  sushi_platter: {
    id: 'sushi_platter',
    name: '寿司拼盘',
    icon: '🍣',
    ingredients: [
      { ingredientId: 'fish', amount: 2 },
      { ingredientId: 'rice', amount: 2 },
      { ingredientId: 'soy_sauce', amount: 1 },
    ],
    station: StationType.CuttingBoard,
    cookTime: 10,
    perfectWindow: [7, 9],
    burnTime: 15,
    basePrice: 40,
    unlockDay: 15,
    complexity: 4,
  },
  grilled_fish: {
    id: 'grilled_fish',
    name: '烤鱼',
    icon: '🐠',
    ingredients: [
      { ingredientId: 'fish', amount: 1 },
      { ingredientId: 'onion', amount: 1 },
      { ingredientId: 'tomato', amount: 1 },
      { ingredientId: 'oil', amount: 1 },
      { ingredientId: 'salt', amount: 1 },
    ],
    station: StationType.Oven,
    cookTime: 15,
    perfectWindow: [12, 13.5],
    burnTime: 18,
    basePrice: 38,
    unlockDay: 18,
    complexity: 4,
  },

  // ===== 豪华菜品 =====
  lobster: {
    id: 'lobster',
    name: '龙虾料理',
    icon: '🦞',
    ingredients: [
      { ingredientId: 'fish', amount: 3 },
      { ingredientId: 'butter', amount: 1 },
      { ingredientId: 'salt', amount: 1 },
    ],
    station: StationType.Steamer,
    cookTime: 18,
    perfectWindow: [15, 16.5],
    burnTime: 20,
    basePrice: 65,
    unlockDay: 25,
    complexity: 5,
  },
  chef_special: {
    id: 'chef_special',
    name: '主厨特供',
    icon: '👨‍🍳',
    ingredients: [
      { ingredientId: 'steak', amount: 1 },
      { ingredientId: 'fish', amount: 1 },
      { ingredientId: 'potato', amount: 1 },
      { ingredientId: 'tomato', amount: 1 },
      { ingredientId: 'lettuce', amount: 1 },
      { ingredientId: 'oil', amount: 1 },
      { ingredientId: 'salt', amount: 1 },
    ],
    station: StationType.Stove,
    cookTime: 20,
    perfectWindow: [17, 18.5],
    burnTime: 22,
    basePrice: 88,
    unlockDay: 35,
    complexity: 5,
  },
};

/** 获取可解锁的菜谱（按天数） */
export function getUnlockedRecipes(day: number, alreadyUnlocked: string[]): string[] {
  return Object.values(RECIPES)
    .filter(r => r.unlockDay <= day && !alreadyUnlocked.includes(r.id))
    .map(r => r.id);
}

/** 获取指定复杂度的随机菜谱 */
export function getRandomRecipe(unlockedRecipes: string[], maxComplexity?: number): RecipeDef | null {
  const available = unlockedRecipes
    .map(id => RECIPES[id])
    .filter(r => r && (!maxComplexity || r.complexity <= maxComplexity));

  if (available.length === 0) return null;
  return available[Math.floor(Math.random() * available.length)];
}
