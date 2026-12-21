class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private muted = false;
  private tensionNodes: { oscs: OscillatorNode[]; gain: GainNode } | null = null;
  private tensionTimeout: number | null = null;
  private tensionAudio: HTMLAudioElement | null = null;
  private ambientAudio: HTMLAudioElement | null = null;
  private halftimeAudio: HTMLAudioElement | null = null;
  private customFiles: Record<string, string> = {};

  constructor() {
    this.loadCustomSounds();
  }

  async loadCustomSounds() {
    if (typeof window === 'undefined') return;
    try {
      const res = await fetch('/api/sounds-manifest');
      if (res.ok) {
        this.customFiles = await res.json();
      }
    } catch {
      // ignore
    }
  }

  private playCustomFile(
    key: string,
    opts: { loop?: boolean; volume?: number } = {}
  ): HTMLAudioElement | null {
    if (this.muted) return null;
    const filename = this.customFiles[key];
    if (!filename) return null;
    try {
      const audio = new Audio(`/api/sounds/${encodeURIComponent(filename)}`);
      audio.loop = Boolean(opts.loop);
      audio.volume = opts.volume ?? 0.9;
      audio.play().catch(() => {});
      return audio;
    } catch {
      return null;
    }
  }

  setMuted(m: boolean) {
    this.muted = m;
    if (m) {
      this.stopTension();
      this.stopAmbientChristmas();
    }
  }

  isMuted() {
    return this.muted;
  }

  async unlock(): Promise<boolean> {
    const ctx = this.getCtx();
    if (!ctx) return false;
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    return ctx.state === 'running';
  }

  isUnlocked(): boolean {
    return !!this.ctx && this.ctx.state === 'running';
  }

  private getCtx(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private getMaster(): { ctx: AudioContext; out: AudioNode } | null {
    const ctx = this.getCtx();
    if (!ctx) return null;
    if (!this.masterGain) {
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.setValueAtTime(-14, ctx.currentTime);
      compressor.knee.setValueAtTime(12, ctx.currentTime);
      compressor.ratio.setValueAtTime(8, ctx.currentTime);
      compressor.attack.setValueAtTime(0.003, ctx.currentTime);
      compressor.release.setValueAtTime(0.18, ctx.currentTime);

      const boost = ctx.createGain();
      boost.gain.setValueAtTime(1.65, ctx.currentTime);

      boost.connect(compressor);
      compressor.connect(ctx.destination);
      this.masterGain = boost;
    }
    return { ctx, out: this.masterGain };
  }

  private tone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    volume = 0.5,
    delay = 0,
    endFreq?: number
  ) {
    if (this.muted) return;
    const bus = this.getMaster();
    if (!bus) return;
    const { ctx, out } = bus;

    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), start + duration);
    }
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(gain);
    gain.connect(out);
    osc.start(start);
    osc.stop(start + duration + 0.03);
  }

  playBuzzer() {
    if (this.playCustomFile('pulsador')) return;
    this.tone(392, 0.16, 'sawtooth', 0.52, 0);
    this.tone(523.25, 0.18, 'triangle', 0.65, 0.05);
    this.tone(783.99, 0.28, 'triangle', 0.65, 0.11);
  }

  playTick(urgent = false) {
    if (urgent) {
      this.tone(1174.66, 0.08, 'square', 0.42, 0);
      this.tone(880, 0.07, 'triangle', 0.38, 0.08);
    } else {
      this.tone(740, 0.06, 'triangle', 0.26, 0);
    }
  }

  playRebound() {
    if (this.playCustomFile('rebote')) return;
    this.tone(587.33, 0.12, 'sawtooth', 0.5, 0);
    this.tone(880, 0.14, 'sawtooth', 0.55, 0.09);
    this.tone(1174.66, 0.26, 'triangle', 0.62, 0.18);
  }

  playWheelTick() {
    this.tone(820, 0.04, 'triangle', 0.38, 0);
  }

  playWheelSpin(durationMs = 3000) {
    if (this.muted) return;
    if (this.playCustomFile('ruleta')) return;
    const bus = this.getMaster();
    if (!bus) return;

    const totalSec = durationMs / 1000;
    const clicks = 26;
    for (let i = 0; i < clicks; i++) {
      const t = i / (clicks - 1);
      const delay = totalSec * (1 - Math.pow(1 - t, 2.2));
      const hiFreq = 900 + (i % 4) * 110;
      const loFreq = 450 + (i % 3) * 75;
      this.tone(hiFreq, 0.055, 'square', 0.45, delay);
      this.tone(loFreq, 0.07, 'triangle', 0.55, delay);
    }
  }

  playCategoryReveal() {
    if (this.playCustomFile('categoria')) return;
    this.tone(523.25, 0.14, 'triangle', 0.55, 0);
    this.tone(659.25, 0.16, 'triangle', 0.6, 0.09);
    this.tone(1046.5, 0.42, 'sine', 0.68, 0.18);
  }

  playTension(durationMs = 5000) {
    if (this.muted) return;
    this.stopTension();

    const custom = this.playCustomFile('tension', { loop: true, volume: 0.85 });
    if (custom) {
      this.tensionAudio = custom;
      this.tensionTimeout = window.setTimeout(() => this.stopTension(), durationMs + 100);
      return;
    }

    const bus = this.getMaster();
    if (!bus) return;
    const { ctx, out } = bus;

    const now = ctx.currentTime;
    const durSec = durationMs / 1000;

    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const osc3 = ctx.createOscillator();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    const masterGain = ctx.createGain();

    osc1.type = 'sawtooth';
    osc1.frequency.setValueAtTime(73.42, now);
    osc2.type = 'sawtooth';
    osc2.frequency.setValueAtTime(110, now);
    osc3.type = 'triangle';
    osc3.frequency.setValueAtTime(146.83, now);
    osc3.frequency.linearRampToValueAtTime(155.56, now + durSec);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(380, now);
    filter.frequency.linearRampToValueAtTime(1150, now + durSec);

    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(3.2, now);
    lfo.frequency.linearRampToValueAtTime(6.0, now + durSec);
    lfoGain.gain.setValueAtTime(0.18, now);

    masterGain.gain.setValueAtTime(0.01, now);
    masterGain.gain.linearRampToValueAtTime(0.52, now + 0.25);

    lfo.connect(lfoGain);
    lfoGain.connect(masterGain.gain);

    osc1.connect(filter);
    osc2.connect(filter);
    osc3.connect(filter);
    filter.connect(masterGain);
    masterGain.connect(out);

    osc1.start(now);
    osc2.start(now);
    osc3.start(now);
    lfo.start(now);

    this.tensionNodes = { oscs: [osc1, osc2, osc3, lfo], gain: masterGain };
    this.tensionTimeout = window.setTimeout(() => this.stopTension(), durationMs + 100);
  }

  stopTension() {
    if (this.tensionTimeout !== null) {
      clearTimeout(this.tensionTimeout);
      this.tensionTimeout = null;
    }
    if (this.tensionAudio) {
      try {
        this.tensionAudio.pause();
        this.tensionAudio.currentTime = 0;
      } catch {
        // ignore
      }
      this.tensionAudio = null;
    }
    if (this.tensionNodes) {
      const { oscs, gain } = this.tensionNodes;
      try {
        const ctx = this.getCtx();
        if (ctx) {
          gain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.04);
        }
        setTimeout(() => {
          oscs.forEach((o) => {
            try {
              o.stop();
            } catch {
              // already stopped
            }
          });
        }, 120);
      } catch {
        // ignore
      }
      this.tensionNodes = null;
    }
  }

  playCorrect() {
    this.stopTension();
    if (this.playCustomFile('acierto')) return;
    this.tone(523.25, 0.22, 'triangle', 0.62, 0);
    this.tone(659.25, 0.22, 'triangle', 0.62, 0.08);
    this.tone(783.99, 0.24, 'triangle', 0.65, 0.16);
    this.tone(1046.5, 0.55, 'sine', 0.72, 0.24);
    this.tone(1318.5, 0.45, 'triangle', 0.45, 0.28);
  }

  playWrong() {
    this.stopTension();
    if (this.playCustomFile('fallo')) return;
    this.tone(196, 0.26, 'sawtooth', 0.58, 0, 175);
    this.tone(190, 0.26, 'sawtooth', 0.48, 0, 170);
    this.tone(146.83, 0.52, 'sawtooth', 0.65, 0.22, 118);
    this.tone(142, 0.52, 'sawtooth', 0.5, 0.22, 114);
  }

  playTimeUpBuzzer() {
    this.stopTension();
    if (this.playCustomFile('tiempo_agotado')) return;
    this.tone(130.81, 0.78, 'sawtooth', 0.72, 0, 116);
    this.tone(137.5, 0.78, 'sawtooth', 0.62, 0, 121);
    this.tone(261.63, 0.72, 'square', 0.45, 0, 232);
  }

  playVictory() {
    this.stopTension();
    if (this.playCustomFile('victoria')) return;
    const notes = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5, 1318.51, 1567.98];
    const times = [0, 0.1, 0.2, 0.32, 0.5, 0.62, 0.74, 0.88];
    const durs = [0.16, 0.16, 0.18, 0.26, 0.16, 0.22, 0.24, 0.75];
    notes.forEach((n, i) => this.tone(n, durs[i], i >= 6 ? 'sine' : 'triangle', 0.68, times[i]));
    this.tone(261.63, 0.9, 'triangle', 0.45, 0.32);
    this.tone(523.25, 0.85, 'triangle', 0.48, 0.88);
  }

  startAmbientChristmas() {
    if (this.muted || this.ambientAudio) return;
    // Only plays if a real audio file (ambiente.mp3/.wav/.ogg/.m4a) is placed in data/sonidos/
    const audio = this.playCustomFile('ambiente', { loop: true, volume: 0.35 });
    if (audio) {
      this.ambientAudio = audio;
    }
  }

  stopAmbientChristmas() {
    if (this.ambientAudio) {
      try {
        this.ambientAudio.pause();
        this.ambientAudio.currentTime = 0;
      } catch {
        // ignore
      }
      this.ambientAudio = null;
    }
  }

  playHalftimeSting(onEnded?: () => void) {
    this.stopHalftimeSting();
    const audio = this.playCustomFile('descanso', { volume: 0.9 });
    if (audio) {
      this.halftimeAudio = audio;
      const done = () => {
        this.halftimeAudio = null;
        onEnded?.();
      };
      audio.onended = done;
      audio.onerror = done;
    } else {
      this.playCategoryReveal();
      if (onEnded) window.setTimeout(onEnded, 800);
    }
  }

  stopHalftimeSting() {
    if (this.halftimeAudio) {
      try {
        this.halftimeAudio.pause();
        this.halftimeAudio.currentTime = 0;
      } catch {
        // ignore
      }
      this.halftimeAudio = null;
    }
  }
}

export const soundEngine = new SoundEngine();
