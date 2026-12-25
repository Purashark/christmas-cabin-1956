import * as THREE from 'three';
import type { C9LightMode } from '../../types';
import type { ProceduralTextureLibrary } from '../../materials/ProceduralTextures';
import { findNamedNode, type AssetLoader } from '../../core/AssetLoader';
import { createPineFrondClusterGeometry, createSculptedSnowSlab } from '../geometry/HighDetailBuilders';

export interface HeroHouseHandles {
  group: THREE.Group;
  doorHitMesh: THREE.Object3D;
  knockerHitMesh: THREE.Object3D;
  c9HitMesh: THREE.Object3D;
  chimneyHitMesh: THREE.Object3D;
  chimneyTopWorld: THREE.Vector3;
  doorEntryTarget: THREE.Vector3;
  setDoorOpenProgress: (t: number) => void;
  triggerKnockerTap: () => void;
  setC9Mode: (mode: C9LightMode) => void;
  cycleC9Mode: () => C9LightMode;
  getC9Mode: () => C9LightMode;
  setInteriorGlowBoost: (boost: number) => void;
  setAtmosphereMood: (mood: 'blueHour' | 'midnight' | 'goldenDusk') => void;
  update: (dt: number, elapsed: number) => void;
}

const C9_COLORS = [
  new THREE.Color('#ff3d36'), // vintage ruby red
  new THREE.Color('#ffbe42'), // warm tungsten amber
  new THREE.Color('#28b857'), // classic emerald
  new THREE.Color('#3b9eff'), // sapphire blue
  new THREE.Color('#fff0c4'), // warm frosted white
];

function createGableTriangleGeometry(width: number, height: number, depth: number): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-width / 2, 0);
  shape.lineTo(width / 2, 0);
  shape.lineTo(0, height);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
  geo.translate(0, 0, -depth / 2);
  return geo;
}

function addVelvetBow(parent: THREE.Group, pos: THREE.Vector3, scale = 1, rotY = 0): void {
  const bow = new THREE.Group();
  bow.position.copy(pos);
  bow.rotation.y = rotY;
  bow.scale.setScalar(scale);

  const velvetMat = new THREE.MeshStandardMaterial({
    color: '#9b151e',
    roughness: 0.72,
    metalness: 0.04,
  });

  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), velvetMat);
  bow.add(knot);

  for (const s of [-1, 1]) {
    const loop = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.036, 7, 14), velvetMat);
    loop.position.set(s * 0.1, 0.02, 0);
    loop.scale.set(1.2, 0.82, 0.55);
    loop.rotation.z = s * 0.25;
    bow.add(loop);

    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.24, 0.018), velvetMat);
    tail.position.set(s * 0.065, -0.14, 0.01);
    tail.rotation.z = s * 0.28;
    bow.add(tail);
  }
  parent.add(bow);
}

function addWindowFrame(
  parent: THREE.Group,
  pos: THREE.Vector3,
  width: number,
  height: number,
  rotY: number,
  trimMat: THREE.Material,
  glassMat: THREE.Material,
  cols = 2,
  rows = 3
): void {
  const wg = new THREE.Group();
  wg.position.copy(pos);
  wg.rotation.y = rotY;

  // Backing glowing pane
  const pane = new THREE.Mesh(new THREE.PlaneGeometry(width - 0.12, height - 0.12), glassMat);
  pane.position.z = 0.02;
  wg.add(pane);

  // Outer casing
  const frameT = 0.09;
  const frameD = 0.12;
  const top = new THREE.Mesh(new THREE.BoxGeometry(width + 0.08, frameT, frameD), trimMat);
  top.position.set(0, height / 2, 0.03);
  const bot = new THREE.Mesh(new THREE.BoxGeometry(width + 0.14, frameT * 1.15, frameD * 1.35), trimMat);
  bot.position.set(0, -height / 2, 0.05);
  const left = new THREE.Mesh(new THREE.BoxGeometry(frameT, height, frameD), trimMat);
  left.position.set(-width / 2, 0, 0.03);
  const right = new THREE.Mesh(new THREE.BoxGeometry(frameT, height, frameD), trimMat);
  right.position.set(width / 2, 0, 0.03);
  wg.add(top, bot, left, right);

  // Mullions
  for (let c = 1; c < cols; c++) {
    const x = -width / 2 + (c / cols) * width;
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.035, height - 0.1, 0.055), trimMat);
    m.position.set(x, 0, 0.045);
    wg.add(m);
  }
  for (let r = 1; r < rows; r++) {
    const y = -height / 2 + (r / rows) * height;
    const m = new THREE.Mesh(new THREE.BoxGeometry(width - 0.1, 0.035, 0.055), trimMat);
    m.position.set(0, y, 0.045);
    wg.add(m);
  }

  // Snow sill dusting (organic beveled roll)
  const snowSill = new THREE.Mesh(
    createSculptedSnowSlab(width + 0.14, 0.14, 0.065, 8, 4, pos.x + pos.y),
    new THREE.MeshStandardMaterial({ color: '#e8f1fb', roughness: 0.78 })
  );
  snowSill.position.set(0, -height / 2 + 0.06, 0.09);
  wg.add(snowSill);

  // Classic 1950s louvered pine-green decorative shutters flanking major windows
  if (width >= 0.8 && width <= 1.2) {
    const shutterMat = new THREE.MeshStandardMaterial({ color: '#1b3f2b', roughness: 0.72 });
    const shW = Math.min(0.32, width * 0.34);
    for (const side of [-1, 1]) {
      const shutter = new THREE.Mesh(new THREE.BoxGeometry(shW, height + 0.02, 0.042), shutterMat);
      shutter.position.set(side * (width / 2 + shW / 2 + 0.055), 0, 0.035);
      shutter.castShadow = true;
      wg.add(shutter);
    }
  }

  parent.add(wg);
}

export function buildHeroHouse(
  textures: ProceduralTextureLibrary,
  assetLoader?: AssetLoader
): HeroHouseHandles {
  const group = new THREE.Group();
  group.name = 'hero_house_1956';

  const brickPBR = textures.getBrickPBR(3.2, 2.2);
  const clapboardPBR = textures.getClapboardPBR('#efe0be', 1.8, 1.8);
  const stonePBR = textures.getFieldstonePBR(1.5, 4.2);
  const snowPBR = textures.getSnowPBR(3.0, 2.2);
  const glowSprite = textures.getSoftGlowSprite();

  const brickMat = new THREE.MeshStandardMaterial({
    map: brickPBR.map,
    bumpMap: brickPBR.bumpMap,
    bumpScale: 0.045,
    roughnessMap: brickPBR.roughnessMap,
    roughness: 0.9,
  });

  const clapboardMat = new THREE.MeshStandardMaterial({
    map: clapboardPBR.map,
    bumpMap: clapboardPBR.bumpMap,
    bumpScale: 0.035,
    roughnessMap: clapboardPBR.roughnessMap,
    roughness: 0.62,
  });

  const creamTrimMat = new THREE.MeshStandardMaterial({
    color: '#efe1c2',
    roughness: 0.52,
    metalness: 0.04,
  });

  const darkTrimMat = new THREE.MeshStandardMaterial({
    color: '#3f2e24',
    roughness: 0.6,
  });

  const stoneMat = new THREE.MeshStandardMaterial({
    map: stonePBR.map,
    bumpMap: stonePBR.bumpMap,
    bumpScale: 0.08,
    roughnessMap: stonePBR.roughnessMap,
    roughness: 0.92,
  });

  const snowMat = new THREE.MeshStandardMaterial({
    color: '#e8f0fc',
    bumpMap: snowPBR.bumpMap,
    bumpScale: 0.032,
    roughness: 0.74,
    metalness: 0.02,
    emissive: new THREE.Color('#162a48'),
    emissiveIntensity: 0.04,
    envMapIntensity: 0.55,
  });

  // Upgrade core architectural materials with real CC0 1K PBR textures (keep roof snow pristine white!)
  if (assetLoader) {
    void assetLoader.upgradeMaterialWithPBR(brickMat, 'brick', {
      repeatX: 2.6,
      repeatY: 1.65,
      normalScale: 1.05,
      roughness: 0.9,
      colorTint: '#fff4ec',
      envMapIntensity: 0.72,
    });
    void assetLoader.upgradeMaterialWithPBR(stoneMat, 'stone', {
      repeatX: 1.4,
      repeatY: 3.2,
      normalScale: 1.2,
      roughness: 0.92,
      colorTint: '#e7e1da',
      envMapIntensity: 0.66,
    });
  }

  const warmWindowMat = new THREE.MeshStandardMaterial({
    color: '#ffc670',
    emissive: '#ff9d36',
    emissiveIntensity: 0.96,
    roughness: 0.22,
    metalness: 0.1,
  });

  const softWarmWindowMat = new THREE.MeshStandardMaterial({
    color: '#ffd088',
    emissive: '#f59230',
    emissiveIntensity: 0.84,
    roughness: 0.26,
  });

  const darkRoofUnderMat = new THREE.MeshStandardMaterial({
    color: '#322b28',
    roughness: 0.88,
  });

  // 1. Stone foundation & main brick block
  const foundation = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.5, 7.8), stoneMat);
  foundation.position.set(0, 0.25, -0.4);
  foundation.receiveShadow = true;
  foundation.castShadow = true;
  group.add(foundation);

  const mainWalls = new THREE.Mesh(new THREE.BoxGeometry(9.3, 4.55, 7.45), brickMat);
  mainWalls.position.set(0, 2.775, -0.4);
  mainWalls.castShadow = true;
  mainWalls.receiveShadow = true;
  group.add(mainWalls);

  // Side gable triangles (brick lower + clapboard accent trim on right/left)
  const sideGableGeo = createGableTriangleGeometry(7.45, 3.45, 0.3);
  const rightGable = new THREE.Mesh(sideGableGeo, brickMat);
  rightGable.rotation.y = Math.PI / 2;
  rightGable.position.set(4.5, 5.05, -0.4);
  rightGable.castShadow = true;
  group.add(rightGable);

  const leftGableEnd = new THREE.Mesh(sideGableGeo, brickMat);
  leftGableEnd.rotation.y = Math.PI / 2;
  leftGableEnd.position.set(-4.5, 5.05, -0.4);
  leftGableEnd.castShadow = true;
  group.add(leftGableEnd);

  // Main pitched roof (front & back slopes + thick snow pillows)
  const roofSlopeLen = Math.hypot(3.95, 3.55);
  const roofAngle = Math.atan2(3.55, 3.95);
  for (const side of [-1, 1]) {
    const slopeGroup = new THREE.Group();
    slopeGroup.position.set(0, 6.72, -0.4 + side * 2.02);
    slopeGroup.rotation.x = side * roofAngle;

    const baseRoof = new THREE.Mesh(new THREE.BoxGeometry(10.05, 0.2, roofSlopeLen + 0.65), darkRoofUnderMat);
    baseRoof.castShadow = true;
    baseRoof.receiveShadow = true;
    slopeGroup.add(baseRoof);

    // Sculpted thick drifted winter snow blanket on main roof slopes!
    const snowRoof = new THREE.Mesh(
      createSculptedSnowSlab(10.18, roofSlopeLen + 0.64, 0.3, 28, 16, side * 2.4),
      snowMat
    );
    snowRoof.position.y = 0.21;
    snowRoof.receiveShadow = true;
    snowRoof.castShadow = true;
    slopeGroup.add(snowRoof);

    // Soft pillowed snow eave overhang roll
    const eaveSnow = new THREE.Mesh(new THREE.CapsuleGeometry(0.14, 9.85, 6, 12), snowMat);
    eaveSnow.rotation.z = Math.PI / 2;
    eaveSnow.position.set(0, 0.2, side * (roofSlopeLen * 0.5 + 0.24));
    slopeGroup.add(eaveSnow);

    group.add(slopeGroup);
  }

  // Architectural Corner Quoins (alternating sculpted stone corner blocks on brick facades, 1 InstancedMesh!)
  const quoinPositions: Array<[number, number, number, number]> = [];
  const cornerCoords: Array<[number, number]> = [
    [-4.66, 3.8],
    [-0.8, 3.8],
    [4.66, 3.33],
    [4.66, -4.12],
    [-4.66, -4.12],
  ];
  for (const [cx, cz] of cornerCoords) {
    for (let q = 0; q < 11; q++) {
      quoinPositions.push([cx, 0.72 + q * 0.39, cz, q % 2 === 0 ? 1.15 : 0.82]);
    }
  }
  const quoinInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.28, 0.3, 0.28), stoneMat, quoinPositions.length);
  const archDummy = new THREE.Object3D();
  quoinPositions.forEach(([qx, qy, qz, sx], idx) => {
    archDummy.position.set(qx, qy, qz);
    archDummy.rotation.set(0, 0, 0);
    archDummy.scale.set(sx, 1, sx > 1 ? 0.85 : 1.12);
    archDummy.updateMatrix();
    quoinInst.setMatrixAt(idx, archDummy.matrix);
  });
  quoinInst.instanceMatrix.needsUpdate = true;
  quoinInst.castShadow = true;
  quoinInst.receiveShadow = true;
  group.add(quoinInst);

  // Snow ridge cap along top peak
  const ridgeSnow = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 9.8, 8, 14), snowMat);
  ridgeSnow.rotation.z = Math.PI / 2;
  ridgeSnow.position.set(0, 8.68, -0.4);
  group.add(ridgeSnow);

  // 2. Projecting Left Front Gable Wing (iconic feature of reference!)
  const leftWingBrick = new THREE.Mesh(new THREE.BoxGeometry(3.85, 4.95, 2.3), brickMat);
  leftWingBrick.position.set(-2.72, 2.97, 2.65);
  leftWingBrick.castShadow = true;
  leftWingBrick.receiveShadow = true;
  group.add(leftWingBrick);

  const leftWingGable = new THREE.Mesh(createGableTriangleGeometry(3.86, 2.7, 2.35), clapboardMat);
  leftWingGable.position.set(-2.72, 5.42, 2.65);
  leftWingGable.castShadow = true;
  group.add(leftWingGable);

  // Clapboard trim rake boards & small louvered attic vent on left gable
  for (const s of [-1, 1]) {
    const rake = new THREE.Mesh(new THREE.BoxGeometry(0.14, 3.38, 0.22), creamTrimMat);
    rake.position.set(-2.72 + s * 1.04, 6.76, 3.86);
    rake.rotation.z = s * 0.62;
    group.add(rake);

    const wingRoofSnow = new THREE.Mesh(new THREE.BoxGeometry(0.26, 3.55, 3.15), snowMat);
    wingRoofSnow.position.set(-2.72 + s * 1.07, 6.9, 2.68);
    wingRoofSnow.rotation.z = s * 0.62;
    wingRoofSnow.castShadow = true;
    wingRoofSnow.receiveShadow = true;
    group.add(wingRoofSnow);
  }

  const atticVent = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.62, 0.1), darkTrimMat);
  atticVent.position.set(-2.72, 6.85, 3.84);
  group.add(atticVent);

  // Twin 2nd-floor windows on left front gable (positioned cleanly above porch pediment!)
  addWindowFrame(group, new THREE.Vector3(-3.18, 5.15, 3.82), 0.76, 1.16, 0, creamTrimMat, warmWindowMat, 2, 3);
  addWindowFrame(group, new THREE.Vector3(-2.26, 5.15, 3.82), 0.76, 1.16, 0, creamTrimMat, warmWindowMat, 2, 3);

  // 3. Two Symmetrical Front Dormers (perched proudly on top of main snow roof slope!)
  for (const dx of [0.55, 2.95]) {
    const dormer = new THREE.Group();
    dormer.position.set(dx, 6.26, 2.15);

    const dBox = new THREE.Mesh(new THREE.BoxGeometry(1.48, 1.46, 2.15), clapboardMat);
    dBox.castShadow = true;
    dBox.receiveShadow = true;
    dormer.add(dBox);

    const dTri = new THREE.Mesh(createGableTriangleGeometry(1.54, 0.88, 2.18), clapboardMat);
    dTri.position.set(0, 0.73, 0);
    dormer.add(dTri);

    for (const s of [-1, 1]) {
      const dSlope = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.32, 2.45), snowMat);
      dSlope.position.set(s * 0.44, 1.25, 0.05);
      dSlope.rotation.z = s * 0.72;
      dormer.add(dSlope);
    }

    addWindowFrame(dormer, new THREE.Vector3(0, 0.08, 1.09), 0.86, 1.12, 0, creamTrimMat, warmWindowMat, 2, 3);
    group.add(dormer);
  }

  // 4. Right-Rear Glowing Sunroom Conservatory Wing (with flush stone foundation eliminating dark seam patch!)
  const sunroomFound = new THREE.Mesh(new THREE.BoxGeometry(2.46, 0.52, 3.56), stoneMat);
  sunroomFound.position.set(5.45, 0.25, -2.25);
  sunroomFound.castShadow = true;
  sunroomFound.receiveShadow = true;
  group.add(sunroomFound);

  // Soft drifted snow skirt hugging right brick wall & sunroom seam (completely eliminates ground shadow gap!)
  const rightWallDrift = new THREE.Mesh(createSculptedSnowSlab(1.2, 5.2, 0.24, 8, 16, 9.4), snowMat);
  rightWallDrift.position.set(5.1, 0.1, 1.35);
  rightWallDrift.receiveShadow = true;
  group.add(rightWallDrift);

  const sunroom = new THREE.Mesh(new THREE.BoxGeometry(2.3, 2.9, 3.4), clapboardMat);
  sunroom.position.set(5.45, 1.9, -2.25);
  sunroom.castShadow = true;
  sunroom.receiveShadow = true;
  group.add(sunroom);

  const sunRoof = new THREE.Mesh(createSculptedSnowSlab(2.72, 3.76, 0.26, 12, 14, 6.2), snowMat);
  sunRoof.position.set(5.52, 3.46, -2.25);
  sunRoof.rotation.z = -0.18;
  sunRoof.castShadow = true;
  sunRoof.receiveShadow = true;
  group.add(sunRoof);

  addWindowFrame(group, new THREE.Vector3(5.45, 2.05, -0.52), 1.55, 1.65, 0, creamTrimMat, softWarmWindowMat, 3, 2);
  addWindowFrame(group, new THREE.Vector3(6.62, 2.05, -2.25), 2.55, 1.65, Math.PI / 2, creamTrimMat, softWarmWindowMat, 4, 2);

  // Right side brick wall upper + lower warm windows
  addWindowFrame(group, new THREE.Vector3(4.68, 5.55, 0.95), 0.84, 1.28, Math.PI / 2, creamTrimMat, warmWindowMat, 2, 3);
  addWindowFrame(group, new THREE.Vector3(4.68, 2.15, 2.05), 0.86, 1.48, Math.PI / 2, creamTrimMat, warmWindowMat, 2, 3);

  // 1950s Holly & Pinecone Window Flower Boxes under key 1st-floor front & side windows!
  const addWindowFlowerBox = (pos: THREE.Vector3, width: number, rotY: number) => {
    const wb = new THREE.Group();
    wb.position.copy(pos);
    wb.rotation.y = rotY;
    const boxMesh = new THREE.Mesh(new THREE.BoxGeometry(width, 0.22, 0.24), darkTrimMat);
    boxMesh.castShadow = true;
    boxMesh.receiveShadow = true;
    const lipMesh = new THREE.Mesh(new THREE.BoxGeometry(width + 0.06, 0.045, 0.28), creamTrimMat);
    lipMesh.position.y = 0.11;
    wb.add(boxMesh, lipMesh);
    // Decorative corbel brackets beneath window box
    for (const bx of [-width * 0.36, width * 0.36]) {
      const corbel = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.18, 0.16), creamTrimMat);
      corbel.position.set(bx, -0.18, -0.02);
      wb.add(corbel);
    }
    // Lush evergreen sprigs, crimson holly berries, tiny pinecones & snow tuft inside box
    const pineMatBox = new THREE.MeshStandardMaterial({ color: '#174828', roughness: 0.84 });
    const berryMatBox = new THREE.MeshStandardMaterial({ color: '#c41c24', roughness: 0.3 });
    const coneMatBox = new THREE.MeshStandardMaterial({ color: '#5c361e', roughness: 0.86 });
    const sprigs = Math.max(4, Math.round(width * 5.2));
    for (let k = 0; k < sprigs; k++) {
      const u = sprigs > 1 ? k / (sprigs - 1) - 0.5 : 0;
      const sx = u * (width - 0.14);
      const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(0.115, 0), pineMatBox);
      puff.position.set(sx, 0.18 + (k % 2) * 0.03, 0.02);
      puff.scale.set(1.2, 0.78, 1.05);
      wb.add(puff);
      if (k % 2 === 0) {
        const berry = new THREE.Mesh(new THREE.SphereGeometry(0.024, 6, 6), berryMatBox);
        berry.position.set(sx + 0.03, 0.22, 0.12);
        wb.add(berry);
      } else {
        const pcone = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.075, 6), coneMatBox);
        pcone.position.set(sx - 0.02, 0.21, 0.1);
        pcone.rotation.x = 0.5;
        wb.add(pcone);
      }
    }
    const boxSnow = new THREE.Mesh(createSculptedSnowSlab(width - 0.04, 0.2, 0.06, 6, 4, pos.x + pos.z), snowMat);
    boxSnow.position.set(0, 0.24, 0.01);
    wb.add(boxSnow);
    group.add(wb);
  };

  addWindowFlowerBox(new THREE.Vector3(-3.58, 0.96, 3.94), 1.12, 0);
  addWindowFlowerBox(new THREE.Vector3(4.8, 1.24, 2.05), 0.96, Math.PI / 2);
  addWindowFlowerBox(new THREE.Vector3(5.45, 1.08, -0.4), 1.58, 0);
  addWindowFlowerBox(new THREE.Vector3(6.74, 1.08, -2.25), 2.45, Math.PI / 2);

  // 5. Tall Stacked Fieldstone Chimney on Right Brick Wall
  const chimneyGroup = new THREE.Group();
  chimneyGroup.position.set(4.92, 0, -0.15);

  const chimneyBase = new THREE.Mesh(new THREE.BoxGeometry(1.18, 4.4, 1.72), stoneMat);
  chimneyBase.position.y = 2.2;
  chimneyBase.castShadow = true;
  chimneyBase.receiveShadow = true;
  chimneyGroup.add(chimneyBase);

  const chimneyMid = new THREE.Mesh(new THREE.BoxGeometry(1.02, 4.6, 1.38), stoneMat);
  chimneyMid.position.y = 6.6;
  chimneyMid.castShadow = true;
  chimneyMid.receiveShadow = true;
  chimneyGroup.add(chimneyMid);

  const chimneyCrown = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.24, 1.52), stoneMat);
  chimneyCrown.position.y = 8.95;
  chimneyGroup.add(chimneyCrown);

  // 3D Sculpted Protruding Fieldstone Relief Blocks across Chimney Shaft & Corners (1 InstancedMesh!)
  const chimneyStones: Array<[number, number, number, number, number, number]> = [];
  for (let row = 0; row < 20; row++) {
    const sy = 0.45 + row * 0.42;
    const isLower = sy < 4.35;
    const halfX = isLower ? 0.62 : 0.52;
    const halfZ = isLower ? 0.84 : 0.7;
    // Front/back/side alternating protruding fieldstones
    chimneyStones.push([halfX, sy, ((row % 3) - 1) * halfZ * 0.56, 0.14, 0.26 + (row % 2) * 0.08, 0.42]);
    chimneyStones.push([((row % 2) * 2 - 1) * halfX * 0.55, sy + 0.12, halfZ, 0.42, 0.24 + ((row + 1) % 2) * 0.08, 0.14]);
    chimneyStones.push([halfX * 0.92, sy + 0.2, halfZ * 0.9, 0.24, 0.25, 0.24]);
  }
  const chStoneInst = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.55, 0), stoneMat, chimneyStones.length);
  chimneyStones.forEach(([x, y, z, sx, sy, sz], idx) => {
    archDummy.position.set(x, y, z);
    archDummy.rotation.set((idx % 3) * 0.08, (idx % 5) * 0.12, 0);
    archDummy.scale.set(sx, sy, sz);
    archDummy.updateMatrix();
    chStoneInst.setMatrixAt(idx, archDummy.matrix);
  });
  chStoneInst.instanceMatrix.needsUpdate = true;
  chStoneInst.castShadow = true;
  chStoneInst.receiveShadow = true;
  chimneyGroup.add(chStoneInst);

  const chimneySnowShoulder = new THREE.Mesh(
    createSculptedSnowSlab(1.24, 1.74, 0.22, 10, 12, 7.1),
    snowMat
  );
  chimneySnowShoulder.position.y = 4.46;
  chimneyGroup.add(chimneySnowShoulder);

  // Twin terracotta chimney flue pots with snow-dusted rims
  const flueMat = new THREE.MeshStandardMaterial({ color: '#6b3f2e', roughness: 0.86 });
  for (const fz of [-0.28, 0.28]) {
    const chimneyFlue = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.21, 0.42, 12), flueMat);
    chimneyFlue.position.set(0, 9.2, fz);
    const flueRim = new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.032, 6, 12), flueMat);
    flueRim.rotation.x = Math.PI / 2;
    flueRim.position.set(0, 9.4, fz);
    chimneyGroup.add(chimneyFlue, flueRim);
  }
  group.add(chimneyGroup);

  // 6. Full Covered Front Porch (Columns, Pediment, Steps, Railings, Porch Roof + Snow)
  const porchDeck = new THREE.Mesh(new THREE.BoxGeometry(9.45, 0.48, 2.35), stoneMat);
  porchDeck.position.set(0, 0.24, 4.45);
  porchDeck.receiveShadow = true;
  porchDeck.castShadow = true;
  group.add(porchDeck);

  // Porch floor wood boards
  const porchFloor = new THREE.Mesh(
    new THREE.BoxGeometry(9.25, 0.05, 2.2),
    new THREE.MeshStandardMaterial({ color: '#6b4d38', roughness: 0.72 })
  );
  porchFloor.position.set(0, 0.5, 4.45);
  porchFloor.receiveShadow = true;
  group.add(porchFloor);

  // Vintage Brass Porch Step Lantern (mounts real CC0 porch_lantern.glb with procedural fallback)
  const porchLanternSlot = new THREE.Group();
  porchLanternSlot.position.set(-0.74, 0.525, 5.44);
  porchLanternSlot.rotation.y = 0.32;
  const porchLanternFallback = new THREE.Group();
  const lBrass = new THREE.MeshStandardMaterial({ color: '#7a5c38', metalness: 0.78, roughness: 0.34 });
  const lBase = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.06, 10), lBrass);
  lBase.position.y = 0.03;
  const lGlass = new THREE.Mesh(
    new THREE.CylinderGeometry(0.068, 0.068, 0.22, 10),
    new THREE.MeshStandardMaterial({ color: '#ffdda0', emissive: '#ffa63b', emissiveIntensity: 1.12, roughness: 0.2 })
  );
  lGlass.position.y = 0.17;
  const lCap = new THREE.Mesh(new THREE.ConeGeometry(0.095, 0.1, 10), lBrass);
  lCap.position.y = 0.33;
  porchLanternFallback.add(lBase, lGlass, lCap);
  porchLanternSlot.add(porchLanternFallback);

  const lanternFlameCore = new THREE.Mesh(
    new THREE.SphereGeometry(0.028, 8, 8),
    new THREE.MeshBasicMaterial({ color: '#ffdf92' })
  );
  lanternFlameCore.position.y = 0.18;
  const lanternGlow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowSprite,
      color: '#ffbe62',
      transparent: true,
      opacity: 0.62,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  lanternGlow.position.y = 0.2;
  lanternGlow.scale.set(0.85, 0.85, 1);
  porchLanternSlot.add(lanternFlameCore, lanternGlow);
  group.add(porchLanternSlot);
  if (assetLoader) {
    void assetLoader.mountModelSlot('porch_lantern', porchLanternSlot, porchLanternFallback);
  }

  // 4 Stone front steps leading to porch entrance (x = -1.65) + Wrought-Iron Handrails + Potted Mini Cedars!
  for (let s = 0; s < 4; s++) {
    const step = new THREE.Mesh(new THREE.BoxGeometry(2.25, 0.13, 0.32), stoneMat);
    step.position.set(-1.65, 0.42 - s * 0.125, 5.72 + s * 0.29);
    step.receiveShadow = true;
    step.castShadow = true;
    group.add(step);

    const stepSnow = new THREE.Mesh(new THREE.BoxGeometry(2.22, 0.03, 0.1), snowMat);
    stepSnow.position.set(-1.65, 0.49 - s * 0.125, 5.81 + s * 0.29);
    group.add(stepSnow);
  }

  // Wrought-iron entrance step handrails (classic 1950s black scrollwork)
  const wroughtIronMat = new THREE.MeshStandardMaterial({ color: '#1b1f26', metalness: 0.72, roughness: 0.38 });
  for (const side of [-1, 1]) {
    const rx = -1.65 + side * 1.06;
    const postTop = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.88, 8), wroughtIronMat);
    postTop.position.set(rx, 0.86, 5.66);
    const postBot = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 0.86, 8), wroughtIronMat);
    postBot.position.set(rx, 0.44, 6.62);
    const railCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(rx, 1.3, 5.54),
      new THREE.Vector3(rx, 1.28, 5.68),
      new THREE.Vector3(rx, 0.87, 6.62),
      new THREE.Vector3(rx, 0.82, 6.72),
    ]);
    const railBar = new THREE.Mesh(new THREE.TubeGeometry(railCurve, 12, 0.022, 6, false), wroughtIronMat);
    const railMid = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.62, 6), wroughtIronMat);
    railMid.position.set(rx, 0.75, 6.14);
    const scrollFinial = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.014, 6, 12), wroughtIronMat);
    scrollFinial.rotation.y = Math.PI / 2;
    scrollFinial.position.set(rx, 0.76, 6.7);
    group.add(postTop, postBot, railBar, railMid, scrollFinial);
  }

  // Twin terracotta potted snow-dusted mini evergreens flanking front stone steps!
  const potMat = new THREE.MeshStandardMaterial({ color: '#8f442c', roughness: 0.78 });
  const miniCedarMat = new THREE.MeshStandardMaterial({ color: '#154426', roughness: 0.84 });
  const warmDotMat = new THREE.MeshBasicMaterial({ color: '#ffdf88' });
  for (const px of [-2.98, -0.32]) {
    const potGroup = new THREE.Group();
    potGroup.position.set(px, 0, 6.62);
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.16, 0.34, 14), potMat);
    pot.position.y = 0.17;
    pot.castShadow = true;
    const potRim = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.03, 6, 14), potMat);
    potRim.rotation.x = Math.PI / 2;
    potRim.position.y = 0.34;
    potGroup.add(pot, potRim);
    for (let t = 0; t < 4; t++) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.26 - t * 0.05, 0.34, 9), miniCedarMat);
      cone.position.y = 0.46 + t * 0.2;
      cone.castShadow = true;
      potGroup.add(cone);
      const frostRing = new THREE.Mesh(new THREE.ConeGeometry(0.22 - t * 0.045, 0.09, 9), snowMat);
      frostRing.position.y = 0.56 + t * 0.2;
      potGroup.add(frostRing);
    }
    for (let b = 0; b < 8; b++) {
      const a = b * 1.9;
      const h = 0.45 + (b / 8) * 0.65;
      const r = 0.22 * (1 - (b / 8) * 0.65);
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.02, 5, 5), warmDotMat);
      dot.position.set(Math.cos(a) * r, h, Math.sin(a) * r);
      potGroup.add(dot);
    }
    group.add(potGroup);
  }

  // Porch columns (5 classic square cream columns with plinth & capital)
  const colXs = [-4.48, -2.72, -0.58, 1.98, 4.48];
  for (const cx of colXs) {
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.78, 0.22), creamTrimMat);
    col.position.set(cx, 1.88, 5.42);
    col.castShadow = true;
    col.receiveShadow = true;
    group.add(col);

    const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.2, 0.3), creamTrimMat);
    plinth.position.set(cx, 0.58, 5.42);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.32), creamTrimMat);
    cap.position.set(cx, 3.22, 5.42);
    group.add(plinth, cap);
  }

  // Porch header fascia beam & ceiling
  const porchHeader = new THREE.Mesh(new THREE.BoxGeometry(9.55, 0.34, 0.32), creamTrimMat);
  porchHeader.position.set(0, 3.4, 5.42);
  porchHeader.castShadow = true;
  group.add(porchHeader);

  const porchSideHeaderR = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.34, 2.2), creamTrimMat);
  porchSideHeaderR.position.set(4.48, 3.4, 4.4);
  group.add(porchSideHeaderR);

  // Sloped porch snow roof (sculpted wind-drifted snow blanket + aged copper rain gutter & downspout!)
  const porchRoofGroup = new THREE.Group();
  porchRoofGroup.position.set(0, 3.92, 4.45);
  porchRoofGroup.rotation.x = 0.36;
  const porchRoofBase = new THREE.Mesh(new THREE.BoxGeometry(9.8, 0.16, 2.72), darkRoofUnderMat);
  const porchRoofSnow = new THREE.Mesh(
    createSculptedSnowSlab(9.92, 2.72, 0.25, 24, 10, 4.2),
    snowMat
  );
  porchRoofSnow.position.y = 0.17;
  porchRoofSnow.receiveShadow = true;
  porchRoofSnow.castShadow = true;
  porchRoofGroup.add(porchRoofBase, porchRoofSnow);
  group.add(porchRoofGroup);

  // Classic dark-metal half-round rain gutters & elbowed downspouts across porch, main roof & sunroom!
  const copperMat = new THREE.MeshStandardMaterial({ color: '#3b322d', metalness: 0.68, roughness: 0.4 });
  const gutter = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 9.85, 10, 1, true, 0, Math.PI), copperMat);
  gutter.rotation.z = Math.PI / 2;
  gutter.rotation.x = Math.PI;
  gutter.position.set(0, 3.44, 5.62);
  // Main roof front & rear gutters + sunroom eave gutter
  const mainGutterF = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 10.1, 10, 1, true, 0, Math.PI), copperMat);
  mainGutterF.rotation.z = Math.PI / 2;
  mainGutterF.rotation.x = Math.PI;
  mainGutterF.position.set(0, 4.92, 3.55);
  const mainGutterB = mainGutterF.clone();
  mainGutterB.position.set(0, 4.92, -4.35);
  const sunGutter = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 3.72, 10, 1, true, 0, Math.PI), copperMat);
  sunGutter.rotation.x = Math.PI / 2;
  sunGutter.rotation.z = Math.PI;
  sunGutter.position.set(6.78, 3.16, -2.25);

  // Porch & main corner elbowed downspouts with wall straps + splash elbow
  const downspout = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 3.12, 8), copperMat);
  downspout.position.set(4.68, 1.88, 5.44);
  const downspoutElbow = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.28, 8), copperMat);
  downspoutElbow.rotation.z = Math.PI / 3;
  downspoutElbow.position.set(4.8, 0.28, 5.44);
  const leftDownspout = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 4.65, 8), copperMat);
  leftDownspout.position.set(-4.72, 2.55, 3.58);
  const sunDownspout = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 2.95, 8), copperMat);
  sunDownspout.position.set(6.68, 1.65, -0.58);
  group.add(gutter, mainGutterF, mainGutterB, sunGutter, downspout, downspoutElbow, leftDownspout, sunDownspout);

  const dentilCount = 34;
  const dentilInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.09, 0.08, 0.08), creamTrimMat, dentilCount);
  for (let i = 0; i < dentilCount; i++) {
    archDummy.position.set(-4.55 + (i / (dentilCount - 1)) * 9.1, 3.23, 5.56);
    archDummy.rotation.set(0, 0, 0);
    archDummy.scale.set(1, 1, 1);
    archDummy.updateMatrix();
    dentilInst.setMatrixAt(i, archDummy.matrix);
  }
  dentilInst.instanceMatrix.needsUpdate = true;
  group.add(dentilInst);

  // Entrance Pediment Gable above steps (x = -1.65)
  const pedTri = new THREE.Mesh(createGableTriangleGeometry(2.65, 0.92, 0.24), clapboardMat);
  pedTri.position.set(-1.65, 3.55, 5.56);
  group.add(pedTri);
  for (const s of [-1, 1]) {
    const pedSnow = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.68, 2.4), snowMat);
    pedSnow.position.set(-1.65 + s * 0.72, 4.08, 4.55);
    pedSnow.rotation.z = s * 0.96;
    group.add(pedSnow);
  }

  // Porch Railings (balusters instanced + snow-capped rail)
  const railSpans: Array<[number, number, number, boolean]> = [
    [-4.38, -2.82, 5.42, false],
    [-0.48, 1.88, 5.42, false],
    [2.08, 4.38, 5.42, false],
    [3.42, 5.32, 4.48, true], // right porch side railing
  ];
  const picketPositions: THREE.Vector3[] = [];
  for (const [a, b, fixedCoord, isZAxis] of railSpans) {
    const len = b - a;
    const mid = (a + b) * 0.5;
    const topRail = new THREE.Mesh(
      isZAxis ? new THREE.BoxGeometry(0.11, 0.08, len) : new THREE.BoxGeometry(len, 0.08, 0.11),
      creamTrimMat
    );
    const botRail = new THREE.Mesh(
      isZAxis ? new THREE.BoxGeometry(0.09, 0.07, len) : new THREE.BoxGeometry(len, 0.07, 0.09),
      creamTrimMat
    );
    const snowRail = new THREE.Mesh(
      isZAxis ? new THREE.BoxGeometry(0.12, 0.045, len) : new THREE.BoxGeometry(len, 0.045, 0.12),
      snowMat
    );
    if (isZAxis) {
      topRail.position.set(fixedCoord, 1.24, mid);
      botRail.position.set(fixedCoord, 0.62, mid);
      snowRail.position.set(fixedCoord, 1.29, mid);
    } else {
      topRail.position.set(mid, 1.24, fixedCoord);
      botRail.position.set(mid, 0.62, fixedCoord);
      snowRail.position.set(mid, 1.29, fixedCoord);
    }
    group.add(topRail, botRail, snowRail);

    const count = Math.max(3, Math.floor(len / 0.16));
    for (let i = 1; i < count; i++) {
      const p = a + (i / count) * len;
      picketPositions.push(isZAxis ? new THREE.Vector3(fixedCoord, 0.93, p) : new THREE.Vector3(p, 0.93, fixedCoord));
    }
  }
  const picketInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.045, 0.62, 0.045), creamTrimMat, picketPositions.length);
  const dummy = new THREE.Object3D();
  picketPositions.forEach((pt, idx) => {
    dummy.position.copy(pt);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    picketInst.setMatrixAt(idx, dummy.matrix);
  });
  picketInst.instanceMatrix.needsUpdate = true;
  group.add(picketInst);

  // 7. Hanging Brass Porch Lantern
  const lanternPos = new THREE.Vector3(-1.65, 2.84, 4.72);
  const lanternChain = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.56, 6), darkTrimMat);
  lanternChain.position.set(lanternPos.x, lanternPos.y + 0.38, lanternPos.z);
  const lanternCap = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.16, 6), new THREE.MeshStandardMaterial({ color: '#8f6c38', metalness: 0.78, roughness: 0.3 }));
  lanternCap.position.set(lanternPos.x, lanternPos.y + 0.12, lanternPos.z);
  const lanternGlass = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.09, 0.25, 6),
    new THREE.MeshStandardMaterial({
      color: '#ffd58a',
      emissive: '#ffa83d',
      emissiveIntensity: 1.04,
      roughness: 0.18,
    })
  );
  lanternGlass.position.copy(lanternPos);
  group.add(lanternChain, lanternCap, lanternGlass);

  const lanternHalo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowSprite,
      color: '#ffc668',
      transparent: true,
      opacity: 0.24,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  lanternHalo.position.copy(lanternPos);
  lanternHalo.scale.set(1.12, 1.12, 1);
  group.add(lanternHalo);

  // Soft wide-radius amber winter-air mist halo suspended beneath porch pendant (mood-linked, < 1.08 bloom safe)
  const porchMistMat = new THREE.SpriteMaterial({
    map: glowSprite,
    color: '#f2a84e',
    transparent: true,
    opacity: 0.14,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const porchMistHalo = new THREE.Sprite(porchMistMat);
  porchMistHalo.position.set(lanternPos.x, lanternPos.y - 0.36, lanternPos.z + 0.16);
  porchMistHalo.scale.set(4.2, 3.4, 1);
  group.add(porchMistHalo);

  // Short-range soft amber snow bounce pools bridging porch steps & 1st-floor bay window cleanly into yard snow
  const porchStepSnowGlowMat = new THREE.MeshBasicMaterial({
    map: glowSprite,
    color: '#f0a64b',
    transparent: true,
    opacity: 0.13,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const porchStepSnowGlow = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 3.1), porchStepSnowGlowMat);
  porchStepSnowGlow.rotation.x = -Math.PI / 2;
  porchStepSnowGlow.position.set(-1.68, 0.075, 6.72);
  porchStepSnowGlow.renderOrder = 3;
  group.add(porchStepSnowGlow);

  const bayWindowSnowGlowMat = new THREE.MeshBasicMaterial({
    map: glowSprite,
    color: '#f09f44',
    transparent: true,
    opacity: 0.14,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const bayWindowSnowGlow = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 3.6), bayWindowSnowGlowMat);
  bayWindowSnowGlow.rotation.x = -Math.PI / 2;
  bayWindowSnowGlow.position.set(2.05, 0.032, 6.08);
  bayWindowSnowGlow.renderOrder = 2;
  group.add(bayWindowSnowGlow);

  // 8. Front Wooden Door (Mounted flush on Left Wing front brick face z = 3.80, Hinged for Real Opening!)
  // Hollow 1950s cream wood casing (left/right jambs + header cornice + threshold) so opening door reveals warm foyer!
  const doorFrameGroup = new THREE.Group();
  doorFrameGroup.position.set(-1.65, 0.52, 3.86);
  const jambL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.38, 0.16), creamTrimMat);
  jambL.position.set(-0.63, 1.19, 0);
  jambL.castShadow = true;
  const jambR = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.38, 0.16), creamTrimMat);
  jambR.position.set(0.63, 1.19, 0);
  jambR.castShadow = true;
  const headerBar = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.18, 0.2), creamTrimMat);
  headerBar.position.set(0, 2.36, 0.02);
  headerBar.castShadow = true;
  const headerCrown = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.08, 0.24), creamTrimMat);
  headerCrown.position.set(0, 2.47, 0.04);
  const threshold = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.06, 0.22), darkTrimMat);
  threshold.position.set(0, 0.03, 0.03);
  doorFrameGroup.add(jambL, jambR, headerBar, headerCrown, threshold);
  group.add(doorFrameGroup);

  // Glowing warm foyer hallway backing right in front of brick wall (z = 3.818, revealed as door swings open!)
  const foyerBacking = new THREE.Mesh(
    new THREE.PlaneGeometry(1.14, 2.26),
    new THREE.MeshBasicMaterial({ color: '#ffcf86' })
  );
  foyerBacking.position.set(-1.65, 1.66, 3.818);
  group.add(foyerBacking);

  // Hinged door pivot on left edge (opens smoothly outward toward porch along +Z, zero brick clipping!)
  const doorPivot = new THREE.Group();
  doorPivot.position.set(-2.21, 0.54, 3.88);

  const doorWoodMat = new THREE.MeshStandardMaterial({
    color: '#642c1c',
    roughness: 0.44,
    metalness: 0.08,
  });
  const doorPanelMat = new THREE.MeshStandardMaterial({
    color: '#4e2014',
    roughness: 0.52,
    metalness: 0.05,
  });
  const doorSlab = new THREE.Mesh(new THREE.BoxGeometry(1.12, 2.24, 0.08), doorWoodMat);
  doorSlab.position.set(0.56, 1.12, 0);
  doorSlab.castShadow = true;
  doorSlab.receiveShadow = true;
  doorPivot.add(doorSlab);

  // Classic 1950s raised lower wood panels + warm mullioned top window pane
  for (const px of [0.32, 0.8]) {
    const lowerPanel = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.72, 0.025), doorPanelMat);
    lowerPanel.position.set(px, 0.56, 0.045);
    doorPivot.add(lowerPanel);
  }
  const doorWinFrame = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.58, 0.03), creamTrimMat);
  doorWinFrame.position.set(0.56, 1.76, 0.042);
  doorPivot.add(doorWinFrame);
  const doorWindow = new THREE.Mesh(new THREE.PlaneGeometry(0.64, 0.48), warmWindowMat);
  doorWindow.position.set(0.56, 1.76, 0.06);
  doorPivot.add(doorWindow);
  // Window cross mullions on door glass
  const dMulV = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.48, 0.02), creamTrimMat);
  dMulV.position.set(0.56, 1.76, 0.064);
  const dMulH = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.026, 0.02), creamTrimMat);
  dMulH.position.set(0.56, 1.76, 0.064);
  doorPivot.add(dMulV, dMulH);

  // Door pine wreath + crimson bow
  const wreath = new THREE.Mesh(
    new THREE.TorusGeometry(0.24, 0.065, 8, 18),
    new THREE.MeshStandardMaterial({ color: '#1b4f2b', roughness: 0.82 })
  );
  wreath.position.set(0.56, 1.24, 0.075);
  doorPivot.add(wreath);
  addVelvetBow(doorPivot, new THREE.Vector3(0.56, 0.99, 0.125), 0.72, 0);

  // Brass doorknob & lock plate
  const brassMat = new THREE.MeshStandardMaterial({ color: '#d8ab54', metalness: 0.9, roughness: 0.2 });
  const lockPlate = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.18, 0.015), brassMat);
  lockPlate.position.set(0.98, 1.0, 0.048);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 10), brassMat);
  knob.position.set(0.98, 0.98, 0.088);
  doorPivot.add(lockPlate, knob);

  // Clickable Brass Door Knocker (animates tapping!)
  const knockerPivot = new THREE.Group();
  knockerPivot.position.set(0.56, 1.48, 0.088);
  const knockerPlate = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.025, 10), brassMat);
  knockerPlate.rotation.x = Math.PI / 2;
  const knockerRing = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.015, 8, 14), brassMat);
  knockerRing.position.set(0, -0.055, 0.015);
  knockerPivot.add(knockerPlate, knockerRing);
  // Generous invisible raycast collider for easy clicking
  const knockerHitMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.34, 0.25),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  knockerHitMesh.position.set(0, -0.04, 0.05);
  knockerPivot.add(knockerHitMesh);
  doorPivot.add(knockerPivot);

  group.add(doorPivot);

  // Left ground window beside door
  addWindowFrame(group, new THREE.Vector3(-3.58, 1.85, 3.82), 1.05, 1.48, 0, creamTrimMat, warmWindowMat, 2, 3);

  // White wooden porch bench with colorful gift boxes (just like Preview B!)
  const bench = new THREE.Group();
  bench.position.set(-3.45, 0.52, 4.58);
  const benchSeat = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.07, 0.48), creamTrimMat);
  benchSeat.position.y = 0.44;
  const benchBack = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.56, 0.06), creamTrimMat);
  benchBack.position.set(0, 0.74, -0.21);
  bench.add(benchSeat, benchBack);
  for (const bx of [-0.62, 0.62]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.64, 0.48), creamTrimMat);
    arm.position.set(bx, 0.32, 0);
    bench.add(arm);
  }
  // Gift boxes on bench
  const giftColors = ['#b8232a', '#1f6b3c', '#d9a441', '#c74848'];
  giftColors.forEach((hex, idx) => {
    const gw = 0.24 + (idx % 2) * 0.07;
    const gh = 0.2 + ((idx + 1) % 2) * 0.08;
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(gw, gh, 0.24),
      new THREE.MeshStandardMaterial({ color: hex, roughness: 0.42 })
    );
    box.position.set(-0.38 + idx * 0.26, 0.48 + gh / 2, (idx % 2) * 0.05 - 0.02);
    box.rotation.y = (idx - 1.5) * 0.14;
    const ribbon = new THREE.Mesh(new THREE.BoxGeometry(gw + 0.015, gh + 0.015, 0.04), new THREE.MeshStandardMaterial({ color: '#f5d478', metalness: 0.4, roughness: 0.3 }));
    box.add(ribbon);
    bench.add(box);
  });
  group.add(bench);

  // 9. LARGE LIVING ROOM BAY WINDOW WITH TRUE 3D RECESSED INTERIOR DIORAMA!
  const bayGroup = new THREE.Group();
  bayGroup.position.set(1.95, 1.85, 3.36);

  // Outer bay trim frame
  const bayW = 2.75;
  const bayH = 1.98;
  const bayTop = new THREE.Mesh(new THREE.BoxGeometry(bayW + 0.24, 0.14, 0.35), creamTrimMat);
  bayTop.position.set(0, bayH / 2 + 0.05, 0.14);
  const bayBot = new THREE.Mesh(new THREE.BoxGeometry(bayW + 0.26, 0.14, 0.36), creamTrimMat);
  bayBot.position.set(0, -bayH / 2 - 0.05, 0.14);
  bayGroup.add(bayTop, bayBot);
  for (const s of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, bayH + 0.16, 0.32), creamTrimMat);
    post.position.set(s * (bayW / 2 + 0.05), 0, 0.14);
    bayGroup.add(post);
  }
  // Thin mullions
  for (const mx of [-0.68, 0, 0.68]) {
    const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.036, bayH, 0.06), creamTrimMat);
    vBar.position.set(mx, 0, 0.22);
    bayGroup.add(vBar);
  }
  const hBar = new THREE.Mesh(new THREE.BoxGeometry(bayW, 0.036, 0.06), creamTrimMat);
  hBar.position.set(0, 0.25, 0.22);
  bayGroup.add(hBar);

  // Glowing 3D interior room inset box (built right in front of solid brick face using shallow 0.28m recessed alcove + bright warm interior backing!)
  const roomBackMat = new THREE.MeshStandardMaterial({
    color: '#9e6234',
    emissive: '#cf7028',
    emissiveIntensity: 0.56,
    roughness: 0.85,
  });
  const roomBack = new THREE.Mesh(new THREE.PlaneGeometry(bayW, bayH), roomBackMat);
  roomBack.position.set(0, 0, 0.02);
  bayGroup.add(roomBack);

  // Miniature 3D Fireplace + Mantel + Hanging Stockings inside window (left side of bay window)
  const miniMantel = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.1, 0.18), new THREE.MeshStandardMaterial({ color: '#4c2817', emissive: '#38190a', emissiveIntensity: 0.5 }));
  miniMantel.position.set(-0.62, -0.05, 0.1);
  bayGroup.add(miniMantel);

  const miniHearth = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.88, 0.14), new THREE.MeshStandardMaterial({ color: '#6b2a1c', emissive: '#4d1b10', emissiveIntensity: 0.6 }));
  miniHearth.position.set(-0.62, -0.52, 0.08);
  bayGroup.add(miniHearth);

  const miniFireMat = new THREE.MeshBasicMaterial({ color: '#ffae3b' });
  const miniFire = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.44, 7), miniFireMat);
  miniFire.position.set(-0.62, -0.64, 0.14);
  bayGroup.add(miniFire);

  // 3 tiny red stockings dangling from mantel
  for (const sx of [-0.88, -0.62, -0.36]) {
    const stock = new THREE.Mesh(
      new THREE.BoxGeometry(0.11, 0.26, 0.05),
      new THREE.MeshStandardMaterial({ color: '#c41e26', emissive: '#6e1014', emissiveIntensity: 0.6 })
    );
    stock.position.set(sx, -0.22, 0.17);
    bayGroup.add(stock);
  }

  // Wreath above mini fireplace
  const innerWreath = new THREE.Mesh(
    new THREE.TorusGeometry(0.18, 0.05, 6, 14),
    new THREE.MeshStandardMaterial({ color: '#1b572f', emissive: '#103319', emissiveIntensity: 0.5 })
  );
  innerWreath.position.set(-0.62, 0.42, 0.1);
  bayGroup.add(innerWreath);

  // Cozy armchair silhouette in center-mid
  const miniChair = new THREE.Mesh(
    new THREE.BoxGeometry(0.46, 0.68, 0.16),
    new THREE.MeshStandardMaterial({ color: '#3b2016', roughness: 0.9 })
  );
  miniChair.position.set(0.05, -0.56, 0.13);
  bayGroup.add(miniChair);

  // Sparkling 3D Indoor Christmas Tree on right side of bay window!
  const miniTreeGroup = new THREE.Group();
  miniTreeGroup.position.set(0.84, -0.92, 0.13);
  const pineInnerMat = new THREE.MeshStandardMaterial({ color: '#164b29', emissive: '#0d2e17', emissiveIntensity: 0.55 });
  for (let tier = 0; tier < 4; tier++) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.48 - tier * 0.09, 0.54, 8), pineInnerMat);
    cone.position.y = 0.34 + tier * 0.34;
    miniTreeGroup.add(cone);
  }
  const innerBulbGeo = new THREE.SphereGeometry(0.036, 6, 6);
  const innerBulbMat = new THREE.MeshBasicMaterial({ color: '#ffe494' });
  for (let b = 0; b < 18; b++) {
    const t = b / 18;
    const rad = (1 - t) * 0.36 + 0.06;
    const ang = b * 2.1;
    const bulb = new THREE.Mesh(innerBulbGeo, innerBulbMat);
    bulb.position.set(Math.cos(ang) * rad * 0.8, 0.25 + t * 1.32, Math.abs(Math.sin(ang)) * 0.1 + 0.04);
    miniTreeGroup.add(bulb);
  }
  bayGroup.add(miniTreeGroup);

  // Semi-transparent warm glass reflection pane (restrained so indoor fireplace & tree stay crystal-clear!)
  const bayGlass = new THREE.Mesh(
    new THREE.PlaneGeometry(bayW, bayH),
    new THREE.MeshPhysicalMaterial({
      color: '#ffdfaa',
      transparent: true,
      opacity: 0.11,
      roughness: 0.08,
      metalness: 0.06,
      reflectivity: 0.7,
    })
  );
  bayGlass.position.set(0, 0, 0.24);
  bayGroup.add(bayGlass);

  group.add(bayGroup);

  // 10. Draped Pine Garlands (Instanced Pine Tufts along Catenary Swags) + Crimson Velvet Bows
  const garlandCurves: THREE.CatmullRomCurve3[] = [
    // Upper porch lintel swags
    new THREE.CatmullRomCurve3([new THREE.Vector3(-4.48, 3.24, 5.48), new THREE.Vector3(-3.6, 2.86, 5.5), new THREE.Vector3(-2.72, 3.24, 5.48)]),
    new THREE.CatmullRomCurve3([new THREE.Vector3(-0.58, 3.24, 5.48), new THREE.Vector3(0.7, 2.74, 5.5), new THREE.Vector3(1.98, 3.24, 5.48)]),
    new THREE.CatmullRomCurve3([new THREE.Vector3(1.98, 3.24, 5.48), new THREE.Vector3(3.23, 2.74, 5.5), new THREE.Vector3(4.48, 3.24, 5.48)]),
    // Lower railing swags
    new THREE.CatmullRomCurve3([new THREE.Vector3(-4.42, 1.24, 5.48), new THREE.Vector3(-3.6, 0.88, 5.52), new THREE.Vector3(-2.78, 1.24, 5.48)]),
    new THREE.CatmullRomCurve3([new THREE.Vector3(-0.52, 1.24, 5.48), new THREE.Vector3(0.7, 0.84, 5.52), new THREE.Vector3(1.92, 1.24, 5.48)]),
    new THREE.CatmullRomCurve3([new THREE.Vector3(2.04, 1.24, 5.48), new THREE.Vector3(3.25, 0.84, 5.52), new THREE.Vector3(4.42, 1.24, 5.48)]),
    new THREE.CatmullRomCurve3([new THREE.Vector3(4.54, 1.24, 5.38), new THREE.Vector3(4.56, 0.88, 4.4), new THREE.Vector3(4.54, 1.24, 3.45)]),
  ];

  const tuftPoints: THREE.Vector3[] = [];
  for (const curve of garlandCurves) {
    const steps = 34;
    for (let i = 0; i <= steps; i++) {
      const pt = curve.getPointAt(i / steps);
      tuftPoints.push(pt);
    }
  }
  const garlandMat = new THREE.MeshStandardMaterial({
    color: '#194b2a',
    roughness: 0.82,
    side: THREE.DoubleSide,
  });
  const frondGeo = createPineFrondClusterGeometry();
  const garlandInst = new THREE.InstancedMesh(frondGeo, garlandMat, tuftPoints.length);
  tuftPoints.forEach((pt, idx) => {
    dummy.position.set(
      pt.x + Math.sin(idx * 7.1) * 0.02,
      pt.y + Math.cos(idx * 5.3) * 0.02,
      pt.z + Math.sin(idx * 3.7) * 0.015
    );
    dummy.rotation.set(0.35 + (idx % 4) * 0.28, (idx * 1.618) % (Math.PI * 2), Math.sin(idx) * 0.45);
    const sc = 0.21 + (idx % 3) * 0.04;
    dummy.scale.set(sc * 1.15, sc, sc * 1.05);
    dummy.updateMatrix();
    garlandInst.setMatrixAt(idx, dummy.matrix);
  });
  // Keep porch garlands & foundation shrubs in a dedicated group so Round 2 hero_house.glb
  // preserves porch greenery until Round 3 replaces them with sculpted flora .glb assets!
  const porchFloraGroup = new THREE.Group();
  porchFloraGroup.name = 'porch_flora_group';
  group.add(porchFloraGroup);

  garlandInst.instanceMatrix.needsUpdate = true;
  porchFloraGroup.add(garlandInst);

  // Bright holly crimson berries nestled along the pine garlands (1 InstancedMesh!)
  const berryInst = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.022, 6, 6),
    new THREE.MeshStandardMaterial({ color: '#c81c24', roughness: 0.28, metalness: 0.08 }),
    Math.floor(tuftPoints.length / 2)
  );
  let berryIdx = 0;
  for (let i = 0; i < tuftPoints.length && berryIdx < berryInst.count; i += 2) {
    const pt = tuftPoints[i];
    dummy.position.set(pt.x + Math.sin(i * 4.2) * 0.06, pt.y + Math.cos(i * 3.1) * 0.05, pt.z + 0.075);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(0.85 + (i % 3) * 0.18);
    dummy.updateMatrix();
    berryInst.setMatrixAt(berryIdx++, dummy.matrix);
  }
  berryInst.instanceMatrix.needsUpdate = true;
  porchFloraGroup.add(berryInst);

  // Delicate warm golden micro fairy bulbs nestled inside the garlands
  const garlandBulbGeo = new THREE.SphereGeometry(0.019, 5, 5);
  const garlandBulbMat = new THREE.MeshBasicMaterial({ color: '#ffdf92' });
  const garlandLightInst = new THREE.InstancedMesh(garlandBulbGeo, garlandBulbMat, Math.floor(tuftPoints.length / 3));
  let glIdx = 0;
  for (let i = 1; i < tuftPoints.length && glIdx < garlandLightInst.count; i += 3) {
    const pt = tuftPoints[i];
    dummy.position.set(pt.x, pt.y + (i % 2 === 0 ? 0.02 : -0.02), pt.z + 0.075);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    garlandLightInst.setMatrixAt(glIdx++, dummy.matrix);
  }
  garlandLightInst.instanceMatrix.needsUpdate = true;
  porchFloraGroup.add(garlandLightInst);

  // Crimson velvet bows at every column tie point
  const bowPositions: Array<[number, number, number, number]> = [
    [-4.48, 3.24, 5.56, 0],
    [-2.72, 3.24, 5.56, 0],
    [-0.58, 3.24, 5.56, 0],
    [1.98, 3.24, 5.56, 0],
    [4.48, 3.24, 5.56, 0],
    [-4.42, 1.22, 5.56, 0],
    [-2.78, 1.22, 5.56, 0],
    [-0.52, 1.22, 5.56, 0],
    [1.98, 1.22, 5.56, 0],
    [4.48, 1.22, 5.56, 0],
    [4.56, 1.22, 4.4, Math.PI / 2],
  ];
  for (const [bx, by, bz, ry] of bowPositions) {
    addVelvetBow(porchFloraGroup, new THREE.Vector3(bx, by, bz), 1.05, ry);
  }

  // 11. Vintage 1950s Oversized C9 Multicolor Glass Bulbs (InstancedMesh!)
  const bulbLocations: THREE.Vector3[] = [];
  // Front porch fascia line
  for (let x = -4.62; x <= 4.66; x += 0.27) {
    bulbLocations.push(new THREE.Vector3(x, 3.47, 5.62));
  }
  // Right porch return eave
  for (let z = 5.3; z >= 3.55; z -= 0.28) {
    bulbLocations.push(new THREE.Vector3(4.7, 3.47, z));
  }
  // Right sunroom eave
  for (let z = -0.5; z >= -3.9; z -= 0.3) {
    bulbLocations.push(new THREE.Vector3(6.72, 3.24, z));
  }
  // Entrance pediment mini outline
  for (let i = 0; i <= 5; i++) {
    const t = i / 5;
    bulbLocations.push(new THREE.Vector3(-2.85 + t * 1.2, 3.6 + t * 0.85, 5.72));
    bulbLocations.push(new THREE.Vector3(-0.45 - t * 1.2, 3.6 + t * 0.85, 5.72));
  }

  const c9Geo = new THREE.ConeGeometry(0.036, 0.095, 7);
  c9Geo.rotateX(Math.PI);
  const c9Mat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const c9Inst = new THREE.InstancedMesh(c9Geo, c9Mat, bulbLocations.length);
  c9Inst.userData.ignoreCollider = true;
  const bulbBaseColors: THREE.Color[] = [];
  bulbLocations.forEach((pt, idx) => {
    dummy.position.copy(pt);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    c9Inst.setMatrixAt(idx, dummy.matrix);
    const col = C9_COLORS[idx % C9_COLORS.length].clone();
    bulbBaseColors.push(col);
    c9Inst.setColorAt(idx, col.clone().multiplyScalar(1.85));
  });
  c9Inst.instanceMatrix.needsUpdate = true;
  if (c9Inst.instanceColor) c9Inst.instanceColor.needsUpdate = true;
  group.add(c9Inst);

  // Invisible raycast bar along porch eave for easy C9 click interaction
  const c9HitMesh = new THREE.Mesh(
    new THREE.BoxGeometry(9.8, 0.55, 0.65),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  c9HitMesh.position.set(0, 3.48, 5.6);
  group.add(c9HitMesh);

  // 12. Glistening Crystal Icicles along Porch, Main Roof & Dormer Eaves (InstancedMesh!)
  const iciclePositions: Array<[number, number, number, number]> = [];
  for (let i = 0; i < 42; i++) {
    const x = -4.6 + (i / 41) * 9.2 + Math.sin(i * 3.1) * 0.08;
    const len = 0.16 + ((i * 7) % 5) * 0.075;
    iciclePositions.push([x, 3.36 - len * 0.5, 5.66, len]);
  }
  for (const dx of [0.55, 2.95]) {
    for (let i = 0; i < 7; i++) {
      const len = 0.15 + (i % 3) * 0.07;
      iciclePositions.push([dx - 0.65 + i * 0.21, 6.26 - len * 0.5, 3.0, len]);
    }
  }
  // Right roof eave icicles
  for (let i = 0; i < 14; i++) {
    const len = 0.18 + (i % 4) * 0.08;
    iciclePositions.push([4.85, 4.92 - len * 0.5, 3.2 - i * 0.45, len]);
  }
  const icicleGeo = new THREE.ConeGeometry(0.024, 1.0, 5);
  icicleGeo.rotateX(Math.PI);
  const icicleMat = new THREE.MeshPhysicalMaterial({
    color: '#d9eeff',
    roughness: 0.08,
    metalness: 0.05,
    transmission: 0.62,
    transparent: true,
    opacity: 0.82,
    ior: 1.31,
  });
  const icicleInst = new THREE.InstancedMesh(icicleGeo, icicleMat, iciclePositions.length);
  iciclePositions.forEach(([x, y, z, len], idx) => {
    dummy.position.set(x, y, z);
    dummy.rotation.set(0, idx * 0.9, 0);
    dummy.scale.set(0.8 + (idx % 3) * 0.25, len, 0.8 + (idx % 3) * 0.25);
    dummy.updateMatrix();
    icicleInst.setMatrixAt(idx, dummy.matrix);
  });
  icicleInst.instanceMatrix.needsUpdate = true;
  group.add(icicleInst);

  // Foundation snow-dusted boxwood shrubs hugging porch (organic layered clusters!)
  const shrubPositions: Array<[number, number, number, number]> = [
    [-4.15, 0.34, 5.88, 1.0],
    [-3.28, 0.28, 5.92, 0.82],
    [-0.18, 0.32, 5.88, 0.9],
    [0.72, 0.36, 5.92, 1.05],
    [1.68, 0.3, 5.88, 0.85],
    [2.65, 0.36, 5.9, 1.0],
    [3.75, 0.34, 5.86, 0.95],
  ];
  const shrubMat = new THREE.MeshStandardMaterial({ color: '#214c30', roughness: 0.9 });
  for (const [sx, sy, sz, sc] of shrubPositions) {
    const cluster = new THREE.Group();
    cluster.position.set(sx, sy, sz);
    cluster.scale.setScalar(sc);
    const subOffsets: Array<[number, number, number, number]> = [
      [0, 0, 0, 0.36],
      [-0.24, -0.06, 0.08, 0.26],
      [0.25, -0.05, 0.06, 0.28],
      [0.04, 0.12, -0.06, 0.24],
    ];
    for (const [ox, oy, oz, r] of subOffsets) {
      const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), shrubMat);
      puff.position.set(ox, oy, oz);
      puff.castShadow = true;
      puff.receiveShadow = true;
      cluster.add(puff);

      const frost = new THREE.Mesh(new THREE.SphereGeometry(r * 0.94, 7, 5, 0, Math.PI * 2, 0, Math.PI * 0.45), snowMat);
      frost.position.set(ox, oy + r * 0.18, oz);
      cluster.add(frost);
    }
    porchFloraGroup.add(cluster);
  }

  // Wrap static architectural geometry so dropping public/assets/models/hero_house.glb
  // cleanly replaces the house while keeping porch lantern, C9 eave bulbs, hitboxes & named-node animation hooks!
  const houseProceduralFallback = new THREE.Group();
  houseProceduralFallback.name = 'hero_house_procedural_fallback';
  const keepHouseFx = new Set<THREE.Object3D>([
    porchLanternSlot,
    lanternChain,
    lanternCap,
    lanternGlass,
    lanternHalo,
    porchMistHalo,
    porchStepSnowGlow,
    bayWindowSnowGlow,
    c9Inst,
    c9HitMesh,
    porchFloraGroup,
  ]);
  for (const child of [...group.children]) {
    if (!keepHouseFx.has(child)) {
      houseProceduralFallback.add(child);
    }
  }
  group.add(houseProceduralFallback);

  // Independent invisible hitboxes kept outside fallback so custom hero_house.glb preserves all click Easter eggs!
  const doorHitMesh = new THREE.Mesh(
    new THREE.BoxGeometry(1.36, 2.38, 0.42),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  doorHitMesh.position.set(-1.65, 1.7, 3.92);
  const chimneyHitMesh = new THREE.Mesh(
    new THREE.BoxGeometry(1.45, 5.4, 1.75),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  chimneyHitMesh.position.set(4.92, 6.4, -0.15);
  const knockerFallbackHit = new THREE.Mesh(
    new THREE.BoxGeometry(0.36, 0.36, 0.3),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  knockerFallbackHit.position.set(-1.65, 1.98, 4.02);
  group.add(doorHitMesh, chimneyHitMesh, knockerFallbackHit);

  let activeDoorPivot: THREE.Object3D = doorPivot;
  let activeKnockerPivot: THREE.Object3D = knockerPivot;
  const chimneyTopWorld = new THREE.Vector3(4.92, 9.48, -0.15);
  const glbWarmWindowMats: THREE.MeshStandardMaterial[] = [];
  const glbInteriorWallMats: THREE.MeshStandardMaterial[] = [];
  const glbInteriorFireMats: THREE.MeshStandardMaterial[] = [];

  if (assetLoader) {
    void assetLoader.mountModelSlot('hero_house', group, houseProceduralFallback, undefined, (glbModel) => {
      const customDoor = findNamedNode(glbModel, ['door_pivot', 'front_door', 'door']);
      if (customDoor) activeDoorPivot = customDoor;
      const customKnocker = findNamedNode(glbModel, ['knocker_pivot', 'door_knocker', 'knocker']);
      if (customKnocker) activeKnockerPivot = customKnocker;
      const customChimney = findNamedNode(glbModel, ['chimney_top', 'flue_top']);
      if (customChimney) {
        glbModel.updateMatrixWorld(true);
        customChimney.getWorldPosition(chimneyTopWorld);
      }
      glbModel.traverse((obj) => {
        if (!(obj as THREE.Mesh).isMesh) return;
        const mats = Array.isArray((obj as THREE.Mesh).material)
          ? ((obj as THREE.Mesh).material as THREE.Material[])
          : [(obj as THREE.Mesh).material as THREE.Material];
        for (const m of mats) {
          if (!m || !(m as THREE.MeshStandardMaterial).isMeshStandardMaterial) continue;
          const std = m as THREE.MeshStandardMaterial;
          if (std.aoMap) {
            std.aoMapIntensity = 0.72;
            std.needsUpdate = true;
          }
          const lname = (std.name || '').toLowerCase();
          if (lname.includes('warmwindow')) glbWarmWindowMats.push(std);
          else if (lname.includes('interior_wall')) glbInteriorWallMats.push(std);
          else if (lname.includes('interior_fire')) glbInteriorFireMats.push(std);
        }
      });
    });

    // Round 3: Replace procedural porch garlands & uniform green ball shrubs with sculpted yard_flora_pack.glb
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
          const sculptedGroup = new THREE.Group();
          sculptedGroup.name = 'porch_flora_sculpted';

          const garlandsNode = pack.getObjectByName('Porch_Garlands_Set');
          if (garlandsNode) {
            sculptedGroup.add(garlandsNode.clone(true));
          }

          const shrubVariants = [
            pack.getObjectByName('Yard_Shrub_A'),
            pack.getObjectByName('Yard_Shrub_B'),
            pack.getObjectByName('Yard_Shrub_C'),
          ].filter((n): n is THREE.Object3D => Boolean(n));

          if (shrubVariants.length > 0) {
            const porchShrubSpecs: Array<[number, number, number, number, number]> = [
              [-4.18, 5.88, 1.04, 0.35, 0],
              [-3.28, 5.94, 0.86, 2.15, 2],
              [-0.18, 5.88, 0.92, 1.12, 1],
              [0.76, 5.94, 1.08, 3.85, 0],
              [1.72, 5.88, 0.88, 5.05, 2],
              [2.68, 5.92, 1.05, 0.72, 1],
              [3.76, 5.88, 0.98, 2.94, 0],
            ];
            porchShrubSpecs.forEach(([sx, sz, sc, ry, vIdx], idx) => {
              const proto = shrubVariants[vIdx % shrubVariants.length];
              const inst = proto.clone(true);
              inst.position.set(sx, 0, sz);
              inst.rotation.y = ry;
              const sy = sc * (0.94 + (idx % 3) * 0.06);
              inst.scale.set(sc * 1.06, sy, sc * 0.98);
              sculptedGroup.add(inst);
            });
          }

          if (sculptedGroup.children.length > 0) {
            group.add(sculptedGroup);
            assetLoader.safelyPruneVisualFallback(porchFloraGroup, group);
          }
        })
    );
  }

  // Interactive state
  let c9Mode: C9LightMode = 'classic';
  let knockerAnim = 0;
  let interiorBoost = 0;
  let activeHouseMood: 'blueHour' | 'midnight' | 'goldenDusk' = 'blueHour';
  let porchMistAlpha = 0.14;
  const porchMistTargetCol = new THREE.Color('#f2a84e');
  const tmpColor = new THREE.Color();
  const c9Modes: C9LightMode[] = ['classic', 'wave', 'twinkle', 'breathe'];

  return {
    group,
    doorHitMesh,
    knockerHitMesh: knockerFallbackHit,
    c9HitMesh,
    chimneyHitMesh,
    chimneyTopWorld,
    doorEntryTarget: new THREE.Vector3(-1.65, 1.72, 4.1),
    setDoorOpenProgress(t: number) {
      activeDoorPivot.rotation.y = -THREE.MathUtils.clamp(t, 0, 1) * 1.48;
    },
    triggerKnockerTap() {
      knockerAnim = 1.0;
    },
    setC9Mode(mode: C9LightMode) {
      c9Mode = mode;
    },
    cycleC9Mode() {
      const idx = (c9Modes.indexOf(c9Mode) + 1) % c9Modes.length;
      c9Mode = c9Modes[idx];
      return c9Mode;
    },
    getC9Mode() {
      return c9Mode;
    },
    setInteriorGlowBoost(boost: number) {
      interiorBoost = boost;
    },
    setAtmosphereMood(mood: 'blueHour' | 'midnight' | 'goldenDusk') {
      activeHouseMood = mood;
    },
    update(dt: number, elapsed: number) {
      // Animate brass door knocker double tap
      if (knockerAnim > 0) {
        knockerAnim = Math.max(0, knockerAnim - dt * 1.7);
        const phase = (1 - knockerAnim) * Math.PI * 4;
        activeKnockerPivot.rotation.x = -Math.abs(Math.sin(phase)) * 0.65 * knockerAnim;
      } else {
        activeKnockerPivot.rotation.x = 0;
      }

      // Subtle living room hearth flicker visible through front bay window
      const flicker = 0.88 + Math.sin(elapsed * 7.2) * 0.08 + Math.sin(elapsed * 13.7) * 0.06 + interiorBoost * 0.35;
      miniFire.scale.set(0.95 + Math.sin(elapsed * 9.5) * 0.12, 0.9 + Math.cos(elapsed * 11.2) * 0.18 + interiorBoost * 0.25, 1);
      roomBackMat.emissiveIntensity = 0.54 * flicker;
      warmWindowMat.emissiveIntensity = 0.94 + interiorBoost * 0.22 + Math.sin(elapsed * 2.1) * 0.03;
      for (const wm of glbWarmWindowMats) {
        wm.emissiveIntensity = 0.85 + interiorBoost * 0.18 + Math.sin(elapsed * 2.1) * 0.03;
      }
      for (const iwm of glbInteriorWallMats) {
        iwm.emissiveIntensity = 0.44 * flicker;
      }
      for (const ifm of glbInteriorFireMats) {
        ifm.emissiveIntensity = 0.95 * flicker;
      }

      // Mood-synced soft winter-air mist around porch lantern & gentle warm snow-bounce pools (< 1.08 bloom safe)
      const targetMist = activeHouseMood === 'midnight' ? 0.17 : activeHouseMood === 'goldenDusk' ? 0.105 : 0.14;
      porchMistTargetCol.set(
        activeHouseMood === 'midnight' ? '#ea9840' : activeHouseMood === 'goldenDusk' ? '#e6a862' : '#f2a84e'
      );
      const mistLerp = Math.min(1, dt * 2.8);
      porchMistAlpha = THREE.MathUtils.lerp(porchMistAlpha, targetMist, mistLerp);
      porchMistMat.color.lerp(porchMistTargetCol, mistLerp);
      const porchBreathe = 1 + Math.sin(elapsed * 2.1) * 0.035;
      porchMistMat.opacity = Math.min(0.18, porchMistAlpha * porchBreathe);
      porchMistHalo.scale.set(4.2 * porchBreathe, 3.4 * porchBreathe, 1);

      porchStepSnowGlowMat.color.copy(porchMistMat.color);
      porchStepSnowGlowMat.opacity = Math.min(0.16, porchMistAlpha * 0.92 * porchBreathe);
      bayWindowSnowGlowMat.color.copy(porchMistMat.color);
      bayWindowSnowGlowMat.opacity = Math.min(
        0.18,
        (porchMistAlpha * 0.98 + interiorBoost * 0.035) * (0.96 + Math.sin(elapsed * 6.4) * 0.03)
      );

      // Update C9 bulbs according to chosen mode (crisp jewel-like glass bulbs below bloom blowout)
      for (let i = 0; i < bulbBaseColors.length; i++) {
        let mul = 1.28;
        if (c9Mode === 'classic') {
          mul = 1.26 + Math.sin(elapsed * 2.2 + i * 0.45) * 0.12;
        } else if (c9Mode === 'wave') {
          mul = 0.48 + 1.05 * (0.5 + 0.5 * Math.sin(elapsed * 4.4 - i * 0.42));
        } else if (c9Mode === 'twinkle') {
          const spark = Math.pow(0.5 + 0.5 * Math.sin(elapsed * 5.8 + i * 2.31), 4);
          mul = 0.45 + spark * 1.35;
        } else {
          // Warm golden breathe
          mul = 0.82 + 0.62 * (0.5 + 0.5 * Math.sin(elapsed * 1.85));
        }
        tmpColor.copy(bulbBaseColors[i]);
        if (c9Mode === 'breathe') {
          tmpColor.lerp(C9_COLORS[1], 0.68);
        }
        tmpColor.multiplyScalar(mul);
        c9Inst.setColorAt(i, tmpColor);
      }
      if (c9Inst.instanceColor) c9Inst.instanceColor.needsUpdate = true;
    },
  };
}
