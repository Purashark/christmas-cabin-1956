import * as THREE from 'three';

interface Meteor {
  group: THREE.Group;
  start: THREE.Vector3;
  dir: THREE.Vector3;
  speed: number;
  age: number;
  maxAge: number;
  trailMat: THREE.MeshBasicMaterial;
  headMat: THREE.SpriteMaterial;
}

export class ShootingStarEffect {
  readonly group = new THREE.Group();
  private meteors: Meteor[] = [];
  private glowSprite: THREE.Texture;
  private trailGeo: THREE.ConeGeometry;

  constructor(glowSprite: THREE.Texture) {
    this.glowSprite = glowSprite;
    this.trailGeo = new THREE.ConeGeometry(0.09, 4.6, 6);
    this.trailGeo.rotateX(Math.PI / 2);
    this.trailGeo.translate(0, 0, -2.3);
  }

  spawnNear(targetPoint?: THREE.Vector3): void {
    const start = targetPoint
      ? targetPoint.clone().normalize().multiplyScalar(42)
      : new THREE.Vector3((Math.random() - 0.5) * 32, 16 + Math.random() * 14, -26 - Math.random() * 14);
    start.y = Math.max(12, Math.min(34, start.y));

    const dir = new THREE.Vector3(
      (start.x > 0 ? -1 : 1) * (0.72 + Math.random() * 0.35),
      -0.32 - Math.random() * 0.24,
      (Math.random() - 0.5) * 0.25
    ).normalize();

    const mGroup = new THREE.Group();
    mGroup.position.copy(start);
    mGroup.lookAt(start.clone().add(dir));

    const trailMat = new THREE.MeshBasicMaterial({
      color: '#ffe59c',
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const trail = new THREE.Mesh(this.trailGeo, trailMat);
    mGroup.add(trail);

    const headMat = new THREE.SpriteMaterial({
      map: this.glowSprite,
      color: '#fff6d6',
      transparent: true,
      opacity: 1,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const head = new THREE.Sprite(headMat);
    head.scale.set(1.8, 1.8, 1);
    mGroup.add(head);

    this.group.add(mGroup);
    this.meteors.push({
      group: mGroup,
      start,
      dir,
      speed: 24 + Math.random() * 10,
      age: 0,
      maxAge: 1.35 + Math.random() * 0.45,
      trailMat,
      headMat,
    });
  }

  update(dt: number): void {
    for (let i = this.meteors.length - 1; i >= 0; i--) {
      const m = this.meteors[i];
      m.age += dt;
      if (m.age >= m.maxAge) {
        this.group.remove(m.group);
        m.trailMat.dispose();
        m.headMat.dispose();
        this.meteors.splice(i, 1);
        continue;
      }
      const t = m.age / m.maxAge;
      m.group.position.addScaledVector(m.dir, m.speed * dt);
      const fade = Math.sin(t * Math.PI);
      m.trailMat.opacity = fade * 0.85;
      m.headMat.opacity = fade;
      m.group.scale.set(1, 1, 0.5 + fade * 0.9);
    }
  }

  dispose(): void {
    this.trailGeo.dispose();
    for (const m of this.meteors) {
      m.trailMat.dispose();
      m.headMat.dispose();
    }
    this.meteors = [];
  }
}
