import { formatSeedCode, SeededRNG } from './rng.js';

export const DIR_VECTORS = {
  UP: { x: 0, y: -1 },
  DOWN: { x: 0, y: 1 },
  LEFT: { x: -1, y: 0 },
  RIGHT: { x: 1, y: 0 },
};

const ALL_DIRS = ['UP', 'DOWN', 'LEFT', 'RIGHT'];

function getDirectionBetween(from, to) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (dx === 1) return 'RIGHT';
  if (dx === -1) return 'LEFT';
  if (dy === 1) return 'DOWN';
  return 'UP';
}

function getBoardSpec(levelNumber, preset) {
  if (preset === 'easy') {
    return {
      cols: 6,
      rows: 7,
      minLen: 3,
      maxLen: 7,
      straightBias: 0.68,
      targetFill: 0.78,
      difficultyLabel: 'Easy',
    };
  }
  if (preset === 'normal') {
    return {
      cols: 8,
      rows: 10,
      minLen: 3,
      maxLen: 11,
      straightBias: 0.72,
      targetFill: 0.86,
      difficultyLabel: 'Normal',
    };
  }
  if (preset === 'hard') {
    return {
      cols: 11,
      rows: 14,
      minLen: 4,
      maxLen: 16,
      straightBias: 0.75,
      targetFill: 0.93,
      difficultyLabel: 'Hard',
    };
  }
  if (preset === 'nightmare') {
    return {
      cols: 15,
      rows: 20,
      minLen: 4,
      maxLen: 24,
      straightBias: 0.78,
      targetFill: 0.96,
      difficultyLabel: 'Nightmare',
    };
  }

  // Progressive scaling for Auto difficulty
  if (levelNumber <= 2) {
    return {
      cols: 6,
      rows: 7,
      minLen: 3,
      maxLen: 7,
      straightBias: 0.68,
      targetFill: 0.76,
      difficultyLabel: 'Easy',
    };
  }
  if (levelNumber <= 5) {
    return {
      cols: 7,
      rows: 9,
      minLen: 3,
      maxLen: 9,
      straightBias: 0.7,
      targetFill: 0.83,
      difficultyLabel: 'Normal',
    };
  }
  if (levelNumber <= 10) {
    return {
      cols: 8,
      rows: 10,
      minLen: 3,
      maxLen: 11,
      straightBias: 0.72,
      targetFill: 0.88,
      difficultyLabel: 'Normal',
    };
  }
  if (levelNumber <= 18) {
    return {
      cols: 10,
      rows: 13,
      minLen: 4,
      maxLen: 15,
      straightBias: 0.75,
      targetFill: 0.92,
      difficultyLabel: 'Hard',
    };
  }
  if (levelNumber <= 28) {
    return {
      cols: 12,
      rows: 16,
      minLen: 4,
      maxLen: 19,
      straightBias: 0.76,
      targetFill: 0.94,
      difficultyLabel: 'Hard',
    };
  }
  return {
    cols: 15,
    rows: 20,
    minLen: 4,
    maxLen: 24,
    straightBias: 0.78,
    targetFill: 0.96,
    difficultyLabel: 'Nightmare',
  };
}

function traceRayCells(head, direction, cols, rows) {
  const vec = DIR_VECTORS[direction];
  const ray = [];
  let cx = head.x + vec.x;
  let cy = head.y + vec.y;
  while (cx >= 0 && cx < cols && cy >= 0 && cy < rows) {
    ray.push(cy * cols + cx);
    cx += vec.x;
    cy += vec.y;
  }
  return ray;
}

/**
 * Independent greedy peel solver to verify 100% solvability.
 */
export function verifySolvable(arrows, cols, rows) {
  const grid = new Int32Array(cols * rows).fill(-1);
  const alive = new Set();

  for (let i = 0; i < arrows.length; i++) {
    const a = arrows[i];
    alive.add(a.id);
    for (let j = 0; j < a.cells.length; j++) {
      const c = a.cells[j];
      grid[c.y * cols + c.x] = a.id;
    }
  }

  let waves = 0;
  while (alive.size > 0) {
    const freed = [];
    for (const id of alive) {
      const a = arrows[id];
      const head = a.cells[a.cells.length - 1];
      const vec = DIR_VECTORS[a.direction];
      let cx = head.x + vec.x;
      let cy = head.y + vec.y;
      let blocked = false;
      while (cx >= 0 && cx < cols && cy >= 0 && cy < rows) {
        const occ = grid[cy * cols + cx];
        if (occ !== -1 && occ !== id) {
          blocked = true;
          break;
        }
        cx += vec.x;
        cy += vec.y;
      }
      if (!blocked) freed.push(id);
    }

    if (freed.length === 0) {
      return { solvable: false, peelWaves: -1 };
    }

    waves++;
    for (let i = 0; i < freed.length; i++) {
      const id = freed[i];
      alive.delete(id);
      const cells = arrows[id].cells;
      for (let j = 0; j < cells.length; j++) {
        grid[cells[j].y * cols + cells[j].x] = -1;
      }
    }
  }

  return { solvable: true, peelWaves: waves };
}

function buildCandidateLevel(levelNumber, seed, spec) {
  const rng = new SeededRNG(seed);
  const { cols, rows, minLen, maxLen, straightBias, targetFill } = spec;
  const totalCells = cols * rows;

  const grid = new Int32Array(totalCells).fill(-1);
  const rayVisitors = Array.from({ length: totalCells }, () => new Set());
  const deps = new Map();
  const arrows = [];
  const arrowRays = [];
  let filledCells = 0;

  const canAddNode = (outSet, inSet) => {
    if (outSet.size === 0 || inSet.size === 0) return true;
    for (const o of outSet) {
      if (inSet.has(o)) return false;
    }
    const visited = new Set();
    const queue = [];
    for (const o of outSet) {
      visited.add(o);
      queue.push(o);
    }
    let qi = 0;
    while (qi < queue.length) {
      const curr = queue[qi++];
      const nexts = deps.get(curr);
      if (!nexts) continue;
      for (const nxt of nexts) {
        if (inSet.has(nxt)) return false;
        if (!visited.has(nxt)) {
          visited.add(nxt);
          queue.push(nxt);
        }
      }
    }
    return true;
  };

  const canExtendTailInto = (arrowId, cellIdx) => {
    if (grid[cellIdx] !== -1) return false;
    if (arrowRays[arrowId].has(cellIdx)) return false;

    const callers = rayVisitors[cellIdx];
    if (callers.size === 0) return true;
    if (callers.has(arrowId)) return false;

    const out = deps.get(arrowId);
    if (!out || out.size === 0) return true;

    const visited = new Set([arrowId]);
    const queue = [];
    for (const o of out) {
      if (callers.has(o)) return false;
      visited.add(o);
      queue.push(o);
    }
    let qi = 0;
    while (qi < queue.length) {
      const curr = queue[qi++];
      const nexts = deps.get(curr);
      if (!nexts) continue;
      for (const nxt of nexts) {
        if (callers.has(nxt)) return false;
        if (!visited.has(nxt)) {
          visited.add(nxt);
          queue.push(nxt);
        }
      }
    }
    return true;
  };

  const commitTailCell = (arrowId, pt) => {
    const idx = pt.y * cols + pt.x;
    grid[idx] = arrowId;
    filledCells++;
    arrows[arrowId].cells.unshift(pt);
    for (const callerId of rayVisitors[idx]) {
      deps.get(callerId).add(arrowId);
    }
  };

  const wallScore = (x, y) => {
    let score = 0;
    for (let i = 0; i < 4; i++) {
      const v = DIR_VECTORS[ALL_DIRS[i]];
      const nx = x + v.x;
      const ny = y + v.y;
      if (nx < 0 || nx >= cols || ny < 0 || ny >= rows) {
        score += 1.2;
      } else if (grid[ny * cols + nx] !== -1) {
        score += 1;
      }
    }
    return score;
  };

  const growTail = (arrowId, targetLen) => {
    const arrow = arrows[arrowId];
    while (arrow.cells.length < targetLen) {
      const tail = arrow.cells[0];
      const next = arrow.cells[1];
      const prevBackDir = getDirectionBetween(next, tail);

      const candidates = [];
      let sumW = 0;
      for (let i = 0; i < 4; i++) {
        const dir = ALL_DIRS[i];
        const v = DIR_VECTORS[dir];
        const nx = tail.x + v.x;
        const ny = tail.y + v.y;
        if (nx < 0 || nx >= cols || ny < 0 || ny >= rows) continue;
        const nIdx = ny * cols + nx;
        if (!canExtendTailInto(arrowId, nIdx)) continue;

        let selfAdj = 0;
        for (let j = 0; j < 4; j++) {
          const v2 = DIR_VECTORS[ALL_DIRS[j]];
          const ax = nx + v2.x;
          const ay = ny + v2.y;
          if (ax >= 0 && ax < cols && ay >= 0 && ay < rows) {
            if (grid[ay * cols + ax] === arrowId) selfAdj++;
          }
        }

        let weight = dir === prevBackDir ? straightBias : (1 - straightBias) * 0.5;
        weight *= 0.7 + wallScore(nx, ny) * 0.22;
        if (selfAdj > 1) weight *= 0.42;

        candidates.push({ pt: { x: nx, y: ny }, weight });
        sumW += weight;
      }

      if (candidates.length === 0) break;

      let roll = rng.next() * sumW;
      let picked = candidates[candidates.length - 1];
      for (let i = 0; i < candidates.length; i++) {
        roll -= candidates[i].weight;
        if (roll <= 0) {
          picked = candidates[i];
          break;
        }
      }
      commitTailCell(arrowId, picked.pt);
    }
  };

  const trySeedArrowAt = (headPt, desiredLen) => {
    const hIdx = headPt.y * cols + headPt.x;
    if (grid[hIdx] !== -1) return false;

    const options = [];
    for (let i = 0; i < 4; i++) {
      const dir = ALL_DIRS[i];
      const v = DIR_VECTORS[dir];
      const neckX = headPt.x - v.x;
      const neckY = headPt.y - v.y;
      if (neckX < 0 || neckX >= cols || neckY < 0 || neckY >= rows) continue;
      const nIdx = neckY * cols + neckX;
      if (grid[nIdx] !== -1) continue;

      const ray = traceRayCells(headPt, dir, cols, rows);
      const outSet = new Set();
      for (let r = 0; r < ray.length; r++) {
        const occ = grid[ray[r]];
        if (occ !== -1) outSet.add(occ);
      }

      const inSet = new Set();
      for (const caller of rayVisitors[hIdx]) inSet.add(caller);
      for (const caller of rayVisitors[nIdx]) inSet.add(caller);

      if (!canAddNode(outSet, inSet)) continue;

      let score = 1;
      if (outSet.size > 0) score += 3.2;
      if (inSet.size > 0) score += 1.4;
      if (ray.length >= 2) score += 1.2;
      if (ray.length === 0) score *= 0.35;
      score += rng.next() * 1.4;

      options.push({
        neck: { x: neckX, y: neckY },
        dir,
        ray,
        outSet,
        inSet,
        score,
      });
    }

    if (options.length === 0) return false;

    options.sort((a, b) => b.score - a.score);
    const chosen = options[0];

    const id = arrows.length;
    const nIdx = chosen.neck.y * cols + chosen.neck.x;
    grid[hIdx] = id;
    grid[nIdx] = id;
    filledCells += 2;

    arrowRays.push(new Set(chosen.ray));
    for (let r = 0; r < chosen.ray.length; r++) {
      rayVisitors[chosen.ray[r]].add(id);
    }

    deps.set(id, new Set(chosen.outSet));
    for (const caller of chosen.inSet) {
      deps.get(caller).add(id);
    }

    arrows.push({
      id,
      cells: [chosen.neck, headPt],
      direction: chosen.dir,
    });

    growTail(id, desiredLen);
    return true;
  };

  const cellCoords = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      cellCoords.push({ x, y });
    }
  }
  rng.shuffle(cellCoords);

  for (let i = 0; i < cellCoords.length; i++) {
    if (filledCells / totalCells >= targetFill) break;
    const pt = cellCoords[i];
    if (grid[pt.y * cols + pt.x] !== -1) continue;
    trySeedArrowAt(pt, rng.int(minLen, maxLen));
  }

  if (filledCells / totalCells < targetFill) {
    const arrowOrder = arrows.map((a) => a.id);
    rng.shuffle(arrowOrder);
    for (let i = 0; i < arrowOrder.length; i++) {
      if (filledCells / totalCells >= targetFill) break;
      const id = arrowOrder[i];
      growTail(id, Math.min(maxLen + 4, arrows[id].cells.length + 5));
    }
  }

  if (filledCells / totalCells < targetFill) {
    rng.shuffle(cellCoords);
    for (let i = 0; i < cellCoords.length; i++) {
      if (filledCells / totalCells >= targetFill) break;
      const pt = cellCoords[i];
      if (grid[pt.y * cols + pt.x] !== -1) continue;
      trySeedArrowAt(pt, rng.int(2, Math.min(6, maxLen)));
    }
  }

  if (targetFill >= 0.9 && filledCells / totalCells < targetFill) {
    const arrowOrder = arrows.map((a) => a.id);
    rng.shuffle(arrowOrder);
    for (let i = 0; i < arrowOrder.length; i++) {
      if (filledCells / totalCells >= targetFill) break;
      growTail(arrowOrder[i], maxLen + 6);
    }
  }

  const verification = verifySolvable(arrows, cols, rows);
  if (!verification.solvable || arrows.length < 4) {
    return null;
  }

  return {
    levelNumber,
    difficultyLabel: spec.difficultyLabel,
    seed,
    seedCode: formatSeedCode(seed),
    cols,
    rows,
    arrows,
    peelWaves: verification.peelWaves,
    fillRatio: filledCells / totalCells,
  };
}

export function generateLevel(levelNumber, seed, preset = 'auto') {
  const spec = getBoardSpec(levelNumber, preset);
  const minDesiredWaves = spec.cols >= 10 ? 5 : 3;

  let best = null;
  for (let attempt = 0; attempt < 4; attempt++) {
    const attemptSeed = (seed + attempt * 2654435761) >>> 0;
    const candidate = buildCandidateLevel(levelNumber, attemptSeed, spec);
    if (!candidate) continue;

    if (
      !best ||
      candidate.peelWaves * 2 + candidate.fillRatio * 10 >
        best.peelWaves * 2 + best.fillRatio * 10
    ) {
      best = {
        ...candidate,
        seed,
        seedCode: formatSeedCode(seed),
      };
    }

    if (
      candidate.peelWaves >= minDesiredWaves &&
      candidate.fillRatio >= spec.targetFill * 0.92
    ) {
      return {
        ...candidate,
        seed,
        seedCode: formatSeedCode(seed),
      };
    }
  }

  if (best) return best;
  return generateLevel(levelNumber, (seed + 7919) >>> 0, preset);
}
