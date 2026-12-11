import { formatSeedCode, SeededRNG } from './rng.js';

export const DIR_VECTORS = {
  UP: { x: 0, y: -1 },
  DOWN: { x: 0, y: 1 },
  LEFT: { x: -1, y: 0 },
  RIGHT: { x: 1, y: 0 },
};

const ALL_DIRS = ['UP', 'DOWN', 'LEFT', 'RIGHT'];

const TURN_LEFT = {
  UP: 'LEFT',
  LEFT: 'DOWN',
  DOWN: 'RIGHT',
  RIGHT: 'UP',
};

const TURN_RIGHT = {
  UP: 'RIGHT',
  RIGHT: 'DOWN',
  DOWN: 'LEFT',
  LEFT: 'UP',
};

function getDirectionBetween(from, to) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (dx === 1) return 'RIGHT';
  if (dx === -1) return 'LEFT';
  if (dy === 1) return 'DOWN';
  return 'UP';
}

export const DIFFICULTY_TIERS = [
  { level: 1, label: 'Easy', cols: 14, rows: 10, minLen: 3, maxLen: 10, straightBias: 0.64, targetFill: 0.88 },
  { level: 2, label: 'Casual', cols: 18, rows: 14, minLen: 3, maxLen: 13, straightBias: 0.66, targetFill: 0.89 },
  { level: 3, label: 'Normal', cols: 24, rows: 20, minLen: 3, maxLen: 16, straightBias: 0.68, targetFill: 0.9 },
  { level: 4, label: 'Tricky', cols: 32, rows: 28, minLen: 4, maxLen: 20, straightBias: 0.7, targetFill: 0.91 },
  { level: 5, label: 'Hard', cols: 44, rows: 38, minLen: 4, maxLen: 24, straightBias: 0.72, targetFill: 0.92 },
  { level: 6, label: 'Very Hard', cols: 60, rows: 54, minLen: 4, maxLen: 28, straightBias: 0.73, targetFill: 0.92 },
  { level: 7, label: 'Expert', cols: 84, rows: 76, minLen: 5, maxLen: 34, straightBias: 0.74, targetFill: 0.91 },
  { level: 8, label: 'Insane', cols: 112, rows: 104, minLen: 5, maxLen: 38, straightBias: 0.75, targetFill: 0.9 },
  { level: 9, label: 'Impossible', cols: 150, rows: 150, minLen: 5, maxLen: 44, straightBias: 0.76, targetFill: 0.89 },
];

export function getDifficultyTier(difficultyLevel) {
  const idx = Math.max(
    0,
    Math.min(DIFFICULTY_TIERS.length - 1, Math.round(Number(difficultyLevel) || 3) - 1)
  );
  return DIFFICULTY_TIERS[idx];
}

function getBoardSpec(difficultyLevel, customDims = null) {
  if (customDims && customDims.cols && customDims.rows) {
    const cols = Math.max(1, Math.min(999, Math.round(Number(customDims.cols) || 14)));
    const rows = Math.max(1, Math.min(999, Math.round(Number(customDims.rows) || 10)));
    const total = cols * rows;
    const maxDim = Math.max(cols, rows);
    const minLen = total < 12 ? 2 : maxDim >= 70 ? 5 : maxDim >= 28 ? 4 : 3;
    const maxLen = Math.max(minLen, Math.min(48, Math.round(maxDim * 0.45) + 4));
    const straightBias = maxDim >= 90 ? 0.75 : maxDim >= 40 ? 0.72 : 0.66;
    const targetFill = total < 12 ? 0.75 : maxDim >= 100 ? 0.89 : 0.91;
    return {
      cols,
      rows,
      minLen,
      maxLen,
      straightBias,
      targetFill,
      difficultyLabel: 'Custom',
    };
  }
  const tier = getDifficultyTier(difficultyLevel);
  return {
    cols: tier.cols,
    rows: tier.rows,
    minLen: tier.minLen,
    maxLen: tier.maxLen,
    straightBias: tier.straightBias,
    targetFill: tier.targetFill,
    difficultyLabel: tier.label,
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

/**
 * Computes all arrow IDs reachable from `seeds` in the dependency DAG.
 * If `blockedSet` is provided, returns `null` immediately when a blocked node is hit.
 */
function bfsReachable(deps, seeds, blockedSet = null) {
  const visited = new Set();
  const queue = [];
  for (const s of seeds) {
    if (blockedSet && blockedSet.has(s)) return null;
    if (!visited.has(s)) {
      visited.add(s);
      queue.push(s);
    }
  }
  let qi = 0;
  while (qi < queue.length) {
    const curr = queue[qi++];
    const nexts = deps.get(curr);
    if (!nexts) continue;
    for (const nxt of nexts) {
      if (blockedSet && blockedSet.has(nxt)) return null;
      if (!visited.has(nxt)) {
        visited.add(nxt);
        queue.push(nxt);
      }
    }
  }
  return visited;
}

function addRayVisitor(state, cellIdx, arrowId) {
  let set = state.rayVisitors[cellIdx];
  if (!set) {
    set = new Set();
    state.rayVisitors[cellIdx] = set;
  }
  set.add(arrowId);
}

function wallScore(state, x, y) {
  const { cols, rows, grid } = state;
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
}

function countFreeExits(state, x, y, fromX, fromY) {
  const { cols, rows, grid } = state;
  let exits = 0;
  for (let i = 0; i < 4; i++) {
    const v = DIR_VECTORS[ALL_DIRS[i]];
    const nx = x + v.x;
    const ny = y + v.y;
    if (nx === fromX && ny === fromY) continue;
    if (nx >= 0 && nx < cols && ny >= 0 && ny < rows) {
      if (grid[ny * cols + nx] === -1) exits++;
    }
  }
  return exits;
}

function pushFrontierNeighbors(state, x, y) {
  const { cols, rows, grid, frontier, inFrontier } = state;
  for (let i = 0; i < 4; i++) {
    const v = DIR_VECTORS[ALL_DIRS[i]];
    const nx = x + v.x;
    const ny = y + v.y;
    if (nx < 0 || nx >= cols || ny < 0 || ny >= rows) continue;
    const idx = ny * cols + nx;
    if (grid[idx] === -1 && !inFrontier[idx]) {
      inFrontier[idx] = 1;
      frontier.push({ x: nx, y: ny });
    }
  }
}

function rollShapeProfile(state) {
  const { rng, cols, straightBias } = state;
  const r = rng.next();
  const prefTurn = rng.next() < 0.5 ? 'left' : 'right';
  const maxLeg = Math.max(6, Math.min(18, Math.floor(cols * 0.35)));
  if (r < 0.32) {
    return {
      kind: 'corridor',
      prefTurn,
      straightRun: 0,
      segTarget: rng.int(4, maxLeg),
    };
  }
  if (r < 0.6) {
    return {
      kind: 'spiral',
      prefTurn,
      straightRun: 0,
      segTarget: rng.int(3, Math.max(5, Math.floor(maxLeg * 0.75))),
    };
  }
  if (r < 0.82) {
    return {
      kind: 'wave',
      nextTurn: prefTurn,
      straightRun: 0,
      segTarget: rng.int(2, 4),
    };
  }
  return {
    kind: 'organic',
    prefTurn,
    straightRun: 0,
    segTarget: rng.int(3, 6),
    straightBias,
  };
}

function growTail(state, arrowId, targetLen) {
  const { cols, rows, grid, rayVisitors, deps, arrows, rng } = state;
  const arrow = arrows[arrowId];
  let profile = state.arrowProfiles.get(arrowId);
  if (!profile) {
    profile = rollShapeProfile(state);
    state.arrowProfiles.set(arrowId, profile);
  }

  // Invariant during growTail(arrowId): commitTailCell only adds incoming edges
  // (caller -> arrowId), so the set of nodes reachable FROM arrowId never changes.
  const out = deps.get(arrowId);
  const reachableFromArrow =
    out && out.size > 0 ? bfsReachable(deps, out) : null;
  const arrowRay = state.arrowRays[arrowId];

  while (arrow.cells.length < targetLen) {
    const tail = arrow.cells[0];
    const next = arrow.cells[1];
    const prevBackDir = getDirectionBetween(next, tail);
    const leftDir = TURN_LEFT[prevBackDir];
    const rightDir = TURN_RIGHT[prevBackDir];

    const candidates = [];
    let sumW = 0;

    for (let i = 0; i < 4; i++) {
      const dir = ALL_DIRS[i];
      const v = DIR_VECTORS[dir];
      const nx = tail.x + v.x;
      const ny = tail.y + v.y;
      if (nx < 0 || nx >= cols || ny < 0 || ny >= rows) continue;
      const nIdx = ny * cols + nx;
      if (grid[nIdx] !== -1 || arrowRay.has(nIdx)) continue;

      const callers = rayVisitors[nIdx];
      if (callers) {
        if (callers.has(arrowId)) continue;
        if (reachableFromArrow) {
          let cycle = false;
          for (const caller of callers) {
            if (reachableFromArrow.has(caller)) {
              cycle = true;
              break;
            }
          }
          if (cycle) continue;
        }
      }

      let selfAdj = 0;
      for (let j = 0; j < 4; j++) {
        const v2 = DIR_VECTORS[ALL_DIRS[j]];
        const ax = nx + v2.x;
        const ay = ny + v2.y;
        if (ax >= 0 && ax < cols && ay >= 0 && ay < rows) {
          if (grid[ay * cols + ax] === arrowId) selfAdj++;
        }
      }

      let weight = 1;
      if (profile.kind === 'corridor') {
        if (dir === prevBackDir) {
          weight = profile.straightRun < profile.segTarget ? 0.94 : 0.18;
        } else {
          weight = profile.straightRun >= profile.segTarget ? 0.85 : 0.06;
        }
      } else if (profile.kind === 'spiral') {
        const wantTurnDir = profile.prefTurn === 'left' ? leftDir : rightDir;
        if (dir === prevBackDir) {
          weight = profile.straightRun < profile.segTarget ? 0.88 : 0.16;
        } else if (dir === wantTurnDir) {
          weight = profile.straightRun >= profile.segTarget ? 0.96 : 0.14;
        } else {
          weight = 0.03;
        }
      } else if (profile.kind === 'wave') {
        const wantTurnDir = profile.nextTurn === 'left' ? leftDir : rightDir;
        if (dir === prevBackDir) {
          weight = profile.straightRun < profile.segTarget ? 0.78 : 0.14;
        } else if (dir === wantTurnDir) {
          weight = profile.straightRun >= profile.segTarget ? 0.92 : 0.22;
        } else {
          weight = 0.06;
        }
      } else {
        weight =
          dir === prevBackDir
            ? profile.straightBias
            : (1 - profile.straightBias) * 0.5;
      }

      const wScore = wallScore(state, nx, ny);
      weight *= 0.68 + wScore * 0.25;
      if (selfAdj > 1) weight *= 0.05;

      const exits = countFreeExits(state, nx, ny, tail.x, tail.y);
      if (exits === 0 && wScore < 3.0) weight *= 0.15;

      if (callers && callers.size > 0) {
        weight *= 1 + 0.28 * Math.min(3, callers.size);
      }

      candidates.push({ pt: { x: nx, y: ny }, dir, weight });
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

    if (picked.dir === prevBackDir) {
      profile.straightRun++;
    } else {
      profile.straightRun = 0;
      if (profile.kind === 'wave') {
        profile.nextTurn = picked.dir === leftDir ? 'right' : 'left';
        profile.segTarget = rng.int(2, 4);
      } else if (profile.kind === 'spiral') {
        profile.segTarget = Math.max(2, profile.segTarget - 1);
      } else if (profile.kind === 'corridor') {
        const maxLeg = Math.max(6, Math.min(18, Math.floor(cols * 0.35)));
        profile.segTarget = rng.int(4, maxLeg);
      }
    }

    const idx = picked.pt.y * cols + picked.pt.x;
    grid[idx] = arrowId;
    state.filledCells++;
    arrow.cells.unshift(picked.pt);
    pushFrontierNeighbors(state, picked.pt.x, picked.pt.y);

    const callers = rayVisitors[idx];
    if (callers) {
      for (const callerId of callers) {
        deps.get(callerId).add(arrowId);
        state.topoDepth[callerId] = Math.max(
          state.topoDepth[callerId],
          state.topoDepth[arrowId] + 1
        );
      }
    }
  }
}

function rollbackLastArrow(state) {
  const { cols, grid, rayVisitors, deps, arrows, arrowRays } = state;
  const arrow = arrows.pop();
  if (!arrow) return;
  const id = arrow.id;

  for (let i = 0; i < arrow.cells.length; i++) {
    const c = arrow.cells[i];
    const idx = c.y * cols + c.x;
    grid[idx] = -1;
    state.filledCells--;
    const callers = rayVisitors[idx];
    if (callers) {
      for (const callerId of callers) {
        deps.get(callerId)?.delete(id);
      }
    }
  }

  const ray = arrowRays.pop();
  if (ray) {
    for (const cellIdx of ray) {
      rayVisitors[cellIdx]?.delete(id);
    }
  }

  deps.delete(id);
  state.arrowProfiles.delete(id);
  state.topoDepth[id] = 0;
}

function trySeedArrowAt(state, headPt, desiredLen, minRequiredLen) {
  const { cols, rows, grid, rayVisitors, deps, arrows, rng } = state;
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
    const hCallers = rayVisitors[hIdx];
    if (hCallers) {
      for (const caller of hCallers) inSet.add(caller);
    }
    const nCallers = rayVisitors[nIdx];
    if (nCallers) {
      for (const caller of nCallers) inSet.add(caller);
    }

    if (outSet.size > 0 && inSet.size > 0) {
      let overlap = false;
      for (const o of outSet) {
        if (inSet.has(o)) {
          overlap = true;
          break;
        }
      }
      if (overlap) continue;
      if (bfsReachable(deps, outSet, inSet) === null) continue;
    }

    let maxOutDepth = 0;
    for (const o of outSet) {
      if (state.topoDepth[o] + 1 > maxOutDepth) {
        maxOutDepth = state.topoDepth[o] + 1;
      }
    }

    let score = 1;
    if (outSet.size > 0) {
      score += 3.5 + Math.min(6, maxOutDepth * 0.75) + Math.min(2, outSet.size * 0.4);
    }
    if (inSet.size > 0) score += 1.6;
    if (ray.length >= 4) score += 2.2;
    else if (ray.length >= 2) score += 1.0;
    else if (ray.length === 1) score *= 0.22;
    else score *= 0.06;
    score += wallScore(state, neckX, neckY) * 0.35;
    score += rng.next() * 1.1;

    options.push({
      neck: { x: neckX, y: neckY },
      dir,
      ray,
      outSet,
      inSet,
      maxOutDepth,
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
  state.filledCells += 2;

  state.arrowRays.push(new Set(chosen.ray));
  for (let r = 0; r < chosen.ray.length; r++) {
    addRayVisitor(state, chosen.ray[r], id);
  }

  deps.set(id, new Set(chosen.outSet));
  state.topoDepth[id] = chosen.maxOutDepth;
  for (const caller of chosen.inSet) {
    deps.get(caller).add(id);
    if (state.topoDepth[id] + 1 > state.topoDepth[caller]) {
      state.topoDepth[caller] = state.topoDepth[id] + 1;
    }
  }

  arrows.push({
    id,
    cells: [chosen.neck, headPt],
    direction: chosen.dir,
  });

  growTail(state, id, desiredLen);

  if (arrows[id].cells.length < minRequiredLen) {
    rollbackLastArrow(state);
    return false;
  }

  pushFrontierNeighbors(state, headPt.x, headPt.y);
  pushFrontierNeighbors(state, chosen.neck.x, chosen.neck.y);
  return true;
}

function buildCandidateLevel(levelNumber, seed, spec) {
  const rng = new SeededRNG(seed);
  const { cols, rows, minLen, maxLen, straightBias, targetFill } = spec;
  const totalCells = cols * rows;

  const state = {
    rng,
    cols,
    rows,
    minLen,
    maxLen,
    straightBias,
    targetFill,
    grid: new Int32Array(totalCells).fill(-1),
    rayVisitors: new Array(totalCells).fill(null),
    deps: new Map(),
    topoDepth: new Int32Array(totalCells),
    arrows: [],
    arrowRays: [],
    arrowProfiles: new Map(),
    filledCells: 0,
    frontier: [],
    inFrontier: new Uint8Array(totalCells),
  };

  // Seed initial border anchors so layers grow neatly inward instead of Swiss cheese
  const borderCells = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      if (x === 0 || x === cols - 1 || y === 0 || y === rows - 1) {
        borderCells.push({ x, y });
      }
    }
  }
  rng.shuffle(borderCells);

  const cellCoords = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      cellCoords.push({ x, y });
    }
  }
  rng.shuffle(cellCoords);

  let borderCursor = 0;
  let randomCursor = 0;

  const nextSeedCandidate = () => {
    // Balanced 55% frontier (neat layers) / 45% random placement (true RNG variety)
    if (state.frontier.length > 0 && rng.next() < 0.55) {
      const pickIdx =
        state.frontier.length > 6
          ? state.frontier.length - 1 - rng.int(0, 5)
          : rng.int(0, state.frontier.length - 1);
      const pt = state.frontier[pickIdx];
      state.frontier[pickIdx] = state.frontier[state.frontier.length - 1];
      state.frontier.pop();
      return pt;
    }
    while (borderCursor < borderCells.length) {
      const pt = borderCells[borderCursor++];
      if (state.grid[pt.y * cols + pt.x] === -1) return pt;
    }
    while (randomCursor < cellCoords.length) {
      const pt = cellCoords[randomCursor++];
      if (state.grid[pt.y * cols + pt.x] === -1) return pt;
    }
    return null;
  };

  // Pass 1: Natural RNG mix of short, medium, and occasional long arrows
  const maxSeeds = totalCells;
  for (let step = 0; step < maxSeeds; step++) {
    if (state.filledCells / totalCells >= targetFill) break;
    const pt = nextSeedCandidate();
    if (!pt) break;
    if (state.grid[pt.y * cols + pt.x] !== -1) continue;
    const span = maxLen - minLen;
    const roll = rng.next();
    const desiredLen =
      roll < 0.35
        ? rng.int(minLen, minLen + Math.max(2, Math.floor(span * 0.35)))
        : roll < 0.8
          ? rng.int(minLen + Math.floor(span * 0.25), minLen + Math.floor(span * 0.7))
          : rng.int(minLen + Math.floor(span * 0.6), maxLen);
    trySeedArrowAt(state, pt, desiredLen, minLen);
  }

  // Pass 2: Extend existing tails into remaining empty pockets
  if (state.filledCells / totalCells < targetFill) {
    const arrowOrder = state.arrows.map((a) => a.id);
    rng.shuffle(arrowOrder);
    for (let i = 0; i < arrowOrder.length; i++) {
      if (state.filledCells / totalCells >= targetFill) break;
      const id = arrowOrder[i];
      growTail(
        state,
        id,
        Math.min(maxLen + 8, state.arrows[id].cells.length + 10)
      );
    }
  }

  // Pass 3: Fill larger remaining pockets with medium-length arrows (>= 3 cells)
  if (state.filledCells / totalCells < targetFill) {
    const minPocketLen = Math.max(3, Math.floor(minLen * 0.6));
    rng.shuffle(cellCoords);
    for (let i = 0; i < cellCoords.length; i++) {
      if (state.filledCells / totalCells >= targetFill) break;
      const pt = cellCoords[i];
      if (state.grid[pt.y * cols + pt.x] !== -1) continue;
      trySeedArrowAt(
        state,
        pt,
        rng.int(minPocketLen, Math.max(minPocketLen + 4, Math.floor(maxLen * 0.5))),
        minPocketLen
      );
    }
  }

  const minArrowsRequired = totalCells < 12 ? 1 : 4;
  const verification = verifySolvable(state.arrows, cols, rows);
  if (!verification.solvable || state.arrows.length < minArrowsRequired) {
    return null;
  }

  let bentArrows = 0;
  let totalLen = 0;
  for (let i = 0; i < state.arrows.length; i++) {
    const cells = state.arrows[i].cells;
    totalLen += cells.length;
    if (cells.length >= 3) {
      const firstDir = getDirectionBetween(cells[0], cells[1]);
      for (let j = 1; j < cells.length - 1; j++) {
        if (getDirectionBetween(cells[j], cells[j + 1]) !== firstDir) {
          bentArrows++;
          break;
        }
      }
    }
  }

  return {
    levelNumber,
    difficultyLabel: spec.difficultyLabel,
    seed,
    seedCode: formatSeedCode(seed),
    cols,
    rows,
    arrows: state.arrows,
    peelWaves: verification.peelWaves,
    bendRatio: bentArrows / state.arrows.length,
    avgLength: totalLen / state.arrows.length,
    fillRatio: state.filledCells / totalCells,
  };
}

function scoreCandidate(candidate) {
  return (
    candidate.peelWaves * 3 +
    candidate.avgLength * 0.4 +
    candidate.bendRatio * 6 +
    candidate.fillRatio * 12
  );
}

/**
 * Small or narrow boards cannot always satisfy the candidate quality targets.
 * Fill parallel lines with arrows facing the same way within each line. The
 * outermost arrow in every line can always leave, so peeling each line from its
 * chosen edge is a constructive solution for any supported board dimensions.
 */
function buildFallbackLevel(levelNumber, seed, spec) {
  const rng = new SeededRNG(seed);
  const horizontal = spec.cols >= spec.rows;
  const lineLength = horizontal ? spec.cols : spec.rows;
  const lineCount = horizontal ? spec.rows : spec.cols;
  const arrows = [];
  let peelWaves = 0;

  for (let line = 0; line < lineCount; line++) {
    const forward = rng.next() < 0.5;
    const direction = horizontal
      ? forward ? 'RIGHT' : 'LEFT'
      : forward ? 'DOWN' : 'UP';
    let position = 0;
    let lineArrows = 0;

    while (position < lineLength) {
      const remaining = lineLength - position;
      let length = remaining <= 3
        ? remaining
        : rng.int(2, Math.min(spec.maxLen, remaining));
      // Avoid leaving a one-cell fragment after a longer arrow.
      if (remaining - length === 1) length++;

      const cells = [];
      for (let offset = 0; offset < length; offset++) {
        cells.push(horizontal
          ? { x: position + offset, y: line }
          : { x: line, y: position + offset });
      }
      if (!forward) cells.reverse();
      arrows.push({ id: arrows.length, direction, cells });
      position += length;
      lineArrows++;
    }

    peelWaves = Math.max(peelWaves, lineArrows);
  }

  return {
    levelNumber,
    difficultyLabel: spec.difficultyLabel,
    seed,
    seedCode: formatSeedCode(seed),
    cols: spec.cols,
    rows: spec.rows,
    arrows,
    peelWaves,
    bendRatio: 0,
    avgLength: spec.cols * spec.rows / arrows.length,
    fillRatio: 1,
  };
}

export function generateLevel(levelNumber, seed, difficultyLevel = 3, customDims = null) {
  const spec = getBoardSpec(difficultyLevel, customDims);
  if (spec.cols === 1 && spec.rows === 1) {
    const rng = new SeededRNG(seed >>> 0);
    const direction = ALL_DIRS[rng.int(0, ALL_DIRS.length - 1)];
    return {
      levelNumber,
      difficultyLabel: spec.difficultyLabel,
      seed: seed >>> 0,
      seedCode: formatSeedCode(seed >>> 0),
      cols: 1,
      rows: 1,
      arrows: [{ id: 0, direction, cells: [{ x: 0, y: 0 }] }],
      peelWaves: 1,
      bendRatio: 0,
      avgLength: 1,
      fillRatio: 1,
    };
  }
  const minDesiredWaves = spec.cols * spec.rows < 16 ? 1 : spec.cols >= 24 ? 12 : spec.cols >= 12 ? 8 : 5;
  const maxAttempts = spec.cols >= 110 ? 1 : spec.cols >= 48 ? 2 : spec.cols >= 24 ? 3 : 5;

  let currentSeed = seed >>> 0;
  for (let retry = 0; retry < 8; retry++) {
    let best = null;
    let bestScore = -1;

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      const attemptSeed = (currentSeed + attempt * 2654435761) >>> 0;
      const candidate = buildCandidateLevel(levelNumber, attemptSeed, spec);
      if (!candidate) continue;

      const s = scoreCandidate(candidate);
      if (!best || s > bestScore) {
        best = {
          ...candidate,
          seed: currentSeed,
          seedCode: formatSeedCode(currentSeed),
        };
        bestScore = s;
      }

      if (
        candidate.peelWaves >= minDesiredWaves &&
        candidate.bendRatio >= 0.5 &&
        candidate.fillRatio >= spec.targetFill * 0.94
      ) {
        return {
          ...candidate,
          seed: currentSeed,
          seedCode: formatSeedCode(currentSeed),
        };
      }
    }

    if (best) return best;
    currentSeed = (currentSeed + 7919) >>> 0;
  }

  // Quality targets must not prevent a valid custom board from being playable.
  // Use the original seed so replaying the returned seed follows the same path.
  return buildFallbackLevel(levelNumber, seed >>> 0, spec);
}
