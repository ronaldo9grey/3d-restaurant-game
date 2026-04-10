// ==========================================
// 顾客有限状态机 (FSM)
// ==========================================

import {
  CustomerState,
  CustomerType,
} from '../types/index.ts';
import type {
  CustomerStateData,
  CustomerTypeStats,
  Vec3,
} from '../types/index.ts';
import { CUSTOMER_TYPE_STATS } from '../data/customers.ts';

// ==========================================
// 状态接口定义
// ==========================================

/** 状态上下文 - 提供给状态方法的外部信息 */
export interface StateContext {
  decorationLevel: number;     // 装修等级 (0-5)
  tableAssigned: boolean;      // 是否已分配餐桌
  orderTaken: boolean;         // 是否已点单
  foodReady: boolean;          // 食物是否已准备好
  paymentProcessed: boolean;   // 是否已处理付款
  foodQuality: number;         // 食物品质 (0-1)
}

/** 状态转换结果 */
export enum TransitionResult {
  None = 'none',
  Success = 'success',
  AngryLeave = 'angryLeave',
}

/** 单个状态的接口 */
export interface ICustomerState {
  /** 进入状态时调用 */
  enter(customer: CustomerStateData, ctx: StateContext): void;
  /** 每帧更新，返回转换结果 */
  update(customer: CustomerStateData, ctx: StateContext, dt: number): TransitionResult;
  /** 退出状态时调用 */
  exit(customer: CustomerStateData, ctx: StateContext): void;
}

// ==========================================
// 耐心值相关常量
// ==========================================

/** 各状态的耐心消耗速率 (每秒) */
const PATIENCE_DRAIN_RATES: Partial<Record<CustomerState, number>> = {
  [CustomerState.Queuing]: 2,
  [CustomerState.WaitingToOrder]: 3,
  [CustomerState.WaitingForFood]: 4,
  [CustomerState.BrowsingMenu]: 1,
  [CustomerState.WaitingToPay]: 1.5,
  [CustomerState.BeingSeated]: 0.5,
};

/** 装修等级对应的耐心恢复速率 (每秒) */
const DECORATION_PATIENCE_RECOVERY: Record<number, number> = {
  0: 0,
  1: 0.5,
  2: 1.0,
  3: 1.5,
  4: 2.0,
  5: 3.0,
};

/** 各状态的默认持续时间 (秒) */
const STATE_DURATIONS: Partial<Record<CustomerState, number>> = {
  [CustomerState.Spawning]: 1.0,
  [CustomerState.BeingSeated]: 2.0,
  [CustomerState.BrowsingMenu]: 5.0,
  [CustomerState.Eating]: 8.0,
  [CustomerState.WaitingToPay]: 3.0,
  [CustomerState.Leaving]: 3.0,
  [CustomerState.AngryLeaving]: 2.5,
};

// ==========================================
// 辅助函数
// ==========================================

/** 计算耐心变化 (消耗 - 恢复) */
function calculatePatienceDelta(state: CustomerState, decorationLevel: number, typeStats: CustomerTypeStats): number {
  const drainRate = PATIENCE_DRAIN_RATES[state] ?? 0;
  const recoveryRate = DECORATION_PATIENCE_RECOVERY[decorationLevel] ?? 0;
  return -(drainRate * typeStats.patienceDrain) + recoveryRate;
}

/** 检查耐心是否耗尽 */
function isPatienceExhausted(customer: CustomerStateData): boolean {
  return customer.patience <= 0;
}

/** 获取状态默认持续时间 */
function getStateDuration(state: CustomerState): number {
  return STATE_DURATIONS[state] ?? 0;
}

/** 计算满意度 (基于剩余耐心比例) */
function calculateSatisfaction(customer: CustomerStateData): number {
  const ratio = customer.patience / customer.maxPatience;
  return Math.max(0, Math.min(1, ratio));
}

// ==========================================
// 各状态实现
// ==========================================

/** Spawning - 顾客生成中 */
class SpawningState implements ICustomerState {
  enter(customer: CustomerStateData, _ctx: StateContext): void {
    customer.stateTimer = 0;
  }

  update(customer: CustomerStateData, _ctx: StateContext, dt: number): TransitionResult {
    customer.stateTimer += dt;
    if (customer.stateTimer >= getStateDuration(CustomerState.Spawning)) {
      return TransitionResult.Success;
    }
    return TransitionResult.None;
  }

  exit(_customer: CustomerStateData, _ctx: StateContext): void {
    // 无需清理
  }
}

/** WalkingToRestaurant - 走向餐厅 */
class WalkingToRestaurantState implements ICustomerState {
  enter(customer: CustomerStateData, _ctx: StateContext): void {
    customer.stateTimer = 0;
  }

  update(customer: CustomerStateData, _ctx: StateContext, dt: number): TransitionResult {
    customer.stateTimer += dt;

    // 检查是否到达目标位置
    const dx = customer.targetPosition.x - customer.position.x;
    const dz = customer.targetPosition.z - customer.position.z;
    const distance = Math.sqrt(dx * dx + dz * dz);

    if (distance < 0.3) {
      return TransitionResult.Success;
    }

    return TransitionResult.None;
  }

  exit(_customer: CustomerStateData, _ctx: StateContext): void {
    // 无需清理
  }
}

/** Queuing - 排队等候 */
class QueuingState implements ICustomerState {
  enter(customer: CustomerStateData, _ctx: StateContext): void {
    customer.stateTimer = 0;
  }

  update(customer: CustomerStateData, ctx: StateContext, dt: number): TransitionResult {
    customer.stateTimer += dt;

    // 耐心消耗
    const typeStats = CUSTOMER_TYPE_STATS[customer.type];
    const delta = calculatePatienceDelta(CustomerState.Queuing, ctx.decorationLevel, typeStats);
    customer.patience = Math.max(0, customer.patience + delta * dt);

    if (isPatienceExhausted(customer)) {
      return TransitionResult.AngryLeave;
    }

    // 如果分配了餐桌，进入就座流程
    if (ctx.tableAssigned) {
      return TransitionResult.Success;
    }

    return TransitionResult.None;
  }

  exit(_customer: CustomerStateData, _ctx: StateContext): void {
    // 无需清理
  }
}

/** BeingSeated - 被引导入座 */
class BeingSeatedState implements ICustomerState {
  enter(customer: CustomerStateData, _ctx: StateContext): void {
    customer.stateTimer = 0;
  }

  update(customer: CustomerStateData, ctx: StateContext, dt: number): TransitionResult {
    customer.stateTimer += dt;

    // 轻微耐心消耗
    const typeStats = CUSTOMER_TYPE_STATS[customer.type];
    const delta = calculatePatienceDelta(CustomerState.BeingSeated, ctx.decorationLevel, typeStats);
    customer.patience = Math.max(0, customer.patience + delta * dt);

    if (isPatienceExhausted(customer)) {
      return TransitionResult.AngryLeave;
    }

    // 检查是否到达座位
    const dx = customer.targetPosition.x - customer.position.x;
    const dz = customer.targetPosition.z - customer.position.z;
    const distance = Math.sqrt(dx * dx + dz * dz);

    if (distance < 0.3 || customer.stateTimer >= getStateDuration(CustomerState.BeingSeated)) {
      return TransitionResult.Success;
    }

    return TransitionResult.None;
  }

  exit(_customer: CustomerStateData, _ctx: StateContext): void {
    // 无需清理
  }
}

/** BrowsingMenu - 浏览菜单 */
class BrowsingMenuState implements ICustomerState {
  enter(customer: CustomerStateData, _ctx: StateContext): void {
    customer.stateTimer = 0;
  }

  update(customer: CustomerStateData, ctx: StateContext, dt: number): TransitionResult {
    customer.stateTimer += dt;

    // 轻微耐心消耗
    const typeStats = CUSTOMER_TYPE_STATS[customer.type];
    const delta = calculatePatienceDelta(CustomerState.BrowsingMenu, ctx.decorationLevel, typeStats);
    customer.patience = Math.max(0, customer.patience + delta * dt);

    if (isPatienceExhausted(customer)) {
      return TransitionResult.AngryLeave;
    }

    // 浏览时间结束或已点单
    const duration = getStateDuration(CustomerState.BrowsingMenu);
    if (customer.stateTimer >= duration || ctx.orderTaken) {
      return TransitionResult.Success;
    }

    return TransitionResult.None;
  }

  exit(_customer: CustomerStateData, _ctx: StateContext): void {
    // 无需清理
  }
}

/** WaitingToOrder - 等待服务员来点单 */
class WaitingToOrderState implements ICustomerState {
  enter(customer: CustomerStateData, _ctx: StateContext): void {
    customer.stateTimer = 0;
  }

  update(customer: CustomerStateData, ctx: StateContext, dt: number): TransitionResult {
    customer.stateTimer += dt;

    // 较快的耐心消耗
    const typeStats = CUSTOMER_TYPE_STATS[customer.type];
    const delta = calculatePatienceDelta(CustomerState.WaitingToOrder, ctx.decorationLevel, typeStats);
    customer.patience = Math.max(0, customer.patience + delta * dt);

    if (isPatienceExhausted(customer)) {
      return TransitionResult.AngryLeave;
    }

    // 服务员来点单了
    if (ctx.orderTaken) {
      return TransitionResult.Success;
    }

    return TransitionResult.None;
  }

  exit(_customer: CustomerStateData, _ctx: StateContext): void {
    // 无需清理
  }
}

/** WaitingForFood - 等待食物 */
class WaitingForFoodState implements ICustomerState {
  enter(customer: CustomerStateData, _ctx: StateContext): void {
    customer.stateTimer = 0;
  }

  update(customer: CustomerStateData, ctx: StateContext, dt: number): TransitionResult {
    customer.stateTimer += dt;

    // 最快的耐心消耗
    const typeStats = CUSTOMER_TYPE_STATS[customer.type];
    const delta = calculatePatienceDelta(CustomerState.WaitingForFood, ctx.decorationLevel, typeStats);
    customer.patience = Math.max(0, customer.patience + delta * dt);

    if (isPatienceExhausted(customer)) {
      return TransitionResult.AngryLeave;
    }

    // 食物准备好了
    if (ctx.foodReady) {
      return TransitionResult.Success;
    }

    return TransitionResult.None;
  }

  exit(_customer: CustomerStateData, _ctx: StateContext): void {
    // 无需清理
  }
}

/** Eating - 用餐中 */
class EatingState implements ICustomerState {
  enter(customer: CustomerStateData, ctx: StateContext): void {
    customer.stateTimer = 0;
    // 用餐时根据食物品质恢复一些满意度
    const qualityBonus = ctx.foodQuality * 20;
    customer.satisfaction = Math.min(1, customer.satisfaction + qualityBonus / 100);
  }

  update(customer: CustomerStateData, _ctx: StateContext, dt: number): TransitionResult {
    customer.stateTimer += dt;

    // 用餐时不消耗耐心，反而略微恢复
    const recoveryRate = DECORATION_PATIENCE_RECOVERY[_ctx.decorationLevel] ?? 0;
    customer.patience = Math.min(
      customer.maxPatience,
      customer.patience + (recoveryRate + 0.5) * dt
    );

    const duration = getStateDuration(CustomerState.Eating);
    if (customer.stateTimer >= duration) {
      return TransitionResult.Success;
    }

    return TransitionResult.None;
  }

  exit(customer: CustomerStateData, _ctx: StateContext): void {
    // 用餐结束，计算最终满意度
    customer.satisfaction = calculateSatisfaction(customer);
  }
}

/** WaitingToPay - 等待结账 */
class WaitingToPayState implements ICustomerState {
  enter(customer: CustomerStateData, _ctx: StateContext): void {
    customer.stateTimer = 0;
  }

  update(customer: CustomerStateData, ctx: StateContext, dt: number): TransitionResult {
    customer.stateTimer += dt;

    // 轻微耐心消耗
    const typeStats = CUSTOMER_TYPE_STATS[customer.type];
    const delta = calculatePatienceDelta(CustomerState.WaitingToPay, ctx.decorationLevel, typeStats);
    customer.patience = Math.max(0, customer.patience + delta * dt);

    if (isPatienceExhausted(customer)) {
      return TransitionResult.AngryLeave;
    }

    // 付款已处理
    if (ctx.paymentProcessed) {
      return TransitionResult.Success;
    }

    return TransitionResult.None;
  }

  exit(_customer: CustomerStateData, _ctx: StateContext): void {
    // 无需清理
  }
}

/** Leaving - 正常离开 */
class LeavingState implements ICustomerState {
  enter(customer: CustomerStateData, _ctx: StateContext): void {
    customer.stateTimer = 0;
  }

  update(customer: CustomerStateData, _ctx: StateContext, dt: number): TransitionResult {
    customer.stateTimer += dt;

    // 检查是否走出餐厅范围
    const dx = customer.targetPosition.x - customer.position.x;
    const dz = customer.targetPosition.z - customer.position.z;
    const distance = Math.sqrt(dx * dx + dz * dz);

    if (distance < 0.5 || customer.stateTimer >= getStateDuration(CustomerState.Leaving)) {
      return TransitionResult.Success;
    }

    return TransitionResult.None;
  }

  exit(_customer: CustomerStateData, _ctx: StateContext): void {
    // 无需清理
  }
}

/** AngryLeaving - 愤怒离开 */
class AngryLeavingState implements ICustomerState {
  enter(customer: CustomerStateData, _ctx: StateContext): void {
    customer.stateTimer = 0;
    customer.satisfaction = 0;
  }

  update(customer: CustomerStateData, _ctx: StateContext, dt: number): TransitionResult {
    customer.stateTimer += dt;

    // 检查是否走出餐厅范围
    const dx = customer.targetPosition.x - customer.position.x;
    const dz = customer.targetPosition.z - customer.position.z;
    const distance = Math.sqrt(dx * dx + dz * dz);

    if (distance < 0.5 || customer.stateTimer >= getStateDuration(CustomerState.AngryLeaving)) {
      return TransitionResult.Success;
    }

    return TransitionResult.None;
  }

  exit(_customer: CustomerStateData, _ctx: StateContext): void {
    // 无需清理
  }
}

// ==========================================
// 状态机映射表
// ==========================================

const STATE_INSTANCES: Record<CustomerState, ICustomerState> = {
  [CustomerState.Spawning]: new SpawningState(),
  [CustomerState.WalkingToRestaurant]: new WalkingToRestaurantState(),
  [CustomerState.Queuing]: new QueuingState(),
  [CustomerState.BeingSeated]: new BeingSeatedState(),
  [CustomerState.BrowsingMenu]: new BrowsingMenuState(),
  [CustomerState.WaitingToOrder]: new WaitingToOrderState(),
  [CustomerState.WaitingForFood]: new WaitingForFoodState(),
  [CustomerState.Eating]: new EatingState(),
  [CustomerState.WaitingToPay]: new WaitingToPayState(),
  [CustomerState.Leaving]: new LeavingState(),
  [CustomerState.AngryLeaving]: new AngryLeavingState(),
};

// ==========================================
// 状态转换表
// ==========================================

/** 正常转换路径 */
const NORMAL_TRANSITIONS: Record<CustomerState, CustomerState> = {
  [CustomerState.Spawning]: CustomerState.WalkingToRestaurant,
  [CustomerState.WalkingToRestaurant]: CustomerState.Queuing,
  [CustomerState.Queuing]: CustomerState.BeingSeated,
  [CustomerState.BeingSeated]: CustomerState.BrowsingMenu,
  [CustomerState.BrowsingMenu]: CustomerState.WaitingToOrder,
  [CustomerState.WaitingToOrder]: CustomerState.WaitingForFood,
  [CustomerState.WaitingForFood]: CustomerState.Eating,
  [CustomerState.Eating]: CustomerState.WaitingToPay,
  [CustomerState.WaitingToPay]: CustomerState.Leaving,
  [CustomerState.Leaving]: CustomerState.Leaving,     // 终态
  [CustomerState.AngryLeaving]: CustomerState.AngryLeaving, // 终态
};

// ==========================================
// 顾客有限状态机
// ==========================================

export class CustomerFSM {
  private currentState: ICustomerState;
  private currentStateName: CustomerState;

  constructor(initialState: CustomerState = CustomerState.Spawning) {
    this.currentStateName = initialState;
    this.currentState = STATE_INSTANCES[initialState];
  }

  /** 获取当前状态名称 */
  getState(): CustomerState {
    return this.currentStateName;
  }

  /** 获取当前状态实例 */
  getStateInstance(): ICustomerState {
    return this.currentState;
  }

  /**
   * 更新状态机
   * @returns 新状态名称，如果没有转换则为 null
   */
  update(customer: CustomerStateData, ctx: StateContext, dt: number): CustomerState | null {
    const result = this.currentState.update(customer, ctx, dt);

    switch (result) {
      case TransitionResult.Success:
        return this.transitionTo(customer, ctx, NORMAL_TRANSITIONS[this.currentStateName]);

      case TransitionResult.AngryLeave:
        return this.transitionTo(customer, ctx, CustomerState.AngryLeaving);

      case TransitionResult.None:
      default:
        return null;
    }
  }

  /**
   * 强制转换到指定状态（外部触发）
   */
  forceTransition(customer: CustomerStateData, ctx: StateContext, newState: CustomerState): void {
    this.transitionTo(customer, ctx, newState);
  }

  /**
   * 执行状态转换
   */
  private transitionTo(
    customer: CustomerStateData,
    ctx: StateContext,
    newState: CustomerState
  ): CustomerState {
    // 终态不再转换
    if (
      this.currentStateName === CustomerState.Leaving ||
      this.currentStateName === CustomerState.AngryLeaving
    ) {
      return this.currentStateName;
    }

    // 退出当前状态
    this.currentState.exit(customer, ctx);

    // 进入新状态
    this.currentStateName = newState;
    this.currentState = STATE_INSTANCES[newState];
    customer.state = newState;
    this.currentState.enter(customer, ctx);

    return newState;
  }

  /**
   * 检查是否为终态
   */
  isTerminal(): boolean {
    return (
      this.currentStateName === CustomerState.Leaving ||
      this.currentStateName === CustomerState.AngryLeaving
    );
  }

  /**
   * 检查顾客是否正在用餐（已入座且未离开）
   */
  isDining(): boolean {
    return (
      this.currentStateName === CustomerState.BeingSeated ||
      this.currentStateName === CustomerState.BrowsingMenu ||
      this.currentStateName === CustomerState.WaitingToOrder ||
      this.currentStateName === CustomerState.WaitingForFood ||
      this.currentStateName === CustomerState.Eating ||
      this.currentStateName === CustomerState.WaitingToPay
    );
  }

  /**
   * 获取指定状态的耐心消耗速率
   */
  static getPatienceDrainRate(state: CustomerState): number {
    return PATIENCE_DRAIN_RATES[state] ?? 0;
  }

  /**
   * 获取装修等级的耐心恢复速率
   */
  static getDecorationRecovery(decorationLevel: number): number {
    return DECORATION_PATIENCE_RECOVERY[decorationLevel] ?? 0;
  }

  /**
   * 创建默认的状态上下文
   */
  static createContext(overrides?: Partial<StateContext>): StateContext {
    return {
      decorationLevel: 0,
      tableAssigned: false,
      orderTaken: false,
      foodReady: false,
      paymentProcessed: false,
      foodQuality: 0.5,
      ...overrides,
    };
  }
}
