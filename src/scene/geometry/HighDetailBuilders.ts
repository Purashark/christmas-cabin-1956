import * as THREE from 'three';

/**
 * Merge multiple BufferGeometries (position, normal, uv) into a single static BufferGeometry
 * so rich multi-part organic structures (e.g. branching winter elms, ornate gables, antlers)
 * render in a SINGLE Draw Call!
 */
export function mergeStaticGeometries(geometries: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const normalized: THREE.BufferGeometry[] = [];
  let totalVerts = 0;

  for (const raw of geometries) {
    const g = raw.index ? raw.toNonIndexed() : raw.clone();
    if (!g.attributes.normal) {
      g.computeVertexNormals();
    }
    const pos = g.attributes.position;
    if (!g.attributes.uv) {
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(pos.count * 2), 2));
    }
    normalized.push(g);
    totalVerts += pos.count;
  }

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);

  let offset = 0;
  for (const g of normalized) {
    const pos = g.attributes.position;
    const norm = g.attributes.normal;
    const uv = g.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      const i3 = (offset + i) * 3;
      const i2 = (offset + i) * 2;
      positions[i3] = pos.getX(i);
      positions[i3 + 1] = pos.getY(i);
      positions[i3 + 2] = pos.getZ(i);

      normals[i3] = norm.getX(i);
      normals[i3 + 1] = norm.getY(i);
      normals[i3 + 2] = norm.getZ(i);

      uvs[i2] = uv.getX(i);
      uvs[i2 + 1] = uv.getY(i);
    }
    offset += pos.count;
    g.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  merged.computeBoundingSphere();
  return merged;
}

/**
 * Creates a sculpted, softly drifted winter snow blanket (replaces flat rigid roof slabs!).
 * Features organic wind-sculpted ripples, pillowed crown, and gently rounded overhanging eaves.
 */
export function createSculptedSnowSlab(
  width: number,
  depth: number,
  thickness: number,
  segX = 24,
  segZ = 16,
  seed = 1.0
): THREE.BufferGeometry {
  const geo = new THREE.BoxGeometry(width, thickness, depth, segX, 2, segZ);
  const pos = geo.attributes.position;
  const halfW = width * 0.5;
  const halfD = depth * 0.5;
  const halfT = thickness * 0.5;

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    const nx = halfW > 1e-4 ? x / halfW : 0; // -1..1
    const nz = halfD > 1e-4 ? z / halfD : 0; // -1..1
    const edgeFactor = Math.max(Math.abs(nx), Math.abs(nz));
    const edgeRound = Math.max(0, 1 - Math.pow(edgeFactor, 5.0));

    // Wind-drifted multi-frequency snow undulations
    const drift =
      Math.sin(x * 0.95 + seed * 3.1) * Math.cos(z * 1.15 - seed * 1.7) * 0.055 +
      Math.sin(x * 2.1 - z * 1.7 + seed * 5.2) * 0.022 +
      Math.cos(x * 0.45 + z * 0.6) * 0.032;

    if (y > 0) {
      // Pillowed snow top surface tapering gently toward the edges
      y = halfT * (0.48 + 0.52 * edgeRound) + drift * (0.35 + 0.65 * edgeRound);
    } else if (y < 0) {
      // Soft slightly drooping snow eaves around outer rim
      const droop = Math.pow(Math.max(0, edgeFactor - 0.72) / 0.28, 2.0) * (0.04 + 0.025 * Math.sin(x * 2.8 + seed));
      y = -halfT - droop;
    }

    // Subtle organic wave along outer perimeter so eave line is never ruler-straight
    if (edgeFactor > 0.92) {
      const wave = Math.sin(x * 2.4 + z * 2.2 + seed * 4.0) * 0.035;
      x += Math.sign(x) * wave * 0.35;
      z += Math.sign(z) * wave;
    }

    pos.setXYZ(i, x, y, z);
  }

  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates an organically tapered curved branch/tube along a 3D CatmullRomCurve3.
 * Used for recursive winter elm trees, reindeer antlers, baroque sleigh runners & scarf tails.
 */
export function createTaperedBranchGeometry(
  curve: THREE.CatmullRomCurve3,
  radiusStart: number,
  radiusEnd: number,
  tubularSegments = 12,
  radialSegments = 7,
  closedTip = true
): THREE.BufferGeometry {
  const frames = curve.computeFrenetFrames(tubularSegments, false);
  const rings = tubularSegments + 1;
  const cols = radialSegments + 1;
  const verts: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const pt = new THREE.Vector3();
  const N = new THREE.Vector3();
  const B = new THREE.Vector3();
  const v = new THREE.Vector3();

  for (let i = 0; i <= tubularSegments; i++) {
    const u = i / tubularSegments;
    curve.getPointAt(u, pt);
    // Slight natural root flare at base + smooth taper toward tip
    const flare = u < 0.16 ? 1 + Math.pow(1 - u / 0.16, 2) * 0.26 : 1;
    const rad = THREE.MathUtils.lerp(radiusStart, radiusEnd, Math.pow(u, 0.85)) * flare;

    N.copy(frames.normals[i]);
    B.copy(frames.binormals[i]);

    for (let j = 0; j <= radialSegments; j++) {
      const theta = (j / radialSegments) * Math.PI * 2;
      const cos = Math.cos(theta);
      const sin = Math.sin(theta);
      // Subtle organic bark irregularity
      const barkRib = 1 + Math.sin(theta * 3 + u * 6.5) * 0.045;
      const r = rad * barkRib;

      v.copy(pt)
        .addScaledVector(N, cos * r)
        .addScaledVector(B, sin * r);

      verts.push(v.x, v.y, v.z);
      uvs.push(j / radialSegments, u * 3.0);
    }
  }

  for (let i = 0; i < tubularSegments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * cols + j;
      const b = (i + 1) * cols + j;
      const c = (i + 1) * cols + (j + 1);
      const d = i * cols + (j + 1);
      indices.push(a, b, d, b, c, d);
    }
  }

  if (closedTip && radiusEnd > 0.002) {
    const tipCenterIdx = rings * cols;
    curve.getPointAt(1, pt);
    verts.push(pt.x, pt.y, pt.z);
    uvs.push(0.5, 3.0);
    const lastRingStart = tubularSegments * cols;
    for (let j = 0; j < radialSegments; j++) {
      indices.push(lastRingStart + j, tipCenterIdx, lastRingStart + j + 1);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates a hand-packed organic snowball sphere with soft low-frequency dimples
 * instead of a sterile geometric ball.
 */
export function createOrganicSnowballGeometry(
  radius: number,
  widthSegs = 24,
  heightSegs = 18,
  noiseAmp = 0.032,
  seed = 1.0
): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(radius, widthSegs, heightSegs);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const n =
      Math.sin(x * 5.2 + seed * 1.9) * Math.cos(y * 4.8 - z * 4.3) * 0.6 +
      Math.sin(z * 8.4 + y * 7.1 + seed * 3.7) * 0.4;
    const scale = 1 + n * noiseAmp;
    pos.setXYZ(i, x * scale, y * scale, z * scale);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a rich multi-needle spruce frond cluster (3 crossed tapered pine paddles)
 * designed for high-density InstancedMesh Christmas trees & lush porch garlands!
 * Local +Z points outward along the bough tip, Y points up.
 */
export function createPineFrondClusterGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  // Central drooping spruce bough paddle with serrated silhouette
  const buildPaddle = (len: number, width: number, droop: number, rotZ: number, rotY: number, offsetZ: number) => {
    const g = new THREE.PlaneGeometry(width, len, 2, 4);
    g.rotateX(-Math.PI / 2);
    g.translate(0, 0, len * 0.5);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i);
      let y = pos.getY(i);
      const z = pos.getZ(i);
      const t = THREE.MathUtils.clamp(z / len, 0, 1);
      // Taper to natural pointed pine tip & V-cup cross section for volume from every angle
      const profile = Math.sin(Math.pow(t, 0.72) * Math.PI * 0.92 + 0.14);
      const serrate = 1 - ((i % 2) * 0.16 * (1 - t));
      x *= profile * serrate;
      y += Math.abs(x) * 0.24 - t * t * droop;
      pos.setXYZ(i, x, y, z);
    }
    if (rotZ !== 0) g.rotateZ(rotZ);
    if (rotY !== 0) g.rotateY(rotY);
    if (offsetZ !== 0) g.translate(0, 0, offsetZ);
    g.computeVertexNormals();
    return g;
  };

  // Main forward shoot + 2 angled lateral side shoots + upright crown needle fin
  parts.push(buildPaddle(0.95, 0.52, 0.22, 0, 0, 0));
  parts.push(buildPaddle(0.76, 0.38, 0.16, 0.32, 0.46, 0.08));
  parts.push(buildPaddle(0.76, 0.38, 0.16, -0.32, -0.46, 0.08));
  parts.push(buildPaddle(0.84, 0.32, 0.14, Math.PI * 0.44, 0.05, 0.04));

  return mergeStaticGeometries(parts);
}

/**
 * Builds a smooth multi-station automotive lofted surface along Z (used for sculpted 1956 sedan body!).
 * Each station specifies Z position and an array of [x, y] cross-section points (all stations must share count).
 */
export function createLoftedSurfaceGeometry(
  stations: Array<{ z: number; ring: Array<[number, number]> }>,
  closeEnds = true
): THREE.BufferGeometry {
  const numStations = stations.length;
  const ringCount = stations[0].ring.length;
  const verts: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let s = 0; s < numStations; s++) {
    const st = stations[s];
    const vCoord = s / Math.max(1, numStations - 1);
    for (let r = 0; r < ringCount; r++) {
      const [x, y] = st.ring[r];
      verts.push(x, y, st.z);
      uvs.push(r / Math.max(1, ringCount - 1), vCoord);
    }
  }

  for (let s = 0; s < numStations - 1; s++) {
    for (let r = 0; r < ringCount; r++) {
      const nextR = (r + 1) % ringCount;
      const a = s * ringCount + r;
      const b = (s + 1) * ringCount + r;
      const c = (s + 1) * ringCount + nextR;
      const d = s * ringCount + nextR;
      indices.push(a, d, b, b, d, c);
    }
  }

  if (closeEnds) {
    // Front & rear center cap fans
    const addCap = (stationIdx: number, reverse: boolean) => {
      const st = stations[stationIdx];
      let cx = 0;
      let cy = 0;
      for (const [x, y] of st.ring) {
        cx += x;
        cy += y;
      }
      cx /= ringCount;
      cy /= ringCount;
      const cIdx = verts.length / 3;
      verts.push(cx, cy, st.z);
      uvs.push(0.5, stationIdx === 0 ? 0 : 1);
      const base = stationIdx * ringCount;
      for (let r = 0; r < ringCount; r++) {
        const nextR = (r + 1) % ringCount;
        if (reverse) indices.push(cIdx, base + nextR, base + r);
        else indices.push(cIdx, base + r, base + nextR);
      }
    };
    addCap(0, true);
    addCap(numStations - 1, false);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}
