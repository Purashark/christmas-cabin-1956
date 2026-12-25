import * as THREE from 'three';
import type { QualityConfig } from '../types';
import type { AssetLoader } from './AssetLoader';
import { getEffectiveMaxDpr, isMobileDevice } from './QualityPresets';

export class SceneEngine {
  readonly renderer: THREE.WebGLRenderer;
  exteriorEnvMap: THREE.Texture;
  interiorEnvMap: THREE.Texture;

  private pmrem: THREE.PMREMGenerator;
  private canvas: HTMLCanvasElement;
  private width = window.innerWidth;
  private height = window.innerHeight;
  private currentQuality: QualityConfig;
  private ownedEnvMaps: THREE.Texture[] = [];
  private contextLost = false;
  private onContextLostCb: (() => void) | null = null;
  private onContextRestoredCb: (() => void) | null = null;
  private boundContextLost: (e: Event) => void;
  private boundContextRestored: () => void;

  constructor(canvas: HTMLCanvasElement, quality: QualityConfig) {
    this.canvas = canvas;
    this.currentQuality = quality;

    const mobile = isMobileDevice();
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: !mobile,
      powerPreference: mobile ? 'default' : 'high-performance',
      alpha: false,
      stencil: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.04;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, getEffectiveMaxDpr(quality)));
    this.renderer.setSize(this.width, this.height, false);

    this.boundContextLost = (e: Event) => {
      e.preventDefault();
      this.contextLost = true;
      this.onContextLostCb?.();
    };
    this.boundContextRestored = () => {
      this.contextLost = false;
      this.pmrem.compileEquirectangularShader();
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, getEffectiveMaxDpr(this.currentQuality)));
      this.renderer.setSize(this.width, this.height, false);
      this.onContextRestoredCb?.();
    };
    this.canvas.addEventListener('webglcontextlost', this.boundContextLost, false);
    this.canvas.addEventListener('webglcontextrestored', this.boundContextRestored, false);

    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.pmrem.compileEquirectangularShader();

    // Instant zero-latency procedural IBL fallback until 1K HDRIs finish loading
    this.exteriorEnvMap = this.buildEquirectEnvMap('exterior');
    this.interiorEnvMap = this.buildEquirectEnvMap('interior');
    this.ownedEnvMaps.push(this.exteriorEnvMap, this.interiorEnvMap);
  }

  /**
   * Attempt to upgrade exterior & interior IBL to real 1K CC0 .hdr environment maps.
   * Silently preserves procedural IBL whenever an .hdr file is missing or fails to decode.
   */
  async loadRealHDRIs(
    assetLoader: AssetLoader
  ): Promise<{ exteriorLoaded: boolean; interiorLoaded: boolean }> {
    const [extTex, intTex] = await Promise.all([
      assetLoader.loadHDRI('exterior', this.pmrem),
      assetLoader.loadHDRI('interior', this.pmrem),
    ]);

    if (extTex) {
      this.exteriorEnvMap = extTex;
    }
    if (intTex) {
      this.interiorEnvMap = intTex;
    }
    return {
      exteriorLoaded: Boolean(extTex),
      interiorLoaded: Boolean(intTex),
    };
  }

  private buildEquirectEnvMap(kind: 'exterior' | 'interior'): THREE.Texture {
    const w = 512;
    const h = 256;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;

    if (kind === 'exterior') {
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0.0, '#09142b');
      grad.addColorStop(0.38, '#193259');
      grad.addColorStop(0.52, '#30496e');
      grad.addColorStop(0.58, '#4e5d75');
      grad.addColorStop(0.75, '#2b3952');
      grad.addColorStop(1.0, '#141c2c');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      const warmLights = [
        [w * 0.18, h * 0.54, 46, 'rgba(255, 198, 108, 0.85)'],
        [w * 0.42, h * 0.52, 62, 'rgba(255, 178, 86, 0.9)'],
        [w * 0.68, h * 0.55, 42, 'rgba(255, 205, 120, 0.78)'],
        [w * 0.85, h * 0.53, 52, 'rgba(255, 120, 88, 0.6)'],
      ] as const;

      for (const [x, y, r, col] of warmLights) {
        const rg = ctx.createRadialGradient(x, y, 2, x, y, r);
        rg.addColorStop(0, col);
        rg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0.0, '#2a1a12');
      grad.addColorStop(0.45, '#593520');
      grad.addColorStop(0.58, '#402618');
      grad.addColorStop(1.0, '#1c100a');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      const warmSpots = [
        [w * 0.25, h * 0.55, 80, 'rgba(255, 174, 78, 0.92)'],
        [w * 0.55, h * 0.5, 65, 'rgba(255, 214, 130, 0.82)'],
        [w * 0.82, h * 0.48, 56, 'rgba(105, 155, 220, 0.62)'],
      ] as const;
      for (const [x, y, r, col] of warmSpots) {
        const rg = ctx.createRadialGradient(x, y, 4, x, y, r);
        rg.addColorStop(0, col);
        rg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    const eqTex = new THREE.CanvasTexture(canvas);
    eqTex.mapping = THREE.EquirectangularReflectionMapping;
    eqTex.colorSpace = THREE.SRGBColorSpace;
    const rt = this.pmrem.fromEquirectangular(eqTex);
    eqTex.dispose();
    return rt.texture;
  }

  applyQuality(quality: QualityConfig): void {
    this.currentQuality = quality;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, getEffectiveMaxDpr(quality)));
    this.renderer.setSize(this.width, this.height, false);
  }

  resize(width: number, height: number): void {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, getEffectiveMaxDpr(this.currentQuality)));
    this.renderer.setSize(this.width, this.height, false);
  }

  getSize(): { width: number; height: number } {
    return { width: this.width, height: this.height };
  }

  setContextHandlers(onLost: () => void, onRestored: () => void): void {
    this.onContextLostCb = onLost;
    this.onContextRestoredCb = onRestored;
  }

  isContextLost(): boolean {
    return this.contextLost;
  }

  dispose(): void {
    this.canvas.removeEventListener('webglcontextlost', this.boundContextLost, false);
    this.canvas.removeEventListener('webglcontextrestored', this.boundContextRestored, false);
    for (const env of this.ownedEnvMaps) {
      env.dispose();
    }
    this.ownedEnvMaps = [];
    this.pmrem.dispose();
    this.renderer.dispose();
  }
}
