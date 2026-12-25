import * as THREE from 'three';
import type { ProceduralTextureLibrary } from '../../materials/ProceduralTextures';
import { findNamedNode, type AssetLoader } from '../../core/AssetLoader';
import {
  createLoftedSurfaceGeometry,
  createOrganicSnowballGeometry,
  createTaperedBranchGeometry,
} from '../geometry/HighDetailBuilders';

export interface VintageCarHandles {
  group: THREE.Group;
  hitMesh: THREE.Object3D;
  exhaustWorldPos: THREE.Vector3;
  taillightLight: THREE.PointLight;
  toggleIgnition: () => boolean;
  isHeadlightsOn: () => boolean;
  triggerHornFlash: () => void;
  triggerSnowballHit: () => void;
  update: (dt: number, elapsed: number) => void;
}

/**
 * Generates an automotive cross-section ring (16 smooth points clockwise around X/Y)
 * for multi-station lofting of the sculpted 1956 American two-tone sedan body!
 */
function makeCarRing(
  halfW: number,
  botY: number,
  beltY: number,
  fenderY: number,
  deckY: number,
  tumblehome = 0.08
): Array<[number, number]> {
  const wBot = halfW * 0.9;
  const wMid = halfW;
  const wBelt = halfW * (1 - tumblehome * 0.45);
  const wFender = halfW * (1 - tumblehome);
  const wCrown = halfW * 0.56;
  return [
    [0, botY],
    [wBot * 0.58, botY],
    [wBot, botY + 0.06],
    [wMid, (botY + beltY) * 0.5],
    [wBelt, beltY],
    [wFender, fenderY],
    [wCrown, deckY],
    [0, deckY + 0.025],
    [-wCrown, deckY],
    [-wFender, fenderY],
    [-wBelt, beltY],
    [-wMid, (botY + beltY) * 0.5],
    [-wBot, botY + 0.06],
    [-wBot * 0.58, botY],
  ];
}

/**
 * High-Detail Sculpted 1956 Two-Tone Burgundy & Ivory American Classic Sedan (Fairlane / Bel Air inspired)
 * Built with parametric multi-station lofted automotive bodywork, chrome grille & bumper guards,
 * sweeping side trim spears, curved panoramic greenhouse with interior silhouettes & organic drifted snow.
 */
export function buildVintageCar(
  textures: ProceduralTextureLibrary,
  assetLoader?: AssetLoader
): VintageCarHandles {
  const group = new THREE.Group();
  group.name = 'vintage_sedan_1956';

  // Positioned gracefully on the right icy driveway showing sleek two-tone side & glowing tailfins
  group.position.set(6.85, 0.04, 6.45);
  group.rotation.y = Math.PI + 0.44;

  const snowPBR = textures.getSnowPBR(1.5, 1.5);
  const redGlow = textures.getSoftGlowSprite('rgba(255,95,82,1)', 'rgba(255,35,35,0.36)');
  const headlightGlow = textures.getSoftGlowSprite('rgba(255,244,205,1)', 'rgba(255,204,112,0.34)');

  const burgundyMat = new THREE.MeshPhysicalMaterial({
    color: '#6b111b',
    roughness: 0.16,
    metalness: 0.36,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    envMapIntensity: 1.45,
  });

  const creamMat = new THREE.MeshPhysicalMaterial({
    color: '#f3e5c8',
    roughness: 0.2,
    metalness: 0.14,
    clearcoat: 0.95,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.25,
  });

  const chromeMat = new THREE.MeshStandardMaterial({
    color: '#f4f7fc',
    metalness: 0.98,
    roughness: 0.06,
    envMapIntensity: 1.65,
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: '#142234',
    roughness: 0.06,
    metalness: 0.12,
    transparent: true,
    opacity: 0.78,
    clearcoat: 1.0,
    envMapIntensity: 1.5,
  });

  const snowMat = new THREE.MeshStandardMaterial({
    map: snowPBR.map,
    bumpMap: snowPBR.bumpMap,
    bumpScale: 0.03,
    roughness: 0.74,
  });
  if (assetLoader) {
    void assetLoader.upgradeMaterialWithPBR(snowMat, 'snow', {
      repeatX: 1.5,
      repeatY: 1.5,
      normalScale: 0.42,
      roughness: 0.72,
      colorTint: '#f2f7ff',
      envMapIntensity: 0.8,
    });
  }

  const rubberMat = new THREE.MeshStandardMaterial({ color: '#15171c', roughness: 0.88 });
  const whitewallMat = new THREE.MeshStandardMaterial({ color: '#f0f3f7', roughness: 0.46 });
  const darkInteriorMat = new THREE.MeshStandardMaterial({ color: '#2b1815', roughness: 0.82 });

  // Local car space: +Z = front (hood), -Z = rear (tailfins facing viewer!)
  const bodyGroup = new THREE.Group();
  group.add(bodyGroup);

  const proceduralFallback = new THREE.Group();
  proceduralFallback.name = 'vintage_car_procedural_fallback';
  bodyGroup.add(proceduralFallback);

  // 1. Multi-station Smooth Lofted Lower Burgundy Body Hull (curved hood, waist & sweeping rear deck!)
  const lowerStations = [
    { z: -2.44, ring: makeCarRing(0.86, 0.36, 0.76, 0.95, 0.86, 0.14) }, // sculpted rear tail apron
    { z: -2.18, ring: makeCarRing(0.97, 0.34, 0.8, 1.04, 0.96, 0.09) }, // rear tailfin swell
    { z: -1.45, ring: makeCarRing(0.99, 0.33, 0.82, 1.02, 1.01, 0.08) }, // rear wheel arch crest
    { z: -0.7, ring: makeCarRing(0.97, 0.33, 0.8, 1.0, 1.01, 0.09) }, // rear door waist
    { z: 0.35, ring: makeCarRing(0.97, 0.33, 0.8, 1.01, 1.02, 0.09) }, // front door waist
    { z: 1.15, ring: makeCarRing(0.99, 0.34, 0.83, 1.04, 1.04, 0.08) }, // cowl & front fender shoulder
    { z: 1.98, ring: makeCarRing(0.96, 0.35, 0.8, 0.99, 0.98, 0.1) }, // sweeping front hood taper
    { z: 2.38, ring: makeCarRing(0.87, 0.38, 0.74, 0.9, 0.85, 0.16) }, // rounded front nose
    { z: 2.48, ring: makeCarRing(0.74, 0.44, 0.64, 0.76, 0.72, 0.22) }, // chrome grille brow cap
  ];
  const lowerHull = new THREE.Mesh(createLoftedSurfaceGeometry(lowerStations, true), burgundyMat);
  lowerHull.castShadow = true;
  lowerHull.receiveShadow = true;
  proceduralFallback.add(lowerHull);

  // 2. Sculpted Two-Tone Ivory Upper Deck Sweep (signature 1956 Fairlane contrast band!)
  const upperStations = [
    { z: -2.4, ring: makeCarRing(0.87, 0.74, 0.84, 0.97, 0.88, 0.12) },
    { z: -2.14, ring: makeCarRing(0.985, 0.77, 0.88, 1.055, 0.975, 0.08) },
    { z: -1.3, ring: makeCarRing(1.005, 0.79, 0.9, 1.035, 1.025, 0.07) },
    { z: 0.1, ring: makeCarRing(0.985, 0.78, 0.89, 1.025, 1.035, 0.08) },
    { z: 1.25, ring: makeCarRing(1.0, 0.8, 0.91, 1.05, 1.05, 0.07) },
    { z: 2.02, ring: makeCarRing(0.965, 0.77, 0.88, 1.0, 0.99, 0.09) },
    { z: 2.36, ring: makeCarRing(0.86, 0.73, 0.82, 0.91, 0.865, 0.15) },
  ];
  const upperSweep = new THREE.Mesh(createLoftedSurfaceGeometry(upperStations, true), creamMat);
  upperSweep.castShadow = true;
  upperSweep.receiveShadow = true;
  proceduralFallback.add(upperSweep);

  // 3. Signature 1956 Sweeping Chrome Side Spear Moldings + Sculpted Rocket Tailfins
  for (const s of [-1, 1]) {
    // Sweeping Z-spear side chrome trim
    const spearCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(s * 0.95, 0.88, 2.26),
      new THREE.Vector3(s * 1.005, 0.86, 1.1),
      new THREE.Vector3(s * 0.99, 0.81, 0.12),
      new THREE.Vector3(s * 1.0, 0.76, -0.52),
      new THREE.Vector3(s * 1.005, 0.77, -1.65),
      new THREE.Vector3(s * 0.96, 0.82, -2.35),
    ]);
    proceduralFallback.add(new THREE.Mesh(createTaperedBranchGeometry(spearCurve, 0.022, 0.016, 22, 6, true), chromeMat));

    // Raised sculpted rear tailfin blade with chrome crest
    const finShape = new THREE.Shape();
    finShape.moveTo(-2.46, 0.82);
    finShape.lineTo(-1.18, 0.96);
    finShape.quadraticCurveTo(-1.62, 1.15, -2.38, 1.18);
    finShape.quadraticCurveTo(-2.52, 1.02, -2.46, 0.82);
    finShape.closePath();
    const finGeo = new THREE.ExtrudeGeometry(finShape, {
      depth: 0.14,
      bevelEnabled: true,
      bevelThickness: 0.03,
      bevelSize: 0.025,
      bevelSegments: 3,
    });
    finGeo.rotateY(-Math.PI / 2);
    const finMesh = new THREE.Mesh(finGeo, creamMat);
    finMesh.position.set(s > 0 ? 0.96 : -0.82, 0, 0);
    finMesh.castShadow = true;
    proceduralFallback.add(finMesh);

    const finCrestCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(s * 0.89, 1.03, -1.28),
      new THREE.Vector3(s * 0.9, 1.17, -1.9),
      new THREE.Vector3(s * 0.89, 1.18, -2.42),
    ]);
    proceduralFallback.add(new THREE.Mesh(createTaperedBranchGeometry(finCrestCurve, 0.02, 0.024, 10, 6, true), chromeMat));

    // Chrome hooded front headlight bezel brow
    const brow = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.175, 0.24, 16, 1, true), chromeMat);
    brow.rotation.x = Math.PI / 2;
    brow.position.set(s * 0.72, 0.84, 2.38);
    proceduralFallback.add(brow);

    // Chrome door handles & round side-view mirror
    for (const hz of [0.22, -0.58]) {
      const handle = new THREE.Mesh(new THREE.CapsuleGeometry(0.016, 0.12, 4, 6), chromeMat);
      handle.rotation.x = Math.PI / 2;
      handle.position.set(s * 0.99, 0.92, hz);
      proceduralFallback.add(handle);
    }
    const mirrorStem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.016, 0.13, 6), chromeMat);
    mirrorStem.position.set(s * 0.96, 1.07, 0.66);
    mirrorStem.rotation.z = -s * 0.45;
    const mirrorHead = new THREE.Mesh(new THREE.SphereGeometry(0.052, 10, 8), chromeMat);
    mirrorHead.scale.set(1, 1, 0.45);
    mirrorHead.position.set(s * 1.02, 1.12, 0.65);
    proceduralFallback.add(mirrorStem, mirrorHead);
  }

  // 4. Panoramic 1956 Wrap-Around Greenhouse + Chrome Pillars + Interior Seat & Steering Wheel Silhouette
  const cabinStations = [
    { z: -1.32, ring: makeCarRing(0.76, 1.02, 1.12, 1.24, 1.26, 0.18) },
    { z: -0.9, ring: makeCarRing(0.8, 1.02, 1.32, 1.56, 1.59, 0.14) },
    { z: -0.15, ring: makeCarRing(0.82, 1.02, 1.38, 1.62, 1.66, 0.12) },
    { z: 0.52, ring: makeCarRing(0.8, 1.02, 1.35, 1.58, 1.62, 0.13) },
    { z: 1.04, ring: makeCarRing(0.78, 1.02, 1.12, 1.22, 1.24, 0.16) },
  ];
  const cabinGlass = new THREE.Mesh(createLoftedSurfaceGeometry(cabinStations, true), glassMat);
  proceduralFallback.add(cabinGlass);

  // Interior bench seat backs & vintage thin steering wheel (visible through glossy windshield!)
  const frontBench = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.44, 0.24), darkInteriorMat);
  frontBench.position.set(0, 1.16, -0.02);
  const rearBench = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.46, 0.26), darkInteriorMat);
  rearBench.position.set(0, 1.18, -0.78);
  const steeringWheel = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.018, 6, 16), chromeMat);
  steeringWheel.position.set(0.36, 1.22, 0.56);
  steeringWheel.rotation.x = 0.45;
  proceduralFallback.add(frontBench, rearBench, steeringWheel);

  // Curved Burgundy Roof Cap crowning greenhouse with chrome drip rails
  const roofStations = [
    { z: -0.92, ring: makeCarRing(0.75, 1.48, 1.56, 1.61, 1.63, 0.16) },
    { z: -0.15, ring: makeCarRing(0.78, 1.5, 1.6, 1.66, 1.69, 0.14) },
    { z: 0.56, ring: makeCarRing(0.76, 1.49, 1.57, 1.63, 1.66, 0.15) },
  ];
  const roofCap = new THREE.Mesh(createLoftedSurfaceGeometry(roofStations, true), burgundyMat);
  roofCap.castShadow = true;
  proceduralFallback.add(roofCap);

  // Chrome A/B/C window pillars & twin windshield wipers (tucked cleanly beneath curved roof cap!)
  for (const s of [-1, 1]) {
    const aPillar = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.52, 6), chromeMat);
    aPillar.position.set(s * 0.7, 1.28, 0.72);
    aPillar.rotation.x = -0.56;
    aPillar.rotation.z = s * 0.16;
    const bPillar = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.48, 0.06), chromeMat);
    bPillar.position.set(s * 0.74, 1.27, -0.1);
    const cPillar = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.42, 0.14), burgundyMat);
    cPillar.position.set(s * 0.7, 1.26, -0.94);
    cPillar.rotation.x = 0.52;
    const wiper = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.016, 0.016), chromeMat);
    wiper.position.set(s * 0.34, 1.07, 0.99);
    wiper.rotation.z = 0.18;
    proceduralFallback.add(aPillar, bPillar, cPillar, wiper);
  }

  // 5. Iconic 1956 Front Chrome Egg-Crate Grille, Hood Ornament, Curved Bumpers & Bumper Guards
  const grilleRecess = new THREE.Mesh(
    new THREE.BoxGeometry(1.36, 0.24, 0.08),
    new THREE.MeshStandardMaterial({ color: '#1b1d22', roughness: 0.75 })
  );
  grilleRecess.position.set(0, 0.62, 2.44);
  proceduralFallback.add(grilleRecess);
  for (let gx = -5; gx <= 5; gx++) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.22, 0.06), chromeMat);
    bar.position.set(gx * 0.115, 0.62, 2.46);
    proceduralFallback.add(bar);
  }
  const grilleCenterBar = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.045, 0.08), chromeMat);
  grilleCenterBar.position.set(0, 0.62, 2.48);
  const hoodOrnament = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.26, 8), chromeMat);
  hoodOrnament.rotation.x = Math.PI / 2 - 0.14;
  hoodOrnament.position.set(0, 0.99, 2.15);
  proceduralFallback.add(grilleCenterBar, hoodOrnament);

  // Curved wrap-around front & rear chrome bumpers + dual Dagmar bumper guards + vintage 1956 plate
  for (const [bz, dir] of [
    [2.5, 1],
    [-2.48, -1],
  ] as const) {
    const bCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.92, 0.43, bz - dir * 0.24),
      new THREE.Vector3(-0.74, 0.43, bz + dir * 0.04),
      new THREE.Vector3(0, 0.43, bz + dir * 0.09),
      new THREE.Vector3(0.74, 0.43, bz + dir * 0.04),
      new THREE.Vector3(0.92, 0.43, bz - dir * 0.24),
    ]);
    proceduralFallback.add(new THREE.Mesh(createTaperedBranchGeometry(bCurve, 0.062, 0.062, 20, 12, true), chromeMat));

    for (const gx of [-0.52, 0.52]) {
      const guard = new THREE.Mesh(new THREE.CapsuleGeometry(0.048, 0.16, 6, 10), chromeMat);
      guard.position.set(gx, 0.47, bz + dir * 0.1);
      proceduralFallback.add(guard);
    }
  }

  const plate = new THREE.Mesh(
    new THREE.BoxGeometry(0.36, 0.16, 0.02),
    new THREE.MeshStandardMaterial({ color: '#e8c456', roughness: 0.42, metalness: 0.2 })
  );
  plate.position.set(0, 0.52, -2.52);
  proceduralFallback.add(plate);

  // 6. Sculpted Organic Snow Blankets Nestled Flush onto Roof, Trunk & Hood
  const roofSnow = new THREE.Mesh(createOrganicSnowballGeometry(0.76, 20, 12, 0.045, 1.2), snowMat);
  roofSnow.scale.set(0.92, 0.12, 1.04);
  roofSnow.position.set(0, 1.635, -0.14);
  const trunkSnow = new THREE.Mesh(createOrganicSnowballGeometry(0.68, 16, 10, 0.05, 2.7), snowMat);
  trunkSnow.scale.set(0.92, 0.095, 0.78);
  trunkSnow.position.set(0, 0.975, -1.76);
  const hoodSnow = new THREE.Mesh(createOrganicSnowballGeometry(0.74, 16, 10, 0.045, 4.1), snowMat);
  hoodSnow.scale.set(0.9, 0.09, 0.9);
  hoodSnow.position.set(0, 1.005, 1.52);
  proceduralFallback.add(roofSnow, trunkSnow, hoodSnow);

  // 7. 4 Classic Wide-Whitewall Tires with Recessed Dark Wheel Wells & Ribbed Chrome Dish Hubcaps
  const wheelCoords: Array<[number, number, number]> = [
    [-0.95, 0.36, 1.44],
    [0.95, 0.36, 1.44],
    [-0.95, 0.36, -1.36],
    [0.95, 0.36, -1.36],
  ];
  for (const [wx, wy, wz] of wheelCoords) {
    const wGroup = new THREE.Group();
    wGroup.position.set(wx, wy, wz);
    const sideSign = Math.sign(wx);

    // Dark recessed wheel well liner behind tire
    const well = new THREE.Mesh(new THREE.CylinderGeometry(0.41, 0.41, 0.18, 18), rubberMat);
    well.rotation.z = Math.PI / 2;
    well.position.x = -sideSign * 0.06;
    wGroup.add(well);

    const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.24, 24), rubberMat);
    tire.rotation.z = Math.PI / 2;
    tire.castShadow = true;
    wGroup.add(tire);

    const whitewall = new THREE.Mesh(new THREE.CylinderGeometry(0.275, 0.275, 0.032, 22), whitewallMat);
    whitewall.rotation.z = Math.PI / 2;
    whitewall.position.x = sideSign * 0.115;
    wGroup.add(whitewall);

    const chromeRing = new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.018, 8, 20), chromeMat);
    chromeRing.rotation.y = Math.PI / 2;
    chromeRing.position.x = sideSign * 0.132;
    wGroup.add(chromeRing);

    const hubcap = new THREE.Mesh(new THREE.SphereGeometry(0.175, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), chromeMat);
    hubcap.rotation.z = -sideSign * (Math.PI / 2);
    hubcap.scale.set(1, 0.34, 1);
    hubcap.position.x = sideSign * 0.125;
    wGroup.add(hubcap);

    proceduralFallback.add(wGroup);
  }

  // Chrome exhaust pipe
  const tailpipe = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.38, 10), chromeMat);
  tailpipe.rotation.x = Math.PI / 2;
  tailpipe.position.set(-0.56, 0.3, -2.52);
  proceduralFallback.add(tailpipe);

  // 8. Twin Crisp Glowing Ruby-Red Rocket Taillights (preserved even when vintage_car.glb drops in!)
  const tailMat = new THREE.MeshStandardMaterial({
    color: '#ff2b24',
    emissive: '#ff1e16',
    emissiveIntensity: 2.35,
    roughness: 0.1,
  });
  const tailHalos: THREE.Sprite[] = [];
  for (const s of [-0.88, 0.88]) {
    const tailBezel = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.022, 8, 16), chromeMat);
    tailBezel.position.set(s, 1.03, -2.47);
    proceduralFallback.add(tailBezel);

    const lens = new THREE.Mesh(new THREE.SphereGeometry(0.088, 12, 10), tailMat);
    lens.scale.set(1, 1, 0.65);
    lens.position.set(s, 1.03, -2.48);
    proceduralFallback.add(lens);

    const halo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: redGlow,
        color: '#ff342c',
        transparent: true,
        opacity: 0.75,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    halo.position.set(s, 1.03, -2.56);
    halo.scale.set(0.95, 0.95, 1);
    bodyGroup.add(halo);
    tailHalos.push(halo);
  }

  const taillightLight = new THREE.PointLight('#ff2e24', 5.8, 8.2, 1.75);
  taillightLight.position.set(0, 0.88, -2.9);
  bodyGroup.add(taillightLight);

  // 9. Dual Warm Tungsten Headlights + Subtle Volumetric Snow Cones
  const headMat = new THREE.MeshStandardMaterial({
    color: '#fff4d4',
    emissive: '#ffd27a',
    emissiveIntensity: 2.6,
    roughness: 0.1,
  });
  const beamMat = new THREE.MeshBasicMaterial({
    color: '#ffe09c',
    transparent: true,
    opacity: 0.11,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const headHalos: THREE.Sprite[] = [];
  const headBeams: THREE.Mesh[] = [];

  for (const s of [-0.72, 0.72]) {
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.118, 12, 10), headMat);
    bulb.scale.set(1, 1, 0.45);
    bulb.position.set(s, 0.84, 2.45);
    proceduralFallback.add(bulb);

    const hHalo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: headlightGlow,
        color: '#ffe09c',
        transparent: true,
        opacity: 0.65,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    hHalo.position.set(s, 0.84, 2.52);
    hHalo.scale.set(1.15, 1.15, 1);
    bodyGroup.add(hHalo);
    headHalos.push(hHalo);

    const beamGeo = new THREE.ConeGeometry(1.15, 4.8, 16, 1, true);
    beamGeo.translate(0, -2.4, 0);
    beamGeo.rotateX(-Math.PI / 2);
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.set(s, 0.84, 2.5);
    beam.rotation.x = 0.08;
    bodyGroup.add(beam);
    headBeams.push(beam);
  }

  // Subtle snow-bounce reflection pools under headlights & ruby taillights so sedan grounds seamlessly on snow driveway
  const headSnowPoolMat = new THREE.MeshBasicMaterial({
    map: headlightGlow,
    color: '#f2c87e',
    transparent: true,
    opacity: 0.14,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const headSnowPool = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 4.6), headSnowPoolMat);
  headSnowPool.rotation.x = -Math.PI / 2;
  headSnowPool.position.set(0, 0.022, 4.25);
  headSnowPool.renderOrder = 2;
  bodyGroup.add(headSnowPool);

  const tailSnowPoolMat = new THREE.MeshBasicMaterial({
    map: redGlow,
    color: '#e63c34',
    transparent: true,
    opacity: 0.12,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const tailSnowPool = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 2.8), tailSnowPoolMat);
  tailSnowPool.rotation.x = -Math.PI / 2;
  tailSnowPool.position.set(0, 0.022, -3.55);
  tailSnowPool.renderOrder = 2;
  bodyGroup.add(tailSnowPool);

  const hitMesh = new THREE.Mesh(
    new THREE.BoxGeometry(2.3, 1.75, 5.2),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitMesh.position.set(0, 0.9, 0);
  bodyGroup.add(hitMesh);

  group.updateMatrixWorld(true);
  const exhaustWorldPos = new THREE.Vector3(-0.56, 0.3, -2.68).applyMatrix4(group.matrixWorld);

  // Dynamically driven emissive materials from mounted vintage_car.glb lenses
  const glbHeadMats: THREE.MeshStandardMaterial[] = [];
  const glbTailMats: THREE.MeshStandardMaterial[] = [];

  if (assetLoader) {
    void assetLoader.mountModelSlot('vintage_car', bodyGroup, proceduralFallback, undefined, (glb) => {
      group.updateMatrixWorld(true);
      const tmpWorld = new THREE.Vector3();

      // 1. Align Exhaust_Tip world position for cold winter exhaust mist
      const exhaustNode = findNamedNode(glb, ['exhaust_tip', 'exhaust']);
      if (exhaustNode) {
        exhaustNode.getWorldPosition(exhaustWorldPos);
      }

      // 2. Align Dual Warm Tungsten Headlight Halos & Volumetric Snow Cones to exact GLB lenses
      const headNodes = [
        findNamedNode(glb, ['headlight_l']),
        findNamedNode(glb, ['headlight_r']),
      ];
      headNodes.forEach((node, idx) => {
        if (!node) return;
        node.getWorldPosition(tmpWorld);
        const localPos = bodyGroup.worldToLocal(tmpWorld.clone());
        if (headHalos[idx]) {
          headHalos[idx].position.set(localPos.x, localPos.y, localPos.z + 0.05);
          headHalos[idx].scale.set(1.02, 1.02, 1);
        }
        if (headBeams[idx]) {
          headBeams[idx].position.set(localPos.x, localPos.y, localPos.z + 0.02);
        }
      });

      // 3. Align Ruby-Red Rocket Taillight Halos & Rear PointLight to exact GLB tailfins
      const tailNodes = [
        findNamedNode(glb, ['taillight_l']),
        findNamedNode(glb, ['taillight_r']),
      ];
      let tailCount = 0;
      const tailAvg = new THREE.Vector3();
      tailNodes.forEach((node, idx) => {
        if (!node) return;
        node.getWorldPosition(tmpWorld);
        const localPos = bodyGroup.worldToLocal(tmpWorld.clone());
        if (tailHalos[idx]) {
          tailHalos[idx].position.set(localPos.x, localPos.y, localPos.z - 0.05);
          tailHalos[idx].scale.set(0.86, 0.86, 1);
        }
        tailAvg.add(localPos);
        tailCount++;
      });
      if (tailCount > 0) {
        tailAvg.multiplyScalar(1 / tailCount);
        taillightLight.position.set(tailAvg.x, tailAvg.y - 0.06, tailAvg.z - 0.42);
      }

      // 4. Bind real GLB lens materials for live ignition/horn pulsing + upgrade snow drifts with real snow PBR!
      glb.traverse((obj) => {
        if (!(obj as THREE.Mesh).isMesh) return;
        const mesh = obj as THREE.Mesh;
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const rawMat of mats) {
          if (!rawMat) continue;
          const mName = (rawMat.name || '').toLowerCase();
          const std = rawMat as THREE.MeshStandardMaterial;

          if (mName.includes('headlight')) {
            glbHeadMats.push(std);
            std.emissiveIntensity = 2.4;
          } else if (mName.includes('taillight')) {
            glbTailMats.push(std);
            std.emissiveIntensity = 2.6;
          } else if (mName.includes('snow')) {
            void assetLoader.upgradeMaterialWithPBR(std, 'snow', {
              repeatX: 1.8,
              repeatY: 1.8,
              normalScale: 0.46,
              roughness: 0.74,
              colorTint: '#eff6ff',
              envMapIntensity: 0.85,
            });
          } else if (mName.includes('chrome')) {
            std.envMapIntensity = 1.75;
          } else if (mName.includes('burgundy')) {
            std.envMapIntensity = 1.5;
          } else if (mName.includes('cream')) {
            std.envMapIntensity = 1.25;
          } else if (mName.includes('glass')) {
            mesh.castShadow = false;
            std.envMapIntensity = 1.65;
            std.depthWrite = false;
          }
        }
      });
    });
  }

  let headlightsOn = true;
  let flashTimer = 0;
  let hazardAlarmTimer = 0;
  let suspensionShake = 0;

  return {
    group,
    hitMesh,
    exhaustWorldPos,
    taillightLight,
    toggleIgnition() {
      headlightsOn = !headlightsOn;
      flashTimer = 1.0;
      return headlightsOn;
    },
    isHeadlightsOn() {
      return headlightsOn;
    },
    triggerHornFlash() {
      flashTimer = 1.0;
    },
    triggerSnowballHit() {
      flashTimer = 1.0;
      hazardAlarmTimer = 2.6;
      suspensionShake = 1.0;
    },
    update(dt: number, elapsed: number) {
      if (suspensionShake > 0) {
        suspensionShake = Math.max(0, suspensionShake - dt * 1.45);
      }
      if (hazardAlarmTimer > 0) {
        hazardAlarmTimer = Math.max(0, hazardAlarmTimer - dt);
      }

      const bounceY =
        suspensionShake > 0
          ? Math.sin((1 - suspensionShake) * Math.PI * 5.5) * 0.036 * suspensionShake * suspensionShake
          : 0;
      const rollZ =
        suspensionShake > 0
          ? Math.sin((1 - suspensionShake) * Math.PI * 4.5) * 0.032 * suspensionShake * suspensionShake
          : 0;
      bodyGroup.position.y = (headlightsOn ? Math.sin(elapsed * 28) * 0.004 : 0) + bounceY;
      bodyGroup.rotation.z = rollZ;

      if (flashTimer > 0) {
        flashTimer = Math.max(0, flashTimer - dt * 1.6);
      }
      const hazardBlink =
        hazardAlarmTimer > 0 ? (Math.sin(elapsed * 20) > 0 ? 1.0 : 0.0) : 0.0;
      const brakePulse =
        flashTimer > 0
          ? 1 + Math.abs(Math.sin(flashTimer * Math.PI * 3)) * 1.15
          : hazardAlarmTimer > 0
          ? 1 + hazardBlink * 1.28
          : 1;

      const tailIntensity = (headlightsOn ? 2.4 : 1.55) * brakePulse;
      tailMat.emissiveIntensity = tailIntensity;
      for (const m of glbTailMats) {
        m.emissiveIntensity = tailIntensity * 1.15;
      }
      taillightLight.intensity = (headlightsOn ? 5.8 : 3.2) * brakePulse;
      tailHalos.forEach((h) => {
        (h.material as THREE.SpriteMaterial).opacity = Math.min(0.95, (headlightsOn ? 0.72 : 0.48) * brakePulse);
      });

      const hazardHeadBoost = hazardAlarmTimer > 0 ? hazardBlink * 2.5 : 0;
      const targetHead = headlightsOn ? 2.6 + hazardHeadBoost * 0.55 : 0.08 + hazardHeadBoost;
      headMat.emissiveIntensity = THREE.MathUtils.lerp(
        headMat.emissiveIntensity,
        targetHead,
        Math.min(1, dt * (hazardAlarmTimer > 0 ? 22 : 8))
      );
      for (const m of glbHeadMats) {
        m.emissiveIntensity = headMat.emissiveIntensity;
      }
      const headLit = headlightsOn || hazardBlink > 0.5;
      beamMat.opacity = THREE.MathUtils.lerp(
        beamMat.opacity,
        headLit ? (hazardBlink > 0.5 ? 0.16 : 0.11) : 0.0,
        Math.min(1, dt * (hazardAlarmTimer > 0 ? 20 : 8))
      );
      headBeams.forEach((b) => {
        b.visible = beamMat.opacity > 0.005;
      });
      headHalos.forEach((h) => {
        (h.material as THREE.SpriteMaterial).opacity = headLit ? (hazardBlink > 0.5 ? 0.88 : 0.66) : 0.0;
      });
      headSnowPoolMat.opacity = THREE.MathUtils.lerp(
        headSnowPoolMat.opacity,
        headLit ? (hazardBlink > 0.5 ? 0.18 : 0.14) : 0.0,
        Math.min(1, dt * (hazardAlarmTimer > 0 ? 18 : 8))
      );
      headSnowPool.visible = headSnowPoolMat.opacity > 0.004;
      tailSnowPoolMat.opacity = Math.min(0.18, (headlightsOn ? 0.12 : 0.075) * brakePulse);
    },
  };
}
