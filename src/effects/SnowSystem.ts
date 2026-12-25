import * as THREE from 'three';

export class SnowSystem {
  readonly points: THREE.Points;
  private material: THREE.ShaderMaterial;
  private geometry: THREE.BufferGeometry;
  private maxCount: number;
  private activeCount: number;
  private intensity = 1.0;

  constructor(maxCount = 4500, areaWidth = 46, areaHeight = 24, areaDepth = 42) {
    this.maxCount = maxCount;
    this.activeCount = maxCount;

    const positions = new Float32Array(maxCount * 3);
    const seeds = new Float32Array(maxCount * 3); // x: speed, y: size, z: phase

    for (let i = 0; i < maxCount; i++) {
      positions[i * 3] = (Math.random() - 0.5) * areaWidth;
      positions[i * 3 + 1] = Math.random() * areaHeight;
      positions[i * 3 + 2] = (Math.random() - 0.45) * areaDepth;

      seeds[i * 3] = 0.65 + Math.random() * 1.15;
      seeds[i * 3 + 1] = 0.6 + Math.pow(Math.random(), 2.2) * 2.2;
      seeds[i * 3 + 2] = Math.random() * Math.PI * 2;
    }

    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 3));

    this.material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uHeight: { value: areaHeight },
        uIntensity: { value: 1.0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
        uLampA: { value: new THREE.Vector3(9.8, 4.1, 9.2) },
        uLampB: { value: new THREE.Vector3(-8.4, 4.0, 6.2) },
        uPorchLight: { value: new THREE.Vector3(-0.6, 3.2, 4.8) },
        uTint: { value: new THREE.Color('#dce9fa') },
        uWarmTint: { value: new THREE.Color('#ffe0a3') },
        uLampBoost: { value: 0.0 },
      },
      vertexShader: /* glsl */ `
        attribute vec3 aSeed;
        uniform float uTime;
        uniform float uHeight;
        uniform float uIntensity;
        uniform float uPixelRatio;
        uniform vec3 uLampA;
        uniform vec3 uLampB;
        uniform vec3 uPorchLight;
        uniform float uLampBoost;

        varying float vWarmth;
        varying float vAlpha;

        void main() {
          vec3 p = position;
          float fallSpeed = aSeed.x * (0.95 + uIntensity * 0.55);
          p.y = mod(p.y - uTime * fallSpeed, uHeight);
          p.x += sin(uTime * 0.55 + aSeed.z + p.y * 0.25) * (0.55 + uIntensity * 0.28);
          p.z += cos(uTime * 0.42 + aSeed.z * 1.3 + p.y * 0.18) * 0.35;

          // Warm glow when drifting near streetlamps or porch lantern
          float dA = length(p - uLampA);
          float dB = length(p - uLampB);
          float dP = length(p - uPorchLight);
          float warm = exp(-dA * 0.26) * (1.0 + uLampBoost)
                     + exp(-dB * 0.28) * (1.0 + uLampBoost * 0.6)
                     + exp(-dP * 0.24) * 0.75;
          vWarmth = clamp(warm, 0.0, 1.35);

          vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
          float dist = max(1.5, -mvPos.z);
          float size = aSeed.y * (18.0 + vWarmth * 8.0) * uPixelRatio / dist;
          gl_PointSize = clamp(size, 1.5, 22.0);

          float heightFade = smoothstep(0.0, 1.4, p.y) * smoothstep(uHeight, uHeight - 2.5, p.y);
          float distFade = smoothstep(42.0, 10.0, dist);
          vAlpha = heightFade * distFade * (0.48 + vWarmth * 0.36) * clamp(uIntensity, 0.35, 1.35);

          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uTint;
        uniform vec3 uWarmTint;
        varying float vWarmth;
        varying float vAlpha;

        void main() {
          vec2 c = gl_PointCoord - 0.5;
          float r = length(c);
          if (r > 0.5) discard;
          float soft = smoothstep(0.5, 0.06, r);
          float core = smoothstep(0.24, 0.0, r) * 0.45;
          vec3 col = mix(uTint, uWarmTint, clamp(vWarmth, 0.0, 1.0));
          gl_FragColor = vec4(col * (0.85 + core), (soft + core * 0.4) * vAlpha);
        }
      `,
    });

    this.points = new THREE.Points(this.geometry, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 3;
  }

  setParticleCount(count: number): void {
    this.activeCount = Math.min(this.maxCount, Math.max(300, Math.floor(count)));
    this.geometry.setDrawRange(0, Math.floor(this.activeCount * Math.min(1, 0.4 + this.intensity * 0.6)));
  }

  setIntensity(val: number): void {
    this.intensity = THREE.MathUtils.clamp(val, 0.25, 1.9);
    this.material.uniforms.uIntensity.value = this.intensity;
    this.geometry.setDrawRange(0, Math.min(this.maxCount, Math.floor(this.activeCount * Math.min(1, 0.45 + this.intensity * 0.55))));
  }

  setLampBoost(boost: number): void {
    this.material.uniforms.uLampBoost.value = boost;
  }

  setPixelRatio(dpr: number): void {
    this.material.uniforms.uPixelRatio.value = dpr;
  }

  update(elapsed: number): void {
    this.material.uniforms.uTime.value = elapsed;
  }

  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}
