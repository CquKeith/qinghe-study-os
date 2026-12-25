import type { AmbientSoundType } from '../types';

export interface AmbientAudioState {
  mode: AmbientSoundType;
  volume: number;
  isPlaying: boolean;
}

export interface AmbientSoundOption {
  mode: AmbientSoundType;
  label: string;
  shortLabel: string;
  description: string;
}

export const AMBIENT_SOUND_OPTIONS: AmbientSoundOption[] = [
  {
    mode: 'off',
    label: '静音关闭',
    shortLabel: '静音',
    description: '关闭环境白噪音，保持纯静默学习',
  },
  {
    mode: 'rain',
    label: '微雨自习室',
    shortLabel: '微雨',
    description: '粉红噪声雨幕 + 柔和随机雨滴轻叩',
  },
  {
    mode: 'library',
    label: '南大图书馆',
    shortLabel: '图书馆',
    description: '温暖低通布朗环境底噪，屏蔽环境突兀杂音',
  },
  {
    mode: 'forest',
    label: '林间松风',
    shortLabel: '松风',
    description: '带通呼吸感轻风 + 极低增益自然泛音',
  },
  {
    mode: 'alpha',
    label: 'α波专注脑波',
    shortLabel: 'α波',
    description: '10Hz 温和双耳节拍与低频稳态调制，助于数学深度推演',
  },
];

interface ActiveSceneGraph {
  busGain: GainNode;
  sources: AudioScheduledSourceNode[];
  nodes: AudioNode[];
  timers: Array<ReturnType<typeof setTimeout>>;
  disposed: boolean;
}

const FADE_IN_SECONDS = 0.45;
const FADE_OUT_SECONDS = 0.35;
const MAX_SAFE_GAIN = 0.42; // Keep master ceiling gentle & ear-safe for multi-hour Kaoyan study

function clampVolume(v: number): number {
  if (!Number.isFinite(v)) return 0.45;
  return Math.max(0, Math.min(1, v));
}

function getAudioContextCtor(): typeof AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (typeof AudioContext !== 'undefined') return AudioContext;
  const win = window as unknown as { webkitAudioContext?: typeof AudioContext };
  return win.webkitAudioContext || null;
}

/**
 * Pure Web Audio API offline procedural ambient soundscape engine.
 * Zero external network URLs or media files — 100% deterministic local synthesis.
 */
export class AmbientAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private activeGraph: ActiveSceneGraph | null = null;
  private mode: AmbientSoundType = 'off';
  private volume = 0.45;

  private pinkBuffer: AudioBuffer | null = null;
  private brownBuffer: AudioBuffer | null = null;
  private whiteBuffer: AudioBuffer | null = null;

  public getState(): AmbientAudioState {
    return {
      mode: this.mode,
      volume: this.volume,
      isPlaying: this.mode !== 'off' && this.activeGraph !== null,
    };
  }

  public play(mode: AmbientSoundType, volume?: number): void {
    if (typeof volume === 'number') {
      this.volume = clampVolume(volume);
    }

    if (mode === 'off') {
      this.stop();
      return;
    }

    // If same mode is already running, simply ramp volume smoothly and ensure context resumed
    if (this.mode === mode && this.activeGraph && !this.activeGraph.disposed) {
      this.resumeContextSafely();
      this.applyMasterVolume(this.volume);
      return;
    }

    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) {
      this.mode = mode;
      return;
    }

    this.resumeContextSafely();

    // Gracefully crossfade out any previous scene without pops/clicks
    if (this.activeGraph) {
      this.fadeOutAndDispose(this.activeGraph);
      this.activeGraph = null;
    }

    this.mode = mode;
    this.applyMasterVolume(this.volume);

    const graph = this.buildScene(ctx, this.masterGain, mode);
    this.activeGraph = graph;

    // Smooth linear fade-in
    const now = ctx.currentTime;
    graph.busGain.gain.cancelScheduledValues(now);
    graph.busGain.gain.setValueAtTime(0.0001, now);
    graph.busGain.gain.linearRampToValueAtTime(1.0, now + FADE_IN_SECONDS);
  }

  public setVolume(volume: number): void {
    this.volume = clampVolume(volume);
    this.applyMasterVolume(this.volume);
  }

  public stop(): void {
    this.mode = 'off';
    if (this.activeGraph) {
      this.fadeOutAndDispose(this.activeGraph);
      this.activeGraph = null;
    }
  }

  private ensureContext(): AudioContext | null {
    if (this.ctx && this.ctx.state !== 'closed') {
      return this.ctx;
    }
    const Ctor = getAudioContextCtor();
    if (!Ctor) return null;

    try {
      const ctx = new Ctor();
      const master = ctx.createGain();
      master.gain.setValueAtTime(this.volume * MAX_SAFE_GAIN, ctx.currentTime);
      master.connect(ctx.destination);
      this.ctx = ctx;
      this.masterGain = master;
      return ctx;
    } catch {
      return null;
    }
  }

  private resumeContextSafely(): void {
    if (!this.ctx) return;
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {
        // Autoplay policy may block until next user gesture; ignore gracefully
      });
    }
  }

  private applyMasterVolume(vol: number): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const target = clampVolume(vol) * MAX_SAFE_GAIN;
    try {
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, now);
      this.masterGain.gain.linearRampToValueAtTime(target, now + 0.08);
    } catch {
      this.masterGain.gain.value = target;
    }
  }

  private fadeOutAndDispose(graph: ActiveSceneGraph): void {
    if (graph.disposed) return;
    graph.disposed = true;
    for (const timer of graph.timers) {
      clearTimeout(timer);
    }
    graph.timers = [];

    const ctx = this.ctx;
    if (!ctx) {
      this.teardownGraphNodes(graph);
      return;
    }

    const now = ctx.currentTime;
    try {
      graph.busGain.gain.cancelScheduledValues(now);
      graph.busGain.gain.setValueAtTime(graph.busGain.gain.value, now);
      graph.busGain.gain.linearRampToValueAtTime(0.0001, now + FADE_OUT_SECONDS);
    } catch {
      // Ignore scheduling errors
    }

    setTimeout(() => {
      this.teardownGraphNodes(graph);
    }, Math.ceil((FADE_OUT_SECONDS + 0.08) * 1000));
  }

  private teardownGraphNodes(graph: ActiveSceneGraph): void {
    for (const src of graph.sources) {
      try {
        src.stop();
      } catch {
        // Already stopped
      }
      try {
        src.disconnect();
      } catch {
        // Ignore
      }
    }
    for (const node of graph.nodes) {
      try {
        node.disconnect();
      } catch {
        // Ignore
      }
    }
    try {
      graph.busGain.disconnect();
    } catch {
      // Ignore
    }
    graph.sources = [];
    graph.nodes = [];
  }

  private getPinkNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.pinkBuffer && this.pinkBuffer.sampleRate === ctx.sampleRate) {
      return this.pinkBuffer;
    }
    const durationSec = 5;
    const length = Math.floor(ctx.sampleRate * durationSec);
    const buffer = ctx.createBuffer(2, length, ctx.sampleRate);

    // Paul Kellet's refined 7-stage pink noise filter per channel (loop-smoothed at edges)
    for (let ch = 0; ch < 2; ch += 1) {
      const data = buffer.getChannelData(ch);
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      let b3 = 0;
      let b4 = 0;
      let b5 = 0;
      let b6 = 0;
      for (let i = 0; i < length; i += 1) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.065;
        b6 = white * 0.115926;
      }
      this.applyLoopCrossfade(data, Math.floor(ctx.sampleRate * 0.08));
    }

    this.pinkBuffer = buffer;
    return buffer;
  }

  private getBrownNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.brownBuffer && this.brownBuffer.sampleRate === ctx.sampleRate) {
      return this.brownBuffer;
    }
    const durationSec = 6;
    const length = Math.floor(ctx.sampleRate * durationSec);
    const buffer = ctx.createBuffer(2, length, ctx.sampleRate);

    for (let ch = 0; ch < 2; ch += 1) {
      const data = buffer.getChannelData(ch);
      let lastOut = 0;
      for (let i = 0; i < length; i += 1) {
        const white = Math.random() * 2 - 1;
        lastOut = (lastOut + 0.02 * white) / 1.02;
        data[i] = Math.max(-1, Math.min(1, lastOut * 2.8));
      }
      this.applyLoopCrossfade(data, Math.floor(ctx.sampleRate * 0.1));
    }

    this.brownBuffer = buffer;
    return buffer;
  }

  private getWhiteNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.whiteBuffer && this.whiteBuffer.sampleRate === ctx.sampleRate) {
      return this.whiteBuffer;
    }
    const durationSec = 4;
    const length = Math.floor(ctx.sampleRate * durationSec);
    const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch += 1) {
      const data = buffer.getChannelData(ch);
      for (let i = 0; i < length; i += 1) {
        data[i] = (Math.random() * 2 - 1) * 0.35;
      }
      this.applyLoopCrossfade(data, Math.floor(ctx.sampleRate * 0.05));
    }
    this.whiteBuffer = buffer;
    return buffer;
  }

  private applyLoopCrossfade(data: Float32Array, fadeSamples: number): void {
    const n = Math.min(fadeSamples, Math.floor(data.length / 4));
    for (let i = 0; i < n; i += 1) {
      const t = i / n;
      const tailIdx = data.length - n + i;
      const blended = data[i] * t + data[tailIdx] * (1 - t);
      data[i] = blended;
      data[tailIdx] = blended;
    }
  }

  private buildScene(
    ctx: AudioContext,
    destination: AudioNode,
    mode: Exclude<AmbientSoundType, 'off'>
  ): ActiveSceneGraph {
    const busGain = ctx.createGain();
    busGain.gain.setValueAtTime(0.0001, ctx.currentTime);
    busGain.connect(destination);

    const graph: ActiveSceneGraph = {
      busGain,
      sources: [],
      nodes: [],
      timers: [],
      disposed: false,
    };

    if (mode === 'rain') {
      this.buildRainScene(ctx, graph);
    } else if (mode === 'library') {
      this.buildLibraryScene(ctx, graph);
    } else if (mode === 'forest') {
      this.buildForestScene(ctx, graph);
    } else if (mode === 'alpha') {
      this.buildAlphaScene(ctx, graph);
    }

    return graph;
  }

  /**
   * Rain: Filtered pink noise rain bed + gentle slow rainfall density swell +
   * soft stochastic raindrop resonant taps.
   */
  private buildRainScene(ctx: AudioContext, graph: ActiveSceneGraph): void {
    const bedSource = ctx.createBufferSource();
    bedSource.buffer = this.getPinkNoiseBuffer(ctx);
    bedSource.loop = true;

    const highPass = ctx.createBiquadFilter();
    highPass.type = 'highpass';
    highPass.frequency.value = 180;

    const lowPass = ctx.createBiquadFilter();
    lowPass.type = 'lowpass';
    lowPass.frequency.value = 2100;
    lowPass.Q.value = 0.65;

    const bedGain = ctx.createGain();
    bedGain.gain.value = 0.72;

    // Gentle swell LFO so the rain breathes naturally
    const swellLfo = ctx.createOscillator();
    swellLfo.type = 'sine';
    swellLfo.frequency.value = 0.07;
    const swellDepth = ctx.createGain();
    swellDepth.gain.value = 320;
    swellLfo.connect(swellDepth);
    swellDepth.connect(lowPass.frequency);

    bedSource.connect(highPass);
    highPass.connect(lowPass);
    lowPass.connect(bedGain);
    bedGain.connect(graph.busGain);

    bedSource.start();
    swellLfo.start();
    graph.sources.push(bedSource, swellLfo);
    graph.nodes.push(highPass, lowPass, bedGain, swellDepth);

    // Subtle stochastic droplet pops (soft high-Q filtered pings)
    const scheduleDroplet = () => {
      if (graph.disposed || !this.ctx || this.ctx.state !== 'running') {
        if (!graph.disposed) {
          const retry = setTimeout(scheduleDroplet, 600);
          graph.timers.push(retry);
        }
        return;
      }

      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      const filter = ctx.createBiquadFilter();

      const baseFreq = 950 + Math.random() * 1450;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseFreq, now);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.38, now + 0.055);

      filter.type = 'bandpass';
      filter.frequency.value = baseFreq * 1.1;
      filter.Q.value = 2.2;

      const peak = 0.02 + Math.random() * 0.032;
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(peak, now + 0.007);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 0.075);

      osc.connect(filter);
      filter.connect(env);

      if (typeof ctx.createStereoPanner === 'function') {
        const panner = ctx.createStereoPanner();
        panner.pan.value = (Math.random() * 2 - 1) * 0.72;
        env.connect(panner);
        panner.connect(graph.busGain);
      } else {
        env.connect(graph.busGain);
      }

      osc.start(now);
      osc.stop(now + 0.09);

      const nextDelayMs = 190 + Math.random() * 680;
      const timer = setTimeout(scheduleDroplet, nextDelayMs);
      graph.timers.push(timer);
    };

    const initialTimer = setTimeout(scheduleDroplet, 300);
    graph.timers.push(initialTimer);
  }

  /**
   * Library: Warm low-pass brownian room tone + ultra-soft paper/air ambience.
   */
  private buildLibraryScene(ctx: AudioContext, graph: ActiveSceneGraph): void {
    const brownSrc = ctx.createBufferSource();
    brownSrc.buffer = this.getBrownNoiseBuffer(ctx);
    brownSrc.loop = true;

    const lowPass = ctx.createBiquadFilter();
    lowPass.type = 'lowpass';
    lowPass.frequency.value = 260;
    lowPass.Q.value = 0.7;

    const warmShelf = ctx.createBiquadFilter();
    warmShelf.type = 'lowshelf';
    warmShelf.frequency.value = 140;
    warmShelf.gain.value = 3.5;

    const roomGain = ctx.createGain();
    roomGain.gain.value = 0.82;

    brownSrc.connect(lowPass);
    lowPass.connect(warmShelf);
    warmShelf.connect(roomGain);
    roomGain.connect(graph.busGain);

    // Subtle soft-air pink layer for realistic study room warmth
    const airSrc = ctx.createBufferSource();
    airSrc.buffer = this.getPinkNoiseBuffer(ctx);
    airSrc.loop = true;

    const airFilter = ctx.createBiquadFilter();
    airFilter.type = 'bandpass';
    airFilter.frequency.value = 520;
    airFilter.Q.value = 0.8;

    const airGain = ctx.createGain();
    airGain.gain.value = 0.14;

    airSrc.connect(airFilter);
    airFilter.connect(airGain);
    airGain.connect(graph.busGain);

    brownSrc.start();
    airSrc.start();

    graph.sources.push(brownSrc, airSrc);
    graph.nodes.push(lowPass, warmShelf, roomGain, airFilter, airGain);
  }

  /**
   * Forest: Band-passed gentle pine wind breeze modulated by slow LFO +
   * subtle warm harmonic shimmer pad at very low gain.
   */
  private buildForestScene(ctx: AudioContext, graph: ActiveSceneGraph): void {
    const windSrc = ctx.createBufferSource();
    windSrc.buffer = this.getWhiteNoiseBuffer(ctx);
    windSrc.loop = true;

    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 560;
    windFilter.Q.value = 1.65;

    const windGain = ctx.createGain();
    windGain.gain.value = 0.56;

    // Slow breathing breeze LFO
    const breezeLfo = ctx.createOscillator();
    breezeLfo.type = 'sine';
    breezeLfo.frequency.value = 0.095;
    const breezeDepth = ctx.createGain();
    breezeDepth.gain.value = 260;
    breezeLfo.connect(breezeDepth);
    breezeDepth.connect(windFilter.frequency);

    const ampLfo = ctx.createOscillator();
    ampLfo.type = 'sine';
    ampLfo.frequency.value = 0.06;
    const ampDepth = ctx.createGain();
    ampDepth.gain.value = 0.14;
    ampLfo.connect(ampDepth);
    ampDepth.connect(windGain.gain);

    windSrc.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(graph.busGain);

    windSrc.start();
    breezeLfo.start();
    ampLfo.start();

    graph.sources.push(windSrc, breezeLfo, ampLfo);
    graph.nodes.push(windFilter, windGain, breezeDepth, ampDepth);

    // Subtle botanical harmonic shimmer (warm fifth: D4 + A4 at ultra-low gain)
    const shimmerFreqs = [293.66, 440.0];
    shimmerFreqs.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;

      const oscGain = ctx.createGain();
      oscGain.gain.value = idx === 0 ? 0.022 : 0.015;

      const shimmerLfo = ctx.createOscillator();
      shimmerLfo.type = 'sine';
      shimmerLfo.frequency.value = 0.05 + idx * 0.023;
      const shimmerDepth = ctx.createGain();
      shimmerDepth.gain.value = 0.01;
      shimmerLfo.connect(shimmerDepth);
      shimmerDepth.connect(oscGain.gain);

      osc.connect(oscGain);
      oscGain.connect(graph.busGain);

      osc.start();
      shimmerLfo.start();
      graph.sources.push(osc, shimmerLfo);
      graph.nodes.push(oscGain, shimmerDepth);
    });
  }

  /**
   * Alpha Focus (10Hz): Soft 10Hz binaural beat (200Hz L / 210Hz R) +
   * gentle 10Hz-modulated warm sub-pad + faint brownian cushion so it sounds
   * calm and pleasant on both headphones and laptop speakers.
   */
  private buildAlphaScene(ctx: AudioContext, graph: ActiveSceneGraph): void {
    const leftOsc = ctx.createOscillator();
    leftOsc.type = 'sine';
    leftOsc.frequency.value = 200;

    const rightOsc = ctx.createOscillator();
    rightOsc.type = 'sine';
    rightOsc.frequency.value = 210; // 10Hz Alpha binaural differential

    const leftGain = ctx.createGain();
    leftGain.gain.value = 0.16;
    const rightGain = ctx.createGain();
    rightGain.gain.value = 0.16;

    const merger = ctx.createChannelMerger(2);
    leftOsc.connect(leftGain);
    rightOsc.connect(rightGain);
    leftGain.connect(merger, 0, 0);
    rightGain.connect(merger, 0, 1);

    const alphaFilter = ctx.createBiquadFilter();
    alphaFilter.type = 'lowpass';
    alphaFilter.frequency.value = 460;

    merger.connect(alphaFilter);
    alphaFilter.connect(graph.busGain);

    // Gentle 10Hz amplitude-modulated warm drone (effective even on speakers)
    const padOsc = ctx.createOscillator();
    padOsc.type = 'triangle';
    padOsc.frequency.value = 100;

    const padFilter = ctx.createBiquadFilter();
    padFilter.type = 'lowpass';
    padFilter.frequency.value = 220;

    const padGain = ctx.createGain();
    padGain.gain.value = 0.11;

    const amLfo = ctx.createOscillator();
    amLfo.type = 'sine';
    amLfo.frequency.value = 10;
    const amDepth = ctx.createGain();
    amDepth.gain.value = 0.028;
    amLfo.connect(amDepth);
    amDepth.connect(padGain.gain);

    padOsc.connect(padFilter);
    padFilter.connect(padGain);
    padGain.connect(graph.busGain);

    // Whisper-soft brownian floor to keep the sine hum cozy rather than clinical
    const cushionSrc = ctx.createBufferSource();
    cushionSrc.buffer = this.getBrownNoiseBuffer(ctx);
    cushionSrc.loop = true;

    const cushionFilter = ctx.createBiquadFilter();
    cushionFilter.type = 'lowpass';
    cushionFilter.frequency.value = 180;

    const cushionGain = ctx.createGain();
    cushionGain.gain.value = 0.18;

    cushionSrc.connect(cushionFilter);
    cushionFilter.connect(cushionGain);
    cushionGain.connect(graph.busGain);

    leftOsc.start();
    rightOsc.start();
    padOsc.start();
    amLfo.start();
    cushionSrc.start();

    graph.sources.push(leftOsc, rightOsc, padOsc, amLfo, cushionSrc);
    graph.nodes.push(
      leftGain,
      rightGain,
      merger,
      alphaFilter,
      padFilter,
      padGain,
      amDepth,
      cushionFilter,
      cushionGain
    );
  }
}

export const ambientAudioEngine = new AmbientAudioEngine();
