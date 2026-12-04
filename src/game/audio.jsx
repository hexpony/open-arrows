// File-backed audio player for Open Arrows (OGG BGM + pre-rendered WAV SFX)

const BGM_URL = '/audio/bgm-good-morning.ogg';
const DEFAULT_BGM_VOLUME = 0.25;
const DEFAULT_SFX_VOLUME = 0.75;

function toPerceptualGain(v) {
  const clamped = Math.max(0, Math.min(1, Number(v) || 0));
  return clamped * clamped;
}

const SFX_URLS = {
  escape: '/audio/escape.wav',
  collision: '/audio/collision.wav',
  hint: '/audio/hint.wav',
  win: '/audio/win.wav',
  lose: '/audio/lose.wav',
  uiTap: '/audio/ui-tap.wav',
};

const ESCAPE_PITCH_STEPS = [1.0, 1.06, 1.12, 1.19, 1.26, 1.33, 1.41, 1.5];

class GameAudioEngine {
  constructor() {
    this.ctx = null;
    this.sfxGain = null;
    this.buffers = new Map();
    this.loadingPromise = null;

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
    if (typeof window === 'undefined') return null;
    if (this.bgmAudio) return this.bgmAudio;

    // Clean up any orphaned BGM element from an earlier HMR evaluation
    if (window.__openArrowsBgmAudio) {
      try {
        window.__openArrowsBgmAudio.pause();
        window.__openArrowsBgmAudio.src = '';
      } catch {
        // Ignore cleanup errors
      }
    }

    const audio = new window.Audio(BGM_URL);
    audio.loop = true;
    audio.preload = 'auto';
    audio.volume = toPerceptualGain(this.bgmVolume);
    window.__openArrowsBgmAudio = audio;
    this.bgmAudio = audio;
    return audio;
  }

  ensureSfxContext() {
    if (typeof window === 'undefined') return null;
    if (this.ctx) return this.ctx;

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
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
    if (this.loadingPromise || typeof window === 'undefined') return;
    const ctx = this.ensureSfxContext();
    if (!ctx) return;

    this.loadingPromise = Promise.all(
      Object.entries(SFX_URLS).map(async ([key, url]) => {
        try {
          const res = await fetch(url);
          if (!res.ok) return;
          const arr = await res.arrayBuffer();
          const decoded = await ctx.decodeAudioData(arr);
          this.buffers.set(key, decoded);
        } catch {
          // Ignore individual fetch/decode failures
        }
      })
    );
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

  setBgmEnabled(enabled) {
    this.bgmEnabled = Boolean(enabled);
    this.syncBgmPlayback();
  }

  setBgmVolume(volume) {
    const clamped = Math.max(0, Math.min(1, Number(volume) || 0));
    this.bgmVolume = clamped;
    if (this.bgmAudio) {
      this.bgmAudio.volume = toPerceptualGain(clamped);
    }
    this.syncBgmPlayback();
  }

  setSfxEnabled(enabled) {
    this.sfxEnabled = Boolean(enabled);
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

  setSfxVolume(volume) {
    const clamped = Math.max(0, Math.min(1, Number(volume) || 0));
    this.sfxVolume = clamped;
    if (this.sfxGain && this.ctx && this.sfxEnabled) {
      const now = this.ctx.currentTime;
      this.sfxGain.gain.cancelScheduledValues(now);
      this.sfxGain.gain.setTargetAtTime(toPerceptualGain(clamped), now, 0.02);
    }
  }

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
    if (this.bgmAudio) {
      try {
        this.bgmAudio.pause();
        this.bgmAudio.src = '';
      } catch {
        // Ignore disposal errors
      }
      if (typeof window !== 'undefined' && window.__openArrowsBgmAudio === this.bgmAudio) {
        window.__openArrowsBgmAudio = null;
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
