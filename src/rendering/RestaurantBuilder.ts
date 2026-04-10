// ==========================================
// 3D 餐厅场景构建器
// ==========================================

import {
  MeshBuilder,
  StandardMaterial,
  Color3,
  Vector3,
  Mesh,
} from '@babylonjs/core';
import type { Scene } from '@babylonjs/core';
import type { SceneManager } from '../core/SceneManager.ts';

/** 创建卡通风格材质 */
function createToonMaterial(name: string, color: Color3, scene: Scene): StandardMaterial {
  const mat = new StandardMaterial(name, scene);
  mat.diffuseColor = color;
  mat.specularColor = new Color3(0.1, 0.1, 0.1);
  mat.ambientColor = color.scale(0.3);
  mat.emissiveColor = Color3.Black();
  return mat;
}

/** 餐厅场景构建器 */
export class RestaurantBuilder {
  private scene: Scene;
  private materials: Map<string, StandardMaterial> = new Map();

  constructor(sceneManager: SceneManager) {
    this.scene = sceneManager.scene;
    this.createMaterials();
  }

  /** 预创建所有材质 */
  private createMaterials(): void {
    // 地板
    this.materials.set('floor', createToonMaterial('floor', new Color3(0.76, 0.6, 0.42), this.scene));
    // 墙壁
    this.materials.set('wall', createToonMaterial('wall', new Color3(0.95, 0.92, 0.85), this.scene));
    // 厨房地板
    this.materials.set('kitchenFloor', createToonMaterial('kitchenFloor', new Color3(0.7, 0.7, 0.7), this.scene));
    // 厨房墙壁
    this.materials.set('kitchenWall', createToonMaterial('kitchenWall', new Color3(0.85, 0.85, 0.9), this.scene));
    // 桌子
    this.materials.set('table', createToonMaterial('table', new Color3(0.55, 0.35, 0.2), this.scene));
    // 椅子
    this.materials.set('chair', createToonMaterial('chair', new Color3(0.45, 0.28, 0.15), this.scene));
    // 灶台
    this.materials.set('stove', createToonMaterial('stove', new Color3(0.4, 0.4, 0.45), this.scene));
    // 砧板
    this.materials.set('cuttingBoard', createToonMaterial('cuttingBoard', new Color3(0.7, 0.55, 0.3), this.scene));
    // 收银台
    this.materials.set('counter', createToonMaterial('counter', new Color3(0.6, 0.4, 0.25), this.scene));
    // 门
    this.materials.set('door', createToonMaterial('door', new Color3(0.5, 0.3, 0.15), this.scene));
    // 窗户
    this.materials.set('window', createToonMaterial('window', new Color3(0.7, 0.85, 0.95), this.scene));
    // 装饰
    this.materials.set('decoration', createToonMaterial('decoration', new Color3(0.3, 0.7, 0.4), this.scene));
    // 天花板
    this.materials.set('ceiling', createToonMaterial('ceiling', new Color3(1, 0.98, 0.95), this.scene));
  }

  /** 构建完整餐厅场景 */
  build(): void {
    this.buildFloor();
    this.buildWalls();
    this.buildKitchen();
    this.buildDiningArea();
    this.buildCounter();
    this.buildDecorations();
  }

  /** 构建地板 */
  private buildFloor(): void {
    // 餐厅大厅地板
    const floor = MeshBuilder.CreateGround('floor', {
      width: 20,
      height: 16,
    }, this.scene);
    floor.position = new Vector3(0, 0, 0);
    floor.material = this.materials.get('floor')!;
    floor.receiveShadows = true;

    // 厨房地板
    const kitchenFloor = MeshBuilder.CreateGround('kitchenFloor', {
      width: 8,
      height: 16,
    }, this.scene);
    kitchenFloor.position = new Vector3(-14, 0, 0);
    kitchenFloor.material = this.materials.get('kitchenFloor')!;
    kitchenFloor.receiveShadows = true;
  }

  /** 构建墙壁 */
  private buildWalls(): void {
    const wallHeight = 4;
    const wallThickness = 0.2;

    // 后墙（餐厅）
    const backWall = MeshBuilder.CreateBox('backWall', {
      width: 20,
      height: wallHeight,
      depth: wallThickness,
    }, this.scene);
    backWall.position = new Vector3(0, wallHeight / 2, -8);
    backWall.material = this.materials.get('wall')!;

    // 左墙（厨房侧）
    const leftWall = MeshBuilder.CreateBox('leftWall', {
      width: wallThickness,
      height: wallHeight,
      depth: 32,
    }, this.scene);
    leftWall.position = new Vector3(-18, wallHeight / 2, 0);
    leftWall.material = this.materials.get('kitchenWall')!;

    // 右墙
    const rightWall = MeshBuilder.CreateBox('rightWall', {
      width: wallThickness,
      height: wallHeight,
      depth: 16,
    }, this.scene);
    rightWall.position = new Vector3(10, wallHeight / 2, 0);
    rightWall.material = this.materials.get('wall')!;

    // 前墙（带门洞）
    // 左段
    const frontWallLeft = MeshBuilder.CreateBox('frontWallLeft', {
      width: 6,
      height: wallHeight,
      depth: wallThickness,
    }, this.scene);
    frontWallLeft.position = new Vector3(-7, wallHeight / 2, 8);
    frontWallLeft.material = this.materials.get('wall')!;

    // 右段
    const frontWallRight = MeshBuilder.CreateBox('frontWallRight', {
      width: 6,
      height: wallHeight,
      depth: wallThickness,
    }, this.scene);
    frontWallRight.position = new Vector3(7, wallHeight / 2, 8);
    frontWallRight.material = this.materials.get('wall')!;

    // 门上方
    const frontWallTop = MeshBuilder.CreateBox('frontWallTop', {
      width: 8,
      height: 1,
      depth: wallThickness,
    }, this.scene);
    frontWallTop.position = new Vector3(0, 3.5, 8);
    frontWallTop.material = this.materials.get('wall')!;

    // 厨房与餐厅之间的隔墙（带出餐窗口）
    const kitchenWallTop = MeshBuilder.CreateBox('kitchenWallTop', {
      width: wallThickness,
      height: 2,
      depth: 6,
    }, this.scene);
    kitchenWallTop.position = new Vector3(-10, 3, -3);
    kitchenWallTop.material = this.materials.get('kitchenWall')!;

    const kitchenWallBottom = MeshBuilder.CreateBox('kitchenWallBottom', {
      width: wallThickness,
      height: 1,
      depth: 6,
    }, this.scene);
    kitchenWallBottom.position = new Vector3(-10, 0.5, -3);
    kitchenWallBottom.material = this.materials.get('kitchenWall')!;

    // 隔墙其余部分
    const kitchenWallUpper = MeshBuilder.CreateBox('kitchenWallUpper', {
      width: wallThickness,
      height: wallHeight,
      depth: 10,
    }, this.scene);
    kitchenWallUpper.position = new Vector3(-10, wallHeight / 2, 7);
    kitchenWallUpper.material = this.materials.get('kitchenWall')!;

    // 天花板
    const ceiling = MeshBuilder.CreateGround('ceiling', {
      width: 28,
      height: 16,
    }, this.scene);
    ceiling.position = new Vector3(-4, wallHeight, 0);
    ceiling.rotation.x = Math.PI;
    ceiling.material = this.materials.get('ceiling')!;
  }

  /** 构建厨房区域 */
  private buildKitchen(): void {
    // 灶台
    this.createKitchenCounter('stove_1', new Vector3(-16, 0.5, -5), 3, 1, 'stove');
    this.createKitchenCounter('stove_2', new Vector3(-16, 0.5, -2), 3, 1, 'stove');

    // 砧板
    this.createKitchenCounter('cutting_board_1', new Vector3(-16, 0.5, 1), 2, 0.8, 'cuttingBoard');
    this.createKitchenCounter('cutting_board_2', new Vector3(-16, 0.5, 3), 2, 0.8, 'cuttingBoard');

    // 烤箱
    this.createKitchenCounter('oven_1', new Vector3(-12, 0.5, -6), 2, 1.2, 'stove');

    // 炸锅
    this.createKitchenCounter('fryer_1', new Vector3(-12, 0.5, -3), 1.5, 1, 'stove');

    // 保温台
    this.createKitchenCounter('holding_station', new Vector3(-12, 0.5, 0), 2, 1, 'counter');

    // 洗碗池
    this.createKitchenCounter('sink', new Vector3(-12, 0.5, 3), 1.5, 1, 'stove');

    // 储藏室（大柜子）
    const storage = MeshBuilder.CreateBox('storage', {
      width: 3,
      height: 2.5,
      depth: 1.5,
    }, this.scene);
    storage.position = new Vector3(-17, 1.25, 7);
    storage.material = this.materials.get('counter')!;
  }

  /** 创建厨房台面 */
  private createKitchenCounter(name: string, position: Vector3, width: number, depth: number, materialKey: string): Mesh {
    // 台面
    const counter = MeshBuilder.CreateBox(name, {
      width: depth,
      height: 1,
      depth: width,
    }, this.scene);
    counter.position = position;
    counter.material = this.materials.get(materialKey)!;
    counter.receiveShadows = true;

    // 台面顶部（稍大一点的面板）
    const top = MeshBuilder.CreateBox(name + '_top', {
      width: depth + 0.1,
      height: 0.05,
      depth: width + 0.1,
    }, this.scene);
    top.position = new Vector3(position.x, position.y + 0.525, position.z);
    top.material = this.materials.get(materialKey)!;

    return counter;
  }

  /** 构建用餐区域 */
  private buildDiningArea(): void {
    // 4 张餐桌，每张配 4 把椅子
    const tablePositions = [
      new Vector3(-4, 0, -4),
      new Vector3(-4, 0, 0),
      new Vector3(-4, 0, 4),
      new Vector3(4, 0, -4),
      new Vector3(4, 0, 0),
      new Vector3(4, 0, 4),
    ];

    tablePositions.forEach((pos, i) => {
      this.createTableWithChairs(`table_${i + 1}`, pos);
    });
  }

  /** 创建一张桌子配椅子 */
  private createTableWithChairs(name: string, position: Vector3): void {
    // 桌面
    const tableTop = MeshBuilder.CreateCylinder(name + '_top', {
      diameter: 1.8,
      height: 0.1,
      tessellation: 8,
    }, this.scene);
    tableTop.position = new Vector3(position.x, 0.9, position.z);
    tableTop.material = this.materials.get('table')!;
    tableTop.receiveShadows = true;

    // 桌腿
    const leg = MeshBuilder.CreateCylinder(name + '_leg', {
      diameter: 0.15,
      height: 0.85,
      tessellation: 6,
    }, this.scene);
    leg.position = new Vector3(position.x, 0.425, position.z);
    leg.material = this.materials.get('table')!;

    // 4 把椅子
    const chairOffsets = [
      { x: 0, z: -1.4, ry: 0 },
      { x: 0, z: 1.4, ry: Math.PI },
      { x: -1.4, z: 0, ry: Math.PI / 2 },
      { x: 1.4, z: 0, ry: -Math.PI / 2 },
    ];

    chairOffsets.forEach((offset, j) => {
      this.createChair(name + '_chair_' + j, new Vector3(
        position.x + offset.x,
        0,
        position.z + offset.z
      ), offset.ry);
    });
  }

  /** 创建椅子 */
  private createChair(name: string, position: Vector3, rotationY: number): void {
    // 座面
    const seat = MeshBuilder.CreateBox(name + '_seat', {
      width: 0.5,
      height: 0.05,
      depth: 0.5,
    }, this.scene);
    seat.position = new Vector3(position.x, 0.5, position.z);
    seat.rotation.y = rotationY;
    seat.material = this.materials.get('chair')!;

    // 椅背
    const back = MeshBuilder.CreateBox(name + '_back', {
      width: 0.5,
      height: 0.6,
      depth: 0.05,
    }, this.scene);
    back.position = new Vector3(
      position.x + Math.sin(rotationY) * -0.25,
      0.8,
      position.z + Math.cos(rotationY) * -0.25
    );
    back.rotation.y = rotationY;
    back.material = this.materials.get('chair')!;

    // 椅腿
    const chairLeg = MeshBuilder.CreateCylinder(name + '_leg', {
      diameter: 0.06,
      height: 0.47,
      tessellation: 4,
    }, this.scene);
    chairLeg.position = new Vector3(position.x, 0.24, position.z);
    chairLeg.material = this.materials.get('chair')!;
  }

  /** 构建收银台 */
  private buildCounter(): void {
    const counter = MeshBuilder.CreateBox('cashier_counter', {
      width: 3,
      height: 1.2,
      depth: 1,
    }, this.scene);
    counter.position = new Vector3(8, 0.6, 6);
    counter.material = this.materials.get('counter')!;
    counter.receiveShadows = true;
  }

  /** 构建装饰物 */
  private buildDecorations(): void {
    // 窗户（后墙上）
    for (let i = 0; i < 3; i++) {
      const window = MeshBuilder.CreateBox(`window_${i}`, {
        width: 2,
        height: 1.5,
        depth: 0.05,
      }, this.scene);
      window.position = new Vector3(-5 + i * 5, 2.5, -7.9);
      window.material = this.materials.get('window')!;
    }

    // 盆栽
    this.createPlant(new Vector3(9, 0, -7));
    this.createPlant(new Vector3(9, 0, 7));
    this.createPlant(new Vector3(-9, 0, -7));

    // 吊灯
    for (let i = 0; i < 3; i++) {
      const lampShade = MeshBuilder.CreateCylinder(`lamp_${i}`, {
        diameterTop: 0.3,
        diameterBottom: 0.8,
        height: 0.3,
        tessellation: 8,
      }, this.scene);
      lampShade.position = new Vector3(-4 + i * 4, 3.7, 0);
      lampShade.material = this.materials.get('ceiling')!;

      // 灯线
      const wire = MeshBuilder.CreateCylinder(`lamp_wire_${i}`, {
        diameter: 0.02,
        height: 0.3,
        tessellation: 4,
      }, this.scene);
      wire.position = new Vector3(-4 + i * 4, 3.85, 0);
    }
  }

  /** 创建盆栽 */
  private createPlant(position: Vector3): void {
    // 花盆
    const pot = MeshBuilder.CreateCylinder('pot_' + position.x + '_' + position.z, {
      diameterTop: 0.5,
      diameterBottom: 0.35,
      height: 0.4,
      tessellation: 6,
    }, this.scene);
    pot.position = new Vector3(position.x, 0.2, position.z);
    pot.material = this.materials.get('decoration')!;

    // 植物（简单的球体）
    const foliage = MeshBuilder.CreateSphere('foliage_' + position.x + '_' + position.z, {
      diameter: 0.7,
      segments: 4,
    }, this.scene);
    foliage.position = new Vector3(position.x, 0.75, position.z);
    foliage.material = this.materials.get('decoration')!;
  }
}
