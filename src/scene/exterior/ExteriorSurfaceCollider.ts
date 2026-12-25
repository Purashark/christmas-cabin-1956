import * as THREE from 'three';

export type ExteriorSurfaceTag = 'house' | 'car' | 'props' | 'ground';

export interface ColliderRootSpec {
  root: THREE.Object3D;
  tag: ExteriorSurfaceTag;
}

export interface SurfaceHit {
  point: THREE.Vector3;
  normal: THREE.Vector3;
  distance: number;
  tag: ExteriorSurfaceTag;
}

export interface HorizontalCollision {
  point: THREE.Vector3;
  normal: THREE.Vector3;
  distance: number;
  tag: ExteriorSurfaceTag;
}

export interface HorizontalClearanceHit {
  pushX: number;
  pushZ: number;
  normal: THREE.Vector3;
  penetration: number;
  tag: ExteriorSurfaceTag;
}

export interface FootprintDownwardHit {
  centerHit: SurfaceHit | null;
  highestHit: SurfaceHit | null;
  highestOffsetX: number;
  highestOffsetZ: number;
}

export interface SegmentHit {
  point: THREE.Vector3;
  normal: THREE.Vector3;
  distance: number;
  tag: ExteriorSurfaceTag;
  mesh: THREE.Object3D | null;
}

export interface LandingSolution {
  kind: 'stable' | 'steep_deflect' | 'overhang_slip';
  position: THREE.Vector3;
  normal: THREE.Vector3;
  pushDir: THREE.Vector3;
  tag: ExteriorSurfaceTag;
  slopeSin: number;
}

export interface LandingPoseOptions {
  /** Minimum surface normal.y treated as landable (default 0.65). */
  minNormalY?: number;
  /** Multiplier applied to halfW when probing the 8-point perimeter footprint (default 1.0). */
  footprintScale?: number;
  /** Number of overhanging perimeter probes that trigger overhang_slip (default 3). */
  overhangThreshold?: number;
  /** Height drop threshold (m) below a perimeter corner considered overhanging (default -0.32). */
  overhangDrop?: number;
  /** Allow resting cleanly on narrow flat-ish props (brick pillar caps, bench slats, car hood/roof, stone steps) when center core is supported. */
  allowNarrowSupport?: boolean;
}

interface ColliderEntry {
  mesh: THREE.Mesh;
  tag: ExteriorSurfaceTag;
  worldBox: THREE.Box3;
  isTerrain: boolean;
}

const WORLD_UP = new THREE.Vector3(0, 1, 0);
const CLEARANCE_DIRS_8: ReadonlyArray<readonly [number, number]> = [
  [1, 0],
  [Math.SQRT1_2, Math.SQRT1_2],
  [0, 1],
  [-Math.SQRT1_2, Math.SQRT1_2],
  [-1, 0],
  [-Math.SQRT1_2, -Math.SQRT1_2],
  [0, -1],
  [Math.SQRT1_2, -Math.SQRT1_2],
];
const OVERHEAD_OFFSETS_5: ReadonlyArray<readonly [number, number]> = [
  [0, 0],
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

const TAG_TO_CODE: Record<ExteriorSurfaceTag, number> = {
  house: 0,
  car: 1,
  props: 2,
  ground: 3,
};
const CODE_TO_TAG: ReadonlyArray<ExteriorSurfaceTag> = ['house', 'car', 'props', 'ground'];

// Per-triangle stride in flat Float32Array:
// [0..2]=v0, [3..5]=e1(v1-v0), [6..8]=e2(v2-v0), [9..11]=unitNormal, [12]=minY, [13]=maxY
const TRI_STRIDE = 14;
const CELL_SIZE = 1.0;

function hasSolidMaterial(material: THREE.Material | THREE.Material[]): boolean {
  const list = Array.isArray(material) ? material : [material];
  for (const mat of list) {
    if (!mat || mat.visible === false) continue;
    if (mat.blending === THREE.AdditiveBlending) continue;
    if (mat.side === THREE.BackSide) continue;
    if (mat.transparent && (!mat.depthWrite || mat.opacity < 0.35)) continue;
    return true;
  }
  return false;
}

/**
 * High-speed 3D exterior surface collider backed by a cached CSR 2D Uniform Spatial Grid
 * over flat world-space triangles (1.0m cells + per-cell minY/maxY bounds).
 *
 * Delivers triangle-exact collision against hero_house, porch eaves, vintage car, spruces,
 * fences, and neighbor cottages at sub-millisecond cost (< 0.2ms/frame for 10+ falling gifts
 * & snowballs) while skipping invisible hitboxes, sprites, sky dome, and pure terrain meshes
 * (which use the O(1) analytical ground height function).
 */
export class ExteriorSurfaceCollider {
  private rootSpecs: ColliderRootSpec[];
  private getGroundHeightAt: (x: number, z: number) => number;
  private excludedObjects: Set<THREE.Object3D>;
  private bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  private entries: ColliderEntry[] = [];
  private entryMeshes: THREE.Mesh[] = [];

  // Cached 2D CSR spatial grid over world-space non-terrain triangles
  private gridCols = 0;
  private gridRows = 0;
  private gridMinX = 0;
  private gridMinZ = 0;
  private triCount = 0;
  private triData = new Float32Array(0);
  private triTag = new Uint8Array(0);
  private triMeshIdx = new Uint16Array(0);
  private triStamp = new Uint32Array(0);
  private queryStamp = 1;
  private cellStart = new Uint32Array(0);
  private cellEnd = new Uint32Array(0);
  private cellTris = new Uint32Array(0);
  private cellMinY = new Float32Array(0);
  private cellMaxY = new Float32Array(0);
  private lastBuildSignature = '';

  // Reusable scratch objects (zero per-frame heap churn)
  private localTrisBuf: number[] = [];
  private tmpSize = new THREE.Vector3();
  private tmpMat = new THREE.Matrix4();
  private tmpWorldMat = new THREE.Matrix4();
  private tmpInstBox = new THREE.Box3();
  private tmpQuat = new THREE.Quaternion();
  private tmpYawQuat = new THREE.Quaternion();
  private tmpCorner = new THREE.Vector3();
  private tmpCandCenter = new THREE.Vector3();
  private tmpDir = new THREE.Vector3();
  private tmpProbeHit: SurfaceHit = {
    point: new THREE.Vector3(),
    normal: new THREE.Vector3(0, 1, 0),
    distance: Infinity,
    tag: 'ground',
  };

  constructor(
    rootSpecs: ColliderRootSpec[],
    getGroundHeightAt: (x: number, z: number) => number,
    excludedObjects: THREE.Object3D[] = [],
    bounds = { minX: -26, maxX: 26, minZ: -20, maxZ: 22 }
  ) {
    this.rootSpecs = rootSpecs;
    this.getGroundHeightAt = getGroundHeightAt;
    this.excludedObjects = new Set(excludedObjects);
    this.bounds = bounds;
    this.gridMinX = bounds.minX;
    this.gridMinZ = bounds.minZ;
    this.gridCols = Math.max(1, Math.ceil((bounds.maxX - bounds.minX) / CELL_SIZE));
    this.gridRows = Math.max(1, Math.ceil((bounds.maxZ - bounds.minZ) / CELL_SIZE));
  }

  private nextStamp(): number {
    this.queryStamp++;
    if (this.queryStamp >= 0xfffffff0) {
      this.triStamp.fill(0);
      this.queryStamp = 1;
    }
    return this.queryStamp;
  }

  /**
   * Re-scans visible solid meshes across all registered exterior roots and rebuilds the
   * 2D spatial triangle grid ONLY when scene meshes/geometry actually changed.
   */
  refresh(force = false): void {
    this.entries = [];

    for (const spec of this.rootSpecs) {
      spec.root.updateWorldMatrix(true, true);
      this.collectRecursive(spec.root, spec.tag);
    }

    // Build lightweight signature to skip redundant grid rebuilds on repeated mode starts
    let nonTerrainCount = 0;
    let totalGeoCount = 0;
    let totalInstCount = 0;
    for (let i = 0; i < this.entries.length; i++) {
      const e = this.entries[i];
      if (e.isTerrain) continue;
      nonTerrainCount++;
      const pos = e.mesh.geometry.attributes.position;
      if (pos) totalGeoCount += pos.count;
      if (e.mesh instanceof THREE.InstancedMesh) {
        totalInstCount += e.mesh.count;
      }
    }
    const sig = `${nonTerrainCount}:${totalGeoCount}:${totalInstCount}`;
    if (!force && sig === this.lastBuildSignature && this.triCount > 0) {
      return;
    }
    this.lastBuildSignature = sig;
    this.buildSpatialGrid();
  }

  getEntryCount(): number {
    return this.entries.length;
  }

  private collectRecursive(obj: THREE.Object3D, tag: ExteriorSurfaceTag): void {
    if (obj.visible === false || this.excludedObjects.has(obj)) return;

    if (obj instanceof THREE.Mesh) {
      if (!obj.userData?.interactive && !obj.userData?.ignoreCollider && obj.geometry && hasSolidMaterial(obj.material)) {
        const worldBox = new THREE.Box3();
        if (obj instanceof THREE.InstancedMesh) {
          if (typeof obj.computeBoundingBox === 'function') {
            obj.computeBoundingBox();
          }
          if (obj.boundingBox && !obj.boundingBox.isEmpty()) {
            worldBox.copy(obj.boundingBox).applyMatrix4(obj.matrixWorld);
          } else {
            worldBox.setFromObject(obj);
          }
        } else {
          if (!obj.geometry.boundingBox) {
            obj.geometry.computeBoundingBox();
          }
          if (obj.geometry.boundingBox && !obj.geometry.boundingBox.isEmpty()) {
            worldBox.copy(obj.geometry.boundingBox).applyMatrix4(obj.matrixWorld);
          }
        }

        if (!worldBox.isEmpty()) {
          worldBox.getSize(this.tmpSize);
          const isHugeSkyShell = this.tmpSize.y > 28 && Math.max(this.tmpSize.x, this.tmpSize.z) > 65;
          const overlapsPlayZone =
            worldBox.max.x >= this.bounds.minX &&
            worldBox.min.x <= this.bounds.maxX &&
            worldBox.max.z >= this.bounds.minZ &&
            worldBox.min.z <= this.bounds.maxZ;

          if (!isHugeSkyShell && overlapsPlayZone) {
            // Identify continuous snow terrain & flat road/sidewalk ribbons, while treating
            // vertical structures inside neighborhood.group (neighbor cottages, spruces, fences,
            // lampposts, parked distant cars) as solid non-terrain obstacles!
            const isFlatGroundRibbon =
              tag === 'ground' &&
              !(obj instanceof THREE.InstancedMesh) &&
              worldBox.max.y < 0.55 &&
              this.tmpSize.y < 0.6;
            const isTerrain =
              isFlatGroundRibbon ||
              (tag === 'ground' &&
                !(obj instanceof THREE.InstancedMesh) &&
                this.tmpSize.x > 90 &&
                this.tmpSize.z > 90 &&
                this.tmpSize.y < 6);
            const effectiveTag: ExteriorSurfaceTag =
              tag === 'ground' && !isTerrain ? 'props' : tag;
            this.entries.push({ mesh: obj, tag: effectiveTag, worldBox, isTerrain });
          }
        }
      }
    }

    for (let i = 0; i < obj.children.length; i++) {
      this.collectRecursive(obj.children[i], tag);
    }
  }

  /**
   * Builds a cache-friendly 2D CSR grid of world-space non-terrain triangles once per asset load.
   * InstancedMeshes are culled per-instance against play-zone bounds before flattening.
   */
  private buildSpatialGrid(): void {
    const cols = this.gridCols;
    const rows = this.gridRows;
    const totalCells = cols * rows;
    const minX = this.gridMinX;
    const minZ = this.gridMinZ;
    const maxX = this.bounds.maxX;
    const maxZ = this.bounds.maxZ;
    const invCell = 1 / CELL_SIZE;

    const cellMinY = new Float32Array(totalCells);
    const cellMaxY = new Float32Array(totalCells);
    cellMinY.fill(Infinity);
    cellMaxY.fill(-Infinity);
    const cellCounts = new Uint32Array(totalCells);

    // Pass 1: Determine exact upper bound of triangle count inside play zone
    const activeMeshes: THREE.Mesh[] = [];
    const activeJobs: Array<{
      mesh: THREE.Mesh;
      meshIdx: number;
      tagCode: number;
      matrices: Float32Array[];
      triCap: number;
    }> = [];

    let maxTris = 0;
    for (let i = 0; i < this.entries.length; i++) {
      const entry = this.entries[i];
      if (entry.isTerrain) continue;
      const mesh = entry.mesh;
      const geo = mesh.geometry;
      const posAttr = geo.attributes.position;
      if (!posAttr || posAttr.count < 3) continue;
      const indexAttr = geo.index;
      const meshTriCount = indexAttr ? Math.floor(indexAttr.count / 3) : Math.floor(posAttr.count / 3);
      if (meshTriCount <= 0) continue;

      const meshIdx = activeMeshes.length;
      const tagCode = TAG_TO_CODE[entry.tag];

      if (mesh instanceof THREE.InstancedMesh) {
        if (!geo.boundingBox) geo.computeBoundingBox();
        const localBox = geo.boundingBox;
        const mats: Float32Array[] = [];
        for (let inst = 0; inst < mesh.count; inst++) {
          mesh.getMatrixAt(inst, this.tmpMat);
          this.tmpWorldMat.multiplyMatrices(mesh.matrixWorld, this.tmpMat);
          if (localBox && !localBox.isEmpty()) {
            this.tmpInstBox.copy(localBox).applyMatrix4(this.tmpWorldMat);
            if (
              this.tmpInstBox.max.x < minX ||
              this.tmpInstBox.min.x > maxX ||
              this.tmpInstBox.max.z < minZ ||
              this.tmpInstBox.min.z > maxZ
            ) {
              continue;
            }
          }
          mats.push(new Float32Array(this.tmpWorldMat.elements));
        }
        if (mats.length === 0) continue;
        activeMeshes.push(mesh);
        const cap = mats.length * meshTriCount;
        maxTris += cap;
        activeJobs.push({ mesh, meshIdx, tagCode, matrices: mats, triCap: meshTriCount });
      } else {
        activeMeshes.push(mesh);
        maxTris += meshTriCount;
        activeJobs.push({
          mesh,
          meshIdx,
          tagCode,
          matrices: [new Float32Array(mesh.matrixWorld.elements)],
          triCap: meshTriCount,
        });
      }
    }

    this.entryMeshes = activeMeshes;

    if (maxTris === 0) {
      this.triCount = 0;
      this.triData = new Float32Array(0);
      this.triTag = new Uint8Array(0);
      this.triMeshIdx = new Uint16Array(0);
      this.triStamp = new Uint32Array(0);
      this.cellStart = new Uint32Array(totalCells);
      this.cellEnd = new Uint32Array(totalCells);
      this.cellTris = new Uint32Array(0);
      this.cellMinY = cellMinY;
      this.cellMaxY = cellMaxY;
      return;
    }

    const triData = new Float32Array(maxTris * TRI_STRIDE);
    const triTag = new Uint8Array(maxTris);
    const triMeshIdx = new Uint16Array(maxTris);
    // Pack [gx0, gx1, gz0, gz1] into 1 uint32 (valid for gridCols/gridRows <= 255)
    const triCellRect = new Uint32Array(maxTris);

    let triWrite = 0;
    let totalRefs = 0;

    // Pass 2: Extract world-space triangles, compute normals & cell bounds, count per-cell refs
    for (let j = 0; j < activeJobs.length; j++) {
      const job = activeJobs[j];
      const geo = job.mesh.geometry;
      const posAttr = geo.attributes.position;
      const indexAttr = geo.index;
      const posArr = posAttr.array as ArrayLike<number>;
      const posStride = posAttr.itemSize;
      const idxArr = indexAttr ? (indexAttr.array as ArrayLike<number>) : null;
      const triCap = job.triCap;

      for (let mIdx = 0; mIdx < job.matrices.length; mIdx++) {
        const m = job.matrices[mIdx];
        const m0 = m[0], m1 = m[1], m2 = m[2];
        const m4 = m[4], m5 = m[5], m6 = m[6];
        const m8 = m[8], m9 = m[9], m10 = m[10];
        const m12 = m[12], m13 = m[13], m14 = m[14];

        // Check 3x3 determinant to keep consistent outward winding under negative scale
        const det3 =
          m0 * (m5 * m10 - m6 * m9) -
          m4 * (m1 * m10 - m2 * m9) +
          m8 * (m1 * m6 - m2 * m5);
        const flipWinding = det3 < 0;

        for (let t = 0; t < triCap; t++) {
          const i0 = (idxArr ? idxArr[t * 3] : t * 3) * posStride;
          const i1 = (idxArr ? idxArr[t * 3 + (flipWinding ? 2 : 1)] : t * 3 + (flipWinding ? 2 : 1)) * posStride;
          const i2 = (idxArr ? idxArr[t * 3 + (flipWinding ? 1 : 2)] : t * 3 + (flipWinding ? 1 : 2)) * posStride;

          const lx0 = posArr[i0], ly0 = posArr[i0 + 1], lz0 = posArr[i0 + 2];
          const lx1 = posArr[i1], ly1 = posArr[i1 + 1], lz1 = posArr[i1 + 2];
          const lx2 = posArr[i2], ly2 = posArr[i2 + 1], lz2 = posArr[i2 + 2];

          const v0x = m0 * lx0 + m4 * ly0 + m8 * lz0 + m12;
          const v0y = m1 * lx0 + m5 * ly0 + m9 * lz0 + m13;
          const v0z = m2 * lx0 + m6 * ly0 + m10 * lz0 + m14;

          const v1x = m0 * lx1 + m4 * ly1 + m8 * lz1 + m12;
          const v1y = m1 * lx1 + m5 * ly1 + m9 * lz1 + m13;
          const v1z = m2 * lx1 + m6 * ly1 + m10 * lz1 + m14;

          const v2x = m0 * lx2 + m4 * ly2 + m8 * lz2 + m12;
          const v2y = m1 * lx2 + m5 * ly2 + m9 * lz2 + m13;
          const v2z = m2 * lx2 + m6 * ly2 + m10 * lz2 + m14;

          const tMinX = v0x < v1x ? (v0x < v2x ? v0x : v2x) : (v1x < v2x ? v1x : v2x);
          const tMaxX = v0x > v1x ? (v0x > v2x ? v0x : v2x) : (v1x > v2x ? v1x : v2x);
          if (tMaxX < minX || tMinX > maxX) continue;

          const tMinZ = v0z < v1z ? (v0z < v2z ? v0z : v2z) : (v1z < v2z ? v1z : v2z);
          const tMaxZ = v0z > v1z ? (v0z > v2z ? v0z : v2z) : (v1z > v2z ? v1z : v2z);
          if (tMaxZ < minZ || tMinZ > maxZ) continue;

          const e1x = v1x - v0x;
          const e1y = v1y - v0y;
          const e1z = v1z - v0z;
          const e2x = v2x - v0x;
          const e2y = v2y - v0y;
          const e2z = v2z - v0z;

          const nx = e1y * e2z - e1z * e2y;
          const ny = e1z * e2x - e1x * e2z;
          const nz = e1x * e2y - e1y * e2x;
          const nLenSq = nx * nx + ny * ny + nz * nz;
          if (nLenSq < 1e-11) continue;
          const invN = 1 / Math.sqrt(nLenSq);

          const tMinY = v0y < v1y ? (v0y < v2y ? v0y : v2y) : (v1y < v2y ? v1y : v2y);
          const tMaxY = v0y > v1y ? (v0y > v2y ? v0y : v2y) : (v1y > v2y ? v1y : v2y);

          let gx0 = Math.floor((tMinX - minX) * invCell);
          let gx1 = Math.floor((tMaxX - minX) * invCell);
          let gz0 = Math.floor((tMinZ - minZ) * invCell);
          let gz1 = Math.floor((tMaxZ - minZ) * invCell);
          if (gx0 < 0) gx0 = 0;
          if (gx1 >= cols) gx1 = cols - 1;
          if (gz0 < 0) gz0 = 0;
          if (gz1 >= rows) gz1 = rows - 1;

          const base = triWrite * TRI_STRIDE;
          triData[base] = v0x;
          triData[base + 1] = v0y;
          triData[base + 2] = v0z;
          triData[base + 3] = e1x;
          triData[base + 4] = e1y;
          triData[base + 5] = e1z;
          triData[base + 6] = e2x;
          triData[base + 7] = e2y;
          triData[base + 8] = e2z;
          triData[base + 9] = nx * invN;
          triData[base + 10] = ny * invN;
          triData[base + 11] = nz * invN;
          triData[base + 12] = tMinY;
          triData[base + 13] = tMaxY;

          triTag[triWrite] = job.tagCode;
          triMeshIdx[triWrite] = job.meshIdx;
          triCellRect[triWrite] = gx0 | (gx1 << 8) | (gz0 << 16) | (gz1 << 24);
          triWrite++;

          for (let gz = gz0; gz <= gz1; gz++) {
            const rowOff = gz * cols;
            for (let gx = gx0; gx <= gx1; gx++) {
              const c = rowOff + gx;
              cellCounts[c]++;
              if (tMinY < cellMinY[c]) cellMinY[c] = tMinY;
              if (tMaxY > cellMaxY[c]) cellMaxY[c] = tMaxY;
            }
          }
          totalRefs += (gx1 - gx0 + 1) * (gz1 - gz0 + 1);
        }
      }
    }

    // Pass 3: Prefix sums + scatter triangle indices into CSR cellTris array
    const cellStart = new Uint32Array(totalCells);
    const cellCursor = new Uint32Array(totalCells);
    let offset = 0;
    for (let c = 0; c < totalCells; c++) {
      cellStart[c] = offset;
      cellCursor[c] = offset;
      offset += cellCounts[c];
    }

    const cellTris = new Uint32Array(totalRefs);
    for (let t = 0; t < triWrite; t++) {
      const rect = triCellRect[t];
      const gx0 = rect & 0xff;
      const gx1 = (rect >>> 8) & 0xff;
      const gz0 = (rect >>> 16) & 0xff;
      const gz1 = (rect >>> 24) & 0xff;
      for (let gz = gz0; gz <= gz1; gz++) {
        const rowOff = gz * cols;
        for (let gx = gx0; gx <= gx1; gx++) {
          const c = rowOff + gx;
          cellTris[cellCursor[c]++] = t;
        }
      }
    }

    this.triCount = triWrite;
    this.triData = triData;
    this.triTag = triTag;
    this.triMeshIdx = triMeshIdx;
    this.triStamp = new Uint32Array(triWrite);
    this.queryStamp = 1;
    this.cellStart = cellStart;
    this.cellEnd = cellCursor;
    this.cellTris = cellTris;
    this.cellMinY = cellMinY;
    this.cellMaxY = cellMaxY;
  }

  /**
   * O(1) upper-bound query for the highest non-terrain obstacle inside a horizontal disk.
   * Returns `-Infinity` over open snow/sky so airborne gifts can bypass all obstacle probes instantly.
   */
  getMaxSurfaceYInDisk(centerX: number, centerZ: number, radius: number): number {
    if (this.triCount === 0) return -Infinity;
    const cols = this.gridCols;
    const rows = this.gridRows;
    const invCell = 1 / CELL_SIZE;
    let gx0 = Math.floor((centerX - radius - this.gridMinX) * invCell);
    let gx1 = Math.floor((centerX + radius - this.gridMinX) * invCell);
    let gz0 = Math.floor((centerZ - radius - this.gridMinZ) * invCell);
    let gz1 = Math.floor((centerZ + radius - this.gridMinZ) * invCell);
    if (gx1 < 0 || gx0 >= cols || gz1 < 0 || gz0 >= rows) return -Infinity;
    if (gx0 < 0) gx0 = 0;
    if (gx1 >= cols) gx1 = cols - 1;
    if (gz0 < 0) gz0 = 0;
    if (gz1 >= rows) gz1 = rows - 1;

    let maxY = -Infinity;
    const cMaxY = this.cellMaxY;
    for (let gz = gz0; gz <= gz1; gz++) {
      const rowOff = gz * cols;
      for (let gx = gx0; gx <= gx1; gx++) {
        const y = cMaxY[rowOff + gx];
        if (y > maxY) maxY = y;
      }
    }
    return maxY;
  }

  private computeGroundNormal(x: number, z: number, out: THREE.Vector3): THREE.Vector3 {
    const eps = 0.25;
    const hL = this.getGroundHeightAt(x - eps, z);
    const hR = this.getGroundHeightAt(x + eps, z);
    const hD = this.getGroundHeightAt(x, z - eps);
    const hU = this.getGroundHeightAt(x, z + eps);
    return out.set(hL - hR, 2 * eps, hD - hU).normalize();
  }

  /**
   * Finds the highest solid exterior surface strictly at or below `topY` within `maxDist`.
   * Uses a single 2D grid cell + specialized 2D barycentric vertical intersection (< 1us)
   * combined with the O(1) analytical snow ground elevation.
   */
  sampleDownward(
    x: number,
    topY: number,
    z: number,
    maxDist = 20,
    out?: SurfaceHit
  ): SurfaceHit | null {
    const result: SurfaceHit = out ?? {
      point: new THREE.Vector3(),
      normal: new THREE.Vector3(0, 1, 0),
      distance: Infinity,
      tag: 'ground',
    };

    const minY = topY - maxDist;
    let bestY = -Infinity;
    let bestTri = -1;

    if (this.triCount > 0) {
      const gx = Math.floor((x - this.gridMinX) / CELL_SIZE);
      const gz = Math.floor((z - this.gridMinZ) / CELL_SIZE);
      if (gx >= 0 && gx < this.gridCols && gz >= 0 && gz < this.gridRows) {
        const c = gz * this.gridCols + gx;
        const start = this.cellStart[c];
        const end = this.cellEnd[c];
        if (end > start && topY >= this.cellMinY[c] - 0.04 && minY <= this.cellMaxY[c] + 0.04) {
          const td = this.triData;
          const ct = this.cellTris;
          const topLim = topY + 0.02;

          for (let idx = start; idx < end; idx++) {
            const t = ct[idx];
            const b = t * TRI_STRIDE;
            if (td[b + 13] < minY || td[b + 12] > topLim || td[b + 13] <= bestY) continue;

            const e1x = td[b + 3];
            const e1z = td[b + 5];
            const e2x = td[b + 6];
            const e2z = td[b + 8];
            const det = e1x * e2z - e1z * e2x;
            if (det > -1e-8 && det < 1e-8) continue;

            const rx = x - td[b];
            const rz = z - td[b + 2];
            const invDet = 1 / det;
            const u = (rx * e2z - rz * e2x) * invDet;
            if (u < -1e-4 || u > 1.0001) continue;
            const v = (e1x * rz - e1z * rx) * invDet;
            if (v < -1e-4 || u + v > 1.0001) continue;

            const hitY = td[b + 1] + u * td[b + 4] + v * td[b + 7];
            if (hitY <= topLim && hitY >= minY && hitY > bestY) {
              bestY = hitY;
              bestTri = t;
            }
          }
        }
      }
    }

    let found = false;
    if (bestTri !== -1) {
      found = true;
      const b = bestTri * TRI_STRIDE;
      result.point.set(x, bestY, z);
      result.distance = Math.max(0, topY - bestY);
      result.tag = CODE_TO_TAG[this.triTag[bestTri]];
      let nx = this.triData[b + 9];
      let ny = this.triData[b + 10];
      let nz = this.triData[b + 11];
      if (ny < 0) {
        nx = -nx;
        ny = -ny;
        nz = -nz;
      }
      result.normal.set(nx, ny, nz);
    }

    // Analytical snow ground safeguard (guarantees zero ground penetration even at terrain seams)
    const groundY = this.getGroundHeightAt(x, z);
    if (groundY <= topY + 0.12) {
      const gDist = Math.max(0, topY - groundY);
      if (!found || groundY > result.point.y + 0.005) {
        if (gDist <= maxDist + 0.15) {
          found = true;
          result.point.set(x, groundY, z);
          result.distance = gDist;
          result.tag = 'ground';
          this.computeGroundNormal(x, z, result.normal);
        }
      }
    }

    return found ? result : null;
  }

  /**
   * Continuous swept horizontal raycheck against spatially indexed triangles.
   */
  sweepHorizontal(
    from: THREE.Vector3,
    to: THREE.Vector3,
    radius: number,
    out?: HorizontalCollision,
    maxSlopeNormalY = 0.5
  ): HorizontalCollision | null {
    if (this.triCount === 0) return null;
    const dx = to.x - from.x;
    const dz = to.z - from.z;
    const horizDist = Math.hypot(dx, dz);
    if (horizDist < 1e-4) return null;

    const inv = 1 / horizDist;
    const dirX = dx * inv;
    const dirZ = dz * inv;
    const rayFar = horizDist + radius;
    const ox = from.x;
    const oy = from.y;
    const oz = from.z;
    const endX = ox + dirX * rayFar;
    const endZ = oz + dirZ * rayFar;

    const cols = this.gridCols;
    const rows = this.gridRows;
    const invCell = 1 / CELL_SIZE;
    let gx0 = Math.floor((Math.min(ox, endX) - this.gridMinX) * invCell);
    let gx1 = Math.floor((Math.max(ox, endX) - this.gridMinX) * invCell);
    let gz0 = Math.floor((Math.min(oz, endZ) - this.gridMinZ) * invCell);
    let gz1 = Math.floor((Math.max(oz, endZ) - this.gridMinZ) * invCell);
    if (gx1 < 0 || gx0 >= cols || gz1 < 0 || gz0 >= rows) return null;
    if (gx0 < 0) gx0 = 0;
    if (gx1 >= cols) gx1 = cols - 1;
    if (gz0 < 0) gz0 = 0;
    if (gz1 >= rows) gz1 = rows - 1;

    const stamp = this.nextStamp();
    const tStamp = this.triStamp;
    const td = this.triData;
    const ct = this.cellTris;
    const cStart = this.cellStart;
    const cEnd = this.cellEnd;
    const cMinY = this.cellMinY;
    const cMaxY = this.cellMaxY;

    let bestDist = rayFar;
    let bestTri = -1;
    let bestNx = -dirX;
    let bestNy = 0;
    let bestNz = -dirZ;

    for (let gz = gz0; gz <= gz1; gz++) {
      const rowOff = gz * cols;
      for (let gx = gx0; gx <= gx1; gx++) {
        const c = rowOff + gx;
        const start = cStart[c];
        const end = cEnd[c];
        if (end <= start || oy < cMinY[c] - 0.01 || oy > cMaxY[c] + 0.01) continue;

        for (let idx = start; idx < end; idx++) {
          const t = ct[idx];
          if (tStamp[t] === stamp) continue;
          tStamp[t] = stamp;

          const b = t * TRI_STRIDE;
          if (oy < td[b + 12] - 0.005 || oy > td[b + 13] + 0.005) continue;

          const e1x = td[b + 3], e1y = td[b + 4], e1z = td[b + 5];
          const e2x = td[b + 6], e2y = td[b + 7], e2z = td[b + 8];

          // Specialized horizontal (dy === 0) Möller-Trumbore intersection
          const px = -dirZ * e2y;
          const py = dirZ * e2x - dirX * e2z;
          const pz = dirX * e2y;
          const det = e1x * px + e1y * py + e1z * pz;
          if (det > -1e-7 && det < 1e-7) continue;

          const invDet = 1 / det;
          const tx = ox - td[b];
          const ty = oy - td[b + 1];
          const tz = oz - td[b + 2];
          const u = (tx * px + ty * py + tz * pz) * invDet;
          if (u < -1e-4 || u > 1.0001) continue;

          const qx = ty * e1z - tz * e1y;
          const qy = tz * e1x - tx * e1z;
          const qz = tx * e1y - ty * e1x;
          const v = (dirX * qx + dirZ * qz) * invDet;
          if (v < -1e-4 || u + v > 1.0001) continue;

          const dist = (e2x * qx + e2y * qy + e2z * qz) * invDet;
          if (dist < 0 || dist >= bestDist) continue;

          let nx = td[b + 9], ny = td[b + 10], nz = td[b + 11];
          if (nx * dirX + nz * dirZ > 0) {
            nx = -nx;
            ny = -ny;
            nz = -nz;
          }
          if (ny < maxSlopeNormalY) {
            bestDist = dist;
            bestTri = t;
            bestNx = nx;
            bestNy = ny;
            bestNz = nz;
          }
        }
      }
    }

    if (bestTri === -1) return null;

    const result: HorizontalCollision = out ?? {
      point: new THREE.Vector3(),
      normal: new THREE.Vector3(),
      distance: Infinity,
      tag: 'house',
    };
    result.point.set(ox + dirX * bestDist, oy, oz + dirZ * bestDist);
    result.normal.set(bestNx, bestNy, bestNz);
    result.distance = bestDist;
    result.tag = CODE_TO_TAG[this.triTag[bestTri]];
    return result;
  }

  /**
   * Omnidirectional horizontal clearance probe (8 radial rays around a horizontal disk at `y`).
   * Filters triangles overlapping height `y` inside the 1–4 touched grid cells once, then
   * tests all 8 rays against only those ~5–35 local triangles (~3 microseconds total).
   */
  resolveHorizontalClearance(
    centerX: number,
    y: number,
    centerZ: number,
    radius: number,
    out?: HorizontalClearanceHit,
    maxSlopeNormalY = 0.5
  ): HorizontalClearanceHit | null {
    if (this.triCount === 0) return null;

    const cols = this.gridCols;
    const rows = this.gridRows;
    const invCell = 1 / CELL_SIZE;
    let gx0 = Math.floor((centerX - radius - this.gridMinX) * invCell);
    let gx1 = Math.floor((centerX + radius - this.gridMinX) * invCell);
    let gz0 = Math.floor((centerZ - radius - this.gridMinZ) * invCell);
    let gz1 = Math.floor((centerZ + radius - this.gridMinZ) * invCell);
    if (gx1 < 0 || gx0 >= cols || gz1 < 0 || gz0 >= rows) return null;
    if (gx0 < 0) gx0 = 0;
    if (gx1 >= cols) gx1 = cols - 1;
    if (gz0 < 0) gz0 = 0;
    if (gz1 >= rows) gz1 = rows - 1;

    const localTris = this.localTrisBuf;
    localTris.length = 0;

    const stamp = this.nextStamp();
    const tStamp = this.triStamp;
    const td = this.triData;
    const ct = this.cellTris;
    const cStart = this.cellStart;
    const cEnd = this.cellEnd;
    const cMinY = this.cellMinY;
    const cMaxY = this.cellMaxY;

    for (let gz = gz0; gz <= gz1; gz++) {
      const rowOff = gz * cols;
      for (let gx = gx0; gx <= gx1; gx++) {
        const c = rowOff + gx;
        const start = cStart[c];
        const end = cEnd[c];
        if (end <= start || y < cMinY[c] - 0.01 || y > cMaxY[c] + 0.01) continue;

        for (let idx = start; idx < end; idx++) {
          const t = ct[idx];
          if (tStamp[t] === stamp) continue;
          tStamp[t] = stamp;

          const b = t * TRI_STRIDE;
          if (y < td[b + 12] - 0.005 || y > td[b + 13] + 0.005) continue;
          // Coarse skip only strictly flat ceilings/floors (< ~7°); exact facing-aware slope filtering happens after orientation check
          const absNy = td[b + 10] < 0 ? -td[b + 10] : td[b + 10];
          if (absNy >= 0.992) continue;

          localTris.push(t);
        }
      }
    }

    const triLen = localTris.length;
    if (triLen === 0) return null;

    let pushDirX = 0;
    let pushDirZ = 0;
    let maxPen = 0;
    let bestNormalX = 0;
    let bestNormalY = 0;
    let bestNormalZ = 0;
    let bestTag: ExteriorSurfaceTag = 'house';

    for (let d = 0; d < CLEARANCE_DIRS_8.length; d++) {
      const dx = CLEARANCE_DIRS_8[d][0];
      const dz = CLEARANCE_DIRS_8[d][1];

      let nearestDist = radius;
      let hitTri = -1;
      let hitNx = -dx;
      let hitNy = 0;
      let hitNz = -dz;

      for (let i = 0; i < triLen; i++) {
        const t = localTris[i];
        const b = t * TRI_STRIDE;
        const e1x = td[b + 3], e1y = td[b + 4], e1z = td[b + 5];
        const e2x = td[b + 6], e2y = td[b + 7], e2z = td[b + 8];

        const px = -dz * e2y;
        const py = dz * e2x - dx * e2z;
        const pz = dx * e2y;
        const det = e1x * px + e1y * py + e1z * pz;
        if (det > -1e-7 && det < 1e-7) continue;

        const invDet = 1 / det;
        const tx = centerX - td[b];
        const ty = y - td[b + 1];
        const tz = centerZ - td[b + 2];
        const u = (tx * px + ty * py + tz * pz) * invDet;
        if (u < -1e-4 || u > 1.0001) continue;

        const qx = ty * e1z - tz * e1y;
        const qy = tz * e1x - tx * e1z;
        const qz = tx * e1y - ty * e1x;
        const v = (dx * qx + dz * qz) * invDet;
        if (v < -1e-4 || u + v > 1.0001) continue;

        const dist = (e2x * qx + e2y * qy + e2z * qz) * invDet;
        if (dist < 0 || dist >= nearestDist) continue;

        let nx = td[b + 9], ny = td[b + 10], nz = td[b + 11];
        if (nx * dx + nz * dz > 0) {
          nx = -nx;
          ny = -ny;
          nz = -nz;
        }
        if (ny >= maxSlopeNormalY) continue;

        nearestDist = dist;
        hitTri = t;
        hitNx = nx;
        hitNy = ny;
        hitNz = nz;
      }

      if (hitTri !== -1) {
        const pen = radius - nearestDist;
        const nHorizLen = Math.hypot(hitNx, hitNz);
        let sepX = -dx;
        let sepZ = -dz;
        if (nHorizLen > 0.15) {
          sepX = sepX * 0.45 + (hitNx / nHorizLen) * 0.55;
          sepZ = sepZ * 0.45 + (hitNz / nHorizLen) * 0.55;
          const sLen = Math.hypot(sepX, sepZ) || 1;
          sepX /= sLen;
          sepZ /= sLen;
        }

        pushDirX += sepX * pen;
        pushDirZ += sepZ * pen;

        if (pen > maxPen) {
          maxPen = pen;
          bestNormalX = hitNx;
          bestNormalY = hitNy;
          bestNormalZ = hitNz;
          bestTag = CODE_TO_TAG[this.triTag[hitTri]];
        }
      }
    }

    if (maxPen <= 0) return null;

    const pLen = Math.hypot(pushDirX, pushDirZ);
    if (pLen < 1e-4) {
      const nLen = Math.hypot(bestNormalX, bestNormalZ);
      if (nLen > 1e-4) {
        pushDirX = bestNormalX / nLen;
        pushDirZ = bestNormalZ / nLen;
      } else {
        pushDirX = 0;
        pushDirZ = 1;
      }
    } else {
      pushDirX /= pLen;
      pushDirZ /= pLen;
    }

    const pushMag = Math.min(maxPen + 0.025, radius * 0.95);
    const result: HorizontalClearanceHit = out ?? {
      pushX: 0,
      pushZ: 0,
      normal: new THREE.Vector3(),
      penetration: 0,
      tag: 'house',
    };
    result.pushX = pushDirX * pushMag;
    result.pushZ = pushDirZ * pushMag;
    result.normal.set(bestNormalX, bestNormalY, bestNormalZ).normalize();
    result.penetration = maxPen;
    result.tag = bestTag;
    return result;
  }

  /**
   * Samples downward across center + 8 perimeter points (cardinals + diagonals).
   * Over pure open snow/sky (no non-terrain triangles in the footprint), fast-paths to
   * a single analytical center sample.
   */
  sampleFootprintDownward(
    centerX: number,
    topY: number,
    centerZ: number,
    radius: number,
    maxDist = 16
  ): FootprintDownwardHit {
    const centerHit = this.sampleDownward(centerX, topY, centerZ, maxDist);
    let highestHit: SurfaceHit | null = centerHit
      ? {
          point: centerHit.point.clone(),
          normal: centerHit.normal.clone(),
          distance: centerHit.distance,
          tag: centerHit.tag,
        }
      : null;
    let highestOffsetX = 0;
    let highestOffsetZ = 0;

    // Fast path: if no building/prop triangles exist anywhere inside this disk, centerHit is exact
    if (this.getMaxSurfaceYInDisk(centerX, centerZ, radius + 0.05) < topY - maxDist - 0.05) {
      return {
        centerHit,
        highestHit,
        highestOffsetX,
        highestOffsetZ,
      };
    }

    for (let i = 0; i < CLEARANCE_DIRS_8.length; i++) {
      const ox = CLEARANCE_DIRS_8[i][0] * radius;
      const oz = CLEARANCE_DIRS_8[i][1] * radius;
      const hit = this.sampleDownward(centerX + ox, topY, centerZ + oz, maxDist, this.tmpProbeHit);
      if (!hit) continue;
      if (!highestHit || hit.point.y > highestHit.point.y + 0.004) {
        if (!highestHit) {
          highestHit = {
            point: hit.point.clone(),
            normal: hit.normal.clone(),
            distance: hit.distance,
            tag: hit.tag,
          };
        } else {
          highestHit.point.copy(hit.point);
          highestHit.normal.copy(hit.normal);
          highestHit.distance = hit.distance;
          highestHit.tag = hit.tag;
        }
        highestOffsetX = ox;
        highestOffsetZ = oz;
      }
    }

    return {
      centerHit,
      highestHit,
      highestOffsetX,
      highestOffsetZ,
    };
  }

  /**
   * Detects any solid roof slab, porch eave, dormer overhang, or tree bough trapped vertically
   * between `lowY` (e.g. gift box top) and `highY` (e.g. parachute canopy top) by casting downward
   * from `highY` across center + 4 cardinal offsets (immune to single-sided underside backface misses).
   */
  probeOverheadSpan(
    centerX: number,
    lowY: number,
    highY: number,
    centerZ: number,
    radius: number
  ): { hit: SurfaceHit; offsetX: number; offsetZ: number } | null {
    const span = highY - lowY;
    if (span <= 0.05) return null;
    if (this.getMaxSurfaceYInDisk(centerX, centerZ, radius + 0.05) < lowY) return null;

    let bestHit: SurfaceHit | null = null;
    let bestOx = 0;
    let bestOz = 0;

    for (let i = 0; i < OVERHEAD_OFFSETS_5.length; i++) {
      const ox = OVERHEAD_OFFSETS_5[i][0] * radius;
      const oz = OVERHEAD_OFFSETS_5[i][1] * radius;
      const probe = this.sampleDownward(centerX + ox, highY, centerZ + oz, span, this.tmpProbeHit);
      if (!probe || probe.tag === 'ground') continue;
      if (probe.point.y < lowY || probe.point.y > highY + 0.02) continue;

      if (!bestHit || probe.point.y > bestHit.point.y) {
        if (!bestHit) {
          bestHit = {
            point: probe.point.clone(),
            normal: probe.normal.clone(),
            distance: probe.distance,
            tag: probe.tag,
          };
        } else {
          bestHit.point.copy(probe.point);
          bestHit.normal.copy(probe.normal);
          bestHit.distance = probe.distance;
          bestHit.tag = probe.tag;
        }
        bestOx = ox;
        bestOz = oz;
      }
    }

    return bestHit ? { hit: bestHit, offsetX: bestOx, offsetZ: bestOz } : null;
  }

  /**
   * Continuous 3D segment sweep for fast airborne projectiles (Snowball Fight & Airdrop anti-tunneling).
   * Tests spatially indexed triangles plus analytical snow ground so projectiles & packages never tunnel.
   */
  sweepSegment(
    from: THREE.Vector3,
    to: THREE.Vector3,
    radius = 0.09,
    out?: SegmentHit
  ): SegmentHit | null {
    this.tmpDir.subVectors(to, from);
    const segLen = this.tmpDir.length();
    if (segLen < 1e-4) return null;

    const invLen = 1 / segLen;
    const dirX = this.tmpDir.x * invLen;
    const dirY = this.tmpDir.y * invLen;
    const dirZ = this.tmpDir.z * invLen;
    const rayFar = segLen + radius;

    const ox = from.x;
    const oy = from.y;
    const oz = from.z;
    const endX = ox + dirX * rayFar;
    const endY = oy + dirY * rayFar;
    const endZ = oz + dirZ * rayFar;

    const segMinY = Math.min(oy, endY) - 0.04;
    const segMaxY = Math.max(oy, endY) + 0.04;

    const result: SegmentHit = out ?? {
      point: new THREE.Vector3(),
      normal: new THREE.Vector3(0, 1, 0),
      distance: Infinity,
      tag: 'ground',
      mesh: null,
    };

    let bestDist = rayFar;
    let bestTri = -1;
    let bestNx = -dirX;
    let bestNy = -dirY;
    let bestNz = -dirZ;

    if (this.triCount > 0) {
      const cols = this.gridCols;
      const rows = this.gridRows;
      const invCell = 1 / CELL_SIZE;
      let gx0 = Math.floor((Math.min(ox, endX) - this.gridMinX) * invCell);
      let gx1 = Math.floor((Math.max(ox, endX) - this.gridMinX) * invCell);
      let gz0 = Math.floor((Math.min(oz, endZ) - this.gridMinZ) * invCell);
      let gz1 = Math.floor((Math.max(oz, endZ) - this.gridMinZ) * invCell);

      if (gx1 >= 0 && gx0 < cols && gz1 >= 0 && gz0 < rows) {
        if (gx0 < 0) gx0 = 0;
        if (gx1 >= cols) gx1 = cols - 1;
        if (gz0 < 0) gz0 = 0;
        if (gz1 >= rows) gz1 = rows - 1;

        const stamp = this.nextStamp();
        const tStamp = this.triStamp;
        const td = this.triData;
        const ct = this.cellTris;
        const cStart = this.cellStart;
        const cEnd = this.cellEnd;
        const cMinY = this.cellMinY;
        const cMaxY = this.cellMaxY;

        for (let gz = gz0; gz <= gz1; gz++) {
          const rowOff = gz * cols;
          for (let gx = gx0; gx <= gx1; gx++) {
            const c = rowOff + gx;
            const start = cStart[c];
            const end = cEnd[c];
            if (end <= start || segMaxY < cMinY[c] || segMinY > cMaxY[c]) continue;

            for (let idx = start; idx < end; idx++) {
              const t = ct[idx];
              if (tStamp[t] === stamp) continue;
              tStamp[t] = stamp;

              const b = t * TRI_STRIDE;
              if (segMaxY < td[b + 12] || segMinY > td[b + 13]) continue;

              const e1x = td[b + 3], e1y = td[b + 4], e1z = td[b + 5];
              const e2x = td[b + 6], e2y = td[b + 7], e2z = td[b + 8];

              const px = dirY * e2z - dirZ * e2y;
              const py = dirZ * e2x - dirX * e2z;
              const pz = dirX * e2y - dirY * e2x;
              const det = e1x * px + e1y * py + e1z * pz;
              if (det > -1e-7 && det < 1e-7) continue;

              const invDet = 1 / det;
              const tx = ox - td[b];
              const ty = oy - td[b + 1];
              const tz = oz - td[b + 2];
              const u = (tx * px + ty * py + tz * pz) * invDet;
              if (u < -1e-4 || u > 1.0001) continue;

              const qx = ty * e1z - tz * e1y;
              const qy = tz * e1x - tx * e1z;
              const qz = tx * e1y - ty * e1x;
              const v = (dirX * qx + dirY * qy + dirZ * qz) * invDet;
              if (v < -1e-4 || u + v > 1.0001) continue;

              const dist = (e2x * qx + e2y * qy + e2z * qz) * invDet;
              if (dist < 0 || dist >= bestDist) continue;

              bestDist = dist;
              bestTri = t;
              let nx = td[b + 9], ny = td[b + 10], nz = td[b + 11];
              if (nx * dirX + ny * dirY + nz * dirZ > 0) {
                nx = -nx;
                ny = -ny;
                nz = -nz;
              }
              bestNx = nx;
              bestNy = ny;
              bestNz = nz;
            }
          }
        }
      }
    }

    let found = false;
    if (bestTri !== -1) {
      found = true;
      result.point.set(ox + dirX * bestDist, oy + dirY * bestDist, oz + dirZ * bestDist);
      result.normal.set(bestNx, bestNy, bestNz);
      result.distance = bestDist;
      result.tag = CODE_TO_TAG[this.triTag[bestTri]];
      result.mesh = this.entryMeshes[this.triMeshIdx[bestTri]] ?? null;
    }

    // Analytical snow ground safeguard so fast low-arc snowballs never tunnel through terrain
    const groundYTo = this.getGroundHeightAt(to.x, to.z);
    if (to.y - radius <= groundYTo) {
      const groundYFrom = this.getGroundHeightAt(from.x, from.z);
      const d0 = from.y - radius - groundYFrom;
      const d1 = to.y - radius - groundYTo;
      const frac = d0 > 0 && d0 !== d1 ? THREE.MathUtils.clamp(d0 / (d0 - d1), 0, 1) : 1;
      const gDist = frac * segLen;
      if (!found || gDist < bestDist) {
        found = true;
        const gx = THREE.MathUtils.lerp(from.x, to.x, frac);
        const gz = THREE.MathUtils.lerp(from.z, to.z, frac);
        const gy = this.getGroundHeightAt(gx, gz);
        result.point.set(gx, gy, gz);
        result.distance = gDist;
        result.tag = 'ground';
        result.mesh = null;
        this.computeGroundNormal(gx, gz, result.normal);
      }
    }

    return found ? result : null;
  }

  /**
   * Computes a mathematically clip-free resting pose on flat ground, moderate snowy roofs,
   * porch canopies, or car hoods using center + 8-point perimeter footprint verification.
   */
  resolveLandingPose(
    centerX: number,
    probeTopY: number,
    centerZ: number,
    halfW: number,
    bottomOffset: number,
    yaw: number,
    options?: LandingPoseOptions
  ): LandingSolution | null {
    const minNormalY = options?.minNormalY ?? 0.65;
    const footprintScale = options?.footprintScale ?? 1.0;
    const overhangThreshold = options?.overhangThreshold ?? 3;
    const overhangDrop = options?.overhangDrop ?? -0.32;
    const allowNarrowSupport = options?.allowNarrowSupport ?? false;

    const centerHit = this.sampleDownward(centerX, probeTopY, centerZ, 3.2);
    if (!centerHit) return null;

    const pushDir = new THREE.Vector3();

    // Too steep (vertical walls, 54.5° front gable slopes, chimney rims, spruce cones) -> slide smoothly down the snow slope!
    // Moderate hero main roof (~42°, ny≈0.744 with organic snow waves down to ~0.62), entrance pediment (~35°, ny≈0.819),
    // porch eave (~20.6°, ny≈0.936), sunroom (~10.3°), car hood & snow stay stable.
    if (centerHit.normal.y < minNormalY) {
      pushDir.set(centerHit.normal.x, 0, centerHit.normal.z);
      if (pushDir.lengthSq() < 1e-4) {
        pushDir.set(Math.random() - 0.5, 0, Math.random() - 0.5);
      }
      pushDir.normalize();
      return {
        kind: 'steep_deflect',
        position: centerHit.point.clone().addScaledVector(centerHit.normal, bottomOffset + 0.06),
        normal: centerHit.normal.clone(),
        pushDir,
        tag: centerHit.tag,
        slopeSin: Math.hypot(centerHit.normal.x, centerHit.normal.z),
      };
    }

    // Align package base parallel to the roof/ground slope
    this.tmpQuat.setFromUnitVectors(WORLD_UP, centerHit.normal);
    this.tmpYawQuat.setFromAxisAngle(WORLD_UP, yaw);
    this.tmpQuat.multiply(this.tmpYawQuat);

    this.tmpCandCenter.copy(centerHit.point).addScaledVector(centerHit.normal, bottomOffset + 0.018);

    const probeW = halfW * footprintScale;
    const offsets: Array<[number, number]> = [
      [-probeW, -probeW],
      [probeW, -probeW],
      [probeW, probeW],
      [-probeW, probeW],
      [probeW, 0],
      [-probeW, 0],
      [0, probeW],
      [0, -probeW],
    ];

    let maxPenetration = 0;
    let overhangCount = 0;
    let highObstacleCount = 0;
    const overhangDir = new THREE.Vector3();
    const wallPush = new THREE.Vector3();
    const smoothNormal = centerHit.normal.clone().multiplyScalar(2.4);
    let normalWeight = 2.4;

    for (let i = 0; i < offsets.length; i++) {
      const [ox, oz] = offsets[i];
      this.tmpCorner.set(ox, -bottomOffset, oz).applyQuaternion(this.tmpQuat).add(this.tmpCandCenter);

      const cHit = this.sampleDownward(
        this.tmpCorner.x,
        this.tmpCorner.y + 0.52,
        this.tmpCorner.z,
        1.65,
        this.tmpProbeHit
      );
      if (!cHit) {
        overhangCount++;
        overhangDir.x += this.tmpCorner.x - this.tmpCandCenter.x;
        overhangDir.z += this.tmpCorner.z - this.tmpCandCenter.z;
        continue;
      }

      const diff = cHit.point.y - this.tmpCorner.y;

      // Neighboring vertical wall, chimney, dormer cheek, OR intersecting steep gable roof valley!
      if (diff >= 0.28 || (cHit.point.y > this.tmpCandCenter.y + 0.22 && cHit.normal.y < minNormalY)) {
        highObstacleCount++;
        wallPush.x += this.tmpCandCenter.x - this.tmpCorner.x;
        wallPush.z += this.tmpCandCenter.z - this.tmpCorner.z;
        continue;
      }

      // Perimeter point hanging past a roof eave / porch / car edge or straddling a sharp ridge
      if (diff < overhangDrop) {
        overhangCount++;
        overhangDir.x += this.tmpCorner.x - this.tmpCandCenter.x;
        overhangDir.z += this.tmpCorner.z - this.tmpCandCenter.z;
        continue;
      }

      // Continuous surface under this edge -> lift cleanly to eliminate any snow-curve clipping
      if (diff > maxPenetration && diff < 0.28) {
        maxPenetration = diff;
      }
      if (cHit.normal.y >= minNormalY) {
        smoothNormal.add(cHit.normal);
        normalWeight += 1.0;
      }
    }

    // Center-of-mass core support check for narrow flat-ish props (brick pillar caps, bench seat,
    // car roof/hood/trunk, wooden sled, stone steps): if the tight inner core is well supported
    // on a level-ish surface, allow the package to sit perched cleanly instead of slipping off!
    let narrowCoreSupported = false;
    if (allowNarrowSupport && overhangCount >= overhangThreshold && centerHit.normal.y >= 0.82) {
      const coreR = Math.min(0.125, halfW * 0.42);
      const coreOffsets: ReadonlyArray<readonly [number, number]> = [
        [coreR, 0],
        [-coreR, 0],
        [0, coreR],
        [0, -coreR],
      ];
      let coreSupportedCount = 0;
      for (let i = 0; i < coreOffsets.length; i++) {
        const [cx, cz] = coreOffsets[i];
        this.tmpCorner.set(cx, -bottomOffset, cz).applyQuaternion(this.tmpQuat).add(this.tmpCandCenter);
        const coreHit = this.sampleDownward(
          this.tmpCorner.x,
          this.tmpCorner.y + 0.42,
          this.tmpCorner.z,
          1.2,
          this.tmpProbeHit
        );
        if (coreHit && coreHit.point.y - this.tmpCorner.y >= -0.22 && coreHit.normal.y >= 0.68) {
          coreSupportedCount++;
        }
      }
      if (coreSupportedCount >= 3) {
        narrowCoreSupported = true;
      }
    }

    // Too much of the base hangs off an eave / sharp ridge -> gently roll off instead of floating or clipping!
    if (overhangCount >= overhangThreshold && !narrowCoreSupported) {
      if (overhangDir.lengthSq() < 1e-4) {
        overhangDir.set(centerHit.normal.x, 0, centerHit.normal.z);
      }
      if (overhangDir.lengthSq() < 1e-4) {
        overhangDir.set(0, 0, 1);
      }
      overhangDir.normalize();
      return {
        kind: 'overhang_slip',
        position: this.tmpCandCenter.clone(),
        normal: centerHit.normal.clone(),
        pushDir: overhangDir,
        tag: centerHit.tag,
        slopeSin: Math.hypot(centerHit.normal.x, centerHit.normal.z),
      };
    }

    smoothNormal.divideScalar(normalWeight).normalize();
    if (smoothNormal.y < minNormalY) {
      smoothNormal.copy(centerHit.normal);
    }

    const finalPos = this.tmpCandCenter.clone();
    finalPos.y += maxPenetration + 0.016;

    // Push away from adjacent wall, chimney, or intersecting roof valley
    if (wallPush.lengthSq() > 1e-4 && !narrowCoreSupported) {
      wallPush.normalize();
      if (highObstacleCount >= 3) {
        return {
          kind: 'steep_deflect',
          position: finalPos.clone().addScaledVector(wallPush, 0.2),
          normal: centerHit.normal.clone(),
          pushDir: wallPush,
          tag: centerHit.tag,
          slopeSin: Math.hypot(centerHit.normal.x, centerHit.normal.z),
        };
      }
      finalPos.addScaledVector(wallPush, 0.2);
      const recheck = this.sampleDownward(finalPos.x, finalPos.y + 0.55, finalPos.z, 1.8);
      if (recheck && recheck.normal.y >= minNormalY) {
        finalPos.copy(recheck.point).addScaledVector(recheck.normal, bottomOffset + 0.02);
        smoothNormal.copy(recheck.normal);
      } else {
        return {
          kind: 'steep_deflect',
          position: finalPos,
          normal: centerHit.normal.clone(),
          pushDir: wallPush,
          tag: centerHit.tag,
          slopeSin: Math.hypot(centerHit.normal.x, centerHit.normal.z),
        };
      }
    }

    // Final horizontal clearance safeguard strictly against adjacent vertical walls/chimneys/dormer cheeks (never blocks sloped roofs)
    const clearHit = this.resolveHorizontalClearance(
      finalPos.x,
      finalPos.y + 0.04,
      finalPos.z,
      (narrowCoreSupported ? halfW * 0.72 : halfW) + 0.05,
      undefined,
      0.5
    );
    if (clearHit && clearHit.penetration > 0.02) {
      const pDir = new THREE.Vector3(clearHit.pushX, 0, clearHit.pushZ);
      const pLen = pDir.length();
      if (pLen > 1e-4) {
        pDir.divideScalar(pLen);
        finalPos.x += clearHit.pushX;
        finalPos.z += clearHit.pushZ;
        const postHit = this.sampleDownward(finalPos.x, finalPos.y + 0.55, finalPos.z, 1.8);
        if (postHit && postHit.normal.y >= minNormalY) {
          finalPos.copy(postHit.point).addScaledVector(postHit.normal, bottomOffset + 0.02);
          smoothNormal.copy(postHit.normal);
        } else if (!narrowCoreSupported) {
          return {
            kind: 'steep_deflect',
            position: finalPos,
            normal: centerHit.normal.clone(),
            pushDir: pDir,
            tag: centerHit.tag,
            slopeSin: Math.hypot(centerHit.normal.x, centerHit.normal.z),
          };
        }
      }
    }

    return {
      kind: 'stable',
      position: finalPos,
      normal: smoothNormal,
      pushDir,
      tag: centerHit.tag,
      slopeSin: Math.hypot(smoothNormal.x, smoothNormal.z),
    };
  }
}
