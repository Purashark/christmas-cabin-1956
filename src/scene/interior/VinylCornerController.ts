import * as THREE from 'three';
import { findNamedNode, type AssetLoader } from '../../core/AssetLoader';

export interface VinylCornerHandles {
  group: THREE.Group;
  phonographHitMesh: THREE.Object3D;
  bankersLampHitMesh: THREE.Object3D;
  candelabraHitMesh: THREE.Object3D;
  doorsHitMesh: THREE.Object3D;
  drawerHitMesh: THREE.Object3D;
  setVinylPlaying: (playing: boolean) => void;
  toggleBankersLamp: () => boolean;
  toggleCandelabra: () => boolean;
  toggleDoors: () => boolean;
  toggleDrawer: () => boolean;
  setCandleModeVisual: (blend: number) => void;
  update: (dt: number, elapsed: number) => void;
  dispose: () => void;
}

/**
 * 1956 客厅右侧「黑胶角」高互动边柜区控制器
 * - 复古胡桃木边柜 + 银行家绿玻璃台灯 + 留声机与 12 寸黑胶唱片 + 松枝双头烛台
 * - 上方复古厚涂油画画廊框组 + 右侧第三盏黄铜双头壁灯
 */
export function buildVinylCorner(assetLoader?: AssetLoader): VinylCornerHandles {
  const group = new THREE.Group();
  group.name = 'interior_vinyl_corner';

  const disposableGeos: THREE.BufferGeometry[] = [];
  const disposableMats: THREE.Material[] = [];
  const disposableTex: THREE.Texture[] = [];

  // =========================================================================
  // 1. 边柜主挂载槽：右墙前段 (3.45, 0.0, 0.58)，rotY = -PI/2（正面朝向室内 -X）
  // =========================================================================
  const credenzaSlot = new THREE.Group();
  credenzaSlot.name = 'right_wall_vinyl_credenza';
  credenzaSlot.position.set(3.45, 0.0, 0.58);
  credenzaSlot.rotation.y = -Math.PI / 2;
  group.add(credenzaSlot);

  // 5 处精准点击热区（在 credenzaSlot 局部坐标系：X 沿墙、Y 向上、Z 朝室内）
  const invisibleMat = new THREE.MeshBasicMaterial({ visible: false });
  disposableMats.push(invisibleMat);

  const makeHitBox = (name: string, w: number, h: number, d: number, x: number, y: number, z: number) => {
    const geo = new THREE.BoxGeometry(w, h, d);
    disposableGeos.push(geo);
    const mesh = new THREE.Mesh(geo, invisibleMat);
    mesh.name = name;
    mesh.position.set(x, y, z);
    credenzaSlot.add(mesh);
    return mesh;
  };

  // 台面左侧：银行家绿灯 (local X = -0.46, Y = 1.06, Z = 0.04)
  const bankersLampHitMesh = makeHitBox('hit_bankers_lamp', 0.30, 0.44, 0.24, -0.46, 1.07, 0.04);
  // 台面正中：1956 复古留声机 (local X = +0.02, Y = 1.15, Z = 0.02)
  const phonographHitMesh = makeHitBox('hit_vinyl_phonograph', 0.46, 0.58, 0.44, 0.02, 1.14, 0.02);
  // 台面右侧：松枝双头烛台 (local X = +0.48, Y = 1.05, Z = 0.02)
  const candelabraHitMesh = makeHitBox('hit_credenza_candelabra', 0.28, 0.38, 0.22, 0.48, 1.05, 0.02);
  // 柜体左下：双开门 (local X = -0.33, Y = 0.52, Z = 0.20)
  const doorsHitMesh = makeHitBox('hit_credenza_doors', 0.62, 0.62, 0.26, -0.33, 0.52, 0.16);
  // 柜体右上：收藏品抽屉 (local X = +0.32, Y = 0.73, Z = 0.18)
  const drawerHitMesh = makeHitBox('hit_credenza_drawer', 0.63, 0.18, 0.28, 0.32, 0.73, 0.16);

  // =========================================================================
  // 2. 上方复古油画画廊框组 & 右墙第 3 盏黄铜双头壁灯
  // =========================================================================
  const gallerySlot = new THREE.Group();
  gallerySlot.name = 'right_wall_vinyl_gallery';
  gallerySlot.position.set(3.495, 2.18, 0.58);
  gallerySlot.rotation.y = -Math.PI / 2;
  group.add(gallerySlot);

  const frontSconceSlot = new THREE.Group();
  frontSconceSlot.name = 'right_wall_brass_sconce_vinyl';
  frontSconceSlot.position.set(3.495, 2.42, 1.48);
  frontSconceSlot.rotation.y = -Math.PI / 2;
  group.add(frontSconceSlot);

  // =========================================================================
  // 3. 局域低饱和复古暖光（均平滑响应炉火模式 candleBlend）
  // =========================================================================
  // 银行家绿灯暖金光池（柔和洒向台面留声机与黑胶封套，避免直射黄铜底座过曝）
  const bankersLampSpot = new THREE.SpotLight('#ffd88e', 1.32, 2.1, Math.PI / 2.5, 0.82, 2.0);
  bankersLampSpot.position.set(-0.46, 1.15, 0.08);
  bankersLampSpot.target.position.set(-0.22, 0.86, 0.14);
  credenzaSlot.add(bankersLampSpot, bankersLampSpot.target);

  // 松枝双头烛台柔和橘红烛光（收敛强度与洗墙半径，避免与墙面反光糊成一片）
  const credenzaCandleLight = new THREE.PointLight('#ffaa4c', 0.66, 1.65, 2.0);
  credenzaCandleLight.position.set(0.48, 1.23, 0.09);
  credenzaSlot.add(credenzaCandleLight);

  // 柜内暖光（仅在双开门敞开时温柔点亮收藏品；始终保持 visible=true 以锁定场景光源拓扑零重编）
  const cabinetInteriorLight = new THREE.PointLight('#ffca78', 0.0, 1.25, 2.0);
  cabinetInteriorLight.position.set(-0.33, 0.74, 0.02);
  credenzaSlot.add(cabinetInteriorLight);

  // 右墙第 3 盏壁灯洗亮光（与既有两盏壁灯统一色温与强度）
  const rightSconceVinylLight = new THREE.PointLight('#ffce82', 1.95, 4.3, 1.9);
  rightSconceVinylLight.position.set(3.22, 2.46, 1.48);
  group.add(rightSconceVinylLight);

  // =========================================================================
  // 4. 命名节点引用与交互状态
  // =========================================================================
  let doorLeftNode: THREE.Object3D | null = null;
  let doorRightNode: THREE.Object3D | null = null;
  let drawerNode: THREE.Object3D | null = null;
  let drawerBaseZ = 0;

  let lampShadeMat: THREE.MeshStandardMaterial | null = null;
  let lampOpalMat: THREE.MeshStandardMaterial | null = null;
  let lampBulbMat: THREE.MeshStandardMaterial | null = null;
  let lampChainNode: THREE.Object3D | null = null;
  let lampChainBaseY = 0;

  let vinylPlatterNode: THREE.Object3D | null = null;
  let tonearmNode: THREE.Object3D | null = null;
  let tonearmBaseRotY = 0;
  let tonearmBaseRotX = 0;

  const flameNodes: THREE.Object3D[] = [];
  const flameBaseScales: THREE.Vector3[] = [];
  const sconceShadeMats: THREE.MeshStandardMaterial[] = [];
  const sconceBulbMats: THREE.MeshStandardMaterial[] = [];

  // 交互状态
  let candleBlend = 0;
  let vinylPlaying = false;
  let vinylPlayProgress = 0; // 0 -> 1 唱臂渐移内圈
  let bankersLampOn = true;
  let chainPullAnim = 0;
  let candelabraLit = true;
  let candleSmokeTimer = 0;
  let doorsOpen = false;
  let doorsOpenAmt = 0;
  let drawerOpen = false;
  let drawerOpenAmt = 0;

  // 音符星尘粒子 & 吹熄轻烟粒子
  const createNoteTex = () => {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    g.addColorStop(0.0, 'rgba(255, 242, 200, 0.95)');
    g.addColorStop(0.4, 'rgba(255, 198, 108, 0.55)');
    g.addColorStop(1.0, 'rgba(255, 168, 62, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    ctx.fillStyle = 'rgba(255, 248, 220, 0.96)';
    ctx.beginPath();
    ctx.ellipse(27, 40, 7, 5, -0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(32, 16, 3.2, 24);
    ctx.beginPath();
    ctx.moveTo(33, 16);
    ctx.quadraticCurveTo(45, 20, 42, 29);
    ctx.quadraticCurveTo(38, 24, 33, 23);
    ctx.closePath();
    ctx.fill();
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    disposableTex.push(tex);
    return tex;
  };
  const createSmokeTex = () => {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    g.addColorStop(0.0, 'rgba(225, 230, 238, 0.65)');
    g.addColorStop(0.5, 'rgba(195, 205, 220, 0.25)');
    g.addColorStop(1.0, 'rgba(180, 190, 210, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    disposableTex.push(tex);
    return tex;
  };
  const noteTex = createNoteTex();
  const smokeTex = createSmokeTex();
  let noteSpawnAccum = 0;
  let smokeSpawnAccum = 0;
  const tmpParticleSpawnPos = new THREE.Vector3();
  interface PooledVinylParticle {
    active: boolean;
    sprite: THREE.Sprite;
    mat: THREE.SpriteMaterial;
    vel: THREE.Vector3;
    age: number;
    maxAge: number;
    phase: number;
  }
  const notePool: PooledVinylParticle[] = [];
  for (let i = 0; i < 12; i++) {
    const mat = new THREE.SpriteMaterial({
      map: noteTex,
      color: '#ffe29c',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    disposableMats.push(mat);
    const sp = new THREE.Sprite(mat);
    sp.visible = false;
    group.add(sp);
    notePool.push({ active: false, sprite: sp, mat, vel: new THREE.Vector3(), age: 0, maxAge: 1, phase: 0 });
  }
  let noteActiveCount = 0;

  const smokePool: PooledVinylParticle[] = [];
  for (let i = 0; i < 16; i++) {
    const mat = new THREE.SpriteMaterial({
      map: smokeTex,
      color: '#cfd8e8',
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    disposableMats.push(mat);
    const sp = new THREE.Sprite(mat);
    sp.visible = false;
    group.add(sp);
    smokePool.push({ active: false, sprite: sp, mat, vel: new THREE.Vector3(), age: 0, maxAge: 1, phase: 0 });
  }
  let smokeActiveCount = 0;

  const applyLampVisuals = () => {
    const dim = THREE.MathUtils.lerp(1.0, 0.42, candleBlend);
    const onMul = bankersLampOn ? 1.0 : 0.0;
    const spotInt = 1.32 * onMul * dim;
    bankersLampSpot.intensity = spotInt > 0.001 ? spotInt : 0;
    if (lampShadeMat) {
      lampShadeMat.emissive.setHex(0x0b351f);
      lampShadeMat.emissiveIntensity = bankersLampOn ? 0.24 * dim : 0.0;
    }
    if (lampOpalMat) {
      lampOpalMat.emissive.setHex(0xffe0a3);
      lampOpalMat.emissiveIntensity = bankersLampOn ? 0.42 * dim : 0.0;
    }
    if (lampBulbMat) {
      lampBulbMat.emissive.setHex(0xffd98c);
      lampBulbMat.emissiveIntensity = bankersLampOn ? 0.78 * dim : 0.0;
    }
  };

  // =========================================================================
  // 5. 异步挂载 3 个精模 GLB 并自动绑定全部交互节点
  // =========================================================================
  let disposed = false;
  if (assetLoader) {
    void assetLoader.mountModelSlot('vinyl_credenza_corner', credenzaSlot, null, {
      skipNormalize: true,
    }).then((glb) => {
      if (disposed || !glb) return;
      doorLeftNode = findNamedNode(glb, ['Credenza_Door_Left']);
      doorRightNode = findNamedNode(glb, ['Credenza_Door_Right']);
      drawerNode = findNamedNode(glb, ['Credenza_Drawer']);
      if (drawerNode) {
        drawerBaseZ = drawerNode.position.z;
      }

      const shade = findNamedNode(glb, ['Bankers_Lamp_Shade']);
      if (shade) {
        shade.traverse((ch) => {
          if ((ch as THREE.Mesh).isMesh) {
            const rawMat = (ch as THREE.Mesh).material;
            const mats = Array.isArray(rawMat) ? rawMat : [rawMat];
            for (const m of mats) {
              if (m && (m as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
                const stdMat = m as THREE.MeshStandardMaterial;
                if (stdMat.name.includes('GreenGlass')) lampShadeMat = stdMat;
                else if (stdMat.name.includes('WhiteOpal')) lampOpalMat = stdMat;
              }
            }
          }
        });
      }
      const bulb = findNamedNode(glb, ['Bankers_Lamp_Bulb']);
      if (bulb) {
        bulb.traverse((ch) => {
          if ((ch as THREE.Mesh).isMesh) {
            const m = (ch as THREE.Mesh).material as THREE.MeshStandardMaterial;
            if (m && m.isMeshStandardMaterial) lampBulbMat = m;
          }
        });
      }
      lampChainNode = findNamedNode(glb, ['Bankers_Lamp_Chain']);
      if (lampChainNode) {
        lampChainBaseY = lampChainNode.position.y;
      }

      vinylPlatterNode = findNamedNode(glb, ['Vinyl_Platter']);
      tonearmNode = findNamedNode(glb, ['Phonograph_Tonearm']);
      if (tonearmNode) {
        tonearmBaseRotY = tonearmNode.rotation.y;
        tonearmBaseRotX = tonearmNode.rotation.x;
      }

      for (const fname of ['Credenza_Flame_0', 'Credenza_Flame_1']) {
        const fn = findNamedNode(glb, [fname]);
        if (fn) {
          fn.traverse((ch) => {
            if ((ch as THREE.Mesh).isMesh) {
              const m = (ch as THREE.Mesh).material as THREE.MeshStandardMaterial;
              if (m && m.isMeshStandardMaterial && m.emissiveIntensity > 0.94) {
                m.emissiveIntensity = 0.94;
              }
            }
          });
          flameNodes.push(fn);
          flameBaseScales.push(fn.scale.clone());
        }
      }
      applyLampVisuals();
    });

    void assetLoader.mountModelSlot('right_wall_gallery', gallerySlot, null, {
      skipNormalize: true,
    });

    void assetLoader.mountModelSlot('brass_wall_sconce', frontSconceSlot, null, {
      skipNormalize: true,
    }).then((glb) => {
      if (disposed || !glb) return;
      const shade = findNamedNode(glb, ['Sconce_Shade']);
      if (shade) {
        shade.traverse((ch) => {
          if ((ch as THREE.Mesh).isMesh) {
            const m = (ch as THREE.Mesh).material as THREE.MeshStandardMaterial;
            if (m && m.isMeshStandardMaterial) {
              m.emissive.set('#f6bc70');
              m.emissiveIntensity = THREE.MathUtils.lerp(0.22, 0.10, candleBlend);
              sconceShadeMats.push(m);
            }
          }
        });
      }
      const bulb = findNamedNode(glb, ['Sconce_Bulb']);
      if (bulb) {
        bulb.traverse((ch) => {
          if ((ch as THREE.Mesh).isMesh) {
            const m = (ch as THREE.Mesh).material as THREE.MeshStandardMaterial;
            if (m && m.isMeshStandardMaterial) {
              m.emissive.set('#ffd996');
              m.emissiveIntensity = THREE.MathUtils.lerp(0.62, 0.28, candleBlend);
              sconceBulbMats.push(m);
            }
          }
        });
      }
    });
  }

  return {
    group,
    phonographHitMesh,
    bankersLampHitMesh,
    candelabraHitMesh,
    doorsHitMesh,
    drawerHitMesh,

    setVinylPlaying(playing: boolean) {
      vinylPlaying = playing;
      if (!playing) {
        vinylPlayProgress = 0;
      }
    },

    toggleBankersLamp(): boolean {
      bankersLampOn = !bankersLampOn;
      chainPullAnim = 1.0;
      applyLampVisuals();
      return bankersLampOn;
    },

    toggleCandelabra(): boolean {
      candelabraLit = !candelabraLit;
      if (!candelabraLit) {
        candleSmokeTimer = 1.9;
      } else {
        candleSmokeTimer = 0;
      }
      for (const fn of flameNodes) {
        fn.visible = candelabraLit;
      }
      return candelabraLit;
    },

    toggleDoors(): boolean {
      doorsOpen = !doorsOpen;
      return doorsOpen;
    },

    toggleDrawer(): boolean {
      drawerOpen = !drawerOpen;
      return drawerOpen;
    },

    setCandleModeVisual(blend: number) {
      candleBlend = THREE.MathUtils.clamp(blend, 0, 1);
      applyLampVisuals();
      rightSconceVinylLight.intensity = THREE.MathUtils.lerp(1.95, 0.40, candleBlend);
      const shadeEm = THREE.MathUtils.lerp(0.22, 0.10, candleBlend);
      const bulbEm = THREE.MathUtils.lerp(0.62, 0.28, candleBlend);
      for (const m of sconceShadeMats) m.emissiveIntensity = shadeEm;
      for (const m of sconceBulbMats) m.emissiveIntensity = bulbEm;
    },

    update(dt: number, elapsed: number) {
      const k = Math.min(1, dt * 6.5);

      // 1. 留声机黑胶慢转（33⅓ RPM ≈ 3.49 rad/s，取柔和视觉速度 1.95 rad/s）+ 唱臂优雅起落摆动
      if (vinylPlaying) {
        if (vinylPlatterNode) {
          vinylPlatterNode.rotation.y -= dt * 1.95;
        }
        vinylPlayProgress = Math.min(1, vinylPlayProgress + dt * 0.012);
        if (tonearmNode) {
          // 摆向黑胶唱片外圈并随播放缓慢内移，针尖轻贴唱片
          const targetYaw = tonearmBaseRotY - (0.34 + vinylPlayProgress * 0.14);
          const targetPitch = tonearmBaseRotX + 0.025;
          tonearmNode.rotation.y = THREE.MathUtils.lerp(tonearmNode.rotation.y, targetYaw, k);
          tonearmNode.rotation.x = THREE.MathUtils.lerp(tonearmNode.rotation.x, targetPitch, k);
        }
        // 大号角口飘出暖琥珀色复古音符粒子（零 GC 固定对象池）
        noteSpawnAccum += dt * 1.15;
        if (noteSpawnAccum >= 1 && noteActiveCount < notePool.length) {
          noteSpawnAccum = 0;
          const slot = notePool.find((p) => !p.active);
          if (slot) {
            tmpParticleSpawnPos.set((Math.random() - 0.5) * 0.12 + 0.02, 1.28, 0.14);
            credenzaSlot.localToWorld(tmpParticleSpawnPos);
            slot.active = true;
            noteActiveCount++;
            slot.age = 0;
            slot.maxAge = 2.0 + Math.random() * 0.6;
            slot.phase = Math.random() * Math.PI * 2;
            slot.vel.set(-0.08 + (Math.random() - 0.5) * 0.04, 0.22 + Math.random() * 0.08, (Math.random() - 0.5) * 0.06);
            slot.mat.opacity = 0.88;
            slot.sprite.position.copy(tmpParticleSpawnPos);
            const sz = 0.048 + Math.random() * 0.028;
            slot.sprite.scale.set(sz, sz, 1);
            slot.sprite.visible = true;
          }
        }
      } else if (tonearmNode) {
        // 停止时先微微抬起再平滑归位支架
        tonearmNode.rotation.y = THREE.MathUtils.lerp(tonearmNode.rotation.y, tonearmBaseRotY, k);
        tonearmNode.rotation.x = THREE.MathUtils.lerp(tonearmNode.rotation.x, tonearmBaseRotX - 0.08 * Math.abs(tonearmNode.rotation.y - tonearmBaseRotY), k);
      }

      if (noteActiveCount > 0) {
        for (let i = 0; i < notePool.length; i++) {
          const np = notePool[i];
          if (!np.active) continue;
          np.age += dt;
          if (np.age >= np.maxAge) {
            np.active = false;
            np.sprite.visible = false;
            noteActiveCount = Math.max(0, noteActiveCount - 1);
            continue;
          }
          const t = np.age / np.maxAge;
          np.sprite.position.addScaledVector(np.vel, dt);
          np.sprite.position.z += Math.sin(elapsed * 3.4 + np.phase) * dt * 0.08;
          np.mat.opacity = Math.sin(t * Math.PI) * 0.88;
        }
      }

      // 2. 银行家台灯珠链弹性下拉回弹
      if (chainPullAnim > 0) {
        chainPullAnim = Math.max(0, chainPullAnim - dt * 3.8);
        if (lampChainNode) {
          const pull = Math.sin(chainPullAnim * Math.PI) * 0.026;
          lampChainNode.position.y = lampChainBaseY - pull;
        }
      } else if (lampChainNode) {
        lampChainNode.position.y = lampChainBaseY;
      }

      // 3. 松枝双头烛台摇曳 + 吹熄细烟
      if (candelabraLit) {
        const flick = 0.90 + Math.sin(elapsed * 8.6 + 0.5) * 0.10 + Math.cos(elapsed * 15.2) * 0.06;
        credenzaCandleLight.intensity = (0.62 + candleBlend * 0.28) * flick;
        flameNodes.forEach((fn, idx) => {
          fn.visible = true;
          const bs = flameBaseScales[idx];
          const f = 0.88 + Math.sin(elapsed * 9.4 + idx * 2.1) * 0.12 + Math.cos(elapsed * 16.0 + idx) * 0.05;
          fn.scale.set(bs.x * 0.94, bs.y * f, bs.z * 0.94);
        });
      } else {
        if (credenzaCandleLight.intensity > 0.001) {
          credenzaCandleLight.intensity = THREE.MathUtils.lerp(credenzaCandleLight.intensity, 0, Math.min(1, dt * 10));
          if (credenzaCandleLight.intensity <= 0.001) {
            credenzaCandleLight.intensity = 0;
          }
        } else {
          credenzaCandleLight.intensity = 0;
        }
        if (candleSmokeTimer > 0) {
          candleSmokeTimer = Math.max(0, candleSmokeTimer - dt);
          smokeSpawnAccum += dt * 4.5;
          if (smokeSpawnAccum >= 1 && smokeActiveCount < 14) {
            smokeSpawnAccum = 0;
            for (const sx of [-0.082, 0.082]) {
              const slot = smokePool.find((p) => !p.active);
              if (!slot) break;
              tmpParticleSpawnPos.set(0.48 + sx, 1.18, 0.02);
              credenzaSlot.localToWorld(tmpParticleSpawnPos);
              slot.active = true;
              smokeActiveCount++;
              slot.age = 0;
              slot.maxAge = 1.35 + Math.random() * 0.4;
              slot.phase = Math.random() * Math.PI * 2;
              slot.vel.set((Math.random() - 0.5) * 0.03, 0.18 + Math.random() * 0.08, (Math.random() - 0.5) * 0.03);
              slot.mat.opacity = 0.36;
              slot.sprite.position.copy(tmpParticleSpawnPos);
              slot.sprite.scale.set(0.042, 0.042, 1);
              slot.sprite.visible = true;
            }
          }
        }
      }

      if (smokeActiveCount > 0) {
        for (let i = 0; i < smokePool.length; i++) {
          const sp = smokePool[i];
          if (!sp.active) continue;
          sp.age += dt;
          if (sp.age >= sp.maxAge) {
            sp.active = false;
            sp.sprite.visible = false;
            smokeActiveCount = Math.max(0, smokeActiveCount - 1);
            continue;
          }
          const t = sp.age / sp.maxAge;
          sp.sprite.position.addScaledVector(sp.vel, dt);
          sp.sprite.position.z += Math.sin(elapsed * 4.0 + sp.phase + t * 4.5) * dt * 0.06;
          const sc = 0.042 + t * 0.12;
          sp.sprite.scale.set(sc, sc, 1);
          sp.mat.opacity = Math.sin(t * Math.PI) * 0.34;
        }
      }

      // 4. 边柜双开门平滑开合 + 柜内展示暖光
      doorsOpenAmt = THREE.MathUtils.lerp(doorsOpenAmt, doorsOpen ? 1 : 0, Math.min(1, dt * 6.0));
      if (doorLeftNode) {
        doorLeftNode.rotation.y = -doorsOpenAmt * 1.56;
      }
      if (doorRightNode) {
        doorRightNode.rotation.y = doorsOpenAmt * 1.56;
      }
      const cabInt = doorsOpenAmt * THREE.MathUtils.lerp(0.85, 0.55, candleBlend);
      cabinetInteriorLight.intensity = cabInt > 0.001 ? cabInt : 0;

      // 5. 边柜上抽屉平滑滑出（沿本地 +Z 朝向室内拉出 22cm）
      drawerOpenAmt = THREE.MathUtils.lerp(drawerOpenAmt, drawerOpen ? 1 : 0, Math.min(1, dt * 6.5));
      if (drawerNode) {
        drawerNode.position.z = drawerBaseZ + drawerOpenAmt * 0.22;
      }
    },

    dispose() {
      disposed = true;
      for (const np of notePool) {
        np.active = false;
        np.sprite.visible = false;
      }
      noteActiveCount = 0;
      for (const sp of smokePool) {
        sp.active = false;
        sp.sprite.visible = false;
      }
      smokeActiveCount = 0;
      for (const g of disposableGeos) g.dispose();
      for (const m of disposableMats) m.dispose();
      for (const t of disposableTex) t.dispose();
    },
  };
}
