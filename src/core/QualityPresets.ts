import type { QualityConfig, QualityLevel } from '../types';

export const QUALITY_PRESETS: Record<QualityLevel, QualityConfig> = {
  cinematic: {
    level: 'cinematic',
    label: '电影画质',
    maxDpr: 2.0,
    shadowMapSize: 2048,
    bloomEnabled: true,
    bloomHalfRes: false,
    aoEnabled: true,
    aoResolutionScale: 0.55,
    aoSamples: 12,
    aoBlendIntensity: 0.72,
    filmGrain: 0,
    exteriorSnowCount: 4200,
    snowGlobeParticles: 40000,
  },
  balanced: {
    level: 'balanced',
    label: '均衡默认',
    maxDpr: 1.5,
    shadowMapSize: 1024,
    bloomEnabled: true,
    bloomHalfRes: true,
    aoEnabled: true,
    aoResolutionScale: 0.45,
    aoSamples: 8,
    aoBlendIntensity: 0.54,
    filmGrain: 0,
    exteriorSnowCount: 2500,
    snowGlobeParticles: 24000,
  },
  eco: {
    level: 'eco',
    label: '流畅节能',
    maxDpr: 1.0,
    shadowMapSize: 512,
    bloomEnabled: false,
    bloomHalfRes: true,
    aoEnabled: false,
    aoResolutionScale: 0.5,
    aoSamples: 0,
    aoBlendIntensity: 0,
    filmGrain: 0,
    exteriorSnowCount: 1100,
    snowGlobeParticles: 12000,
  },
};

export function isMobileDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  if (/Mobi|Android|iPhone|iPad|iPod|MicroMessenger/i.test(ua)) return true;
  // iPadOS Safari masquerades as Mac desktop UA while exposing touch points
  if (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1) return true;
  return false;
}

/** Use sharp 1.65x DPR on mobile balanced/cinematic (1.0x eco) — crisp on Retina screens without 3x VRAM blowup */
export function getEffectiveMaxDpr(quality: QualityConfig): number {
  if (!isMobileDevice()) return quality.maxDpr;
  if (quality.level === 'eco') return 1.0;
  return quality.level === 'cinematic' ? 1.85 : 1.65;
}

function readWebGLRendererName(gl?: WebGLRenderingContext | WebGL2RenderingContext | null): string {
  if (!gl) return '';
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    if (ext) {
      const raw = gl.getParameter(ext.UNMASKED_RENDERER_WEBGL);
      if (typeof raw === 'string' && raw.trim()) return raw.toLowerCase();
    }
    const fallback = gl.getParameter(gl.RENDERER);
    return typeof fallback === 'string' ? fallback.toLowerCase() : '';
  } catch {
    return '';
  }
}

export function detectRecommendedQuality(
  gl?: WebGLRenderingContext | WebGL2RenderingContext | null
): QualityLevel {
  if (typeof window === 'undefined') return 'balanced';
  const cores = navigator.hardwareConcurrency || 4;
  const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory || 8;
  const isMobile = isMobileDevice();
  if (isMobile) {
    return 'balanced';
  }

  const rendererName = readWebGLRendererName(gl);
  if (rendererName) {
    // Software rasterizers -> eco mode to avoid single-digit FPS
    if (/(swiftshader|llvmpipe|software|microsoft basic render)/i.test(rendererName)) {
      return 'eco';
    }
    // Dedicated desktop/gaming GPUs -> cinematic by default
    const isDedicatedGpu = /(nvidia|geforce|rtx\s?\d|gtx\s?\d|quadro|radeon\s+rx|radeon\s+pro|intel.*arc\s+[ab]\d)/i.test(
      rendererName
    );
    if (!isDedicatedGpu) {
      // Ultrabook iGPUs (Intel Iris/UHD/HD, AMD Radeon integrated, Apple M-series/GPU, mobile GPUs) -> balanced
      const isIntegratedOrMobileGpu =
        /(intel|iris|uhd graphics|hd graphics|radeon\(tm\) graphics|radeon vega|radeon\s+[678]\d{2}m|apple|adreno|mali|powervr)/i.test(
          rendererName
        );
      if (isIntegratedOrMobileGpu) {
        return 'balanced';
      }
    }
  }

  if (isMobile || cores <= 4 || mem <= 4) {
    return 'balanced';
  }
  return 'cinematic';
}
