import test from 'node:test';
import assert from 'node:assert/strict';
import { RUN_STORAGE_KEY, RUN_VERSION, GENERATOR_VERSION, validateSavedRun, canRestoreRun, readSavedRun, writeSavedRun, clearSavedRun } from '../src/game/session.js';
import { createSessionTasks } from '../src/game/sessionTasks.js';

const saved = () => ({
  version: RUN_VERSION, generatorVersion: GENERATOR_VERSION, seed: 0xffffffff,
  config: { difficultyLevel: 3, customDims: { cols: 2, rows: 6 }, maxHearts: 3 },
  hearts: 2, elapsedSeconds: 27,
  progress: { removedArrowIds: [0, 2], moves: 3, mistakes: 1 },
});
function storage() {
  const data = new Map();
  return { getItem: k => data.get(k) ?? null, setItem: (k, v) => data.set(k, v), removeItem: k => data.delete(k) };
}

test('a saved run round-trips its board identity, hearts, timer and removed arrows', () => {
  const local = storage();
  assert.equal(writeSavedRun(saved(), local), true);
  assert.deepEqual(readSavedRun(local), saved());
  const result = readSavedRun(local);
  result.progress.removedArrowIds.push(8);
  assert.deepEqual(readSavedRun(local).progress.removedArrowIds, [0, 2]);
  clearSavedRun(local);
  assert.equal(readSavedRun(local), null);
});

test('malformed, incompatible, lost and impossible saves are rejected', () => {
  const mutate = [
    x => { x.version++; }, x => { x.generatorVersion++; },
    x => { x.hearts = 0; }, x => { x.hearts = 99; },
    x => { x.seed = -1; }, x => { x.elapsedSeconds = Infinity; },
    x => { x.config.customDims.cols = 0; }, x => { x.progress.removedArrowIds = [1, 1]; },
    x => { x.progress.removedArrowIds = [-1]; }, x => { x.progress.moves = 1; },
  ];
  for (const change of mutate) { const run = saved(); change(run); assert.equal(validateSavedRun(run), null); }
  const local = storage();
  local.setItem(RUN_STORAGE_KEY, '{broken');
  assert.equal(readSavedRun(local), null);
  const unavailable = { getItem() { throw Error('disabled'); }, setItem() { throw Error('quota'); }, removeItem() { throw Error('disabled'); } };
  assert.equal(readSavedRun(unavailable), null);
  assert.equal(writeSavedRun(saved(), unavailable), false);
  assert.doesNotThrow(() => clearSavedRun(unavailable));
});

test('unlimited hearts and board-specific restore checks are handled', () => {
  const run = saved(); run.config.maxHearts = 0; run.hearts = 0;
  assert.ok(validateSavedRun(run));
  assert.equal(canRestoreRun(run, { arrows: [0, 1, 2].map(id => ({ id })) }), true);
  assert.equal(canRestoreRun(run, { arrows: [{ id: 0 }, { id: 1 }] }), false);
  run.progress.removedArrowIds = [0, 1, 2]; run.progress.moves = 4;
  assert.equal(canRestoreRun(run, { arrows: [0, 1, 2].map(id => ({ id })) }), false);
});

test('failed generation never applies or commits a replacement board', async () => {
  const generator = { generate: async () => { throw Error('generation failed'); }, cancel() {}, dispose() {} };
  const tasks = createSessionTasks({ generator });
  let board = 'previous board';
  await assert.rejects(tasks.startLevel({}, next => { board = next; }), /generation failed/);
  assert.equal(board, 'previous board');
  generator.generate = async () => 'valid new board';
  assert.equal(await tasks.startLevel({}, next => { board = next; }), true);
  assert.equal(board, 'valid new board');
});

test('a stale loss timeout cannot end a newly loaded board, even if its callback is queued', async () => {
  let queued;
  let canceled = false;
  const generator = { generate: async () => 'new board', cancel() {}, dispose() {} };
  const tasks = createSessionTasks({ generator, setTimer: fn => { queued = fn; return 1; }, clearTimer: () => { canceled = true; } });
  let phase = 'playing';
  tasks.scheduleOutcome(() => { phase = 'lost'; }, 280);
  await tasks.startLevel({}, () => { phase = 'playing'; });
  assert.equal(canceled, true);
  queued();
  assert.equal(phase, 'playing');
});

test('late generation results and disposed-session callbacks are ignored', async () => {
  const resolves = [];
  const generator = { generate: () => new Promise(resolve => resolves.push(resolve)), cancel() {}, dispose() {} };
  const tasks = createSessionTasks({ generator });
  const applied = [];
  const first = tasks.startLevel({}, board => applied.push(board));
  const second = tasks.startLevel({}, board => applied.push(board));
  resolves[1]('latest'); resolves[0]('stale');
  assert.equal(await second, true);
  assert.equal(await first, false);
  assert.deepEqual(applied, ['latest']);
  const third = tasks.startLevel({}, board => applied.push(board));
  tasks.dispose(); resolves[2]('disposed');
  assert.equal(await third, false);
  assert.deepEqual(applied, ['latest']);
});
