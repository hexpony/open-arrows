import assert from 'node:assert/strict';
import test from 'node:test';
import { PixiArrowsEngine } from '../src/game/PixiArrowsEngine.js';

const chainLevel = {
  cols: 5,
  rows: 4,
  arrows: [
    { id: 0, direction: 'RIGHT', cells: [{ x: 0, y: 0 }, { x: 1, y: 0 }] },
    { id: 1, direction: 'DOWN', cells: [{ x: 2, y: 0 }, { x: 2, y: 1 }] },
    { id: 2, direction: 'RIGHT', cells: [{ x: 2, y: 2 }, { x: 3, y: 2 }] },
  ],
};

// Use the actual engine and Pixi geometry objects. Only the GPU, browser event
// surface and scheduling are replaced, so these tests run without a display.
function createHarness(t) {
  const frames = new Map();
  const timers = new Map();
  const engines = [];
  let nextId = 0;
  let now = performance.now();
  const originalGlobals = new Map();
  const replaceGlobal = (name, value) => {
    originalGlobals.set(name, Object.getOwnPropertyDescriptor(globalThis, name));
    Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
  };

  replaceGlobal('window', {
    devicePixelRatio: 1,
    matchMedia: () => ({ matches: false }),
    setTimeout: (callback, delay) => {
      const id = ++nextId;
      timers.set(id, { callback, delay });
      return id;
    },
    clearTimeout: (id) => timers.delete(id),
  });
  replaceGlobal('requestAnimationFrame', (callback) => {
    const id = ++nextId;
    frames.set(id, callback);
    return id;
  });
  replaceGlobal('cancelAnimationFrame', (id) => frames.delete(id));
  replaceGlobal('ResizeObserver', class {
    observe() {}
    disconnect() {}
  });

  t.after(() => {
    for (const engine of engines) engine.destroy();
    for (const [name, descriptor] of originalGlobals) {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      else delete globalThis[name];
    }
  });

  function makeEngine(callbacks = {}, screen = { width: 390, height: 800 }) {
    const host = { appendChild() {} };
    const engine = new PixiArrowsEngine(host, callbacks);
    const stage = engine.app.stage;
    const captures = new Set();
    engine.app = {
      screen,
      stage,
      canvas: {
        style: {},
        getBoundingClientRect: () => ({ left: 0, top: 0 }),
        setPointerCapture: (id) => captures.add(id),
        hasPointerCapture: (id) => captures.has(id),
        releasePointerCapture: (id) => captures.delete(id),
        addEventListener() {},
        removeEventListener() {},
      },
      ticker: { stop() {} },
      async init() {},
      resize() {},
      render() {},
      destroy() { stage.destroy({ children: true }); },
    };
    engine.setHapticsEnabled(false);
    engines.push(engine);
    return engine;
  }

  function frame(ms = 20) {
    now = Math.max(now, performance.now()) + ms;
    const callbacks = [...frames.values()];
    frames.clear();
    for (const callback of callbacks) callback(now);
  }

  function advance(ms) {
    for (let elapsed = 0; elapsed < ms; elapsed += 20) frame();
  }

  async function start(level = chainLevel, callbacks = {}) {
    const engine = makeEngine(callbacks);
    engine.loadLevel(level);
    await engine.init();
    engine.setInteractive(true);
    advance(400);
    return engine;
  }

  return { makeEngine, start, frame, advance, frames, timers };
}

test('overlapping blocker flash and bump returns every occupied arrow to the static layer', async (t) => {
  const h = createHarness(t);
  const engine = await h.start();
  engine.activateArrow(engine.arrows[0]);
  assert.equal(engine.arrows[1].hitFlash, 1);
  engine.activateArrow(engine.arrows[1]);
  h.advance(400);

  for (const arrow of engine.arrows) {
    assert.equal(arrow.state, 'idle');
    assert.equal(arrow.hitFlash, 0, 'an occupied idle arrow must not retain an orphaned flash');
    assert.equal(engine.activeSet.has(arrow.data.id), false);
  }
  assert.equal(engine.hitTestArrow(2, 1)?.data.id, 1);
  assert.equal(engine.checkRayObstacle(engine.arrows[0].data)?.blockerId, 1);
  assert.equal(engine.staticChunks[0].dirty, false);
  assert.equal(engine.remainingArrows, 3);
  assert.equal(engine.mistakes, 2);
  assert.equal(h.frames.size, 0, 'all transient effects should have finished');
});

for (const release of ['onPointerUp', 'onPointerCancel']) {
  test(`pinch followed by ${release} continues panning with the remaining finger without tapping`, async (t) => {
    const h = createHarness(t);
    const engine = await h.start({ ...chainLevel, cols: 14, rows: 10 });
    const pointer = (pointerId, clientX, clientY) => ({ pointerId, clientX, clientY, pointerType: 'touch' });
    engine.onPointerDown(pointer(1, 100, 100));
    engine.onPointerDown(pointer(2, 200, 100));
    engine.onPointerMove(pointer(2, 250, 100));
    engine[release](pointer(2, 250, 100));
    const before = { x: engine.camX, y: engine.camY };
    engine.onPointerMove(pointer(1, 140, 140));

    assert.equal(engine.camX, before.x + 40);
    assert.equal(engine.camY, before.y + 40);
    engine.onPointerUp(pointer(1, 140, 140));
    assert.equal(engine.moves, 0, 'ending a pinch/pan must never activate an arrow');
    assert.equal(engine.activePointers.size, 0);
  });
}

test('reduced motion leaves hints static and lets the renderer sleep', async (t) => {
  const h = createHarness(t);
  const engine = await h.start();
  engine.setReducedMotion(true);
  assert.equal(engine.triggerHint(), true);
  h.frame();

  assert.equal(engine.hintedArrowId, 2);
  assert.equal(engine.hintClock, 0);
  assert.equal(h.frames.size, 0);

  engine.setReducedMotion(false);
  h.frame();
  assert.ok(engine.hintClock > 0);
  assert.equal(h.frames.size, 1, 'turning motion back on resumes the hint animation');
});

test('reduced motion snaps camera and escaping arrows while retaining stationary collision feedback', async (t) => {
  const h = createHarness(t);
  const engine = await h.start();
  engine.zoomBy(1.18);
  assert.equal(engine.cameraAnimating, true);
  engine.activateArrow(engine.arrows[2]);
  assert.equal(engine.arrows[2].state, 'escaping');

  engine.setReducedMotion(true);
  assert.equal(engine.cameraAnimating, false);
  assert.equal(engine.camScale, engine.targetCamScale);
  assert.equal(engine.arrows[2].state, 'removed');
  engine.resetCamera(true);
  assert.equal(engine.camScale, engine.baseCamScale);
  assert.equal(engine.cameraAnimating, false);
  engine.zoomBy(1.18);
  assert.equal(engine.camScale, engine.targetCamScale);
  assert.equal(engine.cameraAnimating, false);

  const bodyStarts = [];
  const graphics = engine.activeArrowsGraphics;
  const originalMoveTo = graphics.moveTo;
  t.mock.method(graphics, 'moveTo', function (x, y) {
    bodyStarts.push({ x, y });
    return originalMoveTo.call(this, x, y);
  });
  engine.activateArrow(engine.arrows[0]);
  assert.equal(engine.arrows[0].state, 'bumping', 'brief color feedback is retained');
  assert.equal(engine.rings.length, 0);
  assert.equal(engine.shakeTime, 0);
  h.frame();
  assert.deepEqual(bodyStarts[0], { x: 0, y: 0 }, 'the blocked arrow stays in place');
  h.advance(400);
  assert.equal(engine.arrows[0].state, 'idle');
  assert.equal(h.frames.size, 0);

  engine.activateArrow(engine.arrows[1]);
  assert.equal(engine.arrows[1].state, 'removed', 'new escapes are immediate as well');
});

test('huge custom boards can still zoom to a readable absolute scale', async (t) => {
  const h = createHarness(t);
  const engine = await h.start({ ...chainLevel, cols: 999, rows: 999 });
  engine.setReducedMotion(true);
  assert.ok(engine.baseCamScale < 0.05);
  engine.zoomBy(1000);
  assert.equal(engine.camScale, 1.5);
  assert.equal(engine.camScale * 30, 45, 'maximum zoom retains a 45px cell size on this viewport');
});

test('progress round-trips logical escapes, counters and occupancy before renderer initialization', async (t) => {
  const h = createHarness(t);
  const original = await h.start();
  original.activateArrow(original.arrows[0]);
  original.activateArrow(original.arrows[2]);
  const saved = original.getProgress();
  assert.deepEqual(saved, { removedArrowIds: [2], moves: 2, mistakes: 1 });
  assert.equal(original.arrows[2].state, 'escaping');

  const events = [];
  const snapshots = [];
  const restored = h.makeEngine({
    onEscape: () => events.push('escape'),
    onCollision: () => events.push('collision'),
    onLevelComplete: () => events.push('win'),
    onSnapshot: (snapshot) => snapshots.push(snapshot),
  });
  restored.loadLevel(chainLevel, saved);
  assert.deepEqual(restored.getProgress(), saved);
  saved.removedArrowIds.push(0);
  assert.deepEqual(restored.getProgress().removedArrowIds, [2], 'pending restoration owns its copy');
  await restored.init();

  assert.deepEqual(restored.getProgress(), { removedArrowIds: [2], moves: 2, mistakes: 1 });
  assert.equal(restored.arrows[2].state, 'removed');
  assert.equal(restored.occupancy[2 * chainLevel.cols + 2], -1);
  assert.equal(restored.checkRayObstacle(restored.arrows[1].data), null);
  assert.equal(restored.remainingArrows, 2);
  assert.equal(snapshots.at(-1).remainingArrows, 2);
  assert.deepEqual(events, [], 'loading progress must not replay gameplay side effects');

  restored.loadLevel(chainLevel);
  assert.deepEqual(restored.getProgress(), { removedArrowIds: [], moves: 0, mistakes: 0 });
  assert.equal(restored.remainingArrows, 3);
});

test('restore ignores invalid arrow IDs and does not trigger victory for a completed save', async (t) => {
  const h = createHarness(t);
  let wins = 0;
  const engine = await h.start(chainLevel, { onLevelComplete: () => wins++ });
  engine.loadLevel(chainLevel, {
    removedArrowIds: [2, 2, 99, -1, 1.5, '1'],
    moves: -10,
    mistakes: NaN,
  });
  assert.deepEqual(engine.getProgress(), { removedArrowIds: [2], moves: 1, mistakes: 0 });
  assert.equal(engine.remainingArrows, 2);

  engine.loadLevel(chainLevel, { removedArrowIds: [0, 1, 2], moves: 3, mistakes: 0 });
  h.advance(400);
  assert.equal(engine.remainingArrows, 0);
  assert.equal(engine.winTimerId, null);
  assert.equal(h.timers.size, 0);
  assert.equal(wins, 0);
});
