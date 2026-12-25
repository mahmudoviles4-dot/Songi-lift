export type GameScreen = 'menu' | 'playing' | 'paused' | 'gameover' | 'victory';

export type GameMode = 'story' | 'endless';

export type ElevatorPhase =
  | 'riding'
  | 'opening'
  | 'observing'
  | 'closing'
  | 'jammed'
  | 'jumpscare';

export type EntityKind =
  | 'oddiy_yolovchi'
  | 'ayol_yolovchi'
  | 'bola_yolovchi'
  | 'keksa_yolovchi'
  | 'soya_odam'
  | 'qiyshiq_bosh'
  | 'yuzsiz_kuzatuvchi'
  | 'emaklovchi'
  | 'eshik_qoli'
  | 'niqobli_egizak'
  | 'oyna_arvohi'
  | 'tebranuvchi_shakl'
  | 'qonli_shifokor'
  | 'kop_kozli'
  | 'qichqiruvchi_ayol'
  | 'lift_mexanigi'
  | 'qora_soya_tuman'
  | 'suyak_yirtqich'
  | 'shift_parazit'
  | 'qonli_qoshtirnoq'
  | 'motopila_qotil'
  | 'devor_yirtqich'
  | 'uydan_chiquvchi';

export type AnomalyKind =
  | 'none'
  | 'blood_floor'
  | 'inverted_gravity_bulbs'
  | 'infinite_corridor'
  | 'mirror_haunt'
  | 'blackout_cab'
  | 'whispering_doors';

export type JumpscareKind =
  | 'door_face'
  | 'corridor_sprint'
  | 'door_jam'
  | 'blackout_inside'
  | 'face_morph'
  | 'mirror_behind'
  | 'elevator_drop'
  | 'skull_lunge'
  | 'ceiling_drop'
  | 'cleaver_ambush'
  | 'chainsaw_breach'
  | 'wall_smash'
  | 'side_door_ambush';

export interface FloorScenario {
  floor: number;
  level: number;
  isDangerous: boolean;
  entityKind: EntityKind | null;
  extraMonsters?: EntityKind[];
  ambushBehindHuman?: boolean;
  decoyHumanKind?: EntityKind;
  breachEvent?: 'none' | 'wall_smash' | 'side_doors' | 'chainsaw_door';
  anomaly: AnomalyKind;
  corridorTheme: 'rust' | 'morgue' | 'asylum' | 'abyss';
  description: string;
  threatHint: string;
}

export interface GameSettings {
  masterVolume: number;
  sfxVolume: number;
  musicVolume: number;
  sensitivity: number;
  graphicsQuality: 'high' | 'balanced';
  touchControls: 'auto' | 'on' | 'off';
  invertY: boolean;
}

export interface GameSaveData {
  currentFloor: number;
  endlessUnlocked: boolean;
  bestEndlessFloor: number;
  totalSurvivedFloors: number;
}

export interface HudState {
  floor: number;
  maxFloors: number;
  mode: GameMode;
  phase: ElevatorPhase;
  integrity: number;
  maxIntegrity: number;
  flashlightOn: boolean;
  alarmCooldown: number;
  alarmActive: boolean;
  doorOpenRatio: number; // 0 = closed, 1 = open
  hoveredControl: string | null;
  statusBanner: string | null;
  statusTone: 'neutral' | 'warning' | 'danger' | 'safe';
  pointerLocked: boolean;
  dangerPulse: number;
  deathReason: string;
  jumpscareFlash: boolean;
  survivedCount: number;
  passengerCount: number;
  jamProgress: number; // > 0 when monster holds door open
  jamPart?: 'arm' | 'head';
  bloodSplatter: number; // 0..1 blood splatter intensity on camera lens
  canPickupDebris: boolean;
  holdingDebrisLabel: string | null;
  chainsawBreach: boolean;
  chainsawProgress: number; // 0..1 saw progress cutting through elevator door
}

export const DEFAULT_SETTINGS: GameSettings = {
  masterVolume: 0.85,
  sfxVolume: 0.9,
  musicVolume: 0.75,
  sensitivity: 1.0,
  graphicsQuality: 'high',
  touchControls: 'auto',
  invertY: false,
};
