// ==========================================
// 游戏内菜单面板（暂停菜单）
// ==========================================

import type { EventBus } from '../core/EventBus.ts';
import { EventType, GamePhase } from '../types/index.ts';
import type { SaveManager, SaveSlotInfo } from '../utils/SaveManager.ts';

// ==========================================
// 类型定义
// ==========================================

/** 菜单面板配置 */
interface MenuPanelConfig {
  eventBus: EventBus;
  saveManager: SaveManager;
  currentPhase: GamePhase;
}

/** 菜单面板回调 */
interface MenuPanelCallbacks {
  onResume?: () => void;
  onSave?: (slotIndex: number) => void;
  onLoad?: (slotIndex: number) => void;
  onSettings?: () => void;
  onReturnToMainMenu?: () => void;
}

// ==========================================
// 菜单面板类
// ==========================================

export class MenuPanel {
  private eventBus: EventBus;
  private saveManager: SaveManager;
  private currentPhase: GamePhase;
  private callbacks: MenuPanelCallbacks;
  private container: HTMLDivElement | null = null;
  private isVisible = false;
  private unsubscribeFns: Array<() => void> = [];
  private activeSubPanel: 'none' | 'save' | 'load' | 'settings' = 'none';

  constructor(config: MenuPanelConfig, callbacks?: MenuPanelCallbacks) {
    this.eventBus = config.eventBus;
    this.saveManager = config.saveManager;
    this.currentPhase = config.currentPhase;
    this.callbacks = callbacks ?? {};
  }

  // ==========================================
  // 公开方法
  // ==========================================

  /**
   * 显示菜单面板
   */
  show(): void {
    if (this.isVisible) return;

    const overlay = document.getElementById('ui-overlay');
    if (!overlay) {
      console.error('[MenuPanel] #ui-overlay 元素未找到');
      return;
    }

    this.container = this.createPanel();
    overlay.appendChild(this.container);
    this.isVisible = true;
    this.bindEvents();

    // 发送暂停事件
    this.eventBus.emit(EventType.PhaseChanged, {
      oldPhase: this.currentPhase,
      newPhase: GamePhase.Paused,
    });
  }

  /**
   * 隐藏菜单面板
   */
  hide(): void {
    if (!this.isVisible || !this.container) return;

    this.unbindEvents();
    this.container.remove();
    this.container = null;
    this.isVisible = false;
    this.activeSubPanel = 'none';
  }

  /**
   * 更新当前游戏阶段
   */
  setCurrentPhase(phase: GamePhase): void {
    this.currentPhase = phase;
  }

  // ==========================================
  // 面板创建
  // ==========================================

  /**
   * 创建菜单面板 DOM
   */
  private createPanel(): HTMLDivElement {
    const panel = document.createElement('div');
    panel.className = 'absolute inset-0 flex items-center justify-center pointer-events-auto z-50';
    panel.innerHTML = `
      <!-- 背景遮罩 -->
      <div id="menu-backdrop" class="absolute inset-0 bg-black/60 backdrop-blur-sm"></div>

      <!-- 面板主体 -->
      <div class="relative bg-stone-900/95 border border-stone-600/50 rounded-2xl shadow-2xl
                  w-full max-w-sm mx-4 overflow-hidden">
        <!-- 头部 -->
        <div class="text-center px-6 py-5 border-b border-stone-700/30">
          <h2 class="text-xl font-bold text-stone-200">游戏菜单</h2>
          <p class="text-sm text-stone-500 mt-1">游戏已暂停</p>
        </div>

        <!-- 主菜单按钮 -->
        <div id="menu-main-buttons" class="px-4 py-4 space-y-2">
          <button class="menu-btn w-full px-4 py-3 rounded-xl text-left flex items-center gap-3
                         bg-stone-800/60 hover:bg-emerald-900/40 border border-stone-700/30
                         hover:border-emerald-700/50 transition-all duration-200 group"
                  data-action="resume">
            <span class="w-10 h-10 flex items-center justify-center rounded-lg
                         bg-emerald-900/40 group-hover:bg-emerald-800/60 text-emerald-400
                         text-lg transition-colors duration-200">▶</span>
            <div>
              <p class="text-stone-200 font-medium">继续游戏</p>
              <p class="text-xs text-stone-500">返回餐厅继续经营</p>
            </div>
          </button>

          <button class="menu-btn w-full px-4 py-3 rounded-xl text-left flex items-center gap-3
                         bg-stone-800/60 hover:bg-blue-900/40 border border-stone-700/30
                         hover:border-blue-700/50 transition-all duration-200 group"
                  data-action="save">
            <span class="w-10 h-10 flex items-center justify-center rounded-lg
                         bg-blue-900/40 group-hover:bg-blue-800/60 text-blue-400
                         text-lg transition-colors duration-200">💾</span>
            <div>
              <p class="text-stone-200 font-medium">保存游戏</p>
              <p class="text-xs text-stone-500">保存当前进度到存档槽位</p>
            </div>
          </button>

          <button class="menu-btn w-full px-4 py-3 rounded-xl text-left flex items-center gap-3
                         bg-stone-800/60 hover:bg-amber-900/40 border border-stone-700/30
                         hover:border-amber-700/50 transition-all duration-200 group"
                  data-action="load">
            <span class="w-10 h-10 flex items-center justify-center rounded-lg
                         bg-amber-900/40 group-hover:bg-amber-800/60 text-amber-400
                         text-lg transition-colors duration-200">📂</span>
            <div>
              <p class="text-stone-200 font-medium">加载游戏</p>
              <p class="text-xs text-stone-500">从存档槽位加载进度</p>
            </div>
          </button>

          <button class="menu-btn w-full px-4 py-3 rounded-xl text-left flex items-center gap-3
                         bg-stone-800/60 hover:bg-purple-900/40 border border-stone-700/30
                         hover:border-purple-700/50 transition-all duration-200 group"
                  data-action="settings">
            <span class="w-10 h-10 flex items-center justify-center rounded-lg
                         bg-purple-900/40 group-hover:bg-purple-800/60 text-purple-400
                         text-lg transition-colors duration-200">⚙️</span>
            <div>
              <p class="text-stone-200 font-medium">设置</p>
              <p class="text-xs text-stone-500">音量、画面等设置</p>
            </div>
          </button>

          <div class="border-t border-stone-700/30 my-2"></div>

          <button class="menu-btn w-full px-4 py-3 rounded-xl text-left flex items-center gap-3
                         bg-stone-800/60 hover:bg-red-900/40 border border-stone-700/30
                         hover:border-red-700/50 transition-all duration-200 group"
                  data-action="mainmenu">
            <span class="w-10 h-10 flex items-center justify-center rounded-lg
                         bg-red-900/40 group-hover:bg-red-800/60 text-red-400
                         text-lg transition-colors duration-200">🏠</span>
            <div>
              <p class="text-stone-200 font-medium">返回主菜单</p>
              <p class="text-xs text-stone-500">返回游戏主界面（未保存的进度将丢失）</p>
            </div>
          </button>
        </div>

        <!-- 子面板容器 -->
        <div id="menu-sub-panel" class="hidden">
          <!-- 动态填充：存档槽位列表 -->
        </div>
      </div>
    `;

    return panel;
  }

  // ==========================================
  // 子面板：存档槽位
  // ==========================================

  /**
   * 显示保存子面板
   */
  private showSaveSubPanel(): void {
    this.activeSubPanel = 'save';
    this.renderSlotSubPanel('save');
  }

  /**
   * 显示加载子面板
   */
  private showLoadSubPanel(): void {
    this.activeSubPanel = 'load';
    this.renderSlotSubPanel('load');
  }

  /**
   * 渲染存档槽位子面板
   */
  private renderSlotSubPanel(mode: 'save' | 'load'): void {
    if (!this.container) return;

    const mainButtons = this.container.querySelector('#menu-main-buttons');
    const subPanel = this.container.querySelector('#menu-sub-panel');

    if (!mainButtons || !subPanel) return;

    mainButtons.classList.add('hidden');
    subPanel.classList.remove('hidden');

    const slots = this.saveManager.getAllSlotInfo();
    const isSave = mode === 'save';

    subPanel.innerHTML = `
      <!-- 子面板头部 -->
      <div class="flex items-center justify-between px-6 py-4 border-b border-stone-700/30">
        <button id="menu-sub-back"
                class="flex items-center gap-2 text-stone-400 hover:text-stone-200
                       transition-colors duration-200">
          <span>←</span>
          <span class="text-sm">返回</span>
        </button>
        <h3 class="text-lg font-bold text-stone-200">${isSave ? '保存游戏' : '加载游戏'}</h3>
        <div class="w-16"></div>
      </div>

      <!-- 存档槽位列表 -->
      <div class="px-4 py-4 space-y-3">
        ${slots.map((slot, index) => this.createSlotCard(slot, index, isSave)).join('')}
      </div>
    `;

    // 绑定返回按钮
    const backBtn = subPanel.querySelector('#menu-sub-back');
    if (backBtn) {
      const handler = () => this.showMainButtons();
      backBtn.addEventListener('click', handler);
      this.unsubscribeFns.push(() => backBtn.removeEventListener('click', handler));
    }

    // 绑定槽位按钮
    const slotBtns = subPanel.querySelectorAll('.slot-action-btn');
    slotBtns.forEach(btn => {
      const handler = () => {
        const slotIndex = parseInt((btn as HTMLElement).dataset.slotIndex ?? '0', 10);
        if (isSave) {
          this.handleSave(slotIndex);
        } else {
          this.handleLoad(slotIndex);
        }
      };
      btn.addEventListener('click', handler);
      this.unsubscribeFns.push(() => btn.removeEventListener('click', handler));
    });
  }

  /**
   * 创建存档槽位卡片
   */
  private createSlotCard(slot: SaveSlotInfo, index: number, isSave: boolean): string {
    const hasData = slot.hasData;
    const meta = slot.metadata;

    if (hasData && meta) {
      const date = new Date(meta.timestamp);
      const dateStr = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
      const timeStr = `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;

      return `
        <div class="bg-stone-800/60 border border-stone-700/30 rounded-xl p-4
                    hover:border-amber-700/40 transition-colors duration-200">
          <div class="flex items-center justify-between">
            <div class="flex-1 min-w-0">
              <div class="flex items-center gap-2 mb-1">
                <span class="text-lg font-bold text-stone-200">${meta.slotName}</span>
                <span class="text-xs text-stone-500">槽位 ${index + 1}</span>
              </div>
              <div class="flex items-center gap-3 text-xs text-stone-500">
                <span>第 ${meta.day} 天</span>
                <span>¥${meta.money.toLocaleString()}</span>
                <span>${'⭐'.repeat(Math.min(5, Math.floor(meta.stars)))}</span>
              </div>
              <p class="text-xs text-stone-600 mt-1">${dateStr} ${timeStr}</p>
            </div>
            <button class="slot-action-btn px-4 py-2 rounded-lg font-medium text-sm
                           transition-colors duration-200
                           ${isSave
                             ? 'bg-blue-600 hover:bg-blue-500 text-white'
                             : 'bg-amber-600 hover:bg-amber-500 text-white'}"
                    data-slot-index="${index}">
              ${isSave ? '覆盖保存' : '加载'}
            </button>
          </div>
        </div>
      `;
    }

    // 空槽位
    if (isSave) {
      return `
        <div class="bg-stone-800/30 border border-dashed border-stone-700/50 rounded-xl p-4
                    hover:border-blue-700/50 transition-colors duration-200">
          <div class="flex items-center justify-between">
            <div>
              <p class="text-stone-500 font-medium">空槽位 ${index + 1}</p>
              <p class="text-xs text-stone-600 mt-1">点击保存当前进度</p>
            </div>
            <button class="slot-action-btn px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500
                           text-white font-medium text-sm transition-colors duration-200"
                    data-slot-index="${index}">
              保存
            </button>
          </div>
        </div>
      `;
    }

    // 加载模式下的空槽位
    return `
      <div class="bg-stone-800/20 border border-dashed border-stone-700/30 rounded-xl p-4 opacity-50">
        <div class="flex items-center justify-between">
          <div>
            <p class="text-stone-600 font-medium">空槽位 ${index + 1}</p>
            <p class="text-xs text-stone-700 mt-1">没有存档数据</p>
          </div>
          <button disabled
                  class="px-4 py-2 rounded-lg bg-stone-700 text-stone-500
                         cursor-not-allowed font-medium text-sm">
            无数据
          </button>
        </div>
      </div>
    `;
  }

  // ==========================================
  // 子面板：设置
  // ==========================================

  /**
   * 显示设置子面板
   */
  private showSettingsSubPanel(): void {
    this.activeSubPanel = 'settings';

    if (!this.container) return;

    const mainButtons = this.container.querySelector('#menu-main-buttons');
    const subPanel = this.container.querySelector('#menu-sub-panel');

    if (!mainButtons || !subPanel) return;

    mainButtons.classList.add('hidden');
    subPanel.classList.remove('hidden');

    subPanel.innerHTML = `
      <!-- 子面板头部 -->
      <div class="flex items-center justify-between px-6 py-4 border-b border-stone-700/30">
        <button id="menu-sub-back"
                class="flex items-center gap-2 text-stone-400 hover:text-stone-200
                       transition-colors duration-200">
          <span>←</span>
          <span class="text-sm">返回</span>
        </button>
        <h3 class="text-lg font-bold text-stone-200">设置</h3>
        <div class="w-16"></div>
      </div>

      <!-- 设置选项 -->
      <div class="px-6 py-4 space-y-4">
        <!-- BGM 音量 -->
        <div class="flex items-center justify-between">
          <div>
            <p class="text-stone-200 font-medium">背景音乐</p>
            <p class="text-xs text-stone-500">调整背景音乐音量</p>
          </div>
          <input type="range" id="settings-bgm-volume" min="0" max="100" value="70"
                 class="w-32 h-2 bg-stone-700 rounded-lg appearance-none cursor-pointer
                        accent-amber-500">
        </div>

        <!-- SFX 音量 -->
        <div class="flex items-center justify-between">
          <div>
            <p class="text-stone-200 font-medium">音效</p>
            <p class="text-xs text-stone-500">调整游戏音效音量</p>
          </div>
          <input type="range" id="settings-sfx-volume" min="0" max="100" value="80"
                 class="w-32 h-2 bg-stone-700 rounded-lg appearance-none cursor-pointer
                        accent-amber-500">
        </div>

        <!-- UI 音量 -->
        <div class="flex items-center justify-between">
          <div>
            <p class="text-stone-200 font-medium">UI 音效</p>
            <p class="text-xs text-stone-500">调整界面音效音量</p>
          </div>
          <input type="range" id="settings-ui-volume" min="0" max="100" value="90"
                 class="w-32 h-2 bg-stone-700 rounded-lg appearance-none cursor-pointer
                        accent-amber-500">
        </div>

        <div class="border-t border-stone-700/30 my-2"></div>

        <!-- 全屏 -->
        <div class="flex items-center justify-between">
          <div>
            <p class="text-stone-200 font-medium">全屏模式</p>
            <p class="text-xs text-stone-500">切换全屏显示</p>
          </div>
          <button id="settings-fullscreen"
                  class="px-4 py-2 rounded-lg bg-stone-700 hover:bg-stone-600
                         text-stone-300 text-sm font-medium transition-colors duration-200">
            切换全屏
          </button>
        </div>
      </div>
    `;

    // 绑定返回按钮
    const backBtn = subPanel.querySelector('#menu-sub-back');
    if (backBtn) {
      const handler = () => this.showMainButtons();
      backBtn.addEventListener('click', handler);
      this.unsubscribeFns.push(() => backBtn.removeEventListener('click', handler));
    }

    // 绑定全屏按钮
    const fullscreenBtn = subPanel.querySelector('#settings-fullscreen');
    if (fullscreenBtn) {
      const handler = () => {
        try {
          if (document.fullscreenElement) {
            document.exitFullscreen();
          } else {
            document.documentElement.requestFullscreen();
          }
        } catch {
          // 全屏切换失败，静默处理
        }
      };
      fullscreenBtn.addEventListener('click', handler);
      this.unsubscribeFns.push(() => fullscreenBtn.removeEventListener('click', handler));
    }

    // 绑定音量滑块
    const bgmSlider = subPanel.querySelector('#settings-bgm-volume') as HTMLInputElement | null;
    const sfxSlider = subPanel.querySelector('#settings-sfx-volume') as HTMLInputElement | null;
    const uiSlider = subPanel.querySelector('#settings-ui-volume') as HTMLInputElement | null;

    if (bgmSlider) {
      const handler = () => {
        this.eventBus.emit(EventType.Toast, {
          message: `背景音乐音量: ${bgmSlider.value}%`,
          type: 'info',
        });
      };
      bgmSlider.addEventListener('input', handler);
      this.unsubscribeFns.push(() => bgmSlider.removeEventListener('input', handler));
    }

    if (sfxSlider) {
      const handler = () => {
        this.eventBus.emit(EventType.Toast, {
          message: `音效音量: ${sfxSlider.value}%`,
          type: 'info',
        });
      };
      sfxSlider.addEventListener('input', handler);
      this.unsubscribeFns.push(() => sfxSlider.removeEventListener('input', handler));
    }

    if (uiSlider) {
      const handler = () => {
        this.eventBus.emit(EventType.Toast, {
          message: `UI 音效音量: ${uiSlider.value}%`,
          type: 'info',
        });
      };
      uiSlider.addEventListener('input', handler);
      this.unsubscribeFns.push(() => uiSlider.removeEventListener('input', handler));
    }
  }

  // ==========================================
  // 面板切换
  // ==========================================

  /**
   * 显示主菜单按钮
   */
  private showMainButtons(): void {
    if (!this.container) return;

    const mainButtons = this.container.querySelector('#menu-main-buttons');
    const subPanel = this.container.querySelector('#menu-sub-panel');

    if (mainButtons) mainButtons.classList.remove('hidden');
    if (subPanel) subPanel.classList.add('hidden');

    this.activeSubPanel = 'none';
  }

  // ==========================================
  // 操作处理
  // ==========================================

  /**
   * 处理继续游戏
   */
  private handleResume(): void {
    this.hide();

    if (this.callbacks.onResume) {
      this.callbacks.onResume();
    }

    this.eventBus.emit(EventType.PhaseChanged, {
      oldPhase: GamePhase.Paused,
      newPhase: this.currentPhase,
    });
  }

  /**
   * 处理保存
   */
  private handleSave(slotIndex: number): void {
    const success = this.saveManager.saveToSlot(slotIndex);

    if (success && this.callbacks.onSave) {
      this.callbacks.onSave(slotIndex);
    }

    // 刷新存档槽位显示
    if (this.activeSubPanel === 'save') {
      this.renderSlotSubPanel('save');
    }
  }

  /**
   * 处理加载
   */
  private handleLoad(slotIndex: number): void {
    const success = this.saveManager.loadFromSlot(slotIndex);

    if (success) {
      this.hide();

      if (this.callbacks.onLoad) {
        this.callbacks.onLoad(slotIndex);
      }
    }
  }

  /**
   * 处理返回主菜单
   */
  private handleReturnToMainMenu(): void {
    // 确认对话框
    const confirmed = confirm('确定要返回主菜单吗？\n\n未保存的进度将会丢失！');

    if (!confirmed) return;

    this.hide();

    if (this.callbacks.onReturnToMainMenu) {
      this.callbacks.onReturnToMainMenu();
    }

    this.eventBus.emit(EventType.PhaseChanged, {
      oldPhase: GamePhase.Paused,
      newPhase: GamePhase.MainMenu,
    });
  }

  // ==========================================
  // 事件绑定
  // ==========================================

  /**
   * 绑定面板事件
   */
  private bindEvents(): void {
    if (!this.container) return;

    // 背景遮罩点击不关闭（防止误操作）

    // 菜单按钮事件委托
    const mainButtons = this.container.querySelector('#menu-main-buttons');
    if (mainButtons) {
      const handler = (e: Event) => {
        const target = (e.target as HTMLElement).closest('.menu-btn') as HTMLElement | null;
        if (!target) return;

        const action = target.dataset.action;
        switch (action) {
          case 'resume':
            this.handleResume();
            break;
          case 'save':
            this.showSaveSubPanel();
            break;
          case 'load':
            this.showLoadSubPanel();
            break;
          case 'settings':
            this.showSettingsSubPanel();
            if (this.callbacks.onSettings) {
              this.callbacks.onSettings();
            }
            break;
          case 'mainmenu':
            this.handleReturnToMainMenu();
            break;
        }
      };
      mainButtons.addEventListener('click', handler);
      this.unsubscribeFns.push(() => mainButtons.removeEventListener('click', handler));
    }

    // ESC 键关闭
    const keyHandler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (this.activeSubPanel !== 'none') {
          this.showMainButtons();
        } else {
          this.handleResume();
        }
      }
    };
    document.addEventListener('keydown', keyHandler);
    this.unsubscribeFns.push(() => document.removeEventListener('keydown', keyHandler));
  }

  /**
   * 解绑所有事件
   */
  private unbindEvents(): void {
    for (const unsub of this.unsubscribeFns) {
      unsub();
    }
    this.unsubscribeFns = [];
  }
}
