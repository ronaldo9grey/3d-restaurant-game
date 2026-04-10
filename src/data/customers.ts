// ==========================================
// 顾客类型数据定义
// ==========================================

import { CustomerType } from '../types/index.ts';
import type { CustomerTypeStats } from '../types/index.ts';

export const CUSTOMER_TYPE_STATS: Record<CustomerType, CustomerTypeStats> = {
  [CustomerType.Normal]: {
    patience: 100,
    spendingMultiplier: 1.0,
    orderSize: 1,
    patienceDrain: 1.0,
    tipMultiplier: 1.0,
  },
  [CustomerType.Business]: {
    patience: 60,
    spendingMultiplier: 2.0,
    orderSize: 1,
    patienceDrain: 1.5,
    tipMultiplier: 1.5,
  },
  [CustomerType.Family]: {
    patience: 120,
    spendingMultiplier: 1.5,
    orderSize: 3,
    patienceDrain: 0.8,
    tipMultiplier: 0.8,
  },
  [CustomerType.Critic]: {
    patience: 80,
    spendingMultiplier: 0,
    orderSize: 1,
    patienceDrain: 1.0,
    tipMultiplier: 0,
  },
  [CustomerType.VIP]: {
    patience: 150,
    spendingMultiplier: 3.0,
    orderSize: 2,
    patienceDrain: 0.7,
    tipMultiplier: 2.0,
  },
  [CustomerType.Regular]: {
    patience: 130,
    spendingMultiplier: 1.0,
    orderSize: 1,
    patienceDrain: 0.6,
    tipMultiplier: 1.2,
  },
};

/** 顾客类型出现权重（根据天数调整） */
export function getCustomerTypeWeights(day: number): Record<CustomerType, number> {
  const base: Record<CustomerType, number> = {
    [CustomerType.Normal]: 50,
    [CustomerType.Business]: 10,
    [CustomerType.Family]: 15,
    [CustomerType.Critic]: 0,
    [CustomerType.VIP]: 0,
    [CustomerType.Regular]: 5,
  };

  // 随着天数增加，特殊顾客出现概率增加
  if (day >= 5) {
    base[CustomerType.Business] = 15;
    base[CustomerType.Regular] = 10;
  }
  if (day >= 10) {
    base[CustomerType.Critic] = 3;
    base[CustomerType.VIP] = 2;
  }
  if (day >= 20) {
    base[CustomerType.Critic] = 5;
    base[CustomerType.VIP] = 5;
    base[CustomerType.Regular] = 15;
  }
  if (day >= 30) {
    base[CustomerType.VIP] = 8;
    base[CustomerType.Business] = 20;
  }

  return base;
}

/** 根据权重随机选择顾客类型 */
export function randomCustomerType(day: number): CustomerType {
  const weights = getCustomerTypeWeights(day);
  const totalWeight = Object.values(weights).reduce((a, b) => a + b, 0);
  let random = Math.random() * totalWeight;

  for (const [type, weight] of Object.entries(weights)) {
    random -= weight;
    if (random <= 0) {
      return type as CustomerType;
    }
  }

  return CustomerType.Normal;
}
