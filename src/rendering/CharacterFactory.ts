// ==========================================
// 低多边形角色创建器
// ==========================================

import {
  MeshBuilder,
  StandardMaterial,
  Color3,
  Vector3,
  Mesh,
} from '@babylonjs/core';
import type { Scene } from '@babylonjs/core';
import { CustomerType } from '../types/index.ts';

/** 角色颜色配置 */
const CHARACTER_COLORS: Record<string, Color3> = {
  skin: new Color3(0.96, 0.8, 0.69),
  hair_brown: new Color3(0.4, 0.26, 0.13),
  hair_black: new Color3(0.15, 0.1, 0.08),
  hair_blonde: new Color3(0.85, 0.7, 0.3),
  shirt_blue: new Color3(0.3, 0.5, 0.8),
  shirt_red: new Color3(0.8, 0.3, 0.3),
  shirt_green: new Color3(0.3, 0.7, 0.4),
  shirt_yellow: new Color3(0.9, 0.8, 0.2),
  shirt_purple: new Color3(0.6, 0.3, 0.7),
  shirt_white: new Color3(0.95, 0.95, 0.95),
  pants_blue: new Color3(0.3, 0.3, 0.5),
  pants_brown: new Color3(0.4, 0.3, 0.2),
  pants_black: new Color3(0.2, 0.2, 0.2),
  chef_white: new Color3(0.95, 0.95, 0.95),
  apron: new Color3(0.85, 0.85, 0.8),
};

const HAIR_COLORS = ['hair_brown', 'hair_black', 'hair_blonde'];
const SHIRT_COLORS = ['shirt_blue', 'shirt_red', 'shirt_green', 'shirt_yellow', 'shirt_purple', 'shirt_white'];
const PANTS_COLORS = ['pants_blue', 'pants_brown', 'pants_black'];

function randomItem<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

/** 创建低多边形角色模型 */
export function createCharacterMesh(
  name: string,
  scene: Scene,
  options?: {
    customerType?: CustomerType;
    isChef?: boolean;
    scale?: number;
  }
): Mesh {
  const scale = options?.scale ?? 1;
  const isChef = options?.isChef ?? false;

  // 根节点
  const root = new Mesh(name, scene);
  root.scaling = new Vector3(scale, scale, scale);

  // 身体
  const body = MeshBuilder.CreateBox(name + '_body', {
    width: 0.6,
    height: 0.8,
    depth: 0.35,
  }, scene);
  body.position.y = 1.1;
  body.parent = root;
  const bodyMat = new StandardMaterial(name + '_bodyMat', scene);
  bodyMat.diffuseColor = isChef ? CHARACTER_COLORS.chef_white : new Color3(CHARACTER_COLORS[randomItem(SHIRT_COLORS)].r, CHARACTER_COLORS[randomItem(SHIRT_COLORS)].g, CHARACTER_COLORS[randomItem(SHIRT_COLORS)].b);
  body.material = bodyMat;

  // 头部
  const head = MeshBuilder.CreateBox(name + '_head', {
    width: 0.45,
    height: 0.45,
    depth: 0.45,
  }, scene);
  head.position.y = 1.75;
  head.parent = root;
  const headMat = new StandardMaterial(name + '_headMat', scene);
  headMat.diffuseColor = CHARACTER_COLORS.skin;
  head.material = headMat;

  // 头发
  const hair = MeshBuilder.CreateBox(name + '_hair', {
    width: 0.48,
    height: 0.15,
    depth: 0.48,
  }, scene);
  hair.position.y = 2.0;
  hair.parent = root;
  const hairMat = new StandardMaterial(name + '_hairMat', scene);
  hairMat.diffuseColor = CHARACTER_COLORS[randomItem(HAIR_COLORS)];
  hair.material = hairMat;

  // 厨师帽
  if (isChef) {
    const hat = MeshBuilder.CreateCylinder(name + '_hat', {
      diameterTop: 0.2,
      diameterBottom: 0.5,
      height: 0.3,
      tessellation: 6,
    }, scene);
    hat.position.y = 2.15;
    hat.parent = root;
    const hatMat = new StandardMaterial(name + '_hatMat', scene);
    hatMat.diffuseColor = CHARACTER_COLORS.chef_white;
    hat.material = hatMat;
  }

  // 眼睛
  const eyeMat = new StandardMaterial(name + '_eyeMat', scene);
  eyeMat.diffuseColor = Color3.Black();

  const leftEye = MeshBuilder.CreateBox(name + '_leftEye', {
    width: 0.06,
    height: 0.06,
    depth: 0.02,
  }, scene);
  leftEye.position = new Vector3(-0.1, 1.78, -0.23);
  leftEye.parent = root;
  leftEye.material = eyeMat;

  const rightEye = MeshBuilder.CreateBox(name + '_rightEye', {
    width: 0.06,
    height: 0.06,
    depth: 0.02,
  }, scene);
  rightEye.position = new Vector3(0.1, 1.78, -0.23);
  rightEye.parent = root;
  rightEye.material = eyeMat;

  // 腿
  const legMat = new StandardMaterial(name + '_legMat', scene);
  legMat.diffuseColor = CHARACTER_COLORS[randomItem(PANTS_COLORS)];

  const leftLeg = MeshBuilder.CreateBox(name + '_leftLeg', {
    width: 0.22,
    height: 0.65,
    depth: 0.25,
  }, scene);
  leftLeg.position = new Vector3(-0.15, 0.35, 0);
  leftLeg.parent = root;
  leftLeg.material = legMat;

  const rightLeg = MeshBuilder.CreateBox(name + '_rightLeg', {
    width: 0.22,
    height: 0.65,
    depth: 0.25,
  }, scene);
  rightLeg.position = new Vector3(0.15, 0.35, 0);
  rightLeg.parent = root;
  rightLeg.material = legMat;

  // 手臂
  const armMat = new StandardMaterial(name + '_armMat', scene);
  armMat.diffuseColor = bodyMat.diffuseColor;

  const leftArm = MeshBuilder.CreateBox(name + '_leftArm', {
    width: 0.18,
    height: 0.6,
    depth: 0.18,
  }, scene);
  leftArm.position = new Vector3(-0.42, 1.05, 0);
  leftArm.parent = root;
  leftArm.material = armMat;

  const rightArm = MeshBuilder.CreateBox(name + '_rightArm', {
    width: 0.18,
    height: 0.6,
    depth: 0.18,
  }, scene);
  rightArm.position = new Vector3(0.42, 1.05, 0);
  rightArm.parent = root;
  rightArm.material = armMat;

  // 围裙（厨师）
  if (isChef) {
    const apron = MeshBuilder.CreateBox(name + '_apron', {
      width: 0.5,
      height: 0.5,
      depth: 0.02,
    }, scene);
    apron.position = new Vector3(0, 0.95, -0.19);
    apron.parent = root;
    const apronMat = new StandardMaterial(name + '_apronMat', scene);
    apronMat.diffuseColor = CHARACTER_COLORS.apron;
    apron.material = apronMat;
  }

  return root;
}

/** 简单的行走动画 */
export function animateWalk(mesh: Mesh, time: number): void {
  const speed = 8;
  const amplitude = 0.15;

  // 腿部摆动
  const leftLeg = mesh.getChildMeshes().find(m => m.name.includes('leftLeg'));
  const rightLeg = mesh.getChildMeshes().find(m => m.name.includes('rightLeg'));
  const leftArm = mesh.getChildMeshes().find(m => m.name.includes('leftArm'));
  const rightArm = mesh.getChildMeshes().find(m => m.name.includes('rightArm'));

  if (leftLeg) {
    leftLeg.rotation.x = Math.sin(time * speed) * amplitude;
  }
  if (rightLeg) {
    rightLeg.rotation.x = Math.sin(time * speed + Math.PI) * amplitude;
  }
  if (leftArm) {
    leftArm.rotation.x = Math.sin(time * speed + Math.PI) * amplitude * 0.8;
  }
  if (rightArm) {
    rightArm.rotation.x = Math.sin(time * speed) * amplitude * 0.8;
  }
}

/** 重置动画（站立） */
export function resetAnimation(mesh: Mesh): void {
  for (const child of mesh.getChildMeshes()) {
    child.rotation.x = 0;
    child.rotation.y = 0;
    child.rotation.z = 0;
  }
}
