import { Compass, Hash, Lightbulb, Shuffle } from 'lucide-react';

export function BottomDock({
  canHint,
  showGrid,
  isCameraTransformed,
  onHint,
  onToggleGrid,
  onNewRandom,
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
        className="pointer-events-auto w-11 h-11 rounded-full bg-white border border-[#E2E8F0] shadow-[0_2px_10px_rgba(15,23,42,0.06)] text-[#4B6BFF] flex items-center justify-center hover:bg-[#F8FAFC] active:scale-95 transition-all disabled:opacity-40 cursor-pointer"
      >
        <Lightbulb size={19} strokeWidth={2.1} />
      </button>

      <button
        type="button"
        onClick={onToggleGrid}
        aria-pressed={showGrid}
        aria-label="Toggle grid dots"
        title="Toggle Grid (G)"
        className={`pointer-events-auto w-11 h-11 rounded-full border shadow-[0_2px_10px_rgba(15,23,42,0.06)] flex items-center justify-center active:scale-95 transition-all cursor-pointer ${
          showGrid
            ? 'bg-[#EEF2FF] border-[#C7D2FE] text-[#4B6BFF]'
            : 'bg-white border-[#E2E8F0] text-[#64748B] hover:bg-[#F8FAFC]'
        }`}
      >
        <Hash size={19} strokeWidth={2.1} />
      </button>

      <button
        type="button"
        onClick={onNewRandom}
        aria-label="New random board"
        title="New Random Board (N)"
        className="pointer-events-auto w-11 h-11 rounded-full bg-white border border-[#E2E8F0] shadow-[0_2px_10px_rgba(15,23,42,0.06)] text-[#475569] flex items-center justify-center hover:bg-[#F8FAFC] active:scale-95 transition-all cursor-pointer"
      >
        <Shuffle size={18} strokeWidth={2.1} />
      </button>

      {isCameraTransformed && (
        <button
          type="button"
          onClick={onResetCamera}
          aria-label="Center board"
          title="Center Board (0)"
          className="pointer-events-auto w-11 h-11 rounded-full bg-white border border-[#E2E8F0] shadow-[0_2px_10px_rgba(15,23,42,0.06)] text-[#4B6BFF] flex items-center justify-center hover:bg-[#F8FAFC] active:scale-95 transition-all cursor-pointer"
        >
          <Compass size={19} strokeWidth={2.1} />
        </button>
      )}
    </div>
  );
}
