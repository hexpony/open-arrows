import { ChevronLeft, Heart, RotateCcw, Settings } from 'lucide-react';

export function TopBar({
  levelNumber,
  difficultyLabel,
  isAutoDifficulty,
  remainingArrows,
  hearts,
  maxHearts,
  heartShakeKey,
  mode,
  onBackHome,
  onRestart,
  onOpenSettings,
}) {
  const isNightmare = difficultyLabel === 'Nightmare';

  return (
    <header
      className="fixed top-0 left-0 right-0 z-30 pointer-events-none select-none"
      style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}
    >
      <div className="mx-auto max-w-5xl px-3 sm:px-5 pt-2.5 flex items-center justify-between gap-2">
        {/* Left: Back & Restart */}
        <div className="pointer-events-auto flex items-center gap-1">
          <button
            type="button"
            onClick={onBackHome}
            aria-label="Home"
            title="Home"
            className="w-11 h-11 flex items-center justify-center cursor-pointer active:scale-95 transition-transform"
          >
            <span className="w-9 h-9 rounded-full bg-[#EEF2FF] text-[#3B5BDB] flex items-center justify-center hover:bg-[#E0E7FF] transition-colors">
              <ChevronLeft size={19} strokeWidth={2.4} />
            </span>
          </button>

          <button
            type="button"
            onClick={onRestart}
            aria-label="Restart level"
            title="Restart (R)"
            className="w-11 h-11 flex items-center justify-center cursor-pointer active:scale-95 transition-transform"
          >
            <span className="w-9 h-9 rounded-full bg-[#EEF2FF] text-[#3B5BDB] flex items-center justify-center hover:bg-[#E0E7FF] transition-colors">
              <RotateCcw size={16} strokeWidth={2.3} />
            </span>
          </button>
        </div>

        {/* Center: Level / Difficulty & Hearts */}
        <div className="pointer-events-auto flex flex-col items-center justify-center leading-none">
          <div className="flex items-center gap-1.5 text-[13px] font-semibold tracking-tight">
            <span className={isNightmare ? 'text-[#FF2E4C]' : 'text-[#111827]'}>
              {isAutoDifficulty ? `Level ${levelNumber}` : difficultyLabel}
            </span>
            <span className="text-[#CBD5E1]" aria-hidden="true">
              ·
            </span>
            <span className="font-mono-tabular text-[12px] font-medium text-[#64748B]">
              {remainingArrows} left
            </span>
          </div>

          <div className="mt-1.5 h-4 flex items-center justify-center">
            {mode === 'classic' ? (
              <div
                key={heartShakeKey}
                className={`flex items-center gap-1 ${
                  heartShakeKey > 0 ? 'animate-heart-shake' : ''
                }`}
                aria-label={`${hearts} of ${maxHearts} hearts remaining`}
              >
                {Array.from({ length: maxHearts }).map((_, idx) => {
                  const alive = idx < hearts;
                  return (
                    <Heart
                      key={idx}
                      size={15}
                      strokeWidth={2}
                      className="transition-all duration-150"
                      style={{
                        color: alive ? '#FF2E4C' : '#E2E8F0',
                        fill: alive ? '#FF2E4C' : '#E2E8F0',
                        transform: alive ? 'scale(1)' : 'scale(0.84)',
                      }}
                    />
                  );
                })}
              </div>
            ) : (
              <span className="text-[11px] font-medium text-[#94A3B8]">
                Zen Mode
              </span>
            )}
          </div>
        </div>

        {/* Right: Settings */}
        <div className="pointer-events-auto flex items-center justify-end w-[92px]">
          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Settings"
            title="Settings"
            className="w-11 h-11 flex items-center justify-center cursor-pointer active:scale-95 transition-transform"
          >
            <span className="w-9 h-9 rounded-full bg-[#EEF2FF] text-[#3B5BDB] flex items-center justify-center hover:bg-[#E0E7FF] transition-colors">
              <Settings size={18} strokeWidth={2.1} />
            </span>
          </button>
        </div>
      </div>
    </header>
  );
}
