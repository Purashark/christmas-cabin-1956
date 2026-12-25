import * as THREE from 'three';
import type { AssetLoader } from '../../core/AssetLoader';
import type { ProceduralTextureLibrary } from '../../materials/ProceduralTextures';
import type { ChristmasAudioEngine } from '../../audio/ChristmasAudio';
import type { InteractiveMeta } from '../../types';

export interface TreeBaseControllerOptions {
  treeGroup: THREE.Group;
  assetLoader: AssetLoader | null | undefined;
  textures: ProceduralTextureLibrary;
  audio: ChristmasAudioEngine;
  bindInteractive: (obj: THREE.Object3D, meta: InteractiveMeta) => void;
  spawnSparkleBurst: (worldPos: THREE.Vector3, count: number) => void;
  onToast: (msg: string) => void;
}

interface ChimneyPuff {
  sprite: THREE.Sprite;
  age: number;
  maxAge: number;
  driftX: number;
  driftZ: number;
}

/**
 * Round 11: 1956 树桩内圈丰盛混搭控制器
 * - 全部物体严格约束在红丝绒树裙内圈 (0.16m <= r <= 0.65m, h <= 0.32m)，
 *   与外围 r=0.84m 蒸汽小火车保持 >= 8cm 绝对零穿模净空。
 * - 包含 3 项原地轻互动：黄铜油灯开关暖光、陶瓷圣诞小屋暖窗呼吸+烟囱微烟、玻璃糖果罐清脆摇晃。
 * - 复用同一份 tree_base_props.glb Promise 供树下 4 个礼盒克隆各自 3D 盒内机关。
 */
export class TreeBaseController {
  readonly propsGroup = new THREE.Group();
  readonly templatePromise: Promise<THREE.Group | null>;
  readonly goldenSleighPromise: Promise<THREE.Group | null>;
  readonly clockworkDrummerPromise: Promise<THREE.Group | null>;
  private readonly cottagePromise: Promise<THREE.Group | null>;

  private lanternOn = true;
  private lanternLight: THREE.PointLight | null = null;
  private lanternGlow: THREE.Sprite | null = null;
  private lanternFlameMats: THREE.MeshStandardMaterial[] = [];

  private cottageBoost = false;
  private cottageWinMats: THREE.MeshStandardMaterial[] = [];
  private cottageChimneyLocal = new THREE.Vector3(0.455, 0.208, 0.255);
  private chimneyPuffs: ChimneyPuff[] = [];
  private chimneySpawnAccum = 0;

  private candyJarPivot: THREE.Group | null = null;
  private candyJarBaseY = 0.02;
  private candyJarShake = 0;

  private readonly glowTex: THREE.Texture;
  private disposed = false;

  constructor(private readonly opts: TreeBaseControllerOptions) {
    this.propsGroup.name = 'tree_base_rich_vintage_props';
    this.glowTex = opts.textures.getSoftGlowSprite();
    opts.treeGroup.add(this.propsGroup);

    this.templatePromise = opts.assetLoader
      ? opts.assetLoader.loadModel('/assets/models/tree_base_props.glb', {
          skipNormalize: true,
          castShadow: true,
          receiveShadow: true,
          envMapIntensity: 0.92,
        })
      : Promise.resolve(null);

    this.cottagePromise = opts.assetLoader
      ? opts.assetLoader.loadModel('/assets/models/ceramic_cottage.glb', {
          skipNormalize: true,
          castShadow: true,
          receiveShadow: true,
          envMapIntensity: 0.92,
        })
      : Promise.resolve(null);

    this.goldenSleighPromise = opts.assetLoader
      ? opts.assetLoader.loadModel('/assets/models/mech_golden_sleigh.glb', {
          skipNormalize: true,
          castShadow: true,
          receiveShadow: true,
          envMapIntensity: 0.96,
        })
      : Promise.resolve(null);

    this.clockworkDrummerPromise = opts.assetLoader
      ? opts.assetLoader.loadModel('/assets/models/mech_clockwork_drummer.glb', {
          skipNormalize: true,
          castShadow: true,
          receiveShadow: true,
          envMapIntensity: 0.94,
        })
      : Promise.resolve(null);

    void this.templatePromise.then((tpl) => {
      if (this.disposed || !tpl) return;
      this.mountInnerProps(tpl);
    });

    void this.cottagePromise.then((cottageTpl) => {
      if (this.disposed || !cottageTpl) return;
      this.mountCeramicCottage(cottageTpl);
    });
  }

  private cloneProp(template: THREE.Group, nodeName: string): THREE.Object3D | null {
    const src = template.getObjectByName(nodeName);
    if (!src) return null;
    const clone = src.clone(true);
    clone.position.set(0, 0, 0);
    clone.rotation.set(0, 0, 0);
    clone.scale.set(1, 1, 1);
    clone.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const m = child as THREE.Mesh;
        m.castShadow = true;
        m.receiveShadow = true;
        if (Array.isArray(m.material)) {
          m.material = m.material.map((mat) => mat.clone());
        } else if (m.material) {
          m.material = m.material.clone();
        }
      }
    });
    return clone;
  }

  private mountInnerProps(template: THREE.Group): void {
    // 1. 静态丰盛礼盒与复古点缀（环抱树桩，仅自然露出一小段树干，全部 r_max <= 0.62m）
    const staticSpecs: Array<{ node: string; pos: [number, number, number]; rotY: number; scale: number }> = [
      // 右侧酒红天鹅绒圆帽盒
      { node: 'Prop_Hatbox_Burgundy', pos: [0.35, 0.02, 0.03], rotY: -0.35, scale: 1.0 },
      // 右后高点双层叠放格纹礼盒
      { node: 'Prop_StackedBoxes_Plaid', pos: [0.27, 0.02, -0.30], rotY: 0.48, scale: 1.02 },
      // 正后紧贴树桩的奶油金长条盒
      { node: 'Prop_LongBox_CreamGold', pos: [-0.07, 0.02, -0.37], rotY: 0.16, scale: 1.0 },
      // 左后深酒红小方盒
      { node: 'Prop_SmallBox_Crimson', pos: [-0.36, 0.02, -0.15], rotY: -0.42, scale: 1.04 },
      // 左后偏后小号叠放盒（让背面视角同样丰盛）
      { node: 'Prop_StackedBoxes_Plaid', pos: [-0.27, 0.02, -0.33], rotY: -0.82, scale: 0.78 },
      // 树桩前偏左小号酒红盒（收窄裸露树桩缝隙）
      { node: 'Prop_SmallBox_Crimson', pos: [-0.08, 0.02, 0.22], rotY: 0.55, scale: 0.76 },
      // 树桩右前侧红围巾复古毛绒泰迪熊
      { node: 'Prop_Teddy_Bear', pos: [0.19, 0.02, -0.05], rotY: -0.42, scale: 1.04 },
      // 前中与右前松果冬青果枝簇
      { node: 'Prop_Pinecone_Cluster', pos: [-0.12, 0.02, 0.44], rotY: 0.35, scale: 1.0 },
      { node: 'Prop_Pinecone_Cluster', pos: [0.29, 0.02, 0.45], rotY: -0.78, scale: 0.92 },
    ];

    for (const sp of staticSpecs) {
      const obj = this.cloneProp(template, sp.node);
      if (!obj) continue;
      obj.position.set(...sp.pos);
      obj.rotation.y = sp.rotY;
      obj.scale.setScalar(sp.scale);
      this.propsGroup.add(obj);
    }

    // 2. 原地轻互动 ①：暖光黄铜迷你手提油灯（紧靠树桩正前方，r_max = 0.24m）
    const lanternObj = this.cloneProp(template, 'Prop_Brass_Lantern');
    if (lanternObj) {
      const pivot = new THREE.Group();
      pivot.position.set(0.05, 0.02, 0.18);
      pivot.rotation.y = 0.22;
      pivot.add(lanternObj);

      const flameNode = lanternObj.getObjectByName('Lantern_Flame');
      if (flameNode) {
        flameNode.traverse((c) => {
          if ((c as THREE.Mesh).isMesh) {
            const mat = (c as THREE.Mesh).material as THREE.MeshStandardMaterial;
            if (mat && 'emissiveIntensity' in mat) {
              this.lanternFlameMats.push(mat);
            }
          }
        });
      }

      this.lanternLight = new THREE.PointLight('#ffbd62', 0.46, 1.35, 2.0);
      this.lanternLight.position.set(0, 0.11, 0);
      pivot.add(this.lanternLight);

      this.lanternGlow = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: this.glowTex,
          color: '#ffd27d',
          transparent: true,
          opacity: 0.56,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      this.lanternGlow.position.set(0, 0.095, 0);
      this.lanternGlow.scale.set(0.18, 0.18, 1);
      pivot.add(this.lanternGlow);

      const hit = new THREE.Mesh(
        new THREE.CylinderGeometry(0.075, 0.075, 0.23, 10),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hit.position.y = 0.115;
      pivot.add(hit);
      this.propsGroup.add(pivot);

      this.opts.bindInteractive(hit, {
        id: 'tree-base-brass-lantern',
        label: '1956 复古黄铜迷你油灯',
        hint: '点击开关暖琥珀色灯芯',
        onClick: (hitPt) => {
          this.lanternOn = !this.lanternOn;
          this.opts.audio.playLanternClick(this.lanternOn);
          if (this.lanternOn) {
            this.opts.spawnSparkleBurst(hitPt, 12);
          }
          this.opts.onToast(
            this.lanternOn
              ? '点亮了树下复古黄铜油灯，柔和暖光洒满红丝绒树裙。'
              : '轻轻熄灭了树下黄铜油灯，只留树梢暖灯静静闪烁。'
          );
        },
      });
    }

    // 3. 原地轻互动 ③：玻璃薄荷糖果罐（右侧圆帽盒与小屋之间，r_max = 0.54m）
    const jarObj = this.cloneProp(template, 'Prop_Candy_Jar');
    if (jarObj) {
      const pivot = new THREE.Group();
      pivot.position.set(0.47, 0.02, -0.10);
      pivot.rotation.y = -0.25;
      pivot.add(jarObj);
      this.candyJarPivot = pivot;
      this.candyJarBaseY = 0.02;

      const hit = new THREE.Mesh(
        new THREE.CylinderGeometry(0.068, 0.068, 0.19, 10),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hit.position.y = 0.095;
      pivot.add(hit);
      this.propsGroup.add(pivot);

      this.opts.bindInteractive(hit, {
        id: 'tree-base-candy-jar',
        label: '1956 玻璃薄荷糖果罐',
        hint: '点击摇晃糖果罐，听清脆叮当响',
        onClick: (hitPt) => {
          this.candyJarShake = 1.0;
          this.opts.audio.playCandyJarClink();
          this.opts.spawnSparkleBurst(hitPt, 10);
          this.opts.onToast('叮当！玻璃罐里的红白薄荷糖果欢快地碰撞作响。');
        },
      });
    }
  }

  /**
   * 独立精模挂载：微缩暖灯陶瓷圣诞小屋（public/assets/models/ceramic_cottage.glb）
   * - 严控位于树裙内圈右前黄金视位 (r_center = 0.489m, r_max = 0.581m <= 0.65m)，距 r=0.84m 小火车净空充裕
   * - 读取 Chimney_Tip 锚点精确对齐烟囱微烟坐标，并校准暖窗 Bloom 呼吸曲线
   */
  private mountCeramicCottage(cottageTpl: THREE.Group): void {
    const cottageObj = this.cloneProp(cottageTpl, 'Prop_Ceramic_Cottage') ?? cottageTpl.clone(true);
    const pivot = new THREE.Group();
    pivot.position.set(0.42, 0.02, 0.25);
    pivot.rotation.y = -0.58;
    pivot.add(cottageObj);

    const winNode = cottageObj.getObjectByName('Cottage_Windows');
    if (winNode) {
      winNode.traverse((c) => {
        if ((c as THREE.Mesh).isMesh) {
          const mat = (c as THREE.Mesh).material as THREE.MeshStandardMaterial;
          if (mat && 'emissiveIntensity' in mat) {
            mat.emissive.set('#ff9e36');
            mat.emissiveIntensity = 0.82;
            this.cottageWinMats.push(mat);
          }
        }
      });
    }

    // 根据 Chimney_Tip 空节点动态换算烟囱口在 propsGroup 局部坐标系下的精确位置
    const chimneyTip = cottageObj.getObjectByName('Chimney_Tip');
    if (chimneyTip) {
      pivot.updateMatrixWorld(true);
      const localTip = chimneyTip.position.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), pivot.rotation.y);
      this.cottageChimneyLocal.copy(pivot.position).add(localTip);
    } else {
      this.cottageChimneyLocal.set(0.455, 0.208, 0.255);
    }

    const hit = new THREE.Mesh(
      new THREE.BoxGeometry(0.20, 0.20, 0.19),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hit.position.y = 0.098;
    pivot.add(hit);
    this.propsGroup.add(pivot);

    this.opts.bindInteractive(hit, {
      id: 'tree-base-ceramic-cottage',
      label: '微缩暖灯陶瓷圣诞小屋',
      hint: '点击点旺暖窗灯火与迷你烟囱微烟',
      onClick: (hitPt) => {
        this.cottageBoost = !this.cottageBoost;
        this.opts.audio.playLanternClick(this.cottageBoost);
        if (this.cottageBoost) {
          this.opts.spawnSparkleBurst(hitPt, 14);
          this.spawnChimneyPuff();
        }
        this.opts.onToast(
          this.cottageBoost
            ? '微缩陶瓷小屋暖窗璀璨亮起，小烟囱飘出袅袅平安夜微烟！'
            : '微缩陶瓷小屋恢复温柔静谧的守夜暖光。'
        );
      },
    });
  }

  private spawnChimneyPuff(): void {
    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.glowTex,
        color: '#ffe8bd',
        transparent: true,
        opacity: 0.42,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    sprite.position.copy(this.cottageChimneyLocal);
    sprite.scale.setScalar(0.036);
    this.propsGroup.add(sprite);
    this.chimneyPuffs.push({
      sprite,
      age: 0,
      maxAge: 1.9 + Math.random() * 0.6,
      driftX: (Math.random() - 0.5) * 0.022,
      driftZ: (Math.random() - 0.5) * 0.022,
    });
  }

  update(dt: number, elapsed: number): void {
    // 1. 黄铜油灯柔和暖焰呼吸
    const flicker = 0.90 + 0.10 * Math.sin(elapsed * 6.2) * Math.cos(elapsed * 2.7);
    if (this.lanternLight) {
      const targetIntensity = this.lanternOn ? 0.46 * flicker : 0;
      this.lanternLight.intensity = THREE.MathUtils.lerp(this.lanternLight.intensity, targetIntensity, Math.min(1, dt * 8));
    }
    if (this.lanternGlow) {
      const mat = this.lanternGlow.material as THREE.SpriteMaterial;
      const targetOp = this.lanternOn ? 0.54 * flicker : 0;
      mat.opacity = THREE.MathUtils.lerp(mat.opacity, targetOp, Math.min(1, dt * 8));
    }
    for (const m of this.lanternFlameMats) {
      const targetEm = this.lanternOn ? 3.8 * flicker : 0.0;
      m.emissiveIntensity = THREE.MathUtils.lerp(m.emissiveIntensity, targetEm, Math.min(1, dt * 8));
    }

    // 2. 微缩陶瓷小屋暖窗呼吸 + 烟囱微烟（校准对齐客厅 UnrealBloomPass 阈值 1.08：默认温润不糊光，点旺璀璨保留窗棂剪影）
    const winPulse = this.cottageBoost
      ? 1.32 + 0.20 * Math.sin(elapsed * 3.2)
      : 0.82 + 0.10 * Math.sin(elapsed * 1.4);
    for (const m of this.cottageWinMats) {
      m.emissiveIntensity = THREE.MathUtils.lerp(m.emissiveIntensity, winPulse, Math.min(1, dt * 6));
    }
    if (this.cottageBoost) {
      this.chimneySpawnAccum += dt;
      if (this.chimneySpawnAccum >= 0.42 && this.chimneyPuffs.length < 7) {
        this.chimneySpawnAccum = 0;
        this.spawnChimneyPuff();
      }
    }
    for (let i = this.chimneyPuffs.length - 1; i >= 0; i--) {
      const p = this.chimneyPuffs[i];
      p.age += dt;
      const t = p.age / p.maxAge;
      if (t >= 1) {
        this.propsGroup.remove(p.sprite);
        (p.sprite.material as THREE.SpriteMaterial).dispose();
        this.chimneyPuffs.splice(i, 1);
        continue;
      }
      p.sprite.position.y += dt * 0.085;
      p.sprite.position.x += dt * p.driftX;
      p.sprite.position.z += dt * p.driftZ;
      const s = 0.032 + t * 0.068;
      p.sprite.scale.set(s, s, 1);
      (p.sprite.material as THREE.SpriteMaterial).opacity = Math.sin(t * Math.PI) * 0.36;
    }

    // 3. 玻璃糖果罐原地弹性摇晃（严格原地微动，不越界）
    if (this.candyJarPivot && this.candyJarShake > 0.002) {
      this.candyJarShake = Math.max(0, this.candyJarShake - dt * 1.35);
      const env = this.candyJarShake * this.candyJarShake;
      this.candyJarPivot.rotation.z = Math.sin(elapsed * 26) * 0.14 * env;
      this.candyJarPivot.position.y = this.candyJarBaseY + Math.abs(Math.sin(elapsed * 18)) * 0.014 * env;
    } else if (this.candyJarPivot) {
      this.candyJarPivot.rotation.z = 0;
      this.candyJarPivot.position.y = this.candyJarBaseY;
    }
  }

  dispose(): void {
    this.disposed = true;
    for (const p of this.chimneyPuffs) {
      this.propsGroup.remove(p.sprite);
      (p.sprite.material as THREE.SpriteMaterial).dispose();
    }
    this.chimneyPuffs = [];
    this.cottageWinMats = [];
    this.propsGroup.removeFromParent();
  }
}
