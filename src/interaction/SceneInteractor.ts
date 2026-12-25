import * as THREE from 'three';
import type { InteractiveMeta, SpaceController } from '../types';

export interface HoverPayload {
  meta: InteractiveMeta | null;
  clientX: number;
  clientY: number;
}

interface SolidMeshCache {
  meshes: THREE.Mesh[];
  builtAt: number;
}

interface SolidCandidate {
  mesh: THREE.Mesh;
  minDist: number;
}

export class SceneInteractor {
  private canvas: HTMLCanvasElement;
  private getActiveSpace: () => SpaceController;
  private onHover: (payload: HoverPayload) => void;
  private onDoubleClick?: (point: THREE.Vector3, spaceId: string) => void;

  private raycaster = new THREE.Raycaster();
  private ndc = new THREE.Vector2();
  private pointerDownPos = { x: 0, y: 0 };
  private isPointerDown = false;
  private isDragging = false;
  private lastHovered: InteractiveMeta | null = null;
  private lastCursor = 'grab';
  private enabled = true;

  private cachedRect: DOMRect | null = null;
  private rectDirty = true;
  private resizeObserver: ResizeObserver | null = null;

  private hoverRaf = 0;
  private pendingHoverPos: { clientX: number; clientY: number } | null = null;

  private solidCache = new WeakMap<THREE.Scene, SolidMeshCache>();
  private tmpSphere = new THREE.Sphere();
  private tmpHits: THREE.Intersection[] = [];
  private tmpCandidates: SolidCandidate[] = [];

  constructor(
    canvas: HTMLCanvasElement,
    getActiveSpace: () => SpaceController,
    onHover: (payload: HoverPayload) => void,
    onDoubleClick?: (point: THREE.Vector3, spaceId: string) => void
  ) {
    this.canvas = canvas;
    this.getActiveSpace = getActiveSpace;
    this.onHover = onHover;
    this.onDoubleClick = onDoubleClick;

    this.canvas.addEventListener('pointerdown', this.handlePointerDown);
    this.canvas.addEventListener('pointermove', this.handlePointerMove);
    this.canvas.addEventListener('pointerup', this.handlePointerUp);
    this.canvas.addEventListener('pointerleave', this.handlePointerLeave);
    this.canvas.addEventListener('dblclick', this.handleDoubleClick);
    document.addEventListener('pointermove', this.handleDocPointerMove);
    window.addEventListener('resize', this.invalidateRect, { passive: true });

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(this.invalidateRect);
      this.resizeObserver.observe(this.canvas);
    }
  }

  private invalidateRect = (): void => {
    this.rectDirty = true;
  };

  private handleDocPointerMove = (e: PointerEvent): void => {
    if (e.target !== this.canvas && this.lastHovered) {
      this.clearHover();
    }
  };

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) {
      this.cancelPendingHover();
      this.clearHover();
    }
  }

  private cancelPendingHover(): void {
    this.pendingHoverPos = null;
    if (this.hoverRaf) {
      cancelAnimationFrame(this.hoverRaf);
      this.hoverRaf = 0;
    }
  }

  private updateNdc(clientX: number, clientY: number): void {
    if (this.rectDirty || !this.cachedRect) {
      this.cachedRect = this.canvas.getBoundingClientRect();
      this.rectDirty = false;
    }
    const rect = this.cachedRect;
    this.ndc.x = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    this.ndc.y = -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
  }

  private getSolidMeshes(scene: THREE.Scene): THREE.Mesh[] {
    const now = performance.now();
    const cached = this.solidCache.get(scene);
    if (cached && now - cached.builtAt < 1000) {
      return cached.meshes;
    }
    const meshes: THREE.Mesh[] = [];
    scene.traverse((obj) => {
      if (obj.name === 'night_sky_dome') return;
      if ((obj as THREE.Points).isPoints || (obj as THREE.Sprite).isSprite) return;
      if ((obj as THREE.Mesh).isMesh) {
        meshes.push(obj as THREE.Mesh);
      }
    });
    this.solidCache.set(scene, { meshes, builtAt: now });
    return meshes;
  }

  private isWorldVisible(obj: THREE.Object3D): boolean {
    let cur: THREE.Object3D | null = obj;
    while (cur) {
      if (!cur.visible) return false;
      cur = cur.parent;
    }
    return true;
  }

  /**
   * Returns true if any solid opaque scene geometry stands between camera and sky dome!
   * Completely fixes the bug where hovering over the house roof, snow ground, trees, or car
   * pierced through to trigger "冬夜星空".
   * Uses bounding-sphere broad-phase culling + nearest-first pruning / early-out for zero frame drops.
   */
  private findClosestSolidHit(
    space: SpaceController,
    maxDistance = Infinity,
    anyHitOnly = false
  ): THREE.Intersection | null {
    const meshes = this.getSolidMeshes(space.scene);
    const candidates = this.tmpCandidates;
    candidates.length = 0;

    const ray = this.raycaster.ray;
    const origin = ray.origin;

    for (let i = 0; i < meshes.length; i++) {
      const mesh = meshes[i];
      if (!mesh.visible || !this.isWorldVisible(mesh)) continue;

      const mat = mesh.material;
      const checkMat = Array.isArray(mat) ? mat[0] : mat;
      if (!checkMat || !checkMat.visible) continue;
      // Skip purely additive volumetric headlight cones & light pools
      if (checkMat.transparent && checkMat.opacity < 0.28) continue;

      const isSkinned = (mesh as THREE.SkinnedMesh).isSkinnedMesh;
      const isInstanced = (mesh as THREE.InstancedMesh).isInstancedMesh;

      if (isSkinned) {
        candidates.push({ mesh, minDist: 0 });
        continue;
      }

      if (isInstanced) {
        const instBs = (mesh as THREE.InstancedMesh).boundingSphere;
        if (instBs) {
          this.tmpSphere.copy(instBs).applyMatrix4(mesh.matrixWorld);
          if (!ray.intersectsSphere(this.tmpSphere)) continue;
          const minDist = Math.max(0, origin.distanceTo(this.tmpSphere.center) - this.tmpSphere.radius);
          if (minDist >= maxDistance) continue;
          candidates.push({ mesh, minDist });
        } else {
          candidates.push({ mesh, minDist: 0 });
        }
        continue;
      }

      const geom = mesh.geometry;
      if (!geom) continue;
      if (!geom.boundingSphere) {
        geom.computeBoundingSphere();
      }
      const bs = geom.boundingSphere;
      if (!bs) continue;

      this.tmpSphere.copy(bs).applyMatrix4(mesh.matrixWorld);
      if (!ray.intersectsSphere(this.tmpSphere)) continue;

      const minDist = Math.max(0, origin.distanceTo(this.tmpSphere.center) - this.tmpSphere.radius);
      if (minDist >= maxDistance) continue;
      candidates.push({ mesh, minDist });
    }

    if (candidates.length === 0) return null;
    if (candidates.length > 1) {
      candidates.sort((a, b) => a.minDist - b.minDist);
    }

    const prevFar = this.raycaster.far;
    let bestHit: THREE.Intersection | null = null;
    let bestDist = maxDistance;
    const hits = this.tmpHits;

    try {
      for (let i = 0; i < candidates.length; i++) {
        const c = candidates[i];
        if (c.minDist >= bestDist) break;

        this.raycaster.far = bestDist;
        hits.length = 0;
        c.mesh.raycast(this.raycaster, hits);

        for (let j = 0; j < hits.length; j++) {
          const h = hits[j];
          if (h.distance < bestDist) {
            bestDist = h.distance;
            bestHit = h;
            if (anyHitOnly) {
              hits.length = 0;
              candidates.length = 0;
              return bestHit;
            }
          }
        }
      }
    } finally {
      this.raycaster.far = prevFar;
      hits.length = 0;
      candidates.length = 0;
    }

    return bestHit;
  }

  private pickAt(clientX: number, clientY: number): { meta: InteractiveMeta; point: THREE.Vector3 } | null {
    if (!this.enabled) return null;
    const space = this.getActiveSpace();
    const targets = space.getInteractiveObjects();
    if (targets.length === 0) return null;

    this.updateNdc(clientX, clientY);
    this.raycaster.setFromCamera(this.ndc, space.camera);
    const hits = this.raycaster.intersectObjects(targets, false);
    if (hits.length === 0) return null;

    // Prefer non-sky interactive objects first
    let chosen: THREE.Intersection | null = null;
    for (const h of hits) {
      const m = h.object.userData.interactive as InteractiveMeta | undefined;
      if (m && m.id !== 'ext-night-sky') {
        chosen = h;
        break;
      }
    }

    if (!chosen) {
      // Only background sky dome matched -> verify NO opaque architecture/terrain/trees occlude it!
      const skyHit = hits[0];
      const skyMeta = skyHit.object.userData.interactive as InteractiveMeta | undefined;
      if (!skyMeta) return null;
      if (skyMeta.id === 'ext-night-sky') {
        const occluder = this.findClosestSolidHit(space, skyHit.distance - 0.5, true);
        if (occluder) {
          return null;
        }
      }
      chosen = skyHit;
    }

    const meta = chosen.object.userData.interactive as InteractiveMeta | undefined;
    if (!meta) return null;
    return { meta, point: chosen.point.clone() };
  }

  private setCursor(cursor: string): void {
    if (this.lastCursor !== cursor) {
      this.lastCursor = cursor;
      this.canvas.style.cursor = cursor;
    }
  }

  private flushHover = (): void => {
    this.hoverRaf = 0;
    const pos = this.pendingHoverPos;
    this.pendingHoverPos = null;
    if (!pos || !this.enabled || this.isDragging) return;

    const hit = this.pickAt(pos.clientX, pos.clientY);
    const nextMeta = hit ? hit.meta : null;

    if (nextMeta !== this.lastHovered) {
      this.lastHovered?.onHoverChange?.(false);
      nextMeta?.onHoverChange?.(true);
      this.lastHovered = nextMeta;
    }

    this.setCursor(nextMeta ? nextMeta.cursor || 'pointer' : 'grab');
    this.onHover({ meta: nextMeta, clientX: pos.clientX, clientY: pos.clientY });
  };

  private handlePointerDown = (e: PointerEvent): void => {
    if (e.button !== 0) return;
    this.isPointerDown = true;
    this.isDragging = false;
    this.pointerDownPos.x = e.clientX;
    this.pointerDownPos.y = e.clientY;
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (!this.enabled) return;

    if (this.isPointerDown) {
      if (!this.isDragging) {
        const dist = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
        if (dist > 4) {
          this.isDragging = true;
          this.cancelPendingHover();
          this.clearHover();
        }
      }
      if (this.isDragging) return;
    } else if (e.buttons !== 0) {
      // Right/middle mouse camera pan/zoom: skip expensive hover raycasts while dragging
      this.cancelPendingHover();
      if (this.lastHovered) this.clearHover();
      return;
    }

    this.pendingHoverPos = { clientX: e.clientX, clientY: e.clientY };
    if (!this.hoverRaf) {
      this.hoverRaf = requestAnimationFrame(this.flushHover);
    }
  };

  private handlePointerUp = (e: PointerEvent): void => {
    if (!this.isPointerDown) return;
    this.isPointerDown = false;
    this.isDragging = false;
    this.cancelPendingHover();
    const dist = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
    if (dist > 6) return;

    const hit = this.pickAt(e.clientX, e.clientY);
    if (hit) {
      hit.meta.onClick(hit.point);
    }
  };

  private handleDoubleClick = (e: MouseEvent): void => {
    if (!this.enabled || !this.onDoubleClick) return;
    const space = this.getActiveSpace();
    this.updateNdc(e.clientX, e.clientY);
    this.raycaster.setFromCamera(this.ndc, space.camera);
    const solidHit = this.findClosestSolidHit(space, 68, false);
    if (solidHit) {
      this.onDoubleClick(solidHit.point.clone(), space.id);
    }
  };

  private handlePointerLeave = (): void => {
    this.isPointerDown = false;
    this.isDragging = false;
    this.cancelPendingHover();
    this.clearHover();
  };

  private clearHover(): void {
    if (this.lastHovered) {
      this.lastHovered.onHoverChange?.(false);
      this.lastHovered = null;
    }
    this.setCursor('grab');
    this.onHover({ meta: null, clientX: 0, clientY: 0 });
  }

  dispose(): void {
    this.cancelPendingHover();
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    window.removeEventListener('resize', this.invalidateRect);
    this.canvas.removeEventListener('pointerdown', this.handlePointerDown);
    this.canvas.removeEventListener('pointermove', this.handlePointerMove);
    this.canvas.removeEventListener('pointerup', this.handlePointerUp);
    this.canvas.removeEventListener('pointerleave', this.handlePointerLeave);
    this.canvas.removeEventListener('dblclick', this.handleDoubleClick);
    document.removeEventListener('pointermove', this.handleDocPointerMove);
  }
}
