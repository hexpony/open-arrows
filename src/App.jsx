import { useCallback, useEffect, useRef, useState } from 'react';
import { BottomDock } from './components/BottomDock.jsx';
import { GameOverlays } from './components/GameOverlays.jsx';
import { SettingsModal } from './components/SettingsModal.jsx';
import { TopBar } from './components/TopBar.jsx';
import { generateLevel } from './game/levelGenerator.js';
import { PixiArrowsEngine } from './game/PixiArrowsEngine.js';
import { createRandomSeed } from './game/rng.js';

const MAX_HEARTS = 3;
const STORAGE_KEY = 'open-arrows:v1.2';
const VALID_DIFFICULTIES = ['auto', 'easy', 'normal', 'hard', 'nightmare'];

function loadPrefs() {
  const defaults = {
    levelNumber: 1,
    mode: 'classic',
    difficulty: 'auto',
    hapticsEnabled: true,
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
      levelNumber:
        typeof parsed.levelNumber === 'number' && parsed.levelNumber >= 1
          ? Math.floor(parsed.levelNumber)
          : 1,
      mode: parsed.mode === 'zen' ? 'zen' : 'classic',
      difficulty: VALID_DIFFICULTIES.includes(parsed.difficulty)
        ? parsed.difficulty
        : 'auto',
      hapticsEnabled:
        typeof parsed.hapticsEnabled === 'boolean'
          ? parsed.hapticsEnabled
          : true,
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

  const [mode, setMode] = useState(initialPrefs.mode);
  const [difficulty, setDifficulty] = useState(initialPrefs.difficulty);
  const [hapticsEnabled, setHapticsEnabled] = useState(
    initialPrefs.hapticsEnabled
  );
  const [reducedMotion, setReducedMotion] = useState(
    initialPrefs.reducedMotion
  );

  const [phase, setPhase] = useState('home');
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [level, setLevel] = useState(() =>
    generateLevel(
      initialPrefs.levelNumber,
      createRandomSeed(),
      initialPrefs.difficulty
    )
  );
  const [showGrid, setShowGrid] = useState(() => level.cols <= 10);
  const [hearts, setHearts] = useState(MAX_HEARTS);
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
  const modeRef = useRef(mode);
  const phaseRef = useRef(phase);
  const heartsRef = useRef(hearts);
  const levelStartRef = useRef(Date.now());

  modeRef.current = mode;
  phaseRef.current = phase;
  heartsRef.current = hearts;

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          levelNumber: level.levelNumber,
          mode,
          difficulty,
          hapticsEnabled,
          reducedMotion,
        })
      );
    } catch {
      // Ignore storage errors
    }
  }, [level.levelNumber, mode, difficulty, hapticsEnabled, reducedMotion]);

  useEffect(() => {
    engineRef.current?.setHapticsEnabled(hapticsEnabled);
  }, [hapticsEnabled]);

  useEffect(() => {
    engineRef.current?.setReducedMotion(reducedMotion);
  }, [reducedMotion]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const engine = new PixiArrowsEngine(host, {
      onSnapshot: (next) => {
        setSnapshot(next);
      },
      onCollision: () => {
        if (modeRef.current === 'classic') {
          const nextHearts = Math.max(0, heartsRef.current - 1);
          heartsRef.current = nextHearts;
          setHearts(nextHearts);
          setHeartShakeKey((k) => k + 1);

          if (nextHearts === 0) {
            engine.setInteractive(false);
            window.setTimeout(() => {
              setPhase('lost');
            }, 280);
          }
        }
      },
      onLevelComplete: (stats) => {
        const secs = Math.max(
          1,
          Math.round((Date.now() - levelStartRef.current) / 1000)
        );
        setElapsedSeconds(secs);
        setLastStats(stats);
        engine.setInteractive(false);
        setPhase('won');
      },
    });

    engineRef.current = engine;
    engine.setHapticsEnabled(initialPrefs.hapticsEnabled);
    engine.setReducedMotion(initialPrefs.reducedMotion);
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
    engineRef.current?.setInteractive(phase === 'playing' && !settingsOpen);
  }, [phase, settingsOpen]);

  useEffect(() => {
    engineRef.current?.setShowGrid(showGrid);
  }, [showGrid]);

  const loadNewLevel = useCallback((nextLevel, startPlaying = true) => {
    setLevel(nextLevel);
    setHearts(MAX_HEARTS);
    heartsRef.current = MAX_HEARTS;
    setHeartShakeKey(0);
    setShowGrid(nextLevel.cols <= 10);
    levelStartRef.current = Date.now();
    engineRef.current?.setShowGrid(nextLevel.cols <= 10);
    engineRef.current?.loadLevel(nextLevel);
    if (startPlaying) {
      setPhase('playing');
    }
  }, []);

  const handlePlay = useCallback(() => {
    levelStartRef.current = Date.now();
    setPhase('playing');
  }, []);

  const handleRestartLevel = useCallback(() => {
    const same = generateLevel(level.levelNumber, level.seed, difficulty);
    loadNewLevel(same, true);
  }, [level.levelNumber, level.seed, difficulty, loadNewLevel]);

  const handleNewRandomLevel = useCallback(() => {
    const fresh = generateLevel(
      level.levelNumber,
      createRandomSeed(),
      difficulty
    );
    loadNewLevel(fresh, true);
  }, [level.levelNumber, difficulty, loadNewLevel]);

  const handleNextLevel = useCallback(() => {
    const next = generateLevel(
      level.levelNumber + 1,
      createRandomSeed(),
      difficulty
    );
    loadNewLevel(next, true);
  }, [level.levelNumber, difficulty, loadNewLevel]);

  const handleHint = useCallback(() => {
    engineRef.current?.triggerHint();
  }, []);

  const handleToggleGrid = useCallback(() => {
    setShowGrid((prev) => !prev);
  }, []);

  const handleResetCamera = useCallback(() => {
    engineRef.current?.resetCamera(true);
  }, []);

  const handleSelectMode = useCallback((nextMode) => {
    setMode(nextMode);
    if (nextMode === 'classic' && heartsRef.current === 0) {
      setHearts(MAX_HEARTS);
      heartsRef.current = MAX_HEARTS;
    }
  }, []);

  const handleSelectDifficulty = useCallback(
    (nextDiff) => {
      setDifficulty(nextDiff);
      const fresh = generateLevel(
        level.levelNumber,
        createRandomSeed(),
        nextDiff
      );
      loadNewLevel(fresh, phaseRef.current === 'playing');
    },
    [level.levelNumber, loadNewLevel]
  );

  const handleToggleHaptics = useCallback(() => {
    setHapticsEnabled((prev) => !prev);
  }, []);

  const handleToggleReducedMotion = useCallback(() => {
    setReducedMotion((prev) => !prev);
  }, []);

  const handleResetProgress = useCallback(() => {
    const fresh = generateLevel(1, createRandomSeed(), difficulty);
    loadNewLevel(fresh, phaseRef.current === 'playing');
    setSettingsOpen(false);
  }, [difficulty, loadNewLevel]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'Escape' && settingsOpen) {
        setSettingsOpen(false);
        return;
      }
      if (settingsOpen) return;

      const k = e.key.toLowerCase();
      if (phase === 'playing') {
        if (k === 'h') handleHint();
        else if (k === 'r') handleRestartLevel();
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
    handleHint,
    handleRestartLevel,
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
          levelNumber={level.levelNumber}
          difficultyLabel={level.difficultyLabel}
          isAutoDifficulty={difficulty === 'auto'}
          remainingArrows={snapshot.remainingArrows}
          hearts={hearts}
          maxHearts={MAX_HEARTS}
          heartShakeKey={heartShakeKey}
          mode={mode}
          onBackHome={() => setPhase('home')}
          onRestart={handleRestartLevel}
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
          onNewRandom={handleNewRandomLevel}
          onResetCamera={handleResetCamera}
        />
      )}

      {/* Home, Victory, and Game Over Overlays */}
      <GameOverlays
        phase={phase}
        levelNumber={level.levelNumber}
        difficulty={difficulty}
        difficultyLabel={level.difficultyLabel}
        mode={mode}
        elapsedSeconds={elapsedSeconds}
        lastStats={lastStats}
        onPlay={handlePlay}
        onSelectDifficulty={handleSelectDifficulty}
        onSelectMode={handleSelectMode}
        onOpenSettings={() => setSettingsOpen(true)}
        onNextLevel={handleNextLevel}
        onRetryLevel={handleRestartLevel}
        onNewRandomLevel={handleNewRandomLevel}
      />

      {/* Centered Settings Modal */}
      <SettingsModal
        open={settingsOpen}
        showGrid={showGrid}
        hapticsEnabled={hapticsEnabled}
        reducedMotion={reducedMotion}
        levelNumber={level.levelNumber}
        onClose={() => setSettingsOpen(false)}
        onToggleGrid={handleToggleGrid}
        onToggleHaptics={handleToggleHaptics}
        onToggleReducedMotion={handleToggleReducedMotion}
        onResetProgress={handleResetProgress}
      />
    </main>
  );
}
