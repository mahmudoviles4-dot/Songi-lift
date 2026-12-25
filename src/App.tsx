import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  DoorClosed,
  DoorOpen,
  Flashlight,
  Hand,
  Maximize2,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  ArrowDown,
  User,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { AboutModal, RulesModal, SettingsModal } from './components/HorrorModals';
import { TouchControls } from './components/TouchControls';
import { HorrorEngine } from './game/HorrorEngine';
import { PanelButtonId } from './game/environment';
import {
  DEFAULT_SETTINGS,
  GameMode,
  GameSaveData,
  GameScreen,
  GameSettings,
  HudState,
} from './game/types';

const SETTINGS_KEY = 'songgi_lift_settings_v1';
const SAVE_KEY = 'songgi_lift_save_v2';

function loadSettings(): GameSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    // ignore
  }
  return DEFAULT_SETTINGS;
}

function loadSaveData(): GameSaveData {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) {
      return {
        currentFloor: 50,
        endlessUnlocked: false,
        bestEndlessFloor: 0,
        totalSurvivedFloors: 0,
        ...JSON.parse(raw),
      };
    }
  } catch {
    // ignore
  }
  return {
    currentFloor: 50,
    endlessUnlocked: false,
    bestEndlessFloor: 0,
    totalSurvivedFloors: 0,
  };
}

const INITIAL_HUD: HudState = {
  floor: 50,
  maxFloors: 1,
  mode: 'story',
  phase: 'riding',
  integrity: 2,
  maxIntegrity: 2,
  flashlightOn: true,
  alarmCooldown: 0,
  alarmActive: false,
  doorOpenRatio: 0,
  hoveredControl: null,
  statusBanner: null,
  statusTone: 'neutral',
  pointerLocked: false,
  dangerPulse: 0,
  deathReason: '',
  jumpscareFlash: false,
  survivedCount: 0,
  passengerCount: 0,
  jamProgress: 0,
  bloodSplatter: 0,
  canPickupDebris: false,
  holdingDebrisLabel: null,
  chainsawBreach: false,
  chainsawProgress: 0,
};

const HOVER_LABELS: Record<string, string> = {
  next: '[E] PASTGA TUSHISH ▼ (Xavfsiz)',
  close: '[E] ESHIKNI YOPISH (Xavf!)',
  open: '[E] ESHIKNI OCHISH',
  alarm: '[E] FAVQULODDA SIGNAL',
};

export default function App() {
  const mountRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<HorrorEngine | null>(null);
  const lastSavedFloorRef = useRef<number>(50);

  const [settings, setSettings] = useState<GameSettings>(loadSettings);
  const [saveData, setSaveData] = useState<GameSaveData>(loadSaveData);
  const [screen, setScreen] = useState<GameScreen>('menu');
  const [hud, setHud] = useState<HudState>(INITIAL_HUD);
  const [activeModal, setActiveModal] = useState<'rules' | 'settings' | 'about' | null>(null);
  const [isTouchDevice, setIsTouchDevice] = useState(false);
  const [isPortrait, setIsPortrait] = useState(false);

  useEffect(() => {
    setIsTouchDevice('ontouchstart' in window || navigator.maxTouchPoints > 0);
    const checkOrientation = () => {
      setIsPortrait(window.innerHeight > window.innerWidth);
    };
    checkOrientation();
    window.addEventListener('resize', checkOrientation);
    window.addEventListener('orientationchange', checkOrientation);
    return () => {
      window.removeEventListener('resize', checkOrientation);
      window.removeEventListener('orientationchange', checkOrientation);
    };
  }, []);

  useEffect(() => {
    if (screen !== 'menu' || activeModal !== null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        startGame('story', 50);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screen, activeModal]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const engine = new HorrorEngine(container, settings, {
      onHudUpdate: (nextHud) => {
        setHud(nextHud);
        // Persist floor progress only when floor changes after surviving at least one floor
        if (nextHud.floor !== lastSavedFloorRef.current && nextHud.survivedCount > 0) {
          lastSavedFloorRef.current = nextHud.floor;
          setSaveData((prev) => {
            const updated: GameSaveData = {
              ...prev,
              currentFloor:
                nextHud.mode === 'story'
                  ? Math.max(1, Math.min(50, nextHud.floor))
                  : prev.currentFloor,
              bestEndlessFloor:
                nextHud.mode === 'endless'
                  ? Math.max(prev.bestEndlessFloor, nextHud.survivedCount)
                  : prev.bestEndlessFloor,
              totalSurvivedFloors: prev.totalSurvivedFloors + 1,
            };
            try {
              localStorage.setItem(SAVE_KEY, JSON.stringify(updated));
            } catch {
              // ignore
            }
            return updated;
          });
        }
      },
      onGameOver: (_reason, floorReached) => {
        lastSavedFloorRef.current = floorReached;
        setScreen('gameover');
        setSaveData((prev) => {
          const updated: GameSaveData = {
            ...prev,
            currentFloor: floorReached >= 1 ? Math.min(50, floorReached) : prev.currentFloor,
          };
          try {
            localStorage.setItem(SAVE_KEY, JSON.stringify(updated));
          } catch {
            // ignore
          }
          return updated;
        });
      },
      onVictory: () => {
        lastSavedFloorRef.current = 50;
        setScreen('victory');
        setSaveData((prev) => {
          const updated: GameSaveData = {
            ...prev,
            currentFloor: 50,
            endlessUnlocked: true,
            totalSurvivedFloors: prev.totalSurvivedFloors + 1,
          };
          try {
            localStorage.setItem(SAVE_KEY, JSON.stringify(updated));
          } catch {
            // ignore
          }
          return updated;
        });
      },
      onPauseRequested: () => {
        setScreen('paused');
      },
    });

    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSettingsChange = (next: GameSettings) => {
    setSettings(next);
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
    engineRef.current?.updateSettings(next);
  };

  const lockLandscapeOrientation = () => {
    try {
      const orientation = window.screen?.orientation as
        | { lock?: (orientation: string) => Promise<void> }
        | undefined;
      orientation?.lock?.('landscape')?.catch(() => {});
    } catch {
      // ignore
    }
  };

  const requestLandscapeFullscreen = () => {
    try {
      if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
        void document.documentElement
          .requestFullscreen()
          .then(lockLandscapeOrientation)
          .catch(() => lockLandscapeOrientation());
      } else {
        lockLandscapeOrientation();
      }
    } catch {
      // ignore
    }
  };

  const toggleFullscreen = () => {
    try {
      if (!document.fullscreenElement) {
        requestLandscapeFullscreen();
      } else {
        void document.exitFullscreen?.();
      }
    } catch {
      // ignore
    }
  };

  const startGame = (mode: GameMode, floor?: number) => {
    const targetFloor = floor ?? (mode === 'story' ? 50 : -1);
    lastSavedFloorRef.current = targetFloor;
    setActiveModal(null);
    setScreen('playing');
    if (isTouchDevice) {
      requestLandscapeFullscreen();
    }
    engineRef.current?.startNewGame(mode, targetFloor);
  };

  const resumeGame = () => {
    setScreen('playing');
    engineRef.current?.setScreen('playing');
    engineRef.current?.requestPointerLock();
  };

  const returnToMenu = () => {
    setActiveModal(null);
    setScreen('menu');
    engineRef.current?.setScreen('menu');
  };

  const triggerPanel = (id: PanelButtonId) => {
    engineRef.current?.pressPanelButton(id);
  };

  const showTouch =
    screen === 'playing' &&
    (settings.touchControls === 'on' || (settings.touchControls === 'auto' && isTouchDevice));

  const isMuted = settings.masterVolume <= 0.01;

  return (
    <div className="relative w-full h-full overflow-hidden bg-black">
      {/* Isolated WebGL Viewport Container */}
      <div ref={mountRef} className="absolute inset-0 w-full h-full" />

      {/* Atmospheric Vignette & Jumpscare / Danger Overlay (pointer-events: none) */}
      <div
        className={`pointer-events-none fixed inset-0 z-10 transition-opacity duration-200 ${
          hud.dangerPulse > 0.45 ? 'blood-vignette' : 'horror-vignette'
        }`}
        style={{
          opacity: hud.jumpscareFlash ? 1 : 0.72 + hud.dangerPulse * 0.25,
        }}
      />

      {hud.jumpscareFlash && (
        <div className="pointer-events-none fixed inset-0 z-10 bg-red-900/35" />
      )}

      {/* Camera Lens Blood Splatter & Dripping Streaks Overlay */}
      {hud.bloodSplatter > 0.01 && (
        <div
          className="pointer-events-none fixed inset-0 z-10 overflow-hidden"
          style={{
            opacity: Math.min(1, hud.bloodSplatter),
          }}
        >
          <svg
            viewBox="0 0 1200 700"
            preserveAspectRatio="none"
            className="w-full h-full"
            style={{
              transform: `translateY(${((1 - hud.bloodSplatter) * 32).toFixed(1)}px)`,
            }}
          >
            <defs>
              <radialGradient id="bloodCoreA" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#3b0202" stopOpacity="0.96" />
                <stop offset="65%" stopColor="#7f0606" stopOpacity="0.88" />
                <stop offset="100%" stopColor="#990b0b" stopOpacity="0" />
              </radialGradient>
              <linearGradient id="bloodDrip" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#5c0303" stopOpacity="0.95" />
                <stop offset="75%" stopColor="#880707" stopOpacity="0.82" />
                <stop offset="100%" stopColor="#7a0505" stopOpacity="0" />
              </linearGradient>
            </defs>

            {/* Heavy lens impact blotches */}
            <circle cx="240" cy="180" r="115" fill="url(#bloodCoreA)" />
            <circle cx="950" cy="210" r="135" fill="url(#bloodCoreA)" />
            <circle cx="590" cy="430" r="95" fill="url(#bloodCoreA)" />
            <circle cx="430" cy="130" r="65" fill="url(#bloodCoreA)" />
            <circle cx="770" cy="540" r="105" fill="url(#bloodCoreA)" />
            <circle cx="150" cy="490" r="88" fill="url(#bloodCoreA)" />
            <circle cx="1050" cy="480" r="92" fill="url(#bloodCoreA)" />

            {/* Crisp organic splatter droplets across camera glass */}
            <path
              d="M210,130 C255,105 295,150 278,195 C260,235 205,248 182,202 C164,166 184,144 210,130 Z"
              fill="#6e0404"
              fillOpacity="0.78"
            />
            <path
              d="M915,155 C975,140 1018,198 992,252 C966,296 896,282 888,225 C882,188 892,164 915,155 Z"
              fill="#5e0303"
              fillOpacity="0.82"
            />
            <path
              d="M555,390 C600,372 644,412 626,458 C606,496 544,484 536,438 C532,412 538,398 555,390 Z"
              fill="#6c0404"
              fillOpacity="0.72"
            />

            {/* Scattered satellite drops */}
            <circle cx="340" cy="270" r="16" fill="#7a0505" fillOpacity="0.82" />
            <circle cx="365" cy="295" r="9" fill="#8b0707" fillOpacity="0.78" />
            <circle cx="790" cy="145" r="18" fill="#6b0404" fillOpacity="0.82" />
            <circle cx="825" cy="122" r="10" fill="#7e0606" fillOpacity="0.78" />
            <circle cx="485" cy="310" r="12" fill="#740404" fillOpacity="0.76" />
            <circle cx="675" cy="275" r="14" fill="#6e0404" fillOpacity="0.78" />
            <circle cx="118" cy="320" r="15" fill="#720404" fillOpacity="0.8" />
            <circle cx="1085" cy="315" r="14" fill="#6c0404" fillOpacity="0.8" />

            {/* Gravity blood drips running down the lens */}
            <rect x="228" y="195" width="11" height="270" rx="5.5" fill="url(#bloodDrip)" />
            <rect x="255" y="180" width="7" height="210" rx="3.5" fill="url(#bloodDrip)" />
            <rect x="425" y="140" width="8" height="235" rx="4" fill="url(#bloodDrip)" />
            <rect x="588" y="430" width="10" height="240" rx="5" fill="url(#bloodDrip)" />
            <rect x="936" y="215" width="12" height="310" rx="6" fill="url(#bloodDrip)" />
            <rect x="974" y="205" width="8" height="230" rx="4" fill="url(#bloodDrip)" />
            <rect x="768" y="520" width="9" height="175" rx="4.5" fill="url(#bloodDrip)" />
            <rect x="148" y="485" width="8" height="190" rx="4" fill="url(#bloodDrip)" />
          </svg>
        </div>
      )}

      {/* Non-blocking Landscape Mode Trigger on Mobile Portrait */}
      {isTouchDevice && isPortrait && (screen === 'menu' || screen === 'playing') && (
        <button
          onClick={requestLandscapeFullscreen}
          className="fixed top-3 left-1/2 -translate-x-1/2 z-30 px-3 py-1.5 bg-red-950/95 hover:bg-red-900 border border-red-600/80 text-[11px] font-mono-hud text-red-100 flex items-center gap-1.5 whitespace-nowrap shadow-lg"
        >
          <RotateCw className="w-3.5 h-3.5" />
          <span>LANDSCAPE REJIMGA O‘TISH</span>
        </button>
      )}

      {/* ============================================================
          TITLE MENU SCREEN (Live 3D Corridor Behind)
         ============================================================ */}
      {screen === 'menu' && (
        <div className="fixed inset-0 z-20 flex flex-col justify-between p-4 sm:p-8 overflow-y-auto bg-gradient-to-r from-black/92 via-black/55 to-transparent">
          {/* Subtle CCTV Horror Corner Brackets */}
          <div className="pointer-events-none fixed inset-3 sm:inset-6 border border-zinc-800/40" />

          <div className="flex items-center justify-between relative z-10 shrink-0">
            <div className="text-xs font-mono-hud text-zinc-400 tracking-widest flex items-center gap-3">
              <span>PSIXOLOGIK 3D HORROR</span>
              <span className="text-zinc-600">·</span>
              <span className="text-red-500">50 → 1 QAVAT</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() =>
                  handleSettingsChange({
                    ...settings,
                    masterVolume: isMuted ? 0.85 : 0,
                  })
                }
                className="p-2 bg-zinc-950/90 border border-zinc-800 text-zinc-300 hover:text-white"
                aria-label="Ovozni o‘chirish yoki yoqish"
              >
                {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
              <button
                onClick={toggleFullscreen}
                className="p-2 bg-zinc-950/90 border border-zinc-800 text-zinc-300 hover:text-white"
                aria-label="To‘liq ekran"
              >
                <Maximize2 className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="max-w-md space-y-4 sm:space-y-6 my-auto py-2 relative z-10">
            {/* Bespoke SVG Horror Title Lockup */}
            <div className="space-y-3">
              <svg
                viewBox="0 0 520 96"
                className="w-full max-w-sm sm:max-w-md h-auto overflow-visible"
                aria-label="SO‘NGGI LIFT"
              >
                <defs>
                  <linearGradient id="rustText" x1="0%" y1="0%" x2="0%" y2="100%">
                    <stop offset="0%" stopColor="#f4f4f5" />
                    <stop offset="65%" stopColor="#a1a1aa" />
                    <stop offset="100%" stopColor="#991b1b" />
                  </linearGradient>
                </defs>
                <text
                  x="0"
                  y="68"
                  fill="url(#rustText)"
                  className="font-horror"
                  fontSize="66"
                  fontWeight="900"
                  letterSpacing="6"
                >
                  SO‘NGGI LIFT
                </text>
                <line x1="0" y1="84" x2="220" y2="84" stroke="#b91c1c" strokeWidth="2.5" />
              </svg>
              <p className="text-sm text-zinc-300 max-w-sm leading-relaxed">
                Eshik ochilganda yo‘lakka diqqat bilan qarang. Har bir qavatda odam niqobidagi mahluq yashiringan bo‘lishi mumkin.
              </p>
            </div>

            {/* Primary Menu Navigation */}
            <div className="flex flex-col gap-1.5 sm:gap-2 w-full max-w-xs">
              <button
                onClick={() => startGame('story', 50)}
                className="w-full px-5 py-2.5 sm:px-6 sm:py-3.5 bg-red-800 hover:bg-red-700 text-white font-semibold tracking-wider text-left flex items-center justify-between transition-colors border border-red-500/70 shadow-lg"
              >
                <span>O‘YINNI BOSHLASH</span>
                <Play className="w-4 h-4" />
              </button>

              {saveData.currentFloor < 50 && saveData.currentFloor >= 1 && (
                <button
                  onClick={() => startGame('story', saveData.currentFloor)}
                  className="w-full px-5 py-2 sm:px-6 sm:py-3 bg-zinc-950/95 hover:bg-zinc-900 text-zinc-100 font-medium tracking-wider text-left flex items-center justify-between border border-zinc-700 transition-colors"
                >
                  <span>DAVOM ETTIRISH</span>
                  <span className="font-mono-hud text-xs text-red-400">
                    {saveData.currentFloor}-QAVAT
                  </span>
                </button>
              )}

              {saveData.endlessUnlocked && (
                <button
                  onClick={() => startGame('endless', -1)}
                  className="w-full px-5 py-2 sm:px-6 sm:py-3 bg-zinc-950/95 hover:bg-zinc-900 text-amber-300 font-medium tracking-wider text-left flex items-center justify-between border border-amber-700/50 transition-colors"
                >
                  <span>CHEKSIZ REJIM (ENDLESS)</span>
                  <span className="font-mono-hud text-xs">
                    REKORD: {saveData.bestEndlessFloor}
                  </span>
                </button>
              )}

              <button
                onClick={() => setActiveModal('rules')}
                className="w-full px-5 py-2 sm:px-6 sm:py-2.5 bg-zinc-950/90 hover:bg-zinc-900 text-zinc-300 hover:text-white text-sm tracking-wider text-left border border-zinc-800 transition-colors"
              >
                QOIDALAR
              </button>

              <button
                onClick={() => setActiveModal('settings')}
                className="w-full px-5 py-2 sm:px-6 sm:py-2.5 bg-zinc-950/90 hover:bg-zinc-900 text-zinc-300 hover:text-white text-sm tracking-wider text-left border border-zinc-800 transition-colors"
              >
                SOZLAMALAR
              </button>

              <button
                onClick={() => setActiveModal('about')}
                className="w-full px-5 py-2 sm:px-6 sm:py-2.5 bg-zinc-950/90 hover:bg-zinc-900 text-zinc-300 hover:text-white text-sm tracking-wider text-left border border-zinc-800 transition-colors"
              >
                MUALLIF HAQIDA
              </button>
            </div>
          </div>

          <div className="text-[11px] sm:text-xs font-mono-hud text-zinc-500 relative z-10 shrink-0">
            Enter Boshlash · WASD Yurish · Sichqoncha Kamera · E Interaksiya · G Olish/Otish · ESC Pauza
          </div>
        </div>
      )}

      {/* ============================================================
          IN-GAME LOW-OCCLUSION HUD
         ============================================================ */}
      {screen === 'playing' && (
        <>
          {/* Center Crosshair + Contextual 3D Prompt */}
          <div className="pointer-events-none fixed inset-0 z-20 flex items-center justify-center">
            <div
              className={`w-1.5 h-1.5 rounded-full transition-transform ${
                hud.hoveredControl ? 'scale-150 bg-red-400' : 'bg-white/75'
              }`}
            />
            {hud.hoveredControl && (
              <div className="absolute mt-14 px-3 py-1 bg-black/85 border border-zinc-700 text-xs font-mono-hud text-zinc-100 whitespace-nowrap">
                {HOVER_LABELS[hud.hoveredControl]}
              </div>
            )}
          </div>

          {/* Top-Left Floor & Integrity Readout */}
          <div className="pointer-events-none fixed top-4 left-4 z-20 flex flex-col gap-1.5">
            <div className="px-3.5 py-2 bg-black/80 border border-zinc-800 flex items-center gap-4">
              <div className="flex items-center gap-2">
                <User className="w-4 h-4 text-zinc-300" />
                <div className="font-mono-hud text-xl font-bold text-zinc-100 leading-tight">
                  {hud.floor}
                  {hud.mode === 'story' && (
                    <span className="text-zinc-400 text-sm"> → {hud.maxFloors}</span>
                  )}
                </div>
              </div>
              <div className="h-6 w-px bg-zinc-800" />
              <div>
                <div className="text-[10px] font-mono-hud text-zinc-400">HIMOYA</div>
                <div className="flex items-center gap-1.5 mt-0.5">
                  {Array.from({ length: hud.maxIntegrity }).map((_, idx) => (
                    <div
                      key={idx}
                      className={`w-5 h-2 border ${
                        idx < hud.integrity
                          ? 'bg-red-600 border-red-400'
                          : 'bg-zinc-900 border-zinc-700'
                      }`}
                    />
                  ))}
                </div>
              </div>
              {hud.passengerCount > 0 && (
                <>
                  <div className="h-6 w-px bg-zinc-800" />
                  <div className="flex items-center gap-1.5 text-emerald-300 font-mono-hud text-sm">
                    <Users className="w-4 h-4" />
                    <span>{hud.passengerCount}</span>
                  </div>
                </>
              )}
            </div>

            {hud.statusBanner && (
              <div
                className={`px-3.5 py-1.5 text-xs font-mono-hud border ${
                  hud.statusTone === 'danger'
                    ? 'bg-red-950/90 border-red-700 text-red-200'
                    : hud.statusTone === 'warning'
                      ? 'bg-amber-950/90 border-amber-700 text-amber-200'
                      : hud.statusTone === 'safe'
                        ? 'bg-emerald-950/90 border-emerald-700 text-emerald-200'
                        : 'bg-black/80 border-zinc-800 text-zinc-200'
                }`}
              >
                {hud.statusBanner}
              </div>
            )}
          </div>

          {/* Top-Right Quick Controls */}
          <div className="fixed top-4 right-4 z-20 flex items-center gap-2">
            {!hud.pointerLocked && !showTouch && (
              <button
                onClick={() => engineRef.current?.requestPointerLock()}
                className="px-3 py-2 bg-red-900/90 hover:bg-red-800 border border-red-700 text-xs font-mono-hud text-white whitespace-nowrap"
              >
                Kamerani qulflash (Click)
              </button>
            )}
            <button
              onClick={() => engineRef.current?.toggleFlashlight()}
              className={`p-2.5 border transition-colors ${
                hud.flashlightOn
                  ? 'bg-amber-900/80 border-amber-600 text-amber-200'
                  : 'bg-black/80 border-zinc-800 text-zinc-400'
              }`}
              title="Fonar (F)"
              aria-label="Fonar"
            >
              <Flashlight className="w-4 h-4" />
            </button>
            <button
              onClick={toggleFullscreen}
              className="p-2.5 bg-black/80 border border-zinc-800 text-zinc-300 hover:text-white"
              title="To‘liq ekran"
              aria-label="To‘liq ekran"
            >
              <Maximize2 className="w-4 h-4" />
            </button>
            <button
              onClick={() => {
                setScreen('paused');
                engineRef.current?.setScreen('paused');
              }}
              className="p-2.5 bg-black/80 border border-zinc-800 text-zinc-300 hover:text-white"
              title="Pauza (ESC)"
              aria-label="Pauza"
            >
              <Pause className="w-4 h-4" />
            </button>
          </div>

          {/* Jammed Door & Chainsaw Breach Warning Indicators */}
          {(hud.phase === 'jammed' || hud.chainsawBreach) && (
            <div className="pointer-events-none fixed top-24 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-2">
              {hud.phase === 'jammed' && (
                <div className="px-4 py-2 bg-red-950/95 border border-red-600 text-center">
                  <div className="text-xs font-mono-hud text-red-200 mb-1">
                    {hud.jamPart === 'head'
                      ? 'MAHLUQ BOSHINI TIQIB OLDI! QISIB UZISH UCHUN YOPISHNI BOSING!'
                      : 'MAHLUQ QO‘LINI TIQIB OLDI! QISIB UZISH UCHUN YOPISHNI BOSING!'}
                  </div>
                  <div className="w-52 h-2 bg-black border border-red-800 mx-auto">
                    <div
                      className="h-full bg-red-500 transition-all"
                      style={{ width: `${Math.min(100, Math.round(hud.jamProgress * 100))}%` }}
                    />
                  </div>
                </div>
              )}

              {hud.chainsawBreach && (
                <div className="px-4 py-2 bg-amber-950/95 border border-orange-500 text-center">
                  <div className="text-xs font-mono-hud text-amber-200 mb-1">
                    MOTOPILALI QOTIL ESHIKNI TESHMOQDA! SIGNAL [4], YOPISH [2] YOKI OTING!
                  </div>
                  <div className="w-56 h-2 bg-black border border-orange-700 mx-auto">
                    <div
                      className="h-full bg-orange-500 transition-all"
                      style={{
                        width: `${Math.min(100, Math.round(hud.chainsawProgress * 100))}%`,
                      }}
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Touch Controls Overlay for Mobile */}
          {showTouch && (
            <TouchControls
              onJoystickMove={(x, y) => engineRef.current?.setTouchJoystick(x, y)}
              onLookDelta={(dx, dy) => engineRef.current?.addTouchLookDelta(dx, dy)}
            />
          )}

          {/* Player Hand Emotion & Debris Pickup/Throw Bar */}
          <div className="fixed bottom-[74px] left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 max-w-[96vw]">
            <button
              onClick={() => engineRef.current?.performEmotion('beckon')}
              className="px-3 py-1.5 bg-black/85 hover:bg-emerald-950/90 active:bg-emerald-900 border border-emerald-700/70 text-emerald-200 text-[11px] sm:text-xs font-mono-hud flex items-center gap-1.5 whitespace-nowrap"
              title="Qo‘l silkitish: Tezroq kel! (Q)"
            >
              <Hand className="w-3.5 h-3.5" />
              <span>TEZROQ KEL</span>
              {!showTouch && <span className="text-emerald-400/70">[Q]</span>}
            </button>

            <button
              onClick={() => engineRef.current?.performEmotion('point_monster')}
              className="px-3 py-1.5 bg-black/85 hover:bg-red-950/90 active:bg-red-900 border border-red-700/70 text-red-200 text-[11px] sm:text-xs font-mono-hud flex items-center gap-1.5 whitespace-nowrap"
              title="Qo‘l bilan ko‘rsatish: Orqangda mahluq bor! (R)"
            >
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>MAHLUQ!</span>
              {!showTouch && <span className="text-red-400/70">[R]</span>}
            </button>

            {(hud.canPickupDebris || hud.holdingDebrisLabel) && (
              <button
                onClick={() => engineRef.current?.pickupOrThrowDebris()}
                className={`px-3 py-1.5 border text-[11px] sm:text-xs font-mono-hud font-semibold flex items-center gap-1.5 whitespace-nowrap ${
                  hud.holdingDebrisLabel
                    ? 'bg-orange-950/95 hover:bg-orange-900 active:bg-orange-800 border-orange-500 text-orange-100'
                    : 'bg-amber-950/95 hover:bg-amber-900 active:bg-amber-800 border-amber-500 text-amber-100'
                }`}
                title="Uzilgan mahluq qismini olish yoki tashqariga otish (G)"
              >
                <Hand className="w-3.5 h-3.5" />
                <span>
                  {hud.holdingDebrisLabel
                    ? `OTISH (${hud.holdingDebrisLabel})`
                    : 'OLISH'}
                </span>
                {!showTouch && <span className="opacity-75">[G]</span>}
              </button>
            )}
          </div>

          {/* Bottom Unified Elevator Action Dock */}
          <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 px-3 py-2 bg-black/85 border border-zinc-800 max-w-[96vw]">
            <button
              onClick={() => triggerPanel('open')}
              className="px-3.5 py-2.5 min-h-[44px] bg-zinc-900 hover:bg-zinc-800 active:bg-zinc-700 border border-zinc-700 text-amber-300 text-xs font-mono-hud flex items-center gap-1.5 whitespace-nowrap"
            >
              <DoorOpen className="w-4 h-4" />
              <span>OCHISH</span>
              {!showTouch && <span className="text-zinc-500">[1]</span>}
            </button>

            <button
              onClick={() => triggerPanel('close')}
              className="px-4 py-2.5 min-h-[44px] bg-red-900/90 hover:bg-red-800 active:bg-red-700 border border-red-600 text-white text-xs font-mono-hud font-semibold flex items-center gap-1.5 whitespace-nowrap"
            >
              <DoorClosed className="w-4 h-4" />
              <span>YOPISH</span>
              {!showTouch && <span className="text-red-200/70">[2]</span>}
            </button>

            <button
              onClick={() => triggerPanel('next')}
              className="px-4 py-2.5 min-h-[44px] bg-emerald-900/90 hover:bg-emerald-800 active:bg-emerald-700 border border-emerald-600 text-white text-xs font-mono-hud font-semibold flex items-center gap-1.5 whitespace-nowrap"
            >
              <ArrowDown className="w-4 h-4" />
              <span>PASTGA ▼</span>
              {!showTouch && <span className="text-emerald-200/70">[3]</span>}
            </button>

            <button
              onClick={() => triggerPanel('alarm')}
              disabled={hud.alarmCooldown > 0}
              className={`px-3.5 py-2.5 min-h-[44px] border text-xs font-mono-hud flex items-center gap-1.5 whitespace-nowrap ${
                hud.alarmCooldown > 0
                  ? 'bg-zinc-950 border-zinc-800 text-zinc-500 cursor-not-allowed'
                  : 'bg-zinc-900 hover:bg-red-950 border-red-800 text-red-300'
              }`}
            >
              <Bell className="w-4 h-4" />
              <span>
                {hud.alarmCooldown > 0 ? `${Math.ceil(hud.alarmCooldown)}s` : 'SIGNAL'}
              </span>
              {!showTouch && hud.alarmCooldown <= 0 && (
                <span className="text-zinc-500">[4]</span>
              )}
            </button>
          </div>
        </>
      )}

      {/* ============================================================
          PAUSE MODAL
         ============================================================ */}
      {screen === 'paused' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/85 p-4">
          <div className="w-full max-w-sm bg-zinc-950 border border-zinc-800 p-6 space-y-5">
            <div className="text-center space-y-1">
              <h2 className="font-horror text-2xl text-zinc-100 tracking-wider">PAUZA</h2>
              <p className="text-xs font-mono-hud text-zinc-400">
                {hud.floor}-QAVAT · HIMOYA {hud.integrity}/{hud.maxIntegrity}
              </p>
            </div>
            <div className="flex flex-col gap-2.5">
              <button
                onClick={resumeGame}
                className="w-full py-3 bg-red-800 hover:bg-red-700 text-white text-sm font-semibold tracking-wider"
              >
                DAVOM ETTIRISH
              </button>
              <button
                onClick={() => setActiveModal('settings')}
                className="w-full py-2.5 bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-200 text-sm"
              >
                SOZLAMALAR
              </button>
              <button
                onClick={() => setActiveModal('rules')}
                className="w-full py-2.5 bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-200 text-sm"
              >
                QOIDALAR
              </button>
              <button
                onClick={returnToMenu}
                className="w-full py-2.5 bg-zinc-950 hover:bg-zinc-900 border border-zinc-800 text-zinc-400 text-sm"
              >
                ASOSIY MENYU
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================
          GAME OVER MODAL
         ============================================================ */}
      {screen === 'gameover' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/92 p-4">
          <div className="w-full max-w-md bg-zinc-950 border border-red-900/80 p-8 text-center space-y-6">
            <div className="space-y-2">
              <div className="text-xs font-mono-hud text-red-500 tracking-widest">
                LIFT TO‘XTADI
              </div>
              <h2 className="font-horror text-3xl text-red-500 tracking-wider">
                HALOK BO‘LDINGIZ
              </h2>
              <p className="text-sm text-zinc-300">{hud.deathReason}</p>
            </div>

            <div className="py-3 border-y border-zinc-800 flex justify-center gap-8 font-mono-hud">
              <div>
                <div className="text-xs text-zinc-500">YETILGAN QAVAT</div>
                <div className="text-2xl text-zinc-100">{hud.floor}</div>
              </div>
              <div>
                <div className="text-xs text-zinc-500">O‘TILGAN QAVATLAR</div>
                <div className="text-2xl text-zinc-100">{hud.survivedCount}</div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              <button
                onClick={() => startGame(hud.mode, hud.mode === 'story' ? hud.floor : -1)}
                className="flex-1 py-3 bg-red-800 hover:bg-red-700 text-white text-sm font-semibold flex items-center justify-center gap-2"
              >
                <RotateCcw className="w-4 h-4" />
                QAYTA URINISH
              </button>
              <button
                onClick={returnToMenu}
                className="flex-1 py-3 bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-200 text-sm"
              >
                ASOSIY MENYU
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================
          VICTORY MODAL (Floor 50 -> 1 Escaped + Endless Mode Unlocked!)
         ============================================================ */}
      {screen === 'victory' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/92 p-4">
          <div className="w-full max-w-md bg-zinc-950 border border-amber-700/70 p-8 text-center space-y-6">
            <div className="space-y-2">
              <div className="text-xs font-mono-hud text-emerald-400 tracking-widest">
                50-QAVATDAN 1-QAVATGACHA YETIB KELDINGIZ
              </div>
              <h2 className="font-horror text-3xl text-amber-300 tracking-wider">
                TIRIK QOLDINGIZ
              </h2>
              <p className="text-sm text-zinc-300">
                Siz 50-qavatdan 1-qavatgacha barcha dahshatlardan omon tushdingiz
                {hud.passengerCount > 0
                  ? ` va ${hud.passengerCount} nafar yo‘lovchini oxirigacha olib tushdingiz`
                  : ''}
                . Endi yangi{' '}
                <strong className="text-amber-300">Cheksiz Rejim (Endless Mode)</strong> ochildi!
              </p>
            </div>

            <div className="flex flex-col gap-2.5">
              <button
                onClick={() => startGame('endless', -1)}
                className="w-full py-3 bg-amber-700 hover:bg-amber-600 text-white text-sm font-semibold tracking-wider"
              >
                CHEKSIZ REJIMNI BOSHLASH (ENDLESS)
              </button>
              <button
                onClick={returnToMenu}
                className="w-full py-2.5 bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-200 text-sm"
              >
                ASOSIY MENYU
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Auxiliary Modals */}
      {activeModal === 'rules' && <RulesModal onClose={() => setActiveModal(null)} />}
      {activeModal === 'settings' && (
        <SettingsModal
          settings={settings}
          onChange={handleSettingsChange}
          onToggleFullscreen={toggleFullscreen}
          onClose={() => setActiveModal(null)}
        />
      )}
      {activeModal === 'about' && <AboutModal onClose={() => setActiveModal(null)} />}
    </div>
  );
}
