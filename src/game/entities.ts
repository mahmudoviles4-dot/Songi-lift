import * as THREE from 'three';
import { createContactShadowTexture } from './textures';
import { EntityKind } from './types';

export type EntityAIState =
  | 'idle'
  | 'pace'
  | 'enter_cab'
  | 'decoy_approach'
  | 'ride_cab'
  | 'exit_cab'
  | 'approach_disguised'
  | 'stalk'
  | 'freeze_stare'
  | 'sprint'
  | 'crawl'
  | 'door_jam'
  | 'morph_reveal'
  | 'retreat_stunned'
  | 'inside_cab'
  | 'mirror_only'
  | 'vanished'
  | 'blink_lunge'
  | 'ceiling_stalk'
  | 'stagger_charge'
  | 'side_ambush'
  | 'chainsaw_saw';

export type EntitySoundStyle =
  | 'none'
  | 'normal_steps'
  | 'breath'
  | 'scrape'
  | 'skitter'
  | 'whisper'
  | 'growl'
  | 'shriek'
  | 'static'
  | 'bone_snap'
  | 'wet_slither'
  | 'chainsaw';

export interface EntityInstance {
  kind: EntityKind;
  label: string;
  isDangerous: boolean;
  root: THREE.Group;
  headPivot: THREE.Group;
  jawPivot: THREE.Group | null;
  splitFaceLeft: THREE.Group | null;
  splitFaceRight: THREE.Group | null;
  torsoPivot: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  extraParts: THREE.Object3D[];
  eyes: THREE.MeshStandardMaterial[];
  hiddenClaws: THREE.Object3D[];
  aiState: EntityAIState;
  soundStyle: EntitySoundStyle;
  speed: number;
  baseZ: number;
  targetZ: number;
  cabSlotX: number;
  cabSlotZ: number;
  phaseTime: number;
  morphed: boolean;
  boarded: boolean;
  stunTimer: number;
  soundCooldown: number;
  emotionState: 'none' | 'hurried' | 'panicked';
  emotionTimer: number;
  jamPart: 'arm' | 'head';
  severedPart: 'none' | 'arm' | 'head';
  update: (
    dt: number,
    elapsed: number,
    playerLookingAtMe: boolean,
    alarmActive: boolean,
  ) => void;
  dispose: () => void;
}

export function isFriendlyHuman(kind: EntityKind): boolean {
  return (
    kind === 'oddiy_yolovchi' ||
    kind === 'ayol_yolovchi' ||
    kind === 'bola_yolovchi' ||
    kind === 'keksa_yolovchi'
  );
}

export const ENTITY_CATALOG: Record<
  EntityKind,
  { name: string; dangerous: boolean; sound: EntitySoundStyle; hint: string }
> = {
  oddiy_yolovchi: {
    name: 'Kechki Yo‘lovchi (Erkak)',
    dangerous: false,
    sound: 'normal_steps',
    hint: 'Oddiy yo‘lovchi. Liftga chiqadi va 50-qavatgacha siz bilan qoladi — lekin orqasini tekshiring!',
  },
  ayol_yolovchi: {
    name: 'Ayol Yo‘lovchi',
    dangerous: false,
    sound: 'normal_steps',
    hint: 'Sumkali ayol yo‘lovchi. Xavfsiz bo‘lsa liftga chiqadi, lekin orqasidan mahluq kelayotgan bo‘lishi mumkin!',
  },
  bola_yolovchi: {
    name: 'Kichkina Bola',
    dangerous: false,
    sound: 'normal_steps',
    hint: 'Ryukzakli kichkina bola. Yo‘lakda uning orqasidagi soyalarga ham diqqat qiling!',
  },
  keksa_yolovchi: {
    name: 'Keksa Oqsoqol',
    dangerous: false,
    sound: 'normal_steps',
    hint: 'Shlyapali va hassali keksa yo‘lovchi. Xavfsiz bo‘lsa liftga chiqadi, lekin orqasini tekshiring!',
  },
  soya_odam: {
    name: 'Uzun Bo‘yli Soya',
    dangerous: true,
    sound: 'breath',
    hint: '2.6 metrli uzun qo‘lli soya. Yaqinlashmoqda!',
  },
  qiyshiq_bosh: {
    name: 'Boshi Qiyshaygan Mahluq',
    dangerous: true,
    sound: 'whisper',
    hint: 'Bo‘yni singan. Uzoq qarasangiz yugurib keladi!',
  },
  yuzsiz_kuzatuvchi: {
    name: 'Yuzsiz Kuzatuvchi',
    dangerous: true,
    sound: 'static',
    hint: 'Chiroq miltillaganda oldinga sakraydi.',
  },
  emaklovchi: {
    name: 'To‘rt Oyoqli Emaklovchi',
    dangerous: true,
    sound: 'skitter',
    hint: 'Poldan tez emaklab keladi. Eshikni tez yoping!',
  },
  eshik_qoli: {
    name: 'Eshik Yirtqichi',
    dangerous: true,
    sound: 'growl',
    hint: 'Eshik yopilayotganda panjasini tiqib qolishi mumkin!',
  },
  niqobli_egizak: {
    name: 'Niqobli Mimik (Odam qiyofasida)',
    dangerous: true,
    sound: 'whisper',
    hint: 'Oddiy odamdek liftga yaqinlashadi, lekin boshi titraydi va yuzi yorilib ochiladi!',
  },
  oyna_arvohi: {
    name: 'Oyna Arvohi',
    dangerous: true,
    sound: 'breath',
    hint: 'Oynada orqangizda ko‘rinadi yoki ichkarida paydo bo‘ladi.',
  },
  tebranuvchi_shakl: {
    name: 'Tebranuvchi Anomaliya',
    dangerous: true,
    sound: 'static',
    hint: 'Chiroq ostida titrab turadi va birdan hujum qiladi.',
  },
  qonli_shifokor: {
    name: 'Qonli Jarroh',
    dangerous: true,
    sound: 'scrape',
    hint: 'Poldan metall arralab sudrab keladi.',
  },
  kop_kozli: {
    name: 'Ko‘p Ko‘zli Zulmat',
    dangerous: true,
    sound: 'growl',
    hint: 'O‘nlab ko‘zlari bilan sizni kuzatadi.',
  },
  qichqiruvchi_ayol: {
    name: 'Qichqiruvchi Arvoh',
    dangerous: true,
    sound: 'shriek',
    hint: 'Baland qichqirig‘i chiroqlarni o‘chirib yuboradi.',
  },
  lift_mexanigi: {
    name: 'Shaxta Mexanigi',
    dangerous: true,
    sound: 'scrape',
    hint: 'Zanglagan niqob va og‘ir kalit bilan yaqinlashadi.',
  },
  qora_soya_tuman: {
    name: 'Zulmat Soyasi',
    dangerous: true,
    sound: 'breath',
    hint: 'Yo‘lak chiroqlarini birma-bir o‘chirib keladi.',
  },
  suyak_yirtqich: {
    name: 'Suyak Yirtqich',
    dangerous: true,
    sound: 'bone_snap',
    hint: 'Shoxli bosh suyagi va o‘roq tirnoqli mahluq. Qisqa sakrashlar bilan to‘satdan yaqinlashadi!',
  },
  shift_parazit: {
    name: 'Shift Paraziti',
    dangerous: true,
    sound: 'wet_slither',
    hint: 'Shift bo‘ylab teskari osilib sudraladi va tepadan yuzingizga sakraydi! Tepaga ham qarang!',
  },
  qonli_qoshtirnoq: {
    name: 'Qonli Qo‘shtirnoq',
    dangerous: true,
    sound: 'scrape',
    hint: 'Ikki boshli bahaybat mahluq. Og‘ir bolta sudrab oqsoqlanib keladi va birdan yugurib tashlanadi!',
  },
  motopila_qotil: {
    name: 'Matopilali Qotil',
    dangerous: true,
    sound: 'chainsaw',
    hint: 'Qo‘lidagi matopila bilan yopiq lift eshigini ham teshib kirishga urinadi! Signal yoki zarba bilan to‘xtating!',
  },
  devor_yirtqich: {
    name: 'Devor Buzuvchi',
    dangerous: true,
    sound: 'growl',
    hint: 'Beton devorni buzib yo‘lakka otilib chiqadigan bahaybat maxluq!',
  },
  uydan_chiquvchi: {
    name: 'Xona Ovchisi',
    dangerous: true,
    sound: 'skitter',
    hint: 'Yo‘lakdagi kvartira eshiklarini buzib ochib to‘satdan liftga yugurib keladi!',
  },
};

function createSkinTexture(baseHex: string, veinHex: string, horrorStains: boolean): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  // Fine skin pores & subtle mottling
  for (let i = 0; i < 420; i++) {
    const x = (i * 47) % 256;
    const y = (i * 83) % 256;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.04)';
    ctx.fillRect(x, y, 2, 2);
  }

  for (let i = 0; i < 85; i++) {
    ctx.strokeStyle = veinHex;
    ctx.lineWidth = 0.7 + (i % 3) * 0.5;
    ctx.beginPath();
    let x = (i * 37) % 256;
    let y = (i * 53) % 256;
    ctx.moveTo(x, y);
    for (let s = 0; s < 5; s++) {
      x += Math.sin(i + s) * 18;
      y += Math.cos(i * 2 + s) * 18;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  if (horrorStains) {
    // Necrotic dark blotches & dried blood drips
    for (let i = 0; i < 24; i++) {
      const gx = (i * 71) % 256;
      const gy = (i * 97) % 256;
      const g = ctx.createRadialGradient(gx, gy, 2, gx, gy, 32);
      g.addColorStop(0, 'rgba(68, 4, 4, 0.72)');
      g.addColorStop(0.55, 'rgba(30, 6, 6, 0.35)');
      g.addColorStop(1, 'rgba(30, 6, 6, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(gx, gy, 32, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createClothTexture(baseHex: string, bloody: boolean): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  // Fabric weave lines
  ctx.strokeStyle = 'rgba(255,255,255,0.04)';
  for (let y = 0; y < 256; y += 4) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(0,0,0,0.12)';
  for (let x = 0; x < 256; x += 6) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 256);
    ctx.stroke();
  }

  if (bloody) {
    for (let i = 0; i < 14; i++) {
      const x = (i * 59) % 256;
      const y = 80 + ((i * 37) % 160);
      const g = ctx.createRadialGradient(x, y, 2, x, y, 36);
      g.addColorStop(0, 'rgba(95, 5, 5, 0.85)');
      g.addColorStop(1, 'rgba(95, 5, 5, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, 36, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createLatheTorso(points: [number, number][], mat: THREE.Material): THREE.Mesh {
  const vecs = points.map(([r, y]) => new THREE.Vector2(r, y));
  const geo = new THREE.LatheGeometry(vecs, 16);
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function createTubeLimb(
  pts: [number, number, number][],
  radius: number,
  mat: THREE.Material,
): THREE.Mesh {
  const curve = new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  const geo = new THREE.TubeGeometry(curve, 14, radius, 8, false);
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true;
  return m;
}

function createClawHand(mat: THREE.Material, scale = 1): THREE.Group {
  const g = new THREE.Group();
  const palm = new THREE.Mesh(new THREE.BoxGeometry(0.075 * scale, 0.095 * scale, 0.036 * scale), mat);
  g.add(palm);

  const clawShape = new THREE.Shape();
  clawShape.moveTo(0, 0);
  clawShape.lineTo(0.015 * scale, -0.17 * scale);
  clawShape.lineTo(-0.008 * scale, -0.02 * scale);
  clawShape.closePath();
  const clawGeo = new THREE.ExtrudeGeometry(clawShape, { depth: 0.011 * scale, bevelEnabled: false });

  for (let i = -1.5; i <= 1.5; i += 1) {
    const claw = new THREE.Mesh(clawGeo, mat);
    claw.position.set(i * 0.019 * scale, -0.04 * scale, 0);
    claw.rotation.x = 0.28;
    g.add(claw);
  }
  return g;
}

function createJaggedBlade(mat: THREE.Material): THREE.Mesh {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(0.95, 0.05);
  shape.lineTo(1.02, -0.03);
  for (let i = 8; i >= 0; i--) {
    shape.lineTo(i * 0.1 + 0.05, -0.085);
    shape.lineTo(i * 0.1, -0.02);
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.018, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004 });
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true;
  return m;
}

export function createHorrorEntity(kind: EntityKind): EntityInstance {
  const meta = ENTITY_CATALOG[kind];
  const root = new THREE.Group();
  const disposables: { dispose: () => void }[] = [];
  const eyes: THREE.MeshStandardMaterial[] = [];
  const extraParts: THREE.Object3D[] = [];
  const hiddenClaws: THREE.Object3D[] = [];

  const shadowTex = createContactShadowTexture();
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  });
  const shadowPlane = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.15), shadowMat);
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.012;
  root.add(shadowPlane);
  disposables.push(shadowTex, shadowMat);

  const isHumanLike =
    kind === 'oddiy_yolovchi' ||
    kind === 'ayol_yolovchi' ||
    kind === 'bola_yolovchi' ||
    kind === 'keksa_yolovchi' ||
    kind === 'niqobli_egizak';
  const humanCoats = ['#27303d', '#3a342e', '#1e2724', '#33292a'];
  const womanCoats = ['#4c1d2c', '#293540', '#3f3834', '#22332c'];
  const childCoats = ['#1e3a5f', '#4d3319', '#2b4534', '#4a2530'];
  const elderCoats = ['#3b3630', '#2b2d32', '#3f3328'];
  const pickedCoat =
    kind === 'ayol_yolovchi'
      ? womanCoats[Math.floor(Math.random() * womanCoats.length)]
      : kind === 'bola_yolovchi'
        ? childCoats[Math.floor(Math.random() * childCoats.length)]
        : kind === 'keksa_yolovchi'
          ? elderCoats[Math.floor(Math.random() * elderCoats.length)]
          : humanCoats[Math.floor(Math.random() * humanCoats.length)];

  const isNaturalHuman = isFriendlyHuman(kind);
  const paleSkinTex = createSkinTexture(
    isNaturalHuman ? '#c4af9d' : '#8c837a',
    isNaturalHuman ? 'rgba(90,45,45,0.22)' : 'rgba(95,12,12,0.5)',
    !isNaturalHuman,
  );
  const darkFleshTex = createSkinTexture('#261715', 'rgba(135,10,10,0.55)', true);
  const clothTex = createClothTexture(
    isHumanLike ? pickedCoat : kind === 'qonli_shifokor' || kind === 'motopila_qotil' ? '#4a3d38' : '#121316',
    kind === 'qonli_shifokor' || kind === 'motopila_qotil',
  );
  disposables.push(paleSkinTex, darkFleshTex, clothTex);

  const skinMat = new THREE.MeshStandardMaterial({
    map: isNaturalHuman ? paleSkinTex : darkFleshTex,
    roughness: 0.6,
    metalness: 0.04,
  });
  const paleMat = new THREE.MeshStandardMaterial({
    map: paleSkinTex,
    roughness: 0.52,
    metalness: 0.04,
  });
  const coatMat = new THREE.MeshStandardMaterial({
    map: clothTex,
    roughness: 0.86,
    metalness: 0.08,
  });
  const voidMat = new THREE.MeshStandardMaterial({
    color: 0x050506,
    roughness: 0.95,
    metalness: 0.05,
  });
  const rustBladeMat = new THREE.MeshStandardMaterial({
    color: 0x695d54,
    roughness: 0.32,
    metalness: 0.92,
  });
  const teethMat = new THREE.MeshStandardMaterial({
    color: 0xd9d0be,
    roughness: 0.28,
    metalness: 0.05,
  });
  disposables.push(skinMat, paleMat, coatMat, voidMat, rustBladeMat, teethMat);

  const makeEyeMat = (hex: number, intensity = 3.2) => {
    const m = new THREE.MeshStandardMaterial({
      color: hex,
      emissive: hex,
      emissiveIntensity: intensity,
      roughness: 0.08,
    });
    eyes.push(m);
    disposables.push(m);
    return m;
  };

  // Articulated hierarchy pivots
  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 0.95, 0);
  root.add(torsoPivot);

  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.62, 0);
  torsoPivot.add(headPivot);

  let jawPivot: THREE.Group | null = null;
  let splitFaceLeft: THREE.Group | null = null;
  let splitFaceRight: THREE.Group | null = null;
  const leftArm = new THREE.Group();
  const rightArm = new THREE.Group();
  const leftLeg = new THREE.Group();
  const rightLeg = new THREE.Group();

  // ============================================================
  // 1. REALISTIC HUMANS (MAN / WOMAN / CHILD / ELDER) & SPLIT-FACE MIMIC
  // ============================================================
  if (isHumanLike) {
    const mimicStyle = kind === 'niqobli_egizak' ? (Math.random() < 0.45 ? 'woman' : 'man') : null;
    const isWoman = kind === 'ayol_yolovchi' || mimicStyle === 'woman';
    const isChild = kind === 'bola_yolovchi';
    const isElder = kind === 'keksa_yolovchi';

    if (isChild) {
      root.scale.setScalar(0.68);
    }

    const shirtMat = new THREE.MeshStandardMaterial({
      color: isWoman ? 0xd6d3d1 : 0xe5e7eb,
      roughness: 0.85,
      metalness: 0.02,
    });
    const leatherMat = new THREE.MeshStandardMaterial({
      color: 0x261a14,
      roughness: 0.52,
      metalness: 0.14,
    });
    const silverHairMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.78,
      metalness: 0.04,
    });
    const lipMat = new THREE.MeshStandardMaterial({
      color: isWoman ? 0x7f363c : 0x8f5b55,
      roughness: 0.48,
      metalness: 0.04,
    });
    disposables.push(shirtMat, leatherMat, silverHairMat, lipMat);

    const torso = createLatheTorso(
      isWoman
        ? [
            [0.01, -0.26],
            [0.25, -0.21],
            [0.145, 0.14],
            [0.14, 0.3],
            [0.185, 0.5],
            [0.09, 0.59],
            [0.0, 0.6],
          ]
        : [
            [0.01, -0.1],
            [0.2, -0.02],
            [0.175, 0.25],
            [0.22, 0.52],
            [0.11, 0.6],
            [0.0, 0.61],
          ],
      coatMat,
    );
    torsoPivot.add(torso);

    // Shirt chest V-insert, coat lapels, waist belt & buttons
    const shirtFront = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.24, 0.04), shirtMat);
    shirtFront.position.set(0, 0.46, isWoman ? 0.145 : 0.175);
    torsoPivot.add(shirtFront);

    for (const sx of [-1, 1]) {
      const lapel = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.26, 0.03), coatMat);
      lapel.position.set(sx * 0.065, 0.44, isWoman ? 0.16 : 0.19);
      lapel.rotation.z = sx * -0.22;
      torsoPivot.add(lapel);
    }

    const belt = new THREE.Mesh(
      new THREE.CylinderGeometry(isWoman ? 0.155 : 0.185, isWoman ? 0.16 : 0.188, 0.045, 16),
      leatherMat,
    );
    belt.position.y = 0.13;
    torsoPivot.add(belt);
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.048, 0.02), rustBladeMat);
    buckle.position.set(0, 0.13, isWoman ? 0.162 : 0.19);
    torsoPivot.add(buckle);

    // Coat collar & buttons (or child backpack with straps)
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.026, 8, 14), coatMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 0.58;
    torsoPivot.add(collar);
    for (let b = 0; b < 3; b++) {
      const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.01, 8), leatherMat);
      btn.rotation.x = Math.PI / 2;
      btn.position.set(0, 0.02 + b * 0.14, isWoman ? 0.17 : 0.198);
      torsoPivot.add(btn);
    }
    if (isChild) {
      const backpack = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.34, 0.16), leatherMat);
      backpack.position.set(0, 0.3, -0.21);
      torsoPivot.add(backpack);
    }

    // Neck & sculpted cranium
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.058, 0.11, 10), paleMat);
    neck.position.y = 0.04;
    headPivot.add(neck);

    const hairMaterial = isElder ? silverHairMat : voidMat;

    if (kind === 'niqobli_egizak') {
      // Split-face horror architecture: outer human mask halves swing open to expose bloody skull maw!
      const innerGoreMat = new THREE.MeshStandardMaterial({
        color: 0x5c0404,
        roughness: 0.16,
        metalness: 0.12,
      });
      disposables.push(innerGoreMat);

      const innerCore = new THREE.Mesh(new THREE.SphereGeometry(0.088, 10, 10), innerGoreMat);
      innerCore.scale.set(0.9, 1.25, 0.9);
      innerCore.position.set(0, 0.16, -0.01);
      headPivot.add(innerCore);

      const innerMouth = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.15, 0.08), voidMat);
      innerMouth.position.set(0, 0.14, 0.045);
      headPivot.add(innerMouth);

      const redEyeMat = makeEyeMat(0xff1111, 4.6);
      for (const sx of [-0.036, 0.036]) {
        const innerEye = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 8), redEyeMat);
        innerEye.position.set(sx, 0.19, 0.075);
        headPivot.add(innerEye);
      }

      for (let t = -3; t <= 3; t++) {
        const fangU = new THREE.Mesh(new THREE.ConeGeometry(0.009, 0.042, 4), teethMat);
        fangU.rotation.x = Math.PI * 0.65;
        fangU.position.set(t * 0.015, 0.185, 0.078);
        const fangL = new THREE.Mesh(new THREE.ConeGeometry(0.009, 0.042, 4), teethMat);
        fangL.rotation.x = Math.PI * 0.35;
        fangL.position.set(t * 0.015, 0.095, 0.078);
        headPivot.add(fangU, fangL);
      }

      const backCranium = new THREE.Mesh(
        new THREE.SphereGeometry(0.108, 12, 10, 0, Math.PI, 0, Math.PI),
        hairMaterial,
      );
      backCranium.rotation.y = Math.PI;
      backCranium.scale.set(0.95, 1.15, 0.95);
      backCranium.position.set(0, 0.165, -0.005);
      headPivot.add(backCranium);

      // Left & right hinged human face halves
      splitFaceLeft = new THREE.Group();
      splitFaceLeft.position.set(-0.085, 0.165, 0.02);
      const halfGeoL = new THREE.SphereGeometry(0.105, 12, 10, Math.PI * 0.5, Math.PI * 0.52, 0, Math.PI);
      const halfMaskL = new THREE.Mesh(halfGeoL, paleMat);
      halfMaskL.scale.set(0.92, 1.14, 1.02);
      halfMaskL.position.set(0.085, 0, -0.02);
      const browL = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.012, 0.018), hairMaterial);
      browL.position.set(0.05, 0.035, 0.076);
      const scleraL = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 8), shirtMat);
      scleraL.position.set(0.05, 0.012, 0.074);
      const pupilL = new THREE.Mesh(new THREE.SphereGeometry(0.008, 8, 8), voidMat);
      pupilL.position.set(0.05, 0.012, 0.086);
      splitFaceLeft.add(halfMaskL, browL, scleraL, pupilL);
      headPivot.add(splitFaceLeft);

      splitFaceRight = new THREE.Group();
      splitFaceRight.position.set(0.085, 0.165, 0.02);
      const halfGeoR = new THREE.SphereGeometry(0.105, 12, 10, 0, Math.PI * 0.52, 0, Math.PI);
      const halfMaskR = new THREE.Mesh(halfGeoR, paleMat);
      halfMaskR.scale.set(0.92, 1.14, 1.02);
      halfMaskR.position.set(-0.085, 0, -0.02);
      const browR = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.012, 0.018), hairMaterial);
      browR.position.set(-0.05, 0.035, 0.076);
      const scleraR = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 8), shirtMat);
      scleraR.position.set(-0.05, 0.012, 0.074);
      const pupilR = new THREE.Mesh(new THREE.SphereGeometry(0.008, 8, 8), voidMat);
      pupilR.position.set(-0.05, 0.012, 0.086);
      splitFaceRight.add(halfMaskR, browR, scleraR, pupilR);
      headPivot.add(splitFaceRight);

      jawPivot = new THREE.Group();
      jawPivot.position.set(0, 0.09, 0.015);
      const jawMesh = new THREE.Mesh(new THREE.BoxGeometry(0.108, 0.064, 0.1), paleMat);
      jawMesh.position.set(0, -0.018, 0.026);
      jawPivot.add(jawMesh);
      headPivot.add(jawPivot);
    } else {
      const cranium = createLatheTorso(
        [
          [0.0, 0.06],
          [0.095, 0.09],
          [0.108, 0.16],
          [0.092, 0.25],
          [0.0, 0.275],
        ],
        paleMat,
      );
      headPivot.add(cranium);

      // Detailed human facial features: nose, eyebrows, lips, ears
      const nose = new THREE.Mesh(new THREE.ConeGeometry(0.017, 0.048, 5), paleMat);
      nose.rotation.x = Math.PI * 0.38;
      nose.position.set(0, 0.148, 0.112);
      headPivot.add(nose);

      const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.012, 0.016), lipMat);
      mouth.position.set(0, 0.112, 0.098);
      headPivot.add(mouth);

      for (const sx of [-0.036, 0.036]) {
        const brow = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.01, 0.018), hairMaterial);
        brow.position.set(sx, 0.192, 0.096);
        headPivot.add(brow);
      }

      for (const sx of [-0.102, 0.102]) {
        const ear = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 6), paleMat);
        ear.scale.set(0.45, 1.1, 0.7);
        ear.position.set(sx, 0.155, 0);
        headPivot.add(ear);
      }

      const hair = createLatheTorso(
        isWoman
          ? [
              [0.115, 0.08],
              [0.122, 0.21],
              [0.09, 0.275],
              [0.0, 0.29],
            ]
          : [
              [0.11, 0.15],
              [0.115, 0.22],
              [0.085, 0.275],
              [0.0, 0.285],
            ],
        hairMaterial,
      );
      headPivot.add(hair);
      if (isWoman) {
        const longHair = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.28, 0.08), hairMaterial);
        longHair.position.set(0, 0.06, -0.09);
        headPivot.add(longHair);
      } else if (isChild) {
        const beanie = new THREE.Mesh(
          new THREE.SphereGeometry(0.116, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.52),
          coatMat,
        );
        beanie.position.set(0, 0.18, 0);
        headPivot.add(beanie);
      } else if (isElder) {
        // Fedora brim + crown + mustache + glasses
        const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.19, 0.015, 16), leatherMat);
        brim.position.set(0, 0.24, 0.01);
        const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.12, 0.1, 14), leatherMat);
        crown.position.set(0, 0.29, 0.005);
        const mustache = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.018, 0.022), silverHairMat);
        mustache.position.set(0, 0.124, 0.104);
        headPivot.add(brim, crown, mustache);
      }

      jawPivot = new THREE.Group();
      jawPivot.position.set(0, 0.09, 0.015);
      const jawMesh = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.062, 0.1), paleMat);
      jawMesh.position.set(0, -0.018, 0.024);
      jawPivot.add(jawMesh);
      headPivot.add(jawPivot);

      const irisMat = makeEyeMat(0x1e293b, 0.12);
      for (const sx of [-0.036, 0.036]) {
        const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.017, 8, 8), shirtMat);
        sclera.position.set(sx, 0.168, 0.092);
        const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.009, 8, 8), irisMat);
        pupil.position.set(sx, 0.168, 0.105);
        headPivot.add(sclera, pupil);
      }
    }

    // Arms + Detailed Fingered Hands + Personal Accessories
    const armX = isWoman ? 0.2 : 0.235;
    leftArm.position.set(-armX, 0.54, 0);
    rightArm.position.set(armX, 0.54, 0);
    leftArm.add(createTubeLimb([[0, 0, 0], [-0.02, -0.26, 0.02], [-0.01, -0.52, 0.06]], isWoman ? 0.042 : 0.048, coatMat));
    rightArm.add(createTubeLimb([[0, 0, 0], [0.02, -0.26, 0.02], [0.01, -0.52, 0.06]], isWoman ? 0.042 : 0.048, coatMat));

    const addHumanHand = (armGroup: THREE.Group, hx: number) => {
      const palm = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.072, 0.028), paleMat);
      palm.position.set(hx, -0.55, 0.06);
      armGroup.add(palm);
      for (let f = -1.5; f <= 1.5; f++) {
        const finger = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.007, 0.052, 6), paleMat);
        finger.position.set(hx + f * 0.012, -0.605, 0.064);
        armGroup.add(finger);
      }
    };
    addHumanHand(leftArm, -0.01);
    addHumanHand(rightArm, 0.01);

    if (kind === 'oddiy_yolovchi') {
      const briefcase = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.26, 0.36), leatherMat);
      briefcase.position.set(0.03, -0.68, 0.05);
      rightArm.add(briefcase);
    } else if (kind === 'ayol_yolovchi') {
      const purse = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.21, 0.24), leatherMat);
      purse.position.set(-0.03, -0.66, 0.05);
      leftArm.add(purse);
    } else if (kind === 'bola_yolovchi') {
      const toy = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), rustBladeMat);
      toy.position.set(0.02, -0.6, 0.08);
      rightArm.add(toy);
    } else if (kind === 'keksa_yolovchi') {
      const cane = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.011, 0.86, 8), leatherMat);
      cane.position.set(0.02, -0.78, 0.12);
      cane.rotation.x = 0.18;
      rightArm.add(cane);
    } else {
      // Hidden claws burst out when Mimic splits its face open!
      const clawL = createClawHand(skinMat, 1.55);
      clawL.position.set(-0.01, -0.56, 0.06);
      clawL.visible = false;
      const clawR = createClawHand(skinMat, 1.55);
      clawR.position.set(0.01, -0.56, 0.06);
      clawR.visible = false;
      leftArm.add(clawL);
      rightArm.add(clawR);
      hiddenClaws.push(clawL, clawR);
    }
    torsoPivot.add(leftArm, rightArm);

    leftLeg.position.set(-0.1, 0.94, 0);
    rightLeg.position.set(0.1, 0.94, 0);
    leftLeg.add(createTubeLimb([[0, 0, 0], [0, -0.46, 0], [0, -0.92, 0.02]], isWoman ? 0.054 : 0.062, voidMat));
    rightLeg.add(createTubeLimb([[0, 0, 0], [0, -0.46, 0], [0, -0.92, 0.02]], isWoman ? 0.054 : 0.062, voidMat));
    const shoeL = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.06, 0.18), leatherMat);
    shoeL.position.set(0, -0.92, 0.06);
    const shoeR = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.06, 0.18), leatherMat);
    shoeR.position.set(0, -0.92, 0.06);
    leftLeg.add(shoeL);
    rightLeg.add(shoeR);
    root.add(leftLeg, rightLeg);
  } else if (kind === 'soya_odam' || kind === 'qora_soya_tuman') {
    const bodyMat = kind === 'qora_soya_tuman' ? voidMat : skinMat;
    torsoPivot.position.y = 1.38;
    const torso = createLatheTorso(
      [
        [0.01, -0.05],
        [0.11, 0.0],
        [0.09, 0.35],
        [0.24, 0.78],
        [0.1, 0.9],
        [0.0, 0.92],
      ],
      bodyMat,
    );
    torsoPivot.add(torso);

    // Exposed jagged ribcage & spinal ridges
    for (let r = 0; r < 5; r++) {
      const rib = new THREE.Mesh(new THREE.TorusGeometry(0.13 + r * 0.02, 0.016, 6, 12, Math.PI * 1.45), paleMat);
      rib.rotation.x = Math.PI / 2;
      rib.rotation.z = -Math.PI * 0.22;
      rib.position.y = 0.26 + r * 0.1;
      torsoPivot.add(rib);
    }

    headPivot.position.y = 0.94;
    const skull = createLatheTorso(
      [
        [0.0, 0.0],
        [0.08, 0.06],
        [0.115, 0.18],
        [0.1, 0.31],
        [0.0, 0.35],
      ],
      bodyMat,
    );
    headPivot.add(skull);

    // Hollow black sockets + piercing pinpoint glowing eyes + gaping toothy maw
    const eyeMat = makeEyeMat(kind === 'qora_soya_tuman' ? 0xff1e1e : 0xf8fafc, 4.5);
    for (const sx of [-0.042, 0.042]) {
      const sock = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 8), voidMat);
      sock.position.set(sx, 0.21, 0.095);
      const pinpoint = new THREE.Mesh(new THREE.SphereGeometry(0.008, 8, 8), eyeMat);
      pinpoint.position.set(sx, 0.21, 0.118);
      headPivot.add(sock, pinpoint);
    }

    jawPivot = new THREE.Group();
    jawPivot.position.set(0, 0.07, 0.02);
    const mawVoid = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 0.06), voidMat);
    mawVoid.position.set(0, 0.02, 0.065);
    jawPivot.add(mawVoid);
    for (let t = -2; t <= 2; t++) {
      const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.008, 0.035, 4), teethMat);
      tooth.position.set(t * 0.015, -0.025, 0.09);
      jawPivot.add(tooth);
    }
    headPivot.add(jawPivot);

    leftArm.position.set(-0.24, 0.8, 0);
    rightArm.position.set(0.24, 0.8, 0);
    leftArm.add(createTubeLimb([[0, 0, 0], [-0.08, -0.55, 0.05], [-0.04, -1.25, 0.18]], 0.036, bodyMat));
    rightArm.add(createTubeLimb([[0, 0, 0], [0.08, -0.55, 0.05], [0.04, -1.25, 0.18]], 0.036, bodyMat));
    const clawL = createClawHand(bodyMat, 1.5);
    clawL.position.set(-0.04, -1.28, 0.18);
    const clawR = createClawHand(bodyMat, 1.5);
    clawR.position.set(0.04, -1.28, 0.18);
    leftArm.add(clawL);
    rightArm.add(clawR);
    torsoPivot.add(leftArm, rightArm);

    leftLeg.position.set(-0.11, 1.35, 0);
    rightLeg.position.set(0.11, 1.35, 0);
    leftLeg.add(createTubeLimb([[0, 0, 0], [-0.03, -0.68, 0.06], [0, -1.35, 0]], 0.045, bodyMat));
    rightLeg.add(createTubeLimb([[0, 0, 0], [0.03, -0.68, 0.06], [0, -1.35, 0]], 0.045, bodyMat));
    root.add(leftLeg, rightLeg);

    if (kind === 'qora_soya_tuman') {
      for (let t = 0; t < 6; t++) {
        const tendril = createTubeLimb(
          [
            [0, 0.2, 0],
            [Math.cos(t * 1.05) * 0.42, 0.8 + t * 0.15, Math.sin(t * 1.05) * 0.42],
            [Math.cos(t * 1.05 + 0.6) * 0.25, 1.8 + (t % 2) * 0.45, Math.sin(t * 1.05 + 0.6) * 0.25],
          ],
          0.03,
          voidMat,
        );
        root.add(tendril);
        extraParts.push(tendril);
      }
    }
  } else if (kind === 'emaklovchi') {
    torsoPivot.position.set(0, 0.52, 0);
    torsoPivot.rotation.x = 1.25;
    const torso = createLatheTorso(
      [
        [0.01, -0.05],
        [0.14, 0.0],
        [0.12, 0.32],
        [0.16, 0.55],
        [0.0, 0.6],
      ],
      skinMat,
    );
    torsoPivot.add(torso);

    for (let s = 0; s < 6; s++) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.17, 5), paleMat);
      spike.position.set(0, 0.08 + s * 0.09, -0.14);
      spike.rotation.x = -Math.PI / 2;
      torsoPivot.add(spike);
    }

    headPivot.position.set(0, 0.62, 0);
    headPivot.rotation.x = -1.1;
    headPivot.rotation.z = Math.PI;
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 12), paleMat);
    skull.scale.set(0.9, 1.25, 1.0);
    headPivot.add(skull);

    const eyeMat = makeEyeMat(0xff1111, 3.8);
    for (const sx of [-0.045, 0.045]) {
      const sock = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 8), voidMat);
      sock.position.set(sx, 0.02, 0.095);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.011, 8, 8), eyeMat);
      eye.position.set(sx, 0.02, 0.116);
      headPivot.add(sock, eye);
    }

    // Upside-down toothed jaw
    const maw = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.07, 0.05), voidMat);
    maw.position.set(0, -0.06, 0.095);
    headPivot.add(maw);
    for (let t = -2; t <= 2; t++) {
      const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.008, 0.032, 4), teethMat);
      tooth.position.set(t * 0.018, -0.08, 0.112);
      headPivot.add(tooth);
    }

    leftArm.position.set(-0.18, 0.5, 0);
    rightArm.position.set(0.18, 0.5, 0);
    leftArm.add(createTubeLimb([[0, 0, 0], [-0.28, 0.18, 0.2], [-0.32, -0.45, 0.35]], 0.036, skinMat));
    rightArm.add(createTubeLimb([[0, 0, 0], [0.28, 0.18, 0.2], [0.32, -0.45, 0.35]], 0.036, skinMat));
    torsoPivot.add(leftArm, rightArm);

    leftLeg.position.set(-0.16, 0.45, -0.25);
    rightLeg.position.set(0.16, 0.45, -0.25);
    leftLeg.add(createTubeLimb([[0, 0, 0], [-0.32, 0.28, -0.1], [-0.36, -0.45, -0.25]], 0.038, skinMat));
    rightLeg.add(createTubeLimb([[0, 0, 0], [0.32, 0.28, -0.1], [0.36, -0.45, -0.25]], 0.038, skinMat));
    root.add(leftLeg, rightLeg);
  } else if (kind === 'kop_kozli') {
    torsoPivot.position.y = 1.25;
    const core = createLatheTorso(
      [
        [0.0, -0.35],
        [0.32, -0.15],
        [0.42, 0.15],
        [0.28, 0.48],
        [0.0, 0.62],
      ],
      voidMat,
    );
    torsoPivot.add(core);

    const eyeMat = makeEyeMat(0xf59e0b, 4.0);
    const eyeCoords: [number, number, number, number][] = [
      [0, 0.25, 0.38, 0.055],
      [-0.16, 0.36, 0.32, 0.038],
      [0.17, 0.32, 0.31, 0.04],
      [-0.24, 0.12, 0.34, 0.045],
      [0.22, 0.08, 0.35, 0.034],
      [0.02, 0.46, 0.24, 0.032],
      [-0.1, -0.05, 0.36, 0.036],
      [0.12, -0.08, 0.35, 0.032],
      [-0.31, 0.24, 0.21, 0.028],
      [0.32, 0.22, 0.21, 0.028],
      [0, 0.08, 0.41, 0.048],
    ];
    for (const [ex, ey, ez, er] of eyeCoords) {
      const sock = new THREE.Mesh(new THREE.SphereGeometry(er * 1.15, 8, 8), voidMat);
      sock.position.set(ex, ey, ez - 0.01);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(er * 0.72, 10, 10), eyeMat);
      eye.position.set(ex, ey, ez + 0.01);
      torsoPivot.add(sock, eye);
      extraParts.push(eye);
    }

    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      const tent = createTubeLimb(
        [
          [Math.cos(ang) * 0.2, -0.2, Math.sin(ang) * 0.2],
          [Math.cos(ang) * 0.45, -0.65, Math.sin(ang) * 0.45],
          [Math.cos(ang + 0.3) * 0.3, -1.15, Math.sin(ang + 0.3) * 0.3],
        ],
        0.035,
        skinMat,
      );
      torsoPivot.add(tent);
      extraParts.push(tent);
    }
  } else if (kind === 'suyak_yirtqich') {
    // Skeletal Horned Wendigo / Bone-Stalker (2.35m tall, jagged antlers, exposed ribs, bone scythes)
    const boneMat = new THREE.MeshStandardMaterial({
      color: 0xd4c8b4,
      roughness: 0.34,
      metalness: 0.08,
    });
    const wetBloodMat = new THREE.MeshStandardMaterial({
      color: 0x5c0606,
      roughness: 0.14,
      metalness: 0.12,
    });
    disposables.push(boneMat, wetBloodMat);

    torsoPivot.position.y = 1.24;
    const spineTorso = createLatheTorso(
      [
        [0.01, -0.05],
        [0.09, 0.02],
        [0.075, 0.34],
        [0.21, 0.72],
        [0.09, 0.85],
        [0.0, 0.88],
      ],
      skinMat,
    );
    torsoPivot.add(spineTorso);

    // Protruding curved bone ribcage + dorsal vertebrae spikes
    for (let r = 0; r < 5; r++) {
      const rib = new THREE.Mesh(
        new THREE.TorusGeometry(0.14 + r * 0.022, 0.017, 6, 12, Math.PI * 1.55),
        boneMat,
      );
      rib.rotation.x = Math.PI / 2;
      rib.rotation.z = -Math.PI * 0.27;
      rib.position.y = 0.22 + r * 0.11;
      torsoPivot.add(rib);

      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.19, 5), boneMat);
      spike.position.set(0, 0.2 + r * 0.13, -0.14);
      spike.rotation.x = -Math.PI * 0.65;
      torsoPivot.add(spike);
    }

    // Elongated stag-humanoid skull with huge jagged antlers
    headPivot.position.y = 0.88;
    const skull = createLatheTorso(
      [
        [0.0, 0.0],
        [0.075, 0.06],
        [0.115, 0.17],
        [0.09, 0.3],
        [0.0, 0.34],
      ],
      boneMat,
    );
    headPivot.add(skull);

    const snout = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.18, 6), boneMat);
    snout.rotation.x = Math.PI * 0.48;
    snout.position.set(0, 0.12, 0.15);
    headPivot.add(snout);

    // Asymmetric twisted horns / antlers
    for (const sx of [-1, 1]) {
      const antler = createTubeLimb(
        [
          [sx * 0.06, 0.28, -0.02],
          [sx * 0.24, 0.52, -0.06],
          [sx * 0.36, 0.78, 0.04],
          [sx * 0.29, 0.96, 0.14],
        ],
        0.024,
        boneMat,
      );
      const tine = createTubeLimb(
        [
          [sx * 0.24, 0.52, -0.06],
          [sx * 0.38, 0.58, 0.16],
        ],
        0.014,
        boneMat,
      );
      headPivot.add(antler, tine);
    }

    // Hollow sockets + piercing crimson eyes
    const eyeMat = makeEyeMat(0xff1e00, 4.8);
    for (const sx of [-0.046, 0.046]) {
      const sock = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), voidMat);
      sock.position.set(sx, 0.19, 0.095);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.011, 8, 8), eyeMat);
      eye.position.set(sx, 0.19, 0.122);
      headPivot.add(sock, eye);
    }

    // Double-hinged bloody mandible lined with needle fangs
    jawPivot = new THREE.Group();
    jawPivot.position.set(0, 0.07, 0.04);
    const lowerJaw = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.055, 0.18), boneMat);
    lowerJaw.position.set(0, -0.02, 0.08);
    const goreTongue = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.03, 0.14), wetBloodMat);
    goreTongue.position.set(0, 0.01, 0.08);
    jawPivot.add(lowerJaw, goreTongue);
    for (let t = -3; t <= 3; t++) {
      const fang = new THREE.Mesh(new THREE.ConeGeometry(0.008, 0.044, 4), teethMat);
      fang.position.set(t * 0.013, 0.02, 0.16 - Math.abs(t) * 0.018);
      jawPivot.add(fang);
    }
    headPivot.add(jawPivot);

    // Long crooked arms ending in bone scythes
    leftArm.position.set(-0.22, 0.76, 0);
    rightArm.position.set(0.22, 0.76, 0);
    leftArm.add(createTubeLimb([[0, 0, 0], [-0.08, -0.45, 0.08], [-0.04, -0.98, 0.22]], 0.032, skinMat));
    rightArm.add(createTubeLimb([[0, 0, 0], [0.08, -0.45, 0.08], [0.04, -0.98, 0.22]], 0.032, skinMat));

    const scytheL = createJaggedBlade(boneMat);
    scytheL.scale.set(0.75, 0.9, 1);
    scytheL.rotation.y = Math.PI / 2;
    scytheL.rotation.z = -1.1;
    scytheL.position.set(-0.04, -0.96, 0.22);
    const scytheR = createJaggedBlade(boneMat);
    scytheR.scale.set(0.75, 0.9, 1);
    scytheR.rotation.y = Math.PI / 2;
    scytheR.rotation.z = -1.1;
    scytheR.position.set(0.04, -0.96, 0.22);
    leftArm.add(scytheL);
    rightArm.add(scytheR);
    torsoPivot.add(leftArm, rightArm);

    // Digitigrade skeletal legs
    leftLeg.position.set(-0.11, 1.22, 0);
    rightLeg.position.set(0.11, 1.22, 0);
    leftLeg.add(createTubeLimb([[0, 0, 0], [-0.04, -0.54, 0.16], [0, -0.92, -0.1], [0, -1.22, 0.06]], 0.04, boneMat));
    rightLeg.add(createTubeLimb([[0, 0, 0], [0.04, -0.54, 0.16], [0, -0.92, -0.1], [0, -1.22, 0.06]], 0.04, boneMat));
    root.add(leftLeg, rightLeg);
  } else if (kind === 'shift_parazit') {
    // Inverted Ceiling Spine-Crawler (clings upside down at ceiling y ~ 2.38, drops in jumpscare!)
    const chitinMat = new THREE.MeshStandardMaterial({
      color: 0x161114,
      roughness: 0.22,
      metalness: 0.32,
    });
    disposables.push(chitinMat);

    shadowPlane.scale.setScalar(0.8);
    shadowMat.opacity = 0.42;

    torsoPivot.position.set(0, 2.38, 0);
    torsoPivot.rotation.x = Math.PI * 0.52;

    // 6 glossy chitinous segmented carapace plates
    for (let s = 0; s < 6; s++) {
      const seg = new THREE.Mesh(
        new THREE.SphereGeometry(0.15 - s * 0.012, 10, 8),
        s % 2 === 0 ? chitinMat : skinMat,
      );
      seg.scale.set(1.15, 0.72, 1.25);
      seg.position.set(0, 0.08 - s * 0.18, s * 0.03);
      torsoPivot.add(seg);
    }

    // Upside-down pale human head with 4 glowing milky-amber eyes & vertical maw
    headPivot.position.set(0, 0.22, 0.18);
    headPivot.rotation.x = -Math.PI * 0.48;
    headPivot.rotation.z = Math.PI;
    const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.135, 12, 12), paleMat);
    headMesh.scale.set(0.88, 1.22, 1.0);
    headPivot.add(headMesh);

    const eyeMat = makeEyeMat(0xfef08a, 4.4);
    for (const [ex, ey] of [
      [-0.048, 0.04],
      [0.048, 0.04],
      [-0.064, -0.02],
      [0.064, -0.02],
    ]) {
      const sock = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 8), voidMat);
      sock.position.set(ex, ey, 0.105);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.01, 8, 8), eyeMat);
      eye.position.set(ex, ey, 0.125);
      headPivot.add(sock, eye);
    }

    jawPivot = new THREE.Group();
    jawPivot.position.set(0, -0.05, 0.04);
    const slitVoid = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.08, 0.06), voidMat);
    slitVoid.position.set(0, -0.02, 0.075);
    jawPivot.add(slitVoid);
    for (let t = -3; t <= 3; t++) {
      const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.008, 0.036, 4), teethMat);
      tooth.position.set(t * 0.015, -0.045, 0.095);
      jawPivot.add(tooth);
    }
    headPivot.add(jawPivot);

    // 6 multi-jointed hooked insectoid limbs reaching up to clutch the ceiling
    for (let i = 0; i < 6; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const row = Math.floor(i / 2);
      const legGroup = new THREE.Group();
      legGroup.position.set(side * 0.12, 0.1 - row * 0.28, 0.04);
      const limb = createTubeLimb(
        [
          [0, 0, 0],
          [side * 0.42, 0.08, 0.22],
          [side * 0.56, 0.22, 0.48],
        ],
        0.024,
        chitinMat,
      );
      legGroup.add(limb);
      torsoPivot.add(legGroup);
      extraParts.push(legGroup);
    }
  } else if (kind === 'qonli_qoshtirnoq') {
    // Conjoined Twin-Headed Butcher (bloated blood-soaked shroud, 2 twisted heads, 3 arms + giant rusted cleaver)
    const butcherClothTex = createClothTexture('#2b1515', true);
    disposables.push(butcherClothTex);
    const butcherMat = new THREE.MeshStandardMaterial({
      map: butcherClothTex,
      roughness: 0.85,
      metalness: 0.05,
    });
    const fleshMat = new THREE.MeshStandardMaterial({
      color: 0x5c1111,
      roughness: 0.24,
      metalness: 0.08,
    });
    disposables.push(butcherMat, fleshMat);

    torsoPivot.position.y = 1.02;
    const bulkTorso = createLatheTorso(
      [
        [0.01, -0.15],
        [0.26, 0.0],
        [0.34, 0.34],
        [0.31, 0.65],
        [0.16, 0.78],
        [0.0, 0.8],
      ],
      butcherMat,
    );
    torsoPivot.add(bulkTorso);

    // Torn chest wound exposing dark flesh
    const wound = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.34, 0.08), fleshMat);
    wound.position.set(-0.04, 0.42, 0.29);
    torsoPivot.add(wound);

    // Head 1 (Main screaming skull on left shoulder)
    headPivot.position.set(-0.11, 0.78, 0.04);
    const skull1 = createLatheTorso(
      [
        [0.0, 0.02],
        [0.1, 0.08],
        [0.125, 0.2],
        [0.105, 0.31],
        [0.0, 0.34],
      ],
      paleMat,
    );
    headPivot.add(skull1);

    const eyeMat1 = makeEyeMat(0xff2a00, 4.4);
    for (const sx of [-0.042, 0.042]) {
      const sock = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 8), voidMat);
      sock.position.set(sx, 0.19, 0.095);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.01, 8, 8), eyeMat1);
      eye.position.set(sx, 0.19, 0.12);
      headPivot.add(sock, eye);
    }

    jawPivot = new THREE.Group();
    jawPivot.position.set(0, 0.08, 0.02);
    const jaw1 = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.085, 0.11), paleMat);
    jaw1.position.set(0, -0.025, 0.03);
    const maw1 = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.12, 0.07), voidMat);
    maw1.position.set(0, 0.025, 0.06);
    jawPivot.add(jaw1, maw1);
    for (let t = -2; t <= 2; t++) {
      const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.009, 0.038, 4), teethMat);
      tooth.position.set(t * 0.018, 0.01, 0.086);
      jawPivot.add(tooth);
    }
    headPivot.add(jawPivot);

    // Head 2 (Conjoined weeping sideways head sprouting from right shoulder!)
    const twinHead = new THREE.Group();
    twinHead.position.set(0.19, 0.68, 0.06);
    twinHead.rotation.z = -1.15;
    twinHead.rotation.y = -0.25;
    const skull2 = createLatheTorso(
      [
        [0.0, 0.0],
        [0.085, 0.07],
        [0.105, 0.18],
        [0.085, 0.28],
        [0.0, 0.3],
      ],
      skinMat,
    );
    twinHead.add(skull2);
    const eyeMat2 = makeEyeMat(0xfef08a, 3.8);
    for (const sx of [-0.036, 0.036]) {
      const sock = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 8), voidMat);
      sock.position.set(sx, 0.17, 0.086);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.009, 8, 8), eyeMat2);
      eye.position.set(sx, 0.17, 0.106);
      twinHead.add(sock, eye);
    }
    const gash2 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.09, 0.05), voidMat);
    gash2.position.set(0, 0.07, 0.082);
    twinHead.add(gash2);
    torsoPivot.add(twinHead);
    extraParts.push(twinHead);

    // Three arms: Left clawed arm, extra chest grabber, and massive Right Cleaver arm!
    leftArm.position.set(-0.33, 0.62, 0);
    rightArm.position.set(0.35, 0.6, 0);
    leftArm.add(createTubeLimb([[0, 0, 0], [-0.08, -0.38, 0.08], [-0.04, -0.78, 0.2]], 0.058, skinMat));
    rightArm.add(createTubeLimb([[0, 0, 0], [0.1, -0.44, 0.06], [0.06, -0.88, 0.16]], 0.068, skinMat));

    const clawL = createClawHand(skinMat, 1.8);
    clawL.position.set(-0.04, -0.8, 0.2);
    leftArm.add(clawL);

    const chestArm = createTubeLimb([[0, 0.42, 0.26], [-0.14, 0.26, 0.44], [-0.06, 0.08, 0.56]], 0.036, fleshMat);
    torsoPivot.add(chestArm);

    const cleaver = createJaggedBlade(rustBladeMat);
    cleaver.scale.set(1.35, 1.7, 1.3);
    cleaver.rotation.y = Math.PI / 2;
    cleaver.rotation.z = -0.55;
    cleaver.position.set(0.06, -0.86, 0.18);
    rightArm.add(cleaver);
    torsoPivot.add(leftArm, rightArm);

    leftLeg.position.set(-0.16, 1.02, 0);
    rightLeg.position.set(0.16, 1.02, 0);
    leftLeg.add(createTubeLimb([[0, 0, 0], [-0.04, -0.5, 0.06], [0, -1.02, 0.04]], 0.085, voidMat));
    rightLeg.add(createTubeLimb([[0, 0, 0], [0.04, -0.5, 0.02], [0, -1.02, 0]], 0.085, voidMat));
    root.add(leftLeg, rightLeg);
  } else if (kind === 'motopila_qotil') {
    // Chainsaw Butcher: Hulking iron-masked killer wielding a roaring motorized chainsaw!
    const engineMat = new THREE.MeshStandardMaterial({
      color: 0xb91c1c,
      roughness: 0.35,
      metalness: 0.55,
    });
    const ironMaskMat = new THREE.MeshStandardMaterial({
      color: 0x3f3f46,
      roughness: 0.42,
      metalness: 0.88,
    });
    disposables.push(engineMat, ironMaskMat);

    torsoPivot.position.y = 1.06;
    const hulkTorso = createLatheTorso(
      [
        [0.01, -0.18],
        [0.29, -0.12],
        [0.26, 0.28],
        [0.34, 0.62],
        [0.16, 0.74],
        [0.0, 0.76],
      ],
      coatMat,
    );
    torsoPivot.add(hulkTorso);

    // Welded iron slaughter mask + glowing orange eye slits
    headPivot.position.y = 0.75;
    const maskHead = createLatheTorso(
      [
        [0.0, 0.02],
        [0.11, 0.09],
        [0.135, 0.22],
        [0.11, 0.32],
        [0.0, 0.35],
      ],
      ironMaskMat,
    );
    headPivot.add(maskHead);
    const eyeMat = makeEyeMat(0xff5500, 4.4);
    for (const sx of [-0.044, 0.044]) {
      const slit = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.014, 0.03), eyeMat);
      slit.position.set(sx, 0.2, 0.122);
      headPivot.add(slit);
    }
    const grate = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.07, 0.03), voidMat);
    grate.position.set(0, 0.1, 0.12);
    headPivot.add(grate);

    leftArm.position.set(-0.34, 0.6, 0);
    rightArm.position.set(0.34, 0.6, 0);
    leftArm.add(createTubeLimb([[0, 0, 0], [-0.06, -0.35, 0.12], [0.06, -0.58, 0.34]], 0.062, skinMat));
    rightArm.add(createTubeLimb([[0, 0, 0], [0.06, -0.36, 0.08], [0.02, -0.62, 0.26]], 0.065, skinMat));

    // Detailed 3D Chainsaw held forward in rightArm
    const chainsawGroup = new THREE.Group();
    chainsawGroup.position.set(-0.04, -0.62, 0.38);
    const engineBlock = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.28), engineMat);
    const handleTop = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.014, 6, 12, Math.PI), voidMat);
    handleTop.position.set(0, 0.08, 0.04);
    const sawBar = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.1, 0.72), rustBladeMat);
    sawBar.position.set(0, -0.02, 0.48);
    chainsawGroup.add(engineBlock, handleTop, sawBar);
    for (let t = 0; t < 12; t++) {
      const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.032, 4), teethMat);
      tooth.position.set(0, t < 6 ? 0.035 : -0.075, 0.18 + (t % 6) * 0.11);
      tooth.rotation.z = t < 6 ? 0 : Math.PI;
      chainsawGroup.add(tooth);
    }
    rightArm.add(chainsawGroup);
    extraParts.push(chainsawGroup);
    torsoPivot.add(leftArm, rightArm);

    leftLeg.position.set(-0.16, 1.06, 0);
    rightLeg.position.set(0.16, 1.06, 0);
    leftLeg.add(createTubeLimb([[0, 0, 0], [-0.03, -0.52, 0.04], [0, -1.06, 0.02]], 0.082, voidMat));
    rightLeg.add(createTubeLimb([[0, 0, 0], [0.03, -0.52, 0.04], [0, -1.06, 0.02]], 0.082, voidMat));
    root.add(leftLeg, rightLeg);
  } else if (kind === 'devor_yirtqich') {
    // Wall-Breacher Brute: massive concrete-armored colossus that smashes through corridor walls!
    const rockMat = new THREE.MeshStandardMaterial({
      color: 0x3b3836,
      roughness: 0.92,
      metalness: 0.08,
    });
    disposables.push(rockMat);

    torsoPivot.position.y = 1.12;
    const bruteTorso = createLatheTorso(
      [
        [0.01, -0.06],
        [0.24, 0.0],
        [0.28, 0.35],
        [0.39, 0.72],
        [0.18, 0.85],
        [0.0, 0.88],
      ],
      skinMat,
    );
    torsoPivot.add(bruteTorso);

    // Jagged shoulder concrete/bone armor spikes
    for (const sx of [-1, 1]) {
      const armor = new THREE.Mesh(new THREE.DodecahedronGeometry(0.18, 0), rockMat);
      armor.position.set(sx * 0.36, 0.72, 0);
      torsoPivot.add(armor);
    }

    headPivot.position.y = 0.84;
    const bruteHead = new THREE.Mesh(new THREE.DodecahedronGeometry(0.15, 0), skinMat);
    bruteHead.scale.set(1.1, 1.2, 1.05);
    bruteHead.position.y = 0.14;
    headPivot.add(bruteHead);
    const eyeMat = makeEyeMat(0xfbbf24, 4.5);
    for (const sx of [-0.055, 0.055]) {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.24, 5), rockMat);
      horn.position.set(sx * 1.9, 0.28, 0.02);
      horn.rotation.z = sx > 0 ? -0.45 : 0.45;
      horn.rotation.x = 0.35;
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 8), eyeMat);
      eye.position.set(sx, 0.17, 0.13);
      headPivot.add(horn, eye);
    }

    jawPivot = new THREE.Group();
    jawPivot.position.set(0, 0.06, 0.04);
    const jawM = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.07, 0.12), skinMat);
    jawM.position.set(0, -0.02, 0.05);
    jawPivot.add(jawM);
    headPivot.add(jawPivot);

    leftArm.position.set(-0.4, 0.68, 0);
    rightArm.position.set(0.4, 0.68, 0);
    leftArm.add(createTubeLimb([[0, 0, 0], [-0.08, -0.42, 0.08], [-0.04, -0.86, 0.16]], 0.085, skinMat));
    rightArm.add(createTubeLimb([[0, 0, 0], [0.08, -0.42, 0.08], [0.04, -0.86, 0.16]], 0.085, skinMat));
    const fistL = new THREE.Mesh(new THREE.DodecahedronGeometry(0.12, 0), rockMat);
    fistL.position.set(-0.04, -0.9, 0.18);
    const fistR = new THREE.Mesh(new THREE.DodecahedronGeometry(0.12, 0), rockMat);
    fistR.position.set(0.04, -0.9, 0.18);
    leftArm.add(fistL);
    rightArm.add(fistR);
    torsoPivot.add(leftArm, rightArm);

    leftLeg.position.set(-0.18, 1.12, 0);
    rightLeg.position.set(0.18, 1.12, 0);
    leftLeg.add(createTubeLimb([[0, 0, 0], [-0.04, -0.56, 0.04], [0, -1.12, 0]], 0.095, rockMat));
    rightLeg.add(createTubeLimb([[0, 0, 0], [0.04, -0.56, 0.04], [0, -1.12, 0]], 0.095, rockMat));
    root.add(leftLeg, rightLeg);
  } else if (kind === 'uydan_chiquvchi') {
    // Side-Room Ambusher: gaunt hunched predator with 3 pale eyes & scythe elbows bursting out of apartment doors!
    torsoPivot.position.y = 0.88;
    const gauntTorso = createLatheTorso(
      [
        [0.01, -0.05],
        [0.12, 0.0],
        [0.1, 0.3],
        [0.19, 0.62],
        [0.08, 0.72],
        [0.0, 0.74],
      ],
      skinMat,
    );
    torsoPivot.add(gauntTorso);
    headPivot.position.y = 0.72;
    const gauntHead = createLatheTorso(
      [
        [0.0, 0.02],
        [0.085, 0.08],
        [0.11, 0.2],
        [0.085, 0.3],
        [0.0, 0.33],
      ],
      paleMat,
    );
    headPivot.add(gauntHead);
    const eyeMat = makeEyeMat(0xe2e8f0, 4.4);
    for (const [ex, ey] of [
      [-0.042, 0.19],
      [0.042, 0.19],
      [0, 0.24],
    ]) {
      const sock = new THREE.Mesh(new THREE.SphereGeometry(0.024, 7, 7), voidMat);
      sock.position.set(ex, ey, 0.092);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.01, 7, 7), eyeMat);
      eye.position.set(ex, ey, 0.114);
      headPivot.add(sock, eye);
    }
    jawPivot = new THREE.Group();
    jawPivot.position.set(0, 0.08, 0.02);
    const jM = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.075, 0.11), paleMat);
    jM.position.set(0, -0.025, 0.035);
    jawPivot.add(jM);
    headPivot.add(jawPivot);

    leftArm.position.set(-0.22, 0.6, 0);
    rightArm.position.set(0.22, 0.6, 0);
    leftArm.add(createTubeLimb([[0, 0, 0], [-0.08, -0.38, 0.12], [-0.03, -0.82, 0.25]], 0.036, skinMat));
    rightArm.add(createTubeLimb([[0, 0, 0], [0.08, -0.38, 0.12], [0.03, -0.82, 0.25]], 0.036, skinMat));
    const clawL = createClawHand(skinMat, 1.75);
    clawL.position.set(-0.03, -0.84, 0.25);
    const clawR = createClawHand(skinMat, 1.75);
    clawR.position.set(0.03, -0.84, 0.25);
    leftArm.add(clawL);
    rightArm.add(clawR);
    torsoPivot.add(leftArm, rightArm);

    leftLeg.position.set(-0.12, 0.88, 0);
    rightLeg.position.set(0.12, 0.88, 0);
    leftLeg.add(createTubeLimb([[0, 0, 0], [-0.03, -0.44, 0.1], [0, -0.88, -0.02]], 0.044, skinMat));
    rightLeg.add(createTubeLimb([[0, 0, 0], [0.03, -0.44, 0.1], [0, -0.88, -0.02]], 0.044, skinMat));
    root.add(leftLeg, rightLeg);
  } else {
    const isShroud = kind === 'qichqiruvchi_ayol' || kind === 'oyna_arvohi';
    const torso = createLatheTorso(
      isShroud
        ? [
            [0.34, -0.88],
            [0.24, -0.3],
            [0.16, 0.2],
            [0.21, 0.56],
            [0.1, 0.64],
            [0.0, 0.66],
          ]
        : [
            [0.01, -0.05],
            [0.18, 0.0],
            [0.16, 0.28],
            [0.23, 0.56],
            [0.11, 0.64],
            [0.0, 0.65],
          ],
      kind === 'qonli_shifokor' ? coatMat : skinMat,
    );
    torsoPivot.add(torso);

    const headShape = createLatheTorso(
      [
        [0.0, 0.02],
        [0.095, 0.08],
        [0.12, 0.2],
        [0.1, 0.3],
        [0.0, 0.33],
      ],
      kind === 'lift_mexanigi' ? rustBladeMat : paleMat,
    );
    headPivot.add(headShape);

    if (kind === 'yuzsiz_kuzatuvchi') {
      const slit = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.22, 0.05), voidMat);
      slit.position.set(0, 0.16, 0.105);
      headPivot.add(slit);
      extraParts.push(slit);
      // Teeth lining the vertical facial slit!
      for (let t = -3; t <= 3; t++) {
        const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.008, 0.028, 4), teethMat);
        tooth.rotation.z = t % 2 === 0 ? Math.PI / 2 : -Math.PI / 2;
        tooth.position.set(t % 2 === 0 ? -0.015 : 0.015, 0.16 + t * 0.025, 0.122);
        headPivot.add(tooth);
      }
    } else if (kind === 'lift_mexanigi') {
      const visorMat = makeEyeMat(0xff3b00, 3.6);
      const visor = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.025, 0.045), visorMat);
      visor.position.set(0, 0.18, 0.11);
      headPivot.add(visor);
    } else {
      const eyeHex =
        kind === 'qichqiruvchi_ayol' || kind === 'oyna_arvohi'
          ? 0xf8fafc
          : kind === 'eshik_qoli'
            ? 0xef4444
            : 0xfbbf24;
      const eyeMat = makeEyeMat(eyeHex, 4.0);
      for (const sx of [-0.042, 0.042]) {
        const socket = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 8), voidMat);
        socket.position.set(sx, 0.19, 0.095);
        const iris = new THREE.Mesh(new THREE.SphereGeometry(0.009, 8, 8), eyeMat);
        iris.position.set(sx, 0.19, 0.12);
        headPivot.add(socket, iris);
      }

      jawPivot = new THREE.Group();
      jawPivot.position.set(0, 0.08, 0.02);
      const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.085, 0.105), paleMat);
      jaw.position.set(0, -0.025, 0.03);
      const mouthVoid = new THREE.Mesh(new THREE.BoxGeometry(0.092, 0.11, 0.065), voidMat);
      mouthVoid.position.set(0, 0.025, 0.058);
      jawPivot.add(jaw, mouthVoid);
      for (let t = -2; t <= 2; t++) {
        const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.009, 0.035, 4), teethMat);
        tooth.position.set(t * 0.018, 0.01, 0.082);
        jawPivot.add(tooth);
      }
      headPivot.add(jawPivot);
    }

    if (kind === 'qiyshiq_bosh') {
      headPivot.rotation.z = 1.22;
      headPivot.rotation.x = 0.28;
    }

    if (kind === 'qichqiruvchi_ayol' || kind === 'oyna_arvohi') {
      for (let h = 0; h < 11; h++) {
        const ang = -Math.PI * 0.8 + (h / 10) * Math.PI * 1.6;
        const strand = createTubeLimb(
          [
            [Math.sin(ang) * 0.1, 0.28, Math.cos(ang) * 0.1],
            [Math.sin(ang) * 0.16, 0.05, Math.cos(ang) * 0.14],
            [Math.sin(ang) * 0.2, -0.38, Math.cos(ang) * 0.12],
          ],
          0.015,
          voidMat,
        );
        headPivot.add(strand);
      }
    }

    leftArm.position.set(-0.24, 0.54, 0);
    rightArm.position.set(0.24, 0.54, 0);
    leftArm.add(createTubeLimb([[0, 0, 0], [-0.04, -0.32, 0.06], [-0.02, -0.68, 0.14]], 0.042, skinMat));
    rightArm.add(createTubeLimb([[0, 0, 0], [0.04, -0.32, 0.06], [0.02, -0.68, 0.14]], 0.042, skinMat));

    if (kind === 'eshik_qoli') {
      const clawL = createClawHand(skinMat, 1.75);
      clawL.position.set(-0.02, -0.7, 0.14);
      const clawR = createClawHand(skinMat, 1.75);
      clawR.position.set(0.02, -0.7, 0.14);
      leftArm.add(clawL);
      rightArm.add(clawR);
    } else if (kind === 'qonli_shifokor') {
      const saw = createJaggedBlade(rustBladeMat);
      saw.rotation.y = Math.PI / 2;
      saw.rotation.z = -0.35;
      saw.position.set(0.02, -0.68, 0.18);
      rightArm.add(saw);
    } else if (kind === 'lift_mexanigi') {
      const wrench = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.72, 0.08), rustBladeMat);
      wrench.position.set(0.02, -0.82, 0.25);
      wrench.rotation.x = 0.6;
      rightArm.add(wrench);
    }
    torsoPivot.add(leftArm, rightArm);

    if (!isShroud) {
      leftLeg.position.set(-0.11, 0.94, 0);
      rightLeg.position.set(0.11, 0.94, 0);
      leftLeg.add(createTubeLimb([[0, 0, 0], [-0.02, -0.47, 0.04], [0, -0.94, 0]], 0.054, voidMat));
      rightLeg.add(createTubeLimb([[0, 0, 0], [0.02, -0.47, 0.04], [0, -0.94, 0]], 0.054, voidMat));
      root.add(leftLeg, rightLeg);
    }
  }

  const inst: EntityInstance = {
    kind,
    label: meta.name,
    isDangerous: meta.dangerous,
    root,
    headPivot,
    jawPivot,
    splitFaceLeft,
    splitFaceRight,
    torsoPivot,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    extraParts,
    eyes,
    hiddenClaws,
    aiState: 'idle',
    soundStyle: meta.sound,
    speed: 1.0,
    baseZ: -12,
    targetZ: -1.8,
    cabSlotX: Math.random() < 0.5 ? -0.46 : 0.46,
    cabSlotZ: -0.25,
    phaseTime: 0,
    morphed: false,
    boarded: false,
    stunTimer: 0,
    soundCooldown: 0,
    emotionState: 'none',
    emotionTimer: 0,
    jamPart: 'arm',
    severedPart: 'none',

    update(dt, elapsed, playerLookingAtMe, alarmActive) {
      inst.phaseTime += dt;
      inst.soundCooldown = Math.max(0, inst.soundCooldown - dt);

      if (inst.emotionTimer > 0) {
        inst.emotionTimer = Math.max(0, inst.emotionTimer - dt);
        if (inst.emotionTimer <= 0) inst.emotionState = 'none';
      }

      if (inst.stunTimer > 0) {
        inst.stunTimer = Math.max(0, inst.stunTimer - dt);
      }

      if (alarmActive && inst.isDangerous && inst.aiState !== 'inside_cab') {
        inst.stunTimer = 1.6;
        if (inst.kind === 'niqobli_egizak' && !inst.morphed) {
          inst.morphed = true;
          inst.aiState = 'morph_reveal';
        }
      }

      const t = elapsed;

      if (inst.stunTimer > 0) {
        inst.torsoPivot.rotation.x = -0.22 + Math.sin(t * 28) * 0.06;
        inst.headPivot.rotation.y = Math.sin(t * 36) * 0.25;
        inst.root.position.z = Math.max(inst.root.position.z - dt * 0.85, -24);
      } else if (inst.aiState === 'enter_cab') {
        // Normal human walks (or jogs if player beckoned "Tezroq kel!") into the elevator cab!
        const hurriedBoost = inst.emotionState === 'hurried' ? 1.75 : 1.0;
        const walkSpd = (inst.kind === 'bola_yolovchi' ? 1.55 : 1.38) * hurriedBoost;
        const dx = inst.cabSlotX - inst.root.position.x;
        const dz = inst.cabSlotZ - inst.root.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.08) {
          inst.root.position.x += (dx / dist) * walkSpd * dt;
          inst.root.position.z += (dz / dist) * walkSpd * dt;
          inst.root.rotation.y = THREE.MathUtils.lerp(
            inst.root.rotation.y,
            Math.atan2(dx, dz),
            Math.min(1, dt * 6),
          );
          const stride = (inst.kind === 'bola_yolovchi' ? 9.0 : 6.5) * hurriedBoost;
          inst.leftLeg.rotation.x = Math.sin(t * stride) * (0.35 * (hurriedBoost > 1 ? 1.35 : 1));
          inst.rightLeg.rotation.x = -Math.sin(t * stride) * (0.35 * (hurriedBoost > 1 ? 1.35 : 1));
          inst.leftArm.rotation.x = -Math.sin(t * stride) * 0.28;
          inst.rightArm.rotation.x = Math.sin(t * stride) * 0.28;
          inst.torsoPivot.rotation.x = hurriedBoost > 1 ? 0.14 : 0;
          inst.torsoPivot.rotation.y = 0;
          if (inst.emotionState === 'panicked') {
            // Glances nervously behind down the corridor when player warns them
            inst.headPivot.rotation.y = Math.sin(t * 9) * 0.85;
          } else {
            inst.headPivot.rotation.y = hurriedBoost > 1 ? Math.sin(t * 8) * 0.12 : 0;
          }
        } else {
          // Arrived inside elevator — turn toward the doors and wait calmly!
          inst.boarded = true;
          inst.emotionState = 'none';
          inst.emotionTimer = 0;
          inst.torsoPivot.rotation.x = 0;
          inst.aiState = 'ride_cab';
        }
      } else if (inst.aiState === 'decoy_approach') {
        // Decoy human walking up in front while a monster stalks right behind them!
        const hurriedBoost = inst.emotionState === 'hurried' ? 1.65 : 1.0;
        const panicked = inst.emotionState === 'panicked';
        const walkSpd = (inst.kind === 'bola_yolovchi' ? 1.35 : 1.15) * (panicked ? 0.35 : hurriedBoost);
        const goalZ = inst.emotionState === 'hurried' ? -1.72 : inst.targetZ;

        if (inst.root.position.z < goalZ && !panicked) {
          inst.root.position.z = Math.min(goalZ, inst.root.position.z + walkSpd * dt);
          const stride = (inst.kind === 'bola_yolovchi' ? 8.2 : 6.0) * hurriedBoost;
          inst.leftLeg.rotation.x = Math.sin(t * stride) * 0.34;
          inst.rightLeg.rotation.x = -Math.sin(t * stride) * 0.34;
          inst.leftArm.rotation.x = -Math.sin(t * stride) * 0.24;
          inst.rightArm.rotation.x = Math.sin(t * stride) * 0.24;
          inst.torsoPivot.rotation.x = hurriedBoost > 1 ? 0.12 : 0;
        } else if (panicked) {
          // Player warned them ("Mahluq!"): whips head back toward corridor & raises hands in terror!
          inst.leftLeg.rotation.x = THREE.MathUtils.lerp(inst.leftLeg.rotation.x, 0, Math.min(1, dt * 8));
          inst.rightLeg.rotation.x = THREE.MathUtils.lerp(inst.rightLeg.rotation.x, 0, Math.min(1, dt * 8));
          inst.headPivot.rotation.y = Math.PI * 0.72 + Math.sin(t * 22) * 0.14;
          inst.leftArm.rotation.x = -2.05 + Math.sin(t * 18) * 0.18;
          inst.rightArm.rotation.x = -2.05 - Math.sin(t * 18) * 0.18;
          inst.torsoPivot.rotation.z = Math.sin(t * 28) * 0.11;
        } else {
          // Stops nervously at doorway looking back/sideways
          inst.leftLeg.rotation.x = THREE.MathUtils.lerp(inst.leftLeg.rotation.x, 0, Math.min(1, dt * 6));
          inst.rightLeg.rotation.x = THREE.MathUtils.lerp(inst.rightLeg.rotation.x, 0, Math.min(1, dt * 6));
          inst.headPivot.rotation.y = Math.sin(t * 2.1) * 0.42;
        }
      } else if (inst.aiState === 'ride_cab') {
        // Shortest-angle turn toward the elevator doors (-Z => Math.PI)
        let diff = Math.PI - inst.root.rotation.y;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        inst.root.rotation.y += diff * Math.min(1, dt * 5);

        const seed = inst.cabSlotX * 3.7 + inst.cabSlotZ * 2.3;
        inst.leftLeg.rotation.x = THREE.MathUtils.lerp(inst.leftLeg.rotation.x, 0, Math.min(1, dt * 8));
        inst.rightLeg.rotation.x = THREE.MathUtils.lerp(inst.rightLeg.rotation.x, 0, Math.min(1, dt * 8));
        inst.leftArm.rotation.x = Math.sin(t * 1.3 + seed) * 0.03;
        inst.rightArm.rotation.x = -Math.sin(t * 1.3 + seed) * 0.03;
        inst.torsoPivot.rotation.y = THREE.MathUtils.lerp(inst.torsoPivot.rotation.y, 0, Math.min(1, dt * 6));
        inst.headPivot.rotation.y = Math.sin(t * 0.65 + seed) * 0.22;
        inst.torsoPivot.position.y = 0.95 + Math.sin(t * 1.7 + seed) * 0.008;
      } else if (inst.aiState === 'exit_cab') {
        inst.root.rotation.y = THREE.MathUtils.lerp(inst.root.rotation.y, Math.PI, Math.min(1, dt * 6));
        inst.root.position.z -= 1.65 * dt;
        inst.root.position.x = THREE.MathUtils.lerp(inst.root.position.x, 0, Math.min(1, dt * 3));
        inst.leftLeg.rotation.x = Math.sin(t * 7) * 0.36;
        inst.rightLeg.rotation.x = -Math.sin(t * 7) * 0.36;
        inst.leftArm.rotation.x = -Math.sin(t * 7) * 0.25;
        inst.rightArm.rotation.x = Math.sin(t * 7) * 0.25;
      } else if (inst.aiState === 'approach_disguised') {
        // Mimic walks at convincing human pace toward the elevator, then splits its face open near the doorway!
        const hurriedBoost = inst.emotionState === 'hurried' ? 1.55 : 1.0;
        const walkSpd = Math.min(1.9, 1.25 * inst.speed * hurriedBoost);
        inst.root.position.z = Math.min(-1.0, inst.root.position.z + walkSpd * dt);
        inst.root.position.x = THREE.MathUtils.lerp(inst.root.position.x, 0, Math.min(1, dt * 2));
        inst.leftLeg.rotation.x = Math.sin(t * 6.2 * hurriedBoost) * 0.34;
        inst.rightLeg.rotation.x = -Math.sin(t * 6.2 * hurriedBoost) * 0.34;
        inst.leftArm.rotation.x = -Math.sin(t * 6.2 * hurriedBoost) * 0.22;
        inst.rightArm.rotation.x = Math.sin(t * 6.2 * hurriedBoost) * 0.22;
        // Uncanny tell: sudden 35-degree head snap twitch + face splitting open right at threshold!
        const pulse = Math.sin(t * 4.5);
        const snapAmp = inst.emotionState !== 'none' ? 0.85 : 0.58;
        inst.headPivot.rotation.z =
          pulse > (inst.emotionState !== 'none' ? 0.65 : 0.92)
            ? snapAmp * Math.sin(t * 42)
            : Math.sin(t * 1.1) * 0.04;
        if (inst.root.position.z >= -2.18) {
          inst.aiState = 'morph_reveal';
        }
      } else if (inst.aiState === 'pace') {
        inst.root.position.x = Math.sin(t * 0.45) * 0.45;
        inst.torsoPivot.rotation.y = Math.cos(t * 0.45) * 0.25;
        inst.leftLeg.rotation.x = Math.sin(t * 2.2) * 0.16;
        inst.rightLeg.rotation.x = -Math.sin(t * 2.2) * 0.16;
        inst.leftArm.rotation.x = -Math.sin(t * 2.2) * 0.12;
        inst.rightArm.rotation.x = Math.sin(t * 2.2) * 0.12;
        inst.headPivot.rotation.y = Math.sin(t * 0.9) * 0.18;
      } else if (inst.aiState === 'stalk' || inst.aiState === 'crawl') {
        const moveSpd = inst.aiState === 'crawl' ? inst.speed * 1.45 : inst.speed;
        if (inst.root.position.z < inst.targetZ) {
          inst.root.position.z = Math.min(inst.targetZ, inst.root.position.z + moveSpd * dt);
        }
        const strideFreq = inst.aiState === 'crawl' ? 11 : 4.6 * moveSpd;
        inst.leftLeg.rotation.x = Math.sin(t * strideFreq) * 0.48;
        inst.rightLeg.rotation.x = -Math.sin(t * strideFreq) * 0.48;
        inst.leftArm.rotation.x = -Math.sin(t * strideFreq) * 0.45 - (inst.kind === 'soya_odam' ? 0.25 : 0);
        inst.rightArm.rotation.x = Math.sin(t * strideFreq) * 0.45 - (inst.kind === 'qonli_shifokor' ? 0.4 : 0);
        inst.torsoPivot.rotation.z = Math.sin(t * strideFreq) * 0.08;
      } else if (inst.aiState === 'freeze_stare') {
        if (!playerLookingAtMe) {
          inst.root.position.z = Math.min(inst.targetZ, inst.root.position.z + inst.speed * 1.9 * dt);
        }
        inst.headPivot.rotation.z = 1.15 + Math.sin(t * 22) * 0.15;
        inst.torsoPivot.rotation.z = Math.sin(t * 24) * 0.05;
      } else if (inst.aiState === 'sprint') {
        const rushSpd = inst.speed * 4.8;
        inst.root.position.z = Math.min(-1.45, inst.root.position.z + rushSpd * dt);
        inst.leftLeg.rotation.x = Math.sin(t * 16) * 0.78;
        inst.rightLeg.rotation.x = -Math.sin(t * 16) * 0.78;
        inst.leftArm.rotation.x = -Math.sin(t * 16) * 0.75 - 0.75;
        inst.rightArm.rotation.x = Math.sin(t * 16) * 0.75 - 0.75;
        inst.torsoPivot.rotation.x = 0.28;
        if (inst.jawPivot) inst.jawPivot.rotation.x = 0.55 + Math.sin(t * 28) * 0.15;
      } else if (inst.aiState === 'door_jam') {
        inst.root.position.x = THREE.MathUtils.lerp(inst.root.position.x, 0, Math.min(1, dt * 8));
        if (inst.jamPart === 'head') {
          // Monster jams its neck & head directly between the steel elevator doors!
          inst.root.position.z = -1.22;
          inst.torsoPivot.rotation.x = 0.56 + Math.sin(t * 16) * 0.06;
          inst.headPivot.rotation.x = -0.34;
          inst.headPivot.rotation.y = Math.sin(t * 22) * 0.24;
          inst.leftArm.rotation.x = -1.1;
          inst.rightArm.rotation.x = -1.1;
          if (inst.jawPivot) inst.jawPivot.rotation.x = 0.72 + Math.sin(t * 28) * 0.2;
        } else {
          // Monster shoves its clawed right arm/hand right through the doorway slit!
          inst.root.position.z = -1.32;
          inst.torsoPivot.rotation.x = 0.16;
          inst.torsoPivot.rotation.y = -0.25;
          inst.rightArm.rotation.x = -1.58 + Math.sin(t * 18) * 0.14;
          inst.rightArm.rotation.z = -0.22;
          inst.leftArm.rotation.x = -0.75 + Math.sin(t * 14) * 0.1;
          inst.headPivot.rotation.y = Math.sin(t * 19) * 0.2;
          if (inst.jawPivot) inst.jawPivot.rotation.x = 0.65;
        }
      } else if (inst.aiState === 'morph_reveal') {
        inst.morphed = true;
        for (const c of inst.hiddenClaws) c.visible = true;
        if (inst.splitFaceLeft && inst.splitFaceRight) {
          inst.splitFaceLeft.rotation.y = THREE.MathUtils.lerp(inst.splitFaceLeft.rotation.y, -1.25, Math.min(1, dt * 12));
          inst.splitFaceRight.rotation.y = THREE.MathUtils.lerp(inst.splitFaceRight.rotation.y, 1.25, Math.min(1, dt * 12));
        }
        if (inst.jawPivot) {
          inst.jawPivot.position.y = THREE.MathUtils.lerp(inst.jawPivot.position.y, -0.14, Math.min(1, dt * 14));
          inst.jawPivot.rotation.x = 0.75 + Math.sin(t * 32) * 0.1;
        }
        for (const e of inst.eyes) {
          e.color.setHex(0xff0000);
          e.emissive.setHex(0xff0000);
          e.emissiveIntensity = 4.8;
        }
        inst.headPivot.rotation.z = Math.sin(t * 28) * 0.32;
        inst.leftArm.rotation.x = -1.1 + Math.sin(t * 16) * 0.3;
        inst.rightArm.rotation.x = -1.1 - Math.sin(t * 16) * 0.3;
        inst.root.position.z = Math.min(-1.42, inst.root.position.z + 3.8 * dt);
      } else if (inst.aiState === 'side_ambush') {
        // Bursts out from side apartment room or smashed corridor wall & sprints straight into center corridor!
        inst.root.position.x = THREE.MathUtils.lerp(inst.root.position.x, 0, Math.min(1, dt * 4.5));
        const rushSpd = inst.speed * 3.8;
        inst.root.position.z = Math.min(inst.targetZ, inst.root.position.z + rushSpd * dt);
        inst.leftLeg.rotation.x = Math.sin(t * 15) * 0.72;
        inst.rightLeg.rotation.x = -Math.sin(t * 15) * 0.72;
        inst.leftArm.rotation.x = -1.2 + Math.sin(t * 15) * 0.4;
        inst.rightArm.rotation.x = -1.2 - Math.sin(t * 15) * 0.4;
        inst.torsoPivot.rotation.x = 0.28;
        if (inst.jawPivot) inst.jawPivot.rotation.x = 0.68 + Math.sin(t * 24) * 0.16;
      } else if (inst.aiState === 'chainsaw_saw') {
        // Pressing roaring chainsaw straight through the steel elevator doors!
        inst.root.position.x = THREE.MathUtils.lerp(inst.root.position.x, 0, Math.min(1, dt * 8));
        inst.root.position.z = THREE.MathUtils.lerp(inst.root.position.z, -1.52, Math.min(1, dt * 8));
        inst.torsoPivot.rotation.x = 0.22 + Math.sin(t * 42) * 0.04;
        inst.rightArm.rotation.x = -1.35 + Math.sin(t * 52) * 0.06;
        inst.leftArm.rotation.x = -1.1 + Math.cos(t * 46) * 0.06;
        inst.headPivot.rotation.z = Math.sin(t * 24) * 0.14;
      } else if (inst.aiState === 'blink_lunge') {
        // Suyak Yirtqich: still twitching stance, then sudden blink-warps forward every ~1.25s!
        const cycle = inst.phaseTime % 1.25;
        if (cycle > 1.08 && inst.root.position.z < inst.targetZ) {
          inst.root.position.z = Math.min(inst.targetZ, inst.root.position.z + inst.speed * 11.5 * dt);
          inst.torsoPivot.rotation.x = 0.35;
          inst.leftArm.rotation.x = -1.35;
          inst.rightArm.rotation.x = -1.35;
        } else {
          inst.torsoPivot.rotation.x = 0.08 + Math.sin(t * 18) * 0.04;
          inst.headPivot.rotation.z = Math.sin(t * 22) > 0.7 ? 0.55 : -0.15;
          inst.leftArm.rotation.x = -0.35 + Math.sin(t * 3) * 0.1;
          inst.rightArm.rotation.x = -0.35 - Math.sin(t * 3) * 0.1;
        }
        if (inst.jawPivot) inst.jawPivot.rotation.x = 0.25 + Math.abs(Math.sin(t * 9)) * 0.45;
      } else if (inst.aiState === 'ceiling_stalk') {
        // Shift Parazit: crawls inverted along ceiling rails toward the lift
        const crawlSpd = inst.speed * 1.48;
        if (inst.root.position.z < inst.targetZ) {
          inst.root.position.z = Math.min(inst.targetZ, inst.root.position.z + crawlSpd * dt);
        }
        inst.torsoPivot.position.y = 2.38 + Math.sin(t * 14) * 0.04;
        inst.torsoPivot.rotation.z = Math.sin(t * 9) * 0.12;
        inst.headPivot.rotation.y = Math.sin(t * 6) * 0.35;
        if (inst.jawPivot) inst.jawPivot.rotation.x = 0.4 + Math.sin(t * 20) * 0.22;
        for (let i = 0; i < inst.extraParts.length; i++) {
          const phase = t * 14 + i * 1.25;
          inst.extraParts[i].rotation.y = Math.sin(phase) * 0.42;
          inst.extraParts[i].rotation.z = Math.cos(phase) * 0.18;
        }
      } else if (inst.aiState === 'stagger_charge') {
        // Qonli Qo‘shtirnoq: limps heavily dragging cleaver, then surges with roaring burst!
        const surge = (inst.phaseTime % 2.1) > 1.3;
        const moveSpd = surge ? inst.speed * 2.9 : inst.speed * 0.58;
        if (inst.root.position.z < inst.targetZ) {
          inst.root.position.z = Math.min(inst.targetZ, inst.root.position.z + moveSpd * dt);
        }
        const freq = surge ? 13 : 4.2;
        inst.leftLeg.rotation.x = Math.sin(t * freq) * 0.52;
        inst.rightLeg.rotation.x = -Math.sin(t * freq) * 0.42;
        inst.torsoPivot.rotation.z = surge ? Math.sin(t * 13) * 0.12 : 0.2 + Math.sin(t * 4.2) * 0.1;
        inst.leftArm.rotation.x = surge ? -1.15 + Math.sin(t * 14) * 0.35 : -0.3;
        inst.rightArm.rotation.x = surge ? -1.55 + Math.sin(t * 10) * 0.45 : -0.15 + Math.sin(t * 4.2) * 0.2;
        if (inst.jawPivot) inst.jawPivot.rotation.x = surge ? 0.72 : 0.2 + Math.sin(t * 8) * 0.12;
        if (inst.extraParts[0]) {
          inst.extraParts[0].rotation.x = Math.sin(t * 11) * 0.24;
        }
      }

      if (inst.kind === 'tebranuvchi_shakl') {
        inst.torsoPivot.position.x = Math.sin(t * 48) * 0.045;
        inst.headPivot.rotation.y = Math.cos(t * 54) * 0.25;
      } else if (inst.kind === 'qichqiruvchi_ayol' || inst.kind === 'oyna_arvohi') {
        inst.torsoPivot.position.y = 1.05 + Math.sin(t * 2.8) * 0.12;
        if (inst.jawPivot) inst.jawPivot.rotation.x = 0.6 + Math.sin(t * 14) * 0.16;
      } else if (inst.kind === 'kop_kozli') {
        inst.torsoPivot.position.y = 1.25 + Math.sin(t * 2.1) * 0.15;
        inst.torsoPivot.rotation.y = Math.sin(t * 0.9) * 0.35;
        for (let i = 0; i < inst.extraParts.length; i++) {
          inst.extraParts[i].rotation.z = Math.sin(t * 3 + i) * 0.22;
        }
      } else if (inst.kind === 'qora_soya_tuman') {
        for (let i = 0; i < inst.extraParts.length; i++) {
          inst.extraParts[i].rotation.y = t * (0.8 + i * 0.2);
        }
      } else if (inst.kind === 'qonli_qoshtirnoq' && inst.extraParts[0]) {
        inst.extraParts[0].rotation.y = Math.sin(t * 3.8) * 0.28;
      } else if (inst.kind === 'motopila_qotil' && inst.extraParts[0]) {
        inst.extraParts[0].position.x = -0.04 + Math.sin(t * 56) * 0.008;
        inst.extraParts[0].position.y = -0.62 + Math.cos(t * 48) * 0.008;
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

  return inst;
}
