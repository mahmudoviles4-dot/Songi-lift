import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import {
  createContactShadowTexture,
  createCorridorWallTextures,
  createElevatorFloorTextures,
  createFloorDisplayTexture,
  createPlaqueTexture,
  createRustedMetalTextures,
  createWetFloorTextures,
  PBRTextureSet,
} from './textures';
import { AnomalyKind } from './types';

export type PanelButtonId = 'open' | 'close' | 'next' | 'alarm';

export interface PanelButtonHandle {
  id: PanelButtonId;
  label: string;
  mesh: THREE.Mesh;
  hitBox: THREE.Mesh;
  glowMat: THREE.MeshStandardMaterial;
  restX: number;
}

export interface CorridorLightNode {
  bulbMat: THREE.MeshStandardMaterial;
  light: THREE.PointLight | null;
  coneMesh: THREE.Mesh;
  fixtureGroup: THREE.Group;
  baseIntensity: number;
  flickerSeed: number;
  extinguished: boolean;
}

export interface EnvironmentRig {
  cabGroup: THREE.Group;
  corridorGroup: THREE.Group;
  leftDoor: THREE.Group;
  rightDoor: THREE.Group;
  cabLight: THREE.PointLight;
  cabTubeMat: THREE.MeshStandardMaterial;
  emergencyLight: THREE.PointLight;
  emergencyBeaconMat: THREE.MeshStandardMaterial;
  fanBlades: THREE.Group;
  floorDisplay: ReturnType<typeof createFloorDisplayTexture>;
  panelButtons: PanelButtonHandle[];
  hitBoxes: THREE.Mesh[];
  corridorLights: CorridorLightNode[];
  ajarDoors: THREE.Group[];
  bloodPuddles: THREE.Mesh[];
  anomalyPropsGroup: THREE.Group;
  sparkPoints: THREE.Points;
  dustPoints: THREE.Points;
  updateDoors: (openRatio: number, jamJitter: number) => void;
  updateCeilingLights: (time: number, cabFlicker: number, alarmActive: boolean, blackout: boolean) => void;
  applyTheme: (theme: 'rust' | 'morgue' | 'asylum' | 'abyss', anomaly: AnomalyKind, floor: number) => void;
  triggerSparks: () => void;
  triggerWallSmash: (side: -1 | 1) => { x: number; z: number };
  burstApartmentDoor: (doorIndex: number) => { x: number; z: number; side: -1 | 1 };
  setChainsawBreach: (active: boolean, progress: number) => void;
  updateParticles: (dt: number, time: number) => void;
  dispose: () => void;
}

function createButtonLabelTexture(title: string, accent: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 96;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#141618';
  ctx.fillRect(0, 0, 256, 96);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 248, 88);
  ctx.fillStyle = '#f4f4f5';
  ctx.font = '700 28px "IBM Plex Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 128, 48);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function createExitSignTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 96;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#041b11';
  ctx.fillRect(0, 0, 256, 96);
  ctx.strokeStyle = '#10b981';
  ctx.lineWidth = 6;
  ctx.strokeRect(5, 5, 246, 86);
  ctx.fillStyle = '#6ee7b7';
  ctx.font = '800 36px "IBM Plex Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('CHIQISH', 128, 49);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function createVolumetricConeMaterial(colorHex: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uOpacity: { value: 0.14 },
    },
    vertexShader: `
      varying vec2 vUv;
      varying float vDist;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vDist = -mvPos.z;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec2 vUv;
      void main() {
        float fadeY = smoothstep(0.0, 0.85, vUv.y);
        float edge = pow(fadeY, 1.7) * (1.0 - smoothstep(0.75, 1.0, vUv.y) * 0.25);
        gl_FragColor = vec4(uColor, uOpacity * edge);
      }
    `,
  });
}

export function buildHorrorEnvironment(
  scene: THREE.Scene,
  isSoftwareGl: boolean,
  anisotropy: number,
): EnvironmentRig {
  const texSize = isSoftwareGl ? 512 : 1024;
  const disposables: { dispose: () => void }[] = [];

  const metalTex: PBRTextureSet = createRustedMetalTextures(texSize, 2, 2, anisotropy);
  const doorTex: PBRTextureSet = createRustedMetalTextures(texSize, 1, 2, anisotropy);
  const cabFloorTex: PBRTextureSet = createElevatorFloorTextures(texSize, anisotropy);
  const wetFloorTex: PBRTextureSet = createWetFloorTextures(texSize, 2, 12, anisotropy);
  const wallTex: PBRTextureSet = createCorridorWallTextures(texSize, 8, 1, anisotropy);
  const plaqueTex = createPlaqueTexture(anisotropy);
  const contactTex = createContactShadowTexture();
  disposables.push(metalTex, doorTex, cabFloorTex, wetFloorTex, wallTex, plaqueTex, contactTex);

  const rustedSteelMat = new THREE.MeshStandardMaterial({
    map: metalTex.map,
    normalMap: metalTex.normalMap,
    normalScale: new THREE.Vector2(1.1, 1.1),
    roughnessMap: metalTex.roughnessMap,
    roughness: 0.82,
    metalness: 0.78,
  });

  const darkTrimMat = new THREE.MeshStandardMaterial({
    color: 0x1a1c1e,
    roughness: 0.45,
    metalness: 0.85,
  });

  const brassMat = new THREE.MeshStandardMaterial({
    color: 0x6e5932,
    roughness: 0.42,
    metalness: 0.88,
  });

  const cabFloorMat = new THREE.MeshStandardMaterial({
    map: cabFloorTex.map,
    normalMap: cabFloorTex.normalMap,
    roughnessMap: cabFloorTex.roughnessMap,
    roughness: 0.75,
    metalness: 0.45,
  });

  const wetFloorMat = new THREE.MeshStandardMaterial({
    map: wetFloorTex.map,
    normalMap: wetFloorTex.normalMap,
    normalScale: new THREE.Vector2(1.4, 1.4),
    roughnessMap: wetFloorTex.roughnessMap,
    roughness: 0.42,
    metalness: 0.28,
    envMapIntensity: 2.1,
  });

  const corridorWallMat = new THREE.MeshStandardMaterial({
    map: wallTex.map,
    normalMap: wallTex.normalMap,
    normalScale: new THREE.Vector2(1.15, 1.15),
    roughnessMap: wallTex.roughnessMap,
    roughness: 0.92,
    metalness: 0.05,
  });

  const doorMetalMat = new THREE.MeshStandardMaterial({
    map: doorTex.map,
    normalMap: doorTex.normalMap,
    roughnessMap: doorTex.roughnessMap,
    roughness: 0.55,
    metalness: 0.85,
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xc8ded9,
    roughness: 0.08,
    metalness: 0.05,
    transmission: isSoftwareGl ? 0 : 0.88,
    transparent: true,
    opacity: isSoftwareGl ? 0.22 : 1.0,
    ior: 1.5,
    thickness: 0.08,
    depthWrite: false,
  });

  disposables.push(
    rustedSteelMat,
    darkTrimMat,
    brassMat,
    cabFloorMat,
    wetFloorMat,
    corridorWallMat,
    doorMetalMat,
    glassMat,
  );

  // ============================================================
  // 1. ELEVATOR CAB
  // ============================================================
  const cabGroup = new THREE.Group();
  scene.add(cabGroup);

  const cabW = 2.5;
  const cabD = 2.5;
  const cabH = 2.75;

  // Floor
  const cabFloor = new THREE.Mesh(new THREE.BoxGeometry(cabW, 0.1, cabD), cabFloorMat);
  cabFloor.position.set(0, -0.05, 0);
  cabFloor.receiveShadow = true;
  cabGroup.add(cabFloor);

  // Threshold steel sill
  const sill = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.04, 0.22), brassMat);
  sill.position.set(0, 0.005, -1.24);
  cabGroup.add(sill);

  // Ceiling
  const cabCeiling = new THREE.Mesh(new THREE.BoxGeometry(cabW, 0.1, cabD), rustedSteelMat);
  cabCeiling.position.set(0, cabH + 0.05, 0);
  cabGroup.add(cabCeiling);

  // Side walls (Left & Right)
  const sideGeo = new THREE.BoxGeometry(0.1, cabH, cabD);
  const leftWall = new THREE.Mesh(sideGeo, rustedSteelMat);
  leftWall.position.set(-cabW / 2 - 0.05, cabH / 2, 0);
  leftWall.receiveShadow = true;
  cabGroup.add(leftWall);

  const rightWall = new THREE.Mesh(sideGeo, rustedSteelMat);
  rightWall.position.set(cabW / 2 + 0.05, cabH / 2, 0);
  rightWall.receiveShadow = true;
  cabGroup.add(rightWall);

  // Back wall
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(cabW, cabH, 0.1), rustedSteelMat);
  backWall.position.set(0, cabH / 2, cabD / 2 + 0.05);
  backWall.receiveShadow = true;
  cabGroup.add(backWall);

  // Front framing around doorway (doorway width 1.44, height 2.24, at z = -1.25)
  const jambL = new THREE.Mesh(new THREE.BoxGeometry(0.56, cabH, 0.14), rustedSteelMat);
  jambL.position.set(-0.98, cabH / 2, -1.25);
  cabGroup.add(jambL);

  const jambR = new THREE.Mesh(new THREE.BoxGeometry(0.56, cabH, 0.14), rustedSteelMat);
  jambR.position.set(0.98, cabH / 2, -1.25);
  cabGroup.add(jambR);

  const header = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.52, 0.16), darkTrimMat);
  header.position.set(0, 2.49, -1.25);
  cabGroup.add(header);

  // Handrails (TubeGeometry) flanking Left & Back corners without crossing the full-length mirror
  const leftRailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-1.14, 0.96, -0.9),
    new THREE.Vector3(-1.14, 0.96, 1.05),
    new THREE.Vector3(-1.05, 0.96, 1.14),
    new THREE.Vector3(-0.74, 0.96, 1.14),
  ]);
  const leftRailMesh = new THREE.Mesh(
    new THREE.TubeGeometry(leftRailCurve, 24, 0.025, 10, false),
    brassMat,
  );
  leftRailMesh.castShadow = true;
  cabGroup.add(leftRailMesh);

  const rightRailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.74, 0.96, 1.14),
    new THREE.Vector3(1.05, 0.96, 1.14),
    new THREE.Vector3(1.14, 0.96, 1.05),
    new THREE.Vector3(1.14, 0.96, 0.28),
  ]);
  const rightRailMesh = new THREE.Mesh(
    new THREE.TubeGeometry(rightRailCurve, 18, 0.025, 10, false),
    brassMat,
  );
  rightRailMesh.castShadow = true;
  cabGroup.add(rightRailMesh);
  disposables.push(leftRailMesh.geometry, rightRailMesh.geometry);

  // Industrial Plaque on Left Wall
  const plaqueMat = new THREE.MeshStandardMaterial({
    map: plaqueTex,
    roughness: 0.45,
    metalness: 0.65,
  });
  const plaque = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.34, 0.64), plaqueMat);
  plaque.position.set(-1.23, 1.55, 0.1);
  cabGroup.add(plaque);
  disposables.push(plaqueMat);

  // Full-Length Mirror on Back Wall (shows complete player body from head to boots)
  const mirrorFrame = new THREE.Mesh(new THREE.BoxGeometry(1.38, 1.98, 0.05), darkTrimMat);
  mirrorFrame.position.set(0, 1.15, 1.22);
  cabGroup.add(mirrorFrame);

  const mirrorGeo = new THREE.PlaneGeometry(1.26, 1.88);
  const reflector = new Reflector(mirrorGeo, {
    clipBias: 0.003,
    textureWidth: isSoftwareGl ? 256 : 512,
    textureHeight: isSoftwareGl ? 256 : 768,
    multisample: isSoftwareGl ? 0 : 2,
    color: 0x8c9b97,
  });
  reflector.position.set(0, 1.15, 1.193);
  reflector.rotation.y = Math.PI;
  const baseMirrorRender = reflector.onBeforeRender;
  reflector.onBeforeRender = function (renderer, sc, cam, geometry, material, group) {
    const reflectionCam = reflector.getReflectionCamera(cam);
    reflectionCam.layers.enable(0);
    reflectionCam.layers.enable(2); // Render full-body player avatar
    reflectionCam.layers.disable(3); // Hide camera-attached first-person arms in mirror
    baseMirrorRender.call(this, renderer, sc, cam, geometry, material, group);
  };
  cabGroup.add(reflector);
  disposables.push(mirrorGeo, reflector);

  // Ceiling Fluorescent Fixture & Cage
  const cabTubeMat = new THREE.MeshStandardMaterial({
    color: 0xd9f2dc,
    emissive: 0xc5e8ca,
    emissiveIntensity: 2.2,
    roughness: 0.2,
  });
  disposables.push(cabTubeMat);

  const fixtureFrame = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.08, 0.34), darkTrimMat);
  fixtureFrame.position.set(0, cabH - 0.04, 0);
  cabGroup.add(fixtureFrame);

  const tubeMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.96, 12), cabTubeMat);
  tubeMesh.rotation.z = Math.PI / 2;
  tubeMesh.position.set(0, cabH - 0.09, 0);
  cabGroup.add(tubeMesh);

  const cabLight = new THREE.PointLight(0xd2ebd6, 3.2, 8.5, 1.6);
  cabLight.position.set(0, cabH - 0.25, 0);
  if (!isSoftwareGl) {
    cabLight.castShadow = true;
    cabLight.shadow.mapSize.set(512, 512);
    cabLight.shadow.bias = -0.002;
  }
  cabGroup.add(cabLight);

  // Emergency Red Strobe Beacon
  const emergencyBeaconMat = new THREE.MeshStandardMaterial({
    color: 0x550000,
    emissive: 0xff1111,
    emissiveIntensity: 0.05,
    roughness: 0.2,
  });
  disposables.push(emergencyBeaconMat);
  const beaconMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.1, 12), emergencyBeaconMat);
  beaconMesh.position.set(0.82, cabH - 0.06, -0.78);
  cabGroup.add(beaconMesh);

  const emergencyLight = new THREE.PointLight(0xff1a1a, 0, 7, 1.8);
  emergencyLight.position.set(0.82, cabH - 0.18, -0.78);
  cabGroup.add(emergencyLight);

  // Ceiling Exhaust Fan
  const fanHousing = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.06, 16), darkTrimMat);
  fanHousing.position.set(-0.65, cabH - 0.03, 0.65);
  cabGroup.add(fanHousing);

  const fanBlades = new THREE.Group();
  fanBlades.position.set(-0.65, cabH - 0.065, 0.65);
  for (let i = 0; i < 4; i++) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.008, 0.055), rustedSteelMat);
    blade.rotation.y = (i * Math.PI) / 2;
    blade.rotation.x = 0.35;
    blade.position.set(Math.cos((i * Math.PI) / 2) * 0.09, 0, Math.sin((i * Math.PI) / 2) * 0.09);
    fanBlades.add(blade);
  }
  cabGroup.add(fanBlades);

  // Floor LED Display above Front-Right Control Panel (facing player +Z)
  const floorDisplay = createFloorDisplayTexture();
  const displayMat = new THREE.MeshBasicMaterial({ map: floorDisplay.texture });
  disposables.push(floorDisplay.texture, displayMat);

  // Overhead Door Track & Header Detail
  const headerDisplayBezel = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.09, 0.12), darkTrimMat);
  headerDisplayBezel.position.set(0, 2.26, -1.16);
  cabGroup.add(headerDisplayBezel);

  // Exposed conduit pipe on right & left jamb corners + structural corner pillars
  for (const cx of [-1.2, 1.2]) {
    const conduit = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, cabH, 8), darkTrimMat);
    conduit.position.set(cx, cabH / 2, -1.16);
    cabGroup.add(conduit);
  }
  for (const [cx, cz] of [[-1.22, -1.22], [1.22, -1.22], [-1.22, 1.22], [1.22, 1.22]]) {
    const cornerStrip = new THREE.Mesh(new THREE.BoxGeometry(0.06, cabH, 0.06), darkTrimMat);
    cornerStrip.position.set(cx, cabH / 2, cz);
    cabGroup.add(cornerStrip);
  }
  // Cab lower kickplate trim
  for (const [px, pz, w, d] of [
    [-1.23, 0, 0.03, cabD],
    [1.23, 0, 0.03, cabD],
    [0, 1.23, cabW, 0.03],
  ]) {
    const kick = new THREE.Mesh(new THREE.BoxGeometry(w, 0.16, d), darkTrimMat);
    kick.position.set(px, 0.08, pz);
    cabGroup.add(kick);
  }

  // Sliding Elevator Doors with tall vertical observation windows
  const buildDoor = (side: -1 | 1) => {
    const g = new THREE.Group();
    const slabW = 0.73;
    const winX = side * -0.14;
    const winW = 0.21;
    const winH = 1.24;
    const winY = 1.38;

    // Build door slab around cutout so window is genuinely see-through
    const bottomH = winY - winH / 2; // 0.76
    const topY = winY + winH / 2; // 2.00
    const topH = 2.22 - topY; // 0.22

    const botMesh = new THREE.Mesh(new THREE.BoxGeometry(slabW, bottomH, 0.055), doorMetalMat);
    botMesh.position.set(0, bottomH / 2, 0);
    botMesh.castShadow = true;
    botMesh.receiveShadow = true;
    g.add(botMesh);

    const topMesh = new THREE.Mesh(new THREE.BoxGeometry(slabW, topH, 0.055), doorMetalMat);
    topMesh.position.set(0, topY + topH / 2, 0);
    topMesh.castShadow = true;
    g.add(topMesh);

    // Left & right pillars flanking the tall window slit
    const innerEdge = side === -1 ? slabW / 2 : -slabW / 2;
    const outerEdge = -innerEdge;
    const winLeft = winX - winW / 2;
    const winRight = winX + winW / 2;

    const leftStripW = Math.abs(winLeft - (side === -1 ? outerEdge : innerEdge));
    const leftStripCenter = (winLeft + (side === -1 ? outerEdge : innerEdge)) / 2;
    if (leftStripW > 0.01) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(leftStripW, winH, 0.055), doorMetalMat);
      m.position.set(leftStripCenter, winY, 0);
      m.castShadow = true;
      g.add(m);
    }

    const rightStripW = Math.abs((side === -1 ? innerEdge : outerEdge) - winRight);
    const rightStripCenter = (winRight + (side === -1 ? innerEdge : outerEdge)) / 2;
    if (rightStripW > 0.01) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(rightStripW, winH, 0.055), doorMetalMat);
      m.position.set(rightStripCenter, winY, 0);
      m.castShadow = true;
      g.add(m);
    }

    // Rubber bumper edge
    const rubber = new THREE.Mesh(
      new THREE.BoxGeometry(0.032, 2.22, 0.068),
      new THREE.MeshStandardMaterial({ color: 0x0b0b0c, roughness: 0.92 }),
    );
    rubber.position.set(side === -1 ? 0.36 : -0.36, 1.11, 0);
    g.add(rubber);

    // Window frame & tall glass pane
    const winFrameTop = new THREE.Mesh(new THREE.BoxGeometry(winW + 0.03, 0.025, 0.068), darkTrimMat);
    winFrameTop.position.set(winX, winY + winH / 2, 0);
    const winFrameBot = new THREE.Mesh(new THREE.BoxGeometry(winW + 0.03, 0.025, 0.068), darkTrimMat);
    winFrameBot.position.set(winX, winY - winH / 2, 0);
    const winGlass = new THREE.Mesh(new THREE.BoxGeometry(winW, winH, 0.014), glassMat);
    winGlass.position.set(winX, winY, 0);
    g.add(winFrameTop, winFrameBot, winGlass);

    g.position.set(side * 0.365, 0, -1.17);
    cabGroup.add(g);
    return g;
  };
  const leftDoor = buildDoor(-1);
  const rightDoor = buildDoor(1);

  // ============================================================
  // 2. INTERACTIVE 3D ELEVATOR CONTROL PANEL (Front-Right Jamb facing +Z)
  // ============================================================
  const panelGroup = new THREE.Group();
  panelGroup.position.set(0.97, 1.42, -1.17);
  cabGroup.add(panelGroup);

  // Brushed dark steel housing plate
  const panelPlate = new THREE.Mesh(new THREE.BoxGeometry(0.36, 1.06, 0.045), darkTrimMat);
  panelGroup.add(panelPlate);

  // Digital 7-segment LED Display at top of panel
  const displayBezel = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.055), brassMat);
  displayBezel.position.set(0, 0.38, 0.005);
  panelGroup.add(displayBezel);

  const displayScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.12), displayMat);
  displayScreen.position.set(0, 0.38, 0.036);
  panelGroup.add(displayScreen);

  const buttonSpecs: { id: PanelButtonId; title: string; label: string; y: number; color: number; accent: string }[] = [
    { id: 'next', title: 'KEYINGI ▲', label: 'KEYINGI QAVAT (Xavfsiz)', y: 0.17, color: 0x22c55e, accent: '#22c55e' },
    { id: 'close', title: 'YOPISH', label: 'ESHIKNI YOPISH (Xavf!)', y: 0.01, color: 0xef4444, accent: '#ef4444' },
    { id: 'open', title: 'OCHISH', label: 'ESHIKNI OCHISH', y: -0.15, color: 0xf59e0b, accent: '#f59e0b' },
    { id: 'alarm', title: 'SIGNAL 🔔', label: 'FAVQULODDA SIGNAL', y: -0.31, color: 0xdc2626, accent: '#dc2626' },
  ];

  const panelButtons: PanelButtonHandle[] = [];
  const hitBoxes: THREE.Mesh[] = [];

  for (const spec of buttonSpecs) {
    const labelTex = createButtonLabelTexture(spec.title, spec.accent);
    const labelMat = new THREE.MeshBasicMaterial({ map: labelTex });
    disposables.push(labelTex, labelMat);

    const labelPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 0.068), labelMat);
    labelPlate.position.set(-0.045, spec.y, 0.026);
    panelGroup.add(labelPlate);

    const glowMat = new THREE.MeshStandardMaterial({
      color: spec.color,
      emissive: spec.color,
      emissiveIntensity: 1.8,
      roughness: 0.25,
      metalness: 0.45,
    });
    disposables.push(glowMat);

    // Metallic bezel ring + glowing round elevator button
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.016, 16), brassMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(0.095, spec.y, 0.022);
    panelGroup.add(ring);

    const btnMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.027, 0.029, 0.028, 16), glowMat);
    btnMesh.rotation.x = Math.PI / 2;
    btnMesh.position.set(0.095, spec.y, 0.032);
    panelGroup.add(btnMesh);

    // Invisible oversized raycast hitbox on layer 1 for effortless E / click targeting
    const hitBox = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.13, 0.12),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    hitBox.position.set(0, spec.y, 0.05);
    hitBox.layers.set(1);
    hitBox.userData.buttonId = spec.id;
    hitBox.userData.buttonLabel = spec.label;
    panelGroup.add(hitBox);

    hitBoxes.push(hitBox);
    panelButtons.push({
      id: spec.id,
      label: spec.label,
      mesh: btnMesh,
      hitBox,
      glowMat,
      restX: 0.032, // Z offset for front-facing push depression
    });
  }

  // ============================================================
  // 3. LONG HORROR CORRIDOR
  // ============================================================
  const corridorGroup = new THREE.Group();
  scene.add(corridorGroup);

  const corrLen = 28;
  const corrW = 3.5;
  const corrH = 3.15;

  // Wet floor
  const corrFloor = new THREE.Mesh(new THREE.PlaneGeometry(corrW, corrLen), wetFloorMat);
  corrFloor.rotation.x = -Math.PI / 2;
  corrFloor.position.set(0, 0, -1.3 - corrLen / 2);
  corrFloor.receiveShadow = true;
  corridorGroup.add(corrFloor);

  // Corridor ceiling
  const corrCeiling = new THREE.Mesh(new THREE.PlaneGeometry(corrW, corrLen), corridorWallMat);
  corrCeiling.rotation.x = Math.PI / 2;
  corrCeiling.position.set(0, corrH, -1.3 - corrLen / 2);
  corridorGroup.add(corrCeiling);

  // Left & Right walls
  const corrWallL = new THREE.Mesh(new THREE.PlaneGeometry(corrLen, corrH), corridorWallMat);
  corrWallL.rotation.y = Math.PI / 2;
  corrWallL.position.set(-corrW / 2, corrH / 2, -1.3 - corrLen / 2);
  corrWallL.receiveShadow = true;
  corridorGroup.add(corrWallL);

  const corrWallR = new THREE.Mesh(new THREE.PlaneGeometry(corrLen, corrH), corridorWallMat);
  corrWallR.rotation.y = -Math.PI / 2;
  corrWallR.position.set(corrW / 2, corrH / 2, -1.3 - corrLen / 2);
  corrWallR.receiveShadow = true;
  corridorGroup.add(corrWallR);

  // Breakable concrete wall breach decals + dark shattered interior openings + flying rubble chunks
  const breachHoleMat = new THREE.MeshStandardMaterial({
    color: 0x030304,
    roughness: 0.95,
    metalness: 0.05,
  });
  const concreteChunkMat = new THREE.MeshStandardMaterial({
    color: 0x52525b,
    roughness: 0.94,
    metalness: 0.04,
  });
  disposables.push(breachHoleMat, concreteChunkMat);

  const createWallBreachNode = (side: -1 | 1, zPos: number) => {
    const holeGroup = new THREE.Group();
    holeGroup.position.set(side * (corrW / 2 - 0.015), 1.15, zPos);
    holeGroup.rotation.y = side === -1 ? Math.PI / 2 : -Math.PI / 2;
    holeGroup.visible = false;

    const voidOpening = new THREE.Mesh(new THREE.PlaneGeometry(1.55, 2.2), breachHoleMat);
    holeGroup.add(voidOpening);

    // Jagged broken concrete rim slabs framing the smashed hole
    for (let k = 0; k < 8; k++) {
      const ang = (k / 8) * Math.PI * 2;
      const slab = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.22, 0.14), concreteChunkMat);
      slab.position.set(Math.cos(ang) * 0.72, Math.sin(ang) * 1.02, 0.04);
      slab.rotation.z = ang + 0.35;
      holeGroup.add(slab);
    }
    corridorGroup.add(holeGroup);
    return { holeGroup, zPos, side };
  };

  const wallBreachLeft = createWallBreachNode(-1, -7.2);
  const wallBreachRight = createWallBreachNode(1, -11.4);

  const rubbleChunks: { mesh: THREE.Mesh; vel: THREE.Vector3; ang: THREE.Vector3; active: boolean }[] = [];
  for (let i = 0; i < 18; i++) {
    const chunk = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.09 + (i % 3) * 0.045, 0),
      concreteChunkMat,
    );
    chunk.visible = false;
    corridorGroup.add(chunk);
    rubbleChunks.push({
      mesh: chunk,
      vel: new THREE.Vector3(),
      ang: new THREE.Vector3(),
      active: false,
    });
  }

  // Far end wall with eerie exit doorway frame
  const corrEndWall = new THREE.Mesh(new THREE.PlaneGeometry(corrW, corrH), corridorWallMat);
  corrEndWall.position.set(0, corrH / 2, -1.3 - corrLen);
  corridorGroup.add(corrEndWall);

  const endDoorFrame = new THREE.Mesh(new THREE.BoxGeometry(1.15, 2.25, 0.14), darkTrimMat);
  endDoorFrame.position.set(0, 1.125, -1.3 - corrLen + 0.05);
  corridorGroup.add(endDoorFrame);

  // Glowing "CHIQISH" emergency exit sign above far corridor door
  const exitTex = createExitSignTexture();
  const exitSignMat = new THREE.MeshStandardMaterial({
    map: exitTex,
    emissiveMap: exitTex,
    emissive: 0x34d399,
    emissiveIntensity: 1.9,
    roughness: 0.3,
  });
  disposables.push(exitTex, exitSignMat);
  const exitHousing = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.24, 0.08), darkTrimMat);
  exitHousing.position.set(0, 2.52, -1.3 - corrLen + 0.08);
  const exitFace = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.2), exitSignMat);
  exitFace.position.set(0, 2.52, -1.3 - corrLen + 0.125);
  corridorGroup.add(exitHousing, exitFace);

  // Corridor ceiling structural crossbeams & wall baseboards
  for (let z = -3.0; z >= -27.5; z -= 4.8) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(corrW, 0.18, 0.24), darkTrimMat);
    beam.position.set(0, corrH - 0.09, z);
    beam.castShadow = true;
    corridorGroup.add(beam);
  }
  for (const side of [-1, 1] as const) {
    const baseboard = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, corrLen), darkTrimMat);
    baseboard.position.set(side * (corrW / 2 - 0.02), 0.08, -1.3 - corrLen / 2);
    corridorGroup.add(baseboard);
  }

  // Overhead rusty pipes running down the ceiling + mounting collars & brass valves
  for (const px of [-1.35, -1.18, 1.28]) {
    const pipeCurve = new THREE.LineCurve3(
      new THREE.Vector3(px, corrH - 0.14, -1.4),
      new THREE.Vector3(px, corrH - 0.14, -1.3 - corrLen),
    );
    const pipe = new THREE.Mesh(new THREE.TubeGeometry(pipeCurve, 8, 0.045, 8, false), rustedSteelMat);
    corridorGroup.add(pipe);
  }
  for (const vz of [-6.0, -13.5, -21.0]) {
    const valve = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.022, 8, 16), brassMat);
    valve.rotation.y = Math.PI / 2;
    valve.position.set(-1.35, corrH - 0.24, vz);
    corridorGroup.add(valve);
  }

  // Side apartment / hospital doors along corridor
  const ajarDoors: THREE.Group[] = [];
  const woodDoorMat = new THREE.MeshStandardMaterial({
    color: 0x2a1d17,
    roughness: 0.85,
    metalness: 0.1,
  });
  disposables.push(woodDoorMat);

  const doorZPositions = [-4.5, -9.5, -14.5, -19.5, -24.5];
  for (let i = 0; i < doorZPositions.length; i++) {
    for (const side of [-1, 1] as const) {
      const z = doorZPositions[i] + (side === 1 ? -1.4 : 0);
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.22, 1.05), darkTrimMat);
      frame.position.set(side * (corrW / 2 - 0.02), 1.11, z);
      corridorGroup.add(frame);

      const pivot = new THREE.Group();
      pivot.position.set(side * (corrW / 2 - 0.05), 0, z - 0.46);
      const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.05, 2.15, 0.92), woodDoorMat);
      leaf.position.set(0, 1.075, 0.46);
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), brassMat);
      knob.position.set(side * -0.04, 1.02, 0.82);
      pivot.add(leaf, knob);
      pivot.rotation.y = (i + (side === 1 ? 1 : 0)) % 2 === 0 ? side * 0.16 : 0;
      pivot.userData.side = side;
      pivot.userData.doorZ = z;
      pivot.userData.targetRotY = pivot.rotation.y;
      corridorGroup.add(pivot);
      ajarDoors.push(pivot);
    }
  }

  // Chainsaw Door Breach Rig (protruding spinning chainsaw blade piercing the closed steel elevator door!)
  const chainsawBreachGroup = new THREE.Group();
  chainsawBreachGroup.position.set(0, 1.24, -1.16);
  chainsawBreachGroup.visible = false;

  const sawBarMat = new THREE.MeshStandardMaterial({
    color: 0x9ca3af,
    roughness: 0.25,
    metalness: 0.92,
  });
  const sawGlowMat = new THREE.MeshStandardMaterial({
    color: 0xff4500,
    emissive: 0xff3b00,
    emissiveIntensity: 3.4,
    roughness: 0.2,
  });
  disposables.push(sawBarMat, sawGlowMat);

  const hotSlit = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.34, 0.08), sawGlowMat);
  hotSlit.position.set(0, 0, 0.01);
  chainsawBreachGroup.add(hotSlit);

  const piercedBlade = new THREE.Group();
  piercedBlade.position.set(0, 0, 0.12);
  const bladeBar = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.085, 0.38), sawBarMat);
  piercedBlade.add(bladeBar);
  const sawTeeth: THREE.Mesh[] = [];
  for (let t = 0; t < 10; t++) {
    const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.032, 4), sawBarMat);
    tooth.position.set(0, t < 5 ? 0.05 : -0.05, -0.15 + (t % 5) * 0.075);
    tooth.rotation.z = t < 5 ? 0 : Math.PI;
    piercedBlade.add(tooth);
    sawTeeth.push(tooth);
  }
  chainsawBreachGroup.add(piercedBlade);
  cabGroup.add(chainsawBreachGroup);

  let chainsawActive = false;
  let chainsawProg = 0;

  // Corridor Hanging Lights + Volumetric Cones
  const corridorLights: CorridorLightNode[] = [];
  const lightZs = [-4.2, -9.6, -15.2, -20.8, -26.2];

  for (let i = 0; i < lightZs.length; i++) {
    const z = lightZs[i];
    const fixtureGroup = new THREE.Group();
    fixtureGroup.position.set(0, corrH, z);

    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.42, 6), darkTrimMat);
    cord.position.y = -0.21;
    fixtureGroup.add(cord);

    const shade = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.14, 12, 1, true), darkTrimMat);
    shade.position.y = -0.42;
    fixtureGroup.add(shade);

    const bulbMat = new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: 0xfde68a,
      emissiveIntensity: 2.0,
      roughness: 0.2,
    });
    disposables.push(bulbMat);

    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 10), bulbMat);
    bulb.position.y = -0.46;
    fixtureGroup.add(bulb);

    const coneMat = createVolumetricConeMaterial(0xfde68a);
    disposables.push(coneMat);
    const coneMesh = new THREE.Mesh(new THREE.ConeGeometry(1.45, 2.75, 16, 1, true), coneMat);
    coneMesh.position.y = -1.8;
    fixtureGroup.add(coneMesh);

    // Limit real PointLights to first 3 fixtures for optimal WebGL shader performance
    let ptLight: THREE.PointLight | null = null;
    if (i < 3) {
      ptLight = new THREE.PointLight(0xffe7b3, i === 0 ? 2.4 : 1.9, 10.5, 1.7);
      ptLight.position.set(0, -0.55, 0);
      fixtureGroup.add(ptLight);
    }

    corridorGroup.add(fixtureGroup);
    corridorLights.push({
      bulbMat,
      light: ptLight,
      coneMesh,
      fixtureGroup,
      baseIntensity: i === 0 ? 2.4 : 1.9,
      flickerSeed: i * 17.3 + 2.1,
      extinguished: false,
    });
  }

  // ============================================================
  // 4. ANOMALY PROPS (Blood puddles, inverted furniture)
  // ============================================================
  const anomalyPropsGroup = new THREE.Group();
  corridorGroup.add(anomalyPropsGroup);

  const bloodMat = new THREE.MeshStandardMaterial({
    color: 0x3b0404,
    roughness: 0.08,
    metalness: 0.15,
    transparent: true,
    opacity: 0.9,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  disposables.push(bloodMat);

  const bloodPuddles: THREE.Mesh[] = [];
  for (let i = 0; i < 6; i++) {
    const puddle = new THREE.Mesh(new THREE.CircleGeometry(0.42 + (i % 3) * 0.22, 14), bloodMat);
    puddle.rotation.x = -Math.PI / 2;
    puddle.position.set((i % 2 === 0 ? -0.45 : 0.4) + Math.sin(i) * 0.3, 0.015, -3.2 - i * 3.1);
    puddle.visible = false;
    anomalyPropsGroup.add(puddle);
    bloodPuddles.push(puddle);
  }

  // ============================================================
  // 5. SPARKS & FLOATING DUST PARTICLES
  // ============================================================
  const sparkCount = 48;
  const sparkPos = new Float32Array(sparkCount * 3);
  const sparkVel = new Float32Array(sparkCount * 3);
  let sparkLife = 0;

  const sparkGeo = new THREE.BufferGeometry();
  sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
  const sparkMat = new THREE.PointsMaterial({
    color: 0xffb74d,
    size: 0.045,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const sparkPoints = new THREE.Points(sparkGeo, sparkMat);
  cabGroup.add(sparkPoints);
  disposables.push(sparkGeo, sparkMat);

  const dustCount = 90;
  const dustPos = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i++) {
    dustPos[i * 3] = (Math.random() - 0.5) * 3.0;
    dustPos[i * 3 + 1] = 0.2 + Math.random() * 2.6;
    dustPos[i * 3 + 2] = 1.0 - Math.random() * 20.0;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dustMat = new THREE.PointsMaterial({
    color: 0xd4d4d8,
    size: 0.024,
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
  });
  const dustPoints = new THREE.Points(dustGeo, dustMat);
  scene.add(dustPoints);
  disposables.push(dustGeo, dustMat);

  const triggerSparks = () => {
    sparkLife = 0.9;
    for (let i = 0; i < sparkCount; i++) {
      sparkPos[i * 3] = (Math.random() - 0.5) * 0.4;
      sparkPos[i * 3 + 1] = cabH - 0.15;
      sparkPos[i * 3 + 2] = (Math.random() - 0.5) * 0.4;
      sparkVel[i * 3] = (Math.random() - 0.5) * 2.4;
      sparkVel[i * 3 + 1] = -Math.random() * 1.6;
      sparkVel[i * 3 + 2] = (Math.random() - 0.5) * 2.4;
    }
    sparkGeo.attributes.position.needsUpdate = true;
  };

  const triggerWallSmash = (side: -1 | 1) => {
    const node = side === -1 ? wallBreachLeft : wallBreachRight;
    node.holeGroup.visible = true;
    const wx = side * (corrW / 2 - 0.15);
    for (let i = 0; i < rubbleChunks.length; i++) {
      const c = rubbleChunks[i];
      c.active = true;
      c.mesh.visible = true;
      c.mesh.position.set(
        wx,
        0.5 + Math.random() * 1.6,
        node.zPos + (Math.random() - 0.5) * 1.1,
      );
      c.vel.set(
        -side * (1.8 + Math.random() * 2.8),
        1.2 + Math.random() * 2.6,
        (Math.random() - 0.5) * 2.4,
      );
      c.ang.set(
        (Math.random() - 0.5) * 10,
        (Math.random() - 0.5) * 10,
        (Math.random() - 0.5) * 10,
      );
    }
    return { x: side * (corrW / 2 - 0.35), z: node.zPos };
  };

  const burstApartmentDoor = (doorIndex: number) => {
    const idx = Math.max(0, Math.min(ajarDoors.length - 1, doorIndex));
    const door = ajarDoors[idx];
    const side = (door.userData.side as -1 | 1) || -1;
    // Swing door aggressively inward into the corridor!
    door.userData.targetRotY = side * 1.38;
    return {
      x: side * (corrW / 2 - 0.35),
      z: (door.userData.doorZ as number) || -6.0,
      side,
    };
  };

  const setChainsawBreach = (active: boolean, progress: number) => {
    chainsawActive = active;
    chainsawProg = THREE.MathUtils.clamp(progress, 0, 1);
    chainsawBreachGroup.visible = active;
  };

  const updateParticles = (dt: number, time: number) => {
    fanBlades.rotation.y += dt * 4.5;

    // Smoothly animate slamming apartment doors
    for (const d of ajarDoors) {
      const target = typeof d.userData.targetRotY === 'number' ? (d.userData.targetRotY as number) : 0;
      d.rotation.y = THREE.MathUtils.lerp(d.rotation.y, target, Math.min(1, dt * 11));
    }

    // Update flying concrete rubble chunks
    for (const c of rubbleChunks) {
      if (!c.active) continue;
      c.vel.y -= 9.8 * dt;
      c.mesh.position.x = THREE.MathUtils.clamp(c.mesh.position.x + c.vel.x * dt, -corrW / 2 + 0.1, corrW / 2 - 0.1);
      c.mesh.position.y += c.vel.y * dt;
      c.mesh.position.z += c.vel.z * dt;
      c.mesh.rotation.x += c.ang.x * dt;
      c.mesh.rotation.y += c.ang.y * dt;
      c.mesh.rotation.z += c.ang.z * dt;
      if (c.mesh.position.y <= 0.08) {
        c.mesh.position.y = 0.08;
        c.vel.y = -c.vel.y * 0.28;
        c.vel.x *= 0.55;
        c.vel.z *= 0.55;
        c.ang.multiplyScalar(0.5);
        if (Math.abs(c.vel.y) < 0.35) {
          c.active = false;
        }
      }
    }

    // Chainsaw door piercing vibration & hot steel sparks!
    if (chainsawActive) {
      piercedBlade.position.x = Math.sin(time * 58) * 0.012;
      piercedBlade.position.y = Math.cos(time * 47) * 0.014 - chainsawProg * 0.22;
      piercedBlade.position.z = -0.02 + chainsawProg * 0.24 + Math.sin(time * 40) * 0.015;
      hotSlit.scale.y = 0.55 + chainsawProg * 0.9;
      hotSlit.position.y = -chainsawProg * 0.1;
      for (let t = 0; t < sawTeeth.length; t++) {
        const base = -0.15 + ((t % 5) * 0.075);
        const shift = ((time * 2.4) % 0.075);
        sawTeeth[t].position.z = base + (t < 5 ? shift : -shift);
      }
      // Emit continuous door-cutting sparks!
      sparkLife = Math.max(sparkLife, 0.75);
      for (let i = 0; i < 6; i++) {
        const idx = Math.floor(Math.random() * sparkCount) * 3;
        sparkPos[idx] = (Math.random() - 0.5) * 0.08;
        sparkPos[idx + 1] = 1.24 - chainsawProg * 0.15 + (Math.random() - 0.5) * 0.14;
        sparkPos[idx + 2] = -1.1;
        sparkVel[idx] = (Math.random() - 0.5) * 2.2;
        sparkVel[idx + 1] = 0.4 + Math.random() * 1.8;
        sparkVel[idx + 2] = 1.2 + Math.random() * 2.6;
      }
      sparkGeo.attributes.position.needsUpdate = true;
    }

    if (sparkLife > 0) {
      sparkLife = Math.max(0, sparkLife - dt * 1.3);
      sparkMat.opacity = sparkLife;
      for (let i = 0; i < sparkCount; i++) {
        sparkVel[i * 3 + 1] -= 9.5 * dt;
        sparkPos[i * 3] += sparkVel[i * 3] * dt;
        sparkPos[i * 3 + 1] += sparkVel[i * 3 + 1] * dt;
        sparkPos[i * 3 + 2] += sparkVel[i * 3 + 2] * dt;
        if (sparkPos[i * 3 + 1] < 0.02) {
          sparkPos[i * 3 + 1] = 0.02;
          sparkVel[i * 3 + 1] *= -0.35;
        }
      }
      sparkGeo.attributes.position.needsUpdate = true;
    } else {
      sparkMat.opacity = 0;
    }

    // Gentle air drift on dust
    for (let i = 0; i < dustCount; i++) {
      dustPos[i * 3 + 1] += Math.sin(time * 0.6 + i) * 0.04 * dt;
      dustPos[i * 3] += Math.cos(time * 0.4 + i * 0.5) * 0.03 * dt;
    }
    dustGeo.attributes.position.needsUpdate = true;
  };

  const updateDoors = (openRatio: number, jamJitter: number) => {
    const travel = THREE.MathUtils.clamp(openRatio, 0, 1) * 0.72;
    const jitter = jamJitter > 0 ? Math.sin(performance.now() * 0.08) * 0.025 * jamJitter : 0;
    leftDoor.position.x = -0.365 - travel + jitter;
    rightDoor.position.x = 0.365 + travel - jitter;
  };

  const updateCeilingLights = (
    time: number,
    cabFlicker: number,
    alarmActive: boolean,
    blackout: boolean,
  ) => {
    if (blackout) {
      cabLight.intensity = 0.02;
      cabTubeMat.emissiveIntensity = 0.02;
    } else {
      const f =
        cabFlicker > 0
          ? Math.sin(time * 43) * Math.cos(time * 19) > -0.25
            ? 1
            : 0.12
          : 0.94 + Math.sin(time * 31) * 0.04;
      cabLight.intensity = 3.1 * f;
      cabTubeMat.emissiveIntensity = 2.2 * f;
    }

    if (alarmActive) {
      const strobe = Math.max(0, Math.sin(time * 16));
      emergencyLight.intensity = 6.0 * strobe;
      emergencyBeaconMat.emissiveIntensity = 3.5 * strobe;
    } else {
      emergencyLight.intensity = 0;
      emergencyBeaconMat.emissiveIntensity = 0.05;
    }

    for (const node of corridorLights) {
      if (node.extinguished || blackout) {
        if (node.light) node.light.intensity = 0;
        node.bulbMat.emissiveIntensity = 0.04;
        (node.coneMesh.material as THREE.ShaderMaterial).uniforms.uOpacity.value = 0;
        continue;
      }
      const wave =
        Math.sin(time * 17 + node.flickerSeed) *
        Math.sin(time * 7.3 + node.flickerSeed * 2.1);
      const flick = wave < -0.68 ? 0.15 : 0.88 + 0.12 * Math.sin(time * 3 + node.flickerSeed);
      if (node.light) node.light.intensity = node.baseIntensity * flick;
      node.bulbMat.emissiveIntensity = 2.0 * flick;
      (node.coneMesh.material as THREE.ShaderMaterial).uniforms.uOpacity.value = 0.13 * flick;
    }
  };

  const applyTheme = (
    theme: 'rust' | 'morgue' | 'asylum' | 'abyss',
    anomaly: AnomalyKind,
    floor: number,
  ) => {
    const colorMap = {
      rust: { light: 0xfde68a, bulb: 0xfef08a, fog: 0x070809, density: 0.072 },
      morgue: { light: 0x93c5fd, bulb: 0xbae6fd, fog: 0x050910, density: 0.084 },
      asylum: { light: 0xbef264, bulb: 0xd9f99d, fog: 0x070a06, density: 0.092 },
      abyss: { light: 0xf87171, bulb: 0xef4444, fog: 0x110405, density: 0.105 },
    }[theme];

    scene.background = new THREE.Color(colorMap.fog);
    scene.fog = new THREE.FogExp2(colorMap.fog, colorMap.density + Math.min(0.03, floor * 0.0015));

    for (const node of corridorLights) {
      node.extinguished = false;
      node.bulbMat.color.setHex(colorMap.bulb);
      node.bulbMat.emissive.setHex(colorMap.light);
      if (node.light) node.light.color.setHex(colorMap.light);
      (node.coneMesh.material as THREE.ShaderMaterial).uniforms.uColor.value.setHex(colorMap.light);
      node.fixtureGroup.rotation.z = anomaly === 'inverted_gravity_bulbs' ? Math.PI : 0;
      node.fixtureGroup.position.y = anomaly === 'inverted_gravity_bulbs' ? 0.45 : corrH;
    }

    const showBlood = anomaly === 'blood_floor' || theme === 'abyss';
    for (const p of bloodPuddles) p.visible = showBlood;

    wallBreachLeft.holeGroup.visible = false;
    wallBreachRight.holeGroup.visible = false;
    chainsawActive = false;
    chainsawBreachGroup.visible = false;
    for (const c of rubbleChunks) {
      c.active = false;
      c.mesh.visible = false;
    }
    for (let i = 0; i < ajarDoors.length; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const baseRot =
        anomaly === 'whispering_doors' ? side * (0.45 + (i % 3) * 0.15) : (i % 3 === 0 ? side * 0.16 : 0);
      ajarDoors[i].rotation.y = baseRot;
      ajarDoors[i].userData.targetRotY = baseRot;
    }
  };

  return {
    cabGroup,
    corridorGroup,
    leftDoor,
    rightDoor,
    cabLight,
    cabTubeMat,
    emergencyLight,
    emergencyBeaconMat,
    fanBlades,
    floorDisplay,
    panelButtons,
    hitBoxes,
    corridorLights,
    ajarDoors,
    bloodPuddles,
    anomalyPropsGroup,
    sparkPoints,
    dustPoints,
    updateDoors,
    updateCeilingLights,
    applyTheme,
    triggerSparks,
    triggerWallSmash,
    burstApartmentDoor,
    setChainsawBreach,
    updateParticles,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
