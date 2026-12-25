import * as THREE from 'three';

interface Spark {
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  age: number;
  maxAge: number;
  size: number;
}

interface CharredLogTextureSet {
  map: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
}

/** Generate lightweight procedural charred bark + glowing bottom ember fissure textures */
function createCharredLogTextures(): CharredLogTextureSet {
  const w = 256;
  const h = 256;

  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = w;
  albedoCanvas.height = h;
  const aCtx = albedoCanvas.getContext('2d')!;

  const emissiveCanvas = document.createElement('canvas');
  emissiveCanvas.width = w;
  emissiveCanvas.height = h;
  const eCtx = emissiveCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = w;
  bumpCanvas.height = h;
  const bCtx = bumpCanvas.getContext('2d')!;

  // Base charred wood bark
  aCtx.fillStyle = '#201410';
  aCtx.fillRect(0, 0, w, h);
  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, w, h);
  bCtx.fillStyle = '#606060';
  bCtx.fillRect(0, 0, w, h);

  // Longitudinal bark ridges + ash patches
  for (let i = 0; i < 90; i++) {
    const x = (i * 37) % w;
    const bw = 2 + (i % 5);
    aCtx.fillStyle = i % 3 === 0 ? '#2f1d16' : '#140c09';
    aCtx.fillRect(x, 0, bw, h);
    bCtx.fillStyle = i % 2 === 0 ? '#a8a8a8' : '#282828';
    bCtx.fillRect(x, 0, bw, h);
  }

  // Glowing dark-red / ember cracks concentrated on the underside band (around u = 0.25..0.75)
  for (let i = 0; i < 34; i++) {
    const cx = w * 0.2 + ((i * 53) % Math.floor(w * 0.6));
    const cy = (i * 29) % h;
    const len = 26 + (i % 5) * 14;
    const grad = eCtx.createLinearGradient(cx, cy, cx + ((i % 3) - 1) * 8, cy + len);
    grad.addColorStop(0, 'rgba(120, 18, 2, 0)');
    grad.addColorStop(0.45, i % 4 === 0 ? 'rgba(255, 118, 22, 0.95)' : 'rgba(195, 36, 4, 0.85)');
    grad.addColorStop(1, 'rgba(120, 18, 2, 0)');
    eCtx.strokeStyle = grad;
    eCtx.lineWidth = 1.6 + (i % 3) * 0.9;
    eCtx.beginPath();
    eCtx.moveTo(cx, cy);
    eCtx.quadraticCurveTo(cx + ((i % 2) * 2 - 1) * 5, cy + len * 0.5, cx + ((i % 3) - 1) * 6, cy + len);
    eCtx.stroke();

    // Carve matching deep fissure in bump map
    bCtx.strokeStyle = '#080808';
    bCtx.lineWidth = 2.2;
    bCtx.beginPath();
    bCtx.moveTo(cx, cy);
    bCtx.quadraticCurveTo(cx + ((i % 2) * 2 - 1) * 5, cy + len * 0.5, cx + ((i % 3) - 1) * 6, cy + len);
    bCtx.stroke();
  }

  const map = new THREE.CanvasTexture(albedoCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;

  const emissiveMap = new THREE.CanvasTexture(emissiveCanvas);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.wrapS = emissiveMap.wrapT = THREE.RepeatWrapping;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;

  return { map, emissiveMap, bumpMap };
}

export class FireplaceEffect {
  readonly group = new THREE.Group();
  /** Outer soft room-bounce hearth light (kept as fireLight for InteriorSpace compatibility) */
  readonly fireLight: THREE.PointLight;
  /** Close-range warm orange light 0.15m above logs dedicated to illuminating inner firebrick mortar */
  readonly hearthInnerLight: THREE.PointLight;

  private flameUniformList: Array<{
    uTime: { value: number };
    uIntensity: { value: number };
    uSeed: { value: number };
  }> = [];
  private flameMaterials: THREE.ShaderMaterial[] = [];
  private emberUniforms: {
    uTime: { value: number };
    uIntensity: { value: number };
  };
  private emberMat: THREE.ShaderMaterial;
  private logMat: THREE.MeshStandardMaterial;
  private logTextures: CharredLogTextureSet;
  private stokeBoost = 0;

  // ~30 soft-feathered rising ember sparks
  private readonly maxSparks = 32;
  private sparks: Spark[] = [];
  private sparkPositions: Float32Array;
  private sparkMeta: Float32Array; // x: size, y: alpha
  private sparkGeo: THREE.BufferGeometry;
  private sparkMat: THREE.ShaderMaterial;
  private passiveSpawn = 0;

  constructor(origin: THREE.Vector3) {
    this.group.position.copy(origin);

    // =========================================================================
    // 1. CAST-IRON FIREPLACE GRATE
    // =========================================================================
    const castIronMat = new THREE.MeshStandardMaterial({
      color: '#1e1f22',
      metalness: 0.72,
      roughness: 0.56,
    });
    const grateGroup = new THREE.Group();
    const grateW = 0.76;
    const grateD = 0.30;
    const grateY = 0.068;

    // Four stubby cast-iron legs
    for (const [lx, lz] of [
      [-grateW * 0.44, -grateD * 0.42],
      [grateW * 0.44, -grateD * 0.42],
      [-grateW * 0.44, grateD * 0.42],
      [grateW * 0.44, grateD * 0.42],
    ]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.028, grateY, 0.028), castIronMat);
      leg.position.set(lx, grateY * 0.5, lz);
      grateGroup.add(leg);
    }
    // Front & rear horizontal support rails
    for (const rz of [-grateD * 0.42, grateD * 0.42]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(grateW, 0.022, 0.024), castIronMat);
      rail.position.set(0, grateY, rz);
      grateGroup.add(rail);
    }
    // 6 cast-iron cradle bars with upturned front tines
    const barCount = 6;
    for (let i = 0; i < barCount; i++) {
      const u = i / (barCount - 1);
      const bx = THREE.MathUtils.lerp(-grateW * 0.46, grateW * 0.46, u);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.016, grateD + 0.04), castIronMat);
      bar.position.set(bx, grateY + 0.014, 0);
      const frontTine = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.075, 0.018), castIronMat);
      frontTine.position.set(bx, grateY + 0.046, grateD * 0.52);
      frontTine.rotation.x = 0.24;
      const rearTine = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.055, 0.018), castIronMat);
      rearTine.position.set(bx, grateY + 0.036, -grateD * 0.5);
      rearTine.rotation.x = -0.2;
      grateGroup.add(bar, frontTine, rearTine);
    }
    this.group.add(grateGroup);

    // =========================================================================
    // 2. 4 CROSS-STACKED CHARRED LOGS WITH GLOWING DARK-RED UNDERSIDE FISSURES
    // =========================================================================
    this.logTextures = createCharredLogTextures();
    this.logMat = new THREE.MeshStandardMaterial({
      map: this.logTextures.map,
      bumpMap: this.logTextures.bumpMap,
      bumpScale: 0.035,
      emissive: new THREE.Color('#ff3e08'),
      emissiveMap: this.logTextures.emissiveMap,
      emissiveIntensity: 1.35,
      roughness: 0.94,
      metalness: 0.04,
    });

    const logSpecs: Array<{
      pos: [number, number, number];
      rot: [number, number, number];
      rTop: number;
      rBot: number;
      len: number;
    }> = [
      // Lower rear-left base log
      { pos: [-0.04, 0.118, -0.04], rot: [0.06, 0.14, Math.PI / 2 + 0.04], rTop: 0.056, rBot: 0.064, len: 0.68 },
      // Lower front-right base log
      { pos: [0.05, 0.122, 0.055], rot: [-0.08, -0.22, Math.PI / 2 - 0.05], rTop: 0.052, rBot: 0.06, len: 0.64 },
      // Diagonal mid-upper cross log
      { pos: [-0.06, 0.182, 0.01], rot: [0.16, -0.44, Math.PI / 2 - 0.18], rTop: 0.046, rBot: 0.054, len: 0.58 },
      // Leaning top-right charred split log
      { pos: [0.11, 0.188, -0.015], rot: [-0.14, 0.48, Math.PI / 2 + 0.22], rTop: 0.044, rBot: 0.052, len: 0.54 },
    ];
    for (const ls of logSpecs) {
      const geo = new THREE.CylinderGeometry(ls.rTop, ls.rBot, ls.len, 12, 4);
      // Slight organic char deformation
      const posAttr = geo.attributes.position;
      for (let i = 0; i < posAttr.count; i++) {
        const vx = posAttr.getX(i);
        const vy = posAttr.getY(i);
        const vz = posAttr.getZ(i);
        const bump = 1 + Math.sin(vy * 18.0 + vx * 24.0) * 0.06;
        posAttr.setXYZ(i, vx * bump, vy, vz * bump);
      }
      geo.computeVertexNormals();
      const log = new THREE.Mesh(geo, this.logMat);
      log.position.set(...ls.pos);
      log.rotation.set(...ls.rot);
      log.castShadow = true;
      log.receiveShadow = true;
      this.group.add(log);
    }

    // =========================================================================
    // 3. SLOWLY PULSING GLOWING EMBER COAL BED
    // =========================================================================
    this.emberUniforms = {
      uTime: { value: 0 },
      uIntensity: { value: 1.0 },
    };
    this.emberMat = new THREE.ShaderMaterial({
      uniforms: this.emberUniforms,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        varying vec3 vPos;
        void main() {
          vUv = uv;
          vPos = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec2 vUv;
        varying vec3 vPos;
        uniform float uTime;
        uniform float uIntensity;

        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }
        float noise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
            mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
            f.y
          );
        }

        void main() {
          vec2 p = vPos.xz * 7.5;
          float n1 = noise(p);
          float n2 = noise(p * 2.4 + vec2(4.2, 1.7));
          float coalMask = smoothstep(0.18, 0.85, n1 * 0.65 + n2 * 0.35);

          float radial = length(vec2(vPos.x / 0.38, vPos.z / 0.17));
          float heatZone = clamp(1.0 - smoothstep(0.25, 1.05, radial), 0.0, 1.0);

          // Slow organic breathing pulse across the coal bed
          float pulse = 0.72 + 0.28 * sin(uTime * 1.45 + n1 * 5.2) * cos(uTime * 0.85 + n2 * 3.8);
          float glow = heatZone * coalMask * pulse * (0.85 + uIntensity * 0.35);

          vec3 darkAsh = vec3(0.09, 0.045, 0.035);
          vec3 deepRed = vec3(0.68, 0.11, 0.015);
          vec3 hotOrange = vec3(1.15, 0.42, 0.06);
          vec3 whiteHot = vec3(1.45, 0.86, 0.38);

          vec3 col = mix(darkAsh, deepRed, smoothstep(0.08, 0.42, glow));
          col = mix(col, hotOrange, smoothstep(0.40, 0.78, glow));
          col = mix(col, whiteHot, smoothstep(0.76, 1.15, glow));

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });

    const emberGeo = new THREE.CylinderGeometry(0.36, 0.42, 0.055, 22, 3);
    emberGeo.scale(1.0, 1.0, 0.46);
    const ePos = emberGeo.attributes.position;
    for (let i = 0; i < ePos.count; i++) {
      const ex = ePos.getX(i);
      const ey = ePos.getY(i);
      const ez = ePos.getZ(i);
      if (ey > 0) {
        const mound = Math.cos(Math.min(1, Math.hypot(ex / 0.38, ez / 0.19)) * Math.PI * 0.5) * 0.032;
        const crag = (Math.sin(ex * 31.0) * Math.cos(ez * 29.0)) * 0.008;
        ePos.setY(i, ey + mound + crag);
      }
    }
    emberGeo.computeVertexNormals();
    const emberBed = new THREE.Mesh(emberGeo, this.emberMat);
    emberBed.position.set(0, 0.028, 0.0);
    this.group.add(emberBed);

    // Scattered glowing coal chunks beneath grate bars
    const chunkGeo = new THREE.DodecahedronGeometry(0.026, 0);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + (i % 3) * 0.3;
      const rx = Math.cos(a) * (0.1 + (i % 4) * 0.062);
      const rz = Math.sin(a) * (0.04 + (i % 3) * 0.032);
      const chunk = new THREE.Mesh(chunkGeo, this.emberMat);
      chunk.position.set(rx, 0.036 + (i % 2) * 0.012, rz);
      chunk.scale.set(1.2, 0.65, 0.95);
      chunk.rotation.set(i * 0.7, i * 1.1, i * 0.5);
      this.group.add(chunk);
    }

    // =========================================================================
    // 4. 4 CROSS-STAGGERED VOLUMETRIC FLAME PLANES (~60% OF FIREBOX WIDTH)
    //    Core #fff3c4 -> Mid #ff7b1a -> Outer deep orange-red soft fadeout
    // =========================================================================
    const flameVertexShader = /* glsl */ `
      varying vec2 vUv;
      uniform float uTime;
      uniform float uIntensity;
      uniform float uSeed;

      void main() {
        vUv = uv;
        vec3 p = position;
        float lift = smoothstep(0.0, 1.0, uv.y);
        float sway =
          sin(uTime * 5.2 + uv.y * 5.6 + uSeed * 4.3) * 0.036 * lift +
          cos(uTime * 8.4 - uv.y * 7.2 + position.x * 6.0 + uSeed) * 0.016 * lift;
        p.x += sway;
        p.z += sin(uTime * 4.6 + uv.y * 4.2 + uSeed * 2.7) * 0.018 * lift;
        p.y *= (0.90 + uIntensity * 0.24);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `;

    const flameFragmentShader = /* glsl */ `
      varying vec2 vUv;
      uniform float uTime;
      uniform float uIntensity;
      uniform float uSeed;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.52;
        for (int i = 0; i < 3; i++) {
          v += a * noise(p);
          p = p * 2.06 + vec2(1.7, 3.1);
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec2 uv = vUv;
        float t = uTime;

        // Multi-layer upward scrolling turbulence for organic licking flame tongues
        float nSlow = fbm(vec2(uv.x * 3.8 + uSeed, uv.y * 2.8 - t * 2.35));
        float nMid  = fbm(vec2(uv.x * 7.6 - uSeed * 1.3, uv.y * 5.2 - t * 4.4));
        float nFine = noise(vec2(uv.x * 14.0 + uSeed * 2.1, uv.y * 9.5 - t * 6.8));
        float turb = nSlow * 0.55 + nMid * 0.32 + nFine * 0.13;

        // Tapered flame silhouette with soft outer borders (zero hard rectangular edge)
        float dx = (uv.x - 0.5) * 2.0;
        float taper = mix(1.0, 2.35, pow(uv.y, 1.15));
        float sideMask = 1.0 - abs(dx) * taper;
        float shape = sideMask - uv.y * 0.72 + (turb - 0.42) * 1.18;

        // Soft edge & vertical envelope fadeout
        float edgeSoft = smoothstep(0.0, 0.16, uv.x) * smoothstep(1.0, 0.84, uv.x);
        float bottomSoft = smoothstep(0.0, 0.16, uv.y);
        float topSoft = smoothstep(1.0, 0.22, uv.y);
        float alpha = smoothstep(0.06, 0.52, shape) * edgeSoft * bottomSoft * topSoft;
        if (alpha < 0.015) discard;

        // Temperature color stratification:
        // Outer edge deep orange-red -> Mid warm orange #ff7b1a -> Bright yellow-white core #fff3c4
        vec3 outerRed = vec3(0.72, 0.145, 0.018);
        vec3 midOrange = vec3(1.0, 0.482, 0.102);   // #ff7b1a
        vec3 coreYellow = vec3(1.0, 0.953, 0.769);  // #fff3c4

        float coreFactor = smoothstep(0.46, 0.98, shape) * smoothstep(0.68, 0.08, uv.y);
        vec3 col = mix(outerRed, midOrange, smoothstep(0.12, 0.58, shape));
        col = mix(col, coreYellow, coreFactor);

        // Controlled HDR luminance so Bloom (threshold 0.92) highlights only the hot yellow-white core
        float energy = 1.02 + uIntensity * 0.28 + coreFactor * 0.42;
        gl_FragColor = vec4(col * energy, alpha * 0.76);
      }
    `;

    // 4 cross-staggered flame planes spanning ~0.74m total width (~60% of 1.24m firebox)
    const flameConfigs: Array<{
      pos: [number, number, number];
      size: [number, number];
      rotY: number;
      seed: number;
    }> = [
      { pos: [0.0, 0.41, 0.01], size: [0.54, 0.58], rotY: 0.06, seed: 1.1 },
      { pos: [-0.17, 0.36, 0.045], size: [0.40, 0.46], rotY: 0.30, seed: 3.7 },
      { pos: [0.16, 0.37, -0.015], size: [0.42, 0.49], rotY: -0.28, seed: 6.4 },
      { pos: [0.02, 0.39, -0.045], size: [0.46, 0.53], rotY: -0.52, seed: 9.2 },
    ];

    for (const cfg of flameConfigs) {
      const uniforms = {
        uTime: { value: 0 },
        uIntensity: { value: 1.0 },
        uSeed: { value: cfg.seed },
      };
      const mat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        uniforms,
        vertexShader: flameVertexShader,
        fragmentShader: flameFragmentShader,
      });
      this.flameUniformList.push(uniforms);
      this.flameMaterials.push(mat);

      const plane = new THREE.Mesh(new THREE.PlaneGeometry(cfg.size[0], cfg.size[1], 8, 12), mat);
      plane.position.set(...cfg.pos);
      plane.rotation.y = cfg.rotY;
      this.group.add(plane);
    }

    // =========================================================================
    // 5. DUAL HEARTH LIGHTING
    //    (A) Close-range inner brick light 0.15m above logs (distance: 2.2, decay: 2)
    //    (B) Outer gentle flickering room-bounce firelight outside hearth mouth
    // =========================================================================
    this.hearthInnerLight = new THREE.PointLight('#ff7420', 5.6, 2.2, 2);
    this.hearthInnerLight.position.set(0, 0.35, 0.02);
    this.group.add(this.hearthInnerLight);

    this.fireLight = new THREE.PointLight('#ff8a38', 5.4, 6.4, 2);
    this.fireLight.position.set(0, 0.50, 0.56);
    this.group.add(this.fireLight);

    // =========================================================================
    // 6. ~30 SOFT-FEATHERED CIRCULAR RISING EMBER SPARKS
    // =========================================================================
    this.sparkPositions = new Float32Array(this.maxSparks * 3);
    this.sparkMeta = new Float32Array(this.maxSparks * 2);
    this.sparkGeo = new THREE.BufferGeometry();
    this.sparkGeo.setAttribute('position', new THREE.BufferAttribute(this.sparkPositions, 3));
    this.sparkGeo.setAttribute('aMeta', new THREE.BufferAttribute(this.sparkMeta, 2));

    this.sparkMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      },
      vertexShader: /* glsl */ `
        attribute vec2 aMeta;
        uniform float uPixelRatio;
        varying float vAlpha;
        void main() {
          vAlpha = aMeta.y;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = clamp(aMeta.x * 26.0 * uPixelRatio / max(1.0, -mv.z), 1.5, 11.0);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        varying float vAlpha;
        void main() {
          if (vAlpha <= 0.01) discard;
          float d = length(gl_PointCoord - 0.5);
          if (d > 0.5) discard;
          // Soft circular radial feathering
          float radial = 1.0 - smoothstep(0.0, 0.5, d);
          float feather = pow(radial, 2.1);
          vec3 col = mix(vec3(1.0, 0.42, 0.06), vec3(1.0, 0.95, 0.74), smoothstep(0.25, 0.95, radial));
          gl_FragColor = vec4(col * 1.55, feather * vAlpha);
        }
      `,
    });

    const sparkPts = new THREE.Points(this.sparkGeo, this.sparkMat);
    sparkPts.frustumCulled = false;
    this.group.add(sparkPts);

    // Pre-seed ~26 rising sparks so fireplace looks alive immediately on first frame
    for (let i = 0; i < 26; i++) {
      this.spawnSpark(false);
      const sp = this.sparks[this.sparks.length - 1];
      sp.age = Math.random() * sp.maxAge * 0.85;
      sp.pos.y += sp.vel.y * sp.age * 0.65;
    }
  }

  stoke(): void {
    this.stokeBoost = 1.45;
    for (let i = 0; i < 18; i++) {
      this.spawnSpark(true);
    }
  }

  private spawnSpark(burst: boolean): void {
    if (this.sparks.length >= this.maxSparks) {
      this.sparks.shift();
    }
    this.sparks.push({
      pos: new THREE.Vector3(
        (Math.random() - 0.5) * 0.58,
        0.16 + Math.random() * 0.16,
        (Math.random() - 0.5) * 0.22
      ),
      vel: new THREE.Vector3(
        (Math.random() - 0.5) * (burst ? 0.65 : 0.24),
        (burst ? 0.78 : 0.42) + Math.random() * (burst ? 0.72 : 0.38),
        (Math.random() - 0.42) * (burst ? 0.45 : 0.18)
      ),
      age: 0,
      maxAge: 0.95 + Math.random() * 1.05,
      size: burst ? 0.65 + Math.random() * 0.55 : 0.42 + Math.random() * 0.42,
    });
  }

  update(dt: number, elapsed: number): void {
    if (this.stokeBoost > 0) {
      this.stokeBoost = Math.max(0, this.stokeBoost - dt * 0.42);
    }
    const power = 1.0 + this.stokeBoost;

    for (const u of this.flameUniformList) {
      u.uTime.value = elapsed;
      u.uIntensity.value = power;
    }
    this.emberUniforms.uTime.value = elapsed;
    this.emberUniforms.uIntensity.value = power;

    // Gentle pulse on charred log glowing underside cracks
    this.logMat.emissiveIntensity =
      (1.25 + Math.sin(elapsed * 2.1) * 0.18 + this.stokeBoost * 0.55);

    // Dual hearth lights with subtle natural flicker
    const innerFlicker =
      0.93 +
      Math.sin(elapsed * 9.2) * 0.08 +
      Math.sin(elapsed * 17.4) * 0.045 +
      Math.cos(elapsed * 24.3) * 0.025;
    this.hearthInnerLight.intensity = (5.6 + this.stokeBoost * 3.8) * innerFlicker;

    const outerFlicker =
      0.95 +
      Math.sin(elapsed * 6.8 + 0.6) * 0.06 +
      Math.cos(elapsed * 13.5) * 0.035;
    this.fireLight.intensity = (5.4 + this.stokeBoost * 3.6) * outerFlicker;

    // Maintain ~28-30 continuous rising sparks
    const spawnRate = 18 + this.stokeBoost * 16;
    this.passiveSpawn += dt * spawnRate;
    while (this.passiveSpawn >= 1) {
      this.passiveSpawn -= 1;
      if (this.sparks.length < 30 || this.stokeBoost > 0.2) {
        this.spawnSpark(false);
      }
    }

    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i];
      s.age += dt;
      if (s.age >= s.maxAge) {
        this.sparks.splice(i, 1);
        continue;
      }
      s.pos.addScaledVector(s.vel, dt);
      s.vel.x += Math.sin(elapsed * 5.5 + i * 1.7) * dt * 0.36;
      s.vel.y -= dt * 0.14;
    }

    for (let i = 0; i < this.maxSparks; i++) {
      if (i < this.sparks.length) {
        const s = this.sparks[i];
        const t = s.age / s.maxAge;
        this.sparkPositions[i * 3] = s.pos.x;
        this.sparkPositions[i * 3 + 1] = s.pos.y;
        this.sparkPositions[i * 3 + 2] = s.pos.z;
        this.sparkMeta[i * 2] = s.size * (1 - t * 0.45);
        this.sparkMeta[i * 2 + 1] = (1 - t) * Math.min(1, t * 6.5);
      } else {
        this.sparkMeta[i * 2 + 1] = 0;
      }
    }
    this.sparkGeo.attributes.position.needsUpdate = true;
    this.sparkGeo.attributes.aMeta.needsUpdate = true;
  }

  dispose(): void {
    this.sparkGeo.dispose();
    this.sparkMat.dispose();
    this.emberMat.dispose();
    this.logMat.dispose();
    this.logTextures.map.dispose();
    this.logTextures.emissiveMap.dispose();
    this.logTextures.bumpMap.dispose();
    for (const mat of this.flameMaterials) {
      mat.dispose();
    }
  }
}
