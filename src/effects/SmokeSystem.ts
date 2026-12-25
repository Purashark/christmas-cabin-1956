import * as THREE from 'three';

interface SmokePuff {
  sprite: THREE.Sprite;
  age: number;
  maxAge: number;
  vel: THREE.Vector3;
  baseScale: number;
  maxScale: number;
  swayPhase: number;
}

interface SmokeRing {
  mesh: THREE.Mesh;
  age: number;
  maxAge: number;
  vel: THREE.Vector3;
}

export class SmokeSystem {
  readonly group = new THREE.Group();
  private chimneyOrigin: THREE.Vector3;
  private exhaustOrigin: THREE.Vector3;
  private puffs: SmokePuff[] = [];
  private exhaustPuffs: SmokePuff[] = [];
  private rings: SmokeRing[] = [];
  private ringGeo: THREE.TorusGeometry;
  private puffTexture: THREE.Texture;

  private chimneyIntensity = 1.0;
  private exhaustActive = true;
  private exhaustBurst = 0;

  constructor(puffTexture: THREE.Texture, chimneyOrigin: THREE.Vector3, exhaustOrigin: THREE.Vector3) {
    this.puffTexture = puffTexture;
    this.chimneyOrigin = chimneyOrigin.clone();
    this.exhaustOrigin = exhaustOrigin.clone();
    this.ringGeo = new THREE.TorusGeometry(0.24, 0.065, 10, 26);

    // Chimney curling smoke puffs
    for (let i = 0; i < 18; i++) {
      const mat = new THREE.SpriteMaterial({
        map: puffTexture,
        color: new THREE.Color('#c8d6e8'),
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mat);
      const puff: SmokePuff = {
        sprite,
        age: (i / 18) * 5.2,
        maxAge: 4.8 + Math.random() * 1.4,
        vel: new THREE.Vector3(0.18 + Math.random() * 0.14, 0.72 + Math.random() * 0.25, -0.08 + (Math.random() - 0.5) * 0.12),
        baseScale: 0.45,
        maxScale: 2.35,
        swayPhase: Math.random() * Math.PI * 2,
      };
      this.group.add(sprite);
      this.puffs.push(puff);
    }

    // Vintage 1956 car exhaust mist (softly crimson-tinted by the glowing taillights!)
    for (let i = 0; i < 14; i++) {
      const mat = new THREE.SpriteMaterial({
        map: puffTexture,
        color: new THREE.Color('#ff9d96'),
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.NormalBlending,
      });
      const sprite = new THREE.Sprite(mat);
      const puff: SmokePuff = {
        sprite,
        age: (i / 14) * 2.4,
        maxAge: 1.9 + Math.random() * 0.8,
        vel: new THREE.Vector3(-0.22 + (Math.random() - 0.5) * 0.15, 0.18 + Math.random() * 0.12, 0.58 + Math.random() * 0.25),
        baseScale: 0.32,
        maxScale: 1.65,
        swayPhase: Math.random() * Math.PI * 2,
      };
      this.group.add(sprite);
      this.exhaustPuffs.push(puff);
    }
  }

  setChimneyIntensity(val: number): void {
    this.chimneyIntensity = THREE.MathUtils.clamp(val, 0.7, 2.2);
  }

  setExhaustActive(active: boolean): void {
    this.exhaustActive = active;
  }

  triggerExhaustBurst(): void {
    this.exhaustBurst = 1.4;
  }

  spawnSmokeRings(count = 3, scaleBoost = 1.0): void {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: scaleBoost > 1.1 ? '#ffeed6' : '#dde8f6',
        transparent: true,
        opacity: scaleBoost > 1.1 ? 0.68 : 0.55,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.ringGeo, mat);
      mesh.rotation.x = Math.PI / 2;
      mesh.position.copy(this.chimneyOrigin).add(new THREE.Vector3(0, 0.18 + i * 0.34, 0));
      mesh.scale.setScalar((0.75 - i * 0.06) * scaleBoost);
      this.group.add(mesh);
      this.rings.push({
        mesh,
        age: -i * 0.24,
        maxAge: scaleBoost > 1.1 ? 4.8 : 4.2,
        vel: new THREE.Vector3(0.24 + i * 0.05, (1.05 + i * 0.12) * Math.min(1.28, scaleBoost), -0.06),
      });
    }
  }

  update(dt: number, elapsed: number): void {
    // Update chimney puffs
    for (const p of this.puffs) {
      p.age += dt * (0.85 + this.chimneyIntensity * 0.25);
      if (p.age >= p.maxAge) {
        p.age = 0;
      }
      const t = p.age / p.maxAge;
      const sway = Math.sin(elapsed * 0.9 + p.swayPhase + t * 3.0) * 0.25 * t;
      p.sprite.position.set(
        this.chimneyOrigin.x + p.vel.x * p.age * 1.4 + sway,
        this.chimneyOrigin.y + p.vel.y * p.age * (0.9 + this.chimneyIntensity * 0.15),
        this.chimneyOrigin.z + p.vel.z * p.age + Math.cos(elapsed * 0.7 + p.swayPhase) * 0.16 * t
      );
      const scale = THREE.MathUtils.lerp(p.baseScale, p.maxScale * (0.85 + this.chimneyIntensity * 0.22), Math.pow(t, 0.75));
      p.sprite.scale.set(scale, scale, 1);
      const alpha = Math.sin(t * Math.PI) * 0.42 * Math.min(1.4, this.chimneyIntensity);
      (p.sprite.material as THREE.SpriteMaterial).opacity = alpha;
    }

    // Update car exhaust steam
    if (this.exhaustBurst > 0) {
      this.exhaustBurst = Math.max(0, this.exhaustBurst - dt * 0.6);
    }
    const exhaustPower = (this.exhaustActive ? 0.75 : 0.16) + this.exhaustBurst * 0.75;
    for (const p of this.exhaustPuffs) {
      p.age += dt * (0.8 + this.exhaustBurst * 0.5);
      if (p.age >= p.maxAge) {
        p.age = 0;
      }
      const t = p.age / p.maxAge;
      p.sprite.position.set(
        this.exhaustOrigin.x + p.vel.x * p.age + Math.sin(elapsed * 1.6 + p.swayPhase) * 0.12 * t,
        this.exhaustOrigin.y + p.vel.y * p.age,
        this.exhaustOrigin.z + p.vel.z * p.age * (1 + this.exhaustBurst * 0.45)
      );
      const scale = THREE.MathUtils.lerp(p.baseScale, p.maxScale, Math.pow(t, 0.68));
      p.sprite.scale.set(scale * 1.25, scale * 0.9, 1);
      const mat = p.sprite.material as THREE.SpriteMaterial;
      mat.opacity = Math.sin(t * Math.PI) * 0.36 * exhaustPower;
      // Rich crimson taillight glow near tailpipe, fading to chilly white mist further out
      mat.color.setRGB(
        THREE.MathUtils.lerp(1.0, 0.82, t),
        THREE.MathUtils.lerp(0.42, 0.84, t),
        THREE.MathUtils.lerp(0.42, 0.92, t)
      );
    }

    // Update playful chimney smoke rings
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.age += dt;
      if (r.age < 0) {
        r.mesh.visible = false;
        continue;
      }
      r.mesh.visible = true;
      if (r.age >= r.maxAge) {
        this.group.remove(r.mesh);
        (r.mesh.material as THREE.Material).dispose();
        this.rings.splice(i, 1);
        continue;
      }
      const t = r.age / r.maxAge;
      r.mesh.position.addScaledVector(r.vel, dt);
      r.mesh.position.x += Math.sin(elapsed * 2 + i) * dt * 0.25;
      const s = 0.75 + t * 3.1;
      r.mesh.scale.set(s, s, 0.85 + t * 0.5);
      r.mesh.rotation.y = Math.sin(elapsed + i) * 0.22;
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - t) * Math.min(1, t * 5) * 0.55;
    }
  }

  getPuffTexture(): THREE.Texture {
    return this.puffTexture;
  }

  dispose(): void {
    this.ringGeo.dispose();
    for (const p of [...this.puffs, ...this.exhaustPuffs]) {
      (p.sprite.material as THREE.Material).dispose();
    }
    for (const r of this.rings) {
      (r.mesh.material as THREE.Material).dispose();
    }
  }
}
