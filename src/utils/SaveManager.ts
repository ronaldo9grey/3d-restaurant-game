// ==========================================
// 存档管理器 - 保存/加载游戏状态
// ==========================================

import type { GameState } from '../types/index.ts';
import { EventType } from '../types/index.ts';
import type { EventBus } from '../core/EventBus.ts';
import type { GameStore } from '../core/GameStore.ts';

// ==========================================
// 常量配置
// ==========================================

/** 存档槽位数 */
const SAVE_SLOT_COUNT = 3;

/** localStorage 存档键前缀 */
const SAVE_KEY_PREFIX = 'restaurant_save_slot_';

/** 自动存档键 */
const AUTO_SAVE_KEY = 'restaurant_autosave';

/** 存档元数据键前缀 */
const SAVE_META_PREFIX = 'restaurant_save_meta_';

/** 单个存档最大大小 (5MB) */
const MAX_SAVE_SIZE = 5 * 1024 * 1024;

/** 存档版本号 */
const SAVE_VERSION = 1;

// ==========================================
// 存档元数据
// ==========================================

export interface SaveMetadata {
  version: number;
  timestamp: number;
  day: number;
  money: number;
  stars: number;
  playTime: number; // 累计游戏时间（秒）
  slotName: string;
  fileSize: number;
}

// ==========================================
// 存档数据结构
// ==========================================

export interface SaveData {
  version: number;
  timestamp: number;
  playTime: number;
  state: GameState;
}

// ==========================================
// 存档槽信息
// ==========================================

export interface SaveSlotInfo {
  slotIndex: number;
  hasData: boolean;
  metadata: SaveMetadata | null;
}

// ==========================================
// 存档管理器
// ==========================================

export class SaveManager {
  private eventBus: EventBus;
  private store: GameStore;
  private totalPlayTime: number = 0;
  private lastSaveTimestamp: number = 0;

  constructor(eventBus: EventBus, store: GameStore) {
    this.eventBus = eventBus;
    this.store = store;

    // 监听游戏加载事件以恢复游玩时间
    this.eventBus.on(EventType.GameLoaded, () => {
      this.loadPlayTime();
    });
  }

  // ==========================================
  // 手动存档
  // ==========================================

  /**
   * 保存到指定槽位
   */
  saveToSlot(slotIndex: number, slotName?: string): boolean {
    if (slotIndex < 0 || slotIndex >= SAVE_SLOT_COUNT) {
      this.eventBus.emit(EventType.Toast, {
        message: `无效的存档槽位: ${slotIndex}`,
        type: 'error',
      });
      return false;
    }

    const saveData = this.createSaveData();

    // 检查存档大小
    const json = JSON.stringify(saveData);
    const fileSize = new Blob([json]).size;

    if (fileSize > MAX_SAVE_SIZE) {
      this.eventBus.emit(EventType.Toast, {
        message: '存档数据过大，保存失败',
        type: 'error',
      });
      return false;
    }

    try {
      // 保存数据
      localStorage.setItem(SAVE_KEY_PREFIX + slotIndex, json);

      // 保存元数据
      const metadata: SaveMetadata = {
        version: SAVE_VERSION,
        timestamp: Date.now(),
        day: saveData.state.dayCycle.day,
        money: saveData.state.economy.money,
        stars: saveData.state.reputation.stars,
        playTime: saveData.playTime,
        slotName: slotName ?? `存档 ${slotIndex + 1}`,
        fileSize,
      };
      localStorage.setItem(SAVE_META_PREFIX + slotIndex, JSON.stringify(metadata));

      this.lastSaveTimestamp = Date.now();

      this.eventBus.emit(EventType.GameSaved, {
        slotIndex,
        timestamp: metadata.timestamp,
      });

      this.eventBus.emit(EventType.Toast, {
        message: `游戏已保存到槽位 ${slotIndex + 1}`,
        type: 'success',
      });

      return true;
    } catch (error) {
      this.eventBus.emit(EventType.Toast, {
        message: `保存失败: ${error instanceof Error ? error.message : '未知错误'}`,
        type: 'error',
      });
      return false;
    }
  }

  /**
   * 从指定槽位加载
   */
  loadFromSlot(slotIndex: number): boolean {
    if (slotIndex < 0 || slotIndex >= SAVE_SLOT_COUNT) {
      this.eventBus.emit(EventType.Toast, {
        message: `无效的存档槽位: ${slotIndex}`,
        type: 'error',
      });
      return false;
    }

    const json = localStorage.getItem(SAVE_KEY_PREFIX + slotIndex);
    if (!json) {
      this.eventBus.emit(EventType.Toast, {
        message: `槽位 ${slotIndex + 1} 没有存档`,
        type: 'warning',
      });
      return false;
    }

    return this.loadSaveData(json);
  }

  // ==========================================
  // 自动存档
  // ==========================================

  /**
   * 自动保存（每天结束时调用）
   */
  autoSave(): boolean {
    const saveData = this.createSaveData();
    const json = JSON.stringify(saveData);
    const fileSize = new Blob([json]).size;

    if (fileSize > MAX_SAVE_SIZE) {
      console.warn('[SaveManager] 自动存档数据过大，跳过保存');
      return false;
    }

    try {
      localStorage.setItem(AUTO_SAVE_KEY, json);
      this.lastSaveTimestamp = Date.now();

      this.eventBus.emit(EventType.GameSaved, {
        type: 'autosave',
        timestamp: Date.now(),
      });

      return true;
    } catch (error) {
      console.error('[SaveManager] 自动存档失败:', error);
      return false;
    }
  }

  /**
   * 加载自动存档
   */
  loadAutoSave(): boolean {
    const json = localStorage.getItem(AUTO_SAVE_KEY);
    if (!json) {
      this.eventBus.emit(EventType.Toast, {
        message: '没有自动存档',
        type: 'warning',
      });
      return false;
    }

    return this.loadSaveData(json);
  }

  /**
   * 检查是否有自动存档
   */
  hasAutoSave(): boolean {
    return localStorage.getItem(AUTO_SAVE_KEY) !== null;
  }

  // ==========================================
  // 存档槽信息
  // ==========================================

  /**
   * 获取所有存档槽信息
   */
  getAllSlotInfo(): SaveSlotInfo[] {
    const slots: SaveSlotInfo[] = [];

    for (let i = 0; i < SAVE_SLOT_COUNT; i++) {
      const hasData = localStorage.getItem(SAVE_KEY_PREFIX + i) !== null;
      let metadata: SaveMetadata | null = null;

      if (hasData) {
        metadata = this.readSlotMetadata(i);
      }

      slots.push({
        slotIndex: i,
        hasData,
        metadata,
      });
    }

    return slots;
  }

  /**
   * 获取指定槽位的元数据
   */
  getSlotInfo(slotIndex: number): SaveSlotInfo {
    const hasData = localStorage.getItem(SAVE_KEY_PREFIX + slotIndex) !== null;
    let metadata: SaveMetadata | null = null;

    if (hasData) {
      metadata = this.readSlotMetadata(slotIndex);
    }

    return {
      slotIndex,
      hasData,
      metadata,
    };
  }

  /**
   * 删除指定槽位的存档
   */
  deleteSlot(slotIndex: number): boolean {
    if (slotIndex < 0 || slotIndex >= SAVE_SLOT_COUNT) return false;

    try {
      localStorage.removeItem(SAVE_KEY_PREFIX + slotIndex);
      localStorage.removeItem(SAVE_META_PREFIX + slotIndex);

      this.eventBus.emit(EventType.Toast, {
        message: `槽位 ${slotIndex + 1} 的存档已删除`,
        type: 'info',
      });

      return true;
    } catch {
      return false;
    }
  }

  // ==========================================
  // 存档验证与恢复
  // ==========================================

  /**
   * 验证存档数据完整性
   */
  validateSaveData(json: string): { valid: boolean; errors: string[]; data?: SaveData } {
    const errors: string[] = [];

    // 1. JSON 解析检查
    let parsed: unknown;
    try {
      parsed = JSON.parse(json);
    } catch {
      errors.push('JSON 格式无效');
      return { valid: false, errors };
    }

    // 2. 基本结构检查
    if (typeof parsed !== 'object' || parsed === null) {
      errors.push('存档数据不是有效对象');
      return { valid: false, errors };
    }

    const saveData = parsed as Record<string, unknown>;

    // 3. 版本检查
    if (typeof saveData.version !== 'number') {
      errors.push('缺少版本号');
    } else if (saveData.version > SAVE_VERSION) {
      errors.push(`存档版本 ${saveData.version} 高于当前版本 ${SAVE_VERSION}`);
    }

    // 4. 时间戳检查
    if (typeof saveData.timestamp !== 'number') {
      errors.push('缺少时间戳');
    }

    // 5. 游戏状态检查
    const state = saveData.state as Record<string, unknown> | undefined;
    if (!state || typeof state !== 'object') {
      errors.push('缺少游戏状态');
    } else {
      // 经济状态
      if (!state.economy || typeof state.economy !== 'object') {
        errors.push('缺少经济状态');
      } else {
        const economy = state.economy as Record<string, unknown>;
        if (typeof economy.money !== 'number') errors.push('经济数据: money 无效');
      }

      // 日循环状态
      if (!state.dayCycle || typeof state.dayCycle !== 'object') {
        errors.push('缺少日循环状态');
      } else {
        const dayCycle = state.dayCycle as Record<string, unknown>;
        if (typeof dayCycle.day !== 'number') errors.push('日循环: day 无效');
        if (typeof dayCycle.phase !== 'string') errors.push('日循环: phase 无效');
      }

      // 声誉状态
      if (!state.reputation || typeof state.reputation !== 'object') {
        errors.push('缺少声誉状态');
      } else {
        const reputation = state.reputation as Record<string, unknown>;
        if (typeof reputation.stars !== 'number') errors.push('声誉: stars 无效');
      }

      // 库存状态
      if (!state.inventory || typeof state.inventory !== 'object') {
        errors.push('缺少库存状态');
      }

      // 升级状态
      if (!state.upgrades || typeof state.upgrades !== 'object') {
        errors.push('缺少升级状态');
      }
    }

    if (errors.length > 0) {
      return { valid: false, errors };
    }

    return { valid: true, errors: [], data: saveData as unknown as SaveData };
  }

  /**
   * 尝试修复损坏的存档
   */
  repairSaveData(json: string): { success: boolean; data?: string; errors: string[] } {
    const { valid, errors, data } = this.validateSaveData(json);

    if (valid && data) {
      return { success: true, data: JSON.stringify(data), errors: [] };
    }

    const repairErrors: string[] = [...errors];
    let parsed: Record<string, unknown>;

    try {
      parsed = JSON.parse(json) as Record<string, unknown>;
    } catch {
      repairErrors.push('无法修复: JSON 完全损坏');
      return { success: false, errors: repairErrors };
    }

    // 尝试修复缺失字段
    if (parsed.state && typeof parsed.state === 'object') {
      const state = parsed.state as Record<string, unknown>;

      // 修复经济状态
      if (!state.economy || typeof state.economy !== 'object') {
        state.economy = {
          money: 500,
          totalEarnings: 0,
          totalExpenses: 0,
          dailyEarnings: 0,
          dailyExpenses: 0,
          dailyProfit: 0,
          ingredientCosts: 0,
          salaryCosts: 0,
        };
        repairErrors.push('已修复: 重置经济状态');
      }

      // 修复日循环状态
      if (!state.dayCycle || typeof state.dayCycle !== 'object') {
        state.dayCycle = {
          day: 1,
          phase: 'management',
          phaseTimer: 0,
          customersToday: 0,
          customersSatisfied: 0,
          customersLost: 0,
        };
        repairErrors.push('已修复: 重置日循环状态');
      }

      // 修复声誉状态
      if (!state.reputation || typeof state.reputation !== 'object') {
        state.reputation = {
          stars: 3,
          recentSatisfactions: [],
          totalCustomersServed: 0,
        };
        repairErrors.push('已修复: 重置声誉状态');
      }

      // 修复缺失数组
      if (!Array.isArray(state.customers)) {
        state.customers = [];
        repairErrors.push('已修复: 重置顾客列表');
      }
      if (!Array.isArray(state.employees)) {
        state.employees = [];
        repairErrors.push('已修复: 重置员工列表');
      }
      if (!Array.isArray(state.kitchenStations)) {
        state.kitchenStations = [];
        repairErrors.push('已修复: 重置厨房工位');
      }
      if (!Array.isArray(state.tables)) {
        state.tables = [];
        repairErrors.push('已修复: 重置餐桌');
      }
      if (!Array.isArray(state.unlockedRecipes)) {
        state.unlockedRecipes = ['fried_egg', 'salad'];
        repairErrors.push('已修复: 重置已解锁菜谱');
      }
      if (!Array.isArray(state.activeEvents)) {
        state.activeEvents = [];
        repairErrors.push('已修复: 重置活跃事件');
      }
    }

    // 修复版本号
    if (typeof parsed.version !== 'number') {
      parsed.version = SAVE_VERSION;
      repairErrors.push('已修复: 设置版本号');
    }

    // 修复时间戳
    if (typeof parsed.timestamp !== 'number') {
      parsed.timestamp = Date.now();
      repairErrors.push('已修复: 设置时间戳');
    }

    // 修复游玩时间
    if (typeof parsed.playTime !== 'number') {
      parsed.playTime = 0;
      repairErrors.push('已修复: 重置游玩时间');
    }

    const repairedJson = JSON.stringify(parsed);
    const repairedValidation = this.validateSaveData(repairedJson);

    if (repairedValidation.valid) {
      return { success: true, data: repairedJson, errors: repairErrors };
    }

    return { success: false, errors: [...repairErrors, ...repairedValidation.errors] };
  }

  // ==========================================
  // 存档大小管理
  // ==========================================

  /**
   * 获取存档大小信息
   */
  getSaveSizeInfo(): {
    autoSave: { exists: boolean; size: number };
    slots: Array<{ index: number; exists: boolean; size: number }>;
    totalSize: number;
  } {
    let totalSize = 0;

    const autoSaveJson = localStorage.getItem(AUTO_SAVE_KEY);
    const autoSaveExists = autoSaveJson !== null;
    const autoSaveSize = autoSaveExists ? new Blob([autoSaveJson!]).size : 0;
    totalSize += autoSaveSize;

    const slots: Array<{ index: number; exists: boolean; size: number }> = [];
    for (let i = 0; i < SAVE_SLOT_COUNT; i++) {
      const json = localStorage.getItem(SAVE_KEY_PREFIX + i);
      const exists = json !== null;
      const size = exists ? new Blob([json!]).size : 0;
      totalSize += size;
      slots.push({ index: i, exists, size });
    }

    return { autoSave: { exists: autoSaveExists, size: autoSaveSize }, slots, totalSize };
  }

  /**
   * 清理过期或损坏的存档
   */
  cleanupSaves(): { deleted: number; errors: string[] } {
    let deleted = 0;
    const errors: string[] = [];

    // 检查自动存档
    const autoJson = localStorage.getItem(AUTO_SAVE_KEY);
    if (autoJson) {
      const validation = this.validateSaveData(autoJson);
      if (!validation.valid) {
        localStorage.removeItem(AUTO_SAVE_KEY);
        deleted++;
        errors.push(`自动存档已清理: ${validation.errors.join(', ')}`);
      }
    }

    // 检查手动存档
    for (let i = 0; i < SAVE_SLOT_COUNT; i++) {
      const json = localStorage.getItem(SAVE_KEY_PREFIX + i);
      if (json) {
        const validation = this.validateSaveData(json);
        if (!validation.valid) {
          // 尝试修复
          const repair = this.repairSaveData(json);
          if (repair.success && repair.data) {
            localStorage.setItem(SAVE_KEY_PREFIX + i, repair.data);
            errors.push(`槽位 ${i + 1} 已修复`);
          } else {
            localStorage.removeItem(SAVE_KEY_PREFIX + i);
            localStorage.removeItem(SAVE_META_PREFIX + i);
            deleted++;
            errors.push(`槽位 ${i + 1} 已清理: ${repair.errors.join(', ')}`);
          }
        }
      }
    }

    return { deleted, errors };
  }

  // ==========================================
  // 内部方法
  // ==========================================

  /**
   * 创建存档数据
   */
  private createSaveData(): SaveData {
    return {
      version: SAVE_VERSION,
      timestamp: Date.now(),
      playTime: this.totalPlayTime,
      state: JSON.parse(this.store.serialize()) as GameState,
    };
  }

  /**
   * 加载存档数据
   */
  private loadSaveData(json: string): boolean {
    // 验证存档
    const validation = this.validateSaveData(json);

    if (!validation.valid) {
      // 尝试修复
      const repair = this.repairSaveData(json);
      if (!repair.success || !repair.data) {
        this.eventBus.emit(EventType.Toast, {
          message: `存档损坏且无法修复: ${validation.errors.join(', ')}`,
          type: 'error',
        });
        return false;
      }

      // 使用修复后的数据
      return this.loadSaveData(repair.data);
    }

    if (!validation.data) {
      this.eventBus.emit(EventType.Toast, {
        message: '存档数据为空',
        type: 'error',
      });
      return false;
    }

    // 反序列化到 GameStore
    const stateJson = JSON.stringify(validation.data.state);
    const success = this.store.deserialize(stateJson);

    if (!success) {
      this.eventBus.emit(EventType.Toast, {
        message: '存档加载失败',
        type: 'error',
      });
      return false;
    }

    // 恢复游玩时间
    this.totalPlayTime = validation.data.playTime;
    this.savePlayTime();

    this.eventBus.emit(EventType.Toast, {
      message: '存档加载成功！',
      type: 'success',
    });

    return true;
  }

  /**
   * 读取槽位元数据
   */
  private readSlotMetadata(slotIndex: number): SaveMetadata | null {
    const metaJson = localStorage.getItem(SAVE_META_PREFIX + slotIndex);
    if (!metaJson) return null;

    try {
      return JSON.parse(metaJson) as SaveMetadata;
    } catch {
      return null;
    }
  }

  /**
   * 保存游玩时间到 localStorage
   */
  private savePlayTime(): void {
    try {
      localStorage.setItem('restaurant_playtime', JSON.stringify(this.totalPlayTime));
    } catch {
      // 忽略存储错误
    }
  }

  /**
   * 从 localStorage 加载游玩时间
   */
  private loadPlayTime(): void {
    try {
      const data = localStorage.getItem('restaurant_playtime');
      if (data) {
        this.totalPlayTime = JSON.parse(data) as number;
      }
    } catch {
      this.totalPlayTime = 0;
    }
  }

  /**
   * 更新累计游玩时间
   */
  updatePlayTime(dt: number): void {
    this.totalPlayTime += dt;

    // 每60秒保存一次游玩时间
    if (this.totalPlayTime - Math.floor(this.totalPlayTime / 60) * 60 < dt) {
      this.savePlayTime();
    }
  }

  /**
   * 获取累计游玩时间
   */
  getPlayTime(): number {
    return this.totalPlayTime;
  }

  /**
   * 获取上次保存时间
   */
  getLastSaveTimestamp(): number {
    return this.lastSaveTimestamp;
  }

  /**
   * 格式化游玩时间
   */
  static formatPlayTime(seconds: number): string {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = Math.floor(seconds % 60);

    if (hours > 0) {
      return `${hours}小时${minutes}分${secs}秒`;
    }
    if (minutes > 0) {
      return `${minutes}分${secs}秒`;
    }
    return `${secs}秒`;
  }

  /**
   * 格式化存档时间戳
   */
  static formatTimestamp(timestamp: number): string {
    const date = new Date(timestamp);
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const hours = String(date.getHours()).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');

    return `${year}-${month}-${day} ${hours}:${minutes}`;
  }

  /**
   * 格式化文件大小
   */
  static formatFileSize(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
}
