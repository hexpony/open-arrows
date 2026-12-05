import { useCallback, useEffect, useRef, useState } from 'react';
import { BottomDock } from './components/BottomDock.jsx';
import { GameOverlays, RestartConfirmModal } from './components/GameOverlays.jsx';
import { SettingsModal } from './components/SettingsModal.jsx';
import { TopBar } from './components/TopBar.jsx';
import { gameAudio } from './game/audio.jsx';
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
  const initialPrefs = useRef(loadPrefs()).current;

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

  const deferInitialGen =
    initialPrefs.customMode || initialPrefs.difficulty > 6;
  const [level, setLevel] = useState(() =>
    generateLevel(1, createRandomSeed(), deferInitialGen ? 1 : initialPrefs.difficulty)
  );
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
  const generatedConfigRef = useRef(
    deferInitialGen ? null : `preset:${initialPrefs.difficulty}`
  );

  maxHeartsRef.current = maxHearts;
  phaseRef.current = phase;
  heartsRef.current = hearts;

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
    };
    window.addEventListener('pointerdown', unlockOnce, { once: true, passive: true });
    window.addEventListener('keydown', unlockOnce, { once: true });
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('pointerdown', unlockOnce);
      window.removeEventListener('keydown', unlockOnce);
      document.removeEventListener('visibilitychange', onVisibilityChange);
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

    const engine = new PixiArrowsEngine(host, {
      onSnapshot: (next) => {
        setSnapshot(next);
      },
      onEscape: () => {
        gameAudio.playEscape();
      },
      onCollision: () => {
        gameAudio.playCollision();
        if (maxHeartsRef.current > 0) {
          const nextHearts = Math.max(0, heartsRef.current - 1);
          heartsRef.current = nextHearts;
          setHearts(nextHearts);
          setHeartShakeKey((k) => k + 1);

          if (nextHearts === 0) {
            engine.setInteractive(false);
            window.setTimeout(() => {
              gameAudio.playLose();
              setPhase('lost');
            }, 280);
          }
        }
      },
      onLevelComplete: (stats) => {
        setLastStats(stats);
        engine.setInteractive(false);
        gameAudio.playWin();
        setPhase('won');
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
    void engine.init();

    return () => {
      engine.destroy();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    engineRef.current?.setInteractive(
      phase === 'playing' && !settingsOpen && !restartConfirmOpen
    );
  }, [phase, settingsOpen, restartConfirmOpen]);

  useEffect(() => {
    if (phase !== 'playing' || settingsOpen || restartConfirmOpen) return;
    const id = window.setInterval(() => {
      setElapsedSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [phase, settingsOpen, restartConfirmOpen]);

  useEffect(() => {
    engineRef.current?.setShowGrid(showGrid);
  }, [showGrid]);

  const loadNewLevel = useCallback((nextLevel, startPlaying = true) => {
    setLevel(nextLevel);
    const nextMax = maxHeartsRef.current;
    setHearts(nextMax);
    heartsRef.current = nextMax;
    setHeartShakeKey(0);
    setElapsedSeconds(0);
    setShowGrid(nextLevel.cols <= 10);
    engineRef.current?.setShowGrid(nextLevel.cols <= 10);
    engineRef.current?.loadLevel(nextLevel);
    if (startPlaying) {
      setPhase('playing');
    }
  }, []);

  const buildLevel = useCallback(
    (seedValue) => {
      const dims = customMode ? { cols: customCols, rows: customRows } : null;
      return generateLevel(1, seedValue, difficulty, dims);
    },
    [customMode, customCols, customRows, difficulty]
  );

  const handlePlay = useCallback(() => {
    gameAudio.playUiTap();
    const configKey = customMode
      ? `custom:${customCols}x${customRows}`
      : `preset:${difficulty}`;
    if (generatedConfigRef.current !== configKey) {
      generatedConfigRef.current = configKey;
      const fresh = buildLevel(createRandomSeed());
      loadNewLevel(fresh, true);
      return;
    }
    setPhase('playing');
  }, [customMode, customCols, customRows, difficulty, buildLevel, loadNewLevel]);

  const handleRestartLevel = useCallback(() => {
    setRestartConfirmOpen(false);
    const same = buildLevel(level.seed);
    loadNewLevel(same, true);
  }, [level.seed, buildLevel, loadNewLevel]);

  const handleRequestRestart = useCallback(() => {
    setRestartConfirmOpen(true);
  }, []);

  const handleNewRandomLevel = useCallback(() => {
    const fresh = buildLevel(createRandomSeed());
    loadNewLevel(fresh, true);
  }, [buildLevel, loadNewLevel]);

  const handleNextLevel = useCallback(() => {
    const next = buildLevel(createRandomSeed());
    loadNewLevel(next, true);
  }, [buildLevel, loadNewLevel]);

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
    maxHeartsRef.current = normalized;
    setHearts(normalized);
    heartsRef.current = normalized;
  }, []);

  const handleSelectDifficulty = useCallback(
    (nextDiff) => {
      setDifficulty(nextDiff);
      if (phaseRef.current === 'playing' && !customMode) {
        generatedConfigRef.current = `preset:${nextDiff}`;
        const fresh = generateLevel(1, createRandomSeed(), nextDiff);
        loadNewLevel(fresh, true);
      }
    },
    [customMode, loadNewLevel]
  );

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
  ]);

  return (
    <main className="relative w-full h-full bg-white overflow-hidden select-none">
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
          onBackHome={() => setPhase('home')}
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

      {splashState !== 'done' && (
        <div
          onClick={() => setSplashState('done')}
          className={`fixed inset-0 z-[60] flex items-center justify-center bg-[#F0F6FC] select-none cursor-pointer transition-opacity duration-300 ${
            splashState === 'fading' ? 'opacity-0 pointer-events-none' : 'opacity-100'
          }`}
        >
          <img
            src="/hexpony-wordmark.svg"
            alt="hexpony"
            className="w-56 sm:w-72 h-auto"
          />
        </div>
      )}
    </main>
  );
}
