import * as THREE from 'three';
import { HandAction } from './playerHands';

export interface PlayerBodyRig {
  root: THREE.Group;
  triggerAction: (action: HandAction) => void;
  setFlashlightState: (on: boolean) => void;
  update: (
    dt: number,
    elapsed: number,
    x: number,
    z: number,
    yaw: number,
    pitch: number,
    walkSpeedFactor: number,
    visible: boolean,
  ) => void;
  dispose: () => void;
}

/**
 * Full-body 3D human survivor model rendered exclusively on Layer 2
 * so it appears cleanly in the elevator mirror without blocking the
 * first-person camera (which hides Layer 2 and renders Layer 3 arms).
 * Local forward direction is -Z (matching Three.js camera forward).
 */
export function createPlayerBody(): PlayerBodyRig {
  const root = new THREE.Group();
  const disposables: { dispose: () => void }[] = [];

  // PBR Materials across skin, fabric, leather, steel, and hair
  const jacketMat = new THREE.MeshStandardMaterial({
    color: 0x20252d,
    roughness: 0.86,
    metalness: 0.05,
  });
  const lapelMat = new THREE.MeshStandardMaterial({
    color: 0x161a20,
    roughness: 0.78,
    metalness: 0.08,
  });
  const shirtMat = new THREE.MeshStandardMaterial({
    color: 0xc8c4ba,
    roughness: 0.82,
    metalness: 0.02,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: 0x1a1e26,
    roughness: 0.88,
    metalness: 0.04,
  });
  const bootMat = new THREE.MeshStandardMaterial({
    color: 0x12100f,
    roughness: 0.62,
    metalness: 0.14,
  });
  const beltMat = new THREE.MeshStandardMaterial({
    color: 0x181310,
    roughness: 0.55,
    metalness: 0.18,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x8b95a2,
    roughness: 0.28,
    metalness: 0.9,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xc2a28b,
    roughness: 0.56,
    metalness: 0.04,
  });
  const skinShadowMat = new THREE.MeshStandardMaterial({
    color: 0xa6836c,
    roughness: 0.64,
    metalness: 0.03,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: 0x181412,
    roughness: 0.88,
    metalness: 0.05,
  });
  const scleraMat = new THREE.MeshStandardMaterial({
    color: 0xe6e4de,
    roughness: 0.25,
    metalness: 0.0,
  });
  const irisMat = new THREE.MeshStandardMaterial({
    color: 0x3b4d3e,
    roughness: 0.2,
    metalness: 0.05,
  });
  const pupilMat = new THREE.MeshStandardMaterial({
    color: 0x090a0b,
    roughness: 0.15,
    metalness: 0.0,
  });
  const lipMat = new THREE.MeshStandardMaterial({
    color: 0x8f5b52,
    roughness: 0.55,
    metalness: 0.02,
  });
  const torchBodyMat = new THREE.MeshStandardMaterial({
    color: 0x1c1f24,
    roughness: 0.32,
    metalness: 0.88,
  });
  const torchLensMat = new THREE.MeshStandardMaterial({
    color: 0xfff3d1,
    emissive: 0xffdf99,
    emissiveIntensity: 2.6,
    roughness: 0.12,
  });

  disposables.push(
    jacketMat,
    lapelMat,
    shirtMat,
    pantsMat,
    bootMat,
    beltMat,
    steelMat,
    skinMat,
    skinShadowMat,
    hairMat,
    scleraMat,
    irisMat,
    pupilMat,
    lipMat,
    torchBodyMat,
    torchLensMat,
  );

  // ============================================================
  // LOWER BODY: BOOTS, LEGS & PELVIS
  // ============================================================
  const buildLeg = (side: -1 | 1): THREE.Group => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.105, 0.88, 0);

    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.068, 0.42, 12), pantsMat);
    thigh.position.y = -0.21;
    hip.add(thigh);

    const knee = new THREE.Mesh(new THREE.SphereGeometry(0.066, 10, 10), pantsMat);
    knee.position.y = -0.43;
    hip.add(knee);

    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.052, 0.38, 12), pantsMat);
    shin.position.y = -0.62;
    hip.add(shin);

    // Work boot (grounded cleanly at y = -0.88 -> world y = 0)
    const bootShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.05, 0.09, 10), bootMat);
    bootShaft.position.y = -0.815;
    hip.add(bootShaft);

    const bootFoot = new THREE.Mesh(new THREE.BoxGeometry(0.098, 0.062, 0.21), bootMat);
    bootFoot.position.set(0, -0.848, -0.042);
    hip.add(bootFoot);

    const bootToe = new THREE.Mesh(new THREE.SphereGeometry(0.049, 10, 8), bootMat);
    bootToe.scale.set(1.0, 0.65, 1.15);
    bootToe.position.set(0, -0.848, -0.142);
    hip.add(bootToe);

    return hip;
  };

  const leftLegPivot = buildLeg(-1);
  const rightLegPivot = buildLeg(1);
  root.add(leftLegPivot, rightLegPivot);

  // Hips / Waist + Belt + Steel Buckle
  const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.162, 0.15, 14), pantsMat);
  pelvis.scale.set(1.08, 1, 0.72);
  pelvis.position.set(0, 0.89, 0);
  root.add(pelvis);

  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.044, 14), beltMat);
  belt.scale.set(1.08, 1, 0.74);
  belt.position.set(0, 0.94, 0);
  root.add(belt);

  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.054, 0.046, 0.018), steelMat);
  buckle.position.set(0, 0.94, -0.125);
  root.add(buckle);

  // ============================================================
  // UPPER BODY: TORSO, JACKET, SHIRT, LAPELS & BUTTONS
  // ============================================================
  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 0.95, 0);
  root.add(torsoPivot);

  const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.195, 0.162, 0.46, 14), jacketMat);
  chest.scale.set(1.12, 1, 0.68);
  chest.position.y = 0.24;
  torsoPivot.add(chest);

  // Jacket lower coat hem
  const coatHem = new THREE.Mesh(new THREE.CylinderGeometry(0.172, 0.186, 0.14, 14), jacketMat);
  coatHem.scale.set(1.1, 1, 0.72);
  coatHem.position.y = 0.01;
  torsoPivot.add(coatHem);

  // Inner buttoned shirt V-front & collar
  const shirtFront = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.34, 0.04), shirtMat);
  shirtFront.position.set(0, 0.31, -0.115);
  torsoPivot.add(shirtFront);

  const collarRing = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.08, 0.055, 12), shirtMat);
  collarRing.position.set(0, 0.48, -0.005);
  torsoPivot.add(collarRing);

  // Jacket open lapels (left & right)
  for (const side of [-1, 1] as const) {
    const lapel = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.33, 0.025), lapelMat);
    lapel.position.set(side * 0.068, 0.31, -0.128);
    lapel.rotation.z = side * -0.16;
    lapel.rotation.y = side * -0.18;
    torsoPivot.add(lapel);

    const shoulderPad = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 10), jacketMat);
    shoulderPad.scale.set(1, 0.85, 0.9);
    shoulderPad.position.set(side * 0.225, 0.435, 0);
    torsoPivot.add(shoulderPad);
  }

  for (let b = 0; b < 3; b++) {
    const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.01, 8), lapelMat);
    btn.rotation.x = Math.PI / 2;
    btn.position.set(0, 0.08 + b * 0.085, -0.132);
    torsoPivot.add(btn);
  }

  // ============================================================
  // NECK & HEAD (Tracks Camera Pitch + Blink)
  // ============================================================
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.062, 0.1, 12), skinMat);
  neck.position.set(0, 0.51, -0.005);
  torsoPivot.add(neck);

  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.56, -0.005);
  torsoPivot.add(headPivot);

  // Cranium + Jaw
  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.115, 18, 16), skinMat);
  cranium.scale.set(0.9, 1.08, 0.96);
  cranium.position.set(0, 0.1, 0);
  headPivot.add(cranium);

  const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.085, 0.125), skinMat);
  jaw.position.set(0, 0.035, -0.02);
  headPivot.add(jaw);

  // Hair cap + front bangs & sideburns
  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.121, 16, 14, 0, Math.PI * 2, 0, Math.PI * 0.62),
    hairMat,
  );
  hairCap.scale.set(0.92, 1.08, 0.98);
  hairCap.position.set(0, 0.11, 0.012);
  hairCap.rotation.x = 0.25;
  headPivot.add(hairCap);

  const hairBack = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.13, 0.09), hairMat);
  hairBack.position.set(0, 0.1, 0.078);
  headPivot.add(hairBack);

  for (let i = -2; i <= 2; i++) {
    const bang = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.048, 0.028), hairMat);
    bang.position.set(i * 0.03, 0.185 - Math.abs(i) * 0.008, -0.096);
    bang.rotation.x = 0.35;
    bang.rotation.z = i * 0.1;
    headPivot.add(bang);
  }

  // Ears
  for (const side of [-1, 1] as const) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 8), skinShadowMat);
    ear.scale.set(0.45, 1.15, 0.75);
    ear.position.set(side * 0.105, 0.095, 0.008);
    headPivot.add(ear);
  }

  // Nose bridge & tip
  const nose = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.046, 0.03), skinShadowMat);
  nose.position.set(0, 0.092, -0.112);
  nose.rotation.x = 0.18;
  headPivot.add(nose);

  // Mouth / Lips
  const lips = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.012, 0.016), lipMat);
  lips.position.set(0, 0.044, -0.102);
  headPivot.add(lips);

  // Eyes & Eyebrows (facing -Z)
  const eyePivots: THREE.Group[] = [];
  for (const side of [-1, 1] as const) {
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.009, 0.014), hairMat);
    brow.position.set(side * 0.038, 0.132, -0.104);
    brow.rotation.z = side * -0.08;
    headPivot.add(brow);

    const socket = new THREE.Mesh(new THREE.SphereGeometry(0.02, 10, 10), skinShadowMat);
    socket.scale.set(1.15, 0.85, 0.5);
    socket.position.set(side * 0.037, 0.112, -0.096);
    headPivot.add(socket);

    const eyeGroup = new THREE.Group();
    eyeGroup.position.set(side * 0.037, 0.112, -0.101);

    const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.014, 10, 10), scleraMat);
    sclera.scale.set(1.0, 0.8, 0.55);
    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.008, 8, 8), irisMat);
    iris.position.z = -0.0065;
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.0042, 8, 8), pupilMat);
    pupil.position.z = -0.011;

    eyeGroup.add(sclera, iris, pupil);
    headPivot.add(eyeGroup);
    eyePivots.push(eyeGroup);
  }

  // ============================================================
  // ARMS & HANDS (Left holds Flashlight, Right Animates Actions)
  // ============================================================
  const leftShoulder = new THREE.Group();
  leftShoulder.position.set(-0.235, 0.43, 0);
  torsoPivot.add(leftShoulder);

  const lUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.044, 0.27, 10), jacketMat);
  lUpper.position.y = -0.135;
  leftShoulder.add(lUpper);

  const leftElbow = new THREE.Group();
  leftElbow.position.set(0, -0.27, 0);
  leftShoulder.add(leftElbow);

  const lFore = new THREE.Mesh(new THREE.CylinderGeometry(0.043, 0.036, 0.25, 10), jacketMat);
  lFore.position.y = -0.125;
  leftElbow.add(lFore);

  const lCuff = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.032, 10), lapelMat);
  lCuff.position.y = -0.245;
  leftElbow.add(lCuff);

  const lHand = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.068, 0.032), skinMat);
  lHand.position.set(0, -0.29, -0.008);
  leftElbow.add(lHand);

  // Flashlight gripped in Left Hand (pointing forward -Z when arm is raised)
  const torchGroup = new THREE.Group();
  torchGroup.position.set(0, -0.305, -0.045);
  const torchBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.015, 0.15, 10), torchBodyMat);
  torchBarrel.rotation.x = Math.PI / 2;
  const torchHead = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.018, 0.04, 12), steelMat);
  torchHead.rotation.x = Math.PI / 2;
  torchHead.position.z = -0.085;
  const torchLens = new THREE.Mesh(new THREE.CircleGeometry(0.02, 12), torchLensMat);
  torchLens.rotation.y = Math.PI;
  torchLens.position.z = -0.106;
  torchGroup.add(torchBarrel, torchHead, torchLens);
  leftElbow.add(torchGroup);

  // Right Arm (Animated for button presses, waving, pointing, pickup/throw)
  const rightShoulder = new THREE.Group();
  rightShoulder.position.set(0.235, 0.43, 0);
  torsoPivot.add(rightShoulder);

  const rUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.044, 0.27, 10), jacketMat);
  rUpper.position.y = -0.135;
  rightShoulder.add(rUpper);

  const rightElbow = new THREE.Group();
  rightElbow.position.set(0, -0.27, 0);
  rightShoulder.add(rightElbow);

  const rFore = new THREE.Mesh(new THREE.CylinderGeometry(0.043, 0.036, 0.25, 10), jacketMat);
  rFore.position.y = -0.125;
  rightElbow.add(rFore);

  const rCuff = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.032, 10), lapelMat);
  rCuff.position.y = -0.245;
  rightElbow.add(rCuff);

  const rHandPivot = new THREE.Group();
  rHandPivot.position.set(0, -0.275, 0);
  rightElbow.add(rHandPivot);

  const rPalm = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.068, 0.026), skinMat);
  rPalm.position.set(0, -0.034, 0);
  rHandPivot.add(rPalm);

  for (let f = 0; f < 4; f++) {
    const finger = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0048, 0.052, 6), skinMat);
    finger.position.set(-0.015 + f * 0.01, -0.088, 0);
    rHandPivot.add(finger);
  }

  // Assign EVERY object in the full-body rig to Layer 2 (Mirror-only)
  root.traverse((obj) => {
    obj.layers.set(2);
  });

  // Animation state mirroring first-person hand actions
  let currentAction: HandAction = 'idle';
  let actionTimer = 0;
  let actionDuration = 0.45;
  let walkPhase = 0;
  let blinkTimer = 2.8;

  return {
    root,

    triggerAction(action: HandAction) {
      currentAction = action;
      actionTimer = 0;
      if (action === 'beckon') actionDuration = 1.1;
      else if (action === 'point_monster') actionDuration = 1.15;
      else actionDuration = 0.45;
    },

    setFlashlightState(on: boolean) {
      torchLensMat.emissiveIntensity = on ? 2.6 : 0.04;
    },

    update(dt, elapsed, x, z, yaw, pitch, walkSpeedFactor, visible) {
      root.visible = visible;
      if (!visible) return;

      root.position.set(x, 0, z);
      root.rotation.y = yaw;

      // Subtle breathing + head tracking
      const breath = Math.sin(elapsed * 2.1);
      torsoPivot.position.y = 0.95 + breath * 0.006;
      headPivot.rotation.x = THREE.MathUtils.clamp(pitch * 0.78, -0.52, 0.52);
      headPivot.rotation.y = Math.sin(elapsed * 0.7) * 0.03;

      // Natural blinking in the mirror
      blinkTimer -= dt;
      if (blinkTimer <= 0) {
        const blinkScale = blinkTimer > -0.14 ? 0.12 : 1.0;
        for (const e of eyePivots) e.scale.y = blinkScale;
        if (blinkTimer <= -0.14) {
          blinkTimer = 2.6 + Math.random() * 2.8;
          for (const e of eyePivots) e.scale.y = 1.0;
        }
      }

      // Leg walking stride
      if (walkSpeedFactor > 0.05) {
        walkPhase += dt * 8.5 * walkSpeedFactor;
        const swing = Math.sin(walkPhase) * 0.34 * walkSpeedFactor;
        leftLegPivot.rotation.x = swing;
        rightLegPivot.rotation.x = -swing;
      } else {
        leftLegPivot.rotation.x = THREE.MathUtils.lerp(leftLegPivot.rotation.x, 0, Math.min(1, dt * 8));
        rightLegPivot.rotation.x = THREE.MathUtils.lerp(rightLegPivot.rotation.x, 0, Math.min(1, dt * 8));
      }

      // Left arm raised naturally holding flashlight forward (-Z)
      leftShoulder.rotation.set(
        0.52 + breath * 0.02 + Math.sin(walkPhase) * 0.06 * walkSpeedFactor,
        -0.08,
        -0.1,
      );
      leftElbow.rotation.set(0.85, 0, 0);

      // Right arm synced with active player action
      if (currentAction === 'idle') {
        rightShoulder.rotation.x = THREE.MathUtils.lerp(
          rightShoulder.rotation.x,
          0.18 - Math.sin(walkPhase) * 0.12 * walkSpeedFactor,
          Math.min(1, dt * 9),
        );
        rightShoulder.rotation.y = THREE.MathUtils.lerp(rightShoulder.rotation.y, 0.05, Math.min(1, dt * 9));
        rightShoulder.rotation.z = THREE.MathUtils.lerp(rightShoulder.rotation.z, 0.12, Math.min(1, dt * 9));
        rightElbow.rotation.x = THREE.MathUtils.lerp(rightElbow.rotation.x, 0.55, Math.min(1, dt * 9));
        rHandPivot.rotation.set(0, 0, 0);
        return;
      }

      actionTimer += dt;
      const p = Math.min(1, actionTimer / actionDuration);

      if (currentAction === 'press') {
        const reach = p < 0.4 ? p / 0.4 : p < 0.7 ? 1 : 1 - (p - 0.7) / 0.3;
        rightShoulder.rotation.set(0.95 * reach, -0.15 * reach, 0.05);
        rightElbow.rotation.set(0.45 * reach, 0, 0);
      } else if (currentAction === 'beckon') {
        const env = p < 0.2 ? p / 0.2 : p > 0.8 ? (1 - p) / 0.2 : 1;
        const wave = Math.sin(p * Math.PI * 6);
        rightShoulder.rotation.set(1.15 * env, 0.15 * env, 0.15);
        rightElbow.rotation.set(0.9 * env, 0, 0);
        rHandPivot.rotation.set(wave * 0.45 * env, 0, 0);
      } else if (currentAction === 'point_monster') {
        const env = p < 0.2 ? p / 0.2 : p > 0.8 ? (1 - p) / 0.2 : 1;
        rightShoulder.rotation.set(1.38 * env, -0.1 * env, 0.06);
        rightElbow.rotation.set(0.12, 0, 0);
        rHandPivot.rotation.set(0, 0, 0);
      } else if (currentAction === 'pickup') {
        const arc = Math.sin(p * Math.PI);
        rightShoulder.rotation.set(0.75 * arc, 0, 0.08);
        rightElbow.rotation.set(0.55, 0, 0);
      } else if (currentAction === 'throw') {
        const whip = p >= 0.25 ? Math.sin(((p - 0.25) / 0.75) * Math.PI) : 0;
        const wind = p < 0.25 ? p / 0.25 : 0;
        rightShoulder.rotation.set(1.65 * whip - 0.45 * wind, 0, 0.12);
        rightElbow.rotation.set(0.35, 0, 0);
      }

      if (p >= 1) {
        currentAction = 'idle';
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
