import { ExternalLink, X } from 'lucide-react';

function AudioRow({
  label,
  description,
  checked,
  volume,
  onToggle,
  onChangeVolume,
}) {
  const pct = Math.round(volume * 100);
  return (
    <div className="py-2.5">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="text-sm font-medium text-[#111827]">{label}</div>
          <div className="text-xs text-[#64748B]">{description}</div>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={checked}
          onClick={onToggle}
          className={`relative w-12 h-7 rounded-full shrink-0 border-2 transition-colors cursor-pointer ${
            checked
              ? 'bg-[#4C6EF5] border-[#3B5BDB]'
              : 'bg-[#E2E8F0] border-[#CBD5E1]'
          }`}
        >
          <span
            className={`block w-5 h-5 rounded-full bg-white shadow-[0_2px_0_rgba(15,23,42,0.18)] transition-transform ${
              checked ? 'translate-x-[22px]' : 'translate-x-[2px]'
            }`}
          />
        </button>
      </div>

      <div
        className={`mt-2.5 flex items-center gap-2.5 transition-opacity ${
          checked ? 'opacity-100' : 'opacity-40 pointer-events-none'
        }`}
      >
        <input
          type="range"
          min={0}
          max={100}
          step={1}
          value={pct}
          disabled={!checked}
          onChange={(e) => onChangeVolume(Number(e.target.value) / 100)}
          aria-label={`${label} volume`}
          className="game-slider flex-1 cursor-pointer"
          style={{ '--slider-pct': `${pct}%` }}
        />
        <span className="w-9 text-right font-mono-tabular text-[11px] font-bold text-[#64748B]">
          {pct}%
        </span>
      </div>
    </div>
  );
}

function ToggleRow({ label, description, checked, onToggle }) {
  return (
    <div className="flex items-center justify-between gap-3 py-2.5">
      <div className="min-w-0">
        <div className="text-sm font-medium text-[#111827]">{label}</div>
        <div className="text-xs text-[#64748B]">{description}</div>
      </div>

      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={onToggle}
        className={`relative w-12 h-7 rounded-full shrink-0 border-2 transition-colors cursor-pointer ${
          checked
            ? 'bg-[#4C6EF5] border-[#3B5BDB]'
            : 'bg-[#E2E8F0] border-[#CBD5E1]'
        }`}
      >
        <span
          className={`block w-5 h-5 rounded-full bg-white shadow-[0_2px_0_rgba(15,23,42,0.18)] transition-transform ${
            checked ? 'translate-x-[22px]' : 'translate-x-[2px]'
          }`}
        />
      </button>
    </div>
  );
}

function SegmentedRow({ label, description, value, options, onChange }) {
  return (
    <div className="py-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="text-sm font-medium text-[#111827]">{label}</div>
          <div className="text-xs text-[#64748B]">{description}</div>
        </div>
      </div>

      <div
        className="mt-2 grid gap-1.5 rounded-2xl bg-[#F1F5F9] border border-[#E2E8F0] p-1"
        style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
      >
        {options.map((opt) => {
          const active = opt.id === value;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => onChange(opt.id)}
              aria-pressed={active}
              className={`min-h-[34px] px-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                active
                  ? 'bg-white text-[#3B5BDB] border-2 border-[#C7D2FE] border-b-[3px] border-b-[#93A8F4] shadow-xs'
                  : 'text-[#64748B] hover:text-[#111827] border-2 border-transparent'
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

const ARROW_CAP_OPTIONS = [
  { id: 'round', label: 'Round' },
  { id: 'square', label: 'Square' },
];

const ARROW_SIZE_OPTIONS = [
  { id: 'small', label: 'Small' },
  { id: 'medium', label: 'Medium' },
  { id: 'large', label: 'Large' },
];

export function SettingsModal({
  open,
  bgmEnabled,
  sfxEnabled,
  bgmVolume,
  sfxVolume,
  hapticsEnabled,
  reducedMotion,
  arrowCap,
  arrowSize,
  onClose,
  onToggleBgm,
  onToggleSfx,
  onChangeBgmVolume,
  onChangeSfxVolume,
  onToggleHaptics,
  onToggleReducedMotion,
  onChangeArrowCap,
  onChangeArrowSize,
}) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/20 backdrop-blur-[2px] p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-heading"
    >
      <div
        className="animate-game-pop w-full max-w-xs max-h-[88vh] overflow-y-auto rounded-3xl bg-white border-2 border-[#CBD5E1] border-b-[6px] border-b-[#94A3B8] p-5 shadow-[0_20px_44px_rgba(15,23,42,0.18)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-3">
          <h2
            id="settings-heading"
            className="text-lg font-bold text-[#111827] tracking-tight"
          >
            Settings
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="game-gloss w-9 h-9 rounded-xl bg-gradient-to-b from-white to-[#F1F5F9] border-2 border-[#CBD5E1] border-b-[4px] border-b-[#94A3B8] flex items-center justify-center text-[#64748B] hover:to-[#E2E8F0] active:border-b-2 active:translate-y-[2px] transition-all cursor-pointer"
          >
            <X size={17} strokeWidth={2.6} />
          </button>
        </div>

        <div className="divide-y divide-[#F1F5F9]">
          <AudioRow
            label="Background Music"
            description="Ambient puzzle soundtrack"
            checked={bgmEnabled}
            volume={bgmVolume}
            onToggle={onToggleBgm}
            onChangeVolume={onChangeBgmVolume}
          />

          <AudioRow
            label="Sound Effects"
            description="Arrow taps, bumps, and chimes"
            checked={sfxEnabled}
            volume={sfxVolume}
            onToggle={onToggleSfx}
            onChangeVolume={onChangeSfxVolume}
          />

          <ToggleRow
            label="Haptics"
            description="Vibrate on tap and collision"
            checked={hapticsEnabled}
            onToggle={onToggleHaptics}
          />

          <ToggleRow
            label="Reduced Motion"
            description="Disable board shake and fade effects"
            checked={reducedMotion}
            onToggle={onToggleReducedMotion}
          />

          <SegmentedRow
            label="Arrow Tail"
            description="Shape of arrow ends and corners"
            value={arrowCap}
            options={ARROW_CAP_OPTIONS}
            onChange={onChangeArrowCap}
          />

          <SegmentedRow
            label="Arrow Size"
            description="Thickness of arrows on the board"
            value={arrowSize}
            options={ARROW_SIZE_OPTIONS}
            onChange={onChangeArrowSize}
          />
        </div>

        {/* Project links and license */}
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-[#F1F5F9] pt-2.5 text-[12.5px]">
          <a
            href="https://github.com/hexpony/open-arrows"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[36px] items-center gap-1.5 font-semibold text-[#111827] underline-offset-4 hover:text-[#3B5BDB] hover:underline"
          >
            <ExternalLink size={14} aria-hidden="true" />
            GitHub Repository
          </a>
          <a
            href="https://github.com/hexpony/open-arrows/blob/main/PRIVACY-POLICY.md"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[36px] items-center gap-1.5 font-semibold text-[#111827] underline-offset-4 hover:text-[#3B5BDB] hover:underline"
          >
            <ExternalLink size={14} aria-hidden="true" />
            Privacy Policy
          </a>
          <span className="text-[11px] font-medium text-[#94A3B8]">Open source · GPLv3</span>
        </div>

        <p className="mt-2 pt-2 border-t border-[#F1F5F9] text-center text-[10px] font-medium text-[#94A3B8]">
          Music: &ldquo;Good Morning&rdquo; by Cakeflaps (CC0)
        </p>
      </div>
    </div>
  );
}
