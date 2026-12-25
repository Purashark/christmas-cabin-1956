import type * as THREE from 'three';

export type SpaceId = 'exterior' | 'interior' | 'cameraSpace' | 'snowGlobeSpace';

export type QualityLevel = 'cinematic' | 'balanced' | 'eco';

export type AtmosphereMood = 'blueHour' | 'midnight' | 'goldenDusk';

export type C9LightMode = 'classic' | 'wave' | 'twinkle' | 'breathe';

export type PhotoFormation = 'helix' | 'arc' | 'sphere' | 'ring';

export type SnowGlobeMode = 'tree' | 'galaxy' | 'text' | 'snowflake' | 'sphere';

export type SnowGlobeThemeId = 'warmGold' | 'iceAurora' | 'noirGold' | 'amethystNebula';

export interface QualityConfig {
  level: QualityLevel;
  label: string;
  maxDpr: number;
  shadowMapSize: number;
  bloomEnabled: boolean;
  bloomHalfRes: boolean;
  aoEnabled: boolean;
  aoResolutionScale: number;
  aoSamples: number;
  aoBlendIntensity: number;
  filmGrain: number;
  exteriorSnowCount: number;
  snowGlobeParticles: number;
}

export interface CameraPreset {
  id: string;
  label: string;
  position: [number, number, number];
  target: [number, number, number];
  fov?: number;
}

export interface PhotoItem {
  id: string;
  title: string;
  caption: string;
  isDefault: boolean;
  createdAt: number;
  dataUrl: string;
  aspect: number;
}

export interface InteractiveMeta {
  id: string;
  label: string;
  hint: string;
  cursor?: string;
  onClick: (hitPoint: THREE.Vector3) => void;
  onHoverChange?: (hovered: boolean) => void;
}

export interface PerfStats {
  fps: number;
  drawCalls: number;
  triangles: number;
  activeSpace: SpaceId;
  quality: QualityLevel;
  aoActive: boolean;
}

export type GestureKind = 'none' | 'open' | 'fist' | 'pinch' | 'point' | 'victory';

export interface GestureFrame {
  active: boolean;
  detected: boolean;
  gesture: GestureKind;
  palmX: number; // -1..1（由平滑光标派生，向右/向上为正）
  palmY: number; // -1..1
  pinchStrength: number; // 0..1
  confidence: number;
  /** 平滑后的屏幕光标坐标（0..1，左上角为原点，已镜像并做舒适区缩放） */
  cursorX: number;
  cursorY: number;
  /** 捏合迟滞状态（按下阈值 < 松开阈值） */
  pinching: boolean;
  /** 手指开始靠拢（进入预捏合）且手部静止的最近时间戳（performance.now），0 表示未预捏合 */
  pinchArmMs: number;
  /** 连续手掌张开程度（0=紧握拳，1=完全舒展张掌），用于丝滑连续微调星尘张力 */
  openness: number;
  /** 平滑光标瞬时速度（屏幕归一化单位/秒），用于惯性旋转与星尘涡流推力 */
  velX: number;
  velY: number;
  /** 当前识别到的手部数量（0 / 1 / 2） */
  handCount: number;
  /** 双手同时入镜时双掌心归一化距离（0..1.4，单手或无手时为 0） */
  twoHandSpan: number;
  /** 双手张合增量（正值=双手拉开，负值=双手合拢） */
  twoHandDelta: number;
  /** 双手中心屏幕归一化坐标（0..1） */
  twoHandCenterX: number;
  twoHandCenterY: number;
  /** 指尖射线/涡流交互归一化屏幕坐标（0..1，point 态取食指尖，其余态取掌心光标） */
  pointerX: number;
  pointerY: number;
}

export interface SpaceController {
  readonly id: SpaceId;
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly bloomConfig: {
    threshold: number;
    strength: number;
    radius: number;
  };
  readonly aoConfig?: {
    enabled: boolean;
    radius: number;
    distanceExponent: number;
    thickness: number;
    blendIntensity: number;
  };
  onEnter(prev?: SpaceId): void;
  onExit(): void;
  update(dt: number, elapsed: number): void;
  resize(width: number, height: number): void;
  applyQuality(config: QualityConfig): void;
  getInteractiveObjects(): THREE.Object3D[];
  dispose(): void;
}
