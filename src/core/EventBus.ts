// ==========================================
// 事件总线 - 系统间解耦通信
// ==========================================

import type { EventType, GameEvent } from '../types/index.ts';

type EventCallback = (event: GameEvent) => void;

interface Subscription {
  callback: EventCallback;
  once: boolean;
}

export class EventBus {
  private listeners: Map<EventType, Set<Subscription>> = new Map();
  private eventQueue: GameEvent[] = [];
  private processing = false;

  /**
   * 订阅事件
   */
  on(type: EventType, callback: EventCallback): () => void {
    if (!this.listeners.has(type)) {
      this.listeners.set(type, new Set());
    }
    const sub: Subscription = { callback, once: false };
    this.listeners.get(type)!.add(sub);

    // 返回取消订阅函数
    return () => {
      this.listeners.get(type)?.delete(sub);
    };
  }

  /**
   * 订阅事件（仅触发一次）
   */
  once(type: EventType, callback: EventCallback): () => void {
    if (!this.listeners.has(type)) {
      this.listeners.set(type, new Set());
    }
    const sub: Subscription = { callback, once: true };
    this.listeners.get(type)!.add(sub);

    return () => {
      this.listeners.get(type)?.delete(sub);
    };
  }

  /**
   * 发布事件（立即触发）
   */
  emit(type: EventType, data?: unknown): void {
    const event: GameEvent = {
      type,
      data,
      timestamp: performance.now(),
    };

    const subs = this.listeners.get(type);
    if (subs) {
      const toRemove: Subscription[] = [];
      for (const sub of subs) {
        sub.callback(event);
        if (sub.once) {
          toRemove.push(sub);
        }
      }
      for (const sub of toRemove) {
        subs.delete(sub);
      }
    }
  }

  /**
   * 排队事件（在下一帧处理）
   */
  queue(type: EventType, data?: unknown): void {
    this.eventQueue.push({
      type,
      data,
      timestamp: performance.now(),
    });
  }

  /**
   * 处理排队的事件
   */
  processQueue(): void {
    if (this.processing) return;
    this.processing = true;

    while (this.eventQueue.length > 0) {
      const event = this.eventQueue.shift()!;
      const subs = this.listeners.get(event.type);
      if (subs) {
        const toRemove: Subscription[] = [];
        for (const sub of subs) {
          sub.callback(event);
          if (sub.once) {
            toRemove.push(sub);
          }
        }
        for (const sub of toRemove) {
          subs.delete(sub);
        }
      }
    }

    this.processing = false;
  }

  /**
   * 清除所有订阅
   */
  clear(): void {
    this.listeners.clear();
    this.eventQueue = [];
  }

  /**
   * 清除指定类型的所有订阅
   */
  off(type: EventType): void {
    this.listeners.delete(type);
  }
}

// 全局事件总线单例
export const globalEventBus = new EventBus();
