import * as THREE from 'three';
import type { AssetLoader } from '../core/AssetLoader';
import { createTaperedBranchGeometry } from '../scene/geometry/HighDetailBuilders';

interface FallingStar {
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  age: number;
  maxAge: number;
  size: number;
  phase: number;
}

interface GlbReindeerRig {
  root: THREE.Object3D;
  baseY: number;
  baseRotX: number;
  frontLegs: THREE.Object3D | null;
  frontBaseRotX: number;
  hindLegs: THREE.Object3D | null;
  hindBaseRotX: number;
  phaseOffset: number;
}

export type SleighFlightMode = 'flyby' | 'airdrop';

export class SantaSleighEffect {
  readonly group = new THREE.Group();
  private sleighRig = new THREE.Group();
  private reindeerGroups: THREE.Group[] = [];
  private glbReindeerRigs: GlbReindeerRig[] = [];
  private glbWaveArm: THREE.Object3D | null = null;
  private glbGiftSack: THREE.Object3D | null = null;
  private glbWaveBaseRotZ = 0;
  private glbWaveBaseRotX = 0;
  private rudolphHalo: THREE.Sprite | null = null;
  private sleighKeyLight: THREE.PointLight;
  private sleighRimLight: THREE.PointLight;
  private pathCurve: THREE.CatmullRomCurve3;
  private airdropCurve: THREE.CatmullRomCurve3;
  private flightMode: SleighFlightMode = 'flyby';
  private skyLight: THREE.PointLight;
  private worldPosCache = new THREE.Vector3();
  private dropPosCache = new THREE.Vector3();
  private prevHeadingAngle = 0;
  private currentBankRoll = 0;

  private active = false;
  private progress = 0;
  private duration = 14.5;
  private spawnAccum = 0;

  // Golden star & stardust shower (GPU Points)
  private readonly maxStars = 420;
  private stars: FallingStar[] = [];
  private starGeo: THREE.BufferGeometry;
  private starMat: THREE.ShaderMaterial;
  private starPoints: THREE.Points;
  private starPositions: Float32Array;
  private starMeta: Float32Array; // x: size, y: alpha, z: twinkle
  private starBufferDirty = false;

  constructor(glowSprite: THREE.Texture, assetLoader?: AssetLoader) {
    this.group.visible = true;

    // Graceful sweeping night-sky flight path arcing right above the cottage roof ridge in establishing view!
    this.pathCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-23.5, 7.6, -8.5),
      new THREE.Vector3(-10.0, 9.4, -5.2),
      new THREE.Vector3(0.5, 9.8, -3.4),
      new THREE.Vector3(11.0, 9.0, -4.8),
      new THREE.Vector3(23.5, 7.4, -8.8),
    ]);

    // 17.5s dual-pass circling airdrop route over cottage roof, eaves, sunroom & front yard (stays cleanly above ridge & spruce!)
    this.airdropCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-21.5, 10.2, -1.8),
      new THREE.Vector3(-8.8, 10.8, 3.2),
      new THREE.Vector3(1.2, 11.1, 5.4),
      new THREE.Vector3(10.8, 10.5, 2.4),
      new THREE.Vector3(11.6, 11.4, -2.4),
      new THREE.Vector3(2.8, 11.6, -2.8),
      new THREE.Vector3(-7.4, 10.9, 0.8),
      new THREE.Vector3(-2.4, 10.3, 6.2),
      new THREE.Vector3(7.4, 10.5, 5.2),
      new THREE.Vector3(22.5, 11.2, -2.6),
    ]);

    this.buildSleighAndReindeer(glowSprite, assetLoader);
    this.sleighRig.visible = false;
    this.group.add(this.sleighRig);

    // 随行柔和电影追光 + 冷月轮廓光，挂载在常显 group（闲置仅 intensity=0）彻底杜绝触发/结束空投时室外全场景 Shader 重编译瞬卡
    this.sleighKeyLight = new THREE.PointLight('#ffe4b5', 0, 15, 1.35);
    this.sleighKeyLight.position.set(-3.2, 12.5, 1.2);
    this.group.add(this.sleighKeyLight);

    this.sleighRimLight = new THREE.PointLight('#8db8ff', 0, 14, 1.45);
    this.sleighRimLight.position.set(3.0, 12.2, -1.8);
    this.group.add(this.sleighRimLight);

    this.skyLight = new THREE.PointLight('#ffd875', 0, 26, 1.5);
    this.group.add(this.skyLight);

    // Golden sparkling stars particle system
    this.starPositions = new Float32Array(this.maxStars * 3);
    this.starMeta = new Float32Array(this.maxStars * 3);
    this.starGeo = new THREE.BufferGeometry();
    this.starGeo.setAttribute('position', new THREE.BufferAttribute(this.starPositions, 3));
    this.starGeo.setAttribute('aMeta', new THREE.BufferAttribute(this.starMeta, 3));

    this.starMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      },
      vertexShader: /* glsl */ `
        attribute vec3 aMeta;
        uniform float uPixelRatio;
        varying float vAlpha;
        varying float vTwinkle;
        void main() {
          vAlpha = aMeta.y;
          vTwinkle = aMeta.z;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          float dist = max(2.0, -mv.z);
          gl_PointSize = clamp(aMeta.x * 190.0 * uPixelRatio / dist, 1.0, 44.0);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        varying float vAlpha;
        varying float vTwinkle;
        void main() {
          if (vAlpha <= 0.01) discard;
          vec2 p = (gl_PointCoord - 0.5) * 2.0;
          float d = length(p);
          if (d > 1.0) discard;
          // 4-point star flare + warm core
          float crossFlare = exp(-abs(p.x) * 7.5) * exp(-abs(p.y) * 2.2)
                           + exp(-abs(p.y) * 7.5) * exp(-abs(p.x) * 2.2);
          float core = smoothstep(0.6, 0.0, d);
          float sparkle = clamp(core * 0.85 + crossFlare * 0.85, 0.0, 1.4);
          vec3 gold = mix(vec3(1.0, 0.78, 0.28), vec3(1.0, 0.96, 0.78), clamp(core + vTwinkle * 0.3, 0.0, 1.0));
          gl_FragColor = vec4(gold * 1.45, sparkle * vAlpha);
        }
      `,
    });

    const points = new THREE.Points(this.starGeo, this.starMat);
    points.frustumCulled = false;
    points.renderOrder = 6;
    points.visible = false;
    this.starPoints = points;
    this.group.add(points);
  }

  private buildSleighAndReindeer(glowSprite: THREE.Texture, assetLoader?: AssetLoader): void {
    const proceduralRig = new THREE.Group();
    proceduralRig.name = 'santa_sleigh_procedural_fallback';

    const redMat = new THREE.MeshStandardMaterial({
      color: '#a81c24',
      emissive: '#590d12',
      emissiveIntensity: 0.72,
      roughness: 0.28,
      metalness: 0.22,
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: '#f5c75d',
      emissive: '#ffbe42',
      emissiveIntensity: 1.45,
      roughness: 0.22,
      metalness: 0.88,
    });
    const deerMat = new THREE.MeshStandardMaterial({
      color: '#6b452d',
      emissive: '#382212',
      emissiveIntensity: 0.58,
      roughness: 0.68,
    });
    const whiteTrimMat = new THREE.MeshStandardMaterial({
      color: '#f7f3eb',
      emissive: '#8f7d60',
      emissiveIntensity: 0.4,
      roughness: 0.8,
    });

    // Sculpted Baroque Sleigh at back of rig (local -z is back, +z is flight forward)
    const sleigh = new THREE.Group();
    sleigh.position.set(0, 0, -2.0);

    // Sweeping scrolled golden runners + struts
    for (const side of [-0.48, 0.48]) {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side, -0.36, -1.12),
        new THREE.Vector3(side, -0.36, 0.62),
        new THREE.Vector3(side, -0.1, 1.16),
        new THREE.Vector3(side, 0.28, 0.98),
        new THREE.Vector3(side, 0.14, 0.82),
      ]);
      sleigh.add(new THREE.Mesh(createTaperedBranchGeometry(curve, 0.045, 0.025, 18, 8, true), goldMat));
      for (const sz of [-0.62, 0.32]) {
        const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.34, 6), goldMat);
        strut.position.set(side, -0.18, sz);
        sleigh.add(strut);
      }
    }

    // Baroque scrolled side panels extruded smoothly (no boxy carriage!)
    const sideProfile = new THREE.Shape();
    sideProfile.moveTo(-0.98, -0.05);
    sideProfile.lineTo(0.86, -0.05);
    sideProfile.quadraticCurveTo(1.12, 0.16, 0.92, 0.54);
    sideProfile.quadraticCurveTo(0.68, 0.68, 0.42, 0.36);
    sideProfile.quadraticCurveTo(0.05, 0.24, -0.32, 0.58);
    sideProfile.quadraticCurveTo(-0.74, 0.86, -1.04, 0.68);
    sideProfile.quadraticCurveTo(-1.14, 0.32, -0.98, -0.05);
    sideProfile.closePath();

    const sideGeo = new THREE.ExtrudeGeometry(sideProfile, {
      depth: 0.08,
      bevelEnabled: true,
      bevelThickness: 0.02,
      bevelSize: 0.018,
      bevelSegments: 2,
    });
    sideGeo.rotateY(-Math.PI / 2);
    for (const sx of [-0.46, 0.54]) {
      const panel = new THREE.Mesh(sideGeo, redMat);
      panel.position.set(sx, -0.14, 0);
      sleigh.add(panel);
    }
    const floorBoard = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.08, 1.72), redMat);
    floorBoard.position.set(0, -0.16, -0.06);
    const backRest = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.68, 0.1), redMat);
    backRest.position.set(0, 0.22, -0.92);
    backRest.rotation.x = -0.22;
    const seatCushion = new THREE.Mesh(
      new THREE.BoxGeometry(0.88, 0.18, 0.55),
      new THREE.MeshStandardMaterial({ color: '#78141c', roughness: 0.78 })
    );
    seatCushion.position.set(0, 0.06, 0.12);
    const frontDash = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.44, 0.1), goldMat);
    frontDash.position.set(0, 0.16, 0.82);
    frontDash.rotation.x = 0.35;
    sleigh.add(floorBoard, backRest, seatCushion, frontDash);

    // Overflowing festive gift sack & wrapped mini gifts
    const sack = new THREE.Mesh(
      new THREE.SphereGeometry(0.46, 14, 12),
      new THREE.MeshStandardMaterial({ color: '#7b4827', emissive: '#331c0e', emissiveIntensity: 0.45, roughness: 0.88 })
    );
    sack.scale.set(1.04, 1.15, 0.92);
    sack.position.set(0, 0.42, -0.5);
    sleigh.add(sack);
    for (const [gx, gy, gz, col] of [
      [-0.24, 0.78, -0.42, '#227541'],
      [0.22, 0.74, -0.56, '#d9a438'],
      [0.02, 0.84, -0.62, '#c8242b'],
    ] as const) {
      const miniGift = new THREE.Mesh(
        new THREE.BoxGeometry(0.24, 0.24, 0.24),
        new THREE.MeshStandardMaterial({ color: col, roughness: 0.45 })
      );
      miniGift.position.set(gx, gy, gz);
      miniGift.rotation.set(0.2, 0.5, -0.15);
      sleigh.add(miniGift);
    }

    // Santa silhouette in classic fur-trimmed red coat, beard & drooping hat
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.26, 0.34, 6, 12), redMat);
    torso.position.set(0, 0.56, 0.12);
    const furCollar = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.065, 8, 14), whiteTrimMat);
    furCollar.rotation.x = Math.PI / 2;
    furCollar.position.set(0, 0.8, 0.13);
    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.175, 12, 10),
      new THREE.MeshStandardMaterial({ color: '#f3ccb0', emissive: '#6e4e38', emissiveIntensity: 0.45 })
    );
    head.position.set(0, 0.98, 0.14);
    const beard = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.24, 10), whiteTrimMat);
    beard.rotation.x = Math.PI;
    beard.position.set(0, 0.84, 0.25);
    const hatBrim = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.048, 8, 14), whiteTrimMat);
    hatBrim.rotation.x = Math.PI / 2 - 0.18;
    hatBrim.position.set(0, 1.08, 0.12);
    const hat = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.36, 10), redMat);
    hat.rotation.x = -0.38;
    hat.position.set(0, 1.22, 0.05);
    const pom = new THREE.Mesh(new THREE.SphereGeometry(0.062, 8, 8), whiteTrimMat);
    pom.position.set(0, 1.36, -0.05);
    sleigh.add(torso, furCollar, head, beard, hatBrim, hat, pom);
    proceduralRig.add(sleigh);

    // Magical golden lantern glow halo around sleigh (preserved even with custom santa_sleigh.glb!)
    const halo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowSprite,
        color: '#ffd573',
        transparent: true,
        opacity: 0.65,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    halo.scale.set(5.6, 3.3, 1);
    halo.position.set(0, 0.35, -1.2);
    this.sleighRig.add(halo);

    // 5 leaping sculptural reindeer (2 pairs + glowing red-nosed Rudolph!)
    const deerOffsets: Array<[number, number, number, boolean]> = [
      [-0.44, 0.1, 0.45, false],
      [0.44, 0.1, 0.45, false],
      [-0.42, 0.28, 2.05, false],
      [0.42, 0.28, 2.05, false],
      [0, 0.46, 3.58, true],
    ];

    const reinMat = new THREE.LineBasicMaterial({ color: '#ffd978', transparent: true, opacity: 0.78 });
    for (const side of [-0.36, 0.36]) {
      const reinGeo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(side, 0.32, -1.2),
        new THREE.Vector3(side, 0.25, 0.6),
        new THREE.Vector3(side * 0.9, 0.42, 2.2),
        new THREE.Vector3(0, 0.58, 3.68),
      ]);
      proceduralRig.add(new THREE.Line(reinGeo, reinMat));
    }

    // Shared branched antler geometries
    const antlerCurves = [
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0.06, 0.18, -0.06),
        new THREE.Vector3(0.14, 0.36, -0.02),
      ]),
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.05, 0.16, -0.05),
        new THREE.Vector3(0.04, 0.27, 0.08),
      ]),
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.1, 0.26, -0.04),
        new THREE.Vector3(0.2, 0.32, -0.1),
      ]),
    ];
    const antlerGeos = antlerCurves.map((c) => createTaperedBranchGeometry(c, 0.018, 0.007, 6, 5, true));

    for (const [dx, dy, dz, isRudolph] of deerOffsets) {
      const deer = new THREE.Group();
      deer.position.set(dx, dy, dz);

      // Graceful curved deer torso & chest
      const dBody = new THREE.Mesh(new THREE.CapsuleGeometry(0.155, 0.54, 6, 12), deerMat);
      dBody.rotation.x = Math.PI / 2;
      const chest = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), deerMat);
      chest.position.set(0, 0.03, 0.22);
      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.14, 6), whiteTrimMat);
      tail.position.set(0, 0.08, -0.38);
      tail.rotation.x = -0.6;
      deer.add(dBody, chest, tail);

      // Arched neck & sculpted snout/ears
      const neckCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.06, 0.26),
        new THREE.Vector3(0, 0.24, 0.36),
        new THREE.Vector3(0, 0.42, 0.44),
      ]);
      deer.add(new THREE.Mesh(createTaperedBranchGeometry(neckCurve, 0.11, 0.072, 7, 8, false), deerMat));

      const bellCollar = new THREE.Mesh(new THREE.TorusGeometry(0.098, 0.022, 6, 12), goldMat);
      bellCollar.rotation.x = Math.PI / 2 + 0.35;
      bellCollar.position.set(0, 0.17, 0.32);
      deer.add(bellCollar);

      const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 8), deerMat);
      cranium.scale.set(0.88, 0.92, 1.2);
      cranium.position.set(0, 0.44, 0.48);
      const snout = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.13, 4, 8), deerMat);
      snout.rotation.x = Math.PI / 2 + 0.18;
      snout.position.set(0, 0.4, 0.59);
      deer.add(cranium, snout);

      // Branched golden antlers
      for (const s of [-1, 1]) {
        const ag = new THREE.Group();
        ag.position.set(s * 0.045, 0.5, 0.46);
        ag.scale.x = s;
        for (const g of antlerGeos) {
          ag.add(new THREE.Mesh(g, goldMat));
        }
        deer.add(ag);
      }

      // Sculpted leaping front & hind legs
      for (const [lx, lz, rot] of [
        [-0.085, 0.24, 0.58],
        [0.085, 0.24, 0.28],
        [-0.085, -0.26, -0.58],
        [0.085, -0.26, -0.28],
      ]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.018, 0.44, 6), deerMat);
        leg.position.set(lx, -0.22, lz);
        leg.rotation.x = rot;
        deer.add(leg);
      }

      if (isRudolph) {
        const redNose = new THREE.Mesh(
          new THREE.SphereGeometry(0.056, 10, 10),
          new THREE.MeshBasicMaterial({ color: '#ff2b2b' })
        );
        redNose.position.set(0, 0.39, 0.7);
        deer.add(redNose);

        const noseGlow = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: glowSprite,
            color: '#ff3b3b',
            transparent: true,
            opacity: 0.95,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        );
        noseGlow.scale.set(1.2, 1.2, 1);
        noseGlow.position.set(0, 0.39, 0.72);
        deer.add(noseGlow);
      }

      proceduralRig.add(deer);
      this.reindeerGroups.push(deer);
    }

    this.sleighRig.add(proceduralRig);
    if (assetLoader) {
      void assetLoader.mountModelSlot(
        'santa_sleigh',
        this.sleighRig,
        proceduralRig,
        undefined,
        (model) => this.bindGlbAnimationNodes(model, glowSprite)
      );
    }
  }

  private bindGlbAnimationNodes(model: THREE.Group, glowSprite: THREE.Texture): void {
    this.glbReindeerRigs = [];
    this.glbGiftSack = model.getObjectByName('Gift_Sack_Pile') ?? null;
    const waveArm = model.getObjectByName('Santa_WaveArm');
    if (waveArm) {
      this.glbWaveArm = waveArm;
      this.glbWaveBaseRotZ = waveArm.rotation.z;
      this.glbWaveBaseRotX = waveArm.rotation.x;
    }

    for (let i = 0; i < 6; i++) {
      const deerRoot = model.getObjectByName(`Reindeer_${i}`);
      if (!deerRoot) continue;
      const frontLegs = deerRoot.getObjectByName(`Reindeer_${i}_FrontLegs`) ?? null;
      const hindLegs = deerRoot.getObjectByName(`Reindeer_${i}_HindLegs`) ?? null;
      this.glbReindeerRigs.push({
        root: deerRoot,
        baseY: deerRoot.position.y,
        baseRotX: deerRoot.rotation.x,
        frontLegs,
        frontBaseRotX: frontLegs ? frontLegs.rotation.x : 0,
        hindLegs,
        hindBaseRotX: hindLegs ? hindLegs.rotation.x : 0,
        phaseOffset: i * 0.85,
      });

      // 为领头鲁道夫精确挂载柔和暖红鼻尖星晕（严控透明度与尺幅，不炸白核）
      if (i === 0) {
        let noseCenter = new THREE.Vector3(0, 0.72, 0.86);
        deerRoot.updateMatrixWorld(true);
        const invDeer = deerRoot.matrixWorld.clone().invert();
        deerRoot.traverse((child) => {
          if (!(child instanceof THREE.Mesh)) return;
          const mats = Array.isArray(child.material) ? child.material : [child.material];
          if (mats.some((m) => m && m.name.includes('Rudolph'))) {
            child.geometry.computeBoundingBox();
            if (child.geometry.boundingBox) {
              const c = new THREE.Vector3();
              child.geometry.boundingBox.getCenter(c);
              c.applyMatrix4(child.matrixWorld).applyMatrix4(invDeer);
              noseCenter = c;
            }
          }
        });

        const halo = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: glowSprite,
            color: '#ff4238',
            transparent: true,
            opacity: 0.82,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        );
        halo.position.copy(noseCenter).add(new THREE.Vector3(0, 0, 0.03));
        halo.scale.set(0.92, 0.92, 1);
        deerRoot.add(halo);
        this.rudolphHalo = halo;
      }
    }
  }

  getSleighWorldPosition(out = this.worldPosCache): THREE.Vector3 {
    return this.sleighRig.getWorldPosition(out);
  }

  /** Returns the world position right above Santa's gift sack for authentic airdrop launches */
  getDropOriginWorldPosition(out = this.dropPosCache): THREE.Vector3 {
    if (this.glbGiftSack) {
      this.glbGiftSack.getWorldPosition(out);
      out.y += 0.42;
      return out;
    }
    out.set(0, 0.42, -2.05);
    this.sleighRig.localToWorld(out);
    return out;
  }

  trigger(): void {
    this.flightMode = 'flyby';
    this.duration = 14.5;
    this.active = true;
    this.progress = 0;
    this.currentBankRoll = 0;
    this.sleighRig.visible = true;
    this.spawnAccum = 0;
  }

  triggerAirdrop(durationSec = 17.5): void {
    this.flightMode = 'airdrop';
    this.duration = Math.max(8, durationSec);
    this.active = true;
    this.progress = 0;
    this.currentBankRoll = 0;
    this.sleighRig.visible = true;
    this.spawnAccum = 0;
  }

  cancel(): void {
    this.active = false;
    this.progress = 0;
    this.sleighRig.visible = false;
    this.skyLight.intensity = 0;
    this.sleighKeyLight.intensity = 0;
    this.sleighRimLight.intensity = 0;
  }

  isActive(): boolean {
    return this.active;
  }

  isAirdropActive(): boolean {
    return this.active && this.flightMode === 'airdrop';
  }

  getMode(): SleighFlightMode {
    return this.flightMode;
  }

  getProgress(): number {
    return this.progress;
  }

  private spawnStar(origin: THREE.Vector3): void {
    if (this.stars.length >= this.maxStars) {
      this.stars.shift();
    }
    this.stars.push({
      pos: origin.clone().add(new THREE.Vector3((Math.random() - 0.5) * 1.9, (Math.random() - 0.5) * 0.9, (Math.random() - 0.5) * 1.4)),
      vel: new THREE.Vector3((Math.random() - 0.5) * 0.85, -0.55 - Math.random() * 1.05, (Math.random() - 0.5) * 0.6),
      age: 0,
      maxAge: 2.6 + Math.random() * 2.4,
      size: 0.75 + Math.random() * 1.55,
      phase: Math.random() * Math.PI * 2,
    });
  }

  update(dt: number, elapsed: number): void {
    if (this.active) {
      this.progress += dt / this.duration;
      if (this.progress >= 1) {
        this.active = false;
        this.sleighRig.visible = false;
        this.skyLight.intensity = 0;
        this.sleighKeyLight.intensity = 0;
        this.sleighRimLight.intensity = 0;
      } else {
        const activeCurve = this.flightMode === 'airdrop' ? this.airdropCurve : this.pathCurve;
        const pt = activeCurve.getPointAt(this.progress);
        const lookPt = activeCurve.getPointAt(Math.min(1, this.progress + 0.018));
        this.sleighRig.position.copy(pt);
        this.sleighRig.lookAt(lookPt);

        // Compute natural aerodynamic turn banking on circling airdrop path
        const heading = Math.atan2(lookPt.x - pt.x, lookPt.z - pt.z);
        if (this.progress > 0.01) {
          let dh = heading - this.prevHeadingAngle;
          if (dh > Math.PI) dh -= Math.PI * 2;
          if (dh < -Math.PI) dh += Math.PI * 2;
          const targetBank =
            this.flightMode === 'airdrop'
              ? THREE.MathUtils.clamp(-dh / Math.max(0.008, dt) * 0.26, -0.24, 0.24)
              : 0;
          this.currentBankRoll = THREE.MathUtils.lerp(this.currentBankRoll, targetBank, Math.min(1, dt * 4.5));
        }
        this.prevHeadingAngle = heading;

        // Smooth banking & subtle joyful flight bob
        this.sleighRig.position.y += Math.sin(elapsed * 3.8) * 0.14;
        this.sleighRig.rotation.z += this.currentBankRoll + Math.sin(elapsed * 2.2) * 0.035;

        if (this.glbReindeerRigs.length > 0) {
          // 1956 精雕驯鹿四拍奔腾动画（基于绝对 baseY 永不漂移！）
          for (const rig of this.glbReindeerRigs) {
            const ph = elapsed * 8.2 + rig.phaseOffset;
            rig.root.position.y = rig.baseY + Math.sin(ph) * 0.095;
            rig.root.rotation.x = rig.baseRotX + Math.sin(ph - 0.55) * 0.13;
            if (rig.frontLegs) {
              rig.frontLegs.rotation.x = rig.frontBaseRotX + Math.sin(ph) * 0.42;
            }
            if (rig.hindLegs) {
              rig.hindLegs.rotation.x = rig.hindBaseRotX - Math.sin(ph + 0.45) * 0.44;
            }
          }
          // 圣诞老人热情向下方小屋招手致意
          if (this.glbWaveArm) {
            this.glbWaveArm.rotation.z = this.glbWaveBaseRotZ + Math.sin(elapsed * 5.4) * 0.24;
            this.glbWaveArm.rotation.x = this.glbWaveBaseRotX + Math.cos(elapsed * 5.4) * 0.08;
          }
          // 领头鲁道夫暖红鼻尖轻柔呼吸光晕
          if (this.rudolphHalo) {
            const pulse = 0.86 + Math.sin(elapsed * 7.5) * 0.14;
            this.rudolphHalo.scale.set(0.90 * pulse, 0.90 * pulse, 1);
            (this.rudolphHalo.material as THREE.SpriteMaterial).opacity = 0.72 + Math.sin(elapsed * 7.5) * 0.16;
          }
        } else {
          // 程序化回退动画
          this.reindeerGroups.forEach((deer, idx) => {
            deer.rotation.x = Math.sin(elapsed * 8.5 + idx * 0.9) * 0.16;
          });
        }

        const fade = Math.sin(this.progress * Math.PI);
        this.skyLight.position.copy(pt);
        this.sleighKeyLight.position.set(pt.x - 3.2, pt.y + 2.5, pt.z + 1.2);
        this.sleighRimLight.position.set(pt.x + 3.0, pt.y + 2.2, pt.z - 1.8);
        this.skyLight.intensity = fade * 20;
        this.sleighKeyLight.intensity = fade * 15;
        this.sleighRimLight.intensity = fade * 7.5;

        // Continuously rain golden stars & sparkling stardust along the sleigh wake!
        this.spawnAccum += dt * 52;
        while (this.spawnAccum >= 1) {
          this.spawnAccum -= 1;
          this.spawnStar(pt);
        }
      }
    }

    // Idle fast-path: skip empty particle buffer writes & GPU uploads when sleigh is inactive and no stardust remains
    if (!this.active && this.stars.length === 0 && !this.starBufferDirty) {
      return;
    }

    // Update falling golden stars buffer
    let writeIdx = 0;
    for (let i = this.stars.length - 1; i >= 0; i--) {
      const s = this.stars[i];
      s.age += dt;
      if (s.age >= s.maxAge) {
        this.stars.splice(i, 1);
        continue;
      }
      s.pos.addScaledVector(s.vel, dt);
      s.pos.x += Math.sin(elapsed * 3.0 + s.phase) * dt * 0.35;
      s.vel.y = Math.max(-1.6, s.vel.y - dt * 0.18);
    }

    for (let i = 0; i < this.stars.length; i++) {
      const s = this.stars[i];
      const t = s.age / s.maxAge;
      const alpha = (1 - t) * Math.min(1, t * 8) * (0.7 + 0.3 * Math.sin(elapsed * 12 + s.phase));
      this.starPositions[writeIdx * 3] = s.pos.x;
      this.starPositions[writeIdx * 3 + 1] = s.pos.y;
      this.starPositions[writeIdx * 3 + 2] = s.pos.z;
      this.starMeta[writeIdx * 3] = s.size * (1 - t * 0.35);
      this.starMeta[writeIdx * 3 + 1] = alpha;
      this.starMeta[writeIdx * 3 + 2] = Math.sin(elapsed * 10 + s.phase) * 0.5 + 0.5;
      writeIdx++;
    }

    for (let i = writeIdx; i < this.maxStars; i++) {
      this.starMeta[i * 3 + 1] = 0;
    }

    this.starPoints.visible = writeIdx > 0;
    this.starBufferDirty = writeIdx > 0;
    this.starGeo.attributes.position.needsUpdate = true;
    this.starGeo.attributes.aMeta.needsUpdate = true;
  }

  dispose(): void {
    this.starGeo.dispose();
    this.starMat.dispose();
    if (this.rudolphHalo) {
      (this.rudolphHalo.material as THREE.SpriteMaterial).dispose();
      this.rudolphHalo = null;
    }
  }
}
