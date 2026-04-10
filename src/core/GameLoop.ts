// ==========================================
// 游戏主循环
// ==========================================

export type UpdateCallback = (deltaTime: number, elapsedTime: number) => void;
export type RenderCallback = (deltaTime: number, elapsedTime: number) => void;

export class GameLoop {
  private animationFrameId: number | null = null;
  private lastTime = 0;
  private elapsedTime = 0;
  private running = false;
  private updateCallbacks: UpdateCallback[] = [];
  private renderCallbacks: RenderCallback[] = [];
  private fixedUpdateInterval = 1 / 60; // 60 Hz 固定更新
  private fixedUpdateAccumulator = 0;

  /**
   * 注册更新回调（逻辑更新，固定频率）
   */
  onUpdate(callback: UpdateCallback): () => void {
    this.updateCallbacks.push(callback);
    return () => {
      this.updateCallbacks = this.updateCallbacks.filter(cb => cb !== callback);
    };
  }

  /**
   * 注册渲染回调（每帧调用）
   */
  onRender(callback: RenderCallback): () => void {
    this.renderCallbacks.push(callback);
    return () => {
      this.renderCallbacks = this.renderCallbacks.filter(cb => cb !== callback);
    };
  }

  /**
   * 启动游戏循环
   */
  start(): void {
    if (this.running) return;
    this.running = true;
    this.lastTime = performance.now();
    this.loop(this.lastTime);
  }

  /**
   * 停止游戏循环
   */
  stop(): void {
    this.running = false;
    if (this.animationFrameId !== null) {
      cancelAnimationFrame(this.animationFrameId);
      this.animationFrameId = null;
    }
  }

  /**
   * 暂停/恢复
   */
  setPaused(paused: boolean): void {
    if (paused) {
      this.stop();
    } else {
      this.start();
    }
  }

  /**
   * 是否正在运行
   */
  isRunning(): boolean {
    return this.running;
  }

  /**
   * 获取已运行时间
   */
  getElapsedTime(): number {
    return this.elapsedTime;
  }

  /**
   * 主循环
   */
  private loop = (currentTime: number): void => {
    if (!this.running) return;

    this.animationFrameId = requestAnimationFrame(this.loop);

    const deltaTime = Math.min((currentTime - this.lastTime) / 1000, 0.1); // 限制最大 dt
    this.lastTime = currentTime;
    this.elapsedTime += deltaTime;

    // 固定频率逻辑更新
    this.fixedUpdateAccumulator += deltaTime;
    while (this.fixedUpdateAccumulator >= this.fixedUpdateInterval) {
      for (const callback of this.updateCallbacks) {
        callback(this.fixedUpdateInterval, this.elapsedTime);
      }
      this.fixedUpdateAccumulator -= this.fixedUpdateInterval;
    }

    // 每帧渲染
    for (const callback of this.renderCallbacks) {
      callback(deltaTime, this.elapsedTime);
    }
  };
}
