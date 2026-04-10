// ==========================================
// 游戏状态管理器
// ==========================================

import type {
  GameState,
  EconomyState,
  InventoryState,
  UpgradeState,
  ReputationState,
  DayCycleState,
  CustomerStateData,
  EmployeeStateData,
  KitchenStationState,
  TableState,
} from '../types/index.ts';
import { GamePhase, EventType } from '../types/index.ts';
import { EventBus } from './EventBus.ts';

/** 创建初始游戏状态 */
function createInitialState(): GameState {
  return {
    economy: {
      money: 500,
      totalEarnings: 0,
      totalExpenses: 0,
      dailyEarnings: 0,
      dailyExpenses: 0,
      dailyProfit: 0,
      ingredientCosts: 0,
      salaryCosts: 0,
    },
    inventory: {
      items: {},
    },
    upgrades: {
      purchased: {},
    },
    reputation: {
      stars: 3,
      recentSatisfactions: [],
      totalCustomersServed: 0,
    },
    dayCycle: {
      day: 1,
      phase: GamePhase.MainMenu,
      phaseTimer: 0,
      customersToday: 0,
      customersSatisfied: 0,
      customersLost: 0,
    },
    customers: [],
    employees: [],
    kitchenStations: [],
    tables: [],
    unlockedRecipes: ['fried_egg', 'salad'],
    activeEvents: [],
  };
}

export class GameStore {
  private state: GameState;
  private eventBus: EventBus;
  private history: GameState[] = [];
  private maxHistory = 50;

  constructor(eventBus: EventBus) {
    this.state = createInitialState();
    this.eventBus = eventBus;
  }

  /**
   * 获取当前状态的只读副本
   */
  getState(): Readonly<GameState> {
    return this.state;
  }

  /**
   * 获取指定子状态的只读副本
   */
  getSection<K extends keyof GameState>(key: K): Readonly<GameState[K]> {
    return this.state[key];
  }

  /**
   * 更新经济状态
   */
  updateEconomy(partial: Partial<EconomyState>): void {
    const oldMoney = this.state.economy.money;
    this.state = {
      ...this.state,
      economy: { ...this.state.economy, ...partial },
    };

    if (this.state.economy.money !== oldMoney) {
      this.eventBus.emit(EventType.MoneyChanged, {
        oldMoney,
        newMoney: this.state.economy.money,
        diff: this.state.economy.money - oldMoney,
      });
    }
  }

  /**
   * 更新日循环状态
   */
  updateDayCycle(partial: Partial<DayCycleState>): void {
    const oldPhase = this.state.dayCycle.phase;
    this.state = {
      ...this.state,
      dayCycle: { ...this.state.dayCycle, ...partial },
    };

    if (partial.phase && partial.phase !== oldPhase) {
      this.eventBus.emit(EventType.PhaseChanged, {
        oldPhase,
        newPhase: partial.phase,
      });
    }
  }

  /**
   * 更新库存
   */
  updateInventory(updates: Record<string, { count?: number; shelfLifeRemaining?: number }>): void {
    const newItems = { ...this.state.inventory.items };
    for (const [id, update] of Object.entries(updates)) {
      if (newItems[id]) {
        newItems[id] = { ...newItems[id], ...update };
        if (newItems[id].count <= 0) {
          delete newItems[id];
        }
      } else if (update.count && update.count > 0) {
        newItems[id] = { count: update.count, shelfLifeRemaining: update.shelfLifeRemaining ?? 7 };
      }
    }
    this.state = {
      ...this.state,
      inventory: { items: newItems },
    };
  }

  /**
   * 更新声誉
   */
  updateReputation(partial: Partial<ReputationState>): void {
    this.state = {
      ...this.state,
      reputation: { ...this.state.reputation, ...partial },
    };
  }

  /**
   * 更新升级
   */
  updateUpgrades(partial: Partial<UpgradeState>): void {
    this.state = {
      ...this.state,
      upgrades: { ...this.state.upgrades, ...partial },
    };
  }

  /**
   * 添加顾客
   */
  addCustomer(customer: CustomerStateData): void {
    this.state = {
      ...this.state,
      customers: [...this.state.customers, customer],
    };
    this.eventBus.emit(EventType.CustomerEntered, { customerId: customer.id });
  }

  /**
   * 更新顾客
   */
  updateCustomer(customerId: string, partial: Partial<CustomerStateData>): void {
    this.state = {
      ...this.state,
      customers: this.state.customers.map(c =>
        c.id === customerId ? { ...c, ...partial } : c
      ),
    };
  }

  /**
   * 移除顾客
   */
  removeCustomer(customerId: string): void {
    const customer = this.state.customers.find(c => c.id === customerId);
    this.state = {
      ...this.state,
      customers: this.state.customers.filter(c => c.id !== customerId),
    };
    if (customer) {
      this.eventBus.emit(EventType.CustomerLeft, { customerId });
    }
  }

  /**
   * 添加员工
   */
  addEmployee(employee: EmployeeStateData): void {
    this.state = {
      ...this.state,
      employees: [...this.state.employees, employee],
    };
    this.eventBus.emit(EventType.EmployeeHired, { employeeId: employee.id });
  }

  /**
   * 更新员工
   */
  updateEmployee(employeeId: string, partial: Partial<EmployeeStateData>): void {
    this.state = {
      ...this.state,
      employees: this.state.employees.map(e =>
        e.id === employeeId ? { ...e, ...partial } : e
      ),
    };
  }

  /**
   * 移除员工
   */
  removeEmployee(employeeId: string): void {
    this.state = {
      ...this.state,
      employees: this.state.employees.filter(e => e.id !== employeeId),
    };
    this.eventBus.emit(EventType.EmployeeFired, { employeeId });
  }

  /**
   * 更新厨房工位
   */
  updateKitchenStation(stationId: string, partial: Partial<KitchenStationState>): void {
    this.state = {
      ...this.state,
      kitchenStations: this.state.kitchenStations.map(s =>
        s.id === stationId ? { ...s, ...partial } : s
      ),
    };
  }

  /**
   * 更新餐桌
   */
  updateTable(tableId: string, partial: Partial<TableState>): void {
    this.state = {
      ...this.state,
      tables: this.state.tables.map(t =>
        t.id === tableId ? { ...t, ...partial } : t
      ),
    };
  }

  /**
   * 解锁菜谱
   */
  unlockRecipe(recipeId: string): void {
    if (!this.state.unlockedRecipes.includes(recipeId)) {
      this.state = {
        ...this.state,
        unlockedRecipes: [...this.state.unlockedRecipes, recipeId],
      };
    }
  }

  /**
   * 添加活跃事件
   */
  addActiveEvent(eventId: string, duration: number): void {
    this.state = {
      ...this.state,
      activeEvents: [...this.state.activeEvents, { eventId, remainingDays: duration }],
    };
    this.eventBus.emit(EventType.RandomEvent, { eventId });
  }

  /**
   * 更新活跃事件列表
   */
  updateActiveEvents(events: Array<{ eventId: string; remainingDays: number }>): void {
    this.state = {
      ...this.state,
      activeEvents: events,
    };
  }

  /**
   * 添加餐桌
   */
  addTable(table: TableState): void {
    this.state = {
      ...this.state,
      tables: [...this.state.tables, table],
    };
  }

  /**
   * 保存状态快照（用于撤销）
   */
  pushHistory(): void {
    this.history.push(JSON.parse(JSON.stringify(this.state)));
    if (this.history.length > this.maxHistory) {
      this.history.shift();
    }
  }

  /**
   * 撤销到上一个快照
   */
  undo(): boolean {
    if (this.history.length === 0) return false;
    this.state = this.history.pop()!;
    return true;
  }

  /**
   * 序列化为 JSON（用于存档）
   */
  serialize(): string {
    return JSON.stringify(this.state, null, 2);
  }

  /**
   * 从 JSON 反序列化（用于读档）
   */
  deserialize(json: string): boolean {
    try {
      const parsed = JSON.parse(json) as GameState;
      // 基本校验
      if (!parsed.economy || !parsed.dayCycle || !parsed.reputation) {
        return false;
      }
      this.state = parsed;
      this.eventBus.emit(EventType.GameLoaded, {});
      return true;
    } catch {
      return false;
    }
  }

  /**
   * 重置游戏状态
   */
  reset(): void {
    this.state = createInitialState();
    this.history = [];
  }
}
