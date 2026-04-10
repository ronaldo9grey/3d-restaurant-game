// ==========================================
// 游戏主入口 - 集成所有子系统
// ==========================================

import './style.css';
import { SceneManager } from './core/SceneManager.ts';
import { GameLoop } from './core/GameLoop.ts';
import { GameStore } from './core/GameStore.ts';
import { globalEventBus } from './core/EventBus.ts';
import { RestaurantBuilder } from './rendering/RestaurantBuilder.ts';
import { ParticleEffects } from './rendering/ParticleEffects.ts';
import { CameraController } from './rendering/CameraController.ts';
import { CustomerAISystem } from './systems/CustomerAISystem.ts';
import { CookingSystem } from './systems/CookingSystem.ts';
import { EconomySystem } from './systems/EconomySystem.ts';
import { DayCycleSystem } from './systems/DayCycleSystem.ts';
import { EmployeeSystem } from './systems/EmployeeSystem.ts';
import { UpgradeSystem } from './systems/UpgradeSystem.ts';
import { EventSystem } from './systems/EventSystem.ts';
import { SaveManager } from './utils/SaveManager.ts';
import {
  GamePhase,
  EventType,
  StationType,
} from './types/index.ts';
import type {
  KitchenStationState,
  Vec3,
} from './types/index.ts';
import { RECIPES } from './data/recipes.ts';
import { getRandomRecipe } from './data/recipes.ts';
import { INGREDIENTS } from './data/ingredients.ts';

// ==========================================
// 游戏主类
// ==========================================

class Game {
  // 核心系统
  private sceneManager: SceneManager;
  private gameLoop: GameLoop;
  private store: GameStore;
  private restaurantBuilder: RestaurantBuilder | null = null;

  // 渲染系统
  private particleEffects: ParticleEffects;
  private cameraController: CameraController;

  // 游戏子系统
  private customerAISystem: CustomerAISystem;
  private cookingSystem: CookingSystem;
  private economySystem: EconomySystem;
  private dayCycleSystem: DayCycleSystem;
  private employeeSystem: EmployeeSystem;
  private upgradeSystem: UpgradeSystem;
  private eventSystem: EventSystem;
  private saveManager: SaveManager;

  // 游戏状态
  private isGameStarted: boolean = false;
  private isPaused: boolean = false;
  private previousPhase: GamePhase = GamePhase.MainMenu;

  // 烹饪到顾客的映射 (orderId -> { customerId, recipeId })
  private cookingOrderMap: Map<string, { customerId: string; recipeId: string }> = new Map();

  constructor() {
    // 获取 Canvas
    const canvas = document.getElementById('renderCanvas') as HTMLCanvasElement;
    if (!canvas) {
      throw new Error('Canvas element not found');
    }

    // 初始化核心系统
    this.sceneManager = new SceneManager(canvas);
    this.gameLoop = new GameLoop();
    this.store = new GameStore(globalEventBus);

    // 构建餐厅场景
    this.restaurantBuilder = new RestaurantBuilder(this.sceneManager);
    this.restaurantBuilder.build();

    // 初始化渲染系统
    this.particleEffects = new ParticleEffects(this.sceneManager.scene);
    this.cameraController = new CameraController(this.sceneManager.camera);

    // 初始化游戏子系统
    this.customerAISystem = new CustomerAISystem(this.store, globalEventBus);
    this.cookingSystem = new CookingSystem(globalEventBus, this.store);
    this.economySystem = new EconomySystem(globalEventBus, this.store);
    this.dayCycleSystem = new DayCycleSystem(globalEventBus, this.store);
    this.employeeSystem = new EmployeeSystem(globalEventBus, this.store);
    this.upgradeSystem = new UpgradeSystem(globalEventBus, this.store);
    this.eventSystem = new EventSystem(globalEventBus, this.store);
    this.saveManager = new SaveManager(globalEventBus, this.store);

    // 注册游戏循环回调
    this.gameLoop.onUpdate((dt, _elapsed) => {
      this.update(dt);
    });

    this.gameLoop.onRender((_dt, _elapsed) => {
      this.sceneManager.render();
    });

    // 初始化顾客 AI 系统
    this.customerAISystem.initialize();

    // 监听事件
    this.setupEventListeners();

    // 设置键盘快捷键
    this.setupKeyboardShortcuts();

    // 显示主菜单
    this.showMainMenu();
  }

  // ==========================================
  // 事件监听器设置
  // ==========================================

  /** 设置所有系统间事件监听 */
  private setupEventListeners(): void {
    // 阶段变化
    globalEventBus.on(EventType.PhaseChanged, (event) => {
      const { oldPhase, newPhase } = event.data as { oldPhase: GamePhase; newPhase: GamePhase };
      console.log(`[Game] Phase changed: ${oldPhase} -> ${newPhase}`);
      this.previousPhase = oldPhase;
      this.handlePhaseChange(newPhase);
      this.updateUI();
    });

    // 金钱变化
    globalEventBus.on(EventType.MoneyChanged, (event) => {
      const { newMoney, diff } = event.data as { oldMoney: number; newMoney: number; diff: number };
      console.log(`[Game] Money: $${newMoney} (${diff >= 0 ? '+' : ''}$${diff})`);
      this.updateUI();
    });

    // Toast 通知
    globalEventBus.on(EventType.Toast, (event) => {
      this.showToast(event.data as { message: string; type?: string });
    });

    // 顾客入座 -> 自动点单
    globalEventBus.on(EventType.CustomerSeated, (event) => {
      const data = event.data as { customerId: string; tableId: string | null };
      this.handleCustomerSeated(data.customerId);
    });

    // 顾客点单 -> 开始烹饪
    globalEventBus.on(EventType.CustomerOrdered, (event) => {
      const data = event.data as { customerId: string; tableId: string | null; order: string | null };
      this.handleCustomerOrdered(data.customerId, data.order);
    });

    // 烹饪完成 -> 上菜给顾客
    globalEventBus.on(EventType.CookingCompleted, (event) => {
      const data = event.data as {
        taskId: string;
        recipeId: string;
        quality: string;
        orderId: string | null;
        status: string;
        customerId?: string;
      };
      this.handleCookingCompleted(data);
    });

    // 烹饪失败
    globalEventBus.on(EventType.CookingFailed, (event) => {
      const data = event.data as { taskId?: string; recipeId?: string; reason: string };
      console.log(`[Game] Cooking failed: ${data.reason}`);
      this.cameraController.shakeCamera(0.2, 0.3);
    });

    // 顾客付款 -> 经济系统处理
    globalEventBus.on(EventType.CustomerPaid, (event) => {
      const data = event.data as {
        customerId: string;
        payment: number;
        tip: number;
        satisfaction: number;
      };
      this.handleCustomerPaid(data);
    });

    // 顾客愤怒离开
    globalEventBus.on(EventType.CustomerAngryLeft, (event) => {
      const data = event.data as { customerId: string };
      console.log(`[Game] Customer angry left: ${data.customerId}`);
      this.cameraController.shakeCamera(0.15, 0.3);
    });

    // 日结束
    globalEventBus.on(EventType.DayEnded, (event) => {
      const data = event.data as {
        day: number;
        dailyEarnings: number;
        dailyExpenses: number;
        dailyProfit: number;
        satisfactionRate: number;
        customersSatisfied: number;
        customersToday: number;
      };
      this.handleDayEnded(data);
    });

    // 新一天开始
    globalEventBus.on(EventType.DayStarted, (event) => {
      const data = event.data as { day: number };
      console.log(`[Game] Day ${data.day} started`);
      this.handleDayStarted(data.day);
    });

    // 升级购买
    globalEventBus.on(EventType.UpgradePurchased, (event) => {
      const data = event.data as { upgradeId: string; name: string; cost: number };
      console.log(`[Game] Upgrade purchased: ${data.name}`);
    });

    // 员工雇佣
    globalEventBus.on(EventType.EmployeeHired, (event) => {
      const data = event.data as { employeeId: string };
      console.log(`[Game] Employee hired: ${data.employeeId}`);
    });

    // 随机事件
    globalEventBus.on(EventType.RandomEvent, (event) => {
      const data = event.data as {
        eventId?: string;
        name?: string;
        description?: string;
        type?: string;
      };
      if (data.name) {
        this.showEventNotification(data);
      }
    });

    // 游戏保存
    globalEventBus.on(EventType.GameSaved, () => {
      console.log('[Game] Game saved');
    });
  }

  /** 设置键盘快捷键 */
  private setupKeyboardShortcuts(): void {
    document.addEventListener('keydown', (e) => {
      if (!this.isGameStarted) return;

      switch (e.key) {
        case 'Escape':
          e.preventDefault();
          this.togglePause();
          break;

        case ' ':
          e.preventDefault();
          this.handleQuickAction();
          break;

        case '1':
          this.cameraController.focusOnArea('kitchen');
          break;

        case '2':
          this.cameraController.focusOnArea('dining');
          break;

        case '3':
          this.cameraController.focusOnArea('overview');
          break;

        case '5':
          if (e.ctrlKey || e.metaKey) {
            e.preventDefault();
            this.saveGame();
          }
          break;

        case '9':
          if (e.ctrlKey || e.metaKey) {
            e.preventDefault();
            this.loadGame();
          }
          break;
      }
    });
  }

  // ==========================================
  // 游戏逻辑更新
  // ==========================================

  /** 游戏逻辑更新（每帧调用） */
  private update(dt: number): void {
    // 处理事件队列
    globalEventBus.processQueue();

    const state = this.store.getState();
    const phase = state.dayCycle.phase;

    // 主菜单或暂停时不更新游戏逻辑
    if (phase === GamePhase.MainMenu || phase === GamePhase.Paused) {
      this.cameraController.update(dt);
      this.particleEffects.update(dt);
      return;
    }

    // 更新日循环系统（阶段计时）
    this.dayCycleSystem.update(dt);

    // 更新顾客 AI
    this.customerAISystem.update(dt);

    // 更新员工 AI
    this.employeeSystem.updateEmployees(dt, phase);

    // 更新烹饪系统
    this.cookingSystem.update(dt);

    // 更新渲染系统
    this.cameraController.update(dt);
    this.particleEffects.update(dt);

    // 更新存档时间
    this.saveManager.updatePlayTime(dt);

    // 更新 UI
    this.updateUI();
  }

  // ==========================================
  // 阶段变化处理
  // ==========================================

  /** 处理阶段变化 */
  private handlePhaseChange(newPhase: GamePhase): void {
    // 清除上一阶段的浮动面板（保留 HUD 和 toast）
    this.clearUI(true);

    switch (newPhase) {
      case GamePhase.Preparation:
        this.showPreparationUI();
        break;

      case GamePhase.MorningRush:
        this.handleRushStart('morning');
        break;

      case GamePhase.Break:
        this.handleBreakStart();
        break;

      case GamePhase.EveningRush:
        this.handleRushStart('evening');
        break;

      case GamePhase.Closing:
        this.handleClosingStart();
        break;

      case GamePhase.Management:
        this.handleManagementStart();
        break;

      case GamePhase.Paused:
        this.showPauseOverlay();
        break;
    }
  }

  /** 处理高峰时段开始 */
  private handleRushStart(period: 'morning' | 'evening'): void {
    const msg = period === 'morning'
      ? '早高峰开始！顾客要来了！'
      : '晚高峰开始！更多顾客即将到来！';
    globalEventBus.emit(EventType.Toast, { message: msg, type: 'info' });

    // 聚焦到用餐区
    this.cameraController.focusOnArea('dining', 1.5);

    // 检查每日随机事件
    if (period === 'morning') {
      this.eventSystem.checkDailyEvent();
    }

    // 检查是否有选择事件需要处理
    if (this.eventSystem.hasPendingChoiceEvent()) {
      this.showChoiceEventUI();
    }
  }

  /** 处理休息时段 */
  private handleBreakStart(): void {
    globalEventBus.emit(EventType.Toast, {
      message: '休息时间 - 顾客减少，整理一下厨房吧',
      type: 'info',
    });

    // 员工恢复疲劳
    const state = this.store.getState();
    for (const employee of state.employees) {
      this.store.updateEmployee(employee.id, {
        fatigue: Math.max(0, employee.fatigue - 20),
      });
    }
  }

  /** 处理打烊结算 */
  private handleClosingStart(): void {
    // 支付员工薪资
    const salaryPaid = this.employeeSystem.processDailySalary();
    if (salaryPaid > 0) {
      globalEventBus.emit(EventType.Toast, {
        message: `支付员工薪资: -$${salaryPaid}`,
        type: 'warning',
      });
    }

    // 处理活跃事件
    this.eventSystem.processDailyEvents();

    // 显示结算 UI
    this.showClosingSummaryUI();
  }

  /** 处理管理阶段开始 */
  private handleManagementStart(): void {
    this.showManagementUI();
  }

  /** 处理日结束 */
  private handleDayEnded(data: {
    day: number;
    dailyEarnings: number;
    dailyExpenses: number;
    dailyProfit: number;
    satisfactionRate: number;
    customersSatisfied: number;
    customersToday: number;
  }): void {
    console.log(`[Game] Day ${data.day} ended: profit=$${data.dailyProfit}, satisfaction=${data.satisfactionRate.toFixed(2)}`);

    // 自动保存
    this.saveManager.autoSave();
  }

  /** 处理新一天开始 */
  private handleDayStarted(day: number): void {
    console.log(`[Game] Starting day ${day}`);

    // 重置烹饪系统
    this.cookingSystem.reset();
    this.cookingOrderMap.clear();

    // 显示准备阶段 UI
    this.showPreparationUI();
    this.showHUD();
  }

  // ==========================================
  // 顾客流程处理
  // ==========================================

  /** 顾客入座后自动点单 */
  private handleCustomerSeated(customerId: string): void {
    const state = this.store.getState();
    const customer = state.customers.find(c => c.id === customerId);
    if (!customer) return;

    // 从已解锁菜谱中随机选择
    const recipe = getRandomRecipe(state.unlockedRecipes);
    if (!recipe) return;

    // 延迟点单（模拟浏览菜单时间）
    setTimeout(() => {
      this.customerAISystem.takeOrder(customerId, recipe.id);
    }, 2000 + Math.random() * 3000);
  }

  /** 顾客点单后开始烹饪 */
  private handleCustomerOrdered(customerId: string, order: string | null): void {
    if (!order) {
      // 没有订单，使用随机菜谱
      const state = this.store.getState();
      const recipe = getRandomRecipe(state.unlockedRecipes);
      if (!recipe) return;
      order = recipe.id;
    }

    // 查找可用的厨房工位
    const state = this.store.getState();
    const recipe = RECIPES[order];
    if (!recipe) return;

    const availableStation = state.kitchenStations.find(
      s => !s.isOccupied && s.type === recipe.station
    );

    if (!availableStation) {
      console.log(`[Game] No available station for ${order}`);
      // 延迟重试
      setTimeout(() => {
        this.handleCustomerOrdered(customerId, order);
      }, 2000);
      return;
    }

    // 开始烹饪
    const taskId = this.cookingSystem.startCooking(order, availableStation.id, {
      orderId: customerId,
    });

    if (taskId) {
      this.cookingOrderMap.set(taskId, { customerId, recipeId: order });
      console.log(`[Game] Started cooking ${order} for ${customerId}`);

      // 蒸汽效果
      this.particleEffects.createSteam(availableStation.position);
    }
  }

  /** 烹饪完成后上菜 */
  private handleCookingCompleted(data: {
    taskId: string;
    recipeId: string;
    quality: string;
    orderId: string | null;
    status: string;
    customerId?: string;
  }): void {
    // 查找关联的顾客
    const orderInfo = this.cookingOrderMap.get(data.taskId);
    const customerId = data.customerId ?? orderInfo?.customerId;

    if (!customerId) {
      this.cookingOrderMap.delete(data.taskId);
      return;
    }

    // 将完成的菜品移到保温站
    this.cookingSystem.moveToHoldingStation(data.taskId);

    // 从保温站取出并上菜
    const holdingItem = this.cookingSystem.retrieveByRecipe(data.recipeId);
    if (!holdingItem) {
      console.log(`[Game] Could not retrieve ${data.recipeId} from holding station`);
      return;
    }

    // 上菜给顾客
    const qualityNum = this.qualityStringToNumber(data.quality);
    this.customerAISystem.serveFood(customerId, qualityNum);

    // 根据品质触发特效
    const state = this.store.getState();
    const customer = state.customers.find(c => c.id === customerId);
    if (customer) {
      if (data.quality === 'perfect') {
        this.particleEffects.createSparks(customer.position);
        this.cameraController.shakeCamera(0.1, 0.2);
      } else if (data.quality === 'burnt') {
        this.cameraController.shakeCamera(0.3, 0.5);
      }
    }

    // 清理映射
    this.cookingOrderMap.delete(data.taskId);
  }

  /** 处理顾客付款 */
  private handleCustomerPaid(data: {
    customerId: string;
    payment: number;
    tip: number;
    satisfaction: number;
  }): void {
    // 金钱浮动效果
    const state = this.store.getState();
    const customer = state.customers.find(c => c.id === data.customerId);
    if (customer) {
      this.particleEffects.createMoneyFloat(customer.position, data.payment + data.tip);
    }

    // 记录满意度
    this.economySystem.recordSatisfaction({
      day: state.dayCycle.day,
      speed: Math.min(1, data.satisfaction),
      quality: Math.min(1, data.satisfaction * 0.9),
      service: Math.min(1, data.satisfaction * 0.8),
      environment: 0.7,
      overall: data.satisfaction,
    });
  }

  /** 品质字符串转数值 */
  private qualityStringToNumber(quality: string): number {
    switch (quality) {
      case 'perfect': return 1.0;
      case 'good': return 0.8;
      case 'normal': return 0.6;
      case 'undercooked': return 0.4;
      case 'overcooked': return 0.3;
      case 'burnt': return 0.0;
      default: return 0.5;
    }
  }

  // ==========================================
  // 快捷操作
  // ==========================================

  /** 空格键快捷操作 */
  private handleQuickAction(): void {
    const state = this.store.getState();
    const phase = state.dayCycle.phase;

    if (phase === GamePhase.Preparation) {
      // 准备阶段：跳过准备，直接开门
      this.dayCycleSystem.skipPreparation();
      const prepPanel = document.getElementById('prep-panel');
      if (prepPanel) prepPanel.remove();
    } else if (phase === GamePhase.Closing) {
      // 打烊结算：关闭结算面板
      const summaryPanel = document.getElementById('closing-summary');
      if (summaryPanel) summaryPanel.remove();
      this.dayCycleSystem.advancePhase(GamePhase.Closing);
    } else if (phase === GamePhase.Management) {
      // 管理阶段：结束管理，进入下一天
      const mgmtPanel = document.getElementById('management-panel');
      if (mgmtPanel) mgmtPanel.remove();
      this.dayCycleSystem.endManagement();
    }
  }

  // ==========================================
  // 游戏流程控制
  // ==========================================

  /** 开始新游戏 */
  private startNewGame(): void {
    // 清除所有 UI（包括主菜单）
    this.clearUI();

    this.store.reset();

    // 初始库存
    this.store.updateInventory({
      egg: { count: 10, shelfLifeRemaining: 7 },
      tomato: { count: 8, shelfLifeRemaining: 5 },
      lettuce: { count: 8, shelfLifeRemaining: 4 },
      bread: { count: 10, shelfLifeRemaining: 3 },
      oil: { count: 10, shelfLifeRemaining: 30 },
      salt: { count: 10, shelfLifeRemaining: 90 },
    });

    // 初始化厨房工位
    this.initKitchenStations();

    // 初始化餐桌
    this.initTables();

    // 标记游戏已开始
    this.isGameStarted = true;
    this.isPaused = false;

    // 开始第一天
    this.startDay();

    // 启动游戏循环
    this.gameLoop.start();

    globalEventBus.emit(EventType.Toast, {
      message: '欢迎来到你的餐厅！',
      type: 'success',
    });
  }

  /** 初始化厨房工位 */
  private initKitchenStations(): void {
    const stations: KitchenStationState[] = [
      {
        id: 'stove_1',
        type: StationType.Stove,
        level: 1,
        position: { x: -16, y: 0.5, z: -5 },
        isOccupied: false,
        currentDish: null,
        cookProgress: 0,
        assignedEmployeeId: null,
      },
      {
        id: 'stove_2',
        type: StationType.Stove,
        level: 1,
        position: { x: -16, y: 0.5, z: -2 },
        isOccupied: false,
        currentDish: null,
        cookProgress: 0,
        assignedEmployeeId: null,
      },
      {
        id: 'cutting_board_1',
        type: StationType.CuttingBoard,
        level: 1,
        position: { x: -16, y: 0.5, z: 1 },
        isOccupied: false,
        currentDish: null,
        cookProgress: 0,
        assignedEmployeeId: null,
      },
      {
        id: 'cutting_board_2',
        type: StationType.CuttingBoard,
        level: 1,
        position: { x: -16, y: 0.5, z: 3 },
        isOccupied: false,
        currentDish: null,
        cookProgress: 0,
        assignedEmployeeId: null,
      },
      {
        id: 'oven_1',
        type: StationType.Oven,
        level: 1,
        position: { x: -12, y: 0.5, z: -6 },
        isOccupied: false,
        currentDish: null,
        cookProgress: 0,
        assignedEmployeeId: null,
      },
      {
        id: 'fryer_1',
        type: StationType.Fryer,
        level: 1,
        position: { x: -12, y: 0.5, z: -3 },
        isOccupied: false,
        currentDish: null,
        cookProgress: 0,
        assignedEmployeeId: null,
      },
      {
        id: 'holding_station',
        type: StationType.HoldingStation,
        level: 1,
        position: { x: -12, y: 0.5, z: 0 },
        isOccupied: false,
        currentDish: null,
        cookProgress: 0,
        assignedEmployeeId: null,
      },
      {
        id: 'sink',
        type: StationType.Sink,
        level: 1,
        position: { x: -12, y: 0.5, z: 3 },
        isOccupied: false,
        currentDish: null,
        cookProgress: 0,
        assignedEmployeeId: null,
      },
    ];

    // 直接设置 kitchenStations（通过序列化/反序列化）
    const currentState = this.store.getState();
    const newState = {
      ...currentState,
      kitchenStations: stations,
    };
    this.store.deserialize(JSON.stringify(newState));
  }

  /** 初始化餐桌 */
  private initTables(): void {
    const tablePositions: Vec3[] = [
      { x: -4, y: 0, z: -4 },
      { x: -4, y: 0, z: 0 },
      { x: -4, y: 0, z: 4 },
      { x: 4, y: 0, z: -4 },
      { x: 4, y: 0, z: 0 },
      { x: 4, y: 0, z: 4 },
    ];

    for (let i = 0; i < tablePositions.length; i++) {
      this.store.addTable({
        id: `table_${i + 1}`,
        position: tablePositions[i],
        capacity: 4,
        currentCustomers: [],
        isAvailable: true,
        comfortLevel: 5,
      });
    }
  }

  /** 开始新的一天 */
  private startDay(): void {
    const state = this.store.getState();
    this.store.updateDayCycle({
      day: state.dayCycle.day,
      phase: GamePhase.Preparation,
      phaseTimer: 30,
      customersToday: 0,
      customersSatisfied: 0,
      customersLost: 0,
    });

    this.showPreparationUI();
    this.showHUD();
  }

  // ==========================================
  // UI 界面
  // ==========================================

  /** 清除所有 UI 面板（保留 HUD） */
  private clearUI(keepHUD: boolean = false): void {
    const overlay = document.getElementById('ui-overlay');
    if (!overlay) return;

    // 移除所有已知的面板 ID
    const panelIds = [
      'main-menu-panel', 'prep-panel', 'shop-panel', 'hire-panel',
      'closing-summary', 'management-panel', 'choice-event-panel',
      'pause-overlay', 'settings-panel', 'event-notification',
    ];

    for (const id of panelIds) {
      const el = document.getElementById(id);
      if (el) el.remove();
    }

    // 移除所有全屏覆盖层（flex items-center justify-center w-full h-full）
    // 但保留 HUD
    const children = Array.from(overlay.children);
    for (const child of children) {
      const el = child as HTMLElement;
      if (keepHUD && el.id === 'game-hud') continue;
      if (el.classList.contains('toast')) continue; // 保留 toast 通知
      // 移除全屏面板
      if (el.classList.contains('flex') && el.classList.contains('items-center')) {
        el.remove();
      }
    }
  }

  /** 显示主菜单 */
  private showMainMenu(): void {
    const overlay = document.getElementById('ui-overlay');
    if (!overlay) return;

    overlay.innerHTML = `
      <div id="main-menu-panel" class="flex items-center justify-center w-full h-full pointer-events-auto">
        <div class="game-panel p-8 text-center max-w-md">
          <h1 class="text-4xl font-bold mb-2 bg-gradient-to-r from-orange-400 to-red-500 bg-clip-text text-transparent">
            3D 餐厅经营大师
          </h1>
          <p class="text-gray-400 mb-8">打造你的梦想餐厅！</p>

          <div class="space-y-3">
            <button id="btn-new-game" class="game-button game-button-primary w-full py-3 text-lg">
              开始新游戏
            </button>
            <button id="btn-continue" class="game-button game-button-secondary w-full py-3 text-lg opacity-50 cursor-not-allowed" disabled>
              继续游戏
            </button>
            <button id="btn-settings" class="game-button game-button-secondary w-full py-3">
              设置
            </button>
          </div>

          <div class="mt-6 text-xs text-gray-500">
            <p>WASD/鼠标拖拽 - 移动视角 | 滚轮 - 缩放</p>
            <p>1/2/3 - 切换视角 | Space - 快捷操作 | Esc - 暂停</p>
            <p>Ctrl+S - 快速保存 | Ctrl+L - 快速加载</p>
          </div>
        </div>
      </div>
    `;

    // 检查是否有存档
    if (this.saveManager.hasAutoSave()) {
      const continueBtn = document.getElementById('btn-continue') as HTMLButtonElement | null;
      if (continueBtn) {
        continueBtn.disabled = false;
        continueBtn.classList.remove('opacity-50', 'cursor-not-allowed');
        continueBtn.addEventListener('click', () => this.loadGame());
      }
    }

    // 绑定按钮事件
    document.getElementById('btn-new-game')?.addEventListener('click', () => this.startNewGame());
    document.getElementById('btn-settings')?.addEventListener('click', () => this.showSettings());
  }

  /** 显示准备阶段 UI */
  private showPreparationUI(): void {
    const overlay = document.getElementById('ui-overlay');
    if (!overlay) return;

    // 移除旧的准备面板
    const oldPrep = document.getElementById('prep-panel');
    if (oldPrep) oldPrep.remove();

    const state = this.store.getState();

    const prepPanel = document.createElement('div');
    prepPanel.id = 'prep-panel';
    prepPanel.className = 'absolute bottom-4 left-1/2 -translate-x-1/2 pointer-events-auto';
    prepPanel.innerHTML = `
      <div class="game-panel p-4 text-center">
        <h2 class="text-lg font-bold mb-2">第 ${state.dayCycle.day} 天 - 开店准备</h2>
        <p class="text-sm text-gray-300 mb-3">检查食材库存，安排员工工位</p>
        <div class="flex gap-3 justify-center">
          <button id="btn-open-restaurant" class="game-button game-button-success">
            开门营业
          </button>
          <button id="btn-buy-ingredients" class="game-button game-button-secondary">
            采购食材
          </button>
          <button id="btn-hire-employee" class="game-button game-button-secondary">
            雇佣员工
          </button>
        </div>
      </div>
    `;

    overlay.appendChild(prepPanel);

    document.getElementById('btn-open-restaurant')?.addEventListener('click', () => {
      prepPanel.remove();
      this.dayCycleSystem.skipPreparation();
    });

    document.getElementById('btn-buy-ingredients')?.addEventListener('click', () => {
      this.showIngredientShopUI();
    });

    document.getElementById('btn-hire-employee')?.addEventListener('click', () => {
      this.showHireEmployeeUI();
    });
  }

  /** 显示食材采购 UI */
  private showIngredientShopUI(): void {
    const overlay = document.getElementById('ui-overlay');
    if (!overlay) return;

    const shopPanel = document.createElement('div');
    shopPanel.className = 'flex items-center justify-center w-full h-full pointer-events-auto';
    shopPanel.id = 'shop-panel';
    shopPanel.innerHTML = `
      <div class="game-panel p-6 max-w-lg w-full max-h-[80vh] overflow-y-auto">
        <h2 class="text-xl font-bold mb-4">食材采购</h2>
        <p class="text-sm text-gray-300 mb-4">当前资金: $${this.store.getState().economy.money}</p>
        <div id="ingredient-list" class="space-y-2 mb-4"></div>
        <button id="btn-close-shop" class="game-button game-button-primary w-full">关闭</button>
      </div>
    `;

    overlay.appendChild(shopPanel);

    // 生成食材列表
    const listEl = document.getElementById('ingredient-list');
    if (listEl) {
      for (const [id, ing] of Object.entries(INGREDIENTS)) {
        const currentCount = this.store.getState().inventory.items[id]?.count ?? 0;
        const item = document.createElement('div');
        item.className = 'flex items-center justify-between p-2 bg-white/5 rounded';
        item.innerHTML = `
          <div>
            <span>${ing.icon} ${ing.name}</span>
            <span class="text-xs text-gray-400 ml-2">库存: ${currentCount} | $${ing.cost}/个</span>
          </div>
          <div class="flex gap-2">
            <button class="buy-btn game-button game-button-secondary px-3 py-1 text-sm" data-id="${id}" data-amount="5">+5</button>
            <button class="buy-btn game-button game-button-secondary px-3 py-1 text-sm" data-id="${id}" data-amount="10">+10</button>
          </div>
        `;
        listEl.appendChild(item);
      }

      // 绑定购买事件
      listEl.querySelectorAll('.buy-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          const ingredientId = (btn as HTMLElement).dataset.id!;
          const amount = parseInt((btn as HTMLElement).dataset.amount!);
          const result = this.economySystem.purchaseIngredient(ingredientId, amount);
          if (result.success) {
            globalEventBus.emit(EventType.Toast, {
              message: `购买了 ${amount} 个 ${INGREDIENTS[ingredientId]?.name ?? ingredientId}`,
              type: 'success',
            });
            shopPanel.remove();
            this.showIngredientShopUI(); // 刷新
          }
        });
      });
    }

    document.getElementById('btn-close-shop')?.addEventListener('click', () => {
      shopPanel.remove();
    });
  }

  /** 显示雇佣员工 UI */
  private showHireEmployeeUI(): void {
    const overlay = document.getElementById('ui-overlay');
    if (!overlay) return;

    const candidates = this.employeeSystem.generateDailyCandidates();

    const hirePanel = document.createElement('div');
    hirePanel.className = 'flex items-center justify-center w-full h-full pointer-events-auto';
    hirePanel.id = 'hire-panel';
    hirePanel.innerHTML = `
      <div class="game-panel p-6 max-w-lg w-full max-h-[80vh] overflow-y-auto">
        <h2 class="text-xl font-bold mb-4">雇佣员工</h2>
        <p class="text-sm text-gray-300 mb-4">今日候选人 | 资金: $${this.store.getState().economy.money}</p>
        <div id="candidate-list" class="space-y-3 mb-4"></div>
        <button id="btn-close-hire" class="game-button game-button-primary w-full">关闭</button>
      </div>
    `;

    overlay.appendChild(hirePanel);

    const listEl = document.getElementById('candidate-list');
    if (listEl) {
      for (const candidate of candidates) {
        const item = document.createElement('div');
        item.className = 'p-3 bg-white/5 rounded';
        item.innerHTML = `
          <div class="flex justify-between items-center">
            <div>
              <div class="font-bold">${candidate.name}</div>
              <div class="text-xs text-gray-400">${candidate.preview}</div>
              <div class="text-xs text-yellow-400">薪资: $${candidate.salary}/天</div>
            </div>
            <button class="hire-btn game-button game-button-success px-3 py-1 text-sm" data-id="${candidate.id}">雇佣</button>
          </div>
        `;
        listEl.appendChild(item);
      }

      listEl.querySelectorAll('.hire-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          const candidateId = (btn as HTMLElement).dataset.id!;
          const candidate = candidates.find(c => c.id === candidateId);
          if (candidate) {
            this.employeeSystem.hireCandidate(candidate);
            hirePanel.remove();
            this.showHireEmployeeUI(); // 刷新
          }
        });
      });
    }

    document.getElementById('btn-close-hire')?.addEventListener('click', () => {
      hirePanel.remove();
    });
  }

  /** 显示打烊结算 UI */
  private showClosingSummaryUI(): void {
    const overlay = document.getElementById('ui-overlay');
    if (!overlay) return;

    // 移除旧面板
    const oldSummary = document.getElementById('closing-summary');
    if (oldSummary) oldSummary.remove();

    const state = this.store.getState();
    const { dailyEarnings, dailyExpenses } = state.economy;
    const dailyProfit = dailyEarnings - dailyExpenses;
    const { customersSatisfied, customersToday, customersLost } = state.dayCycle;
    const satisfactionRate = customersToday > 0 ? customersSatisfied / customersToday : 0;

    const summaryPanel = document.createElement('div');
    summaryPanel.id = 'closing-summary';
    summaryPanel.className = 'flex items-center justify-center w-full h-full pointer-events-auto';
    summaryPanel.innerHTML = `
      <div class="game-panel p-6 text-center max-w-md">
        <h2 class="text-2xl font-bold mb-4">第 ${state.dayCycle.day} 天结算</h2>

        <div class="space-y-3 text-left mb-6">
          <div class="flex justify-between p-2 bg-white/5 rounded">
            <span>营业收入</span>
            <span class="text-green-400">+$${dailyEarnings}</span>
          </div>
          <div class="flex justify-between p-2 bg-white/5 rounded">
            <span>支出</span>
            <span class="text-red-400">-$${dailyExpenses}</span>
          </div>
          <div class="flex justify-between p-2 bg-white/10 rounded font-bold">
            <span>净利润</span>
            <span class="${dailyProfit >= 0 ? 'text-green-400' : 'text-red-400'}">
              ${dailyProfit >= 0 ? '+' : ''}$${dailyProfit}
            </span>
          </div>
          <hr class="border-white/10">
          <div class="flex justify-between p-2 bg-white/5 rounded">
            <span>服务顾客</span>
            <span>${customersSatisfied}/${customersToday}</span>
          </div>
          <div class="flex justify-between p-2 bg-white/5 rounded">
            <span>流失顾客</span>
            <span class="text-red-400">${customersLost}</span>
          </div>
          <div class="flex justify-between p-2 bg-white/5 rounded">
            <span>满意度</span>
            <span>${(satisfactionRate * 100).toFixed(0)}%</span>
          </div>
          <div class="flex justify-between p-2 bg-white/5 rounded">
            <span>餐厅星级</span>
            <span class="text-yellow-400">${'★'.repeat(state.reputation.stars)}${'☆'.repeat(5 - state.reputation.stars)}</span>
          </div>
          <div class="flex justify-between p-2 bg-white/5 rounded">
            <span>当前资金</span>
            <span class="text-yellow-400 font-bold">$${state.economy.money}</span>
          </div>
        </div>

        <button id="btn-next-day" class="game-button game-button-primary w-full py-3">
          进入管理阶段
        </button>
        <p class="text-xs text-gray-500 mt-2">按 Space 快速继续</p>
      </div>
    `;

    overlay.appendChild(summaryPanel);

    document.getElementById('btn-next-day')?.addEventListener('click', () => {
      summaryPanel.remove();
      this.dayCycleSystem.advancePhase(GamePhase.Closing);
    });
  }

  /** 显示管理阶段 UI */
  private showManagementUI(): void {
    const overlay = document.getElementById('ui-overlay');
    if (!overlay) return;

    // 移除旧面板
    const oldMgmt = document.getElementById('management-panel');
    if (oldMgmt) oldMgmt.remove();

    const state = this.store.getState();
    const availableUpgrades = this.upgradeSystem.getAvailableUpgrades();

    const mgmtPanel = document.createElement('div');
    mgmtPanel.id = 'management-panel';
    mgmtPanel.className = 'flex items-center justify-center w-full h-full pointer-events-auto';
    mgmtPanel.innerHTML = `
      <div class="game-panel p-6 max-w-2xl w-full max-h-[85vh] overflow-y-auto">
        <h2 class="text-2xl font-bold mb-2">管理阶段</h2>
        <p class="text-sm text-gray-300 mb-4">
          资金: $${state.economy.money} | 第 ${state.dayCycle.day + 1} 天即将开始
        </p>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
          <!-- 升级商店 -->
          <div>
            <h3 class="text-lg font-bold mb-2">升级商店</h3>
            <div id="upgrade-list" class="space-y-2 max-h-60 overflow-y-auto"></div>
          </div>

          <!-- 员工管理 -->
          <div>
            <h3 class="text-lg font-bold mb-2">员工管理</h3>
            <div id="employee-list" class="space-y-2 max-h-60 overflow-y-auto"></div>
            <button id="btn-hire-more" class="game-button game-button-secondary w-full mt-2 text-sm">
              查看今日候选人
            </button>
          </div>
        </div>

        <!-- 活跃事件 -->
        <div id="active-events-section" class="mb-4" style="display:none">
          <h3 class="text-lg font-bold mb-2">活跃事件</h3>
          <div id="active-events-list" class="space-y-2"></div>
        </div>

        <div class="flex gap-3">
          <button id="btn-start-next-day" class="game-button game-button-success flex-1 py-3">
            开始下一天
          </button>
          <button id="btn-save-game" class="game-button game-button-secondary px-4 py-3">
            保存
          </button>
        </div>
        <p class="text-xs text-gray-500 mt-2 text-center">按 Space 快速开始下一天</p>
      </div>
    `;

    overlay.appendChild(mgmtPanel);

    // 填充升级列表
    const upgradeListEl = document.getElementById('upgrade-list');
    if (upgradeListEl) {
      if (availableUpgrades.length === 0) {
        upgradeListEl.innerHTML = '<p class="text-sm text-gray-400">暂无可购买的升级</p>';
      } else {
        for (const upgrade of availableUpgrades) {
          const item = document.createElement('div');
          item.className = 'p-2 bg-white/5 rounded flex justify-between items-center';
          item.innerHTML = `
            <div>
              <div class="text-sm font-semibold">${upgrade.name}</div>
              <div class="text-xs text-gray-400">${upgrade.description}</div>
            </div>
            <button class="upgrade-buy-btn game-button game-button-success px-2 py-1 text-xs" data-id="${upgrade.id}">
              $${upgrade.cost}
            </button>
          `;
          upgradeListEl.appendChild(item);
        }

        upgradeListEl.querySelectorAll('.upgrade-buy-btn').forEach(btn => {
          btn.addEventListener('click', () => {
            const upgradeId = (btn as HTMLElement).dataset.id!;
            if (this.upgradeSystem.purchaseUpgrade(upgradeId)) {
              mgmtPanel.remove();
              this.showManagementUI(); // 刷新
            }
          });
        });
      }
    }

    // 填充员工列表
    const employeeListEl = document.getElementById('employee-list');
    if (employeeListEl) {
      const employees = state.employees;
      if (employees.length === 0) {
        employeeListEl.innerHTML = '<p class="text-sm text-gray-400">暂无员工</p>';
      } else {
        for (const emp of employees) {
          const item = document.createElement('div');
          item.className = 'p-2 bg-white/5 rounded flex justify-between items-center';
          item.innerHTML = `
            <div>
              <div class="text-sm font-semibold">${emp.name} (Lv.${emp.level})</div>
              <div class="text-xs text-gray-400">
                ${emp.role} | 薪资: $${emp.salary}/天 | 疲劳: ${emp.fatigue.toFixed(0)}%
              </div>
            </div>
            <button class="fire-btn game-button game-button-secondary px-2 py-1 text-xs text-red-400" data-id="${emp.id}">
              解雇
            </button>
          `;
          employeeListEl.appendChild(item);
        }

        employeeListEl.querySelectorAll('.fire-btn').forEach(btn => {
          btn.addEventListener('click', () => {
            const empId = (btn as HTMLElement).dataset.id!;
            this.employeeSystem.fireEmployee(empId);
            mgmtPanel.remove();
            this.showManagementUI();
          });
        });
      }
    }

    // 显示活跃事件
    const activeEvents = this.eventSystem.getActiveEventDetails();
    if (activeEvents.length > 0) {
      const eventsSection = document.getElementById('active-events-section');
      const eventsList = document.getElementById('active-events-list');
      if (eventsSection && eventsList) {
        eventsSection.style.display = 'block';
        for (const evt of activeEvents) {
          const item = document.createElement('div');
          item.className = 'p-2 bg-white/5 rounded text-sm';
          item.innerHTML = `
            <span>${evt.def.name}</span>
            <span class="text-xs text-gray-400 ml-2">剩余 ${evt.remainingDays} 天</span>
          `;
          eventsList.appendChild(item);
        }
      }
    }

    // 绑定按钮
    document.getElementById('btn-start-next-day')?.addEventListener('click', () => {
      mgmtPanel.remove();
      this.dayCycleSystem.endManagement();
    });

    document.getElementById('btn-save-game')?.addEventListener('click', () => {
      this.saveGame();
    });

    document.getElementById('btn-hire-more')?.addEventListener('click', () => {
      this.showHireEmployeeUI();
    });
  }

  /** 显示选择事件 UI */
  private showChoiceEventUI(): void {
    const pendingEvent = this.eventSystem.getPendingChoiceEvent();
    if (!pendingEvent || !pendingEvent.choiceOptions) return;

    const overlay = document.getElementById('ui-overlay');
    if (!overlay) return;

    const choicePanel = document.createElement('div');
    choicePanel.className = 'flex items-center justify-center w-full h-full pointer-events-auto';
    choicePanel.id = 'choice-event-panel';
    choicePanel.innerHTML = `
      <div class="game-panel p-6 text-center max-w-md">
        <h2 class="text-xl font-bold mb-2">${pendingEvent.name}</h2>
        <p class="text-gray-300 mb-6">${pendingEvent.description}</p>
        <div class="space-y-3">
          ${pendingEvent.choiceOptions.map((opt, i) => `
            <button class="choice-btn game-button game-button-secondary w-full py-3" data-index="${i}">
              ${opt.label}
            </button>
          `).join('')}
        </div>
      </div>
    `;

    overlay.appendChild(choicePanel);

    choicePanel.querySelectorAll('.choice-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const index = parseInt((btn as HTMLElement).dataset.index!);
        this.eventSystem.makeChoice(index);
        choicePanel.remove();
      });
    });
  }

  /** 显示事件通知 */
  private showEventNotification(data: {
    name?: string;
    description?: string;
    type?: string;
  }): void {
    const overlay = document.getElementById('ui-overlay');
    if (!overlay) return;

    const notif = document.createElement('div');
    const bgColors: Record<string, string> = {
      positive: 'bg-green-600/90',
      negative: 'bg-red-600/90',
      choice: 'bg-blue-600/90',
    };
    const bgColor = bgColors[data.type ?? ''] ?? 'bg-gray-600/90';

    notif.className = `absolute top-24 left-1/2 -translate-x-1/2 ${bgColor} text-white px-6 py-3 rounded-lg shadow-lg pointer-events-auto max-w-sm text-center`;
    notif.innerHTML = `
      <div class="font-bold">${data.name ?? ''}</div>
      <div class="text-sm opacity-90">${data.description ?? ''}</div>
    `;
    overlay.appendChild(notif);

    setTimeout(() => {
      notif.style.transition = 'opacity 0.5s';
      notif.style.opacity = '0';
      setTimeout(() => notif.remove(), 500);
    }, 4000);
  }

  /** 显示暂停覆盖层 */
  private showPauseOverlay(): void {
    const overlay = document.getElementById('ui-overlay');
    if (!overlay) return;

    // 移除旧的暂停面板
    const oldPause = document.getElementById('pause-overlay');
    if (oldPause) oldPause.remove();

    const pausePanel = document.createElement('div');
    pausePanel.id = 'pause-overlay';
    pausePanel.className = 'flex items-center justify-center w-full h-full pointer-events-auto';
    pausePanel.innerHTML = `
      <div class="game-panel p-8 text-center max-w-sm">
        <h2 class="text-2xl font-bold mb-4">游戏暂停</h2>
        <div class="space-y-3">
          <button id="btn-resume" class="game-button game-button-primary w-full py-3">
            继续游戏
          </button>
          <button id="btn-pause-save" class="game-button game-button-secondary w-full py-3">
            保存游戏
          </button>
          <button id="btn-pause-settings" class="game-button game-button-secondary w-full py-3">
            设置
          </button>
          <button id="btn-pause-menu" class="game-button game-button-secondary w-full py-3 text-red-400">
            返回主菜单
          </button>
        </div>
        <p class="text-xs text-gray-500 mt-4">按 Esc 继续</p>
      </div>
    `;

    overlay.appendChild(pausePanel);

    document.getElementById('btn-resume')?.addEventListener('click', () => this.togglePause());
    document.getElementById('btn-pause-save')?.addEventListener('click', () => this.saveGame());
    document.getElementById('btn-pause-settings')?.addEventListener('click', () => this.showSettings());
    document.getElementById('btn-pause-menu')?.addEventListener('click', () => {
      pausePanel.remove();
      this.returnToMainMenu();
    });
  }

  /** 显示 HUD */
  private showHUD(): void {
    const overlay = document.getElementById('ui-overlay');
    if (!overlay) return;

    // 移除旧 HUD
    const oldHud = document.getElementById('game-hud');
    if (oldHud) oldHud.remove();

    const hud = document.createElement('div');
    hud.id = 'game-hud';
    hud.className = 'absolute top-0 left-0 right-0 pointer-events-none p-4';
    hud.innerHTML = `
      <div class="flex justify-between items-start">
        <!-- 左上：经济信息 -->
        <div class="game-panel px-4 py-2 pointer-events-auto">
          <div class="flex items-center gap-4">
            <div class="flex items-center gap-1">
              <span class="text-yellow-400 text-lg">$</span>
              <span id="hud-money" class="text-white font-bold text-lg">$${this.store.getState().economy.money}</span>
            </div>
            <div class="flex items-center gap-1">
              <span class="text-lg">D</span>
              <span id="hud-day" class="text-white">Day ${this.store.getState().dayCycle.day}</span>
            </div>
            <div class="flex items-center gap-1">
              <span class="text-lg">C</span>
              <span id="hud-customers" class="text-white">${this.store.getState().customers.length}</span>
            </div>
          </div>
        </div>

        <!-- 中上：阶段信息 -->
        <div class="game-panel px-4 py-2">
          <div class="flex items-center gap-2">
            <span id="hud-phase" class="text-white font-semibold">准备中</span>
            <span id="hud-timer" class="text-orange-400 font-mono">--:--</span>
          </div>
        </div>

        <!-- 右上：声誉和暂停 -->
        <div class="flex gap-2">
          <div class="game-panel px-4 py-2">
            <div class="flex items-center gap-1">
              <span id="hud-stars" class="text-yellow-400">${'★'.repeat(this.store.getState().reputation.stars)}${'☆'.repeat(5 - this.store.getState().reputation.stars)}</span>
            </div>
          </div>
          <button id="btn-pause" class="game-panel px-3 py-2 pointer-events-auto cursor-pointer hover:bg-white/10 transition-colors">
            ||
          </button>
        </div>
      </div>
    `;

    overlay.appendChild(hud);

    document.getElementById('btn-pause')?.addEventListener('click', () => this.togglePause());
  }

  /** 更新 UI */
  private updateUI(): void {
    const state = this.store.getState();

    // 更新 HUD
    const moneyEl = document.getElementById('hud-money');
    if (moneyEl) moneyEl.textContent = `$${state.economy.money}`;

    const dayEl = document.getElementById('hud-day');
    if (dayEl) dayEl.textContent = `Day ${state.dayCycle.day}`;

    const customersEl = document.getElementById('hud-customers');
    if (customersEl) customersEl.textContent = `${state.customers.length}`;

    const phaseEl = document.getElementById('hud-phase');
    if (phaseEl) {
      const phaseNames: Record<string, string> = {
        [GamePhase.Preparation]: '准备中',
        [GamePhase.MorningRush]: '早高峰',
        [GamePhase.Break]: '休息',
        [GamePhase.EveningRush]: '晚高峰',
        [GamePhase.Closing]: '打烊结算',
        [GamePhase.Management]: '管理阶段',
        [GamePhase.Paused]: '已暂停',
      };
      phaseEl.textContent = phaseNames[state.dayCycle.phase] ?? state.dayCycle.phase;
    }

    const timerEl = document.getElementById('hud-timer');
    if (timerEl) {
      const minutes = Math.floor(state.dayCycle.phaseTimer / 60);
      const seconds = Math.floor(state.dayCycle.phaseTimer % 60);
      timerEl.textContent = `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
    }

    const starsEl = document.getElementById('hud-stars');
    if (starsEl) {
      starsEl.textContent = '★'.repeat(state.reputation.stars) + '☆'.repeat(5 - state.reputation.stars);
    }
  }

  // ==========================================
  // 游戏控制
  // ==========================================

  /** 暂停/恢复 */
  private togglePause(): void {
    const state = this.store.getState();

    if (state.dayCycle.phase === GamePhase.Paused) {
      // 恢复游戏
      this.store.updateDayCycle({ phase: this.previousPhase });
      this.gameLoop.setPaused(false);
      this.isPaused = false;

      // 移除暂停面板
      const pausePanel = document.getElementById('pause-overlay');
      if (pausePanel) pausePanel.remove();
    } else if (this.isGameStarted) {
      // 暂停游戏
      this.previousPhase = state.dayCycle.phase;
      this.store.updateDayCycle({ phase: GamePhase.Paused });
      this.gameLoop.setPaused(true);
      this.isPaused = true;
    }
  }

  /** 保存游戏 */
  private saveGame(): void {
    this.saveManager.saveToSlot(0, `Day ${this.store.getState().dayCycle.day}`);
  }

  /** 加载游戏 */
  private loadGame(): void {
    this.clearUI();
    if (this.saveManager.loadFromSlot(0) || this.saveManager.loadAutoSave()) {
      this.isGameStarted = true;
      this.isPaused = false;
      this.showHUD();
      this.gameLoop.start();
      globalEventBus.emit(EventType.Toast, {
        message: '存档已加载！',
        type: 'success',
      });
    } else {
      globalEventBus.emit(EventType.Toast, {
        message: '存档加载失败',
        type: 'error',
      });
    }
  }

  /** 返回主菜单 */
  private returnToMainMenu(): void {
    this.gameLoop.stop();
    this.isGameStarted = false;
    this.isPaused = false;
    this.cookingSystem.reset();
    this.cookingOrderMap.clear();
    this.clearUI(false); // 清除所有 UI 包括 HUD
    this.showMainMenu();
  }

  /** 显示设置面板 */
  private showSettings(): void {
    const overlay = document.getElementById('ui-overlay');
    if (!overlay) return;

    const settingsPanel = document.createElement('div');
    settingsPanel.className = 'flex items-center justify-center w-full h-full pointer-events-auto';
    settingsPanel.id = 'settings-panel';
    settingsPanel.innerHTML = `
      <div class="game-panel p-6 max-w-sm w-full">
        <h2 class="text-xl font-bold mb-4">设置</h2>

        <div class="space-y-4">
          <div>
            <label class="text-sm text-gray-300 block mb-1">音乐音量</label>
            <input type="range" min="0" max="100" value="70" class="w-full" id="music-volume">
          </div>
          <div>
            <label class="text-sm text-gray-300 block mb-1">音效音量</label>
            <input type="range" min="0" max="100" value="80" class="w-full" id="sfx-volume">
          </div>
        </div>

        <button id="btn-close-settings" class="game-button game-button-primary w-full mt-6">
          关闭
        </button>
      </div>
    `;

    overlay.appendChild(settingsPanel);

    document.getElementById('btn-close-settings')?.addEventListener('click', () => {
      settingsPanel.remove();
    });
  }

  /** 显示 Toast 通知 */
  private showToast(data: { message: string; type?: string }): void {
    const overlay = document.getElementById('ui-overlay');
    if (!overlay) return;

    const toast = document.createElement('div');
    const type = data.type || 'info';
    const bgColors: Record<string, string> = {
      success: 'bg-green-600',
      error: 'bg-red-600',
      warning: 'bg-yellow-600',
      info: 'bg-blue-600',
    };

    toast.className = `toast absolute top-20 right-4 ${bgColors[type] || bgColors.info} text-white px-4 py-2 rounded-lg shadow-lg pointer-events-auto`;
    toast.textContent = data.message;
    overlay.appendChild(toast);

    setTimeout(() => {
      toast.style.transition = 'opacity 0.3s';
      toast.style.opacity = '0';
      setTimeout(() => toast.remove(), 300);
    }, 3000);
  }
}

// ==========================================
// 启动游戏
// ==========================================

// ==========================================
// 启动游戏
// ==========================================

/** 检测 WebGL 支持 */
function checkWebGLSupport(): { supported: boolean; renderer: string } {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) {
      return { supported: false, renderer: 'none' };
    }
    const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
    const renderer = debugInfo
      ? gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL)
      : 'WebGL supported';
    return { supported: true, renderer: String(renderer) };
  } catch {
    return { supported: false, renderer: 'error' };
  }
}

/** 显示 WebGL 不支持提示 */
function showWebGLError(): void {
  const overlay = document.getElementById('ui-overlay');
  if (!overlay) return;

  overlay.innerHTML = `
    <div class="flex items-center justify-center w-full h-full pointer-events-auto">
      <div class="game-panel p-8 text-center max-w-lg">
        <div class="text-6xl mb-4">🎮</div>
        <h1 class="text-2xl font-bold mb-3 text-white">3D 餐厅经营大师</h1>
        <div class="bg-red-500/20 border border-red-500/40 rounded-lg p-4 mb-6">
          <p class="text-red-400 font-semibold mb-2">⚠️ WebGL 不可用</p>
          <p class="text-gray-300 text-sm">
            您的浏览器或运行环境不支持 WebGL，无法运行 3D 游戏。<br>
            请尝试以下解决方案：
          </p>
          <ul class="text-gray-400 text-sm mt-2 text-left space-y-1">
            <li>• 在本地电脑的浏览器中打开此页面（推荐 Chrome/Edge）</li>
            <li>• 确保浏览器已启用硬件加速</li>
            <li>• 更新显卡驱动到最新版本</li>
            <li>• 如果使用远程桌面，请启用 GPU 加速</li>
          </ul>
        </div>
        <button onclick="location.reload()" class="game-button game-button-primary">
          🔄 重新检测
        </button>
      </div>
    </div>
  `;
}

window.addEventListener('DOMContentLoaded', () => {
  const webgl = checkWebGLSupport();
  if (!webgl.supported) {
    console.warn('[Game] WebGL not supported:', webgl.renderer);
    showWebGLError();
    return;
  }
  console.log('[Game] WebGL supported:', webgl.renderer);
  new Game();
});
