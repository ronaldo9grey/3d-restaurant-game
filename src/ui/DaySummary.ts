// ==========================================
// 每日结算面板 UI
// ==========================================

import type { EventBus } from '../core/EventBus.ts';
import { EventType } from '../types/index.ts';

// ==========================================
// 类型定义
// ==========================================

/** 每日结算数据 */
export interface DaySummaryData {
  day: number;
  earnings: number;           // 总收入
  expenses: number;           // 总支出
  profit: number;             // 利润
  customersServed: number;    // 服务顾客数
  customersLost: number;      // 流失顾客数
  averageSatisfaction: number; // 平均满意度 (0-100)
  tipsEarned: number;         // 小费收入
  starsBefore: number;        // 当天开始时的星级
  starsAfter: number;         // 当天结束时的星级
  bestDish?: string;          // 最佳菜品
  worstDish?: string;         // 最差菜品
  ingredientCosts: number;    // 食材成本
  salaryCosts: number;        // 员工薪资
}

/** 动画计数器配置 */
interface AnimatedCounter {
  element: HTMLElement;
  targetValue: number;
  currentValue: number;
  duration: number;
  startTime: number | null;
  prefix: string;
  suffix: string;
  decimals: number;
}

// ==========================================
// 每日结算面板类
// ==========================================

export class DaySummary {
  private eventBus: EventBus;
  private container: HTMLDivElement | null = null;
  private isVisible = false;
  private summaryData: DaySummaryData | null = null;
  private animationFrameId: number | null = null;
  private animatedCounters: AnimatedCounter[] = [];
  private onNextDayCallback: (() => void) | null = null;

  constructor(eventBus: EventBus) {
    this.eventBus = eventBus;
  }

  // ==========================================
  // 公开方法
  // ==========================================

  /**
   * 显示每日结算面板
   * @param data 每日结算数据
   * @param onNextDay 点击"下一天"时的回调
   */
  show(data: DaySummaryData, onNextDay?: () => void): void {
    if (this.isVisible) return;

    this.summaryData = data;
    this.onNextDayCallback = onNextDay ?? null;

    const overlay = document.getElementById('ui-overlay');
    if (!overlay) {
      console.error('[DaySummary] #ui-overlay 元素未找到');
      return;
    }

    this.container = this.createPanel(data);
    overlay.appendChild(this.container);
    this.isVisible = true;
    this.bindEvents();

    // 启动数字动画
    requestAnimationFrame(() => this.startAnimations());
  }

  /**
   * 隐藏每日结算面板
   */
  hide(): void {
    if (!this.isVisible || !this.container) return;

    this.stopAnimations();
    this.unbindEvents();
    this.container.remove();
    this.container = null;
    this.isVisible = false;
    this.summaryData = null;
    this.onNextDayCallback = null;
  }

  // ==========================================
  // 面板创建
  // ==========================================

  /**
   * 创建结算面板 DOM
   */
  private createPanel(data: DaySummaryData): HTMLDivElement {
    const starsDiff = data.starsAfter - data.starsBefore;
    const starsDiffText = starsDiff > 0 ? `+${starsDiff}` : starsDiff === 0 ? '0' : `${starsDiff}`;
    const starsDiffColor = starsDiff > 0 ? 'text-green-400' : starsDiff < 0 ? 'text-red-400' : 'text-stone-400';

    const profitColor = data.profit >= 0 ? 'text-green-400' : 'text-red-400';
    const profitIcon = data.profit >= 0 ? '📈' : '📉';

    const panel = document.createElement('div');
    panel.className = 'absolute inset-0 flex items-center justify-center pointer-events-auto z-50';
    panel.innerHTML = `
      <!-- 背景遮罩 -->
      <div class="absolute inset-0 bg-black/70 backdrop-blur-md"></div>

      <!-- 面板主体 -->
      <div class="relative bg-gradient-to-b from-stone-900 to-stone-950 border border-amber-700/40
                  rounded-2xl shadow-2xl w-full max-w-lg mx-4 overflow-hidden">
        <!-- 头部 -->
        <div class="text-center px-6 py-6 border-b border-amber-700/20">
          <div class="text-4xl mb-2">📊</div>
          <h2 class="text-2xl font-bold text-amber-400">每日结算</h2>
          <p class="text-stone-400 mt-1">第 <span class="text-stone-200 font-bold">${data.day}</span> 天营业报告</p>
        </div>

        <!-- 财务概览 -->
        <div class="px-6 py-4 space-y-3">
          <h3 class="text-sm font-bold text-stone-500 uppercase tracking-wider">财务概览</h3>

          <div class="grid grid-cols-2 gap-3">
            <!-- 收入 -->
            <div class="bg-stone-800/50 rounded-xl p-3 border border-stone-700/30">
              <p class="text-xs text-stone-500 mb-1">总收入</p>
              <p class="text-lg font-bold text-emerald-400">
                <span class="text-sm">¥</span>
                <span class="animated-counter" data-target="${data.earnings}" data-prefix="" data-suffix="" data-decimals="0">0</span>
              </p>
            </div>

            <!-- 支出 -->
            <div class="bg-stone-800/50 rounded-xl p-3 border border-stone-700/30">
              <p class="text-xs text-stone-500 mb-1">总支出</p>
              <p class="text-lg font-bold text-red-400">
                <span class="text-sm">¥</span>
                <span class="animated-counter" data-target="${data.expenses}" data-prefix="" data-suffix="" data-decimals="0">0</span>
              </p>
            </div>
          </div>

          <!-- 利润 -->
          <div class="bg-stone-800/50 rounded-xl p-4 border border-amber-700/30">
            <div class="flex items-center justify-between">
              <div class="flex items-center gap-2">
                <span class="text-xl">${profitIcon}</span>
                <span class="text-sm text-stone-400">今日利润</span>
              </div>
              <p class="text-2xl font-bold ${profitColor}">
                <span class="text-base">¥</span>
                <span class="animated-counter" data-target="${data.profit}" data-prefix="" data-suffix="" data-decimals="0">0</span>
              </p>
            </div>
          </div>

          <!-- 支出明细 -->
          <div class="flex gap-3 text-xs text-stone-500">
            <span>食材成本: ¥${data.ingredientCosts.toLocaleString()}</span>
            <span>|</span>
            <span>员工薪资: ¥${data.salaryCosts.toLocaleString()}</span>
          </div>
        </div>

        <!-- 顾客统计 -->
        <div class="px-6 py-4 space-y-3 border-t border-stone-700/30">
          <h3 class="text-sm font-bold text-stone-500 uppercase tracking-wider">顾客统计</h3>

          <div class="grid grid-cols-3 gap-3">
            <div class="text-center bg-stone-800/50 rounded-xl p-3 border border-stone-700/30">
              <p class="text-xs text-stone-500 mb-1">服务顾客</p>
              <p class="text-xl font-bold text-blue-400">
                <span class="animated-counter" data-target="${data.customersServed}" data-prefix="" data-suffix="" data-decimals="0">0</span>
              </p>
            </div>

            <div class="text-center bg-stone-800/50 rounded-xl p-3 border border-stone-700/30">
              <p class="text-xs text-stone-500 mb-1">流失顾客</p>
              <p class="text-xl font-bold text-red-400">
                <span class="animated-counter" data-target="${data.customersLost}" data-prefix="" data-suffix="" data-decimals="0">0</span>
              </p>
            </div>

            <div class="text-center bg-stone-800/50 rounded-xl p-3 border border-stone-700/30">
              <p class="text-xs text-stone-500 mb-1">小费收入</p>
              <p class="text-xl font-bold text-amber-400">
                <span class="text-sm">¥</span>
                <span class="animated-counter" data-target="${data.tipsEarned}" data-prefix="" data-suffix="" data-decimals="0">0</span>
              </p>
            </div>
          </div>
        </div>

        <!-- 满意度 -->
        <div class="px-6 py-4 space-y-3 border-t border-stone-700/30">
          <h3 class="text-sm font-bold text-stone-500 uppercase tracking-wider">顾客满意度</h3>

          <div class="bg-stone-800/50 rounded-xl p-4 border border-stone-700/30">
            <!-- 满意度进度条 -->
            <div class="flex items-center justify-between mb-2">
              <span class="text-sm text-stone-400">平均满意度</span>
              <span class="text-lg font-bold text-amber-300">
                <span class="animated-counter" data-target="${data.averageSatisfaction}" data-prefix="" data-suffix="%" data-decimals="1">0</span>
              </span>
            </div>
            <div class="w-full bg-stone-700 rounded-full h-3 overflow-hidden">
              <div class="satisfaction-bar h-full rounded-full transition-all duration-1000 ease-out"
                   style="width: 0%; background: linear-gradient(90deg, #ef4444, #f59e0b, #22c55e);">
              </div>
            </div>

            <!-- 满意度等级 -->
            <div class="flex justify-between mt-2 text-xs text-stone-600">
              <span>差</span>
              <span>一般</span>
              <span>良好</span>
              <span>优秀</span>
            </div>
          </div>

          ${data.bestDish ? `
            <div class="flex items-center gap-2 text-sm">
              <span class="text-green-400">🏆 最佳菜品:</span>
              <span class="text-stone-300">${data.bestDish}</span>
            </div>
          ` : ''}

          ${data.worstDish ? `
            <div class="flex items-center gap-2 text-sm">
              <span class="text-red-400">⚠️ 待改进:</span>
              <span class="text-stone-300">${data.worstDish}</span>
            </div>
          ` : ''}
        </div>

        <!-- 星级变化 -->
        <div class="px-6 py-4 border-t border-stone-700/30">
          <div class="flex items-center justify-between bg-stone-800/50 rounded-xl p-4 border border-amber-700/30">
            <div>
              <p class="text-sm text-stone-400 mb-1">餐厅星级</p>
              <div class="flex items-center gap-2">
                <span class="text-2xl">${this.renderStars(data.starsBefore)}</span>
                <span class="text-stone-600">→</span>
                <span class="text-2xl">${this.renderStars(data.starsAfter)}</span>
              </div>
            </div>
            <div class="text-right">
              <span class="text-2xl font-bold ${starsDiffColor}">${starsDiffText}</span>
              <p class="text-xs text-stone-500 mt-1">星级变化</p>
            </div>
          </div>
        </div>

        <!-- 下一天按钮 -->
        <div class="px-6 py-5 border-t border-amber-700/20">
          <button id="day-summary-next-btn"
                  class="w-full py-3 rounded-xl bg-gradient-to-r from-amber-600 to-amber-500
                         hover:from-amber-500 hover:to-amber-400
                         text-white font-bold text-lg shadow-lg shadow-amber-900/40
                         transition-all duration-200 hover:shadow-amber-800/60
                         active:scale-[0.98]">
            开始第 ${data.day + 1} 天 →
          </button>
        </div>
      </div>
    `;

    return panel;
  }

  // ==========================================
  // 星级渲染
  // ==========================================

  /**
   * 渲染星级显示
   */
  private renderStars(stars: number): string {
    const maxStars = 5;
    const fullStars = Math.floor(stars);
    const hasHalf = stars - fullStars >= 0.5;
    const emptyStars = maxStars - fullStars - (hasHalf ? 1 : 0);

    let result = '';
    for (let i = 0; i < fullStars; i++) {
      result += '⭐';
    }
    if (hasHalf) {
      result += '✨';
    }
    for (let i = 0; i < emptyStars; i++) {
      result += '☆';
    }
    return result;
  }

  // ==========================================
  // 数字动画
  // ==========================================

  /**
   * 启动数字动画
   */
  private startAnimations(): void {
    if (!this.container) return;

    this.animatedCounters = [];

    // 初始化所有计数器
    const counterElements = this.container.querySelectorAll('.animated-counter');
    counterElements.forEach(el => {
      const htmlEl = el as HTMLElement;
      const target = parseFloat(htmlEl.dataset.target ?? '0');
      const prefix = htmlEl.dataset.prefix ?? '';
      const suffix = htmlEl.dataset.suffix ?? '';
      const decimals = parseInt(htmlEl.dataset.decimals ?? '0', 10);

      this.animatedCounters.push({
        element: htmlEl,
        targetValue: target,
        currentValue: 0,
        duration: 1500,
        startTime: null,
        prefix,
        suffix,
        decimals,
      });
    });

    // 启动满意度进度条动画
    const satisfactionBar = this.container.querySelector('.satisfaction-bar') as HTMLElement | null;
    if (satisfactionBar && this.summaryData) {
      setTimeout(() => {
        satisfactionBar.style.width = `${Math.min(100, this.summaryData!.averageSatisfaction)}%`;
      }, 200);
    }

    // 开始动画循环
    this.animationFrameId = requestAnimationFrame(this.animateCounters.bind(this));
  }

  /**
   * 动画帧更新
   */
  private animateCounters(timestamp: number): void {
    if (!this.isVisible) return;

    let allDone = true;

    for (const counter of this.animatedCounters) {
      if (counter.startTime === null) {
        counter.startTime = timestamp;
      }

      const elapsed = timestamp - counter.startTime;
      const progress = Math.min(elapsed / counter.duration, 1);

      // 使用 easeOutExpo 缓动函数
      const eased = 1 - Math.pow(2, -10 * progress);
      counter.currentValue = counter.targetValue * eased;

      // 格式化显示
      const formatted = this.formatNumber(counter.currentValue, counter.decimals);
      counter.element.textContent = `${counter.prefix}${formatted}${counter.suffix}`;

      if (progress < 1) {
        allDone = false;
      } else {
        // 确保最终值精确
        const finalFormatted = this.formatNumber(counter.targetValue, counter.decimals);
        counter.element.textContent = `${counter.prefix}${finalFormatted}${counter.suffix}`;
      }
    }

    if (!allDone) {
      this.animationFrameId = requestAnimationFrame(this.animateCounters.bind(this));
    }
  }

  /**
   * 停止动画
   */
  private stopAnimations(): void {
    if (this.animationFrameId !== null) {
      cancelAnimationFrame(this.animationFrameId);
      this.animationFrameId = null;
    }
    this.animatedCounters = [];
  }

  /**
   * 格式化数字
   */
  private formatNumber(value: number, decimals: number): string {
    if (decimals > 0) {
      return value.toFixed(decimals);
    }
    return Math.round(value).toLocaleString();
  }

  // ==========================================
  // 事件绑定
  // ==========================================

  private boundNextDayHandler: (() => void) | null = null;

  /**
   * 绑定面板事件
   */
  private bindEvents(): void {
    if (!this.container) return;

    const nextBtn = this.container.querySelector('#day-summary-next-btn');
    if (nextBtn) {
      this.boundNextDayHandler = () => {
        this.hide();
        if (this.onNextDayCallback) {
          this.onNextDayCallback();
        }
        this.eventBus.emit(EventType.DayStarted, {
          day: this.summaryData ? this.summaryData.day + 1 : 1,
        });
      };
      nextBtn.addEventListener('click', this.boundNextDayHandler);
    }
  }

  /**
   * 解绑事件
   */
  private unbindEvents(): void {
    if (this.container && this.boundNextDayHandler) {
      const nextBtn = this.container.querySelector('#day-summary-next-btn');
      if (nextBtn) {
        nextBtn.removeEventListener('click', this.boundNextDayHandler);
      }
    }
    this.boundNextDayHandler = null;
  }
}
