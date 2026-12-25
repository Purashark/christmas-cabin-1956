import * as THREE from 'three';
import type { SnowGlobeThemeEngine } from './SnowGlobeThemes';

const HERO_COMET_COUNT = 2;
const HERO_COMET_TAIL = 64;
const SUPERNOVA_COUNT = 900;

/**
 * 出场仪式专属「天降圣星奇点 & 双龙领航螺旋彗星」（Single Draw Call · 零 GC · 对齐 11.5s 五幕）：
 * - Phase 0 (u ∈ 0.00..0.17)：一颗耀眼奇点流星从天顶笔直俯冲撞入星湖中心
 * - Phase 1 (u ∈ 0.17..0.52)：破镜一分为二化作双龙彗星，拖着炽烈流光尾焰螺旋冲天 4.5 圈点燃圣诞树
 * - Phase 2 (u ∈ 0.52..0.65)：1.50s 树顶屏息倒吸聚能，双龙金砂向 y=6.08 顶星核心螺旋坍缩且内核脉动提亮
 * - Phase 3 (u ∈ 0.65..0.76)：双龙汇顶碰撞引爆巨型伯利恒顶星后优雅消散
 */
export class EntranceHeroComets {
  readonly points: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  readonly headPos = new THREE.Vector3(0, -5.5, 0);
  private readonly positions: Float32Array;
  private readonly trailAttr: Float32Array;
  private readonly headFlags: Float32Array;
  private readonly bandAttr: Float32Array;

  constructor(theme: SnowGlobeThemeEngine) {
    const total = HERO_COMET_COUNT * HERO_COMET_TAIL;
    this.positions = new Float32Array(total * 3);
    this.trailAttr = new Float32Array(total);
    this.headFlags = new Float32Array(total);
    this.bandAttr = new Float32Array(total);

    for (let w = 0; w < HERO_COMET_COUNT; w++) {
      for (let s = 0; s < HERO_COMET_TAIL; s++) {
        const idx = w * HERO_COMET_TAIL + s;
        this.trailAttr[idx] = s / (HERO_COMET_TAIL - 1);
        this.headFlags[idx] = s === 0 ? 1 : 0;
        this.bandAttr[idx] = w;
      }
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    geom.setAttribute('aTrail', new THREE.BufferAttribute(this.trailAttr, 1));
    geom.setAttribute('aIsHead', new THREE.BufferAttribute(this.headFlags, 1));
    geom.setAttribute('aBand', new THREE.BufferAttribute(this.bandAttr, 1));

    const c = theme.colors;
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
        uPrimary: { value: c.starCore.clone() },
        uSecondary: { value: c.ribbonAccent.clone() },
        uHalo: { value: c.starHalo.clone() },
        uOpacity: { value: 0 },
        uGatherPulse: { value: 0 },
      },
      vertexShader: /* glsl */ `
        attribute float aTrail;
        attribute float aIsHead;
        attribute float aBand;
        uniform float uPixelRatio;
        uniform float uGatherPulse;
        varying float vTrail;
        varying float vIsHead;
        varying float vBand;

        void main() {
          vTrail = aTrail;
          vIsHead = aIsHead;
          vBand = aBand;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          float gatherSizeMul = aIsHead > 0.5 ? (1.0 + uGatherPulse * 0.52) : (1.0 + uGatherPulse * 0.22);
          float baseSz = (aIsHead > 0.5 ? 16.5 : mix(7.2, 0.9, pow(max(0.0, aTrail), 0.65))) * gatherSizeMul;
          gl_PointSize = clamp(baseSz * uPixelRatio * (46.0 / max(4.0, -mv.z)), 1.2, aIsHead > 0.5 ? 82.0 : 32.0);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uPrimary;
        uniform vec3 uSecondary;
        uniform vec3 uHalo;
        uniform float uOpacity;
        uniform float uGatherPulse;
        varying float vTrail;
        varying float vIsHead;
        varying float vBand;

        void main() {
          if (uOpacity < 0.005) discard;
          vec2 p = gl_PointCoord - 0.5;
          float d = length(p);
          if (d >= 0.48) discard;
          float radialZero = smoothstep(0.48, 0.20, d);

          float core = exp(-d * d * 26.0);
          float glow = exp(-d * d * 7.5) * (0.36 + uGatherPulse * 0.24) * radialZero;
          float rays = 0.0;
          if (vIsHead > 0.5) {
            float rx = exp(-abs(p.y) * 26.0) * exp(-abs(p.x) * 3.0);
            float ry = exp(-abs(p.x) * 26.0) * exp(-abs(p.y) * 3.0);
            rays = (rx + ry) * (0.78 + uGatherPulse * 0.46) * radialZero;
          }

          float tailFade = pow(max(0.0, 1.0 - vTrail), 1.85);
          float pulseBoost = 1.0 + uGatherPulse * (vIsHead > 0.5 ? 0.36 : 0.18);
          float intensity = clamp((core * 0.92 + glow + rays) * tailFade * uOpacity * pulseBoost, 0.0, 1.32);
          if (intensity < 0.004) discard;

          vec3 bandCol = mix(uHalo, uSecondary, vBand * 0.65);
          float whiteHot = vIsHead > 0.5 ? clamp(0.86 + uGatherPulse * 0.14, 0.0, 1.0) : (1.0 - vTrail) * 0.55 + core * 0.34 + uGatherPulse * 0.18;
          vec3 col = mix(bandCol, uPrimary, clamp(whiteHot, 0.0, 1.0));
          // AdditiveBlending (SRC_ALPHA, ONE)：采用精确单次线性输出（alpha=1.0），根治 alpha² 暗拖尾
          gl_FragColor = vec4(col * intensity * (vIsHead > 0.5 ? 0.98 : 0.68), 1.0);
        }
      `,
    });

    this.points = new THREE.Points(geom, mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 6;
    this.points.visible = false;
    this.points.userData.ignoreAO = true;
  }

  private sampleAtProgress(u: number, bandIdx: number, outXyz: Float32Array, offset: number): void {
    const cu = Math.max(0, Math.min(1, u));
    if (cu < 0.17) {
      // 第 1 幕：天降圣星奇点从高空带优雅微旋俯冲撞向湖心
      const t = cu / 0.17;
      const dropEase = Math.pow(t, 1.92);
      const y = THREE.MathUtils.lerp(18.2, -5.62, dropEase);
      const wobble = (1 - t) * 0.42;
      const ang = t * Math.PI * 3.8 + bandIdx * Math.PI;
      outXyz[offset] = Math.cos(ang) * wobble;
      outXyz[offset + 1] = y;
      outXyz[offset + 2] = Math.sin(ang) * wobble;
    } else if (cu < 0.52) {
      // 第 2 幕（0.17..0.52）：破镜化双龙沿树冠外缘螺旋冲天 4.5 圈逐层点燃圣诞树
      const rawClimb = Math.min(1, (cu - 0.17) / 0.35);
      const climb = rawClimb < 0.5
        ? 2 * rawClimb * rawClimb * 0.84 + rawClimb * 0.16
        : 1 - Math.pow(-2 * rawClimb + 2, 2.2) / 2;
      const y = -5.52 + climb * 11.42;
      const baseR = bandIdx === 0 ? 5.25 : 5.05;
      const r = Math.pow(1 - climb, 0.96) * baseR + 0.52;
      const ang = climb * Math.PI * 2 * 4.50 + bandIdx * Math.PI;
      outXyz[offset] = Math.cos(ang) * r;
      outXyz[offset + 1] = y;
      outXyz[offset + 2] = Math.sin(ang) * r;
    } else {
      // 第 3 幕（0.52..0.65，1.50s 屏息倒吸聚能）：双龙金砂先微扬扩环再急剧螺旋倒吸坍缩至 y=6.08 顶星核心
      const gather = Math.min(1, (cu - 0.52) / 0.13);
      const gatherEase = gather * gather * (3 - 2 * gather);
      const implode = Math.pow(gather, 1.45);
      const breatheArc = Math.sin(gather * Math.PI) * 0.34 * (1 - gather * 0.72);
      const y = THREE.MathUtils.lerp(5.90, 6.08, gatherEase) + Math.sin(gather * Math.PI) * 0.12 * (bandIdx === 0 ? 1 : -1);
      const r = Math.max(0.015, THREE.MathUtils.lerp(0.52, 0.02, implode) + breatheArc);
      const spinTurns = 2.6 * gather + 2.8 * gather * gather;
      const ang = Math.PI * 2 * 4.50 + spinTurns * Math.PI * 2 + bandIdx * Math.PI;
      outXyz[offset] = Math.cos(ang) * r;
      outXyz[offset + 1] = y;
      outXyz[offset + 2] = Math.sin(ang) * r;
    }
  }

  update(entranceProgress: number, active: boolean, theme: SnowGlobeThemeEngine): number {
    const show = active && entranceProgress < 0.76;
    this.points.visible = show;
    if (!show) return 0;

    const c = theme.colors;
    const mat = this.points.material;
    (mat.uniforms.uPrimary.value as THREE.Color).copy(c.starCore);
    (mat.uniforms.uSecondary.value as THREE.Color).copy(c.ribbonAccent);
    (mat.uniforms.uHalo.value as THREE.Color).copy(c.starHalo);

    const fadeOut = entranceProgress > 0.65
      ? Math.max(0, 1 - (entranceProgress - 0.65) / 0.10)
      : 1.0;
    const fadeIn = Math.min(1, entranceProgress / 0.03);
    const strength = fadeIn * fadeOut;
    mat.uniforms.uOpacity.value = strength;

    // 第 3 幕（0.52..0.65）树顶倒吸聚能内核脉动提亮：越接近 0.65 临界点，频率越快、白热越盛
    let gatherPulse = 0.0;
    if (entranceProgress >= 0.52 && entranceProgress < 0.65) {
      const g = (entranceProgress - 0.52) / 0.13;
      const heartbeat = 0.5 + 0.5 * Math.sin(g * g * Math.PI * 12.0 + g * 5.0);
      gatherPulse = Math.pow(g, 1.15) * (0.48 + 0.52 * heartbeat);
    } else if (entranceProgress >= 0.65 && entranceProgress < 0.72) {
      gatherPulse = Math.max(0, 1 - (entranceProgress - 0.65) / 0.07) * 1.15;
    }
    mat.uniforms.uGatherPulse.value = gatherPulse;

    const inGather = entranceProgress >= 0.52 && entranceProgress < 0.65;
    const lagStep = entranceProgress < 0.17 ? 0.0014 : inGather ? 0.0020 : 0.0019;
    for (let w = 0; w < HERO_COMET_COUNT; w++) {
      for (let s = 0; s < HERO_COMET_TAIL; s++) {
        const idx = (w * HERO_COMET_TAIL + s) * 3;
        const sampleU = Math.max(0, entranceProgress - s * lagStep);
        this.sampleAtProgress(sampleU, w, this.positions, idx);
        if (s > 1) {
          const tailFrac = s / HERO_COMET_TAIL;
          if (inGather) {
            // 倒吸聚能态：尾端金砂呈向外略散、向核心急剧收束坍缩的漩涡金雾
            const g = (entranceProgress - 0.52) / 0.13;
            const spread = tailFrac * THREE.MathUtils.lerp(0.42, 0.14, g);
            this.positions[idx] += Math.sin(s * 12.7 + w * 4.1 + g * 10.0) * spread;
            this.positions[idx + 1] += Math.cos(s * 9.3 + w * 2.3 + g * 8.0) * spread * 0.75;
            this.positions[idx + 2] += Math.sin(s * 15.1 + w * 5.7 + g * 10.0) * spread;
          } else {
            const spreadBase = entranceProgress < 0.17 ? 0.18 : 0.34;
            const spread = tailFrac * spreadBase;
            this.positions[idx] += Math.sin(s * 12.7 + w * 4.1) * spread;
            this.positions[idx + 1] += Math.cos(s * 9.3 + w * 2.3) * spread * 0.6;
            this.positions[idx + 2] += Math.sin(s * 15.1 + w * 5.7) * spread;
          }
        }
      }
    }

    this.headPos.set(this.positions[0], this.positions[1], this.positions[2]);
    (this.points.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    return strength;
  }

  resize(pixelRatio: number): void {
    this.points.material.uniforms.uPixelRatio.value = Math.min(pixelRatio, 2);
  }

  dispose(): void {
    this.points.geometry.dispose();
    this.points.material.dispose();
  }
}

/**
 * 顶星加冕高潮「900 粒超新星高空礼花星雨」（Single Draw Call · GPU 弹道解析 · 零 GC）：
 * 双龙汇顶引爆瞬间从 y=+6.08 向四面八方优雅抛洒，在柔和重力与螺旋风场下缓缓飘落环绕整棵树。
 */
export class SupernovaBurstSystem {
  readonly points: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private age = 99;
  private readonly maxAge = 4.2;

  constructor(theme: SnowGlobeThemeEngine) {
    const positions = new Float32Array(SUPERNOVA_COUNT * 3);
    const velocities = new Float32Array(SUPERNOVA_COUNT * 3);
    const meta = new Float32Array(SUPERNOVA_COUNT * 4);

    let seed = 19561226;
    const rand = (): number => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };

    for (let i = 0; i < SUPERNOVA_COUNT; i++) {
      const i3 = i * 3;
      const i4 = i * 4;
      positions[i3] = (rand() - 0.5) * 0.25;
      positions[i3 + 1] = 6.08 + (rand() - 0.5) * 0.25;
      positions[i3 + 2] = (rand() - 0.5) * 0.25;

      const theta = rand() * Math.PI * 2;
      const isCrownArc = rand() < 0.65;
      const elev = isCrownArc
        ? (0.12 + rand() * 0.92) * Math.PI * 0.5
        : (rand() - 0.35) * Math.PI * 0.9;
      const speed = isCrownArc ? 3.8 + Math.pow(rand(), 0.7) * 8.4 : 2.2 + rand() * 6.5;

      velocities[i3] = Math.cos(theta) * Math.cos(elev) * speed;
      velocities[i3 + 1] = Math.sin(elev) * speed;
      velocities[i3 + 2] = Math.sin(theta) * Math.cos(elev) * speed;

      meta[i4] = 1.45 + Math.pow(rand(), 1.3) * 2.85;
      meta[i4 + 1] = rand();
      meta[i4 + 2] = rand() * Math.PI * 2;
      meta[i4 + 3] = 0.68 + rand() * 0.38;
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geom.setAttribute('aVelocity', new THREE.BufferAttribute(velocities, 3));
    geom.setAttribute('aMeta', new THREE.BufferAttribute(meta, 4));

    const c = theme.colors;
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uAge: { value: 99 },
        uMaxAge: { value: this.maxAge },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
        uColCore: { value: c.starCore.clone() },
        uColHalo: { value: c.starHalo.clone() },
        uColAccent: { value: c.ribbonAccent.clone() },
      },
      vertexShader: /* glsl */ `
        attribute vec3 aVelocity;
        attribute vec4 aMeta;
        uniform float uAge;
        uniform float uMaxAge;
        uniform float uPixelRatio;

        varying float vLife;
        varying float vColorMix;
        varying float vTwinkle;

        void main() {
          float lifeDur = uMaxAge * aMeta.w;
          float t = clamp(uAge, 0.0, lifeDur);
          float u = t / max(0.01, lifeDur);
          vLife = (uAge >= 0.0 && u < 1.0) ? (1.0 - u) : 0.0;

          float drag = 1.38;
          float moveT = (1.0 - exp(-drag * t)) / drag;
          vec3 pos = position + aVelocity * moveT;
          pos.y -= 0.5 * 2.15 * t * t * (0.45 + 0.55 * (1.0 - exp(-t * 1.2)));

          float swirl = t * 0.35;
          float cs = cos(swirl);
          float sn = sin(swirl);
          pos.xz = mat2(cs, -sn, sn, cs) * pos.xz;
          pos.x += sin(t * 2.6 + aMeta.z) * 0.24 * u;
          pos.z += cos(t * 2.2 + aMeta.z * 1.3) * 0.24 * u;

          vColorMix = aMeta.y;
          vTwinkle = 0.48 + 0.52 * sin(t * (7.5 + fract(aMeta.z) * 6.0) + aMeta.z * 6.28);

          vec4 mv = modelViewMatrix * vec4(pos, 1.0);
          float sz = aMeta.x * (0.45 + 0.95 * pow(max(0.0, vLife), 0.55));
          gl_PointSize = clamp(sz * uPixelRatio * (52.0 / max(4.2, -mv.z)), 0.0, 26.0) * step(0.005, vLife);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColCore;
        uniform vec3 uColHalo;
        uniform vec3 uColAccent;
        varying float vLife;
        varying float vColorMix;
        varying float vTwinkle;

        void main() {
          if (vLife < 0.005) discard;
          vec2 p = gl_PointCoord - 0.5;
          float d = length(p);
          if (d >= 0.48) discard;
          float radialZero = smoothstep(0.48, 0.18, d);

          float pin = exp(-d * d * 42.0);
          float rayH = exp(-abs(p.y) * 28.0) * exp(-abs(p.x) * 4.5);
          float rayV = exp(-abs(p.x) * 28.0) * exp(-abs(p.y) * 4.5);
          float shape = (pin * 0.92 + (rayH + rayV) * 0.48) * radialZero;

          float env = smoothstep(0.0, 0.22, vLife) * smoothstep(1.0, 0.94, vLife);
          float intensity = clamp(shape * env * (0.62 + 0.42 * vTwinkle), 0.0, 1.0);
          if (intensity < 0.004) discard;

          vec3 base = mix(uColHalo, uColAccent, smoothstep(0.2, 0.85, vColorMix));
          vec3 col = mix(base, uColCore, clamp(pin * 0.78 + pow(max(0.0, vLife), 2.2) * 0.42, 0.0, 1.0));
          // AdditiveBlending (SRC_ALPHA, ONE)：精确单次线性输出（alpha=1.0），确保礼花星雨通透璀璨
          gl_FragColor = vec4(col * intensity * 0.82, 1.0);
        }
      `,
    });

    this.points = new THREE.Points(geom, mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 7;
    this.points.visible = false;
    this.points.userData.ignoreAO = true;
  }

  trigger(): void {
    this.age = 0;
    this.points.visible = true;
    this.points.material.uniforms.uAge.value = 0;
  }

  reset(): void {
    this.age = 99;
    this.points.visible = false;
  }

  update(dt: number, theme: SnowGlobeThemeEngine): void {
    if (this.age > this.maxAge + 0.5) {
      this.points.visible = false;
      return;
    }
    this.age += dt;
    const mat = this.points.material;
    mat.uniforms.uAge.value = this.age;
    const c = theme.colors;
    (mat.uniforms.uColCore.value as THREE.Color).copy(c.starCore);
    (mat.uniforms.uColHalo.value as THREE.Color).copy(c.starHalo);
    (mat.uniforms.uColAccent.value as THREE.Color).copy(c.ribbonAccent);
    this.points.visible = this.age <= this.maxAge + 0.4;
  }

  resize(pixelRatio: number): void {
    this.points.material.uniforms.uPixelRatio.value = Math.min(pixelRatio, 2);
  }

  dispose(): void {
    this.points.geometry.dispose();
    this.points.material.dispose();
  }
}
