import { X } from 'lucide-react';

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
        className={`relative w-11 h-6 rounded-full shrink-0 transition-colors cursor-pointer ${
          checked ? 'bg-[#4B6BFF]' : 'bg-[#E2E8F0]'
        }`}
      >
        <span
          className={`block w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
            checked ? 'translate-x-[22px]' : 'translate-x-[2px]'
          }`}
        />
      </button>
    </div>
  );
}

export function SettingsModal({
  open,
  showGrid,
  hapticsEnabled,
  reducedMotion,
  levelNumber,
  onClose,
  onToggleGrid,
  onToggleHaptics,
  onToggleReducedMotion,
  onResetProgress,
}) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/20 p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-heading"
    >
      <div
        className="w-full max-w-xs rounded-2xl bg-white border border-[#E2E8F0] p-5 shadow-lg"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-3">
          <h2
            id="settings-heading"
            className="text-base font-bold text-[#111827] tracking-tight"
          >
            Settings
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="w-9 h-9 -mr-1.5 rounded-full flex items-center justify-center text-[#64748B] hover:bg-[#F1F5F9] cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <div className="divide-y divide-[#F1F5F9]">
          <ToggleRow
            label="Grid Dots"
            description="Show alignment dots on the board"
            checked={showGrid}
            onToggle={onToggleGrid}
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
        </div>

        <div className="mt-4 pt-3 border-t border-[#F1F5F9] flex items-center justify-between">
          <span className="text-xs text-[#64748B] font-mono-tabular">
            Current: Level {levelNumber}
          </span>
          <button
            type="button"
            onClick={onResetProgress}
            disabled={levelNumber <= 1}
            className="min-h-[36px] px-3 rounded-lg text-xs font-semibold text-[#EF4444] hover:bg-[#FEF2F2] disabled:opacity-40 disabled:hover:bg-transparent transition-colors cursor-pointer"
          >
            Reset to Level 1
          </button>
        </div>
      </div>
    </div>
  );
}
