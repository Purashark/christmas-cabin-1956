import * as THREE from 'three';
import type { SnowGlobeThemeEngine } from './SnowGlobeThemes';

interface CrystalMeta {
  x: number;
  y: number;
  z: number;
  normHeight: number;
  phase: number;
  baseScale: number;
  rotSpeed: number;
  isSecondary: boolean;
}

interface OrnamentMeta {
  x: number;
  y: number;
  z: number;
  normHeight: number;
  phase: number;
  radius: number;
  baseScale: number;
  colorSlot: 0 | 1 | 2 | 3;
  slotIndex: number;
}

interface WireSegment {
  a: THREE.Vector3;
  b: THREE.Vector3;
  radius: number;
}

export interface AccentsUpdateParams {
  dt: number;
  elapsed: number;
  theme: SnowGlobeThemeEngine;
  /** 0..1 树形权值（仅 tree 形态为 1，其余形态丝滑收隐） */
  treeWeight: number;
  /** 0..1 出场动画总进度 */
  entranceProgress: number;
  /** 0..1 螺旋彗星攀升进度（0=未起飞，1=到达树顶） */
  spiralClimbProgress?: number;
  /** 0..1 呼吸星光波当前高度（-0.2..1.25），微晶被波扫过时依次轻闪 */
  breathWaveHeight: number;
  /** 0..1 出场顶星点亮星光冲击波进度（0=未开始，1=结束） */
  starShockProgress: number;
  /** 0..1 出场顶星冲击波能量 */
  starShockStrength: number;
}

/**
 * 将多根极细 3D 金属棱线管柱（6 棱细柱）合批为单个 BufferGeometry（Single Draw Call）。
 * 相比 WebGL 固定 1px 无高光 LineSegments，极细 3D 棱柱拥有真实的金属高光、清漆反射与立体透视，
 * 且内部完全镂空透黑，呈现高级珠宝金丝工艺质感。
 */
function createFiligreeSegmentsGeometry(segments: WireSegment[], radialSegs = 6): THREE.BufferGeometry {
  const vertsPerSeg = radialSegs * 2;
  const trisPerSeg = radialSegs * 2;
  const positions = new Float32Array(segments.length * vertsPerSeg * 3);
  const normals = new Float32Array(segments.length * vertsPerSeg * 3);
  const indices: number[] = [];

  const dir = new THREE.Vector3();
  const up = new THREE.Vector3();
  const right = new THREE.Vector3();
  const fwd = new THREE.Vector3();
  const radial = new THREE.Vector3();

  let vOffset = 0;
  for (let s = 0; s < segments.length; s++) {
    const { a, b, radius } = segments[s];
    dir.subVectors(b, a);
    if (dir.lengthSq() < 1e-8) continue;
    dir.normalize();

    if (Math.abs(dir.y) > 0.9) {
      up.set(1, 0, 0);
    } else {
      up.set(0, 1, 0);
    }
    right.crossVectors(dir, up).normalize();
    fwd.crossVectors(right, dir).normalize();

    const baseVertex = vOffset;
    for (let k = 0; k < radialSegs; k++) {
      const ang = (k / radialSegs) * Math.PI * 2;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      radial.set(
        right.x * ca + fwd.x * sa,
        right.y * ca + fwd.y * sa,
        right.z * ca + fwd.z * sa
      );

      // 起点环
      const iA = (vOffset) * 3;
      positions[iA] = a.x + radial.x * radius;
      positions[iA + 1] = a.y + radial.y * radius;
      positions[iA + 2] = a.z + radial.z * radius;
      normals[iA] = radial.x;
      normals[iA + 1] = radial.y;
      normals[iA + 2] = radial.z;

      // 终点环
      const iB = (vOffset + radialSegs) * 3;
      positions[iB] = b.x + radial.x * radius;
      positions[iB + 1] = b.y + radial.y * radius;
      positions[iB + 2] = b.z + radial.z * radius;
      normals[iB] = radial.x;
      normals[iB + 1] = radial.y;
      normals[iB + 2] = radial.z;

      vOffset++;
    }
    vOffset += radialSegs;

    for (let k = 0; k < radialSegs; k++) {
      const next = (k + 1) % radialSegs;
      const a0 = baseVertex + k;
      const a1 = baseVertex + next;
      const b0 = baseVertex + radialSegs + k;
      const b1 = baseVertex + radialSegs + next;
      indices.push(a0, b0, b1, a0, b1, a1);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(positions.subarray(0, vOffset * 3), 3));
  geom.setAttribute('normal', new THREE.BufferAttribute(normals.subarray(0, vOffset * 3), 3));
  geom.setIndex(indices.slice(0, segments.length * trisPerSeg * 3));
  geom.computeBoundingSphere();
  return geom;
}

/**
 * 构建精工镂空金丝伯利恒八芒星（外中双层交错 8 芒星骨 + 内嵌精致星芒网线 + 纤细菱形内框）。
 * 返回两组分离几何：outerWire（主/次交错八芒骨架）与 innerFiligree（纤细菱形内框与星芒金丝网）。
 */
function createFiligreeBethlehemGeometries(): {
  outerWire: THREE.BufferGeometry;
  innerFiligree: THREE.BufferGeometry;
} {
  const outerSegs: WireSegment[] = [];
  const innerSegs: WireSegment[] = [];

  const pushSeg = (list: WireSegment[], a: THREE.Vector3, b: THREE.Vector3, radius: number) => {
    list.push({ a: a.clone(), b: b.clone(), radius });
  };

  // 1. 外层 3D 立体 8 芒星骨（4 道修长主芒 + 4 道斜向次芒 + 深收锋利内谷，内部完全透黑）
  const outerTips: THREE.Vector3[] = [];
  const outerValleys: THREE.Vector3[] = [];
  for (let i = 0; i < 8; i++) {
    const tipAng = (i / 8) * Math.PI * 2 + Math.PI / 2;
    let tipR: number;
    if (i === 0) tipR = 1.06;      // 上主芒
    else if (i === 4) tipR = 1.18; // 下主芒略修长，优雅垂衔树尖金砂
    else if (i % 2 === 0) tipR = 0.92; // 左右主芒
    else tipR = 0.66;              // 45° 斜向次芒
    outerTips.push(new THREE.Vector3(Math.cos(tipAng) * tipR, Math.sin(tipAng) * tipR, 0));

    const valAng = tipAng + Math.PI / 8;
    const valR = 0.215;
    outerValleys.push(new THREE.Vector3(Math.cos(valAng) * valR, Math.sin(valAng) * valR, 0));
  }

  // 外层外廓锋利 16 棱线
  for (let i = 0; i < 8; i++) {
    const prevVal = outerValleys[(i + 7) % 8];
    const nextVal = outerValleys[i];
    const rWire = i % 2 === 0 ? 0.0155 : 0.0132;
    pushSeg(outerSegs, prevVal, outerTips[i], rWire);
    pushSeg(outerSegs, outerTips[i], nextVal, rWire);
  }

  // 前后立体菱锥脊线（落于前后中脊微环上，留出通透中央钻心视窗）
  const frontHubPts: THREE.Vector3[] = [];
  const backHubPts: THREE.Vector3[] = [];
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2 + Math.PI / 2;
    const hubR = i % 2 === 0 ? 0.21 : 0.165;
    frontHubPts.push(new THREE.Vector3(Math.cos(ang) * hubR, Math.sin(ang) * hubR, 0.145));
    backHubPts.push(new THREE.Vector3(Math.cos(ang) * hubR, Math.sin(ang) * hubR, -0.145));
  }
  for (let i = 0; i < 8; i++) {
    const ridgeR = i % 2 === 0 ? 0.0125 : 0.0102;
    pushSeg(outerSegs, outerTips[i], frontHubPts[i], ridgeR);
    pushSeg(outerSegs, outerTips[i], backHubPts[i], ridgeR);
    // 前后微框边棱
    const next = (i + 1) % 8;
    pushSeg(innerSegs, frontHubPts[i], frontHubPts[next], 0.0085);
    pushSeg(innerSegs, backHubPts[i], backHubPts[next], 0.0085);
  }

  // 2. 中层交错 8 芒细金丝骨（旋转 22.5° 错落嵌入，构成双层交错珠宝星芒）
  const midTips: THREE.Vector3[] = [];
  const midValleys: THREE.Vector3[] = [];
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2 + Math.PI / 2 + Math.PI / 8;
    const rTip = i % 2 === 0 ? 0.56 : 0.44;
    const zOff = i % 2 === 0 ? 0.042 : -0.042;
    midTips.push(new THREE.Vector3(Math.cos(ang) * rTip, Math.sin(ang) * rTip, zOff));

    const vAng = ang + Math.PI / 8;
    midValleys.push(new THREE.Vector3(Math.cos(vAng) * 0.165, Math.sin(vAng) * 0.165, -zOff * 0.5));
  }
  for (let i = 0; i < 8; i++) {
    const prevVal = midValleys[(i + 7) % 8];
    const nextVal = midValleys[i];
    pushSeg(outerSegs, prevVal, midTips[i], 0.0102);
    pushSeg(outerSegs, midTips[i], nextVal, 0.0102);
    // 细金丝网线将中层星尖与外层相邻星谷斜向织连
    pushSeg(innerSegs, outerValleys[i], midTips[i], 0.0076);
    pushSeg(innerSegs, outerValleys[(i + 1) % 8], midTips[i], 0.0076);
  }

  // 3. 纤细双层菱形内框 + 精密星芒网线（通透见黑，框护中心暖白钻心）
  const outerDiamond = [
    new THREE.Vector3(0, 0.44, 0),
    new THREE.Vector3(0.35, 0, 0),
    new THREE.Vector3(0, -0.44, 0),
    new THREE.Vector3(-0.35, 0, 0),
  ];
  const innerDiamond = [
    new THREE.Vector3(0, 0.25, 0),
    new THREE.Vector3(0.20, 0, 0),
    new THREE.Vector3(0, -0.25, 0),
    new THREE.Vector3(-0.20, 0, 0),
  ];
  for (let i = 0; i < 4; i++) {
    const next = (i + 1) % 4;
    pushSeg(innerSegs, outerDiamond[i], outerDiamond[next], 0.0102);
    pushSeg(innerSegs, innerDiamond[i], innerDiamond[next], 0.0086);
    // 菱角前后双翼细拉丝
    const diagTip = outerTips[i * 2 + 1];
    pushSeg(innerSegs, outerDiamond[i], diagTip, 0.0074);
    pushSeg(innerSegs, outerDiamond[next], diagTip, 0.0074);
  }

  // 8 条精致内辐射星芒筋（从内钻托外缘连至各主/次星尖，中心留白给钻心）
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2 + Math.PI / 2;
    const innerStart = new THREE.Vector3(Math.cos(ang) * 0.14, Math.sin(ang) * 0.14, 0);
    pushSeg(innerSegs, innerStart, outerTips[i], 0.0072);
  }

  return {
    outerWire: createFiligreeSegmentsGeometry(outerSegs, 6),
    innerFiligree: createFiligreeSegmentsGeometry(innerSegs, 6),
  };
}

/**
 * 水晶球粒子树 · 3.3 高定视觉精修装饰与视觉锚点系统：
 * 1. 圣树内部极柔和深松绿暖金微晕（alpha ~0.10，托起厚重体积感而不发雾）
 * 2. 24 颗小巧精致「1956 复古吹制半透明宝石玻璃球」（半径 0.087~0.104，嵌于松枝中深层，4 主题动态四色零硬编码）
 * 3. 152 颗极精致微型切面真钻（0.036~0.046，隐于松针深处随视角闪耀金属清漆反光）
 * 4. 精工镂空金丝几何伯利恒顶星（双层交错 8 芒金丝骨架 + 几何星芒网线 + 纤细菱形内框 + 高亮暖白钻心 + 锐利水平/垂直星针 + 树顶汇聚金砂过渡）
 */
export class SnowGlobeAccents {
  readonly group = new THREE.Group();
  readonly topStarGroup = new THREE.Group();

  private readonly coreGlowMesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;

  // 24 颗复古吹制宝石玻璃球（按 4 动态主题色槽分组，各享同色系通透内发光与高光泽清漆）
  private readonly ornamentBallGeom: THREE.SphereGeometry;
  private readonly ornamentMeshes: Array<THREE.InstancedMesh<THREE.SphereGeometry, THREE.MeshPhysicalMaterial>> = [];
  private readonly ornamentCapMesh: THREE.InstancedMesh<THREE.CylinderGeometry, THREE.MeshPhysicalMaterial>;
  private readonly ornamentMetas: OrnamentMeta[] = [];
  private readonly ornamentCount = 24;

  private readonly crystalMesh: THREE.InstancedMesh<THREE.OctahedronGeometry, THREE.MeshPhysicalMaterial>;
  private readonly crystalMetas: CrystalMeta[] = [];
  private readonly crystalCount = 152;

  private readonly starOuterWireMesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshPhysicalMaterial>;
  private readonly starFiligreeMesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshPhysicalMaterial>;
  private readonly starCoreMesh: THREE.Mesh<THREE.OctahedronGeometry, THREE.MeshPhysicalMaterial>;
  private readonly starNeckPoints: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly starFlareMesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly crownBeamMesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly starShockMesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;

  private readonly tmpMatrix = new THREE.Matrix4();
  private readonly tmpPos = new THREE.Vector3();
  private readonly tmpQuat = new THREE.Quaternion();
  private readonly tmpEuler = new THREE.Euler();
  private readonly tmpScale = new THREE.Vector3();
  private readonly tmpColor = new THREE.Color();

  constructor(theme: SnowGlobeThemeEngine) {
    this.group.name = 'SnowGlobeAccents';

    this.coreGlowMesh = this.buildTreeCoreGlow(theme);
    this.coreGlowMesh.userData.ignoreAO = true;
    this.group.add(this.coreGlowMesh);

    const ornamentParts = this.buildVintageGlassOrnaments(theme);
    this.ornamentBallGeom = ornamentParts.ballGeom;
    this.ornamentMeshes = ornamentParts.ballMeshes;
    this.ornamentCapMesh = ornamentParts.capMesh;
    for (const m of this.ornamentMeshes) {
      m.userData.ignoreAO = true;
      this.group.add(m);
    }
    this.ornamentCapMesh.userData.ignoreAO = true;
    this.group.add(this.ornamentCapMesh);

    this.crystalMesh = this.buildMicroCrystals(theme);
    this.crystalMesh.userData.ignoreAO = true;
    this.group.add(this.crystalMesh);

    const starParts = this.buildHollowTopStar(theme);
    this.starOuterWireMesh = starParts.outerWire;
    this.starFiligreeMesh = starParts.filigree;
    this.starCoreMesh = starParts.core;
    this.starNeckPoints = starParts.neckPoints;
    this.starFlareMesh = starParts.flare;
    this.crownBeamMesh = starParts.beam;
    this.starShockMesh = starParts.shock;

    this.topStarGroup.position.set(0, 6.08, 0);
    this.topStarGroup.userData.ignoreAO = true;
    this.group.add(this.topStarGroup);
  }

  /**
   * 圣树内部体积星云光芯：赋予粒子树深邃厚重的灵魂发光核心，彻底消除镂空单薄感。
   */
  private buildTreeCoreGlow(theme: SnowGlobeThemeEngine): THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> {
    const geom = new THREE.ConeGeometry(3.85, 10.9, 40, 18, true);
    const c = theme.colors;
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.FrontSide,
      uniforms: {
        uTime: { value: 0 },
        uCoreColor: { value: c.treeCoreGlow.clone() },
        uAccentColor: { value: c.particlePrimary.clone() },
        uOpacity: { value: 1.0 },
        uClimb: { value: 1.0 },
        uBreathWaveY: { value: -0.3 },
        uPulseIntensity: { value: 0.0 },
        uSoften: { value: 0.0 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        varying vec3 vWorldNormal;
        varying vec3 vWorldPos;
        void main() {
          vUv = uv;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          vWorldNormal = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform vec3 uCoreColor;
        uniform vec3 uAccentColor;
        uniform float uOpacity;
        uniform float uClimb;
        uniform float uBreathWaveY;
        uniform float uPulseIntensity;
        uniform float uSoften;
        varying vec2 vUv;
        varying vec3 vWorldNormal;
        varying vec3 vWorldPos;

        float hash21(vec2 p) {
          p = fract(p * vec2(127.1, 311.7));
          p += dot(p, p + 34.5);
          return fract(p.x * p.y);
        }
        float noise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
            mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
            f.y
          );
        }

        void main() {
          if (uOpacity < 0.005) discard;
          float h = vUv.y; // 0=底, 1=顶
          float reveal = 1.0 - smoothstep(uClimb - 0.12, uClimb + 0.02, h);
          if (reveal < 0.004) discard;

          // 中央浓厚、边缘平滑归零（彻底避免出现任何生硬几何锥体边线）
          vec3 toCam = cameraPosition - vWorldPos;
          float camDist = length(toCam);
          vec3 viewDir = toCam / max(0.001, camDist);
          float ndotv = clamp(abs(dot(normalize(vWorldNormal), viewDir)), 0.0, 1.0);
          float softCenter = pow(ndotv, 1.85);

          float vertFade = smoothstep(0.0, 0.20, h) * (1.0 - smoothstep(0.78, 1.0, h));
          float n1 = noise(vec2(vUv.x * 6.0 + uTime * 0.14, h * 4.2 - uTime * 0.36));
          float n2 = noise(vec2(vUv.x * 11.0 - uTime * 0.18, h * 7.5 - uTime * 0.52));
          float wisps = 0.66 + 0.34 * (n1 * 0.6 + n2 * 0.4);

          float waveDist = abs(h - uBreathWaveY);
          float breathBoost = exp(-waveDist * waveDist * 22.0) * 0.55;
          // 远距柔光支撑：镜头拉远时适度加强深冷杉树芯体量，确保远景树影依旧饱满挺拔
          float distSupport = mix(0.92, 1.42, smoothstep(14.0, 36.0, camDist));

          float intensity = softCenter * vertFade * wisps * reveal * (0.28 + breathBoost * 0.16 + uPulseIntensity * 0.14)
            * distSupport * uOpacity * (1.0 - uSoften * 0.62);
          if (intensity < 0.003) discard;

          vec3 col = mix(uCoreColor, uAccentColor, smoothstep(0.42, 0.94, h) * 0.24 + breathBoost * 0.22);
          // AdditiveBlending (SRC_ALPHA, ONE)：单次线性输出杜绝 alpha² 归零，严格封顶不触发泛白
          gl_FragColor = vec4(min(col * intensity, vec3(0.24)), 1.0);
        }
      `,
    });

    const mesh = new THREE.Mesh(geom, mat);
    mesh.position.y = 0.15;
    mesh.renderOrder = 1;
    return mesh;
  }

  /**
   * 精准回归 24 颗「1956 复古吹制半透明宝石玻璃球」（半径 0.087~0.104，嵌于松枝中深层）：
   * 分为 4 个动态主题色组（各 6 颗），全部实时绑定 SnowGlobeThemeEngine.colors 的 4 个动态球色槽，
   * 每组拥有专属同色系微弱宝石内发光 + 高光泽 clearcoat 玻璃质感，并配微缩金丝小挂帽。
   */
  private buildVintageGlassOrnaments(theme: SnowGlobeThemeEngine) {
    const baseRadius = 0.095;
    const ballGeom = new THREE.SphereGeometry(baseRadius, 22, 16);
    const c = theme.colors;
    const slotColors = [c.ornamentGold, c.ornamentGem, c.ornamentAccentA, c.ornamentAccentB] as const;

    const perSlot = this.ornamentCount / 4; // 6 颗 / 色
    const ballMeshes: Array<THREE.InstancedMesh<THREE.SphereGeometry, THREE.MeshPhysicalMaterial>> = [];

    for (let s = 0; s < 4; s++) {
      const slotCol = slotColors[s];
      const mat = new THREE.MeshPhysicalMaterial({
        color: slotCol.clone(),
        emissive: slotCol.clone(),
        emissiveIntensity: 0.24,
        metalness: 0.16,
        roughness: 0.07,
        clearcoat: 1.0,
        clearcoatRoughness: 0.03,
        reflectivity: 1.0,
        ior: 1.52,
        transparent: true,
        opacity: 0.87,
      });
      const inst = new THREE.InstancedMesh(ballGeom, mat, perSlot);
      inst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      inst.renderOrder = 3;
      ballMeshes.push(inst);
    }

    // 微缩古典金丝球顶小挂帽（24 枚共享 1 个 InstancedMesh）
    const capGeom = new THREE.CylinderGeometry(0.019, 0.025, 0.028, 10);
    const capMat = new THREE.MeshPhysicalMaterial({
      color: c.ornamentGold.clone(),
      emissive: c.starHalo.clone(),
      emissiveIntensity: 0.20,
      metalness: 0.94,
      roughness: 0.14,
      clearcoat: 0.8,
    });
    const capMesh = new THREE.InstancedMesh(capGeom, capMat, this.ornamentCount);
    capMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    capMesh.renderOrder = 3;

    const GOLDEN_ANGLE = 2.399963229728653;
    const slotCounters = [0, 0, 0, 0];

    for (let i = 0; i < this.ornamentCount; i++) {
      // 由下而上面积加权分布于树冠主体 [0.09 .. 0.83]，绝不堆在树顶或悬空树外
      const frac = (i + 0.5) / this.ornamentCount;
      const normHeight = 0.09 + (1.0 - Math.pow(1.0 - frac, 0.78)) * 0.74;
      const y = -5.42 + normHeight * 11.12;
      const coneR = Math.pow(1.0 - normHeight, 1.04) * 4.86 + 0.16;

      // 黄金角错落环绕，且严格嵌在松枝中深层（0.64 ~ 0.83 倍树冠半径），隐约透出复古宝石光彩
      const angle = i * GOLDEN_ANGLE + 0.42 + Math.sin(i * 1.7) * 0.18;
      const depthLayer = 0.64 + (((i * 31) % 13) / 12) * 0.19;
      const r = coneR * depthLayer;

      // 半径精准收敛至 0.087 ~ 0.104（0.095 * [0.92 .. 1.09]）
      const baseScale = (0.92 + (((i * 17) % 9) / 8) * 0.17) * (1.0 - normHeight * 0.08);
      const colorSlot = (i % 4) as 0 | 1 | 2 | 3;
      const slotIndex = slotCounters[colorSlot]++;

      this.ornamentMetas.push({
        x: Math.cos(angle) * r,
        y,
        z: Math.sin(angle) * r,
        normHeight,
        phase: i * 2.13,
        radius: baseRadius * baseScale,
        baseScale,
        colorSlot,
        slotIndex,
      });
    }

    return { ballGeom, ballMeshes, capMesh };
  }

  private buildMicroCrystals(
    theme: SnowGlobeThemeEngine
  ): THREE.InstancedMesh<THREE.OctahedronGeometry, THREE.MeshPhysicalMaterial> {
    // 极精致微型切面真钻（实际半径精确收敛至 0.036~0.046，隐藏在松针深处随视角闪耀金属清漆反光）
    const geom = new THREE.OctahedronGeometry(0.042, 0);
    geom.scale(0.86, 1.38, 0.86);

    const c = theme.colors;
    const mat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      emissive: c.crystalEmissive.clone(),
      emissiveIntensity: 0.18,
      metalness: 0.94,
      roughness: 0.09,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      flatShading: true,
    });

    const mesh = new THREE.InstancedMesh(geom, mat, this.crystalCount);
    const GOLDEN_ANGLE = 2.399963229728653;

    for (let i = 0; i < this.crystalCount; i++) {
      const frac = i / (this.crystalCount - 1);
      const normHeight = 0.04 + (1 - Math.pow(1 - frac, 0.72)) * 0.88;
      const y = -5.42 + normHeight * 11.10;
      const coneR = Math.pow(1 - normHeight, 1.03) * 4.90 + 0.18;
      const onRibbon = i % 2 === 0;
      const angle = onRibbon
        ? normHeight * Math.PI * 2 * 4.50 + (i % 4 === 0 ? 0 : Math.PI) + (((i * 19) % 9) - 4) * 0.06
        : i * GOLDEN_ANGLE * 2.0 + Math.sin(normHeight * 12.0) * 0.25;
      const r = onRibbon
        ? coneR * (0.98 + ((i * 23) % 7) * 0.008)
        : coneR * (0.84 + ((i * 37) % 11) * 0.016);

      const isSecondary = i % 3 === 1;
      this.crystalMetas.push({
        x: Math.cos(angle) * r,
        y,
        z: Math.sin(angle) * r,
        normHeight,
        phase: i * 1.618,
        baseScale: (0.86 + ((i * 29) % 10) * 0.025) * (1.0 - normHeight * 0.12),
        rotSpeed: (i % 2 === 0 ? 1 : -1) * (0.62 + ((i * 13) % 7) * 0.12),
        isSecondary,
      });

      this.tmpColor.copy(isSecondary ? c.crystalSecondary : c.crystalPrimary);
      mesh.setColorAt(i, this.tmpColor);
    }

    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.renderOrder = 4;
    return mesh;
  }

  private buildHollowTopStar(theme: SnowGlobeThemeEngine) {
    const c = theme.colors;
    const { outerWire: outerWireGeom, innerFiligree: innerFiligreeGeom } = createFiligreeBethlehemGeometries();

    // 1. 外中双层交错 8 芒精工镂空金丝骨架（通透见黑、线条锐利如珠宝金丝工艺，无任何实心贴片）
    const outerWireMat = new THREE.MeshPhysicalMaterial({
      color: c.starCore.clone(),
      emissive: c.starHalo.clone(),
      emissiveIntensity: 0.72,
      metalness: 0.94,
      roughness: 0.10,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
    });
    const outerWire = new THREE.Mesh(outerWireGeom, outerWireMat);
    outerWire.renderOrder = 5;
    outerWire.userData.ignoreAO = true;
    this.topStarGroup.add(outerWire);

    // 2. 内嵌精致几何星芒网线 + 纤细菱形内框（暖白金高光拉丝）
    const filigreeMat = new THREE.MeshPhysicalMaterial({
      color: c.starCore.clone(),
      emissive: c.starCore.clone(),
      emissiveIntensity: 0.84,
      metalness: 0.90,
      roughness: 0.12,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
    });
    const filigree = new THREE.Mesh(innerFiligreeGeom, filigreeMat);
    filigree.renderOrder = 5;
    filigree.userData.ignoreAO = true;
    this.topStarGroup.add(filigree);

    // 3. 中心高亮度暖白切割钻心（小巧锐利，绝不遮糊外围金丝菱框）
    const coreGeom = new THREE.OctahedronGeometry(0.115, 0);
    coreGeom.scale(0.86, 1.18, 0.86);
    const coreMat = new THREE.MeshPhysicalMaterial({
      color: c.starCore.clone(),
      emissive: c.starCore.clone(),
      emissiveIntensity: 1.32,
      metalness: 0.24,
      roughness: 0.05,
      flatShading: true,
    });
    const core = new THREE.Mesh(coreGeom, coreMat);
    core.renderOrder = 5;
    core.userData.ignoreAO = true;
    this.topStarGroup.add(core);

    // 4. 树顶与顶星之间的细碎汇聚金砂过渡微粒（y ∈ [-0.88..-0.06]，消除顶星硬插树顶的割裂感）
    const neckCount = 76;
    const neckPos = new Float32Array(neckCount * 3);
    const neckMeta = new Float32Array(neckCount * 3); // x: size, y: phase, z: heightU
    let seed = 19561231;
    const rand = (): number => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    for (let i = 0; i < neckCount; i++) {
      const uH = rand(); // 0=树尖下缘, 1=紧贴顶星下尖
      const y = -0.88 + Math.pow(uH, 0.90) * 0.82;
      const maxR = (1.0 - uH * 0.80) * 0.28 + 0.022;
      const r = maxR * (0.20 + Math.pow(rand(), 0.72) * 0.85);
      const ang = uH * Math.PI * 2 * 2.4 + rand() * Math.PI * 2;
      neckPos[i * 3] = Math.cos(ang) * r;
      neckPos[i * 3 + 1] = y;
      neckPos[i * 3 + 2] = Math.sin(ang) * r;
      neckMeta[i * 3] = 0.55 + Math.pow(rand(), 1.5) * 0.78;
      neckMeta[i * 3 + 1] = rand() * Math.PI * 2;
      neckMeta[i * 3 + 2] = uH;
    }
    const neckGeom = new THREE.BufferGeometry();
    neckGeom.setAttribute('position', new THREE.BufferAttribute(neckPos, 3));
    neckGeom.setAttribute('aMeta', new THREE.BufferAttribute(neckMeta, 3));
    const neckMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
        uRibbonColor: { value: c.particleRibbon.clone() },
        uCoreColor: { value: c.starCore.clone() },
        uOpacity: { value: 1.0 },
      },
      vertexShader: /* glsl */ `
        attribute vec3 aMeta;
        uniform float uTime;
        uniform float uPixelRatio;
        varying float vTwinkle;
        varying float vHeightU;

        void main() {
          vec3 pos = position;
          float phase = aMeta.y;
          float uH = aMeta.z;
          float swirl = uTime * (0.55 + uH * 0.35);
          float cs = cos(swirl);
          float sn = sin(swirl);
          pos.xz = mat2(cs, -sn, sn, cs) * pos.xz;
          pos.y += sin(uTime * 1.8 + phase) * 0.025;

          vTwinkle = 0.58 + 0.42 * sin(uTime * 2.6 + phase * 3.0);
          vHeightU = uH;
          vec4 mv = modelViewMatrix * vec4(pos, 1.0);
          float dist = max(4.5, -mv.z);
          float ptSize = aMeta.x * uPixelRatio * pow(21.0 / dist, 0.56) * 2.35;
          gl_PointSize = clamp(ptSize, 2.0 * uPixelRatio, 5.8 * uPixelRatio);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uRibbonColor;
        uniform vec3 uCoreColor;
        uniform float uOpacity;
        varying float vTwinkle;
        varying float vHeightU;

        void main() {
          vec2 p = gl_PointCoord - 0.5;
          float d = length(p);
          if (d >= 0.48) discard;
          float radialZero = smoothstep(0.48, 0.18, d);
          float core = exp(-d * d * 24.0);
          float halo = exp(-d * d * 9.5) * 0.30 * radialZero;
          float intensity = clamp((core * 0.86 + halo) * vTwinkle * uOpacity * 0.85, 0.0, 1.05);
          if (intensity < 0.004) discard;
          vec3 col = mix(uRibbonColor, uCoreColor, 0.35 + vHeightU * 0.52);
          gl_FragColor = vec4(col * intensity, 1.0);
        }
      `,
    });
    const neckPoints = new THREE.Points(neckGeom, neckMat);
    neckPoints.renderOrder = 4;
    neckPoints.userData.ignoreAO = true;
    this.topStarGroup.add(neckPoints);

    // 5. 极锐利水平宽银幕光针 + 垂直纤细星针 + 适度暖白钻心辉光（绝不糊成白团，清楚露出金丝几何结构）
    const flareMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: {
        uTime: { value: 0 },
        uCoreColor: { value: c.starCore.clone() },
        uHaloColor: { value: c.starHalo.clone() },
        uIntensity: { value: 1.0 },
        uAnamorphicBoost: { value: 0.0 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          vec4 mvCenter = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
          vec2 scale = vec2(
            length(vec3(modelMatrix[0].x, modelMatrix[0].y, modelMatrix[0].z)),
            length(vec3(modelMatrix[1].x, modelMatrix[1].y, modelMatrix[1].z))
          );
          mvCenter.xy += position.xy * scale;
          gl_Position = projectionMatrix * mvCenter;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform vec3 uCoreColor;
        uniform vec3 uHaloColor;
        uniform float uIntensity;
        uniform float uAnamorphicBoost;
        varying vec2 vUv;

        void main() {
          vec2 p = (vUv - 0.5) * 2.0;
          // 宽高比补偿（Plane 为 10.6 x 5.6）
          vec2 qIso = vec2(p.x * 1.89, p.y);
          float dIso = length(qIso);

          // 1. 极锐利水平宽银幕 Anamorphic 光针（纤如刀锋，加冕瞬间拉长）
          float anamWidth = mix(2.55, 1.10, clamp(uAnamorphicBoost, 0.0, 1.0));
          float anamSharp = exp(-abs(p.y) * 96.0) * exp(-abs(p.x) * anamWidth);
          float anamSoft = exp(-abs(p.y) * 28.0) * exp(-abs(p.x) * (anamWidth * 1.30)) * (0.075 + uAnamorphicBoost * 0.22);

          // 2. 极纤细垂直星针 + 克制 45° 斜芒
          float rayV = exp(-abs(qIso.x) * 64.0) * exp(-abs(qIso.y) * 1.68);
          vec2 d45 = vec2(qIso.x + qIso.y, qIso.x - qIso.y) * 0.70710678;
          float diag1 = exp(-abs(d45.y) * 66.0) * exp(-abs(d45.x) * 4.4);
          float diag2 = exp(-abs(d45.x) * 66.0) * exp(-abs(d45.y) * 4.4);

          // 3. 紧致暖白钻心 + 适度柔和核心辉晕（绝不糊成白团，清澈显露镂空金丝骨架）
          float pinCore = exp(-dIso * dIso * 76.0) * 0.46;
          float midGlow = exp(-dIso * dIso * 14.5) * 0.062;
          float breathe = 0.92 + 0.08 * sin(uTime * 2.3);

          float rays = anamSharp * (0.82 + uAnamorphicBoost * 0.65) + anamSoft + rayV * 0.72 + (diag1 + diag2) * 0.26;
          float total = (rays + pinCore + midGlow) * breathe * uIntensity;
          float edgeFade = smoothstep(1.0, 0.78, abs(p.x)) * smoothstep(1.0, 0.78, abs(p.y));
          float alpha = clamp(total * edgeFade, 0.0, 0.92);
          if (alpha < 0.003) discard;

          vec3 col = mix(uHaloColor, uCoreColor, clamp(pinCore * 1.65 + anamSharp * 0.85 + rayV * 0.70, 0.0, 1.0));
          gl_FragColor = vec4(col * alpha * 0.92, alpha);
        }
      `,
    });
    const flare = new THREE.Mesh(new THREE.PlaneGeometry(10.6, 5.6), flareMat);
    flare.renderOrder = 6;
    flare.userData.ignoreAO = true;
    this.topStarGroup.add(flare);

    // 5. 直通星穹的圣光天柱（加冕瞬间破空唤醒漫天极光，常驻化为一缕诗意微光）
    const beamMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: {
        uTime: { value: 0 },
        uCoreColor: { value: c.starCore.clone() },
        uHaloColor: { value: c.starHalo.clone() },
        uIntensity: { value: 0.25 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          // 圆柱轴向公告牌：始终水平面向相机，保持垂直指向天顶
          vec4 mvCenter = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
          vec2 scale = vec2(
            length(vec3(modelMatrix[0].x, modelMatrix[0].y, modelMatrix[0].z)),
            length(vec3(modelMatrix[1].x, modelMatrix[1].y, modelMatrix[1].z))
          );
          mvCenter.x += position.x * scale.x;
          mvCenter.y += position.y * scale.y;
          gl_Position = projectionMatrix * mvCenter;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform vec3 uCoreColor;
        uniform vec3 uHaloColor;
        uniform float uIntensity;
        varying vec2 vUv;

        void main() {
          if (uIntensity < 0.004) discard;
          float x = (vUv.x - 0.5) * 2.0;
          float y = vUv.y; // 0=顶星处, 1=高空星穹
          float spread = mix(0.28, 0.95, y);
          float core = exp(-pow(x / (spread * 0.34), 2.0));
          float halo = exp(-pow(x / spread, 2.0)) * 0.42;
          float riseStream = 0.78 + 0.22 * sin(y * 18.0 - uTime * 3.8 + x * 6.0);
          float vertFade = smoothstep(0.0, 0.08, y) * pow(max(0.0, 1.0 - y), 1.65);

          float alpha = clamp((core * 0.72 + halo) * riseStream * vertFade * uIntensity, 0.0, 0.92);
          if (alpha < 0.003) discard;
          vec3 col = mix(uHaloColor, uCoreColor, clamp(core * 0.85, 0.0, 1.0));
          gl_FragColor = vec4(col * alpha, alpha);
        }
      `,
    });
    const beamGeom = new THREE.PlaneGeometry(3.4, 22.0);
    beamGeom.translate(0, 10.6, 0);
    const beam = new THREE.Mesh(beamGeom, beamMat);
    beam.renderOrder = 5;
    beam.userData.ignoreAO = true;
    this.topStarGroup.add(beam);

    // 6. 出场顶星点亮瞬间向外横扫星穹的三重超新星冲击波环（Billboard，尺寸 18×18）
    const shockMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: {
        uColor: { value: c.starCore.clone() },
        uAccentColor: { value: c.starHalo.clone() },
        uProgress: { value: 0 },
        uStrength: { value: 0 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          vec4 mvCenter = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
          vec2 scale = vec2(
            length(vec3(modelMatrix[0].x, modelMatrix[0].y, modelMatrix[0].z)),
            length(vec3(modelMatrix[1].x, modelMatrix[1].y, modelMatrix[1].z))
          );
          mvCenter.xy += position.xy * scale;
          gl_Position = projectionMatrix * mvCenter;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        uniform vec3 uAccentColor;
        uniform float uProgress;
        uniform float uStrength;
        varying vec2 vUv;

        void main() {
          if (uStrength < 0.002) discard;
          vec2 p = (vUv - 0.5) * 2.0;
          float r = length(p);
          if (r > 1.0) discard;

          float ang = atan(p.y, p.x);
          float rayShimmer = 0.82 + 0.18 * sin(ang * 8.0);
          float ringR = mix(0.04, 0.96, uProgress);
          float ringMain = exp(-pow((r - ringR) * 18.0, 2.0));
          float ringEcho = exp(-pow((r - ringR * 0.72) * 16.0, 2.0)) * 0.56;
          float ringHalo = exp(-pow((r - ringR * 0.88) * 6.5, 2.0)) * 0.28;
          float centerFlash = exp(-r * r * 14.0) * pow(max(0.0, 1.0 - uProgress), 2.0) * 0.95;
          float fade = (1.0 - smoothstep(0.62, 1.0, uProgress)) * uStrength;

          float alpha = clamp((ringMain + ringEcho + ringHalo) * rayShimmer * fade * 0.95 + centerFlash * uStrength, 0.0, 1.0);
          if (alpha < 0.002) discard;
          vec3 col = mix(uAccentColor, uColor, clamp(ringMain + centerFlash, 0.0, 1.0));
          gl_FragColor = vec4(col * alpha * 1.15, alpha);
        }
      `,
    });
    const shock = new THREE.Mesh(new THREE.PlaneGeometry(18.0, 18.0), shockMat);
    shock.renderOrder = 7;
    shock.visible = false;
    shock.userData.ignoreAO = true;
    this.topStarGroup.add(shock);

    return { outerWire, filigree, core, neckPoints, flare, beam, shock };
  }

  update(params: AccentsUpdateParams): void {
    const {
      elapsed,
      theme,
      treeWeight,
      entranceProgress,
      spiralClimbProgress,
      breathWaveHeight,
      starShockProgress,
      starShockStrength,
    } = params;
    const c = theme.colors;
    const pulse = theme.getPulse();
    const soften = 1 - theme.letterSoften * 0.68;
    const climb = spiralClimbProgress !== undefined
      ? THREE.MathUtils.clamp(spiralClimbProgress, 0, 1)
      : THREE.MathUtils.clamp((entranceProgress - 0.14) / 0.52, 0, 1);

    const visibleWeight = THREE.MathUtils.clamp(treeWeight, 0, 1);
    const showAccents = visibleWeight > 0.015;
    this.group.visible = showAccents;
    if (!showAccents) return;

    // 1. 圣树内部深邃体积宝石暗芯同步
    const coreU = this.coreGlowMesh.material.uniforms;
    coreU.uTime.value = elapsed;
    (coreU.uCoreColor.value as THREE.Color).copy(c.treeCoreGlow);
    (coreU.uAccentColor.value as THREE.Color).copy(c.particlePrimary);
    coreU.uOpacity.value = visibleWeight * (0.96 + starShockStrength * 0.35);
    coreU.uClimb.value = climb;
    coreU.uBreathWaveY.value = breathWaveHeight;
    coreU.uPulseIntensity.value = pulse.intensity;
    coreU.uSoften.value = theme.letterSoften;

    // 1b. 更新 24 颗复古吹制半透明宝石玻璃球（100% 实时读取主题 4 动态球色槽，零硬编码）
    const slotColors = [c.ornamentGold, c.ornamentGem, c.ornamentAccentA, c.ornamentAccentB] as const;
    for (let s = 0; s < 4; s++) {
      const mat = this.ornamentMeshes[s].material;
      mat.color.copy(slotColors[s]);
      mat.emissive.copy(slotColors[s]);
      if (pulse.intensity > 0.01) {
        mat.emissive.lerp(pulse.color, pulse.intensity * 0.45);
      }
      mat.emissiveIntensity = (0.32 + starShockStrength * 0.24 + pulse.intensity * 0.22) * soften;
      mat.opacity = 0.87 * (1 - theme.letterSoften * 0.36);
    }
    const capMat = this.ornamentCapMesh.material;
    capMat.color.copy(c.ornamentGold);
    capMat.emissive.copy(c.starHalo);
    capMat.emissiveIntensity = (0.20 + pulse.intensity * 0.16) * soften;

    for (let i = 0; i < this.ornamentCount; i++) {
      const m = this.ornamentMetas[i];
      const appearU = THREE.MathUtils.clamp((climb - m.normHeight * 0.90 + 0.02) / 0.14, 0, 1);
      const pop = appearU >= 1 ? 1 : appearU <= 0 ? 0 : 1 - Math.pow(1 - appearU, 3);
      const waveDist = Math.abs(m.normHeight - breathWaveHeight);
      const waveBoost = Math.exp(-waveDist * waveDist * 36.0);
      const scale = m.baseScale * visibleWeight * pop * (1.0 + waveBoost * 0.08 + pulse.intensity * 0.05);
      const swayY = Math.sin(elapsed * 1.15 + m.phase) * 0.016;

      this.tmpPos.set(m.x, m.y + swayY, m.z);
      this.tmpEuler.set(0, elapsed * 0.22 + m.phase, Math.sin(elapsed * 0.9 + m.phase) * 0.05);
      this.tmpQuat.setFromEuler(this.tmpEuler);
      this.tmpScale.setScalar(Math.max(0.0001, scale));
      this.tmpMatrix.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
      this.ornamentMeshes[m.colorSlot].setMatrixAt(m.slotIndex, this.tmpMatrix);

      // 金丝小挂帽紧贴球顶
      this.tmpPos.set(m.x, m.y + swayY + m.radius * visibleWeight * pop * 1.02, m.z);
      this.tmpMatrix.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
      this.ornamentCapMesh.setMatrixAt(i, this.tmpMatrix);
    }
    for (let s = 0; s < 4; s++) {
      this.ornamentMeshes[s].instanceMatrix.needsUpdate = true;
    }
    this.ornamentCapMesh.instanceMatrix.needsUpdate = true;

    // 2. 更新 152 颗极精致微型切面星钻（0.036~0.046，低自发光 + 金属清漆反光）
    const crystalMat = this.crystalMesh.material;
    crystalMat.emissive.copy(c.crystalEmissive);
    crystalMat.emissiveIntensity = (0.18 + starShockStrength * 0.20 + pulse.intensity * 0.16) * soften;

    for (let i = 0; i < this.crystalCount; i++) {
      const m = this.crystalMetas[i];
      const appearU = THREE.MathUtils.clamp((climb - m.normHeight * 0.92 + 0.02) / 0.12, 0, 1);
      const pop = appearU >= 1 ? 1 : appearU <= 0 ? 0 : 1 - Math.pow(1 - appearU, 3);

      const waveDist = Math.abs(m.normHeight - breathWaveHeight);
      const waveBoost = Math.exp(-waveDist * waveDist * 40.0);
      const twinkle = 0.90 + 0.14 * Math.sin(elapsed * 2.8 + m.phase) + waveBoost * 0.28 + pulse.intensity * 0.14;

      const s = m.baseScale * visibleWeight * pop * twinkle;
      this.tmpPos.set(m.x, m.y + Math.sin(elapsed * 1.6 + m.phase) * 0.024, m.z);
      this.tmpEuler.set(
        Math.sin(elapsed * 0.7 + m.phase) * 0.20,
        elapsed * m.rotSpeed + m.phase,
        Math.cos(elapsed * 0.55 + m.phase) * 0.16
      );
      this.tmpQuat.setFromEuler(this.tmpEuler);
      this.tmpScale.setScalar(Math.max(0.0001, s));
      this.tmpMatrix.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
      this.crystalMesh.setMatrixAt(i, this.tmpMatrix);

      this.tmpColor.copy(m.isSecondary ? c.crystalSecondary : c.crystalPrimary);
      if (waveBoost > 0.04) {
        this.tmpColor.lerp(c.particleSpark, waveBoost * 0.52);
      }
      this.crystalMesh.setColorAt(i, this.tmpColor);
    }
    this.crystalMesh.instanceMatrix.needsUpdate = true;
    if (this.crystalMesh.instanceColor) this.crystalMesh.instanceColor.needsUpdate = true;

    // 3. 更新精工镂空金丝几何伯利恒顶星（双层交错八芒金丝骨 + 几何网线 + 暖白钻心 + 树顶汇聚金砂 + 锐利星针）
    const starAppearU = THREE.MathUtils.clamp((entranceProgress - 0.675) / 0.105, 0, 1);
    const starPop = starAppearU >= 1
      ? 1
      : starAppearU <= 0
        ? 0
        : 1 - Math.pow(1 - starAppearU, 3.2) + Math.sin(starAppearU * Math.PI) * 0.28;
    const starScale = Math.max(0.0001, visibleWeight * starPop * (1 + starShockStrength * 0.32));
    this.topStarGroup.scale.setScalar(starScale);
    this.topStarGroup.visible = starScale > 0.01;
    this.topStarGroup.position.y = 6.08 + Math.sin(elapsed * 1.45) * 0.055;

    const starSpinY = elapsed * 0.42;
    this.starOuterWireMesh.rotation.y = starSpinY;
    this.starFiligreeMesh.rotation.y = starSpinY;
    this.starCoreMesh.rotation.y = -elapsed * 1.05;
    this.starCoreMesh.rotation.x = elapsed * 0.45;

    const outerWireMat = this.starOuterWireMesh.material;
    outerWireMat.color.copy(c.starCore);
    outerWireMat.emissive.copy(c.starHalo);
    if (pulse.intensity > 0.01) {
      outerWireMat.emissive.lerp(pulse.color, pulse.intensity * 0.55);
    }
    outerWireMat.emissiveIntensity = (0.72 + starShockStrength * 0.62 + pulse.intensity * 0.28) * soften;

    const filigreeMat = this.starFiligreeMesh.material;
    filigreeMat.color.copy(c.starCore);
    filigreeMat.emissive.copy(c.starCore);
    if (pulse.intensity > 0.01) {
      filigreeMat.emissive.lerp(pulse.color, pulse.intensity * 0.45);
    }
    filigreeMat.emissiveIntensity = (0.84 + starShockStrength * 0.68 + pulse.intensity * 0.25) * soften;

    const coreMat = this.starCoreMesh.material;
    coreMat.color.copy(c.starCore);
    coreMat.emissive.copy(c.starCore);
    coreMat.emissiveIntensity = (1.32 + starShockStrength * 0.78 + pulse.intensity * 0.30) * soften;

    // 树顶与顶星之间的汇聚金砂过渡微粒
    const neckU = this.starNeckPoints.material.uniforms;
    neckU.uTime.value = elapsed;
    (neckU.uRibbonColor.value as THREE.Color).copy(c.particleRibbon);
    (neckU.uCoreColor.value as THREE.Color).copy(c.starCore);
    neckU.uOpacity.value = visibleWeight * Math.min(1, starPop) * soften;

    // 极锐利水平宽银幕 + 垂直纤细光学星针
    const flareU = this.starFlareMesh.material.uniforms;
    flareU.uTime.value = elapsed;
    (flareU.uCoreColor.value as THREE.Color).copy(c.starCore);
    (flareU.uHaloColor.value as THREE.Color).copy(c.starHalo);
    flareU.uAnamorphicBoost.value = Math.min(1, starShockStrength * 1.1 + pulse.intensity * 0.35);
    flareU.uIntensity.value = (0.64 + starShockStrength * 0.62 + pulse.intensity * 0.22) * soften * visibleWeight * Math.min(1, starPop);

    // 圣光天柱：严格仅在顶星加冕爆发瞬间出现，常驻彻底归零
    const beamU = this.crownBeamMesh.material.uniforms;
    beamU.uTime.value = elapsed;
    (beamU.uCoreColor.value as THREE.Color).copy(c.starCore);
    (beamU.uHaloColor.value as THREE.Color).copy(c.starHalo);
    const beamStrength = starShockStrength * 0.72 * soften * visibleWeight * Math.min(1, starPop);
    beamU.uIntensity.value = beamStrength;
    this.crownBeamMesh.visible = beamStrength > 0.008;

    // 超新星冲击波环
    this.starShockMesh.visible = starShockStrength > 0.005;
    if (this.starShockMesh.visible) {
      const shockU = this.starShockMesh.material.uniforms;
      (shockU.uColor.value as THREE.Color).copy(c.starCore);
      (shockU.uAccentColor.value as THREE.Color).copy(c.starHalo);
      shockU.uProgress.value = starShockProgress;
      shockU.uStrength.value = starShockStrength * visibleWeight;
    }
  }

  dispose(): void {
    this.coreGlowMesh.geometry.dispose();
    this.coreGlowMesh.material.dispose();
    this.ornamentBallGeom.dispose();
    for (let s = 0; s < this.ornamentMeshes.length; s++) {
      this.ornamentMeshes[s].material.dispose();
    }
    this.ornamentCapMesh.geometry.dispose();
    this.ornamentCapMesh.material.dispose();
    this.crystalMesh.geometry.dispose();
    this.crystalMesh.material.dispose();
    this.starOuterWireMesh.geometry.dispose();
    this.starOuterWireMesh.material.dispose();
    this.starFiligreeMesh.geometry.dispose();
    this.starFiligreeMesh.material.dispose();
    this.starCoreMesh.geometry.dispose();
    this.starCoreMesh.material.dispose();
    this.starNeckPoints.geometry.dispose();
    this.starNeckPoints.material.dispose();
    this.starFlareMesh.geometry.dispose();
    this.starFlareMesh.material.dispose();
    this.crownBeamMesh.geometry.dispose();
    this.crownBeamMesh.material.dispose();
    this.starShockMesh.geometry.dispose();
    this.starShockMesh.material.dispose();
  }
}

export interface FinePhotoFrameRefs {
  group: THREE.Group;
  /** 1956 复古圣诞鎏金珠边 × 红丝带松枝典藏相框（聚焦或切至星河模式展开） */
  cardGroup: THREE.Group;
  /** 树上三层清透星辰记忆泡态（待机全隐照片，悬停柔化圆形显影） */
  orbGroup: THREE.Group;
  /** 记忆泡内悬浮星核组（钻石八面体 + 四芒星芒 + 4 粒环绕星尘） */
  starCoreGroup: THREE.Group;
  /** ① 外缘复古鎏金连珠阶梯边框材质 */
  frameMat: THREE.MeshPhysicalMaterial;
  /** ② 中层暖象牙米白内嵌边材质（哑光低反光防 Bloom 过曝） */
  matCardMat: THREE.MeshStandardMaterial;
  /** ③ 内口极细斜切鎏金内衬线材质 */
  filletMat: THREE.MeshPhysicalMaterial;
  /** ④ 四角复古圣诞立体装饰材质（左上/右上/左下丝绒蝴蝶结、金铃、松枝红果） */
  decorMats: THREE.MeshStandardMaterial[];
  /** ④-B 右上内角深黑曜金边圆形雪花徽章材质 */
  badgeMat: THREE.MeshStandardMaterial;
  /** ⑤ 底部居中复古黄铜铭牌（✦ MERRY CHRISTMAS ✦）材质 */
  plaqueMat: THREE.MeshPhysicalMaterial;
  /** ⑥ 纯净克制贴框微暖轮廓晕材质 */
  haloMat: THREE.ShaderMaterial;
  /** ⑥-B 外缘少量缓慢呼吸细碎微星闪光材质 */
  cornerSparkMat: THREE.ShaderMaterial;
  /** 高清照片本体材质（内凹装裱阴影 + 微润防眩玻璃微光） */
  photoMat: THREE.ShaderMaterial;
  /** 展框内部节点引用（用于聚焦时动态提升 renderOrder 防粒子穿脸） */
  haloMesh: THREE.Mesh;
  backMesh: THREE.Mesh;
  frameMesh: THREE.Mesh;
  matCardMesh: THREE.Mesh;
  filletMesh: THREE.Mesh;
  decorMeshes: THREE.Mesh[];
  badgeMesh: THREE.Mesh;
  plaqueMesh: THREE.Mesh;
  cornerSparkPoints: THREE.Points;
  /** 外框完整外轮廓尺寸（供宽容交互热区与视口自适应缩放使用） */
  frameOuterW: number;
  frameOuterH: number;
  /** ① 外壳层：清透 Fresnel 折射水晶微泡与弯月高光 */
  orbShellMat: THREE.ShaderMaterial;
  /** ② 星核层：微缩发光钻石八面体 + 四芒星芒 + 环绕星尘点 */
  diamondMesh: THREE.Mesh;
  diamondMat: THREE.ShaderMaterial;
  starFlareMesh: THREE.Mesh;
  starFlareMat: THREE.ShaderMaterial;
  orbitDustPoints: THREE.Points;
  orbitDustMat: THREE.ShaderMaterial;
  /** ③ 隐藏照片层：待机 opacity=0 完全隐藏，悬停圆形羽化柔和显影 */
  orbPhotoMesh: THREE.Mesh;
  orbPhotoMat: THREE.ShaderMaterial;
  orbShellMesh: THREE.Mesh;
  backMat: THREE.MeshStandardMaterial;
  photoMesh: THREE.Mesh;
  /** 统一稳定交互拾取面（避免双态变形瞬间丢失悬停） */
  hitMesh: THREE.Mesh;
}

// ============================================================================
// 1956 复古圣诞鎏金珠边相框 · 模块级懒加载共享纹理单例（重建相册时切勿 dispose）
// ============================================================================
let sharedLinenTexture: THREE.CanvasTexture | null = null;
let sharedBeadedGoldTextures: { colorMap: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } | null = null;
let sharedTopLeftDecorTexture: THREE.CanvasTexture | null = null;
let sharedTopRightDecorTexture: THREE.CanvasTexture | null = null;
let sharedBottomLeftDecorTexture: THREE.CanvasTexture | null = null;
let sharedSnowflakeBadgeTexture: THREE.CanvasTexture | null = null;
let sharedBrassPlaqueTexture: THREE.CanvasTexture | null = null;

function tileHash2D(ix: number, iy: number, period: number, seed: number): number {
  const x = ((ix % period) + period) % period;
  const y = ((iy % period) + period) % period;
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

function tileValueNoise(x: number, y: number, cell: number, period: number, seed: number): number {
  const fx = x / cell;
  const fy = y / cell;
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const tx = fx - x0;
  const ty = fy - y0;
  const sx = tx * tx * (3 - 2 * tx);
  const sy = ty * ty * (3 - 2 * ty);
  const pCells = Math.max(1, Math.round(period / cell));
  const v00 = tileHash2D(x0, y0, pCells, seed);
  const v10 = tileHash2D(x0 + 1, y0, pCells, seed);
  const v01 = tileHash2D(x0, y0 + 1, pCells, seed);
  const v11 = tileHash2D(x0 + 1, y0 + 1, pCells, seed);
  const a = v00 + (v10 - v00) * sx;
  const b = v01 + (v11 - v01) * sx;
  return a + (b - a) * sy;
}

/**
 * 模块级懒加载共享：256×256 无缝暖象牙细亚麻棉纸纹理（基底 #e9e0d0，100% 周期无缝平铺）。
 */
function getSharedLinenTexture(): THREE.CanvasTexture {
  if (sharedLinenTexture) return sharedLinenTexture;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const img = ctx.createImageData(size, size);
    const data = img.data;

    // 预计算每根经纱 / 纬纱的微弱手工粗细起伏（周期整除 256，保证 100% 无缝）
    const threadCount = size / 4; // 64 根纱线 / tile
    const warpTone = new Float32Array(threadCount);
    const weftTone = new Float32Array(threadCount);
    for (let i = 0; i < threadCount; i++) {
      warpTone[i] = (tileHash2D(i, 3, threadCount, 11) - 0.5) * 7.5;
      weftTone[i] = (tileHash2D(7, i, threadCount, 29) - 0.5) * 7.5;
    }

    for (let y = 0; y < size; y++) {
      const ty = y >> 2;
      const py = (y & 3) / 4;
      const weftArch = Math.sin(py * Math.PI); // 0 -> 1 -> 0 纱线横截面拱起
      const weftGroove = py === 0 ? -4.2 : 0.0;

      for (let x = 0; x < size; x++) {
        const tx = x >> 2;
        const px = (x & 3) / 4;
        const warpArch = Math.sin(px * Math.PI);
        const warpGroove = px === 0 ? -4.0 : 0.0;

        // 真实平纹交错（checkerboard over/under 经纬压挑）
        const overWarp = ((tx + ty) & 1) === 0;
        const weaveHeight = overWarp
          ? warpArch * 5.6 - (1 - weftArch) * 2.4 + warpTone[tx] * 0.72 + weftTone[ty] * 0.28
          : weftArch * 5.4 - (1 - warpArch) * 2.4 + weftTone[ty] * 0.72 + warpTone[tx] * 0.28;

        // 柔和棉纸云纹 + 极微纸纤维颗粒
        const cloud = (tileValueNoise(x, y, 32, size, 43) - 0.5) * 7.5
          + (tileValueNoise(x, y, 16, size, 71) - 0.5) * 4.5;
        const micro = (tileHash2D(x, y, size, 97) - 0.5) * 3.8;

        const delta = weaveHeight + (warpGroove + weftGroove) * 0.42 + cloud + micro;
        const idx = (y * size + x) * 4;
        // 基准暖象牙米白 #e5dbc8 (229, 219, 200)
        data[idx] = Math.min(244, Math.max(190, Math.round(229 + delta)));
        data[idx + 1] = Math.min(236, Math.max(180, Math.round(219 + delta * 0.96)));
        data[idx + 2] = Math.min(222, Math.max(162, Math.round(200 + delta * 0.90)));
        data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  tex.userData.sharedSingleton = true;
  sharedLinenTexture = tex;
  return tex;
}

/**
 * 模块级懒加载共享：512×128 1D 无缝复古鎏金连珠条带纹理对（colorMap + bumpMap）。
 * 每 tile 含 8 颗饱满圆珠（每 64px 一颗）与上下细压边金棱，四条边框按实际世界长度整数周期平铺，
 * 确保横图、竖图、方图四周的每一颗金珠均圆润等距、绝不拉扁。
 */
function getSharedBeadedGoldTextures(): { colorMap: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  if (sharedBeadedGoldTextures) return sharedBeadedGoldTextures;

  const w = 512;
  const h = 128;
  const beadCount = 8;
  const beadStep = w / beadCount; // 64px
  const beadR = 26.5;
  const cy = h * 0.5;

  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = w;
  colorCanvas.height = h;
  const cCtx = colorCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = w;
  bumpCanvas.height = h;
  const bCtx = bumpCanvas.getContext('2d');

  if (cCtx && bCtx) {
    // --- 颜色基底：古铜香槟金阶梯金属底色 + 上下细压边亮金棱与凹沟 ---
    const baseGrad = cCtx.createLinearGradient(0, 0, 0, h);
    baseGrad.addColorStop(0.0, '#7a5928');
    baseGrad.addColorStop(0.08, '#e8ce92');
    baseGrad.addColorStop(0.15, '#c49b4e');
    baseGrad.addColorStop(0.21, '#4c3312');
    baseGrad.addColorStop(0.27, '#7c5823');
    baseGrad.addColorStop(0.50, '#5a3d15');
    baseGrad.addColorStop(0.73, '#7a5722');
    baseGrad.addColorStop(0.79, '#483010');
    baseGrad.addColorStop(0.85, '#c8a055');
    baseGrad.addColorStop(0.92, '#edd49b');
    baseGrad.addColorStop(1.0, '#6e4e20');
    cCtx.fillStyle = baseGrad;
    cCtx.fillRect(0, 0, w, h);

    // 高度基底：上下两道细凸棱 + 中间深凹珠槽
    const bumpBase = bCtx.createLinearGradient(0, 0, 0, h);
    bumpBase.addColorStop(0.0, '#404040');
    bumpBase.addColorStop(0.09, '#d6d6d6');
    bumpBase.addColorStop(0.16, '#8a8a8a');
    bumpBase.addColorStop(0.22, '#181818');
    bumpBase.addColorStop(0.50, '#202020');
    bumpBase.addColorStop(0.78, '#181818');
    bumpBase.addColorStop(0.84, '#8a8a8a');
    bumpBase.addColorStop(0.91, '#d6d6d6');
    bumpBase.addColorStop(1.0, '#404040');
    bCtx.fillStyle = bumpBase;
    bCtx.fillRect(0, 0, w, h);

    // 逐颗绘制 8 颗立体圆珠（带珠间凹沟暗影、左上主高光与底部古铜反光）
    for (let i = 0; i < beadCount; i++) {
      const cx = (i + 0.5) * beadStep;

      // 珠底深邃投影沟
      const shadowGrad = cCtx.createRadialGradient(cx + 2, cy + 4, beadR * 0.4, cx, cy + 2, beadR * 1.18);
      shadowGrad.addColorStop(0.0, 'rgba(38, 22, 6, 0.78)');
      shadowGrad.addColorStop(0.75, 'rgba(42, 24, 8, 0.42)');
      shadowGrad.addColorStop(1.0, 'rgba(42, 24, 8, 0.0)');
      cCtx.fillStyle = shadowGrad;
      cCtx.beginPath();
      cCtx.arc(cx, cy + 2, beadR * 1.18, 0, Math.PI * 2);
      cCtx.fill();

      // 饱满立体香槟金珠本体（偏移高光营造真实球面明暗）
      const beadGrad = cCtx.createRadialGradient(
        cx - beadR * 0.30,
        cy - beadR * 0.34,
        beadR * 0.08,
        cx,
        cy,
        beadR
      );
      beadGrad.addColorStop(0.0, '#fff9e6');
      beadGrad.addColorStop(0.24, '#f3dba2');
      beadGrad.addColorStop(0.56, '#cfa558');
      beadGrad.addColorStop(0.84, '#8c6224');
      beadGrad.addColorStop(1.0, '#5a3a12');
      cCtx.fillStyle = beadGrad;
      cCtx.beginPath();
      cCtx.arc(cx, cy, beadR, 0, Math.PI * 2);
      cCtx.fill();

      // 底部微弱暖金环境回光弧
      const rimBounce = cCtx.createRadialGradient(cx + beadR * 0.2, cy + beadR * 0.42, 2, cx, cy, beadR);
      rimBounce.addColorStop(0.0, 'rgba(246, 218, 152, 0.32)');
      rimBounce.addColorStop(0.55, 'rgba(246, 218, 152, 0.0)');
      cCtx.fillStyle = rimBounce;
      cCtx.beginPath();
      cCtx.arc(cx, cy, beadR * 0.94, 0, Math.PI * 2);
      cCtx.fill();

      // 珠间细绞绳装饰小金桥
      const bridgeX = i * beadStep;
      const drawBridge = (bx: number) => {
        cCtx.fillStyle = '#b98f44';
        cCtx.beginPath();
        cCtx.ellipse(bx, cy, 4.2, 9.5, 0, 0, Math.PI * 2);
        cCtx.fill();
        cCtx.fillStyle = '#f2da9f';
        cCtx.beginPath();
        cCtx.ellipse(bx - 1, cy - 2, 2.0, 4.5, 0, 0, Math.PI * 2);
        cCtx.fill();
      };
      drawBridge(bridgeX);
      if (i === beadCount - 1) drawBridge(w);

      // bumpMap 精确半球高度分布
      const bGrad = bCtx.createRadialGradient(cx, cy, 1, cx, cy, beadR);
      bGrad.addColorStop(0.0, '#ffffff');
      bGrad.addColorStop(0.35, '#efefef');
      bGrad.addColorStop(0.68, '#b8b8b8');
      bGrad.addColorStop(0.90, '#626262');
      bGrad.addColorStop(1.0, '#181818');
      bCtx.fillStyle = bGrad;
      bCtx.beginPath();
      bCtx.arc(cx, cy, beadR, 0, Math.PI * 2);
      bCtx.fill();
    }
  }

  const colorMap = new THREE.CanvasTexture(colorCanvas);
  colorMap.wrapS = THREE.RepeatWrapping;
  colorMap.wrapT = THREE.ClampToEdgeWrapping;
  colorMap.colorSpace = THREE.SRGBColorSpace;
  colorMap.anisotropy = 8;
  colorMap.needsUpdate = true;
  colorMap.userData.sharedSingleton = true;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.ClampToEdgeWrapping;
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.anisotropy = 8;
  bumpMap.needsUpdate = true;
  bumpMap.userData.sharedSingleton = true;

  sharedBeadedGoldTextures = { colorMap, bumpMap };
  return sharedBeadedGoldTextures;
}

// ============================================================================
// 1956 复古圣诞矢量装饰绘制辅助（冷杉松枝 / 光泽红果 / 丝绒金边蝴蝶结 / 双金铃 / 星坠 / 雪花）
// ============================================================================

function drawPineSprig(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  angle: number,
  length: number,
  spread: number,
  needleCount: number,
  hueShift = 0
): void {
  ctx.save();
  ctx.translate(x0, y0);
  ctx.rotate(angle);
  ctx.lineCap = 'round';

  // 底层深松绿投影针簇（塑造茂密立体厚度）
  for (let pass = 0; pass < 3; pass++) {
    const isShadow = pass === 0;
    const isMid = pass === 1;
    for (let i = 0; i < needleCount; i++) {
      const t = i / Math.max(1, needleCount - 1);
      const bx = t * length;
      const taper = Math.sin(t * Math.PI * 0.85 + 0.25);
      const nLen = spread * (0.55 + 0.65 * taper) * (isShadow ? 1.05 : isMid ? 0.96 : 0.78);
      for (const side of [-1, 1]) {
        const jitter = Math.sin(i * 4.7 + side * 2.1 + pass * 1.9) * 0.14;
        const nAng = side * (0.42 + (1 - t) * 0.34 + jitter);
        const ex = bx + Math.cos(nAng) * nLen;
        const ey = Math.sin(nAng) * nLen;
        const mx = bx + Math.cos(nAng) * nLen * 0.55;
        const my = Math.sin(nAng) * nLen * 0.55 - side * 2.0;

        if (isShadow) {
          ctx.strokeStyle = hueShift > 0 ? '#0c2c1c' : '#0b2517';
          ctx.lineWidth = 4.2;
        } else if (isMid) {
          ctx.strokeStyle = hueShift > 0 ? '#1d5634' : '#18472b';
          ctx.lineWidth = 2.8;
        } else {
          ctx.strokeStyle = t > 0.62 ? '#4d8448' : '#2e6e42';
          ctx.lineWidth = 1.6;
        }
        ctx.beginPath();
        ctx.moveTo(bx, 0);
        ctx.quadraticCurveTo(mx, my, ex, ey);
        ctx.stroke();
      }
    }
  }

  // 木质细枝干
  ctx.strokeStyle = '#3b2718';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(length * 0.92, 0);
  ctx.stroke();

  ctx.restore();
}

function drawHollyBerry(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number): void {
  ctx.save();
  // 贴底微影
  ctx.fillStyle = 'rgba(20, 6, 8, 0.42)';
  ctx.beginPath();
  ctx.arc(cx + 1.8, cy + 2.4, r * 1.06, 0, Math.PI * 2);
  ctx.fill();

  // 饱和复古酒红浆果球体
  const g = ctx.createRadialGradient(cx - r * 0.34, cy - r * 0.34, r * 0.1, cx, cy, r);
  g.addColorStop(0.0, '#ff8e8e');
  g.addColorStop(0.24, '#d92836');
  g.addColorStop(0.68, '#8d0f1d');
  g.addColorStop(1.0, '#4a060e');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();

  // 锐利玻璃光泽高光点
  ctx.fillStyle = 'rgba(255, 245, 240, 0.88)';
  ctx.beginPath();
  ctx.ellipse(cx - r * 0.32, cy - r * 0.34, r * 0.25, r * 0.16, -0.6, 0, Math.PI * 2);
  ctx.fill();

  // 极小暗棕萼点
  ctx.fillStyle = '#321414';
  ctx.beginPath();
  ctx.arc(cx + r * 0.42, cy + r * 0.40, r * 0.12, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawCrispSnowflake(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  color: string,
  lineW: number
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (let i = 0; i < 6; i++) {
    ctx.save();
    ctx.rotate((i * Math.PI) / 3);
    ctx.lineWidth = lineW;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -radius);
    ctx.stroke();

    // 两级羽状冰晶分叉
    ctx.lineWidth = lineW * 0.78;
    for (const [frac, armLen] of [
      [0.46, radius * 0.28],
      [0.74, radius * 0.22],
    ] as Array<[number, number]>) {
      const y = -radius * frac;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(-armLen * 0.72, y - armLen * 0.68);
      ctx.moveTo(0, y);
      ctx.lineTo(armLen * 0.72, y - armLen * 0.68);
      ctx.stroke();
    }

    // 枝尖微缩菱形晶体
    ctx.beginPath();
    ctx.arc(0, -radius, lineW * 0.72, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 中心六边形精致冰环
  ctx.lineWidth = lineW * 0.72;
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    const px = Math.cos(a) * radius * 0.24;
    const py = Math.sin(a) * radius * 0.24;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.stroke();
  ctx.restore();
}

function drawGoldBell(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scale: number,
  angle: number
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  ctx.scale(scale, scale);

  // 柔和阴影
  ctx.save();
  ctx.shadowColor = 'rgba(20, 10, 4, 0.50)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetX = 3;
  ctx.shadowOffsetY = 4;

  // 顶部小金挂环
  ctx.strokeStyle = '#e7c677';
  ctx.lineWidth = 4.2;
  ctx.beginPath();
  ctx.arc(0, -34, 7.5, 0, Math.PI * 2);
  ctx.stroke();

  // 立体圣诞金铃轮廓
  const bellGrad = ctx.createLinearGradient(-28, -24, 30, 26);
  bellGrad.addColorStop(0.0, '#7c5318');
  bellGrad.addColorStop(0.22, '#e8c87a');
  bellGrad.addColorStop(0.42, '#fff5d1');
  bellGrad.addColorStop(0.68, '#c5923a');
  bellGrad.addColorStop(0.90, '#7e5316');
  bellGrad.addColorStop(1.0, '#b8893c');

  ctx.fillStyle = bellGrad;
  ctx.beginPath();
  ctx.moveTo(0, -28);
  ctx.bezierCurveTo(18, -28, 22, -8, 27, 14);
  ctx.quadraticCurveTo(32, 24, 36, 28);
  ctx.quadraticCurveTo(0, 36, -36, 28);
  ctx.quadraticCurveTo(-32, 24, -27, 14);
  ctx.bezierCurveTo(-22, -8, -18, -28, 0, -28);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // 铃口暗底与圆润金铃舌
  ctx.fillStyle = '#4e2e0a';
  ctx.beginPath();
  ctx.ellipse(0, 28, 31, 7.5, 0, 0, Math.PI * 2);
  ctx.fill();

  const clapperGrad = ctx.createRadialGradient(-2, 31, 1, 0, 33, 8.5);
  clapperGrad.addColorStop(0.0, '#fff4cf');
  clapperGrad.addColorStop(0.55, '#cfa047');
  clapperGrad.addColorStop(1.0, '#6e4712');
  ctx.fillStyle = clapperGrad;
  ctx.beginPath();
  ctx.arc(0, 33, 8.2, 0, Math.PI * 2);
  ctx.fill();

  // 铃身精致双环雕线 + 左肩顺滑高光带
  ctx.strokeStyle = 'rgba(116, 70, 14, 0.65)';
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.moveTo(-25, 14);
  ctx.quadraticCurveTo(0, 20, 25, 14);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255, 250, 232, 0.78)';
  ctx.lineWidth = 3.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-11, -18);
  ctx.bezierCurveTo(-15, -4, -17, 8, -21, 19);
  ctx.stroke();

  ctx.restore();
}

function drawMiniGoldStar(ctx: CanvasRenderingContext2D, cx: number, cy: number, outerR: number, angle = 0): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);

  ctx.shadowColor = 'rgba(24, 12, 4, 0.45)';
  ctx.shadowBlur = 8;
  ctx.shadowOffsetX = 2;
  ctx.shadowOffsetY = 3;

  const innerR = outerR * 0.42;
  const g = ctx.createLinearGradient(-outerR, -outerR, outerR, outerR);
  g.addColorStop(0.0, '#fff7dc');
  g.addColorStop(0.38, '#ecc874');
  g.addColorStop(0.75, '#b8832c');
  g.addColorStop(1.0, '#e3be68');

  ctx.fillStyle = g;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a = -Math.PI * 0.5 + (i * Math.PI) / 5;
    const px = Math.cos(a) * r;
    const py = Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();

  // 中心微缩立体五芒切面线
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(255, 250, 234, 0.72)';
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 5; i++) {
    const a = -Math.PI * 0.5 + (i * Math.PI * 2) / 5;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a) * outerR * 0.88, Math.sin(a) * outerR * 0.88);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * 绘制复古酒红丝绒双耳蝴蝶结（含细腻香槟金包边、立体折痕阴影，及可选左耳微缩雪花纹）。
 */
function drawVelvetBow(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scale: number,
  angle: number,
  withLeftSnowflake: boolean
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  ctx.scale(scale, scale);

  const drawEar = (dir: -1 | 1) => {
    ctx.save();
    ctx.shadowColor = 'rgba(20, 4, 8, 0.52)';
    ctx.shadowBlur = 12;
    ctx.shadowOffsetX = 3;
    ctx.shadowOffsetY = 5;

    // 外耳饱满丝绒造型
    const earGrad = ctx.createLinearGradient(0, -56, dir * 116, 46);
    earGrad.addColorStop(0.0, '#620b16');
    earGrad.addColorStop(0.24, '#a61727');
    earGrad.addColorStop(0.50, '#d23240');
    earGrad.addColorStop(0.74, '#921120');
    earGrad.addColorStop(1.0, '#5a0914');

    ctx.beginPath();
    ctx.moveTo(dir * 6, -12);
    ctx.bezierCurveTo(dir * 52, -74, dir * 124, -64, dir * 126, -4);
    ctx.bezierCurveTo(dir * 126, 48, dir * 64, 56, dir * 8, 16);
    ctx.closePath();
    ctx.fillStyle = earGrad;
    ctx.fill();

    // 香槟金滚边描线
    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#e7c67c';
    ctx.lineWidth = 3.8;
    ctx.stroke();

    // 内耳暗褶纵深（模拟丝带翻折空腔）
    const foldGrad = ctx.createLinearGradient(dir * 14, 0, dir * 92, 6);
    foldGrad.addColorStop(0.0, 'rgba(56, 4, 12, 0.72)');
    foldGrad.addColorStop(0.6, 'rgba(92, 10, 22, 0.32)');
    foldGrad.addColorStop(1.0, 'rgba(92, 10, 22, 0.0)');
    ctx.fillStyle = foldGrad;
    ctx.beginPath();
    ctx.moveTo(dir * 14, -4);
    ctx.bezierCurveTo(dir * 46, -24, dir * 88, -18, dir * 94, 2);
    ctx.bezierCurveTo(dir * 86, 20, dir * 46, 22, dir * 14, 6);
    ctx.closePath();
    ctx.fill();

    // 丝绒上缘柔和光泽带
    ctx.strokeStyle = 'rgba(255, 190, 192, 0.34)';
    ctx.lineWidth = 4.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(dir * 26, -34);
    ctx.quadraticCurveTo(dir * 76, -48, dir * 106, -22);
    ctx.stroke();

    // 左耳专属微缩白金雪花点缀
    if (withLeftSnowflake && dir === -1) {
      drawCrispSnowflake(ctx, -74, -10, 17, 'rgba(255, 244, 220, 0.86)', 1.8);
    }
    ctx.restore();
  };

  drawEar(-1);
  drawEar(1);

  // 中心厚实丝绒结扣
  ctx.save();
  ctx.shadowColor = 'rgba(18, 4, 8, 0.55)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 4;
  const knotGrad = ctx.createRadialGradient(-6, -8, 4, 0, 2, 30);
  knotGrad.addColorStop(0.0, '#de3c4a');
  knotGrad.addColorStop(0.55, '#9d1424');
  knotGrad.addColorStop(1.0, '#580812');
  ctx.fillStyle = knotGrad;
  ctx.beginPath();
  ctx.roundRect(-22, -23, 44, 46, 15);
  ctx.fill();

  ctx.shadowBlur = 0;
  ctx.strokeStyle = '#ebd08c';
  ctx.lineWidth = 3.2;
  ctx.stroke();

  // 结扣横纹丝绒微光
  ctx.strokeStyle = 'rgba(255, 210, 208, 0.28)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-12, -8);
  ctx.quadraticCurveTo(0, -13, 12, -8);
  ctx.stroke();
  ctx.restore();

  ctx.restore();
}

/**
 * 绘制带香槟金双滚边与燕尾剪口的飘逸红丝绒丝带尾。
 */
function drawRibbonTail(
  ctx: CanvasRenderingContext2D,
  pts: Array<[number, number]>,
  width: number
): void {
  if (pts.length < 2) return;
  ctx.save();
  ctx.lineCap = 'butt';
  ctx.lineJoin = 'round';

  const tracePath = () => {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    if (pts.length === 3) {
      ctx.quadraticCurveTo(pts[1][0], pts[1][1], pts[2][0], pts[2][1]);
    } else if (pts.length >= 4) {
      ctx.bezierCurveTo(pts[1][0], pts[1][1], pts[2][0], pts[2][1], pts[3][0], pts[3][1]);
    } else {
      ctx.lineTo(pts[1][0], pts[1][1]);
    }
  };

  // 贴框柔和投影
  ctx.save();
  ctx.shadowColor = 'rgba(18, 4, 8, 0.48)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetX = 3;
  ctx.shadowOffsetY = 5;
  ctx.strokeStyle = '#e7c67c';
  ctx.lineWidth = width + 5.6;
  tracePath();
  ctx.stroke();
  ctx.restore();

  // 丝绒酒红主带身
  const p0 = pts[0];
  const pEnd = pts[pts.length - 1];
  const g = ctx.createLinearGradient(p0[0], p0[1], pEnd[0], pEnd[1]);
  g.addColorStop(0.0, '#6a0d19');
  g.addColorStop(0.35, '#b81d2d');
  g.addColorStop(0.68, '#8d1120');
  g.addColorStop(1.0, '#c62a39');
  ctx.strokeStyle = g;
  ctx.lineWidth = width;
  tracePath();
  ctx.stroke();

  // 丝绸中央柔和光泽线
  ctx.strokeStyle = 'rgba(255, 198, 198, 0.24)';
  ctx.lineWidth = width * 0.26;
  tracePath();
  ctx.stroke();
  ctx.restore();
}

/**
 * 模块级懒加载共享：512×512 左上角主装饰（Hero Corner）——
 * 饱满酒红丝绒大蝴蝶结（金包边 + 左耳小雪花）+ 结下双金铃 + 飘逸红金丝带尾 + 深绿松枝与红浆果。
 */
function getSharedTopLeftDecorTexture(): THREE.CanvasTexture {
  if (sharedTopLeftDecorTexture) return sharedTopLeftDecorTexture;

  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.clearRect(0, 0, size, size);

    // 1. 衬底深绿冷杉松枝（沿顶边向右 + 沿左边向下 + 向左上轻探出框外）
    drawPineSprig(ctx, 188, 178, -0.06, 268, 42, 24, 0);
    drawPineSprig(ctx, 178, 194, 1.54, 262, 42, 24, 1);
    drawPineSprig(ctx, 176, 176, -2.32, 132, 34, 14, 1);
    drawPineSprig(ctx, 194, 186, 0.56, 128, 30, 14, 0);

    // 2. 点缀在松枝间的光泽红浆果
    drawHollyBerry(ctx, 326, 152, 11.5);
    drawHollyBerry(ctx, 348, 168, 10.0);
    drawHollyBerry(ctx, 336, 184, 9.5);
    drawHollyBerry(ctx, 154, 336, 11.0);
    drawHollyBerry(ctx, 176, 354, 9.5);
    drawHollyBerry(ctx, 112, 138, 9.0);

    // 3. 沿顶边与左侧自然飘逸垂落的红金滚边丝带尾
    drawRibbonTail(ctx, [[192, 182], [284, 154], [362, 198], [446, 162]], 22);
    drawRibbonTail(ctx, [[172, 192], [142, 286], [192, 366], [154, 452]], 22);

    // 4. 结下垂挂的一对立体金色圣诞小铃铛（细金丝挂绳 + 交错倾斜双铃）
    ctx.save();
    ctx.strokeStyle = '#ebd088';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(186, 196);
    ctx.lineTo(176, 252);
    ctx.moveTo(196, 196);
    ctx.lineTo(234, 246);
    ctx.stroke();
    ctx.restore();
    drawGoldBell(ctx, 174, 274, 0.88, 0.24);
    drawGoldBell(ctx, 238, 266, 0.92, -0.28);

    // 5. 顶层主角：饱满复古酒红丝绒大蝴蝶结（左耳带精致雪花点缀）
    drawVelvetBow(ctx, 188, 184, 1.02, -0.44, true);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  tex.userData.sharedSingleton = true;
  sharedTopLeftDecorTexture = tex;
  return tex;
}

/**
 * 模块级懒加载共享：512×512 右上角呼应装饰——
 * 精致秀气的红丝绒蝴蝶结 + 翠绿松针 + 垂落丝带末梢挂一枚迷你立体金色五角星坠饰。
 */
function getSharedTopRightDecorTexture(): THREE.CanvasTexture {
  if (sharedTopRightDecorTexture) return sharedTopRightDecorTexture;

  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.clearRect(0, 0, size, size);

    // 1. 翠绿松针（向左沿顶边 + 向下沿右边 + 向右上轻巧探出）
    drawPineSprig(ctx, 316, 186, Math.PI + 0.08, 210, 36, 20, 1);
    drawPineSprig(ctx, 326, 198, Math.PI * 0.5 - 0.06, 214, 36, 20, 0);
    drawPineSprig(ctx, 328, 178, -0.78, 114, 30, 12, 1);

    // 2. 红浆果点缀
    drawHollyBerry(ctx, 212, 168, 9.5);
    drawHollyBerry(ctx, 230, 184, 8.8);
    drawHollyBerry(ctx, 356, 294, 9.5);

    // 3. 飘逸丝带尾 + 垂落丝带末梢细金链挂迷你金色五角星坠饰
    drawRibbonTail(ctx, [[316, 188], [244, 166], [176, 198]], 17);
    drawRibbonTail(ctx, [[330, 196], [356, 272], [326, 344]], 17);

    // 细金丝挂链与立体金色五角星坠饰
    ctx.save();
    ctx.strokeStyle = '#efd590';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(326, 344);
    ctx.lineTo(326, 384);
    ctx.stroke();
    ctx.restore();
    drawMiniGoldStar(ctx, 326, 404, 28, 0.14);

    // 4. 秀气复古酒红丝绒小蝴蝶结
    drawVelvetBow(ctx, 322, 188, 0.78, 0.42, false);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  tex.userData.sharedSingleton = true;
  sharedTopRightDecorTexture = tex;
  return tex;
}

/**
 * 模块级懒加载共享：256×256 右上内角「深黑曜金边圆形雪花徽章」。
 */
function getSharedSnowflakeBadgeTexture(): THREE.CanvasTexture {
  if (sharedSnowflakeBadgeTexture) return sharedSnowflakeBadgeTexture;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.clearRect(0, 0, size, size);
    const cx = size * 0.5;
    const cy = size * 0.5;
    const outerR = 104;

    // 柔和落影
    ctx.save();
    ctx.shadowColor = 'rgba(10, 6, 4, 0.55)';
    ctx.shadowBlur = 14;
    ctx.shadowOffsetX = 2;
    ctx.shadowOffsetY = 4;

    // 外层香槟金立体边框
    const rimGrad = ctx.createLinearGradient(cx - outerR, cy - outerR, cx + outerR, cy + outerR);
    rimGrad.addColorStop(0.0, '#fff4cf');
    rimGrad.addColorStop(0.32, '#ddb664');
    rimGrad.addColorStop(0.66, '#8b6120');
    rimGrad.addColorStop(1.0, '#efd38c');
    ctx.fillStyle = rimGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 内底深黑曜夜空微渐变
    const discGrad = ctx.createRadialGradient(cx - 22, cy - 26, 10, cx, cy, outerR - 11);
    discGrad.addColorStop(0.0, '#222836');
    discGrad.addColorStop(0.55, '#10131c');
    discGrad.addColorStop(1.0, '#07080d');
    ctx.fillStyle = discGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, outerR - 11, 0, Math.PI * 2);
    ctx.fill();

    // 内圈极细暗金刻线
    ctx.strokeStyle = 'rgba(236, 206, 134, 0.65)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(cx, cy, outerR - 18, 0, Math.PI * 2);
    ctx.stroke();

    // 中心锐利纯白六角冰晶雪花纹
    drawCrispSnowflake(ctx, cx, cy, 60, '#f7fbff', 4.6);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  tex.userData.sharedSingleton = true;
  sharedSnowflakeBadgeTexture = tex;
  return tex;
}

/**
 * 模块级懒加载共享：512×512 左下角点缀——
 * 从角底轻巧探出的深绿松枝 + 3 颗光泽红浆果/迷你红彩球 + 卷曲红金丝带角饰（与左上形成对角呼吸平衡）。
 */
function getSharedBottomLeftDecorTexture(): THREE.CanvasTexture {
  if (sharedBottomLeftDecorTexture) return sharedBottomLeftDecorTexture;

  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.clearRect(0, 0, size, size);

    // 1. 一小簇深绿松枝松针（沿底边向右 + 沿左边向上 + 向左下轻巧探出）
    drawPineSprig(ctx, 184, 326, -0.05, 212, 36, 20, 0);
    drawPineSprig(ctx, 174, 318, -Math.PI * 0.5 + 0.06, 198, 34, 18, 1);
    drawPineSprig(ctx, 172, 330, 2.34, 108, 28, 12, 0);

    // 2. 一抹卷曲的红金滚边丝带角饰
    drawRibbonTail(ctx, [[156, 242], [134, 328], [218, 364], [306, 338]], 16);

    // 3. 三颗错落饱满的光泽红浆果 / 迷你红彩球
    drawHollyBerry(ctx, 196, 312, 16.5);
    drawHollyBerry(ctx, 166, 332, 14.5);
    drawHollyBerry(ctx, 224, 336, 12.5);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  tex.userData.sharedSingleton = true;
  sharedBottomLeftDecorTexture = tex;
  return tex;
}

/**
 * 模块级懒加载共享：512×128 底部居中复古黄铜铭牌（✦ MERRY CHRISTMAS ✦）。
 * 拉丝香槟金金属底色 + 双层暗金内描边 + 四角小圆钉 + 居中深酒红衬线体字样，固定比例零拉伸。
 */
function getSharedBrassPlaqueTexture(): THREE.CanvasTexture {
  if (sharedBrassPlaqueTexture) return sharedBrassPlaqueTexture;

  const w = 512;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.clearRect(0, 0, w, h);

    // 铭牌主体圆角矩形 + 贴框细影
    const padX = 12;
    const padY = 12;
    const rw = w - padX * 2;
    const rh = h - padY * 2;
    const rad = 22;

    ctx.save();
    ctx.shadowColor = 'rgba(20, 10, 4, 0.48)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 4;

    const plateGrad = ctx.createLinearGradient(0, padY, 0, padY + rh);
    plateGrad.addColorStop(0.0, '#f4dfb0');
    plateGrad.addColorStop(0.18, '#e3c073');
    plateGrad.addColorStop(0.52, '#f0d89e');
    plateGrad.addColorStop(0.84, '#c79c4c');
    plateGrad.addColorStop(1.0, '#966d29');
    ctx.fillStyle = plateGrad;
    ctx.beginPath();
    ctx.roundRect(padX, padY, rw, rh, rad);
    ctx.fill();
    ctx.restore();

    // 细腻横向金属拉丝纹（裁切于牌身内）
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(padX, padY, rw, rh, rad);
    ctx.clip();
    for (let y = padY; y < padY + rh; y += 2) {
      const a = 0.035 + 0.045 * Math.abs(Math.sin(y * 1.37));
      ctx.fillStyle = y % 4 === 0 ? `rgba(255, 248, 224, ${a})` : `rgba(110, 74, 22, ${a * 0.85})`;
      ctx.fillRect(padX, y, rw, 1);
    }
    ctx.restore();

    // 外缘抛光细亮金边 + 内凹暗金双线框
    ctx.strokeStyle = '#fff3d0';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.roundRect(padX + 1.5, padY + 1.5, rw - 3, rh - 3, rad - 1);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(104, 66, 18, 0.78)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.roundRect(padX + 10, padY + 10, rw - 20, rh - 20, rad - 7);
    ctx.stroke();

    // 四角微缩黄铜固定小圆钉
    const rivetPts: Array<[number, number]> = [
      [padX + 24, padY + 24],
      [w - padX - 24, padY + 24],
      [padX + 24, h - padY - 24],
      [w - padX - 24, h - padY - 24],
    ];
    for (const [rx, ry] of rivetPts) {
      ctx.fillStyle = '#6f4814';
      ctx.beginPath();
      ctx.arc(rx + 0.8, ry + 1.0, 4.0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#faebc2';
      ctx.beginPath();
      ctx.arc(rx - 0.5, ry - 0.5, 3.4, 0, Math.PI * 2);
      ctx.fill();
    }

    // 居中精致复古衬线体字样 MERRY CHRISTMAS + 左右菱星 ✦
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 31px "Georgia", "Times New Roman", "Palatino Linotype", serif';

    const label = 'MERRY CHRISTMAS';
    // 细微下沿刻蚀高光（模拟黄铜阴刻质感）
    ctx.fillStyle = 'rgba(255, 246, 218, 0.58)';
    ctx.fillText(label, w * 0.5, h * 0.5 + 2.4);
    // 主刻字：深酒红暗棕
    ctx.fillStyle = '#4c141a';
    ctx.fillText(label, w * 0.5, h * 0.5 + 1.0);

    // 左右各一枚精致锐利复古四芒菱星 ✦
    const drawDiamondStar = (sx: number, sy: number, r: number) => {
      ctx.save();
      ctx.translate(sx, sy);
      ctx.fillStyle = '#5a1920';
      ctx.beginPath();
      ctx.moveTo(0, -r);
      ctx.quadraticCurveTo(r * 0.16, -r * 0.16, r, 0);
      ctx.quadraticCurveTo(r * 0.16, r * 0.16, 0, r);
      ctx.quadraticCurveTo(-r * 0.16, r * 0.16, -r, 0);
      ctx.quadraticCurveTo(-r * 0.16, -r * 0.16, 0, -r);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };
    drawDiamondStar(62, h * 0.5 + 0.5, 11.5);
    drawDiamondStar(w - 62, h * 0.5 + 0.5, 11.5);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  tex.userData.sharedSingleton = true;
  sharedBrassPlaqueTexture = tex;
  return tex;
}

/**
 * ① 构建四边 45° 斜接复合阶梯「外缘复古鎏金连珠边框」BufferGeometry：
 * 剖面包含内咬合阶梯 → 饱满圆拱连珠主面 → 外包边棱 → 立体侧壁 → 背面收口。
 * 四条边严格按各自真实世界中心线长度动态计算整数颗金珠周期映射 u，
 * 确保横图、竖图、方图四周每一颗金珠均 100% 圆润等距、绝不拉扁，且 45° 角接处自然收口。
 */
function createBeadedGoldFrameGeometry(
  innerW: number,
  innerH: number,
  rimW: number
): THREE.BufferGeometry {
  const hw = innerW * 0.5;
  const hh = innerH * 0.5;

  // 阶梯连珠剖面：[径向偏移比例 t (乘以 rimW), 高度 z, 贴图 v 坐标]
  const profile: Array<[number, number, number]> = [
    [-0.06, -0.003, 0.02], // 0: 内沿微压暖白嵌边防露缝
    [0.00, 0.008, 0.04],   // 1: 内垂直阶梯壁顶
    [0.10, 0.014, 0.10],   // 2: 内压边亮金细棱
    [0.20, 0.012, 0.18],   // 3: 连珠内侧凹沟
    [0.34, 0.021, 0.34],   // 4: 连珠圆拱左肩
    [0.50, 0.025, 0.50],   // 5: 连珠圆拱最高脊
    [0.66, 0.021, 0.66],   // 6: 连珠圆拱右肩
    [0.80, 0.012, 0.82],   // 7: 连珠外侧凹沟
    [0.90, 0.016, 0.90],   // 8: 外压边亮金细棱
    [0.98, 0.011, 0.96],   // 9: 外倒角
    [1.00, 0.004, 0.98],   // 10: 外侧壁顶
    [1.00, -0.016, 0.99],  // 11: 外侧壁底
    [0.94, -0.0205, 1.00], // 12: 背面外倒角
    [0.00, -0.0205, 1.00], // 13: 背面严密收口贴合暗丝绒背板
  ];

  // 四条边逆时针排布，角点按 45° 斜接外扩
  const sides: Array<{
    p0: [number, number];
    p1: [number, number];
    m0: [number, number];
    m1: [number, number];
    nSide: [number, number];
  }> = [
    { p0: [hw, -hh], p1: [hw, hh], m0: [1, -1], m1: [1, 1], nSide: [1, 0] },     // 右边
    { p0: [hw, hh], p1: [-hw, hh], m0: [1, 1], m1: [-1, 1], nSide: [0, 1] },     // 顶边
    { p0: [-hw, hh], p1: [-hw, -hh], m0: [-1, 1], m1: [-1, -1], nSide: [-1, 0] },// 左边
    { p0: [-hw, -hh], p1: [hw, -hh], m0: [-1, -1], m1: [1, -1], nSide: [0, -1] },// 底边
  ];

  const beadPitch = 0.036; // 每颗金珠占据的世界长度（与 rimW=0.042 比例协调圆润）
  const beadsPerTile = 8;

  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  let vBase = 0;

  for (let s = 0; s < 4; s++) {
    const { p0, p1, m0, m1, nSide } = sides[s];
    // 取该边连珠中心线（r = 0.5 * rimW）的实际世界长度，整数化珠数保证圆润等距且角点整珠收口
    const midLen = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) + rimW;
    const totalBeads = Math.max(8, Math.round(midLen / beadPitch));
    const uSpan = totalBeads / beadsPerTile;

    for (let j = 0; j < profile.length - 1; j++) {
      const [tA, zA, vA] = profile[j];
      const [tB, zB, vB] = profile[j + 1];
      const rA = tA * rimW;
      const rB = tB * rimW;
      const dr = rB - rA;
      const dz = zB - zA;
      const nLen = Math.hypot(dr, dz) || 1;
      const nR = -dz / nLen;
      const nZ = dr / nLen;
      const nx = nSide[0] * nR;
      const ny = nSide[1] * nR;

      const ax = p0[0] + m0[0] * rA;
      const ay = p0[1] + m0[1] * rA;
      const bx = p1[0] + m1[0] * rA;
      const by = p1[1] + m1[1] * rA;
      const cx = p0[0] + m0[0] * rB;
      const cyP = p0[1] + m0[1] * rB;
      const dx = p1[0] + m1[0] * rB;
      const dy = p1[1] + m1[1] * rB;

      positions.push(ax, ay, zA, bx, by, zA, cx, cyP, zB, dx, dy, zB);
      for (let k = 0; k < 4; k++) {
        normals.push(nx, ny, nZ);
      }
      uvs.push(0, vA, uSpan, vA, 0, vB, uSpan, vB);
      indices.push(vBase, vBase + 2, vBase + 1, vBase + 1, vBase + 2, vBase + 3);
      vBase += 4;
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeBoundingSphere();
  return geom;
}

/**
 * ② 构建中层「暖象牙米白内嵌边」几何体（外矩形严密咬合连珠金框，内直角开窗，底部略宽承托铭牌），
 * 按物理世界尺寸 1:1 映射 UV（横竖图细腻棉纸肌理完全一致零拉伸）。
 */
function createRecessedCreamBandGeometry(
  outerW: number,
  outerH: number,
  photoW: number,
  photoH: number,
  photoCenterY: number
): THREE.ShapeGeometry {
  const ohw = outerW * 0.5;
  const ohh = outerH * 0.5;
  const shape = new THREE.Shape();
  shape.moveTo(-ohw, -ohh);
  shape.lineTo(ohw, -ohh);
  shape.lineTo(ohw, ohh);
  shape.lineTo(-ohw, ohh);
  shape.closePath();

  const hw = photoW * 0.5;
  const hh = photoH * 0.5;
  const hole = new THREE.Path();
  hole.moveTo(-hw, photoCenterY - hh);
  hole.lineTo(-hw, photoCenterY + hh);
  hole.lineTo(hw, photoCenterY + hh);
  hole.lineTo(hw, photoCenterY - hh);
  hole.closePath();
  shape.holes.push(hole);

  const geom = new THREE.ShapeGeometry(shape, 1);
  const pos = geom.getAttribute('position') as THREE.BufferAttribute;
  const uv = geom.getAttribute('uv') as THREE.BufferAttribute;
  const uvScale = 3.55;
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, pos.getX(i) * uvScale, pos.getY(i) * uvScale);
  }
  uv.needsUpdate = true;
  geom.computeBoundingSphere();
  return geom;
}

/**
 * ④ 构建紧贴照片直角开窗的「极细 3D 斜切鎏金内衬线」BufferGeometry：
 * 由内凹照片面 (z = -0.0062) 45° 斜切升至卡纸表面 (z = +0.0018)，四条边各自独立法线呈现利落斜切金线高光。
 */
function createBeveledInnerFilletGeometry(
  photoW: number,
  photoH: number,
  photoCenterY: number,
  filletW = 0.0095
): THREE.BufferGeometry {
  const hw = photoW * 0.5;
  const hh = photoH * 0.5;
  const cy = photoCenterY;

  // 剖面 [相对照片开窗边缘向外偏移 rOff, 高度 zOff]
  const prof: Array<[number, number]> = [
    [-0.0008, -0.0058], // 紧贴照片前表面 0.4mm（防 Z-fighting）
    [filletW * 0.58, 0.0018], // 斜切亮金内棱
    [filletW, 0.0018],        // 细金顶边
    [filletW + 0.0014, 0.0002], // 落贴亚麻卡纸表面
  ];

  // 四条边逆时针排布（角点按 45° 斜接外扩）
  const sides: Array<{
    p0: [number, number];
    p1: [number, number];
    m0: [number, number]; // p0 角点外扩方向 (sx, sy)
    m1: [number, number]; // p1 角点外扩方向 (sx, sy)
    nSide: [number, number]; // 该边外法线
  }> = [
    { p0: [hw, cy - hh], p1: [hw, cy + hh], m0: [1, -1], m1: [1, 1], nSide: [1, 0] },     // 右边
    { p0: [hw, cy + hh], p1: [-hw, cy + hh], m0: [1, 1], m1: [-1, 1], nSide: [0, 1] },    // 顶边
    { p0: [-hw, cy + hh], p1: [-hw, cy - hh], m0: [-1, 1], m1: [-1, -1], nSide: [-1, 0] },// 左边
    { p0: [-hw, cy - hh], p1: [hw, cy - hh], m0: [-1, -1], m1: [1, -1], nSide: [0, -1] }, // 底边
  ];

  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];
  let vBase = 0;

  for (let s = 0; s < 4; s++) {
    const { p0, p1, m0, m1, nSide } = sides[s];
    for (let j = 0; j < prof.length - 1; j++) {
      const [rA, zA] = prof[j];
      const [rB, zB] = prof[j + 1];
      const dr = rB - rA;
      const dz = zB - zA;
      const nLen = Math.hypot(dr, dz) || 1;
      // 朝外/朝前法线：N = (-dz * nSide, dr)
      const nR = -dz / nLen;
      const nZ = dr / nLen;
      const nx = nSide[0] * nR;
      const ny = nSide[1] * nR;

      const ax = p0[0] + m0[0] * rA;
      const ay = p0[1] + m0[1] * rA;
      const bx = p1[0] + m1[0] * rA;
      const by = p1[1] + m1[1] * rA;
      const cx = p0[0] + m0[0] * rB;
      const cyP = p0[1] + m0[1] * rB;
      const dx = p1[0] + m1[0] * rB;
      const dy = p1[1] + m1[1] * rB;

      positions.push(ax, ay, zA, bx, by, zA, cx, cyP, zB, dx, dy, zB);
      for (let k = 0; k < 4; k++) {
        normals.push(nx, ny, nZ);
      }
      // a=vBase, b=vBase+1 (沿 T), c=vBase+2 (沿 P), d=vBase+3 -> (a,c,b), (b,c,d)
      indices.push(vBase, vBase + 2, vBase + 1, vBase + 1, vBase + 2, vBase + 3);
      vBase += 4;
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geom.setIndex(indices);
  geom.computeBoundingSphere();
  return geom;
}

/**
 * 构建「清透星辰记忆泡（Memory Starlight Orb）× 1956 复古圣诞鎏金珠边红丝带典藏相框」双态复合组件：
 * - 圣诞树待机态：3.8 定型三层清透光学星辰记忆泡保持 100% 原样（待机隐藏照片，悬停圆形羽化显影）；
 * - 点击 / 手势捏合聚焦 / 星河模式：平滑舒展为模块化 9-Slice 复古圣诞典藏相框（横/竖/方图零拉伸）——
 *   ① 外缘复古鎏金连珠阶梯框（共享无缝连珠 color/bump 贴图按实际边长整数周期映射，低自发光金属清漆）；
 *   ② 中层暖象牙米白内嵌边（底部略宽优雅承托铭牌，哑光低反光校准绝不触发 Bloom 过曝）；
 *   ③ 内口极细 3D 斜切亮金线 + 内凹微阴影 + 清透微润玻璃感 + 暗丝绒背板；
 *   ④ 四角复古圣诞立体装饰（左上红丝绒大蝴蝶结/双金铃/松枝、右上秀气蝴蝶结/五角星坠饰 + 右上内角雪花徽章、左下松枝红浆果丝带）；
 *   ⑤ 底部居中复古黄铜铭牌（✦ MERRY CHRISTMAS ✦）；
 *   ⑥ 纯净克制贴框微暖轮廓晕 + 外缘少量缓慢呼吸细碎微星闪光。
 */
export function createFinePhotoCard(
  texture: THREE.Texture,
  aspect: number,
  frameColor: THREE.Color,
  ribbonColor?: THREE.Color,
  sparkColor?: THREE.Color
): FinePhotoFrameRefs {
  const safeAspect = THREE.MathUtils.clamp(aspect || 1.25, 0.65, 1.8);
  const initRibbon = (ribbonColor ?? frameColor).clone();
  const initSpark = (sparkColor ?? frameColor).clone();

  // 严格按照片 safeAspect 动态计算的 9-Slice 装裱尺寸（横/竖/方图 100% 零拉伸）
  const photoH = 0.96;
  const photoW = photoH * safeAspect;
  const matSide = 0.054;
  const matTop = 0.054;
  const matBot = 0.072; // 底部略宽，优雅承托居中复古黄铜铭牌
  const photoCenterY = (matBot - matTop) * 0.5; // +0.009，外框与背板严格对称居中

  const matOuterW = photoW + matSide * 2;
  const matOuterH = photoH + matTop + matBot;
  const rimW = 0.044;
  const frameOuterW = matOuterW + rimW * 2;
  const frameOuterH = matOuterH + rimW * 2;
  const filletW = 0.009;

  const group = new THREE.Group();
  const cardGroup = new THREE.Group();
  const orbGroup = new THREE.Group();
  group.add(cardGroup);
  group.add(orbGroup);

  const linenTex = getSharedLinenTexture();
  const beadedTex = getSharedBeadedGoldTextures();
  const tlDecorTex = getSharedTopLeftDecorTexture();
  const trDecorTex = getSharedTopRightDecorTexture();
  const blDecorTex = getSharedBottomLeftDecorTexture();
  const badgeTex = getSharedSnowflakeBadgeTexture();
  const plaqueTex = getSharedBrassPlaqueTexture();

  // ==================== A 层：1956 复古圣诞鎏金珠边 × 红丝带松枝典藏相框 ====================

  // ⑥ 纯净克制的贴框微暖轮廓晕（聚焦态收敛至 0.14~0.16，彻底告别脏黄大雾）
  const haloPad = 0.155;
  const haloW = frameOuterW + haloPad * 2;
  const haloH = frameOuterH + haloPad * 2;
  const haloMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.FrontSide,
    uniforms: {
      uColor: { value: frameColor.clone() },
      uAccentColor: { value: initRibbon.clone() },
      uOpacity: { value: 0.14 },
      uPlaneHalfSize: { value: new THREE.Vector2(haloW * 0.5, haloH * 0.5) },
      uBoxHalfSize: { value: new THREE.Vector2(frameOuterW * 0.5, frameOuterH * 0.5) },
      uCornerRadius: { value: 0.016 },
      uHaloPad: { value: haloPad },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform vec3 uAccentColor;
      uniform float uOpacity;
      uniform vec2 uPlaneHalfSize;
      uniform vec2 uBoxHalfSize;
      uniform float uCornerRadius;
      uniform float uHaloPad;
      varying vec2 vUv;

      float sdRoundedBox(vec2 p, vec2 b, float r) {
        vec2 q = abs(p) - b + vec2(r);
        return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
      }

      void main() {
        if (uOpacity < 0.003) discard;
        vec2 pos = (vUv - 0.5) * 2.0 * uPlaneHalfSize;
        float d = sdRoundedBox(pos, uBoxHalfSize, uCornerRadius);
        if (d >= uHaloPad || d < -0.020) discard;

        float outside = max(d, 0.0);
        float innerMask = smoothstep(-0.016, 0.003, d);
        float edgeFade = 1.0 - smoothstep(uHaloPad * 0.32, uHaloPad, outside);
        float tightRim = exp(-outside * 26.0) * 0.76;
        float softMist = exp(-outside * 9.5) * 0.24;
        float glow = (tightRim + softMist) * innerMask * edgeFade;
        float intensity = glow * uOpacity;
        if (intensity < 0.002) discard;

        vec3 col = mix(uColor, uAccentColor, tightRim * 0.42);
        gl_FragColor = vec4(col * intensity, 1.0);
      }
    `,
  });
  const haloMesh = new THREE.Mesh(new THREE.PlaneGeometry(haloW, haloH), haloMat);
  haloMesh.position.z = -0.024;
  haloMesh.userData.ignoreAO = true;
  cardGroup.add(haloMesh);

  // ③-D 规整暗丝绒背板（严格贴合外轮廓，背面视角严丝合缝不穿光）
  const backMat = new THREE.MeshStandardMaterial({
    color: 0x151216,
    roughness: 0.88,
    metalness: 0.06,
    envMapIntensity: 0.22,
    transparent: true,
    opacity: 1.0,
  });
  const backMesh = new THREE.Mesh(new THREE.PlaneGeometry(frameOuterW - 0.006, frameOuterH - 0.006), backMat);
  backMesh.position.z = -0.0206;
  backMesh.rotation.y = Math.PI;
  backMesh.userData.ignoreAO = true;
  cardGroup.add(backMesh);

  // ① 外缘复古鎏金连珠阶梯框（金属清漆 + 立体连珠 bumpMap，低自发光 0.10~0.16 杜绝塑料橙感）
  const frameMat = new THREE.MeshPhysicalMaterial({
    color: frameColor.clone(),
    map: beadedTex.colorMap,
    bumpMap: beadedTex.bumpMap,
    bumpScale: 0.009,
    emissive: frameColor.clone(),
    emissiveMap: beadedTex.colorMap,
    emissiveIntensity: 0.12,
    metalness: 0.80,
    roughness: 0.24,
    clearcoat: 0.85,
    clearcoatRoughness: 0.16,
    envMapIntensity: 1.55,
    transparent: true,
    opacity: 1.0,
  });
  const frameMesh = new THREE.Mesh(
    createBeadedGoldFrameGeometry(matOuterW, matOuterH, rimW),
    frameMat
  );
  frameMesh.userData.ignoreAO = true;
  cardGroup.add(frameMesh);

  // ② 中层暖象牙米白内嵌边（哑光低反光防 Bloom 过曝：#e5dbc8、roughness 0.88、metalness 0.02）
  const matCardMat = new THREE.MeshStandardMaterial({
    color: 0xbcb2a2,
    map: linenTex,
    bumpMap: linenTex,
    bumpScale: 0.0012,
    emissive: 0xe5dbc8,
    emissiveMap: linenTex,
    emissiveIntensity: 0.35,
    roughness: 0.88,
    metalness: 0.02,
    envMapIntensity: 0.14,
    transparent: true,
    opacity: 1.0,
  });
  const matCardMesh = new THREE.Mesh(
    createRecessedCreamBandGeometry(
      matOuterW + 0.006,
      matOuterH + 0.006,
      photoW,
      photoH,
      photoCenterY
    ),
    matCardMat
  );
  matCardMesh.position.z = 0.0;
  matCardMesh.userData.ignoreAO = true;
  cardGroup.add(matCardMesh);

  // ③-A 内口极细 3D 斜切亮金内衬线（宽 0.009，利落勾勒暖白嵌边与照片开窗）
  const filletMat = new THREE.MeshPhysicalMaterial({
    color: frameColor.clone(),
    emissive: frameColor.clone(),
    emissiveIntensity: 0.15,
    metalness: 0.84,
    roughness: 0.21,
    clearcoat: 0.88,
    clearcoatRoughness: 0.14,
    envMapIntensity: 1.65,
    transparent: true,
    opacity: 1.0,
  });
  const filletMesh = new THREE.Mesh(
    createBeveledInnerFilletGeometry(photoW, photoH, photoCenterY, filletW),
    filletMat
  );
  filletMesh.userData.ignoreAO = true;
  cardGroup.add(filletMesh);

  // ④ 四角复古圣诞立体装饰（固定等比轻悬浮图层，精准锚定角点并自然探出框外，零拉伸）
  const makeDecorMat = (tex: THREE.CanvasTexture) =>
    new THREE.MeshStandardMaterial({
      color: 0xf4eee6,
      map: tex,
      emissive: 0xffffff,
      emissiveMap: tex,
      emissiveIntensity: 0.24,
      roughness: 0.56,
      metalness: 0.18,
      envMapIntensity: 0.55,
      transparent: true,
      alphaTest: 0.02,
      depthWrite: false,
      opacity: 1.0,
    });

  const halfW = frameOuterW * 0.5;
  const halfH = frameOuterH * 0.5;

  // 左上角主装饰（饱满酒红丝绒大蝴蝶结 + 金色双铃铛 + 飘逸红金丝带尾 + 深绿松枝红果）
  const tlSize = Math.min(0.46, frameOuterW * 0.54, frameOuterH * 0.54);
  const tlMat = makeDecorMat(tlDecorTex);
  const tlMesh = new THREE.Mesh(new THREE.PlaneGeometry(tlSize, tlSize), tlMat);
  tlMesh.position.set(-halfW + tlSize * 0.23, halfH - tlSize * 0.23, 0.020);
  tlMesh.userData.ignoreAO = true;
  cardGroup.add(tlMesh);

  // 右上角呼应装饰（秀气红丝绒蝴蝶结 + 翠绿松针 + 垂落丝带迷你金色五角星坠饰）
  const trSize = Math.min(0.34, frameOuterW * 0.42, frameOuterH * 0.42);
  const trMat = makeDecorMat(trDecorTex);
  const trMesh = new THREE.Mesh(new THREE.PlaneGeometry(trSize, trSize), trMat);
  trMesh.position.set(halfW - trSize * 0.23, halfH - trSize * 0.23, 0.018);
  trMesh.userData.ignoreAO = true;
  cardGroup.add(trMesh);

  // 左下角点缀（一小簇深绿松枝 + 3 颗光泽红浆果 + 卷曲红金丝带角饰，右下保持清爽克制）
  const blSize = Math.min(0.30, frameOuterW * 0.38, frameOuterH * 0.38);
  const blMat = makeDecorMat(blDecorTex);
  const blMesh = new THREE.Mesh(new THREE.PlaneGeometry(blSize, blSize), blMat);
  blMesh.position.set(-halfW + blSize * 0.24, -halfH + blSize * 0.24, 0.016);
  blMesh.userData.ignoreAO = true;
  cardGroup.add(blMesh);

  const decorMats = [tlMat, trMat, blMat];
  const decorMeshes = [tlMesh, trMesh, blMesh];

  // ④-B 右上内角边缘「深黑曜金边圆形雪花徽章」（固定正圆零拉伸）
  const badgeSize = 0.094;
  const badgeMat = new THREE.MeshStandardMaterial({
    color: 0xf7f2ea,
    map: badgeTex,
    emissive: 0xffffff,
    emissiveMap: badgeTex,
    emissiveIntensity: 0.26,
    roughness: 0.34,
    metalness: 0.42,
    envMapIntensity: 0.85,
    transparent: true,
    alphaTest: 0.02,
    depthWrite: false,
    opacity: 1.0,
  });
  const badgeMesh = new THREE.Mesh(new THREE.PlaneGeometry(badgeSize, badgeSize), badgeMat);
  badgeMesh.position.set(
    photoW * 0.5 + matSide * 0.10,
    photoCenterY + photoH * 0.5 + matTop * 0.10,
    0.015
  );
  badgeMesh.userData.ignoreAO = true;
  cardGroup.add(badgeMesh);

  // ⑤ 底部居中复古黄铜铭牌（✦ MERRY CHRISTMAS ✦，固定精巧宽高比零拉伸）
  const plaqueW = Math.min(0.42, Math.max(0.28, photoW * 0.74));
  const plaqueH = plaqueW * 0.225;
  const plaqueMat = new THREE.MeshPhysicalMaterial({
    color: 0xf6ebd4,
    map: plaqueTex,
    emissive: 0xf0d69a,
    emissiveMap: plaqueTex,
    emissiveIntensity: 0.18,
    metalness: 0.72,
    roughness: 0.28,
    clearcoat: 0.75,
    clearcoatRoughness: 0.18,
    envMapIntensity: 1.35,
    transparent: true,
    alphaTest: 0.02,
    depthWrite: false,
    opacity: 1.0,
  });
  const plaqueMesh = new THREE.Mesh(new THREE.PlaneGeometry(plaqueW, plaqueH), plaqueMat);
  plaqueMesh.position.set(0, -matOuterH * 0.5 + matBot * 0.34, 0.014);
  plaqueMesh.userData.ignoreAO = true;
  cardGroup.add(plaqueMesh);

  // ⑥-B 四角外缘极少量缓慢呼吸细碎微星闪光（与深空粒子背景自然融为一体）
  const sparkCoords: Array<[number, number, number, number, number]> = [
    [-halfW - 0.06, halfH + 0.07, 0.026, 0.0, 1.05],
    [-halfW + 0.14, halfH + 0.09, 0.025, 1.4, 0.78],
    [halfW + 0.07, halfH + 0.06, 0.025, 2.5, 0.95],
    [halfW + 0.08, halfH - 0.18, 0.024, 3.7, 0.72],
    [-halfW - 0.07, -halfH - 0.05, 0.025, 4.6, 0.90],
    [halfW + 0.06, -halfH - 0.06, 0.024, 5.5, 0.82],
    [-plaqueW * 0.58, -halfH - 0.05, 0.024, 2.0, 0.68],
    [plaqueW * 0.58, -halfH - 0.05, 0.024, 4.1, 0.68],
  ];
  const spPos = new Float32Array(sparkCoords.length * 3);
  const spPhase = new Float32Array(sparkCoords.length);
  const spSize = new Float32Array(sparkCoords.length);
  for (let i = 0; i < sparkCoords.length; i++) {
    spPos[i * 3] = sparkCoords[i][0];
    spPos[i * 3 + 1] = sparkCoords[i][1];
    spPos[i * 3 + 2] = sparkCoords[i][2];
    spPhase[i] = sparkCoords[i][3];
    spSize[i] = sparkCoords[i][4];
  }
  const sparkGeo = new THREE.BufferGeometry();
  sparkGeo.setAttribute('position', new THREE.BufferAttribute(spPos, 3));
  sparkGeo.setAttribute('aPhase', new THREE.BufferAttribute(spPhase, 1));
  sparkGeo.setAttribute('aSize', new THREE.BufferAttribute(spSize, 1));
  const cornerSparkMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uColor: { value: initSpark.clone() },
      uGoldColor: { value: frameColor.clone() },
      uTime: { value: 0 },
      uOpacity: { value: 0.75 },
    },
    vertexShader: /* glsl */ `
      attribute float aPhase;
      attribute float aSize;
      uniform float uTime;
      varying float vTwinkle;
      void main() {
        float wave = 0.5 + 0.5 * sin(uTime * 1.85 + aPhase);
        vTwinkle = pow(wave, 2.2);
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mvPos;
        float dist = max(1.2, -mvPos.z);
        gl_PointSize = clamp((38.0 / dist) * aSize * (0.72 + 0.45 * vTwinkle), 4.0, 18.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform vec3 uGoldColor;
      uniform float uOpacity;
      varying float vTwinkle;
      void main() {
        if (uOpacity < 0.004) discard;
        vec2 p = gl_PointCoord - 0.5;
        float d = length(p);
        if (d > 0.48) discard;
        float core = exp(-d * d * 42.0);
        float crossH = exp(-abs(p.y) * 26.0) * exp(-abs(p.x) * 6.5);
        float crossV = exp(-abs(p.x) * 26.0) * exp(-abs(p.y) * 6.5);
        float edgeMask = smoothstep(0.48, 0.24, d);
        float intensity = (core * 0.95 + (crossH + crossV) * 0.42) * edgeMask * (0.30 + 0.70 * vTwinkle) * uOpacity;
        if (intensity < 0.004) discard;
        vec3 col = mix(uGoldColor, uColor, core * 0.65 + 0.25);
        gl_FragColor = vec4(col * intensity, 1.0);
      }
    `,
  });
  const cornerSparkPoints = new THREE.Points(sparkGeo, cornerSparkMat);
  cornerSparkPoints.userData.ignoreAO = true;
  cardGroup.add(cornerSparkPoints);

  // ③-B 高清照片主体（真实内凹装裱纵深微阴影 + 自然清透微暖白平衡 + 极克制防眩玻璃微润光泽）
  const photoMat = new THREE.ShaderMaterial({
    transparent: true,
    side: THREE.FrontSide,
    uniforms: {
      uMap: { value: texture },
      uOpacity: { value: 1.0 },
      uDimVignette: { value: 0.08 },
      uPhotoSize: { value: new THREE.Vector2(photoW, photoH) },
      uTilt: { value: new THREE.Vector2(0, 0) },
      uGlassSheen: { value: 1.0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform float uOpacity;
      uniform float uDimVignette;
      uniform vec2 uPhotoSize;
      uniform vec2 uTilt;
      uniform float uGlassSheen;
      varying vec2 vUv;
      void main() {
        if (uOpacity < 0.005) discard;
        // 保留自然清透肤色与极轻微暖润白平衡，避免发灰遮脸
        vec3 texCol = texture2D(uMap, vUv).rgb * vec3(1.0, 0.992, 0.978);

        // 按真实世界物理尺寸计算照片四边内凹卡纸微阴影（横竖图阴影宽窄 1:1 一致）
        vec2 distFromMin = vUv * uPhotoSize;
        vec2 distFromMax = (1.0 - vUv) * uPhotoSize;
        float topShad = 1.0 - smoothstep(0.0, 0.036, distFromMax.y);
        float leftShad = 1.0 - smoothstep(0.0, 0.028, distFromMin.x);
        float rightShad = 1.0 - smoothstep(0.0, 0.028, distFromMax.x);
        float botShad = 1.0 - smoothstep(0.0, 0.022, distFromMin.y);
        // 顶边卡纸厚度投影略深，其余三边更柔和，模拟真实实体装裱纵深
        float matShadow = clamp(topShad * 0.165 + (leftShad + rightShad) * 0.095 + botShad * 0.068, 0.0, 0.24);

        vec2 edge = abs(vUv - 0.5) * 2.0;
        float vig = 1.0 - smoothstep(0.68, 1.12, length(edge)) * uDimVignette;
        vec3 col = texCol * (1.0 - matShadow) * vig;

        // 极克制博物馆防眩玻璃微润对角掠光（随鼠标微视差倾角流动，峰值 <= 0.032 绝不遮脸）
        vec2 centered = vUv - 0.5;
        float sweep = centered.x * 0.72 + centered.y * 0.69 - uTilt.y * 3.8 + uTilt.x * 2.6;
        float glassBand = exp(-pow((sweep + 0.16) / 0.22, 2.0)) * 0.026
          + exp(-pow((sweep - 0.28) / 0.11, 2.0)) * 0.011;
        col += vec3(1.0, 0.97, 0.92) * glassBand * uGlassSheen;

        gl_FragColor = vec4(col, uOpacity);
      }
    `,
  });
  const photoMesh = new THREE.Mesh(new THREE.PlaneGeometry(photoW + 0.004, photoH + 0.004), photoMat);
  photoMesh.position.set(0, photoCenterY, -0.0062);
  photoMesh.userData.ignoreAO = true;
  cardGroup.add(photoMesh);

  // ==================== B 层：三层清透光学星辰记忆泡 ====================
  // 基准光学半径 ≈ 0.158（较旧版 0.268 精准缩小 ~41%，精致略大于树上小玻璃彩球，毫无笨重感）

  // --- 层 ③：隐藏照片显影层（待机完全透明不绘制，悬停圆形羽化融入水晶环，零白雾） ---
  const orbPhotoMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
    uniforms: {
      uMap: { value: texture },
      uAspect: { value: safeAspect },
      uReveal: { value: 0.0 },
      uOpacity: { value: 1.0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform float uAspect;
      uniform float uReveal;
      uniform float uOpacity;
      varying vec2 vUv;

      void main() {
        float vis = uReveal * uOpacity;
        if (vis < 0.004) discard;

        vec2 sp = (vUv - 0.5) * 2.0;
        float r = length(sp);
        if (r >= 1.0) discard;

        float revealCurve = smoothstep(0.0, 1.0, uReveal);
        float activeR = mix(0.76, 1.0, revealCurve);
        // 边缘柔和羽化渐隐，优雅汇入水晶流光环内，绝无生硬切边或白雾
        float feather = 1.0 - smoothstep(activeR * 0.70, activeR, r);
        if (feather < 0.003) discard;

        // cover 比例防拉伸 + 极克制微球面聚焦感
        vec2 coverScale = uAspect >= 1.0 ? vec2(1.0 / uAspect, 1.0) : vec2(1.0, uAspect);
        float nz = sqrt(max(0.0, 1.0 - r * r));
        vec2 sampleP = sp * mix(0.92, 1.0, nz) * mix(1.06, 0.96, revealCurve);
        vec2 uv0 = vec2(0.5) + sampleP * 0.5 * coverScale;
        vec3 texCol = texture2D(uMap, clamp(uv0, 0.005, 0.995)).rgb;

        float softVig = 1.0 - smoothstep(0.62, 0.98, r) * 0.12;
        float outAlpha = feather * revealCurve * 0.94 * uOpacity;
        if (outAlpha < 0.003) discard;

        gl_FragColor = vec4(texCol * softVig, outAlpha);
      }
    `,
  });
  const orbPhotoMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.304, 0.304), orbPhotoMat);
  orbPhotoMesh.position.z = 0.002;
  orbPhotoMesh.visible = false;
  orbPhotoMesh.userData.ignoreAO = true;
  orbGroup.add(orbPhotoMesh);

  // --- 层 ②：中心悬浮发光钻石八面体 + 微缩四芒星光核 + 4 粒倾斜轨道环绕星尘 ---
  const starCoreGroup = new THREE.Group();
  starCoreGroup.position.z = 0.004;
  orbGroup.add(starCoreGroup);

  // ②-A：微缩发光钻石八面体（切面锐利折光，全主题联动，AdditiveBlending 绝不发灰）
  const diamondMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.FrontSide,
    uniforms: {
      uEdgeColor: { value: frameColor.clone() },
      uFacetColor: { value: initRibbon.clone() },
      uCoreColor: { value: initSpark.clone() },
      uOpacity: { value: 1.0 },
      uPulse: { value: 1.0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vViewPos;
      varying vec3 vViewNormal;
      varying vec3 vLocalPos;
      void main() {
        vLocalPos = position;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewPos = mvPos.xyz;
        vViewNormal = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uEdgeColor;
      uniform vec3 uFacetColor;
      uniform vec3 uCoreColor;
      uniform float uOpacity;
      uniform float uPulse;
      varying vec3 vViewPos;
      varying vec3 vViewNormal;
      varying vec3 vLocalPos;

      void main() {
        if (uOpacity < 0.004) discard;
        vec3 N = normalize(vViewNormal);
        vec3 V = normalize(-vViewPos);
        float ndotv = abs(dot(N, V));

        vec3 L1 = normalize(vec3(-0.48, 0.72, 0.50));
        vec3 L2 = normalize(vec3(0.62, -0.35, 0.70));
        float facetA = pow(max(0.0, dot(N, L1)), 3.0);
        float facetB = pow(max(0.0, dot(N, L2)), 4.0) * 0.55;
        float rim = pow(1.0 - ndotv, 1.85);
        float innerCore = smoothstep(0.055, 0.0, length(vLocalPos)) * 0.42;

        vec3 col =
          uEdgeColor * (0.28 + rim * 0.58) +
          uFacetColor * (facetA * 0.56 + facetB * 0.36 + 0.16) +
          uCoreColor * (pow(facetA, 2.2) * 0.65 + innerCore);
        col *= uOpacity * uPulse;
        if (max(col.r, max(col.g, col.b)) < 0.003) discard;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const diamondMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.044, 0), diamondMat);
  diamondMesh.scale.set(0.78, 1.24, 0.78);
  diamondMesh.userData.ignoreAO = true;
  starCoreGroup.add(diamondMesh);

  // ②-B：极细腻四芒星光核（贴合钻石星核中心呼吸闪烁，d=0.485 平滑归零防方斑）
  const starFlareMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.FrontSide,
    uniforms: {
      uCoreColor: { value: initSpark.clone() },
      uHaloColor: { value: initRibbon.clone() },
      uOpacity: { value: 1.0 },
      uPulse: { value: 1.0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uCoreColor;
      uniform vec3 uHaloColor;
      uniform float uOpacity;
      uniform float uPulse;
      varying vec2 vUv;

      void main() {
        if (uOpacity < 0.004) discard;
        vec2 p = vUv - 0.5;
        float d = length(p);
        if (d >= 0.485) discard;
        float env = smoothstep(0.485, 0.18, d);

        float core = exp(-d * d * 210.0) * 0.66;
        float rayH = exp(-abs(p.y) * 98.0) * exp(-abs(p.x) * 10.2);
        float rayV = exp(-abs(p.x) * 98.0) * exp(-abs(p.y) * 10.2);
        float diag = (
          exp(-abs(p.x + p.y) * 92.0) * exp(-abs(p.x - p.y) * 20.0) +
          exp(-abs(p.x - p.y) * 92.0) * exp(-abs(p.x + p.y) * 20.0)
        ) * 0.28;

        float starShape = (rayH + rayV) * 0.58 + diag;
        vec3 col = (uCoreColor * (core + starShape * 0.55) + uHaloColor * (starShape * 0.45 + exp(-d * d * 42.0) * 0.16)) * env;
        col *= uOpacity * uPulse;
        if (max(col.r, max(col.g, col.b)) < 0.002) discard;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const starFlareMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.24), starFlareMat);
  starFlareMesh.position.z = 0.001;
  starFlareMesh.userData.ignoreAO = true;
  starCoreGroup.add(starFlareMesh);

  // ②-C：4 粒环绕慢转的细碎星尘点（待机环绕钻石星核，悬停轻柔扩散至水晶环缘）
  const dustCount = 4;
  const dustGeo = new THREE.BufferGeometry();
  const dustPos = new Float32Array(dustCount * 3);
  const dustOrbit = new Float32Array([
    // radius, tiltRad, speed, phase
    0.094, 0.62, 0.72, 0.30,
    0.112, -0.78, -0.58, 1.85,
    0.124, 1.12, 0.64, 3.45,
    0.104, -0.44, -0.82, 5.05,
  ]);
  const dustSize = new Float32Array([1.0, 0.86, 0.78, 0.92]);
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  dustGeo.setAttribute('aOrbit', new THREE.BufferAttribute(dustOrbit, 4));
  dustGeo.setAttribute('aSize', new THREE.BufferAttribute(dustSize, 1));

  const orbitDustMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uCoreColor: { value: initSpark.clone() },
      uGlowColor: { value: initRibbon.clone() },
      uTime: { value: 0.0 },
      uSpread: { value: 1.0 },
      uOpacity: { value: 1.0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
    },
    vertexShader: /* glsl */ `
      attribute vec4 aOrbit;
      attribute float aSize;
      uniform float uTime;
      uniform float uSpread;
      uniform float uPixelRatio;
      varying float vTwinkle;

      void main() {
        float rad = aOrbit.x * uSpread;
        float tilt = aOrbit.y;
        float ang = aOrbit.w + uTime * aOrbit.z;
        float cx = cos(ang) * rad;
        float sy = sin(ang) * rad;
        vec3 orbPos = vec3(cx, sy * cos(tilt), sy * sin(tilt) * 0.45);

        vTwinkle = 0.65 + 0.35 * sin(uTime * 2.6 + aOrbit.w * 2.1);
        vec4 mvPos = modelViewMatrix * vec4(orbPos, 1.0);
        gl_Position = projectionMatrix * mvPos;
        float dist = max(1.0, -mvPos.z);
        gl_PointSize = clamp((42.0 / pow(dist, 0.65)) * aSize * uPixelRatio, 2.2, 10.5);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uCoreColor;
      uniform vec3 uGlowColor;
      uniform float uOpacity;
      varying float vTwinkle;

      void main() {
        if (uOpacity < 0.004) discard;
        vec2 p = gl_PointCoord - 0.5;
        float d = length(p);
        if (d >= 0.48) discard;
        float env = smoothstep(0.48, 0.08, d);
        float core = exp(-d * d * 42.0);
        float halo = exp(-d * d * 12.0) * 0.42;
        vec3 col = (uCoreColor * core + uGlowColor * halo) * env * vTwinkle * uOpacity;
        if (max(col.r, max(col.g, col.b)) < 0.003) discard;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const orbitDustPoints = new THREE.Points(dustGeo, orbitDustMat);
  orbitDustPoints.frustumCulled = false;
  orbitDustPoints.userData.ignoreAO = true;
  starCoreGroup.add(orbitDustPoints);

  // --- 层 ①：极清透 Fresnel 水晶微泡外壳（球心近乎 0 透明、绝不发灰挡树，边缘纤细折射流光环 + 弯月高光） ---
  const orbShellMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.FrontSide,
    uniforms: {
      uFrameColor: { value: frameColor.clone() },
      uRibbonColor: { value: initRibbon.clone() },
      uSparkColor: { value: initSpark.clone() },
      uHover: { value: 0.0 },
      uOpacity: { value: 1.0 },
      uSpinPhase: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uFrameColor;
      uniform vec3 uRibbonColor;
      uniform vec3 uSparkColor;
      uniform float uHover;
      uniform float uOpacity;
      uniform float uSpinPhase;
      varying vec2 vUv;

      void main() {
        if (uOpacity < 0.004) discard;
        vec2 p = vUv - 0.5;
        float d = length(p);
        if (d >= 0.495) discard;

        const float R = 0.345;
        float r = d / R;
        float inSphere = smoothstep(1.015, 0.945, r);
        float nz = r < 1.0 ? sqrt(max(0.0, 1.0 - r * r)) : 0.0;

        // 1. 极纤细锐利玻璃 Fresnel 折射流光环（球心完全通透绝不发灰）
        float crispRim = exp(-pow((r - 0.968) / 0.044, 2.0));
        float innerRim = exp(-pow((r - 0.895) / 0.062, 2.0)) * 0.22;
        // 超薄边缘 Fresnel 渐层：r < 0.6 时近乎 0，绝不挡树冠
        float thinGlass = (r < 1.0) ? pow(1.0 - nz, 5.2) * 0.28 : 0.0;

        float ang = atan(p.y, p.x);
        float flowA = 0.5 + 0.5 * sin(ang * 2.0 - uSpinPhase);
        float flowB = 0.5 + 0.5 * sin(ang * 3.0 + uSpinPhase * 1.35 + 1.2);
        float stream = 0.54 + 0.46 * (flowA * 0.65 + flowB * 0.35);

        vec3 rimTint = mix(uFrameColor, uRibbonColor, 0.35 + 0.48 * flowA);
        vec3 sharpRimCol = mix(rimTint, uSparkColor, 0.30 + 0.36 * pow(flowA, 3.0) + uHover * 0.16);
        float rimEnergy = (crispRim * (0.62 + uHover * 0.44) + innerRim * (0.40 + uHover * 0.26)) * stream;

        // 2. 极克制泡泡外缘微光晕（待机极轻、悬停点亮流光，d=0.495 平滑归零防方边）
        float outerGap = max(0.0, d - R * 0.97);
        float outerEnv = exp(-outerGap * outerGap * 460.0) * smoothstep(0.495, R * 0.98, d);
        float outerGlow = outerEnv * (0.11 + uHover * 0.34) * (0.76 + 0.24 * flowB);

        // 3. 左上一小道柔和弯月镜面高光 + 极微针尖反光（悬停显影照片时轻度退让）
        float dAng = atan(sin(ang - 2.28), cos(ang - 2.28));
        float arcMask = exp(-dAng * dAng * 4.8);
        float crescentR = 0.775 - dAng * dAng * 0.04;
        float crescentW = mix(0.028, 0.064, arcMask);
        float crescent = exp(-pow((r - crescentR) / crescentW, 2.0)) * arcMask * inSphere;

        vec2 pinDelta = (p / R) - vec2(-0.52, 0.56);
        float pinSpec = exp(-dot(pinDelta, pinDelta) * 145.0) * inSphere;
        float specWeight = mix(1.0, 0.38, uHover);
        vec3 specCol = mix(uRibbonColor, uSparkColor, 0.78) * (crescent * 0.46 + pinSpec * 0.38) * specWeight;

        // 右下极微弱折射回光，增强水晶泡轻盈立体感
        float dAng2 = atan(sin(ang + 0.86), cos(ang + 0.86));
        float counterArc = exp(-dAng2 * dAng2 * 6.5) * exp(-pow((r - 0.86) / 0.055, 2.0)) * inSphere * 0.20 * specWeight;

        vec3 col =
          sharpRimCol * rimEnergy +
          uRibbonColor * thinGlass * (0.72 + uHover * 0.32) +
          mix(uFrameColor, uRibbonColor, 0.55) * outerGlow +
          specCol +
          uFrameColor * counterArc;
        col *= uOpacity;
        if (max(col.r, max(col.g, col.b)) < 0.002) discard;

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const orbShellMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.46), orbShellMat);
  orbShellMesh.position.z = 0.008;
  orbShellMesh.userData.ignoreAO = true;
  orbGroup.add(orbShellMesh);

  // 统一不可见交互拾取面（zero colorWrite，零着色开销且在球/框双态无缝保持悬停与点击）
  const hitMat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    depthWrite: false,
    colorWrite: false,
    side: THREE.DoubleSide,
  });
  const hitMesh = new THREE.Mesh(new THREE.PlaneGeometry(frameOuterW, frameOuterH), hitMat);
  hitMesh.position.z = 0.036;
  hitMesh.userData.ignoreAO = true;
  group.add(hitMesh);

  return {
    group,
    cardGroup,
    orbGroup,
    starCoreGroup,
    frameMat,
    matCardMat,
    filletMat,
    decorMats,
    badgeMat,
    plaqueMat,
    haloMat,
    cornerSparkMat,
    photoMat,
    haloMesh,
    backMesh,
    frameMesh,
    matCardMesh,
    filletMesh,
    decorMeshes,
    badgeMesh,
    plaqueMesh,
    cornerSparkPoints,
    frameOuterW,
    frameOuterH,
    orbShellMat,
    diamondMesh,
    diamondMat,
    starFlareMesh,
    starFlareMat,
    orbitDustPoints,
    orbitDustMat,
    orbPhotoMesh,
    orbPhotoMat,
    orbShellMesh,
    backMat,
    photoMesh,
    hitMesh,
  };
}
