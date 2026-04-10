// ==========================================
// 简单寻路系统
// ==========================================

import { CustomerType } from '../types/index.ts';
import type { CustomerStateData, Vec3 } from '../types/index.ts';
import { CUSTOMER_TYPE_STATS } from '../data/customers.ts';

// ==========================================
// 常量定义
// ==========================================

/** 默认移动速度 (单位/秒) */
const BASE_MOVE_SPEED = 2.5;

/** 愤怒离开时的移动速度倍率 */
const ANGRY_SPEED_MULTIPLIER = 1.8;

/** 到达目标的判定距离 */
const ARRIVAL_THRESHOLD = 0.2;

/** 障碍物检测半径 */
const OBSTACLE_CHECK_RADIUS = 0.8;

/** 障碍物回避力度 */
const AVOIDANCE_FORCE = 3.0;

/** 障碍物回避最大距离 */
const AVOIDANCE_MAX_DISTANCE = 2.0;

// ==========================================
// 障碍物接口
// ==========================================

/** 障碍物定义 */
export interface Obstacle {
  position: Vec3;
  radius: number;
}

// ==========================================
// 移动结果
// ==========================================

/** 移动结果 */
export interface MoveResult {
  /** 是否已到达目标 */
  arrived: boolean;
  /** 移动后的位置 */
  position: Vec3;
  /** 实际移动距离 */
  distanceMoved: number;
}

// ==========================================
// 顾客类型移动速度映射
// ==========================================

/** 获取顾客类型的移动速度 */
function getCustomerMoveSpeed(type: CustomerType): number {
  switch (type) {
    case CustomerType.Business:
      // 商务人士走路快
      return BASE_MOVE_SPEED * 1.3;
    case CustomerType.Family:
      // 家庭顾客走得慢
      return BASE_MOVE_SPEED * 0.7;
    case CustomerType.VIP:
      // VIP 从容不迫
      return BASE_MOVE_SPEED * 0.9;
    case CustomerType.Critic:
      // 评论家正常速度
      return BASE_MOVE_SPEED * 1.0;
    case CustomerType.Regular:
      // 常客正常速度
      return BASE_MOVE_SPEED * 1.1;
    case CustomerType.Normal:
    default:
      return BASE_MOVE_SPEED;
  }
}

// ==========================================
// 向量运算工具函数
// ==========================================

/** 向量减法 */
function vec3Sub(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}

/** 向量加法 */
function vec3Add(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z };
}

/** 向量标量乘法 */
function vec3Scale(v: Vec3, s: number): Vec3 {
  return { x: v.x * s, y: v.y * s, z: v.z * s };
}

/** 向量长度 */
function vec3Length(v: Vec3): number {
  return Math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z);
}

/** 向量归一化 */
function vec3Normalize(v: Vec3): Vec3 {
  const len = vec3Length(v);
  if (len < 0.0001) {
    return { x: 0, y: 0, z: 0 };
  }
  return { x: v.x / len, y: v.y / len, z: v.z / len };
}

/** 计算两点之间的距离 */
function distanceBetween(a: Vec3, b: Vec3): number {
  const diff = vec3Sub(b, a);
  return vec3Length(diff);
}

// ==========================================
// 寻路器
// ==========================================

export class Pathfinding {
  private obstacles: Obstacle[] = [];

  /**
   * 设置障碍物列表
   */
  setObstacles(obstacles: Obstacle[]): void {
    this.obstacles = obstacles;
  }

  /**
   * 添加障碍物
   */
  addObstacle(obstacle: Obstacle): void {
    this.obstacles.push(obstacle);
  }

  /**
   * 移除障碍物
   */
  removeObstacle(position: Vec3, tolerance: number = 0.1): boolean {
    const index = this.obstacles.findIndex(
      o => distanceBetween(o.position, position) < tolerance
    );
    if (index >= 0) {
      this.obstacles.splice(index, 1);
      return true;
    }
    return false;
  }

  /**
   * 清除所有障碍物
   */
  clearObstacles(): void {
    this.obstacles = [];
  }

  /**
   * 获取当前障碍物列表
   */
  getObstacles(): ReadonlyArray<Obstacle> {
    return this.obstacles;
  }

  /**
   * 计算避障力
   * 检测附近障碍物并计算一个远离它们的合力
   */
  private calculateAvoidanceForce(position: Vec3): Vec3 {
    let forceX = 0;
    let forceZ = 0;

    for (const obstacle of this.obstacles) {
      const diff = vec3Sub(position, obstacle.position);
      const dist = vec3Length(diff);

      // 只对近距离的障碍物产生回避力
      const effectiveRadius = obstacle.radius + OBSTACLE_CHECK_RADIUS;
      if (dist < effectiveRadius && dist > 0.001) {
        // 回避力与距离成反比
        const strength = AVOIDANCE_FORCE * (1 - dist / effectiveRadius);
        const normalized = vec3Normalize(diff);
        forceX += normalized.x * strength;
        forceZ += normalized.z * strength;
      }
    }

    return { x: forceX, y: 0, z: forceZ };
  }

  /**
   * 移动顾客朝向目标位置
   * @param customer 顾客数据
   * @param dt 时间增量 (秒)
   * @param isAngry 是否愤怒状态（影响速度）
   * @returns 移动结果
   */
  moveToward(customer: CustomerStateData, dt: number, isAngry: boolean = false): MoveResult {
    const currentPos = customer.position;
    const targetPos = customer.targetPosition;

    // 计算到目标的距离
    const toTarget = vec3Sub(targetPos, currentPos);
    const distToTarget = vec3Length(toTarget);

    // 已到达目标
    if (distToTarget < ARRIVAL_THRESHOLD) {
      return {
        arrived: true,
        position: { ...currentPos },
        distanceMoved: 0,
      };
    }

    // 计算朝向目标的归一化方向
    const direction = vec3Normalize(toTarget);

    // 计算避障力
    const avoidance = this.calculateAvoidanceForce(currentPos);

    // 合并方向和避障力
    const combinedDir = vec3Normalize(
      vec3Add(direction, vec3Scale(avoidance, 0.5))
    );

    // 计算移动速度
    let speed = getCustomerMoveSpeed(customer.type);
    if (isAngry) {
      speed *= ANGRY_SPEED_MULTIPLIER;
    }

    // 计算本帧移动距离
    const moveDistance = speed * dt;

    // 如果移动距离超过剩余距离，直接到达目标
    if (moveDistance >= distToTarget) {
      return {
        arrived: true,
        position: { ...targetPos },
        distanceMoved: distToTarget,
      };
    }

    // 计算新位置
    const newPosition = vec3Add(currentPos, vec3Scale(combinedDir, moveDistance));

    return {
      arrived: false,
      position: newPosition,
      distanceMoved: moveDistance,
    };
  }

  /**
   * 直接移动到指定位置（不使用顾客数据）
   * @param from 起始位置
   * @param to 目标位置
   * @param customerType 顾客类型
   * @param dt 时间增量
   * @param isAngry 是否愤怒
   * @returns 移动结果
   */
  moveFromTo(
    from: Vec3,
    to: Vec3,
    customerType: CustomerType,
    dt: number,
    isAngry: boolean = false
  ): MoveResult {
    // 创建临时顾客数据用于移动计算
    const tempCustomer: CustomerStateData = {
      id: '_temp',
      type: customerType,
      state: from as unknown as CustomerStateData['state'],
      position: { ...from },
      targetPosition: { ...to },
      patience: 100,
      maxPatience: 100,
      order: null,
      tableId: null,
      satisfaction: 0.5,
      tipAmount: 0,
      stateTimer: 0,
    };

    return this.moveToward(tempCustomer, dt, isAngry);
  }

  /**
   * 检查两点之间是否有障碍物
   */
  isPathBlocked(from: Vec3, to: Vec3): boolean {
    const dir = vec3Sub(to, from);
    const dist = vec3Length(dir);
    if (dist < 0.001) return false;

    const normalizedDir = vec3Normalize(dir);
    const stepSize = 0.2;
    const steps = Math.ceil(dist / stepSize);

    for (let i = 1; i < steps; i++) {
      const t = (i * stepSize) / dist;
      const checkPoint = vec3Add(from, vec3Scale(normalizedDir, i * stepSize));

      for (const obstacle of this.obstacles) {
        const distToObstacle = distanceBetween(checkPoint, obstacle.position);
        if (distToObstacle < obstacle.radius + 0.3) {
          return true;
        }
      }
    }

    return false;
  }

  /**
   * 计算两点之间的直线距离
   */
  static distance(a: Vec3, b: Vec3): number {
    return distanceBetween(a, b);
  }

  /**
   * 获取顾客类型的移动速度
   */
  static getMoveSpeed(type: CustomerType): number {
    return getCustomerMoveSpeed(type);
  }
}
