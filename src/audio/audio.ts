import { APP, AUDIO } from '../config';

/**
 * All sound is synthesized in the browser (no files to download), plus an
 * optional playlist of music files from public/music listed in AUDIO.tracks.
 */

export interface SoundSettings {
  music: number;
  sfx: number;
}

function loadSettings(): SoundSettings {
  try {
    const v = JSON.parse(localStorage.getItem(APP.storageKeys.settings) ?? 'null');
    if (v && typeof v.music === 'number') return v;
  } catch {
    /* ignore */
  }
  return { music: AUDIO.defaultMusicVolume, sfx: AUDIO.defaultSfxVolume };
}

let ctx: AudioContext | null = null;
let sfxBus: GainNode;
let musicBus: GainNode;
let noiseBuf: AudioBuffer;
let settings = loadSettings();
const listeners = new Set<() => void>();

export const soundSettings = {
  get: () => settings,
  subscribe: (cb: () => void) => {
    listeners.add(cb);
    return () => listeners.delete(cb);
  },
  set(patch: Partial<SoundSettings>) {
    settings = { ...settings, ...patch };
    localStorage.setItem(APP.storageKeys.settings, JSON.stringify(settings));
    if (ctx) {
      sfxBus.gain.setTargetAtTime(settings.sfx, ctx.currentTime, 0.05);
      musicBus.gain.setTargetAtTime(settings.music * 0.6, ctx.currentTime, 0.2);
    }
    if (settings.music > 0) music.start();
    else music.stop();
    listeners.forEach((l) => l());
  },
};

/** Browsers only allow audio after a tap; call this from the first gesture. */
export function unlockAudio() {
  if (!ctx) {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    const comp = ctx.createDynamicsCompressor();
    comp.connect(ctx.destination);
    sfxBus = ctx.createGain();
    sfxBus.gain.value = settings.sfx;
    sfxBus.connect(comp);
    musicBus = ctx.createGain();
    musicBus.gain.value = settings.music * 0.6;
    musicBus.connect(comp);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ctx.state === 'suspended') void ctx.resume();
  if (settings.music > 0) music.start();
}

// ---------------------------------------------------------------------------
// Little synth helpers
// ---------------------------------------------------------------------------

const mtof = (m: number) => 440 * 2 ** ((m - 69) / 12);

function tone(freq: number, at: number, dur: number, opts: { type?: OscillatorType; vol?: number; attack?: number; glide?: number; bus?: GainNode; detune?: number } = {}) {
  if (!ctx) return;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = opts.type ?? 'sine';
  o.frequency.setValueAtTime(freq, at);
  if (opts.glide) o.frequency.exponentialRampToValueAtTime(opts.glide, at + dur);
  if (opts.detune) o.detune.value = opts.detune;
  const vol = opts.vol ?? 0.3;
  const atk = opts.attack ?? 0.005;
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(vol, at + atk);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  o.connect(g).connect(opts.bus ?? sfxBus);
  o.start(at);
  o.stop(at + dur + 0.05);
}

function noise(at: number, dur: number, opts: { vol?: number; freq?: number; q?: number; type?: BiquadFilterType; bus?: GainNode; sweepTo?: number } = {}) {
  if (!ctx) return;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  const f = ctx.createBiquadFilter();
  f.type = opts.type ?? 'bandpass';
  f.frequency.setValueAtTime(opts.freq ?? 2000, at);
  if (opts.sweepTo) f.frequency.exponentialRampToValueAtTime(opts.sweepTo, at + dur);
  f.Q.value = opts.q ?? 1;
  const g = ctx.createGain();
  g.gain.setValueAtTime(opts.vol ?? 0.2, at);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  src.connect(f).connect(g).connect(opts.bus ?? sfxBus);
  src.start(at, Math.random());
  src.stop(at + dur + 0.05);
}

// ---------------------------------------------------------------------------
// Sound effects
// ---------------------------------------------------------------------------

export type Sfx =
  | 'tap' | 'dice' | 'land' | 'step' | 'coin' | 'pay' | 'ouch' | 'buy' | 'card' | 'splash' | 'meow'
  | 'turn' | 'build' | 'castle' | 'jackpot' | 'doubles' | 'win' | 'pop' | 'error' | 'whoosh' | 'impact' | 'tick' | 'clink';

/** A cheerful scale the walking steps climb, so a long move rises in pitch. */
const STEP_SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];

/** n: for 'step', how many spaces into the move this one is. */
export function play(name: Sfx, n = 0) {
  if (!ctx || settings.sfx <= 0) return;
  const t = ctx.currentTime + 0.01;
  switch (name) {
    case 'tap':
      tone(880, t, 0.06, { vol: 0.12, type: 'triangle' });
      break;
    case 'dice':
      for (let i = 0; i < 7; i++) noise(t + i * 0.06 + Math.random() * 0.03, 0.05, { freq: 2500 + Math.random() * 2000, q: 4, vol: 0.35 });
      break;
    case 'land':
      // A soft wooden thunk as a die hits the table.
      tone(180, t, 0.12, { vol: 0.28, glide: 90 });
      noise(t, 0.05, { freq: 1400, q: 2, vol: 0.18 });
      break;
    case 'step': {
      const f = mtof(72 + STEP_SCALE[Math.min(Math.max(n - 1, 0), STEP_SCALE.length - 1)]);
      tone(f, t, 0.09, { vol: 0.09, type: 'triangle' });
      tone(f * 2, t, 0.05, { vol: 0.03 });
      break;
    }
    case 'coin':
      tone(1318, t, 0.12, { vol: 0.15 });
      tone(1760, t + 0.07, 0.3, { vol: 0.15 });
      break;
    case 'pay':
      tone(660, t, 0.15, { vol: 0.15, type: 'triangle' });
      tone(440, t + 0.1, 0.25, { vol: 0.15, type: 'triangle' });
      break;
    case 'buy':
      [523, 659, 784, 1047].forEach((f, i) => tone(f, t + i * 0.07, 0.25, { vol: 0.13, type: 'triangle' }));
      break;
    case 'card':
      noise(t, 0.25, { freq: 800, sweepTo: 4000, q: 0.7, vol: 0.18 });
      break;
    case 'splash':
      noise(t, 0.6, { freq: 1200, sweepTo: 300, q: 0.6, vol: 0.4, type: 'lowpass' });
      for (let i = 0; i < 5; i++) tone(900 + Math.random() * 900, t + 0.05 + i * 0.05, 0.08, { vol: 0.05, glide: 1800 });
      break;
    case 'meow': {
      // Two formant-ish voices with a rising-then-falling pitch.
      if (!ctx) return;
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      const base = 520 + Math.random() * 120;
      o.frequency.setValueAtTime(base * 0.8, t);
      o.frequency.linearRampToValueAtTime(base * 1.25, t + 0.18);
      o.frequency.linearRampToValueAtTime(base * 0.7, t + 0.5);
      const f1 = ctx.createBiquadFilter();
      f1.type = 'bandpass';
      f1.Q.value = 6;
      f1.frequency.setValueAtTime(700, t);
      f1.frequency.linearRampToValueAtTime(1400, t + 0.2);
      f1.frequency.linearRampToValueAtTime(900, t + 0.5);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.5, t + 0.06);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
      o.connect(f1).connect(g).connect(sfxBus);
      o.start(t);
      o.stop(t + 0.6);
      break;
    }
    case 'turn':
      tone(1047, t, 0.4, { vol: 0.12 });
      tone(1568, t + 0.12, 0.6, { vol: 0.1 });
      break;
    case 'build':
      tone(392, t, 0.08, { vol: 0.15, type: 'square' });
      tone(523, t + 0.09, 0.2, { vol: 0.12, type: 'triangle' });
      break;
    case 'tick': {
      // A tiny click that climbs as cash counts.
      const f = mtof(79 + STEP_SCALE[Math.min(n, STEP_SCALE.length - 1)]);
      tone(f, t, 0.045, { vol: 0.06, type: 'square' });
      break;
    }
    case 'clink': {
      const f = mtof(84 + STEP_SCALE[Math.min(n, STEP_SCALE.length - 1)]);
      tone(f, t, 0.09, { vol: 0.07 });
      tone(f * 1.5, t + 0.01, 0.06, { vol: 0.03 });
      break;
    }
    case 'whoosh':
      noise(t, 0.4, { freq: 300, sweepTo: 5000, q: 1.2, vol: 0.3 });
      break;
    case 'impact':
      // A deep boom with a sharp crack on top.
      tone(120, t, 0.6, { vol: 0.55, glide: 38 });
      tone(60, t, 0.7, { vol: 0.4, type: 'triangle', glide: 30 });
      noise(t, 0.09, { freq: 3500, q: 0.6, vol: 0.5, type: 'highpass' });
      noise(t, 0.5, { freq: 900, sweepTo: 120, q: 0.7, vol: 0.35, type: 'lowpass' });
      break;
    case 'castle':
      // A little royal fanfare.
      [[523, 0], [523, 0.1], [659, 0.2], [784, 0.34]].forEach(([f, d]) => tone(f, t + d, 0.18, { vol: 0.13, type: 'square' }));
      [1047, 1319, 1568].forEach((f) => tone(f, t + 0.48, 0.7, { vol: 0.08, type: 'triangle' }));
      noise(t + 0.48, 0.5, { freq: 6000, q: 0.5, vol: 0.06, type: 'highpass' });
      break;
    case 'jackpot':
      // A shower of coins on top of a rising run.
      [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => tone(f, t + i * 0.06, 0.22, { vol: 0.12, type: 'triangle' }));
      for (let i = 0; i < 10; i++) tone(1800 + Math.random() * 1600, t + 0.3 + i * 0.045 + Math.random() * 0.02, 0.12, { vol: 0.06 });
      tone(2093, t + 0.4, 0.8, { vol: 0.07 });
      break;
    case 'doubles':
      tone(1319, t, 0.12, { vol: 0.12, type: 'triangle' });
      tone(1319, t + 0.12, 0.3, { vol: 0.12, type: 'triangle' });
      tone(1976, t + 0.12, 0.35, { vol: 0.06 });
      break;
    case 'ouch':
      // A sad trombone slide.
      tone(392, t, 0.28, { vol: 0.14, type: 'sawtooth', glide: 370 });
      tone(370, t + 0.28, 0.28, { vol: 0.13, type: 'sawtooth', glide: 349 });
      tone(349, t + 0.56, 0.6, { vol: 0.12, type: 'sawtooth', glide: 262 });
      break;
    case 'win':
      [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone(f, t + i * 0.12, 0.35, { vol: 0.14, type: 'triangle' }));
      break;
    case 'pop':
      tone(600, t, 0.1, { vol: 0.15, glide: 1200 });
      break;
    case 'error':
      tone(220, t, 0.18, { vol: 0.12, type: 'triangle' });
      break;
  }
}

// ---------------------------------------------------------------------------
// Music: playlist files if configured, otherwise a gentle generative lo-fi loop
// ---------------------------------------------------------------------------

class Music {
  private running = false;
  private timer: ReturnType<typeof setInterval> | null = null;
  private nextBar = 0;
  private bar = 0;
  private audioEl: HTMLAudioElement | null = null;
  private track = 0;
  private bus: GainNode | null = null;
  private filter: BiquadFilterNode | null = null;
  private failures = 0;
  private useFiles = AUDIO.tracks.length > 0;

  start() {
    if (this.running || !ctx) return;
    this.running = true;
    if (this.useFiles) return this.startFiles();
    if (!this.bus) {
      this.filter = ctx.createBiquadFilter();
      this.filter.type = 'lowpass';
      this.filter.frequency.value = AUDIO.lofi.filterHz;
      this.bus = ctx.createGain();
      this.bus.gain.value = 0.0001;
      this.bus.connect(this.filter).connect(musicBus);
    }
    this.bus.gain.setTargetAtTime(1, ctx.currentTime, 1.5);
    this.nextBar = ctx.currentTime + 0.2;
    this.timer = setInterval(() => this.schedule(), 200);
    this.schedule();
  }

  stop() {
    if (!this.running) return;
    this.running = false;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    if (this.bus && ctx) this.bus.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.3);
    this.audioEl?.pause();
  }

  private startFiles() {
    if (!ctx) return;
    if (!this.audioEl) {
      this.audioEl = new Audio();
      this.audioEl.crossOrigin = 'anonymous';
      ctx.createMediaElementSource(this.audioEl).connect(musicBus);
      const next = () => {
        this.track = (this.track + 1) % AUDIO.tracks.length;
        this.playTrack();
      };
      this.audioEl.addEventListener('ended', next);
      // A missing or blocked file skips ahead; after a full lap of failures, fall back to generated music.
      this.audioEl.addEventListener('error', () => {
        if (++this.failures >= AUDIO.tracks.length) {
          this.running = false;
          this.useFiles = false;
          this.start();
        } else next();
      });
      this.audioEl.addEventListener('playing', () => (this.failures = 0));
      if (AUDIO.shuffleStart) this.track = Math.floor(Math.random() * AUDIO.tracks.length);
    }
    this.playTrack();
  }

  private playTrack() {
    if (!this.audioEl) return;
    this.audioEl.src = `${import.meta.env.BASE_URL}music/${AUDIO.tracks[this.track].file}`;
    void this.audioEl.play().catch(() => {});
  }

  currentTitle(): string | null {
    return this.useFiles ? `${AUDIO.tracks[this.track].title} — ${AUDIO.tracks[this.track].artist}` : null;
  }

  private schedule() {
    if (!ctx || !this.bus) return;
    const beat = 60 / AUDIO.lofi.bpm;
    const barLen = beat * 4;
    while (this.nextBar < ctx.currentTime + 1.5) {
      this.playBar(this.nextBar, beat);
      this.nextBar += barLen;
      this.bar++;
    }
  }

  private playBar(t: number, beat: number) {
    const bus = this.bus!;
    const chords = AUDIO.lofi.chords;
    const chord = chords[this.bar % chords.length];
    const swing = beat * 0.08;

    // Soft electric-piano chord, slightly strummed.
    chord.forEach((n, i) => {
      tone(mtof(n), t + i * 0.025, beat * 3.6, { vol: 0.05, attack: 0.03, bus });
      tone(mtof(n) * 2, t + i * 0.025, beat * 1.2, { vol: 0.012, type: 'triangle', attack: 0.02, bus, detune: 6 });
    });
    // Second hit on the "and" of 3 every other bar.
    if (this.bar % 2 === 1) chord.forEach((n) => tone(mtof(n), t + beat * 2.5 + swing, beat * 1.4, { vol: 0.03, attack: 0.03, bus }));

    // Bass.
    tone(mtof(chord[0] - 24), t, beat * 1.8, { vol: 0.16, attack: 0.02, bus });
    tone(mtof(chord[0] - 24), t + beat * 2.5 + swing, beat * 1.2, { vol: 0.11, attack: 0.02, bus });

    // Drums: dusty kick, rim, and swung hats.
    for (const k of [0, 2.5]) tone(110, t + k * beat, 0.25, { vol: 0.25, glide: 40, bus });
    for (const k of [1, 3]) noise(t + k * beat, 0.12, { freq: 1800, q: 0.8, vol: 0.06, bus });
    for (let h = 0; h < 8; h++) {
      const at = t + h * (beat / 2) + (h % 2 ? swing : 0);
      noise(at, 0.04, { freq: 7000, q: 1, type: 'highpass', vol: h % 2 ? 0.012 : 0.02, bus });
    }

    // A few melody notes, gently random.
    const scale = AUDIO.lofi.melodyScale;
    if (this.bar % 4 !== 3) {
      for (let k = 0; k < 4; k++) {
        if (Math.random() < 0.45) {
          const n = scale[Math.floor(Math.random() * scale.length)];
          tone(mtof(n + 12), t + k * beat + (Math.random() < 0.5 ? beat / 2 + swing : 0), beat * 1.1, { vol: 0.03, attack: 0.01, type: 'sine', bus });
        }
      }
    }

    // Vinyl crackle.
    for (let i = 0; i < 10; i++) noise(t + Math.random() * beat * 4, 0.01, { freq: 3000, q: 0.5, vol: AUDIO.lofi.crackle, bus });
  }
}

export const music = new Music();
