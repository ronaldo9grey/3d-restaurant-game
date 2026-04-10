// ==========================================
// Babylon.js 场景管理器
// ==========================================

import { Engine, Scene, ArcRotateCamera, HemisphericLight, DirectionalLight, ShadowGenerator, Vector3, Color4 } from '@babylonjs/core';

export class SceneManager {
  public engine: Engine;
  public scene: Scene;
  public camera: ArcRotateCamera;
  public hemisphericLight: HemisphericLight;
  public directionalLight: DirectionalLight;
  public shadowGenerator: ShadowGenerator | null = null;

  private canvas: HTMLCanvasElement;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;

    // 创建 Babylon.js 引擎
    this.engine = new Engine(canvas, true, {
      preserveDrawingBuffer: true,
      stencil: true,
      antialias: true,
    });

    // 创建场景
    this.scene = new Scene(this.engine);
    this.scene.clearColor = new Color4(0.6, 0.75, 0.9, 1); // 天蓝色背景
    this.scene.ambientColor = new Color3(0.3, 0.3, 0.3);
    this.scene.collisionsEnabled = true;

    // 创建相机（等距俯视角）
    this.camera = new ArcRotateCamera(
      'mainCamera',
      -Math.PI / 4,  // alpha (水平旋转)
      Math.PI / 3.5,  // beta (垂直角度)
      25,             // radius (距离)
      new Vector3(0, 0, 0),
      this.scene
    );
    this.camera.lowerBetaLimit = 0.3;
    this.camera.upperBetaLimit = Math.PI / 2.2;
    this.camera.lowerRadiusLimit = 8;
    this.camera.upperRadiusLimit = 50;
    this.camera.wheelDeltaPercentage = 0.01;
    this.camera.panningSensibility = 100;
    this.camera.attachControl(canvas, true);

    // 半球光（环境光）
    this.hemisphericLight = new HemisphericLight(
      'hemisphericLight',
      new Vector3(0, 1, 0),
      this.scene
    );
    this.hemisphericLight.intensity = 0.7;
    this.hemisphericLight.diffuse = new Color3(1, 0.95, 0.85);
    this.hemisphericLight.groundColor = new Color3(0.3, 0.25, 0.2);

    // 方向光（太阳光，带阴影）
    this.directionalLight = new DirectionalLight(
      'directionalLight',
      new Vector3(-1, -2, -1),
      this.scene
    );
    this.directionalLight.intensity = 0.8;
    this.directionalLight.diffuse = new Color3(1, 0.95, 0.85);

    // 阴影生成器
    this.shadowGenerator = new ShadowGenerator(1024, this.directionalLight);
    this.shadowGenerator.useBlurExponentialShadowMap = true;
    this.shadowGenerator.blurKernel = 16;

    // 窗口大小调整
    window.addEventListener('resize', () => {
      this.engine.resize();
    });
  }

  /**
   * 渲染一帧
   */
  render(): void {
    this.scene.render();
  }

  /**
   * 调整画布大小
   */
  resize(): void {
    this.engine.resize();
  }

  /**
   * 获取画布尺寸
   */
  getSize(): { width: number; height: number } {
    return {
      width: this.canvas.width,
      height: this.canvas.height,
    };
  }

  /**
   * 释放资源
   */
  dispose(): void {
    this.scene.dispose();
    this.engine.dispose();
  }
}

// 需要导入 Color3
import { Color3 } from '@babylonjs/core';
