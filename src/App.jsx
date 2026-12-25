import { useCallback, useEffect, useRef, useState } from 'react';
import { BottomDock } from './components/BottomDock.jsx';
import { GameOverlays, RestartConfirmModal } from './components/GameOverlays.jsx';
import { SettingsModal } from './components/SettingsModal.jsx';
import { TopBar } from './components/TopBar.jsx';
import { gameAudio } from './game/audio.js';
import { publicAssetUrl } from './game/assets.js';
import { createLevelGenerator } from './game/levelGeneration.js';
import { createSessionTasks } from './game/sessionTasks.js';
import { RUN_VERSION, GENERATOR_VERSION, readSavedRun, writeSavedRun, clearSavedRun, canRestoreRun } from './game/session.js';
import { generateLevel } from './game/levelGenerator.js';
import { PixiArrowsEngine } from './game/PixiArrowsEngine.js';
import { createRandomSeed } from './game/rng.js';

const DEFAULT_MAX_HEARTS = 3;
const STORAGE_KEY = 'open-arrows:v1.2';
const VALID_ARROW_CAPS = ['round', 'square'];
const VALID_ARROW_SIZES = ['small', 'medium', 'large'];

function normalizeHearts(val) {
  if (typeof val === 'number' && Number.isInteger(val) && val >= 0 && val <= 99) {
    return val;
  }
  return DEFAULT_MAX_HEARTS;
}

function clampGridDim(val, fallback) {
  if (typeof val === 'number' && Number.isFinite(val)) {
    return Math.max(1, Math.min(999, Math.round(val)));
  }
  return fallback;
}

function clampVolume(val, fallback) {
  if (typeof val === 'number' && Number.isFinite(val)) {
    return Math.max(0, Math.min(1, Math.round(val * 100) / 100));
  }
  return fallback;
}

function normalizeDifficulty(val) {
  if (typeof val === 'number' && Number.isFinite(val)) {
    return Math.max(1, Math.min(9, Math.round(val)));
  }
  if (val === 'easy') return 3;
  if (val === 'hard') return 6;
  if (val === 'nightmare') return 9;
  return 4;
}

function loadPrefs() {
  const defaults = {
    maxHearts: DEFAULT_MAX_HEARTS,
    difficulty: 4,
    customMode: false,
    customCols: 20,
    customRows: 20,
    bgmEnabled: true,
    sfxEnabled: true,
    bgmVolume: 0.25,
    sfxVolume: 0.75,
    hapticsEnabled: true,
    arrowCap: 'square',
    arrowSize: 'medium',
    reducedMotion:
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  };
  if (typeof window === 'undefined') return defaults;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    return {
      maxHearts: normalizeHearts(parsed.maxHearts),
      difficulty: normalizeDifficulty(parsed.difficulty),
      customMode: typeof parsed.customMode === 'boolean' ? parsed.customMode : false,
      customCols: clampGridDim(parsed.customCols, 20),
      customRows: clampGridDim(parsed.customRows, 20),
      bgmEnabled:
        typeof parsed.bgmEnabled === 'boolean' ? parsed.bgmEnabled : true,
      sfxEnabled:
        typeof parsed.sfxEnabled === 'boolean' ? parsed.sfxEnabled : true,
      bgmVolume: clampVolume(parsed.bgmVolume, defaults.bgmVolume),
      sfxVolume: clampVolume(parsed.sfxVolume, defaults.sfxVolume),
      hapticsEnabled:
        typeof parsed.hapticsEnabled === 'boolean'
          ? parsed.hapticsEnabled
          : true,
      arrowCap: VALID_ARROW_CAPS.includes(parsed.arrowCap)
        ? parsed.arrowCap
        : defaults.arrowCap,
      arrowSize: VALID_ARROW_SIZES.includes(parsed.arrowSize)
        ? parsed.arrowSize
        : defaults.arrowSize,
      reducedMotion:
        typeof parsed.reducedMotion === 'boolean'
          ? parsed.reducedMotion
          : defaults.reducedMotion,
    };
  } catch {
    return defaults;
  }
}

export default function App() {
  const [initialPrefs] = useState(loadPrefs);

  const [maxHearts, setMaxHearts] = useState(initialPrefs.maxHearts);
  const [difficulty, setDifficulty] = useState(initialPrefs.difficulty);
  const [customMode, setCustomMode] = useState(initialPrefs.customMode);
  const [customCols, setCustomCols] = useState(initialPrefs.customCols);
  const [customRows, setCustomRows] = useState(initialPrefs.customRows);
  const [bgmEnabled, setBgmEnabled] = useState(initialPrefs.bgmEnabled);
  const [sfxEnabled, setSfxEnabled] = useState(initialPrefs.sfxEnabled);
  const [bgmVolume, setBgmVolume] = useState(initialPrefs.bgmVolume);
  const [sfxVolume, setSfxVolume] = useState(initialPrefs.sfxVolume);
  const [hapticsEnabled, setHapticsEnabled] = useState(
    initialPrefs.hapticsEnabled
  );
  const [reducedMotion, setReducedMotion] = useState(
    initialPrefs.reducedMotion
  );
  const [arrowCap, setArrowCap] = useState(initialPrefs.arrowCap);
  const [arrowSize, setArrowSize] = useState(initialPrefs.arrowSize);

  const [phase, setPhase] = useState('home');
  const [splashState, setSplashState] = useState('visible');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [restartConfirmOpen, setRestartConfirmOpen] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [generationError, setGenerationError] = useState('');
  const [savedRun, setSavedRun] = useState(readSavedRun);
  const [saveWarning, setSaveWarning] = useState(false);

  // Only a small background board is synchronous; playable boards use a Worker.
  const [level, setLevel] = useState(() => generateLevel(1, createRandomSeed(), 1));
  const [showGrid, setShowGrid] = useState(() => level.cols <= 10);
  const [hearts, setHearts] = useState(initialPrefs.maxHearts);
  const [heartShakeKey, setHeartShakeKey] = useState(0);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [lastStats, setLastStats] = useState({ moves: 0, mistakes: 0 });

  const [snapshot, setSnapshot] = useState({
    remainingArrows: level.arrows.length,
    totalArrows: level.arrows.length,
    moves: 0,
    mistakes: 0,
    isTransformed: false,
    canHint: true,
  });

  const hostRef = useRef(null);
  const engineRef = useRef(null);
  const maxHeartsRef = useRef(maxHearts);
  const phaseRef = useRef(phase);
  const heartsRef = useRef(hearts);
  const activeConfigRef = useRef(null);
  const levelRef = useRef(level);
  const elapsedRef = useRef(elapsedSeconds);
  const tasksRef = useRef(null);
  const generatingRef = useRef(false);
  const generationRequestRef = useRef(0);
  const endingRef = useRef(false);
  const saveRef = useRef(() => {});

  maxHeartsRef.current = maxHearts;
  phaseRef.current = phase;
  heartsRef.current = hearts;
  elapsedRef.current = elapsedSeconds;

  const changePhase = useCallback((next) => {
    phaseRef.current = next;
    setPhase(next);
  }, []);

  const discardSavedRun = useCallback(() => {
    clearSavedRun();
    setSavedRun(null);
    setSaveWarning(false);
  }, []);

  const persistRun = useCallback(() => {
    const engine = engineRef.current;
    const config = activeConfigRef.current;
    if (!engine || !config || generatingRef.current || endingRef.current) return;
    if (phaseRef.current !== 'playing' && phaseRef.current !== 'home') return;
    const progress = engine.getProgress();
    if (progress.removedArrowIds.length >= levelRef.current.arrows.length ||
        (config.maxHearts > 0 && heartsRef.current === 0)) {
      discardSavedRun();
      return;
    }
    const run = {
      version: RUN_VERSION,
      generatorVersion: GENERATOR_VERSION,
      seed: levelRef.current.seed,
      config,
      hearts: heartsRef.current,
      elapsedSeconds: elapsedRef.current,
      progress,
    };
    setSavedRun(run);
    setSaveWarning(!writeSavedRun(run));
  }, [discardSavedRun]);
  saveRef.current = persistRun;

  useEffect(() => {
    if (initialPrefs.reducedMotion) {
      const doneTimer = window.setTimeout(() => setSplashState('done'), 600);
      return () => window.clearTimeout(doneTimer);
    }
    const fadeTimer = window.setTimeout(() => setSplashState('fading'), 1100);
    const doneTimer = window.setTimeout(() => setSplashState('done'), 1450);
    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(doneTimer);
    };
  }, [initialPrefs.reducedMotion]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          maxHearts,
          difficulty,
          customMode,
          customCols,
          customRows,
          bgmEnabled,
          sfxEnabled,
          bgmVolume,
          sfxVolume,
          hapticsEnabled,
          reducedMotion,
          arrowCap,
          arrowSize,
        })
      );
    } catch {
      // Ignore storage errors
    }
  }, [
    maxHearts,
    difficulty,
    customMode,
    customCols,
    customRows,
    bgmEnabled,
    sfxEnabled,
    bgmVolume,
    sfxVolume,
    hapticsEnabled,
    reducedMotion,
    arrowCap,
    arrowSize,
  ]);

  useEffect(() => {
    gameAudio.setBgmEnabled(bgmEnabled);
  }, [bgmEnabled]);

  useEffect(() => {
    gameAudio.setSfxEnabled(sfxEnabled);
  }, [sfxEnabled]);

  useEffect(() => {
    gameAudio.setBgmVolume(bgmVolume);
  }, [bgmVolume]);

  useEffect(() => {
    gameAudio.setSfxVolume(sfxVolume);
  }, [sfxVolume]);

  useEffect(() => {
    const unlockOnce = () => {
      gameAudio.unlock();
    };
    const onVisibilityChange = () => {
      gameAudio.setHidden(document.hidden);
      if (document.hidden) saveRef.current();
    };
    const onPageHide = () => saveRef.current();
    window.addEventListener('pointerdown', unlockOnce, { once: true, passive: true });
    window.addEventListener('keydown', unlockOnce, { once: true });
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('pagehide', onPageHide);
    return () => {
      window.removeEventListener('pointerdown', unlockOnce);
      window.removeEventListener('keydown', unlockOnce);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('pagehide', onPageHide);
    };
  }, []);

  useEffect(() => {
    engineRef.current?.setHapticsEnabled(hapticsEnabled);
  }, [hapticsEnabled]);

  useEffect(() => {
    engineRef.current?.setReducedMotion(reducedMotion);
  }, [reducedMotion]);

  useEffect(() => {
    engineRef.current?.setArrowCap(arrowCap);
  }, [arrowCap]);

  useEffect(() => {
    engineRef.current?.setArrowSize(arrowSize);
  }, [arrowSize]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const tasks = createSessionTasks({ generator: createLevelGenerator() });
    tasksRef.current = tasks;
    const engine = new PixiArrowsEngine(host, {
      onSnapshot: (next) => {
        setSnapshot(next);
      },
      onEscape: (remainingArrows) => {
        gameAudio.playEscape();
        if (remainingArrows === 0) {
          endingRef.current = true;
          discardSavedRun();
        }
      },
      onCollision: () => {
        if (phaseRef.current !== 'playing' || endingRef.current) return;
        gameAudio.playCollision();
        if (maxHeartsRef.current > 0) {
          const nextHearts = Math.max(0, heartsRef.current - 1);
          heartsRef.current = nextHearts;
          setHearts(nextHearts);
          setHeartShakeKey((k) => k + 1);

          if (nextHearts === 0) {
            endingRef.current = true;
            engine.setInteractive(false);
            discardSavedRun();
            tasks.scheduleOutcome(() => {
              gameAudio.playLose();
              changePhase('lost');
            }, 280);
          }
        }
      },
      onLevelComplete: (stats) => {
        if (phaseRef.current !== 'playing') return;
        endingRef.current = true;
        setLastStats(stats);
        engine.setInteractive(false);
        discardSavedRun();
        gameAudio.playWin();
        changePhase('won');
      },
    });

    engineRef.current = engine;
    engine.setHapticsEnabled(initialPrefs.hapticsEnabled);
    engine.setReducedMotion(initialPrefs.reducedMotion);
    engine.setArrowCap(initialPrefs.arrowCap);
    engine.setArrowSize(initialPrefs.arrowSize);
    engine.setShowGrid(level.cols <= 10);
    engine.loadLevel(level);
    engine.setInteractive(false);
    void engine.init().catch(() => {
      if (!engine.destroyed) setGenerationError('The game could not start. Please reload or try another browser.');
    });

    return () => {
      saveRef.current();
      tasks.dispose();
      tasksRef.current = null;
      engine.destroy();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    engineRef.current?.setInteractive(
      phase === 'playing' && !settingsOpen && !restartConfirmOpen && !isGenerating && !generationError && !endingRef.current
    );
  }, [phase, settingsOpen, restartConfirmOpen, isGenerating, generationError]);

  useEffect(() => {
    if (phase !== 'playing' || settingsOpen || restartConfirmOpen || isGenerating || generationError) return;
    const id = window.setInterval(() => {
      setElapsedSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [phase, settingsOpen, restartConfirmOpen, isGenerating, generationError]);

  useEffect(() => {
    engineRef.current?.setShowGrid(showGrid);
  }, [showGrid]);

  useEffect(() => {
    if (phase === 'playing' && !isGenerating) {
      if (snapshot.remainingArrows === 0) discardSavedRun();
      else persistRun();
    }
  }, [phase, isGenerating, snapshot.moves, snapshot.mistakes, snapshot.remainingArrows, hearts, persistRun, discardSavedRun]);

  useEffect(() => {
    if (phase === 'playing' && elapsedSeconds % 5 === 0) persistRun();
  }, [phase, elapsedSeconds, persistRun]);

  const loadNewLevel = useCallback((nextLevel, config, resume = null) => {
    activeConfigRef.current = config;
    levelRef.current = nextLevel;
    endingRef.current = false;
    setLevel(nextLevel);
    setMaxHearts(config.maxHearts);
    maxHeartsRef.current = config.maxHearts;
    const nextHearts = resume?.hearts ?? config.maxHearts;
    setHearts(nextHearts);
    heartsRef.current = nextHearts;
    setElapsedSeconds(resume?.elapsedSeconds ?? 0);
    elapsedRef.current = resume?.elapsedSeconds ?? 0;
    setHeartShakeKey(0);
    setShowGrid(nextLevel.cols <= 10);
    engineRef.current?.setShowGrid(nextLevel.cols <= 10);
    engineRef.current?.loadLevel(nextLevel, resume?.progress ?? null);
    changePhase('playing');
  }, [changePhase]);

  const startGame = useCallback(async (seed, config, resume = null) => {
    if (!tasksRef.current || generatingRef.current) return;
    if (endingRef.current && phaseRef.current === 'playing') return;
    persistRun();
    const requestId = ++generationRequestRef.current;
    generatingRef.current = true;
    setIsGenerating(true);
    setGenerationError('');
    setRestartConfirmOpen(false);
    engineRef.current?.setInteractive(false);
    try {
      await tasksRef.current.startLevel({
        levelNumber: 1,
        seed,
        difficultyLevel: config.difficultyLevel,
        customDims: config.customDims,
      }, nextLevel => {
        if (resume && !canRestoreRun(resume, nextLevel)) {
          discardSavedRun();
          throw new Error('This saved puzzle cannot be restored. Please start a new puzzle.');
        }
        loadNewLevel(nextLevel, config, resume);
        if (resume) {
          setDifficulty(config.difficultyLevel);
          setCustomMode(Boolean(config.customDims));
          if (config.customDims) {
            setCustomCols(config.customDims.cols);
            setCustomRows(config.customDims.rows);
          }
        }
      });
    } catch (error) {
      if (requestId === generationRequestRef.current) {
        setGenerationError(resume
          ? 'This saved puzzle could not be loaded. You can retry or start a new puzzle.'
          : 'This puzzle could not be created. Please try again or choose a smaller board.');
      }
    } finally {
      if (requestId === generationRequestRef.current) {
        generatingRef.current = false;
        setIsGenerating(false);
        if (endingRef.current && phaseRef.current === 'playing' && activeConfigRef.current?.maxHearts > 0 && heartsRef.current === 0) {
          changePhase('lost');
        }
      }
    }
  }, [persistRun, loadNewLevel, discardSavedRun, changePhase]);

  const handleCancelGeneration = useCallback(() => {
    generationRequestRef.current++;
    tasksRef.current?.cancel();
    generatingRef.current = false;
    setIsGenerating(false);
    if (endingRef.current && phaseRef.current === 'playing' && activeConfigRef.current?.maxHearts > 0 && heartsRef.current === 0) {
      changePhase('lost');
    }
  }, [changePhase]);

  const handlePlay = useCallback(() => {
    gameAudio.playUiTap();
    void startGame(createRandomSeed(), {
      difficultyLevel: difficulty,
      customDims: customMode ? { cols: customCols, rows: customRows } : null,
      maxHearts,
    });
  }, [startGame, difficulty, customMode, customCols, customRows, maxHearts]);

  const handleResume = useCallback(() => {
    if (savedRun) void startGame(savedRun.seed, savedRun.config, savedRun);
  }, [savedRun, startGame]);

  const handleBackHome = useCallback(() => {
    persistRun();
    tasksRef.current?.cancel();
    changePhase('home');
  }, [persistRun, changePhase]);

  const handleRestartLevel = useCallback(() => {
    if (activeConfigRef.current) void startGame(levelRef.current.seed, activeConfigRef.current);
  }, [startGame]);

  const handleRequestRestart = useCallback(() => {
    if (!generatingRef.current && !(endingRef.current && phaseRef.current === 'playing')) {
      setRestartConfirmOpen(true);
    }
  }, []);

  const handleNewRandomLevel = useCallback(() => {
    if (activeConfigRef.current) void startGame(createRandomSeed(), activeConfigRef.current);
  }, [startGame]);

  const handleNextLevel = handleNewRandomLevel;

  const handleHint = useCallback(() => {
    if (engineRef.current?.triggerHint()) {
      gameAudio.playHint();
    }
  }, []);

  const handleToggleGrid = useCallback(() => {
    gameAudio.playUiTap();
    setShowGrid((prev) => !prev);
  }, []);

  const handleResetCamera = useCallback(() => {
    engineRef.current?.resetCamera(true);
  }, []);

  const handleSelectMaxHearts = useCallback((nextCount) => {
    const normalized = normalizeHearts(nextCount);
    setMaxHearts(normalized);
  }, []);

  const handleSelectDifficulty = useCallback((nextDiff) => {
    setDifficulty(normalizeDifficulty(nextDiff));
  }, []);

  const handleChangeCustomSize = useCallback((nextCols, nextRows) => {
    setCustomCols(clampGridDim(nextCols, 20));
    setCustomRows(clampGridDim(nextRows, 20));
  }, []);

  const handleToggleBgm = useCallback(() => {
    gameAudio.playUiTap();
    setBgmEnabled((prev) => !prev);
  }, []);

  const handleToggleSfx = useCallback(() => {
    setSfxEnabled((prev) => {
      const next = !prev;
      if (next) {
        gameAudio.setSfxEnabled(true);
        gameAudio.playUiTap();
      }
      return next;
    });
  }, []);

  const handleToggleHaptics = useCallback(() => {
    gameAudio.playUiTap();
    setHapticsEnabled((prev) => !prev);
  }, []);

  const handleToggleReducedMotion = useCallback(() => {
    setReducedMotion((prev) => !prev);
  }, []);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (isGenerating) {
        if (e.key === 'Escape') handleCancelGeneration();
        return;
      }
      if (generationError) {
        if (e.key === 'Escape') setGenerationError('');
        return;
      }
      if (endingRef.current && phase === 'playing') return;
      if (e.key === 'Escape' && restartConfirmOpen) {
        setRestartConfirmOpen(false);
        return;
      }
      if (restartConfirmOpen) {
        if (e.key === 'Enter') {
          e.preventDefault();
          handleRestartLevel();
        }
        return;
      }
      if (e.key === 'Escape' && settingsOpen) {
        setSettingsOpen(false);
        return;
      }
      if (settingsOpen) return;

      const k = e.key.toLowerCase();
      if (phase === 'playing') {
        if (k === 'h') handleHint();
        else if (k === 'r') handleRequestRestart();
        else if (k === 'n') handleNewRandomLevel();
        else if (k === 'g') handleToggleGrid();
        else if (k === '0') handleResetCamera();
        else if (k === '+' || k === '=') engineRef.current?.zoomBy(1.18);
        else if (k === '-') engineRef.current?.zoomBy(0.85);
      } else if (phase === 'won' && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        handleNextLevel();
      } else if (phase === 'lost' && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        handleRestartLevel();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    phase,
    settingsOpen,
    restartConfirmOpen,
    handleHint,
    handleRestartLevel,
    handleRequestRestart,
    handleNewRandomLevel,
    handleToggleGrid,
    handleResetCamera,
    handleNextLevel,
    isGenerating,
    generationError,
    handleCancelGeneration,
  ]);

  return (
    <main data-reduced-motion={String(reducedMotion)} className="relative w-full h-full bg-white overflow-hidden select-none">
      {/* Full-viewport 2-batch demand-driven PixiJS Canvas */}
      <div
        ref={hostRef}
        className="fixed inset-0 w-full h-full"
        aria-label="Open Arrows puzzle board"
      />

      {/* Gameplay Top Bar (No logo/title) */}
      {phase !== 'home' && (
        <TopBar
          elapsedSeconds={elapsedSeconds}
          remainingArrows={snapshot.remainingArrows}
          hearts={hearts}
          maxHearts={maxHearts}
          heartShakeKey={heartShakeKey}
          onBackHome={handleBackHome}
          onRestart={handleRequestRestart}
          onOpenSettings={() => setSettingsOpen(true)}
        />
      )}

      {/* Gameplay Floating Circular Controls */}
      {phase === 'playing' && (
        <BottomDock
          canHint={snapshot.canHint}
          showGrid={showGrid}
          isCameraTransformed={snapshot.isTransformed}
          onHint={handleHint}
          onToggleGrid={handleToggleGrid}
          onResetCamera={handleResetCamera}
        />
      )}

      {/* Home, Victory, and Game Over Overlays */}
      <GameOverlays
        phase={phase}
        difficulty={difficulty}
        difficultyLabel={level.difficultyLabel}
        customMode={customMode}
        customCols={customCols}
        customRows={customRows}
        maxHearts={maxHearts}
        elapsedSeconds={elapsedSeconds}
        lastStats={lastStats}
        onPlay={handlePlay}
        onResume={handleResume}
        hasSavedRun={Boolean(savedRun)}
        saveWarning={saveWarning}
        onSelectDifficulty={handleSelectDifficulty}
        onToggleCustomMode={setCustomMode}
        onChangeCustomSize={handleChangeCustomSize}
        onSelectMaxHearts={handleSelectMaxHearts}
        onOpenSettings={() => setSettingsOpen(true)}
        onNextLevel={handleNextLevel}
        onRetryLevel={handleRestartLevel}
        onNewRandomLevel={handleNewRandomLevel}
      />

      <RestartConfirmModal
        open={restartConfirmOpen}
        onCancel={() => setRestartConfirmOpen(false)}
        onConfirm={handleRestartLevel}
      />

      {/* Centered Settings Modal */}
      <SettingsModal
        open={settingsOpen}
        bgmEnabled={bgmEnabled}
        sfxEnabled={sfxEnabled}
        bgmVolume={bgmVolume}
        sfxVolume={sfxVolume}
        hapticsEnabled={hapticsEnabled}
        reducedMotion={reducedMotion}
        arrowCap={arrowCap}
        arrowSize={arrowSize}
        onClose={() => setSettingsOpen(false)}
        onToggleBgm={handleToggleBgm}
        onToggleSfx={handleToggleSfx}
        onChangeBgmVolume={setBgmVolume}
        onChangeSfxVolume={setSfxVolume}
        onToggleHaptics={handleToggleHaptics}
        onToggleReducedMotion={handleToggleReducedMotion}
        onChangeArrowCap={setArrowCap}
        onChangeArrowSize={setArrowSize}
      />

      {isGenerating && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-white/95 p-6" role="dialog" aria-modal="true" aria-labelledby="generating-heading">
          <div className="w-full max-w-xs rounded-3xl bg-white border-2 border-[#CBD5E1] p-6 text-center shadow-xl">
            <h2 id="generating-heading" className="text-xl font-bold text-[#1E293B]">Creating puzzle…</h2>
            <p className="mt-2 text-sm text-[#64748B]" role="status">Larger boards can take a little longer.</p>
            <button type="button" onClick={handleCancelGeneration} className="mt-5 min-h-[44px] w-full rounded-2xl border-2 border-[#CBD5E1] px-4 py-2 font-bold text-[#475569] cursor-pointer">Cancel</button>
          </div>
        </div>
      )}

      {generationError && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-white/95 p-6" role="alertdialog" aria-modal="true" aria-labelledby="generation-error-heading">
          <div className="w-full max-w-xs rounded-3xl bg-white border-2 border-[#CBD5E1] p-6 text-center shadow-xl">
            <h2 id="generation-error-heading" className="text-xl font-bold text-[#1E293B]">Could not load puzzle</h2>
            <p className="mt-2 text-sm text-[#64748B]">{generationError}</p>
            <button type="button" onClick={() => setGenerationError('')} className="mt-5 min-h-[44px] w-full rounded-2xl bg-[#3B5BDB] px-4 py-2 font-bold text-white cursor-pointer">Close</button>
          </div>
        </div>
      )}

      {splashState !== 'done' && (
        <div
          onClick={() => setSplashState('done')}
          className={`fixed inset-0 z-[60] flex items-center justify-center bg-[#F0F6FC] select-none cursor-pointer transition-opacity duration-300 ${
            splashState === 'fading' ? 'opacity-0 pointer-events-none' : 'opacity-100'
          }`}
        >
          <img
            src={publicAssetUrl('hexpony-wordmark.svg')}
            alt="hexpony"
            className="w-56 sm:w-72 h-auto"
          />
        </div>
      )}
    </main>
  );
}
