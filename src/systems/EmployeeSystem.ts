// ==========================================
// 员工系统 - 员工招聘、AI、技能与疲劳管理
// ==========================================

import {
  EmployeeRole,
  EmployeeState,
  StationType,
  EventType,
} from '../types/index.ts';
import type {
  EmployeeStats,
  EmployeeStateData,
  GamePhase,
} from '../types/index.ts';
import type { EventBus } from '../core/EventBus.ts';
import type { GameStore } from '../core/GameStore.ts';

// ==========================================
// 常量配置
// ==========================================

/** 疲劳基础增长速率（每30秒） */
const FATIGUE_BASE_RATE = 5;

/** 疲劳恢复速率（休息区，每秒） */
const FATIGUE_RECOVERY_RATE = 3;

/** 自动休息疲劳阈值 */
const FATIGUE_AUTO_REST_THRESHOLD = 80;

/** 疲劳效率惩罚阈值 */
const FATIGUE_PENALTIES: ReadonlyArray<{ threshold: number; penalty: number }> = [
  { threshold: 30, penalty: 0.2 },   // -20%
  { threshold: 60, penalty: 0.4 },   // -40%
  { threshold: 80, penalty: 0.6 },   // -60%
];

/** 升级所需经验值公式系数 */
const XP_BASE = 100;
const XP_GROWTH = 1.5;

/** 每日候选人数范围 */
const CANDIDATES_MIN = 3;
const CANDIDATES_MAX = 5;

/** 员工姓名池 */
const FIRST_NAMES: readonly string[] = [
  '小明', '小红', '大伟', '丽华', '志强', '秀英', '建国', '美玲',
  '浩然', '雨萱', '子涵', '梓轩', '欣怡', '思远', '雅琪', '俊杰',
  '嘉豪', '诗涵', '天佑', '若曦', '宇航', '梦瑶', '文博', '心怡',
];

const LAST_NAMES: readonly string[] = [
  '王', '李', '张', '刘', '陈', '杨', '赵', '黄', '周', '吴',
  '徐', '孙', '胡', '朱', '高', '林', '何', '郭', '马', '罗',
];

/** 角色对应的关键属性权重 */
const ROLE_STAT_WEIGHTS: Record<EmployeeRole, Partial<Record<keyof EmployeeStats, number>>> = {
  [EmployeeRole.Chef]: {
    cuttingSpeed: 3,
    cookingMastery: 3,
    foodQuality: 2,
    multitask: 1,
  },
  [EmployeeRole.Waiter]: {
    serveSpeed: 3,
    socialSkill: 3,
    orderEfficiency: 2,
    stamina: 1,
  },
  [EmployeeRole.Cashier]: {
    orderEfficiency: 3,
    socialSkill: 2,
    serveSpeed: 1,
  },
  [EmployeeRole.Cleaner]: {
    stamina: 3,
    multitask: 2,
  },
};

/** 角色基础薪资 */
const ROLE_BASE_SALARY: Record<EmployeeRole, number> = {
  [EmployeeRole.Chef]: 150,
  [EmployeeRole.Waiter]: 100,
  [EmployeeRole.Cashier]: 90,
  [EmployeeRole.Cleaner]: 80,
};

/** 角色对应工位类型 */
const ROLE_STATION_MAP: Record<EmployeeRole, StationType[]> = {
  [EmployeeRole.Chef]: [
    StationType.CuttingBoard,
    StationType.Stove,
    StationType.Oven,
    StationType.Fryer,
    StationType.Steamer,
    StationType.HoldingStation,
  ],
  [EmployeeRole.Waiter]: [StationType.Plating],
  [EmployeeRole.Cashier]: [],
  [EmployeeRole.Cleaner]: [StationType.Sink],
};

// ==========================================
// 工具函数
// ==========================================

/** 生成随机整数 [min, max] */
function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

/** 生成随机浮点数 [min, max) */
function randomFloat(min: number, max: number): number {
  return Math.random() * (max - min) + min;
}

/** 生成随机员工姓名 */
function generateName(): string {
  const last = LAST_NAMES[Math.floor(Math.random() * LAST_NAMES.length)];
  const first = FIRST_NAMES[Math.floor(Math.random() * FIRST_NAMES.length)];
  return `${last}${first}`;
}

/** 生成唯一 ID */
function generateId(): string {
  return `emp_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
}

/** 根据角色生成随机属性 */
function generateStats(role: EmployeeRole, day: number): EmployeeStats {
  // 天数越高，属性范围越高
  const dayBonus = Math.min(day * 0.1, 3);
  const weights = ROLE_STAT_WEIGHTS[role];

  const stats: Record<string, number> = {};
  const allKeys: (keyof EmployeeStats)[] = [
    'cuttingSpeed', 'cookingMastery', 'foodQuality',
    'orderEfficiency', 'serveSpeed', 'socialSkill',
    'stamina', 'learning', 'multitask',
  ];

  for (const key of allKeys) {
    const weight = weights[key] ?? 0;
    // 权重越高，基础值越高，范围越窄
    const base = 1 + weight * 1.5 + dayBonus;
    const range = Math.max(1, 4 - weight);
    stats[key] = Math.min(10, Math.max(1, Math.round(randomFloat(base, base + range))));
  }

  return stats as unknown as EmployeeStats;
}

/** 计算升级所需经验值 */
function getXpForLevel(level: number): number {
  return Math.floor(XP_BASE * Math.pow(XP_GROWTH, level - 1));
}

/** 计算疲劳效率乘数 */
function getFatigueEfficiencyMultiplier(fatigue: number): number {
  let penalty = 0;
  for (const { threshold, penalty: p } of FATIGUE_PENALTIES) {
    if (fatigue >= threshold) {
      penalty = p;
    }
  }
  return 1 - penalty;
}

// ==========================================
// 候选人接口
// ==========================================

export interface EmployeeCandidate {
  id: string;
  name: string;
  role: EmployeeRole;
  stats: EmployeeStats;
  salary: number;
  preview: string; // 角色描述
}

// ==========================================
// 员工系统
// ==========================================

export class EmployeeSystem {
  private eventBus: EventBus;
  private store: GameStore;
  private fatigueAccumulators: Map<string, number> = new Map();
  private todayCandidates: EmployeeCandidate[] = [];
  private candidatesGeneratedToday: number = 0;

  constructor(eventBus: EventBus, store: GameStore) {
    this.eventBus = eventBus;
    this.store = store;
  }

  // ==========================================
  // 候选人管理
  // ==========================================

  /**
   * 生成当天的候选人列表（3-5人）
   */
  generateDailyCandidates(): EmployeeCandidate[] {
    const state = this.store.getState();
    const day = state.dayCycle.day;
    const count = randomInt(CANDIDATES_MIN, CANDIDATES_MAX);
    const candidates: EmployeeCandidate[] = [];

    const roles = Object.values(EmployeeRole);

    for (let i = 0; i < count; i++) {
      const role = roles[Math.floor(Math.random() * roles.length)];
      const stats = generateStats(role, day);
      const salary = this.calculateSalary(role, stats);
      const preview = this.generatePreview(role, stats);

      candidates.push({
        id: generateId(),
        name: generateName(),
        role,
        stats,
        salary,
        preview,
      });
    }

    this.todayCandidates = candidates;
    this.candidatesGeneratedToday = day;
    return candidates;
  }

  /**
   * 获取今天的候选人
   */
  getTodayCandidates(): EmployeeCandidate[] {
    const state = this.store.getState();
    if (this.candidatesGeneratedToday !== state.dayCycle.day) {
      return this.generateDailyCandidates();
    }
    return this.todayCandidates;
  }

  /**
   * 雇佣候选人
   */
  hireCandidate(candidate: EmployeeCandidate): boolean {
    const state = this.store.getState();

    // 检查金钱是否足够支付首日薪资
    if (state.economy.money < candidate.salary) {
      this.eventBus.emit(EventType.Toast, {
        message: '资金不足，无法雇佣该员工',
        type: 'error',
      });
      return false;
    }

    const employee: EmployeeStateData = {
      id: candidate.id,
      name: candidate.name,
      role: candidate.role,
      state: EmployeeState.Idle,
      position: { x: 0, y: 0, z: 0 },
      targetPosition: { x: 0, y: 0, z: 0 },
      stats: { ...candidate.stats },
      level: 1,
      experience: 0,
      fatigue: 0,
      salary: candidate.salary,
      assignedStation: null,
    };

    this.store.addEmployee(employee);

    // 扣除雇佣费用（首日薪资）
    this.store.updateEconomy({
      money: state.economy.money - candidate.salary,
      salaryCosts: state.economy.salaryCosts + candidate.salary,
    });

    // 从候选人列表移除
    this.todayCandidates = this.todayCandidates.filter(c => c.id !== candidate.id);

    this.eventBus.emit(EventType.Toast, {
      message: `${candidate.name} 已加入团队！`,
      type: 'success',
    });

    return true;
  }

  /**
   * 解雇员工
   */
  fireEmployee(employeeId: string): void {
    const state = this.store.getState();
    const employee = state.employees.find(e => e.id === employeeId);
    if (!employee) return;

    // 清除工位分配
    if (employee.assignedStation) {
      this.store.updateKitchenStation(employee.assignedStation, {
        assignedEmployeeId: null,
        isOccupied: false,
      });
    }

    this.store.removeEmployee(employeeId);
    this.fatigueAccumulators.delete(employeeId);

    this.eventBus.emit(EventType.Toast, {
      message: `${employee.name} 已被解雇`,
      type: 'warning',
    });
  }

  // ==========================================
  // 工位分配
  // ==========================================

  /**
   * 分配员工到工位
   */
  assignToStation(employeeId: string, stationId: string): boolean {
    const state = this.store.getState();
    const employee = state.employees.find(e => e.id === employeeId);
    if (!employee) return false;

    const station = state.kitchenStations.find(s => s.id === stationId);
    if (!station) return false;

    // 检查工位是否已被占用
    if (station.isOccupied && station.assignedEmployeeId !== employeeId) {
      this.eventBus.emit(EventType.Toast, {
        message: '该工位已被其他员工占用',
        type: 'error',
      });
      return false;
    }

    // 检查角色是否匹配工位类型
    const validStations = ROLE_STATION_MAP[employee.role];
    if (validStations.length > 0 && !validStations.includes(station.type)) {
      this.eventBus.emit(EventType.Toast, {
        message: `${employee.name} 不适合该工位`,
        type: 'error',
      });
      return false;
    }

    // 如果员工已有工位，先释放
    if (employee.assignedStation && employee.assignedStation !== stationId) {
      this.store.updateKitchenStation(employee.assignedStation, {
        assignedEmployeeId: null,
        isOccupied: false,
      });
    }

    // 分配新工位
    this.store.updateEmployee(employeeId, {
      assignedStation: stationId,
      state: EmployeeState.Working,
    });
    this.store.updateKitchenStation(stationId, {
      assignedEmployeeId: employeeId,
      isOccupied: true,
    });

    return true;
  }

  /**
   * 从工位解除分配
   */
  unassignFromStation(employeeId: string): void {
    const state = this.store.getState();
    const employee = state.employees.find(e => e.id === employeeId);
    if (!employee || !employee.assignedStation) return;

    this.store.updateKitchenStation(employee.assignedStation, {
      assignedEmployeeId: null,
      isOccupied: false,
    });
    this.store.updateEmployee(employeeId, {
      assignedStation: null,
      state: EmployeeState.Idle,
    });
  }

  // ==========================================
  // 员工 AI - 自动执行工位任务
  // ==========================================

  /**
   * 更新所有员工的 AI 行为
   */
  updateEmployees(dt: number, currentPhase: GamePhase): void {
    const state = this.store.getState();

    for (const employee of state.employees) {
      this.updateEmployeeAI(employee, dt, currentPhase);
    }
  }

  /**
   * 更新单个员工的 AI
   */
  private updateEmployeeAI(employee: EmployeeStateData, dt: number, _currentPhase: GamePhase): void {
    // 更新疲劳
    this.updateFatigue(employee, dt);

    // 检查是否需要自动休息
    if (employee.fatigue >= FATIGUE_AUTO_REST_THRESHOLD && employee.state !== EmployeeState.Resting) {
      this.sendToRest(employee);
      return;
    }

    // 根据状态执行行为
    switch (employee.state) {
      case EmployeeState.Idle:
        this.handleIdle(employee);
        break;
      case EmployeeState.Working:
        this.handleWorking(employee, dt);
        break;
      case EmployeeState.Resting:
        this.handleResting(employee, dt);
        break;
      case EmployeeState.Moving:
        this.handleMoving(employee, dt);
        break;
    }
  }

  /**
   * 空闲状态：寻找可执行的任务
   */
  private handleIdle(employee: EmployeeStateData): void {
    // 如果已分配工位，开始工作
    if (employee.assignedStation) {
      const state = this.store.getState();
      const station = state.kitchenStations.find(s => s.id === employee.assignedStation);
      if (station && !station.currentDish) {
        this.store.updateEmployee(employee.id, {
          state: EmployeeState.Moving,
          targetPosition: station.position,
        });
      }
    }
  }

  /**
   * 工作状态：执行工位任务
   */
  private handleWorking(employee: EmployeeStateData, dt: number): void {
    if (!employee.assignedStation) {
      this.store.updateEmployee(employee.id, { state: EmployeeState.Idle });
      return;
    }

    const state = this.store.getState();
    const station = state.kitchenStations.find(s => s.id === employee.assignedStation);
    if (!station || !station.currentDish) {
      this.store.updateEmployee(employee.id, { state: EmployeeState.Idle });
      return;
    }

    // 根据员工属性计算工作效率
    const efficiency = this.getEmployeeEfficiency(employee);
    const speedBonus = this.getStationSpeedBonus(employee, station.type);

    // 推进烹饪进度
    const progress = station.cookProgress + dt * speedBonus * efficiency;
    this.store.updateKitchenStation(station.id, { cookProgress: progress });

    // 检查烹饪是否完成（进度 >= 100 表示完成）
    if (progress >= 100) {
      this.completeCooking(employee, station.id);
    }

    // 工作中给予经验
    this.gainExperience(employee.id, dt * 2);
  }

  /**
   * 休息状态：恢复疲劳
   */
  private handleResting(employee: EmployeeStateData, dt: number): void {
    const recovery = FATIGUE_RECOVERY_RATE * dt;
    const newFatigue = Math.max(0, employee.fatigue - recovery);

    this.store.updateEmployee(employee.id, { fatigue: newFatigue });

    // 疲劳恢复到安全水平后回到空闲状态
    if (newFatigue <= 20) {
      this.store.updateEmployee(employee.id, { state: EmployeeState.Idle });
    }
  }

  /**
   * 移动状态：向目标位置移动
   */
  private handleMoving(employee: EmployeeStateData, dt: number): void {
    const speed = 3.0; // 移动速度
    const dx = employee.targetPosition.x - employee.position.x;
    const dz = employee.targetPosition.z - employee.position.z;
    const distance = Math.sqrt(dx * dx + dz * dz);

    if (distance < 0.1) {
      // 到达目标位置
      this.store.updateEmployee(employee.id, {
        position: { ...employee.targetPosition },
        state: EmployeeState.Working,
      });
    } else {
      const moveX = (dx / distance) * speed * dt;
      const moveZ = (dz / distance) * speed * dt;
      this.store.updateEmployee(employee.id, {
        position: {
          x: employee.position.x + moveX,
          y: employee.position.y,
          z: employee.position.z + moveZ,
        },
      });
    }
  }

  // ==========================================
  // 疲劳系统
  // ==========================================

  /**
   * 更新员工疲劳值
   */
  private updateFatigue(employee: EmployeeStateData, dt: number): void {
    // 仅在工作状态下积累疲劳
    if (employee.state !== EmployeeState.Working) return;

    // 获取或初始化疲劳累积器
    let accumulator = this.fatigueAccumulators.get(employee.id) ?? 0;
    accumulator += dt;

    // 每30秒增加一次疲劳
    if (accumulator >= 30) {
      accumulator -= 30;

      // 体力属性降低疲劳增长速率
      const staminaReduction = employee.stats.stamina * 0.3;
      const fatigueGain = Math.max(1, FATIGUE_BASE_RATE - staminaReduction);
      const newFatigue = Math.min(100, employee.fatigue + fatigueGain);

      this.store.updateEmployee(employee.id, { fatigue: newFatigue });
    }

    this.fatigueAccumulators.set(employee.id, accumulator);
  }

  /**
   * 发送员工去休息
   */
  private sendToRest(employee: EmployeeStateData): void {
    // 如果在工作，先释放工位
    if (employee.assignedStation && employee.state === EmployeeState.Working) {
      this.store.updateKitchenStation(employee.assignedStation, {
        isOccupied: false,
      });
    }

    this.store.updateEmployee(employee.id, {
      state: EmployeeState.Resting,
      targetPosition: { x: -5, y: 0, z: 0 }, // 休息区位置
    });

    this.eventBus.emit(EventType.Toast, {
      message: `${employee.name} 疲劳过高，自动休息中`,
      type: 'warning',
    });
  }

  /**
   * 手动安排员工休息
   */
  sendEmployeeToRest(employeeId: string): void {
    const state = this.store.getState();
    const employee = state.employees.find(e => e.id === employeeId);
    if (!employee) return;

    this.sendToRest(employee);
  }

  // ==========================================
  // 经验与升级
  // ==========================================

  /**
   * 获取经验值
   */
  private gainExperience(employeeId: string, amount: number): void {
    const state = this.store.getState();
    const employee = state.employees.find(e => e.id === employeeId);
    if (!employee) return;

    // 检查是否有经验加成事件
    const xpMultiplier = this.getXpMultiplier();
    const finalXp = amount * xpMultiplier;

    let newExp = employee.experience + finalXp;
    let newLevel = employee.level;
    let leveledUp = false;
    const statIncreases: Partial<EmployeeStats> = {};

    // 检查升级
    while (newExp >= getXpForLevel(newLevel)) {
      newExp -= getXpForLevel(newLevel);
      newLevel++;
      leveledUp = true;

      // 升级时随机提升 1-2 项属性
      const statKeys = Object.keys(employee.stats) as (keyof EmployeeStats)[];
      const improvements = randomInt(1, 2);
      for (let i = 0; i < improvements; i++) {
        const key = statKeys[Math.floor(Math.random() * statKeys.length)];
        const current = employee.stats[key];
        if (current < 10) {
          (statIncreases as Record<string, number>)[key] = current + 1;
        }
      }
    }

    const updates: Partial<EmployeeStateData> = {
      experience: newExp,
      level: newLevel,
    };

    if (Object.keys(statIncreases).length > 0) {
      updates.stats = { ...employee.stats, ...statIncreases };
    }

    this.store.updateEmployee(employeeId, updates);

    if (leveledUp) {
      this.eventBus.emit(EventType.Toast, {
        message: `${employee.name} 升级到 Lv.${newLevel}！`,
        type: 'success',
      });
    }
  }

  /**
   * 获取经验倍率（受活跃事件影响）
   */
  private getXpMultiplier(): number {
    const state = this.store.getState();
    let multiplier = 1;

    for (const event of state.activeEvents) {
      // 简单检查事件效果中是否有经验倍率
      // 实际事件效果由 EventSystem 管理，这里读取全局状态
    }

    return multiplier;
  }

  // ==========================================
  // 效率计算
  // ==========================================

  /**
   * 获取员工综合效率（含疲劳惩罚）
   */
  getEmployeeEfficiency(employee: EmployeeStateData): number {
    const fatigueMultiplier = getFatigueEfficiencyMultiplier(employee.fatigue);
    return fatigueMultiplier;
  }

  /**
   * 获取员工在特定工位的速度加成
   */
  private getStationSpeedBonus(employee: EmployeeStateData, stationType: StationType): number {
    let bonus = 1.0;

    switch (stationType) {
      case StationType.CuttingBoard:
        bonus = 0.5 + employee.stats.cuttingSpeed * 0.15;
        break;
      case StationType.Stove:
        bonus = 0.5 + employee.stats.cookingMastery * 0.15;
        break;
      case StationType.Oven:
        bonus = 0.5 + employee.stats.cookingMastery * 0.12;
        break;
      case StationType.Fryer:
        bonus = 0.5 + employee.stats.cookingMastery * 0.13;
        break;
      case StationType.Steamer:
        bonus = 0.5 + employee.stats.cookingMastery * 0.13;
        break;
      case StationType.Plating:
        bonus = 0.5 + employee.stats.serveSpeed * 0.15;
        break;
      case StationType.Sink:
        bonus = 0.5 + employee.stats.multitask * 0.15;
        break;
      default:
        bonus = 1.0;
    }

    return bonus;
  }

  // ==========================================
  // 烹饪完成处理
  // ==========================================

  /**
   * 完成烹饪任务
   */
  private completeCooking(employee: EmployeeStateData, stationId: string): void {
    const state = this.store.getState();
    const station = state.kitchenStations.find(s => s.id === stationId);
    if (!station) return;

    // 根据员工品质属性决定菜品品质
    const qualityRoll = Math.random() * 10;
    let quality: string;
    if (qualityRoll < employee.stats.foodQuality * 0.8) {
      quality = 'perfect';
    } else if (qualityRoll < employee.stats.foodQuality * 1.2) {
      quality = 'good';
    } else {
      quality = 'normal';
    }

    // 重置工位
    this.store.updateKitchenStation(stationId, {
      currentDish: null,
      cookProgress: 0,
    });

    // 给予更多经验
    this.gainExperience(employee.id, 10);

    // 触发烹饪完成事件
    this.eventBus.emit(EventType.CookingCompleted, {
      employeeId: employee.id,
      employeeName: employee.name,
      stationId,
      quality,
    });
  }

  // ==========================================
  // 工具方法
  // ==========================================

  /**
   * 计算员工薪资
   */
  private calculateSalary(role: EmployeeRole, stats: EmployeeStats): number {
    const base = ROLE_BASE_SALARY[role];
    // 属性越高薪资越高
    const statAvg = Object.values(stats).reduce((a, b) => a + b, 0) / Object.values(stats).length;
    const bonus = Math.floor((statAvg - 3) * 15);
    return Math.max(base, base + bonus);
  }

  /**
   * 生成候选人预览描述
   */
  private generatePreview(role: EmployeeRole, stats: EmployeeStats): string {
    const roleNames: Record<EmployeeRole, string> = {
      [EmployeeRole.Chef]: '厨师',
      [EmployeeRole.Waiter]: '服务员',
      [EmployeeRole.Cashier]: '收银员',
      [EmployeeRole.Cleaner]: '清洁工',
    };

    let bestStat = '';
    let bestValue = 0;
    const statNames: Record<string, string> = {
      cuttingSpeed: '切配速度',
      cookingMastery: '烹饪精通',
      foodQuality: '菜品品质',
      orderEfficiency: '点餐效率',
      serveSpeed: '上菜速度',
      socialSkill: '应对能力',
      stamina: '体力',
      learning: '学习能力',
      multitask: '多任务处理',
    };

    for (const [key, value] of Object.entries(stats)) {
      if (value > bestValue) {
        bestValue = value;
        bestStat = statNames[key] ?? key;
      }
    }

    return `${roleNames[role]} | 擅长: ${bestStat}(${bestValue})`;
  }

  /**
   * 获取所有员工信息
   */
  getAllEmployees(): readonly EmployeeStateData[] {
    return this.store.getState().employees;
  }

  /**
   * 获取指定员工
   */
  getEmployee(employeeId: string): EmployeeStateData | undefined {
    return this.store.getState().employees.find(e => e.id === employeeId);
  }

  /**
   * 每日结算：支付薪资
   */
  processDailySalary(): number {
    const state = this.store.getState();
    let totalSalary = 0;

    for (const employee of state.employees) {
      totalSalary += employee.salary;
    }

    if (totalSalary > 0) {
      this.store.updateEconomy({
        money: state.economy.money - totalSalary,
        salaryCosts: state.economy.salaryCosts + totalSalary,
        dailyExpenses: state.economy.dailyExpenses + totalSalary,
      });
    }

    // 重置所有员工疲劳
    for (const employee of state.employees) {
      this.store.updateEmployee(employee.id, {
        fatigue: 0,
        state: EmployeeState.Idle,
      });
    }

    this.fatigueAccumulators.clear();

    return totalSalary;
  }

  /**
   * 获取疲劳效率乘数（静态方法，供外部使用）
   */
  static getFatiguePenalty(fatigue: number): number {
    return getFatigueEfficiencyMultiplier(fatigue);
  }
}
