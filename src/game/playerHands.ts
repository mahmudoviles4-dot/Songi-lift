import * as THREE from 'three';

export type HandAction = 'idle' | 'press' | 'beckon' | 'point_monster' | 'pickup' | 'throw';

export interface PlayerHandsRig {
  root: THREE.Group;
  holdAnchor: THREE.Group;
  triggerButtonPress: (buttonLocalPos?: THREE.Vector3) => void;
  triggerGesture: (gesture: 'beckon' | 'point_monster') => void;
  triggerPickup: () => void;
  triggerThrow: () => void;
  triggerFlashlightClick: () => void;
  setFlashlightState: (on: boolean) => void;
  update: (
    dt: number,
    elapsed: number,
    walkSpeedFactor: number,
    visible: boolean,
  ) => void;
  dispose: () => void;
}

const _restRightPos = new THREE.Vector3(0.24, -0.23, -0.34);
const _restLeftPos = new THREE.Vector3(-0.24, -0.24, -0.35);
const _targetPos = new THREE.Vector3();

export function createPlayerHands(): PlayerHandsRig {
  const root = new THREE.Group();
  const disposables: { dispose: () => void }[] = [];

  // Shared PBR Materials (distinct roughness & metalness across skin, cloth, metal)
  const sleeveMat = new THREE.MeshStandardMaterial({
    color: 0x20252d,
    roughness: 0.86,
    metalness: 0.05,
  });
  const cuffMat = new THREE.MeshStandardMaterial({
    color: 0x13161b,
    roughness: 0.72,
    metalness: 0.1,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xc2a28b,
    roughness: 0.56,
    metalness: 0.04,
  });
  const knuckleMat = new THREE.MeshStandardMaterial({
    color: 0xb28f78,
    roughness: 0.62,
    metalness: 0.04,
  });
  const flashlightBodyMat = new THREE.MeshStandardMaterial({
    color: 0x1c1f24,
    roughness: 0.32,
    metalness: 0.88,
  });
  const flashlightRingMat = new THREE.MeshStandardMaterial({
    color: 0x6b7280,
    roughness: 0.24,
    metalness: 0.92,
  });
  const lensGlowMat = new THREE.MeshStandardMaterial({
    color: 0xfff3d1,
    emissive: 0xffdf99,
    emissiveIntensity: 2.8,
    roughness: 0.12,
  });
  disposables.push(
    sleeveMat,
    cuffMat,
    skinMat,
    knuckleMat,
    flashlightBodyMat,
    flashlightRingMat,
    lensGlowMat,
  );

  // Helper: build articulated finger (proximal + distal segments)
  const createFinger = (length: number, radius: number): THREE.Group => {
    const g = new THREE.Group();
    const seg1 = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 0.92, radius, length * 0.55, 8),
      skinMat,
    );
    seg1.rotation.x = Math.PI / 2;
    seg1.position.z = -length * 0.275;

    const joint = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.95, 7, 7), knuckleMat);
    joint.position.z = -length * 0.55;

    const seg2 = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 0.78, radius * 0.9, length * 0.45, 8),
      skinMat,
    );
    seg2.rotation.x = Math.PI / 2;
    seg2.position.z = -length * 0.775;

    const tip = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.76, 7, 7), skinMat);
    tip.position.z = -length;

    g.add(seg1, joint, seg2, tip);
    return g;
  };

  // ============================================================
  // RIGHT ARM & HAND (Button presser + Beckon + Point gestures)
  // ============================================================
  const rightArm = new THREE.Group();
  rightArm.position.copy(_restRightPos);
  root.add(rightArm);

  // Forearm sleeve & dark cuff (extends back behind camera near plane)
  const rightSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.056, 0.34, 12), sleeveMat);
  rightSleeve.rotation.x = Math.PI / 2;
  rightSleeve.position.set(0.015, -0.02, 0.16);
  rightArm.add(rightSleeve);

  const rightCuff = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.045, 0.04, 12), cuffMat);
  rightCuff.rotation.x = Math.PI / 2;
  rightCuff.position.set(0.005, -0.005, 0.01);
  rightArm.add(rightCuff);

  // Hand wrist pivot
  const rightHandPivot = new THREE.Group();
  rightHandPivot.position.set(0, 0, -0.015);
  rightArm.add(rightHandPivot);

  const palm = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.024, 0.082), skinMat);
  palm.position.set(0, 0, -0.042);
  rightHandPivot.add(palm);

  // Thumb
  const rightThumb = createFinger(0.054, 0.011);
  rightThumb.position.set(-0.034, -0.002, -0.035);
  rightThumb.rotation.y = 0.55;
  rightThumb.rotation.x = -0.25;
  rightHandPivot.add(rightThumb);

  // Index finger (separate pivot for button pressing & pointing!)
  const indexFingerPivot = new THREE.Group();
  indexFingerPivot.position.set(-0.022, 0.002, -0.082);
  indexFingerPivot.add(createFinger(0.066, 0.0095));
  rightHandPivot.add(indexFingerPivot);

  // Middle, ring, pinky fingers (grouped for curling/waving)
  const curledFingersPivot = new THREE.Group();
  curledFingersPivot.position.set(0.006, 0.001, -0.082);
  const fLengths = [0.07, 0.064, 0.052];
  for (let i = 0; i < 3; i++) {
    const f = createFinger(fLengths[i], 0.009);
    f.position.set((i - 0.5) * 0.019, 0, 0);
    curledFingersPivot.add(f);
  }
  rightHandPivot.add(curledFingersPivot);

  // Attachment anchor for holding severed monster head/arm in first-person right hand
  const holdAnchor = new THREE.Group();
  holdAnchor.position.set(0.0, 0.02, -0.075);
  rightHandPivot.add(holdAnchor);

  // ============================================================
  // LEFT ARM & FLASHLIGHT HAND
  // ============================================================
  const leftArm = new THREE.Group();
  leftArm.position.copy(_restLeftPos);
  root.add(leftArm);

  const leftSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.056, 0.34, 12), sleeveMat);
  leftSleeve.rotation.x = Math.PI / 2;
  leftSleeve.position.set(-0.015, -0.02, 0.16);
  leftArm.add(leftSleeve);

  const leftCuff = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.045, 0.04, 12), cuffMat);
  leftCuff.rotation.x = Math.PI / 2;
  leftCuff.position.set(-0.005, -0.005, 0.01);
  leftArm.add(leftCuff);

  const leftHandPivot = new THREE.Group();
  leftHandPivot.position.set(0, 0, -0.02);
  leftHandPivot.rotation.set(0.12, -0.15, 0.28);
  leftArm.add(leftHandPivot);

  const leftPalm = new THREE.Mesh(new THREE.BoxGeometry(0.064, 0.026, 0.076), skinMat);
  leftPalm.position.set(0, -0.006, -0.04);
  leftHandPivot.add(leftPalm);

  for (let i = 0; i < 4; i++) {
    const gripFinger = createFinger(0.056, 0.009);
    gripFinger.position.set(-0.024 + i * 0.016, 0.004, -0.068);
    gripFinger.rotation.x = -1.25;
    leftHandPivot.add(gripFinger);
  }
  const leftThumb = createFinger(0.05, 0.01);
  leftThumb.position.set(0.032, 0.012, -0.042);
  leftThumb.rotation.y = -0.5;
  leftThumb.rotation.x = -0.55;
  leftHandPivot.add(leftThumb);

  // Flashlight barrel gripped by left hand
  const torchGroup = new THREE.Group();
  torchGroup.position.set(0.004, 0.016, -0.06);
  const torchBarrel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.018, 0.016, 0.16, 12),
    flashlightBodyMat,
  );
  torchBarrel.rotation.x = Math.PI / 2;
  const torchHead = new THREE.Mesh(
    new THREE.CylinderGeometry(0.026, 0.019, 0.045, 14),
    flashlightRingMat,
  );
  torchHead.rotation.x = Math.PI / 2;
  torchHead.position.z = -0.095;
  const torchLens = new THREE.Mesh(new THREE.CircleGeometry(0.022, 14), lensGlowMat);
  torchLens.rotation.y = Math.PI;
  torchLens.position.z = -0.118;
  torchGroup.add(torchBarrel, torchHead, torchLens);
  leftHandPivot.add(torchGroup);

  // Animation State
  let action: HandAction = 'idle';
  let actionTimer = 0;
  let actionDuration = 0.45;
  let pressTargetLocal = new THREE.Vector3(0.24, -0.06, -0.45);
  let torchClickTimer = 0;

  return {
    root,
    holdAnchor,

    triggerButtonPress(buttonLocalPos?: THREE.Vector3) {
      action = 'press';
      actionTimer = 0;
      actionDuration = 0.46;
      if (buttonLocalPos) {
        // Clamp target within realistic first-person arm reach in front of camera
        pressTargetLocal.set(
          THREE.MathUtils.clamp(buttonLocalPos.x, -0.18, 0.38),
          THREE.MathUtils.clamp(buttonLocalPos.y, -0.26, 0.16),
          THREE.MathUtils.clamp(buttonLocalPos.z + 0.1, -0.52, -0.28),
        );
      } else {
        pressTargetLocal.set(0.22, -0.06, -0.44);
      }
    },

    triggerGesture(gesture) {
      action = gesture;
      actionTimer = 0;
      actionDuration = gesture === 'beckon' ? 1.1 : 1.15;
    },

    triggerPickup() {
      action = 'pickup';
      actionTimer = 0;
      actionDuration = 0.42;
    },

    triggerThrow() {
      action = 'throw';
      actionTimer = 0;
      actionDuration = 0.44;
    },

    triggerFlashlightClick() {
      torchClickTimer = 0.22;
    },

    setFlashlightState(on) {
      lensGlowMat.emissiveIntensity = on ? 2.8 : 0.04;
    },

    update(dt, elapsed, walkSpeedFactor, visible) {
      root.visible = visible;
      if (!visible) return;

      const bobX = Math.cos(elapsed * 4.5) * 0.005 * (0.3 + walkSpeedFactor);
      const bobY = Math.sin(elapsed * 9.0) * 0.007 * (0.25 + walkSpeedFactor);

      // Left flashlight hand subtle idle & click motion
      if (torchClickTimer > 0) {
        torchClickTimer = Math.max(0, torchClickTimer - dt);
      }
      const clickDip = torchClickTimer > 0 ? Math.sin((torchClickTimer / 0.22) * Math.PI) : 0;
      leftArm.position.set(
        _restLeftPos.x + bobX,
        _restLeftPos.y + bobY - clickDip * 0.02,
        _restLeftPos.z - clickDip * 0.015,
      );
      leftArm.rotation.x = clickDip * 0.12;
      leftThumb.rotation.x = -0.55 - clickDip * 0.38;

      if (action === 'idle') {
        rightArm.position.lerp(
          _targetPos.set(_restRightPos.x - bobX, _restRightPos.y + bobY, _restRightPos.z),
          Math.min(1, dt * 11),
        );
        rightArm.rotation.x = THREE.MathUtils.lerp(rightArm.rotation.x, 0.06, Math.min(1, dt * 10));
        rightArm.rotation.y = THREE.MathUtils.lerp(rightArm.rotation.y, 0.12, Math.min(1, dt * 10));
        rightArm.rotation.z = THREE.MathUtils.lerp(rightArm.rotation.z, -0.18, Math.min(1, dt * 10));
        rightHandPivot.rotation.set(
          THREE.MathUtils.lerp(rightHandPivot.rotation.x, 0, Math.min(1, dt * 10)),
          THREE.MathUtils.lerp(rightHandPivot.rotation.y, 0, Math.min(1, dt * 10)),
          THREE.MathUtils.lerp(rightHandPivot.rotation.z, 0, Math.min(1, dt * 10)),
        );
        indexFingerPivot.rotation.x = THREE.MathUtils.lerp(indexFingerPivot.rotation.x, -0.35, Math.min(1, dt * 12));
        curledFingersPivot.rotation.x = THREE.MathUtils.lerp(curledFingersPivot.rotation.x, -0.75, Math.min(1, dt * 12));
        return;
      }

      actionTimer += dt;
      const p = Math.min(1, actionTimer / actionDuration);

      if (action === 'press') {
        // Phase 1: Reach toward button; Phase 2: Finger push jab; Phase 3: Return
        const reach = p < 0.38 ? p / 0.38 : p < 0.65 ? 1 : 1 - (p - 0.65) / 0.35;
        const poke = p >= 0.32 && p <= 0.62 ? Math.sin(((p - 0.32) / 0.3) * Math.PI) : 0;

        _targetPos.lerpVectors(_restRightPos, pressTargetLocal, reach);
        _targetPos.z -= poke * 0.048;
        rightArm.position.copy(_targetPos);

        rightArm.rotation.x = THREE.MathUtils.lerp(0.06, 0.18, reach) - poke * 0.14;
        rightArm.rotation.y = THREE.MathUtils.lerp(0.12, -pressTargetLocal.x * 0.65, reach);
        rightArm.rotation.z = THREE.MathUtils.lerp(-0.18, -0.05, reach);
        rightHandPivot.rotation.set(-0.08 * reach, 0, 0);

        // Extend index finger straight to push button while other fingers curl in!
        indexFingerPivot.rotation.x = THREE.MathUtils.lerp(-0.35, 0.04, reach);
        curledFingersPivot.rotation.x = THREE.MathUtils.lerp(-0.75, -1.55, reach);
      } else if (action === 'beckon') {
        // "Tezroq kel!" — Hand raised palm-toward-player, waving inward 3 quick times!
        const envelope = p < 0.18 ? p / 0.18 : p > 0.82 ? (1 - p) / 0.18 : 1;
        const wave = Math.sin(p * Math.PI * 6);

        _targetPos.set(
          THREE.MathUtils.lerp(_restRightPos.x, 0.14, envelope),
          THREE.MathUtils.lerp(_restRightPos.y, -0.09, envelope),
          THREE.MathUtils.lerp(_restRightPos.z, -0.43 + wave * 0.025, envelope),
        );
        rightArm.position.copy(_targetPos);
        rightArm.rotation.set(0.45 * envelope, 0.25 * envelope, -0.45 * envelope);
        // Flip palm up/inward and scoop fingers urgently toward player!
        rightHandPivot.rotation.set(
          (0.65 + wave * 0.42) * envelope,
          0.2 * envelope,
          Math.PI * 0.82 * envelope,
        );
        const curl = (-0.55 - (wave * 0.5 + 0.5) * 0.85) * envelope;
        indexFingerPivot.rotation.x = curl;
        curledFingersPivot.rotation.x = curl;
      } else if (action === 'point_monster') {
        // "Ana u! Mahluq!" — Arm thrusts straight ahead, index finger pointing sharply at corridor!
        const envelope = p < 0.16 ? p / 0.16 : p > 0.82 ? (1 - p) / 0.18 : 1;
        const jab = Math.sin(p * Math.PI * 4) * 0.026 * envelope;

        _targetPos.set(
          THREE.MathUtils.lerp(_restRightPos.x, 0.1, envelope),
          THREE.MathUtils.lerp(_restRightPos.y, -0.085, envelope),
          THREE.MathUtils.lerp(_restRightPos.z, -0.49 - jab, envelope),
        );
        rightArm.position.copy(_targetPos);
        rightArm.rotation.set(0.05 * envelope, 0.18 * envelope, -0.08 * envelope);
        rightHandPivot.rotation.set(
          Math.sin(elapsed * 26) * 0.04 * envelope,
          0,
          -0.12 * envelope,
        );
        indexFingerPivot.rotation.x = THREE.MathUtils.lerp(-0.35, 0.05, envelope);
        curledFingersPivot.rotation.x = THREE.MathUtils.lerp(-0.75, -1.65, envelope);
      } else if (action === 'pickup') {
        const arc = Math.sin(p * Math.PI);
        rightArm.position.set(
          THREE.MathUtils.lerp(_restRightPos.x, 0.08, arc),
          _restRightPos.y - arc * 0.14,
          _restRightPos.z - arc * 0.12,
        );
        rightArm.rotation.set(-0.45 * arc, 0.1, -0.12);
        indexFingerPivot.rotation.x = -0.95;
        curledFingersPivot.rotation.x = -1.25;
      } else if (action === 'throw') {
        // Pull back then whip forward to hurl severed monster part!
        const windup = p < 0.25 ? p / 0.25 : 1 - (p - 0.25) / 0.75;
        const whip = p >= 0.25 ? Math.sin(((p - 0.25) / 0.75) * Math.PI) : 0;
        rightArm.position.set(
          THREE.MathUtils.lerp(_restRightPos.x, 0.06, whip),
          _restRightPos.y + windup * 0.08 - whip * 0.04,
          _restRightPos.z + windup * 0.08 - whip * 0.26,
        );
        rightArm.rotation.set(windup * 0.45 - whip * 0.95, 0.08, -0.15);
        indexFingerPivot.rotation.x = THREE.MathUtils.lerp(-1.1, 0.05, whip);
        curledFingersPivot.rotation.x = THREE.MathUtils.lerp(-1.35, 0.05, whip);
      }

      if (p >= 1) {
        action = 'idle';
      }
    },

    dispose() {
      root.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          (obj as THREE.Mesh).geometry.dispose();
        }
      });
      for (const d of disposables) d.dispose();
    },
  };
}
