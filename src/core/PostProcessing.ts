import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import type { QualityConfig, SpaceController } from '../types';
import { getEffectiveMaxDpr, isMobileDevice } from './QualityPresets';

const DEFAULT_FILM_CONFIG = {
  vignette: 0.32,
  warmth: 0.022,
  shadowTint: new THREE.Vector3(-0.010, -0.003, 0.016),
  contrast: 1.0,
};

export interface SceneFilmConfig {
  vignette?: number;
  warmth?: number;
  shadowTint?: [number, number, number];
  contrast?: number;
}

const FilmLookShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uVignette: { value: DEFAULT_FILM_CONFIG.vignette },
    uGrain: { value: 0.0 },
    uWarmth: { value: DEFAULT_FILM_CONFIG.warmth },
    uShadowTint: { value: DEFAULT_FILM_CONFIG.shadowTint.clone() },
    uContrast: { value: DEFAULT_FILM_CONFIG.contrast },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uVignette;
    uniform float uGrain;
    uniform float uWarmth;
    uniform vec3 uShadowTint;
    uniform float uContrast;
    varying vec2 vUv;

    float hash12(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    void main() {
      vec4 col = texture2D(tDiffuse, vUv);
      vec3 c = col.rgb;

      // Subtle Kodachrome 1956 split-tone: warm highlights, customizable velvety shadow tint
      float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
      vec3 shadowTint = uShadowTint * (1.0 - smoothstep(0.0, 0.42, luma));
      vec3 highlightTint = vec3(uWarmth, uWarmth * 0.48, -uWarmth * 0.22) * smoothstep(0.38, 1.0, luma);
      c = max(vec3(0.0), c + shadowTint + highlightTint);

      // Gentle midtone/shadow contrast anchor (keeps 1956 interior shadows rich without crushing details)
      if (abs(uContrast - 1.0) > 0.001) {
        c = pow(max(c, vec3(0.0)), vec3(uContrast));
      }

      // Gentle optical cinema vignette
      vec2 centered = (vUv - 0.5) * vec2(1.15, 1.0);
      float dist = dot(centered, centered);
      float vig = 1.0 - smoothstep(0.28, 0.96, dist) * uVignette;
      c *= vig;

      // Subtle 35mm fine film grain
      if (uGrain > 0.0005) {
        float g = (hash12(vUv * 800.0 + fract(uTime * 17.3)) - 0.5) * uGrain;
        c += vec3(g);
      }

      gl_FragColor = vec4(c, col.a);
    }
  `,
};

function shouldSkipObjectInAO(object: THREE.Object3D): boolean {
  if ((object as THREE.Points).isPoints) return true;
  if ((object as THREE.Line).isLine) return true;
  if ((object as THREE.Sprite).isSprite) return true;
  if (object.userData?.ignoreAO) return true;

  if ((object as THREE.Mesh).isMesh) {
    const mesh = object as THREE.Mesh;
    const mat = mesh.material;
    if (!mat) return true;
    if (Array.isArray(mat)) {
      return mat.every(
        (m) =>
          !m.visible ||
          m.blending === THREE.AdditiveBlending ||
          (m.transparent && !m.depthWrite)
      );
    }
    // Skip invisible click hitboxes and additive/non-depth-writing volumetric glow/beam meshes!
    if (!mat.visible) return true;
    if (mat.blending === THREE.AdditiveBlending) return true;
    if (mat.transparent && !mat.depthWrite) return true;
  }
  return false;
}

export class PostProcessingPipeline {
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer;
  private renderPass: RenderPass;
  private gtaoPass: GTAOPass | null = null;
  private bloomPass: UnrealBloomPass;
  private filmPass: ShaderPass;
  private quality: QualityConfig;
  private readonly isMobile = isMobileDevice();
  private width: number;
  private height: number;
  private spaceAoConfig: NonNullable<SpaceController['aoConfig']> = {
    enabled: true,
    radius: 0.65,
    distanceExponent: 1.8,
    thickness: 1.0,
    blendIntensity: 0.72,
  };

  private lastSceneCalls = 0;
  private lastSceneTriangles = 0;
  private aoHiddenBuf: THREE.Object3D[] = [];
  private aoTraverseStack: THREE.Object3D[] = [];
  private lastFilmVig = NaN;
  private lastFilmWarmth = NaN;
  private lastFilmContrast = NaN;
  private lastShadowTintX = NaN;
  private lastShadowTintY = NaN;
  private lastShadowTintZ = NaN;
  private lastBloomThreshold = NaN;
  private lastBloomStrength = NaN;
  private lastBloomRadius = NaN;

  constructor(
    renderer: THREE.WebGLRenderer,
    initialScene: THREE.Scene,
    initialCamera: THREE.Camera,
    quality: QualityConfig,
    width: number,
    height: number
  ) {
    this.renderer = renderer;
    this.quality = quality;
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);

    // HalfFloat HDR + tier-adaptive WebGL2 MSAA (4x cinematic, 2x balanced on desktop, 0x on mobile to prevent OOM reloads)
    const dpr = Math.min(window.devicePixelRatio || 1, getEffectiveMaxDpr(quality));
    const rtW = Math.max(1, Math.round(this.width * dpr));
    const rtH = Math.max(1, Math.round(this.height * dpr));
    const composerTarget = new THREE.WebGLRenderTarget(rtW, rtH, {
      type: THREE.HalfFloatType,
      samples: this.getMsaaSamples(quality),
    });
    this.composer = new EffectComposer(renderer, composerTarget);
    this.renderPass = new RenderPass(initialScene, initialCamera);
    const baseRender = this.renderPass.render.bind(this.renderPass);
    this.renderPass.render = (r, w, rb, d, m) => {
      baseRender(r, w, rb, d, m);
      this.lastSceneCalls = r.info.render.calls;
      this.lastSceneTriangles = r.info.render.triangles;
    };
    this.composer.addPass(this.renderPass);

    // Skip GTAOPass G-buffer allocation entirely on mobile (saves ~60-100MB VRAM while preserving full Bloom & film look;
    // interior already uses baked 2K Cycles AO so visual fidelity remains virtually identical)
    if (!this.isMobile) {
      const aoW = Math.max(1, Math.round(this.width * quality.aoResolutionScale));
      const aoH = Math.max(1, Math.round(this.height * quality.aoResolutionScale));
      const gtao = new GTAOPass(initialScene, initialCamera, aoW, aoH);
      gtao.output = GTAOPass.OUTPUT.Default;
      gtao.updateGtaoMaterial({
        radius: 0.65,
        distanceExponent: 1.8,
        thickness: 1.0,
        distanceFallOff: 1.0,
        scale: 1.0,
        samples: Math.max(4, quality.aoSamples || 8),
        screenSpaceRadius: false,
      });
      gtao.updatePdMaterial({
        lumaPhi: 10,
        depthPhi: 2.2,
        normalPhi: 3.2,
        radius: 6,
        radiusExponent: 2,
        rings: 2,
        samples: 10,
      });

      const gtaoAny = gtao as unknown as {
        overrideVisibility: () => void;
        restoreVisibility: () => void;
      };
      gtaoAny.overrideVisibility = () => {
        const scene = gtao.scene;
        const hidden = this.aoHiddenBuf;
        const stack = this.aoTraverseStack;
        hidden.length = 0;
        stack.length = 0;
        if (!scene || !scene.visible) return;

        stack.push(scene);
        while (stack.length > 0) {
          const node = stack.pop()!;
          if (!node.visible) continue;
          if (shouldSkipObjectInAO(node)) {
            node.visible = false;
            hidden.push(node);
            continue;
          }
          const children = node.children;
          for (let i = children.length - 1; i >= 0; i--) {
            const child = children[i];
            if (child.visible) {
              stack.push(child);
            }
          }
        }
      };
      gtaoAny.restoreVisibility = () => {
        const hidden = this.aoHiddenBuf;
        for (let i = 0; i < hidden.length; i++) {
          hidden[i].visible = true;
        }
        hidden.length = 0;
      };
      this.gtaoPass = gtao;
      this.composer.addPass(gtao);
    }

    const bloomW = Math.max(1, Math.round(this.width * (quality.bloomHalfRes ? 0.5 : 1)));
    const bloomH = Math.max(1, Math.round(this.height * (quality.bloomHalfRes ? 0.5 : 1)));
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(bloomW, bloomH), 0.34, 0.28, 0.92);
    this.composer.addPass(this.bloomPass);

    this.filmPass = new ShaderPass(FilmLookShader);
    this.filmPass.uniforms.uGrain.value = quality.filmGrain;
    this.composer.addPass(this.filmPass);

    this.composer.addPass(new OutputPass());

    this.syncGtaoState();
    this.resize(this.width, this.height);
  }

  private syncGtaoState(): void {
    if (!this.gtaoPass) return;
    const active = this.quality.aoEnabled && this.spaceAoConfig.enabled && this.quality.bloomEnabled;
    this.gtaoPass.enabled = active;
    if (!active) return;

    this.gtaoPass.blendIntensity = Math.min(
      1.0,
      this.quality.aoBlendIntensity * (this.spaceAoConfig.blendIntensity / 0.72)
    );
    this.gtaoPass.updateGtaoMaterial({
      radius: this.spaceAoConfig.radius,
      distanceExponent: this.spaceAoConfig.distanceExponent,
      thickness: this.spaceAoConfig.thickness,
      samples: Math.max(4, this.quality.aoSamples),
    });
  }

  private syncFilmConfig(scene: THREE.Scene): void {
    const filmCfg = (scene.userData?.filmConfig ?? null) as SceneFilmConfig | null;
    const vig = filmCfg?.vignette ?? DEFAULT_FILM_CONFIG.vignette;
    const warmth = filmCfg?.warmth ?? DEFAULT_FILM_CONFIG.warmth;
    const contrast = filmCfg?.contrast ?? DEFAULT_FILM_CONFIG.contrast;
    const stx = filmCfg?.shadowTint ? filmCfg.shadowTint[0] : DEFAULT_FILM_CONFIG.shadowTint.x;
    const sty = filmCfg?.shadowTint ? filmCfg.shadowTint[1] : DEFAULT_FILM_CONFIG.shadowTint.y;
    const stz = filmCfg?.shadowTint ? filmCfg.shadowTint[2] : DEFAULT_FILM_CONFIG.shadowTint.z;

    if (vig !== this.lastFilmVig) {
      this.lastFilmVig = vig;
      this.filmPass.uniforms.uVignette.value = vig;
    }
    if (warmth !== this.lastFilmWarmth) {
      this.lastFilmWarmth = warmth;
      this.filmPass.uniforms.uWarmth.value = warmth;
    }
    if (contrast !== this.lastFilmContrast) {
      this.lastFilmContrast = contrast;
      this.filmPass.uniforms.uContrast.value = contrast;
    }
    if (stx !== this.lastShadowTintX || sty !== this.lastShadowTintY || stz !== this.lastShadowTintZ) {
      this.lastShadowTintX = stx;
      this.lastShadowTintY = sty;
      this.lastShadowTintZ = stz;
      (this.filmPass.uniforms.uShadowTint.value as THREE.Vector3).set(stx, sty, stz);
    }
  }

  private syncBloomConfig(scene: THREE.Scene): void {
    const cfg = scene.userData?.bloomConfig as
      | { threshold: number; strength: number; radius: number }
      | undefined;
    if (!cfg) return;
    if (
      Math.abs(cfg.threshold - this.lastBloomThreshold) > 1e-4 ||
      Math.abs(cfg.strength - this.lastBloomStrength) > 1e-4 ||
      Math.abs(cfg.radius - this.lastBloomRadius) > 1e-4
    ) {
      this.lastBloomThreshold = cfg.threshold;
      this.lastBloomStrength = cfg.strength;
      this.lastBloomRadius = cfg.radius;
      this.bloomPass.threshold = cfg.threshold;
      this.bloomPass.strength = cfg.strength;
      this.bloomPass.radius = cfg.radius;
    }
  }

  setTarget(
    scene: THREE.Scene,
    camera: THREE.Camera,
    bloom: { threshold: number; strength: number; radius: number },
    aoConfig?: SpaceController['aoConfig']
  ): void {
    this.renderPass.scene = scene;
    this.renderPass.camera = camera;
    if (this.gtaoPass) {
      this.gtaoPass.scene = scene;
      this.gtaoPass.camera = camera;
    }

    this.bloomPass.threshold = bloom.threshold;
    this.bloomPass.strength = bloom.strength;
    this.bloomPass.radius = bloom.radius;
    this.lastBloomThreshold = bloom.threshold;
    this.lastBloomStrength = bloom.strength;
    this.lastBloomRadius = bloom.radius;

    this.syncFilmConfig(scene);

    this.spaceAoConfig = aoConfig ?? {
      enabled: false,
      radius: 0.5,
      distanceExponent: 1.8,
      thickness: 1.0,
      blendIntensity: 0.65,
    };
    this.syncGtaoState();
  }

  private getMsaaSamples(quality: QualityConfig): number {
    if (!this.renderer.capabilities.isWebGL2) return 0;
    // Never enable multisampled HalfFloat render targets on mobile: many mobile WebGL2 drivers
    // (Adreno/Mali/WeChat X5/iOS) fail FBO completeness on RGBA16F MSAA and render solid black.
    if (this.isMobile) return 0;
    if (quality.level === 'cinematic') return 4;
    if (quality.level === 'balanced') return 2;
    return 0;
  }

  applyQuality(quality: QualityConfig): void {
    this.quality = quality;
    const samples = this.getMsaaSamples(quality);
    if (this.composer.renderTarget1.samples !== samples) {
      this.composer.renderTarget1.samples = samples;
      this.composer.renderTarget1.dispose();
    }
    if (this.composer.renderTarget2.samples !== samples) {
      this.composer.renderTarget2.samples = samples;
      this.composer.renderTarget2.dispose();
    }
    this.filmPass.uniforms.uGrain.value = quality.filmGrain;
    this.syncGtaoState();
    this.resize(this.width, this.height);
  }

  resize(width: number, height: number): void {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    const dpr = Math.min(window.devicePixelRatio || 1, getEffectiveMaxDpr(this.quality));
    this.composer.setPixelRatio(dpr);
    this.composer.setSize(this.width, this.height);

    if (this.gtaoPass) {
      // Override GTAO internal G-buffer/AO targets to lightweight sub-resolution for silky 60-120 FPS!
      const effectiveAoScale = this.quality.aoResolutionScale * Math.min(dpr, 1.25);
      const aoW = Math.max(1, Math.round(this.width * effectiveAoScale));
      const aoH = Math.max(1, Math.round(this.height * effectiveAoScale));
      this.gtaoPass.setSize(aoW, aoH);
    }

    const scale = this.quality.bloomHalfRes ? 0.5 : 1;
    this.bloomPass.resolution.set(
      Math.max(1, Math.round(this.width * scale)),
      Math.max(1, Math.round(this.height * scale))
    );
  }

  isAOActive(): boolean {
    return Boolean(this.gtaoPass && this.quality.bloomEnabled && this.gtaoPass.enabled);
  }

  getLastSceneStats(): { calls: number; triangles: number } {
    return { calls: this.lastSceneCalls, triangles: this.lastSceneTriangles };
  }

  render(scene: THREE.Scene, camera: THREE.Camera, elapsed: number): void {
    if (!this.quality.bloomEnabled) {
      this.renderer.render(scene, camera);
      this.lastSceneCalls = this.renderer.info.render.calls;
      this.lastSceneTriangles = this.renderer.info.render.triangles;
      return;
    }
    this.renderPass.scene = scene;
    this.renderPass.camera = camera;
    if (this.gtaoPass) {
      this.gtaoPass.scene = scene;
      this.gtaoPass.camera = camera;
    }
    this.syncFilmConfig(scene);
    this.syncBloomConfig(scene);
    this.filmPass.uniforms.uTime.value = elapsed;
    this.composer.render();
  }

  dispose(): void {
    this.gtaoPass?.dispose();
    this.bloomPass.dispose();
    this.composer.dispose();
  }
}
