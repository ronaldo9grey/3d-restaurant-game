// ==========================================
// 相机控制器 - 平滑移动、区域聚焦、震动效果
// ==========================================

import {
  ArcRotateCamera,
  Vector3,
  Scalar,
} from '@babylonjs/core';
import type { Vec3 } from '../types/index.ts';

/** 预设区域配置 */
interface AreaConfig {
  /** 相机目标位置（看向的点） */
  target: Vector3;
  /** 相机 alpha（水平旋转角度） */
  alpha: number;
  /** 相机 beta（垂直角度） */
  beta: number;
  /** 相机距离 */
  radius: number;
}

/** 相机震动状态 */
interface ShakeState {
  intensity: number;
  duration: number;
  elapsed: number;
  originalTarget: Vector3;
  active: boolean;
}

/** 平滑移动状态 */
interface SmoothMoveState {
  targetAlpha: number;
  targetBeta: number;
  targetRadius: number;
  targetPosition: Vector3;
  duration: number;
  elapsed: number;
  startAlpha: number;
  startBeta: number;
  startRadius: number;
  startPosition: Vector3;
  active: boolean;
  onComplete?: () => void;
}

/** 区域名称 */
export type CameraArea = 'kitchen' | 'dining' | 'overview' | 'entrance' | 'counter';

/** 预设区域配置表 */
const AREA_CONFIGS: Record<CameraArea, AreaConfig> = {
  kitchen: {
    target: new Vector3(-14, 0, 0),
    alpha: -Math.PI / 4,
    beta: Math.PI / 3,
    radius: 15,
  },
  dining: {
    target: new Vector3(0, 0, 0),
    alpha: -Math.PI / 4,
    beta: Math.PI / 3.5,
    radius: 20,
  },
  overview: {
    target: new Vector3(-4, 0, 0),
    alpha: -Math.PI / 4,
    beta: Math.PI / 3.5,
    radius: 25,
  },
  entrance: {
    target: new Vector3(0, 0, 6),
    alpha: -Math.PI / 2,
    beta: Math.PI / 3,
    radius: 12,
  },
  counter: {
    target: new Vector3(8, 0, 6),
    alpha: -Math.PI * 0.75,
    beta: Math.PI / 3,
    radius: 10,
  },
};

/** 相机控制器 */
export class CameraController {
  private camera: ArcRotateCamera;
  private shakeState: ShakeState;
  private smoothMoveState: SmoothMoveState;
  private defaultConfig: AreaConfig;

  /** 是否允许用户输入控制 */
  private userControlEnabled: boolean = true;

  constructor(camera: ArcRotateCamera) {
    this.camera = camera;

    this.defaultConfig = AREA_CONFIGS.overview;

    this.shakeState = {
      intensity: 0,
      duration: 0,
      elapsed: 0,
      originalTarget: camera.target.clone(),
      active: false,
    };

    this.smoothMoveState = {
      targetAlpha: camera.alpha,
      targetBeta: camera.beta,
      targetRadius: camera.radius,
      targetPosition: camera.target.clone(),
      duration: 0,
      elapsed: 0,
      startAlpha: camera.alpha,
      startBeta: camera.beta,
      startRadius: camera.radius,
      startPosition: camera.target.clone(),
      active: false,
    };
  }

  // ==========================================
  // 公共方法 - 区域聚焦
  // ==========================================

  /**
   * 聚焦到指定区域
   */
  focusOnArea(area: CameraArea, duration: number = 1.0): void {
    const config = AREA_CONFIGS[area];
    if (!config) return;

    this.smoothMoveTo(
      config.target,
      duration,
      config.alpha,
      config.beta,
      config.radius
    );
  }

  /**
   * 聚焦到指定世界坐标位置
   */
  focusOnPosition(position: Vec3, duration: number = 0.8): void {
    this.smoothMoveTo(
      new Vector3(position.x, position.y, position.z),
      duration,
      undefined,
      Math.PI / 3,
      12
    );
  }

  /**
   * 聚焦到顾客（到达/离开时）
   */
  focusOnCustomer(position: Vec3, duration: number = 0.6): void {
    this.smoothMoveTo(
      new Vector3(position.x, 0, position.z),
      duration,
      undefined,
      Math.PI / 3.2,
      14
    );
  }

  // ==========================================
  // 公共方法 - 平滑移动
  // ==========================================

  /**
   * 平滑移动相机到目标位置
   */
  smoothMoveTo(
    target: Vector3,
    duration: number = 1.0,
    targetAlpha?: number,
    targetBeta?: number,
    targetRadius?: number
  ): void {
    // 如果有正在进行的平滑移动，先完成它
    if (this.smoothMoveState.active && this.smoothMoveState.onComplete) {
      this.smoothMoveState.onComplete();
    }

    this.smoothMoveState = {
      targetAlpha: targetAlpha ?? this.camera.alpha,
      targetBeta: targetBeta ?? this.camera.beta,
      targetRadius: targetRadius ?? this.camera.radius,
      targetPosition: target.clone(),
      duration: duration * 1000, // 转换为毫秒
      elapsed: 0,
      startAlpha: this.camera.alpha,
      startBeta: this.camera.beta,
      startRadius: this.camera.radius,
      startPosition: this.camera.target.clone(),
      active: true,
    };

    // 移动过程中暂时禁用用户控制
    this.userControlEnabled = false;
  }

  // ==========================================
  // 公共方法 - 震动效果
  // ==========================================

  /**
   * 相机震动效果
   */
  shakeCamera(intensity: number = 0.3, duration: number = 0.5): void {
    this.shakeState = {
      intensity,
      duration: duration * 1000,
      elapsed: 0,
      originalTarget: this.camera.target.clone(),
      active: true,
    };
  }

  // ==========================================
  // 公共方法 - 控制
  // ==========================================

  /**
   * 重置相机到默认位置
   */
  resetToDefault(duration: number = 1.0): void {
    this.focusOnArea('overview', duration);
  }

  /**
   * 启用/禁用用户控制
   */
  setUserControl(enabled: boolean): void {
    this.userControlEnabled = enabled;
    this.camera.detachControl();
    if (enabled) {
      const canvas = this.camera.getScene().getEngine().getRenderingCanvas();
      if (canvas) {
        this.camera.attachControl(canvas, true);
      }
    }
  }

  /**
   * 是否正在平滑移动中
   */
  isMoving(): boolean {
    return this.smoothMoveState.active;
  }

  /**
   * 是否正在震动中
   */
  isShaking(): boolean {
    return this.shakeState.active;
  }

  // ==========================================
  // 每帧更新
  // ==========================================

  /**
   * 每帧更新相机状态
   * @param dt 时间增量（秒）
   */
  update(dt: number): void {
    // 更新平滑移动
    this.updateSmoothMove(dt);

    // 更新震动效果
    this.updateShake(dt);
  }

  /**
   * 更新平滑移动
   */
  private updateSmoothMove(dt: number): void {
    if (!this.smoothMoveState.active) return;

    this.smoothMoveState.elapsed += dt * 1000;
    const progress = Math.min(1, this.smoothMoveState.elapsed / this.smoothMoveState.duration);

    // 使用 ease-in-out 缓动函数
    const eased = this.easeInOutCubic(progress);

    // 插值相机参数
    this.camera.alpha = Scalar.Lerp(
      this.smoothMoveState.startAlpha,
      this.smoothMoveState.targetAlpha,
      eased
    );
    this.camera.beta = Scalar.Lerp(
      this.smoothMoveState.startBeta,
      this.smoothMoveState.targetBeta,
      eased
    );
    this.camera.radius = Scalar.Lerp(
      this.smoothMoveState.startRadius,
      this.smoothMoveState.targetRadius,
      eased
    );

    // 插值目标位置
    Vector3.LerpToRef(
      this.smoothMoveState.startPosition,
      this.smoothMoveState.targetPosition,
      eased,
      this.camera.target
    );

    // 完成移动
    if (progress >= 1) {
      this.smoothMoveState.active = false;
      // 恢复用户控制
      this.userControlEnabled = true;
      if (this.smoothMoveState.onComplete) {
        this.smoothMoveState.onComplete();
        this.smoothMoveState.onComplete = undefined;
      }
    }
  }

  /**
   * 更新震动效果
   */
  private updateShake(dt: number): void {
    if (!this.shakeState.active) return;

    this.shakeState.elapsed += dt * 1000;
    const progress = this.shakeState.elapsed / this.shakeState.duration;

    if (progress >= 1) {
      // 震动结束，恢复原始目标
      this.camera.target.copyFrom(this.shakeState.originalTarget);
      this.shakeState.active = false;
      return;
    }

    // 衰减震动强度
    const decay = 1 - progress;
    const currentIntensity = this.shakeState.intensity * decay;

    // 在原始目标上添加随机偏移
    const offsetX = (Math.random() - 0.5) * 2 * currentIntensity;
    const offsetY = (Math.random() - 0.5) * 2 * currentIntensity * 0.5;
    const offsetZ = (Math.random() - 0.5) * 2 * currentIntensity;

    this.camera.target.x = this.shakeState.originalTarget.x + offsetX;
    this.camera.target.y = this.shakeState.originalTarget.y + offsetY;
    this.camera.target.z = this.shakeState.originalTarget.z + offsetZ;
  }

  // ==========================================
  // 缓动函数
  // ==========================================

  /**
   * 三次 ease-in-out 缓动
   */
  private easeInOutCubic(t: number): number {
    if (t < 0.5) {
      return 4 * t * t * t;
    }
    return 1 - Math.pow(-2 * t + 2, 3) / 2;
  }

  // ==========================================
  // 静态方法
  // ==========================================

  /**
   * 获取所有可用区域名称
   */
  static getAvailableAreas(): CameraArea[] {
    return ['kitchen', 'dining', 'overview', 'entrance', 'counter'];
  }

  /**
   * 获取区域的中文名称
   */
  static getAreaDisplayName(area: CameraArea): string {
    const names: Record<CameraArea, string> = {
      kitchen: '厨房',
      dining: '用餐区',
      overview: '全景',
      entrance: '入口',
      counter: '收银台',
    };
    return names[area] ?? area;
  }
}
