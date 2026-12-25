import * as THREE from 'three';

/**
 * Natural 1956 Living Room Camera Rig ("Stand-in-Room Look-Around + Gaze Dolly"):
 * - Left drag (or 1-finger touch): smooth head-turn look-around covering left wall, hearth wall & right piano wall.
 * - Dynamic frustum-edge yaw bounds: automatically guarantees the empty back wall (z = +2.2) NEVER enters view
 *   from any standing position, while granting generous side-wall viewing as you step closer.
 * - Generous pitch range (-47° down to +38° up): comfortably inspect tabletop treasures, train track & treetop star.
 * - Mouse wheel (or 2-finger pinch): smooth dolly along current gaze ray to inspect any detail up close,
 *   with soft coffee-table clearance and gentle pan-back toward overview at the rear boundary.
 * - Right drag (or Shift + left drag): subtle room-bounded footstep panning.
 */
export class InteriorCameraRig {
  enabled = false;
  /** When false (e.g. Cat Play mode), left-drag yields to the mini-game while right-drag smoothly looks around. */
  allowLeftLook = true;
  readonly target = new THREE.Vector3(0, 1.35, -1.85);

  private camera: THREE.PerspectiveCamera;
  private domElement: HTMLElement;
  private onUserInteract?: () => void;

  // Current smoothed pose
  private pos = new THREE.Vector3();
  private yaw = 0; // 0 = -Z (hearth), + = look left (-X), - = look right (+X)
  private pitch = 0; // + = look up (+Y), - = look down (-Y)

  // Desired target pose (damped toward each frame)
  private desiredPos = new THREE.Vector3();
  private desiredYaw = 0;
  private desiredPitch = 0;

  // Pointer & touch interaction state
  private activePointers = new Map<number, { x: number; y: number }>();
  private dragMode: 'none' | 'look' | 'pan' = 'none';
  private lastPointer = { x: 0, y: 0 };
  private lastPinchDist = 0;
  private isInteracting = false;

  // Reusable scratch vectors (zero per-frame allocations)
  private readonly tmpDir = new THREE.Vector3();
  private readonly tmpRight = new THREE.Vector3();
  private readonly tmpUp = new THREE.Vector3();
  private readonly worldUp = new THREE.Vector3(0, 1, 0);

  // Safe interior standing volume inside the 7.0m × 6.0m × 3.8m baked shell (X∈[-3.5,3.5], Z∈[-3.8,2.2])
  private readonly ROOM_MIN_X = -2.55;
  private readonly ROOM_MAX_X = 2.55;
  private readonly ROOM_MIN_Y = 0.72;
  private readonly ROOM_MAX_Y = 2.58;
  private readonly ROOM_MIN_Z = -2.30;
  private readonly ROOM_MAX_Z = 2.02;

  // Generous vertical pitch limits (-59° downward to +38° upward for crisp tabletop macro & ceiling views)
  private readonly MIN_PITCH = -0.33 * Math.PI;
  private readonly MAX_PITCH = 0.21 * Math.PI;

  // Pop-up storybook world focus anchor for adaptive wheel sensitivity & gentle anti-clip envelope
  private readonly bookAnchor = new THREE.Vector3(-0.12, 0.655, -0.42);

  // Rearmost decorated wall Z coordinate (beyond z = +1.15 on side walls is empty rear corner / back wall z = +2.2)
  private readonly DECORATED_BACK_Z = 1.12;
  private readonly SIDE_WALL_HALF_W = 3.45;

  private readonly overviewAnchor = new THREE.Vector3(0.06, 1.46, 2.00);

  constructor(
    camera: THREE.PerspectiveCamera,
    domElement: HTMLElement,
    onUserInteract?: () => void
  ) {
    this.camera = camera;
    this.domElement = domElement;
    this.onUserInteract = onUserInteract;

    this.domElement.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    // Capture phase on window guarantees pointerup/cancel always releases drag even if a child canvas listener stops propagation
    window.addEventListener('pointerup', this.handlePointerUp, true);
    window.addEventListener('pointercancel', this.handlePointerUp, true);
    window.addEventListener('blur', this.handleWindowBlur);
    this.domElement.addEventListener('wheel', this.handleWheel, { passive: false });
    this.domElement.addEventListener('contextmenu', this.handleContextMenu);
  }

  /** Sync internal rig state immediately from an external camera position + lookAt target (e.g., after preset lerp). */
  syncFromCamera(position: THREE.Vector3, lookTarget: THREE.Vector3): void {
    this.pos.copy(position);
    this.desiredPos.copy(position);
    this.target.copy(lookTarget);

    const dx = lookTarget.x - position.x;
    const dy = lookTarget.y - position.y;
    const dz = lookTarget.z - position.z;
    const horiz = Math.max(1e-4, Math.hypot(dx, dz));
    const yaw = Math.atan2(-dx, -dz);
    const pitch = Math.atan2(dy, horiz);

    this.yaw = yaw;
    this.pitch = pitch;
    this.desiredYaw = yaw;
    this.desiredPitch = pitch;
    this.clampDesiredState(false);
  }

  /** Compute dynamic [minYaw, maxYaw] so the left/right viewport edges never reveal the empty rear wall. */
  private getYawLimits(x: number, z: number): { minYaw: number; maxYaw: number } {
    const vFovRad = THREE.MathUtils.degToRad(this.camera.fov);
    const aspect = Math.max(0.6, Math.min(2.4, this.camera.aspect || 16 / 9));
    const halfHFov = Math.atan(Math.tan(vFovRad * 0.5) * aspect);

    // Direction angles toward the rearmost decorated edges on the left and right walls
    const dzBack = this.DECORATED_BACK_Z - z;
    const leftEdgeYaw = Math.atan2(-(-this.SIDE_WALL_HALF_W - x), -dzBack);
    const rightEdgeYaw = Math.atan2(-(this.SIDE_WALL_HALF_W - x), -dzBack);

    const margin = halfHFov * 0.86;
    const maxYaw = THREE.MathUtils.clamp(leftEdgeYaw - margin, 0.22 * Math.PI, 0.54 * Math.PI);
    const minYaw = THREE.MathUtils.clamp(rightEdgeYaw + margin, -0.54 * Math.PI, -0.22 * Math.PI);
    return { minYaw, maxYaw };
  }

  private clampPosition(v: THREE.Vector3): void {
    v.x = THREE.MathUtils.clamp(v.x, this.ROOM_MIN_X, this.ROOM_MAX_X);
    v.y = THREE.MathUtils.clamp(v.y, this.ROOM_MIN_Y, this.ROOM_MAX_Y);
    v.z = THREE.MathUtils.clamp(v.z, this.ROOM_MIN_Z, this.ROOM_MAX_Z);

    // Prevent camera from dipping inside the foreground coffee table volume (-0.12, 0..0.56, -0.66),
    // while allowing smooth close-up tabletop inspection right in front of the pop-up storybook.
    if (v.x > -1.25 && v.x < 1.02 && v.z > -1.32 && v.z < 0.06) {
      const inBookFrontZone = v.x > -0.62 && v.x < 0.38 && v.z > -0.24 && v.z < 0.16;
      const minTableY = inBookFrontZone ? 0.72 : 0.76;
      if (v.y < minTableY) {
        v.y = minTableY;
      }
    }
    // Gentle anti-clip envelope around the open pop-up storybook diorama so close wheel-in stops cleanly outside paper geometry
    const dxBook = v.x - this.bookAnchor.x;
    const dyBook = v.y - this.bookAnchor.y;
    const dzBook = v.z - this.bookAnchor.z;
    const distBook = Math.hypot(dxBook, dyBook, dzBook);
    if (distBook < 0.25 && distBook > 1e-4) {
      const push = 0.25 / distBook;
      v.x = this.bookAnchor.x + dxBook * push;
      v.y = Math.max(this.ROOM_MIN_Y, this.bookAnchor.y + dyBook * push);
      v.z = this.bookAnchor.z + dzBook * push;
    }
    // Keep clear of the Christmas tree trunk/canopy volume on far back-left
    const dxTree = v.x - -2.42;
    const dzTree = v.z - -2.76;
    const distTree = Math.hypot(dxTree, dzTree);
    if (distTree < 1.15 && distTree > 1e-4) {
      const push = 1.15 / distTree;
      v.x = -2.42 + dxTree * push;
      v.z = -2.76 + dzTree * push;
    }
  }

  private clampDesiredState(applyHardPos = true): void {
    if (applyHardPos) {
      this.clampPosition(this.desiredPos);
    }
    const { minYaw, maxYaw } = this.getYawLimits(this.desiredPos.x, this.desiredPos.z);
    this.desiredYaw = THREE.MathUtils.clamp(this.desiredYaw, minYaw, maxYaw);
    this.desiredPitch = THREE.MathUtils.clamp(this.desiredPitch, this.MIN_PITCH, this.MAX_PITCH);
  }

  private getForward(yaw: number, pitch: number, out: THREE.Vector3): THREE.Vector3 {
    const cosP = Math.cos(pitch);
    return out.set(-Math.sin(yaw) * cosP, Math.sin(pitch), -Math.cos(yaw) * cosP).normalize();
  }

  private handleContextMenu = (e: MouseEvent): void => {
    if (this.enabled) {
      e.preventDefault();
    }
  };

  private handlePointerDown = (e: PointerEvent): void => {
    if (!this.enabled) return;
    this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (this.activePointers.size === 2) {
      const pts = Array.from(this.activePointers.values());
      this.lastPinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      this.dragMode = 'none';
      return;
    }

    if (!this.allowLeftLook) {
      if (e.button === 2) {
        this.dragMode = 'look';
      } else {
        return;
      }
    } else if (e.button === 2 || (e.button === 0 && e.shiftKey)) {
      this.dragMode = 'pan';
    } else if (e.button === 0) {
      this.dragMode = 'look';
    } else {
      return;
    }

    this.lastPointer.x = e.clientX;
    this.lastPointer.y = e.clientY;
    this.isInteracting = false;
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (!this.enabled || !this.activePointers.has(e.pointerId)) return;
    // Physical mouse-button safety check: if no mouse button is actually pressed, release any stuck drag immediately
    if (e.pointerType === 'mouse' && e.buttons === 0) {
      this.resetPointerState();
      return;
    }
    this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    // Two-finger pinch zoom along gaze
    if (this.activePointers.size === 2) {
      const pts = Array.from(this.activePointers.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      const delta = dist - this.lastPinchDist;
      this.lastPinchDist = dist;
      if (Math.abs(delta) > 0.5) {
        this.onUserInteract?.();
        this.dollyAlongGaze(delta * 0.012);
      }
      return;
    }

    if (this.dragMode === 'none') return;

    const dx = e.clientX - this.lastPointer.x;
    const dy = e.clientY - this.lastPointer.y;
    this.lastPointer.x = e.clientX;
    this.lastPointer.y = e.clientY;

    if (!this.isInteracting && Math.hypot(dx, dy) < 2) return;
    if (!this.isInteracting) {
      this.isInteracting = true;
      this.onUserInteract?.();
    }

    const scaleBase = Math.max(480, Math.min(window.innerWidth, window.innerHeight));

    if (this.dragMode === 'look') {
      // Intuitive drag direction: dragging left reveals the right side (piano), dragging right reveals the left side (tree)
      const lookSens = 1.65 / scaleBase;
      const rawDYaw = dx * lookSens;
      const rawDPitch = dy * lookSens * 0.85;

      // Soft edge cushion near yaw & pitch limits so boundaries feel silky instead of hitting a brick wall
      const { minYaw, maxYaw } = this.getYawLimits(this.desiredPos.x, this.desiredPos.z);
      let yawFactor = 1.0;
      if (rawDYaw > 0 && maxYaw - this.desiredYaw < 0.14) {
        yawFactor = THREE.MathUtils.clamp((maxYaw - this.desiredYaw) / 0.14, 0.12, 1.0);
      } else if (rawDYaw < 0 && this.desiredYaw - minYaw < 0.14) {
        yawFactor = THREE.MathUtils.clamp((this.desiredYaw - minYaw) / 0.14, 0.12, 1.0);
      }

      let pitchFactor = 1.0;
      if (rawDPitch > 0 && this.MAX_PITCH - this.desiredPitch < 0.10) {
        pitchFactor = THREE.MathUtils.clamp((this.MAX_PITCH - this.desiredPitch) / 0.10, 0.12, 1.0);
      } else if (rawDPitch < 0 && this.desiredPitch - this.MIN_PITCH < 0.10) {
        pitchFactor = THREE.MathUtils.clamp((this.desiredPitch - this.MIN_PITCH) / 0.10, 0.12, 1.0);
      }

      this.desiredYaw += rawDYaw * yawFactor;
      this.desiredPitch += rawDPitch * pitchFactor;
      this.clampDesiredState();
    } else if (this.dragMode === 'pan') {
      const panSens = 2.6 / scaleBase;
      const forward = this.getForward(this.desiredYaw, 0, this.tmpDir);
      this.tmpRight.crossVectors(forward, this.worldUp).normalize();
      this.tmpUp.copy(this.worldUp);

      this.desiredPos.addScaledVector(this.tmpRight, -dx * panSens);
      this.desiredPos.addScaledVector(this.tmpUp, dy * panSens * 0.72);
      this.clampDesiredState();
    }
  };

  private handlePointerUp = (e: PointerEvent): void => {
    this.activePointers.delete(e.pointerId);
    if (this.activePointers.size < 2) {
      this.lastPinchDist = 0;
    }
    if (this.activePointers.size === 0) {
      this.dragMode = 'none';
      this.isInteracting = false;
    }
  };

  private handleWindowBlur = (): void => {
    this.resetPointerState();
  };

  private resetPointerState(): void {
    this.activePointers.clear();
    this.lastPinchDist = 0;
    this.dragMode = 'none';
    this.isInteracting = false;
  }

  private handleWheel = (e: WheelEvent): void => {
    if (!this.enabled) return;
    e.preventDefault();
    this.onUserInteract?.();

    const normDelta = THREE.MathUtils.clamp(e.deltaY, -160, 160) / 100;
    // Wheel up (deltaY < 0) -> step smoothly closer along current gaze ray
    this.dollyAlongGaze(-normDelta * 0.42);
  };

  private dollyAlongGaze(step: number): void {
    const forward = this.getForward(this.desiredYaw, this.desiredPitch, this.tmpDir);
    // Smoothly refine dolly speed near the tabletop storybook so macro zoom feels crisp yet zooming out stays effortless
    const distToBook = this.desiredPos.distanceTo(this.bookAnchor);
    const minFactor = step > 0 ? 0.36 : 0.56;
    const nearScale = THREE.MathUtils.lerp(
      minFactor,
      1.0,
      THREE.MathUtils.smoothstep(distToBook, 0.30, 1.20)
    );
    this.desiredPos.addScaledVector(forward, step * nearScale);

    // When pulling back at the rear edge, gently recenter toward the panoramic living room overview
    if (step < 0 && this.desiredPos.z >= this.ROOM_MAX_Z - 0.18) {
      const pull = Math.min(0.24, Math.abs(step) * 0.40);
      this.desiredPos.lerp(this.overviewAnchor, pull);
      this.desiredYaw = THREE.MathUtils.lerp(this.desiredYaw, 0.03, pull * 0.72);
      this.desiredPitch = THREE.MathUtils.lerp(this.desiredPitch, -0.02, pull * 0.72);
    }

    this.clampDesiredState();
  }

  update(dt: number): void {
    if (!this.enabled) return;
    const safeDt = Math.min(dt, 0.05);
    const alpha = 1 - Math.exp(-safeDt * 11.5);

    this.clampDesiredState();

    this.pos.lerp(this.desiredPos, alpha);
    this.yaw = THREE.MathUtils.lerp(this.yaw, this.desiredYaw, alpha);
    this.pitch = THREE.MathUtils.lerp(this.pitch, this.desiredPitch, alpha);

    // Ensure smoothed camera never drifts outside room bounds or past rear-wall yaw safety
    this.clampPosition(this.pos);
    const { minYaw, maxYaw } = this.getYawLimits(this.pos.x, this.pos.z);
    this.yaw = THREE.MathUtils.clamp(this.yaw, minYaw, maxYaw);
    this.pitch = THREE.MathUtils.clamp(this.pitch, this.MIN_PITCH, this.MAX_PITCH);

    const forward = this.getForward(this.yaw, this.pitch, this.tmpDir);
    this.camera.position.copy(this.pos);
    this.target.copy(this.pos).addScaledVector(forward, 2.4);
    this.camera.lookAt(this.target);
  }

  dispose(): void {
    this.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp, true);
    window.removeEventListener('pointercancel', this.handlePointerUp, true);
    window.removeEventListener('blur', this.handleWindowBlur);
    this.domElement.removeEventListener('wheel', this.handleWheel);
    this.domElement.removeEventListener('contextmenu', this.handleContextMenu);
  }
}
