import assert from 'node:assert/strict';
import test from 'node:test';
import { createLevelGenerator } from '../src/game/levelGeneration.js';

class FakeWorker {
  onmessage = null;
  onerror = null;
  onmessageerror = null;
  terminated = false;
  requests = [];

  postMessage(message) {
    this.requests.push(message);
  }

  terminate() {
    this.terminated = true;
  }

  respond(level) {
    this.onmessage?.({ data: { id: this.requests[0].id, level } });
  }
}

function makeGenerator() {
  const workers = [];
  const generator = createLevelGenerator({
    workerFactory() {
      const worker = new FakeWorker();
      workers.push(worker);
      return worker;
    },
  });
  return { generator, workers };
}

const request = { levelNumber: 1, seed: 12345, difficultyLevel: 3, customDims: null };

test('generation forwards the full request and resolves the worker result', async () => {
  const { generator, workers } = makeGenerator();
  const result = generator.generate(request);
  const level = { seed: request.seed, arrows: [{ id: 0 }] };
  assert.deepEqual(workers[0].requests[0].request, request);
  workers[0].respond(level);
  assert.deepEqual(await result, level);
  assert.equal(workers[0].terminated, true);
  generator.dispose();
});

test('a newer request aborts work and ignores a late result from the old worker', async () => {
  const { generator, workers } = makeGenerator();
  const first = generator.generate(request);
  const firstRejected = assert.rejects(first, { name: 'AbortError' });
  const staleHandler = workers[0].onmessage;
  const staleId = workers[0].requests[0].id;
  const second = generator.generate({ ...request, seed: 42 });

  await firstRejected;
  assert.equal(workers[0].terminated, true);
  staleHandler({ data: { id: staleId, level: { seed: 12345 } } });
  assert.equal(workers[1].terminated, false);
  workers[1].respond({ seed: 42 });
  assert.deepEqual(await second, { seed: 42 });
  generator.dispose();
});

test('cancellation terminates computation and allows a subsequent request', async () => {
  const { generator, workers } = makeGenerator();
  const result = generator.generate(request);
  const rejected = assert.rejects(result, { name: 'AbortError' });
  generator.cancel();
  generator.cancel();
  await rejected;
  assert.equal(workers[0].terminated, true);

  const next = generator.generate(request);
  workers[1].respond({ seed: 12345 });
  assert.deepEqual(await next, { seed: 12345 });
  generator.dispose();
});

test('dispose aborts pending work and refuses to start another worker', async () => {
  const { generator, workers } = makeGenerator();
  const result = generator.generate(request);
  const rejected = assert.rejects(result, { name: 'AbortError' });
  generator.dispose();
  generator.dispose();
  await rejected;
  assert.equal(workers[0].terminated, true);
  await assert.rejects(generator.generate(request), { name: 'AbortError' });
  assert.equal(workers.length, 1);
});

test('worker-reported generator errors reject without poisoning later requests', async () => {
  const { generator, workers } = makeGenerator();
  const result = generator.generate(request);
  const rejected = assert.rejects(result, { name: 'RangeError', message: 'Invalid grid' });
  workers[0].onmessage({
    data: { id: workers[0].requests[0].id, error: { name: 'RangeError', message: 'Invalid grid' } },
  });
  await rejected;
  assert.equal(workers[0].terminated, true);

  const next = generator.generate(request);
  workers[1].respond({ seed: 12345 });
  assert.deepEqual(await next, { seed: 12345 });
  generator.dispose();
});

test('worker startup, transport, and execution failures reject cleanly', async () => {
  const startup = createLevelGenerator({ workerFactory() { throw new Error('Worker unavailable'); } });
  await assert.rejects(startup.generate(request), /Worker unavailable/);
  startup.dispose();

  const transportWorker = new FakeWorker();
  transportWorker.postMessage = () => { throw new Error('Cannot post request'); };
  const transport = createLevelGenerator({ workerFactory: () => transportWorker });
  await assert.rejects(transport.generate(request), /Cannot post request/);
  assert.equal(transportWorker.terminated, true);
  transport.dispose();

  const { generator, workers } = makeGenerator();
  const result = generator.generate(request);
  const rejected = assert.rejects(result, /Worker crashed/);
  workers[0].onerror({ message: 'Worker crashed', preventDefault() {} });
  await rejected;
  assert.equal(workers[0].terminated, true);
  generator.dispose();
});

test('invalid and unreadable worker responses reject instead of leaving loading stuck', async () => {
  const { generator, workers } = makeGenerator();
  const invalid = generator.generate(request);
  const invalidRejected = assert.rejects(invalid, /invalid response/);
  workers[0].onmessage({ data: { id: workers[0].requests[0].id } });
  await invalidRejected;
  assert.equal(workers[0].terminated, true);

  const unreadable = generator.generate(request);
  const unreadableRejected = assert.rejects(unreadable, /could not be read/);
  workers[1].onmessageerror();
  await unreadableRejected;
  assert.equal(workers[1].terminated, true);
  generator.dispose();
});
