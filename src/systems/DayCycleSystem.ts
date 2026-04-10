// ==========================================
// 日循环系统 - 管理游戏阶段转换与计时
// ==========================================

import type { GamePhase as GamePhaseType } from '../types/index.ts';
import { GamePhase, EventType } from '../types/index.ts';
import type { EventBus } from '../core/EventBus.ts';
import type { GameStore } from '../core/GameStore.ts';

/** 阶段持续时间配置（秒） */
const PHASE_DURATIONS: Record<GamePhase, number> = {
  [GamePhase.MainMenu]: 0,
  [GamePhase.Preparation]: 30,
  [GamePhase.MorningRush]: 180,
  [GamePhase.Break]: 30,
  [GamePhase.EveningRush]: 240,
  [GamePhase.Closing]: 0,       // 打烊结算由系统控制
  [GamePhase.Management]: 0,     // 管理阶段无时间限制
  [GamePhase.Paused]: 0,
};

/** 阶段转换顺序 */
const PHASE_SEQUENCE: GamePhase[] = [
  GamePhase.Preparation,
  GamePhase.MorningRush,
  GamePhase.Break,
  GamePhase.EveningRush,
  GamePhase.Closing,
  GamePhase.Management,
];

/** 阶段中文名映射 */
const PHASE_DISPLAY_NAMES: Record<GamePhase, string> = {
  [GamePhase.MainMenu]: '主菜单',
  [GamePhase.Preparation]: '开店准备',
  [GamePhase.MorningRush]: '早高峰',
  [GamePhase.Break]: '休息调整',
  [GamePhase.EveningRush]: '晚高峰',
  [GamePhase.Closing]: '打烊结算',
  [GamePhase.Management]: '升级管理',
  [GamePhase.Paused]: '已暂停',
};

export class DayCycleSystem {
  private eventBus: EventBus;
  private store: GameStore;
  private isPaused: boolean = false;
  private previousPhase: GamePhase = GamePhase.MainMenu;

  constructor(eventBus: EventBus, store: GameStore) {
    this.eventBus = eventBus;
    this.store = store;
  }

  /**
   * 获取阶段显示名称
   */
  static getPhaseDisplayName(phase: GamePhase): string {
    return PHASE_DISPLAY_NAMES[phase] ?? phase;
  }

  /**
   * 获取阶段持续时间
   */
  static getPhaseDuration(phase: GamePhase): number {
    return PHASE_DURATIONS[phase] ?? 0;
  }

  /**
   * 获取当前顾客生成速率倍率
   * 早高峰: 1.0x (基础), 晚高峰: 1.5x
   */
  static getCustomerSpawnRateMultiplier(phase: GamePhase): number {
    switch (phase) {
      case GamePhase.MorningRush:
        return 1.0;
      case GamePhase.EveningRush:
        return 1.5;
      default:
        return 0; // 非高峰时段不生成顾客
    }
  }

  /**
   * 是否为营业时段（顾客可进店）
   */
  static isBusinessHours(phase: GamePhase): boolean {
    return phase === GamePhase.MorningRush || phase === GamePhase.EveningRush;
  }

  /**
   * 每帧更新
   */
  update(dt: number): void {
    if (this.isPaused) return;

    const state = this.store.getState();
    const { phase, phaseTimer } = state.dayCycle;

    // 非计时阶段不处理
    if (phase === GamePhase.MainMenu ||
        phase === GamePhase.Paused ||
        phase === GamePhase.Management) {
      return;
    }

    // 打烊结算阶段由外部触发结束，不自动计时
    if (phase === GamePhase.Closing) {
      return;
    }

    // 倒计时
    const newTimer = Math.max(0, phaseTimer - dt);

    if (newTimer <= 0) {
      this.advancePhase(phase);
    } else {
      this.store.updateDayCycle({ phaseTimer: newTimer });
    }
  }

  /**
   * 推进到下一阶段
   */
  advancePhase(currentPhase: GamePhase): void {
    const currentIndex = PHASE_SEQUENCE.indexOf(currentPhase);
    if (currentIndex === -1) return;

    const nextPhase = PHASE_SEQUENCE[currentIndex + 1];
    if (!nextPhase) return;

    this.previousPhase = currentPhase;

    const nextDuration = PHASE_DURATIONS[nextPhase] ?? 0;

    this.store.updateDayCycle({
      phase: nextPhase,
      phaseTimer: nextDuration,
    });

    // 触发阶段变更事件
    this.eventBus.emit(EventType.PhaseChanged, {
      oldPhase: currentPhase,
      newPhase: nextPhase,
    });

    // 特殊阶段处理
    switch (nextPhase) {
      case GamePhase.Closing:
        this.onClosing();
        break;
      case GamePhase.Management:
        this.onManagement();
        break;
    }
  }

  /**
   * 手动跳过准备阶段，直接进入早高峰
   */
  skipPreparation(): void {
    const state = this.store.getState();
    if (state.dayCycle.phase === GamePhase.Preparation) {
      this.advancePhase(GamePhase.Preparation);
    }
  }

  /**
   * 手动结束管理阶段，进入下一天
   */
  endManagement(): void {
    const state = this.store.getState();
    if (state.dayCycle.phase === GamePhase.Management) {
      this.advanceToNextDay();
    }
  }

  /**
   * 暂停/恢复日循环
   */
  setPaused(paused: boolean): void {
    this.isPaused = paused;
  }

  /**
   * 打烊结算处理
   */
  private onClosing(): void {
    const state = this.store.getState();
    const { dailyEarnings, dailyExpenses } = state.economy;
    const dailyProfit = dailyEarnings - dailyExpenses;

    // 计算当日满意度
    const { customersSatisfied, customersToday } = state.dayCycle;
    const satisfactionRate = customersToday > 0
      ? customersSatisfied / customersToday
      : 0;

    // 更新声誉
    const newSatisfactions = [...state.reputation.recentSatisfactions, satisfactionRate];
    if (newSatisfactions.length > 30) {
      newSatisfactions.shift();
    }

    // 根据满意度调整星级
    const avgSatisfaction = newSatisfactions.reduce((a, b) => a + b, 0) / newSatisfactions.length;
    let newStars = state.reputation.stars;
    if (avgSatisfaction >= 0.9 && newStars < 5) newStars = Math.min(5, newStars + 1);
    else if (avgSatisfaction >= 0.7 && newStars < 4) newStars = Math.min(4, newStars + 1);
    else if (avgSatisfaction < 0.4 && newStars > 1) newStars = Math.max(1, newStars - 1);

    this.store.updateReputation({
      recentSatisfactions: newSatisfactions,
      stars: newStars,
    });

    // 触发日结算事件
    this.eventBus.emit(EventType.DayEnded, {
      day: state.dayCycle.day,
      dailyEarnings,
      dailyExpenses,
      dailyProfit,
      satisfactionRate,
      customersSatisfied,
      customersToday,
    });

    // 自动进入管理阶段
    this.advancePhase(GamePhase.Closing);
  }

  /**
   * 管理阶段开始处理
   */
  private onManagement(): void {
    this.eventBus.emit(EventType.Toast, {
      message: '进入管理阶段 - 可以升级设备和雇佣员工',
      type: 'info',
    });
  }

  /**
   * 推进到下一天
   */
  private advanceToNextDay(): void {
    const state = this.store.getState();
    const nextDay = state.dayCycle.day + 1;

    // 重置每日统计
    this.store.updateDayCycle({
      day: nextDay,
      phase: GamePhase.Preparation,
      phaseTimer: PHASE_DURATIONS[GamePhase.Preparation],
      customersToday: 0,
      customersSatisfied: 0,
      customersLost: 0,
    });

    // 重置每日经济
    this.store.updateEconomy({
      dailyEarnings: 0,
      dailyExpenses: 0,
      dailyProfit: 0,
      ingredientCosts: 0,
      salaryCosts: 0,
    });

    // 触发新一天事件
    this.eventBus.emit(EventType.DayStarted, {
      day: nextDay,
    });

    // 自动保存
    this.eventBus.emit(EventType.GameSaved, {
      message: `第 ${state.dayCycle.day} 天自动保存完成`,
    });
  }

  /**
   * 获取当前阶段信息
   */
  getPhaseInfo(): {
    phase: GamePhaseType;
    timer: number;
    displayName: string;
    duration: number;
    isBusinessHours: boolean;
    spawnRateMultiplier: number;
  } {
    const state = this.store.getState();
    const phase = state.dayCycle.phase;
    return {
      phase,
      timer: state.dayCycle.phaseTimer,
      displayName: PHASE_DISPLAY_NAMES[phase] ?? phase,
      duration: PHASE_DURATIONS[phase] ?? 0,
      isBusinessHours: DayCycleSystem.isBusinessHours(phase),
      spawnRateMultiplier: DayCycleSystem.getCustomerSpawnRateMultiplier(phase),
    };
  }
}
