import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GameAudioEngine } from '../src/game/audio.js';
import { publicAssetUrl } from '../src/game/assets.js';

function createAudioHarness(t, { fetch, now = () => 0, decode } = {}) {
  const previousWindow = globalThis.window;
  globalThis.window = {};
  t.mock.method(globalThis, 'fetch', fetch);
  const engine = new GameAudioEngine({ now });
  engine.ctx = {
    decodeAudioData: decode ?? (async () => ({ decoded: true })),
    close: async () => {},
  };
  t.after(() => {
    engine.dispose();
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
  });
  return engine;
}

const audioResponse = () => ({
  ok: true,
  arrayBuffer: async () => new ArrayBuffer(0),
});

test('SFX retries a failed buffer after cooldown without reloading cached sounds', async (t) => {
  let now = 0;
  const requests = [];
  let failEscape = true;
  const engine = createAudioHarness(t, {
    now: () => now,
    fetch: async (url) => {
      requests.push(url);
      if (failEscape && url.endsWith('/escape.wav')) throw new Error('offline');
      return audioResponse();
    },
  });

  const initialLoad = engine.preloadSfx();
  assert.equal(engine.preloadSfx(), initialLoad, 'overlapping taps reuse the current load');
  await initialLoad;
  assert.equal(requests.length, 6);
  assert.equal(engine.buffers.size, 5);
  assert.equal(engine.loadingPromise, null);

  failEscape = false;
  for (let tap = 0; tap < 30; tap++) await engine.preloadSfx();
  assert.equal(requests.length, 6, 'taps during the cooldown make no requests');

  now = 2000;
  await engine.preloadSfx();
  assert.equal(requests.length, 7);
  assert.equal(requests.at(-1), '/audio/escape.wav');
  assert.equal(engine.buffers.size, 6);

  now = 60000;
  for (let tap = 0; tap < 30; tap++) await engine.preloadSfx();
  assert.equal(requests.length, 7, 'loaded sounds are never downloaded again per tap');
});

test('SFX request failures have a finite retry budget that an explicit toggle can reset', async (t) => {
  let now = 0;
  let requestCount = 0;
  let available = false;
  const engine = createAudioHarness(t, {
    now: () => now,
    fetch: async () => {
      requestCount++;
      return available ? audioResponse() : { ok: false, status: 503 };
    },
  });

  for (let attempt = 0; attempt < 10; attempt++) {
    await engine.preloadSfx();
    now += 60000;
  }
  assert.equal(requestCount, 18, 'each of six missing sounds gets at most three attempts');
  assert.equal(engine.buffers.size, 0);

  available = true;
  engine.unlocked = true;
  engine.setSfxEnabled(false);
  engine.setSfxEnabled(true);
  await engine.loadingPromise;
  assert.equal(requestCount, 24);
  assert.equal(engine.buffers.size, 6);
});

test('disposing audio during decode does not restore buffers or restart downloads', async (t) => {
  let finishDecode;
  let requestCount = 0;
  const decoding = new Promise((resolve) => { finishDecode = resolve; });
  const engine = createAudioHarness(t, {
    fetch: async () => { requestCount++; return audioResponse(); },
    decode: () => decoding,
  });

  const loading = engine.preloadSfx();
  await new Promise((resolve) => setImmediate(resolve));
  engine.dispose();
  finishDecode({ decoded: true });
  await loading;

  assert.equal(engine.buffers.size, 0);
  assert.equal(engine.loadingPromise, null);
  await engine.preloadSfx();
  assert.equal(requestCount, 6);
});

test('public asset URLs respect root, nested and relative deployment bases', () => {
  assert.equal(publicAssetUrl('audio/hint.wav'), '/audio/hint.wav');
  assert.equal(publicAssetUrl('/audio/hint.wav', '/open-arrows/'), '/open-arrows/audio/hint.wav');
  assert.equal(publicAssetUrl('open-arrows.png', '/games/open-arrows'), '/games/open-arrows/open-arrows.png');
  assert.equal(publicAssetUrl('open-arrows.png', './'), './open-arrows.png');
  assert.equal(publicAssetUrl('open-arrows.png', ''), 'open-arrows.png');
});
