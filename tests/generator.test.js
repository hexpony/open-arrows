import assert from 'node:assert/strict';
import test from 'node:test';
import { DIFFICULTY_TIERS, generateLevel } from '../src/game/levelGenerator.js';
import { formatSeedCode } from '../src/game/rng.js';

const vectors = {
  UP: [0, -1],
  DOWN: [0, 1],
  LEFT: [-1, 0],
  RIGHT: [1, 0],
};

// Validate geometry and solve independently of the production solver or DAG.
function checkLevel(level) {
  const occupied = new Map();
  const remaining = new Map();
  assert.ok(level.arrows.length > 0, 'a playable board must contain an arrow');

  for (const [index, arrow] of level.arrows.entries()) {
    assert.equal(arrow.id, index, 'the engine expects contiguous arrow IDs');
    assert.ok(vectors[arrow.direction]);
    assert.ok(arrow.cells.length > 0);
    remaining.set(arrow.id, arrow);
    for (const [cellIndex, cell] of arrow.cells.entries()) {
      assert.ok(Number.isInteger(cell.x) && Number.isInteger(cell.y));
      assert.ok(cell.x >= 0 && cell.x < level.cols);
      assert.ok(cell.y >= 0 && cell.y < level.rows);
      const key = `${cell.x},${cell.y}`;
      assert.equal(occupied.has(key), false, 'arrows must not overlap');
      occupied.set(key, arrow.id);
      if (cellIndex > 0) {
        const previous = arrow.cells[cellIndex - 1];
        assert.equal(Math.abs(cell.x - previous.x) + Math.abs(cell.y - previous.y), 1);
      }
    }
    if (arrow.cells.length > 1) {
      const head = arrow.cells.at(-1);
      const neck = arrow.cells.at(-2);
      assert.deepEqual([head.x - neck.x, head.y - neck.y], vectors[arrow.direction]);
    }
  }

  let waves = 0;
  while (remaining.size > 0) {
    const removable = [];
    for (const arrow of remaining.values()) {
      const [dx, dy] = vectors[arrow.direction];
      const head = arrow.cells.at(-1);
      let blocked = false;
      for (let x = head.x + dx, y = head.y + dy;
        x >= 0 && x < level.cols && y >= 0 && y < level.rows;
        x += dx, y += dy) {
        const other = occupied.get(`${x},${y}`);
        if (other !== undefined && other !== arrow.id) {
          blocked = true;
          break;
        }
      }
      if (!blocked) removable.push(arrow);
    }
    assert.ok(removable.length > 0, 'a valid board cannot reach a deadlock');
    for (const arrow of removable) {
      remaining.delete(arrow.id);
      for (const cell of arrow.cells) occupied.delete(`${cell.x},${cell.y}`);
    }
    waves++;
  }
  assert.equal(level.peelWaves, waves);
}

test('small custom boards remain playable across the 12-cell boundary', () => {
  const sizes = [
    [1, 1], [1, 2], [2, 1], [1, 11], [11, 1], [1, 12], [12, 1],
    [2, 6], [6, 2], [3, 4], [4, 3], [1, 13], [13, 1], [2, 7], [7, 2],
    [3, 5], [5, 3], [4, 4],
  ];
  for (const [cols, rows] of sizes) {
    for (let seed = 0; seed < 100; seed++) {
      const level = generateLevel(1, seed, 3, { cols, rows });
      assert.deepEqual([level.cols, level.rows], [cols, rows]);
      checkLevel(level);
    }
  }
});

test('fallback for a previously failing custom board is reproducible', () => {
  const request = { cols: 2, rows: 6 };
  const level = generateLevel(1, 1, 3, request);
  checkLevel(level);
  assert.equal(level.seed, 1);
  assert.deepEqual(generateLevel(1, level.seed, 3, request), level);
});

test('one-cell-wide boards work at both maximum dimension orientations', () => {
  for (const [cols, rows] of [[1, 999], [999, 1]]) {
    const level = generateLevel(1, 12345, 3, { cols, rows });
    assert.deepEqual([level.cols, level.rows], [cols, rows]);
    checkLevel(level);
  }
});

test('every preset produces valid geometry and an independently solvable board', () => {
  for (const tier of DIFFICULTY_TIERS) {
    const level = generateLevel(1, 12345, tier.level);
    assert.deepEqual([level.cols, level.rows], [tier.cols, tier.rows]);
    assert.ok(level.bendRatio > 0, 'normal presets should keep the procedural shape generator');
    checkLevel(level);
  }
});

test('restarting from the returned seed recreates the entire level', () => {
  for (const seed of [0, 1, 12345, 0xffffffff]) {
    const level = generateLevel(1, seed, 3);
    assert.deepEqual(generateLevel(1, level.seed, 3), level);
  }
});

test('seed codes preserve the complete unsigned 32-bit value', () => {
  const seeds = [0, 1337, 36 ** 5, 36 ** 6, 36 ** 6 + 1, 36 ** 6 + 35, 0xffffffff];
  const codes = seeds.map(formatSeedCode);
  assert.equal(new Set(codes).size, seeds.length);
  for (const [index, code] of codes.entries()) {
    assert.equal(Number.parseInt(code.slice(1), 36), seeds[index]);
  }
});
