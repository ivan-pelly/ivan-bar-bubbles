// Procedural Web Audio — every sound is synthesized, so there are no asset
// files to load or license and the bundle stays tiny. Created lazily on the
// first user gesture (browser autoplay policy), and a mute preference is
// remembered in localStorage.

type BlipOpts = {
  freq: number;
  type?: OscillatorType;
  dur?: number;
  attack?: number;
  gain?: number;
  slideTo?: number;
};

class AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private pad: GainNode | null = null;
  private muted = false;

  constructor() {
    try {
      this.muted = localStorage.getItem('bubbles.muted') === '1';
    } catch {
      // localStorage unavailable (private mode etc.) — default to unmuted
    }
  }

  get isMuted(): boolean {
    return this.muted;
  }

  // Call from a user gesture (play button, mute button) to unlock audio.
  resume(): void {
    if (!this.ctx) {
      const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.9;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  setMuted(m: boolean): void {
    this.muted = m;
    try {
      localStorage.setItem('bubbles.muted', m ? '1' : '0');
    } catch {
      // ignore
    }
    if (this.master) this.master.gain.value = m ? 0 : 0.9;
  }

  toggleMuted(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  private blip(opts: BlipOpts): void {
    const ctx = this.ctx;
    const master = this.master;
    if (!ctx || !master) return;
    const { freq, type = 'sine', dur = 0.15, attack = 0.005, gain = 0.2, slideTo } = opts;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(1, slideTo), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  // semitone rises with chained pops for the cascading "ladder" feel
  pop(semitone = 0): void {
    const base = 300 * Math.pow(2, semitone / 12);
    this.blip({ freq: base, type: 'triangle', dur: 0.13, gain: 0.16, slideTo: base * 1.5 });
  }

  tag(): void {
    this.blip({ freq: 680, type: 'sine', dur: 0.05, gain: 0.05 });
  }

  magic(): void {
    this.blip({ freq: 180, type: 'sawtooth', dur: 0.3, gain: 0.11, slideTo: 520 });
  }

  collect(): void {
    this.blip({ freq: 880, type: 'sine', dur: 0.12, gain: 0.14, slideTo: 1320 });
  }

  levelUp(): void {
    [523, 659, 784, 1047].forEach((f, i) =>
      window.setTimeout(() => this.blip({ freq: f, type: 'triangle', dur: 0.18, gain: 0.14 }), i * 90),
    );
  }

  gameOver(): void {
    [392, 330, 262].forEach((f, i) =>
      window.setTimeout(() => this.blip({ freq: f, type: 'sine', dur: 0.32, gain: 0.14 }), i * 150),
    );
  }

  // Soft evolving pad as a background bed. Starts once; gated by master/mute.
  startAmbient(): void {
    const ctx = this.ctx;
    const master = this.master;
    if (!ctx || !master || this.pad) return;
    const pad = ctx.createGain();
    pad.gain.value = 0.035;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 600;
    pad.connect(filter).connect(master);
    for (const f of [110, 164.81, 220]) {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = f;
      o.connect(pad);
      o.start();
    }
    // slow breathing LFO on the pad level
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.06;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.02;
    lfo.connect(lfoGain).connect(pad.gain);
    lfo.start();
    this.pad = pad;
  }
}

export const audio = new AudioEngine();
