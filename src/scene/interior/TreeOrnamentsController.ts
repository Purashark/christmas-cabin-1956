import * as THREE from 'three';
import type { InteractiveMeta } from '../../types';
import type { ProceduralTextureLibrary } from '../../materials/ProceduralTextures';
import type { ChristmasAudioEngine } from '../../audio/ChristmasAudio';
import { findNamedNode, type AssetLoader } from '../../core/AssetLoader';

export interface TreeOrnamentsDeps {
  treeGroup: THREE.Group;
  assetLoader?: AssetLoader;
  textures: ProceduralTextureLibrary;
  audio: ChristmasAudioEngine;
  bindInteractive: (obj: THREE.Object3D, meta: InteractiveMeta) => void;
  spawnSparkleBurst: (origin: THREE.Vector3, count: number) => void;
  onToast: (message: string) => void;
}

interface EnamelBoxOrnament {
  kind: 'enamelBox';
  pivot: THREE.Group;
  lid: THREE.Object3D | null;
  surprise: THREE.Object3D | null;
  innerGlow: THREE.Sprite;
  targetOpen: boolean;
  openProgress: number;
  popTimer: number;
  swingEnergy: number;
  phase: number;
}

interface SnowBaubleOrnament {
  kind: 'snowBauble';
  pivot: THREE.Group;
  snowGeo: THREE.BufferGeometry;
  snowVel: Float32Array;
  windowMats: THREE.MeshStandardMaterial[];
  warmGlow: THREE.Sprite;
  shakeEnergy: number;
  stormEnergy: number;
  phase: number;
}

interface NutcrackerOrnament {
  kind: 'nutcracker';
  pivot: THREE.Group;
  bodyRoot: THREE.Object3D | null;
  jaw: THREE.Object3D | null;
  armL: THREE.Object3D | null;
  armR: THREE.Object3D | null;
  showTimer: number;
  lastBeatIndex: number;
  phase: number;
}

interface BrassBellOrnament {
  kind: 'brassBell';
  pivot: THREE.Group;
  clapperL: THREE.Object3D | null;
  clapperR: THREE.Object3D | null;
  clapperLBaseZ: number;
  clapperRBaseZ: number;
  waveRings: Array<{ mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; age: number }>;
  ringEnergy: number;
  phase: number;
}

type AnimatedOrnament =
  | EnamelBoxOrnament
  | SnowBaubleOrnament
  | NutcrackerOrnament
  | BrassBellOrnament;

const ENAMEL_MESSAGES = [
  '🎁 叮咚！复古酒红珐琅盲盒弹开，1956 鎏金发条小熊向你挥手祝平安夜快乐！',
  '🎁 咔哒！墨绿宝石珐琅盒开启，藏在松枝间的发条金熊送上「冬日诸事顺遂」签语！',
];

/**
 * Create a glossy procedural pair of 3D red-and-white spiral candy canes for stocking pop-out surprises.
 */
export function createStockingCandyCanePair(): THREE.Group {
  const pair = new THREE.Group();
  pair.name = 'stocking_candy_cane_pair';

  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#faf4ea';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = '#b81822';
  for (let i = -128; i < 256; i += 32) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 15, 0);
    ctx.lineTo(i + 143, 128);
    ctx.lineTo(i + 128, 128);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1.5, 4.5);
  tex.colorSpace = THREE.SRGBColorSpace;

  const caneMat = new THREE.MeshStandardMaterial({
    map: tex,
    roughness: 0.22,
    metalness: 0.04,
  });

  const makeCane = (mirror: number): THREE.Mesh => {
    const pts = [
      new THREE.Vector3(0, 0.0, 0),
      new THREE.Vector3(0, 0.068, 0),
      new THREE.Vector3(0, 0.116, 0),
      new THREE.Vector3(0.008 * mirror, 0.136, 0),
      new THREE.Vector3(0.025 * mirror, 0.142, 0),
      new THREE.Vector3(0.040 * mirror, 0.133, 0),
      new THREE.Vector3(0.043 * mirror, 0.114, 0),
    ];
    const curve = new THREE.CatmullRomCurve3(pts);
    const geo = new THREE.TubeGeometry(curve, 24, 0.0072, 10, false);
    const mesh = new THREE.Mesh(geo, caneMat);
    mesh.castShadow = true;
    return mesh;
  };

  const caneL = makeCane(-1);
  caneL.position.set(-0.016, 0, 0.005);
  caneL.rotation.set(0.08, 0.25, 0.26);

  const caneR = makeCane(1);
  caneR.position.set(0.016, 0, -0.005);
  caneR.rotation.set(-0.08, -0.22, -0.24);

  pair.add(caneL, caneR);
  return pair;
}

/**
 * Round 5 controller: mounts 6 high-detail 1956 interactive ornaments onto the conical pine canopy
 * (2 hinged enamel mystery boxes, 2 crystal snow-globe baubles, 1 articulated drumming nutcracker,
 * 1 twin holly brass bell) with distinct physical animations, particles, and sounds.
 */
export class TreeOrnamentsController {
  private ornaments: AnimatedOrnament[] = [];
  private deps: TreeOrnamentsDeps;
  private tmpWorld = new THREE.Vector3();
  private disposed = false;

  constructor(deps: TreeOrnamentsDeps) {
    this.deps = deps;
    this.mountAllOrnaments();
  }

  private createBranchHook(): THREE.Mesh {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.0, 0.0),
      new THREE.Vector3(0, 0.014, -0.012),
      new THREE.Vector3(0, 0.008, -0.036),
      new THREE.Vector3(0, -0.006, -0.048),
    ]);
    const geo = new THREE.TubeGeometry(curve, 12, 0.0018, 6, false);
    const mat = new THREE.MeshStandardMaterial({
      color: '#cfa04c',
      metalness: 0.88,
      roughness: 0.28,
    });
    return new THREE.Mesh(geo, mat);
  }

  private mountAllOrnaments(): void {
    const { treeGroup, assetLoader, textures, audio, bindInteractive, spawnSparkleBurst, onToast } = this.deps;

    // Exact BVH-aligned outer-canopy anchor points in front & right-front viewing arc (-35°..+75° from +Z)
    // Carefully spaced (>0.32m) from the 2 tree stockings at (-0.27,1.44,0.42) and (0.23,1.66,0.39)
    const enamelSpecs: Array<{ pos: [number, number, number]; scale: number; variant: 'crimson' | 'emerald'; msgIdx: number }> = [
      { pos: [0.11, 1.12, 0.60], scale: 1.18, variant: 'crimson', msgIdx: 0 },
      { pos: [0.34, 1.88, 0.18], scale: 1.16, variant: 'emerald', msgIdx: 1 },
    ];

    const baubleSpecs: Array<{ pos: [number, number, number]; scale: number; label: string; toast: string }> = [
      {
        pos: [-0.10, 1.98, 0.35],
        scale: 1.24,
        label: '微缩红屋雪花球挂坠',
        toast: '❄️ 轻晃晶莹玻璃球，球内暴雪旋舞，微缩红屋暖窗在松枝间亮起！',
      },
      {
        pos: [0.46, 1.28, 0.32],
        scale: 1.22,
        label: '冬夜松林雪花球挂坠',
        toast: '❄️ 指尖轻触玻璃雪球，56 粒微雪在琉璃罩里卷起梦幻旋涡！',
      },
    ];

    const nutcrackerPos: [number, number, number] = [0.46, 1.54, 0.13];
    const bellPos: [number, number, number] = [0.10, 2.36, 0.23];

    const loadPromise = assetLoader
      ? assetLoader.loadModel('/assets/models/tree_ornaments_r5.glb', {
          skipNormalize: true,
          castShadow: true,
          receiveShadow: false,
          envMapIntensity: 1.08,
        })
      : Promise.resolve(null);

    const makeAnchor = (pos: [number, number, number], scale: number, name: string): THREE.Group => {
      const anchor = new THREE.Group();
      anchor.name = name;
      anchor.position.set(pos[0], pos[1], pos[2]);
      // Face smoothly outward from the tree axis (+Z outward)
      anchor.rotation.y = Math.atan2(pos[0], pos[2]);
      anchor.add(this.createBranchHook());

      const pivot = new THREE.Group();
      pivot.scale.setScalar(scale);
      anchor.add(pivot);
      treeGroup.add(anchor);
      return pivot;
    };

    // === 1. Two Hinged Vintage Enamel Mystery Box Ornaments ===
    enamelSpecs.forEach((sp, idx) => {
      const pivot = makeAnchor(sp.pos, sp.scale, `tree_ornament_enamel_${idx}`);

      const innerGlow = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: textures.getSoftGlowSprite(),
          color: '#ffe08a',
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      innerGlow.position.set(0, -0.056, 0.008);
      innerGlow.scale.set(0.18, 0.18, 1);
      pivot.add(innerGlow);

      const hit = new THREE.Mesh(
        new THREE.BoxGeometry(0.145, 0.19, 0.145),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hit.position.set(0, -0.085, 0);
      pivot.add(hit);

      const state: EnamelBoxOrnament = {
        kind: 'enamelBox',
        pivot,
        lid: null,
        surprise: null,
        innerGlow,
        targetOpen: false,
        openProgress: 0,
        popTimer: 0,
        swingEnergy: 0,
        phase: 0.7 + idx * 2.1,
      };
      this.ornaments.push(state);

      void loadPromise.then((pack) => {
        if (this.disposed || !pack) return;
        const src = findNamedNode(pack, ['Ornament_EnamelBox']);
        if (!src) return;
        const inst = src.clone(true);
        inst.position.set(0, 0, 0);

        // Clone enamel paint material for emerald variant without affecting crimson twin
        if (sp.variant === 'emerald') {
          inst.traverse((obj) => {
            if ((obj as THREE.Mesh).isMesh) {
              const mesh = obj as THREE.Mesh;
              const swapMat = (m: THREE.Material) => {
                if (m instanceof THREE.MeshStandardMaterial && m.name.includes('EnamelPaint')) {
                  const cloned = m.clone();
                  cloned.color.set('#0e492c');
                  return cloned;
                }
                return m;
              };
              mesh.material = Array.isArray(mesh.material)
                ? mesh.material.map(swapMat)
                : swapMat(mesh.material);
            }
          });
        }

        const lid = findNamedNode(inst, ['Ornament_EnamelBox_Lid']);
        const surprise = findNamedNode(inst, ['Ornament_EnamelBox_Surprise']);
        if (surprise) {
          surprise.visible = false;
          surprise.scale.setScalar(0.001);
        }
        state.lid = lid;
        state.surprise = surprise;
        pivot.add(inst);
      });

      bindInteractive(hit, {
        id: `int-tree-enamel-${idx}`,
        label: sp.variant === 'crimson' ? '酒红鎏金珐琅盲盒挂件' : '墨绿宝石珐琅盲盒挂件',
        hint: '点击弹开珐琅小盒盖 · 唤醒发条金熊惊喜',
        onClick: (hitPt) => {
          state.targetOpen = !state.targetOpen;
          state.swingEnergy = 0.85;
          audio.playGiftPop();
          if (state.targetOpen) {
            audio.playSparkleChime();
            spawnSparkleBurst(hitPt, 20);
            onToast(ENAMEL_MESSAGES[sp.msgIdx]);
          } else {
            onToast('轻轻扣上复古珐琅小盒盖，发条金熊乖乖收好啦');
          }
        },
      });
    });

    // === 2. Two Crystal Snow-Globe Bauble Ornaments ===
    baubleSpecs.forEach((sp, idx) => {
      const pivot = makeAnchor(sp.pos, sp.scale, `tree_ornament_bauble_${idx}`);

      // Interior swirling micro-snow points (56 particles strictly inscribed inside r=0.049m globe at y=-0.088)
      const count = 56;
      const positions = new Float32Array(count * 3);
      const snowVel = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const r = Math.pow(Math.random(), 0.5) * 0.042;
        const y = -0.118 + Math.random() * 0.068;
        positions[i * 3] = Math.cos(a) * r;
        positions[i * 3 + 1] = y;
        positions[i * 3 + 2] = Math.sin(a) * r;
        snowVel[i * 3] = (Math.random() - 0.5) * 0.06;
        snowVel[i * 3 + 1] = -(0.015 + Math.random() * 0.025);
        snowVel[i * 3 + 2] = (Math.random() - 0.5) * 0.06;
      }
      const snowGeo = new THREE.BufferGeometry();
      snowGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      const snowMat = new THREE.PointsMaterial({
        color: '#ffffff',
        size: 0.0085,
        map: textures.getSoftGlowSprite(),
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        sizeAttenuation: true,
      });
      const snowPts = new THREE.Points(snowGeo, snowMat);
      snowPts.renderOrder = 3;
      pivot.add(snowPts);

      const warmGlow = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: textures.getSoftGlowSprite(),
          color: '#ffcf72',
          transparent: true,
          opacity: 0.22,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      warmGlow.position.set(0, -0.098, 0.006);
      warmGlow.scale.set(0.115, 0.115, 1);
      pivot.add(warmGlow);

      const hit = new THREE.Mesh(
        new THREE.SphereGeometry(0.078, 12, 10),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hit.position.set(0, -0.088, 0);
      pivot.add(hit);

      const state: SnowBaubleOrnament = {
        kind: 'snowBauble',
        pivot,
        snowGeo,
        snowVel,
        windowMats: [],
        warmGlow,
        shakeEnergy: 0,
        stormEnergy: 0,
        phase: 1.4 + idx * 1.9,
      };
      this.ornaments.push(state);

      void loadPromise.then((pack) => {
        if (this.disposed || !pack) return;
        const src = findNamedNode(pack, ['Ornament_SnowBauble']);
        if (!src) return;
        const inst = src.clone(true);
        inst.position.set(0, 0, 0);

        inst.traverse((obj) => {
          if (!(obj as THREE.Mesh).isMesh) return;
          const mesh = obj as THREE.Mesh;
          if (mesh.name.includes('Ornament_SnowBauble_Glass')) {
            mesh.material = new THREE.MeshPhysicalMaterial({
              color: '#eaf5ff',
              roughness: 0.04,
              metalness: 0.02,
              transparent: true,
              opacity: 0.24,
              clearcoat: 1.0,
              clearcoatRoughness: 0.03,
              envMapIntensity: 1.85,
              depthWrite: false,
            });
            mesh.castShadow = false;
            mesh.renderOrder = 4;
            return;
          }
          const cloneWindowMat = (m: THREE.Material) => {
            if (m instanceof THREE.MeshStandardMaterial && m.name.includes('WarmWindow')) {
              const cloned = m.clone();
              cloned.emissive.set('#ffb844');
              cloned.emissiveIntensity = 1.45;
              state.windowMats.push(cloned);
              return cloned;
            }
            return m;
          };
          mesh.material = Array.isArray(mesh.material)
            ? mesh.material.map(cloneWindowMat)
            : cloneWindowMat(mesh.material);
        });

        pivot.add(inst);
      });

      bindInteractive(hit, {
        id: `int-tree-bauble-${idx}`,
        label: sp.label,
        hint: '摇晃玻璃挂球 · 唤起球内暴雪与小屋暖灯',
        onClick: (hitPt) => {
          state.shakeEnergy = 1.0;
          state.stormEnergy = 1.0;
          // Kick all interior snowflakes upward into a joyous swirl!
          const posAttr = state.snowGeo.attributes.position as THREE.BufferAttribute;
          for (let i = 0; i < posAttr.count; i++) {
            const ang = Math.random() * Math.PI * 2;
            const spd = 0.09 + Math.random() * 0.11;
            state.snowVel[i * 3] = Math.cos(ang) * spd;
            state.snowVel[i * 3 + 1] = 0.06 + Math.random() * 0.10;
            state.snowVel[i * 3 + 2] = Math.sin(ang) * spd;
          }
          audio.playSparkleChime();
          spawnSparkleBurst(hitPt, 16);
          onToast(sp.toast);
        },
      });
    });

    // === 3. Articulated Drumming Nutcracker Ornament ===
    {
      const pivot = makeAnchor(nutcrackerPos, 1.28, 'tree_ornament_nutcracker');
      const hit = new THREE.Mesh(
        new THREE.BoxGeometry(0.11, 0.22, 0.11),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hit.position.set(0, -0.098, 0);
      pivot.add(hit);

      const state: NutcrackerOrnament = {
        kind: 'nutcracker',
        pivot,
        bodyRoot: null,
        jaw: null,
        armL: null,
        armR: null,
        showTimer: 0,
        lastBeatIndex: -1,
        phase: 2.3,
      };
      this.ornaments.push(state);

      void loadPromise.then((pack) => {
        if (this.disposed || !pack) return;
        const src = findNamedNode(pack, ['Ornament_Nutcracker']);
        if (!src) return;
        const inst = src.clone(true);
        inst.position.set(0, 0, 0);
        state.bodyRoot = inst;
        state.jaw = findNamedNode(inst, ['Ornament_Nutcracker_Jaw']);
        state.armL = findNamedNode(inst, ['Ornament_Nutcracker_ArmL']);
        state.armR = findNamedNode(inst, ['Ornament_Nutcracker_ArmR']);
        pivot.add(inst);
      });

      bindInteractive(hit, {
        id: 'int-tree-nutcracker',
        label: '胡桃夹子小鼓手挂偶',
        hint: '点击拉绳 · 看小小胡桃夹子敲响军鼓并敬礼',
        onClick: (hitPt) => {
          state.showTimer = 2.75;
          state.lastBeatIndex = -1;
          audio.playSwitchClick();
          spawnSparkleBurst(hitPt, 18);
          onToast('🥁 哒哒哒！树枝上的胡桃夹子小鼓手敲响圣诞军鼓，帅气敬礼！');
        },
      });
    }

    // === 4. Twin Holly Brass Bell Ornament with 3D Sonic Gold Ripples ===
    {
      const pivot = makeAnchor(bellPos, 1.22, 'tree_ornament_bell');
      const hit = new THREE.Mesh(
        new THREE.BoxGeometry(0.15, 0.18, 0.12),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hit.position.set(0, -0.082, 0);
      pivot.add(hit);

      const waveRings: Array<{ mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; age: number }> = [];
      for (let i = 0; i < 3; i++) {
        const ringMat = new THREE.MeshBasicMaterial({
          color: '#ffd982',
          transparent: true,
          opacity: 0,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const ringMesh = new THREE.Mesh(new THREE.RingGeometry(0.028, 0.036, 32), ringMat);
        ringMesh.position.set(0, -0.105, 0.015);
        ringMesh.rotation.x = Math.PI * 0.16;
        ringMesh.visible = false;
        pivot.add(ringMesh);
        waveRings.push({ mesh: ringMesh, mat: ringMat, age: -1 });
      }

      const state: BrassBellOrnament = {
        kind: 'brassBell',
        pivot,
        clapperL: null,
        clapperR: null,
        clapperLBaseZ: 0.28,
        clapperRBaseZ: -0.31,
        waveRings,
        ringEnergy: 0,
        phase: 3.6,
      };
      this.ornaments.push(state);

      void loadPromise.then((pack) => {
        if (this.disposed || !pack) return;
        const src = findNamedNode(pack, ['Ornament_BrassBell']);
        if (!src) return;
        const inst = src.clone(true);
        inst.position.set(0, 0, 0);
        const cl = findNamedNode(inst, ['Ornament_BrassBell_ClapperL']);
        const cr = findNamedNode(inst, ['Ornament_BrassBell_ClapperR']);
        state.clapperL = cl;
        state.clapperR = cr;
        if (cl) state.clapperLBaseZ = cl.rotation.z;
        if (cr) state.clapperRBaseZ = cr.rotation.z;
        pivot.add(inst);
      });

      bindInteractive(hit, {
        id: 'int-tree-bell',
        label: '复古冬青双响铜铃铛',
        hint: '轻拨双响古铜铃 · 摇出清脆铃音与金色声波涟漪',
        onClick: (hitPt) => {
          state.ringEnergy = 1.0;
          state.waveRings.forEach((r, idx) => {
            r.age = -idx * 0.26;
          });
          audio.playSantaSleighBells();
          audio.playSparkleChime();
          spawnSparkleBurst(hitPt, 22);
          onToast('🔔 叮铃铃——松枝间的双响古铜铃清脆齐鸣，暖金音波荡满圣诞树！');
        },
      });
    }
  }

  update(dt: number, elapsed: number): void {
    const safeDt = Math.min(dt, 0.05);

    for (const o of this.ornaments) {
      if (o.kind === 'enamelBox') {
        const rate = o.targetOpen ? safeDt / 0.56 : -safeDt / 0.42;
        o.openProgress = THREE.MathUtils.clamp(o.openProgress + rate, 0, 1);

        // Gentle hanging sway + playful click kick
        if (o.swingEnergy > 0.004) {
          o.swingEnergy = Math.max(0, o.swingEnergy - safeDt * 0.65);
          o.pivot.rotation.z = Math.sin(elapsed * 11.5 + o.phase) * 0.22 * o.swingEnergy;
          o.pivot.rotation.x = Math.cos(elapsed * 9.0 + o.phase) * 0.09 * o.swingEnergy;
        } else {
          o.pivot.rotation.z = Math.sin(elapsed * 1.1 + o.phase) * 0.018;
          o.pivot.rotation.x = Math.cos(elapsed * 0.9 + o.phase) * 0.008;
        }

        // Hinged enamel lid physical flip (-95 deg around back hinge X) with EaseOutBack settle
        if (o.lid) {
          const t = o.openProgress;
          const c1 = 1.45;
          const c3 = c1 + 1;
          const back = 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
          o.lid.rotation.x = -1.66 * THREE.MathUtils.clamp(back, 0, 1.06);
        }

        // Warm golden inner glow
        const glowFade = THREE.MathUtils.smoothstep(o.openProgress, 0.22, 0.78);
        (o.innerGlow.material as THREE.SpriteMaterial).opacity =
          glowFade * (0.68 + 0.14 * Math.sin(elapsed * 4.0 + o.phase));

        // Hidden golden clockwork teddy pops out cleanly once lid clears (openProgress >= 0.26)
        if (o.surprise) {
          if (o.targetOpen && o.openProgress >= 0.26) {
            o.popTimer = Math.min(1, o.popTimer + safeDt / 0.62);
            const t = o.popTimer;
            const elastic =
              t === 0 || t === 1
                ? t
                : Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1;
            o.surprise.visible = true;
            const bob = o.popTimer > 0.6 ? Math.sin(elapsed * 3.4 + o.phase) * 0.0045 : 0;
            o.surprise.position.y = THREE.MathUtils.lerp(-0.095, -0.036, elastic) + bob;
            o.surprise.scale.setScalar(Math.max(0.001, elastic * 1.12));
            o.surprise.rotation.y += safeDt * 1.85;
          } else if (!o.targetOpen) {
            o.popTimer = Math.max(0, o.popTimer - safeDt * 3.8);
            const tuck = THREE.MathUtils.smoothstep(o.openProgress, 0.15, 0.72);
            o.surprise.position.y = THREE.MathUtils.lerp(-0.095, -0.036, tuck);
            o.surprise.scale.setScalar(Math.max(0.001, tuck * 1.12));
            if (tuck < 0.02) o.surprise.visible = false;
          }
        }
      } else if (o.kind === 'snowBauble') {
        // 3D damped hanging swing when shaken
        if (o.shakeEnergy > 0.004) {
          o.shakeEnergy = Math.max(0, o.shakeEnergy - safeDt * 0.45);
          o.pivot.rotation.z = Math.sin(elapsed * 13.0 + o.phase) * 0.34 * o.shakeEnergy;
          o.pivot.rotation.x = Math.cos(elapsed * 10.5 + o.phase) * 0.16 * o.shakeEnergy;
        } else {
          o.pivot.rotation.z = Math.sin(elapsed * 1.05 + o.phase) * 0.016;
          o.pivot.rotation.x = 0;
        }

        // Decay interior storm over ~4.8 seconds
        o.stormEnergy = Math.max(0, o.stormEnergy - safeDt * 0.21);

        // Animate warm miniature cabin window glow
        const winTarget = 1.45 + o.stormEnergy * 2.85 + Math.sin(elapsed * 3.2 + o.phase) * 0.18;
        for (const wm of o.windowMats) {
          wm.emissiveIntensity = winTarget;
        }
        (o.warmGlow.material as THREE.SpriteMaterial).opacity =
          0.20 + o.stormEnergy * 0.48 + Math.sin(elapsed * 3.2 + o.phase) * 0.04;

        // Update 56 swirling interior snowflakes strictly inside r=0.049m glass sphere centered at (0, -0.088, 0)
        const posAttr = o.snowGeo.attributes.position as THREE.BufferAttribute;
        const swirlSpeed = 0.65 + o.stormEnergy * 5.2;
        const cosA = Math.cos(swirlSpeed * safeDt);
        const sinA = Math.sin(swirlSpeed * safeDt);
        for (let i = 0; i < posAttr.count; i++) {
          let x = posAttr.getX(i);
          let y = posAttr.getY(i);
          let z = posAttr.getZ(i);

          // Rotate horizontally around center
          const rx = x * cosA - z * sinA;
          const rz = x * sinA + z * cosA;
          x = rx + o.snowVel[i * 3] * safeDt * o.stormEnergy;
          z = rz + o.snowVel[i * 3 + 2] * safeDt * o.stormEnergy;

          // Gravity + storm updraft turbulence
          const fall = 0.018 + (i % 4) * 0.005;
          o.snowVel[i * 3 + 1] = THREE.MathUtils.lerp(o.snowVel[i * 3 + 1], -fall, safeDt * 1.6);
          y += o.snowVel[i * 3 + 1] * safeDt + Math.sin(elapsed * 4.5 + i) * 0.006 * safeDt * o.stormEnergy;

          // Keep neatly inside glass dome & above snowy floor (-0.118)
          if (y < -0.118) {
            const ang = elapsed * 2.1 + i * 1.7;
            const rad = 0.006 + ((i * 19) % 10) * 0.0034;
            x = Math.cos(ang) * rad;
            z = Math.sin(ang) * rad;
            y = -0.044 - (i % 5) * 0.004;
          }
          const dy = y - -0.088;
          const distSq = x * x + dy * dy + z * z;
          const maxR = 0.049;
          if (distSq > maxR * maxR) {
            const scaleBack = maxR / Math.sqrt(distSq);
            x *= scaleBack;
            z *= scaleBack;
            y = -0.088 + dy * scaleBack;
          }
          posAttr.setXYZ(i, x, y, z);
        }
        posAttr.needsUpdate = true;
      } else if (o.kind === 'nutcracker') {
        if (o.showTimer > 0) {
          o.showTimer = Math.max(0, o.showTimer - safeDt);
          const progress = 2.75 - o.showTimer; // 0 -> 2.75s

          if (progress < 1.65) {
            // Stage 1: joyful marching hop + alternating drumstick beats + 4 jaw clacks!
            const beatPhase = progress * Math.PI * 6.0; // ~3 beats/sec
            const beatIdx = Math.floor(progress / 0.34);
            if (beatIdx !== o.lastBeatIndex && beatIdx < 5) {
              o.lastBeatIndex = beatIdx;
              this.deps.audio.playSwitchClick();
              o.pivot.getWorldPosition(this.tmpWorld);
              this.tmpWorld.y -= 0.14;
              this.deps.spawnSparkleBurst(this.tmpWorld, 5);
            }

            if (o.bodyRoot) {
              o.bodyRoot.position.y = Math.abs(Math.sin(beatPhase * 0.5)) * 0.011;
            }
            o.pivot.rotation.z = Math.sin(beatPhase * 0.5) * 0.095;
            if (o.armL) {
              o.armL.rotation.x = -0.10 - Math.max(0, Math.sin(beatPhase)) * 0.44;
            }
            if (o.armR) {
              o.armR.rotation.x = -0.10 - Math.max(0, -Math.sin(beatPhase)) * 0.44;
            }
            if (o.jaw) {
              o.jaw.rotation.x = Math.max(0, Math.sin(beatPhase * 0.75)) * 0.36;
            }
          } else {
            // Stage 2: crisp salute with right arm raised high!
            if (o.lastBeatIndex < 99) {
              o.lastBeatIndex = 99;
              this.deps.audio.playSantaSleighBells();
            }
            const saluteLocal = (progress - 1.65) / 1.1; // 0 -> 1
            const holdEnv =
              saluteLocal < 0.22
                ? saluteLocal / 0.22
                : saluteLocal > 0.75
                  ? (1 - saluteLocal) / 0.25
                  : 1.0;
            const smoothEnv = THREE.MathUtils.smoothstep(holdEnv, 0, 1);

            if (o.bodyRoot) o.bodyRoot.position.y = THREE.MathUtils.lerp(o.bodyRoot.position.y, 0, safeDt * 12);
            o.pivot.rotation.z = THREE.MathUtils.lerp(o.pivot.rotation.z, 0, safeDt * 10);
            if (o.armL) o.armL.rotation.x = THREE.MathUtils.lerp(o.armL.rotation.x, 0, safeDt * 10);
            if (o.armR) o.armR.rotation.x = -1.62 * smoothEnv;
            if (o.jaw) o.jaw.rotation.x = THREE.MathUtils.lerp(o.jaw.rotation.x, 0, safeDt * 14);
          }
        } else {
          if (o.bodyRoot) o.bodyRoot.position.y = 0;
          if (o.armL) o.armL.rotation.x = THREE.MathUtils.lerp(o.armL.rotation.x, 0, safeDt * 8);
          if (o.armR) o.armR.rotation.x = THREE.MathUtils.lerp(o.armR.rotation.x, 0, safeDt * 8);
          if (o.jaw) o.jaw.rotation.x = THREE.MathUtils.lerp(o.jaw.rotation.x, 0, safeDt * 10);
          o.pivot.rotation.z = Math.sin(elapsed * 1.15 + o.phase) * 0.015;
        }
      } else if (o.kind === 'brassBell') {
        if (o.ringEnergy > 0.004) {
          o.ringEnergy = Math.max(0, o.ringEnergy - safeDt * 0.34);
          const swing = Math.sin(elapsed * 16.5 + o.phase);
          o.pivot.rotation.z = swing * 0.34 * o.ringEnergy;
          o.pivot.rotation.x = Math.cos(elapsed * 12.0 + o.phase) * 0.11 * o.ringEnergy;

          // Lagging counter-phase clapper strikes inside both hollow bells!
          const clapperWave = Math.sin(elapsed * 16.5 + o.phase - 1.15);
          if (o.clapperL) {
            o.clapperL.rotation.z = o.clapperLBaseZ - clapperWave * 0.42 * o.ringEnergy;
          }
          if (o.clapperR) {
            o.clapperR.rotation.z = o.clapperRBaseZ + clapperWave * 0.46 * o.ringEnergy;
          }
        } else {
          o.pivot.rotation.z = Math.sin(elapsed * 1.3 + o.phase) * 0.020;
          o.pivot.rotation.x = 0;
          if (o.clapperL) o.clapperL.rotation.z = THREE.MathUtils.lerp(o.clapperL.rotation.z, o.clapperLBaseZ, safeDt * 8);
          if (o.clapperR) o.clapperR.rotation.z = THREE.MathUtils.lerp(o.clapperR.rotation.z, o.clapperRBaseZ, safeDt * 8);
        }

        // Expanding golden sonic ripple rings from beneath twin bells
        for (const ring of o.waveRings) {
          if (ring.age >= -0.8 && ring.age < 1.15) {
            ring.age += safeDt;
            if (ring.age >= 0) {
              const t = Math.min(1, ring.age / 1.12);
              ring.mesh.visible = true;
              const s = 0.6 + t * 3.8;
              ring.mesh.scale.set(s, s, 1);
              ring.mesh.position.y = -0.105 - t * 0.035;
              ring.mat.opacity = Math.sin(t * Math.PI) * (1 - t) * 0.78;
            } else {
              ring.mesh.visible = false;
            }
          } else {
            ring.mesh.visible = false;
            ring.mat.opacity = 0;
          }
        }
      }
    }
  }

  dispose(): void {
    this.disposed = true;
    for (const o of this.ornaments) {
      if (o.kind === 'brassBell') {
        for (const ring of o.waveRings) {
          ring.mesh.geometry.dispose();
          ring.mat.dispose();
        }
      } else if (o.kind === 'enamelBox') {
        (o.innerGlow.material as THREE.SpriteMaterial).dispose();
      }
    }
    this.ornaments = [];
  }
}
