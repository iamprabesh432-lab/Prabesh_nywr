import React, { useEffect, useRef, useState } from 'react';
import { Play, Pause, RotateCcw, Volume2, VolumeX, Snowflake, Wind } from 'lucide-react';

/**
 * ============================================================================
 * NEW YEAR 2027 DRONE LIGHT SHOW — CONFIGURATION
 * Adjust drone count, movement physics, audio levels, and cue timings below.
 * ============================================================================
 */
const SHOW_CONFIG = {
  droneCount: 420, // Active fleet size (300–500 recommended)
  backgroundStarCount: 165, // Twinkling sky stars behind the fleet
  snowflakeCount: 145, // Atmospheric snow particles when snow is enabled
  trailLength: 9, // Fading motion trail samples per drone
  droneRadius: 2.15, // Base glowing core radius in CSS pixels
  moveEasing: 0.068, // Smooth spring/lerp interpolation speed toward targets
  colorLerpSpeed: 0.075, // Smooth RGB transition speed
  hoverAmplitude: 2.2, // Gentle quadcopter hovering wobble amplitude (px)
  windMaxDrift: 22, // Max horizontal wind drift offset at 100% wind speed (px)
  windMaxTurbulence: 6.5, // Max per-drone turbulent buffeting amplitude (px)
  defaultMessage: 'HAPPY NEW YEAR',
  yearText: '2027',
  endScreenMessage: 'Wishing you joy, health and success in 2027,',
  endRecipientName: 'PRABESH',
  timings: {
    takeoffRise: 3.5, // Grid liftoff duration (s)
    takeoffSwarm: 3.5, // Swarm bloom duration (s)
    countdownDigit: 1.25, // Snappy countdown 5 -> 4 -> 3 -> 2 -> 1 (s)
    shapeHold: 4.2, // Each shape morph hold time (s)
    winePour: 5.2, // Wine bottle tilting & filling the glass (s)
    cheers: 4.8, // Two glasses clinking in a cheers toast (s)
    mainMessage: 6.0, // "HAPPY NEW YEAR" / custom message hold (s)
    yearMessage: 6.0, // "2027" hold (s)
    finaleBurst: 6.0, // Radial multi-color firework burst (s)
    finaleRegroup: 8.0, // Heart + greeting finale hold (s)
    landing: 7.5, // Slow descent back to launch grid (s)
    endHold: 3.0, // End screen settle window (s)
  },
} as const;

type ColorTheme = 'gold' | 'neon' | 'rainbow';

interface RGB {
  r: number;
  g: number;
  b: number;
}

interface TargetPoint {
  x: number;
  y: number;
  t: number; // Normalized spatial parameter (0..1) for theme gradients
  alpha?: number;
  scale?: number;
}

interface Drone {
  x: number;
  y: number;
  tx: number;
  ty: number;
  vx: number;
  vy: number;
  color: RGB;
  targetColor: RGB;
  alpha: number;
  targetAlpha: number;
  scale: number;
  targetScale: number;
  phaseX: number;
  phaseY: number;
  freqX: number;
  freqY: number;
  parkedX: number;
  parkedY: number;
  trail: Array<{ x: number; y: number }>;
  isParkedStar: boolean;
}

interface SkyStar {
  nx: number;
  ny: number;
  radius: number;
  baseAlpha: number;
  phase: number;
  speed: number;
  tint: RGB;
}

interface Building {
  nx: number;
  nw: number;
  nh: number;
  layer: 0 | 1;
  hasSpire: boolean;
  hasBeacon: boolean;
  windows: Array<{ rx: number; ry: number; lit: boolean; warm: boolean }>;
}

interface FireworkParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: RGB;
  alpha: number;
  decay: number;
  size: number;
  drag: number;
  gravity: number;
  trail: Array<{ x: number; y: number }>;
}

interface FireworkRocket {
  x: number;
  y: number;
  vx: number;
  vy: number;
  targetY: number;
  color: RGB;
  trail: Array<{ x: number; y: number }>;
}

interface GlobePoint {
  lat: number;
  lon: number;
  isLand: boolean;
}

interface SnowflakeParticle {
  x: number;
  y: number;
  radius: number;
  fallSpeed: number;
  swayPhase: number;
  swayFreq: number;
  swayAmp: number;
  alpha: number;
  depth: number;
}

type CueId =
  | 'takeoff-rise'
  | 'takeoff-swarm'
  | 'count-5'
  | 'count-4'
  | 'count-3'
  | 'count-2'
  | 'count-1'
  | 'shape-star'
  | 'shape-heart'
  | 'shape-moon'
  | 'shape-globe'
  | 'shape-champagne'
  | 'shape-wine-pour'
  | 'shape-cheers'
  | 'text-greeting'
  | 'text-year'
  | 'finale-burst'
  | 'finale-regroup'
  | 'landing'
  | 'end';

interface CueSegment {
  id: CueId;
  label: string;
  start: number;
  end: number;
}

// Build cumulative show timeline from SHOW_CONFIG.timings
function buildTimeline(): { cues: CueSegment[]; totalDuration: number } {
  const t = SHOW_CONFIG.timings;
  const defs: Array<{ id: CueId; label: string; duration: number }> = [
    { id: 'takeoff-rise', label: 'Takeoff', duration: t.takeoffRise },
    { id: 'takeoff-swarm', label: 'Swarm Ascent', duration: t.takeoffSwarm },
    { id: 'count-5', label: 'Countdown · 5', duration: t.countdownDigit },
    { id: 'count-4', label: 'Countdown · 4', duration: t.countdownDigit },
    { id: 'count-3', label: 'Countdown · 3', duration: t.countdownDigit },
    { id: 'count-2', label: 'Countdown · 2', duration: t.countdownDigit },
    { id: 'count-1', label: 'Countdown · 1', duration: t.countdownDigit },
    { id: 'shape-star', label: 'Constellation · Star', duration: t.shapeHold },
    { id: 'shape-heart', label: 'Constellation · Heart', duration: t.shapeHold },
    { id: 'shape-moon', label: 'Constellation · Crescent Moon', duration: t.shapeHold },
    { id: 'shape-globe', label: 'Celebration · Rotating Globe', duration: t.shapeHold },
    { id: 'shape-champagne', label: 'Celebration · Glass', duration: t.shapeHold },
    { id: 'shape-wine-pour', label: 'Celebration · Filling Wine', duration: t.winePour },
    { id: 'shape-cheers', label: 'Celebration · Cheers!', duration: t.cheers },
    { id: 'text-greeting', label: 'Main Greeting', duration: t.mainMessage },
    { id: 'text-year', label: '2027', duration: t.yearMessage },
    { id: 'finale-burst', label: 'Grand Finale', duration: t.finaleBurst },
    { id: 'finale-regroup', label: 'Finale Heart', duration: t.finaleRegroup },
    { id: 'landing', label: 'Fleet Landing', duration: t.landing },
    { id: 'end', label: 'Happy New Year 2027', duration: t.endHold },
  ];

  const cues: CueSegment[] = [];
  let cursor = 0;
  for (const def of defs) {
    cues.push({
      id: def.id,
      label: def.label,
      start: cursor,
      end: cursor + def.duration,
    });
    cursor += def.duration;
  }
  return { cues, totalDuration: cursor };
}

const TIMELINE = buildTimeline();

// Deterministic PRNG for consistent stars and skyline geometry
function createRng(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function hslToRgb(h: number, s: number, l: number): RGB {
  const hue = ((h % 360) + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = l - c / 2;
  let r = 0;
  let g = 0;
  let b = 0;
  if (hue < 60) {
    r = c;
    g = x;
  } else if (hue < 120) {
    r = x;
    g = c;
  } else if (hue < 180) {
    g = c;
    b = x;
  } else if (hue < 240) {
    g = x;
    b = c;
  } else if (hue < 300) {
    r = x;
    b = c;
  } else {
    r = c;
    b = x;
  }
  return {
    r: Math.round((r + m) * 255),
    g: Math.round((g + m) * 255),
    b: Math.round((b + m) * 255),
  };
}

function lerpColor(a: RGB, b: RGB, t: number): RGB {
  return {
    r: lerp(a.r, b.r, t),
    g: lerp(a.g, b.g, t),
    b: lerp(a.b, b.b, t),
  };
}

function getThemeColor(theme: ColorTheme, t: number, cueId: CueId): RGB {
  const norm = clamp(t, 0, 1);

  // Cue-specific iconic palettes modulated by user theme
  if (cueId === 'finale-burst') {
    if (theme === 'gold') {
      const palette: RGB[] = [
        { r: 255, g: 230, b: 145 },
        { r: 255, g: 185, b: 65 },
        { r: 255, g: 248, b: 225 },
        { r: 251, g: 146, b: 60 },
      ];
      const idx = Math.floor(norm * palette.length) % palette.length;
      return palette[idx];
    }
    return hslToRgb(norm * 360, 0.92, 0.64);
  }

  if (cueId === 'text-greeting' && theme === 'gold') {
    // Classic golden/white shimmer for main greeting
    return norm % 0.25 < 0.08
      ? { r: 255, g: 250, b: 232 }
      : lerpColor({ r: 255, g: 214, b: 102 }, { r: 255, g: 244, b: 196 }, Math.sin(norm * Math.PI));
  }

  if (theme === 'gold') {
    const c1 = { r: 255, g: 196, b: 78 };
    const c2 = { r: 255, g: 242, b: 198 };
    const c3 = { r: 245, g: 158, b: 55 };
    return norm < 0.5 ? lerpColor(c1, c2, norm * 2) : lerpColor(c2, c3, (norm - 0.5) * 2);
  }

  if (theme === 'neon') {
    const c1 = { r: 56, g: 239, b: 255 }; // Electric cyan
    const c2 = { r: 168, g: 85, b: 247 }; // Violet
    const c3 = { r: 244, g: 63, b: 142 }; // Magenta rose
    return norm < 0.5 ? lerpColor(c1, c2, norm * 2) : lerpColor(c2, c3, (norm - 0.5) * 2);
  }

  // Rainbow
  return hslToRgb(norm * 330 + 15, 0.9, 0.64);
}

function getFireworkColors(theme: ColorTheme): RGB[] {
  if (theme === 'gold') {
    return [
      { r: 255, g: 226, b: 130 },
      { r: 255, g: 179, b: 64 },
      { r: 255, g: 250, b: 225 },
      { r: 253, g: 138, b: 82 },
    ];
  }
  if (theme === 'neon') {
    return [
      { r: 34, g: 211, b: 238 },
      { r: 192, g: 132, b: 252 },
      { r: 251, g: 113, b: 133 },
      { r: 110, g: 231, b: 183 },
    ];
  }
  return [
    { r: 255, g: 99, b: 132 },
    { r: 255, g: 205, b: 86 },
    { r: 75, g: 192, b: 255 },
    { r: 168, g: 85, b: 247 },
    { r: 74, g: 222, b: 128 },
  ];
}

function formatTime(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

/**
 * ============================================================================
 * WEB AUDIO API SYNTHESIZER (NO EXTERNAL FILES)
 * Generates warm celestial ambient chords, countdown chimes, and soft fireworks.
 * ============================================================================
 */
class DroneShowAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private fxGain: GainNode | null = null;
  private delayNode: DelayNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private isMuted = false;
  private isPlaying = true;
  private padTimer: number | null = null;
  private chordIndex = 0;
  private activePadOscs: OscillatorNode[] = [];
  private windSource: AudioBufferSourceNode | null = null;
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private windLevel = 0;

  // Lush New Year major-9th / pentatonic progression (Hz)
  private readonly chords: number[][] = [
    [174.61, 220.0, 261.63, 329.63, 392.0], // Fmaj9
    [196.0, 246.94, 293.66, 329.63, 440.0], // G6/9
    [164.81, 196.0, 246.94, 293.66, 392.0], // Em7
    [220.0, 261.63, 329.63, 392.0, 493.88], // Am9
  ];

  public initIfNeeded(): boolean {
    if (this.ctx) {
      if (this.ctx.state === 'suspended' && this.isPlaying && !this.isMuted) {
        void this.ctx.resume();
      }
      return this.ctx.state === 'running';
    }

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return false;

    const ctx = new AudioCtx();
    this.ctx = ctx;

    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -16;
    compressor.knee.value = 18;
    compressor.ratio.value = 4;
    compressor.connect(ctx.destination);

    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = this.isMuted ? 0 : 0.72;
    this.masterGain.connect(compressor);

    // Subtle spatial echo bus
    this.delayNode = ctx.createDelay(1.0);
    this.delayNode.delayTime.value = 0.36;
    const delayFeedback = ctx.createGain();
    delayFeedback.gain.value = 0.28;
    const delayFilter = ctx.createBiquadFilter();
    delayFilter.type = 'lowpass';
    delayFilter.frequency.value = 1800;

    this.delayNode.connect(delayFilter);
    delayFilter.connect(delayFeedback);
    delayFeedback.connect(this.delayNode);
    delayFilter.connect(this.masterGain);

    this.musicGain = ctx.createGain();
    this.musicGain.gain.value = this.isPlaying ? 0.34 : 0;
    this.musicGain.connect(this.masterGain);
    this.musicGain.connect(this.delayNode);

    this.fxGain = ctx.createGain();
    this.fxGain.gain.value = 0.55;
    this.fxGain.connect(this.masterGain);
    this.fxGain.connect(this.delayNode);

    // Pre-generate 2s soft pink-ish noise buffer for firework bursts
    const bufferSize = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + white * 0.099046;
      b1 = 0.963 * b1 + white * 0.2965164;
      b2 = 0.57 * b2 + white * 1.0526913;
      data[i] = (b0 + b1 + b2 + white * 0.1848) * 0.16;
    }
    this.noiseBuffer = buffer;

    // Subtle wind ambiance bus (silent until wind weather toggle is enabled)
    const windSrc = ctx.createBufferSource();
    windSrc.buffer = buffer;
    windSrc.loop = true;

    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 340;
    windFilter.Q.value = 0.85;

    const windGain = ctx.createGain();
    windGain.gain.value = 0;

    windSrc.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(this.masterGain);
    windSrc.start();

    this.windSource = windSrc;
    this.windFilter = windFilter;
    this.windGain = windGain;
    this.updateWindAudio();

    this.startAmbientLoop();
    return ctx.state === 'running';
  }

  public unlock(): boolean {
    const running = this.initIfNeeded();
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return running || (this.ctx?.state === 'running');
  }

  public setMuted(muted: boolean): void {
    this.isMuted = muted;
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.72, now, 0.08);
    if (!muted && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  public setPlaying(playing: boolean): void {
    this.isPlaying = playing;
    if (!this.ctx || !this.musicGain) return;
    const now = this.ctx.currentTime;
    this.musicGain.gain.cancelScheduledValues(now);
    this.musicGain.gain.setTargetAtTime(playing ? 0.34 : 0.0001, now, 0.25);
    this.updateWindAudio();
    if (playing && !this.isMuted && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  public setWindLevel(level: number): void {
    this.windLevel = clamp(level, 0, 1);
    this.updateWindAudio();
  }

  private updateWindAudio(): void {
    if (!this.ctx || !this.windGain || !this.windFilter) return;
    const now = this.ctx.currentTime;
    const active = this.isPlaying && !this.isMuted ? this.windLevel : 0;
    this.windGain.gain.cancelScheduledValues(now);
    this.windGain.gain.setTargetAtTime(active * 0.075, now, 0.22);
    this.windFilter.frequency.setTargetAtTime(240 + active * 360, now, 0.25);
  }

  private startAmbientLoop(): void {
    if (this.padTimer !== null) {
      window.clearInterval(this.padTimer);
    }
    this.triggerPadChord();
    this.padTimer = window.setInterval(() => {
      if (this.isPlaying && !this.isMuted) {
        this.triggerPadChord();
      }
    }, 4800);
  }

  private triggerPadChord(): void {
    if (!this.ctx || !this.musicGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const chord = this.chords[this.chordIndex % this.chords.length];
    this.chordIndex += 1;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(420, now);
    filter.frequency.linearRampToValueAtTime(980, now + 2.4);
    filter.frequency.linearRampToValueAtTime(460, now + 5.2);

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.16, now + 1.5);
    env.gain.exponentialRampToValueAtTime(0.0008, now + 5.6);

    filter.connect(env);
    env.connect(this.musicGain);

    chord.forEach((freq, idx) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      osc.type = idx === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      osc.detune.setValueAtTime((idx % 2 === 0 ? 1 : -1) * 4.5, now);
      osc.connect(filter);
      osc.start(now);
      osc.stop(now + 5.7);
      this.activePadOscs.push(osc);
      osc.onended = () => {
        this.activePadOscs = this.activePadOscs.filter((o) => o !== osc);
      };
    });

    // Occasional gentle high bell sparkle note
    if (Math.random() < 0.85) {
      const bellFreq = chord[Math.floor(Math.random() * chord.length)] * 2;
      this.playChime(bellFreq, 0.06, 2.2, 0.7);
    }
  }

  public playChime(freq = 587.33, gainLevel = 0.11, duration = 1.6, delaySec = 0): void {
    if (!this.ctx || !this.fxGain || this.isMuted || this.ctx.state !== 'running') return;
    const start = this.ctx.currentTime + delaySec;

    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, start);

    const overtone = this.ctx.createOscillator();
    overtone.type = 'triangle';
    overtone.frequency.setValueAtTime(freq * 2, start);

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, start);
    env.gain.linearRampToValueAtTime(gainLevel, start + 0.025);
    env.gain.exponentialRampToValueAtTime(0.0005, start + duration);

    const overEnv = this.ctx.createGain();
    overEnv.gain.setValueAtTime(0.0001, start);
    overEnv.gain.linearRampToValueAtTime(gainLevel * 0.22, start + 0.02);
    overEnv.gain.exponentialRampToValueAtTime(0.0004, start + duration * 0.6);

    osc.connect(env);
    overtone.connect(overEnv);
    env.connect(this.fxGain);
    overEnv.connect(this.fxGain);

    osc.start(start);
    overtone.start(start);
    osc.stop(start + duration + 0.05);
    overtone.stop(start + duration * 0.65);
  }

  public playCrystalClink(): void {
    if (!this.ctx || !this.fxGain || this.isMuted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const partials = [
      { freq: 2180, gain: 0.11, dur: 1.15 },
      { freq: 3340, gain: 0.075, dur: 0.85 },
      { freq: 4580, gain: 0.045, dur: 0.55 },
    ];
    for (const p of partials) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(p.freq, now);

      const env = this.ctx.createGain();
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(p.gain, now + 0.006);
      env.gain.exponentialRampToValueAtTime(0.0004, now + p.dur);

      osc.connect(env);
      env.connect(this.fxGain);
      osc.start(now);
      osc.stop(now + p.dur + 0.04);
    }
  }

  public playFireworkLaunch(): void {
    if (!this.ctx || !this.fxGain || this.isMuted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(280 + Math.random() * 120, now);
    osc.frequency.exponentialRampToValueAtTime(880 + Math.random() * 240, now + 0.42);

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.03, now + 0.06);
    env.gain.exponentialRampToValueAtTime(0.0004, now + 0.45);

    osc.connect(env);
    env.connect(this.fxGain);
    osc.start(now);
    osc.stop(now + 0.46);
  }

  public playFireworkBurst(intensity = 1): void {
    if (!this.ctx || !this.fxGain || !this.noiseBuffer || this.isMuted || this.ctx.state !== 'running') {
      return;
    }
    const now = this.ctx.currentTime;

    // Warm distant low boom
    const boomSrc = this.ctx.createBufferSource();
    boomSrc.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(920, now);
    filter.frequency.exponentialRampToValueAtTime(95, now + 0.85);

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.001, now);
    env.gain.linearRampToValueAtTime(0.28 * intensity, now + 0.025);
    env.gain.exponentialRampToValueAtTime(0.0008, now + 1.15);

    boomSrc.connect(filter);
    filter.connect(env);
    env.connect(this.fxGain);
    boomSrc.start(now);
    boomSrc.stop(now + 1.2);

    // Gentle high crackle sparkle tail
    for (let i = 0; i < 3; i++) {
      const offset = 0.1 + i * 0.11 + Math.random() * 0.08;
      const crackle = this.ctx.createBufferSource();
      crackle.buffer = this.noiseBuffer;

      const hp = this.ctx.createBiquadFilter();
      hp.type = 'bandpass';
      hp.frequency.value = 2400 + Math.random() * 1600;
      hp.Q.value = 3.2;

      const cEnv = this.ctx.createGain();
      cEnv.gain.setValueAtTime(0.0001, now + offset);
      cEnv.gain.linearRampToValueAtTime(0.055 * intensity, now + offset + 0.015);
      cEnv.gain.exponentialRampToValueAtTime(0.0004, now + offset + 0.24);

      crackle.connect(hp);
      hp.connect(cEnv);
      cEnv.connect(this.fxGain);
      crackle.start(now + offset);
      crackle.stop(now + offset + 0.26);
    }
  }

  public dispose(): void {
    if (this.padTimer !== null) {
      window.clearInterval(this.padTimer);
      this.padTimer = null;
    }
    this.activePadOscs.forEach((osc) => {
      try {
        osc.stop();
      } catch {
        // Ignore already stopped oscillators
      }
    });
    this.activePadOscs = [];
    if (this.windSource) {
      try {
        this.windSource.stop();
      } catch {
        // Ignore already stopped source
      }
      this.windSource = null;
    }
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}

/**
 * ============================================================================
 * OFFSCREEN CANVAS SHAPE & TEXT SAMPLER
 * Draws shapes/text onto an offscreen canvas, scans pixel alpha, and returns
 * evenly distributed target coordinates scaled cleanly for the viewport.
 * ============================================================================
 */
class TargetSampler {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;

  constructor() {
    this.canvas = document.createElement('canvas');
    const context = this.canvas.getContext('2d', { willReadFrequently: true });
    if (!context) {
      throw new Error('2D canvas context unavailable');
    }
    this.ctx = context;
  }

  private samplePixels(
    width: number,
    height: number,
    maxTargets: number,
    drawFn: (ctx: CanvasRenderingContext2D, w: number, h: number) => void
  ): TargetPoint[] {
    const w = Math.max(240, Math.floor(width));
    const h = Math.max(240, Math.floor(height));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }

    const ctx = this.ctx;
    ctx.clearRect(0, 0, w, h);
    ctx.save();
    drawFn(ctx, w, h);
    ctx.restore();

    const img = ctx.getImageData(0, 0, w, h).data;

    // Adaptive grid sampling step to hit ~70%-100% of maxTargets cleanly
    let bestPoints: Array<{ x: number; y: number }> = [];
    const minDim = Math.min(w, h);
    const startStep = Math.max(3, Math.round(minDim / 180));

    for (let step = startStep; step <= 26; step += 1) {
      const pts: Array<{ x: number; y: number }> = [];
      for (let y = 0; y < h; y += step) {
        const rowOffset = y * w * 4;
        for (let x = 0; x < w; x += step) {
          const alpha = img[rowOffset + x * 4 + 3];
          if (alpha > 110) {
            pts.push({ x, y });
          }
        }
      }
      bestPoints = pts;
      if (pts.length <= maxTargets) {
        break;
      }
    }

    // Evenly downsample if still slightly over maxTargets
    if (bestPoints.length > maxTargets) {
      const stride = bestPoints.length / maxTargets;
      const reduced: Array<{ x: number; y: number }> = [];
      for (let i = 0; i < maxTargets; i++) {
        reduced.push(bestPoints[Math.floor(i * stride)]);
      }
      bestPoints = reduced;
    }

    if (bestPoints.length === 0) return [];

    let minX = Infinity;
    let maxX = -Infinity;
    for (const p of bestPoints) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
    }
    const spanX = Math.max(1, maxX - minX);

    return bestPoints.map((p) => ({
      x: p.x,
      y: p.y,
      t: (p.x - minX) / spanX,
    }));
  }

  public sampleText(
    text: string,
    width: number,
    height: number,
    maxTargets: number,
    options?: { centerYRatio?: number; maxHeightRatio?: number; maxWidthRatio?: number; weight?: string }
  ): TargetPoint[] {
    const clean = text.trim() || SHOW_CONFIG.defaultMessage;
    const centerYRatio = options?.centerYRatio ?? 0.41;
    const maxW = width * (options?.maxWidthRatio ?? 0.84);
    const maxH = height * (options?.maxHeightRatio ?? 0.42);
    const weight = options?.weight ?? '800';

    return this.samplePixels(width, height, maxTargets, (ctx, w, h) => {
      // Split long messages into up to 3 balanced lines
      const words = clean.split(/\s+/);
      let lines: string[] = [clean];
      if (clean.length > 13 && words.length > 1) {
        if (words.length <= 3) {
          const mid = Math.ceil(words.length / 2);
          lines = [words.slice(0, mid).join(' '), words.slice(mid).join(' ')];
        } else {
          // Greedy balanced line wrap around ~14 chars
          const targetLineLen = Math.ceil(clean.length / (clean.length > 28 ? 3 : 2));
          lines = [];
          let current = '';
          for (const word of words) {
            if (current && (current + ' ' + word).length > targetLineLen + 2 && lines.length < 2) {
              lines.push(current);
              current = word;
            } else {
              current = current ? `${current} ${word}` : word;
            }
          }
          if (current) lines.push(current);
        }
      }

      // Find largest font size that fits safely inside maxW x maxH
      let fontSize = Math.min(maxH / (lines.length * 1.15), width * 0.24);
      fontSize = Math.max(24, fontSize);
      const fontFamily = '"Plus Jakarta Sans", "Segoe UI", Arial, sans-serif';

      while (fontSize > 20) {
        ctx.font = `${weight} ${fontSize}px ${fontFamily}`;
        const widest = Math.max(...lines.map((line) => ctx.measureText(line).width));
        const totalHeight = lines.length * fontSize * 1.18;
        if (widest <= maxW && totalHeight <= maxH) {
          break;
        }
        fontSize -= 2;
      }

      ctx.font = `${weight} ${fontSize}px ${fontFamily}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#ffffff';
      ctx.lineJoin = 'round';
      ctx.lineWidth = Math.max(1.5, fontSize * 0.045);

      const lineHeight = fontSize * 1.16;
      const centerY = h * centerYRatio;
      const startY = centerY - ((lines.length - 1) * lineHeight) / 2;

      lines.forEach((line, idx) => {
        const y = startY + idx * lineHeight;
        ctx.fillText(line, w / 2, y);
        ctx.strokeText(line, w / 2, y);
      });
    });
  }

  public sampleShape(
    shape: 'star' | 'heart' | 'moon' | 'champagne',
    width: number,
    height: number,
    maxTargets: number
  ): TargetPoint[] {
    const cx = width * 0.5;
    const cy = height * 0.41;
    const size = Math.min(width * 0.36, height * 0.32);

    return this.samplePixels(width, height, maxTargets, (ctx) => {
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#ffffff';
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      if (shape === 'star') {
        const drawStarPath = (outerR: number, innerR: number) => {
          ctx.beginPath();
          for (let i = 0; i < 10; i++) {
            const angle = -Math.PI / 2 + (i * Math.PI) / 5;
            const r = i % 2 === 0 ? outerR : innerR;
            const px = cx + Math.cos(angle) * r;
            const py = cy + Math.sin(angle) * r;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
        };

        ctx.lineWidth = Math.max(8, size * 0.11);
        drawStarPath(size * 0.92, size * 0.39);
        ctx.stroke();

        ctx.lineWidth = Math.max(4, size * 0.055);
        drawStarPath(size * 0.56, size * 0.24);
        ctx.stroke();

        // Center star point
        ctx.beginPath();
        ctx.arc(cx, cy, size * 0.08, 0, Math.PI * 2);
        ctx.fill();
      } else if (shape === 'heart') {
        const drawHeart = (scale: number) => {
          ctx.beginPath();
          const steps = 160;
          for (let i = 0; i <= steps; i++) {
            const t = (i / steps) * Math.PI * 2;
            const hx = 16 * Math.pow(Math.sin(t), 3);
            const hy = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t));
            const px = cx + (hx / 17) * scale;
            const py = cy + (hy / 17) * scale;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
        };

        ctx.lineWidth = Math.max(9, size * 0.12);
        drawHeart(size * 0.92);
        ctx.stroke();

        ctx.lineWidth = Math.max(4, size * 0.055);
        drawHeart(size * 0.6);
        ctx.stroke();
      } else if (shape === 'moon') {
        // Draw crescent by filling circle then subtracting offset circle
        const moonR = size * 0.78;
        ctx.beginPath();
        ctx.arc(cx - size * 0.05, cy, moonR, 0, Math.PI * 2);
        ctx.fill();

        ctx.globalCompositeOperation = 'destination-out';
        ctx.beginPath();
        ctx.arc(cx + size * 0.34, cy - size * 0.14, moonR * 0.84, 0, Math.PI * 2);
        ctx.fill();

        ctx.globalCompositeOperation = 'source-over';
        // Companion sparkles near the crescent
        const sparkles = [
          { x: cx + size * 0.58, y: cy - size * 0.45, r: size * 0.09 },
          { x: cx + size * 0.75, y: cy + size * 0.05, r: size * 0.065 },
          { x: cx + size * 0.4, y: cy + size * 0.42, r: size * 0.055 },
        ];
        for (const sp of sparkles) {
          ctx.lineWidth = Math.max(3, size * 0.04);
          ctx.beginPath();
          ctx.moveTo(sp.x - sp.r, sp.y);
          ctx.lineTo(sp.x + sp.r, sp.y);
          ctx.moveTo(sp.x, sp.y - sp.r);
          ctx.lineTo(sp.x, sp.y + sp.r);
          ctx.stroke();
        }
      } else if (shape === 'champagne') {
        // Champagne flute tilted slightly in toast + rising bubbles
        ctx.save();
        ctx.translate(cx, cy + size * 0.06);
        ctx.rotate(-0.14);

        const s = size * 0.92;
        ctx.lineWidth = Math.max(6, s * 0.085);

        // Rim & flute bowl
        ctx.beginPath();
        ctx.moveTo(-s * 0.24, -s * 0.65);
        ctx.quadraticCurveTo(-s * 0.26, -s * 0.02, 0, s * 0.12);
        ctx.quadraticCurveTo(s * 0.26, -s * 0.02, s * 0.24, -s * 0.65);
        ctx.closePath();
        ctx.stroke();

        // Liquid fill line inside bowl
        ctx.lineWidth = Math.max(4, s * 0.06);
        ctx.beginPath();
        ctx.moveTo(-s * 0.2, -s * 0.35);
        ctx.quadraticCurveTo(0, -s * 0.28, s * 0.2, -s * 0.35);
        ctx.stroke();

        // Stem & foot
        ctx.lineWidth = Math.max(6, s * 0.085);
        ctx.beginPath();
        ctx.moveTo(0, s * 0.12);
        ctx.lineTo(0, s * 0.72);
        ctx.moveTo(-s * 0.24, s * 0.72);
        ctx.lineTo(s * 0.24, s * 0.72);
        ctx.stroke();

        // Rising effervescent bubbles
        const bubbles = [
          { x: -s * 0.05, y: -s * 0.8, r: s * 0.05 },
          { x: s * 0.08, y: -s * 0.94, r: s * 0.045 },
          { x: -s * 0.14, y: -s * 0.98, r: s * 0.04 },
          { x: s * 0.18, y: -s * 0.82, r: s * 0.042 },
          { x: 0, y: -s * 1.1, r: s * 0.055 },
        ];
        for (const b of bubbles) {
          ctx.beginPath();
          ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    });
  }

  public sampleFinaleHeartWithText(
    message: string,
    width: number,
    height: number,
    maxTargets: number
  ): TargetPoint[] {
    const heartTargets = this.samplePixels(width, height, Math.floor(maxTargets * 0.48), (ctx, w, h) => {
      const cx = w * 0.5;
      const cy = h * 0.31;
      const size = Math.min(w * 0.24, h * 0.21);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(7, size * 0.14);
      ctx.lineJoin = 'round';
      ctx.beginPath();
      const steps = 140;
      for (let i = 0; i <= steps; i++) {
        const t = (i / steps) * Math.PI * 2;
        const hx = 16 * Math.pow(Math.sin(t), 3);
        const hy = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t));
        const px = cx + (hx / 17) * size;
        const py = cy + (hy / 17) * size;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
    });

    const textTargets = this.sampleText(message, width, height, maxTargets - heartTargets.length, {
      centerYRatio: 0.61,
      maxHeightRatio: 0.22,
      maxWidthRatio: 0.82,
      weight: '700',
    });

    return [...heartTargets, ...textTargets];
  }

  /**
   * Sample a normalized local wine bottle silhouette (coordinates in -1..1 range)
   * around its center so it can be smoothly tilted and positioned each frame.
   */
  public sampleLocalWineBottle(maxTargets: number): Array<{ lx: number; ly: number; t: number }> {
    const dim = 320;
    const cx = dim * 0.5;
    const cy = dim * 0.5;
    const s = 120;

    const pts = this.samplePixels(dim, dim, maxTargets, (ctx) => {
      ctx.strokeStyle = '#ffffff';
      ctx.fillStyle = '#ffffff';
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 7;

      // Bottle outline: lip, slender neck, shoulder taper, body, flat base
      ctx.beginPath();
      ctx.moveTo(cx - s * 0.09, cy - s * 0.78);
      ctx.lineTo(cx - s * 0.09, cy - s * 0.36);
      ctx.quadraticCurveTo(cx - s * 0.1, cy - s * 0.22, cx - s * 0.24, cy - s * 0.1);
      ctx.lineTo(cx - s * 0.24, cy + s * 0.72);
      ctx.quadraticCurveTo(cx - s * 0.24, cy + s * 0.78, cx - s * 0.16, cy + s * 0.78);
      ctx.lineTo(cx + s * 0.16, cy + s * 0.78);
      ctx.quadraticCurveTo(cx + s * 0.24, cy + s * 0.78, cx + s * 0.24, cy + s * 0.72);
      ctx.lineTo(cx + s * 0.24, cy - s * 0.1);
      ctx.quadraticCurveTo(cx + s * 0.1, cy - s * 0.22, cx + s * 0.09, cy - s * 0.36);
      ctx.lineTo(cx + s * 0.09, cy - s * 0.78);
      ctx.closePath();
      ctx.stroke();

      // Bottle collar ring & front label frame
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(cx - s * 0.12, cy - s * 0.74);
      ctx.lineTo(cx + s * 0.12, cy - s * 0.74);
      ctx.stroke();

      ctx.lineWidth = 5;
      ctx.strokeRect(cx - s * 0.15, cy + s * 0.06, s * 0.3, s * 0.38);
    });

    return pts.map((p) => ({
      lx: (p.x - cx) / s,
      ly: (p.y - cy) / s,
      t: p.t,
    }));
  }

  /**
   * Sample a normalized local stemmed wine glass silhouette (coordinates in -1..1)
   * for stationary wine pouring and animated twin-glass cheers clinking.
   */
  public sampleLocalWineGlass(maxTargets: number): Array<{ lx: number; ly: number; t: number }> {
    const dim = 320;
    const cx = dim * 0.5;
    const cy = dim * 0.5;
    const s = 120;

    const pts = this.samplePixels(dim, dim, maxTargets, (ctx) => {
      ctx.strokeStyle = '#ffffff';
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 7.5;

      // Tulip wine bowl
      ctx.beginPath();
      ctx.moveTo(cx - s * 0.25, cy - s * 0.56);
      ctx.quadraticCurveTo(cx - s * 0.34, cy - s * 0.02, cx, cy + s * 0.12);
      ctx.quadraticCurveTo(cx + s * 0.34, cy - s * 0.02, cx + s * 0.25, cy - s * 0.56);
      ctx.closePath();
      ctx.stroke();

      // Slender stem & base
      ctx.beginPath();
      ctx.moveTo(cx, cy + s * 0.12);
      ctx.lineTo(cx, cy + s * 0.68);
      ctx.moveTo(cx - s * 0.24, cy + s * 0.68);
      ctx.lineTo(cx + s * 0.24, cy + s * 0.68);
      ctx.stroke();
    });

    return pts.map((p) => ({
      lx: (p.x - cx) / s,
      ly: (p.y - cy) / s,
      t: p.t,
    }));
  }
}

// Generate 3D points on a sphere (meridians, parallels, stylized continents)
function createGlobeModel(count: number): GlobePoint[] {
  const points: GlobePoint[] = [];

  // Stylized continent blobs in (latDeg, lonDeg)
  const landBlobs: Array<[number, number, number]> = [
    [45, -100, 26], // North America
    [-15, -60, 22], // South America
    [48, 15, 18], // Europe
    [8, 20, 24], // Africa
    [42, 85, 32], // Asia
    [-25, 134, 16], // Australia
  ];

  const isContinent = (latDeg: number, lonDeg: number) => {
    for (const [bLat, bLon, rad] of landBlobs) {
      let dLon = Math.abs(lonDeg - bLon);
      if (dLon > 180) dLon = 360 - dLon;
      const dLat = latDeg - bLat;
      if (Math.hypot(dLat, dLon * Math.cos((latDeg * Math.PI) / 180)) < rad) {
        return true;
      }
    }
    return false;
  };

  // Parallels & meridians wireframe
  const latLines = [-50, -25, 0, 25, 50];
  for (const latDeg of latLines) {
    const lonCount = latDeg === 0 ? 28 : 20;
    for (let i = 0; i < lonCount; i++) {
      const lonDeg = (i / lonCount) * 360 - 180;
      points.push({
        lat: (latDeg * Math.PI) / 180,
        lon: (lonDeg * Math.PI) / 180,
        isLand: false,
      });
    }
  }

  for (let m = 0; m < 6; m++) {
    const lonDeg = m * 60 - 180;
    for (let k = -3; k <= 3; k++) {
      const latDeg = k * 22;
      points.push({
        lat: (latDeg * Math.PI) / 180,
        lon: (lonDeg * Math.PI) / 180,
        isLand: false,
      });
    }
  }

  // Fibonacci sphere landmass points up to target count
  const rng = createRng(2027);
  let attempts = 0;
  while (points.length < count && attempts < count * 12) {
    attempts++;
    const latDeg = Math.asin(2 * rng() - 1) * (180 / Math.PI);
    const lonDeg = rng() * 360 - 180;
    if (isContinent(latDeg, lonDeg)) {
      points.push({
        lat: (latDeg * Math.PI) / 180,
        lon: (lonDeg * Math.PI) / 180,
        isLand: true,
      });
    }
  }

  return points.slice(0, count);
}

// Generate twinkling sky stars & layered skyline geometry
function createSkylineAndStars() {
  const rng = createRng(20270101);
  const stars: SkyStar[] = [];
  for (let i = 0; i < SHOW_CONFIG.backgroundStarCount; i++) {
    const tintRoll = rng();
    const tint: RGB =
      tintRoll < 0.25
        ? { r: 196, g: 222, b: 255 }
        : tintRoll < 0.45
          ? { r: 255, g: 238, b: 204 }
          : { r: 235, g: 242, b: 255 };
    stars.push({
      nx: rng(),
      ny: rng() * 0.84,
      radius: 0.65 + rng() * 1.4,
      baseAlpha: 0.25 + rng() * 0.6,
      phase: rng() * Math.PI * 2,
      speed: 0.9 + rng() * 2.1,
      tint,
    });
  }

  const buildings: Building[] = [];
  for (const layer of [0, 1] as const) {
    let cursor = -0.02;
    while (cursor < 1.03) {
      const nw = 0.022 + rng() * 0.042;
      const nh = layer === 0 ? 0.065 + rng() * 0.115 : 0.04 + rng() * 0.085;
      const cols = Math.max(2, Math.floor(nw * 180));
      const rows = Math.max(3, Math.floor(nh * 140));
      const windows: Building['windows'] = [];
      for (let r = 1; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          if (rng() < (layer === 1 ? 0.28 : 0.14)) {
            windows.push({
              rx: (c + 0.5) / cols,
              ry: r / rows,
              lit: true,
              warm: rng() < 0.72,
            });
          }
        }
      }
      buildings.push({
        nx: cursor,
        nw: nw + 0.004,
        nh,
        layer,
        hasSpire: rng() < 0.22 && nh > 0.11,
        hasBeacon: rng() < 0.16 && nh > 0.12,
        windows,
      });
      cursor += nw * (0.82 + rng() * 0.25);
    }
  }

  return { stars, buildings };
}

/**
 * Assign drones to target points with minimal path crossing by sorting both
 * drones and targets along a radial/vertical sweep. Remaining drones park
 * gently as dim stars in the upper sky.
 */
function assignTargetsToDrones(
  drones: Drone[],
  targets: TargetPoint[],
  theme: ColorTheme,
  cueId: CueId
): void {
  if (targets.length === 0) {
    for (const d of drones) {
      d.tx = d.parkedX;
      d.ty = d.parkedY;
      d.targetAlpha = 0.22;
      d.targetScale = 0.52;
      d.isParkedStar = true;
    }
    return;
  }

  // Compute target centroid for radial-angular sorting
  let cx = 0;
  let cy = 0;
  for (const p of targets) {
    cx += p.x;
    cy += p.y;
  }
  cx /= targets.length;
  cy /= targets.length;

  const sortedTargets = targets
    .map((p, idx) => ({
      p,
      key: Math.atan2(p.y - cy, p.x - cx) * 1000 + Math.hypot(p.x - cx, p.y - cy) * 0.5 + idx * 0.001,
    }))
    .sort((a, b) => a.key - b.key);

  const sortedDrones = drones
    .map((d, idx) => ({
      d,
      key: Math.atan2(d.y - cy, d.x - cx) * 1000 + Math.hypot(d.x - cx, d.y - cy) * 0.5 + idx * 0.001,
    }))
    .sort((a, b) => a.key - b.key);

  const activeCount = Math.min(drones.length, sortedTargets.length);

  // Pick evenly spaced drones from the sorted order if fewer targets than drones
  for (let i = 0; i < sortedDrones.length; i++) {
    const drone = sortedDrones[i].d;
    if (i < activeCount) {
      const target = sortedTargets[i].p;
      drone.tx = target.x;
      drone.ty = target.y;
      drone.targetColor = getThemeColor(theme, target.t, cueId);
      drone.targetAlpha = target.alpha ?? 1;
      drone.targetScale = target.scale ?? 1;
      drone.isParkedStar = false;
    } else {
      drone.tx = drone.parkedX;
      drone.ty = drone.parkedY;
      drone.targetColor = { r: 215, g: 228, b: 255 };
      drone.targetAlpha = 0.22;
      drone.targetScale = 0.55;
      drone.isParkedStar = true;
    }
  }
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioRef = useRef<DroneShowAudio | null>(null);

  const [isPlaying, setIsPlaying] = useState(true);
  const [isMuted, setIsMuted] = useState(false);
  const [audioUnlocked, setAudioUnlocked] = useState(false);
  const [theme, setTheme] = useState<ColorTheme>('gold');
  const [snowEnabled, setSnowEnabled] = useState(false);
  const [windEnabled, setWindEnabled] = useState(false);
  const [windSpeed, setWindSpeed] = useState(0.55);
  const [draftMessage, setDraftMessage] = useState<string>(SHOW_CONFIG.defaultMessage);
  const [activeMessage, setActiveMessage] = useState<string>(SHOW_CONFIG.defaultMessage);
  const [currentTime, setCurrentTime] = useState(0);
  const [currentCueLabel, setCurrentCueLabel] = useState('Takeoff');
  const [endOpacity, setEndOpacity] = useState(0);

  // Mutable simulation state accessed inside requestAnimationFrame
  const simRef = useRef<{
    isPlaying: boolean;
    theme: ColorTheme;
    snowEnabled: boolean;
    windEnabled: boolean;
    windSpeed: number;
    snowFade: number;
    windActiveLevel: number;
    message: string;
    showTime: number;
    lastCueId: CueId | null;
    width: number;
    height: number;
    dpr: number;
    drones: Drone[];
    stars: SkyStar[];
    snowflakes: SnowflakeParticle[];
    buildings: Building[];
    globeModel: GlobePoint[];
    rockets: FireworkRocket[];
    particles: FireworkParticle[];
    burstSeeds: Array<{ angle: number; speed: number; t: number }>;
    swarmSeeds: Array<{ nx: number; ny: number; t: number }>;
    sampler: TargetSampler | null;
    cachedTargets: Map<string, TargetPoint[]>;
    wineBottleModel: Array<{ lx: number; ly: number; t: number }>;
    wineGlassModel: Array<{ lx: number; ly: number; t: number }>;
    cheersClinked: boolean;
    finaleBurstWave: number;
    lastTimestamp: number;
  }>({
    isPlaying: true,
    theme: 'gold',
    snowEnabled: false,
    windEnabled: false,
    windSpeed: 0.55,
    snowFade: 0,
    windActiveLevel: 0,
    message: SHOW_CONFIG.defaultMessage,
    showTime: 0,
    lastCueId: null,
    width: 1280,
    height: 720,
    dpr: 1,
    drones: [],
    stars: [],
    snowflakes: [],
    buildings: [],
    globeModel: [],
    rockets: [],
    particles: [],
    burstSeeds: [],
    swarmSeeds: [],
    sampler: null,
    cachedTargets: new Map(),
    wineBottleModel: [],
    wineGlassModel: [],
    cheersClinked: false,
    finaleBurstWave: 0,
    lastTimestamp: 0,
  });

  // Sync React controls with simulation ref
  useEffect(() => {
    simRef.current.isPlaying = isPlaying;
    audioRef.current?.setPlaying(isPlaying);
  }, [isPlaying]);

  useEffect(() => {
    simRef.current.theme = theme;
    // Re-apply active cue colors immediately when user switches theme
    const sim = simRef.current;
    if (sim.lastCueId) {
      sim.lastCueId = null;
    }
  }, [theme]);

  useEffect(() => {
    simRef.current.snowEnabled = snowEnabled;
  }, [snowEnabled]);

  useEffect(() => {
    simRef.current.windEnabled = windEnabled;
    simRef.current.windSpeed = windSpeed;
    audioRef.current?.setWindLevel(windEnabled ? windSpeed : 0);
  }, [windEnabled, windSpeed]);

  useEffect(() => {
    simRef.current.message = activeMessage;
    simRef.current.cachedTargets.clear();
  }, [activeMessage]);

  useEffect(() => {
    const audio = new DroneShowAudio();
    audioRef.current = audio;

    // Unlock Web Audio cleanly on first user pointer/keyboard interaction
    const handleFirstInteraction = () => {
      const running = audio.unlock();
      if (running) {
        setAudioUnlocked(true);
      }
    };
    window.addEventListener('pointerdown', handleFirstInteraction, { passive: true });
    window.addEventListener('keydown', handleFirstInteraction, { passive: true });

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const sim = simRef.current;
    const { stars, buildings } = createSkylineAndStars();
    sim.stars = stars;
    sim.buildings = buildings;
    sim.globeModel = createGlobeModel(Math.min(360, SHOW_CONFIG.droneCount));
    const sampler = new TargetSampler();
    sim.sampler = sampler;
    sim.wineBottleModel = sampler.sampleLocalWineBottle(135);
    sim.wineGlassModel = sampler.sampleLocalWineGlass(130);

    // Seed swarm, burst, and parked-star coordinates
    const rng = createRng(992027);
    const drones: Drone[] = [];
    const burstSeeds: Array<{ angle: number; speed: number; t: number }> = [];
    const swarmSeeds: Array<{ nx: number; ny: number; t: number }> = [];

    const cols = Math.ceil(Math.sqrt(SHOW_CONFIG.droneCount * 3.2));
    const rows = Math.ceil(SHOW_CONFIG.droneCount / cols);

    for (let i = 0; i < SHOW_CONFIG.droneCount; i++) {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const gx = 0.12 + (col / Math.max(1, cols - 1)) * 0.76;
      const gy = 0.87 + (row / Math.max(1, rows - 1)) * 0.045;

      const parkedX = 0.05 + rng() * 0.9;
      const parkedY = 0.07 + rng() * 0.62;

      drones.push({
        x: gx * window.innerWidth,
        y: gy * window.innerHeight,
        tx: gx * window.innerWidth,
        ty: gy * window.innerHeight,
        vx: 0,
        vy: 0,
        color: { r: 255, g: 215, b: 120 },
        targetColor: { r: 255, g: 215, b: 120 },
        alpha: 0.45,
        targetAlpha: 0.45,
        scale: 0.75,
        targetScale: 0.75,
        phaseX: rng() * Math.PI * 2,
        phaseY: rng() * Math.PI * 2,
        freqX: 0.9 + rng() * 0.8,
        freqY: 1.0 + rng() * 0.9,
        parkedX: parkedX * window.innerWidth,
        parkedY: parkedY * window.innerHeight,
        trail: [],
        isParkedStar: false,
      });

      burstSeeds.push({
        angle: (i / SHOW_CONFIG.droneCount) * Math.PI * 2 + (rng() - 0.5) * 0.25,
        speed: 0.35 + rng() * 0.65,
        t: rng(),
      });

      swarmSeeds.push({
        nx: 0.14 + rng() * 0.72,
        ny: 0.14 + rng() * 0.48,
        t: rng(),
      });
    }

    sim.drones = drones;
    sim.burstSeeds = burstSeeds;
    sim.swarmSeeds = swarmSeeds;

    // Seed atmospheric snowflakes
    const snowflakes: SnowflakeParticle[] = [];
    for (let i = 0; i < SHOW_CONFIG.snowflakeCount; i++) {
      const depth = 0.4 + rng() * 0.75;
      snowflakes.push({
        x: rng() * window.innerWidth,
        y: rng() * window.innerHeight,
        radius: 0.85 + depth * 1.65,
        fallSpeed: 22 + depth * 44,
        swayPhase: rng() * Math.PI * 2,
        swayFreq: 0.7 + rng() * 1.4,
        swayAmp: 12 + rng() * 18,
        alpha: 0.24 + depth * 0.52,
        depth,
      });
    }
    sim.snowflakes = snowflakes;

    const getGridPosition = (index: number, w: number, h: number) => {
      const col = index % cols;
      const row = Math.floor(index / cols);
      const x = (0.14 + (col / Math.max(1, cols - 1)) * 0.72) * w;
      const y = (0.855 + (row / Math.max(1, rows - 1)) * 0.038) * h;
      return { x, y };
    };

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(320, rect.width || window.innerWidth);
      const h = Math.max(320, rect.height || window.innerHeight);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const scaleX = w / Math.max(1, sim.width);
      const scaleY = h / Math.max(1, sim.height);
      sim.width = w;
      sim.height = h;
      sim.dpr = dpr;
      sim.cachedTargets.clear();

      // Rescale existing drone, snowflake & parked positions smoothly on resize
      for (const d of sim.drones) {
        d.x *= scaleX;
        d.y *= scaleY;
        d.tx *= scaleX;
        d.ty *= scaleY;
        d.parkedX *= scaleX;
        d.parkedY *= scaleY;
        d.trail = [];
      }
      for (const flake of sim.snowflakes) {
        flake.x *= scaleX;
        flake.y *= scaleY;
      }
      sim.lastCueId = null;
    };

    resize();
    // Snap initial drone positions onto ground grid on first mount
    sim.drones.forEach((d, idx) => {
      const g = getGridPosition(idx, sim.width, sim.height);
      d.x = g.x;
      d.y = g.y;
      d.tx = g.x;
      d.ty = g.y;
    });

    const resizeObserver = new ResizeObserver(() => resize());
    resizeObserver.observe(canvas);
    window.addEventListener('resize', resize);

    let fontsCancelled = false;
    if (document.fonts?.ready) {
      void document.fonts.ready.then(() => {
        if (!fontsCancelled) {
          sim.cachedTargets.clear();
          sim.lastCueId = null;
        }
      });
    }

    const spawnFireworkRocket = (xRatio?: number, targetYRatio?: number) => {
      const w = sim.width;
      const h = sim.height;
      const palette = getFireworkColors(sim.theme);
      const color = palette[Math.floor(Math.random() * palette.length)];
      const startX = (xRatio ?? 0.14 + Math.random() * 0.72) * w;
      const targetY = (targetYRatio ?? 0.14 + Math.random() * 0.34) * h;
      const startY = h * 0.87;
      const dist = Math.max(80, startY - targetY);
      const gravity = 220;
      const vy = -Math.sqrt(2 * gravity * dist) * (0.98 + Math.random() * 0.06);

      sim.rockets.push({
        x: startX,
        y: startY,
        vx: (Math.random() - 0.5) * 42,
        vy,
        targetY,
        color,
        trail: [],
      });
      audio.playFireworkLaunch();
    };

    const explodeFirework = (x: number, y: number, baseColor: RGB) => {
      const palette = getFireworkColors(sim.theme);
      const secondary = palette[Math.floor(Math.random() * palette.length)];
      const count = sim.width < 640 ? 54 : 82;
      for (let i = 0; i < count; i++) {
        const angle = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.18;
        const speed = (95 + Math.random() * 195) * (sim.width < 640 ? 0.72 : 1);
        const c = i % 3 === 0 ? secondary : baseColor;
        sim.particles.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          color: c,
          alpha: 1,
          decay: 0.48 + Math.random() * 0.42,
          size: 1.5 + Math.random() * 1.6,
          drag: 0.965,
          gravity: 115,
          trail: [],
        });
      }
      audio.playFireworkBurst(0.85 + Math.random() * 0.25);
    };

    // Interactive celebration firework on canvas click/tap
    const handleCanvasPointer = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;
      if (py < sim.height * 0.76) {
        const palette = getFireworkColors(sim.theme);
        const color = palette[Math.floor(Math.random() * palette.length)];
        explodeFirework(px, py, color);
      }
    };
    canvas.addEventListener('pointerdown', handleCanvasPointer);

    const getCueTargets = (cueId: CueId): TargetPoint[] => {
      const key = `${cueId}:${sim.width}x${sim.height}:${sim.message}`;
      const existing = sim.cachedTargets.get(key);
      if (existing) return existing;

      const sampler = sim.sampler;
      if (!sampler) return [];

      const maxDrones = SHOW_CONFIG.droneCount;
      let pts: TargetPoint[] = [];

      if (cueId.startsWith('count-')) {
        const digit = cueId.replace('count-', '');
        pts = sampler.sampleText(digit, sim.width, sim.height, Math.min(260, maxDrones), {
          centerYRatio: 0.41,
          maxHeightRatio: 0.44,
          maxWidthRatio: 0.55,
          weight: '800',
        });
      } else if (cueId === 'shape-star') {
        pts = sampler.sampleShape('star', sim.width, sim.height, Math.min(340, maxDrones));
      } else if (cueId === 'shape-heart') {
        pts = sampler.sampleShape('heart', sim.width, sim.height, Math.min(340, maxDrones));
      } else if (cueId === 'shape-moon') {
        pts = sampler.sampleShape('moon', sim.width, sim.height, Math.min(330, maxDrones));
      } else if (cueId === 'shape-champagne') {
        pts = sampler.sampleShape('champagne', sim.width, sim.height, Math.min(340, maxDrones));
      } else if (cueId === 'text-greeting') {
        pts = sampler.sampleText(sim.message, sim.width, sim.height, maxDrones, {
          centerYRatio: 0.41,
          maxHeightRatio: 0.44,
          maxWidthRatio: 0.86,
          weight: '800',
        });
      } else if (cueId === 'text-year') {
        pts = sampler.sampleText(SHOW_CONFIG.yearText, sim.width, sim.height, maxDrones, {
          centerYRatio: 0.41,
          maxHeightRatio: 0.48,
          maxWidthRatio: 0.84,
          weight: '800',
        });
      } else if (cueId === 'finale-regroup') {
        pts = sampler.sampleFinaleHeartWithText(sim.message, sim.width, sim.height, maxDrones);
      }

      sim.cachedTargets.set(key, pts);
      return pts;
    };

    const getActiveCue = (tSec: number): CueSegment => {
      for (const cue of TIMELINE.cues) {
        if (tSec < cue.end) return cue;
      }
      return TIMELINE.cues[TIMELINE.cues.length - 1];
    };

    let uiSyncAccumulator = 0;
    let rafId = 0;

    const frame = (timestamp: number) => {
      rafId = requestAnimationFrame(frame);

      if (!sim.lastTimestamp) sim.lastTimestamp = timestamp;
      const rawDt = (timestamp - sim.lastTimestamp) / 1000;
      sim.lastTimestamp = timestamp;
      const dt = Math.min(0.05, Math.max(0.001, rawDt));

      if (sim.isPlaying) {
        sim.showTime = Math.min(TIMELINE.totalDuration, sim.showTime + dt);
      }

      const w = sim.width;
      const h = sim.height;
      const t = sim.showTime;
      const cue = getActiveCue(t);
      const cueElapsed = Math.max(0, t - cue.start);
      const cueProgress = clamp(cueElapsed / Math.max(0.01, cue.end - cue.start), 0, 1);

      // Update cue state & trigger audio accents on cue transitions
      if (sim.lastCueId !== cue.id) {
        const previousCue = sim.lastCueId;
        sim.lastCueId = cue.id;
        sim.finaleBurstWave = 0;

        if (cue.id === 'takeoff-rise') {
          sim.drones.forEach((d, idx) => {
            const g = getGridPosition(idx, w, h);
            d.tx = g.x;
            d.ty = g.y;
            d.targetColor = getThemeColor(sim.theme, idx / sim.drones.length, cue.id);
            d.targetAlpha = 0.65;
            d.targetScale = 0.8;
            d.isParkedStar = false;
          });
        } else if (cue.id === 'takeoff-swarm') {
          sim.drones.forEach((d, idx) => {
            const seed = sim.swarmSeeds[idx];
            d.tx = seed.nx * w;
            d.ty = seed.ny * h;
            d.targetColor = getThemeColor(sim.theme, seed.t, cue.id);
            d.targetAlpha = 0.95;
            d.targetScale = 1.0;
            d.isParkedStar = false;
          });
          audio.playChime(523.25, 0.08, 1.8);
        } else if (cue.id.startsWith('count-')) {
          const targets = getCueTargets(cue.id);
          assignTargetsToDrones(sim.drones, targets, sim.theme, cue.id);
          const digitNum = Number(cue.id.replace('count-', ''));
          const chimeFreqs = [783.99, 659.25, 587.33, 523.25, 440.0];
          audio.playChime(chimeFreqs[digitNum - 1] ?? 523.25, 0.12, 1.3);
        } else if (
          cue.id === 'shape-star' ||
          cue.id === 'shape-heart' ||
          cue.id === 'shape-moon' ||
          cue.id === 'shape-champagne' ||
          cue.id === 'text-greeting' ||
          cue.id === 'text-year' ||
          cue.id === 'finale-regroup'
        ) {
          const targets = getCueTargets(cue.id);
          assignTargetsToDrones(sim.drones, targets, sim.theme, cue.id);
          if (cue.id === 'text-year') {
            audio.playChime(659.25, 0.12, 2.2);
            audio.playChime(987.77, 0.09, 2.5, 0.14);
          } else {
            audio.playChime(587.33, 0.08, 1.8);
          }
        } else if (cue.id === 'shape-wine-pour') {
          audio.playChime(523.25, 0.08, 1.7);
        } else if (cue.id === 'shape-cheers') {
          sim.cheersClinked = false;
        } else if (cue.id === 'finale-burst') {
          if (previousCue !== null) {
            audio.playFireworkBurst(1.0);
          }
          // Launch opening firework salvo
          spawnFireworkRocket(0.22, 0.22);
          spawnFireworkRocket(0.5, 0.17);
          spawnFireworkRocket(0.78, 0.24);
        } else if (cue.id === 'landing') {
          sim.drones.forEach((d, idx) => {
            const g = getGridPosition(idx, w, h);
            d.tx = g.x;
            d.ty = g.y;
            d.targetColor = { r: 170, g: 195, b: 235 };
            d.targetAlpha = 0.28;
            d.targetScale = 0.65;
            d.isParkedStar = false;
          });
        }
      }

      // Dynamic continuous cues (Takeoff wave, Globe 3D rotation, Finale bursts)
      if (cue.id === 'takeoff-rise') {
        const wave = cueProgress;
        sim.drones.forEach((d, idx) => {
          const g = getGridPosition(idx, w, h);
          const colDelay = ((idx % cols) / cols) * 0.35;
          const localProgress = clamp((wave - colDelay) / 0.65, 0, 1);
          const eased = 1 - Math.pow(1 - localProgress, 3);
          const targetLiftY = g.y - eased * h * (0.28 + (idx % 5) * 0.035);
          d.tx = g.x;
          d.ty = targetLiftY;
          d.targetAlpha = 0.5 + eased * 0.45;
          d.targetScale = 0.78 + eased * 0.22;
        });
      } else if (cue.id === 'shape-globe') {
        // Real-time 3D spherical rotation projected to 2D
        const cx = w * 0.5;
        const cy = h * 0.41;
        const radius = Math.min(w * 0.27, h * 0.25);
        const rotY = cueElapsed * 0.85;
        const tiltX = 0.32;
        const cosT = Math.cos(tiltX);
        const sinT = Math.sin(tiltX);

        const globeCount = sim.globeModel.length;
        for (let i = 0; i < sim.drones.length; i++) {
          const d = sim.drones[i];
          if (i < globeCount) {
            const gp = sim.globeModel[i];
            const cosLat = Math.cos(gp.lat);
            const x0 = cosLat * Math.sin(gp.lon + rotY);
            const y0 = Math.sin(gp.lat);
            const z0 = cosLat * Math.cos(gp.lon + rotY);

            // Tilt globe axis
            const y1 = y0 * cosT - z0 * sinT;
            const z1 = y0 * sinT + z0 * cosT;

            d.tx = cx + x0 * radius;
            d.ty = cy - y1 * radius;

            const depth = (z1 + 1) * 0.5; // 0 (back) .. 1 (front)
            d.targetAlpha = 0.26 + depth * 0.74;
            d.targetScale = 0.65 + depth * 0.52;
            d.isParkedStar = false;

            if (sim.theme === 'gold') {
              d.targetColor = gp.isLand
                ? { r: 255, g: 224, b: 128 }
                : { r: 125, g: 185, b: 255 };
            } else if (sim.theme === 'neon') {
              d.targetColor = gp.isLand
                ? { r: 34, g: 211, b: 238 }
                : { r: 192, g: 132, b: 252 };
            } else {
              d.targetColor = getThemeColor('rainbow', (gp.lon + Math.PI) / (Math.PI * 2), cue.id);
            }
          } else {
            d.tx = d.parkedX;
            d.ty = d.parkedY;
            d.targetAlpha = 0.22;
            d.targetScale = 0.55;
            d.isParkedStar = true;
          }
        }
      } else if (cue.id === 'shape-wine-pour') {
        // Animated Wine Bottle pouring into & filling the Wine Glass
        const cx = w * 0.5;
        const cy = h * 0.43;
        const s = Math.min(w * 0.34, h * 0.32);

        const glassX = cx - s * 0.2;
        const glassY = cy + s * 0.22;

        // Smooth tilt of wine bottle over the glass
        const tiltEnter = clamp(cueProgress / 0.2, 0, 1);
        const tiltExit = clamp((cueProgress - 0.85) / 0.15, 0, 1);
        const pourTilt =
          -0.28 -
          0.92 * (1 - Math.pow(1 - tiltEnter, 2)) +
          0.52 * Math.pow(tiltExit, 2) +
          Math.sin(cueElapsed * 2.8) * 0.035;

        const bottleX = cx + s * 0.44;
        const bottleY = cy - s * 0.44;
        const cosB = Math.cos(pourTilt);
        const sinB = Math.sin(pourTilt);

        // World position of bottle lip (local offset: 0, -0.78)
        const lipX = bottleX + 0 * cosB - -0.78 * s * sinB;
        const lipY = bottleY + 0 * sinB + -0.78 * s * cosB;

        const fillLevel = clamp((cueProgress - 0.12) / 0.72, 0.04, 0.86);
        const isPouring = cueProgress >= 0.1 && cueProgress <= 0.87;
        const bowlBottomY = glassY + s * 0.08;
        const bowlTopY = glassY - s * 0.52;
        const surfaceY = lerp(bowlBottomY, bowlTopY, fillLevel);

        const wineColor: RGB =
          sim.theme === 'gold'
            ? { r: 228, g: 46, b: 84 }
            : sim.theme === 'neon'
              ? { r: 244, g: 63, b: 142 }
              : { r: 238, g: 68, b: 120 };
        const wineHighlight: RGB =
          sim.theme === 'gold'
            ? { r: 255, g: 138, b: 158 }
            : { r: 255, g: 180, b: 225 };

        const bottlePts = sim.wineBottleModel;
        const glassPts = sim.wineGlassModel;
        const bottleCount = Math.min(bottlePts.length, 135);
        const glassCount = Math.min(glassPts.length, 130);
        const streamCount = 42;
        const fillCount = Math.max(40, sim.drones.length - bottleCount - glassCount - streamCount);

        let idx = 0;

        // 1) Crystal Wine Glass outline
        for (let k = 0; k < glassCount && idx < sim.drones.length; k++, idx++) {
          const gp = glassPts[k];
          const d = sim.drones[idx];
          d.tx = glassX + gp.lx * s;
          d.ty = glassY + gp.ly * s;
          d.targetColor = getThemeColor(sim.theme, gp.t, cue.id);
          d.targetAlpha = 0.96;
          d.targetScale = 0.95;
          d.isParkedStar = false;
        }

        // 2) Tilting Wine Bottle
        for (let k = 0; k < bottleCount && idx < sim.drones.length; k++, idx++) {
          const bp = bottlePts[k];
          const d = sim.drones[idx];
          const rx = bp.lx * s * cosB - bp.ly * s * sinB;
          const ry = bp.lx * s * sinB + bp.ly * s * cosB;
          d.tx = bottleX + rx;
          d.ty = bottleY + ry;
          // Distinct bottle emerald/gold-foil styling
          const isNeckOrLabel = bp.ly < -0.45 || (bp.ly > 0.05 && bp.ly < 0.45 && Math.abs(bp.lx) < 0.16);
          if (sim.theme === 'gold') {
            d.targetColor = isNeckOrLabel ? { r: 255, g: 222, b: 135 } : { r: 96, g: 214, b: 162 };
          } else if (sim.theme === 'neon') {
            d.targetColor = isNeckOrLabel ? { r: 34, g: 211, b: 238 } : { r: 168, g: 85, b: 247 };
          } else {
            d.targetColor = getThemeColor('rainbow', bp.t, cue.id);
          }
          d.targetAlpha = 0.95;
          d.targetScale = 0.95;
          d.isParkedStar = false;
        }

        // 3) Pouring Wine Stream from bottle lip into glass
        for (let k = 0; k < streamCount && idx < sim.drones.length; k++, idx++) {
          const d = sim.drones[idx];
          if (isPouring) {
            const u = (cueElapsed * 1.45 + k / streamCount) % 1;
            const targetStreamX = glassX + Math.sin(u * Math.PI * 2 + cueElapsed * 4) * s * 0.025;
            const nextX = lerp(lipX, targetStreamX, Math.pow(u, 0.7));
            const nextY = lerp(lipY, surfaceY, Math.pow(u, 1.38));
            // When droplet wraps from bottom of glass back to bottle lip, snap cleanly without streaking upward
            if (cueElapsed > 0.65 && d.y - nextY > s * 0.32) {
              d.x = nextX;
              d.y = nextY;
              d.vx = 0;
              d.vy = 0;
              d.trail = [];
            }
            d.tx = nextX;
            d.ty = nextY;
            d.targetColor = k % 3 === 0 ? wineHighlight : wineColor;
            d.targetAlpha = 0.98;
            d.targetScale = 0.88;
            d.isParkedStar = false;
          } else {
            d.tx = glassX;
            d.ty = surfaceY;
            d.targetColor = wineColor;
            d.targetAlpha = 0.18;
            d.targetScale = 0.5;
            d.isParkedStar = true;
          }
        }

        // 4) Rising Wine Fill inside the Glass Bowl
        for (let k = 0; k < fillCount && idx < sim.drones.length; k++, idx++) {
          const d = sim.drones[idx];
          // Golden-ratio distribution within [0, fillLevel] height of tulip bowl
          const hFrac = ((k + 0.5) / fillCount) * fillLevel;
          const xSeed = ((k * 0.6180339887) % 1) * 2 - 1;
          const halfWidth = s * 0.24 * Math.pow(Math.max(0.04, hFrac), 0.45);
          const waveOffset =
            hFrac > fillLevel * 0.84
              ? Math.sin(xSeed * 3.5 + cueElapsed * 6.0) * s * 0.022 * (isPouring ? 1 : 0.35)
              : 0;
          d.tx = glassX + xSeed * halfWidth;
          d.ty = lerp(bowlBottomY, bowlTopY, hFrac) + waveOffset;
          d.targetColor = hFrac > fillLevel * 0.85 ? wineHighlight : wineColor;
          d.targetAlpha = 0.9;
          d.targetScale = 0.86;
          d.isParkedStar = false;
        }
      } else if (cue.id === 'shape-cheers') {
        // Two Wine-Filled Glasses gliding inward, clinking, and bursting with Cheers sparkles
        const cx = w * 0.5;
        const cy = h * 0.44;
        const s = Math.min(w * 0.31, h * 0.29);

        // Approach (0..0.36) -> Clink -> Elastic settle (0.36..0.58) -> Toast lift (0.58..1.0)
        let sep = s * 0.68;
        let tilt = 0.04;
        let toastLiftY = 0;

        if (cueProgress < 0.36) {
          const p = cueProgress / 0.36;
          const eased = 1 - Math.pow(1 - p, 2.4);
          sep = lerp(s * 0.68, s * 0.27, eased);
          tilt = lerp(0.04, 0.26, eased);
        } else if (cueProgress < 0.58) {
          const p = (cueProgress - 0.36) / 0.22;
          const bounce = Math.sin(p * Math.PI);
          sep = lerp(s * 0.27, s * 0.33, p) + bounce * s * 0.03;
          tilt = lerp(0.26, 0.16, p);
          toastLiftY = -s * 0.04 * p;
        } else {
          const p = (cueProgress - 0.58) / 0.42;
          sep = s * 0.33;
          tilt = 0.16 + Math.sin(p * Math.PI) * 0.04;
          toastLiftY = -s * 0.04 - Math.sin(p * Math.PI) * s * 0.05;
        }

        // Trigger crystal clink audio + sparkle particles once at clink moment
        if (cueProgress >= 0.35 && !sim.cheersClinked) {
          sim.cheersClinked = true;
          audio.playCrystalClink();
          explodeFirework(cx, cy - s * 0.38, { r: 255, g: 232, b: 145 });
        }

        const wineColor: RGB =
          sim.theme === 'gold'
            ? { r: 228, g: 46, b: 84 }
            : sim.theme === 'neon'
              ? { r: 244, g: 63, b: 142 }
              : { r: 238, g: 68, b: 120 };

        const glassPts = sim.wineGlassModel;
        const outlinePerGlass = Math.min(glassPts.length, 115);
        const fillPerGlass = 42;
        const leftX = cx - sep;
        const rightX = cx + sep;
        const glassY = cy + toastLiftY;

        let idx = 0;

        // Helper to place one tilted filled glass
        const placeCheersGlass = (gx: number, gy: number, angle: number, colorOffset: number) => {
          const cosA = Math.cos(angle);
          const sinA = Math.sin(angle);

          for (let k = 0; k < outlinePerGlass && idx < sim.drones.length; k++, idx++) {
            const gp = glassPts[k];
            const d = sim.drones[idx];
            const rx = gp.lx * s * cosA - gp.ly * s * sinA;
            const ry = gp.lx * s * sinA + gp.ly * s * cosA;
            d.tx = gx + rx;
            d.ty = gy + ry;
            d.targetColor = getThemeColor(sim.theme, (gp.t + colorOffset) % 1, cue.id);
            d.targetAlpha = 0.98;
            d.targetScale = 0.94;
            d.isParkedStar = false;
          }

          for (let k = 0; k < fillPerGlass && idx < sim.drones.length; k++, idx++) {
            const d = sim.drones[idx];
            const hFrac = ((k + 0.5) / fillPerGlass) * 0.72;
            const xSeed = ((k * 0.6180339887) % 1) * 2 - 1;
            const lx = xSeed * 0.22 * Math.pow(Math.max(0.06, hFrac), 0.45);
            const ly = lerp(0.08, -0.5, hFrac);
            const rx = lx * s * cosA - ly * s * sinA;
            const ry = lx * s * sinA + ly * s * cosA;
            d.tx = gx + rx;
            d.ty = gy + ry;
            d.targetColor = wineColor;
            d.targetAlpha = 0.9;
            d.targetScale = 0.85;
            d.isParkedStar = false;
          }
        };

        placeCheersGlass(leftX, glassY, tilt, 0);
        placeCheersGlass(rightX, glassY, -tilt, 0.35);

        // Radiant Cheers starburst rays from the clink point
        const clinkX = cx;
        const clinkY = cy - s * 0.4 + toastLiftY;
        const sparkDrones = sim.drones.length - idx;
        const clinkProgress = clamp((cueProgress - 0.34) / 0.66, 0, 1);

        for (let k = 0; k < sparkDrones && idx < sim.drones.length; k++, idx++) {
          const d = sim.drones[idx];
          if (clinkProgress > 0) {
            const rayCount = 9;
            const rayIdx = k % rayCount;
            const baseAngle = -Math.PI * 0.92 + (rayIdx / (rayCount - 1)) * Math.PI * 0.84;
            const distFrac = 0.22 + ((Math.floor(k / rayCount) % 8) / 8) * 0.78;
            const expand = Math.sin(Math.min(1, clinkProgress * 1.2) * Math.PI * 0.5);
            const r = s * 0.85 * distFrac * expand;
            d.tx = clinkX + Math.cos(baseAngle) * r;
            d.ty = clinkY + Math.sin(baseAngle) * r;
            d.targetColor =
              sim.theme === 'gold'
                ? { r: 255, g: 242, b: 175 }
                : getThemeColor(sim.theme, rayIdx / rayCount, cue.id);
            d.targetAlpha = 0.95 * (1 - clinkProgress * 0.3);
            d.targetScale = 0.95;
            d.isParkedStar = false;
          } else {
            d.tx = d.parkedX;
            d.ty = d.parkedY;
            d.targetAlpha = 0.24;
            d.targetScale = 0.55;
            d.isParkedStar = true;
          }
        }
      } else if (cue.id === 'finale-burst') {
        const cx = w * 0.5;
        const cy = h * 0.4;
        const maxR = Math.min(w, h) * 0.44;
        const expand = Math.pow(Math.min(1, cueProgress * 1.35), 0.65);

        sim.drones.forEach((d, idx) => {
          const seed = sim.burstSeeds[idx];
          const r = maxR * seed.speed * expand;
          const droop = Math.pow(cueProgress, 2) * h * 0.08;
          d.tx = cx + Math.cos(seed.angle) * r;
          d.ty = cy + Math.sin(seed.angle) * r + droop;
          d.targetColor = getThemeColor(sim.theme, (seed.t + cueProgress * 0.35) % 1, cue.id);
          d.targetAlpha = 0.98;
          d.targetScale = 1.08;
          d.isParkedStar = false;
        });

        // Staggered firework rockets during finale
        const waveIndex = Math.floor(cueElapsed / 0.85);
        if (waveIndex > sim.finaleBurstWave && sim.isPlaying) {
          sim.finaleBurstWave = waveIndex;
          spawnFireworkRocket();
          if (Math.random() < 0.6) {
            spawnFireworkRocket();
          }
        }
      } else if (cue.id === 'finale-regroup') {
        const waveIndex = Math.floor(cueElapsed / 1.7);
        if (waveIndex > sim.finaleBurstWave && sim.isPlaying && cueProgress < 0.78) {
          sim.finaleBurstWave = waveIndex;
          // Flank celebratory rockets on left & right sides
          spawnFireworkRocket(Math.random() < 0.5 ? 0.12 + Math.random() * 0.14 : 0.74 + Math.random() * 0.14, 0.2 + Math.random() * 0.18);
        }
      }

      // Compute end screen fade factor
      let nextEndOpacity = 0;
      if (cue.id === 'landing') {
        nextEndOpacity = clamp((cueProgress - 0.35) / 0.65, 0, 1);
      } else if (cue.id === 'end') {
        nextEndOpacity = 1;
      }

      // ----------------------------------------------------------------------
      // RENDER SKY BACKGROUND
      // ----------------------------------------------------------------------
      const skyGrad = ctx.createLinearGradient(0, 0, 0, h);
      skyGrad.addColorStop(0, '#02040c');
      skyGrad.addColorStop(0.58, '#071026');
      if (sim.theme === 'neon') {
        skyGrad.addColorStop(1, '#141236');
      } else {
        skyGrad.addColorStop(1, '#101b36');
      }
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, w, h);

      // Subtle horizon atmospheric glow
      const horizonGrad = ctx.createRadialGradient(w * 0.5, h * 0.92, 10, w * 0.5, h * 0.92, w * 0.65);
      horizonGrad.addColorStop(
        0,
        sim.theme === 'neon' ? 'rgba(56, 189, 248, 0.10)' : 'rgba(251, 191, 36, 0.08)'
      );
      horizonGrad.addColorStop(1, 'rgba(7, 16, 38, 0)');
      ctx.fillStyle = horizonGrad;
      ctx.fillRect(0, h * 0.45, w, h * 0.55);

      // Smoothly ramp weather intensities (snow fade & active wind strength)
      const targetSnowFade = sim.snowEnabled ? 1 : 0;
      sim.snowFade = lerp(sim.snowFade, targetSnowFade, 1 - Math.exp(-3.2 * dt));

      const targetWind = sim.windEnabled ? sim.windSpeed : 0;
      sim.windActiveLevel = lerp(sim.windActiveLevel, targetWind, 1 - Math.exp(-2.6 * dt));

      // Dynamic wind gust envelope (combines steady breeze with gentle swells)
      const timeSec = timestamp * 0.001;
      const windGust =
        0.72 +
        0.28 * Math.sin(timeSec * 0.62) +
        0.16 * Math.sin(timeSec * 1.48 + 1.1);
      const activeWind = sim.windActiveLevel;
      const windFlow = activeWind * windGust;

      // Twinkling background stars
      for (const star of sim.stars) {
        const twinkle = 0.55 + 0.45 * Math.sin(timeSec * star.speed + star.phase);
        const a = star.baseAlpha * twinkle;
        ctx.fillStyle = `rgba(${star.tint.r}, ${star.tint.g}, ${star.tint.b}, ${a.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(star.nx * w, star.ny * h, star.radius, 0, Math.PI * 2);
        ctx.fill();
      }

      // ----------------------------------------------------------------------
      // UPDATE & RENDER PARTICLE FIREWORKS
      // ----------------------------------------------------------------------
      if (sim.isPlaying) {
        for (let i = sim.rockets.length - 1; i >= 0; i--) {
          const r = sim.rockets[i];
          r.trail.push({ x: r.x, y: r.y });
          if (r.trail.length > 7) r.trail.shift();

          r.vx += windFlow * 34 * dt;
          r.vy += 220 * dt;
          r.x += r.vx * dt;
          r.y += r.vy * dt;

          if (r.y <= r.targetY || r.vy >= -25) {
            explodeFirework(r.x, r.y, r.color);
            sim.rockets.splice(i, 1);
          }
        }

        for (let i = sim.particles.length - 1; i >= 0; i--) {
          const p = sim.particles[i];
          p.trail.push({ x: p.x, y: p.y });
          if (p.trail.length > 5) p.trail.shift();

          const dragFactor = Math.pow(p.drag, dt * 60);
          p.vx = p.vx * dragFactor + windFlow * 48 * dt;
          p.vy = p.vy * dragFactor + p.gravity * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.alpha -= p.decay * dt;

          if (p.alpha <= 0.02) {
            sim.particles.splice(i, 1);
          }
        }
      }

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      for (const r of sim.rockets) {
        if (r.trail.length > 1) {
          ctx.beginPath();
          ctx.moveTo(r.trail[0].x, r.trail[0].y);
          for (let j = 1; j < r.trail.length; j++) {
            ctx.lineTo(r.trail[j].x, r.trail[j].y);
          }
          ctx.strokeStyle = `rgba(${r.color.r}, ${r.color.g}, ${r.color.b}, 0.55)`;
          ctx.lineWidth = 2;
          ctx.stroke();
        }
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(r.x, r.y, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }

      for (const p of sim.particles) {
        if (p.trail.length > 1) {
          ctx.beginPath();
          ctx.moveTo(p.trail[0].x, p.trail[0].y);
          for (let j = 1; j < p.trail.length; j++) {
            ctx.lineTo(p.trail[j].x, p.trail[j].y);
          }
          ctx.strokeStyle = `rgba(${p.color.r}, ${p.color.g}, ${p.color.b}, ${(p.alpha * 0.42).toFixed(3)})`;
          ctx.lineWidth = p.size * 0.9;
          ctx.stroke();
        }
        ctx.fillStyle = `rgba(${p.color.r}, ${p.color.g}, ${p.color.b}, ${(p.alpha * 0.35).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * 2.3, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = `rgba(255, 255, 255, ${(p.alpha * 0.9).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * 0.85, 0, Math.PI * 2);
        ctx.fill();
      }

      // ----------------------------------------------------------------------
      // UPDATE & RENDER DRONE FLEET (WITH WIND DRIFT & TURBULENCE)
      // ----------------------------------------------------------------------
      const frameScale = dt * 60;
      const cueMoveEasing = cue.id.startsWith('count-')
        ? Math.min(0.14, SHOW_CONFIG.moveEasing * 1.55)
        : cue.id === 'shape-wine-pour' || cue.id === 'shape-cheers'
          ? Math.min(0.13, SHOW_CONFIG.moveEasing * 1.45)
          : SHOW_CONFIG.moveEasing;
      const moveFactor = 1 - Math.pow(1 - cueMoveEasing, frameScale);
      const colorFactor = 1 - Math.pow(1 - SHOW_CONFIG.colorLerpSpeed, frameScale);
      const isGroundCue = cue.id === 'takeoff-rise' || cue.id === 'landing' || cue.id === 'end';
      const wobbleScale = cue.id === 'end' ? 0.15 : isGroundCue ? 0.55 : 1.0;
      const windSusceptibility = cue.id === 'end' ? 0.08 : isGroundCue ? 0.35 : 1.0;

      for (let i = 0; i < sim.drones.length; i++) {
        const d = sim.drones[i];

        if (sim.isPlaying) {
          d.trail.push({ x: d.x, y: d.y });
          if (d.trail.length > SHOW_CONFIG.trailLength) {
            d.trail.shift();
          }

          // Hovering wobble around target
          const hoverX = Math.sin(timeSec * d.freqX + d.phaseX) * SHOW_CONFIG.hoverAmplitude * wobbleScale;
          const hoverY = Math.cos(timeSec * d.freqY + d.phaseY) * SHOW_CONFIG.hoverAmplitude * wobbleScale;

          // Subtle per-drone wind drift & turbulent buffeting scaled by wind speed
          let windDriftX = 0;
          let turbX = 0;
          let turbY = 0;
          if (activeWind > 0.005) {
            const altitudeFactor = clamp(1 - d.ty / Math.max(1, h * 0.92), 0.15, 1.0);
            const shear = 0.65 + 0.55 * altitudeFactor;
            windDriftX = windFlow * SHOW_CONFIG.windMaxDrift * shear * windSusceptibility;

            // Spatially varying eddies so adjacent drones experience distinct turbulence
            const eddyWaveX =
              Math.sin(timeSec * (2.4 + d.freqX * 0.8) + d.y * 0.014 + d.phaseX) * 0.65 +
              Math.sin(timeSec * 4.3 + d.x * 0.011 + d.phaseY) * 0.35;
            const eddyWaveY =
              Math.cos(timeSec * (2.7 + d.freqY * 0.85) + d.x * 0.013 + d.phaseY) * 0.65 +
              Math.cos(timeSec * 3.9 + d.y * 0.016 + d.phaseX) * 0.35;

            const turbAmp = activeWind * SHOW_CONFIG.windMaxTurbulence * shear * windSusceptibility;
            turbX = eddyWaveX * turbAmp;
            turbY = eddyWaveY * turbAmp * 0.72;
          }

          const destX = d.tx + hoverX + windDriftX + turbX;
          const destY = d.ty + hoverY + turbY;

          // Smooth damped spring-like motion
          d.vx = d.vx * 0.72 + (destX - d.x) * moveFactor * 0.42;
          d.vy = d.vy * 0.72 + (destY - d.y) * moveFactor * 0.42;
          d.x += d.vx + (destX - d.x) * moveFactor * 0.65;
          d.y += d.vy + (destY - d.y) * moveFactor * 0.65;

          d.color = lerpColor(d.color, d.targetColor, colorFactor);
          d.alpha = lerp(d.alpha, d.targetAlpha, colorFactor);
          d.scale = lerp(d.scale, d.targetScale, colorFactor);
        }

        const r = Math.round(d.color.r);
        const g = Math.round(d.color.g);
        const b = Math.round(d.color.b);
        const twinkleMod = d.isParkedStar ? 0.65 + 0.35 * Math.sin(timeSec * 1.8 + d.phaseX) : 1;
        const alpha = clamp(d.alpha * twinkleMod, 0, 1);
        const coreR = SHOW_CONFIG.droneRadius * d.scale * (w < 640 ? 0.85 : 1);

        // Short fading motion trail (only visible when drone is moving)
        const speedSq = d.vx * d.vx + d.vy * d.vy;
        if (!d.isParkedStar && speedSq > 0.16 && d.trail.length > 1) {
          for (let j = 1; j < d.trail.length; j++) {
            const p0 = d.trail[j - 1];
            const p1 = d.trail[j];
            const trailRatio = j / d.trail.length;
            ctx.beginPath();
            ctx.moveTo(p0.x, p0.y);
            ctx.lineTo(p1.x, p1.y);
            ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, ${(alpha * trailRatio * 0.36).toFixed(3)})`;
            ctx.lineWidth = Math.max(0.8, coreR * 0.85 * trailRatio);
            ctx.stroke();
          }
        }

        // Soft outer bloom
        ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${(alpha * 0.14).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(d.x, d.y, coreR * 4.4, 0, Math.PI * 2);
        ctx.fill();

        // Mid colored halo
        ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${(alpha * 0.42).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(d.x, d.y, coreR * 2.1, 0, Math.PI * 2);
        ctx.fill();

        // Crisp luminous core
        ctx.fillStyle = `rgba(${Math.min(255, r + 90)}, ${Math.min(255, g + 90)}, ${Math.min(255, b + 90)}, ${(alpha * 0.96).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(d.x, d.y, coreR * 0.95, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();

      // ----------------------------------------------------------------------
      // ATMOSPHERIC SNOWFALL OVERLAY (DRIVEN BY WIND)
      // ----------------------------------------------------------------------
      if (sim.snowFade > 0.01) {
        const windPushX = windFlow * 165;
        for (const flake of sim.snowflakes) {
          if (sim.isPlaying) {
            const swayX = Math.sin(timeSec * flake.swayFreq + flake.swayPhase) * flake.swayAmp;
            flake.x += (swayX + windPushX * flake.depth) * dt;
            flake.y += flake.fallSpeed * (1 + activeWind * 0.25) * dt;

            if (flake.y > h + 8) {
              flake.y = -8;
              flake.x = Math.random() * w;
            }
            if (flake.x > w + 8) {
              flake.x = -8;
            } else if (flake.x < -8) {
              flake.x = w + 8;
            }
          }

          const a = flake.alpha * sim.snowFade;
          ctx.fillStyle = `rgba(226, 240, 255, ${a.toFixed(3)})`;
          ctx.beginPath();
          if (windPushX > 35) {
            const streak = Math.min(4.5, (windPushX * flake.depth) / 48);
            ctx.ellipse(flake.x, flake.y, flake.radius + streak * 0.45, flake.radius * 0.82, 0.28, 0, Math.PI * 2);
          } else {
            ctx.arc(flake.x, flake.y, flake.radius, 0, Math.PI * 2);
          }
          ctx.fill();
        }
      }

      // ----------------------------------------------------------------------
      // FAINT CITY SKYLINE SILHOUETTE
      // ----------------------------------------------------------------------
      const groundY = h * 0.905;
      for (const layer of [0, 1] as const) {
        ctx.fillStyle = layer === 0 ? '#050a18' : '#03060f';
        for (const b of sim.buildings) {
          if (b.layer !== layer) continue;
          const bx = b.nx * w;
          const bw = b.nw * w;
          const bh = b.nh * h;
          const by = groundY - bh;

          ctx.fillRect(bx, by, bw, bh + h * 0.12);

          if (b.hasSpire) {
            ctx.fillRect(bx + bw * 0.47, by - h * 0.028, Math.max(1.5, bw * 0.06), h * 0.03);
            if (b.hasBeacon) {
              const beaconPulse = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(timeSec * 2.2 + bx));
              ctx.fillStyle = `rgba(248, 113, 113, ${beaconPulse.toFixed(2)})`;
              ctx.beginPath();
              ctx.arc(bx + bw * 0.5, by - h * 0.03, 1.4, 0, Math.PI * 2);
              ctx.fill();
              ctx.fillStyle = layer === 0 ? '#050a18' : '#03060f';
            }
          }

          // Subtle distant lit windows
          if (b.windows.length > 0) {
            const winW = Math.max(1.2, bw * 0.12);
            const winH = Math.max(1.5, bh * 0.025);
            for (const win of b.windows) {
              ctx.fillStyle = win.warm
                ? 'rgba(253, 224, 155, 0.16)'
                : 'rgba(186, 220, 255, 0.12)';
              ctx.fillRect(bx + win.rx * bw, by + win.ry * bh, winW, winH);
            }
            ctx.fillStyle = layer === 0 ? '#050a18' : '#03060f';
          }
        }
      }

      // Ground dark shelf & subtle waterfront sheen
      const groundGrad = ctx.createLinearGradient(0, groundY, 0, h);
      groundGrad.addColorStop(0, '#02050d');
      groundGrad.addColorStop(1, '#010308');
      ctx.fillStyle = groundGrad;
      ctx.fillRect(0, groundY, w, h - groundY);

      // Periodic lightweight React UI state sync (~12fps is plenty for timer & caption)
      uiSyncAccumulator += dt;
      if (uiSyncAccumulator > 0.08) {
        uiSyncAccumulator = 0;
        setCurrentTime(sim.showTime);
        setCurrentCueLabel(cue.label);
        setEndOpacity(nextEndOpacity);
      }
    };

    rafId = requestAnimationFrame(frame);

    return () => {
      fontsCancelled = true;
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointerdown', handleFirstInteraction);
      window.removeEventListener('keydown', handleFirstInteraction);
      canvas.removeEventListener('pointerdown', handleCanvasPointer);
      audio.dispose();
    };
  }, []);

  const handleTogglePlay = () => {
    const running = audioRef.current?.unlock();
    if (running) setAudioUnlocked(true);

    // If show finished, restart cleanly on Play
    if (simRef.current.showTime >= TIMELINE.totalDuration - 0.1) {
      simRef.current.showTime = 0;
      simRef.current.lastCueId = null;
      simRef.current.rockets = [];
      simRef.current.particles = [];
      setIsPlaying(true);
      return;
    }
    setIsPlaying((prev) => !prev);
  };

  const handleRestart = (overrideMsg?: string) => {
    const running = audioRef.current?.unlock();
    if (running) setAudioUnlocked(true);

    const sim = simRef.current;
    if (overrideMsg !== undefined) {
      const cleaned = overrideMsg.trim() || SHOW_CONFIG.defaultMessage;
      setActiveMessage(cleaned);
      sim.message = cleaned;
      sim.cachedTargets.clear();
    }

    sim.showTime = 0;
    sim.lastCueId = null;
    sim.finaleBurstWave = 0;
    sim.rockets = [];
    sim.particles = [];
    setCurrentTime(0);
    setEndOpacity(0);
    setIsPlaying(true);
  };

  const handleToggleMute = () => {
    const running = audioRef.current?.unlock();
    if (running) setAudioUnlocked(true);
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    audioRef.current?.setMuted(nextMuted);
  };

  const handleApplyMessage = (e: React.FormEvent) => {
    e.preventDefault();
    handleRestart(draftMessage);
  };

  const handleScrub = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = clamp((e.clientX - rect.left) / Math.max(1, rect.width), 0, 1);
    const targetSec = ratio * TIMELINE.totalDuration;
    simRef.current.showTime = targetSec;
    simRef.current.lastCueId = null;
    simRef.current.rockets = [];
    simRef.current.particles = [];
    setCurrentTime(targetSec);
  };

  const progressPct = clamp((currentTime / TIMELINE.totalDuration) * 100, 0, 100);

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#030612] select-none">
      {/* Full-Viewport Drone Show Canvas */}
      <canvas
        ref={canvasRef}
        className="block w-full h-full cursor-crosshair"
        aria-label="New Year 2027 Drone Light Show Canvas"
      />

      {/* Top Subtle Header: Title, Active Act, and Scrubbable Timeline */}
      <header className="pointer-events-none absolute top-0 left-0 right-0 z-10 flex items-center justify-between gap-4 px-4 py-3 sm:px-6 sm:py-4">
        <div className="flex items-baseline gap-3 min-w-0">
          <h1 className="font-display text-lg sm:text-xl font-semibold tracking-wide text-slate-100 whitespace-nowrap">
            New Year 2027
          </h1>
          <span className="text-slate-500 hidden sm:inline" aria-hidden="true">
            ·
          </span>
          <span className="text-xs sm:text-sm text-slate-300/85 truncate hidden sm:inline">
            {currentCueLabel}
          </span>
        </div>

        <div className="pointer-events-auto flex items-center gap-3 shrink-0">
          <span className="font-mono-tabular text-xs text-slate-300/85">
            {formatTime(currentTime)} / {formatTime(TIMELINE.totalDuration)}
          </span>
          <div
            role="slider"
            tabIndex={0}
            aria-label="Show timeline"
            aria-valuemin={0}
            aria-valuemax={Math.round(TIMELINE.totalDuration)}
            aria-valuenow={Math.round(currentTime)}
            onClick={handleScrub}
            onKeyDown={(e) => {
              if (e.key === 'ArrowRight') {
                simRef.current.showTime = Math.min(TIMELINE.totalDuration, simRef.current.showTime + 3);
                simRef.current.lastCueId = null;
              } else if (e.key === 'ArrowLeft') {
                simRef.current.showTime = Math.max(0, simRef.current.showTime - 3);
                simRef.current.lastCueId = null;
              }
            }}
            className="w-24 sm:w-36 h-2 rounded-full bg-white/10 cursor-pointer overflow-hidden focus-visible:outline-2 focus-visible:outline-amber-300"
          >
            <div
              className="h-full bg-amber-300/90 transition-[width] duration-75"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      </header>

      {/* End Screen Fade-In Closing Message */}
      {endOpacity > 0.02 && (
        <div
          className="pointer-events-none absolute inset-x-0 top-[30%] z-10 flex flex-col items-center justify-center px-6 text-center transition-opacity duration-500"
          style={{ opacity: endOpacity }}
        >
          <p className="font-display text-3xl sm:text-5xl font-medium tracking-wide text-amber-100 max-w-2xl leading-tight text-balance drop-shadow-[0_4px_24px_rgba(251,191,36,0.28)]">
            {SHOW_CONFIG.endScreenMessage}{' '}
            <span className="block mt-2 font-bold italic tracking-wider text-amber-200">
              {SHOW_CONFIG.endRecipientName}!
            </span>
          </p>
          <button
            type="button"
            onClick={() => handleRestart()}
            className="pointer-events-auto mt-6 inline-flex items-center gap-2 rounded-lg border border-amber-200/25 bg-slate-950/75 px-5 py-2.5 text-sm font-medium text-amber-100 backdrop-blur-md transition-colors hover:bg-amber-300/15 focus-visible:outline-2 focus-visible:outline-amber-300 whitespace-nowrap"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Replay Show</span>
          </button>
        </div>
      )}

      {/* Minimal Bottom Control Bar */}
      <div className="absolute bottom-3 inset-x-3 sm:bottom-5 sm:inset-x-6 z-20 flex justify-center pointer-events-none">
        <div className="pointer-events-auto w-full max-w-5xl rounded-xl border border-white/12 bg-slate-950/75 px-3 py-2 sm:px-4 sm:py-2.5 backdrop-blur-md shadow-2xl">
          <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-2.5">
            {/* Playback & Audio Controls */}
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleTogglePlay}
                aria-label={isPlaying ? 'Pause show' : 'Play show'}
                className="inline-flex h-10 min-w-[40px] items-center justify-center gap-1.5 rounded-lg bg-amber-400/95 px-3 text-xs sm:text-sm font-semibold text-slate-950 transition-colors hover:bg-amber-300 focus-visible:outline-2 focus-visible:outline-amber-200 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                <span>{isPlaying ? 'Pause' : currentTime >= TIMELINE.totalDuration - 0.1 ? 'Replay' : 'Play'}</span>
              </button>

              <button
                type="button"
                onClick={() => handleRestart()}
                aria-label="Restart show"
                className="inline-flex h-10 min-w-[40px] items-center justify-center gap-1.5 rounded-lg border border-white/12 bg-white/5 px-2.5 sm:px-3 text-xs sm:text-sm font-medium text-slate-200 transition-colors hover:bg-white/12 focus-visible:outline-2 focus-visible:outline-amber-300 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span className="hidden lg:inline">Restart</span>
              </button>

              <button
                type="button"
                onClick={handleToggleMute}
                aria-label={isMuted ? 'Unmute audio' : 'Mute audio'}
                title={!audioUnlocked && !isMuted ? 'Click to enable synthesized music & firework sound' : undefined}
                className={`inline-flex h-10 min-w-[40px] items-center justify-center gap-1.5 rounded-lg border px-2.5 sm:px-3 text-xs sm:text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-amber-300 whitespace-nowrap shrink-0 cursor-pointer ${
                  isMuted
                    ? 'border-white/12 bg-white/5 text-slate-400 hover:bg-white/10 hover:text-slate-200'
                    : 'border-white/15 bg-white/8 text-slate-100 hover:bg-white/14'
                }`}
              >
                {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                <span className="hidden xl:inline">
                  {isMuted ? 'Muted' : audioUnlocked ? 'Sound' : 'Enable Sound'}
                </span>
              </button>
            </div>

            {/* Color Theme Selector */}
            <div
              role="group"
              aria-label="Drone color theme"
              className="flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 p-1 shrink-0"
            >
              {(['gold', 'neon', 'rainbow'] as const).map((option) => {
                const active = theme === option;
                const label = option.charAt(0).toUpperCase() + option.slice(1);
                return (
                  <button
                    key={option}
                    type="button"
                    onClick={() => setTheme(option)}
                    className={`h-8 px-2.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-300 ${
                      active
                        ? 'bg-white/16 text-white shadow-sm'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>

            {/* Weather Effects Toggle (Snow & Wind + Wind Speed) */}
            <div
              role="group"
              aria-label="Weather effects"
              className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 p-1 shrink-0"
            >
              <button
                type="button"
                aria-pressed={snowEnabled}
                onClick={() => setSnowEnabled((prev) => !prev)}
                className={`inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-300 ${
                  snowEnabled
                    ? 'bg-sky-400/22 text-sky-100 border border-sky-300/35'
                    : 'text-slate-400 hover:text-slate-200 border border-transparent'
                }`}
              >
                <Snowflake className="w-3.5 h-3.5" />
                <span>Snow</span>
              </button>

              <button
                type="button"
                aria-pressed={windEnabled}
                onClick={() => {
                  audioRef.current?.unlock();
                  setWindEnabled((prev) => !prev);
                }}
                className={`inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-300 ${
                  windEnabled
                    ? 'bg-teal-400/20 text-teal-100 border border-teal-300/35'
                    : 'text-slate-400 hover:text-slate-200 border border-transparent'
                }`}
              >
                <Wind className="w-3.5 h-3.5" />
                <span>Wind</span>
              </button>

              {windEnabled && (
                <label className="flex items-center gap-2 pl-1.5 pr-2 text-xs text-slate-300 whitespace-nowrap shrink-0">
                  <span className="sr-only">Wind Speed</span>
                  <input
                    type="range"
                    min={0.15}
                    max={1}
                    step={0.05}
                    value={windSpeed}
                    onChange={(e) => setWindSpeed(Number(e.target.value))}
                    aria-label="Wind speed"
                    className="w-16 sm:w-20 accent-teal-300 cursor-pointer"
                  />
                  <span className="font-mono-tabular text-[11px] text-teal-200/90 w-9 text-right">
                    {Math.round(windSpeed * 25)} kt
                  </span>
                </label>
              )}
            </div>

            {/* Custom Message Input + Replay */}
            <form
              onSubmit={handleApplyMessage}
              className="flex items-center gap-1.5 flex-1 min-w-[210px] sm:max-w-[270px]"
            >
              <input
                type="text"
                value={draftMessage}
                onChange={(e) => setDraftMessage(e.target.value)}
                maxLength={42}
                placeholder="Happy New Year, Rahul!"
                aria-label="Custom greeting message"
                className="h-10 w-full min-w-0 rounded-lg border border-white/12 bg-slate-900/80 px-3 text-xs sm:text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-300/60 focus:outline-none"
              />
              <button
                type="submit"
                className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-amber-300/30 bg-amber-400/15 px-3 text-xs sm:text-sm font-medium text-amber-200 transition-colors hover:bg-amber-400/25 focus-visible:outline-2 focus-visible:outline-amber-300 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Replay</span>
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
