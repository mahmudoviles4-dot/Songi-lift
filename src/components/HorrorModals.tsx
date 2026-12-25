import React from 'react';
import { X, Volume2, Monitor, Gamepad2, Maximize, ShieldAlert } from 'lucide-react';
import { ENTITY_CATALOG } from '../game/entities';
import { GameSettings } from '../game/types';

interface RulesModalProps {
  onClose: () => void;
}

export const RulesModal: React.FC<RulesModalProps> = ({ onClose }) => {
  const entities = Object.entries(ENTITY_CATALOG);
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/88 p-4">
      <div className="w-full max-w-3xl max-h-[88vh] flex flex-col bg-zinc-950 border border-zinc-800 shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-800">
          <h2 className="font-horror text-xl tracking-wider text-red-500">
            QOIDALAR VA MAHLUQLAR REYESTRI
          </h2>
          <button
            onClick={onClose}
            className="p-2 text-zinc-400 hover:text-white transition-colors"
            aria-label="Yopish"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-y-auto p-6 space-y-6 text-sm text-zinc-300 leading-relaxed">
          <div className="space-y-2 border-b border-zinc-800/80 pb-5">
            <h3 className="text-base font-semibold text-zinc-100">
              Asosiy O‘yin Qoidalari
            </h3>
            <ul className="space-y-1.5 list-disc pl-5 text-zinc-300">
              <li>
                Siz 50-qavatdan 1-qavatga tushayotgan eski zanglagan lift ichidasiz. Har bir qavatda eshik ochilib uzun qorong‘i yo‘lak ko‘rinadi.
              </li>
              <li>
                <strong className="text-emerald-400">Xavfsiz qavat va Quvilgan yo‘lovchilar:</strong> Yo‘lak xavfsiz bo‘lsa yoki oddiy yo‘lovchi (erkak, ayol, bola, keksa) liftga kirib olsa — <strong className="text-zinc-100">PASTGA ▼</strong> tugmasini bosing. Orqasidan mahluq quvib kelayotgan odam ham tezroq kirishga harakat qiladi — u kirgach darhol <strong className="text-zinc-100">YOPISH</strong>ni bosing!
              </li>
              <li>
                <strong className="text-red-400">Kutilmagan hujumlar va Yuz ochilishi:</strong> Ba’zan odam ko‘rinishidagi niqobli mahluq lift oldiga kelib yuzini ikkiga yorib ochadi; ayrim mahluqlar esa yo‘lak eshiklaridan, devorni buzib tushib yoki motopila bilan lift eshigini teshib hujum qiladi!
              </li>
              <li>
                <strong className="text-red-400">Qisib uzish va Otish:</strong> Mahluq eshikka qo‘li yoki boshini tiqib olsa — <strong className="text-zinc-100">YOPISH [2]</strong> tugmasini bosib uzib tashlang. Lift ichiga tushgan uzilgan qismni <strong className="text-amber-300">[G]</strong> bilan olib mahluqlarga otib haydashingiz mumkin!
              </li>
              <li>
                <strong className="text-amber-400">Favqulodda Signal (🔔):</strong> Yaqinlashayotgan va eshikni motopila bilan teshayotgan mahluqlarni qo‘rqitadi, niqoblangan mimiklarni fosh qiladi.
              </li>
              <li>
                <strong className="text-zinc-100">50-qavatdan 1-qavatgacha</strong> tirik tushsangiz g‘alaba qozonasiz va <strong className="text-red-400">Cheksiz Rejim (Endless Mode)</strong> ochiladi.
              </li>
            </ul>
          </div>

          <div className="space-y-2 border-b border-zinc-800/80 pb-5">
            <h3 className="text-base font-semibold text-zinc-100">
              Boshqaruv
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-zinc-400 font-mono-hud">
              <div className="p-3 bg-zinc-900/70 border border-zinc-800">
                <div className="text-zinc-200 font-semibold mb-1">KOMPYUTER</div>
                <div>WASD — Lift ichida yurish</div>
                <div>Sichqoncha — Kamera aylantirish</div>
                <div>E / Bosish — Tugmalarni ishlatish</div>
                <div>1 / 2 / 3 / 4 — Tezkor lift tugmalari</div>
                <div>G — Uzilgan qismni olish / otish</div>
                <div>Q / R — Qo‘l silkitish / Mahluqni ko‘rsatish</div>
                <div>F — Fonar · ESC — Pauza</div>
              </div>
              <div className="p-3 bg-zinc-900/70 border border-zinc-800">
                <div className="text-zinc-200 font-semibold mb-1">TELEFON</div>
                <div>Chap joystick — Yurish</div>
                <div>O‘ng ekran — Kamerani burish</div>
                <div>Pastki tugmalar — Eshik, Signal va Olish/Otish</div>
                <div>To‘liq ekran — Landscape tavsiya</div>
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <h3 className="text-base font-semibold text-zinc-100 flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-red-500" />
              Qavatlardagi {entities.length} xil Obyekt va Mahluq
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {entities.map(([key, info]) => (
                <div
                  key={key}
                  className="p-3 bg-zinc-900/60 border border-zinc-800/90 flex flex-col gap-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-zinc-100">{info.name}</span>
                    <span
                      className={`text-xs font-mono-hud ${
                        info.dangerous ? 'text-red-400' : 'text-emerald-400'
                      }`}
                    >
                      {info.dangerous ? 'XAVFLI' : 'XAVFSIZ'}
                    </span>
                  </div>
                  <p className="text-xs text-zinc-400">{info.hint}</p>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="px-6 py-4 border-t border-zinc-800 flex justify-end">
          <button
            onClick={onClose}
            className="px-6 py-2 bg-red-700 hover:bg-red-600 text-white text-sm font-medium transition-colors"
          >
            Tushunarli
          </button>
        </div>
      </div>
    </div>
  );
};

interface SettingsModalProps {
  settings: GameSettings;
  onChange: (next: GameSettings) => void;
  onToggleFullscreen: () => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  settings,
  onChange,
  onToggleFullscreen,
  onClose,
}) => {
  const update = <K extends keyof GameSettings>(key: K, val: GameSettings[K]) => {
    onChange({ ...settings, [key]: val });
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/88 p-4">
      <div className="w-full max-w-lg max-h-[90vh] flex flex-col bg-zinc-950 border border-zinc-800 shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-800 shrink-0">
          <h2 className="font-horror text-xl tracking-wider text-zinc-100">
            SOZLAMALAR
          </h2>
          <button
            onClick={onClose}
            className="p-2 text-zinc-400 hover:text-white transition-colors"
            aria-label="Yopish"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5 text-sm overflow-y-auto">
          {/* Audio sliders */}
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-xs font-mono-hud text-zinc-400">
              <Volume2 className="w-4 h-4 text-red-500" />
              OVOZ TIZIMI (3D SPATIAL AUDIO)
            </div>
            {(
              [
                ['masterVolume', 'Umumiy ovoz'],
                ['sfxVolume', 'Effektlar va mahluqlar'],
                ['musicVolume', 'Atmosfera va qo‘rqinchli fon'],
              ] as const
            ).map(([key, label]) => (
              <div key={key} className="space-y-1">
                <div className="flex justify-between text-xs text-zinc-300">
                  <span>{label}</span>
                  <span className="font-mono-hud text-zinc-400">
                    {Math.round(settings[key] * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings[key]}
                  onChange={(e) => update(key, parseFloat(e.target.value))}
                  className="w-full accent-red-600 cursor-pointer"
                />
              </div>
            ))}
          </div>

          {/* Camera Sensitivity */}
          <div className="space-y-2 pt-2 border-t border-zinc-800">
            <div className="flex items-center gap-2 text-xs font-mono-hud text-zinc-400">
              <Gamepad2 className="w-4 h-4 text-red-500" />
              BOSHQARUV
            </div>
            <div className="space-y-1">
              <div className="flex justify-between text-xs text-zinc-300">
                <span>Kamera sezgirligi</span>
                <span className="font-mono-hud text-zinc-400">
                  {settings.sensitivity.toFixed(1)}x
                </span>
              </div>
              <input
                type="range"
                min={0.4}
                max={2.4}
                step={0.1}
                value={settings.sensitivity}
                onChange={(e) => update('sensitivity', parseFloat(e.target.value))}
                className="w-full accent-red-600 cursor-pointer"
              />
            </div>

            <div className="flex items-center justify-between pt-1">
              <span className="text-xs text-zinc-300">Y o‘qini teskari qilish</span>
              <button
                onClick={() => update('invertY', !settings.invertY)}
                className={`px-3 py-1 text-xs font-mono-hud border ${
                  settings.invertY
                    ? 'bg-red-700 border-red-500 text-white'
                    : 'bg-zinc-900 border-zinc-700 text-zinc-400'
                }`}
              >
                {settings.invertY ? 'YOQILGAN' : 'O‘CHIRILGAN'}
              </button>
            </div>

            <div className="flex items-center justify-between pt-1">
              <span className="text-xs text-zinc-300">Sensorli boshqaruv (Telefon)</span>
              <div className="flex gap-1">
                {(['auto', 'on', 'off'] as const).map((mode) => (
                  <button
                    key={mode}
                    onClick={() => update('touchControls', mode)}
                    className={`px-2.5 py-1 text-xs font-mono-hud border ${
                      settings.touchControls === mode
                        ? 'bg-red-700 border-red-500 text-white'
                        : 'bg-zinc-900 border-zinc-700 text-zinc-400'
                    }`}
                  >
                    {mode === 'auto' ? 'AVTO' : mode === 'on' ? 'YOQISH' : 'O‘CHIRISH'}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Graphics & Display */}
          <div className="space-y-2 pt-2 border-t border-zinc-800">
            <div className="flex items-center gap-2 text-xs font-mono-hud text-zinc-400">
              <Monitor className="w-4 h-4 text-red-500" />
              GRAFIKA VA EKRAN
            </div>
            <div className="flex items-center justify-between">
              <span className="text-xs text-zinc-300">Sifat (Post-Processing & Bloom)</span>
              <div className="flex gap-1">
                {(['high', 'balanced'] as const).map((q) => (
                  <button
                    key={q}
                    onClick={() => update('graphicsQuality', q)}
                    className={`px-3 py-1 text-xs font-mono-hud border ${
                      settings.graphicsQuality === q
                        ? 'bg-red-700 border-red-500 text-white'
                        : 'bg-zinc-900 border-zinc-700 text-zinc-400'
                    }`}
                  >
                    {q === 'high' ? 'YUQORI (AAA)' : 'BARQAROR FPS'}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between pt-1">
              <span className="text-xs text-zinc-300">To‘liq ekran rejimi</span>
              <button
                onClick={onToggleFullscreen}
                className="px-3 py-1.5 text-xs font-mono-hud bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-200 flex items-center gap-1.5"
              >
                <Maximize className="w-3.5 h-3.5" />
                FULLSCREEN
              </button>
            </div>
          </div>
        </div>

        <div className="px-6 py-4 border-t border-zinc-800 flex justify-end">
          <button
            onClick={onClose}
            className="px-6 py-2 bg-red-700 hover:bg-red-600 text-white text-sm font-medium transition-colors"
          >
            Saqlash va Chiqish
          </button>
        </div>
      </div>
    </div>
  );
};

interface AboutModalProps {
  onClose: () => void;
}

export const AboutModal: React.FC<AboutModalProps> = ({ onClose }) => {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/88 p-4">
      <div className="w-full max-w-md max-h-[90vh] flex flex-col bg-zinc-950 border border-zinc-800 shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-800 shrink-0">
          <h2 className="font-horror text-xl tracking-wider text-red-500">
            MUALLIF HAQIDA
          </h2>
          <button
            onClick={onClose}
            className="p-2 text-zinc-400 hover:text-white transition-colors"
            aria-label="Yopish"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-6 space-y-4 text-sm text-zinc-300 leading-relaxed overflow-y-auto">
          <p className="text-zinc-100 font-semibold">
            SO‘NGGI LIFT — Birinchi Shaxs 3D Psixologik Horror
          </p>
          <p>
            To‘liq brauzerda ishlaydigan WebGL PBR grafika, dinamik soyalar, aks ettiruvchi nam pol va oyna, 23 xil original 3D obyekt va mahluqlar hamda 3D Spatial Audio tizimi bilan yaratilgan.
          </p>
          <p className="text-xs text-zinc-400 font-mono-hud">
            50 → 1 qavat · Endless Mode · Oflayn ishlaydi · Kompyuter va Android telefonlar (Landscape) uchun moslashtirilgan
          </p>
        </div>
        <div className="px-6 py-4 border-t border-zinc-800 flex justify-end">
          <button
            onClick={onClose}
            className="px-6 py-2 bg-zinc-800 hover:bg-zinc-700 text-white text-sm font-medium transition-colors"
          >
            Yopish
          </button>
        </div>
      </div>
    </div>
  );
};
