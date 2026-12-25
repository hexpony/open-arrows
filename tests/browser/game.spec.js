import { test, expect } from '@playwright/test';
import { generateLevel } from '../../src/game/levelGenerator.js';

const RUN_KEY = 'open-arrows:run:v1';
const workerURL = '**/assets/level.worker-*.js';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem('open-arrows:v1.2')) {
      localStorage.setItem('open-arrows:v1.2', JSON.stringify({
        customMode: true, customCols: 2, customRows: 6, difficulty: 3,
        maxHearts: 3, bgmEnabled: false, sfxEnabled: false,
        hapticsEnabled: false, reducedMotion: true,
      }));
    }
  });
});

async function readRun(page) {
  return page.evaluate(key => JSON.parse(localStorage.getItem(key) || 'null'), RUN_KEY);
}

async function start(page) {
  await page.goto('./');
  await page.getByRole('button', { name: 'PLAY', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Creating puzzle…' })).toBeHidden();
  await expect.poll(() => readRun(page)).not.toBeNull();
}

// Drive a legal tap on the actual rendered canvas using the known generated board.
async function tapFreeArrow(page, level) {
  const occupied = new Map();
  level.arrows.forEach(a => a.cells.forEach(c => occupied.set(`${c.x},${c.y}`, a.id)));
  const vectors = { UP: [0, -1], DOWN: [0, 1], LEFT: [-1, 0], RIGHT: [1, 0] };
  const arrow = level.arrows.find(a => {
    const head = a.cells.at(-1);
    const [dx, dy] = vectors[a.direction];
    for (let x = head.x + dx, y = head.y + dy; x >= 0 && y >= 0 && x < level.cols && y < level.rows; x += dx, y += dy) {
      const id = occupied.get(`${x},${y}`);
      if (id !== undefined && id !== a.id) return false;
    }
    return true;
  });
  const canvas = page.locator('canvas');
  const { width, height } = await canvas.boundingBox();
  const mobile = width < 640;
  const padX = mobile ? 14 : 32;
  const padTop = mobile ? 64 : 68;
  const padBottom = mobile ? 76 : 80;
  const availableHeight = Math.max(120, height - padTop - padBottom);
  const scale = Math.min(
    Math.max(120, width - padX * 2) / (Math.max(1, level.cols - 0.1) * 30),
    availableHeight / (Math.max(1, level.rows - 0.1) * 30),
    3.6,
  );
  const head = arrow.cells.at(-1);
  await canvas.click({ position: {
    x: width / 2 + (head.x - (level.cols - 1) / 2) * 30 * scale,
    y: padTop + availableHeight / 2 + (head.y - (level.rows - 1) / 2) * 30 * scale,
  }});
  return arrow.id;
}

test('custom play saves real moves and Continue restores them after reload', async ({ page }) => {
  const errors = [];
  const failed = [];
  const external = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('response', response => { if (response.status() >= 400) failed.push(response.url()); });
  page.on('request', request => { if (/^https?:/.test(request.url()) && !request.url().startsWith('http://127.0.0.1:4173/')) external.push(request.url()); });
  await start(page);
  const first = await readRun(page);
  expect(first.config.customDims).toEqual({ cols: 2, rows: 6 });
  const level = generateLevel(1, first.seed, first.config.difficultyLevel, first.config.customDims);
  const removedId = await tapFreeArrow(page, level);
  await expect.poll(async () => (await readRun(page))?.progress.removedArrowIds).toEqual([removedId]);
  const progress = (await readRun(page)).progress;
  await page.reload();
  await page.getByRole('button', { name: 'CONTINUE', exact: true }).click();
  await expect(page.getByText(`${level.arrows.length - 1} left`, { exact: true })).toBeVisible();
  await expect.poll(async () => (await readRun(page))?.progress).toEqual(progress);
  expect(errors).toEqual([]);
  expect(failed).toEqual([]);
  expect(external).toEqual([]);
});

test('canceling generation preserves the previous save and permits a later replacement', async ({ page }) => {
  await start(page);
  await page.getByRole('button', { name: 'Home', exact: true }).click();
  const previous = await readRun(page);
  await page.getByRole('spinbutton', { name: 'Width (1 to 999)' }).fill('3');
  await page.getByRole('spinbutton', { name: 'Height (1 to 999)' }).fill('4');
  await page.route(workerURL, route => route.fulfill({ contentType: 'application/javascript', body: 'self.onmessage = () => {};' }));
  await page.getByRole('button', { name: 'NEW PUZZLE', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Creating puzzle…' })).toBeVisible();
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Creating puzzle…' })).toBeHidden();
  expect(await readRun(page)).toEqual(previous);
  await page.unroute(workerURL);
  await page.getByRole('button', { name: 'NEW PUZZLE', exact: true }).click();
  await expect.poll(async () => (await readRun(page))?.config.customDims).toEqual({ cols: 3, rows: 4 });
});

test('worker failure does not mark a selection as loaded and retry uses the selected dimensions', async ({ page }) => {
  await page.goto('./');
  await page.route(workerURL, route => route.abort());
  await page.getByRole('button', { name: 'PLAY', exact: true }).click();
  await expect(page.getByRole('alertdialog', { name: 'Could not load puzzle' })).toBeVisible();
  expect(await readRun(page)).toBeNull();
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await page.unroute(workerURL);
  await page.getByRole('button', { name: 'PLAY', exact: true }).click();
  await expect.poll(async () => (await readRun(page))?.config.customDims).toEqual({ cols: 2, rows: 6 });
});

test('clearing a tiny board removes its save and still reaches victory after an immediate N key', async ({ page }) => {
  await page.addInitScript(() => {
    const prefs = JSON.parse(localStorage.getItem('open-arrows:v1.2') || '{}');
    localStorage.setItem('open-arrows:v1.2', JSON.stringify({ ...prefs, reducedMotion: false }));
  });
  await page.goto('./');
  await page.getByRole('spinbutton', { name: 'Width (1 to 999)' }).fill('1');
  await page.getByRole('spinbutton', { name: 'Height (1 to 999)' }).fill('1');
  await page.getByRole('button', { name: 'PLAY', exact: true }).click();
  await expect(page.getByText('1 left', { exact: true })).toBeVisible();
  await expect.poll(() => readRun(page)).not.toBeNull();
  const run = await readRun(page);
  const level = generateLevel(1, run.seed, run.config.difficultyLevel, run.config.customDims);
  // Dispatch after the engine handles pointerup but before its delayed victory.
  await page.locator('canvas').evaluate(canvas => {
    canvas.addEventListener('pointerup', () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'n', bubbles: true }));
    }, { once: true });
  });
  await tapFreeArrow(page, level);
  await expect(page.getByRole('heading', { name: 'Custom Cleared!' })).toBeVisible();
  expect(await readRun(page)).toBeNull();
  await expect(page.getByRole('dialog', { name: 'Creating puzzle…' })).toBeHidden();
});
