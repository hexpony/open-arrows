import { ChevronLeft, Clock, Heart, Infinity as InfinityIcon, RotateCcw, Settings } from 'lucide-react';

function formatDuration(sec) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function TopBar({
  elapsedSeconds,
  remainingArrows,
  hearts,
  maxHearts,
  heartShakeKey,
  onBackHome,
  onRestart,
  onOpenSettings,
}) {
  return (
    <header
      className="fixed top-0 left-0 right-0 z-30 pointer-events-none select-none"
      style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}
    >
      <div className="mx-auto max-w-5xl px-3 sm:px-5 pt-2.5 grid grid-cols-[1fr_auto_1fr] items-center gap-2">
        {/* Left: Back & Restart */}
        <div className="pointer-events-auto justify-self-start flex items-center gap-2">
          <button
            type="button"
            onClick={onBackHome}
            aria-label="Home"
            title="Home"
            className="game-gloss w-10 h-10 rounded-2xl bg-gradient-to-b from-[#F5F7FF] to-[#DFE7FF] border-2 border-[#B8C7FF] border-b-[4px] border-b-[#7C96F8] text-[#3B5BDB] flex items-center justify-center hover:from-white hover:to-[#E8EEFF] active:border-b-2 active:translate-y-[2px] transition-all cursor-pointer shadow-sm"
          >
            <ChevronLeft size={20} strokeWidth={2.7} />
          </button>

          <button
            type="button"
            onClick={onRestart}
            aria-label="Restart level"
            title="Restart (R)"
            className="game-gloss w-10 h-10 rounded-2xl bg-gradient-to-b from-[#F5F7FF] to-[#DFE7FF] border-2 border-[#B8C7FF] border-b-[4px] border-b-[#7C96F8] text-[#3B5BDB] flex items-center justify-center hover:from-white hover:to-[#E8EEFF] active:border-b-2 active:translate-y-[2px] transition-all cursor-pointer shadow-sm"
          >
            <RotateCcw size={17} strokeWidth={2.6} />
          </button>
        </div>

        {/* Center: Timer, Arrows Left & Hearts */}
        <div className="pointer-events-auto justify-self-center px-4 py-1.5 rounded-3xl bg-gradient-to-b from-white to-[#F4F7FF] border-2 border-[#CBD5E1] border-b-[5px] border-b-[#94A3B8] shadow-[0_6px_14px_rgba(15,23,42,0.08)] flex flex-col items-center justify-center leading-none">
          <div className="flex items-center gap-1.5 text-[13px] font-bold tracking-tight">
            <span className="inline-flex items-center gap-1 font-mono-tabular text-[13px] font-bold text-[#111827]">
              <Clock size={13} strokeWidth={2.5} className="text-[#3B5BDB]" aria-hidden="true" />
              {formatDuration(elapsedSeconds)}
            </span>
            <span className="text-[#CBD5E1]" aria-hidden="true">
              ·
            </span>
            <span className="font-mono-tabular text-[12px] font-semibold text-[#64748B]">
              {remainingArrows} left
            </span>
          </div>

          <div className="mt-1.5 h-4 flex items-center justify-center">
            {maxHearts > 8 ? (
              <div
                key={heartShakeKey}
                className={`inline-flex items-center gap-1 ${
                  heartShakeKey > 0 ? 'animate-heart-shake' : ''
                }`}
                aria-label={`${hearts} of ${maxHearts} hearts remaining`}
              >
                <Heart
                  size={14}
                  strokeWidth={2.3}
                  style={{ color: '#E11D48', fill: '#FF2E4C' }}
                  aria-hidden="true"
                />
                <span className="font-mono-tabular text-[12px] font-bold text-[#E11D48]">
                  {hearts}/{maxHearts}
                </span>
              </div>
            ) : maxHearts > 0 ? (
              <div
                key={heartShakeKey}
                className={`flex items-center ${maxHearts > 5 ? 'gap-0.5' : 'gap-1'} ${
                  heartShakeKey > 0 ? 'animate-heart-shake' : ''
                }`}
                aria-label={`${hearts} of ${maxHearts} hearts remaining`}
              >
                {Array.from({ length: maxHearts }).map((_, idx) => {
                  const alive = idx < hearts;
                  return (
                    <Heart
                      key={idx}
                      size={maxHearts > 5 ? 13 : 16}
                      strokeWidth={2.2}
                      className="transition-all duration-150"
                      style={{
                        color: alive ? '#E11D48' : '#CBD5E1',
                        fill: alive ? '#FF2E4C' : '#E2E8F0',
                        transform: alive ? 'scale(1)' : 'scale(0.84)',
                      }}
                    />
                  );
                })}
              </div>
            ) : (
              <span
                className="inline-flex items-center gap-1 text-[11px] font-extrabold text-[#E11D48]"
                aria-label="Unlimited hearts"
              >
                <InfinityIcon size={15} strokeWidth={2.6} aria-hidden="true" />
                <Heart
                  size={14}
                  strokeWidth={2.2}
                  style={{ color: '#E11D48', fill: '#FF2E4C' }}
                  aria-hidden="true"
                />
              </span>
            )}
          </div>
        </div>

        {/* Right: Settings */}
        <div className="pointer-events-auto justify-self-end flex items-center justify-end">
          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Settings"
            title="Settings"
            className="game-gloss w-10 h-10 rounded-2xl bg-gradient-to-b from-[#F5F7FF] to-[#DFE7FF] border-2 border-[#B8C7FF] border-b-[4px] border-b-[#7C96F8] text-[#3B5BDB] flex items-center justify-center hover:from-white hover:to-[#E8EEFF] active:border-b-2 active:translate-y-[2px] transition-all cursor-pointer shadow-sm"
          >
            <Settings size={18} strokeWidth={2.4} />
          </button>
        </div>
      </div>
    </header>
  );
}
