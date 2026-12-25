import { Application, Container, Graphics } from 'pixi.js';
import { DIR_VECTORS } from './levelGenerator.js';

const CELL_SIZE = 30;
const STATIC_CHUNK_SIZE = 48;
const MIN_ZOOM = 0.65;
const MAX_ZOOM = 3.2;
const DRAG_THRESHOLD_PX = 8;

const COLOR_BG = 0xffffff;
const COLOR_INK = 0x111827;
const COLOR_HOVER = 0x3b5bdb;
const COLOR_HINT = 0x4b6bff;
const COLOR_DANGER = 0xef4444;
const COLOR_DOT = 0xcbd5e1;
const COLOR_GUIDE = 0xe2e8f0;

function easeOutCubic(t) {
  return 1 - Math.pow(1 - t, 3);
}

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function normalizeProgress(level, progress) {
  const validIds = new Set(level.arrows.map((arrow) => arrow.id));
  const removedArrowIds = Array.isArray(progress?.removedArrowIds)
    ? [...new Set(progress.removedArrowIds.filter((id) => Number.isInteger(id) && validIds.has(id)))]
    : [];
  const mistakes = Number.isSafeInteger(progress?.mistakes) && progress.mistakes >= 0
    ? progress.mistakes
    : 0;
  const savedMoves = Number.isSafeInteger(progress?.moves) && progress.moves >= 0
    ? progress.moves
    : 0;
  return {
    removedArrowIds,
    moves: Math.max(savedMoves, mistakes + removedArrowIds.length),
    mistakes,
  };
}

function blendHex(a, b, t) {
  const ar = (a >> 16) & 0xff;
  const ag = (a >> 8) & 0xff;
  const ab = a & 0xff;
  const br = (b >> 16) & 0xff;
  const bg = (b >> 8) & 0xff;
  const bb = b & 0xff;
  const r = Math.round(ar + (br - ar) * t);
  const g = Math.round(ag + (bg - ag) * t);
  const bl = Math.round(ab + (bb - ab) * t);
  return (r << 16) | (g << 8) | bl;
}

function sampleExtendedPolyline(cells, dirVec, s) {
  const maxBodyS = cells.length - 1;
  if (s <= 0) return { x: cells[0].x, y: cells[0].y };
  if (s < maxBodyS) {
    const idx = Math.floor(s);
    const frac = s - idx;
    const p0 = cells[idx];
    const p1 = cells[idx + 1];
    return {
      x: p0.x + (p1.x - p0.x) * frac,
      y: p0.y + (p1.y - p0.y) * frac,
    };
  }
  const extra = s - maxBodyS;
  const head = cells[maxBodyS];
  return {
    x: head.x + dirVec.x * extra,
    y: head.y + dirVec.y * extra,
  };
}

function sliceExtendedPolyline(cells, dirVec, startS, endS) {
  const pts = [];
  const clampedStart = startS > 0 ? startS : 0;
  const clampedEnd = endS > clampedStart + 0.02 ? endS : clampedStart + 0.02;

  pts.push(sampleExtendedPolyline(cells, dirVec, clampedStart));

  const maxBodyS = cells.length - 1;
  const firstInt = Math.floor(clampedStart) + 1;
  const lastInt = Math.min(maxBodyS, Math.ceil(clampedEnd) - 1);
  for (let i = firstInt; i <= lastInt; i++) {
    pts.push(cells[i]);
  }

  pts.push(sampleExtendedPolyline(cells, dirVec, clampedEnd));
  return pts;
}

function distToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - ax, py - ay);
  const t = clamp(((px - ax) * dx + (py - ay) * dy) / lenSq, 0, 1);
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/**
 * PixiJS v8 engine with demand-driven rendering.
 * - Idle arrows share Graphics chunks, rebuilt only when their membership changes.
 * - Only actively animating / hovered / hinted arrows draw on the dynamic layer.
 * - The requestAnimationFrame loop sleeps when no animation or redraw is needed.
 */
export class PixiArrowsEngine {
  constructor(host, callbacks) {
    this.host = host;
    this.callbacks = callbacks || {};
    this.app = new Application();

    this.worldContainer = new Container();
    this.gridGraphics = new Graphics();
    this.hintGraphics = new Graphics();
    this.staticContainer = new Container();
    this.staticChunks = [];
    this.activeArrowsGraphics = new Graphics();
    this.fxGraphics = new Graphics();

    this.level = null;
    this.pendingProgress = null;
    this.arrows = [];
    this.activeSet = new Set();
    this.occupancy = new Int32Array(0);
    this.staticDirty = true;

    this.interactiveEnabled = false;
    this.showGrid = true;
    this.hapticsEnabled = true;
    this.arrowCap = 'square';
    this.arrowSize = 'medium';
    this.hoveredArrowId = null;
    this.hintedArrowId = null;
    this.hintClock = 0;

    // Metrics
    this.remainingArrows = 0;
    this.moves = 0;
    this.mistakes = 0;
    this.levelCompletedEmitted = false;
    this.winTimerId = null;

    // Smooth fade-in on level load (1 float property, zero geometry rebuild)
    this.fadeAlpha = 1;

    // Camera
    this.camX = 0;
    this.camY = 0;
    this.camScale = 1;
    this.targetCamX = 0;
    this.targetCamY = 0;
    this.targetCamScale = 1;
    this.baseCamX = 0;
    this.baseCamY = 0;
    this.baseCamScale = 1;
    this.cameraAnimating = false;
    this.isUserTransformed = false;

    // Micro-shake
    this.shakeTime = 0;
    this.shakeIntensity = 0;

    // Minimal impact rings
    this.rings = [];

    // Pointer / Pinch state
    this.activePointers = new Map();
    this.dragStart = null;
    this.isDragging = false;
    this.pinchStartDist = 0;
    this.pinchStartScale = 1;
    this.pinchMidBoard = { x: 0, y: 0 };

    // Demand-driven rAF loop
    this.rafId = null;
    this.lastFrameTime = 0;
    this.needsRender = false;

    this.ready = false;
    this.destroyed = false;
    this.resizeObserver = null;
    this.reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  async init() {
    const resolution = Math.min(window.devicePixelRatio || 1, 2);
    await this.app.init({
      resizeTo: this.host,
      background: COLOR_BG,
      antialias: true,
      resolution,
      autoDensity: true,
      autoStart: false,
      powerPreference: 'high-performance',
    });

    if (this.destroyed) {
      this.app.destroy(true);
      return;
    }

    // Stop built-in ticker completely — we drive rendering cleanly on demand
    this.app.ticker.stop();

    const canvas = this.app.canvas;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.touchAction = 'none';
    this.host.appendChild(canvas);

    this.worldContainer.addChild(this.gridGraphics);
    this.worldContainer.addChild(this.hintGraphics);
    this.worldContainer.addChild(this.staticContainer);
    this.worldContainer.addChild(this.activeArrowsGraphics);
    this.worldContainer.addChild(this.fxGraphics);
    this.app.stage.addChild(this.worldContainer);

    this.bindInputEvents(canvas);

    this.resizeObserver = new ResizeObserver(() => {
      if (!this.ready || this.destroyed) return;
      this.app.resize();
      if (this.level && !this.isUserTransformed) {
        this.fitCameraToBoard(false);
      }
      this.requestFrame();
    });
    this.resizeObserver.observe(this.host);

    this.ready = true;

    if (this.level) {
      this.buildLevelScene(this.level, this.pendingProgress);
    } else {
      this.renderOnce();
    }
  }

  destroy() {
    this.destroyed = true;
    if (this.winTimerId !== null) {
      window.clearTimeout(this.winTimerId);
      this.winTimerId = null;
    }
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }
    if (this.ready) {
      this.unbindInputEvents(this.app.canvas);
      this.app.destroy(true, { children: true });
      this.ready = false;
    }
  }

  setInteractive(enabled) {
    this.interactiveEnabled = enabled;
    if (!enabled) {
      this.setHoveredArrow(null);
    }
  }

  setHapticsEnabled(enabled) {
    this.hapticsEnabled = enabled;
  }

  setReducedMotion(enabled) {
    const next = Boolean(enabled);
    if (this.reducedMotion === next) return;
    this.reducedMotion = next;
    if (next) {
      this.fadeAlpha = 1;
      this.worldContainer.alpha = 1;
      this.shakeTime = 0;
      this.rings = [];
      this.fxGraphics.clear();
      this.fxGraphics.visible = false;
      this.hintClock = 0;
      if (this.cameraAnimating) {
        this.camX = this.targetCamX;
        this.camY = this.targetCamY;
        this.camScale = this.targetCamScale;
        this.cameraAnimating = false;
      }
      for (const id of this.activeSet) {
        const arrow = this.arrows[id];
        if (arrow?.state === 'escaping') {
          arrow.state = 'removed';
          this.activeSet.delete(id);
        }
      }
      if (this.ready) this.applyCameraTransform();
    }
    this.requestFrame();
  }

  setShowGrid(show) {
    if (this.showGrid === show) return;
    this.showGrid = show;
    if (this.ready) {
      this.drawGrid();
      this.requestFrame();
    }
  }

  markArrowChunkDirty(arrowId) {
    const chunkIdx = Math.floor(arrowId / STATIC_CHUNK_SIZE);
    const chunk = this.staticChunks[chunkIdx];
    if (chunk) {
      chunk.dirty = true;
      this.staticDirty = true;
    }
  }

  markAllChunksDirty() {
    for (let i = 0; i < this.staticChunks.length; i++) {
      this.staticChunks[i].dirty = true;
    }
    this.staticDirty = true;
  }

  setArrowCap(cap) {
    const next = cap === 'round' ? 'round' : 'square';
    if (this.arrowCap === next) return;
    this.arrowCap = next;
    this.markAllChunksDirty();
    if (this.ready) {
      this.rebuildStaticBatch();
      this.drawDynamicArrows();
      this.requestFrame();
    }
  }

  setArrowSize(size) {
    const next =
      size === 'small' || size === 'large' ? size : 'medium';
    if (this.arrowSize === next) return;
    this.arrowSize = next;
    this.markAllChunksDirty();
    if (this.ready) {
      this.rebuildStaticBatch();
      this.drawDynamicArrows();
      this.requestFrame();
    }
  }

  loadLevel(level, progress = null) {
    this.level = level;
    this.pendingProgress = normalizeProgress(level, progress);
    if (!this.ready) return;
    this.buildLevelScene(level, this.pendingProgress);
  }

  getProgress() {
    if (this.pendingProgress) {
      return {
        ...this.pendingProgress,
        removedArrowIds: [...this.pendingProgress.removedArrowIds],
      };
    }
    return {
      // Escaping arrows have already left the logical board, even mid-animation.
      removedArrowIds: this.arrows
        .filter((arrow) => arrow.state === 'escaping' || arrow.state === 'removed')
        .map((arrow) => arrow.data.id),
      moves: this.moves,
      mistakes: this.mistakes,
    };
  }

  resetCamera(animate = true) {
    if (!this.level) return;
    this.isUserTransformed = false;
    this.fitCameraToBoard(animate);
    this.emitSnapshot();
    this.requestFrame();
  }

  getMaxZoomScale() {
    return Math.max(this.baseCamScale * MAX_ZOOM, 1.5);
  }

  zoomBy(factor) {
    if (!this.ready || !this.level) return;
    const cx = this.app.screen.width / 2;
    const cy = this.app.screen.height / 2;
    const boardX = (cx - this.camX) / this.camScale;
    const boardY = (cy - this.camY) / this.camScale;
    const nextScale = clamp(
      this.camScale * factor,
      this.baseCamScale * MIN_ZOOM,
      this.getMaxZoomScale()
    );
    const clamped = this.clampCamera(
      cx - boardX * nextScale,
      cy - boardY * nextScale,
      nextScale
    );
    this.targetCamScale = nextScale;
    this.targetCamX = clamped.x;
    this.targetCamY = clamped.y;
    this.cameraAnimating = !this.reducedMotion;
    if (this.reducedMotion) {
      this.camScale = this.targetCamScale;
      this.camX = this.targetCamX;
      this.camY = this.targetCamY;
      this.applyCameraTransform();
    }
    this.isUserTransformed =
      Math.abs(nextScale - this.baseCamScale) > 0.02 ||
      Math.hypot(this.targetCamX - this.baseCamX, this.targetCamY - this.baseCamY) > 6;
    this.emitSnapshot();
    this.requestFrame();
  }

  triggerHint() {
    if (!this.level || !this.interactiveEnabled) return false;
    let firstClear = null;
    let alternateClear = null;
    for (let i = 0; i < this.arrows.length; i++) {
      const a = this.arrows[i];
      if (a.state === 'idle' && this.checkRayObstacle(a.data) === null) {
        if (!firstClear) firstClear = a;
        if (a.data.id !== this.hintedArrowId) {
          alternateClear = a;
          break;
        }
      }
    }
    const chosen = alternateClear || firstClear;
    if (!chosen) return false;

    this.hintedArrowId = chosen.data.id;
    this.hintClock = 0;
    this.vibrate(10);
    if (this.callbacks.onHint) this.callbacks.onHint();
    this.emitSnapshot();
    this.requestFrame();
    return true;
  }

  vibrate(pattern) {
    if (!this.hapticsEnabled) return;
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(pattern);
      } catch {
        // Ignore unsupported browsers
      }
    }
  }

  buildLevelScene(level, progress = null) {
    if (this.winTimerId !== null) {
      window.clearTimeout(this.winTimerId);
      this.winTimerId = null;
    }

    this.rings = [];
    this.shakeTime = 0;
    this.activePointers.clear();
    this.dragStart = null;
    this.isDragging = false;
    this.activeSet.clear();
    this.fxGraphics.clear();
    this.hintGraphics.clear();
    this.activeArrowsGraphics.clear();

    this.occupancy = new Int32Array(level.cols * level.rows).fill(-1);
    this.hoveredArrowId = null;
    this.hintedArrowId = null;
    this.hintClock = 0;
    const restored = normalizeProgress(level, progress);
    const removedIds = new Set(restored.removedArrowIds);
    this.pendingProgress = null;
    this.remainingArrows = level.arrows.length - removedIds.size;
    this.moves = restored.moves;
    this.mistakes = restored.mistakes;
    this.levelCompletedEmitted = this.remainingArrows === 0;
    this.isUserTransformed = false;

    this.arrows = new Array(level.arrows.length);
    for (let i = 0; i < level.arrows.length; i++) {
      const arrow = level.arrows[i];
      const removed = removedIds.has(arrow.id);
      if (!removed) {
        for (let j = 0; j < arrow.cells.length; j++) {
          const c = arrow.cells[j];
          this.occupancy[c.y * level.cols + c.x] = arrow.id;
        }
      }
      this.arrows[i] = {
        data: arrow,
        state: removed ? 'removed' : 'idle',
        escapeDist: 0,
        escapeVelocity: 0,
        escapeMaxDist: 0,
        bumpTime: 0,
        bumpDuration: 0.28,
        bumpPeakDist: 0.4,
        hitFlash: 0,
      };
    }

    const chunkCount = Math.ceil(level.arrows.length / STATIC_CHUNK_SIZE);
    while (this.staticChunks.length > chunkCount) {
      const removed = this.staticChunks.pop();
      this.staticContainer.removeChild(removed.graphics);
      removed.graphics.destroy();
    }
    for (let c = 0; c < chunkCount; c++) {
      const startIdx = c * STATIC_CHUNK_SIZE;
      const endIdx = Math.min(level.arrows.length, startIdx + STATIC_CHUNK_SIZE);
      if (c < this.staticChunks.length) {
        this.staticChunks[c].startIdx = startIdx;
        this.staticChunks[c].endIdx = endIdx;
        this.staticChunks[c].dirty = true;
      } else {
        const graphics = new Graphics();
        this.staticContainer.addChild(graphics);
        this.staticChunks.push({ graphics, startIdx, endIdx, dirty: true });
      }
    }

    this.fadeAlpha = this.reducedMotion ? 1 : 0.05;
    this.worldContainer.alpha = this.fadeAlpha;
    this.staticDirty = true;

    this.drawGrid();
    this.rebuildStaticBatch();
    this.fitCameraToBoard(false);
    this.emitSnapshot();
    this.requestFrame();
  }

  getStrokeWidth() {
    const cols = this.level ? this.level.cols : 8;
    const base =
      cols >= 40 ? 7.2 : cols >= 14 ? 8.0 : cols >= 10 ? 8.6 : 9.2;
    const mult =
      this.arrowSize === 'small'
        ? 0.78
        : this.arrowSize === 'large'
          ? 1.28
          : 1.0;
    return base * mult;
  }

  /**
   * @returns {{ strokeW: number, headLen: number, headWing: number, headInset: number, cap: import('pixi.js').LineCap, join: import('pixi.js').LineJoin }}
   */
  getArrowStyle() {
    const strokeW = this.getStrokeWidth();
    const headLen = strokeW * 1.95;
    const headWing = strokeW * 1.15;
    const headInset = (headLen * 0.48) / CELL_SIZE;
    const isSquare = this.arrowCap === 'square';
    return {
      strokeW,
      headLen,
      headWing,
      headInset,
      cap: isSquare ? 'square' : 'round',
      join: isSquare ? 'miter' : 'round',
    };
  }

  drawGrid() {
    const g = this.gridGraphics;
    g.clear();
    if (!this.level || !this.showGrid) return;

    const { cols, rows } = this.level;
    const dotRadius = cols >= 14 ? 1.8 : cols >= 10 ? 2.2 : 2.6;

    if (cols >= 12) {
      for (let x = 0; x < cols; x++) {
        g.moveTo(x * CELL_SIZE, 0);
        g.lineTo(x * CELL_SIZE, (rows - 1) * CELL_SIZE);
      }
      for (let y = 0; y < rows; y++) {
        g.moveTo(0, y * CELL_SIZE);
        g.lineTo((cols - 1) * CELL_SIZE, y * CELL_SIZE);
      }
      g.stroke({ width: 1, color: COLOR_GUIDE, alpha: 0.55 });
    }

    if (cols * rows <= 1600) {
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          g.circle(x * CELL_SIZE, y * CELL_SIZE, dotRadius);
        }
      }
      g.fill({ color: COLOR_DOT, alpha: 0.9 });
    }
  }

  /**
   * Rebuilds ONLY dirty chunks of idle arrows so large boards (e.g. 100x100)
   * only re-tessellate ~48 arrows on a tap instead of all 800+ arrows.
   */
  rebuildStaticBatch() {
    this.staticDirty = false;
    if (!this.level) return;

    const { strokeW, headLen, headWing, headInset, cap, join } =
      this.getArrowStyle();

    for (let c = 0; c < this.staticChunks.length; c++) {
      const chunk = this.staticChunks[c];
      if (!chunk.dirty) continue;
      chunk.dirty = false;

      const g = chunk.graphics;
      g.clear();

      let hasStatic = false;
      for (let i = chunk.startIdx; i < chunk.endIdx; i++) {
        const a = this.arrows[i];
        if (a.state !== 'idle' || a.hitFlash > 0) {
          continue;
        }
        hasStatic = true;
        const cells = a.data.cells;
        const dirVec = DIR_VECTORS[a.data.direction];
        const last = cells.length - 1;

        g.moveTo(cells[0].x * CELL_SIZE, cells[0].y * CELL_SIZE);
        for (let j = 1; j < last; j++) {
          g.lineTo(cells[j].x * CELL_SIZE, cells[j].y * CELL_SIZE);
        }
        g.lineTo(
          (cells[last].x - dirVec.x * headInset) * CELL_SIZE,
          (cells[last].y - dirVec.y * headInset) * CELL_SIZE
        );
      }

      if (hasStatic) {
        g.stroke({
          width: strokeW,
          color: COLOR_INK,
          cap,
          join,
        });

        for (let i = chunk.startIdx; i < chunk.endIdx; i++) {
          const a = this.arrows[i];
          if (a.state !== 'idle' || a.hitFlash > 0) {
            continue;
          }
          const cells = a.data.cells;
          const head = cells[cells.length - 1];
          const dirVec = DIR_VECTORS[a.data.direction];
          const tipX = head.x * CELL_SIZE;
          const tipY = head.y * CELL_SIZE;
          const perpX = -dirVec.y;
          const perpY = dirVec.x;

          const frontX = tipX + dirVec.x * (headLen * 0.46);
          const frontY = tipY + dirVec.y * (headLen * 0.46);
          const baseX = tipX - dirVec.x * (headLen * 0.54);
          const baseY = tipY - dirVec.y * (headLen * 0.54);

          g.poly(
            [
              frontX,
              frontY,
              baseX + perpX * headWing,
              baseY + perpY * headWing,
              baseX - perpX * headWing,
              baseY - perpY * headWing,
            ],
            true
          );
        }
        g.fill({ color: COLOR_INK });
      }
    }
  }

  /**
   * Draws ONLY the 1–3 currently animating, hovered, or hinted arrows.
   */
  drawDynamicArrows() {
    const g = this.activeArrowsGraphics;
    g.clear();
    if (!this.level) return;

    const { strokeW, headLen, headWing, headInset, cap, join } =
      this.getArrowStyle();

    const drawList = [];
    if (this.hintedArrowId !== null) {
      const a = this.arrows[this.hintedArrowId];
      if (a && a.state === 'idle' && !this.activeSet.has(a.data.id)) {
        drawList.push(a);
      }
    }
    if (
      this.hoveredArrowId !== null &&
      this.hoveredArrowId !== this.hintedArrowId
    ) {
      const a = this.arrows[this.hoveredArrowId];
      if (a && a.state === 'idle' && !this.activeSet.has(a.data.id)) {
        drawList.push(a);
      }
    }
    for (const id of this.activeSet) {
      const a = this.arrows[id];
      if (a && a.state !== 'removed') {
        drawList.push(a);
      }
    }

    for (let k = 0; k < drawList.length; k++) {
      const a = drawList[k];
      const cells = a.data.cells;
      const bodyLen = cells.length - 1;
      const dirVec = DIR_VECTORS[a.data.direction];

      let startS = 0;
      let endS = bodyLen;
      let alpha = 1;
      let color = COLOR_INK;

      if (a.state === 'escaping') {
        startS = a.escapeDist;
        endS = a.escapeDist + bodyLen;
        const fadeStart = a.escapeMaxDist * 0.62;
        if (a.escapeDist > fadeStart) {
          alpha = clamp(
            1 - (a.escapeDist - fadeStart) / (a.escapeMaxDist - fadeStart),
            0,
            1
          );
        }
      } else if (a.state === 'bumping') {
        const u = clamp(a.bumpTime / a.bumpDuration, 0, 1);
        const shift = this.reducedMotion
          ? 0
          : u < 0.32
            ? Math.sin((u / 0.32) * (Math.PI / 2)) * a.bumpPeakDist
            : Math.cos(((u - 0.32) / 0.68) * (Math.PI / 2)) * a.bumpPeakDist;
        startS = shift;
        endS = bodyLen + shift;
        const flash = u < 0.55 ? 1 : (1 - u) / 0.45;
        color = blendHex(COLOR_INK, COLOR_DANGER, clamp(flash, 0, 1));
      } else if (a.hitFlash > 0) {
        color = blendHex(COLOR_INK, COLOR_DANGER, a.hitFlash * 0.65);
      } else if (this.hintedArrowId === a.data.id) {
        color = COLOR_HINT;
      } else if (this.hoveredArrowId === a.data.id) {
        color = COLOR_HOVER;
      }

      const bodyEndS = Math.max(startS + 0.04, endS - headInset);
      const pts = sliceExtendedPolyline(cells, dirVec, startS, bodyEndS);
      const tipPt = sampleExtendedPolyline(cells, dirVec, endS);

      if (pts.length > 0) {
        g.moveTo(pts[0].x * CELL_SIZE, pts[0].y * CELL_SIZE);
        for (let i = 1; i < pts.length; i++) {
          g.lineTo(pts[i].x * CELL_SIZE, pts[i].y * CELL_SIZE);
        }
        g.stroke({
          width: strokeW,
          color,
          alpha,
          cap,
          join,
        });
      }

      const tipX = tipPt.x * CELL_SIZE;
      const tipY = tipPt.y * CELL_SIZE;
      const perpX = -dirVec.y;
      const perpY = dirVec.x;

      const frontX = tipX + dirVec.x * (headLen * 0.46);
      const frontY = tipY + dirVec.y * (headLen * 0.46);
      const baseX = tipX - dirVec.x * (headLen * 0.54);
      const baseY = tipY - dirVec.y * (headLen * 0.54);

      g.poly(
        [
          frontX,
          frontY,
          baseX + perpX * headWing,
          baseY + perpY * headWing,
          baseX - perpX * headWing,
          baseY - perpY * headWing,
        ],
        true
      );
      g.fill({ color, alpha });
    }
  }

  drawHint() {
    const g = this.hintGraphics;
    g.clear();
    if (!this.level || this.hintedArrowId === null) return;

    const target = this.arrows[this.hintedArrowId];
    if (!target || target.state !== 'idle') {
      this.hintedArrowId = null;
      return;
    }

    const head = target.data.cells[target.data.cells.length - 1];
    const vec = DIR_VECTORS[target.data.direction];
    const phase = this.reducedMotion ? 0 : (this.hintClock * 2.6) % 1;
    const maxSteps =
      vec.x > 0
        ? this.level.cols - head.x + 0.5
        : vec.x < 0
          ? head.x + 1.5
          : vec.y > 0
            ? this.level.rows - head.y + 0.5
            : head.y + 1.5;

    for (let s = 0.75 + phase * 0.65; s < maxSteps; s += 0.65) {
      const px = (head.x + vec.x * s) * CELL_SIZE;
      const py = (head.y + vec.y * s) * CELL_SIZE;
      const fade = clamp(1 - s / (maxSteps + 0.3), 0.15, 0.7);
      g.circle(px, py, 2.8);
      g.fill({ color: COLOR_HINT, alpha: fade });
    }
  }

  fitCameraToBoard(animate) {
    if (!this.level || !this.ready) return;
    const sw = this.app.screen.width;
    const sh = this.app.screen.height;
    if (sw <= 0 || sh <= 0) return;

    const { cols, rows } = this.level;
    const isMobile = sw < 640;
    const padX = isMobile ? 14 : 32;
    const padTop = isMobile ? 64 : 68;
    const padBottom = isMobile ? 76 : 80;

    const availW = Math.max(120, sw - padX * 2);
    const availH = Math.max(120, sh - padTop - padBottom);

    const boardW = Math.max(1, cols - 0.1) * CELL_SIZE;
    const boardH = Math.max(1, rows - 0.1) * CELL_SIZE;

    const fitScale = Math.min(availW / boardW, availH / boardH, 3.6);
    const centerX = ((cols - 1) * CELL_SIZE) / 2;
    const centerY = ((rows - 1) * CELL_SIZE) / 2;

    const targetX = sw / 2 - centerX * fitScale;
    const targetY = padTop + availH / 2 - centerY * fitScale;

    this.baseCamScale = fitScale;
    this.baseCamX = targetX;
    this.baseCamY = targetY;

    this.targetCamScale = fitScale;
    this.targetCamX = targetX;
    this.targetCamY = targetY;

    if (!animate || this.reducedMotion) {
      this.camScale = fitScale;
      this.camX = targetX;
      this.camY = targetY;
      this.cameraAnimating = false;
      this.applyCameraTransform();
    } else {
      this.cameraAnimating = true;
    }
  }

  /**
   * Keeps a meaningful portion of the board inside the viewport so panning
   * or zooming can never push the puzzle off-screen indefinitely.
   */
  clampCamera(x, y, scale) {
    if (!this.level || !this.ready) return { x, y };
    const sw = this.app.screen.width;
    const sh = this.app.screen.height;
    if (sw <= 0 || sh <= 0) return { x, y };

    const { cols, rows } = this.level;
    const boardMinX = -0.5 * CELL_SIZE;
    const boardMaxX = (cols - 0.5) * CELL_SIZE;
    const boardMinY = -0.5 * CELL_SIZE;
    const boardMaxY = (rows - 0.5) * CELL_SIZE;

    const boardW = (boardMaxX - boardMinX) * scale;
    const boardH = (boardMaxY - boardMinY) * scale;

    const minVisibleX = Math.min(sw * 0.35, boardW * 0.45, 140);
    const minVisibleY = Math.min(sh * 0.25, boardH * 0.45, 140);

    const minX = minVisibleX - boardMaxX * scale;
    const maxX = sw - minVisibleX - boardMinX * scale;
    const minY = minVisibleY - boardMaxY * scale;
    const maxY = sh - minVisibleY - boardMinY * scale;

    return {
      x: minX <= maxX ? clamp(x, minX, maxX) : (minX + maxX) / 2,
      y: minY <= maxY ? clamp(y, minY, maxY) : (minY + maxY) / 2,
    };
  }

  applyCameraTransform() {
    let sx = 0;
    let sy = 0;
    if (this.shakeTime > 0 && !this.reducedMotion) {
      const decay = this.shakeTime / 0.18;
      sx = Math.sin(this.shakeTime * 74) * this.shakeIntensity * decay;
      sy = Math.cos(this.shakeTime * 60) * this.shakeIntensity * 0.5 * decay;
    }
    this.worldContainer.position.set(this.camX + sx, this.camY + sy);
    this.worldContainer.scale.set(this.camScale);
  }

  screenToGrid(clientX, clientY) {
    const rect = this.app.canvas.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    const boardX = (sx - this.camX) / this.camScale;
    const boardY = (sy - this.camY) / this.camScale;
    return {
      x: boardX / CELL_SIZE,
      y: boardY / CELL_SIZE,
    };
  }

  /**
   * O(1) spatial grid hit-test: checks center cell first, then only arrows inside the 3×3 neighborhood.
   */
  hitTestArrow(gx, gy) {
    if (!this.level) return null;
    const { cols, rows } = this.level;
    const rx = Math.round(gx);
    const ry = Math.round(gy);

    if (
      rx >= 0 &&
      rx < cols &&
      ry >= 0 &&
      ry < rows &&
      Math.hypot(gx - rx, gy - ry) <= 0.45
    ) {
      const occId = this.occupancy[ry * cols + rx];
      if (occId !== -1) {
        const candidate = this.arrows[occId];
        if (candidate && candidate.state === 'idle') return candidate;
      }
    }

    // Collect only unique arrow IDs within the 3x3 neighborhood (O(1))
    const checked = new Set();
    let best = null;
    let bestDist = 0.52;

    for (let dy = -1; dy <= 1; dy++) {
      const ny = ry + dy;
      if (ny < 0 || ny >= rows) continue;
      for (let dx = -1; dx <= 1; dx++) {
        const nx = rx + dx;
        if (nx < 0 || nx >= cols) continue;
        const occId = this.occupancy[ny * cols + nx];
        if (occId === -1 || checked.has(occId)) continue;
        checked.add(occId);

        const runtime = this.arrows[occId];
        if (!runtime || runtime.state !== 'idle') continue;
        const cells = runtime.data.cells;
        for (let i = 0; i < cells.length - 1; i++) {
          const d = distToSegment(
            gx,
            gy,
            cells[i].x,
            cells[i].y,
            cells[i + 1].x,
            cells[i + 1].y
          );
          if (d < bestDist) {
            bestDist = d;
            best = runtime;
          }
        }
      }
    }

    return best;
  }

  checkRayObstacle(arrow) {
    if (!this.level) return null;
    const { cols, rows } = this.level;
    const head = arrow.cells[arrow.cells.length - 1];
    const vec = DIR_VECTORS[arrow.direction];
    let step = 1;
    let cx = head.x + vec.x;
    let cy = head.y + vec.y;

    while (cx >= 0 && cx < cols && cy >= 0 && cy < rows) {
      const occ = this.occupancy[cy * cols + cx];
      if (occ !== -1 && occ !== arrow.id) {
        return {
          dist: step,
          blockerId: occ,
          hitCell: { x: cx, y: cy },
        };
      }
      step++;
      cx += vec.x;
      cy += vec.y;
    }

    return null;
  }

  activateArrow(runtime) {
    if (!this.level || !this.interactiveEnabled || runtime.state !== 'idle') {
      return;
    }

    this.moves++;
    const obstacle = this.checkRayObstacle(runtime.data);

    if (obstacle === null) {
      runtime.state = this.reducedMotion ? 'removed' : 'escaping';
      runtime.escapeDist = 0;
      runtime.escapeVelocity = 16;
      runtime.hitFlash = 0;
      if (this.reducedMotion) this.activeSet.delete(runtime.data.id);
      else this.activeSet.add(runtime.data.id);
      this.markArrowChunkDirty(runtime.data.id);

      const head = runtime.data.cells[runtime.data.cells.length - 1];
      const vec = DIR_VECTORS[runtime.data.direction];
      const bodyLen = runtime.data.cells.length - 1;

      const screenEdgeMargin =
        Math.max(this.app.screen.width, this.app.screen.height) /
          (this.camScale * CELL_SIZE) +
        3;
      const distToBoardEdge =
        vec.x > 0
          ? this.level.cols - head.x
          : vec.x < 0
            ? head.x + 1
            : vec.y > 0
              ? this.level.rows - head.y
              : head.y + 1;

      runtime.escapeMaxDist =
        bodyLen + Math.max(distToBoardEdge + 3, Math.min(screenEdgeMargin, 22));

      for (let i = 0; i < runtime.data.cells.length; i++) {
        const c = runtime.data.cells[i];
        if (this.occupancy[c.y * this.level.cols + c.x] === runtime.data.id) {
          this.occupancy[c.y * this.level.cols + c.x] = -1;
        }
      }

      if (this.hintedArrowId === runtime.data.id) {
        this.hintedArrowId = null;
        this.hintGraphics.clear();
        this.hintClock = 0;
      }
      if (this.hoveredArrowId === runtime.data.id) {
        this.hoveredArrowId = null;
      }

      this.remainingArrows--;
      this.vibrate(8);
      if (this.callbacks.onEscape) this.callbacks.onEscape(this.remainingArrows);
      this.emitSnapshot();
      this.requestFrame();

      if (this.remainingArrows === 0 && !this.levelCompletedEmitted) {
        this.levelCompletedEmitted = true;
        this.winTimerId = window.setTimeout(() => {
          if (this.destroyed || !this.levelCompletedEmitted) return;
          if (this.callbacks.onLevelComplete) {
            this.callbacks.onLevelComplete({
              moves: this.moves,
              mistakes: this.mistakes,
            });
          }
        }, this.reducedMotion ? 0 : 240);
      }
    } else {
      runtime.state = 'bumping';
      runtime.bumpTime = 0;
      runtime.bumpDuration = 0.28;
      runtime.bumpPeakDist = Math.max(0.22, Math.min(obstacle.dist - 0.34, 2.0));
      this.activeSet.add(runtime.data.id);
      this.markArrowChunkDirty(runtime.data.id);

      const blocker = this.arrows[obstacle.blockerId];
      if (blocker && blocker.state === 'idle') {
        blocker.hitFlash = 1;
        this.activeSet.add(blocker.data.id);
        this.markArrowChunkDirty(blocker.data.id);
      }

      if (!this.reducedMotion) {
        const vec = DIR_VECTORS[runtime.data.direction];
        this.rings.push({
          x: (obstacle.hitCell.x - vec.x * 0.42) * CELL_SIZE,
          y: (obstacle.hitCell.y - vec.y * 0.42) * CELL_SIZE,
          life: 0,
          maxLife: 0.22,
        });
        this.shakeTime = 0.18;
        this.shakeIntensity = 4.2;
      }
      this.mistakes++;

      this.vibrate([16, 24, 16]);
      if (this.callbacks.onCollision) this.callbacks.onCollision(this.mistakes);
      this.emitSnapshot();
      this.requestFrame();
    }
  }

  setHoveredArrow(arrowId) {
    if (this.hoveredArrowId === arrowId) return;
    this.hoveredArrowId = arrowId;

    if (this.ready) {
      this.app.canvas.style.cursor =
        arrowId !== null && this.interactiveEnabled ? 'pointer' : 'grab';
      this.requestFrame();
    }
  }

  // --- Demand-Driven 60-144fps Render Loop ---

  requestFrame() {
    this.needsRender = true;
    if (!this.ready || this.destroyed) return;
    if (this.rafId === null) {
      this.lastFrameTime = performance.now();
      this.rafId = requestAnimationFrame(this.frameLoop);
    }
  }

  renderOnce() {
    if (!this.ready || this.destroyed) return;
    this.app.render();
  }

  frameLoop = (now) => {
    this.rafId = null;
    if (!this.ready || this.destroyed) return;

    const dt = Math.min((now - this.lastFrameTime) / 1000, 0.05);
    this.lastFrameTime = now;

    let keepRunning = false;

    // 1. Fade-in
    if (this.fadeAlpha < 1) {
      this.fadeAlpha = Math.min(1, this.fadeAlpha + dt * 8.5);
      this.worldContainer.alpha = this.fadeAlpha;
      if (this.fadeAlpha < 1) keepRunning = true;
    }

    // 2. Camera spring & shake
    let cameraDirty = false;
    if (this.cameraAnimating) {
      const lerp = 1 - Math.pow(0.0004, dt);
      this.camX += (this.targetCamX - this.camX) * lerp;
      this.camY += (this.targetCamY - this.camY) * lerp;
      this.camScale += (this.targetCamScale - this.camScale) * lerp;
      cameraDirty = true;
      if (
        Math.abs(this.targetCamX - this.camX) < 0.25 &&
        Math.abs(this.targetCamY - this.camY) < 0.25 &&
        Math.abs(this.targetCamScale - this.camScale) < 0.002
      ) {
        this.camX = this.targetCamX;
        this.camY = this.targetCamY;
        this.camScale = this.targetCamScale;
        this.cameraAnimating = false;
      } else {
        keepRunning = true;
      }
    }

    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - dt);
      cameraDirty = true;
      if (this.shakeTime > 0) keepRunning = true;
    }

    if (cameraDirty) {
      this.applyCameraTransform();
    }

    // 3. Hint animation
    if (this.hintedArrowId !== null) {
      if (!this.reducedMotion) this.hintClock += dt;
      this.drawHint();
      if (!this.reducedMotion && this.hintedArrowId !== null) keepRunning = true;
    }

    // 4. Update active animating arrows ONLY
    if (this.activeSet.size > 0) {
      for (const id of Array.from(this.activeSet)) {
        const a = this.arrows[id];
        if (!a || a.state === 'removed') {
          this.activeSet.delete(id);
          continue;
        }

        if (a.state === 'escaping') {
          a.escapeVelocity += dt * 56;
          a.escapeDist += a.escapeVelocity * dt;
          if (a.escapeDist >= a.escapeMaxDist) {
            a.state = 'removed';
          }
        } else if (a.state === 'bumping') {
          a.bumpTime += dt;
          if (a.bumpTime >= a.bumpDuration) {
            a.state = 'idle';
            a.bumpTime = 0;
          }
        }

        // A flashing blocker can also be bumped. The flash has its own lifetime
        // and must finish before this arrow returns to the static layer.
        if (a.hitFlash > 0) {
          a.hitFlash = Math.max(0, a.hitFlash - dt * 4.0);
        }
        if (a.state === 'removed') {
          this.activeSet.delete(id);
        } else if (a.state === 'idle' && a.hitFlash === 0) {
          this.activeSet.delete(id);
          this.markArrowChunkDirty(id);
        } else {
          keepRunning = true;
        }
      }
    }

    // 5. Rebuild static batch ONLY if membership changed
    if (this.staticDirty) {
      this.rebuildStaticBatch();
    }

    // 6. Redraw dynamic layer (only 0–3 arrows!)
    this.drawDynamicArrows();

    // 7. Impact rings
    if (this.rings.length > 0) {
      this.updateAndDrawRings(dt);
      if (this.rings.length > 0) keepRunning = true;
    } else if (this.fxGraphics.visible) {
      this.fxGraphics.clear();
      this.fxGraphics.visible = false;
    }

    this.needsRender = false;
    this.app.render();

    if (keepRunning || this.needsRender) {
      this.rafId = requestAnimationFrame(this.frameLoop);
    }
  };

  updateAndDrawRings(dt) {
    const g = this.fxGraphics;
    g.visible = true;
    g.clear();

    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life += dt;
      if (r.life >= r.maxLife) {
        this.rings.splice(i, 1);
        continue;
      }
      const u = r.life / r.maxLife;
      const radius = 5 + easeOutCubic(u) * 20;
      g.circle(r.x, r.y, radius);
      g.stroke({
        width: 2.2 * (1 - u * 0.6),
        color: COLOR_DANGER,
        alpha: 0.75 * (1 - u),
      });
    }
  }

  emitSnapshot() {
    if (this.callbacks.onSnapshot) {
      this.callbacks.onSnapshot({
        remainingArrows: this.remainingArrows,
        totalArrows: this.level ? this.level.arrows.length : 0,
        moves: this.moves,
        mistakes: this.mistakes,
        isTransformed: this.isUserTransformed,
        canHint: this.remainingArrows > 0,
      });
    }
  }

  // --- Pointer, Pan & Pinch-Zoom Input ---

  onPointerDown = (e) => {
    if (!this.ready || !this.level) return;
    this.app.canvas.setPointerCapture(e.pointerId);
    this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (this.activePointers.size === 1) {
      this.dragStart = {
        x: e.clientX,
        y: e.clientY,
        camX: this.camX,
        camY: this.camY,
      };
      this.isDragging = false;
    } else if (this.activePointers.size === 2) {
      this.isDragging = true;
      this.dragStart = null;
      const pts = Array.from(this.activePointers.values());
      this.pinchStartDist = Math.hypot(
        pts[1].x - pts[0].x,
        pts[1].y - pts[0].y
      );
      this.pinchStartScale = this.camScale;
      const rect = this.app.canvas.getBoundingClientRect();
      const midX = (pts[0].x + pts[1].x) / 2 - rect.left;
      const midY = (pts[0].y + pts[1].y) / 2 - rect.top;
      this.pinchMidBoard = {
        x: (midX - this.camX) / this.camScale,
        y: (midY - this.camY) / this.camScale,
      };
    }
  };

  onPointerMove = (e) => {
    if (!this.ready || !this.level) return;

    if (this.activePointers.has(e.pointerId)) {
      this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (this.activePointers.size === 2) {
        const pts = Array.from(this.activePointers.values());
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        if (this.pinchStartDist > 4) {
          const factor = dist / this.pinchStartDist;
          const nextScale = clamp(
            this.pinchStartScale * factor,
            this.baseCamScale * MIN_ZOOM,
            this.getMaxZoomScale()
          );
          const rect = this.app.canvas.getBoundingClientRect();
          const midX = (pts[0].x + pts[1].x) / 2 - rect.left;
          const midY = (pts[0].y + pts[1].y) / 2 - rect.top;

          const clamped = this.clampCamera(
            midX - this.pinchMidBoard.x * nextScale,
            midY - this.pinchMidBoard.y * nextScale,
            nextScale
          );
          this.camScale = nextScale;
          this.camX = clamped.x;
          this.camY = clamped.y;
          this.targetCamScale = this.camScale;
          this.targetCamX = this.camX;
          this.targetCamY = this.camY;
          this.cameraAnimating = false;
          this.applyCameraTransform();
          this.requestFrame();

          if (!this.isUserTransformed) {
            this.isUserTransformed = true;
            this.emitSnapshot();
          }
        }
        return;
      }

      if (this.activePointers.size === 1 && this.dragStart) {
        const dx = e.clientX - this.dragStart.x;
        const dy = e.clientY - this.dragStart.y;
        if (!this.isDragging && Math.hypot(dx, dy) >= DRAG_THRESHOLD_PX) {
          this.isDragging = true;
          this.setHoveredArrow(null);
        }
        if (this.isDragging) {
          const rawX = this.dragStart.camX + dx;
          const rawY = this.dragStart.camY + dy;
          const clamped = this.clampCamera(rawX, rawY, this.camScale);
          if (rawX !== clamped.x) this.dragStart.x += rawX - clamped.x;
          if (rawY !== clamped.y) this.dragStart.y += rawY - clamped.y;

          this.camX = clamped.x;
          this.camY = clamped.y;
          this.targetCamX = this.camX;
          this.targetCamY = this.camY;
          this.cameraAnimating = false;
          this.applyCameraTransform();
          this.requestFrame();

          if (
            !this.isUserTransformed &&
            Math.hypot(this.camX - this.baseCamX, this.camY - this.baseCamY) > 10
          ) {
            this.isUserTransformed = true;
            this.emitSnapshot();
          }
        }
        return;
      }
    }

    if (e.pointerType === 'mouse' && this.interactiveEnabled) {
      const gp = this.screenToGrid(e.clientX, e.clientY);
      const hit = this.hitTestArrow(gp.x, gp.y);
      this.setHoveredArrow(hit ? hit.data.id : null);
    }
  };

  onPointerUp = (e) => {
    if (!this.ready || !this.activePointers.has(e.pointerId)) return;
    if (this.app.canvas.hasPointerCapture(e.pointerId)) {
      this.app.canvas.releasePointerCapture(e.pointerId);
    }

    const wasSingleTap =
      this.activePointers.size === 1 && !this.isDragging && this.dragStart !== null;

    this.endPointer(e.pointerId);

    if (wasSingleTap && this.interactiveEnabled) {
      const gp = this.screenToGrid(e.clientX, e.clientY);
      const hit = this.hitTestArrow(gp.x, gp.y);
      if (hit) {
        this.activateArrow(hit);
      }
    }
  };

  onPointerCancel = (e) => {
    this.endPointer(e.pointerId);
  };

  endPointer(pointerId) {
    if (!this.activePointers.delete(pointerId)) return;
    if (this.activePointers.size === 0) {
      this.dragStart = null;
      this.isDragging = false;
    } else if (this.activePointers.size === 1) {
      const pointer = this.activePointers.values().next().value;
      this.dragStart = {
        x: pointer.x,
        y: pointer.y,
        camX: this.camX,
        camY: this.camY,
      };
      // Continuing a pinch is a drag, including when the remaining finger lifts.
      this.isDragging = true;
      this.pinchStartDist = 0;
    }
  }

  onPointerLeave = () => {
    this.setHoveredArrow(null);
  };

  onWheel = (e) => {
    if (!this.ready || !this.level) return;
    e.preventDefault();
    const zoomFactor = e.deltaY < 0 ? 1.12 : 0.89;
    const rect = this.app.canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const boardX = (sx - this.camX) / this.camScale;
    const boardY = (sy - this.camY) / this.camScale;

    const nextScale = clamp(
      this.camScale * zoomFactor,
      this.baseCamScale * MIN_ZOOM,
      this.getMaxZoomScale()
    );

    const clamped = this.clampCamera(
      sx - boardX * nextScale,
      sy - boardY * nextScale,
      nextScale
    );
    this.camScale = nextScale;
    this.camX = clamped.x;
    this.camY = clamped.y;
    this.targetCamScale = this.camScale;
    this.targetCamX = this.camX;
    this.targetCamY = this.camY;
    this.cameraAnimating = false;
    this.applyCameraTransform();
    this.requestFrame();

    const transformed =
      Math.abs(nextScale - this.baseCamScale) > 0.02 ||
      Math.hypot(this.camX - this.baseCamX, this.camY - this.baseCamY) > 8;
    if (transformed !== this.isUserTransformed) {
      this.isUserTransformed = transformed;
      this.emitSnapshot();
    }
  };

  bindInputEvents(canvas) {
    canvas.addEventListener('pointerdown', this.onPointerDown);
    canvas.addEventListener('pointermove', this.onPointerMove);
    canvas.addEventListener('pointerup', this.onPointerUp);
    canvas.addEventListener('pointercancel', this.onPointerCancel);
    canvas.addEventListener('pointerleave', this.onPointerLeave);
    canvas.addEventListener('wheel', this.onWheel, { passive: false });
  }

  unbindInputEvents(canvas) {
    canvas.removeEventListener('pointerdown', this.onPointerDown);
    canvas.removeEventListener('pointermove', this.onPointerMove);
    canvas.removeEventListener('pointerup', this.onPointerUp);
    canvas.removeEventListener('pointercancel', this.onPointerCancel);
    canvas.removeEventListener('pointerleave', this.onPointerLeave);
    canvas.removeEventListener('wheel', this.onWheel);
  }
}
