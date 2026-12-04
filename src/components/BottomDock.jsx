import { Compass, Hash, Lightbulb } from 'lucide-react';

export function BottomDock({
  canHint,
  showGrid,
  isCameraTransformed,
  onHint,
  onToggleGrid,
  onResetCamera,
}) {
  return (
    <div
      className="fixed bottom-0 left-0 right-0 z-30 pointer-events-none select-none flex items-center justify-center gap-3.5 px-4 pb-4"
      style={{
        paddingBottom: 'max(0.85rem, env(safe-area-inset-bottom, 0px))',
      }}
    >
      <button
        type="button"
        onClick={onHint}
        disabled={!canHint}
        aria-label="Hint"
        title="Hint (H)"
        className="game-gloss pointer-events-auto w-12 h-12 rounded-2xl bg-gradient-to-b from-[#FEF9C3] to-[#FDE047] border-2 border-[#FACC15] border-b-[5px] border-b-[#CA8A04] shadow-[0_6px_14px_rgba(202,138,4,0.22)] text-[#854D0E] flex items-center justify-center hover:from-[#FEF08A] hover:to-[#FACC15] active:border-b-2 active:translate-y-[3px] transition-all disabled:opacity-40 disabled:active:translate-y-0 disabled:active:border-b-[5px] cursor-pointer"
      >
        <Lightbulb size={21} strokeWidth={2.5} />
      </button>

      <button
        type="button"
        onClick={onToggleGrid}
        aria-pressed={showGrid}
        aria-label="Toggle grid dots"
        title="Toggle Grid (G)"
        className={`game-gloss pointer-events-auto w-12 h-12 rounded-2xl border-2 border-b-[5px] shadow-[0_6px_14px_rgba(15,23,42,0.1)] flex items-center justify-center active:border-b-2 active:translate-y-[3px] transition-all cursor-pointer ${
          showGrid
            ? 'bg-gradient-to-b from-[#F5F7FF] to-[#DFE7FF] border-[#B8C7FF] border-b-[#7C96F8] text-[#3B5BDB] hover:from-white hover:to-[#E8EEFF]'
            : 'bg-gradient-to-b from-white to-[#F1F5F9] border-[#CBD5E1] border-b-[#94A3B8] text-[#64748B] hover:to-[#E2E8F0]'
        }`}
      >
        <Hash size={20} strokeWidth={2.5} />
      </button>

      {isCameraTransformed && (
        <button
          type="button"
          onClick={onResetCamera}
          aria-label="Center board"
          title="Center Board (0)"
          className="game-gloss pointer-events-auto w-12 h-12 rounded-2xl bg-gradient-to-b from-[#F5F7FF] to-[#DFE7FF] border-2 border-[#B8C7FF] border-b-[5px] border-b-[#7C96F8] shadow-[0_6px_14px_rgba(59,91,219,0.16)] text-[#3B5BDB] flex items-center justify-center hover:from-white hover:to-[#E8EEFF] active:border-b-2 active:translate-y-[3px] transition-all cursor-pointer"
        >
          <Compass size={20} strokeWidth={2.4} />
        </button>
      )}
    </div>
  );
}
