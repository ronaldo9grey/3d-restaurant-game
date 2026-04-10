// ==========================================
// 核心类型定义
// ==========================================

/** 2D/3D 向量 */
export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

/** 游戏阶段 */
export enum GamePhase {
  MainMenu = 'mainMenu',
  Preparation = 'preparation',     // 开店准备
  MorningRush = 'morningRush',     // 早高峰
  Break = 'break',                 // 休息调整
  EveningRush = 'eveningRush',     // 晚高峰
  Closing = 'closing',             // 打烊结算
  Management = 'management',       // 升级管理阶段
  Paused = 'paused',               // 暂停
}

/** 顾客状态 */
export enum CustomerState {
  Spawning = 'spawning',
  WalkingToRestaurant = 'walkingToRestaurant',
  Queuing = 'queuing',
  BeingSeated = 'beingSeated',
  BrowsingMenu = 'browsingMenu',
  WaitingToOrder = 'waitingToOrder',
  WaitingForFood = 'waitingForFood',
  Eating = 'eating',
  WaitingToPay = 'waitingToPay',
  Leaving = 'leaving',
  AngryLeaving = 'angryLeaving',
}

/** 顾客类型 */
export enum CustomerType {
  Normal = 'normal',
  Business = 'business',
  Family = 'family',
  Critic = 'critic',
  VIP = 'vip',
  Regular = 'regular',
}

/** 食物品质 */
export enum FoodQuality {
  Raw = 'raw',
  Undercooked = 'undercooked',
  Perfect = 'perfect',
  Overcooked = 'overcooked',
  Burnt = 'burnt',
}

/** 烹饪设备类型 */
export enum StationType {
  CuttingBoard = 'cuttingBoard',
  Stove = 'stove',
  Oven = 'oven',
  Fryer = 'fryer',
  Steamer = 'steamer',
  HoldingStation = 'holdingStation',
  Sink = 'sink',
  Plating = 'plating',
}

/** 员工岗位 */
export enum EmployeeRole {
  Chef = 'chef',
  Waiter = 'waiter',
  Cashier = 'cashier',
  Cleaner = 'cleaner',
}

/** 员工状态 */
export enum EmployeeState {
  Idle = 'idle',
  Moving = 'moving',
  Working = 'working',
  Resting = 'resting',
}

/** 升级类别 */
export enum UpgradeCategory {
  Equipment = 'equipment',
  Decoration = 'decoration',
  Menu = 'menu',
  Expansion = 'expansion',
}

/** 事件类型 */
export enum EventType {
  // 顾客事件
  CustomerEntered = 'customerEntered',
  CustomerSeated = 'customerSeated',
  CustomerOrdered = 'customerOrdered',
  CustomerServed = 'customerServed',
  CustomerPaid = 'customerPaid',
  CustomerLeft = 'customerLeft',
  CustomerAngryLeft = 'customerAngryLeft',

  // 烹饪事件
  CookingStarted = 'cookingStarted',
  CookingProgress = 'cookingProgress',
  CookingCompleted = 'cookingCompleted',
  CookingFailed = 'cookingFailed',

  // 经济事件
  MoneyChanged = 'moneyChanged',
  DayEnded = 'dayEnded',
  DayStarted = 'dayStarted',

  // 升级事件
  UpgradePurchased = 'upgradePurchased',
  EmployeeHired = 'employeeHired',
  EmployeeFired = 'employeeFired',

  // 系统事件
  PhaseChanged = 'phaseChanged',
  GameSaved = 'gameSaved',
  GameLoaded = 'gameLoaded',
  RandomEvent = 'randomEvent',
  Toast = 'toast',
}

// ==========================================
// 数据接口
// ==========================================

/** 食材定义 */
export interface IngredientDef {
  id: string;
  name: string;
  icon: string;
  cost: number;
  shelfLife: number; // 天数
  category: string;
}

/** 菜谱定义 */
export interface RecipeDef {
  id: string;
  name: string;
  icon: string;
  ingredients: { ingredientId: string; amount: number }[];
  station: StationType;
  cookTime: number; // 秒
  perfectWindow: [number, number]; // 完美烹饪时间窗口
  burnTime: number; // 烧焦时间
  basePrice: number;
  unlockDay: number;
  unlockCost?: number;
  complexity: number; // 1-5
}

/** 顾客类型属性 */
export interface CustomerTypeStats {
  patience: number;
  spendingMultiplier: number;
  orderSize: number;
  patienceDrain: number;
  tipMultiplier: number;
}

/** 员工属性 */
export interface EmployeeStats {
  cuttingSpeed: number;      // 切配速度
  cookingMastery: number;    // 烹饪精通
  foodQuality: number;       // 菜品品质
  orderEfficiency: number;   // 点餐效率
  serveSpeed: number;        // 上菜速度
  socialSkill: number;       // 应对能力
  stamina: number;           // 体力
  learning: number;          // 学习能力
  multitask: number;         // 多任务处理
}

/** 升级定义 */
export interface UpgradeDef {
  id: string;
  name: string;
  description: string;
  category: UpgradeCategory;
  level: number;
  maxLevel: number;
  cost: number;
  effect: Record<string, number>;
  unlockDay?: number;
  prerequisite?: string;
}

/** 随机事件定义 */
export interface RandomEventDef {
  id: string;
  name: string;
  description: string;
  type: 'positive' | 'negative' | 'choice';
  effect: Record<string, number | boolean>;
  duration?: number; // 持续天数
  choiceOptions?: { label: string; effect: Record<string, number | boolean> }[];
}

// ==========================================
// 运行时状态接口
// ==========================================

/** 顾客运行时状态 */
export interface CustomerStateData {
  id: string;
  type: CustomerType;
  state: CustomerState;
  position: Vec3;
  targetPosition: Vec3;
  patience: number;
  maxPatience: number;
  order: string | null; // 菜谱 ID
  tableId: string | null;
  satisfaction: number;
  tipAmount: number;
  stateTimer: number;
}

/** 员工运行时状态 */
export interface EmployeeStateData {
  id: string;
  name: string;
  role: EmployeeRole;
  state: EmployeeState;
  position: Vec3;
  targetPosition: Vec3;
  stats: EmployeeStats;
  level: number;
  experience: number;
  fatigue: number;
  salary: number;
  assignedStation: string | null;
}

/** 厨房工位状态 */
export interface KitchenStationState {
  id: string;
  type: StationType;
  level: number;
  position: Vec3;
  isOccupied: boolean;
  currentDish: string | null;
  cookProgress: number;
  assignedEmployeeId: string | null;
}

/** 餐桌状态 */
export interface TableState {
  id: string;
  position: Vec3;
  capacity: number;
  currentCustomers: string[];
  isAvailable: boolean;
  comfortLevel: number;
}

/** 经济状态 */
export interface EconomyState {
  money: number;
  totalEarnings: number;
  totalExpenses: number;
  dailyEarnings: number;
  dailyExpenses: number;
  dailyProfit: number;
  ingredientCosts: number;
  salaryCosts: number;
}

/** 库存状态 */
export interface InventoryState {
  items: Record<string, { count: number; shelfLifeRemaining: number }>;
}

/** 升级状态 */
export interface UpgradeState {
  purchased: Record<string, number>; // upgradeId -> level
}

/** 声誉状态 */
export interface ReputationState {
  stars: number;
  recentSatisfactions: number[]; // 最近30天满意度
  totalCustomersServed: number;
}

/** 日循环状态 */
export interface DayCycleState {
  day: number;
  phase: GamePhase;
  phaseTimer: number; // 当前阶段剩余时间（秒）
  customersToday: number;
  customersSatisfied: number;
  customersLost: number;
}

/** 完整游戏状态 */
export interface GameState {
  economy: EconomyState;
  inventory: InventoryState;
  upgrades: UpgradeState;
  reputation: ReputationState;
  dayCycle: DayCycleState;
  customers: CustomerStateData[];
  employees: EmployeeStateData[];
  kitchenStations: KitchenStationState[];
  tables: TableState[];
  unlockedRecipes: string[];
  activeEvents: { eventId: string; remainingDays: number }[];
}

/** 游戏事件 */
export interface GameEvent {
  type: EventType;
  data?: unknown;
  timestamp: number;
}
