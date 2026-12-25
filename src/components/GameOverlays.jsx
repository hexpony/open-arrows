import { useEffect, useState } from 'react';
import {
  Heart,
  HeartCrack,
  Infinity as InfinityIcon,
  Play,
  RotateCcw,
  Settings,
  Trophy,
} from 'lucide-react';
import { DIFFICULTY_TIERS, getDifficultyTier } from '../game/levelGenerator.js';
import { publicAssetUrl } from '../game/assets.js';

const MAX_HEART_STEPS = 9; // 1..8 hearts, 9 = Unlimited (0)

function formatDuration(sec) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function RestartConfirmModal({ open, onCancel, onConfirm }) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-5 bg-slate-900/20 backdrop-blur-[2px]"
      onClick={onCancel}
      role="dialog"
      aria-modal="true"
      aria-labelledby="restart-heading"
    >
      <div
        className="animate-game-pop w-full max-w-xs rounded-3xl bg-white border-2 border-[#CBD5E1] border-b-[6px] border-b-[#94A3B8] p-6 text-center shadow-[0_20px_44px_rgba(15,23,42,0.18)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="game-gloss mx-auto mb-3 w-12 h-12 rounded-2xl bg-gradient-to-b from-[#F5F7FF] to-[#DFE7FF] border-2 border-[#B8C7FF] border-b-[4px] border-b-[#7C96F8] text-[#3B5BDB] flex items-center justify-center">
          <RotateCcw size={21} strokeWidth={2.5} />
        </div>

        <h2
          id="restart-heading"
          className="text-xl font-bold text-[#111827] tracking-tight"
        >
          Restart Puzzle?
        </h2>
        <p className="mt-1.5 text-xs text-[#64748B]">
          Current progress and timer will be reset.
        </p>

        <div className="mt-5 grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            className="game-gloss min-h-[44px] rounded-2xl bg-gradient-to-b from-white to-[#F1F5F9] border-2 border-[#CBD5E1] border-b-[4px] border-b-[#94A3B8] text-xs font-bold text-[#475569] hover:to-[#E2E8F0] active:border-b-2 active:translate-y-[2px] transition-all cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="game-gloss min-h-[44px] rounded-2xl bg-gradient-to-b from-[#FB7185] to-[#E11D48] hover:from-[#FDA4AF] hover:to-[#F43F5E] border-2 border-[#FDA4AF] border-b-[4px] border-b-[#9F1239] text-xs font-bold text-white active:border-b-2 active:translate-y-[2px] transition-all cursor-pointer"
          >
            Restart
          </button>
        </div>
      </div>
    </div>
  );
}

export function GameOverlays({
  phase,
  difficulty,
  difficultyLabel,
  customMode,
  customCols,
  customRows,
  maxHearts,
  elapsedSeconds,
  lastStats,
  onPlay,
  onResume,
  hasSavedRun = false,
  saveWarning = false,
  onSelectDifficulty,
  onToggleCustomMode,
  onChangeCustomSize,
  onSelectMaxHearts,
  onOpenSettings,
  onNextLevel,
  onRetryLevel,
  onNewRandomLevel,
}) {
  const [colsDraft, setColsDraft] = useState(String(customCols));
  const [rowsDraft, setRowsDraft] = useState(String(customRows));
  const [heartsDraft, setHeartsDraft] = useState(
    maxHearts === 0 ? '3' : String(maxHearts)
  );

  useEffect(() => {
    setColsDraft(String(customCols));
  }, [customCols]);

  useEffect(() => {
    setRowsDraft(String(customRows));
  }, [customRows]);

  useEffect(() => {
    if (maxHearts > 0) {
      setHeartsDraft(String(maxHearts));
    }
  }, [maxHearts]);

  if (phase === 'playing') return null;

  const currentTier = getDifficultyTier(difficulty);
  const heartStep =
    maxHearts === 0 ? MAX_HEART_STEPS : Math.min(8, Math.max(1, maxHearts));

  const commitCols = (raw) => {
    const n = Math.max(1, Math.min(999, Math.round(Number(raw) || customCols)));
    setColsDraft(String(n));
    onChangeCustomSize(n, customRows);
  };

  const commitRows = (raw) => {
    const n = Math.max(1, Math.min(999, Math.round(Number(raw) || customRows)));
    setRowsDraft(String(n));
    onChangeCustomSize(customCols, n);
  };

  const commitHearts = (raw) => {
    const n = Math.max(
      1,
      Math.min(99, Math.round(Number(raw) || (maxHearts > 0 ? maxHearts : 3)))
    );
    setHeartsDraft(String(n));
    onSelectMaxHearts(n);
  };

  // Game-board Home screen: Settings at top-right, zero footer, Play -> Difficulty -> Hearts
  if (phase === 'home') {
    return (
      <div className="home-board-bg fixed inset-0 z-40 flex flex-col select-none overflow-y-auto overscroll-contain">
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
            className="game-gloss w-10 h-10 rounded-2xl bg-gradient-to-b from-white to-[#E2E8FF] border-2 border-[#B8C7FF] border-b-[4px] border-b-[#7C96F8] text-[#3B5BDB] flex items-center justify-center hover:to-[#EDF1FF] active:border-b-2 active:translate-y-[2px] transition-all cursor-pointer shadow-sm"
          >
            <Settings size={18} strokeWidth={2.4} />
          </button>
        </div>

        {/* Centered Play -> Difficulty -> Hearts */}
        <div className="flex-1 flex flex-col items-center justify-center px-6 pb-10">
          <div className="flex items-center gap-3 text-[#1E293B]">
            <img
              src={publicAssetUrl('open-arrows.png')}
              alt="Open Arrows"
              className="w-12 h-12 rounded-2xl border-2 border-[#CBD5E1] border-b-[4px] border-b-[#94A3B8] bg-white object-contain shadow-[0_6px_14px_rgba(15,23,42,0.12)]"
            />
            <h1 className="text-[34px] font-bold tracking-tight text-[#1E293B] drop-shadow-[0_2px_0_rgba(255,255,255,0.9)]">
              Open Arrows
            </h1>
          </div>

          <span className="mt-3 inline-flex items-center px-4 py-1 rounded-full bg-white border-2 border-[#C7D2FE] border-b-[3px] border-b-[#93A8F4] text-xs font-bold uppercase tracking-wider text-[#3B5BDB] shadow-xs">
            {customMode
              ? `Custom · ${customCols}×${customRows}`
              : `${currentTier.label} · ${currentTier.cols}×${currentTier.rows}`}
          </span>

          {hasSavedRun && (
            <button
              type="button"
              onClick={onResume}
              className="game-gloss mt-5 w-64 min-h-[48px] rounded-2xl bg-white border-2 border-[#B8C7FF] border-b-[4px] border-b-[#7C96F8] text-[#3B5BDB] text-sm font-bold tracking-wide cursor-pointer"
            >
              CONTINUE
            </button>
          )}
          {saveWarning && (
            <p role="status" className="mt-2 max-w-xs text-center text-xs text-[#B45309]">
              Your browser could not save this puzzle. Keep this page open to continue.
            </p>
          )}

          {/* 1. Play */}
          <button
            type="button"
            onClick={onPlay}
            className="game-gloss mt-7 w-64 min-h-[56px] rounded-2xl bg-gradient-to-b from-[#5B7BFF] to-[#3B5BDB] hover:from-[#6A87FF] hover:to-[#4464E8] border-2 border-[#8BA3FF] border-b-[6px] border-b-[#243EA8] text-white text-lg font-bold tracking-wide shadow-[0_10px_22px_rgba(59,91,219,0.32)] active:border-b-2 active:translate-y-[4px] transition-all cursor-pointer flex items-center justify-center gap-2.5"
          >
            <Play size={20} fill="currentColor" strokeWidth={2} />
            <span>{hasSavedRun ? 'NEW PUZZLE' : 'PLAY'}</span>
          </button>

          {/* Preset vs Custom Mode Switch */}
          <div className="mt-6 w-full max-w-xs grid grid-cols-2 gap-1.5 rounded-2xl bg-[#E2E8F0]/80 border-2 border-[#CBD5E1] p-1">
            <button
              type="button"
              onClick={() => onToggleCustomMode(false)}
              className={`min-h-[34px] rounded-xl text-xs font-bold transition-all cursor-pointer ${
                !customMode
                  ? 'bg-white text-[#3B5BDB] border-2 border-[#B8C7FF] border-b-[3px] border-b-[#7C96F8] shadow-xs'
                  : 'text-[#64748B] hover:text-[#1E293B] border-2 border-transparent'
              }`}
            >
              Preset
            </button>
            <button
              type="button"
              onClick={() => onToggleCustomMode(true)}
              className={`min-h-[34px] rounded-xl text-xs font-bold transition-all cursor-pointer ${
                customMode
                  ? 'bg-white text-[#3B5BDB] border-2 border-[#B8C7FF] border-b-[3px] border-b-[#7C96F8] shadow-xs'
                  : 'text-[#64748B] hover:text-[#1E293B] border-2 border-transparent'
              }`}
            >
              Custom
            </button>
          </div>

          {!customMode ? (
            <>
              {/* 2. Difficulty Slider (9 Levels) */}
              <div className="mt-3.5 w-full max-w-xs rounded-3xl bg-white border-2 border-[#D6E0F5] border-b-[5px] border-b-[#B5C6EC] px-4 py-3.5 shadow-[0_8px_18px_rgba(15,23,42,0.06)]">
                <div className="flex items-center justify-between mb-2.5">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                    Difficulty
                  </span>
                  <span className="text-xs font-bold text-[#1E293B]">
                    {currentTier.level}/9 ·{' '}
                    <span
                      className={
                        currentTier.level >= 8 ? 'text-[#E11D48]' : 'text-[#3B5BDB]'
                      }
                    >
                      {currentTier.label}
                    </span>
                  </span>
                </div>

                <input
                  type="range"
                  min={1}
                  max={DIFFICULTY_TIERS.length}
                  step={1}
                  value={currentTier.level}
                  onChange={(e) => onSelectDifficulty(Number(e.target.value))}
                  aria-label="Difficulty"
                  className="game-slider w-full cursor-pointer"
                  style={{
                    '--slider-pct': `${((currentTier.level - 1) / (DIFFICULTY_TIERS.length - 1)) * 100}%`,
                  }}
                />

                <div className="mt-2 flex items-center justify-between text-[11px] font-semibold text-[#94A3B8]">
                  <span>1 · {DIFFICULTY_TIERS[0].label}</span>
                  <span>
                    {DIFFICULTY_TIERS.length} ·{' '}
                    {DIFFICULTY_TIERS[DIFFICULTY_TIERS.length - 1].label}
                  </span>
                </div>
              </div>

              {/* 3. Hearts Slider */}
              <div className="mt-3.5 w-full max-w-xs rounded-3xl bg-white border-2 border-[#D6E0F5] border-b-[5px] border-b-[#B5C6EC] px-4 py-3.5 shadow-[0_8px_18px_rgba(15,23,42,0.06)]">
                <div className="flex items-center justify-between mb-2.5">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                    Hearts
                  </span>
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-[#E11D48]">
                    {maxHearts === 0 ? (
                      <>
                        <InfinityIcon size={15} strokeWidth={2.5} aria-hidden="true" />
                        <span>Unlimited</span>
                      </>
                    ) : (
                      <>
                        <span>{maxHearts}</span>
                        <Heart
                          size={13}
                          strokeWidth={2.3}
                          className="fill-[#FF2E4C] text-[#E11D48]"
                          aria-hidden="true"
                        />
                      </>
                    )}
                  </span>
                </div>

                <input
                  type="range"
                  min={1}
                  max={MAX_HEART_STEPS}
                  step={1}
                  value={heartStep}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    onSelectMaxHearts(v === MAX_HEART_STEPS ? 0 : v);
                  }}
                  aria-label="Hearts"
                  className="game-slider game-slider-rose w-full cursor-pointer"
                  style={{
                    '--slider-pct': `${((heartStep - 1) / (MAX_HEART_STEPS - 1)) * 100}%`,
                  }}
                />

                <div className="mt-2 flex items-center justify-between text-[11px] font-semibold text-[#94A3B8]">
                  <span>1 ♥</span>
                  <span>∞ Unlimited</span>
                </div>
              </div>
            </>
          ) : (
            <>
              {/* Custom Board Size (1-999) */}
              <div className="mt-3.5 w-full max-w-xs rounded-3xl bg-white border-2 border-[#D6E0F5] border-b-[5px] border-b-[#B5C6EC] px-4 py-3.5 shadow-[0_8px_18px_rgba(15,23,42,0.06)]">
                <div className="flex items-center justify-between mb-2.5">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                    Board Size
                  </span>
                  <span className="text-[11px] font-bold text-[#94A3B8]">
                    1 – 999
                  </span>
                </div>

                <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                  <label className="block">
                    <span className="sr-only">Width (1 to 999)</span>
                    <input
                      type="number"
                      min={1}
                      max={999}
                      inputMode="numeric"
                      value={colsDraft}
                      onChange={(e) => {
                        const raw = e.target.value;
                        setColsDraft(raw);
                        const n = Number(raw);
                        if (Number.isInteger(n) && n >= 1 && n <= 999) {
                          onChangeCustomSize(n, customRows);
                        }
                      }}
                      onBlur={() => commitCols(colsDraft)}
                      className="w-full h-10 px-3 rounded-xl bg-[#F8FAFF] border-2 border-[#CBD5E1] focus:border-[#3B5BDB] outline-none text-center font-mono-tabular text-sm font-bold text-[#1E293B]"
                    />
                  </label>

                  <span className="text-sm font-bold text-[#94A3B8]">×</span>

                  <label className="block">
                    <span className="sr-only">Height (1 to 999)</span>
                    <input
                      type="number"
                      min={1}
                      max={999}
                      inputMode="numeric"
                      value={rowsDraft}
                      onChange={(e) => {
                        const raw = e.target.value;
                        setRowsDraft(raw);
                        const n = Number(raw);
                        if (Number.isInteger(n) && n >= 1 && n <= 999) {
                          onChangeCustomSize(customCols, n);
                        }
                      }}
                      onBlur={() => commitRows(rowsDraft)}
                      className="w-full h-10 px-3 rounded-xl bg-[#F8FAFF] border-2 border-[#CBD5E1] focus:border-[#3B5BDB] outline-none text-center font-mono-tabular text-sm font-bold text-[#1E293B]"
                    />
                  </label>
                </div>
              </div>

              {/* Custom Hearts (1-99 or Unlimited) */}
              <div className="mt-3.5 w-full max-w-xs rounded-3xl bg-white border-2 border-[#D6E0F5] border-b-[5px] border-b-[#B5C6EC] px-4 py-3.5 shadow-[0_8px_18px_rgba(15,23,42,0.06)]">
                <div className="flex items-center justify-between mb-2.5">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                    Hearts
                  </span>
                  <span className="text-[11px] font-bold text-[#94A3B8]">
                    1 – 99
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <input
                      type="number"
                      min={1}
                      max={99}
                      inputMode="numeric"
                      disabled={maxHearts === 0}
                      value={maxHearts === 0 ? '' : heartsDraft}
                      placeholder={maxHearts === 0 ? '∞ Unlimited' : '3'}
                      onChange={(e) => {
                        const raw = e.target.value;
                        setHeartsDraft(raw);
                        const n = Number(raw);
                        if (Number.isInteger(n) && n >= 1 && n <= 99) {
                          onSelectMaxHearts(n);
                        }
                      }}
                      onBlur={() => {
                        if (maxHearts !== 0) commitHearts(heartsDraft);
                      }}
                      aria-label="Custom hearts (1 to 99)"
                      className="w-full h-10 px-3 rounded-xl bg-[#F8FAFF] border-2 border-[#CBD5E1] focus:border-[#E11D48] outline-none text-center font-mono-tabular text-sm font-bold text-[#E11D48] disabled:opacity-60"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      onSelectMaxHearts(
                        maxHearts === 0
                          ? Math.max(1, Math.min(99, Number(heartsDraft) || 3))
                          : 0
                      )
                    }
                    aria-pressed={maxHearts === 0}
                    title="Toggle Unlimited Hearts"
                    className={`game-gloss h-10 px-3.5 rounded-xl border-2 border-b-[4px] text-xs font-bold inline-flex items-center gap-1 transition-all cursor-pointer active:border-b-2 active:translate-y-[2px] ${
                      maxHearts === 0
                        ? 'bg-gradient-to-b from-[#FB7185] to-[#E11D48] border-[#FDA4AF] border-b-[#9F1239] text-white'
                        : 'bg-gradient-to-b from-white to-[#F1F5F9] border-[#CBD5E1] border-b-[#94A3B8] text-[#64748B]'
                    }`}
                  >
                    <InfinityIcon size={15} strokeWidth={2.5} aria-hidden="true" />
                    <span>∞</span>
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    );
  }

  if (phase === 'won') {
    return (
      <div className="fixed inset-0 z-40 flex items-center justify-center p-5 bg-slate-900/20 backdrop-blur-[2px]">
        <div className="animate-game-pop w-full max-w-xs rounded-3xl bg-white border-2 border-[#CBD5E1] border-b-[6px] border-b-[#94A3B8] p-6 text-center shadow-[0_20px_44px_rgba(15,23,42,0.18)]">
          <div className="game-gloss mx-auto mb-3 w-13 h-13 rounded-2xl bg-gradient-to-b from-[#FEF9C3] to-[#FDE047] border-2 border-[#FACC15] border-b-[4px] border-b-[#CA8A04] text-[#854D0E] flex items-center justify-center">
            <Trophy size={24} strokeWidth={2.4} />
          </div>

          <h2 className="text-2xl font-bold text-[#111827] tracking-tight">
            {`${difficultyLabel} Cleared!`}
          </h2>

          <div className="mt-2.5 inline-flex items-center justify-center gap-2 px-3.5 py-1 rounded-full bg-[#F1F5F9] border-2 border-[#E2E8F0] text-xs text-[#475569] font-mono-tabular">
            <span>{formatDuration(elapsedSeconds)}</span>
            <span aria-hidden="true">·</span>
            <span>{lastStats.moves} moves</span>
            {lastStats.mistakes === 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-[#3B5BDB] font-sans font-bold">
                  Flawless
                </span>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={onNextLevel}
            className="game-gloss mt-6 w-full min-h-[48px] rounded-2xl bg-gradient-to-b from-[#5B7BFF] to-[#3B5BDB] hover:from-[#6A87FF] hover:to-[#4464E8] border-2 border-[#8BA3FF] border-b-[5px] border-b-[#243EA8] text-white text-sm font-bold tracking-wide shadow-[0_6px_16px_rgba(59,91,219,0.28)] active:border-b-2 active:translate-y-[3px] transition-all cursor-pointer"
          >
            New Puzzle
          </button>

          <button
            type="button"
            onClick={onRetryLevel}
            className="game-gloss mt-2.5 w-full min-h-[42px] rounded-2xl bg-gradient-to-b from-white to-[#F1F5F9] border-2 border-[#CBD5E1] border-b-[4px] border-b-[#94A3B8] text-xs font-bold text-[#475569] hover:to-[#E2E8F0] active:border-b-2 active:translate-y-[2px] transition-all cursor-pointer"
          >
            Replay
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-5 bg-slate-900/20 backdrop-blur-[2px]">
      <div className="animate-game-pop w-full max-w-xs rounded-3xl bg-white border-2 border-[#CBD5E1] border-b-[6px] border-b-[#94A3B8] p-6 text-center shadow-[0_20px_44px_rgba(15,23,42,0.18)]">
        <div className="game-gloss mx-auto mb-3 w-13 h-13 rounded-2xl bg-gradient-to-b from-[#FEE2E2] to-[#FECACA] border-2 border-[#FCA5A5] border-b-[4px] border-b-[#EF4444] text-[#DC2626] flex items-center justify-center">
          <HeartCrack size={24} strokeWidth={2.4} />
        </div>

        <h2 className="text-2xl font-bold text-[#111827] tracking-tight">
          Out of Hearts
        </h2>
        <p className="mt-1.5 text-xs text-[#64748B]">
          Try clearing unblocked arrows first.
        </p>

        <button
          type="button"
          onClick={onRetryLevel}
          className="game-gloss mt-6 w-full min-h-[48px] rounded-2xl bg-gradient-to-b from-[#5B7BFF] to-[#3B5BDB] hover:from-[#6A87FF] hover:to-[#4464E8] border-2 border-[#8BA3FF] border-b-[5px] border-b-[#243EA8] text-white text-sm font-bold tracking-wide shadow-[0_6px_16px_rgba(59,91,219,0.28)] active:border-b-2 active:translate-y-[3px] transition-all cursor-pointer"
        >
          Try Again
        </button>

        <button
          type="button"
          onClick={onNewRandomLevel}
          className="game-gloss mt-2.5 w-full min-h-[42px] rounded-2xl bg-gradient-to-b from-white to-[#F1F5F9] border-2 border-[#CBD5E1] border-b-[4px] border-b-[#94A3B8] text-xs font-bold text-[#475569] hover:to-[#E2E8F0] active:border-b-2 active:translate-y-[2px] transition-all cursor-pointer"
        >
          New Board
        </button>
      </div>
    </div>
  );
}
