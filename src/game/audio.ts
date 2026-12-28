import type { GameEvent } from './engine';

/**
 * Procedural Web Audio arcade sound synthesizer.
 * Zero external files; unlocks cleanly on first user gesture.
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  enabled = true;
  volume = 0.55;

  unlock(): void {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.enabled ? this.volume : 0;
      this.masterGain.connect(this.ctx.destination);
      this.noiseBuffer = this.createNoiseBuffer(this.ctx);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  setEnabled(on: boolean): void {
    this.enabled = on;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(on ? this.volume : 0, this.ctx.currentTime, 0.015);
    }
  }

  toggle(): boolean {
    this.setEnabled(!this.enabled);
    return this.enabled;
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = ctx.sampleRate * 1.5;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  handleEvent(ev: GameEvent): void {
    if (!this.enabled || !this.ctx || !this.masterGain || this.ctx.state !== 'running') return;

    switch (ev.type) {
      case 'blaster':
        this.playBlaster(ev.tier);
        break;
      case 'laser':
        this.playLaser();
        break;
      case 'seeker':
        this.playSeeker();
        break;
      case 'bombLaunch':
        this.playBombLaunch();
        break;
      case 'bombDetonate':
        this.playBombDetonate();
        break;
      case 'alienExplode':
        this.playAlienExplosion();
        break;
      case 'playerExplode':
        this.playPlayerExplosion();
        break;
      case 'pickup':
        this.playPickup(ev.isUpgrade);
        break;
      case 'shieldAbsorb':
        this.playShieldAbsorb();
        break;
      case 'teleportOut':
        this.playTeleport(true);
        break;
      case 'teleportIn':
        this.playTeleport(false);
        break;
      case 'waveClear':
        this.playWaveClear(ev.trackingUp || ev.depthUp);
        break;
      case 'gameOver':
        this.playGameOver();
        break;
    }
  }

  private playBlaster(tier: 1 | 2 | 3): void {
    const ctx = this.ctx!;
    const t = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = tier === 3 ? 'sawtooth' : 'square';
    const startFreq = tier === 3 ? 1120 : tier === 2 ? 960 : 820;
    osc.frequency.setValueAtTime(startFreq, t);
    osc.frequency.exponentialRampToValueAtTime(190, t + 0.095);

    gain.gain.setValueAtTime(0.16, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.1);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(tier === 3 ? 3400 : 2400, t);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain!);
    osc.start(t);
    osc.stop(t + 0.105);

    if (tier >= 2) {
      const sub = ctx.createOscillator();
      const subGain = ctx.createGain();
      sub.type = 'triangle';
      sub.frequency.setValueAtTime(startFreq * 0.5, t);
      sub.frequency.exponentialRampToValueAtTime(110, t + 0.09);
      subGain.gain.setValueAtTime(0.1, t);
      subGain.gain.exponentialRampToValueAtTime(0.001, t + 0.095);
      sub.connect(subGain);
      subGain.connect(this.masterGain!);
      sub.start(t);
      sub.stop(t + 0.1);
    }
  }

  private playLaser(): void {
    const ctx = this.ctx!;
    const t = ctx.currentTime;

    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();

    osc1.type = 'sawtooth';
    osc2.type = 'sine';
    osc1.frequency.setValueAtTime(1580, t);
    osc1.frequency.exponentialRampToValueAtTime(220, t + 0.28);
    osc2.frequency.setValueAtTime(2370, t);
    osc2.frequency.exponentialRampToValueAtTime(340, t + 0.28);

    gain.gain.setValueAtTime(0.2, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.29);

    osc1.connect(gain);
    osc2.connect(gain);
    gain.connect(this.masterGain!);

    osc1.start(t);
    osc2.start(t);
    osc1.stop(t + 0.3);
    osc2.stop(t + 0.3);
  }

  private playSeeker(): void {
    const ctx = this.ctx!;
    const t = ctx.currentTime;

    // Thruster whoosh
    if (this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(600, t);
      filter.frequency.exponentialRampToValueAtTime(2200, t + 0.22);
      filter.Q.value = 2.5;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.22, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain!);
      src.start(t);
      src.stop(t + 0.26);
    }

    // Lock chirp
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520, t);
    osc.frequency.exponentialRampToValueAtTime(1180, t + 0.14);
    g.gain.setValueAtTime(0.12, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    osc.connect(g);
    g.connect(this.masterGain!);
    osc.start(t);
    osc.stop(t + 0.17);
  }

  private playBombLaunch(): void {
    const ctx = this.ctx!;
    const t = ctx.currentTime;

    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(260, t);
    osc.frequency.exponentialRampToValueAtTime(95, t + 0.16);
    g.gain.setValueAtTime(0.25, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    osc.connect(g);
    g.connect(this.masterGain!);
    osc.start(t);
    osc.stop(t + 0.19);
  }

  private playBombDetonate(): void {
    const ctx = this.ctx!;
    const t = ctx.currentTime;

    // Sub-bass shockwave
    const sub = ctx.createOscillator();
    const subG = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(140, t);
    sub.frequency.exponentialRampToValueAtTime(32, t + 0.55);
    subG.gain.setValueAtTime(0.42, t);
    subG.gain.exponentialRampToValueAtTime(0.001, t + 0.58);
    sub.connect(subG);
    subG.connect(this.masterGain!);
    sub.start(t);
    sub.stop(t + 0.6);

    // Broadband roar
    if (this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(2200, t);
      filter.frequency.exponentialRampToValueAtTime(160, t + 0.52);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.36, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.55);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain!);
      src.start(t);
      src.stop(t + 0.56);
    }
  }

  private playAlienExplosion(): void {
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    const pitch = 0.88 + Math.random() * 0.28;

    const osc = ctx.createOscillator();
    const oscG = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(240 * pitch, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.24);
    oscG.gain.setValueAtTime(0.18, t);
    oscG.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
    osc.connect(oscG);
    oscG.connect(this.masterGain!);
    osc.start(t);
    osc.stop(t + 0.26);

    if (this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(980 * pitch, t);
      filter.frequency.exponentialRampToValueAtTime(180, t + 0.24);
      filter.Q.value = 1.2;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.24, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain!);
      src.start(t);
      src.stop(t + 0.27);
    }
  }

  private playPlayerExplosion(): void {
    const ctx = this.ctx!;
    const t = ctx.currentTime;

    const osc = ctx.createOscillator();
    const oscG = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(180, t);
    osc.frequency.exponentialRampToValueAtTime(28, t + 0.72);
    oscG.gain.setValueAtTime(0.32, t);
    oscG.gain.exponentialRampToValueAtTime(0.001, t + 0.75);
    osc.connect(oscG);
    oscG.connect(this.masterGain!);
    osc.start(t);
    osc.stop(t + 0.76);

    if (this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1600, t);
      filter.frequency.exponentialRampToValueAtTime(110, t + 0.72);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.38, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.75);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain!);
      src.start(t);
      src.stop(t + 0.76);
    }
  }

  private playPickup(isUpgrade: boolean): void {
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    const notes = isUpgrade ? [523.25, 659.25, 783.99, 1046.5, 1318.5] : [587.33, 783.99, 1046.5];

    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = isUpgrade ? 'triangle' : 'sine';
      const start = t + i * 0.055;
      osc.frequency.setValueAtTime(freq, start);
      g.gain.setValueAtTime(0.16, start);
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.14);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(start);
      osc.stop(start + 0.15);
    });
  }

  private playShieldAbsorb(): void {
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1240, t);
    osc.frequency.exponentialRampToValueAtTime(640, t + 0.08);
    g.gain.setValueAtTime(0.15, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
    osc.connect(g);
    g.connect(this.masterGain!);
    osc.start(t);
    osc.stop(t + 0.1);
  }

  private playTeleport(outgoing: boolean): void {
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    if (outgoing) {
      osc.frequency.setValueAtTime(420, t);
      osc.frequency.exponentialRampToValueAtTime(1480, t + 0.1);
    } else {
      osc.frequency.setValueAtTime(1480, t);
      osc.frequency.exponentialRampToValueAtTime(460, t + 0.11);
    }
    g.gain.setValueAtTime(0.16, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    osc.connect(g);
    g.connect(this.masterGain!);
    osc.start(t);
    osc.stop(t + 0.13);
  }

  private playWaveClear(escalation: boolean): void {
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    const notes = escalation ? [330, 440, 392, 587.33] : [440, 554.37, 659.25];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = escalation ? 'sawtooth' : 'triangle';
      const start = t + i * 0.075;
      osc.frequency.setValueAtTime(freq, start);
      g.gain.setValueAtTime(escalation ? 0.11 : 0.13, start);
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.18);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(start);
      osc.stop(start + 0.19);
    });
  }

  private playGameOver(): void {
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    const notes = [392, 349.23, 311.13, 261.63];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      const start = t + i * 0.14;
      osc.frequency.setValueAtTime(freq, start);
      g.gain.setValueAtTime(0.18, start);
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.28);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(start);
      osc.stop(start + 0.3);
    });
  }
}
