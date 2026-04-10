// ==========================================
// 粒子特效系统 - 使用 Babylon.js 创建临时视觉效果
// ==========================================

import {
  MeshBuilder,
  StandardMaterial,
  Color3,
  Vector3,
  Mesh,
  Scene,
} from '@babylonjs/core';
import type { Vec3 } from '../types/index.ts';

/** 单个活跃特效的跟踪信息 */
interface ActiveEffect {
  meshes: Mesh[];
  materials: StandardMaterial[];
  startTime: number;
  duration: number;
  update?: (meshes: Mesh[], elapsed: number, dt: number) => void;
}

/** 粒子特效系统 */
export class ParticleEffects {
  private scene: Scene;
  private activeEffects: ActiveEffect[] = [];
  private lastUpdateTime: number = 0;

  constructor(scene: Scene) {
    this.scene = scene;
  }

  // ==========================================
  // 公共方法 - 创建特效
  // ==========================================

  /**
   * 烹饪蒸汽效果 - 白色粒子从灶台上升
   */
  createSteam(position: Vec3): void {
    const particleCount = 8;
    const meshes: Mesh[] = [];
    const materials: StandardMaterial[] = [];

    for (let i = 0; i < particleCount; i++) {
      const size = 0.1 + Math.random() * 0.15;
      const particle = MeshBuilder.CreateSphere(
        `steam_${Date.now()}_${i}`,
        { diameter: size, segments: 4 },
        this.scene
      );

      const offsetX = (Math.random() - 0.5) * 0.4;
      const offsetZ = (Math.random() - 0.5) * 0.4;
      particle.position = new Vector3(
        position.x + offsetX,
        position.y + 1.0 + Math.random() * 0.3,
        position.z + offsetZ
      );

      const mat = new StandardMaterial(`steam_mat_${Date.now()}_${i}`, this.scene);
      mat.diffuseColor = new Color3(0.9, 0.9, 0.95);
      mat.emissiveColor = new Color3(0.3, 0.3, 0.35);
      mat.alpha = 0.6;
      mat.disableLighting = true;
      particle.material = mat;

      meshes.push(particle);
      materials.push(mat);
    }

    const effect: ActiveEffect = {
      meshes,
      materials,
      startTime: performance.now(),
      duration: 2000,
      update: (steamMeshes, elapsed) => {
        const progress = elapsed / 2000;
        for (let i = 0; i < steamMeshes.length; i++) {
          const mesh = steamMeshes[i];
          // 向上飘动
          mesh.position.y += 0.02;
          // 轻微水平漂移
          mesh.position.x += Math.sin(elapsed / 300 + i * 1.5) * 0.003;
          mesh.position.z += Math.cos(elapsed / 350 + i * 2.0) * 0.003;
          // 逐渐变大（蒸汽扩散）
          const scale = 1 + progress * 2;
          mesh.scaling = new Vector3(scale, scale, scale);
          // 逐渐透明
          if (materials[i]) {
            materials[i].alpha = Math.max(0, 0.6 * (1 - progress));
          }
        }
      },
    };

    this.activeEffects.push(effect);
  }

  /**
   * 火花/闪光效果 - 烹饪达到完美品质时触发
   */
  createSparks(position: Vec3): void {
    const sparkCount = 12;
    const meshes: Mesh[] = [];
    const materials: StandardMaterial[] = [];
    const velocities: Vector3[] = [];

    for (let i = 0; i < sparkCount; i++) {
      const spark = MeshBuilder.CreateSphere(
        `spark_${Date.now()}_${i}`,
        { diameter: 0.08, segments: 4 },
        this.scene
      );
      spark.position = new Vector3(position.x, position.y + 1.0, position.z);

      // 金色/橙色随机
      const mat = new StandardMaterial(`spark_mat_${Date.now()}_${i}`, this.scene);
      const hue = Math.random();
      if (hue < 0.5) {
        mat.diffuseColor = new Color3(1, 0.85, 0.2);
        mat.emissiveColor = new Color3(1, 0.7, 0);
      } else {
        mat.diffuseColor = new Color3(1, 0.5, 0.1);
        mat.emissiveColor = new Color3(1, 0.3, 0);
      }
      mat.disableLighting = true;
      spark.material = mat;

      // 随机方向速度
      const angle = (Math.PI * 2 * i) / sparkCount + Math.random() * 0.5;
      const speed = 2 + Math.random() * 3;
      const upSpeed = 3 + Math.random() * 2;
      velocities.push(new Vector3(
        Math.cos(angle) * speed,
        upSpeed,
        Math.sin(angle) * speed
      ));

      meshes.push(spark);
      materials.push(mat);
    }

    const effect: ActiveEffect = {
      meshes,
      materials,
      startTime: performance.now(),
      duration: 1000,
      update: (sparkMeshes, elapsed, dt) => {
        const progress = elapsed / 1000;
        for (let i = 0; i < sparkMeshes.length; i++) {
          const mesh = sparkMeshes[i];
          const vel = velocities[i];
          // 应用速度
          mesh.position.x += vel.x * dt;
          mesh.position.y += vel.y * dt;
          mesh.position.z += vel.z * dt;
          // 重力
          vel.y -= 9.8 * dt;
          // 缩小并消失
          const scale = Math.max(0, 1 - progress);
          mesh.scaling = new Vector3(scale, scale, scale);
          if (materials[i]) {
            materials[i].alpha = Math.max(0, 1 - progress);
          }
        }
      },
    };

    this.activeEffects.push(effect);
  }

  /**
   * 切配碎屑效果 - 切菜时产生的小碎片
   */
  createCuttingDebris(position: Vec3): void {
    const debrisCount = 6;
    const meshes: Mesh[] = [];
    const materials: StandardMaterial[] = [];
    const velocities: Vector3[] = [];

    for (let i = 0; i < debrisCount; i++) {
      const size = 0.05 + Math.random() * 0.08;
      const debris = MeshBuilder.CreateBox(
        `debris_${Date.now()}_${i}`,
        { width: size, height: size * 0.5, depth: size },
        this.scene
      );
      debris.position = new Vector3(
        position.x + (Math.random() - 0.5) * 0.3,
        position.y + 1.0,
        position.z + (Math.random() - 0.5) * 0.3
      );

      // 食材颜色（绿色/橙色/红色随机）
      const mat = new StandardMaterial(`debris_mat_${Date.now()}_${i}`, this.scene);
      const colorChoice = Math.random();
      if (colorChoice < 0.33) {
        mat.diffuseColor = new Color3(0.3, 0.7, 0.2); // 绿色（蔬菜）
      } else if (colorChoice < 0.66) {
        mat.diffuseColor = new Color3(0.9, 0.5, 0.1); // 橙色（胡萝卜）
      } else {
        mat.diffuseColor = new Color3(0.8, 0.2, 0.2); // 红色（番茄）
      }
      debris.material = mat;

      // 随机飞散方向
      const angle = Math.random() * Math.PI * 2;
      const speed = 1 + Math.random() * 2;
      velocities.push(new Vector3(
        Math.cos(angle) * speed,
        1 + Math.random() * 2,
        Math.sin(angle) * speed
      ));

      meshes.push(debris);
      materials.push(mat);
    }

    const effect: ActiveEffect = {
      meshes,
      materials,
      startTime: performance.now(),
      duration: 800,
      update: (debrisMeshes, elapsed, dt) => {
        const progress = elapsed / 800;
        for (let i = 0; i < debrisMeshes.length; i++) {
          const mesh = debrisMeshes[i];
          const vel = velocities[i];
          mesh.position.x += vel.x * dt;
          mesh.position.y += vel.y * dt;
          mesh.position.z += vel.z * dt;
          // 重力
          vel.y -= 12 * dt;
          // 旋转
          mesh.rotation.x += dt * 5;
          mesh.rotation.z += dt * 3;
          // 缩小
          const scale = Math.max(0, 1 - progress * 0.8);
          mesh.scaling = new Vector3(scale, scale, scale);
        }
      },
    };

    this.activeEffects.push(effect);
  }

  /**
   * 金钱浮动效果 - 赚钱时 +$XX 文字向上飘动
   * 使用 3D 平面模拟文字（因为 Babylon.js GUI 需要额外层）
   */
  createMoneyFloat(position: Vec3, amount: number): void {
    const meshes: Mesh[] = [];
    const materials: StandardMaterial[] = [];

    // 创建一个发光的圆形作为金钱图标
    const coin = MeshBuilder.CreateDisc(
      `money_${Date.now()}`,
      { radius: 0.3, tessellation: 16 },
      this.scene
    );
    coin.position = new Vector3(position.x, position.y + 1.5, position.z);
    coin.billboardMode = Mesh.BILLBOARDMODE_ALL;

    const coinMat = new StandardMaterial(`money_mat_${Date.now()}`, this.scene);
    coinMat.diffuseColor = new Color3(1, 0.85, 0);
    coinMat.emissiveColor = new Color3(0.8, 0.6, 0);
    coinMat.disableLighting = true;
    coinMat.backFaceCulling = false;
    coin.material = coinMat;

    meshes.push(coin);
    materials.push(coinMat);

    // 创建第二个稍大的光晕
    const glow = MeshBuilder.CreateDisc(
      `money_glow_${Date.now()}`,
      { radius: 0.5, tessellation: 16 },
      this.scene
    );
    glow.position = coin.position.clone();
    glow.billboardMode = Mesh.BILLBOARDMODE_ALL;

    const glowMat = new StandardMaterial(`money_glow_mat_${Date.now()}`, this.scene);
    glowMat.diffuseColor = new Color3(1, 0.9, 0.3);
    glowMat.emissiveColor = new Color3(0.5, 0.4, 0);
    glowMat.alpha = 0.3;
    glowMat.disableLighting = true;
    glowMat.backFaceCulling = false;
    glow.material = glowMat;

    meshes.push(glow);
    materials.push(glowMat);

    const text = `+$${amount}`;

    const effect: ActiveEffect = {
      meshes,
      materials,
      startTime: performance.now(),
      duration: 1500,
      update: (moneyMeshes, elapsed) => {
        const progress = elapsed / 1500;
        // 向上飘动
        for (const mesh of moneyMeshes) {
          mesh.position.y += 0.015;
        }
        // 光晕脉冲
        if (materials[1]) {
          materials[1].alpha = 0.3 * (1 - progress) * (0.8 + 0.2 * Math.sin(elapsed / 100));
        }
        // 逐渐消失
        if (materials[0]) {
          materials[0].alpha = Math.max(0, 1 - progress * 0.8);
        }
      },
    };

    this.activeEffects.push(effect);

    // 同时在 UI 层显示浮动文字
    this.showFloatingText(position, text, '#FFD700');
  }

  /**
   * 星星爆发效果 - 声誉提升时触发
   */
  createStarBurst(position: Vec3): void {
    const starCount = 8;
    const meshes: Mesh[] = [];
    const materials: StandardMaterial[] = [];
    const velocities: Vector3[] = [];

    for (let i = 0; i < starCount; i++) {
      // 使用扁平的八面体模拟星星
      const star = MeshBuilder.CreatePolyhedron(
        `star_${Date.now()}_${i}`,
        { type: 1, size: 0.15 },
        this.scene
      );
      star.position = new Vector3(position.x, position.y + 1.5, position.z);

      // 扁平化
      star.scaling = new Vector3(1, 0.3, 1);

      const mat = new StandardMaterial(`star_mat_${Date.now()}_${i}`, this.scene);
      mat.diffuseColor = new Color3(1, 0.9, 0.2);
      mat.emissiveColor = new Color3(1, 0.8, 0);
      mat.disableLighting = true;
      star.material = mat;

      // 星星向外扩散
      const angle = (Math.PI * 2 * i) / starCount;
      const speed = 1.5 + Math.random() * 1.5;
      velocities.push(new Vector3(
        Math.cos(angle) * speed,
        2 + Math.random() * 2,
        Math.sin(angle) * speed
      ));

      meshes.push(star);
      materials.push(mat);
    }

    const effect: ActiveEffect = {
      meshes,
      materials,
      startTime: performance.now(),
      duration: 1500,
      update: (starMeshes, elapsed, dt) => {
        const progress = elapsed / 1500;
        for (let i = 0; i < starMeshes.length; i++) {
          const mesh = starMeshes[i];
          const vel = velocities[i];
          mesh.position.x += vel.x * dt;
          mesh.position.y += vel.y * dt;
          mesh.position.z += vel.z * dt;
          // 重力
          vel.y -= 4 * dt;
          // 旋转
          mesh.rotation.y += dt * 3;
          // 闪烁
          const flicker = 0.7 + 0.3 * Math.sin(elapsed / 80 + i * 1.2);
          if (materials[i]) {
            materials[i].alpha = Math.max(0, (1 - progress) * flicker);
          }
        }
      },
    };

    this.activeEffects.push(effect);

    // UI 浮动文字
    this.showFloatingText(position, '+1 Star!', '#FFD700');
  }

  // ==========================================
  // 更新与清理
  // ==========================================

  /**
   * 每帧更新所有活跃特效
   */
  update(dt: number): void {
    const now = performance.now();
    const toRemove: number[] = [];

    for (let i = 0; i < this.activeEffects.length; i++) {
      const effect = this.activeEffects[i];
      const elapsed = now - effect.startTime;

      if (elapsed >= effect.duration) {
        // 特效结束，清理
        this.cleanupEffect(effect);
        toRemove.push(i);
      } else if (effect.update) {
        // 更新特效
        effect.update(effect.meshes, elapsed, dt);
      }
    }

    // 从后往前移除
    for (let i = toRemove.length - 1; i >= 0; i--) {
      this.activeEffects.splice(toRemove[i], 1);
    }
  }

  /**
   * 清理单个特效的所有资源
   */
  private cleanupEffect(effect: ActiveEffect): void {
    for (const mesh of effect.meshes) {
      mesh.dispose();
    }
    for (const mat of effect.materials) {
      mat.dispose();
    }
  }

  /**
   * 清理所有活跃特效
   */
  cleanupAll(): void {
    for (const effect of this.activeEffects) {
      this.cleanupEffect(effect);
    }
    this.activeEffects = [];
  }

  /**
   * 获取当前活跃特效数量
   */
  getActiveEffectCount(): number {
    return this.activeEffects.length;
  }

  // ==========================================
  // UI 浮动文字辅助
  // ==========================================

  /**
   * 在屏幕上显示浮动文字（使用 HTML 覆盖层）
   */
  private showFloatingText(worldPosition: Vec3, text: string, color: string): void {
    const overlay = document.getElementById('ui-overlay');
    if (!overlay) return;

    const floatEl = document.createElement('div');
    floatEl.className = 'floating-text pointer-events-none';
    floatEl.style.cssText = `
      position: absolute;
      color: ${color};
      font-weight: bold;
      font-size: 1.2rem;
      text-shadow: 0 0 8px rgba(0,0,0,0.8), 0 2px 4px rgba(0,0,0,0.5);
      pointer-events: none;
      z-index: 100;
      transition: all 1.5s ease-out;
      left: 50%;
      top: 40%;
      transform: translateX(-50%);
    `;
    floatEl.textContent = text;
    overlay.appendChild(floatEl);

    // 触发动画
    requestAnimationFrame(() => {
      floatEl.style.top = '20%';
      floatEl.style.opacity = '0';
    });

    // 自动清理
    setTimeout(() => {
      floatEl.remove();
    }, 1600);
  }

  /**
   * 销毁系统
   */
  dispose(): void {
    this.cleanupAll();
  }
}
