// File-backed audio player for Open Arrows (OGG BGM + pre-rendered WAV SFX)
import { publicAssetUrl } from './assets.js';

const BGM_URL = publicAssetUrl('audio/bgm-good-morning.ogg');
const DEFAULT_BGM_VOLUME = 0.25;
const DEFAULT_SFX_VOLUME = 0.75;
const MAX_SFX_LOAD_ATTEMPTS = 3;
const SFX_RETRY_DELAY_MS = 2000;
const SFX_LOAD_TIMEOUT_MS = 10000;

/** @param {number} v */
function toPerceptualGain(v) {
  const clamped = Math.max(0, Math.min(1, Number(v) || 0));
  return clamped * clamped;
}

const SFX_URLS = {
  escape: publicAssetUrl('audio/escape.wav'),
  collision: publicAssetUrl('audio/collision.wav'),
  hint: publicAssetUrl('audio/hint.wav'),
  win: publicAssetUrl('audio/win.wav'),
  lose: publicAssetUrl('audio/lose.wav'),
  uiTap: publicAssetUrl('audio/ui-tap.wav'),
};

const ESCAPE_PITCH_STEPS = [1.0, 1.06, 1.12, 1.19, 1.26, 1.33, 1.41, 1.5];

/**
 * @returns {(Window & typeof globalThis & {
 *   webkitAudioContext?: typeof AudioContext,
 *   __openArrowsBgmAudio?: HTMLAudioElement | null
 * }) | null}
 */
function getAudioWindow() {
  return typeof window === 'undefined' ? null : window;
}

export class GameAudioEngine {
  constructor({ now = () => Date.now() } = {}) {
    this.now = now;
    /** @type {AudioContext | null} */
    this.ctx = null;
    /** @type {GainNode | null} */
    this.sfxGain = null;
    /** @type {Map<string, AudioBuffer>} */
    this.buffers = new Map();
    /** @type {Promise<void[]> | null} */
    this.loadingPromise = null;
    /** @type {Map<string, number>} */
    this.sfxLoadAttempts = new Map();
    this.sfxRetryAt = 0;
    /** @type {AbortController | null} */
    this.sfxLoadController = null;
    this.disposed = false;

    /** @type {HTMLAudioElement | null} */
    this.bgmAudio = null;
    this.bgmEnabled = true;
    this.sfxEnabled = true;
    this.bgmVolume = DEFAULT_BGM_VOLUME;
    this.sfxVolume = DEFAULT_SFX_VOLUME;
    this.unlocked = false;
    this.hidden = false;

    this.lastEscapeAt = 0;
    this.escapeCombo = 0;
  }

  ensureBgmElement() {
    const audioWindow = getAudioWindow();
    if (this.disposed || !audioWindow) return null;
    if (this.bgmAudio) return this.bgmAudio;

    // Clean up any orphaned BGM element from an earlier HMR evaluation
    if (audioWindow.__openArrowsBgmAudio) {
      try {
        audioWindow.__openArrowsBgmAudio.pause();
        audioWindow.__openArrowsBgmAudio.src = '';
      } catch {
        // Ignore cleanup errors
      }
    }

    const audio = new audioWindow.Audio(BGM_URL);
    audio.loop = true;
    audio.preload = 'auto';
    audio.volume = toPerceptualGain(this.bgmVolume);
    audioWindow.__openArrowsBgmAudio = audio;
    this.bgmAudio = audio;
    return audio;
  }

  ensureSfxContext() {
    const audioWindow = getAudioWindow();
    if (this.disposed || !audioWindow) return null;
    if (this.ctx) return this.ctx;

    const AudioCtx = audioWindow.AudioContext || audioWindow.webkitAudioContext;
    if (!AudioCtx) return null;

    const ctx = new AudioCtx();
    const sfxGain = ctx.createGain();
    sfxGain.gain.value = this.sfxEnabled ? toPerceptualGain(this.sfxVolume) : 0;
    sfxGain.connect(ctx.destination);

    this.ctx = ctx;
    this.sfxGain = sfxGain;
    return ctx;
  }

  preloadSfx() {
    if (this.disposed || typeof window === 'undefined') return null;
    if (this.loadingPromise) return this.loadingPromise;
    if (this.now() < this.sfxRetryAt) return null;

    // Successful buffers are cached. Only retry failures, with a cooldown and
    // a finite request budget so repeated taps cannot flood the asset host.
    const pending = Object.entries(SFX_URLS).filter(
      ([key]) => !this.buffers.has(key) &&
        (this.sfxLoadAttempts.get(key) ?? 0) < MAX_SFX_LOAD_ATTEMPTS
    );
    if (pending.length === 0) return null;

    const ctx = this.ensureSfxContext();
    if (!ctx) return null;
    const controller = new AbortController();
    this.sfxLoadController = controller;
    const timeout = setTimeout(() => controller.abort(), SFX_LOAD_TIMEOUT_MS);

    this.loadingPromise = Promise.all(
      pending.map(async ([key, url]) => {
        const attempts = (this.sfxLoadAttempts.get(key) ?? 0) + 1;
        this.sfxLoadAttempts.set(key, attempts);
        try {
          const res = await fetch(url, { signal: controller.signal });
          if (!res.ok) throw new Error(`Audio request failed: ${res.status}`);
          const arr = await res.arrayBuffer();
          const decoded = await ctx.decodeAudioData(arr);
          if (!this.disposed && this.ctx === ctx) this.buffers.set(key, decoded);
        } catch {
          this.sfxRetryAt = Math.max(
            this.sfxRetryAt,
            this.now() + SFX_RETRY_DELAY_MS * 2 ** (attempts - 1)
          );
        }
      })
    ).finally(() => {
      clearTimeout(timeout);
      if (this.sfxLoadController === controller) {
        this.loadingPromise = null;
        this.sfxLoadController = null;
      }
    });
    return this.loadingPromise;
  }

  syncBgmPlayback() {
    const audio = this.ensureBgmElement();
    if (!audio) return;

    const shouldPlay =
      this.bgmEnabled && this.bgmVolume > 0 && this.unlocked && !this.hidden;
    audio.muted = !this.bgmEnabled || this.bgmVolume <= 0;

    if (shouldPlay) {
      if (audio.paused) {
        void audio.play().catch(() => {
          // Ignore autoplay block until next user gesture
        });
      }
    } else if (!audio.paused) {
      audio.pause();
    }
  }

  unlock() {
    this.unlocked = true;
    const ctx = this.ensureSfxContext();
    if (ctx && ctx.state === 'suspended' && !this.hidden) {
      void ctx.resume();
    }
    this.preloadSfx();
    this.syncBgmPlayback();
  }

  /** @param {boolean} enabled */
  setBgmEnabled(enabled) {
    this.bgmEnabled = Boolean(enabled);
    this.syncBgmPlayback();
  }

  /** @param {number} volume */
  setBgmVolume(volume) {
    const clamped = Math.max(0, Math.min(1, Number(volume) || 0));
    this.bgmVolume = clamped;
    if (this.bgmAudio) {
      this.bgmAudio.volume = toPerceptualGain(clamped);
    }
    this.syncBgmPlayback();
  }

  /** @param {boolean} enabled */
  setSfxEnabled(enabled) {
    const wasEnabled = this.sfxEnabled;
    this.sfxEnabled = Boolean(enabled);
    if (this.sfxEnabled && !wasEnabled && !this.loadingPromise) {
      // Toggling sound back on explicitly starts a fresh retry budget.
      this.sfxLoadAttempts.clear();
      this.sfxRetryAt = 0;
      if (this.unlocked) this.preloadSfx();
    }
    if (this.sfxGain && this.ctx) {
      const now = this.ctx.currentTime;
      this.sfxGain.gain.cancelScheduledValues(now);
      this.sfxGain.gain.setTargetAtTime(
        this.sfxEnabled ? toPerceptualGain(this.sfxVolume) : 0,
        now,
        0.02
      );
    }
  }

  /** @param {number} volume */
  setSfxVolume(volume) {
    const clamped = Math.max(0, Math.min(1, Number(volume) || 0));
    this.sfxVolume = clamped;
    if (this.sfxGain && this.ctx && this.sfxEnabled) {
      const now = this.ctx.currentTime;
      this.sfxGain.gain.cancelScheduledValues(now);
      this.sfxGain.gain.setTargetAtTime(toPerceptualGain(clamped), now, 0.02);
    }
  }

  /** @param {boolean} hidden */
  setHidden(hidden) {
    this.hidden = Boolean(hidden);
    this.syncBgmPlayback();
    if (!this.ctx) return;
    if (this.hidden && this.ctx.state === 'running') {
      void this.ctx.suspend();
    } else if (!this.hidden && this.unlocked && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  /** @param {keyof typeof SFX_URLS} key */
  playBuffer(key, { playbackRate = 1.0, volume = 1.0 } = {}) {
    if (!this.sfxEnabled) return;
    this.unlock();

    const ctx = this.ctx;
    const buffer = this.buffers.get(key);
    if (!ctx || !this.sfxGain || !buffer || ctx.state !== 'running') {
      return;
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = playbackRate;

    if (volume !== 1.0) {
      const gain = ctx.createGain();
      gain.gain.value = volume;
      src.connect(gain);
      gain.connect(this.sfxGain);
      src.onended = () => {
        src.disconnect();
        gain.disconnect();
      };
    } else {
      src.connect(this.sfxGain);
      src.onended = () => {
        src.disconnect();
      };
    }

    src.start();
  }

  playEscape() {
    const nowMs = performance.now();
    if (nowMs - this.lastEscapeAt < 1100) {
      this.escapeCombo = Math.min(
        ESCAPE_PITCH_STEPS.length - 1,
        this.escapeCombo + 1
      );
    } else {
      this.escapeCombo = 0;
    }
    this.lastEscapeAt = nowMs;

    this.playBuffer('escape', {
      playbackRate: ESCAPE_PITCH_STEPS[this.escapeCombo],
      volume: 0.9,
    });
  }

  playCollision() {
    this.escapeCombo = 0;
    this.playBuffer('collision', { volume: 0.95 });
  }

  playHint() {
    this.playBuffer('hint', { volume: 0.85 });
  }

  playWin() {
    this.playBuffer('win', { volume: 0.9 });
  }

  playLose() {
    this.playBuffer('lose', { volume: 0.85 });
  }

  playUiTap() {
    this.playBuffer('uiTap', { volume: 0.7 });
  }

  dispose() {
    this.disposed = true;
    this.sfxLoadController?.abort();
    this.sfxLoadController = null;
    this.loadingPromise = null;
    if (this.bgmAudio) {
      try {
        this.bgmAudio.pause();
        this.bgmAudio.src = '';
      } catch {
        // Ignore disposal errors
      }
      const audioWindow = getAudioWindow();
      if (audioWindow?.__openArrowsBgmAudio === this.bgmAudio) {
        audioWindow.__openArrowsBgmAudio = null;
      }
      this.bgmAudio = null;
    }
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
    this.sfxGain = null;
    this.buffers.clear();
  }
}

export const gameAudio = new GameAudioEngine();

if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    gameAudio.dispose();
  });
}
