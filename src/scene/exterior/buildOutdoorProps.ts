import * as THREE from 'three';
import type { ProceduralTextureLibrary } from '../../materials/ProceduralTextures';
import { findNamedNode, type AssetLoader } from '../../core/AssetLoader';
import {
  createOrganicSnowballGeometry,
  createPineFrondClusterGeometry,
  createTaperedBranchGeometry,
} from '../geometry/HighDetailBuilders';

export interface OutdoorPropsHandles {
  group: THREE.Group;
  treeHitMesh: THREE.Object3D;
  snowmanNoseHitMesh: THREE.Object3D;
  snowmanBodyHitMesh: THREE.Object3D;
  sledHitMesh: THREE.Object3D;
  mailboxHitMesh: THREE.Object3D;
  lampHitMeshes: THREE.Object3D[];
  cycleTreePattern: () => string;
  triggerTreeSnowShake: () => string;
  triggerSnowmanCheer: () => void;
  triggerSnowmanHit: (angerLevel: 1 | 2 | 3) => void;
  triggerSledSlide: () => void;
  triggerMailboxOpen: () => void;
  triggerLampPulse: () => void;
  triggerLampHit: (lampIndex: number) => void;
  getLampPulseLevel: () => number;
  getSnowmanWorldCenter: (out?: THREE.Vector3) => THREE.Vector3;
  getSnowmanThrowOrigin: (out?: THREE.Vector3) => THREE.Vector3;
  getTreeWorldCenter: (out?: THREE.Vector3) => THREE.Vector3;
  getLampWorldPositions: () => THREE.Vector3[];
  setAtmosphereMood: (mood: 'blueHour' | 'midnight' | 'goldenDusk') => void;
  update: (dt: number, elapsed: number) => void;
}

const TREE_LIGHT_COLORS = [
  new THREE.Color('#ffe08c'),
  new THREE.Color('#ffaa44'),
  new THREE.Color('#ff493d'),
  new THREE.Color('#38c969'),
  new THREE.Color('#ffeec4'),
];

export function buildOutdoorProps(
  textures: ProceduralTextureLibrary,
  assetLoader?: AssetLoader
): OutdoorPropsHandles {
  const group = new THREE.Group();
  group.name = 'outdoor_props_1956';

  const snowPBR = textures.getSnowPBR(2, 2);
  const glowSprite = textures.getSoftGlowSprite();
  const snowMat = new THREE.MeshStandardMaterial({
    color: '#f2f7ff',
    bumpMap: snowPBR.bumpMap,
    bumpScale: 0.032,
    roughness: 0.7,
    emissive: new THREE.Color('#162a48'),
    emissiveIntensity: 0.045,
    envMapIntensity: 0.85,
  });

  // =========================================================================
  // 1. HERO OUTDOOR DOUGLAS FIR / SPRUCE CHRISTMAS TREE (Left Front Yard)
  // =========================================================================
  const treeGroup = new THREE.Group();
  treeGroup.position.set(-6.9, 0, 2.75);

  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.36, 1.35, 10),
    new THREE.MeshStandardMaterial({ color: '#452c1e', roughness: 0.92 })
  );
  trunk.position.y = 0.65;
  trunk.castShadow = true;
  treeGroup.add(trunk);

  // Build lush natural multi-frond Douglas Fir / Spruce tree using high-density crossed pine frond InstancedMesh!
  const pineMat = new THREE.MeshStandardMaterial({
    color: '#133d24',
    roughness: 0.84,
    side: THREE.DoubleSide,
  });
  const boughGeo = createPineFrondClusterGeometry();
  const boughMatrices: THREE.Matrix4[] = [];
  const snowTipMatrices: THREE.Matrix4[] = [];
  const dummy = new THREE.Object3D();

  const tierCount = 13;
  for (let t = 0; t < tierCount; t++) {
    const u = t / (tierCount - 1);
    const y = 0.96 + u * 4.78;
    const radius = THREE.MathUtils.lerp(2.02, 0.22, Math.pow(u, 0.86));
    const boughsInTier = Math.max(6, Math.round(24 - u * 15));

    // Recessed inner core cone keeps central silhouette opaque without looking like a low-poly cone
    if (t % 2 === 0) {
      const core = new THREE.Mesh(new THREE.ConeGeometry(radius * 0.56, 1.2 - u * 0.35, 10), pineMat);
      core.position.y = y + 0.14;
      core.castShadow = true;
      core.receiveShadow = true;
      treeGroup.add(core);
    }

    for (let b = 0; b < boughsInTier; b++) {
      const ang = (b / boughsInTier) * Math.PI * 2 + t * 0.68 + ((b % 3) - 1) * 0.08;
      const r = radius * (0.28 + ((b + t) % 3) * 0.1);
      dummy.position.set(Math.cos(ang) * r, y - 0.08 + ((b % 2) - 0.5) * 0.1, Math.sin(ang) * r);
      dummy.rotation.set(-0.12 - u * 0.16, -ang + Math.PI / 2, ((b % 3) - 1) * 0.12);
      const sc = THREE.MathUtils.lerp(1.48, 0.42, Math.pow(u, 0.85));
      dummy.scale.set(sc * 1.12, sc, sc * 1.05);
      dummy.updateMatrix();
      boughMatrices.push(dummy.matrix.clone());

      // Pillowed snow clumps resting atop outer spruce bough tips
      if ((b + t) % 3 === 0) {
        dummy.position.set(Math.cos(ang) * radius * 0.72, y + 0.04, Math.sin(ang) * radius * 0.72);
        dummy.rotation.set(0, ang, 0);
        dummy.scale.set(sc * 0.56, sc * 0.22, sc * 0.46);
        dummy.updateMatrix();
        snowTipMatrices.push(dummy.matrix.clone());
      }
    }
  }

  const boughInst = new THREE.InstancedMesh(boughGeo, pineMat, boughMatrices.length);
  boughInst.castShadow = true;
  boughInst.receiveShadow = true;
  boughMatrices.forEach((m, i) => boughInst.setMatrixAt(i, m));
  boughInst.instanceMatrix.needsUpdate = true;
  treeGroup.add(boughInst);

  const snowTipInst = new THREE.InstancedMesh(
    createOrganicSnowballGeometry(0.28, 8, 6, 0.08, 3.1),
    snowMat,
    snowTipMatrices.length
  );
  snowTipMatrices.forEach((m, i) => snowTipInst.setMatrixAt(i, m));
  snowTipInst.instanceMatrix.needsUpdate = true;
  treeGroup.add(snowTipInst);

  // 144 Outdoor Tree Fairy Bulbs (InstancedMesh, 4 animated patterns — refined petite anti-bloom bulbs!)
  const bulbCount = 144;
  const bulbInst = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.03, 7, 7),
    new THREE.MeshBasicMaterial({ color: '#ffffff' }),
    bulbCount
  );
  const bulbBaseColors: THREE.Color[] = [];
  const bulbHeights: number[] = [];
  const bulbAngles: number[] = [];

  for (let i = 0; i < bulbCount; i++) {
    const u = i / (bulbCount - 1);
    const y = 0.78 + u * 4.92;
    const bellEnv = 2.06 * Math.pow(Math.max(0.001, 1 - Math.pow(u, 0.94)), 0.86) + 0.14 * Math.sin(u * Math.PI) * (1 - 0.35 * u);
    const rad = Math.max(0.12, bellEnv * 0.99) + Math.sin(i * 4.7) * 0.04;
    const ang = u * Math.PI * 19.5 + (i % 3) * 0.3;
    dummy.position.set(Math.cos(ang) * rad, y, Math.sin(ang) * rad);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(0.85 + (i % 3) * 0.14);
    dummy.updateMatrix();
    bulbInst.setMatrixAt(i, dummy.matrix);

    const col = TREE_LIGHT_COLORS[i % TREE_LIGHT_COLORS.length].clone();
    bulbBaseColors.push(col);
    bulbHeights.push(u);
    bulbAngles.push(ang);
    bulbInst.setColorAt(i, col.clone().multiplyScalar(0.92));
  }
  bulbInst.instanceMatrix.needsUpdate = true;
  if (bulbInst.instanceColor) bulbInst.instanceColor.needsUpdate = true;
  treeGroup.add(bulbInst);

  // Glossy metallic red & gold ornaments (InstancedMesh)
  const ornCount = 38;
  const ornMat = new THREE.MeshStandardMaterial({ color: '#ffffff', metalness: 0.78, roughness: 0.16 });
  const ornInst = new THREE.InstancedMesh(new THREE.SphereGeometry(0.095, 10, 10), ornMat, ornCount);
  const ornPalette = [new THREE.Color('#c82028'), new THREE.Color('#e6b64c'), new THREE.Color('#f0ede4')];
  for (let i = 0; i < ornCount; i++) {
    const u = 0.08 + (i / ornCount) * 0.8;
    const y = 1.1 + u * 4.4;
    const rad = THREE.MathUtils.lerp(1.88, 0.3, u);
    const ang = i * 2.39996;
    dummy.position.set(Math.cos(ang) * rad, y, Math.sin(ang) * rad);
    dummy.scale.setScalar(0.85 + (i % 3) * 0.16);
    dummy.updateMatrix();
    ornInst.setMatrixAt(i, dummy.matrix);
    ornInst.setColorAt(i, ornPalette[i % ornPalette.length]);
  }
  ornInst.instanceMatrix.needsUpdate = true;
  if (ornInst.instanceColor) ornInst.instanceColor.needsUpdate = true;
  treeGroup.add(ornInst);

  // 3D Faceted Antique Brass Treetop Star (10 front + 10 back faceted ridges + conical brass sleeve seated on Y=6.0m)
  const buildFacetedBrassStarGeometry = (outerR: number, innerR: number, ridgeDepth: number): THREE.BufferGeometry => {
    const ringPts: [number, number][] = [];
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const a = (i * Math.PI) / 5 + Math.PI / 2;
      ringPts.push([Math.cos(a) * r, Math.sin(a) * r]);
    }
    const positions: number[] = [];
    const pushTri = (a: [number, number, number], b: [number, number, number], c: [number, number, number]) => {
      positions.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    };
    const frontApex: [number, number, number] = [0, 0, ridgeDepth];
    const backApex: [number, number, number] = [0, 0, -ridgeDepth];
    for (let i = 0; i < 10; i++) {
      const p0 = ringPts[i];
      const p1 = ringPts[(i + 1) % 10];
      const v0: [number, number, number] = [p0[0], p0[1], 0];
      const v1: [number, number, number] = [p1[0], p1[1], 0];
      // Front face (+Z outward normal via CCW winding)
      pushTri(frontApex, v0, v1);
      // Back face (-Z outward normal via reversed winding)
      pushTri(backApex, v1, v0);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.computeVertexNormals();
    return geo;
  };

  const starTopper = new THREE.Group();
  starTopper.name = 'outdoor_tree_brass_star_topper';
  starTopper.position.set(0, 6.0, 0); // Seated directly on christmas_tree_outdoor crown (targetHeight = 6.0m)
  starTopper.rotation.y = 0.34; // Angled gently toward the front yard hero camera

  const brassStarMat = new THREE.MeshStandardMaterial({
    color: '#e6c068',
    metalness: 0.84,
    roughness: 0.26,
    emissive: new THREE.Color('#ffb84d'),
    emissiveIntensity: 0.88, // Strictly below exterior Bloom threshold (1.08)
    envMapIntensity: 1.25,
  });

  const brassSleeveMat = new THREE.MeshStandardMaterial({
    color: '#cfa652',
    metalness: 0.86,
    roughness: 0.30,
    emissive: new THREE.Color('#d99434'),
    emissiveIntensity: 0.34,
    envMapIntensity: 1.15,
  });

  // Short tapered antique brass conical sleeve deeply seated over the treetop tip (Y ∈ [5.86, 6.10], zero floating)
  const starSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.072, 0.24, 18), brassSleeveMat);
  starSleeve.position.y = -0.02;
  starSleeve.castShadow = true;
  starTopper.add(starSleeve);

  // Turned decorative brass collar rings at sleeve base & neck
  const sleeveBaseRing = new THREE.Mesh(new THREE.TorusGeometry(0.070, 0.011, 10, 20), brassSleeveMat);
  sleeveBaseRing.rotation.x = Math.PI / 2;
  sleeveBaseRing.position.y = -0.132;
  starTopper.add(sleeveBaseRing);

  const sleeveNeckRing = new THREE.Mesh(new THREE.TorusGeometry(0.044, 0.012, 10, 20), brassStarMat);
  sleeveNeckRing.rotation.x = Math.PI / 2;
  sleeveNeckRing.position.y = 0.095;
  starTopper.add(sleeveNeckRing);

  // Sculpted 3D 10-point faceted brass star seated snugly into the brass collar
  const starMesh = new THREE.Mesh(buildFacetedBrassStarGeometry(0.34, 0.132, 0.095), brassStarMat);
  starMesh.position.y = 0.22;
  starMesh.castShadow = true;
  starTopper.add(starMesh);

  treeGroup.add(starTopper);

  const starHalo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowSprite,
      color: '#ffcf70',
      transparent: true,
      opacity: 0.22,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  starHalo.position.set(0, 6.22, 0);
  starHalo.scale.set(0.94, 0.94, 1);
  treeGroup.add(starHalo);

  const treeHitMesh = new THREE.Mesh(
    new THREE.ConeGeometry(2.1, 6.2, 10),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  treeHitMesh.position.y = 3.2;

  // Separate static procedural tree geometry so public/assets/models/christmas_tree_outdoor.glb
  // cleanly replaces foliage while keeping fairy lights, treetop star & click interaction!
  const treeProceduralFallback = new THREE.Group();
  treeProceduralFallback.name = 'outdoor_tree_procedural_fallback';
  const keepTreeFx = new Set<THREE.Object3D>([bulbInst, starTopper, starHalo]);
  for (const child of [...treeGroup.children]) {
    if (!keepTreeFx.has(child)) {
      treeProceduralFallback.add(child);
    }
  }
  treeGroup.add(treeProceduralFallback, treeHitMesh);
  group.add(treeGroup);
  if (assetLoader) {
    void assetLoader.mountModelSlot('christmas_tree_outdoor', treeGroup, treeProceduralFallback);
  }

  // =========================================================================
  // 2. YARD SNOWMAN WITH CLICKABLE ORANGE CARROT NOSE (Santa Sleigh Trigger!)
  // =========================================================================
  const snowmanGroup = new THREE.Group();
  snowmanGroup.position.set(-4.05, 0, 6.75);
  snowmanGroup.rotation.y = 0.58; // Turned invitingly toward hero camera!

  const bottomBall = new THREE.Mesh(createOrganicSnowballGeometry(0.56, 24, 18, 0.045, 1.3), snowMat);
  bottomBall.scale.set(1.06, 0.92, 1.04);
  bottomBall.position.y = 0.48;
  bottomBall.castShadow = true;
  bottomBall.receiveShadow = true;

  const midBall = new THREE.Mesh(createOrganicSnowballGeometry(0.41, 22, 16, 0.042, 2.9), snowMat);
  midBall.scale.set(1.02, 0.94, 1.02);
  midBall.position.y = 1.18;
  midBall.castShadow = true;
  midBall.receiveShadow = true;

  const headPivot = new THREE.Group();
  headPivot.position.set(0, 1.73, 0);

  const headBall = new THREE.Mesh(createOrganicSnowballGeometry(0.28, 20, 16, 0.036, 4.7), snowMat);
  headBall.castShadow = true;
  headBall.receiveShadow = true;
  headPivot.add(headBall);

  // Coal eyes, smile pebbles & buttons
  const coalMat = new THREE.MeshStandardMaterial({ color: '#1b1d22', roughness: 0.82 });
  for (const ex of [-0.1, 0.1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), coalMat);
    eye.position.set(ex, 0.06, 0.25);
    headPivot.add(eye);
  }
  for (let i = -2; i <= 2; i++) {
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.02, 6, 6), coalMat);
    dot.position.set(i * 0.048, -0.09 + Math.abs(i) * 0.015, 0.255 - Math.abs(i) * 0.012);
    headPivot.add(dot);
  }
  for (let i = 0; i < 3; i++) {
    const btn = new THREE.Mesh(new THREE.SphereGeometry(0.038, 8, 8), coalMat);
    btn.position.set(0, 1.0 + i * 0.16, 0.39 - Math.abs(i - 1) * 0.02);
    snowmanGroup.add(btn);
  }

  // CLICKABLE ORGANIC CARROT NOSE (slightly curved tapered root with warm magical glow!)
  const carrotMat = new THREE.MeshStandardMaterial({
    color: '#ff6f1f',
    emissive: '#ff5200',
    emissiveIntensity: 0.45,
    roughness: 0.42,
  });
  const carrotCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0.24),
    new THREE.Vector3(0.01, -0.005, 0.42),
    new THREE.Vector3(0.02, -0.02, 0.6),
  ]);
  const carrotNose = new THREE.Mesh(createTaperedBranchGeometry(carrotCurve, 0.056, 0.008, 10, 10, true), carrotMat);
  headPivot.add(carrotNose);

  // Generous invisible hitbox right around the carrot nose so clicking it feels effortless & joyful!
  const snowmanNoseHitMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.24, 10, 10),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  snowmanNoseHitMesh.position.set(0, -0.01, 0.42);
  headPivot.add(snowmanNoseHitMesh);

  // Sculpted Lathe 1950s Wool Felt Top Hat with curved brim, crimson band & sprig of holly
  const hatMat = new THREE.MeshStandardMaterial({ color: '#1d2029', roughness: 0.84 });
  const hatProfile = [
    new THREE.Vector2(0.0, 0.56),
    new THREE.Vector2(0.22, 0.555),
    new THREE.Vector2(0.205, 0.34),
    new THREE.Vector2(0.225, 0.25),
    new THREE.Vector2(0.35, 0.265),
    new THREE.Vector2(0.35, 0.235),
    new THREE.Vector2(0.21, 0.22),
  ];
  const topHat = new THREE.Mesh(new THREE.LatheGeometry(hatProfile, 24), hatMat);
  topHat.rotation.z = -0.09;
  topHat.castShadow = true;
  const hatBand = new THREE.Mesh(
    new THREE.CylinderGeometry(0.224, 0.228, 0.072, 22),
    new THREE.MeshStandardMaterial({ color: '#b51d25', roughness: 0.62 })
  );
  hatBand.position.set(0.018, 0.285, 0);
  hatBand.rotation.z = -0.09;
  headPivot.add(topHat, hatBand);

  // Plush knitted crimson scarf + draped curved tail & tassel fringe
  const scarfMat = new THREE.MeshStandardMaterial({ color: '#b81d25', roughness: 0.88 });
  const scarfWrap = new THREE.Mesh(new THREE.TorusGeometry(0.285, 0.078, 12, 24), scarfMat);
  scarfWrap.rotation.x = Math.PI / 2;
  scarfWrap.position.y = 1.5;
  const scarfCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.16, 1.48, 0.23),
    new THREE.Vector3(0.24, 1.24, 0.34),
    new THREE.Vector3(0.3, 0.98, 0.32),
  ]);
  const scarfTail = new THREE.Mesh(createTaperedBranchGeometry(scarfCurve, 0.072, 0.088, 10, 8, true), scarfMat);
  scarfTail.scale.set(1.15, 1.0, 0.45);

  // Natural forked wooden twig arms (with twig fingers!)
  const twigMat = new THREE.MeshStandardMaterial({ color: '#472c1a', roughness: 0.92 });
  for (const s of [-1, 1]) {
    const armCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(s * 0.34, 1.32, 0.02),
      new THREE.Vector3(s * 0.64, 1.24, 0.08),
      new THREE.Vector3(s * 0.92, 1.4, 0.14),
    ]);
    snowmanGroup.add(new THREE.Mesh(createTaperedBranchGeometry(armCurve, 0.032, 0.014, 8, 6, true), twigMat));
    const forkCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(s * 0.78, 1.32, 0.11),
      new THREE.Vector3(s * 0.94, 1.26, 0.2),
    ]);
    snowmanGroup.add(new THREE.Mesh(createTaperedBranchGeometry(forkCurve, 0.016, 0.008, 5, 5, true), twigMat));
  }

  snowmanGroup.add(bottomBall, midBall, headPivot, scarfWrap, scarfTail);

  // Separate procedural snowman visual so public/assets/models/snowman.glb drops in cleanly
  // while preserving independent body & carrot-nose Santa sleigh hitboxes!
  const snowmanProceduralFallback = new THREE.Group();
  snowmanProceduralFallback.name = 'snowman_procedural_fallback';
  for (const child of [...snowmanGroup.children]) {
    snowmanProceduralFallback.add(child);
  }
  snowmanGroup.add(snowmanProceduralFallback);

  // Keep nose hitbox directly under snowmanGroup so it remains active even when snowman.glb replaces procedural meshes
  headPivot.remove(snowmanNoseHitMesh);
  snowmanNoseHitMesh.position.set(0, 1.72, 0.42);
  snowmanGroup.add(snowmanNoseHitMesh);

  const snowmanBodyHitMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.48, 0.58, 1.65, 10),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  snowmanBodyHitMesh.position.set(0, 0.85, 0);
  snowmanGroup.add(snowmanBodyHitMesh);

  const glbCarrotMats: THREE.MeshStandardMaterial[] = [];
  let glbHeadPivot: THREE.Object3D | null = null;
  let glbHatNode: THREE.Object3D | null = null;
  const glbHeadBaseRot = new THREE.Euler();
  const glbHatBaseRot = new THREE.Euler();

  group.add(snowmanGroup);
  if (assetLoader) {
    void assetLoader.mountModelSlot('snowman', snowmanGroup, snowmanProceduralFallback, undefined, (glb) => {
      glbHeadPivot = findNamedNode(glb, ['head_pivot']);
      if (glbHeadPivot) {
        glbHeadBaseRot.copy(glbHeadPivot.rotation);
      }
      glbHatNode = findNamedNode(glb, ['snowman_tophat', 'tophat']);
      if (glbHatNode) {
        glbHatBaseRot.copy(glbHatNode.rotation);
      }
      glb.traverse((obj) => {
        if (!(obj as THREE.Mesh).isMesh) return;
        const mats = Array.isArray((obj as THREE.Mesh).material)
          ? ((obj as THREE.Mesh).material as THREE.Material[])
          : [(obj as THREE.Mesh).material as THREE.Material];
        for (const m of mats) {
          if (!m) continue;
          const n = (m.name || '').toLowerCase();
          const std = m as THREE.MeshStandardMaterial;
          if (n.includes('carrot')) {
            glbCarrotMats.push(std);
          } else if (n.includes('snow')) {
            std.emissive = new THREE.Color('#162a48');
            std.emissiveIntensity = 0.045;
          }
        }
      });
    });
  }

  // =========================================================================
  // 3. CLASSIC FLEXIBLE FLYER WOODEN RUNNER SLED (Foreground Lawn)
  // =========================================================================
  const sledGroup = new THREE.Group();
  const sledBasePos = new THREE.Vector3(0.45, 0.04, 8.65);
  sledGroup.position.copy(sledBasePos);
  sledGroup.rotation.y = 0.14;

  const runnerMat = new THREE.MeshStandardMaterial({ color: '#a82026', metalness: 0.55, roughness: 0.32 });
  const oakMat = new THREE.MeshStandardMaterial({ color: '#9c6234', roughness: 0.52 });

  for (const sz of [-0.28, 0.28]) {
    const rCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.92, 0.24, sz),
      new THREE.Vector3(-0.78, 0.04, sz),
      new THREE.Vector3(0.78, 0.04, sz),
    ]);
    const runner = new THREE.Mesh(new THREE.TubeGeometry(rCurve, 14, 0.022, 6, false), runnerMat);
    runner.castShadow = true;
    sledGroup.add(runner);

    for (const px of [-0.45, 0.05, 0.55]) {
      const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.18, 6), runnerMat);
      strut.position.set(px, 0.13, sz);
      sledGroup.add(strut);
    }
  }
  // Slatted oak deck
  for (let i = -2; i <= 2; i++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.026, 0.095), oakMat);
    slat.position.set(0.04, 0.23, i * 0.125);
    slat.castShadow = true;
    sledGroup.add(slat);
  }
  const steerBar = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.03, 0.72), oakMat);
  steerBar.position.set(-0.66, 0.25, 0);
  sledGroup.add(steerBar);

  const sledProceduralFallback = new THREE.Group();
  sledProceduralFallback.name = 'sled_procedural_fallback';
  for (const child of [...sledGroup.children]) {
    sledProceduralFallback.add(child);
  }
  sledGroup.add(sledProceduralFallback);

  const sledHitMesh = new THREE.Mesh(
    new THREE.BoxGeometry(2.0, 0.5, 0.95),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  sledHitMesh.position.y = 0.2;
  sledGroup.add(sledHitMesh);
  group.add(sledGroup);
  if (assetLoader) {
    void assetLoader.mountModelSlot('wooden_sled', sledGroup, sledProceduralFallback);
  }

  // Sled snow spray puff sprite
  const sledSprayMat = new THREE.SpriteMaterial({
    map: textures.getSmokePuffTexture(),
    color: '#e8f3ff',
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const sledSpray = new THREE.Sprite(sledSprayMat);
  sledSpray.scale.set(1.7, 1.1, 1);
  sledSpray.position.copy(sledBasePos).add(new THREE.Vector3(0.4, 0.35, 0));
  group.add(sledSpray);

  // =========================================================================
  // 4. 1950s CURBSIDE MAILBOX (Opens 1956 Christmas Postcard!)
  // =========================================================================
  const mailboxGroup = new THREE.Group();
  mailboxGroup.position.set(-5.35, 0, 8.2);
  mailboxGroup.rotation.y = 0.45;

  const postWoodMat = new THREE.MeshStandardMaterial({ color: '#4c3222', roughness: 0.8 });
  const boxMetalMat = new THREE.MeshStandardMaterial({ color: '#5c6672', metalness: 0.58, roughness: 0.42 });
  const mPost = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.18, 0.14), postWoodMat);
  mPost.position.y = 0.59;
  mPost.castShadow = true;
  const mBracket = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.08, 0.16), postWoodMat);
  mBracket.position.set(0.06, 1.16, 0);

  const mBody = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.54, 14, 1, false, 0, Math.PI), boxMetalMat);
  mBody.rotation.z = Math.PI / 2;
  mBody.rotation.y = Math.PI / 2;
  mBody.position.set(0.06, 1.29, 0);
  const mBase = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.12, 0.28), boxMetalMat);
  mBase.position.set(0.06, 1.24, 0);
  const mSnow = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.055, 0.24), snowMat);
  mSnow.position.set(0.06, 1.44, 0);

  // Animated front mailbox flap
  const flapPivot = new THREE.Group();
  flapPivot.position.set(0.33, 1.2, 0);
  const flap = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.24, 0.26), boxMetalMat);
  flap.position.y = 0.12;
  flapPivot.add(flap);

  // Animated red postal signal flag!
  const flagPivot = new THREE.Group();
  flagPivot.position.set(0.16, 1.28, 0.155);
  const flagMat = new THREE.MeshStandardMaterial({ color: '#cc2428', roughness: 0.45 });
  const flagStem = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.24, 0.015), flagMat);
  flagStem.position.y = 0.1;
  const flagTip = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.075, 0.015), flagMat);
  flagTip.position.set(0.04, 0.19, 0);
  flagPivot.add(flagStem, flagTip);
  flagPivot.rotation.z = -1.25; // Down initially, rises up when clicked!

  const mailboxHitMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.8, 1.6, 0.7),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  mailboxHitMesh.position.set(0.06, 0.85, 0);

  const mailboxProceduralFallback = new THREE.Group();
  mailboxProceduralFallback.name = 'mailbox_procedural_fallback';
  mailboxProceduralFallback.add(mPost, mBracket, mBody, mBase, mSnow, flapPivot, flagPivot);
  mailboxGroup.add(mailboxProceduralFallback, mailboxHitMesh);
  group.add(mailboxGroup);

  let glbMailboxFlapPivot: THREE.Object3D | null = null;
  let glbMailboxFlagPivot: THREE.Object3D | null = null;
  if (assetLoader) {
    void assetLoader.mountModelSlot('mailbox', mailboxGroup, mailboxProceduralFallback, undefined, (glb) => {
      glbMailboxFlapPivot = glb.getObjectByName('Mailbox_Flap_Pivot') ?? null;
      glbMailboxFlagPivot = glb.getObjectByName('Mailbox_Flag_Pivot') ?? null;
      if (glbMailboxFlagPivot) {
        glbMailboxFlagPivot.rotation.z = -1.25;
      }
      glb.traverse((obj) => {
        if (!(obj as THREE.Mesh).isMesh) return;
        const mats = Array.isArray((obj as THREE.Mesh).material)
          ? ((obj as THREE.Mesh).material as THREE.Material[])
          : [(obj as THREE.Mesh).material as THREE.Material];
        for (const m of mats) {
          const std = m as THREE.MeshStandardMaterial;
          if (!std || !std.isMeshStandardMaterial) continue;
          if (std.name.toLowerCase().includes('snow')) {
            std.emissive.set('#142640');
            std.emissiveIntensity = 0.04;
          }
        }
      });
    });
  }

  // =========================================================================
  // 5. CLASSIC CAST-IRON ACORN STREETLAMPS (Wrapped with Garland & Red Bow!)
  // =========================================================================
  const ironMat = new THREE.MeshStandardMaterial({ color: '#1b2026', metalness: 0.65, roughness: 0.42 });
  const globeMat = new THREE.MeshStandardMaterial({
    color: '#ffe8b5',
    emissive: '#ffb84d',
    emissiveIntensity: 1.42,
    roughness: 0.18,
  });

  const lampSpecs: Array<{ pos: [number, number, number]; hero: boolean }> = [
    { pos: [10.1, 0, 9.9], hero: true }, // Foreground right hero lamp!
    { pos: [-8.2, 0, 8.6], hero: true }, // Left street foreground corner lamp!
    { pos: [-11.5, 0, -1.6], hero: false },
    { pos: [-14.8, 0, -11.4], hero: false },
    { pos: [-18.2, 0, -21.5], hero: false }, // Far Elm Street avenue lamp (clear hero facade sightline!)
  ];

  const lampHitMeshes: THREE.Object3D[] = [];
  const lampGroups: THREE.Group[] = [];
  const lampShakeTimers: number[] = [];
  const lampHalos: THREE.Sprite[] = [];
  const lampMistHalos: Array<{ sprite: THREE.Sprite; hero: boolean }> = [];
  const groundPools: THREE.Mesh[] = [];
  const glbLampGlowMats: THREE.MeshStandardMaterial[] = [];

  // Shared LatheGeometry fluted Victorian cast-iron streetlamp column + lantern cage
  const lampPostProfile = [
    new THREE.Vector2(0.25, 0.0),
    new THREE.Vector2(0.24, 0.14),
    new THREE.Vector2(0.19, 0.26),
    new THREE.Vector2(0.16, 0.68),
    new THREE.Vector2(0.2, 0.78),
    new THREE.Vector2(0.115, 0.92),
    new THREE.Vector2(0.095, 2.2),
    new THREE.Vector2(0.072, 3.72),
    new THREE.Vector2(0.13, 3.84),
    new THREE.Vector2(0.08, 3.92),
    new THREE.Vector2(0.2, 4.08),
    new THREE.Vector2(0.17, 4.12),
  ];
  const lampPostGeo = new THREE.LatheGeometry(lampPostProfile, 16);

  for (const spec of lampSpecs) {
    const lGroup = new THREE.Group();
    lGroup.position.set(...spec.pos);

    const turnedPost = new THREE.Mesh(lampPostGeo, ironMat);
    turnedPost.castShadow = true;
    turnedPost.receiveShadow = true;

    const acornGlobe = new THREE.Mesh(new THREE.SphereGeometry(0.25, 16, 14), globeMat);
    acornGlobe.scale.set(0.92, 1.26, 0.92);
    acornGlobe.position.y = 4.35;

    // Decorative cast-iron lantern ribs & finial crown
    const crownRing = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.02, 6, 14), ironMat);
    crownRing.rotation.x = Math.PI / 2;
    crownRing.position.y = 4.56;
    const finial = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.22, 10), ironMat);
    finial.position.y = 4.74;

    lGroup.add(turnedPost, acornGlobe, crownRing, finial);

    // Spiraling festive pine garland & big red velvet bow on hero streetlamps (Preview B detail!)
    if (spec.hero) {
      const spiralPts: THREE.Vector3[] = [];
      for (let s = 0; s <= 24; s++) {
        const u = s / 24;
        const ang = u * Math.PI * 5;
        spiralPts.push(new THREE.Vector3(Math.cos(ang) * 0.115, 1.15 + u * 2.7, Math.sin(ang) * 0.115));
      }
      const spiralCurve = new THREE.CatmullRomCurve3(spiralPts);
      const spiralGarland = new THREE.Mesh(
        new THREE.TubeGeometry(spiralCurve, 32, 0.055, 6, false),
        new THREE.MeshStandardMaterial({ color: '#164224', roughness: 0.88 })
      );
      lGroup.add(spiralGarland);

      // Crimson bow under collar
      const bowMat = new THREE.MeshStandardMaterial({ color: '#a81820', roughness: 0.7 });
      for (const side of [-1, 1]) {
        const loop = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.042, 7, 12), bowMat);
        loop.position.set(side * 0.13, 3.78, 0.12);
        loop.scale.set(1.2, 0.8, 0.55);
        lGroup.add(loop);
      }
      const knot = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 8), bowMat);
      knot.position.set(0, 3.78, 0.14);
      lGroup.add(knot);
    }

    // Soft additive volumetric streetlamp halo
    const halo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowSprite,
        color: '#ffc868',
        transparent: true,
        opacity: spec.hero ? 0.36 : 0.26,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    halo.position.y = 4.32;
    halo.scale.set(spec.hero ? 2.0 : 1.55, spec.hero ? 2.0 : 1.55, 1);
    lGroup.add(halo);
    lampHalos.push(halo);

    // Wide, ultra-subtle amber winter snow-mist halo suspended beneath each lantern (anti-bloom safe!)
    const mistHalo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowSprite,
        color: '#f0a448',
        transparent: true,
        opacity: spec.hero ? 0.14 : 0.10,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    mistHalo.position.y = 3.52;
    mistHalo.scale.set(spec.hero ? 6.4 : 4.8, spec.hero ? 5.2 : 4.0, 1);
    lGroup.add(mistHalo);
    lampMistHalos.push({ sprite: mistHalo, hero: spec.hero });

    // Warm golden light pool painted onto snow directly beneath each lamp (0 shader light cost!)
    const pool = new THREE.Mesh(
      new THREE.PlaneGeometry(5.8, 5.8),
      new THREE.MeshBasicMaterial({
        map: glowSprite,
        color: '#ffb44c',
        transparent: true,
        opacity: 0.26,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    pool.rotation.x = -Math.PI / 2;
    pool.position.y = 0.036;
    lGroup.add(pool);
    groundPools.push(pool);

    const lampProceduralFallback = new THREE.Group();
    lampProceduralFallback.name = 'streetlamp_procedural_fallback';
    const keepLampFx = new Set<THREE.Object3D>([halo, mistHalo, pool]);
    for (const child of [...lGroup.children]) {
      if (!keepLampFx.has(child)) {
        lampProceduralFallback.add(child);
      }
    }
    lGroup.add(lampProceduralFallback);

    const hit = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.45, 4.9, 8),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hit.position.y = 2.45;
    lGroup.add(hit);
    lampHitMeshes.push(hit);

    group.add(lGroup);
    lampGroups.push(lGroup);
    lampShakeTimers.push(0);
    if (assetLoader) {
      void assetLoader.mountModelSlot('streetlamp', lGroup, lampProceduralFallback, undefined, (glb) => {
        glb.traverse((obj) => {
          if (!(obj as THREE.Mesh).isMesh) return;
          const mats = Array.isArray((obj as THREE.Mesh).material)
            ? ((obj as THREE.Mesh).material as THREE.Material[])
            : [(obj as THREE.Mesh).material as THREE.Material];
          for (const m of mats) {
            if (!m) continue;
            if ((m.name || '').toLowerCase().includes('glow')) {
              glbLampGlowMats.push(m as THREE.MeshStandardMaterial);
            }
          }
        });
      });
    }
  }

  // Interactive animation states
  const treePatterns = ['经典暖星', '复古彩波', '星火闪烁', '螺旋流光'];
  let treePatternIdx = 0;
  let treeWaveBoost = 0;
  let treeShake = 0;
  let snowmanCheer = 0;
  let snowmanProtestTimer = 0;
  let snowmanProtestIntensity = 1;
  let snowmanHatTilt = 0;
  let sledAnim = 0;
  let mailboxAnim = 0;
  let lampPulse = 0;
  let activeMood: 'blueHour' | 'midnight' | 'goldenDusk' = 'blueHour';
  let moodMistOpacity = 0.14;
  const moodMistColor = new THREE.Color('#f0a448');
  const targetMistColor = new THREE.Color('#f0a448');
  const tmpColor = new THREE.Color();

  return {
    group,
    treeHitMesh,
    snowmanNoseHitMesh,
    snowmanBodyHitMesh,
    sledHitMesh,
    mailboxHitMesh,
    lampHitMeshes,
    cycleTreePattern() {
      treePatternIdx = (treePatternIdx + 1) % treePatterns.length;
      treeWaveBoost = 1.0;
      return treePatterns[treePatternIdx];
    },
    triggerTreeSnowShake() {
      treePatternIdx = (treePatternIdx + 1) % treePatterns.length;
      treeWaveBoost = 1.55;
      treeShake = 1.0;
      return treePatterns[treePatternIdx];
    },
    triggerSnowmanCheer() {
      snowmanCheer = 1.0;
    },
    triggerSnowmanHit(angerLevel: 1 | 2 | 3) {
      snowmanProtestIntensity = angerLevel;
      snowmanProtestTimer = angerLevel === 3 ? 1.55 : 1.05;
      snowmanHatTilt = angerLevel === 1 ? 0.14 : angerLevel === 2 ? 0.28 : 0.38;
    },
    triggerSledSlide() {
      sledAnim = 1.0;
    },
    triggerMailboxOpen() {
      mailboxAnim = 1.0;
    },
    triggerLampPulse() {
      lampPulse = 1.0;
    },
    triggerLampHit(lampIndex: number) {
      lampPulse = Math.max(lampPulse, 1.25);
      if (lampIndex >= 0 && lampIndex < lampShakeTimers.length) {
        lampShakeTimers[lampIndex] = 1.0;
      }
    },
    getLampPulseLevel() {
      return lampPulse;
    },
    getSnowmanWorldCenter(out = new THREE.Vector3()) {
      snowmanGroup.updateWorldMatrix(true, false);
      return out.set(0, 1.22, 0).applyMatrix4(snowmanGroup.matrixWorld);
    },
    getSnowmanThrowOrigin(out = new THREE.Vector3()) {
      snowmanGroup.updateWorldMatrix(true, false);
      return out.set(0.62, 1.52, 0.44).applyMatrix4(snowmanGroup.matrixWorld);
    },
    getTreeWorldCenter(out = new THREE.Vector3()) {
      treeGroup.updateWorldMatrix(true, false);
      return out.set(0, 3.15, 0).applyMatrix4(treeGroup.matrixWorld);
    },
    getLampWorldPositions() {
      return lampSpecs.map((s) => new THREE.Vector3(s.pos[0], 4.28, s.pos[2]));
    },
    setAtmosphereMood(mood: 'blueHour' | 'midnight' | 'goldenDusk') {
      activeMood = mood;
    },
    update(dt: number, elapsed: number) {
      // 1. Outdoor Christmas tree lights & playful snowball shake animation
      if (treeWaveBoost > 0) treeWaveBoost = Math.max(0, treeWaveBoost - dt * 0.72);
      if (treeShake > 0) {
        treeShake = Math.max(0, treeShake - dt * 0.92);
        const decay = treeShake * treeShake;
        treeGroup.rotation.z = Math.sin((1 - treeShake) * Math.PI * 6.5) * 0.048 * decay;
        treeGroup.rotation.x = Math.cos((1 - treeShake) * Math.PI * 5.0) * 0.032 * decay;
      } else {
        treeGroup.rotation.z = 0;
        treeGroup.rotation.x = 0;
      }
      const starPulse = 1.0 + Math.sin(elapsed * 2.8) * 0.045 + Math.min(1.2, treeWaveBoost) * 0.24;
      starTopper.scale.setScalar(starPulse);
      starHalo.scale.set(0.94 * starPulse, 0.94 * starPulse, 1);

      for (let i = 0; i < bulbCount; i++) {
        const h = bulbHeights[i];
        const a = bulbAngles[i];
        let mul = 0.88;
        if (treePatternIdx === 0) {
          mul = 0.84 + Math.sin(elapsed * 2.4 + i * 0.6) * 0.18;
        } else if (treePatternIdx === 1) {
          mul = 0.36 + 0.68 * (0.5 + 0.5 * Math.sin(elapsed * 4.5 - h * 9.0));
        } else if (treePatternIdx === 2) {
          mul = 0.34 + 0.72 * Math.pow(0.5 + 0.5 * Math.sin(elapsed * 6.5 + i * 3.1), 5);
        } else {
          mul = 0.36 + 0.68 * (0.5 + 0.5 * Math.sin(elapsed * 5.2 - h * 11.0 + a));
        }
        if (treeWaveBoost > 0) {
          const waveY = 1 - Math.min(1, treeWaveBoost);
          mul += Math.exp(-Math.pow((h - waveY) * 6.5, 2)) * 0.28;
        }
        tmpColor.copy(bulbBaseColors[i]).multiplyScalar(Math.min(1.06, mul));
        bulbInst.setColorAt(i, tmpColor);
      }
      if (bulbInst.instanceColor) bulbInst.instanceColor.needsUpdate = true;

      // 2. Snowman subtle breathing, cheer bounce, & playful snowball protest / rage throw!
      if (snowmanHatTilt > 0) {
        snowmanHatTilt = Math.max(0, snowmanHatTilt - dt * 0.085);
      }
      if (snowmanProtestTimer > 0) {
        const dur = snowmanProtestIntensity === 3 ? 1.55 : 1.05;
        snowmanProtestTimer = Math.max(0, snowmanProtestTimer - dt);
        const p = 1 - snowmanProtestTimer / dur;
        const env = Math.min(1, snowmanProtestTimer * 1.9);
        const freq = snowmanProtestIntensity === 3 ? 28 : snowmanProtestIntensity === 2 ? 20 : 15;
        const shakeZ = Math.sin(p * freq) * (0.08 + snowmanProtestIntensity * 0.048) * env;
        const nodX =
          snowmanProtestIntensity === 3
            ? Math.sin(p * Math.PI * 2.4) * 0.16 * env
            : Math.sin(p * 12) * 0.06 * env;
        const hopY =
          snowmanProtestIntensity === 3
            ? Math.abs(Math.sin(p * Math.PI * 3.5)) * 0.24 * env
            : Math.abs(Math.sin(p * Math.PI * 2)) * (0.07 * snowmanProtestIntensity) * env;

        snowmanGroup.position.y = hopY;
        snowmanGroup.rotation.z = shakeZ * 0.45;
        snowmanGroup.rotation.x = nodX * 0.32;
        headPivot.rotation.z = shakeZ;
        headPivot.rotation.y = Math.sin(p * (freq * 0.72)) * (0.18 + snowmanProtestIntensity * 0.1) * env;
        topHat.rotation.z = -0.09 - snowmanHatTilt;
        if (glbHeadPivot) {
          glbHeadPivot.rotation.set(
            glbHeadBaseRot.x + nodX * 0.7,
            glbHeadBaseRot.y + headPivot.rotation.y,
            glbHeadBaseRot.z + shakeZ
          );
        }
        if (glbHatNode) {
          glbHatNode.rotation.set(
            glbHatBaseRot.x,
            glbHatBaseRot.y,
            glbHatBaseRot.z - snowmanHatTilt - Math.abs(shakeZ) * 0.5
          );
        }
        carrotMat.emissiveIntensity = 0.65 + snowmanProtestIntensity * 0.35 * env;
      } else if (snowmanCheer > 0) {
        snowmanCheer = Math.max(0, snowmanCheer - dt * 0.75);
        const hop = Math.sin((1 - snowmanCheer) * Math.PI * 3) * snowmanCheer;
        snowmanGroup.position.y = Math.abs(hop) * 0.22;
        snowmanGroup.rotation.z = 0;
        snowmanGroup.rotation.x = 0;
        headPivot.rotation.z = hop * 0.22;
        headPivot.rotation.y = 0;
        topHat.rotation.z = -0.09 - snowmanHatTilt;
        if (glbHeadPivot) {
          glbHeadPivot.rotation.set(glbHeadBaseRot.x, glbHeadBaseRot.y, glbHeadBaseRot.z + hop * 0.22);
        }
        if (glbHatNode) {
          glbHatNode.rotation.set(glbHatBaseRot.x, glbHatBaseRot.y, glbHatBaseRot.z - snowmanHatTilt);
        }
        carrotMat.emissiveIntensity = 0.55 + snowmanCheer * 2.2;
      } else {
        snowmanGroup.position.y = 0;
        snowmanGroup.rotation.z = THREE.MathUtils.lerp(snowmanGroup.rotation.z, 0, Math.min(1, dt * 8));
        snowmanGroup.rotation.x = THREE.MathUtils.lerp(snowmanGroup.rotation.x, 0, Math.min(1, dt * 8));
        const idleZ = Math.sin(elapsed * 1.4) * 0.035;
        headPivot.rotation.z = idleZ;
        headPivot.rotation.y = THREE.MathUtils.lerp(headPivot.rotation.y, 0, Math.min(1, dt * 6));
        topHat.rotation.z = -0.09 - snowmanHatTilt;
        if (glbHeadPivot) {
          glbHeadPivot.rotation.set(glbHeadBaseRot.x, glbHeadBaseRot.y, glbHeadBaseRot.z + idleZ);
        }
        if (glbHatNode) {
          glbHatNode.rotation.set(glbHatBaseRot.x, glbHatBaseRot.y, glbHatBaseRot.z - snowmanHatTilt);
        }
        carrotMat.emissiveIntensity = 0.42 + Math.sin(elapsed * 2.5) * 0.14;
      }
      for (const cm of glbCarrotMats) {
        cm.emissiveIntensity = Math.min(1.06, carrotMat.emissiveIntensity);
      }

      // 3. Wooden sled playful snow glide + spray puff!
      if (sledAnim > 0) {
        sledAnim = Math.max(0, sledAnim - dt * 0.52);
        const p = 1 - sledAnim;
        const arc = Math.sin(p * Math.PI);
        sledGroup.position.set(sledBasePos.x - arc * 1.85, sledBasePos.y + Math.sin(p * Math.PI * 2) * 0.03, sledBasePos.z + arc * 0.55);
        sledGroup.rotation.y = 0.14 + Math.sin(p * Math.PI * 2) * 0.16;
        sledSpray.position.set(sledGroup.position.x + 0.75, 0.35 + arc * 0.25, sledGroup.position.z - 0.15);
        sledSprayMat.opacity = Math.sin(Math.min(1, p * 2.2) * Math.PI) * 0.55;
      } else {
        sledGroup.position.copy(sledBasePos);
        sledGroup.rotation.y = 0.14;
        sledSprayMat.opacity = 0;
      }

      // 4. Mailbox flag & flap smooth animation
      if (mailboxAnim > 0) {
        mailboxAnim = Math.max(0, mailboxAnim - dt * 0.45);
        const openCurve = Math.sin(Math.min(1, (1 - mailboxAnim) * 2.4) * Math.PI * 0.5) * Math.min(1, mailboxAnim * 2.5);
        const flagRotZ = THREE.MathUtils.lerp(-1.25, 0.05, openCurve);
        const flapRotZ = -openCurve * 1.15;
        flagPivot.rotation.z = flagRotZ;
        flapPivot.rotation.z = flapRotZ;
        if (glbMailboxFlagPivot) glbMailboxFlagPivot.rotation.z = flagRotZ;
        if (glbMailboxFlapPivot) glbMailboxFlapPivot.rotation.z = flapRotZ;
      } else {
        flagPivot.rotation.z = -1.25;
        flapPivot.rotation.z = 0;
        if (glbMailboxFlagPivot) glbMailboxFlagPivot.rotation.z = -1.25;
        if (glbMailboxFlapPivot) glbMailboxFlapPivot.rotation.z = 0;
      }

      // 5. Streetlamp snow-gathering warm halo & winter-air mist pulse (strictly anti-bloom safe)
      if (lampPulse > 0) {
        lampPulse = Math.max(0, lampPulse - dt * 0.65);
      }
      for (let li = 0; li < lampGroups.length; li++) {
        if (lampShakeTimers[li] > 0) {
          lampShakeTimers[li] = Math.max(0, lampShakeTimers[li] - dt * 0.95);
          const d = lampShakeTimers[li] * lampShakeTimers[li];
          lampGroups[li].rotation.z = Math.sin((1 - lampShakeTimers[li]) * Math.PI * 7.5) * 0.055 * d;
          lampGroups[li].rotation.x = Math.cos((1 - lampShakeTimers[li]) * Math.PI * 5.5) * 0.034 * d;
        } else {
          lampGroups[li].rotation.z = 0;
          lampGroups[li].rotation.x = 0;
        }
      }
      const pulseFactor = 1 + Math.sin(elapsed * 1.8) * 0.03 + lampPulse * 0.32;
      const coreEmissive = Math.min(1.06, 1.02 * (1 + Math.sin(elapsed * 1.8) * 0.02 + lampPulse * 0.04));
      globeMat.emissiveIntensity = coreEmissive;
      for (const gm of glbLampGlowMats) {
        gm.emissiveIntensity = coreEmissive;
      }

      const targetMistAlpha = activeMood === 'midnight' ? 0.17 : activeMood === 'goldenDusk' ? 0.105 : 0.14;
      targetMistColor.set(activeMood === 'midnight' ? '#e8963c' : activeMood === 'goldenDusk' ? '#e6a45c' : '#f0a448');
      const mLerp = Math.min(1, dt * 3.0);
      moodMistOpacity = THREE.MathUtils.lerp(moodMistOpacity, targetMistAlpha, mLerp);
      moodMistColor.lerp(targetMistColor, mLerp);

      lampHalos.forEach((h, idx) => {
        const base = idx < 2 ? 2.0 : 1.55;
        h.scale.set(base * pulseFactor, base * pulseFactor, 1);
      });
      lampMistHalos.forEach(({ sprite, hero }, idx) => {
        const breathe = 1 + Math.sin(elapsed * 1.35 + idx * 1.1) * 0.035 + lampPulse * 0.14;
        const sw = (hero ? 6.4 : 4.8) * breathe;
        const sh = (hero ? 5.2 : 4.0) * breathe;
        sprite.scale.set(sw, sh, 1);
        const sm = sprite.material as THREE.SpriteMaterial;
        sm.color.copy(moodMistColor);
        sm.opacity = Math.min(0.18, moodMistOpacity * (hero ? 1.0 : 0.72) * (1 + lampPulse * 0.18));
      });
      groundPools.forEach((p, idx) => {
        const poolBase = activeMood === 'midnight' ? 0.28 : activeMood === 'goldenDusk' ? 0.20 : 0.25;
        (p.material as THREE.MeshBasicMaterial).opacity = poolBase * (idx < 2 ? 1.0 : 0.85) + lampPulse * 0.16;
      });
    },
  };
}
