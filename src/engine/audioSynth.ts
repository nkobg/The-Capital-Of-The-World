// Procedural Web Audio API synthesizer + custom MP3 handler for MemoryGallery
// Zero external asset dependencies; safe fallback when audioUrl is empty.

class GameAudioEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private stepTimer = 0;
  private mp3Audio: HTMLAudioElement | null = null;
  private ambientInterval: number | null = null;
  private engineOsc: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx && typeof window !== 'undefined') {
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

  public unlock() {
    this.ensureContext();
  }

  public setMuted(muted: boolean) {
    this.muted = muted;
    if (muted) {
      this.stopMemoryAudio();
      this.stopEngineLoop();
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public playFootstep(dt: number, speed: number, isSprinting: boolean) {
    if (this.muted || speed < 0.8) {
      this.stepTimer = 0;
      return;
    }
    const interval = isSprinting ? 0.31 : 0.44;
    this.stepTimer += dt;
    if (this.stepTimer < interval) return;
    this.stepTimer = 0;

    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(115 + Math.random() * 25, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.055);

    gain.gain.setValueAtTime(0.045, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.065);
  }

  public playSwimStroke(dt: number, speed: number, isSprinting: boolean) {
    if (this.muted || speed < 0.4) {
      this.stepTimer = 0;
      return;
    }
    const interval = isSprinting ? 0.38 : 0.56;
    this.stepTimer += dt;
    if (this.stepTimer < interval) return;
    this.stepTimer = 0;

    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(340 + Math.random() * 120, now);
    filter.Q.value = 1.6;

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(68, now + 0.16);

    gain.gain.setValueAtTime(0.035, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.19);
  }

  public updateEngineLoop(active: boolean, speedRatio: number) {
    if (this.muted || !active) {
      this.stopEngineLoop();
      return;
    }
    const ctx = this.ensureContext();
    if (!ctx) return;

    if (!this.engineOsc || !this.engineGain) {
      this.engineOsc = ctx.createOscillator();
      this.engineGain = ctx.createGain();
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 260;

      this.engineOsc.type = 'sawtooth';
      this.engineOsc.frequency.value = 54;
      this.engineGain.gain.value = 0.032;

      this.engineOsc.connect(filter);
      filter.connect(this.engineGain);
      this.engineGain.connect(ctx.destination);
      this.engineOsc.start();
    }

    const targetFreq = 48 + Math.min(1, Math.abs(speedRatio)) * 88;
    this.engineOsc.frequency.setTargetAtTime(targetFreq, ctx.currentTime, 0.08);
    this.engineGain.gain.setTargetAtTime(0.025 + Math.min(1, Math.abs(speedRatio)) * 0.025, ctx.currentTime, 0.08);
  }

  public stopEngineLoop() {
    if (this.engineOsc) {
      try {
        this.engineOsc.stop();
        this.engineOsc.disconnect();
      } catch {
        // ignore already stopped
      }
      this.engineOsc = null;
    }
    if (this.engineGain) {
      this.engineGain.disconnect();
      this.engineGain = null;
    }
  }

  public playTaxiHorn() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [0, 0.16].forEach((offset) => {
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const gain = ctx.createGain();
      osc1.type = 'sawtooth';
      osc2.type = 'sawtooth';
      osc1.frequency.setValueAtTime(392, now + offset);
      osc2.frequency.setValueAtTime(493.88, now + offset);
      gain.gain.setValueAtTime(0.055, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.12);
      osc1.connect(gain);
      osc2.connect(gain);
      gain.connect(ctx.destination);
      osc1.start(now + offset);
      osc2.start(now + offset);
      osc1.stop(now + offset + 0.13);
      osc2.stop(now + offset + 0.13);
    });
  }

  public playBoatHorn() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();
    osc1.type = 'sawtooth';
    osc2.type = 'triangle';
    osc1.frequency.setValueAtTime(146.83, now);
    osc2.frequency.setValueAtTime(220.0, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.075, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
    osc1.connect(gain);
    osc2.connect(gain);
    gain.connect(ctx.destination);
    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 0.58);
    osc2.stop(now + 0.58);
  }

  public playCatMeow() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(790, now + 0.12);
    osc.frequency.exponentialRampToValueAtTime(460, now + 0.34);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.08, now + 0.07);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.38);
  }

  public playMissionStart() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [293.66, 369.99, 440];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.08);
      gain.gain.setValueAtTime(0.07, now + i * 0.08);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.08 + 0.45);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.08);
      osc.stop(now + i * 0.08 + 0.46);
    });
  }

  public playMissionPassed() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Warm cinematic D-Hijaz / golden-hour chord swell
    const chord = [293.66, 369.99, 440, 587.33];
    chord.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = idx % 2 === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.09);
      gain.gain.setValueAtTime(0.001, now + idx * 0.09);
      gain.gain.linearRampToValueAtTime(0.075, now + idx * 0.09 + 0.06);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 1.45);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.09);
      osc.stop(now + 1.5);
    });
  }

  public playMemoryAudio(audioUrl: string, mood: 'sunset-oud' | 'bosphorus-breeze' | 'galata-night') {
    this.stopMemoryAudio();
    if (this.muted) return;

    if (audioUrl && audioUrl.trim().length > 0) {
      const audio = new Audio(audioUrl);
      audio.loop = true;
      audio.volume = 0.65;
      audio.play().catch(() => {
        this.startProceduralMood(mood);
      });
      this.mp3Audio = audio;
      return;
    }

    this.startProceduralMood(mood);
  }

  private startProceduralMood(mood: 'sunset-oud' | 'bosphorus-breeze' | 'galata-night') {
    const ctx = this.ensureContext();
    if (!ctx) return;

    // Hijaz / Makam-inspired gentle arpeggio
    const scales = {
      'sunset-oud': [293.66, 311.13, 369.99, 392.0, 440.0, 466.16, 587.33],
      'bosphorus-breeze': [261.63, 293.66, 329.63, 392.0, 440.0, 523.25],
      'galata-night': [220.0, 233.08, 277.18, 293.66, 329.63, 369.99, 440.0],
    };
    const scale = scales[mood];
    let step = 0;

    const pluck = () => {
      if (this.muted || !this.ctx) return;
      const now = this.ctx.currentTime;
      const freq = scale[(step + (step % 3 === 0 ? 2 : 0)) % scale.length];
      step++;

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.05, now + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 1.15);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 1.2);
    };

    pluck();
    this.ambientInterval = window.setInterval(pluck, 680);
  }

  public stopMemoryAudio() {
    if (this.mp3Audio) {
      this.mp3Audio.pause();
      this.mp3Audio.currentTime = 0;
      this.mp3Audio = null;
    }
    if (this.ambientInterval !== null) {
      clearInterval(this.ambientInterval);
      this.ambientInterval = null;
    }
  }
}

export const gameAudio = new GameAudioEngine();
