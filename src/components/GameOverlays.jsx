import { Settings } from 'lucide-react';

const DIFFICULTIES = [
  { id: 'auto', label: 'Auto' },
  { id: 'easy', label: 'Easy' },
  { id: 'normal', label: 'Normal' },
  { id: 'hard', label: 'Hard' },
  { id: 'nightmare', label: 'Nightmare' },
];

function formatDuration(sec) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function GameOverlays({
  phase,
  levelNumber,
  difficulty,
  difficultyLabel,
  mode,
  elapsedSeconds,
  lastStats,
  onPlay,
  onSelectDifficulty,
  onSelectMode,
  onOpenSettings,
  onNextLevel,
  onRetryLevel,
  onNewRandomLevel,
}) {
  if (phase === 'playing') return null;

  const isAutoDifficulty = difficulty === 'auto';

  // Pure white Home screen: Settings at top-right, zero footer, Play -> Difficulty -> Mode
  if (phase === 'home') {
    return (
      <div className="fixed inset-0 z-40 bg-white flex flex-col select-none">
        {/* Top-right Settings button */}
        <div
          className="mx-auto w-full max-w-5xl px-3 sm:px-5 pt-2.5 flex items-center justify-end"
          style={{ paddingTop: 'max(0.625rem, env(safe-area-inset-top, 0px))' }}
        >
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

        {/* Centered Play -> Difficulty -> Mode */}
        <div className="flex-1 flex flex-col items-center justify-center px-6 pb-12">
          <div className="flex items-center gap-2 text-[#1E293B]">
            <svg
              width="24"
              height="24"
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden="true"
            >
              <path d="M12 3L22 20H2L12 3Z" fill="#1E293B" />
            </svg>
            <h1 className="text-3xl font-bold tracking-tight">Open Arrows</h1>
          </div>

          <p className="mt-2 text-base font-semibold text-[#4B6BFF]">
            {isAutoDifficulty ? `Level ${levelNumber}` : difficultyLabel}
          </p>

          {/* 1. Play */}
          <button
            type="button"
            onClick={onPlay}
            className="mt-10 w-64 min-h-[50px] rounded-full bg-[#4B6BFF] hover:bg-[#3B5BDB] text-white text-base font-semibold active:scale-[0.98] transition-all cursor-pointer"
          >
            Play
          </button>

          {/* 2. Difficulty */}
          <div className="mt-7 w-full max-w-xs">
            <div className="text-[11px] font-medium text-[#94A3B8] text-center mb-2">
              Difficulty
            </div>
            <div className="flex flex-wrap items-center justify-center gap-1.5">
              {DIFFICULTIES.map((item) => {
                const active = item.id === difficulty;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectDifficulty(item.id)}
                    className={`min-h-[36px] px-3 rounded-full text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-[#111827] text-white'
                        : 'bg-[#F8FAFC] text-[#475569] hover:bg-[#F1F5F9]'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3. Mode */}
          <div className="mt-5 w-full max-w-xs">
            <div className="text-[11px] font-medium text-[#94A3B8] text-center mb-2">
              Mode
            </div>
            <div className="grid grid-cols-2 gap-1.5 max-w-[240px] mx-auto">
              <button
                type="button"
                onClick={() => onSelectMode('classic')}
                className={`min-h-[38px] px-3 rounded-full text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  mode === 'classic'
                    ? 'bg-[#EEF2FF] text-[#3B5BDB]'
                    : 'bg-[#F8FAFC] text-[#64748B] hover:bg-[#F1F5F9]'
                }`}
              >
                Classic (3 ♥)
              </button>
              <button
                type="button"
                onClick={() => onSelectMode('zen')}
                className={`min-h-[38px] px-3 rounded-full text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  mode === 'zen'
                    ? 'bg-[#EEF2FF] text-[#3B5BDB]'
                    : 'bg-[#F8FAFC] text-[#64748B] hover:bg-[#F1F5F9]'
                }`}
              >
                Zen
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (phase === 'won') {
    return (
      <div className="fixed inset-0 z-40 flex items-center justify-center p-5 bg-white/85">
        <div className="w-full max-w-xs rounded-2xl bg-white border border-[#E2E8F0] p-6 text-center shadow-[0_12px_36px_rgba(15,23,42,0.08)]">
          <h2 className="text-xl font-bold text-[#111827] tracking-tight">
            {isAutoDifficulty
              ? `Level ${levelNumber} Complete`
              : `${difficultyLabel} Cleared`}
          </h2>

          <div className="mt-2.5 flex items-center justify-center gap-2 text-xs text-[#64748B] font-mono-tabular">
            <span>{formatDuration(elapsedSeconds)}</span>
            <span aria-hidden="true">·</span>
            <span>{lastStats.moves} moves</span>
            {mode === 'classic' && lastStats.mistakes === 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-[#4B6BFF] font-sans font-semibold">
                  Flawless
                </span>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={onNextLevel}
            className="mt-6 w-full min-h-[46px] rounded-full bg-[#4B6BFF] hover:bg-[#3B5BDB] text-white text-sm font-semibold active:scale-[0.98] transition-all cursor-pointer"
          >
            Next Level
          </button>

          <button
            type="button"
            onClick={onRetryLevel}
            className="mt-2 w-full min-h-[40px] rounded-full text-xs font-medium text-[#64748B] hover:text-[#111827] transition-colors cursor-pointer"
          >
            Replay
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-5 bg-white/85">
      <div className="w-full max-w-xs rounded-2xl bg-white border border-[#E2E8F0] p-6 text-center shadow-[0_12px_36px_rgba(15,23,42,0.08)]">
        <h2 className="text-xl font-bold text-[#111827] tracking-tight">
          Out of Hearts
        </h2>
        <p className="mt-1.5 text-xs text-[#64748B]">
          Try clearing unblocked arrows first.
        </p>

        <button
          type="button"
          onClick={onRetryLevel}
          className="mt-6 w-full min-h-[46px] rounded-full bg-[#4B6BFF] hover:bg-[#3B5BDB] text-white text-sm font-semibold active:scale-[0.98] transition-all cursor-pointer"
        >
          Try Again
        </button>

        <button
          type="button"
          onClick={onNewRandomLevel}
          className="mt-2 w-full min-h-[40px] rounded-full text-xs font-medium text-[#64748B] hover:text-[#111827] transition-colors cursor-pointer"
        >
          New Board
        </button>
      </div>
    </div>
  );
}
