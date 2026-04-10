// ==========================================
// 随机事件系统 - 管理每日随机事件触发与效果
// ==========================================

import { EventType } from '../types/index.ts';
import type { RandomEventDef } from '../types/index.ts';
import type { EventBus } from '../core/EventBus.ts';
import type { GameStore } from '../core/GameStore.ts';
import { RANDOM_EVENTS, getRandomEvent } from '../data/events.ts';

// ==========================================
// 常量配置
// ==========================================

/** 每日触发事件的概率 (30%) */
const DAILY_EVENT_CHANCE = 0.3;

/** 事件效果持续时间（天） */
const DEFAULT_EVENT_DURATION = 1;

// ==========================================
// 事件系统
// ==========================================

export class EventSystem {
  private eventBus: EventBus;
  private store: GameStore;
  private pendingChoiceEvent: RandomEventDef | null = null;
  private eventTriggeredToday: boolean = false;
  private eventTriggeredDay: number = 0;

  constructor(eventBus: EventBus, store: GameStore) {
    this.eventBus = eventBus;
    this.store = store;
  }

  // ==========================================
  // 每日事件检查
  // ==========================================

  /**
   * 检查并触发当天随机事件（在新一天开始时调用）
   */
  checkDailyEvent(): void {
    const state = this.store.getState();
    const day = state.dayCycle.day;

    // 避免同一天重复触发
    if (this.eventTriggeredDay === day) return;

    // 30% 概率触发
    if (Math.random() > DAILY_EVENT_CHANCE) {
      return;
    }

    const event = getRandomEvent(day);
    if (!event) return;

    this.eventTriggeredDay = day;
    this.eventTriggeredToday = true;

    if (event.type === 'choice') {
      // 选择事件：等待玩家决策
      this.pendingChoiceEvent = event;
      this.notifyChoiceEvent(event);
    } else {
      // 自动事件：直接应用效果
      this.applyEvent(event);
    }
  }

  // ==========================================
  // 事件效果应用
  // ==========================================

  /**
   * 应用事件效果
   */
  applyEvent(event: RandomEventDef): void {
    const duration = event.duration ?? DEFAULT_EVENT_DURATION;

    // 注册为活跃事件
    this.store.addActiveEvent(event.id, duration);

    // 应用即时效果
    this.applyImmediateEffects(event.effect);

    // 通知 UI
    this.eventBus.emit(EventType.RandomEvent, {
      eventId: event.id,
      name: event.name,
      description: event.description,
      type: event.type,
      duration,
    });

    this.eventBus.emit(EventType.Toast, {
      message: `${event.name}: ${event.description}`,
      type: event.type === 'positive' ? 'success' : event.type === 'negative' ? 'error' : 'info',
    });
  }

  /**
   * 应用即时效果到游戏状态
   */
  private applyImmediateEffects(effects: Record<string, number | boolean>): void {
    const state = this.store.getState();

    for (const [key, value] of Object.entries(effects)) {
      switch (key) {
        case 'moneyReward':
          this.store.updateEconomy({
            money: state.economy.money + (value as number),
            dailyEarnings: state.economy.dailyEarnings + (value as number),
          });
          break;

        case 'moneyPenalty':
          this.store.updateEconomy({
            money: state.economy.money - (value as number),
            dailyExpenses: state.economy.dailyExpenses + (value as number),
          });
          break;

        case 'reputationBonus':
          this.store.updateReputation({
            stars: Math.min(5, state.reputation.stars + (value as number)),
          });
          break;

        case 'reputationPenalty':
          this.store.updateReputation({
            stars: Math.max(1, state.reputation.stars - (value as number)),
          });
          break;

        case 'experienceMultiplier':
        case 'reputationMultiplier':
        case 'ingredientCostMultiplier':
        case 'customerFrequencyMultiplier':
        case 'vipChance':
        case 'cleanlinessRequired':
        case 'brokenStation':
        case 'employeeAbsent':
        case 'specialOrder':
          // 这些效果通过活跃事件列表在相关系统中查询
          break;
      }
    }
  }

  // ==========================================
  // 选择事件处理
  // ==========================================

  /**
   * 获取待处理的选择事件
   */
  getPendingChoiceEvent(): RandomEventDef | null {
    return this.pendingChoiceEvent;
  }

  /**
   * 是否有待处理的选择事件
   */
  hasPendingChoiceEvent(): boolean {
    return this.pendingChoiceEvent !== null;
  }

  /**
   * 做出选择
   */
  makeChoice(optionIndex: number): boolean {
    if (!this.pendingChoiceEvent) {
      this.eventBus.emit(EventType.Toast, {
        message: '没有待处理的事件',
        type: 'warning',
      });
      return false;
    }

    const event = this.pendingChoiceEvent;
    const options = event.choiceOptions;

    if (!options || optionIndex < 0 || optionIndex >= options.length) {
      this.eventBus.emit(EventType.Toast, {
        message: '无效的选择',
        type: 'error',
      });
      return false;
    }

    const chosenOption = options[optionIndex];
    const duration = event.duration ?? DEFAULT_EVENT_DURATION;

    // 注册活跃事件
    this.store.addActiveEvent(event.id, duration);

    // 应用选择效果
    this.applyImmediateEffects(chosenOption.effect);

    // 通知
    this.eventBus.emit(EventType.RandomEvent, {
      eventId: event.id,
      name: event.name,
      description: event.description,
      choice: chosenOption.label,
      type: 'choice',
      duration,
    });

    this.eventBus.emit(EventType.Toast, {
      message: `选择了"${chosenOption.label}"`,
      type: 'info',
    });

    this.pendingChoiceEvent = null;
    return true;
  }

  /**
   * 通知 UI 有选择事件等待处理
   */
  private notifyChoiceEvent(event: RandomEventDef): void {
    this.eventBus.emit(EventType.Toast, {
      message: `${event.name}: ${event.description}`,
      type: 'info',
    });
  }

  // ==========================================
  // 活跃事件管理
  // ==========================================

  /**
   * 每日结算：更新活跃事件持续时间
   */
  processDailyEvents(): void {
    const state = this.store.getState();
    const updatedEvents = state.activeEvents
      .map(e => ({
        ...e,
        remainingDays: e.remainingDays - 1,
      }))
      .filter(e => e.remainingDays > 0);

    // 更新活跃事件列表
    const newState = this.store.getState();
    // 使用 store 的方式更新 - 通过重建状态
    this.store.updateActiveEvents(updatedEvents);

    // 移除过期事件的通知
    const expiredEvents = state.activeEvents.filter(e => e.remainingDays <= 1);
    for (const expired of expiredEvents) {
      const eventDef = RANDOM_EVENTS[expired.eventId];
      if (eventDef) {
        this.eventBus.emit(EventType.Toast, {
          message: `事件结束: ${eventDef.name}`,
          type: 'info',
        });
      }
    }

    // 重置每日标记
    this.eventTriggeredToday = false;
  }

  // ==========================================
  // 效果查询接口
  // ==========================================

  /**
   * 获取当前顾客频率倍率（受活跃事件影响）
   */
  getCustomerFrequencyMultiplier(): number {
    const state = this.store.getState();
    let multiplier = 1.0;

    for (const activeEvent of state.activeEvents) {
      const eventDef = RANDOM_EVENTS[activeEvent.eventId];
      if (!eventDef) continue;

      const freqMult = eventDef.effect.customerFrequencyMultiplier;
      if (typeof freqMult === 'number') {
        multiplier *= freqMult;
      }
    }

    return multiplier;
  }

  /**
   * 获取当前食材成本倍率
   */
  getIngredientCostMultiplier(): number {
    const state = this.store.getState();
    let multiplier = 1.0;

    for (const activeEvent of state.activeEvents) {
      const eventDef = RANDOM_EVENTS[activeEvent.eventId];
      if (!eventDef) continue;

      const costMult = eventDef.effect.ingredientCostMultiplier;
      if (typeof costMult === 'number') {
        multiplier *= costMult;
      }
    }

    return multiplier;
  }

  /**
   * 获取当前经验倍率
   */
  getExperienceMultiplier(): number {
    const state = this.store.getState();
    let multiplier = 1.0;

    for (const activeEvent of state.activeEvents) {
      const eventDef = RANDOM_EVENTS[activeEvent.eventId];
      if (!eventDef) continue;

      const xpMult = eventDef.effect.experienceMultiplier;
      if (typeof xpMult === 'number') {
        multiplier *= xpMult;
      }
    }

    return multiplier;
  }

  /**
   * 获取当前声誉倍率
   */
  getReputationMultiplier(): number {
    const state = this.store.getState();
    let multiplier = 1.0;

    for (const activeEvent of state.activeEvents) {
      const eventDef = RANDOM_EVENTS[activeEvent.eventId];
      if (!eventDef) continue;

      const repMult = eventDef.effect.reputationMultiplier;
      if (typeof repMult === 'number') {
        multiplier *= repMult;
      }
    }

    return multiplier;
  }

  /**
   * 检查是否有设备故障事件
   */
  hasEquipmentBreakdown(): boolean {
    const state = this.store.getState();
    return state.activeEvents.some(e => {
      const def = RANDOM_EVENTS[e.eventId];
      return def?.effect.brokenStation === true;
    });
  }

  /**
   * 检查是否需要卫生检查
   */
  isHealthInspectionActive(): boolean {
    const state = this.store.getState();
    return state.activeEvents.some(e => {
      const def = RANDOM_EVENTS[e.eventId];
      return def?.effect.cleanlinessRequired === true;
    });
  }

  /**
   * 获取缺勤员工数量
   */
  getAbsentEmployeeCount(): number {
    const state = this.store.getState();
    let count = 0;

    for (const activeEvent of state.activeEvents) {
      const eventDef = RANDOM_EVENTS[activeEvent.eventId];
      if (eventDef && typeof eventDef.effect.employeeAbsent === 'number') {
        count += eventDef.effect.employeeAbsent;
      }
    }

    return count;
  }

  /**
   * 获取所有活跃事件详情
   */
  getActiveEventDetails(): Array<{
    eventId: string;
    remainingDays: number;
    def: RandomEventDef;
  }> {
    const state = this.store.getState();
    return state.activeEvents
      .map(e => {
        const def = RANDOM_EVENTS[e.eventId];
        return def ? { eventId: e.eventId, remainingDays: e.remainingDays, def } : null;
      })
      .filter((e): e is { eventId: string; remainingDays: number; def: RandomEventDef } => e !== null);
  }

  /**
   * 获取所有事件定义
   */
  getAllEventDefs(): ReadonlyArray<RandomEventDef> {
    return Object.values(RANDOM_EVENTS);
  }
}
