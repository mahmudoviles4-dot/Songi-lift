import * as THREE from 'three';
import { EntitySoundStyle } from './entities';
import { GameSettings, JumpscareKind } from './types';

const _listenerFwd = new THREE.Vector3();
const _listenerUp = new THREE.Vector3();

function makeDistortionCurve(amount: number): Float32Array<ArrayBuffer> {
  const samples = 1024;
  const buffer = new ArrayBuffer(samples * 4);
  const curve = new Float32Array(buffer);
  const deg = Math.PI / 180;
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / samples - 1;
    curve[i] = ((3 + amount) * x * 20 * deg) / (Math.PI + amount * Math.abs(x));
  }
  return curve;
}

export class HorrorAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;

  private noiseBuffer: AudioBuffer | null = null;
  private motorSource: AudioBufferSourceNode | null = null;
  private motorGain: GainNode | null = null;
  private motorOsc: OscillatorNode | null = null;

  private droneGain: GainNode | null = null;
  private droneFilter: BiquadFilterNode | null = null;
  private droneTensionGain: GainNode | null = null;
  private buzzGain: GainNode | null = null;

  private heartbeatDrive: GainNode | null = null;
  private heartbeatFilter: BiquadFilterNode | null = null;

  private stoppables: { stop: () => void }[] = [];

  private initialized = false;
  private settings: GameSettings;
  private lastHeartbeat = 0;

  constructor(settings: GameSettings) {
    this.settings = { ...settings };
  }

  public unlock() {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    this.ctx = ctx;

    this.masterGain = ctx.createGain();
    this.sfxGain = ctx.createGain();
    this.musicGain = ctx.createGain();

    this.sfxGain.connect(this.masterGain);
    this.musicGain.connect(this.masterGain);
    this.masterGain.connect(ctx.destination);

    // Pre-generate 3-second white/pink noise buffer
    const len = ctx.sampleRate * 3;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + white * 0.099046;
      b1 = 0.963 * b1 + white * 0.2965164;
      b2 = 0.57 * b2 + white * 1.0526913;
      data[i] = (b0 + b1 + b2 + white * 0.1848) * 0.18;
    }
    this.noiseBuffer = buf;

    this.startAmbientBed();
    this.applySettings(this.settings);
    this.initialized = true;
  }

  public applySettings(s: GameSettings) {
    this.settings = { ...s };
    if (!this.ctx || !this.masterGain || !this.sfxGain || !this.musicGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(s.masterVolume, now, 0.05);
    this.sfxGain.gain.setTargetAtTime(s.sfxVolume, now, 0.05);
    this.musicGain.gain.setTargetAtTime(s.musicVolume, now, 0.05);
  }

  private startAmbientBed() {
    if (!this.ctx || !this.musicGain || !this.sfxGain || !this.noiseBuffer) return;
    const ctx = this.ctx;

    // 1. Deep Low-Frequency Atmospheric Horror Drone Bus (Filter -> Warm Saturation -> Music)
    this.droneGain = ctx.createGain();
    this.droneGain.gain.value = 0.44;

    this.droneFilter = ctx.createBiquadFilter();
    this.droneFilter.type = 'lowpass';
    this.droneFilter.frequency.value = 135;
    this.droneFilter.Q.value = 2.6;

    const droneShaper = ctx.createWaveShaper();
    droneShaper.curve = makeDistortionCurve(4.5);
    droneShaper.oversample = '2x';

    this.droneGain.connect(this.droneFilter);
    this.droneFilter.connect(droneShaper);
    droneShaper.connect(this.musicGain);

    // Slow breathing filter LFO (0.065 Hz)
    const filterLfo = ctx.createOscillator();
    filterLfo.type = 'sine';
    filterLfo.frequency.value = 0.065;
    const filterLfoDepth = ctx.createGain();
    filterLfoDepth.gain.value = 45;
    filterLfo.connect(filterLfoDepth);
    filterLfoDepth.connect(this.droneFilter.frequency);
    filterLfo.start();
    this.stoppables.push(filterLfo);

    // Slow eerie pitch drift LFO (0.11 Hz)
    const pitchLfo = ctx.createOscillator();
    pitchLfo.type = 'sine';
    pitchLfo.frequency.value = 0.11;
    const pitchLfoDepth = ctx.createGain();
    pitchLfoDepth.gain.value = 14; // cents
    pitchLfo.connect(pitchLfoDepth);
    pitchLfo.start();
    this.stoppables.push(pitchLfo);

    // Sub-bass & abyssal layers (32.7Hz C1, 34.2Hz beating, 49Hz G1, 65.4Hz C2)
    const baseVoices: { freq: number; type: OscillatorType; gain: number; drift: boolean }[] = [
      { freq: 32.7, type: 'sine', gain: 0.34, drift: false },
      { freq: 34.2, type: 'sine', gain: 0.24, drift: true },
      { freq: 49.0, type: 'triangle', gain: 0.18, drift: false },
      { freq: 65.4, type: 'sawtooth', gain: 0.14, drift: true },
    ];
    for (const v of baseVoices) {
      const osc = ctx.createOscillator();
      osc.type = v.type;
      osc.frequency.value = v.freq;
      if (v.drift) pitchLfoDepth.connect(osc.detune);
      const g = ctx.createGain();
      g.gain.value = v.gain;
      osc.connect(g);
      g.connect(this.droneGain);
      osc.start();
      this.stoppables.push(osc);
    }

    // Dissonant minor-second / tritone tension voice (swells with danger!)
    this.droneTensionGain = ctx.createGain();
    this.droneTensionGain.gain.value = 0.04;
    this.droneTensionGain.connect(this.droneGain);
    for (const freq of [69.3, 92.5]) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = freq;
      pitchLfoDepth.connect(osc.detune);
      const g = ctx.createGain();
      g.gain.value = 0.45;
      osc.connect(g);
      g.connect(this.droneTensionGain);
      osc.start();
      this.stoppables.push(osc);
    }

    // Hollow subterranean elevator-shaft rumble (bandpass pink noise)
    const rumbleSrc = ctx.createBufferSource();
    rumbleSrc.buffer = this.noiseBuffer;
    rumbleSrc.loop = true;
    const rumbleFilter = ctx.createBiquadFilter();
    rumbleFilter.type = 'bandpass';
    rumbleFilter.frequency.value = 76;
    rumbleFilter.Q.value = 2.8;
    const rumbleGain = ctx.createGain();
    rumbleGain.gain.value = 0.18;
    rumbleSrc.connect(rumbleFilter);
    rumbleFilter.connect(rumbleGain);
    rumbleGain.connect(this.droneGain);
    rumbleSrc.start();
    this.stoppables.push(rumbleSrc);

    // 2. Distorted Heartbeat Bus (Drive -> WaveShaper Overdrive -> Punch Filter -> SFX)
    this.heartbeatDrive = ctx.createGain();
    this.heartbeatDrive.gain.value = 1.0;

    const hbShaper = ctx.createWaveShaper();
    hbShaper.curve = makeDistortionCurve(28);
    hbShaper.oversample = '4x';

    this.heartbeatFilter = ctx.createBiquadFilter();
    this.heartbeatFilter.type = 'lowpass';
    this.heartbeatFilter.frequency.value = 260;
    this.heartbeatFilter.Q.value = 1.6;

    const hbOutGain = ctx.createGain();
    hbOutGain.gain.value = 0.72;

    this.heartbeatDrive.connect(hbShaper);
    hbShaper.connect(this.heartbeatFilter);
    this.heartbeatFilter.connect(hbOutGain);
    hbOutGain.connect(this.sfxGain);

    // 3. Fluorescent electrical 60Hz buzz inside elevator
    this.buzzGain = ctx.createGain();
    this.buzzGain.gain.value = 0.035;
    const buzzOsc = ctx.createOscillator();
    buzzOsc.type = 'sawtooth';
    buzzOsc.frequency.value = 120;
    const buzzFilter = ctx.createBiquadFilter();
    buzzFilter.type = 'bandpass';
    buzzFilter.frequency.value = 240;
    buzzFilter.Q.value = 3;
    buzzOsc.connect(buzzFilter);
    buzzFilter.connect(this.buzzGain);
    this.buzzGain.connect(this.sfxGain);
    buzzOsc.start();
    this.stoppables.push(buzzOsc);

    // 4. Elevator motor loop (modulated when riding)
    this.motorGain = ctx.createGain();
    this.motorGain.gain.value = 0.02;
    const mFilter = ctx.createBiquadFilter();
    mFilter.type = 'lowpass';
    mFilter.frequency.value = 160;
    this.motorSource = ctx.createBufferSource();
    this.motorSource.buffer = this.noiseBuffer;
    this.motorSource.loop = true;
    this.motorSource.connect(mFilter);
    mFilter.connect(this.motorGain);
    this.motorGain.connect(this.sfxGain);
    this.motorSource.start();
    this.stoppables.push(this.motorSource);

    this.motorOsc = ctx.createOscillator();
    this.motorOsc.type = 'triangle';
    this.motorOsc.frequency.value = 54;
    const mOscGain = ctx.createGain();
    mOscGain.gain.value = 0.45;
    this.motorOsc.connect(mOscGain);
    mOscGain.connect(this.motorGain);
    this.motorOsc.start();
    this.stoppables.push(this.motorOsc);
  }

  public setElevatorMotor(active: boolean, intensity = 1) {
    if (!this.ctx || !this.motorGain || !this.motorOsc) return;
    const now = this.ctx.currentTime;
    this.motorGain.gain.setTargetAtTime(active ? 0.32 * intensity : 0.025, now, 0.2);
    this.motorOsc.frequency.setTargetAtTime(active ? 68 : 48, now, 0.25);
  }

  public setBlackoutBuzz(blackout: boolean) {
    if (!this.ctx || !this.buzzGain) return;
    this.buzzGain.gain.setTargetAtTime(blackout ? 0.002 : 0.038, this.ctx.currentTime, 0.04);
  }

  public updateListener(camera: THREE.Camera) {
    if (!this.ctx) return;
    const listener = this.ctx.listener;
    const pos = camera.position;
    _listenerFwd.set(0, 0, -1).applyQuaternion(camera.quaternion);
    _listenerUp.set(0, 1, 0).applyQuaternion(camera.quaternion);

    if (listener.positionX) {
      listener.positionX.value = pos.x;
      listener.positionY.value = pos.y;
      listener.positionZ.value = pos.z;
      listener.forwardX.value = _listenerFwd.x;
      listener.forwardY.value = _listenerFwd.y;
      listener.forwardZ.value = _listenerFwd.z;
      listener.upX.value = _listenerUp.x;
      listener.upY.value = _listenerUp.y;
      listener.upZ.value = _listenerUp.z;
    }
  }

  private createSpatialPanner(pos: THREE.Vector3): PannerNode | null {
    if (!this.ctx || !this.sfxGain) return null;
    const panner = this.ctx.createPanner();
    panner.panningModel = 'HRTF';
    panner.distanceModel = 'inverse';
    panner.refDistance = 1.4;
    panner.maxDistance = 32;
    panner.rolloffFactor = 1.2;
    panner.positionX.value = pos.x;
    panner.positionY.value = pos.y;
    panner.positionZ.value = pos.z;
    panner.connect(this.sfxGain);
    return panner;
  }

  public playDoorSound(opening: boolean) {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    // Hydraulic hiss + metallic grind
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(opening ? 320 : 480, now);
    filter.frequency.exponentialRampToValueAtTime(opening ? 680 : 180, now + 0.85);
    filter.Q.value = 4.5;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.01, now);
    g.gain.linearRampToValueAtTime(0.28, now + 0.08);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.95);

    src.connect(filter);
    filter.connect(g);
    g.connect(this.sfxGain);
    src.start(now);
    src.stop(now + 1.0);

    // Metallic creak overtone
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(opening ? 145 : 195, now);
    osc.frequency.linearRampToValueAtTime(opening ? 190 : 95, now + 0.7);
    const og = ctx.createGain();
    og.gain.setValueAtTime(0.05, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.75);
    osc.connect(og);
    og.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.8);
  }

  public playDoorSlam() {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 0.3);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.6, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.35);

    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.38);
  }

  public playSeverCrunchAndSplat() {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    // 1. Heavy hydraulic steel door guillotine slam
    const slam = ctx.createOscillator();
    slam.type = 'triangle';
    slam.frequency.setValueAtTime(140, now);
    slam.frequency.exponentialRampToValueAtTime(24, now + 0.42);
    const slamG = ctx.createGain();
    slamG.gain.setValueAtTime(0.85, now);
    slamG.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
    slam.connect(slamG);
    slamG.connect(this.sfxGain);
    slam.start(now);
    slam.stop(now + 0.48);

    // 2. Bone/cartilage snap & wet flesh tear
    for (let i = 0; i < 3; i++) {
      const t = now + i * 0.045;
      const crackSrc = ctx.createBufferSource();
      crackSrc.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1850 - i * 320, t);
      bp.Q.value = 2.4;
      const cg = ctx.createGain();
      cg.gain.setValueAtTime(0.75, t);
      cg.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
      crackSrc.connect(bp);
      bp.connect(cg);
      cg.connect(this.sfxGain);
      crackSrc.start(t);
      crackSrc.stop(t + 0.1);
    }

    // 3. Arterial blood splatter spray hitting camera lens
    const spraySrc = ctx.createBufferSource();
    spraySrc.buffer = this.noiseBuffer;
    const lp = ctx.createBiquadFilter();
    lp.type = 'bandpass';
    lp.frequency.setValueAtTime(950, now + 0.05);
    lp.frequency.exponentialRampToValueAtTime(340, now + 0.55);
    lp.Q.value = 1.1;
    const sg = ctx.createGain();
    sg.gain.setValueAtTime(0.001, now);
    sg.gain.linearRampToValueAtTime(0.68, now + 0.07);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.62);
    spraySrc.connect(lp);
    lp.connect(sg);
    sg.connect(this.sfxGain);
    spraySrc.start(now + 0.03);
    spraySrc.stop(now + 0.65);

    // 4. Choked monster agony screech
    const shriek = ctx.createOscillator();
    shriek.type = 'sawtooth';
    shriek.frequency.setValueAtTime(460, now + 0.04);
    shriek.frequency.exponentialRampToValueAtTime(135, now + 0.65);
    const shg = ctx.createGain();
    shg.gain.setValueAtTime(0.32, now + 0.04);
    shg.gain.exponentialRampToValueAtTime(0.001, now + 0.7);
    shriek.connect(shg);
    shg.connect(this.sfxGain);
    shriek.start(now + 0.04);
    shriek.stop(now + 0.72);
  }

  public playChainsawRoar(duration = 0.95) {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    // Two-stroke roaring engine + metallic biting chain teeth
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(92, now);
    osc.frequency.linearRampToValueAtTime(168, now + duration * 0.25);
    osc.frequency.linearRampToValueAtTime(135, now + duration * 0.7);
    osc.frequency.exponentialRampToValueAtTime(68, now + duration);

    const shaper = ctx.createWaveShaper();
    shaper.curve = makeDistortionCurve(18);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 620;
    bp.Q.value = 1.8;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.01, now);
    g.gain.linearRampToValueAtTime(0.42, now + 0.08);
    g.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(shaper);
    shaper.connect(bp);
    bp.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + duration + 0.05);

    // High-frequency steel-cutting screech on elevator door
    const grindSrc = ctx.createBufferSource();
    grindSrc.buffer = this.noiseBuffer;
    const hp = ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.setValueAtTime(2400, now);
    hp.Q.value = 2.6;
    const gg = ctx.createGain();
    gg.gain.setValueAtTime(0.01, now);
    gg.gain.linearRampToValueAtTime(0.32, now + 0.1);
    gg.gain.exponentialRampToValueAtTime(0.001, now + duration);
    grindSrc.connect(hp);
    hp.connect(gg);
    gg.connect(this.sfxGain);
    grindSrc.start(now);
    grindSrc.stop(now + duration + 0.05);
  }

  public playWallSmash() {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    // Massive wall explosion sub-boom
    const boom = ctx.createOscillator();
    boom.type = 'sine';
    boom.frequency.setValueAtTime(98, now);
    boom.frequency.exponentialRampToValueAtTime(20, now + 0.65);
    const bg = ctx.createGain();
    bg.gain.setValueAtTime(0.95, now);
    bg.gain.exponentialRampToValueAtTime(0.001, now + 0.72);
    boom.connect(bg);
    bg.connect(this.sfxGain);
    boom.start(now);
    boom.stop(now + 0.75);

    // Concrete fracture + tumbling rubble bursts
    for (let i = 0; i < 4; i++) {
      const t = now + i * 0.11;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(950 - i * 180, t);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.7 - i * 0.12, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
      src.connect(lp);
      lp.connect(g);
      g.connect(this.sfxGain);
      src.start(t);
      src.stop(t + 0.28);
    }
  }

  public playDoorBurst() {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const thump = ctx.createOscillator();
    thump.type = 'triangle';
    thump.frequency.setValueAtTime(165, now);
    thump.frequency.exponentialRampToValueAtTime(38, now + 0.22);
    const tg = ctx.createGain();
    tg.gain.setValueAtTime(0.72, now);
    tg.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    thump.connect(tg);
    tg.connect(this.sfxGain);
    thump.start(now);
    thump.stop(now + 0.28);

    const crack = ctx.createBufferSource();
    crack.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1150;
    bp.Q.value = 1.6;
    const cg = ctx.createGain();
    cg.gain.setValueAtTime(0.58, now);
    cg.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    crack.connect(bp);
    bp.connect(cg);
    cg.connect(this.sfxGain);
    crack.start(now);
    crack.stop(now + 0.2);
  }

  public playThrowWhoosh() {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(420, now);
    bp.frequency.exponentialRampToValueAtTime(1180, now + 0.14);
    bp.Q.value = 1.8;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.32, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.sfxGain);
    src.start(now);
    src.stop(now + 0.22);
  }

  public playFleshImpact() {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const thud = ctx.createOscillator();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(135, now);
    thud.frequency.exponentialRampToValueAtTime(34, now + 0.18);
    const tg = ctx.createGain();
    tg.gain.setValueAtTime(0.65, now);
    tg.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    thud.connect(tg);
    tg.connect(this.sfxGain);
    thud.start(now);
    thud.stop(now + 0.22);
  }

  public playButtonClick() {
    if (!this.ctx || !this.sfxGain) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(720, now);
    osc.frequency.exponentialRampToValueAtTime(240, now + 0.045);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.16, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  public playArrivalDing() {
    if (!this.ctx || !this.sfxGain) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    for (const [delay, freq] of [
      [0, 880],
      [0.24, 698.46],
    ]) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + delay);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, now + delay);
      g.gain.linearRampToValueAtTime(0.22, now + delay + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, now + delay + 0.85);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now + delay);
      osc.stop(now + delay + 0.9);
    }
  }

  public playAlarmBell() {
    if (!this.ctx || !this.sfxGain) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    for (let i = 0; i < 6; i++) {
      const t = now + i * 0.14;
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(980, t);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.22, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.12);
    }
  }

  public playSparkZap() {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 2600;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.32, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    src.connect(hp);
    hp.connect(g);
    g.connect(this.sfxGain);
    src.start(now);
    src.stop(now + 0.18);
  }

  public playDistantScream() {
    if (!this.ctx || !this.sfxGain) return;
    const panner = this.createSpatialPanner(new THREE.Vector3((Math.random() - 0.5) * 4, 1.5, -24));
    if (!panner) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(520 + Math.random() * 160, now);
    osc.frequency.exponentialRampToValueAtTime(240, now + 1.6);

    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 950;
    f.Q.value = 5;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.28, now + 0.15);
    g.gain.exponentialRampToValueAtTime(0.001, now + 1.7);

    osc.connect(f);
    f.connect(g);
    g.connect(panner);
    osc.start(now);
    osc.stop(now + 1.75);
  }

  public playEntitySpatialSound(style: EntitySoundStyle, worldPos: THREE.Vector3) {
    if (style === 'none' || !this.ctx || !this.noiseBuffer) return;
    const panner = this.createSpatialPanner(worldPos);
    if (!panner) return;

    const ctx = this.ctx;
    const now = ctx.currentTime;

    if (style === 'normal_steps' || style === 'skitter') {
      const count = style === 'skitter' ? 4 : 1;
      for (let i = 0; i < count; i++) {
        const t = now + i * 0.09;
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const f = ctx.createBiquadFilter();
        f.type = 'bandpass';
        f.frequency.value = style === 'skitter' ? 1400 : 380;
        const g = ctx.createGain();
        g.gain.setValueAtTime(style === 'skitter' ? 0.25 : 0.14, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
        src.connect(f);
        f.connect(g);
        g.connect(panner);
        src.start(t);
        src.stop(t + 0.08);
      }
    } else if (style === 'breath') {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.setValueAtTime(520, now);
      f.frequency.linearRampToValueAtTime(340, now + 0.8);
      f.Q.value = 3;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.01, now);
      g.gain.linearRampToValueAtTime(0.35, now + 0.22);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.9);
      src.connect(f);
      f.connect(g);
      g.connect(panner);
      src.start(now);
      src.stop(now + 0.95);
    } else if (style === 'scrape') {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(290, now);
      osc.frequency.linearRampToValueAtTime(420, now + 0.45);
      const hp = ctx.createBiquadFilter();
      hp.type = 'bandpass';
      hp.frequency.value = 1850;
      hp.Q.value = 8;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.01, now);
      g.gain.linearRampToValueAtTime(0.28, now + 0.1);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
      osc.connect(hp);
      hp.connect(g);
      g.connect(panner);
      osc.start(now);
      osc.stop(now + 0.6);
    } else if (style === 'growl') {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(72, now);
      osc.frequency.linearRampToValueAtTime(54, now + 0.7);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 260;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.01, now);
      g.gain.linearRampToValueAtTime(0.45, now + 0.15);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.8);
      osc.connect(lp);
      lp.connect(g);
      g.connect(panner);
      osc.start(now);
      osc.stop(now + 0.85);
    } else if (style === 'whisper' || style === 'static') {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = style === 'static' ? 2400 : 1200;
      bp.Q.value = 6;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.01, now);
      g.gain.linearRampToValueAtTime(0.32, now + 0.12);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
      src.connect(bp);
      bp.connect(g);
      g.connect(panner);
      src.start(now);
      src.stop(now + 0.7);
    } else if (style === 'shriek') {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(760, now);
      osc.frequency.exponentialRampToValueAtTime(420, now + 0.85);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.3, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.9);
      osc.connect(g);
      g.connect(panner);
      osc.start(now);
      osc.stop(now + 0.92);
    } else if (style === 'bone_snap') {
      // Sharp dry bone cracks + hollow deer-skull rattle
      for (let i = 0; i < 3; i++) {
        const t = now + i * 0.085;
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(2100 - i * 260, t);
        bp.Q.value = 3.5;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.42, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.065);
        src.connect(bp);
        bp.connect(g);
        g.connect(panner);
        src.start(t);
        src.stop(t + 0.075);
      }
      const rattle = ctx.createOscillator();
      rattle.type = 'triangle';
      rattle.frequency.setValueAtTime(96, now);
      rattle.frequency.exponentialRampToValueAtTime(52, now + 0.45);
      const rg = ctx.createGain();
      rg.gain.setValueAtTime(0.25, now);
      rg.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
      rattle.connect(rg);
      rg.connect(panner);
      rattle.start(now);
      rattle.stop(now + 0.5);
    } else if (style === 'wet_slither') {
      // Ceiling chitinous skitter + wet visceral drip hiss
      for (let i = 0; i < 5; i++) {
        const t = now + i * 0.065;
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(1600 + (i % 2) * 700, t);
        bp.Q.value = 5.5;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.22, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.055);
        src.connect(bp);
        bp.connect(g);
        g.connect(panner);
        src.start(t);
        src.stop(t + 0.06);
      }
    } else if (style === 'chainsaw') {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(115, now);
      osc.frequency.linearRampToValueAtTime(155, now + 0.25);
      osc.frequency.linearRampToValueAtTime(98, now + 0.75);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 460;
      bp.Q.value = 2.1;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.01, now);
      g.gain.linearRampToValueAtTime(0.42, now + 0.08);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.8);
      osc.connect(bp);
      bp.connect(g);
      g.connect(panner);
      osc.start(now);
      osc.stop(now + 0.85);
    }
  }

  public updateHeartbeat(elapsed: number, dangerLevel: number) {
    if (!this.ctx || !this.sfxGain) return;
    const clampedDanger = THREE.MathUtils.clamp(dangerLevel, 0, 1);
    const now = this.ctx.currentTime;

    // Modulate the low-frequency drone tension & filter cutoff dynamically with danger
    if (this.droneFilter) {
      this.droneFilter.frequency.setTargetAtTime(135 + clampedDanger * 175, now, 0.25);
    }
    if (this.droneTensionGain) {
      this.droneTensionGain.gain.setTargetAtTime(0.04 + clampedDanger * 0.22, now, 0.25);
    }

    if (clampedDanger <= 0.08 || !this.heartbeatDrive || !this.heartbeatFilter) return;

    const interval = THREE.MathUtils.lerp(1.18, 0.33, clampedDanger);
    if (elapsed - this.lastHeartbeat < interval) return;
    this.lastHeartbeat = elapsed;

    // Increase distortion drive and upper-harmonic grit as danger nears
    this.heartbeatDrive.gain.setTargetAtTime(0.85 + clampedDanger * 2.9, now, 0.04);
    this.heartbeatFilter.frequency.setTargetAtTime(210 + clampedDanger * 560, now, 0.05);

    const dubDelay = THREE.MathUtils.lerp(0.165, 0.115, clampedDanger);
    const beats: [number, number, number][] = [
      [0, 0.58, 72],
      [dubDelay, 0.4, 58],
    ];

    for (const [delay, amp, startFreq] of beats) {
      const t = now + delay;

      // Primary deep sub punch
      const subOsc = this.ctx.createOscillator();
      subOsc.type = 'sine';
      subOsc.frequency.setValueAtTime(startFreq, t);
      subOsc.frequency.exponentialRampToValueAtTime(24, t + 0.14);

      const subGain = this.ctx.createGain();
      subGain.gain.setValueAtTime(0.001, t);
      subGain.gain.linearRampToValueAtTime(amp * (0.45 + clampedDanger * 0.55), t + 0.012);
      subGain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);

      subOsc.connect(subGain);
      subGain.connect(this.heartbeatDrive);
      subOsc.start(t);
      subOsc.stop(t + 0.19);

      // Distorted sawtooth grit layer for visceral horror clipping
      const gritOsc = this.ctx.createOscillator();
      gritOsc.type = 'sawtooth';
      gritOsc.frequency.setValueAtTime(startFreq * 1.48, t);
      gritOsc.frequency.exponentialRampToValueAtTime(34, t + 0.12);

      const gritGain = this.ctx.createGain();
      gritGain.gain.setValueAtTime(0.001, t);
      gritGain.gain.linearRampToValueAtTime(amp * (0.18 + clampedDanger * 0.42), t + 0.01);
      gritGain.gain.exponentialRampToValueAtTime(0.001, t + 0.13);

      gritOsc.connect(gritGain);
      gritGain.connect(this.heartbeatDrive);
      gritOsc.start(t);
      gritOsc.stop(t + 0.14);

      // Physical chest-thud noise transient
      if (this.noiseBuffer) {
        const thudSrc = this.ctx.createBufferSource();
        thudSrc.buffer = this.noiseBuffer;
        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 105;
        bp.Q.value = 1.4;
        const tg = this.ctx.createGain();
        tg.gain.setValueAtTime(amp * 0.45 * clampedDanger, t);
        tg.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
        thudSrc.connect(bp);
        bp.connect(tg);
        tg.connect(this.heartbeatDrive);
        thudSrc.start(t);
        thudSrc.stop(t + 0.1);
      }
    }
  }

  public playJumpscareSting(variant?: JumpscareKind) {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    // 1. Sub-bass chest slam
    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(variant === 'ceiling_drop' ? 145 : 112, now);
    sub.frequency.exponentialRampToValueAtTime(22, now + 0.78);
    const subG = ctx.createGain();
    subG.gain.setValueAtTime(0.98, now);
    subG.gain.exponentialRampToValueAtTime(0.001, now + 0.86);
    sub.connect(subG);
    subG.connect(this.sfxGain);
    sub.start(now);
    sub.stop(now + 0.9);

    // 2. Dissonant screech cluster tailored per jumpscare type
    const freqs =
      variant === 'skull_lunge'
        ? [360, 585, 970, 1480]
        : variant === 'ceiling_drop'
          ? [510, 770, 1180, 1790]
          : variant === 'cleaver_ambush'
            ? [290, 440, 680, 1020]
            : [430, 615, 890, 1240];

    for (const freq of freqs) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.68, now + 0.95);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.25, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 1.0);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 1.05);
    }

    // 3. Variant-specific extra horror transient (bone crack / metallic cleaver / insect hiss)
    if (variant === 'cleaver_ambush') {
      // Heavy metallic cleaver ring at 0.16s impact
      const ring = ctx.createOscillator();
      ring.type = 'square';
      ring.frequency.setValueAtTime(1320, now + 0.16);
      ring.frequency.exponentialRampToValueAtTime(620, now + 0.85);
      const rg = ctx.createGain();
      rg.gain.setValueAtTime(0.001, now);
      rg.gain.setValueAtTime(0.32, now + 0.16);
      rg.gain.exponentialRampToValueAtTime(0.001, now + 0.9);
      ring.connect(rg);
      rg.connect(this.sfxGain);
      ring.start(now + 0.15);
      ring.stop(now + 0.92);
    } else if (variant === 'skull_lunge') {
      for (let i = 0; i < 4; i++) {
        const t = now + i * 0.055;
        const cSrc = ctx.createBufferSource();
        cSrc.buffer = this.noiseBuffer;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 2500;
        bp.Q.value = 3;
        const cg = ctx.createGain();
        cg.gain.setValueAtTime(0.55, t);
        cg.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
        cSrc.connect(bp);
        bp.connect(cg);
        cg.connect(this.sfxGain);
        cSrc.start(t);
        cSrc.stop(t + 0.06);
      }
    }

    // 4. White-noise tear burst
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.78, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.8);
    src.connect(g);
    g.connect(this.sfxGain);
    src.start(now);
    src.stop(now + 0.85);
  }

  public dispose() {
    for (const node of this.stoppables) {
      try {
        node.stop();
      } catch {
        // ignore if already stopped
      }
    }
    this.stoppables = [];
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
