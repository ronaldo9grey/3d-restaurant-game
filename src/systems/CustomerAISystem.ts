// ==========================================
// 顾客 AI 管理系统
// ==========================================

import {
  CustomerState,
  CustomerType,
  GamePhase,
  EventType,
} from '../types/index.ts';
import type {
  CustomerStateData,
  CustomerTypeStats,
  TableState,
  Vec3,
} from '../types/index.ts';
import { GameStore } from '../core/GameStore.ts';
import { EventBus } from '../core/EventBus.ts';
import { CUSTOMER_TYPE_STATS, randomCustomerType } from '../data/customers.ts';
import { CustomerFSM } from '../ai/CustomerFSM.ts';
import type { StateContext } from '../ai/CustomerFSM.ts';
import { Pathfinding } from '../ai/Pathfinding.ts';
import type { Obstacle } from '../ai/Pathfinding.ts';

// ==========================================
// 配置常量
// ==========================================

/** 顾客生成配置 */
interface SpawnConfig {
  /** 基础生成间隔 (秒) */
  baseInterval: number;
  /** 高峰期间生成间隔 (秒) */
  rushInterval: number;
  /** 休息期间生成间隔 (秒) */
  breakInterval: number;
  /** 每波最大顾客数 */
  waveMaxCustomers: number;
  /** 同时在场最大顾客数 */
  maxConcurrentCustomers: number;
  /** 队列最大长度 */
  maxQueueLength: number;
}

const DEFAULT_SPAWN_CONFIG: SpawnConfig = {
  baseInterval: 8,
  rushInterval: 4,
  breakInterval: 15,
  waveMaxCustomers: 5,
  maxConcurrentCustomers: 20,
  maxQueueLength: 8,
};

/** 餐厅入口位置 */
const RESTAURANT_ENTRANCE: Vec3 = { x: 0, y: 0, z: -8 };

/** 顾客离开的目标位置 */
const EXIT_POSITION: Vec3 = { x: 0, y: 0, z: -12 };

/** 顾客生成位置范围 */
const SPAWN_POSITIONS: Vec3[] = [
  { x: -6, y: 0, z: -12 },
  { x: -3, y: 0, z: -12 },
  { x: 0, y: 0, z: -12 },
  { x: 3, y: 0, z: -12 },
  { x: 6, y: 0, z: -12 },
];

/** 队列等待位置 */
const QUEUE_POSITIONS: Vec3[] = [
  { x: -1.5, y: 0, z: -6 },
  { x: 0, y: 0, z: -6 },
  { x: 1.5, y: 0, z: -6 },
  { x: -1.5, y: 0, z: -4.5 },
  { x: 0, y: 0, z: -4.5 },
  { x: 1.5, y: 0, z: -4.5 },
  { x: -1.5, y: 0, z: -3 },
  { x: 0, y: 0, z: -3 },
  { x: 1.5, y: 0, z: -3 },
  { x: -1.5, y: 0, z: -1.5 },
  { x: 0, y: 0, z: -1.5 },
  { x: 1.5, y: 0, z: -1.5 },
];

// ==========================================
// 队列管理器
// ==========================================

interface QueueGroup {
  id: string;
  positions: Vec3[];
  customers: string[];  // 顾客 ID 列表
}

class QueueManager {
  private queues: QueueGroup[] = [];

  constructor() {
    // 初始化默认队列
    this.queues.push({
      id: 'default',
      positions: QUEUE_POSITIONS,
      customers: [],
    });
  }

  /**
   * 获取最短队列
   */
  getShortestQueue(): QueueGroup {
    let shortest = this.queues[0];
    for (const queue of this.queues) {
      if (queue.customers.length < shortest.customers.length) {
        shortest = queue;
      }
    }
    return shortest;
  }

  /**
   * 将顾客加入最短队列
   * @returns 分配的队列位置，如果队列已满则返回 null
   */
  enqueue(customerId: string): Vec3 | null {
    const queue = this.getShortestQueue();
    if (queue.customers.length >= queue.positions.length) {
      return null;
    }
    queue.customers.push(customerId);
    const positionIndex = queue.customers.length - 1;
    return { ...queue.positions[positionIndex] };
  }

  /**
   * 将顾客从队列中移除
   */
  dequeue(customerId: string): void {
    for (const queue of this.queues) {
      const index = queue.customers.indexOf(customerId);
      if (index >= 0) {
        queue.customers.splice(index, 1);
        // 更新队列中剩余顾客的位置
        this.updateQueuePositions(queue);
        return;
      }
    }
  }

  /**
   * 更新队列中顾客的位置分配
   */
  private updateQueuePositions(queue: QueueGroup): void {
    // 位置会在 CustomerAISystem 中通过 getQueuePosition 查询
  }

  /**
   * 获取顾客在队列中的位置
   */
  getQueuePosition(customerId: string): Vec3 | null {
    for (const queue of this.queues) {
      const index = queue.customers.indexOf(customerId);
      if (index >= 0 && index < queue.positions.length) {
        return { ...queue.positions[index] };
      }
    }
    return null;
  }

  /**
   * 获取队列中下一个顾客
   */
  getNextInQueue(queueId?: string): string | null {
    const queue = queueId
      ? this.queues.find(q => q.id === queueId)
      : this.getShortestQueue();
    if (!queue || queue.customers.length === 0) {
      return null;
    }
    return queue.customers[0];
  }

  /**
   * 获取队列长度
   */
  getQueueLength(queueId?: string): number {
    const queue = queueId
      ? this.queues.find(q => q.id === queueId)
      : this.queues[0];
    return queue ? queue.customers.length : 0;
  }

  /**
   * 获取总排队人数
   */
  getTotalQueued(): number {
    return this.queues.reduce((sum, q) => sum + q.customers.length, 0);
  }

  /**
   * 检查顾客是否在队列中
   */
  isInQueue(customerId: string): boolean {
    return this.queues.some(q => q.customers.includes(customerId));
  }

  /**
   * 添加新队列
   */
  addQueue(id: string, positions: Vec3[]): void {
    if (!this.queues.find(q => q.id === id)) {
      this.queues.push({ id, positions, customers: [] });
    }
  }

  /**
   * 清空所有队列
   */
  clearAll(): void {
    for (const queue of this.queues) {
      queue.customers = [];
    }
  }
}

// ==========================================
// 顾客 AI 系统
// ==========================================

export class CustomerAISystem {
  private store: GameStore;
  private eventBus: EventBus;
  private pathfinding: Pathfinding;
  private queueManager: QueueManager;
  private spawnConfig: SpawnConfig;

  /** 顾客 ID 到 FSM 的映射 */
  private customerFSMs: Map<string, CustomerFSM> = new Map();

  /** 顾客 ID 到点单状态的映射 */
  private customerOrderStatus: Map<string, boolean> = new Map();

  /** 顾客 ID 到食物准备状态的映射 */
  private customerFoodStatus: Map<string, boolean> = new Map();

  /** 顾客 ID 到付款状态的映射 */
  private customerPaymentStatus: Map<string, boolean> = new Map();

  /** 顾客 ID 到食物品质的映射 */
  private customerFoodQuality: Map<string, number> = new Map();

  /** 生成计时器 */
  private spawnTimer: number = 0;

  /** 波次生成相关 */
  private waveTimer: number = 0;
  private waveCustomerCount: number = 0;
  private isWaveSpawning: boolean = false;

  /** 顾客 ID 计数器 */
  private customerIdCounter: number = 0;

  /** 装修等级缓存 */
  private cachedDecorationLevel: number = 0;

  /** 系统是否已初始化 */
  private initialized: boolean = false;

  constructor(store: GameStore, eventBus: EventBus) {
    this.store = store;
    this.eventBus = eventBus;
    this.pathfinding = new Pathfinding();
    this.queueManager = new QueueManager();
    this.spawnConfig = { ...DEFAULT_SPAWN_CONFIG };
  }

  // ==========================================
  // 初始化
  // ==========================================

  /**
   * 初始化系统，设置事件监听
   */
  initialize(): void {
    if (this.initialized) return;

    // 监听食物完成事件
    this.eventBus.on(EventType.CookingCompleted, (event) => {
      const data = event.data as { customerId?: string; quality?: number };
      if (data?.customerId) {
        this.customerFoodStatus.set(data.customerId, true);
        if (data.quality !== undefined) {
          this.customerFoodQuality.set(data.customerId, data.quality);
        }
      }
    });

    // 监听点单完成事件
    this.eventBus.on(EventType.CustomerOrdered, (event) => {
      const data = event.data as { customerId: string };
      if (data?.customerId) {
        this.customerOrderStatus.set(data.customerId, true);
      }
    });

    // 监听付款完成事件
    this.eventBus.on(EventType.CustomerPaid, (event) => {
      const data = event.data as { customerId: string };
      if (data?.customerId) {
        this.customerPaymentStatus.set(data.customerId, true);
      }
    });

    this.initialized = true;
  }

  /**
   * 设置障碍物
   */
  setObstacles(obstacles: Obstacle[]): void {
    this.pathfinding.setObstacles(obstacles);
  }

  /**
   * 更新生成配置
   */
  setSpawnConfig(config: Partial<SpawnConfig>): void {
    this.spawnConfig = { ...this.spawnConfig, ...config };
  }

  // ==========================================
  // 主更新循环
  // ==========================================

  /**
   * 每帧更新
   * @param dt 时间增量 (秒)
   */
  update(dt: number): void {
    if (!this.initialized) return;

    const state = this.store.getState();
    const phase = state.dayCycle.phase;

    // 只在营业阶段生成顾客
    if (this.isBusinessPhase(phase)) {
      this.updateSpawning(state.dayCycle.day, phase, dt);
    }

    // 更新所有顾客
    this.updateAllCustomers(dt);

    // 处理已完成的顾客（离开/愤怒离开）
    this.cleanupFinishedCustomers();
  }

  // ==========================================
  // 顾客生成
  // ==========================================

  /**
   * 更新生成逻辑
   */
  private updateSpawning(day: number, phase: GamePhase, dt: number): void {
    const state = this.store.getState();
    const currentCustomers = state.customers.length;

    // 检查是否达到最大并发数
    if (currentCustomers >= this.spawnConfig.maxConcurrentCustomers) {
      return;
    }

    // 检查队列是否已满
    if (this.queueManager.getTotalQueued() >= this.spawnConfig.maxQueueLength) {
      return;
    }

    // 获取当前阶段的生成间隔
    const interval = this.getSpawnInterval(phase);

    // 波次生成逻辑（高峰期间）
    if (this.isRushPhase(phase)) {
      this.updateWaveSpawning(day, interval, dt);
    } else {
      // 非高峰期间使用普通间隔生成
      this.spawnTimer += dt;
      if (this.spawnTimer >= interval) {
        this.spawnTimer = 0;
        this.spawnCustomer(day);
      }
    }
  }

  /**
   * 波次生成更新（高峰期间）
   */
  private updateWaveSpawning(day: number, interval: number, dt: number): void {
    if (!this.isWaveSpawning) {
      this.waveTimer += dt;
      if (this.waveTimer >= interval) {
        // 开始新一波
        this.waveTimer = 0;
        this.isWaveSpawning = true;
        this.waveCustomerCount = 0;
      }
    } else {
      // 波次生成中，快速连续生成
      this.waveTimer += dt;
      const waveInterval = interval * 0.4; // 波次内间隔更短
      if (this.waveTimer >= waveInterval) {
        this.waveTimer = 0;
        this.spawnCustomer(day);
        this.waveCustomerCount++;

        if (this.waveCustomerCount >= this.spawnConfig.waveMaxCustomers) {
          this.isWaveSpawning = false;
          this.waveTimer = 0;
        }
      }
    }
  }

  /**
   * 生成一个新顾客
   */
  private spawnCustomer(day: number): void {
    // 随机选择顾客类型
    const type = randomCustomerType(day);
    const typeStats = CUSTOMER_TYPE_STATS[type];

    // 随机选择生成位置
    const spawnPos = SPAWN_POSITIONS[Math.floor(Math.random() * SPAWN_POSITIONS.length)];

    // 创建顾客 ID
    this.customerIdCounter++;
    const id = `customer_${this.customerIdCounter}`;

    // 创建顾客数据
    const customer: CustomerStateData = {
      id,
      type,
      state: CustomerState.Spawning,
      position: { ...spawnPos },
      targetPosition: { ...RESTAURANT_ENTRANCE },
      patience: typeStats.patience,
      maxPatience: typeStats.patience,
      order: null,
      tableId: null,
      satisfaction: 0.5,
      tipAmount: 0,
      stateTimer: 0,
    };

    // 创建 FSM
    const fsm = new CustomerFSM(CustomerState.Spawning);
    this.customerFSMs.set(id, fsm);

    // 初始化状态标记
    this.customerOrderStatus.set(id, false);
    this.customerFoodStatus.set(id, false);
    this.customerPaymentStatus.set(id, false);
    this.customerFoodQuality.set(id, 0.5);

    // 添加到游戏状态
    this.store.addCustomer(customer);

    // 更新日计数
    const currentState = this.store.getState();
    this.store.updateDayCycle({
      customersToday: currentState.dayCycle.customersToday + 1,
    });
  }

  /**
   * 获取当前阶段的生成间隔
   */
  private getSpawnInterval(phase: GamePhase): number {
    if (this.isRushPhase(phase)) {
      return this.spawnConfig.rushInterval;
    }
    if (phase === GamePhase.Break) {
      return this.spawnConfig.breakInterval;
    }
    return this.spawnConfig.baseInterval;
  }

  /**
   * 判断是否为高峰阶段
   */
  private isRushPhase(phase: GamePhase): boolean {
    return phase === GamePhase.MorningRush || phase === GamePhase.EveningRush;
  }

  /**
   * 判断是否为营业阶段
   */
  private isBusinessPhase(phase: GamePhase): boolean {
    return (
      phase === GamePhase.MorningRush ||
      phase === GamePhase.Break ||
      phase === GamePhase.EveningRush
    );
  }

  // ==========================================
  // 顾客更新
  // ==========================================

  /**
   * 更新所有顾客
   */
  private updateAllCustomers(dt: number): void {
    const state = this.store.getState();
    const decorationLevel = this.calculateDecorationLevel(state);

    for (const customer of state.customers) {
      this.updateSingleCustomer(customer, decorationLevel, dt);
    }
  }

  /**
   * 更新单个顾客
   */
  private updateSingleCustomer(
    customer: CustomerStateData,
    decorationLevel: number,
    dt: number
  ): void {
    const fsm = this.customerFSMs.get(customer.id);
    if (!fsm) return;

    // 构建状态上下文
    const ctx = this.buildStateContext(customer, decorationLevel);

    // 处理移动（行走状态）
    if (this.shouldMove(customer.state)) {
      const isAngry = customer.state === CustomerState.AngryLeaving;
      const result = this.pathfinding.moveToward(customer, dt, isAngry);
      this.store.updateCustomer(customer.id, { position: result.position });
    }

    // 更新 FSM
    const newState = fsm.update(customer, ctx, dt);

    // 自动付款：WaitingToPay 状态下等待 2 秒后自动处理付款，模拟服务员自动收银
    if (customer.state === CustomerState.WaitingToPay && customer.stateTimer >= 2.0) {
      this.customerPaymentStatus.set(customer.id, true);
    }

    if (newState !== null) {
      // 状态发生了转换，处理转换后的逻辑
      this.handleStateTransition(customer, newState);
    }
  }

  /**
   * 判断顾客在当前状态是否需要移动
   */
  private shouldMove(state: CustomerState): boolean {
    return (
      state === CustomerState.WalkingToRestaurant ||
      state === CustomerState.BeingSeated ||
      state === CustomerState.Leaving ||
      state === CustomerState.AngryLeaving
    );
  }

  /**
   * 构建状态上下文
   */
  private buildStateContext(customer: CustomerStateData, decorationLevel: number): StateContext {
    return {
      decorationLevel,
      tableAssigned: customer.tableId !== null,
      orderTaken: this.customerOrderStatus.get(customer.id) ?? false,
      foodReady: this.customerFoodStatus.get(customer.id) ?? false,
      paymentProcessed: this.customerPaymentStatus.get(customer.id) ?? false,
      foodQuality: this.customerFoodQuality.get(customer.id) ?? 0.5,
    };
  }

  /**
   * 处理状态转换后的逻辑
   */
  private handleStateTransition(customer: CustomerStateData, newState: CustomerState): void {
    switch (newState) {
      case CustomerState.WalkingToRestaurant:
        // 走向餐厅入口
        this.store.updateCustomer(customer.id, {
          targetPosition: { ...RESTAURANT_ENTRANCE },
        });
        break;

      case CustomerState.Queuing: {
        // 加入队列
        const queuePos = this.queueManager.enqueue(customer.id);
        if (queuePos) {
          this.store.updateCustomer(customer.id, {
            targetPosition: queuePos,
          });
        } else {
          // 队列已满，直接愤怒离开
          const fsm = this.customerFSMs.get(customer.id);
          if (fsm) {
            fsm.forceTransition(customer, CustomerFSM.createContext(), CustomerState.AngryLeaving);
            this.store.updateCustomer(customer.id, {
              targetPosition: { ...EXIT_POSITION },
            });
          }
        }
        break;
      }

      case CustomerState.BeingSeated: {
        // 从队列中移除
        this.queueManager.dequeue(customer.id);

        // 分配餐桌
        const table = this.findAvailableTable(customer.type);
        if (table) {
          this.assignTable(customer.id, table.id);
          this.store.updateCustomer(customer.id, {
            targetPosition: { ...table.position },
          });
        } else {
          // 没有可用餐桌，重新排队
          const fsm = this.customerFSMs.get(customer.id);
          if (fsm) {
            fsm.forceTransition(customer, CustomerFSM.createContext(), CustomerState.Queuing);
            const queuePos = this.queueManager.enqueue(customer.id);
            if (queuePos) {
              this.store.updateCustomer(customer.id, {
                targetPosition: queuePos,
              });
            }
          }
        }
        break;
      }

      case CustomerState.WaitingToOrder:
        // 等待服务员来点单，发出事件通知
        this.eventBus.emit(EventType.CustomerSeated, {
          customerId: customer.id,
          tableId: customer.tableId,
        });
        break;

      case CustomerState.WaitingForFood:
        // 已点单，发出事件通知厨房
        this.eventBus.emit(EventType.CustomerOrdered, {
          customerId: customer.id,
          tableId: customer.tableId,
          order: customer.order,
        });
        break;

      case CustomerState.Eating:
        // 食物已上桌，发出事件
        this.eventBus.emit(EventType.CustomerServed, {
          customerId: customer.id,
          tableId: customer.tableId,
        });
        break;

      case CustomerState.WaitingToPay:
        // 用餐完毕，等待结账
        // 发出事件通知可以手动处理付款
        this.eventBus.emit(EventType.CustomerServed, {
          customerId: customer.id,
          tableId: customer.tableId,
          action: 'ready_to_pay',
        });
        break;

      case CustomerState.Leaving: {
        // 正常离开
        this.releaseTable(customer.id);
        this.calculateAndProcessPayment(customer);
        this.store.updateCustomer(customer.id, {
          targetPosition: { ...EXIT_POSITION },
        });

        const currentState = this.store.getState();
        this.store.updateDayCycle({
          customersSatisfied: currentState.dayCycle.customersSatisfied + 1,
        });
        break;
      }

      case CustomerState.AngryLeaving: {
        // 愤怒离开
        this.releaseTable(customer.id);
        this.queueManager.dequeue(customer.id);
        this.store.updateCustomer(customer.id, {
          targetPosition: { ...EXIT_POSITION },
          satisfaction: 0,
        });

        this.eventBus.emit(EventType.CustomerAngryLeft, {
          customerId: customer.id,
        });

        const currentState = this.store.getState();
        this.store.updateDayCycle({
          customersLost: currentState.dayCycle.customersLost + 1,
        });
        break;
      }
    }
  }

  // ==========================================
  // 餐桌管理
  // ==========================================

  /**
   * 查找可用餐桌
   */
  findAvailableTable(customerType: CustomerType): TableState | null {
    const state = this.store.getState();
    const typeStats = CUSTOMER_TYPE_STATS[customerType];
    const requiredCapacity = typeStats.orderSize;

    // 查找容量足够且可用的餐桌
    const availableTables = state.tables.filter(
      t => t.isAvailable && t.capacity >= requiredCapacity
    );

    if (availableTables.length === 0) return null;

    // 优先选择容量最匹配的餐桌（避免大桌坐少数人）
    availableTables.sort((a, b) => a.capacity - b.capacity);
    return availableTables[0];
  }

  /**
   * 分配餐桌给顾客
   */
  private assignTable(customerId: string, tableId: string): void {
    // 更新餐桌状态
    const state = this.store.getState();
    const table = state.tables.find(t => t.id === tableId);
    if (!table) return;

    this.store.updateTable(tableId, {
      isAvailable: false,
      currentCustomers: [...table.currentCustomers, customerId],
    });

    // 更新顾客状态
    this.store.updateCustomer(customerId, { tableId });
  }

  /**
   * 释放餐桌
   */
  private releaseTable(customerId: string): void {
    const state = this.store.getState();
    const customer = state.customers.find(c => c.id === customerId);
    if (!customer || !customer.tableId) return;

    const table = state.tables.find(t => t.id === customer.tableId);
    if (!table) return;

    const remainingCustomers = table.currentCustomers.filter(id => id !== customerId);

    this.store.updateTable(customer.tableId, {
      isAvailable: remainingCustomers.length === 0,
      currentCustomers: remainingCustomers,
    });

    this.store.updateCustomer(customerId, { tableId: null });
  }

  // ==========================================
  // 支付处理
  // ==========================================

  /**
   * 计算并处理顾客付款
   */
  private calculateAndProcessPayment(customer: CustomerStateData): void {
    const typeStats = CUSTOMER_TYPE_STATS[customer.type];

    // 基础消费（基于满意度）
    const basePayment = 20 * typeStats.spendingMultiplier;
    const satisfactionMultiplier = 0.5 + customer.satisfaction * 0.5;
    const totalPayment = basePayment * satisfactionMultiplier;

    // 小费计算
    const tipRate = typeStats.tipMultiplier * customer.satisfaction * 0.2;
    const tip = totalPayment * tipRate;

    // 更新顾客数据
    this.store.updateCustomer(customer.id, {
      tipAmount: tip,
    });

    // 更新经济状态
    const currentState = this.store.getState();
    this.store.updateEconomy({
      money: currentState.economy.money + Math.floor(totalPayment + tip),
      dailyEarnings: currentState.economy.dailyEarnings + Math.floor(totalPayment + tip),
      totalEarnings: currentState.economy.totalEarnings + Math.floor(totalPayment + tip),
    });

    // 发出付款事件
    this.eventBus.emit(EventType.CustomerPaid, {
      customerId: customer.id,
      payment: Math.floor(totalPayment),
      tip: Math.floor(tip),
      satisfaction: customer.satisfaction,
    });
  }

  // ==========================================
  // 装修等级计算
  // ==========================================

  /**
   * 根据已购买的装修升级计算装修等级
   */
  private calculateDecorationLevel(state: { upgrades: { purchased: Record<string, number> } }): number {
    // 装修相关升级 ID 前缀
    const decorationUpgradeIds = [
      'comfortable_seats',
      'wall_paintings',
      'aquarium',
      'music_system',
    ];

    let level = 0;
    for (const upgradeId of decorationUpgradeIds) {
      if (state.upgrades.purchased[upgradeId]) {
        level++;
      }
    }

    return Math.min(5, level);
  }

  // ==========================================
  // 清理
  // ==========================================

  /**
   * 清理已完成的顾客（离开/愤怒离开且动画结束）
   */
  private cleanupFinishedCustomers(): void {
    const state = this.store.getState();
    const toRemove: string[] = [];

    for (const customer of state.customers) {
      const fsm = this.customerFSMs.get(customer.id);
      if (!fsm) continue;

      // 终态且计时器超时，可以移除
      if (fsm.isTerminal() && customer.stateTimer > 3) {
        toRemove.push(customer.id);
      }
    }

    for (const id of toRemove) {
      this.removeCustomer(id);
    }
  }

  /**
   * 完全移除顾客及其相关数据
   */
  private removeCustomer(customerId: string): void {
    this.customerFSMs.delete(customerId);
    this.customerOrderStatus.delete(customerId);
    this.customerFoodStatus.delete(customerId);
    this.customerPaymentStatus.delete(customerId);
    this.customerFoodQuality.delete(customerId);
    this.queueManager.dequeue(customerId);
    this.store.removeCustomer(customerId);
  }

  // ==========================================
  // 外部接口
  // ==========================================

  /**
   * 手动为顾客点单（由服务员系统调用）
   */
  takeOrder(customerId: string, recipeId: string): boolean {
    const fsm = this.customerFSMs.get(customerId);
    if (!fsm) return false;

    const state = this.store.getState();
    const customer = state.customers.find(c => c.id === customerId);
    if (!customer) return false;

    if (customer.state !== CustomerState.WaitingToOrder && customer.state !== CustomerState.BrowsingMenu) {
      return false;
    }

    this.customerOrderStatus.set(customerId, true);
    this.store.updateCustomer(customerId, { order: recipeId });

    return true;
  }

  /**
   * 手动为顾客上菜（由厨房系统调用）
   */
  serveFood(customerId: string, quality: number): boolean {
    const fsm = this.customerFSMs.get(customerId);
    if (!fsm) return false;

    const state = this.store.getState();
    const customer = state.customers.find(c => c.id === customerId);
    if (!customer || customer.state !== CustomerState.WaitingForFood) {
      return false;
    }

    this.customerFoodStatus.set(customerId, true);
    this.customerFoodQuality.set(customerId, quality);

    return true;
  }

  /**
   * 手动处理顾客付款（由收银系统调用）
   */
  processPayment(customerId: string): boolean {
    const fsm = this.customerFSMs.get(customerId);
    if (!fsm) return false;

    const state = this.store.getState();
    const customer = state.customers.find(c => c.id === customerId);
    if (!customer || customer.state !== CustomerState.WaitingToPay) {
      return false;
    }

    this.customerPaymentStatus.set(customerId, true);
    return true;
  }

  /**
   * 获取队列管理器（只读引用）
   */
  getQueueManager(): QueueManager {
    return this.queueManager;
  }

  /**
   * 获取寻路器（只读引用）
   */
  getPathfinding(): Pathfinding {
    return this.pathfinding;
  }

  /**
   * 获取指定顾客的 FSM
   */
  getCustomerFSM(customerId: string): CustomerFSM | undefined {
    return this.customerFSMs.get(customerId);
  }

  /**
   * 获取当前活跃顾客数量
   */
  getActiveCustomerCount(): number {
    return this.customerFSMs.size;
  }

  /**
   * 获取指定状态的顾客数量
   */
  getCustomerCountByState(state: CustomerState): number {
    const gameCustomers = this.store.getState().customers;
    return gameCustomers.filter(c => c.state === state).length;
  }

  /**
   * 销毁系统，清理所有资源
   */
  destroy(): void {
    // 移除所有顾客
    const state = this.store.getState();
    for (const customer of state.customers) {
      this.removeCustomer(customer.id);
    }

    this.customerFSMs.clear();
    this.customerOrderStatus.clear();
    this.customerFoodStatus.clear();
    this.customerPaymentStatus.clear();
    this.customerFoodQuality.clear();
    this.queueManager.clearAll();
    this.pathfinding.clearObstacles();

    this.initialized = false;
  }
}
