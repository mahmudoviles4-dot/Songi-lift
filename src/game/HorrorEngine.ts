import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { VignetteShader } from 'three/addons/shaders/VignetteShader.js';

import { HorrorAudioEngine } from './audio';
import { createHorrorEntity, EntityInstance, isFriendlyHuman } from './entities';
import { buildHorrorEnvironment, EnvironmentRig, PanelButtonId } from './environment';
import { createPlayerBody, PlayerBodyRig } from './playerBody';
import { createPlayerHands, PlayerHandsRig } from './playerHands';
import { ScenarioDirector } from './scenarioGenerator';
import {
  ElevatorPhase,
  FloorScenario,
  GameMode,
  GameScreen,
  GameSettings,
  HudState,
  JumpscareKind,
} from './types';

// Pre-allocated scratch math helpers (zero GC inside render loop)
const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');

interface SeveredDebrisItem {
  label: string;
  mesh: THREE.Object3D;
  vel: THREE.Vector3;
  angVel: THREE.Vector3;
  puddle: THREE.Mesh;
  stumpMat: THREE.MeshStandardMaterial;
  puddleMat: THREE.MeshStandardMaterial;
  ownerDispose?: () => void;
  grounded: boolean;
  inHand: boolean;
  thrown: boolean;
}

// 8 non-overlapping standing positions inside the 2.5m x 2.5m elevator cab
// Keeps center aisle & front-right control panel completely clear for the player
const CAB_SLOTS: readonly [number, number][] = [
  [-0.78, 0.72],
  [0.78, 0.72],
  [-0.84, 0.06],
  [0.82, 0.14],
  [-0.76, -0.58],
  [-0.32, 0.86],
  [0.34, 0.86],
  [0.72, -0.45],
];

const HorrorFilmShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uChromatic: { value: 0.0018 },
    uGrain: { value: 0.045 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uChromatic;
    uniform float uGrain;
    varying vec2 vUv;

    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
    }

    void main() {
      vec2 dir = vUv - vec2(0.5);
      float dist = length(dir);
      vec2 offset = dir * uChromatic * (0.6 + dist * 2.2);

      float r = texture2D(tDiffuse, vUv + offset).r;
      float g = texture2D(tDiffuse, vUv).g;
      float b = texture2D(tDiffuse, vUv - offset).b;
      vec3 col = vec3(r, g, b);

      // Cinematic horror grade: deepen shadows slightly with cool steel tint
      col = mix(col, col * vec3(0.92, 0.98, 1.04), 0.25);
      col = pow(max(col, vec3(0.0)), vec3(1.03));

      // Subtle animated film grain
      float n = (hash(vUv * 512.0 + fract(uTime * 17.3)) - 0.5) * uGrain;
      col += n;

      gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    }
  `,
};

export interface EngineCallbacks {
  onHudUpdate: (hud: HudState) => void;
  onGameOver: (reason: string, floor: number) => void;
  onVictory: (floor: number) => void;
  onPauseRequested: () => void;
}

export class HorrorEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private settings: GameSettings;

  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer | null = null;
  private horrorPass: ShaderPass | null = null;
  private isSoftwareGl: boolean;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private env: EnvironmentRig;
  private audio: HorrorAudioEngine;
  private director = new ScenarioDirector();

  private flashlight: THREE.SpotLight;
  private flashlightTarget: THREE.Object3D;
  private hands: PlayerHandsRig;
  private playerBody: PlayerBodyRig;

  private activeEntity: EntityInstance | null = null;
  private secondaryEntity: EntityInstance | null = null;
  private extraEntities: EntityInstance[] = [];
  private mirrorGhost: EntityInstance | null = null;
  private ridingPassengers: EntityInstance[] = [];
  private menuSilhouette: EntityInstance | null = null;
  private currentScenario: FloorScenario | null = null;

  private screen: GameScreen = 'menu';
  private mode: GameMode = 'story';
  private phase: ElevatorPhase = 'riding';
  private floor = 50;
  private maxFloors = 1;
  private integrity = 2;
  private maxIntegrity = 2;
  private survivedCount = 0;

  private doorOpenRatio = 0;
  private doorTarget = 0;
  private phaseTimer = 0;
  private observeLimit = 10;
  private rideDuration = 3.2;

  private flashlightOn = true;
  private alarmCooldown = 0;
  private alarmTimer = 0;
  private blackoutTimer = 0;
  private cabFlickerTimer = 0;
  private cameraShake = 0;
  private cabDropOffset = 0;
  private jamProgress = 0;
  private bloodSplatter = 0;
  private bloodPoints: THREE.Points;
  private bloodVelocities = new Float32Array(56 * 3);
  private bloodLife = 0;
  private severedDebris: SeveredDebrisItem[] = [];
  private heldDebris: SeveredDebrisItem | null = null;
  private chainsawBreachActive = false;
  private chainsawBreachProgress = 0;
  private chainsawSoundCooldown = 0;
  private jumpscareTimer = 0;
  private activeJumpscare: JumpscareKind | null = null;
  private jumpscareWasLethal = false;
  private jumpscareRoll = 0;
  private jumpscareFovOffset = 0;
  private baseFov = 70;
  private statusBanner: string | null = null;
  private statusBannerTimer = 0;
  private statusTone: HudState['statusTone'] = 'neutral';
  private deathReason = '';
  private punishmentNextRide = false;
  private scenarioEpoch = 0;
  private insideCabGraceTimer = 0;

  // Player First-Person State inside cab
  private playerPos = new THREE.Vector3(0, 1.62, 0.35);
  private yaw = 0;
  private pitch = -0.02;
  private walkBob = 0;
  private playerWalkFactor = 0;
  private keys: Record<string, boolean> = {};
  private joystickVec = new THREE.Vector2(0, 0);
  private pointerLocked = false;
  private hoveredControl: PanelButtonId | null = null;

  private raycaster = new THREE.Raycaster();
  private centerNDC = new THREE.Vector2(0, 0);

  private clock = new THREE.Clock();
  private elapsed = 0;
  private frameId = 0;
  private disposed = false;
  private lastHudPush = 0;

  constructor(
    container: HTMLElement,
    initialSettings: GameSettings,
    callbacks: EngineCallbacks,
  ) {
    this.container = container;
    this.settings = { ...initialSettings };
    this.callbacks = callbacks;

    this.isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2),
    );
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x060708);
    this.scene.fog = new THREE.FogExp2(0x060708, 0.075);

    // Studio Environment Reflections (RoomEnvironment + PMREMGenerator)
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // Cool subtle ambient fill paired with warm/sickly practical lights
    const hemi = new THREE.HemisphereLight(0x3a4a5e, 0x090807, 0.28);
    this.scene.add(hemi);

    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    this.baseFov = w / h > 1.35 ? 72 : 68;
    this.camera = new THREE.PerspectiveCamera(this.baseFov, w / h, 0.08, 60);
    this.camera.position.copy(this.playerPos);
    this.camera.layers.enable(0);
    this.camera.layers.enable(3); // Render first-person arms/flashlight
    this.camera.layers.disable(2); // Hide full-body mirror avatar from first-person eyes

    // Player Flashlight
    this.flashlightTarget = new THREE.Object3D();
    this.flashlight = new THREE.SpotLight(0xfff4dc, 4.6, 26, Math.PI / 5.4, 0.52, 1.4);
    this.flashlight.position.set(0, 0, 0);
    if (!this.isSoftwareGl) {
      this.flashlight.castShadow = true;
      this.flashlight.shadow.mapSize.set(512, 512);
      this.flashlight.shadow.bias = -0.001;
    }
    this.camera.add(this.flashlight);
    this.camera.add(this.flashlightTarget);
    this.flashlightTarget.position.set(0, 0, -5);
    this.flashlight.target = this.flashlightTarget;

    this.hands = createPlayerHands();
    this.hands.root.traverse((obj) => obj.layers.set(3));
    this.camera.add(this.hands.root);
    this.scene.add(this.camera);

    this.playerBody = createPlayerBody();
    this.scene.add(this.playerBody.root);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.env = buildHorrorEnvironment(this.scene, this.isSoftwareGl, maxAniso);
    this.audio = new HorrorAudioEngine(this.settings);

    // 3D arterial blood burst droplets when monster limb/head is crushed in the door
    const bloodGeo = new THREE.BufferGeometry();
    bloodGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(56 * 3), 3));
    const bloodMat = new THREE.PointsMaterial({
      color: 0x990606,
      size: 0.085,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });
    this.bloodPoints = new THREE.Points(bloodGeo, bloodMat);
    this.bloodPoints.frustumCulled = false;
    this.bloodPoints.visible = false;
    this.scene.add(this.bloodPoints);

    // Setup Post-Processing Composer on real GPUs
    if (!this.isSoftwareGl && this.settings.graphicsQuality === 'high') {
      this.setupPostProcessing(w, h);
    }

    // Menu background silhouette
    this.menuSilhouette = createHorrorEntity('soya_odam');
    this.menuSilhouette.root.position.set(0.1, 0, -14);
    this.menuSilhouette.aiState = 'idle';
    this.scene.add(this.menuSilhouette.root);

    this.raycaster.layers.set(1);
    this.raycaster.far = 2.8;

    this.bindEvents();
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
    this.startLoop();
  }

  private setupPostProcessing(w: number, h: number) {
    const composer = new EffectComposer(this.renderer);
    composer.addPass(new RenderPass(this.scene, this.camera));

    const bloom = new UnrealBloomPass(new THREE.Vector2(w, h), 0.42, 0.38, 0.78);
    composer.addPass(bloom);

    const horrorPass = new ShaderPass(HorrorFilmShader);
    composer.addPass(horrorPass);
    this.horrorPass = horrorPass;

    const vignette = new ShaderPass(VignetteShader);
    vignette.uniforms['offset'].value = 1.04;
    vignette.uniforms['darkness'].value = 1.18;
    composer.addPass(vignette);

    composer.addPass(new OutputPass());
    this.composer = composer;
  }

  private bindEvents() {
    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onWindowBlur);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
    document.addEventListener('mousemove', this.onMouseMove);
    this.renderer.domElement.addEventListener('mousedown', this.onCanvasClick);
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLost);
  }

  private onContextLost = (e: Event) => {
    e.preventDefault();
  };

  private onResize = () => {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.baseFov = w / h > 1.35 ? 72 : 68;
    this.camera.fov = this.baseFov + this.jumpscareFovOffset;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    if (this.composer) this.composer.setSize(w, h);
  };

  private onWindowBlur = () => {
    this.keys = {};
    this.joystickVec.set(0, 0);
  };

  private onPointerLockChange = () => {
    this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
    this.pushHud(true);
  };

  private onMouseMove = (e: MouseEvent) => {
    if (!this.pointerLocked || this.screen !== 'playing') return;
    const sens = 0.0022 * this.settings.sensitivity;
    const ySign = this.settings.invertY ? 1 : -1;
    this.yaw -= e.movementX * sens;
    this.pitch = THREE.MathUtils.clamp(
      this.pitch + e.movementY * sens * ySign,
      -Math.PI * 0.44,
      Math.PI * 0.44,
    );
  };

  private onCanvasClick = (e: MouseEvent) => {
    this.audio.unlock();
    if (this.screen !== 'playing') return;

    // If pointer is not locked on desktop, clicking canvas locks pointer or clicks 3D button / throws held debris
    if (!this.pointerLocked) {
      if (this.hoveredControl) {
        this.pressPanelButton(this.hoveredControl);
      } else if (this.heldDebris) {
        this.pickupOrThrowDebris();
      }
      this.requestPointerLock();
      return;
    }

    if (e.button === 0) {
      if (this.hoveredControl) {
        this.pressPanelButton(this.hoveredControl);
      } else if (this.heldDebris) {
        this.pickupOrThrowDebris();
      }
    }
  };

  private onKeyDown = (e: KeyboardEvent) => {
    this.keys[e.code] = true;
    if (e.code === 'Escape') {
      if (this.screen === 'playing') {
        this.setScreen('paused');
        this.callbacks.onPauseRequested();
      }
      return;
    }

    if (this.screen !== 'playing') return;
    this.audio.unlock();

    if (e.code === 'KeyE') {
      if (this.hoveredControl) {
        this.pressPanelButton(this.hoveredControl);
      } else if (this.hasFloorDebrisInCab() || this.heldDebris) {
        this.pickupOrThrowDebris();
      }
    } else if (e.code === 'KeyG') {
      this.pickupOrThrowDebris();
    } else if (e.code === 'KeyF') {
      this.toggleFlashlight();
    } else if (e.code === 'KeyQ') {
      this.performEmotion('beckon');
    } else if (e.code === 'KeyR') {
      this.performEmotion('point_monster');
    } else if (e.code === 'Digit1') {
      this.pressPanelButton('open');
    } else if (e.code === 'Digit2') {
      this.pressPanelButton('close');
    } else if (e.code === 'Digit3') {
      this.pressPanelButton('next');
    } else if (e.code === 'Digit4') {
      this.pressPanelButton('alarm');
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys[e.code] = false;
  };

  public requestPointerLock() {
    try {
      this.renderer.domElement.requestPointerLock?.();
    } catch {
      // Mobile / sandbox ignore
    }
  }

  public exitPointerLock() {
    try {
      if (document.pointerLockElement) document.exitPointerLock?.();
    } catch {
      // ignore
    }
  }

  public setTouchJoystick(x: number, y: number) {
    this.joystickVec.set(x, y);
  }

  public addTouchLookDelta(dx: number, dy: number) {
    if (this.screen !== 'playing') return;
    const sens = 0.0042 * this.settings.sensitivity;
    const ySign = this.settings.invertY ? 1 : -1;
    this.yaw -= dx * sens;
    this.pitch = THREE.MathUtils.clamp(
      this.pitch + dy * sens * ySign,
      -Math.PI * 0.44,
      Math.PI * 0.44,
    );
  }

  public toggleFlashlight() {
    this.audio.unlock();
    this.audio.playButtonClick();
    this.flashlightOn = !this.flashlightOn;
    this.flashlight.intensity = this.flashlightOn ? 4.6 : 0;
    this.hands.setFlashlightState(this.flashlightOn);
    this.hands.triggerFlashlightClick();
    this.playerBody.setFlashlightState(this.flashlightOn);
    this.pushHud(true);
  }

  public performEmotion(gesture: 'beckon' | 'point_monster') {
    if (this.screen !== 'playing' || this.phase === 'jumpscare') return;
    this.audio.unlock();
    this.hands.triggerGesture(gesture);
    this.playerBody.triggerAction(gesture);

    if (gesture === 'beckon') {
      if (this.secondaryEntity && isFriendlyHuman(this.secondaryEntity.kind) && !this.secondaryEntity.boarded) {
        this.secondaryEntity.emotionState = 'hurried';
        this.secondaryEntity.emotionTimer = 3.2;
        this.showBanner('Qo‘l silkitdingiz: «Tezroq kel!» — yo‘lovchi yugurib kelmoqda!', 'neutral', 1.8);
      } else if (this.activeEntity && !this.activeEntity.boarded) {
        if (isFriendlyHuman(this.activeEntity.kind)) {
          this.activeEntity.emotionState = 'hurried';
          this.activeEntity.emotionTimer = 3.2;
          this.showBanner('«Tezroq kel!» — yo‘lovchi shoshilib kelmoqda!', 'safe', 2.0);
        } else if (this.activeEntity.kind === 'niqobli_egizak') {
          this.activeEntity.emotionState = 'hurried';
          this.activeEntity.emotionTimer = 2.6;
          this.audio.playEntitySpatialSound('whisper', this.activeEntity.root.position);
          this.showBanner('«Tezroq kel!» — uning boshi g‘alati titrayapti!', 'warning', 2.2);
        } else if (this.activeEntity.isDangerous) {
          this.activeEntity.speed *= 1.15;
          this.audio.playEntitySpatialSound(
            this.activeEntity.soundStyle,
            this.activeEntity.root.position,
          );
          this.showBanner('Mahluq sizni sezdi va yaqinlashmoqda!', 'danger', 2.0);
        }
      } else {
        this.showBanner('Qo‘l silkitdingiz: «Tezroq kel!»', 'neutral', 1.4);
      }
      return;
    }

    // gesture === 'point_monster' ("Orqangga qara / Mahluq!")
    if (
      this.secondaryEntity &&
      isFriendlyHuman(this.secondaryEntity.kind) &&
      this.currentScenario?.isDangerous
    ) {
      this.secondaryEntity.emotionState = 'panicked';
      this.secondaryEntity.emotionTimer = 3.5;
      if (this.activeEntity) {
        this.activeEntity.speed *= 1.15;
        this.audio.playEntitySpatialSound(
          this.activeEntity.soundStyle,
          this.activeEntity.root.position,
        );
      }
      this.showBanner('YO‘LOVCHI ORQASIGA QARADI — MAHLUQ UNING ORQASIDA!', 'danger', 2.6);
    } else if (this.activeEntity && !this.activeEntity.boarded) {
      if (!this.currentScenario?.isDangerous && isFriendlyHuman(this.activeEntity.kind)) {
        this.activeEntity.emotionState = 'panicked';
        this.activeEntity.emotionTimer = 1.4;
        this.showBanner('Yo‘lovchi orqasiga qaradi — ortida hech kim yo‘q.', 'safe', 2.0);
      } else if (this.activeEntity.kind === 'niqobli_egizak') {
        this.activeEntity.emotionState = 'panicked';
        this.activeEntity.emotionTimer = 2.5;
        this.audio.playEntitySpatialSound('whisper', this.activeEntity.root.position);
        this.showBanner('Qo‘l bilan ko‘rsatdingiz — uning niqobi yorilmoqda!', 'danger', 2.2);
      } else if (this.activeEntity.isDangerous) {
        this.activeEntity.speed *= 1.25;
        this.audio.playEntitySpatialSound(
          this.activeEntity.soundStyle,
          this.activeEntity.root.position,
        );
        this.showBanner('Mahluqni ko‘rsatdingiz — u g‘azab bilan kelmoqda!', 'danger', 2.0);
      }
    } else {
      this.showBanner('Yo‘lakka ishora qildingiz: «Ehtiyot bo‘l!»', 'neutral', 1.4);
    }
  }

  public updateSettings(newSettings: GameSettings) {
    this.settings = { ...newSettings };
    this.audio.applySettings(newSettings);
    if (!this.isSoftwareGl) {
      if (newSettings.graphicsQuality === 'high' && !this.composer) {
        this.setupPostProcessing(
          this.container.clientWidth || window.innerWidth,
          this.container.clientHeight || window.innerHeight,
        );
      } else if (newSettings.graphicsQuality === 'balanced') {
        this.composer?.dispose();
        this.composer = null;
        this.horrorPass = null;
      }
    }
  }

  private resetJumpscareEffects() {
    this.activeJumpscare = null;
    this.jumpscareRoll = 0;
    this.jumpscareFovOffset = 0;
    this.bloodSplatter = 0;
    this.bloodLife = 0;
    this.bloodPoints.visible = false;
    if (this.camera.fov !== this.baseFov) {
      this.camera.fov = this.baseFov;
      this.camera.updateProjectionMatrix();
    }
    if (this.horrorPass) {
      this.horrorPass.uniforms['uChromatic'].value = 0.0018;
    }
  }

  public setScreen(screen: GameScreen) {
    this.screen = screen;
    if (screen === 'menu') {
      this.scenarioEpoch += 1;
      this.exitPointerLock();
      this.clearEntities(true);
      this.resetJumpscareEffects();
      if (this.menuSilhouette) this.menuSilhouette.root.visible = true;
      this.doorTarget = 0.72;
      this.doorOpenRatio = 0.72;
      this.env.applyTheme('rust', 'none', 1);
      this.audio.setElevatorMotor(false);
      this.audio.setBlackoutBuzz(false);
      this.playerPos.set(0, 1.62, 0.55);
      this.yaw = 0;
      this.pitch = -0.02;
    } else if (screen === 'paused') {
      this.exitPointerLock();
      this.audio.setElevatorMotor(false);
    } else if (screen === 'playing') {
      if (this.menuSilhouette) this.menuSilhouette.root.visible = false;
    } else if (screen === 'gameover' || screen === 'victory') {
      this.scenarioEpoch += 1;
      this.exitPointerLock();
      this.audio.setElevatorMotor(false);
      this.audio.setBlackoutBuzz(false);
    }
    this.pushHud(true);
  }

  public startNewGame(mode: GameMode, startFloor?: number) {
    this.audio.unlock();
    this.scenarioEpoch += 1;
    this.clearEntities(true);
    this.resetJumpscareEffects();
    if (this.menuSilhouette) this.menuSilhouette.root.visible = false;
    this.mode = mode;
    this.floor = startFloor ?? (mode === 'story' ? 50 : -1);
    this.maxFloors = 1;
    this.integrity = 2;
    this.survivedCount = mode === 'story' ? Math.max(0, 50 - this.floor) : 0;
    this.alarmCooldown = 0;
    this.alarmTimer = 0;
    this.blackoutTimer = 0;
    this.cabFlickerTimer = 0;
    this.jamProgress = 0;
    this.chainsawBreachActive = false;
    this.chainsawBreachProgress = 0;
    this.env.setChainsawBreach(false, 0);
    this.insideCabGraceTimer = 0;
    this.punishmentNextRide = false;
    this.audio.setBlackoutBuzz(false);
    this.playerPos.set(0, 1.62, 0.35);
    this.yaw = 0;
    this.pitch = -0.02;
    this.flashlightOn = true;
    this.flashlight.intensity = 4.6;
    this.screen = 'playing';

    this.beginRidePhase();
    this.pushHud(true);
  }

  private getDifficultyLevel(): number {
    return this.mode === 'story'
      ? Math.max(1, 51 - this.floor)
      : 50 + this.survivedCount;
  }

  private disposeDebrisItem(d: SeveredDebrisItem) {
    if (d.inHand) {
      this.hands.holdAnchor.remove(d.mesh);
      if (this.heldDebris === d) this.heldDebris = null;
    } else {
      this.scene.remove(d.mesh);
    }
    this.scene.remove(d.puddle);
    d.mesh.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        (obj as THREE.Mesh).geometry.dispose();
      }
    });
    d.puddle.geometry.dispose();
    d.stumpMat.dispose();
    d.puddleMat.dispose();
    d.ownerDispose?.();
  }

  private clearEntities(includePassengers = false) {
    this.chainsawBreachActive = false;
    this.chainsawBreachProgress = 0;
    this.env.setChainsawBreach(false, 0);

    if (this.severedDebris.length > 0) {
      const keep: SeveredDebrisItem[] = [];
      for (const d of this.severedDebris) {
        // Keep held item & cab-floor severed trophies across floors unless resetting entire game or already thrown out!
        if (!includePassengers && (d.inHand || (!d.thrown && d.mesh.position.z > -1.35 && keep.length < 3))) {
          keep.push(d);
        } else {
          this.disposeDebrisItem(d);
        }
      }
      this.severedDebris = keep;
    }

    if (this.activeEntity) {
      this.scene.remove(this.activeEntity.root);
      if (this.activeEntity.severedPart === 'none') {
        this.activeEntity.dispose();
      }
      this.activeEntity = null;
    }
    if (this.secondaryEntity) {
      this.scene.remove(this.secondaryEntity.root);
      this.secondaryEntity.dispose();
      this.secondaryEntity = null;
    }
    if (this.extraEntities.length > 0) {
      for (const ex of this.extraEntities) {
        this.scene.remove(ex.root);
        ex.dispose();
      }
      this.extraEntities = [];
    }
    if (this.mirrorGhost) {
      this.scene.remove(this.mirrorGhost.root);
      this.mirrorGhost.dispose();
      this.mirrorGhost = null;
    }
    if (includePassengers && this.ridingPassengers.length > 0) {
      for (const p of this.ridingPassengers) {
        this.scene.remove(p.root);
        p.dispose();
      }
      this.ridingPassengers = [];
    }
  }

  private hasFloorDebrisInCab(): boolean {
    return this.severedDebris.some((d) => !d.inHand && !d.thrown && d.mesh.position.z > -1.35);
  }

  public pickupOrThrowDebris() {
    if (this.screen !== 'playing' || this.phase === 'jumpscare') return;
    this.audio.unlock();

    if (this.heldDebris) {
      const d = this.heldDebris;
      this.scene.attach(d.mesh);
      d.mesh.traverse((obj) => obj.layers.set(0));
      d.mesh.scale.setScalar(1.0);
      _vec3A.set(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
      d.mesh.position.copy(this.playerPos).addScaledVector(_vec3A, 0.52);
      d.vel.copy(_vec3A).multiplyScalar(11.5);
      d.vel.y += 2.1;
      d.angVel.set(11, 9, -8);
      d.inHand = false;
      d.thrown = true;
      d.grounded = false;
      this.heldDebris = null;
      this.hands.triggerThrow();
      this.playerBody.triggerAction('throw');
      this.audio.playThrowWhoosh();
      this.showBanner(`${d.label} otib yuborildi!`, 'neutral', 1.4);
      this.pushHud(true);
      return;
    }

    const floorItem = this.severedDebris.find((d) => !d.inHand && !d.thrown && d.mesh.position.z > -1.35);
    if (!floorItem) return;

    this.hands.holdAnchor.add(floorItem.mesh);
    floorItem.mesh.traverse((obj) => obj.layers.set(3));
    floorItem.mesh.position.set(0, 0, 0);
    floorItem.mesh.rotation.set(0.2, 0.3, 0);
    floorItem.mesh.scale.setScalar(0.42);
    floorItem.inHand = true;
    floorItem.grounded = true;
    this.heldDebris = floorItem;
    this.hands.triggerPickup();
    this.playerBody.triggerAction('pickup');
    this.audio.playFleshImpact();
    this.showBanner(`${floorItem.label} qo‘lga olindi — [G] yoki tugma bilan oting!`, 'safe', 2.2);
    this.pushHud(true);
  }

  private triggerBloodSpray(originX: number, originY: number, originZ: number) {
    const attr = this.bloodPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
    const arr = attr.array as Float32Array;
    for (let i = 0; i < 56; i++) {
      const i3 = i * 3;
      arr[i3] = originX + (Math.random() - 0.5) * 0.24;
      arr[i3 + 1] = originY + (Math.random() - 0.5) * 0.22;
      arr[i3 + 2] = originZ + (Math.random() - 0.5) * 0.14;
      this.bloodVelocities[i3] = (Math.random() - 0.5) * 2.6;
      this.bloodVelocities[i3 + 1] = 0.6 + Math.random() * 2.2;
      this.bloodVelocities[i3 + 2] = 1.4 + Math.random() * 2.8;
    }
    attr.needsUpdate = true;
    this.bloodLife = 1.55;
    this.bloodPoints.visible = true;
    (this.bloodPoints.material as THREE.PointsMaterial).opacity = 0.94;
  }

  private crushAndSeverJammedPart() {
    const ent = this.activeEntity;
    if (!ent) return;

    let part: 'arm' | 'head' = ent.jamPart;
    if (part === 'arm' && ent.rightArm.children.length === 0 && ent.headPivot.children.length > 0) {
      part = 'head';
    }

    const targetObj = part === 'head' ? ent.headPivot : ent.rightArm;
    if (targetObj.children.length > 0) {
      this.scene.attach(targetObj);

      const stumpMat = new THREE.MeshStandardMaterial({
        color: 0x6b0404,
        roughness: 0.14,
        metalness: 0.06,
      });

      const limbStump = new THREE.Mesh(
        new THREE.SphereGeometry(part === 'head' ? 0.095 : 0.058, 10, 8),
        stumpMat,
      );
      limbStump.scale.set(1, 0.55, 1);
      targetObj.add(limbStump);

      const torsoStump = new THREE.Mesh(
        new THREE.CylinderGeometry(part === 'head' ? 0.075 : 0.048, part === 'head' ? 0.09 : 0.056, 0.08, 10),
        stumpMat,
      );
      if (part === 'head') {
        torsoStump.position.set(0, 0.72, 0);
      } else {
        torsoStump.position.set(0.23, 0.56, 0);
        torsoStump.rotation.z = -Math.PI / 2;
      }
      ent.torsoPivot.add(torsoStump);

      const puddleMat = new THREE.MeshStandardMaterial({
        color: 0x450303,
        roughness: 0.07,
        metalness: 0.2,
        transparent: true,
        opacity: 0.92,
      });
      const puddle = new THREE.Mesh(new THREE.CircleGeometry(0.14, 16), puddleMat);
      puddle.rotation.x = -Math.PI / 2;
      puddle.position.set(
        THREE.MathUtils.clamp(targetObj.position.x, -0.75, 0.75),
        0.015,
        THREE.MathUtils.clamp(targetObj.position.z + 0.35, -0.95, 0.6),
      );
      puddle.scale.setScalar(0.3);
      this.scene.add(puddle);

      this.severedDebris.push({
        label: part === 'head' ? 'Uzilgan Bosh' : 'Uzilgan Qo‘l',
        mesh: targetObj,
        vel: new THREE.Vector3((Math.random() - 0.5) * 0.9, 1.1, 1.85 + Math.random() * 0.8),
        angVel: new THREE.Vector3(
          (Math.random() - 0.5) * 9,
          (Math.random() - 0.5) * 8,
          (Math.random() - 0.5) * 9,
        ),
        puddle,
        stumpMat,
        puddleMat,
        ownerDispose: () => ent.dispose(),
        grounded: false,
        inHand: false,
        thrown: false,
      });
    }

    ent.severedPart = part;
    ent.stunTimer = 2.0;
    ent.aiState = 'stalk';
    ent.targetZ = -4.5;

    this.chainsawBreachActive = false;
    this.chainsawBreachProgress = 0;
    this.env.setChainsawBreach(false, 0);

    this.bloodSplatter = 1.0;
    this.cameraShake = 0.88;
    this.cabFlickerTimer = Math.max(this.cabFlickerTimer, 0.95);
    this.triggerBloodSpray(0, part === 'head' ? 1.42 : 1.18, -1.16);
    this.env.triggerSparks();
    this.audio.playSeverCrunchAndSplat();
    this.showBanner(
      part === 'head'
        ? 'MAHLUQNING BOSHI UZILIB LIFTGA TUSHDI! [G] BILAN OLIB OTING!'
        : 'MAHLUQNING QO‘LI UZILIB LIFTGA TUSHDI! [G] BILAN OLIB OTING!',
      'danger',
      2.9,
    );
  }

  private showBanner(text: string, tone: HudState['statusTone'], duration = 3.0) {
    this.statusBanner = text;
    this.statusTone = tone;
    this.statusBannerTimer = duration;
    this.pushHud(true);
  }

  private beginRidePhase() {
    this.scenarioEpoch += 1;
    const epoch = this.scenarioEpoch;
    this.clearEntities(false);
    this.phase = 'riding';
    this.doorTarget = 0;
    this.phaseTimer = 0;
    this.jamProgress = 0;
    this.insideCabGraceTimer = 0;
    this.blackoutTimer = 0;
    this.cabFlickerTimer = 0;
    this.audio.setBlackoutBuzz(false);

    const level = this.getDifficultyLevel();
    this.rideDuration = 2.4 + Math.min(1.5, level * 0.035);
    this.audio.setElevatorMotor(true, 1);

    const floorLabel =
      this.floor < 0
        ? `B${Math.abs(this.floor)}`
        : this.floor < 10
          ? `0${this.floor}`
          : `${this.floor}`;
    this.env.floorDisplay.update(floorLabel, '#ef4444', 'down');
    this.showBanner(`${this.floor}-qavatga tushilmoqda...`, 'neutral', 2.4);

    // Random elevator drop malfunction or distant scream on ride
    const malfChance = Math.min(0.62, 0.22 + level * 0.008);
    if (this.punishmentNextRide || (level >= 3 && Math.random() < malfChance)) {
      this.punishmentNextRide = false;
      window.setTimeout(() => {
        if (!this.disposed && epoch === this.scenarioEpoch && this.screen === 'playing' && this.phase === 'riding') {
          this.triggerElevatorDropMalfunction();
        }
      }, 950);
    } else if (Math.random() < 0.38) {
      window.setTimeout(() => {
        if (!this.disposed && epoch === this.scenarioEpoch && this.screen === 'playing') {
          this.audio.playDistantScream();
        }
      }, 1100);
    }
  }

  private triggerElevatorDropMalfunction() {
    this.cabDropOffset = 0.22;
    this.cameraShake = 0.65;
    this.cabFlickerTimer = 1.6;
    this.alarmTimer = 1.2;
    this.env.triggerSparks();
    this.audio.playSparkZap();
    this.audio.playDoorSlam();
    this.env.floorDisplay.update('ERR', '#ff1111', 'down');
    this.showBanner('LIFT SHAXTASIDA NOSOZLIK!', 'danger', 1.8);
  }

  private beginArrivalAndObserve() {
    this.scenarioEpoch += 1;
    const epoch = this.scenarioEpoch;
    const level = this.getDifficultyLevel();
    const cabHasRoom = this.ridingPassengers.length < CAB_SLOTS.length;
    const scenario = this.director.generateFloor(this.floor, level, cabHasRoom);
    this.currentScenario = scenario;

    const floorLabel =
      this.floor < 0
        ? `B${Math.abs(this.floor)}`
        : this.floor < 10
          ? `0${this.floor}`
          : `${this.floor}`;
    this.env.floorDisplay.update(floorLabel, scenario.corridorTheme === 'abyss' ? '#ff2222' : '#f59e0b', 'none');
    this.env.applyTheme(scenario.corridorTheme, scenario.anomaly, level);

    this.audio.setElevatorMotor(false);
    this.audio.playArrivalDing();
    this.audio.playDoorSound(true);

    this.phase = 'opening';
    this.phaseTimer = 0;
    this.doorTarget = 1;
    this.insideCabGraceTimer = 0;
    this.observeLimit = Math.max(4.4, 9.6 - level * 0.1);

    // Spawn floor entity & paired ambush / wall-smash / apartment-door swarm
    if (scenario.entityKind) {
      const ent = createHorrorEntity(scenario.entityKind);
      this.activeEntity = ent;
      this.scene.add(ent.root);

      if (!scenario.isDangerous) {
        const slot = CAB_SLOTS[this.ridingPassengers.length % CAB_SLOTS.length];
        ent.aiState = 'enter_cab';
        ent.root.position.set(0.06, 0, -7.2 - Math.random() * 2.0);
        ent.cabSlotX = slot[0];
        ent.cabSlotZ = slot[1];
      } else {
        this.configureDangerousEntity(ent, scenario, epoch);

        // Ambush Behind Human: terrified human SPRINTS straight into the elevator cab while monster chases behind!
        if (scenario.ambushBehindHuman && scenario.decoyHumanKind) {
          const decoy = createHorrorEntity(scenario.decoyHumanKind);
          const slot = CAB_SLOTS[this.ridingPassengers.length % CAB_SLOTS.length];
          decoy.aiState = 'enter_cab';
          decoy.emotionState = 'hurried';
          decoy.emotionTimer = 5.0;
          decoy.cabSlotX = slot[0];
          decoy.cabSlotZ = slot[1];
          decoy.root.position.set(ent.root.position.x >= 0 ? -0.18 : 0.18, 0, -5.2);
          this.scene.add(decoy.root);
          this.secondaryEntity = decoy;
        }

        // Extra flanking monsters bursting out of unexpected apartment doors along the corridor!
        if (scenario.extraMonsters && scenario.extraMonsters.length > 0) {
          scenario.extraMonsters.forEach((mKind, idx) => {
            const ex = createHorrorEntity(mKind);
            ex.speed = Math.min(2.8, 1.05 + level * 0.038);
            ex.root.position.set(idx % 2 === 0 ? -3.4 : 3.4, 0, -8.5 - idx * 4.5);
            ex.aiState = 'idle';
            ex.targetZ = -1.42;
            this.scene.add(ex.root);
            this.extraEntities.push(ex);

            const doorIdx = (idx * 3 + Math.floor(Math.random() * 4)) % this.env.ajarDoors.length;
            window.setTimeout(() => {
              if (!this.disposed && epoch === this.scenarioEpoch && this.screen === 'playing' && (this.phase === 'observing' || this.phase === 'opening')) {
                const portal = this.env.burstApartmentDoor(doorIdx);
                this.audio.playDoorBurst();
                this.cameraShake = Math.max(this.cameraShake, 0.36);
                ex.root.position.set(portal.x, 0, portal.z);
                ex.aiState = 'side_ambush';
                this.audio.playEntitySpatialSound(ex.soundStyle, ex.root.position);
              }
            }, 950 + idx * 750);
          });
        }
      }
    }

    // Mirror haunt behind player
    if (scenario.anomaly === 'mirror_haunt' || (scenario.isDangerous && Math.random() < 0.28)) {
      const ghost = createHorrorEntity('oyna_arvohi');
      ghost.aiState = 'mirror_only';
      ghost.root.position.set(0.08, 0, 1.02);
      ghost.root.rotation.y = Math.PI;
      this.scene.add(ghost.root);
      this.mirrorGhost = ghost;
    }

    // Blackout inside cab scare
    if (scenario.anomaly === 'blackout_cab' && scenario.isDangerous) {
      window.setTimeout(() => {
        if (!this.disposed && epoch === this.scenarioEpoch && this.screen === 'playing' && this.phase === 'observing') {
          this.triggerBlackoutInsideScare(epoch);
        }
      }, 1450);
    }

    this.showBanner(
      scenario.entityKind && (isFriendlyHuman(scenario.entityKind) || scenario.ambushBehindHuman)
        ? `${this.floor}-qavat · Yo‘lovchi kelmoqda, orqasini tekshiring!`
        : `${this.floor}-qavat · Yo‘lak va yon eshiklarni kuzating!`,
      'neutral',
      2.6,
    );
  }

  private configureDangerousEntity(ent: EntityInstance, scenario: FloorScenario, epoch: number) {
    const jKind = this.director.pickJumpscare();
    const speedScale = Math.min(3.15, 1.18 + scenario.level * 0.04);
    ent.speed = speedScale;

    if (scenario.ambushBehindHuman) {
      ent.root.position.set(Math.random() < 0.5 ? 0.34 : -0.34, 0, -10.8 - Math.random() * 2.5);
      ent.aiState =
        ent.kind === 'emaklovchi'
          ? 'crawl'
          : ent.kind === 'shift_parazit'
            ? 'ceiling_stalk'
            : ent.kind === 'suyak_yirtqich'
              ? 'blink_lunge'
              : ent.kind === 'qonli_qoshtirnoq'
                ? 'stagger_charge'
                : 'stalk';
      ent.targetZ = -1.4;
      window.setTimeout(() => {
        if (!this.disposed && epoch === this.scenarioEpoch && this.screen === 'playing' && this.phase === 'observing' && this.activeEntity === ent) {
          if (ent.kind !== 'shift_parazit') ent.aiState = 'sprint';
          else ent.speed = speedScale * 2.1;
          this.audio.playEntitySpatialSound(ent.soundStyle, ent.root.position);
        }
      }, 1650);
    } else if (scenario.breachEvent === 'wall_smash' || ent.kind === 'devor_yirtqich') {
      // Monster waits behind corridor concrete wall, then SMASHES straight through the wall!
      const side: -1 | 1 = Math.random() < 0.5 ? -1 : 1;
      ent.root.position.set(side * 3.5, 0, side === -1 ? -7.2 : -11.4);
      ent.aiState = 'idle';
      ent.targetZ = -1.4;
      window.setTimeout(() => {
        if (!this.disposed && epoch === this.scenarioEpoch && this.screen === 'playing' && (this.phase === 'observing' || this.phase === 'opening') && this.activeEntity === ent) {
          const hole = this.env.triggerWallSmash(side);
          this.audio.playWallSmash();
          this.cameraShake = 0.78;
          this.cabFlickerTimer = Math.max(this.cabFlickerTimer, 1.4);
          ent.root.position.set(hole.x, 0, hole.z);
          ent.aiState = 'side_ambush';
          this.showBanner('DEVOR BUZILDI! MAHLUQ YO‘LAKKA OTILDI!', 'danger', 2.4);
        }
      }, 850);
    } else if (scenario.breachEvent === 'side_doors' || ent.kind === 'uydan_chiquvchi') {
      // Bursts violently out of a random apartment door!
      const doorIdx = Math.floor(Math.random() * 6);
      ent.root.position.set(3.6, 0, -9.5);
      ent.aiState = 'idle';
      ent.targetZ = -1.4;
      window.setTimeout(() => {
        if (!this.disposed && epoch === this.scenarioEpoch && this.screen === 'playing' && (this.phase === 'observing' || this.phase === 'opening') && this.activeEntity === ent) {
          const portal = this.env.burstApartmentDoor(doorIdx);
          this.audio.playDoorBurst();
          this.cameraShake = 0.45;
          ent.root.position.set(portal.x, 0, portal.z);
          ent.aiState = 'side_ambush';
          this.audio.playEntitySpatialSound(ent.soundStyle, ent.root.position);
          this.showBanner('XONA ESHIGI BUZILIB MAHLUQ CHIQDI!', 'danger', 2.2);
        }
      }, 750);
    } else if (ent.kind === 'motopila_qotil') {
      ent.root.position.set(0.12, 0, -11.5);
      ent.aiState = 'sprint';
      ent.speed = speedScale * 1.15;
      ent.targetZ = -1.48;
      this.audio.playChainsawRoar(1.0);
    } else if (ent.kind === 'suyak_yirtqich') {
      ent.root.position.set(0.15, 0, -14.2);
      ent.aiState = 'blink_lunge';
      ent.targetZ = -1.35;
      this.cabFlickerTimer = Math.max(this.cabFlickerTimer, 2.4);
    } else if (ent.kind === 'shift_parazit') {
      ent.root.position.set((Math.random() - 0.5) * 0.45, 0, -13.5);
      ent.aiState = 'ceiling_stalk';
      ent.targetZ = -1.35;
    } else if (ent.kind === 'qonli_qoshtirnoq') {
      ent.root.position.set(-0.18, 0, -12.2);
      ent.aiState = 'stagger_charge';
      ent.targetZ = -1.38;
    } else if (ent.kind === 'niqobli_egizak') {
      ent.root.position.set(0.04, 0, -6.5);
      ent.aiState = 'approach_disguised';
      ent.targetZ = -1.15;
    } else if (jKind === 'door_face') {
      ent.root.position.set(0, 0, -1.65);
      ent.aiState = 'stalk';
      ent.targetZ = -1.35;
      window.setTimeout(() => {
        if (!this.disposed && epoch === this.scenarioEpoch && this.screen === 'playing' && this.phase === 'observing') {
          this.audio.playJumpscareSting('door_face');
          this.cameraShake = 0.42;
        }
      }, 280);
    } else if (jKind === 'corridor_sprint' || ent.kind === 'emaklovchi') {
      ent.root.position.set((Math.random() - 0.5) * 0.8, 0, -21);
      ent.aiState = ent.kind === 'emaklovchi' ? 'crawl' : 'stalk';
      ent.targetZ = -1.45;
      window.setTimeout(() => {
        if (!this.disposed && epoch === this.scenarioEpoch && this.screen === 'playing' && this.phase === 'observing' && this.activeEntity === ent) {
          ent.aiState = 'sprint';
          this.audio.playEntitySpatialSound(ent.soundStyle, ent.root.position);
        }
      }, 1350);
    } else if (ent.kind === 'qiyshiq_bosh') {
      ent.root.position.set(-0.2, 0, -9.8);
      ent.aiState = 'freeze_stare';
      ent.targetZ = -1.45;
    } else {
      ent.root.position.set((Math.random() - 0.5) * 0.7, 0, -11.5 - Math.random() * 5);
      ent.aiState = 'stalk';
      ent.targetZ = -1.4;
    }

    if (scenario.level >= 5) {
      this.cabFlickerTimer = 2.0;
    }
  }

  private triggerBlackoutInsideScare(epoch: number) {
    this.blackoutTimer = 0.85;
    this.audio.setBlackoutBuzz(true);
    this.audio.playSparkZap();
    this.env.triggerSparks();

    window.setTimeout(() => {
      if (this.disposed || epoch !== this.scenarioEpoch || this.screen !== 'playing' || this.phase !== 'observing') {
        this.audio.setBlackoutBuzz(false);
        return;
      }
      this.audio.setBlackoutBuzz(false);
      if (this.activeEntity) {
        this.activeEntity.root.position.set(-0.25, 0, -0.35);
        this.activeEntity.aiState = 'inside_cab';
        this.insideCabGraceTimer = 1.9;
      }
      this.audio.playJumpscareSting();
      this.cameraShake = 0.55;
      this.showBanner('ICHKARIDA MAHLUQ BOR! SIGNAL YOKI YOPISH!', 'danger', 2.4);
    }, 850);
  }

  public pressPanelButton(id: PanelButtonId) {
    if (this.screen !== 'playing') return;
    this.audio.unlock();
    this.audio.playButtonClick();

    // Animate 3D player hand reaching out to press the panel button + depress the 3D button
    const btn = this.env.panelButtons.find((b) => b.id === id);
    if (btn) {
      this.camera.updateMatrixWorld();
      btn.mesh.getWorldPosition(_vec3A);
      this.camera.worldToLocal(_vec3A);
      this.hands.triggerButtonPress(_vec3A);
      this.playerBody.triggerAction('press');

      window.setTimeout(() => {
        if (!this.disposed) btn.mesh.position.z = btn.restX - 0.014;
      }, 110);
      window.setTimeout(() => {
        if (!this.disposed) btn.mesh.position.z = btn.restX;
      }, 280);
    } else {
      this.hands.triggerButtonPress();
      this.playerBody.triggerAction('press');
    }

    if (id === 'alarm') {
      if (this.alarmCooldown > 0) {
        this.showBanner(`Signal qayta yuklanmoqda (${Math.ceil(this.alarmCooldown)}s)`, 'warning', 1.4);
        return;
      }
      this.alarmTimer = 2.0;
      this.alarmCooldown = 8.5;
      this.audio.playAlarmBell();

      if (this.mirrorGhost) {
        this.scene.remove(this.mirrorGhost.root);
        this.mirrorGhost.dispose();
        this.mirrorGhost = null;
      }
      if (this.chainsawBreachActive) {
        this.chainsawBreachActive = false;
        this.chainsawBreachProgress = 0;
        this.env.setChainsawBreach(false, 0);
        if (this.activeEntity) {
          this.activeEntity.stunTimer = 2.0;
          this.activeEntity.aiState = 'stalk';
        }
      }
      if (this.activeEntity && this.activeEntity.aiState === 'inside_cab') {
        // Signal blasts the intruder back out into the corridor!
        this.insideCabGraceTimer = 0;
        this.activeEntity.root.position.set(0, 0, -5.5);
        this.activeEntity.aiState = 'stalk';
        this.activeEntity.stunTimer = 1.6;
      }
      for (const ex of this.extraEntities) {
        ex.stunTimer = 1.8;
      }
      if (this.phase === 'jammed') {
        this.jamProgress = Math.max(0, this.jamProgress - 0.5);
        this.phase = 'closing';
        this.doorTarget = 0;
        this.audio.playDoorSound(false);
      }
      this.showBanner('FAVQULODDA SIGNAL! Mahluqlar qo‘rqitildi.', 'warning', 2.0);
      this.pushHud(true);
      return;
    }

    if (id === 'open') {
      if (this.phase === 'closing' || this.phase === 'jammed') {
        this.phase = 'observing';
        this.doorTarget = 1;
        this.jamProgress = 0;
        this.chainsawBreachActive = false;
        this.chainsawBreachProgress = 0;
        this.env.setChainsawBreach(false, 0);
        this.audio.playDoorSound(true);
        this.showBanner('Eshiklar qayta ochildi.', 'neutral', 1.5);
      }
      return;
    }

    // Cannot decide during riding
    if (this.phase === 'riding' || this.phase === 'jumpscare') return;

    const scenario = this.currentScenario;
    if (!scenario) return;

    if (id === 'close') {
      // If chainsaw killer is sawing through closed doors, mashing close slams steel onto its arm/head!
      if (this.chainsawBreachActive && this.activeEntity) {
        this.jamProgress += 0.36;
        this.audio.playDoorSlam();
        this.env.triggerSparks();
        this.cameraShake = 0.42;
        if (this.jamProgress >= 1) {
          this.jamProgress = 0;
          this.activeEntity.jamPart = Math.random() < 0.5 ? 'arm' : 'head';
          this.crushAndSeverJammedPart();
        }
        return;
      }

      // Player slams door to block danger!
      if (this.phase === 'jammed') {
        // Mashing close crushes and severs the monster's trapped hand or head!
        this.jamProgress += 0.34;
        this.doorTarget = Math.max(0.04, 0.22 - this.jamProgress * 0.17);
        this.audio.playDoorSlam();
        this.env.triggerSparks();
        this.cameraShake = 0.32;
        if (this.jamProgress >= 1) {
          this.jamProgress = 0;
          this.phase = 'closing';
          this.doorTarget = 0;
          this.crushAndSeverJammedPart();
        }
        return;
      }

      // Check for Door-Jam (monster shoves hand or head into the closing elevator doors!)
      const level = this.getDifficultyLevel();
      if (
        scenario.isDangerous &&
        this.activeEntity &&
        this.activeEntity.kind !== 'motopila_qotil' &&
        this.phase === 'observing' &&
        this.doorOpenRatio > 0.38 &&
        (this.activeEntity.kind === 'eshik_qoli' ||
          this.activeEntity.root.position.z > -5.5 ||
          (level >= 2 && Math.random() < 0.55))
      ) {
        const jamPart: 'arm' | 'head' =
          this.activeEntity.rightArm.children.length === 0 || Math.random() < 0.5
            ? 'head'
            : 'arm';
        this.phase = 'jammed';
        this.phaseTimer = 0;
        this.doorTarget = 0.22;
        this.jamProgress = 0.12;
        this.activeEntity.jamPart = jamPart;
        this.activeEntity.aiState = 'door_jam';
        this.audio.playJumpscareSting();
        this.cameraShake = 0.48;
        this.showBanner(
          jamPart === 'head'
            ? 'MAHLUQ BOSHINI TIQIB OLDI! QISIB UZISH UCHUN YOPISHNI BOSING!'
            : 'MAHLUQ QO‘LINI TIQIB OLDI! QISIB UZISH UCHUN YOPISHNI BOSING!',
          'danger',
          2.8,
        );
        return;
      }

      this.phase = 'closing';
      this.doorTarget = 0;
      this.audio.playDoorSound(false);

      if (!scenario.isDangerous) {
        // Harsh false-alarm penalty on harder difficulty
        this.punishmentNextRide = true;
        this.alarmCooldown = Math.max(this.alarmCooldown, 4.5);
        if (level >= 5) {
          this.cameraShake = 0.45;
          this.env.triggerSparks();
          this.audio.playSparkZap();
        }
        this.showBanner('XATO! Xavfsiz qavatni yopdingiz — lift zararlandi!', 'warning', 2.6);
      } else {
        // Monster gets pushed outside & lunges up against the closing door glass window!
        this.insideCabGraceTimer = 0;
        if (this.activeEntity) {
          if (this.activeEntity.root.position.z > -1.46) {
            this.activeEntity.root.position.z = -1.46;
          }
          this.activeEntity.aiState =
            this.activeEntity.kind === 'niqobli_egizak' ? 'morph_reveal' : 'sprint';
          this.activeEntity.speed = 2.4;
          this.activeEntity.targetZ = -1.46;
        }
        this.showBanner('Xavf to‘sildi! Eshik yopilmoqda...', 'safe', 1.8);
      }
      return;
    }

    if (id === 'next') {
      // Player declares floor SAFE and proceeds!
      if (scenario.isDangerous) {
        if (this.activeEntity?.kind === 'niqobli_egizak') {
          this.activeEntity.aiState = 'morph_reveal';
        }
        // Ambush! Player trusted a dangerous floor (or missed the monster behind the human)!
        this.triggerMonsterCatch(
          scenario.ambushBehindHuman
            ? `${scenario.description} liftga bostirib kirdi!`
            : `${scenario.description} sizni lift ichida tutib oldi!`,
        );
        return;
      }

      // Normal human (man, woman, or child) boards and STAYS inside the cab all the way to floor 50!
      if (this.activeEntity && isFriendlyHuman(this.activeEntity.kind)) {
        const passenger = this.activeEntity;
        this.activeEntity = null;
        passenger.aiState = 'ride_cab';
        passenger.boarded = true;
        passenger.root.position.set(passenger.cabSlotX, 0, passenger.cabSlotZ);
        this.ridingPassengers.push(passenger);
        this.showBanner(
          `${passenger.label} liftga chiqdi (Liftda: ${this.ridingPassengers.length})`,
          'safe',
          2.2,
        );
      } else {
        this.showBanner('Qavat xavfsiz · Keyingi qavatga o‘tilmoqda', 'safe', 1.8);
      }

      this.phase = 'closing';
      this.doorTarget = 0;
      this.audio.playDoorSound(false);
    }
  }

  private triggerMonsterCatch(reason: string) {
    if (this.phase === 'jumpscare') return;
    this.phase = 'jumpscare';
    this.jumpscareTimer = 1.45;
    this.integrity -= 1;
    this.jumpscareWasLethal = this.integrity <= 0;
    this.deathReason = reason;
    this.cameraShake = 0.95;

    if (!this.activeEntity) {
      this.activeEntity = createHorrorEntity('soya_odam');
      this.scene.add(this.activeEntity.root);
    }
    const ent = this.activeEntity;

    const jKind: JumpscareKind =
      ent.kind === 'suyak_yirtqich'
        ? 'skull_lunge'
        : ent.kind === 'shift_parazit'
          ? 'ceiling_drop'
          : ent.kind === 'qonli_qoshtirnoq'
            ? 'cleaver_ambush'
            : ent.kind === 'niqobli_egizak'
              ? 'face_morph'
              : ent.kind === 'oyna_arvohi'
                ? 'mirror_behind'
                : ent.kind === 'eshik_qoli'
                  ? 'door_jam'
                  : this.director.pickJumpscare();

    this.activeJumpscare = jKind;
    this.audio.playJumpscareSting(jKind);

    ent.aiState = 'inside_cab';
    for (const c of ent.hiddenClaws) c.visible = true;
    if (ent.jawPivot && ent.kind === 'niqobli_egizak') ent.jawPivot.position.y = -0.14;
    for (const e of ent.eyes) {
      e.color.setHex(0xff0000);
      e.emissive.setHex(0xff0000);
      e.emissiveIntensity = 5.2;
    }

    const dist = jKind === 'ceiling_drop' ? -0.68 : jKind === 'cleaver_ambush' ? -0.88 : -0.74;
    const lateral = jKind === 'cleaver_ambush' ? 0.16 : 0;
    _vec3A.set(lateral, 0, dist).applyAxisAngle(_vec3B.set(0, 1, 0), this.yaw);
    ent.root.position.set(this.playerPos.x + _vec3A.x, 0, this.playerPos.z + _vec3A.z);
    ent.root.lookAt(this.playerPos.x, 0, this.playerPos.z);

    if (jKind === 'ceiling_drop') {
      this.pitch = 0.28; // Yank camera upward to see parasite dropping from ceiling!
      ent.torsoPivot.position.y = 2.45;
    } else if (jKind === 'skull_lunge') {
      ent.torsoPivot.position.y = 0.72; // Start crouched then explode upward
      this.pitch = -0.05;
    } else if (jKind === 'cleaver_ambush') {
      this.yaw += 0.18;
      ent.rightArm.rotation.x = -2.45; // Raise cleaver overhead before slash
    }

    this.pushHud(true);
  }

  private completeFloor() {
    this.survivedCount += 1;
    if (this.mode === 'story' && this.floor <= 1) {
      this.setScreen('victory');
      this.callbacks.onVictory(1);
      return;
    }
    this.floor -= 1;
    this.beginRidePhase();
  }

  private updatePlayerMovement(dt: number) {
    if (this.screen !== 'playing' || this.phase === 'jumpscare') return;

    const fwdX = -Math.sin(this.yaw);
    const fwdZ = -Math.cos(this.yaw);
    const rightX = Math.cos(this.yaw);
    const rightZ = -Math.sin(this.yaw);

    let moveF = 0;
    let moveR = 0;
    if (this.keys['KeyW'] || this.keys['ArrowUp']) moveF += 1;
    if (this.keys['KeyS'] || this.keys['ArrowDown']) moveF -= 1;
    if (this.keys['KeyD'] || this.keys['ArrowRight']) moveR += 1;
    if (this.keys['KeyA'] || this.keys['ArrowLeft']) moveR -= 1;

    moveF += -this.joystickVec.y;
    moveR += this.joystickVec.x;

    const len = Math.hypot(moveF, moveR);
    this.playerWalkFactor = len > 0.05 ? Math.min(1, len) : 0;
    if (len > 0.05) {
      const scale = Math.min(1, len) / len;
      moveF *= scale;
      moveR *= scale;
      const speed = 2.15 * dt;
      this.playerPos.x += (fwdX * moveF + rightX * moveR) * speed;
      this.playerPos.z += (fwdZ * moveF + rightZ * moveR) * speed;
      this.walkBob += dt * 10;
    }

    // Clamp inside elevator cab walls (player cannot walk out into the lethal shaft/corridor)
    this.playerPos.x = THREE.MathUtils.clamp(this.playerPos.x, -0.92, 0.92);
    this.playerPos.z = THREE.MathUtils.clamp(this.playerPos.z, -0.9, 0.95);
    this.playerPos.y = 1.62 + Math.sin(this.walkBob) * (len > 0.05 ? 0.025 : 0.004);
  }

  private updateRaycast() {
    if (this.screen !== 'playing') {
      this.hoveredControl = null;
      return;
    }
    this.raycaster.setFromCamera(this.centerNDC, this.camera);
    const hits = this.raycaster.intersectObjects(this.env.hitBoxes, false);
    const nextHover = hits.length > 0 ? (hits[0].object.userData.buttonId as PanelButtonId) : null;
    if (nextHover !== this.hoveredControl) {
      this.hoveredControl = nextHover;
      for (const b of this.env.panelButtons) {
        b.glowMat.emissiveIntensity = b.id === nextHover ? 3.2 : 1.3;
      }
      this.pushHud(true);
    }
  }

  private updateSimulation(dt: number) {
    this.elapsed += dt;
    this.env.updateParticles(dt, this.elapsed);
    if (this.horrorPass) {
      this.horrorPass.uniforms['uTime'].value = this.elapsed;
    }

    if (this.statusBannerTimer > 0) {
      this.statusBannerTimer -= dt;
      if (this.statusBannerTimer <= 0) this.statusBanner = null;
    }

    if (this.alarmCooldown > 0) this.alarmCooldown = Math.max(0, this.alarmCooldown - dt);
    if (this.alarmTimer > 0) this.alarmTimer = Math.max(0, this.alarmTimer - dt);
    if (this.blackoutTimer > 0) this.blackoutTimer = Math.max(0, this.blackoutTimer - dt);
    if (this.cabFlickerTimer > 0) this.cabFlickerTimer = Math.max(0, this.cabFlickerTimer - dt);
    if (this.cameraShake > 0) this.cameraShake = Math.max(0, this.cameraShake - dt * 1.4);
    if (this.bloodSplatter > 0) this.bloodSplatter = Math.max(0, this.bloodSplatter - dt * 0.13);
    this.cabDropOffset = THREE.MathUtils.damp(this.cabDropOffset, 0, 8, dt);

    // Update 3D blood droplet burst particles
    if (this.bloodLife > 0) {
      this.bloodLife = Math.max(0, this.bloodLife - dt);
      const attr = this.bloodPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
      const arr = attr.array as Float32Array;
      for (let i = 0; i < 56; i++) {
        const i3 = i * 3;
        this.bloodVelocities[i3 + 1] -= 9.8 * dt;
        arr[i3] += this.bloodVelocities[i3] * dt;
        arr[i3 + 1] = Math.max(0.02, arr[i3 + 1] + this.bloodVelocities[i3 + 1] * dt);
        arr[i3 + 2] = THREE.MathUtils.clamp(arr[i3 + 2] + this.bloodVelocities[i3 + 2] * dt, -1.35, 1.1);
      }
      attr.needsUpdate = true;
      (this.bloodPoints.material as THREE.PointsMaterial).opacity = Math.min(0.92, this.bloodLife * 0.85);
      if (this.bloodLife <= 0) {
        this.bloodPoints.visible = false;
      }
    }

    // Update severed monster limbs/heads tumbling inside cab OR hurled as projectiles down corridor!
    for (const d of this.severedDebris) {
      if (d.inHand) continue;
      if (!d.grounded) {
        d.vel.y -= 9.8 * dt;
        const maxZ = d.thrown && this.doorOpenRatio >= 0.35 ? -26.0 : -1.04;
        const nextX = d.mesh.position.x + d.vel.x * dt;
        const nextZ = d.mesh.position.z + d.vel.z * dt;
        d.mesh.position.x = THREE.MathUtils.clamp(
          nextX,
          d.mesh.position.z < -1.25 ? -1.6 : -0.92,
          d.mesh.position.z < -1.25 ? 1.6 : 0.92,
        );
        d.mesh.position.y += d.vel.y * dt;
        d.mesh.position.z = THREE.MathUtils.clamp(nextZ, maxZ, 0.85);
        d.mesh.rotation.x += d.angVel.x * dt;
        d.mesh.rotation.y += d.angVel.y * dt;
        d.mesh.rotation.z += d.angVel.z * dt;

        // Check bounce against closed elevator door!
        if (d.thrown && this.doorOpenRatio < 0.35 && nextZ <= -1.04) {
          if (this.chainsawBreachActive && this.activeEntity) {
            this.chainsawBreachActive = false;
            this.chainsawBreachProgress = 0;
            this.env.setChainsawBreach(false, 0);
            this.activeEntity.stunTimer = 2.2;
            this.activeEntity.aiState = 'stalk';
            this.audio.playFleshImpact();
            this.showBanner(`${d.label} matopila hujumini to‘xtatdi!`, 'safe', 2.0);
          } else {
            this.audio.playDoorSlam();
          }
          d.vel.z = Math.abs(d.vel.z) * 0.38;
        }

        // Check thrown projectile collision against dangerous monsters!
        if (d.thrown) {
          const targets = [this.activeEntity, this.secondaryEntity, ...this.extraEntities];
          for (const target of targets) {
            if (!target || !target.isDangerous) continue;
            const dx = d.mesh.position.x - target.root.position.x;
            const dz = d.mesh.position.z - target.root.position.z;
            if (dx * dx + dz * dz < 0.85 && d.mesh.position.y < 2.3) {
              target.stunTimer = 2.4;
              target.root.position.z = Math.max(target.root.position.z - 1.4, -24);
              this.audio.playFleshImpact();
              this.triggerBloodSpray(target.root.position.x, 1.3, target.root.position.z);
              if (this.chainsawBreachActive && target.kind === 'motopila_qotil') {
                this.chainsawBreachActive = false;
                this.chainsawBreachProgress = 0;
                this.env.setChainsawBreach(false, 0);
              }
              d.vel.set((Math.random() - 0.5) * 1.4, 1.2, 0.8);
              this.showBanner(`${d.label} ${target.label}ga tegdi — mahluq to‘xtatildi!`, 'safe', 2.2);
              break;
            }
          }
        }

        if (d.mesh.position.y <= 0.11) {
          d.mesh.position.y = 0.11;
          d.vel.y = -d.vel.y * 0.32;
          d.vel.x *= 0.6;
          d.vel.z *= 0.6;
          d.angVel.multiplyScalar(0.5);
          if (Math.abs(d.vel.y) < 0.35) {
            d.grounded = true;
          }
        }
      }
      if (!d.thrown) {
        const nextScale = THREE.MathUtils.lerp(d.puddle.scale.x, 3.1, Math.min(1, dt * 1.4));
        d.puddle.scale.setScalar(nextScale);
        d.puddle.position.x = THREE.MathUtils.lerp(
          d.puddle.position.x,
          THREE.MathUtils.clamp(d.mesh.position.x, -0.78, 0.78),
          Math.min(1, dt * 2.5),
        );
        d.puddle.position.z = THREE.MathUtils.lerp(
          d.puddle.position.z,
          THREE.MathUtils.clamp(d.mesh.position.z, -0.95, 0.75),
          Math.min(1, dt * 2.5),
        );
      }
    }

    // Menu live background showcase (matching the gritty elevator + right panel + corridor silhouette)
    if (this.screen === 'menu') {
      this.env.updateDoors(0.46, 0);
      this.env.updateCeilingLights(this.elapsed, 0.9, false, false);
      if (this.menuSilhouette) {
        this.menuSilhouette.root.position.set(0.08, 0, -9.5);
        this.menuSilhouette.update(dt, this.elapsed, true, false);
      }
      this.camera.position.set(
        -0.14 + Math.sin(this.elapsed * 0.22) * 0.08,
        1.52 + Math.sin(this.elapsed * 0.45) * 0.02,
        0.58,
      );
      this.camera.lookAt(0.16, 1.38, -2.5);
      return;
    }

    if (this.screen !== 'playing') return;

    this.updatePlayerMovement(dt);

    // Update all passengers riding inside the elevator cab (they stay with player down to floor 1!)
    for (const p of this.ridingPassengers) {
      p.update(dt, this.elapsed, false, this.alarmTimer > 0);
    }

    // Smooth door spring movement
    const doorSpeed = this.phase === 'closing' ? 2.5 : 1.6;
    this.doorOpenRatio = THREE.MathUtils.damp(
      this.doorOpenRatio,
      this.doorTarget,
      doorSpeed * 3.2,
      dt,
    );
    this.env.updateDoors(this.doorOpenRatio, this.phase === 'jammed' || this.chainsawBreachActive ? 1 : 0);

    // Chainsaw piercing through closed elevator doors!
    if (this.chainsawBreachActive) {
      this.chainsawBreachProgress += dt * 0.24;
      this.chainsawSoundCooldown -= dt;
      if (this.chainsawSoundCooldown <= 0) {
        this.audio.playChainsawRoar(0.85);
        this.chainsawSoundCooldown = 0.78;
      }
      this.env.setChainsawBreach(true, this.chainsawBreachProgress);
      this.cameraShake = Math.max(this.cameraShake, 0.24);
      if (this.chainsawBreachProgress >= 1) {
        this.chainsawBreachActive = false;
        this.chainsawBreachProgress = 0;
        this.env.setChainsawBreach(false, 0);
        this.triggerMonsterCatch('Matopilali Qotil lift eshigini teshib ichkariga bostirib kirdi!');
      }
    }

    // Elevator riding vibration & phase transitions
    let rideShake = 0;
    if (this.phase === 'riding') {
      this.phaseTimer += dt;
      rideShake = 0.012;
      if (this.phaseTimer >= this.rideDuration) {
        this.beginArrivalAndObserve();
      }
    } else if (this.phase === 'opening') {
      this.phaseTimer += dt;
      if (this.doorOpenRatio > 0.88 || this.phaseTimer > 1.25) {
        this.phase = 'observing';
        this.phaseTimer = 0;
      }
    } else if (this.phase === 'observing') {
      this.phaseTimer += dt;

      // Update active entity AI & spatial audio
      if (this.activeEntity) {
        const ent = this.activeEntity;
        _vec3A.set(0, 0, -1).applyQuaternion(this.camera.quaternion);
        _vec3B.copy(ent.root.position).sub(this.camera.position).normalize();
        const lookingAtEntity = _vec3A.dot(_vec3B) > 0.78;

        const wasBoarded = ent.boarded;
        ent.update(dt, this.elapsed, lookingAtEntity, this.alarmTimer > 0);
        if (!wasBoarded && ent.boarded && isFriendlyHuman(ent.kind)) {
          this.showBanner(`${ent.label} liftga kirdi · PASTGA ▼ tugmasini bosing`, 'safe', 2.4);
        }

        if (ent.kind === 'qora_soya_tuman') {
          for (const node of this.env.corridorLights) {
            if (node.fixtureGroup.position.z < ent.root.position.z + 1.5) {
              node.extinguished = true;
            }
          }
        }

        if (ent.soundCooldown <= 0) {
          this.audio.playEntitySpatialSound(ent.soundStyle, ent.root.position);
          ent.soundCooldown = ent.aiState === 'sprint' || ent.aiState === 'side_ambush' ? 0.55 : 1.6 + Math.random() * 1.2;
        }

        if (ent.isDangerous && this.doorOpenRatio > 0.35 && ent.stunTimer <= 0) {
          if (ent.aiState === 'inside_cab') {
            this.insideCabGraceTimer -= dt;
            if (this.insideCabGraceTimer <= 0) {
              this.triggerMonsterCatch(`${ent.label} chiroq o‘chganda lift ichida hujum qildi!`);
            }
          } else if (ent.kind === 'motopila_qotil' && ent.root.position.z >= -1.55) {
            // Slams doors & starts piercing through steel!
            this.phase = 'closing';
            this.doorTarget = 0;
            this.chainsawBreachActive = true;
            this.chainsawBreachProgress = 0.08;
            this.chainsawSoundCooldown = 0;
            ent.aiState = 'chainsaw_saw';
            this.showBanner('MATOPILALI QOTIL ESHIKNI TESHMOQDA! SIGNAL YOKI YOPISHNI BOSING!', 'danger', 3.0);
          } else if (ent.aiState === 'approach_disguised' && ent.root.position.z >= -1.25) {
            ent.aiState = 'morph_reveal';
            this.triggerMonsterCatch(`${ent.label} yuzi yorilib ochilib hujum qildi!`);
          } else if (ent.aiState !== 'approach_disguised' && ent.root.position.z >= -1.42) {
            this.triggerMonsterCatch(`${ent.label} lift ichiga bostirib kirdi!`);
          }
        }
      }

      // Update chased human passenger trying to escape inside the cab!
      if (this.secondaryEntity) {
        const sec = this.secondaryEntity;
        sec.update(dt, this.elapsed, true, this.alarmTimer > 0);
        if (isFriendlyHuman(sec.kind) && sec.boarded) {
          this.secondaryEntity = null;
          sec.aiState = 'ride_cab';
          this.ridingPassengers.push(sec);
          this.showBanner(`${sec.label} liftga kirdi! Orqasidagi mahluqqa qarshi ESHIKNI YOPING!`, 'warning', 2.4);
        }
      }

      // Update extra flanking monsters bursting from apartment doors
      for (const ex of this.extraEntities) {
        if (ex.aiState === 'idle') continue;
        ex.update(dt, this.elapsed, false, this.alarmTimer > 0);
        if (ex.soundCooldown <= 0) {
          this.audio.playEntitySpatialSound(ex.soundStyle, ex.root.position);
          ex.soundCooldown = 1.1;
        }
        if (ex.isDangerous && this.doorOpenRatio > 0.35 && ex.stunTimer <= 0 && ex.root.position.z >= -1.42) {
          const idx = this.extraEntities.indexOf(ex);
          if (idx >= 0) this.extraEntities.splice(idx, 1);
          if (this.activeEntity) {
            this.scene.remove(this.activeEntity.root);
            if (this.activeEntity.severedPart === 'none') this.activeEntity.dispose();
          }
          this.activeEntity = ex;
          this.triggerMonsterCatch(`${ex.label} yon eshikdan chiqib liftga bostirib kirdi!`);
          break;
        }
      }

      if (this.currentScenario?.isDangerous && this.phaseTimer > this.observeLimit) {
        this.triggerMonsterCatch(
          `${this.currentScenario.description} juda uzoq kutganingizdan foydalanib hujum qildi!`,
        );
      }
    } else if (this.phase === 'closing') {
      this.phaseTimer += dt;
      // If a chased human is right at the doorway threshold as door closes, pull them safely into cab!
      if (this.secondaryEntity && isFriendlyHuman(this.secondaryEntity.kind) && this.secondaryEntity.root.position.z >= -2.1) {
        const savedHuman = this.secondaryEntity;
        this.secondaryEntity = null;
        savedHuman.aiState = 'ride_cab';
        savedHuman.boarded = true;
        savedHuman.root.position.set(savedHuman.cabSlotX, 0, savedHuman.cabSlotZ);
        this.ridingPassengers.push(savedHuman);
        this.showBanner(`${savedHuman.label} so‘nggi lahzada liftga kirib oldi!`, 'safe', 2.2);
      }

      if (this.activeEntity && this.currentScenario?.isDangerous) {
        this.activeEntity.update(dt, this.elapsed, true, this.alarmTimer > 0);
        if (this.activeEntity.kind === 'motopila_qotil' && this.activeEntity.severedPart === 'none' && this.activeEntity.stunTimer <= 0 && !this.chainsawBreachActive && this.doorOpenRatio < 0.28) {
          this.chainsawBreachActive = true;
          this.chainsawBreachProgress = 0.08;
          this.chainsawSoundCooldown = 0;
          this.activeEntity.aiState = 'chainsaw_saw';
          this.showBanner('MATOPILALI QOTIL YOPIQ ESHIKNI TESHMOQDA! SIGNAL YOKI YOPISH!', 'danger', 3.0);
        } else if (this.activeEntity.severedPart === 'none' && !this.chainsawBreachActive) {
          if (this.activeEntity.root.position.z > -1.46) {
            this.activeEntity.root.position.z = -1.46;
          }
          this.activeEntity.root.position.x = THREE.MathUtils.lerp(
            this.activeEntity.root.position.x,
            this.floor % 2 === 0 ? -0.2 : 0.2,
            Math.min(1, dt * 6),
          );
          if (this.activeEntity.kind === 'shift_parazit') {
            this.activeEntity.torsoPivot.position.y = 1.92;
          }
        }
      }
      if (!this.chainsawBreachActive && this.doorOpenRatio < 0.035) {
        this.doorOpenRatio = 0;
        this.audio.playDoorSlam();
        this.completeFloor();
      }
    } else if (this.phase === 'jammed') {
      this.phaseTimer += dt;
      if (this.activeEntity) {
        this.activeEntity.update(dt, this.elapsed, true, this.alarmTimer > 0);
      }
      if (this.phaseTimer > 4.0) {
        this.triggerMonsterCatch('Eshikni yopishga ulgurmadingiz!');
      }
    } else if (this.phase === 'jumpscare') {
      this.jumpscareTimer -= dt;
      const progress = THREE.MathUtils.clamp(1 - this.jumpscareTimer / 1.45, 0, 1);

      if (this.horrorPass) {
        this.horrorPass.uniforms['uChromatic'].value = 0.015 * (1 - progress * 0.65);
      }

      if (this.activeEntity) {
        const ent = this.activeEntity;
        if (this.activeJumpscare === 'skull_lunge') {
          // Explosive upward crouch-spring + dual bone-scythe thrust + wide mandible snap
          const lunge = Math.min(1, progress * 3.8);
          ent.torsoPivot.position.y = THREE.MathUtils.lerp(0.72, 1.32, lunge);
          ent.torsoPivot.rotation.x = THREE.MathUtils.lerp(0.45, -0.08, lunge);
          ent.leftArm.rotation.x = -1.65 + Math.sin(this.elapsed * 36) * 0.25;
          ent.rightArm.rotation.x = -1.65 - Math.sin(this.elapsed * 36) * 0.25;
          ent.headPivot.rotation.z = Math.sin(this.elapsed * 52) * 0.34;
          if (ent.jawPivot) ent.jawPivot.rotation.x = 0.85 + Math.sin(this.elapsed * 40) * 0.2;
          this.jumpscareRoll = Math.sin(this.elapsed * 38) * 0.14;
          this.jumpscareFovOffset = -12 * Math.sin(Math.min(Math.PI, progress * 4.5));
          this.cabFlickerTimer = 0.4;
        } else if (this.activeJumpscare === 'ceiling_drop') {
          // Drops straight down from ceiling onto player's face while 6 hooked legs thrash!
          const drop = Math.min(1, progress * 4.4);
          ent.torsoPivot.position.y = THREE.MathUtils.lerp(2.45, 1.48, drop * drop);
          ent.torsoPivot.rotation.x = THREE.MathUtils.lerp(Math.PI * 0.52, Math.PI * 0.18, drop);
          this.pitch = THREE.MathUtils.lerp(0.28, -0.1, Math.min(1, progress * 2.8));
          ent.headPivot.rotation.y = Math.sin(this.elapsed * 46) * 0.36;
          if (ent.jawPivot) ent.jawPivot.rotation.x = 0.72 + Math.cos(this.elapsed * 42) * 0.22;
          for (let i = 0; i < ent.extraParts.length; i++) {
            ent.extraParts[i].rotation.y = Math.sin(this.elapsed * 28 + i) * 0.75;
          }
          this.jumpscareRoll = Math.cos(this.elapsed * 34) * 0.18;
          this.jumpscareFovOffset = 10 * Math.sin(Math.min(Math.PI, progress * 4.2));
        } else if (this.activeJumpscare === 'cleaver_ambush') {
          // Heavy side-ambush: lifts massive cleaver then slams it down with brutal screen tilt!
          const slash = THREE.MathUtils.clamp((progress - 0.12) * 3.6, 0, 1);
          ent.rightArm.rotation.x = THREE.MathUtils.lerp(-2.55, -0.35, slash * slash);
          ent.leftArm.rotation.x = -1.35 + Math.sin(this.elapsed * 26) * 0.25;
          ent.torsoPivot.rotation.z = THREE.MathUtils.lerp(-0.22, 0.24, slash);
          ent.headPivot.rotation.z = Math.sin(this.elapsed * 34) * 0.26;
          if (ent.jawPivot) ent.jawPivot.rotation.x = 0.8;
          if (ent.extraParts[0]) ent.extraParts[0].rotation.z = -1.15 + Math.sin(this.elapsed * 38) * 0.3;
          this.jumpscareRoll = THREE.MathUtils.lerp(0.22, -0.24, slash) + Math.sin(this.elapsed * 32) * 0.06;
          this.jumpscareFovOffset = -10 * slash;
        } else {
          // Dynamic choreography for all other jumpscares (head thrash, arm reach, FOV punch)
          ent.headPivot.rotation.z = Math.sin(this.elapsed * 45) * 0.28;
          ent.leftArm.rotation.x = -1.35 + Math.sin(this.elapsed * 24) * 0.28;
          ent.rightArm.rotation.x = -1.35 - Math.sin(this.elapsed * 24) * 0.28;
          if (ent.jawPivot) ent.jawPivot.rotation.x = 0.72 + Math.sin(this.elapsed * 30) * 0.15;
          this.jumpscareRoll = Math.sin(this.elapsed * 30) * 0.11;
          this.jumpscareFovOffset = -8 * Math.sin(Math.min(Math.PI, progress * 3.5));
        }

        if (Math.abs(this.camera.fov - (this.baseFov + this.jumpscareFovOffset)) > 0.2) {
          this.camera.fov = this.baseFov + this.jumpscareFovOffset;
          this.camera.updateProjectionMatrix();
        }
      }

      if (this.jumpscareTimer <= 0) {
        this.blackoutTimer = 0;
        this.cabFlickerTimer = 0;
        this.alarmTimer = 0;
        this.insideCabGraceTimer = 0;
        this.activeJumpscare = null;
        this.jumpscareRoll = 0;
        this.jumpscareFovOffset = 0;
        if (this.camera.fov !== this.baseFov) {
          this.camera.fov = this.baseFov;
          this.camera.updateProjectionMatrix();
        }
        if (this.horrorPass) {
          this.horrorPass.uniforms['uChromatic'].value = 0.0018;
        }
        this.audio.setBlackoutBuzz(false);

        if (this.jumpscareWasLethal) {
          this.setScreen('gameover');
          this.callbacks.onGameOver(this.deathReason, this.floor);
        } else {
          // Survived with 1 less Integrity — slam doors & advance!
          this.clearEntities(false);
          this.doorTarget = 0;
          this.doorOpenRatio = 0;
          this.audio.playDoorSlam();
          this.showBanner(`ZARAR! Himoya: ${this.integrity}/${this.maxIntegrity}`, 'danger', 2.5);
          this.completeFloor();
        }
      }
    }

    // Heartbeat & drone tension based on threat distance and active phase
    let dangerLevel = 0;
    if (this.phase === 'jumpscare') {
      dangerLevel = 1.0;
    } else if (this.phase === 'jammed') {
      dangerLevel = 0.95;
    } else if (this.phase === 'closing' && this.currentScenario?.isDangerous) {
      dangerLevel = 0.72;
    } else if (this.currentScenario?.isDangerous && this.activeEntity && this.phase === 'observing') {
      const dist = Math.abs(this.activeEntity.root.position.z - this.playerPos.z);
      dangerLevel = THREE.MathUtils.clamp(1 - dist / 18, 0.22, 1.0);
    }
    this.audio.updateHeartbeat(this.elapsed, dangerLevel);

    // Apply camera transform + shake + jumpscare roll
    const totalShake = this.cameraShake * 0.06 + rideShake;
    this.camera.position.set(
      this.playerPos.x + (Math.random() - 0.5) * totalShake,
      this.playerPos.y - this.cabDropOffset + (Math.random() - 0.5) * totalShake,
      this.playerPos.z,
    );
    _euler.set(
      this.pitch + (Math.random() - 0.5) * totalShake * 0.8,
      this.yaw + (Math.random() - 0.5) * totalShake * 0.8,
      this.jumpscareRoll,
      'YXZ',
    );
    this.camera.quaternion.setFromEuler(_euler);
    this.hands.update(
      dt,
      this.elapsed,
      this.playerWalkFactor,
      this.screen === 'playing' && this.phase !== 'jumpscare',
    );
    this.playerBody.update(
      dt,
      this.elapsed,
      this.playerPos.x,
      this.playerPos.z,
      this.yaw,
      this.pitch,
      this.playerWalkFactor,
      this.screen === 'playing' && this.phase !== 'jumpscare',
    );

    this.audio.updateListener(this.camera);
    this.env.updateCeilingLights(
      this.elapsed,
      this.cabFlickerTimer,
      this.alarmTimer > 0,
      this.blackoutTimer > 0,
    );
    this.updateRaycast();

    if (this.elapsed - this.lastHudPush > 0.08) {
      this.pushHud(false);
    }
  }

  private pushHud(force: boolean) {
    if (!force && this.elapsed - this.lastHudPush < 0.07) return;
    this.lastHudPush = this.elapsed;

    let dangerPulse = 0;
    if (this.currentScenario?.isDangerous && this.activeEntity && this.phase === 'observing') {
      dangerPulse = THREE.MathUtils.clamp(
        1 - Math.abs(this.activeEntity.root.position.z) / 14,
        0,
        1,
      );
    }

    this.callbacks.onHudUpdate({
      floor: this.floor,
      maxFloors: this.maxFloors,
      mode: this.mode,
      phase: this.phase,
      integrity: this.integrity,
      maxIntegrity: this.maxIntegrity,
      flashlightOn: this.flashlightOn,
      alarmCooldown: this.alarmCooldown,
      alarmActive: this.alarmTimer > 0,
      doorOpenRatio: this.doorOpenRatio,
      hoveredControl: this.hoveredControl,
      statusBanner: this.statusBanner,
      statusTone: this.statusTone,
      pointerLocked: this.pointerLocked,
      dangerPulse,
      deathReason: this.deathReason,
      jumpscareFlash: this.phase === 'jumpscare' && this.jumpscareTimer > 1.0,
      survivedCount: this.survivedCount,
      passengerCount: this.ridingPassengers.length,
      jamProgress: this.jamProgress,
      jamPart: this.activeEntity?.jamPart,
      bloodSplatter: this.bloodSplatter,
      canPickupDebris: !this.heldDebris && this.hasFloorDebrisInCab(),
      holdingDebrisLabel: this.heldDebris?.label ?? null,
      chainsawBreach: this.chainsawBreachActive,
      chainsawProgress: this.chainsawBreachProgress,
    });
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = () => {
    if (this.disposed) return;
    const rawDt = this.clock.getDelta();
    const dt = Math.min(rawDt, 0.05);

    this.updateSimulation(dt);

    if (this.isSoftwareGl || !this.composer) {
      this.renderer.render(this.scene, this.camera);
    } else {
      this.composer.render();
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private startLoop() {
    this.clock.start();
    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  public dispose() {
    this.disposed = true;
    this.scenarioEpoch += 1;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onWindowBlur);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    document.removeEventListener('mousemove', this.onMouseMove);
    this.renderer.domElement.removeEventListener('mousedown', this.onCanvasClick);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLost);

    this.clearEntities(true);
    this.scene.remove(this.bloodPoints);
    this.bloodPoints.geometry.dispose();
    (this.bloodPoints.material as THREE.Material).dispose();
    if (this.menuSilhouette) {
      this.scene.remove(this.menuSilhouette.root);
      this.menuSilhouette.dispose();
    }
    this.composer?.dispose();
    this.hands.dispose();
    this.playerBody.dispose();
    this.env.dispose();
    this.audio.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
