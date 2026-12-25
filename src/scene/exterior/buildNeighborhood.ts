import * as THREE from 'three';
import type { ProceduralTextureLibrary } from '../../materials/ProceduralTextures';
import type { AssetLoader } from '../../core/AssetLoader';
import {
  createSculptedSnowSlab,
  createTaperedBranchGeometry,
  mergeStaticGeometries,
} from '../geometry/HighDetailBuilders';

export interface NeighborhoodHandles {
  group: THREE.Group;
  skyDome: THREE.Mesh;
  skyUniforms: {
    uZenith: { value: THREE.Color };
    uMidSky: { value: THREE.Color };
    uHorizon: { value: THREE.Color };
    uStarStrength: { value: number };
    uTime: { value: number };
  };
  neighborHitMeshes: THREE.Object3D[];
  woodShedHitMesh: THREE.Object3D;
  streetSignHitMesh: THREE.Object3D;
  parkBenchHitMesh: THREE.Object3D;
  hydrantHitMesh: THREE.Object3D;
  triggerNeighborhoodGlow: () => boolean;
  triggerWoodShedBoost: () => void;
  triggerPropDustShake: (propId: 'sign' | 'bench' | 'hydrant') => void;
  setSkylineAtmosphere: (fogColor: THREE.Color, horizonColor: THREE.Color, mood: 'blueHour' | 'midnight' | 'goldenDusk') => void;
  getGroundHeightAt: (x: number, z: number) => number;
  update: (dt: number, elapsed: number) => void;
}

function createNeighborGableTriangle(width: number, height: number, depth: number): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-width / 2, 0);
  shape.lineTo(width / 2, 0);
  shape.lineTo(0, height);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
  geo.translate(0, 0, -depth / 2);
  return geo;
}

function buildNeighborHouse(
  clapboardMat: THREE.Material,
  snowMat: THREE.Material,
  trimMat: THREE.Material,
  windowMat: THREE.Material,
  brickMat: THREE.Material,
  glowSprite: THREE.Texture,
  scale = 1,
  assetLoader?: AssetLoader,
  onGlowMat?: (mat: THREE.MeshStandardMaterial) => void
): { root: THREE.Group; hitMesh: THREE.Object3D; porchHalo: THREE.Sprite; stringMat: THREE.MeshBasicMaterial } {
  const root = new THREE.Group();
  root.scale.setScalar(scale);

  const fallback = new THREE.Group();
  fallback.name = 'neighbor_house_procedural_fallback';

  const found = new THREE.Mesh(
    new THREE.BoxGeometry(7.0, 0.46, 5.7),
    new THREE.MeshStandardMaterial({ color: '#585c64', roughness: 0.92 })
  );
  found.position.y = 0.23;
  found.receiveShadow = true;
  fallback.add(found);

  const body = new THREE.Mesh(new THREE.BoxGeometry(6.8, 4.02, 5.5), clapboardMat);
  body.position.y = 2.46;
  body.castShadow = true;
  body.receiveShadow = true;
  fallback.add(body);

  const gableGeo = createNeighborGableTriangle(5.52, 2.7, 0.24);
  for (const sx of [-3.28, 3.28]) {
    const gMesh = new THREE.Mesh(gableGeo, clapboardMat);
    gMesh.rotation.y = Math.PI / 2;
    gMesh.position.set(sx, 4.46, 0);
    fallback.add(gMesh);
  }

  const slopeLen = Math.hypot(2.75, 2.7);
  const slopeAngle = Math.atan2(2.7, 2.75);
  const darkEaveMat = new THREE.MeshStandardMaterial({ color: '#2b2829', roughness: 0.9 });
  for (const s of [-1, 1]) {
    const slope = new THREE.Group();
    slope.position.set(0, 5.82, s * 1.46);
    slope.rotation.x = s * slopeAngle;
    const deck = new THREE.Mesh(new THREE.BoxGeometry(7.4, 0.16, slopeLen + 0.55), darkEaveMat);
    const snowCap = new THREE.Mesh(createSculptedSnowSlab(7.46, slopeLen + 0.52, 0.24, 12, 8, s * 3.1), snowMat);
    snowCap.position.y = 0.17;
    snowCap.receiveShadow = true;
    slope.add(deck, snowCap);
    fallback.add(slope);
  }

  const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.8, 7.6, 1.05), brickMat);
  chimney.position.set(3.6, 3.8, -0.35);
  chimney.castShadow = true;
  fallback.add(chimney);

  const porchDeck = new THREE.Mesh(new THREE.BoxGeometry(6.1, 0.44, 1.82), trimMat);
  porchDeck.position.set(0, 0.22, 3.65);
  const porchRoof = new THREE.Mesh(createSculptedSnowSlab(6.4, 2.15, 0.2, 10, 6, 1.9), snowMat);
  porchRoof.position.set(0, 3.1, 3.72);
  porchRoof.rotation.x = 0.22;
  fallback.add(porchDeck, porchRoof);

  for (const [wx, wy, wz] of [
    [-1.95, 3.85, 2.78],
    [1.95, 3.85, 2.78],
    [-1.95, 1.65, 2.78],
    [1.95, 1.65, 2.78],
  ] as Array<[number, number, number]>) {
    const win = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 1.15), windowMat);
    win.position.set(wx, wy, wz + 0.04);
    fallback.add(win);
  }

  // Festive front porch & mini-tree warm string bulbs batched into a single InstancedMesh per home!
  const stringMat = new THREE.MeshBasicMaterial({ color: '#ffdf92' });
  const bulbGeo = new THREE.SphereGeometry(0.042, 6, 6);
  const bulbPosList: THREE.Vector3[] = [];
  for (let i = 0; i < 15; i++) {
    const u = i / 14;
    bulbPosList.push(new THREE.Vector3(-2.95 + u * 5.9, 2.84 - Math.sin(u * Math.PI * 3) * 0.08, 4.55));
  }
  for (let bi = 0; bi < 10; bi++) {
    const a = bi * 2.1;
    const u = bi / 10;
    bulbPosList.push(
      new THREE.Vector3(-2.6 + Math.cos(a) * (0.55 - u * 0.36), 0.42 + u * 1.4, 5.25 + Math.sin(a) * (0.55 - u * 0.36))
    );
  }
  const nBulbInst = new THREE.InstancedMesh(bulbGeo, stringMat, bulbPosList.length);
  const bDum = new THREE.Object3D();
  bulbPosList.forEach((p, idx) => {
    bDum.position.copy(p);
    bDum.updateMatrix();
    nBulbInst.setMatrixAt(idx, bDum.matrix);
  });
  nBulbInst.instanceMatrix.needsUpdate = true;
  root.add(nBulbInst);

  // Cozy miniature yard spruce right next to each neighbor's steps + stone path out to the street
  const nTreeMat = new THREE.MeshStandardMaterial({ color: '#143c23', roughness: 0.86 });
  const miniTree = new THREE.Group();
  miniTree.name = 'neighbor_mini_spruce_fallback';
  miniTree.position.set(-2.6, 0, 5.25);
  for (let t = 0; t < 3; t++) {
    const c = new THREE.Mesh(new THREE.ConeGeometry(0.62 - t * 0.16, 0.82, 8), nTreeMat);
    c.position.y = 0.52 + t * 0.56;
    c.castShadow = true;
    miniTree.add(c);
    const sn = new THREE.Mesh(new THREE.ConeGeometry(0.54 - t * 0.14, 0.18, 8), snowMat);
    sn.position.y = 0.74 + t * 0.56;
    miniTree.add(sn);
  }
  root.add(miniTree);

  // Neighbor stone stepping walkway leading out from front steps
  const stepStoneMat = new THREE.MeshStandardMaterial({ color: '#7d8590', roughness: 0.88 });
  for (let s = 0; s < 5; s++) {
    const pad = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.05, 0.52), stepStoneMat);
    pad.position.set(0, 0.025, 5.3 + s * 0.78);
    pad.receiveShadow = true;
    root.add(pad);
  }

  // Warm porch lantern glow sprite
  const porchHalo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowSprite,
      color: '#ffca72',
      transparent: true,
      opacity: 0.62,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  porchHalo.position.set(0, 2.52, 3.85);
  porchHalo.scale.set(1.9, 1.9, 1);

  const hitMesh = new THREE.Mesh(
    new THREE.BoxGeometry(7.2, 6.2, 6.8),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitMesh.position.set(0, 3.1, 0.6);

  root.add(fallback, porchHalo, hitMesh);

  if (assetLoader) {
    void assetLoader.mountModelSlot('neighbor_house', root, fallback, undefined, (glb) => {
      glb.traverse((obj) => {
        if (!(obj as THREE.Mesh).isMesh) return;
        const mats = Array.isArray((obj as THREE.Mesh).material)
          ? ((obj as THREE.Mesh).material as THREE.Material[])
          : [(obj as THREE.Mesh).material as THREE.Material];
        for (const m of mats) {
          if (!m) continue;
          const n = (m.name || '').toLowerCase();
          const std = m as THREE.MeshStandardMaterial;
          if (n.includes('warmwin')) {
            onGlowMat?.(std);
          } else if (n.includes('snow')) {
            std.emissive = new THREE.Color('#162a48');
            std.emissiveIntensity = 0.045;
          }
        }
      });
    });
  }
  return { root, hitMesh, porchHalo, stringMat };
}

function buildWinterTree(seed: number, assetLoader?: AssetLoader): THREE.Group {
  const root = new THREE.Group();
  const fallback = new THREE.Group();
  fallback.name = 'winter_tree_procedural_fallback';

  let s = seed;
  const rand = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };

  const branchGeos: THREE.BufferGeometry[] = [];
  const growBranch = (
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    length: number,
    rStart: number,
    rEnd: number,
    depth: number
  ) => {
    const mid = origin.clone().addScaledVector(dir, length * 0.52).add(new THREE.Vector3((rand() - 0.5) * 0.25, 0.1, (rand() - 0.5) * 0.25));
    const tip = origin.clone().addScaledVector(dir, length).add(new THREE.Vector3((rand() - 0.5) * 0.35, 0.15, (rand() - 0.5) * 0.35));
    const curve = new THREE.CatmullRomCurve3([origin.clone(), mid, tip]);
    branchGeos.push(createTaperedBranchGeometry(curve, rStart, rEnd, depth === 0 ? 8 : 5, depth === 0 ? 7 : 5, depth >= 2));
    if (depth >= 2) return;
    const children = depth === 0 ? 5 : 3;
    for (let c = 0; c < children; c++) {
      const t = 0.55 + (c / children) * 0.42;
      const pt = curve.getPointAt(Math.min(0.98, t));
      const az = (c / children) * Math.PI * 2 + rand() * 0.7;
      const cDir = new THREE.Vector3(Math.cos(az) * 0.55 + dir.x * 0.35, 0.6 + rand() * 0.35, Math.sin(az) * 0.55 + dir.z * 0.35).normalize();
      growBranch(pt, cDir, length * 0.62, rStart * 0.62, Math.max(0.015, rEnd * 0.45), depth + 1);
    }
  };

  growBranch(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 1, 0), 3.4, 0.28, 0.13, 0);
  const mergedBark = mergeStaticGeometries(branchGeos);
  branchGeos.forEach((g) => g.dispose());
  const treeMesh = new THREE.Mesh(mergedBark, new THREE.MeshStandardMaterial({ color: '#3b302a', roughness: 0.94 }));
  treeMesh.castShadow = true;
  treeMesh.receiveShadow = true;
  fallback.add(treeMesh);

  root.add(fallback);
  if (assetLoader) {
    void assetLoader.mountModelSlot('winter_tree', root, fallback);
  }
  return root;
}

/** Builds a sculpted 1950s classic distant parked sedan for background neighborhood life! */
function buildDistantClassicCar(bodyHex: string, roofHex: string, snowMat: THREE.Material, glowSprite: THREE.Texture): THREE.Group {
  const car = new THREE.Group();
  const profile = new THREE.Shape();
  profile.moveTo(-2.15, 0.3);
  profile.lineTo(2.15, 0.3);
  profile.quadraticCurveTo(2.26, 0.54, 2.15, 0.82);
  profile.quadraticCurveTo(1.85, 0.94, 0.98, 0.96);
  profile.quadraticCurveTo(0.72, 1.44, 0.3, 1.48);
  profile.lineTo(-0.58, 1.48);
  profile.quadraticCurveTo(-0.98, 1.42, -1.2, 0.96);
  profile.lineTo(-2.12, 0.9);
  profile.quadraticCurveTo(-2.24, 0.6, -2.15, 0.3);
  profile.closePath();
  const geo = new THREE.ExtrudeGeometry(profile, {
    depth: 1.68,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.06,
    bevelSegments: 2,
  });
  geo.rotateY(-Math.PI / 2);
  geo.translate(0.84, 0, 0);
  const body = new THREE.Mesh(
    geo,
    new THREE.MeshPhysicalMaterial({ color: bodyHex, metalness: 0.38, roughness: 0.22, clearcoat: 0.85 })
  );
  body.castShadow = true;
  const roofTint = new THREE.Mesh(
    new THREE.BoxGeometry(1.48, 0.14, 1.25),
    new THREE.MeshPhysicalMaterial({ color: roofHex, roughness: 0.25, clearcoat: 0.8 })
  );
  roofTint.position.set(0, 1.46, -0.12);
  const roofSnow = new THREE.Mesh(
    new THREE.SphereGeometry(0.72, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.45),
    snowMat
  );
  roofSnow.scale.set(0.92, 0.14, 1.02);
  roofSnow.position.set(0, 1.5, -0.12);
  const chromeMat = new THREE.MeshStandardMaterial({ color: '#e2eaf4', metalness: 0.92, roughness: 0.12 });
  for (const bz of [2.25, -2.24]) {
    const bump = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 1.66, 6, 8), chromeMat);
    bump.rotation.z = Math.PI / 2;
    bump.position.set(0, 0.42, bz);
    car.add(bump);
  }
  const tireMat = new THREE.MeshStandardMaterial({ color: '#16181d', roughness: 0.88 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: '#e8edf2', roughness: 0.5 });
  for (const [wx, wz] of [
    [-0.86, 1.28],
    [0.86, 1.28],
    [-0.86, -1.24],
    [0.86, -1.24],
  ]) {
    const wt = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.33, 0.22, 14), tireMat);
    wt.rotation.z = Math.PI / 2;
    wt.position.set(wx, 0.33, wz);
    const ww = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.23, 12), whiteMat);
    ww.rotation.z = Math.PI / 2;
    ww.position.set(wx, 0.33, wz);
    car.add(wt, ww);
  }
  car.add(body, roofTint, roofSnow);
  for (const s of [-0.58, 0.58]) {
    const hl = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowSprite,
        color: '#ffe49e',
        transparent: true,
        opacity: 0.65,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    hl.position.set(s, 0.74, 2.28);
    hl.scale.set(0.9, 0.9, 1);
    car.add(hl);
  }
  return car;
}

function appendInstancedPrototype(
  targetGroup: THREE.Group,
  proto: THREE.Object3D,
  matrices: THREE.Matrix4[],
  castShadowOverride?: boolean
): void {
  if (matrices.length === 0) return;

  proto.updateWorldMatrix(true, true);
  const invProtoWorld = proto.matrixWorld.clone().invert();
  const parts: Array<{
    geometry: THREE.BufferGeometry;
    material: THREE.Material | THREE.Material[];
    relMatrix: THREE.Matrix4;
    castShadow: boolean;
    receiveShadow: boolean;
  }> = [];

  proto.traverse((child) => {
    if (!(child as THREE.Mesh).isMesh) return;
    const mesh = child as THREE.Mesh;
    if (!mesh.geometry) return;
    parts.push({
      geometry: mesh.geometry,
      material: mesh.material,
      relMatrix: invProtoWorld.clone().multiply(mesh.matrixWorld),
      castShadow: mesh.castShadow,
      receiveShadow: mesh.receiveShadow,
    });
  });

  const finalMat = new THREE.Matrix4();
  for (const part of parts) {
    const inst = new THREE.InstancedMesh(part.geometry, part.material, matrices.length);
    for (let i = 0; i < matrices.length; i++) {
      finalMat.multiplyMatrices(matrices[i], part.relMatrix);
      inst.setMatrixAt(i, finalMat);
    }
    inst.instanceMatrix.needsUpdate = true;
    inst.castShadow = castShadowOverride !== undefined ? castShadowOverride : part.castShadow;
    inst.receiveShadow = part.receiveShadow;
    inst.computeBoundingBox();
    inst.computeBoundingSphere();
    targetGroup.add(inst);
  }
}

function disposeVisualFallback(
  obj: THREE.Object3D,
  protectedMaterials: ReadonlySet<THREE.Material>
): void {
  obj.visible = false;
  obj.parent?.remove(obj);
  const geos = new Set<THREE.BufferGeometry>();
  const mats = new Set<THREE.Material>();
  obj.traverse((child) => {
    if (!(child as THREE.Mesh).isMesh) return;
    const mesh = child as THREE.Mesh;
    if (mesh.geometry) geos.add(mesh.geometry);
    const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const m of list) {
      if (m && !protectedMaterials.has(m)) mats.add(m);
    }
  });
  geos.forEach((g) => g.dispose());
  mats.forEach((m) => m.dispose());
}

/** Matches ExteriorSpace moonLight shadow frustum (-14,19,12) -> (0,0,0) for lossless culling of out-of-frustum shadow casters */
function createMoonShadowFrustum(): THREE.Frustum {
  const cam = new THREE.OrthographicCamera(-22, 22, 18, -16, 2, 64);
  cam.position.set(-14, 19, 12);
  cam.lookAt(0, 0, 0);
  cam.updateMatrixWorld(true);
  cam.updateProjectionMatrix();
  const projScreenMatrix = new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
  return new THREE.Frustum().setFromProjectionMatrix(projScreenMatrix);
}

export function buildNeighborhood(
  textures: ProceduralTextureLibrary,
  assetLoader?: AssetLoader
): NeighborhoodHandles {
  const group = new THREE.Group();
  group.name = 'neighborhood_1956';

  const snowPBR = textures.getSnowPBR(16, 16);
  const roadPBR = textures.getSnowRoadPBR(1, 10);
  const brickPathPBR = textures.getBrickPBR(2.0, 2.0);
  const neighborClapA = textures.getClapboardPBR('#9ba7b5', 2, 2);
  const neighborClapB = textures.getClapboardPBR('#b8b2a6', 2, 2);
  const glowSprite = textures.getSoftGlowSprite();

  // Crisp bright pure-winter snow ground (zero muddy gray blotches!)
  const snowGroundMat = new THREE.MeshStandardMaterial({
    color: '#e6effc',
    bumpMap: snowPBR.bumpMap,
    bumpScale: 0.045,
    roughness: 0.78,
    metalness: 0.02,
    emissive: new THREE.Color('#142640'),
    emissiveIntensity: 0.045,
    envMapIntensity: 0.52,
  });

  const roadMat = new THREE.MeshStandardMaterial({
    map: roadPBR.map,
    bumpMap: roadPBR.bumpMap,
    bumpScale: 0.06,
    roughnessMap: roadPBR.roughnessMap,
    roughness: 0.76,
    metalness: 0.08,
  });

  if (assetLoader) {
    void assetLoader.upgradeMaterialWithPBR(roadMat, 'snow_road', {
      repeatX: 2.0,
      repeatY: 16,
      normalScale: 0.95,
      roughness: 0.44,
      metalness: 0.15,
      colorTint: '#5e708a',
      envMapIntensity: 1.05,
    });

    // Attach real 1K snow PBR normal & roughness maps (keeping pure bright winter albedo, never darkening with gray diffuse!)
    // so snow slopes catch delicate powdery moonlight & streetlamp micro-sheen
    void assetLoader.loadPBRSet('snow').then((snowSet) => {
      if (!snowSet) return;
      if (snowSet.normalMap) {
        const nTex = snowSet.normalMap.clone();
        nTex.wrapS = THREE.RepeatWrapping;
        nTex.wrapT = THREE.RepeatWrapping;
        nTex.repeat.set(22, 22);
        nTex.needsUpdate = true;
        snowGroundMat.normalMap = nTex;
        snowGroundMat.normalMapType = THREE.TangentSpaceNormalMap;
        snowGroundMat.normalScale.set(0.42, 0.42);
        snowGroundMat.bumpMap = null;
      }
      if (snowSet.roughnessMap) {
        const rTex = snowSet.roughnessMap.clone();
        rTex.wrapS = THREE.RepeatWrapping;
        rTex.wrapT = THREE.RepeatWrapping;
        rTex.repeat.set(22, 22);
        rTex.needsUpdate = true;
        snowGroundMat.roughnessMap = rTex;
      }
      snowGroundMat.roughness = 0.72;
      snowGroundMat.metalness = 0.03;
      snowGroundMat.envMapIntensity = 0.62;
      snowGroundMat.needsUpdate = true;
    });
  }

  // =========================================================================
  // 1. CURVED 1956 ELM STREET CORRIDOR & SEAMLESS DRIVEWAY GEOMETRY DEFINITIONS
  // =========================================================================
  const roadCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(24.0, 0.025, 19.8),
    new THREE.Vector3(12.2, 0.025, 16.4),
    new THREE.Vector3(1.5, 0.025, 14.3),
    new THREE.Vector3(-8.5, 0.025, 10.6),
    new THREE.Vector3(-14.2, 0.025, 1.8),
    new THREE.Vector3(-16.8, 0.025, -10.8),
    new THREE.Vector3(-21.5, 0.025, -30.0),
  ]);

  // Pre-sample road curve & driveway centerline for exact terrain flattening + realistic snowbanks!
  const roadSamples: THREE.Vector3[] = [];
  const roadNormals: THREE.Vector3[] = [];
  for (let i = 0; i <= 90; i++) {
    const t = i / 90;
    roadSamples.push(roadCurve.getPointAt(t));
    const tan = roadCurve.getTangentAt(t);
    roadNormals.push(new THREE.Vector3(-tan.z, 0, tan.x).normalize());
  }

  // Smoothly sweeping right driveway curving from side yard -> 1956 Sedan -> flaring seamlessly into Elm Street!
  const driveCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(5.6, 0.028, 1.8),
    new THREE.Vector3(6.65, 0.028, 5.8),
    new THREE.Vector3(8.1, 0.028, 9.8),
    new THREE.Vector3(9.8, 0.028, 13.8),
    new THREE.Vector3(10.9, 0.026, 16.2),
  ]);
  const driveSamples: THREE.Vector3[] = [];
  for (let i = 0; i <= 28; i++) {
    driveSamples.push(driveCurve.getPointAt(i / 28));
  }

  // Neighbor lot centers (kept level so zero floating/clipping foundations!)
  const neighborSpecs: Array<{ pos: [number, number, number]; rotY: number; scale: number; alt: boolean }> = [
    { pos: [-22.4, 0, -0.8], rotY: 1.24, scale: 0.94, alt: false },
    { pos: [-18.2, 0, -15.6], rotY: 0.66, scale: 0.9, alt: true },
    { pos: [-6.6, 0, -23.6], rotY: 0.16, scale: 0.88, alt: false },
    { pos: [18.4, 0, -6.2], rotY: -0.35, scale: 0.94, alt: true },
    { pos: [23.2, 0, 5.8], rotY: -1.18, scale: 0.92, alt: false },
  ];

  // Deterministic terrain height function (also exposed to Walk Mode so footsteps match snow banks!)
  // Note: along roadCurve (right->left), right = (-tan.z, 0, tan.x) points INWARD toward the hero house yard (+1),
  // while -right points OUTWARD across Elm Street toward the far snowy embankment (-1)!
  const computeTerrainHeight = (x: number, z: number): number => {
    // 1. Exact minimum distance to curved Elm Street
    let minRoadDist = 999;
    let isYardSide = false; // true = inner (hero house & sidewalk side), false = outer (far side with utility poles)
    for (let i = 0; i < roadSamples.length; i++) {
      const sp = roadSamples[i];
      const dx = x - sp.x;
      const dz = z - sp.z;
      const d = Math.hypot(dx, dz);
      if (d < minRoadDist) {
        minRoadDist = d;
        const n = roadNormals[i];
        isYardSide = dx * n.x + dz * n.z >= 0;
      }
    }

    // 2. Minimum distance to curved driveway
    let minDriveDist = 999;
    for (let i = 0; i < driveSamples.length; i++) {
      const dp = driveSamples[i];
      const d = Math.hypot(x - dp.x, z - dp.z);
      if (d < minDriveDist) minDriveDist = d;
    }

    // 3. Distance to front brick walkway segment (-1.65, 6.7) -> (-2.35, 11.2)
    const walkT = THREE.MathUtils.clamp(((x + 1.65) * -0.7 + (z - 6.7) * 4.5) / (0.49 + 20.25), 0, 1);
    const walkX = -1.65 - 0.7 * walkT;
    const walkZ = 6.7 + 4.5 * walkT;
    const minWalkDist = Math.hypot(x - walkX, z - walkZ);

    // 4. Hero house & front lawn pad mask (keeps steps, sled, snowman, porch & wood shed completely level!)
    const inHeroYardX = Math.max(0, Math.abs(x - 0.8) - 9.4);
    const inHeroYardZ = Math.max(0, Math.abs(z - 2.2) - 7.8);
    const distHeroYard = Math.hypot(inHeroYardX, inHeroYardZ);

    // 5. Neighbor house flat lot pads
    let minNeighborDist = 999;
    for (const ns of neighborSpecs) {
      const d = Math.hypot(x - ns.pos[0], z - ns.pos[2]);
      if (d < minNeighborDist) minNeighborDist = d;
    }

    const roadFlat = THREE.MathUtils.smoothstep(minRoadDist, isYardSide ? 4.8 : 3.45, isYardSide ? 6.2 : 4.8);
    const driveFlat = THREE.MathUtils.smoothstep(minDriveDist, 2.05, 3.2);
    const walkFlat = THREE.MathUtils.smoothstep(minWalkDist, 1.25, 2.3);
    const heroFlat = THREE.MathUtils.smoothstep(distHeroYard, 0.2, 4.5);
    const neighborFlat = THREE.MathUtils.smoothstep(minNeighborDist, 5.2, 8.2);

    // Recessed roadbed strictly below road & yard-side sidewalk ribbons so terrain NEVER swallows Elm Street!
    if (minRoadDist < 3.45 || (isYardSide && minRoadDist < 4.9) || minDriveDist < 2.05) {
      return -0.04;
    }

    // Sculpted plowed Snowbanks along the far outer curb of Elm Street (breaks away cleanly at aprons & lots!)
    const bankOuter = Math.exp(-Math.pow((minRoadDist - 4.35) / 0.9, 2)) * (!isYardSide ? 0.36 : 0);
    const apronCut = driveFlat * walkFlat;
    const snowbank = bankOuter * apronCut * neighborFlat;

    // Gentle distant rolling winter hills beyond yard & road
    const hills =
      (Math.sin(x * 0.095) * Math.cos(z * 0.085) * 0.42 +
        Math.sin(x * 0.24 + z * 0.19) * 0.1 +
        Math.cos(x * 0.05 - z * 0.06) * 0.25) *
      roadFlat *
      driveFlat *
      heroFlat *
      neighborFlat;

    return Math.max(-0.03, hills + snowbank);
  };

  // =========================================================================
  // 2. HIGH-RES SCULPTED WINTER TERRAIN WITH PLOWED SNOWBANKS
  // =========================================================================
  const groundGeo = new THREE.PlaneGeometry(132, 132, 96, 96);
  groundGeo.rotateX(-Math.PI / 2);
  const posAttr = groundGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const gx = posAttr.getX(i);
    const gz = posAttr.getZ(i);
    posAttr.setY(i, computeTerrainHeight(gx, gz));
  }
  groundGeo.computeVertexNormals();
  const ground = new THREE.Mesh(groundGeo, snowGroundMat);
  ground.receiveShadow = true;
  group.add(ground);

  // =========================================================================
  // 3. CONTINUOUS PLOWED AVENUE + CONCRETE SNOWY SIDEWALK + SEGMENTED CURB
  // =========================================================================
  const buildRibbonAlongCurve = (
    curve: THREE.CatmullRomCurve3,
    segs: number,
    offsetLeft: number,
    offsetRight: number,
    yLevel: number,
    uvScaleV = 1
  ): THREE.BufferGeometry => {
    const verts: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const pt = curve.getPointAt(t);
      const tan = curve.getTangentAt(t);
      const right = new THREE.Vector3(-tan.z, 0, tan.x).normalize();
      const pL = pt.clone().addScaledVector(right, offsetLeft);
      const pR = pt.clone().addScaledVector(right, offsetRight);
      verts.push(pL.x, yLevel, pL.z, pR.x, yLevel, pR.z);
      uvs.push(0, t * uvScaleV, 1, t * uvScaleV);
      if (i < segs) {
        const a = i * 2;
        indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  };

  const roadHalfW = 3.2;
  const roadMesh = new THREE.Mesh(buildRibbonAlongCurve(roadCurve, 84, -roadHalfW, roadHalfW, 0.04, 1), roadMat);
  roadMesh.receiveShadow = true;
  group.add(roadMesh);

  // Continuous Concrete Snowy Sidewalk bordering front yard along INNER (+right) side of Elm Street (+roadHalfW + 0.14 .. +roadHalfW + 1.55)!
  const sidewalkMat = new THREE.MeshStandardMaterial({
    color: '#c2cedf',
    bumpMap: snowPBR.bumpMap,
    bumpScale: 0.025,
    roughness: 0.82,
    metalness: 0.04,
    emissive: new THREE.Color('#132238'),
    emissiveIntensity: 0.035,
  });
  const sidewalkMesh = new THREE.Mesh(
    buildRibbonAlongCurve(roadCurve, 84, roadHalfW + 0.14, roadHalfW + 1.58, 0.058, 18),
    sidewalkMat
  );
  sidewalkMesh.receiveShadow = true;
  group.add(sidewalkMesh);

  // Segmented Stone Curb Blocks lining INNER (+right) yard-side street edge (breaks cleanly at driveway & brick walkway aprons!)
  const curbBlocks: Array<{ pos: THREE.Vector3; rotY: number }> = [];
  for (let i = 0; i < 72; i++) {
    const t = (i + 0.5) / 72;
    const pt = roadCurve.getPointAt(t);
    const tan = roadCurve.getTangentAt(t);
    const right = new THREE.Vector3(-tan.z, 0, tan.x).normalize();
    const pos = pt.clone().addScaledVector(right, roadHalfW + 0.08);
    // Clean curb break at right driveway apron
    if (pos.x > 6.6 && pos.x < 12.8 && pos.z > 10.5 && pos.z < 16.5) continue;
    // Clean curb break at front red-brick walkway entrance (prevents gray curb bars clipping across bricks)
    if (pos.x > -3.25 && pos.x < -1.05 && pos.z > 9.2 && pos.z < 10.6) continue;
    curbBlocks.push({ pos, rotY: Math.atan2(tan.x, tan.z) });
  }
  const curbMat = new THREE.MeshStandardMaterial({ color: '#7e8c9e', roughness: 0.88 });
  const curbInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.22, 0.13, 0.94), curbMat, curbBlocks.length);
  const dummy = new THREE.Object3D();
  curbBlocks.forEach((cb, idx) => {
    dummy.position.set(cb.pos.x, 0.058, cb.pos.z);
    dummy.rotation.set(0, cb.rotY, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    curbInst.setMatrixAt(idx, dummy.matrix);
  });
  curbInst.instanceMatrix.needsUpdate = true;
  curbInst.receiveShadow = true;
  group.add(curbInst);

  // =========================================================================
  // 4. SEAMLESS CURVED FLARING DRIVEWAY (ZERO HARD-CUT RECTANGLE!) + TIRE TRACKS
  // =========================================================================
  const dSegs = 32;
  const dVerts: number[] = [];
  const dUvs: number[] = [];
  const dIndices: number[] = [];
  for (let i = 0; i <= dSegs; i++) {
    const t = i / dSegs;
    const pt = driveCurve.getPointAt(t);
    const tan = driveCurve.getTangentAt(t);
    const right = new THREE.Vector3(-tan.z, 0, tan.x).normalize();
    // Smoothly flare apron wider as driveway merges into Elm Street!
    const flare = THREE.MathUtils.smoothstep(t, 0.65, 1.0) * 1.15;
    const halfW = 1.72 + flare;
    const pL = pt.clone().addScaledVector(right, -halfW);
    const pR = pt.clone().addScaledVector(right, halfW);
    const y = 0.048 - THREE.MathUtils.smoothstep(t, 0.85, 1.0) * 0.005;
    dVerts.push(pL.x, y, pL.z, pR.x, y, pR.z);
    dUvs.push(0, t * 2.2, 1, t * 2.2);
    if (i < dSegs) {
      const a = i * 2;
      dIndices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  }
  const driveGeo = new THREE.BufferGeometry();
  driveGeo.setAttribute('position', new THREE.Float32BufferAttribute(dVerts, 3));
  driveGeo.setAttribute('uv', new THREE.Float32BufferAttribute(dUvs, 2));
  driveGeo.setIndex(dIndices);
  driveGeo.computeVertexNormals();
  const drivewayMesh = new THREE.Mesh(driveGeo, roadMat);
  drivewayMesh.receiveShadow = true;
  group.add(drivewayMesh);

  // Soft snow ridges hugging both driveway edges so transition into lawn feels 100% organic!
  for (const side of [-1, 1]) {
    const edgePts: THREE.Vector3[] = [];
    for (let i = 1; i <= 18; i++) {
      const t = i / 20;
      const pt = driveCurve.getPointAt(t);
      const tan = driveCurve.getTangentAt(t);
      const right = new THREE.Vector3(-tan.z, 0, tan.x).normalize();
      const halfW = 1.76 + THREE.MathUtils.smoothstep(t, 0.65, 1.0) * 1.12;
      edgePts.push(pt.clone().addScaledVector(right, side * halfW).setY(0.03));
    }
    const edgeSnow = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(edgePts), 22, 0.24, 6, false),
      snowGroundMat
    );
    edgeSnow.scale.y = 0.42;
    edgeSnow.receiveShadow = true;
    group.add(edgeSnow);
  }

  // =========================================================================
  // 5. WEATHERED 1956 OLD RED-BRICK FRONT WALKWAY WITH SNOW-FEATHERED EDGES
  // (Fixes triple-color darkening bug & eliminates hard-edged "black carpet" look!)
  // =========================================================================
  const walkCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-1.65, 0.03, 6.66),
    new THREE.Vector3(-1.82, 0.03, 8.05),
    new THREE.Vector3(-2.12, 0.03, 9.6),
    new THREE.Vector3(-2.36, 0.03, 10.88),
  ]);

  // Helper to build a subtly crowned curved ribbon mesh following walkCurve
  const buildCrownedWalkRibbon = (
    segsL: number,
    segsW: number,
    halfWidth: number,
    yProfile: (normLat: number, t: number) => number
  ): THREE.BufferGeometry => {
    const verts: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    for (let i = 0; i <= segsL; i++) {
      const t = i / segsL;
      const pt = walkCurve.getPointAt(t);
      const tan = walkCurve.getTangentAt(t);
      const right = new THREE.Vector3(-tan.z, 0, tan.x).normalize();
      // Gently flare near the porch bottom step (t -> 0) to embrace the 2.25m stone steps
      const stepFlare = (1.0 - THREE.MathUtils.smoothstep(t, 0.0, 0.24)) * 0.14;
      const curHalfW = halfWidth + stepFlare;
      for (let j = 0; j <= segsW; j++) {
        const u = j / segsW;
        const normLat = (u - 0.5) * 2.0; // -1 .. +1
        const p = pt.clone().addScaledVector(right, normLat * curHalfW);
        const y = yProfile(normLat, t);
        verts.push(p.x, y, p.z);
        uvs.push(u, t);
      }
      if (i < segsL) {
        const rowStride = segsW + 1;
        for (let j = 0; j < segsW; j++) {
          const a = i * rowStride + j;
          const b = (i + 1) * rowStride + j;
          // Winding (a, a+1, b) produces upward +Y normals for right = (-tan.z, 0, tan.x)
          indices.push(a, a + 1, b, a + 1, b + 1, b);
        }
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  };

  // Create a weathered warm-terracotta lifted diffuse texture derived from AssetLoader's brick diffuse
  // so dark clay bricks stay rich, warm & legible under both porch amber light and blue moonlight
  const createWeatheredWalkwayBrickDiffuse = (srcTex: THREE.Texture, rx: number, ry: number): THREE.CanvasTexture | null => {
    const img = srcTex.image as CanvasImageSource | undefined;
    if (!img) return null;
    const size = 512;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, size, size);
    const imgData = ctx.getImageData(0, 0, size, size);
    const px = imgData.data;
    for (let i = 0; i < px.length; i += 4) {
      const nr = px[i] / 255;
      const ng = px[i + 1] / 255;
      const nb = px[i + 2] / 255;
      // Lift shadows via soft gamma + weathered pale lime-mortar & winter dust tint
      // so RGB channels reflect both amber porch light AND cool blue-hour moonlight naturally
      const lr = Math.pow(nr, 0.64) * 0.98 + 0.14;
      const lg = Math.pow(ng, 0.68) * 0.94 + 0.12;
      const lb = Math.pow(nb, 0.72) * 0.96 + 0.115;
      // Subtle cool-frost mortar lift on darker grout crevices
      const luma = nr * 0.3 + ng * 0.59 + nb * 0.11;
      const mortarBoost = Math.max(0, 0.24 - luma) * 0.52;
      px[i] = Math.min(255, Math.round((lr + mortarBoost * 0.95) * 255));
      px[i + 1] = Math.min(255, Math.round((lg + mortarBoost * 0.92) * 255));
      px[i + 2] = Math.min(255, Math.round((lb + mortarBoost * 0.94) * 255));
    }
    ctx.putImageData(imgData, 0, 0);
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(rx, ry);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = srcTex.anisotropy;
    tex.needsUpdate = true;
    return tex;
  };

  const brickWalkAlphaMask = textures.getWalkwayBrickAlphaMask();
  const snowDriftEdgeMask = textures.getWalkwaySnowDriftMask();

  // Fallback uses a clean lifted procedural brick set (no dark triple multiplication!)
  const walkwayBrickFallbackPBR = textures.getBrickPBR(1.35, 3.1);
  const walkwayBrickMat = new THREE.MeshStandardMaterial({
    map: walkwayBrickFallbackPBR.map,
    bumpMap: walkwayBrickFallbackPBR.bumpMap,
    bumpScale: 0.025,
    roughnessMap: walkwayBrickFallbackPBR.roughnessMap,
    alphaMap: brickWalkAlphaMask,
    transparent: true,
    depthWrite: true,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
    color: '#d9a48e',
    roughness: 0.84,
    metalness: 0.0,
    envMapIntensity: 0.55,
    emissive: new THREE.Color('#2a1812'),
    emissiveIntensity: 0.055,
  });

  // 1) Main weathered 1956 running-bond brick walkway surface (subtly crowned cleanly above sidewalk y=0.058)
  const walkwayGeo = buildCrownedWalkRibbon(36, 12, 0.96, (normLat) => {
    const crown = Math.cos(normLat * Math.PI * 0.5) * 0.008;
    return 0.065 + crown;
  });
  const walkwayBrickMesh = new THREE.Mesh(walkwayGeo, walkwayBrickMat);
  walkwayBrickMesh.name = 'front_brick_walkway';
  walkwayBrickMesh.receiveShadow = true;
  walkwayBrickMesh.renderOrder = 1;
  group.add(walkwayBrickMesh);

  // 2) Subtle recessed brick soldier-course edging stones half-buried along both borders
  const edgeBrickMat = new THREE.MeshStandardMaterial({
    map: brickPathPBR.map,
    bumpMap: brickPathPBR.bumpMap,
    bumpScale: 0.02,
    color: '#d69d86',
    roughness: 0.84,
    metalness: 0.0,
    envMapIntensity: 0.55,
    emissive: new THREE.Color('#281610'),
    emissiveIntensity: 0.05,
  });

  if (assetLoader) {
    const applyWeatheredBrickPBR = (mat: THREE.MeshStandardMaterial, rx: number, ry: number) => {
      void assetLoader
        .upgradeMaterialWithPBR(mat, 'brick', {
          repeatX: rx,
          repeatY: ry,
          normalScale: 0.9,
          roughness: 0.84,
          metalness: 0.0,
          colorTint: '#b87a62',
          envMapIntensity: 0.55,
        })
        .then((ok) => {
          if (!ok || !mat.map) return;
          const lifted = createWeatheredWalkwayBrickDiffuse(mat.map, rx, ry);
          if (lifted) {
            mat.map = lifted;
            // Warm weathered terracotta-grey tint preserves crisp readability under blue moonlight & porch glow
            mat.color.set('#f2d8ca');
            mat.needsUpdate = true;
          }
        });
    };
    applyWeatheredBrickPBR(walkwayBrickMat, 1.35, 3.15);
    applyWeatheredBrickPBR(edgeBrickMat, 0.42, 0.28);
  }

  const edgeMatrices: THREE.Matrix4[] = [];
  const edgeColors: THREE.Color[] = [];
  // Neutral-warm subtle per-brick variation (all near white so they NEVER multiply-darken the brick map!)
  const edgeTintPalette = [
    new THREE.Color('#fff4ee'),
    new THREE.Color('#f2e2d8'),
    new THREE.Color('#e8d4c8'),
    new THREE.Color('#f8ece4'),
  ];
  const edgeCount = 15;
  for (let i = 1; i < edgeCount; i++) {
    const t = i / edgeCount;
    const pt = walkCurve.getPointAt(t);
    const tan = walkCurve.getTangentAt(t);
    const right = new THREE.Vector3(-tan.z, 0, tan.x).normalize();
    const yaw = Math.atan2(tan.x, tan.z);
    const stepFlare = (1.0 - THREE.MathUtils.smoothstep(t, 0.0, 0.24)) * 0.14;
    for (const side of [-1, 1]) {
      const hash = Math.sin(i * 31.7 + side * 71.3) * 43758.5453;
      const jitter = hash - Math.floor(hash);
      // Skip a few border stones so snow drifts naturally swallow portions of the edging
      if (jitter < 0.22) continue;
      const lateral = side * (0.76 + stepFlare + (jitter - 0.5) * 0.06);
      const pos = pt.clone().addScaledVector(right, lateral);
      dummy.position.set(pos.x, 0.052 + jitter * 0.012, pos.z);
      dummy.rotation.set((jitter - 0.5) * 0.04, yaw + (jitter - 0.5) * 0.08, side * 0.04);
      dummy.scale.set(0.94 + jitter * 0.1, 1.0, 0.9 + jitter * 0.14);
      dummy.updateMatrix();
      edgeMatrices.push(dummy.matrix.clone());
      edgeColors.push(edgeTintPalette[(i + (side > 0 ? 1 : 0)) % edgeTintPalette.length]);
    }
  }
  const edgeBrickInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.14, 0.05, 0.24), edgeBrickMat, edgeMatrices.length);
  edgeMatrices.forEach((m, idx) => {
    edgeBrickInst.setMatrixAt(idx, m);
    edgeBrickInst.setColorAt(idx, edgeColors[idx]);
  });
  edgeBrickInst.instanceMatrix.needsUpdate = true;
  if (edgeBrickInst.instanceColor) edgeBrickInst.instanceColor.needsUpdate = true;
  edgeBrickInst.receiveShadow = true;
  group.add(edgeBrickInst);

  // 3) Organic windblown snow shoulders & feathered frost veil hugging both walkway borders
  //    Outer edges tuck cleanly into the snow lawn (y = -0.005) while inner edges feather across the bricks!
  const walkwaySnowVeilMat = new THREE.MeshStandardMaterial({
    color: '#e6effc',
    bumpMap: snowPBR.bumpMap,
    bumpScale: 0.038,
    alphaMap: snowDriftEdgeMask,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    roughness: 0.78,
    metalness: 0.02,
    emissive: new THREE.Color('#142640'),
    emissiveIntensity: 0.045,
    envMapIntensity: 0.52,
  });
  const snowApronGeo = buildCrownedWalkRibbon(36, 16, 1.38, (normLat, t) => {
    const absLat = Math.abs(normLat);
    // Soft shoveled snowbank mound peaking right along the brick border (absLat ~ 0.68),
    // tapering smoothly into the yard snow at absLat -> 1.0 and feathering flat onto the brick center
    const bankWave = 0.012 * Math.sin(t * Math.PI * 5.2 + (normLat > 0 ? 1.4 : 0.0));
    const shoulderPeak = Math.exp(-Math.pow((absLat - 0.68) / 0.18, 2)) * (0.046 + bankWave);
    const outerDrop = THREE.MathUtils.smoothstep(absLat, 0.78, 1.0) * 0.072;
    const baseY = 0.071 + shoulderPeak - outerDrop;
    return baseY;
  });
  const walkwaySnowApronMesh = new THREE.Mesh(snowApronGeo, walkwaySnowVeilMat);
  walkwaySnowApronMesh.name = 'front_walkway_snow_edges';
  walkwaySnowApronMesh.receiveShadow = true;
  walkwaySnowApronMesh.renderOrder = 2;
  group.add(walkwaySnowApronMesh);

  // =========================================================================
  // 6. CLASSIC 1950s WHITE PICKET FENCE (InstancedMesh) + BRICK GATE POSTS + NATURAL SHRUBS
  // (Completely replaces the artificial "candied green spheres" line!)
  // =========================================================================
  const fenceWhiteMat = new THREE.MeshStandardMaterial({ color: '#eef0ec', roughness: 0.62 });
  const fencePostBrickMat = new THREE.MeshStandardMaterial({ color: '#8d3a2c', roughness: 0.88 });
  const picketSpans: Array<[THREE.Vector3, THREE.Vector3]> = [
    // Front-left lawn fence along sidewalk framing yard & outdoor Christmas tree
    [new THREE.Vector3(-3.35, 0, 10.1), new THREE.Vector3(-8.4, 0, 7.6)],
    [new THREE.Vector3(-8.4, 0, 7.6), new THREE.Vector3(-9.7, 0, 1.2)],
    [new THREE.Vector3(-9.7, 0, 1.2), new THREE.Vector3(-9.6, 0, -5.8)],
    // Front-center lawn fence between brick walkway & right driveway (frames wooden sled!)
    [new THREE.Vector3(-0.95, 0, 10.45), new THREE.Vector3(4.5, 0, 10.95)],
    // Right yard property fence flanking driveway & firewood shed (replaces ugly green balls!)
    [new THREE.Vector3(10.8, 0, 7.2), new THREE.Vector3(10.9, 0, 0.5)],
    [new THREE.Vector3(10.9, 0, 0.5), new THREE.Vector3(10.4, 0, -6.2)],
    // Rear property picket boundary framing backyard
    [new THREE.Vector3(-9.6, 0, -5.8), new THREE.Vector3(10.4, 0, -6.2)],
  ];

  const picketMatrices: THREE.Matrix4[] = [];
  const railMeshes: THREE.Mesh[] = [];
  const postCoords: THREE.Vector3[] = [];

  for (const [a, b] of picketSpans) {
    const dir = b.clone().sub(a);
    const len = dir.length();
    const yaw = Math.atan2(dir.x, dir.z);
    const mid = a.clone().add(b).multiplyScalar(0.5);

    // Top & bottom horizontal rails
    for (const ry of [0.28, 0.72]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.075, len), fenceWhiteMat);
      rail.position.set(mid.x, ry, mid.z);
      rail.rotation.y = yaw;
      rail.castShadow = true;
      railMeshes.push(rail);
    }
    // Snow strip along top rail
    const railSnow = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.04, len), snowGroundMat);
    railSnow.position.set(mid.x, 0.77, mid.z);
    railSnow.rotation.y = yaw;
    railMeshes.push(railSnow);

    // Pointed pickets every 0.22m
    const count = Math.max(3, Math.floor(len / 0.22));
    for (let i = 1; i < count; i++) {
      const pt = a.clone().lerp(b, i / count);
      dummy.position.set(pt.x, 0.48, pt.z);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(1, 0.97 + ((i * 7) % 3) * 0.02, 1);
      dummy.updateMatrix();
      picketMatrices.push(dummy.matrix.clone());
    }
    postCoords.push(a.clone(), b.clone());
  }

  // Pointed-tip American picket geometry
  const picketShape = new THREE.Shape();
  picketShape.moveTo(-0.048, -0.48);
  picketShape.lineTo(0.048, -0.48);
  picketShape.lineTo(0.048, 0.36);
  picketShape.lineTo(0, 0.48);
  picketShape.lineTo(-0.048, 0.36);
  picketShape.closePath();
  const picketGeo = new THREE.ExtrudeGeometry(picketShape, { depth: 0.024, bevelEnabled: false });
  picketGeo.translate(0, 0, -0.012);
  picketGeo.rotateY(Math.PI / 2);

  const picketInst = new THREE.InstancedMesh(picketGeo, fenceWhiteMat, picketMatrices.length);
  picketMatrices.forEach((m, idx) => picketInst.setMatrixAt(idx, m));
  picketInst.instanceMatrix.needsUpdate = true;
  picketInst.castShadow = true;
  picketInst.receiveShadow = true;
  const fenceProceduralFallback = new THREE.Group();
  fenceProceduralFallback.name = 'yard_fence_procedural_fallback';
  fenceProceduralFallback.add(picketInst, ...railMeshes);
  group.add(fenceProceduralFallback);

  // Deduplicated sturdy brick/white fence corner & walkway gate pillars with snow caps
  const uniquePosts: THREE.Vector3[] = [];
  for (const p of postCoords) {
    if (!uniquePosts.some((u) => u.distanceTo(p) < 0.35)) {
      uniquePosts.push(p);
    }
  }
  const stoneCapMat = new THREE.MeshStandardMaterial({ color: '#cfd6df', roughness: 0.82 });
  for (const pt of uniquePosts) {
    const isGate = pt.z > 9.5 && pt.x > -4.2 && pt.x < 5.0;
    const post = new THREE.Mesh(
      new THREE.BoxGeometry(isGate ? 0.38 : 0.16, isGate ? 1.18 : 1.08, isGate ? 0.38 : 0.16),
      isGate ? fencePostBrickMat : fenceWhiteMat
    );
    post.position.set(pt.x, isGate ? 0.59 : 0.54, pt.z);
    post.castShadow = true;
    post.receiveShadow = true;
    const cap = new THREE.Mesh(
      new THREE.BoxGeometry(isGate ? 0.44 : 0.21, 0.09, isGate ? 0.44 : 0.21),
      isGate ? stoneCapMat : fenceWhiteMat
    );
    cap.position.set(pt.x, isGate ? 1.21 : 1.1, pt.z);
    const capSnow = new THREE.Mesh(
      new THREE.SphereGeometry(isGate ? 0.21 : 0.1, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.5),
      snowGroundMat
    );
    capSnow.scale.set(1, 0.42, 1);
    capSnow.position.set(pt.x, isGate ? 1.25 : 1.14, pt.z);
    fenceProceduralFallback.add(post, cap, capSnow);
  }

  // Round 3: Replace procedural fence & pillars with modular weathered yard_fence_pack.glb (InstancedMesh batched)
  const protectedFallbackMats = new Set<THREE.Material>([snowGroundMat]);
  if (assetLoader) {
    void assetLoader.runTracked(() =>
      assetLoader
        .loadModel('/assets/models/yard_fence_pack.glb', {
          skipNormalize: true,
          castShadow: true,
          receiveShadow: true,
          envMapIntensity: 0.58,
        })
        .then((pack) => {
        if (!pack) return;
        const secProto = pack.getObjectByName('Fence_Section_2m');
        const brickPillarProto = pack.getObjectByName('Fence_Brick_Pillar');
        const cornerPostProto = pack.getObjectByName('Fence_Corner_Post');
        if (!secProto || !brickPillarProto || !cornerPostProto) return;

        const fenceGroup = new THREE.Group();
        fenceGroup.name = 'yard_fence_sculpted';

        const instDummy = new THREE.Object3D();
        const sectionMatrices: THREE.Matrix4[] = [];
        const brickPillarMatrices: THREE.Matrix4[] = [];
        const cornerPostMatrices: THREE.Matrix4[] = [];

        picketSpans.forEach(([a, b], spanIdx) => {
          const dir = b.clone().sub(a);
          const len = dir.length();
          const yaw = Math.atan2(dir.x, dir.z);
          const segCount = Math.max(1, Math.round(len / 2.0));
          const segLen = len / segCount;
          for (let s = 0; s < segCount; s++) {
            const u = (s + 0.5) / segCount;
            const pos = a.clone().lerp(b, u);
            const gy = Math.max(0, computeTerrainHeight(pos.x, pos.z));
            instDummy.position.set(pos.x, gy, pos.z);
            instDummy.rotation.copy(secProto.rotation);
            instDummy.rotation.y = yaw;
            instDummy.scale.set(1, 0.98 + ((spanIdx + s) % 3) * 0.02, segLen / 2.0);
            instDummy.updateMatrix();
            sectionMatrices.push(instDummy.matrix.clone());
          }
        });

        for (const pt of uniquePosts) {
          const isGate = pt.z > 9.5 && pt.x > -4.2 && pt.x < 5.0;
          const gy = Math.max(0, computeTerrainHeight(pt.x, pt.z));
          const proto = isGate ? brickPillarProto : cornerPostProto;
          instDummy.position.set(pt.x, gy, pt.z);
          instDummy.rotation.copy(proto.rotation);
          instDummy.scale.copy(proto.scale);
          instDummy.updateMatrix();
          if (isGate) brickPillarMatrices.push(instDummy.matrix.clone());
          else cornerPostMatrices.push(instDummy.matrix.clone());
        }

        appendInstancedPrototype(fenceGroup, secProto, sectionMatrices);
        appendInstancedPrototype(fenceGroup, brickPillarProto, brickPillarMatrices);
        appendInstancedPrototype(fenceGroup, cornerPostProto, cornerPostMatrices);

        group.add(fenceGroup);
        disposeVisualFallback(fenceProceduralFallback, protectedFallbackMats);
      })
    );
  }

  // Organic varied evergreen shrubs clustered naturally near fence corners & right garden (NOT uniform green balls!)
  const shrubDarkMat = new THREE.MeshStandardMaterial({ color: '#173d26', roughness: 0.9 });
  const shrubClusters: Array<[number, number, number]> = [
    [11.4, 6.2, 1.05],
    [11.6, 4.9, 0.78],
    [11.3, 1.4, 0.92],
    [11.2, -3.5, 1.12],
    [-8.8, 6.8, 0.88],
    [-9.9, 3.6, 1.05],
    [-4.1, 9.7, 0.72],
    [3.8, 10.4, 0.76],
  ];
  const yardShrubsFallback = new THREE.Group();
  yardShrubsFallback.name = 'yard_shrubs_procedural_fallback';
  for (const [sx, sz, sc] of shrubClusters) {
    const cg = new THREE.Group();
    cg.position.set(sx, 0, sz);
    cg.scale.setScalar(sc);
    for (let k = 0; k < 5; k++) {
      const a = k * 1.42 + sx;
      const dist = k === 0 ? 0 : 0.34;
      const r = k === 0 ? 0.42 : 0.24 + (k % 3) * 0.06;
      const h = r * (0.9 + (k % 2) * 0.35);
      const puff = new THREE.Mesh(new THREE.ConeGeometry(r, h * 1.4, 7), shrubDarkMat);
      puff.position.set(Math.cos(a) * dist, h * 0.65, Math.sin(a) * dist);
      puff.rotation.set((k % 2 - 0.5) * 0.12, a, 0);
      puff.castShadow = true;
      cg.add(puff);
      const sn = new THREE.Mesh(new THREE.ConeGeometry(r * 0.78, h * 0.36, 7), snowGroundMat);
      sn.position.set(Math.cos(a) * dist, h * 1.12, Math.sin(a) * dist);
      cg.add(sn);
    }
    yardShrubsFallback.add(cg);
  }
  group.add(yardShrubsFallback);

  if (assetLoader) {
    void assetLoader.runTracked(() =>
      assetLoader
        .loadModel('/assets/models/yard_flora_pack.glb', {
          skipNormalize: true,
          castShadow: true,
          receiveShadow: true,
          envMapIntensity: 0.56,
        })
        .then((pack) => {
        if (!pack) return;
        const variants = [
          pack.getObjectByName('Yard_Shrub_A'),
          pack.getObjectByName('Yard_Shrub_B'),
          pack.getObjectByName('Yard_Shrub_C'),
        ].filter((n): n is THREE.Object3D => Boolean(n));
        if (variants.length === 0) return;

        const shrubGroup = new THREE.Group();
        shrubGroup.name = 'yard_shrubs_sculpted';
        const instDummy = new THREE.Object3D();
        const buckets: THREE.Matrix4[][] = variants.map(() => []);

        shrubClusters.forEach(([sx, sz, sc], idx) => {
          const vIdx = idx % variants.length;
          const proto = variants[vIdx];
          const gy = Math.max(0, computeTerrainHeight(sx, sz));
          instDummy.position.set(sx, gy, sz);
          instDummy.rotation.copy(proto.rotation);
          instDummy.rotation.y = (idx * 1.73) % (Math.PI * 2);
          instDummy.scale.set(sc * 1.22, sc * (1.08 + (idx % 3) * 0.12), sc * 1.18);
          instDummy.updateMatrix();
          buckets[vIdx].push(instDummy.matrix.clone());
        });

        variants.forEach((proto, vIdx) => {
          appendInstancedPrototype(shrubGroup, proto, buckets[vIdx]);
        });

        group.add(shrubGroup);
        disposeVisualFallback(yardShrubsFallback, protectedFallbackMats);
      })
    );
  }

  // =========================================================================
  // 7. 5 NEIGHBORING 1950s COLONIAL HOMES (Blender GLB + Clickable "Light Up Elm Street"!)
  // =========================================================================
  const clapMatA = new THREE.MeshStandardMaterial({ map: neighborClapA.map, bumpMap: neighborClapA.bumpMap, bumpScale: 0.03, roughness: 0.72 });
  const clapMatB = new THREE.MeshStandardMaterial({ map: neighborClapB.map, bumpMap: neighborClapB.bumpMap, bumpScale: 0.03, roughness: 0.75 });
  const trimWhite = new THREE.MeshStandardMaterial({ color: '#e6e8ec', roughness: 0.6 });
  const neighborWinMat = new THREE.MeshStandardMaterial({
    color: '#ffc97a',
    emissive: '#f59836',
    emissiveIntensity: 0.88,
    roughness: 0.3,
  });

  const neighborHitMeshes: THREE.Object3D[] = [];
  const neighborPorchHalos: THREE.Sprite[] = [];
  const neighborStringMats: THREE.MeshBasicMaterial[] = [];
  const neighborWinGlowMats: THREE.MeshStandardMaterial[] = [neighborWinMat];
  const neighborRoots: THREE.Group[] = [];

  for (const ns of neighborSpecs) {
    const nh = buildNeighborHouse(
      ns.alt ? clapMatB : clapMatA,
      snowGroundMat,
      trimWhite,
      neighborWinMat,
      edgeBrickMat,
      glowSprite,
      ns.scale,
      assetLoader,
      (mat) => neighborWinGlowMats.push(mat)
    );
    nh.root.position.set(...ns.pos);
    nh.root.rotation.y = ns.rotY;
    group.add(nh.root);
    neighborRoots.push(nh.root);
    neighborHitMeshes.push(nh.hitMesh);
    neighborPorchHalos.push(nh.porchHalo);
    neighborStringMats.push(nh.stringMat);
  }

  // Distant parked vintage cars bringing cozy holiday-visitor life along Elm Street!
  const distantCarSpecs: Array<{ pos: [number, number, number]; rotY: number; bodyHex: string; roofHex: string }> = [
    { pos: [-13.1, 0.03, 1.2], rotY: 0.38, bodyHex: '#2e4a6b', roofHex: '#e7decb' },
    { pos: [16.2, 0.03, 1.4], rotY: -0.32, bodyHex: '#234538', roofHex: '#ece2cf' },
  ];
  const distantCarsFallback = new THREE.Group();
  distantCarsFallback.name = 'distant_cars_procedural_fallback';
  for (const cs of distantCarSpecs) {
    const fallbackCar = buildDistantClassicCar(cs.bodyHex, cs.roofHex, snowGroundMat, glowSprite);
    fallbackCar.position.set(...cs.pos);
    fallbackCar.rotation.y = cs.rotY;
    distantCarsFallback.add(fallbackCar);
  }
  group.add(distantCarsFallback);

  // Round 4: Replace procedural blocky distant cars with sculpted 1956 snow-covered distant_vintage_car.glb
  if (assetLoader) {
    void assetLoader.runTracked(() =>
      assetLoader
        .loadModel('/assets/models/distant_vintage_car.glb', {
          skipNormalize: true,
          castShadow: true,
          receiveShadow: true,
          envMapIntensity: 0.95,
        })
        .then((carProto) => {
        if (!carProto) return;
        const sculptedCarsGroup = new THREE.Group();
        sculptedCarsGroup.name = 'distant_vintage_cars_sculpted';

        distantCarSpecs.forEach((cs, idx) => {
          const car = carProto.clone(true);
          car.traverse((obj) => {
            if (!(obj as THREE.Mesh).isMesh) return;
            const mesh = obj as THREE.Mesh;
            const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
            const updated = mats.map((m) => {
              if (!m) return m;
              const std = m as THREE.MeshStandardMaterial;
              const n = (m.name || '').toLowerCase();
              if (n.includes('body_paint')) {
                const cloned = std.clone();
                cloned.color.set(cs.bodyHex);
                return cloned;
              }
              if (n.includes('roof_paint')) {
                const cloned = std.clone();
                cloned.color.set(cs.roofHex);
                return cloned;
              }
              if (n.includes('snow')) {
                const cloned = std.clone();
                cloned.emissive = new THREE.Color('#142640');
                cloned.emissiveIntensity = 0.04;
                return cloned;
              }
              return m;
            });
            mesh.material = Array.isArray(mesh.material) ? updated : updated[0];
          });

          const gy = Math.max(0.025, computeTerrainHeight(cs.pos[0], cs.pos[2]));
          car.position.set(cs.pos[0], idx === 0 ? 0.03 : gy, cs.pos[2]);
          car.rotation.y = cs.rotY;

          // Subtle Bloom-safe warm headlight glow sprites
          for (const sx of [-0.68, 0.68]) {
            const hl = new THREE.Sprite(
              new THREE.SpriteMaterial({
                map: glowSprite,
                color: '#ffe29c',
                transparent: true,
                opacity: 0.34,
                blending: THREE.AdditiveBlending,
                depthWrite: false,
              })
            );
            hl.position.set(sx, 0.78, 2.38);
            hl.scale.set(0.72, 0.72, 1);
            car.add(hl);
          }

          sculptedCarsGroup.add(car);
        });

        group.add(sculptedCarsGroup);
        assetLoader.safelyPruneVisualFallback(distantCarsFallback, group);
      })
    );
  }

  // =========================================================================
  // 8. LUSH EVERGREEN PINE BELT (28 Sculpted Snowy Spruces) + 7 BLENDER WINTER ELMS!
  // =========================================================================
  const spruceLocations: Array<[number, number, number]> = [
    [-16.5, 11.2, 1.05], [-21.5, 8.8, 1.22], [-27.5, 4.5, 1.35], [-28.5, -6.5, 1.28],
    [-25.5, -14.5, 1.18], [-24.0, -23.5, 1.38], [-15.2, -26.5, 1.25], [-11.5, -19.2, 0.96],
    [-1.5, -24.5, 1.18], [3.5, -21.5, 1.32], [10.5, -22.5, 1.28], [13.2, -14.2, 1.06],
    [16.8, -16.8, 1.24], [24.5, -12.5, 1.35], [26.8, -2.5, 1.16], [28.2, 10.5, 1.26],
    [18.5, 12.6, 0.94], [14.5, -4.2, 0.84], [-13.5, -8.5, 0.88], [-2.2, -13.5, 1.08],
    [4.6, -12.2, 0.95], [20.5, -19.5, 1.42], [-29.0, 13.5, 1.15], [-10.5, -29.0, 1.4],
    [8.2, -29.5, 1.36], [25.0, -22.0, 1.32], [-20.0, -29.0, 1.35], [30.5, 2.8, 1.28],
  ];
  const pineProceduralFallback = new THREE.Group();
  pineProceduralFallback.name = 'distant_spruces_procedural_fallback';
  const pineTrunkMat = new THREE.MeshStandardMaterial({ color: '#3b281c', roughness: 0.94 });
  const pineCanopyMat = new THREE.MeshStandardMaterial({ color: '#11341f', roughness: 0.88 });
  const pineTrunkInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.16, 0.26, 1.4, 7), pineTrunkMat, spruceLocations.length);
  const pineLowerInst = new THREE.InstancedMesh(new THREE.ConeGeometry(1.75, 2.8, 8), pineCanopyMat, spruceLocations.length);
  const pineMidInst = new THREE.InstancedMesh(new THREE.ConeGeometry(1.38, 2.5, 8), pineCanopyMat, spruceLocations.length);
  const pineTopInst = new THREE.InstancedMesh(new THREE.ConeGeometry(0.92, 2.1, 8), pineCanopyMat, spruceLocations.length);
  const pineSnowInst = new THREE.InstancedMesh(new THREE.ConeGeometry(1.12, 0.85, 8), snowGroundMat, spruceLocations.length);

  spruceLocations.forEach(([px, pz, sc], idx) => {
    const py = computeTerrainHeight(px, pz);
    const ry = idx * 1.17;
    dummy.rotation.set(0, ry, 0);
    dummy.scale.setScalar(sc);
    dummy.position.set(px, py + 0.65 * sc, pz);
    dummy.updateMatrix();
    pineTrunkInst.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(px, py + 2.1 * sc, pz);
    dummy.updateMatrix();
    pineLowerInst.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(px, py + 3.55 * sc, pz);
    dummy.updateMatrix();
    pineMidInst.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(px, py + 4.85 * sc, pz);
    dummy.updateMatrix();
    pineTopInst.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(px, py + 5.25 * sc, pz);
    dummy.updateMatrix();
    pineSnowInst.setMatrixAt(idx, dummy.matrix);
  });
  for (const inst of [pineTrunkInst, pineLowerInst, pineMidInst, pineTopInst, pineSnowInst]) {
    inst.instanceMatrix.needsUpdate = true;
    inst.castShadow = true;
    inst.receiveShadow = true;
    pineProceduralFallback.add(inst);
  }
  group.add(pineProceduralFallback);

  // Round 4: Replace procedural cone pines (and neighbor mini-spruces) with sculpted distant_spruce_pack.glb (InstancedMesh batched)
  if (assetLoader) {
    void assetLoader.runTracked(() =>
      assetLoader
        .loadModel('/assets/models/distant_spruce_pack.glb', {
          skipNormalize: true,
          castShadow: true,
          receiveShadow: true,
          envMapIntensity: 0.52,
        })
        .then((sprucePack) => {
        if (!sprucePack) return;
        sprucePack.traverse((obj) => {
          if (!(obj as THREE.Mesh).isMesh) return;
          const mats = Array.isArray((obj as THREE.Mesh).material)
            ? ((obj as THREE.Mesh).material as THREE.Material[])
            : [(obj as THREE.Mesh).material as THREE.Material];
          for (const m of mats) {
            if (!m) continue;
            if ((m.name || '').toLowerCase().includes('snow')) {
              const std = m as THREE.MeshStandardMaterial;
              std.emissive = new THREE.Color('#142640');
              std.emissiveIntensity = 0.04;
            }
          }
        });

        const variants = [
          sprucePack.getObjectByName('Distant_Spruce_A'),
          sprucePack.getObjectByName('Distant_Spruce_B'),
          sprucePack.getObjectByName('Distant_Spruce_C'),
        ].filter((v): v is THREE.Object3D => Boolean(v));
        if (variants.length === 0) return;

        const spruceGroup = new THREE.Group();
        spruceGroup.name = 'distant_spruces_sculpted';

        const moonShadowFrustum = createMoonShadowFrustum();
        const treeBounds = new THREE.Box3();
        const instDummy = new THREE.Object3D();
        const shadowBuckets: THREE.Matrix4[][] = variants.map(() => []);
        const noShadowBuckets: THREE.Matrix4[][] = variants.map(() => []);

        spruceLocations.forEach(([px, pz, sc], idx) => {
          const vIdx = (idx * 2 + (idx % 3)) % variants.length;
          const py = computeTerrainHeight(px, pz);
          // Slight natural organic variation in yaw, subtle lean & height/width ratio
          const yaw = idx * 1.47 + ((idx % 5) - 2) * 0.28;
          const leanX = (((idx * 7) % 5) - 2) * 0.012;
          const leanZ = (((idx * 11) % 5) - 2) * 0.012;
          const sW = sc * (0.94 + ((idx * 3) % 5) * 0.032);
          const sH = sc * (0.95 + ((idx * 5) % 4) * 0.045);

          // Seat 0.08m into snowy hillside so sloped ground never exposes trunk base
          instDummy.position.set(px, py - 0.08, pz);
          instDummy.rotation.set(leanX, yaw, leanZ);
          instDummy.scale.set(sW, sH, sW);
          instDummy.updateMatrix();

          // Generous bounding box to guarantee zero missing shadows inside moonLight frustum
          const rad = 3.8 * sW;
          treeBounds.min.set(px - rad, py - 0.5, pz - rad);
          treeBounds.max.set(px + rad, py + 10.0 * sH, pz + rad);
          if (moonShadowFrustum.intersectsBox(treeBounds)) {
            shadowBuckets[vIdx].push(instDummy.matrix.clone());
          } else {
            noShadowBuckets[vIdx].push(instDummy.matrix.clone());
          }
        });

        // Also upgrade & batch the 5 miniature cone spruces right beside neighboring porch steps!
        const miniWorldPos = new THREE.Vector3();
        neighborRoots.forEach((nRoot, nIdx) => {
          const oldMini = nRoot.getObjectByName('neighbor_mini_spruce_fallback');
          if (!oldMini) return;
          const vIdx = nIdx % variants.length;
          const proto = variants[vIdx];
          nRoot.updateMatrix();
          instDummy.position.copy(oldMini.position);
          instDummy.rotation.copy(proto.rotation);
          instDummy.rotation.y = nIdx * 1.6;
          instDummy.scale.setScalar(0.31);
          instDummy.updateMatrix();
          const worldMat = nRoot.matrix.clone().multiply(instDummy.matrix);

          miniWorldPos.copy(oldMini.position).applyMatrix4(nRoot.matrix);
          treeBounds.min.set(miniWorldPos.x - 1.5, miniWorldPos.y - 0.2, miniWorldPos.z - 1.5);
          treeBounds.max.set(miniWorldPos.x + 1.5, miniWorldPos.y + 3.6, miniWorldPos.z + 1.5);
          if (moonShadowFrustum.intersectsBox(treeBounds)) {
            shadowBuckets[vIdx].push(worldMat);
          } else {
            noShadowBuckets[vIdx].push(worldMat);
          }
          disposeVisualFallback(oldMini, protectedFallbackMats);
        });

        variants.forEach((proto, vIdx) => {
          appendInstancedPrototype(spruceGroup, proto, shadowBuckets[vIdx], true);
          appendInstancedPrototype(spruceGroup, proto, noShadowBuckets[vIdx], false);
        });

        group.add(spruceGroup);
        disposeVisualFallback(pineProceduralFallback, protectedFallbackMats);
      })
    );
  }

  // 7 Graceful Blender Winter Elms framing the neighborhood silhouette
  const treeCoords: Array<[number, number, number]> = [
    [-11.8, -6.8, 1.12],
    [-23.5, 6.2, 1.05],
    [13.4, -10.2, 1.18],
    [17.4, 7.6, 1.02],
    [-3.5, -15.2, 1.12],
    [7.8, -16.8, 1.22],
    [-14.2, 14.8, 1.08],
  ];
  treeCoords.forEach(([tx, tz, sc], idx) => {
    const wt = buildWinterTree(195610 + idx * 31, assetLoader);
    wt.position.set(tx, computeTerrainHeight(tx, tz), tz);
    wt.scale.setScalar(sc);
    wt.rotation.y = idx * 1.3;
    group.add(wt);
  });

  // =========================================================================
  // 9. VINTAGE 1950s WOODEN UTILITY POLES & SAGGING SNOW-DUSTED POWER LINES
  // =========================================================================
  const poleWoodMat = new THREE.MeshStandardMaterial({ color: '#3b2b20', roughness: 0.92 });
  const insulatorMat = new THREE.MeshStandardMaterial({ color: '#6ba0a8', roughness: 0.25, metalness: 0.15 });
  const wireMat = new THREE.MeshStandardMaterial({ color: '#27303d', roughness: 0.7 });
  // Place utility poles along the left-curving far outer (-right) edge of Elm Street (frames left avenue without ever crossing foreground aerial camera!)
  const poleTs = [0.38, 0.56, 0.75, 0.94];
  const wireAnchorsL: THREE.Vector3[] = [];
  const wireAnchorsR: THREE.Vector3[] = [];

  for (const ptT of poleTs) {
    const pt = roadCurve.getPointAt(ptT);
    const tan = roadCurve.getTangentAt(ptT);
    const right = new THREE.Vector3(-tan.z, 0, tan.x).normalize();
    const pPos = pt.clone().addScaledVector(right, -(roadHalfW + 1.45));
    const py = computeTerrainHeight(pPos.x, pPos.z);
    const poleGroup = new THREE.Group();
    poleGroup.position.set(pPos.x, py, pPos.z);
    poleGroup.rotation.y = Math.atan2(tan.x, tan.z);

    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.145, 7.8, 8), poleWoodMat);
    mast.position.y = 3.85;
    mast.castShadow = true;
    const crossArm = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.12, 0.12), poleWoodMat);
    crossArm.position.y = 7.25;
    const armSnow = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.05, 0.11), snowGroundMat);
    armSnow.position.y = 7.33;
    poleGroup.add(mast, crossArm, armSnow);

    for (const ix of [-0.66, 0.66]) {
      const ins = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.052, 0.11, 8), insulatorMat);
      ins.position.set(ix, 7.36, 0);
      poleGroup.add(ins);
    }
    group.add(poleGroup);

    poleGroup.updateMatrixWorld(true);
    wireAnchorsL.push(new THREE.Vector3(-0.66, 7.4, 0).applyMatrix4(poleGroup.matrixWorld));
    wireAnchorsR.push(new THREE.Vector3(0.66, 7.4, 0).applyMatrix4(poleGroup.matrixWorld));
  }

  for (const anchors of [wireAnchorsL, wireAnchorsR]) {
    for (let i = 0; i < anchors.length - 1; i++) {
      const a = anchors[i];
      const b = anchors[i + 1];
      const mid = a.clone().lerp(b, 0.5);
      mid.y -= 0.72; // Natural winter catenary sag!
      const wCurve = new THREE.CatmullRomCurve3([a, mid, b]);
      const wire = new THREE.Mesh(new THREE.TubeGeometry(wCurve, 14, 0.014, 4, false), wireMat);
      group.add(wire);
    }
  }

  // =========================================================================
  // 10. 4 BLENDER-SCULPTED 1956 COMMUNITY STREET PROPS (ALL INTERACTIVE!)
  // =========================================================================
  // 10a. Corner "ELM ST / PINE AVE" Street Sign (prominently framing left sidewalk corner!)
  const streetSignGroup = new THREE.Group();
  streetSignGroup.position.set(-7.6, 0.055, 8.95);
  streetSignGroup.rotation.y = 0.52;
  const signFallback = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 2.7, 8), wireMat);
  signFallback.position.y = 1.35;
  const streetSignHitMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.55, 0.55, 2.85, 8),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  streetSignHitMesh.position.y = 1.42;
  streetSignGroup.add(signFallback, streetSignHitMesh);
  group.add(streetSignGroup);
  if (assetLoader) void assetLoader.mountModelSlot('street_sign', streetSignGroup, signFallback);

  // 10b. Classic American Red Cast-Iron Fire Hydrant by driveway curb
  const hydrantGroup = new THREE.Group();
  hydrantGroup.position.set(4.85, 0.04, 11.15);
  hydrantGroup.rotation.y = 0.18;
  const hydrantFallback = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.18, 0.82, 10),
    new THREE.MeshStandardMaterial({ color: '#c41e22', roughness: 0.4 })
  );
  hydrantFallback.position.y = 0.41;
  const hydrantHitMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.36, 0.36, 0.95, 8),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hydrantHitMesh.position.y = 0.48;
  hydrantGroup.add(hydrantFallback, hydrantHitMesh);
  group.add(hydrantGroup);
  if (assetLoader) void assetLoader.mountModelSlot('fire_hydrant', hydrantGroup, hydrantFallback);

  // 10c. Snowy Wood-Slat Cast-Iron Park Bench along foreground sidewalk under warm lamp!
  const parkBenchGroup = new THREE.Group();
  parkBenchGroup.position.set(2.35, 0.045, 11.15);
  parkBenchGroup.rotation.y = -0.22;
  const benchFallback = new THREE.Mesh(
    new THREE.BoxGeometry(1.65, 0.82, 0.65),
    new THREE.MeshStandardMaterial({ color: '#5c361e', roughness: 0.7 })
  );
  benchFallback.position.y = 0.41;
  const parkBenchHitMesh = new THREE.Mesh(
    new THREE.BoxGeometry(1.9, 1.05, 0.9),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  parkBenchHitMesh.position.y = 0.52;
  parkBenchGroup.add(benchFallback, parkBenchHitMesh);
  group.add(parkBenchGroup);
  if (assetLoader) void assetLoader.mountModelSlot('park_bench', parkBenchGroup, benchFallback);

  // 10d. Cozy Side-Yard Snowy Firewood Shed & Chopping Stump (Click to stoke fireplace & blow smoke rings!)
  const woodShedGroup = new THREE.Group();
  woodShedGroup.position.set(8.85, 0, -2.15);
  woodShedGroup.rotation.y = -0.35;
  const shedFallback = new THREE.Mesh(
    new THREE.BoxGeometry(2.1, 1.65, 1.0),
    new THREE.MeshStandardMaterial({ color: '#4d301d', roughness: 0.85 })
  );
  shedFallback.position.y = 0.82;
  const woodShedHitMesh = new THREE.Mesh(
    new THREE.BoxGeometry(2.9, 2.0, 1.5),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  woodShedHitMesh.position.set(0.15, 0.98, 0);
  woodShedGroup.add(shedFallback, woodShedHitMesh);
  group.add(woodShedGroup);
  if (assetLoader) void assetLoader.mountModelSlot('wood_shed', woodShedGroup, shedFallback);

  // Shared snow-dust puff sprite triggered when clicking street sign, bench, or fire hydrant!
  const dustMat = new THREE.SpriteMaterial({
    map: textures.getSmokePuffTexture(),
    color: '#eef6ff',
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const dustSprite = new THREE.Sprite(dustMat);
  dustSprite.scale.set(1.3, 1.1, 1);
  group.add(dustSprite);

  // =========================================================================
  // 11. DISTANT 1950s AMERICAN DOWNTOWN CITY SKYLINE (Fog-Softened & Receded)
  // =========================================================================
  const skylineGroup = new THREE.Group();
  skylineGroup.name = 'distant_city_skyline';

  // Three depth-layered misty blue-grey building materials (explicit fog: true, zero harsh black silhouettes)
  const towerBaseColors = ['#13223a', '#162844', '#1b2f4d'];
  const towerEmissiveColors = ['#0f1c32', '#13233c', '#182b47'];
  const towerMats = towerBaseColors.map(
    (hex, idx) =>
      new THREE.MeshStandardMaterial({
        color: hex,
        emissive: towerEmissiveColors[idx],
        emissiveIntensity: 0.34,
        roughness: 0.94,
        metalness: 0.0,
        envMapIntensity: 0.2,
        fog: true,
      })
  );

  // Receded well behind the snowy pine belt (z = -72..-84) with restrained, non-looming heights
  // Tuple: [bx, bz, bw, bh, bd, depthTier(0=mid-far, 1=far, 2=deep-far)]
  const towerSpecs: Array<[number, number, number, number, number, number]> = [
    [-46, -74, 4.6, 13.0, 4.4, 0],
    [-39, -79, 5.2, 16.8, 4.8, 1],
    [-32, -83, 4.6, 18.4, 4.4, 2],
    [-25, -77, 4.5, 13.8, 4.2, 1],
    [-18, -81, 4.2, 11.4, 4.0, 2],
    [22, -80, 4.4, 12.2, 4.2, 2],
    [29, -76, 4.8, 15.2, 4.6, 1],
    [36, -82, 5.4, 18.0, 5.0, 2],
    [43, -75, 4.5, 13.2, 4.4, 0],
  ];

  // Deterministic pseudo-random helper for organic window occupancy & brightness scatter
  const cityRand = (seed: number): number => {
    const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
    return s - Math.floor(s);
  };

  interface CityWinSample {
    pos: THREE.Vector3;
    scaleX: number;
    scaleY: number;
    color: THREE.Color;
  }
  const cityWinSamples: CityWinSample[] = [];

  // Desaturated 1956 distant window palette (muted warm tungsten, cream, pale amber, occasional soft cool interior)
  const mutedWinPalette = [
    new THREE.Color('#c8a372'),
    new THREE.Color('#bfa684'),
    new THREE.Color('#b68658'),
    new THREE.Color('#c9bc9e'),
    new THREE.Color('#8ea4bf'),
  ];
  const nightMistTint = new THREE.Color('#162844');

  for (let ti = 0; ti < towerSpecs.length; ti++) {
    const [bx, bz, bw, bh, bd, tier] = towerSpecs[ti];
    const tMat = towerMats[tier];

    const bMesh = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), tMat);
    bMesh.position.set(bx, bh / 2 - 1.4, bz);
    skylineGroup.add(bMesh);

    // Classic 1950s Art Deco stepped setback crown
    const crownH = bh * 0.14;
    const crown = new THREE.Mesh(new THREE.BoxGeometry(bw * 0.62, crownH, bd * 0.62), tMat);
    crown.position.set(bx, bh + crownH * 0.5 - 1.4, bz);
    skylineGroup.add(crown);

    if (bh > 15.5) {
      const spireH = bh * 0.09;
      const spire = new THREE.Mesh(new THREE.BoxGeometry(bw * 0.34, spireH, bd * 0.34), tMat);
      spire.position.set(bx, bh + crownH + spireH * 0.5 - 1.4, bz);
      skylineGroup.add(spire);
    }

    // Break up rigid grids: organic dark floors, sparse lit clusters, varied widths & height/distance mist attenuation
    const cols = Math.max(4, Math.floor(bw / 0.68));
    const rowsC = Math.floor(bh / 1.08);
    const distFogMix = 0.24 + tier * 0.11;

    for (let r = 2; r < rowsC - 1; r++) {
      const rowSeed = ti * 97.3 + r * 23.1;
      const floorRoll = cityRand(rowSeed);
      // ~42% of floors are completely unlit (realistic late-evening office/apartment vacancy)
      if (floorRoll < 0.42) continue;

      // Remaining floors have low-to-moderate occupancy (20%~38% lit) with natural horizontal clustering
      const floorOccupancy = 0.18 + cityRand(rowSeed + 5.7) * 0.22;
      const heightFrac = (r - 1) / Math.max(1, rowsC - 2);
      // Lower floors near pine tree horizon dissolve more heavily into blue winter mist
      const heightMistMix = THREE.MathUtils.lerp(0.56, 0.22, THREE.MathUtils.smoothstep(heightFrac, 0.0, 0.85));
      const totalMistMix = Math.min(0.76, heightMistMix + distFogMix * 0.42);

      for (let c = 0; c < cols; c++) {
        const cellSeed = rowSeed * 13.7 + c * 41.9;
        // Slight neighbor clustering so occasional 2-pane office bays stay lit together
        const clusterBias = Math.sin(c * 1.35 + rowSeed) * 0.08;
        if (cityRand(cellSeed) > floorOccupancy + clusterBias) continue;

        const jitterX = (cityRand(cellSeed + 2.3) - 0.5) * 0.12;
        const wx = bx - bw * 0.38 + (c / Math.max(1, cols - 1)) * bw * 0.76 + jitterX;
        const wy = r * 1.04 - 0.6;
        const wz = bz + bd * 0.515;

        // Wide randomness in luminance (mostly dim distant embers, few gently brighter warm accents)
        const lumRoll = cityRand(cellSeed + 9.1);
        const brightness = 0.26 + Math.pow(lumRoll, 1.65) * 0.58;
        const paletteIdx = Math.floor(cityRand(cellSeed + 14.4) * mutedWinPalette.length);
        const winCol = mutedWinPalette[paletteIdx].clone().multiplyScalar(brightness);
        // Blend into cool blue night mist by elevation & building depth
        winCol.lerp(nightMistTint, totalMistMix);

        cityWinSamples.push({
          pos: new THREE.Vector3(wx, wy, wz),
          scaleX: 0.72 + cityRand(cellSeed + 19.8) * 0.68,
          scaleY: 0.68 + cityRand(cellSeed + 27.2) * 0.38,
          color: winCol,
        });
      }
    }
  }

  const cityWinMat = new THREE.MeshBasicMaterial({
    color: '#ffffff',
    map: textures.getDistantCityWindowTexture(),
    transparent: true,
    opacity: 0.86,
    depthWrite: false,
    fog: true,
  });
  const cityWinInst = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.28, 0.34), cityWinMat, cityWinSamples.length);
  cityWinSamples.forEach((sample, i) => {
    dummy.position.copy(sample.pos);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(sample.scaleX, sample.scaleY, 1);
    dummy.updateMatrix();
    cityWinInst.setMatrixAt(i, dummy.matrix);
    cityWinInst.setColorAt(i, sample.color);
  });
  cityWinInst.instanceMatrix.needsUpdate = true;
  if (cityWinInst.instanceColor) cityWinInst.instanceColor.needsUpdate = true;
  skylineGroup.add(cityWinInst);

  // Subtle horizon city light-dome tucked BEHIND the receded towers (never washes in front of them!)
  const cityGlowMats: THREE.SpriteMaterial[] = [];
  for (const [gx, gy, gz, sx, sy] of [
    [-33, 8.5, -86, 42, 20],
    [33, 8.5, -86, 40, 19],
  ]) {
    const cgMat = new THREE.SpriteMaterial({
      map: glowSprite,
      color: '#7c7678',
      transparent: true,
      opacity: 0.13,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: true,
    });
    cityGlowMats.push(cgMat);
    const cityGlow = new THREE.Sprite(cgMat);
    cityGlow.position.set(gx, gy, gz);
    cityGlow.scale.set(sx, sy, 1);
    skylineGroup.add(cityGlow);
  }
  group.add(skylineGroup);

  // =========================================================================
  // 12. CUSTOM GLSL TWILIGHT STARRY SKY DOME (Deepened crisp contrast!)
  // =========================================================================
  const skyUniforms = {
    uZenith: { value: new THREE.Color('#030a1a') },
    uMidSky: { value: new THREE.Color('#0b1b38') },
    uHorizon: { value: new THREE.Color('#1b3154') },
    uStarStrength: { value: 0.92 },
    uTime: { value: 0 },
  };

  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: skyUniforms,
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uZenith;
      uniform vec3 uMidSky;
      uniform vec3 uHorizon;
      uniform float uStarStrength;
      uniform float uTime;
      varying vec3 vWorldDir;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      void main() {
        vec3 d = normalize(vWorldDir);
        float h = clamp(d.y, 0.0, 1.0);
        vec3 col = mix(uHorizon, uMidSky, smoothstep(0.0, 0.34, h));
        col = mix(col, uZenith, smoothstep(0.28, 0.88, h));

        float cloud = sin(d.x * 7.0 + uTime * 0.03) * cos(d.z * 6.0 - uTime * 0.02) * 0.5 + 0.5;
        col += vec3(0.035, 0.055, 0.095) * cloud * smoothstep(0.05, 0.45, h) * smoothstep(0.85, 0.25, h);

        if (h > 0.12) {
          vec2 stUv = vec2(atan(d.z, d.x) * 48.0, asin(d.y) * 48.0);
          vec2 id = floor(stUv);
          vec2 gv = fract(stUv) - 0.5;
          float rnd = hash21(id);
          if (rnd > 0.945) {
            vec2 jitter = (vec2(fract(rnd * 31.7), fract(rnd * 73.1)) - 0.5) * 0.55;
            float dist = length(gv - jitter);
            float dotStar = smoothstep(0.16, 0.015, dist);
            float twinkle = 0.58 + 0.42 * sin(uTime * (2.0 + fract(rnd * 53.0) * 3.5) + rnd * 100.0);
            float starMask = smoothstep(0.12, 0.36, h);
            col += vec3(0.96, 0.94, 0.88) * dotStar * twinkle * starMask * uStarStrength;
          }
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(118, 32, 20), skyMat);
  skyDome.name = 'night_sky_dome';
  skyDome.userData.ignoreAO = true;
  group.add(skyDome);

  // Interactive community Easter egg state
  let streetGlowBright = false;
  let streetGlowLevel = 0;
  let shakeProp: 'sign' | 'bench' | 'hydrant' | null = null;
  let shakeTimer = 0;
  let woodShedPulse = 0;
  const dustOrigin = new THREE.Vector3();

  return {
    group,
    skyDome,
    skyUniforms,
    neighborHitMeshes,
    woodShedHitMesh,
    streetSignHitMesh,
    parkBenchHitMesh,
    hydrantHitMesh,
    triggerNeighborhoodGlow() {
      streetGlowBright = !streetGlowBright;
      return streetGlowBright;
    },
    triggerWoodShedBoost() {
      woodShedPulse = 1.0;
    },
    triggerPropDustShake(propId) {
      shakeProp = propId;
      shakeTimer = 1.0;
      if (propId === 'sign') dustOrigin.set(-7.25, 2.35, 9.75);
      else if (propId === 'bench') dustOrigin.set(2.35, 0.72, 11.15);
      else dustOrigin.set(4.85, 0.85, 11.15);
    },
    setSkylineAtmosphere(
      fogColor: THREE.Color,
      horizonColor: THREE.Color,
      mood: 'blueHour' | 'midnight' | 'goldenDusk'
    ) {
      // Blend tower misty blue-grey bodies into current mood fog/horizon so skyline never pops as cardboard
      const depthMix = [0.22, 0.36, 0.50];
      const baseHex =
        mood === 'midnight'
          ? ['#0d182b', '#101f36', '#142640']
          : mood === 'goldenDusk'
            ? ['#1c243b', '#232c44', '#2c344d']
            : towerBaseColors;
      towerMats.forEach((mat, idx) => {
        mat.color.set(baseHex[idx]).lerp(fogColor, depthMix[idx]);
        mat.emissive.copy(mat.color).lerp(horizonColor, 0.25);
        mat.emissiveIntensity = mood === 'midnight' ? 0.26 : mood === 'goldenDusk' ? 0.42 : 0.34;
      });
      cityWinMat.opacity = mood === 'midnight' ? 0.78 : mood === 'goldenDusk' ? 0.72 : 0.86;
      const glowHex = mood === 'goldenDusk' ? '#9e7d6c' : mood === 'midnight' ? '#5e6b82' : '#7c7678';
      const glowOpacity = mood === 'goldenDusk' ? 0.16 : mood === 'midnight' ? 0.09 : 0.13;
      for (const gm of cityGlowMats) {
        gm.color.set(glowHex);
        gm.opacity = glowOpacity;
      }
    },
    getGroundHeightAt(x: number, z: number) {
      return Math.max(0, computeTerrainHeight(x, z));
    },
    update(dt: number, elapsed: number) {
      skyUniforms.uTime.value = elapsed;

      // Smooth "Light Up Elm Street" neighborhood resonance
      const targetGlow = streetGlowBright ? 1.0 : 0.0;
      streetGlowLevel = THREE.MathUtils.lerp(streetGlowLevel, targetGlow, Math.min(1, dt * 3.5));
      const festiveWave = 1.0 + streetGlowLevel * (0.9 + Math.sin(elapsed * 4.2) * 0.25);
      for (const wm of neighborWinGlowMats) {
        wm.emissiveIntensity = 0.88 * festiveWave;
      }
      neighborPorchHalos.forEach((h, i) => {
        const s = (1.25 + streetGlowLevel * 0.65) * (1 + Math.sin(elapsed * 2.5 + i) * 0.06);
        h.scale.set(s, s, 1);
        (h.material as THREE.SpriteMaterial).opacity = 0.30 + streetGlowLevel * 0.22;
      });
      neighborStringMats.forEach((sm, i) => {
        const hueWarm = 0.1 + Math.sin(elapsed * 3.5 + i) * 0.02;
        sm.color.setHSL(hueWarm, streetGlowBright ? 0.95 : 0.72, streetGlowBright ? 0.78 : 0.68);
      });

      // Playful wood shed bounce when stoking fireplace
      if (woodShedPulse > 0) {
        woodShedPulse = Math.max(0, woodShedPulse - dt * 2.2);
        woodShedGroup.scale.setScalar(1 + Math.sin(woodShedPulse * Math.PI) * 0.045);
      } else {
        woodShedGroup.scale.setScalar(1);
      }

      // Snow-dust shake animation for corner sign, bench & fire hydrant
      if (shakeTimer > 0 && shakeProp) {
        shakeTimer = Math.max(0, shakeTimer - dt * 1.4);
        const p = 1 - shakeTimer;
        const wiggle = Math.sin(p * Math.PI * 6) * shakeTimer * 0.07;
        streetSignGroup.rotation.z = shakeProp === 'sign' ? wiggle : 0;
        parkBenchGroup.rotation.z = shakeProp === 'bench' ? wiggle * 0.5 : 0;
        hydrantGroup.rotation.z = shakeProp === 'hydrant' ? wiggle * 0.9 : 0;

        dustSprite.position.set(
          dustOrigin.x,
          dustOrigin.y + (shakeProp === 'hydrant' ? p * 0.95 : -p * 0.35 + 0.15),
          dustOrigin.z
        );
        const sc = 0.9 + p * 1.1;
        dustSprite.scale.set(sc, sc * 0.85, 1);
        dustMat.opacity = Math.sin(Math.min(1, p * 1.6) * Math.PI) * 0.58;
      } else {
        streetSignGroup.rotation.z = 0;
        parkBenchGroup.rotation.z = 0;
        hydrantGroup.rotation.z = 0;
        dustMat.opacity = 0;
      }
    },
  };
}
