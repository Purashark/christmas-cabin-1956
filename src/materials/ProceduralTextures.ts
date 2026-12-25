import * as THREE from 'three';

export interface PBRTextureSet {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function configureRepeat(tex: THREE.CanvasTexture, rx: number, ry: number, srgb: boolean): THREE.CanvasTexture {
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rx, ry);
  tex.anisotropy = 4;
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createCanvasPair(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  return [c, c.getContext('2d')!];
}

export class ProceduralTextureLibrary {
  private cache = new Map<string, PBRTextureSet>();
  private spriteCache = new Map<string, THREE.CanvasTexture>();

  getBrickPBR(repeatX = 3, repeatY = 2): PBRTextureSet {
    const key = `brick_${repeatX}_${repeatY}`;
    const existing = this.cache.get(key);
    if (existing) return existing;

    const size = 512;
    const [cMap, ctxM] = createCanvasPair(size);
    const [cBump, ctxB] = createCanvasPair(size);
    const [cRough, ctxR] = createCanvasPair(size);
    const rand = seededRand(195601);

    // Recessed warm-grey mortar background
    ctxM.fillStyle = '#9c9288';
    ctxM.fillRect(0, 0, size, size);
    ctxB.fillStyle = '#242424';
    ctxB.fillRect(0, 0, size, size);
    ctxR.fillStyle = '#ececec';
    ctxR.fillRect(0, 0, size, size);

    const rows = 14;
    const cols = 7;
    const rowH = size / rows;
    const colW = size / cols;
    const mortar = 3.2;

    const brickPalette = [
      [148, 57, 41],
      [132, 49, 36],
      [162, 69, 49],
      [118, 46, 37],
      [140, 62, 46],
      [104, 43, 38], // dark weathered clinker brick
    ];

    for (let r = 0; r < rows; r++) {
      const offset = r % 2 === 0 ? 0 : colW * 0.5;
      for (let c = -1; c <= cols; c++) {
        const bx = c * colW + offset + mortar * 0.5;
        const by = r * rowH + mortar * 0.5;
        const bw = colW - mortar;
        const bh = rowH - mortar;

        const base = brickPalette[Math.floor(rand() * brickPalette.length)];
        const v = (rand() - 0.5) * 18;
        const cr = Math.min(255, Math.max(40, Math.round(base[0] + v)));
        const cg = Math.min(255, Math.max(20, Math.round(base[1] + v * 0.6)));
        const cb = Math.min(255, Math.max(18, Math.round(base[2] + v * 0.5)));

        ctxM.fillStyle = `rgb(${cr},${cg},${cb})`;
        ctxM.fillRect(bx, by, bw, bh);

        // Subtle weathering gradient & speckles
        const grad = ctxM.createLinearGradient(bx, by, bx, by + bh);
        grad.addColorStop(0, 'rgba(255,235,220,0.08)');
        grad.addColorStop(1, 'rgba(25,12,8,0.16)');
        ctxM.fillStyle = grad;
        ctxM.fillRect(bx, by, bw, bh);

        for (let s = 0; s < 14; s++) {
          const sx = bx + rand() * bw;
          const sy = by + rand() * bh;
          ctxM.fillStyle = rand() > 0.5 ? 'rgba(255,240,225,0.08)' : 'rgba(20,10,8,0.12)';
          ctxM.fillRect(sx, sy, 2 + rand() * 3, 2);
        }

        // Raised brick face in bump
        const bLevel = Math.round(185 + rand() * 48);
        ctxB.fillStyle = `rgb(${bLevel},${bLevel},${bLevel})`;
        ctxB.fillRect(bx + 1, by + 1, bw - 2, bh - 2);

        // Semi-matte clay brick roughness (~0.72 - 0.86)
        const rLevel = Math.round(175 + rand() * 42);
        ctxR.fillStyle = `rgb(${rLevel},${rLevel},${rLevel})`;
        ctxR.fillRect(bx, by, bw, bh);
      }
    }

    const set: PBRTextureSet = {
      map: configureRepeat(new THREE.CanvasTexture(cMap), repeatX, repeatY, true),
      bumpMap: configureRepeat(new THREE.CanvasTexture(cBump), repeatX, repeatY, false),
      roughnessMap: configureRepeat(new THREE.CanvasTexture(cRough), repeatX, repeatY, false),
    };
    this.cache.set(key, set);
    return set;
  }

  getClapboardPBR(baseHex = '#efe0be', repeatX = 2, repeatY = 2): PBRTextureSet {
    const key = `clapboard_${baseHex}_${repeatX}_${repeatY}`;
    const existing = this.cache.get(key);
    if (existing) return existing;

    const size = 512;
    const [cMap, ctxM] = createCanvasPair(size);
    const [cBump, ctxB] = createCanvasPair(size);
    const [cRough, ctxR] = createCanvasPair(size);
    const rand = seededRand(195602);
    const baseColor = new THREE.Color(baseHex);

    const planks = 12;
    const plankH = size / planks;

    for (let i = 0; i < planks; i++) {
      const y = i * plankH;
      const shade = 0.96 + rand() * 0.08;
      const cTop = baseColor.clone().multiplyScalar(shade * 1.03);
      const cBot = baseColor.clone().multiplyScalar(shade * 0.88);

      const g = ctxM.createLinearGradient(0, y, 0, y + plankH);
      g.addColorStop(0, `#${cTop.getHexString()}`);
      g.addColorStop(0.84, `#${cBot.getHexString()}`);
      g.addColorStop(1, '#6f624e');
      ctxM.fillStyle = g;
      ctxM.fillRect(0, y, size, plankH);

      // Fine horizontal wood grain streaks
      for (let gIdx = 0; gIdx < 16; gIdx++) {
        ctxM.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.04)' : 'rgba(70,50,30,0.05)';
        ctxM.fillRect(0, y + rand() * (plankH - 4), size, 1.5);
      }

      // Beveled bump ramp
      const gb = ctxB.createLinearGradient(0, y, 0, y + plankH);
      gb.addColorStop(0, '#555555');
      gb.addColorStop(0.12, '#b0b0b0');
      gb.addColorStop(0.88, '#f0f0f0');
      gb.addColorStop(0.95, '#252525');
      gb.addColorStop(1, '#303030');
      ctxB.fillStyle = gb;
      ctxB.fillRect(0, y, size, plankH);

      // Painted wood satin roughness (~0.48 - 0.62)
      const gr = ctxR.createLinearGradient(0, y, 0, y + plankH);
      gr.addColorStop(0, '#969696');
      gr.addColorStop(0.9, '#828282');
      gr.addColorStop(1, '#d8d8d8');
      ctxR.fillStyle = gr;
      ctxR.fillRect(0, y, size, plankH);
    }

    const set: PBRTextureSet = {
      map: configureRepeat(new THREE.CanvasTexture(cMap), repeatX, repeatY, true),
      bumpMap: configureRepeat(new THREE.CanvasTexture(cBump), repeatX, repeatY, false),
      roughnessMap: configureRepeat(new THREE.CanvasTexture(cRough), repeatX, repeatY, false),
    };
    this.cache.set(key, set);
    return set;
  }

  getFieldstonePBR(repeatX = 1.6, repeatY = 4.2): PBRTextureSet {
    const key = `fieldstone_${repeatX}_${repeatY}`;
    const existing = this.cache.get(key);
    if (existing) return existing;

    const size = 512;
    const [cMap, ctxM] = createCanvasPair(size);
    const [cBump, ctxB] = createCanvasPair(size);
    const [cRough, ctxR] = createCanvasPair(size);
    const rand = seededRand(195603);

    // Deep mortar shadow
    ctxM.fillStyle = '#3c3a39';
    ctxM.fillRect(0, 0, size, size);
    ctxB.fillStyle = '#181818';
    ctxB.fillRect(0, 0, size, size);
    ctxR.fillStyle = '#f0f0f0';
    ctxR.fillRect(0, 0, size, size);

    const stoneTones = [
      [112, 108, 104],
      [94, 92, 95],
      [126, 118, 106],
      [82, 84, 88],
      [104, 96, 88],
      [135, 130, 124],
    ];

    const rows = 11;
    const rowH = size / rows;
    for (let r = 0; r < rows; r++) {
      let x = -18 + (r % 2) * 24;
      while (x < size + 24) {
        const sw = 44 + rand() * 58;
        const sh = rowH * (0.76 + rand() * 0.24);
        const sy = r * rowH + (rowH - sh) * 0.5;
        const tone = stoneTones[Math.floor(rand() * stoneTones.length)];
        const d = (rand() - 0.5) * 20;

        ctxM.save();
        ctxM.beginPath();
        ctxM.roundRect(x + 3, sy + 2.5, sw - 6, sh - 5, 9 + rand() * 7);
        ctxM.fillStyle = `rgb(${Math.round(tone[0] + d)},${Math.round(tone[1] + d)},${Math.round(tone[2] + d)})`;
        ctxM.fill();
        // Snow frost dusting on upper rim
        if (rand() > 0.65) {
          ctxM.fillStyle = 'rgba(222,235,248,0.22)';
          ctxM.fillRect(x + 8, sy + 3, sw - 16, 4);
        }
        ctxM.restore();

        ctxB.beginPath();
        ctxB.roundRect(x + 4, sy + 3, sw - 8, sh - 6, 8);
        const bv = Math.round(160 + rand() * 85);
        ctxB.fillStyle = `rgb(${bv},${bv},${bv})`;
        ctxB.fill();

        ctxR.beginPath();
        ctxR.roundRect(x + 3, sy + 2.5, sw - 6, sh - 5, 8);
        const rv = Math.round(170 + rand() * 55);
        ctxR.fillStyle = `rgb(${rv},${rv},${rv})`;
        ctxR.fill();

        x += sw;
      }
    }

    const set: PBRTextureSet = {
      map: configureRepeat(new THREE.CanvasTexture(cMap), repeatX, repeatY, true),
      bumpMap: configureRepeat(new THREE.CanvasTexture(cBump), repeatX, repeatY, false),
      roughnessMap: configureRepeat(new THREE.CanvasTexture(cRough), repeatX, repeatY, false),
    };
    this.cache.set(key, set);
    return set;
  }

  getSnowPBR(repeatX = 6, repeatY = 6): PBRTextureSet {
    const key = `snow_${repeatX}_${repeatY}`;
    const existing = this.cache.get(key);
    if (existing) return existing;

    const size = 512;
    const [cMap, ctxM] = createCanvasPair(size);
    const [cBump, ctxB] = createCanvasPair(size);
    const [cRough, ctxR] = createCanvasPair(size);
    const rand = seededRand(195604);

    ctxM.fillStyle = '#dde7f3';
    ctxM.fillRect(0, 0, size, size);
    ctxB.fillStyle = '#808080';
    ctxB.fillRect(0, 0, size, size);
    ctxR.fillStyle = '#c8c8c8';
    ctxR.fillRect(0, 0, size, size);

    // Soft wind-swept snow drifts
    for (let i = 0; i < 120; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const rx = 28 + rand() * 72;
      const ry = 18 + rand() * 48;
      const bright = rand() > 0.45;
      const g = ctxB.createRadialGradient(x, y, 2, x, y, rx);
      g.addColorStop(0, bright ? 'rgba(230,230,230,0.28)' : 'rgba(40,40,40,0.22)');
      g.addColorStop(1, 'rgba(128,128,128,0)');
      ctxB.fillStyle = g;
      ctxB.beginPath();
      ctxB.ellipse(x, y, rx, ry, rand() * Math.PI, 0, Math.PI * 2);
      ctxB.fill();

      const gm = ctxM.createRadialGradient(x, y, 2, x, y, rx);
      gm.addColorStop(0, bright ? 'rgba(248,252,255,0.22)' : 'rgba(182,202,226,0.16)');
      gm.addColorStop(1, 'rgba(221,231,243,0)');
      ctxM.fillStyle = gm;
      ctxM.beginPath();
      ctxM.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
      ctxM.fill();
    }

    // Fine crystalline sparkle micro-roughness (low roughness glints!)
    for (let i = 0; i < 2400; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const isGlint = rand() > 0.82;
      ctxR.fillStyle = isGlint ? '#222222' : '#d6d6d6';
      ctxR.fillRect(x, y, isGlint ? 1.8 : 2.5, isGlint ? 1.8 : 2.5);
      if (isGlint) {
        ctxM.fillStyle = 'rgba(255,255,255,0.65)';
        ctxM.fillRect(x, y, 1.5, 1.5);
      }
    }

    const set: PBRTextureSet = {
      map: configureRepeat(new THREE.CanvasTexture(cMap), repeatX, repeatY, true),
      bumpMap: configureRepeat(new THREE.CanvasTexture(cBump), repeatX, repeatY, false),
      roughnessMap: configureRepeat(new THREE.CanvasTexture(cRough), repeatX, repeatY, false),
    };
    this.cache.set(key, set);
    return set;
  }

  getSnowRoadPBR(repeatX = 1, repeatY = 8): PBRTextureSet {
    const key = `snowroad_${repeatX}_${repeatY}`;
    const existing = this.cache.get(key);
    if (existing) return existing;

    const size = 512;
    const [cMap, ctxM] = createCanvasPair(size);
    const [cBump, ctxB] = createCanvasPair(size);
    const [cRough, ctxR] = createCanvasPair(size);
    const rand = seededRand(195605);

    // Packed winter asphalt / snow slush base
    ctxM.fillStyle = '#8b99ac';
    ctxM.fillRect(0, 0, size, size);
    ctxB.fillStyle = '#909090';
    ctxB.fillRect(0, 0, size, size);
    ctxR.fillStyle = '#cfcfcf';
    ctxR.fillRect(0, 0, size, size);

    // Snow banks on road edges
    const edgeL = ctxM.createLinearGradient(0, 0, size * 0.24, 0);
    edgeL.addColorStop(0, '#d6e3f2');
    edgeL.addColorStop(1, 'rgba(214,227,242,0)');
    ctxM.fillStyle = edgeL;
    ctxM.fillRect(0, 0, size * 0.25, size);

    const edgeR = ctxM.createLinearGradient(size, 0, size * 0.76, 0);
    edgeR.addColorStop(0, '#d6e3f2');
    edgeR.addColorStop(1, 'rgba(214,227,242,0)');
    ctxM.fillStyle = edgeR;
    ctxM.fillRect(size * 0.75, 0, size * 0.25, size);

    // Center snow ridge between tire tracks
    const mid = ctxM.createLinearGradient(size * 0.4, 0, size * 0.6, 0);
    mid.addColorStop(0, 'rgba(205,220,236,0)');
    mid.addColorStop(0.5, 'rgba(216,229,244,0.68)');
    mid.addColorStop(1, 'rgba(205,220,236,0)');
    ctxM.fillStyle = mid;
    ctxM.fillRect(size * 0.4, 0, size * 0.2, size);

    // Glossy icy tire track ruts (low roughness -> realistic taillight & lamp reflections!)
    const trackCenters = [size * 0.3, size * 0.7];
    for (const tc of trackCenters) {
      const gt = ctxM.createLinearGradient(tc - 42, 0, tc + 42, 0);
      gt.addColorStop(0, 'rgba(56,67,82,0)');
      gt.addColorStop(0.5, 'rgba(48,58,72,0.75)');
      gt.addColorStop(1, 'rgba(56,67,82,0)');
      ctxM.fillStyle = gt;
      ctxM.fillRect(tc - 42, 0, 84, size);

      // Low roughness ice sheen in wheel tracks
      const gr = ctxR.createLinearGradient(tc - 36, 0, tc + 36, 0);
      gr.addColorStop(0, 'rgba(52,52,52,0)');
      gr.addColorStop(0.5, 'rgba(46,46,46,0.92)');
      gr.addColorStop(1, 'rgba(52,52,52,0)');
      ctxR.fillStyle = gr;
      ctxR.fillRect(tc - 36, 0, 72, size);

      // Recessed rut in bump
      const gb = ctxB.createLinearGradient(tc - 36, 0, tc + 36, 0);
      gb.addColorStop(0, 'rgba(22,22,22,0)');
      gb.addColorStop(0.5, 'rgba(22,22,22,0.85)');
      gb.addColorStop(1, 'rgba(22,22,22,0)');
      ctxB.fillStyle = gb;
      ctxB.fillRect(tc - 36, 0, 72, size);
    }

    // Subtle tread noise
    for (let i = 0; i < 1600; i++) {
      const x = rand() * size;
      const y = rand() * size;
      ctxM.fillStyle = rand() > 0.5 ? 'rgba(235,244,255,0.12)' : 'rgba(20,28,38,0.12)';
      ctxM.fillRect(x, y, 2, 4 + rand() * 6);
    }

    const set: PBRTextureSet = {
      map: configureRepeat(new THREE.CanvasTexture(cMap), repeatX, repeatY, true),
      bumpMap: configureRepeat(new THREE.CanvasTexture(cBump), repeatX, repeatY, false),
      roughnessMap: configureRepeat(new THREE.CanvasTexture(cRough), repeatX, repeatY, false),
    };
    this.cache.set(key, set);
    return set;
  }

  getWoodFloorPBR(repeatX = 3, repeatY = 3): PBRTextureSet {
    const key = `woodfloor_${repeatX}_${repeatY}`;
    const existing = this.cache.get(key);
    if (existing) return existing;

    const size = 512;
    const [cMap, ctxM] = createCanvasPair(size);
    const [cBump, ctxB] = createCanvasPair(size);
    const [cRough, ctxR] = createCanvasPair(size);
    const rand = seededRand(195606);

    const planks = 8;
    const ph = size / planks;
    for (let i = 0; i < planks; i++) {
      const y = i * ph;
      const tone = 92 + Math.floor(rand() * 34);
      ctxM.fillStyle = `rgb(${tone + 22}, ${Math.round(tone * 0.68)}, ${Math.round(tone * 0.4)})`;
      ctxM.fillRect(0, y, size, ph);

      for (let g = 0; g < 24; g++) {
        ctxM.fillStyle = rand() > 0.5 ? 'rgba(255,220,175,0.06)' : 'rgba(35,18,8,0.09)';
        ctxM.fillRect(0, y + rand() * ph, size, 1.5 + rand() * 2);
      }

      // Plank seams
      ctxM.fillStyle = 'rgba(28,14,6,0.55)';
      ctxM.fillRect(0, y, size, 2);
      const jointX = Math.floor(rand() * size);
      ctxM.fillRect(jointX, y, 2, ph);

      ctxB.fillStyle = '#c8c8c8';
      ctxB.fillRect(0, y + 2, size, ph - 2);
      ctxB.fillStyle = '#202020';
      ctxB.fillRect(0, y, size, 2);
      ctxB.fillRect(jointX, y, 2, ph);

      // Warm varnished oak sheen (~0.32 - 0.45 roughness)
      const rv = Math.round(78 + rand() * 34);
      ctxR.fillStyle = `rgb(${rv},${rv},${rv})`;
      ctxR.fillRect(0, y, size, ph);
    }

    const set: PBRTextureSet = {
      map: configureRepeat(new THREE.CanvasTexture(cMap), repeatX, repeatY, true),
      bumpMap: configureRepeat(new THREE.CanvasTexture(cBump), repeatX, repeatY, false),
      roughnessMap: configureRepeat(new THREE.CanvasTexture(cRough), repeatX, repeatY, false),
    };
    this.cache.set(key, set);
    return set;
  }

  getWallpaperPBR(repeatX = 4, repeatY = 2): PBRTextureSet {
    const key = `wallpaper_${repeatX}_${repeatY}`;
    const existing = this.cache.get(key);
    if (existing) return existing;

    const size = 512;
    const [cMap, ctxM] = createCanvasPair(size);
    const [cBump, ctxB] = createCanvasPair(size);
    const [cRough, ctxR] = createCanvasPair(size);

    // Classic 1950s warm sage-cream striped Christmas parlor wallpaper
    ctxM.fillStyle = '#e7dcc8';
    ctxM.fillRect(0, 0, size, size);
    ctxB.fillStyle = '#808080';
    ctxB.fillRect(0, 0, size, size);
    ctxR.fillStyle = '#d4d4d4';
    ctxR.fillRect(0, 0, size, size);

    const stripeCount = 8;
    const sw = size / stripeCount;
    for (let i = 0; i < stripeCount; i++) {
      if (i % 2 === 0) {
        ctxM.fillStyle = 'rgba(132, 146, 126, 0.22)';
        ctxM.fillRect(i * sw, 0, sw * 0.55, size);
      }
      ctxM.fillStyle = 'rgba(182, 146, 92, 0.25)';
      ctxM.fillRect(i * sw + sw * 0.55, 0, 2, size);
    }

    // Subtle vintage diamond motif
    ctxM.strokeStyle = 'rgba(164, 134, 88, 0.16)';
    ctxM.lineWidth = 2;
    for (let y = 32; y < size; y += 64) {
      for (let x = 32; x < size; x += 64) {
        ctxM.beginPath();
        ctxM.moveTo(x, y - 10);
        ctxM.lineTo(x + 8, y);
        ctxM.lineTo(x, y + 10);
        ctxM.lineTo(x - 8, y);
        ctxM.closePath();
        ctxM.stroke();
      }
    }

    const set: PBRTextureSet = {
      map: configureRepeat(new THREE.CanvasTexture(cMap), repeatX, repeatY, true),
      bumpMap: configureRepeat(new THREE.CanvasTexture(cBump), repeatX, repeatY, false),
      roughnessMap: configureRepeat(new THREE.CanvasTexture(cRough), repeatX, repeatY, false),
    };
    this.cache.set(key, set);
    return set;
  }

  getRugTexture(): THREE.CanvasTexture {
    const key = 'vintage_rug';
    const existing = this.spriteCache.get(key);
    if (existing) return existing;

    const size = 512;
    const [canvas, ctx] = createCanvasPair(size);

    ctx.fillStyle = '#6f2222';
    ctx.fillRect(0, 0, size, size);

    // Ornate festive border bands
    const borders: Array<[number, string, number]> = [
      [18, '#c99e56', 10],
      [34, '#214531', 20],
      [62, '#e2d0ab', 8],
      [78, '#8d2a2a', 14],
    ];
    for (const [inset, col, lw] of borders) {
      ctx.strokeStyle = col;
      ctx.lineWidth = lw;
      ctx.strokeRect(inset, inset, size - inset * 2, size - inset * 2);
    }

    // Center medallion
    ctx.save();
    ctx.translate(size / 2, size / 2);
    ctx.fillStyle = '#204531';
    ctx.beginPath();
    ctx.ellipse(0, 0, 118, 92, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#d8b068';
    ctx.lineWidth = 6;
    ctx.stroke();

    ctx.fillStyle = '#8b2426';
    ctx.beginPath();
    ctx.ellipse(0, 0, 68, 52, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Fine woven thread grain
    const rand = seededRand(195607);
    for (let i = 0; i < 4000; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(255,240,210,0.06)' : 'rgba(20,8,6,0.08)';
      ctx.fillRect(rand() * size, rand() * size, 3, 1.5);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    this.spriteCache.set(key, tex);
    return tex;
  }

  getSoftGlowSprite(innerRgba = 'rgba(255,232,175,1)', midRgba = 'rgba(255,180,82,0.36)'): THREE.CanvasTexture {
    const key = `glow_${innerRgba}_${midRgba}`;
    const existing = this.spriteCache.get(key);
    if (existing) return existing;

    const size = 256;
    const [canvas, ctx] = createCanvasPair(size);
    const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    g.addColorStop(0, innerRgba);
    g.addColorStop(0.32, midRgba);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.spriteCache.set(key, tex);
    return tex;
  }

  getSmokePuffTexture(): THREE.CanvasTexture {
    const key = 'smoke_puff';
    const existing = this.spriteCache.get(key);
    if (existing) return existing;

    const size = 256;
    const [canvas, ctx] = createCanvasPair(size);
    const rand = seededRand(195608);

    ctx.clearRect(0, 0, size, size);
    for (let i = 0; i < 14; i++) {
      const angle = rand() * Math.PI * 2;
      const dist = rand() * 34;
      const x = size / 2 + Math.cos(angle) * dist;
      const y = size / 2 + Math.sin(angle) * dist;
      const r = 46 + rand() * 44;
      const g = ctx.createRadialGradient(x, y, 4, x, y, r);
      g.addColorStop(0, 'rgba(235, 242, 252, 0.24)');
      g.addColorStop(0.55, 'rgba(210, 224, 240, 0.10)');
      g.addColorStop(1, 'rgba(200, 215, 235, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.spriteCache.set(key, tex);
    return tex;
  }

  getFrostMaskTexture(): THREE.CanvasTexture {
    const key = 'frost_mask';
    const existing = this.spriteCache.get(key);
    if (existing) return existing;

    // Aspect-matched resolution (1.79m x 2.44m -> ~0.734) so ice crystals stay isotropic
    const width = 512;
    const height = 704;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d')!;
    const imgData = ctx.createImageData(width, height);
    const data = imgData.data;

    // Deterministic 2D value noise, fBm & ridged crystal noise for feathered frost dendrites
    const hash2 = (ix: number, iy: number): number => {
      let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + 195609;
      n = Math.imul(n ^ (n >>> 13), 1274126177);
      return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
    };

    const valueNoise = (x: number, y: number): number => {
      const ix = Math.floor(x);
      const iy = Math.floor(y);
      const fx = x - ix;
      const fy = y - iy;
      const ux = fx * fx * (3 - 2 * fx);
      const uy = fy * fy * (3 - 2 * fy);
      const a = hash2(ix, iy);
      const b = hash2(ix + 1, iy);
      const c = hash2(ix, iy + 1);
      const d = hash2(ix + 1, iy + 1);
      return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
    };

    const fbm = (x: number, y: number, octaves = 4): number => {
      let sum = 0;
      let amp = 0.5;
      let freq = 1;
      for (let o = 0; o < octaves; o++) {
        sum += valueNoise(x * freq, y * freq) * amp;
        freq *= 2.07;
        amp *= 0.5;
      }
      return sum;
    };

    const ridgedCrystal = (x: number, y: number): number => {
      let sum = 0;
      let amp = 0.55;
      let freq = 1;
      for (let o = 0; o < 3; o++) {
        const n = valueNoise(x * freq, y * freq) * 2 - 1;
        const r = 1 - Math.abs(n);
        sum += r * r * amp;
        freq *= 2.15;
        amp *= 0.48;
      }
      return sum;
    };

    const smoothstep = (e0: number, e1: number, x: number): number => {
      const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
      return t * t * (3 - 2 * t);
    };

    // Arch window physical geometry in meters (matches archGlassGeo & living_room_shell.glb mullions)
    // u in [0, 1] -> wx in [-0.895, +0.895] (1.79m wide)
    // v in [0, 1] -> wy in [-1.22, +1.22] (2.44m tall), arch spring line at wy = 0.32 (v ~= 0.631)
    const archR = 0.895;
    const winW = archR * 2;
    const winH = 2.44;
    const springY = 0.32;
    const xBars = [-archR, -archR / 3, archR / 3, archR];
    const yBars = [-1.22, -0.71, -0.20, springY];
    const innerArchR = 0.345;
    const spokeStep = Math.PI / 6; // 30 deg sunburst radial mullions in arch fanlight

    for (let py = 0; py < height; py++) {
      // CanvasTexture defaults to flipY = true: canvas top (py=0) maps to uv.v = 1.0 (arch crown)
      const v = 1 - py / (height - 1);
      const wy = v * winH - 1.22;

      for (let px = 0; px < width; px++) {
        const u = px / (width - 1);
        const wx = (u - 0.5) * winW;

        let paneEdge = 1.0;
        let paneCorner = 1.0;
        let outerFrameBoost = 0.0;
        let growDirX = 0.0;
        let growDirY = 0.0;

        if (wy <= springY) {
          // Lower 3x3 rectangular mullions
          let colIdx = 0;
          if (wx >= xBars[2]) colIdx = 2;
          else if (wx >= xBars[1]) colIdx = 1;
          let rowIdx = 0;
          if (wy >= yBars[2]) rowIdx = 2;
          else if (wy >= yBars[1]) rowIdx = 1;

          const x0 = xBars[colIdx];
          const x1 = xBars[colIdx + 1];
          const y0 = yBars[rowIdx];
          const y1 = yBars[rowIdx + 1];

          const dxL = Math.max(0, wx - x0);
          const dxR = Math.max(0, x1 - wx);
          const dyB = Math.max(0, wy - y0);
          const dyT = Math.max(0, y1 - wy);

          const dxMin = Math.min(dxL, dxR);
          const dyMin = Math.min(dyB, dyT);
          paneEdge = Math.min(dxMin, dyMin);
          paneCorner = Math.hypot(dxMin, dyMin);

          // Inward crystal growth direction from nearest mullion/corner into pane center
          const cx = (x0 + x1) * 0.5;
          const cy = (y0 + y1) * 0.5;
          const vx = cx - wx;
          const vy = cy - wy;
          const vLen = Math.hypot(vx, vy) + 1e-4;
          growDirX = vx / vLen;
          growDirY = vy / vLen;

          // Cold-bridge boost along outer sill & side window jambs
          const dOuterSide = Math.min(Math.max(0, wx + archR), Math.max(0, archR - wx));
          const dSill = Math.max(0, wy + 1.22);
          outerFrameBoost =
            smoothstep(0.24, 0.0, dSill) * 0.42 +
            smoothstep(0.18, 0.0, dOuterSide) * 0.28;
        } else {
          // Upper semicircular sunburst arch fanlight
          const ry = wy - springY;
          const r = Math.hypot(wx, ry);
          const ang = Math.atan2(ry, wx); // [0, PI]

          const dArchOuter = Math.max(0, archR - r);
          const dSpring = Math.max(0, ry);
          const dInnerArc = Math.abs(r - innerArchR);

          // Radial fanlight spokes in outer ring (30°, 60°, 90°, 120°, 150°) and inner hub (60°, 120°)
          let dSpoke = 1.0;
          if (r >= innerArchR - 0.02) {
            const nearest = Math.round(ang / spokeStep) * spokeStep;
            dSpoke = r * Math.abs(ang - nearest);
          } else {
            const innerStep = Math.PI / 3;
            const nearest = Math.round(ang / innerStep) * innerStep;
            dSpoke = r * Math.abs(ang - nearest);
          }

          const dRadial = r >= innerArchR ? Math.min(dArchOuter, dInnerArc) : Math.min(dInnerArc, dSpring);
          const dAngular = Math.min(dSpoke, dSpring);
          paneEdge = Math.min(dRadial, dAngular);
          paneCorner = Math.hypot(dRadial, dAngular);

          // Growth direction inward away from arch rim / spokes
          const rSafe = r + 1e-4;
          growDirX = -wx / rSafe;
          growDirY = -ry / rSafe;

          outerFrameBoost =
            smoothstep(0.22, 0.0, dArchOuter) * 0.36 +
            smoothstep(0.11, 0.0, dSpring) * 0.16;
        }

        // Physical scale coordinates for isotropic frost crystal patterns
        const sx = wx * 3.4;
        const sy = wy * 3.4;

        // Domain warp for organic frost creep
        const w1 = fbm(sx * 1.9 + 2.7, sy * 1.9 + 1.3, 3) - 0.5;
        const w2 = fbm(sx * 1.9 + 7.4, sy * 1.9 + 5.8, 3) - 0.5;

        // Anisotropic feathered fern-like ice dendrites oriented along inward growth vector
        const along = (sx + w1 * 0.45) * growDirX + (sy + w2 * 0.45) * growDirY;
        const across = -(sx + w1 * 0.45) * growDirY + (sy + w2 * 0.45) * growDirX;
        const feather = ridgedCrystal(along * 4.2 + 11.3, across * 13.5 + 4.1);
        const starVein = ridgedCrystal((sx + w1 * 0.25) * 9.5 + 3.2, (sy + w2 * 0.25) * 9.5 + 8.7);
        const microRime = valueNoise(sx * 34.0 + w1 * 2.2, sy * 34.0 + w2 * 2.2);
        const sparkle = valueNoise(sx * 68.0, sy * 68.0);

        // Edge rime + corner crystal clusters (each pane center stays cleanly transparent)
        const edgeBand = smoothstep(0.115 + w1 * 0.048, 0.0, paneEdge);
        const cornerBurst = smoothstep(0.245 + w2 * 0.068, 0.015, paneCorner);
        const rimMist = Math.min(1, edgeBand * 0.72 + cornerBurst * 0.88 + outerFrameBoost);

        // Sharp crystalline lace extends further than solid rime, breaking up any soft airbrush feel
        const crystalReach = smoothstep(0.21 + w1 * 0.055, 0.01, paneEdge) * 0.55 +
          smoothstep(0.32 + w2 * 0.07, 0.02, paneCorner) * 0.75 +
          outerFrameBoost * 0.7;
        const dendriteMask = smoothstep(0.34, 0.76, feather * 0.62 + starVein * 0.48) * Math.min(1, crystalReach);

        // Combine solid frosted rime near wood mullions + delicate lacy ice feathers toward pane interior
        const baseFrost = smoothstep(0.18, 0.84, rimMist * (0.58 + 0.52 * fbm(sx * 4.5, sy * 4.5, 3)));
        const combined = Math.max(baseFrost * 0.88, dendriteMask * 0.92) + dendriteMask * microRime * 0.18;
        const crisp = smoothstep(0.08, 0.92, combined) * (0.82 + 0.18 * sparkle);

        const alpha = Math.max(0, Math.min(0.94, crisp * 0.92));
        const idx = (py * width + px) * 4;
        // Cool glacial frost with bright sparkling dendritic ridges
        const crystalHighlight = (feather * 0.5 + starVein * 0.5) * 26 + sparkle * 10;
        data[idx] = Math.min(255, Math.round(216 + crystalHighlight));
        data[idx + 1] = Math.min(255, Math.round(234 + crystalHighlight * 0.82));
        data[idx + 2] = 255;
        data[idx + 3] = Math.round(alpha * 255);
      }
    }

    ctx.putImageData(imgData, 0, 0);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    this.spriteCache.set(key, tex);
    return tex;
  }

  /**
   * Organic feathered alpha mask for the 1956 front-yard brick walkway.
   * Keeps the central brick course crisp and solid while feathering both lateral
   * edges with wind-sculpted wavy snow-drift erosion so the path never reads
   * like a hard-edged carpet pasted on snow.
   */
  getWalkwayBrickAlphaMask(): THREE.CanvasTexture {
    const key = 'walkway_brick_alpha_mask_v1';
    const existing = this.spriteCache.get(key);
    if (existing) return existing;

    const width = 256;
    const height = 512;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d')!;
    const imgData = ctx.createImageData(width, height);
    const data = imgData.data;

    const hash2 = (ix: number, iy: number): number => {
      const n = Math.sin(ix * 127.1 + iy * 311.7 + 19.56) * 43758.5453123;
      return n - Math.floor(n);
    };
    const vNoise = (x: number, y: number): number => {
      const ix = Math.floor(x);
      const iy = Math.floor(y);
      const fx = x - ix;
      const fy = y - iy;
      const ux = fx * fx * (3 - 2 * fx);
      const uy = fy * fy * (3 - 2 * fy);
      const a = hash2(ix, iy);
      const b = hash2(ix + 1, iy);
      const c = hash2(ix, iy + 1);
      const d = hash2(ix + 1, iy + 1);
      return (a + (b - a) * ux) * (1 - uy) + (c + (d - c) * ux) * uy;
    };
    const fbm = (x: number, y: number): number =>
      vNoise(x, y) * 0.56 + vNoise(x * 2.1 + 4.3, y * 2.1 + 1.7) * 0.29 + vNoise(x * 4.4 + 9.1, y * 4.4 + 6.2) * 0.15;
    const smooth = (e0: number, e1: number, x: number): number => {
      const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
      return t * t * (3 - 2 * t);
    };

    for (let py = 0; py < height; py++) {
      const v = py / (height - 1);
      // Softly feather front/rear endpoints (porch step apron & street curb merge)
      const endFade = smooth(0.0, 0.055, v) * smooth(0.0, 0.085, 1.0 - v);
      for (let px = 0; px < width; px++) {
        const u = px / (width - 1);
        const distCenter = Math.abs(u - 0.5) * 2.0; // 0 at centerline, 1 at outer border
        const sideSign = u < 0.5 ? 1.0 : 3.7;
        const driftWave =
          (fbm(u * 4.2 + sideSign, v * 5.8 + sideSign * 0.6) - 0.5) * 0.24 +
          (vNoise(u * 13.0 + sideSign * 2.0, v * 17.5) - 0.5) * 0.09;
        // Solid interior across ~72% of width, irregular wind-drifted fade across outer edges
        const edgeCut = 0.80 + driftWave;
        const lateralMask = 1.0 - smooth(edgeCut - 0.16, edgeCut + 0.09, distCenter);
        const val = Math.round(Math.max(0, Math.min(1, lateralMask * endFade)) * 255);
        const idx = (py * width + px) * 4;
        data[idx] = val;
        data[idx + 1] = val;
        data[idx + 2] = val;
        data[idx + 3] = 255;
      }
    }
    ctx.putImageData(imgData, 0, 0);

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.needsUpdate = true;
    this.spriteCache.set(key, tex);
    return tex;
  }

  /**
   * Complementary windblown snow-apron alpha mask flanking both sides of the brick walkway.
   * Solid snow along the outer shoulders, breaking into delicate wind-swept snow tongues
   * and scattered frost wisps encroaching organically onto the brick edges.
   */
  getWalkwaySnowDriftMask(): THREE.CanvasTexture {
    const key = 'walkway_snow_drift_mask_v1';
    const existing = this.spriteCache.get(key);
    if (existing) return existing;

    const width = 256;
    const height = 512;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d')!;
    const imgData = ctx.createImageData(width, height);
    const data = imgData.data;

    const hash2 = (ix: number, iy: number): number => {
      const n = Math.sin(ix * 127.1 + iy * 311.7 + 56.19) * 43758.5453123;
      return n - Math.floor(n);
    };
    const vNoise = (x: number, y: number): number => {
      const ix = Math.floor(x);
      const iy = Math.floor(y);
      const fx = x - ix;
      const fy = y - iy;
      const ux = fx * fx * (3 - 2 * fx);
      const uy = fy * fy * (3 - 2 * fy);
      const a = hash2(ix, iy);
      const b = hash2(ix + 1, iy);
      const c = hash2(ix, iy + 1);
      const d = hash2(ix + 1, iy + 1);
      return (a + (b - a) * ux) * (1 - uy) + (c + (d - c) * ux) * uy;
    };
    const fbm = (x: number, y: number): number =>
      vNoise(x, y) * 0.54 + vNoise(x * 2.2 + 3.1, y * 2.2 + 7.4) * 0.30 + vNoise(x * 5.0 + 1.9, y * 5.0 + 2.8) * 0.16;
    const smooth = (e0: number, e1: number, x: number): number => {
      const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
      return t * t * (3 - 2 * t);
    };

    for (let py = 0; py < height; py++) {
      const v = py / (height - 1);
      // Taper cleanly at the porch step & curb ends
      const endFade = smooth(0.0, 0.08, v) * smooth(0.0, 0.10, 1.0 - v);
      for (let px = 0; px < width; px++) {
        const u = px / (width - 1);
        const distCenter = Math.abs(u - 0.5) * 2.0; // 0 center, 1 outer snow-ground merge
        const sideSign = u < 0.5 ? 2.1 : 6.4;
        // Diagonal winter wind streaks blowing lightly across the brick path
        const drift = fbm(u * 4.5 + v * 1.1 + sideSign, v * 6.2 + sideSign);
        const fineGrain = vNoise(u * 18.0 + sideSign, v * 26.0);

        // Outer edge merges softly into snow ground (fades back down near 1.0 so no hard outer seam)
        const outerFade = 1.0 - smooth(0.84, 1.0, distCenter);
        // Inner snow tongues encroach irregularly into the brick borders (distCenter ~ 0.44..0.72)
        const innerEdge = 0.56 + (drift - 0.5) * 0.24 + (fineGrain - 0.5) * 0.08;
        const snowShoulder = smooth(innerEdge - 0.10, innerEdge + 0.14, distCenter);

        // Very faint blown-powder dust wisps near edges of the clear brick center (keeps bricks clearly legible)
        const powderWisps =
          smooth(0.64, 0.88, drift * 0.72 + fineGrain * 0.28) *
          smooth(0.24, 0.58, distCenter) *
          0.26;

        const alpha = Math.max(0, Math.min(1, (snowShoulder * 0.96 + powderWisps) * outerFade * endFade));
        const val = Math.round(alpha * 255);
        const idx = (py * width + px) * 4;
        data[idx] = val;
        data[idx + 1] = val;
        data[idx + 2] = val;
        data[idx + 3] = 255;
      }
    }
    ctx.putImageData(imgData, 0, 0);

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.needsUpdate = true;
    this.spriteCache.set(key, tex);
    return tex;
  }

  /**
   * Soft diffused glow rectangle for distant skyline windows so far-away city lights
   * read as atmospheric winter-night points instead of razor-sharp yellow stickers.
   */
  getDistantCityWindowTexture(): THREE.CanvasTexture {
    const key = 'distant_city_window_soft_v1';
    const existing = this.spriteCache.get(key);
    if (existing) return existing;

    const size = 32;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, size, size);

    // Subtle soft atmospheric halo around a diffused warm window core
    const rad = ctx.createRadialGradient(size * 0.5, size * 0.5, size * 0.08, size * 0.5, size * 0.5, size * 0.5);
    rad.addColorStop(0.0, 'rgba(255, 255, 255, 0.96)');
    rad.addColorStop(0.42, 'rgba(255, 255, 255, 0.72)');
    rad.addColorStop(0.75, 'rgba(255, 255, 255, 0.22)');
    rad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
    ctx.fillStyle = rad;
    ctx.fillRect(0, 0, size, size);

    // Soft interior pane core slightly brighter in center
    ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.fillRect(size * 0.24, size * 0.22, size * 0.52, size * 0.56);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.needsUpdate = true;
    this.spriteCache.set(key, tex);
    return tex;
  }

  dispose(): void {
    for (const set of this.cache.values()) {
      set.map.dispose();
      set.bumpMap.dispose();
      set.roughnessMap.dispose();
    }
    this.cache.clear();
    for (const tex of this.spriteCache.values()) {
      tex.dispose();
    }
    this.spriteCache.clear();
  }
}
