// ==========================================
// 商店/升级面板 UI
// ==========================================

import type { UpgradeDef, UpgradeCategory as UpgradeCategoryType } from '../types/index.ts';
import { UpgradeCategory, EventType } from '../types/index.ts';
import type { EventBus } from '../core/EventBus.ts';
import type { GameStore } from '../core/GameStore.ts';
import { UPGRADES } from '../data/upgrades.ts';

// ==========================================
// 类型定义
// ==========================================

/** 商店面板配置 */
interface ShopPanelConfig {
  eventBus: EventBus;
  store: GameStore;
}

/** 标签页定义 */
interface TabDefinition {
  id: UpgradeCategoryType;
  label: string;
  icon: string;
}

// ==========================================
// 标签页配置
// ==========================================

const TABS: TabDefinition[] = [
  { id: UpgradeCategory.Equipment, label: '设备', icon: '🔧' },
  { id: UpgradeCategory.Decoration, label: '装修', icon: '🎨' },
  { id: UpgradeCategory.Menu, label: '菜单', icon: '📋' },
];

// ==========================================
// 商店面板类
// ==========================================

export class ShopPanel {
  private eventBus: EventBus;
  private store: GameStore;
  private container: HTMLDivElement | null = null;
  private isVisible = false;
  private activeTab: UpgradeCategoryType = UpgradeCategory.Equipment;
  private unsubscribeFns: Array<() => void> = [];

  constructor(config: ShopPanelConfig) {
    this.eventBus = config.eventBus;
    this.store = config.store;
  }

  // ==========================================
  // 公开方法
  // ==========================================

  /**
   * 显示商店面板
   */
  show(): void {
    if (this.isVisible) return;

    const overlay = document.getElementById('ui-overlay');
    if (!overlay) {
      console.error('[ShopPanel] #ui-overlay 元素未找到');
      return;
    }

    this.container = this.createPanel();
    overlay.appendChild(this.container);
    this.isVisible = true;
    this.bindEvents();
  }

  /**
   * 隐藏商店面板
   */
  hide(): void {
    if (!this.isVisible || !this.container) return;

    this.unbindEvents();
    this.container.remove();
    this.container = null;
    this.isVisible = false;
  }

  /**
   * 刷新面板内容（金钱变化时调用）
   */
  refresh(): void {
    if (!this.isVisible || !this.container) return;

    const money = this.store.getSection('economy').money;
    const moneyDisplay = this.container.querySelector('#shop-money-display');
    if (moneyDisplay) {
      moneyDisplay.textContent = `¥${money.toLocaleString()}`;
    }

    // 刷新当前标签页的升级列表
    this.renderUpgradeList();
  }

  // ==========================================
  // 面板创建
  // ==========================================

  /**
   * 创建完整的商店面板 DOM
   */
  private createPanel(): HTMLDivElement {
    const money = this.store.getSection('economy').money;
    const day = this.store.getSection('dayCycle').day;

    const panel = document.createElement('div');
    panel.className = 'absolute inset-0 flex items-center justify-center pointer-events-auto z-50';
    panel.innerHTML = `
      <!-- 背景遮罩 -->
      <div id="shop-backdrop" class="absolute inset-0 bg-black/60 backdrop-blur-sm"></div>

      <!-- 面板主体 -->
      <div class="relative bg-stone-900/95 border border-amber-700/50 rounded-2xl shadow-2xl
                  w-full max-w-4xl max-h-[85vh] flex flex-col overflow-hidden">
        <!-- 头部 -->
        <div class="flex items-center justify-between px-6 py-4 border-b border-amber-700/30">
          <div class="flex items-center gap-3">
            <span class="text-2xl">🏪</span>
            <h2 class="text-xl font-bold text-amber-400">升级商店</h2>
            <span class="text-sm text-stone-400">第 ${day} 天</span>
          </div>
          <div class="flex items-center gap-4">
            <div class="flex items-center gap-2 bg-stone-800 px-4 py-2 rounded-lg">
              <span class="text-amber-400 text-lg">💰</span>
              <span id="shop-money-display" class="text-amber-300 font-bold text-lg">¥${money.toLocaleString()}</span>
            </div>
            <button id="shop-close-btn"
                    class="w-10 h-10 flex items-center justify-center rounded-lg
                           bg-stone-800 hover:bg-red-900/60 text-stone-400 hover:text-red-400
                           transition-colors duration-200 text-xl font-bold">
              ✕
            </button>
          </div>
        </div>

        <!-- 标签页导航 -->
        <div class="flex border-b border-amber-700/30">
          ${TABS.map((tab, index) => `
            <button class="shop-tab flex-1 px-4 py-3 text-center font-medium transition-colors duration-200
                           ${tab.id === this.activeTab
                             ? 'text-amber-400 border-b-2 border-amber-400 bg-amber-900/20'
                             : 'text-stone-400 hover:text-stone-200 hover:bg-stone-800/50'}"
                    data-tab="${tab.id}">
              <span class="mr-2">${tab.icon}</span>${tab.label}
            </button>
          `).join('')}
        </div>

        <!-- 升级列表区域 -->
        <div id="shop-upgrade-list" class="flex-1 overflow-y-auto p-4 space-y-3">
          <!-- 动态填充 -->
        </div>

        <!-- 底部提示 -->
        <div class="px-6 py-3 border-t border-amber-700/30 bg-stone-800/50">
          <p class="text-xs text-stone-500 text-center">
            提示：部分升级需要先购买前置项目才能解锁
          </p>
        </div>
      </div>
    `;

    // 渲染初始升级列表
    this.renderUpgradeListInPanel(panel);

    return panel;
  }

  /**
   * 在指定面板中渲染升级列表
   */
  private renderUpgradeListInPanel(panel: HTMLDivElement): void {
    const listContainer = panel.querySelector('#shop-upgrade-list');
    if (!listContainer) return;

    const money = this.store.getSection('economy').money;
    const day = this.store.getSection('dayCycle').day;
    const purchased = this.store.getSection('upgrades').purchased;

    const upgrades = this.getFilteredUpgrades(this.activeTab, day, purchased);

    if (upgrades.length === 0) {
      listContainer.innerHTML = `
        <div class="flex flex-col items-center justify-center py-16 text-stone-500">
          <span class="text-4xl mb-4">🔒</span>
          <p class="text-lg">暂无可购买的升级</p>
          <p class="text-sm mt-2">继续经营餐厅以解锁更多升级</p>
        </div>
      `;
      return;
    }

    listContainer.innerHTML = upgrades.map(upgrade => {
      const canAfford = money >= upgrade.cost;
      const isPurchased = !!purchased[upgrade.id];
      const isLocked = upgrade.unlockDay !== undefined && upgrade.unlockDay > day;
      const prereqMet = !upgrade.prerequisite || !!purchased[upgrade.prerequisite];

      return this.createUpgradeCard(upgrade, canAfford, isPurchased, isLocked, prereqMet);
    }).join('');
  }

  /**
   * 刷新升级列表
   */
  private renderUpgradeList(): void {
    if (!this.container) return;

    const listContainer = this.container.querySelector('#shop-upgrade-list');
    if (!listContainer) return;

    const money = this.store.getSection('economy').money;
    const day = this.store.getSection('dayCycle').day;
    const purchased = this.store.getSection('upgrades').purchased;

    const upgrades = this.getFilteredUpgrades(this.activeTab, day, purchased);

    if (upgrades.length === 0) {
      listContainer.innerHTML = `
        <div class="flex flex-col items-center justify-center py-16 text-stone-500">
          <span class="text-4xl mb-4">🔒</span>
          <p class="text-lg">暂无可购买的升级</p>
          <p class="text-sm mt-2">继续经营餐厅以解锁更多升级</p>
        </div>
      `;
      return;
    }

    listContainer.innerHTML = upgrades.map(upgrade => {
      const canAfford = money >= upgrade.cost;
      const isPurchased = !!purchased[upgrade.id];
      const isLocked = upgrade.unlockDay !== undefined && upgrade.unlockDay > day;
      const prereqMet = !upgrade.prerequisite || !!purchased[upgrade.prerequisite];

      return this.createUpgradeCard(upgrade, canAfford, isPurchased, isLocked, prereqMet);
    }).join('');
  }

  // ==========================================
  // 升级卡片
  // ==========================================

  /**
   * 创建单个升级卡片 HTML
   */
  private createUpgradeCard(
    upgrade: UpgradeDef,
    canAfford: boolean,
    isPurchased: boolean,
    isLocked: boolean,
    prereqMet: boolean,
  ): string {
    const effectText = this.formatEffect(upgrade.effect);
    const prereqName = upgrade.prerequisite ? UPGRADES[upgrade.prerequisite]?.name : null;

    // 状态样式
    let statusBadge = '';
    let buttonHtml = '';

    if (isPurchased) {
      statusBadge = `<span class="px-2 py-0.5 rounded-full bg-green-900/50 text-green-400 text-xs font-medium">已购买</span>`;
      buttonHtml = `
        <button disabled
                class="px-4 py-2 rounded-lg bg-stone-700 text-stone-500 cursor-not-allowed text-sm font-medium">
          已拥有
        </button>
      `;
    } else if (isLocked) {
      statusBadge = `<span class="px-2 py-0.5 rounded-full bg-stone-700 text-stone-400 text-xs font-medium">第 ${upgrade.unlockDay} 天解锁</span>`;
      buttonHtml = `
        <button disabled
                class="px-4 py-2 rounded-lg bg-stone-700 text-stone-500 cursor-not-allowed text-sm font-medium">
          🔒 未解锁
        </button>
      `;
    } else if (!prereqMet) {
      statusBadge = `<span class="px-2 py-0.5 rounded-full bg-orange-900/50 text-orange-400 text-xs font-medium">需要: ${prereqName}</span>`;
      buttonHtml = `
        <button disabled
                class="px-4 py-2 rounded-lg bg-stone-700 text-stone-500 cursor-not-allowed text-sm font-medium">
          🔒 需要前置
        </button>
      `;
    } else if (!canAfford) {
      buttonHtml = `
        <button disabled
                class="px-4 py-2 rounded-lg bg-stone-700 text-stone-500 cursor-not-allowed text-sm font-medium">
          金额不足
        </button>
      `;
    } else {
      buttonHtml = `
        <button class="shop-buy-btn px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-500
                       text-white font-bold text-sm transition-colors duration-200
                       shadow-lg shadow-amber-900/30"
                data-upgrade-id="${upgrade.id}">
          购买 ¥${upgrade.cost.toLocaleString()}
        </button>
      `;
    }

    return `
      <div class="bg-stone-800/60 border border-stone-700/50 rounded-xl p-4
                  hover:border-amber-700/50 transition-colors duration-200
                  ${isPurchased ? 'opacity-60' : ''}">
        <div class="flex items-start justify-between gap-4">
          <!-- 左侧信息 -->
          <div class="flex-1 min-w-0">
            <div class="flex items-center gap-2 mb-1">
              <h3 class="text-base font-bold text-stone-100 truncate">${upgrade.name}</h3>
              ${statusBadge}
            </div>
            <p class="text-sm text-stone-400 mb-2">${upgrade.description}</p>
            <div class="flex flex-wrap gap-2">
              ${effectText.map(e => `
                <span class="inline-flex items-center px-2 py-0.5 rounded-md
                             bg-amber-900/30 text-amber-300 text-xs">
                  ${e}
                </span>
              `).join('')}
            </div>
          </div>

          <!-- 右侧购买按钮 -->
          <div class="flex-shrink-0 flex flex-col items-end gap-2">
            <div class="text-right">
              <span class="text-lg font-bold ${canAfford ? 'text-amber-400' : 'text-red-400'}">
                ¥${upgrade.cost.toLocaleString()}
              </span>
            </div>
            ${buttonHtml}
          </div>
        </div>
      </div>
    `;
  }

  /**
   * 格式化升级效果为可读文本
   */
  private formatEffect(effect: Record<string, number>): string[] {
    const labels: Record<string, string> = {
      cuttingSpeedBonus: '切菜速度',
      cookingSpeedBonus: '烹饪速度',
      ovenSpeedBonus: '烤箱速度',
      stoveSlots: '灶台格数',
      holdingSlots: '保温格数',
      patienceRecovery: '耐心恢复',
      tipBonus: '小费加成',
      extraTables: '额外餐桌',
    };

    return Object.entries(effect).map(([key, value]) => {
      const label = labels[key] ?? key;
      if (value > 0 && (key.includes('Bonus') || key.includes('Speed') || key.includes('Recovery'))) {
        return `${label} +${Math.round(value * 100)}%`;
      }
      if (key === 'tipBonus') {
        return `${label} +${Math.round(value * 100)}%`;
      }
      return `${label}: ${value}`;
    });
  }

  // ==========================================
  // 数据过滤
  // ==========================================

  /**
   * 获取指定类别的升级列表
   */
  private getFilteredUpgrades(
    category: UpgradeCategoryType,
    day: number,
    purchased: Record<string, number>,
  ): UpgradeDef[] {
    return Object.values(UPGRADES).filter(u => {
      if (u.category !== category) return false;
      return true; // 显示所有（包括已购买和未解锁的）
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

    // 关闭按钮
    const closeBtn = this.container.querySelector('#shop-close-btn');
    if (closeBtn) {
      const handler = () => this.hide();
      closeBtn.addEventListener('click', handler);
      this.unsubscribeFns.push(() => closeBtn.removeEventListener('click', handler));
    }

    // 背景遮罩关闭
    const backdrop = this.container.querySelector('#shop-backdrop');
    if (backdrop) {
      const handler = () => this.hide();
      backdrop.addEventListener('click', handler);
      this.unsubscribeFns.push(() => backdrop.removeEventListener('click', handler));
    }

    // 标签页切换
    const tabs = this.container.querySelectorAll('.shop-tab');
    tabs.forEach(tab => {
      const handler = () => {
        const tabId = (tab as HTMLElement).dataset.tab as UpgradeCategoryType;
        if (tabId) {
          this.activeTab = tabId;
          this.updateTabStyles();
          this.renderUpgradeList();
        }
      };
      tab.addEventListener('click', handler);
      this.unsubscribeFns.push(() => tab.removeEventListener('click', handler));
    });

    // 购买按钮（事件委托）
    const listContainer = this.container.querySelector('#shop-upgrade-list');
    if (listContainer) {
      const handler = (e: Event) => {
        const target = (e.target as HTMLElement).closest('.shop-buy-btn') as HTMLElement | null;
        if (target) {
          const upgradeId = target.dataset.upgradeId;
          if (upgradeId) {
            this.handlePurchase(upgradeId);
          }
        }
      };
      listContainer.addEventListener('click', handler);
      this.unsubscribeFns.push(() => listContainer.removeEventListener('click', handler));
    }

    // 监听金钱变化
    const unsubMoney = this.eventBus.on(EventType.MoneyChanged, () => {
      this.refresh();
    });
    this.unsubscribeFns.push(unsubMoney);

    // 监听升级购买
    const unsubUpgrade = this.eventBus.on(EventType.UpgradePurchased, () => {
      this.refresh();
    });
    this.unsubscribeFns.push(unsubUpgrade);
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

  /**
   * 更新标签页样式
   */
  private updateTabStyles(): void {
    if (!this.container) return;

    const tabs = this.container.querySelectorAll('.shop-tab');
    tabs.forEach(tab => {
      const tabId = (tab as HTMLElement).dataset.tab;
      if (tabId === this.activeTab) {
        tab.className = tab.className
          .replace('text-stone-400 hover:text-stone-200 hover:bg-stone-800/50', '')
          .replace('text-amber-400 border-b-2 border-amber-400 bg-amber-900/20', '');
        tab.classList.add('text-amber-400', 'border-b-2', 'border-amber-400', 'bg-amber-900/20');
      } else {
        tab.className = tab.className
          .replace('text-amber-400 border-b-2 border-amber-400 bg-amber-900/20', '')
          .replace('text-stone-400 hover:text-stone-200 hover:bg-stone-800/50', '');
        tab.classList.add('text-stone-400', 'hover:text-stone-200', 'hover:bg-stone-800/50');
      }
    });
  }

  // ==========================================
  // 购买逻辑
  // ==========================================

  /**
   * 处理升级购买
   */
  private handlePurchase(upgradeId: string): void {
    const upgradeDef = UPGRADES[upgradeId];
    if (!upgradeDef) {
      console.error(`[ShopPanel] 未找到升级定义: ${upgradeId}`);
      return;
    }

    const money = this.store.getSection('economy').money;
    if (money < upgradeDef.cost) {
      this.eventBus.emit(EventType.Toast, {
        message: '金额不足，无法购买！',
        type: 'error',
      });
      return;
    }

    // 显示确认对话框
    const confirmed = this.showConfirmDialog(
      `确认购买「${upgradeDef.name}」？`,
      `花费 ¥${upgradeDef.cost.toLocaleString()}\n${upgradeDef.description}`,
    );

    if (!confirmed) return;

    // 扣除金钱
    this.store.updateEconomy({
      money: money - upgradeDef.cost,
      totalExpenses: this.store.getSection('economy').totalExpenses + upgradeDef.cost,
    });

    // 记录升级
    const purchased = { ...this.store.getSection('upgrades').purchased };
    purchased[upgradeId] = upgradeDef.level;
    this.store.updateUpgrades({ purchased });

    // 发送事件
    this.eventBus.emit(EventType.UpgradePurchased, {
      upgradeId,
      upgradeName: upgradeDef.name,
      cost: upgradeDef.cost,
    });

    this.eventBus.emit(EventType.Toast, {
      message: `成功购买「${upgradeDef.name}」！`,
      type: 'success',
    });
  }

  /**
   * 显示确认对话框
   */
  private showConfirmDialog(title: string, message: string): boolean {
    // 使用浏览器原生 confirm 作为简单实现
    // 后续可替换为自定义模态框
    return confirm(`${title}\n\n${message}`);
  }
}
