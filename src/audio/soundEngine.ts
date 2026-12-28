/**
 * Pure Web Audio API synthesized sound effects for REMOVE ONE.
 * Zero external audio files required.
 */
class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    return this.muted;
  }

  /**
   * Must be called inside a user gesture (click / pointerdown / keydown) so browsers
   * unlock AudioContext before non-gesture phase transitions trigger sound effects.
   */
  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    // Play a silent 1-sample buffer to fully unlock iOS / Android / Chrome WebAudio
    try {
      const buffer = this.ctx.createBuffer(1, 1, 22050);
      const src = this.ctx.createBufferSource();
      src.buffer = buffer;
      src.connect(this.ctx.destination);
      src.start(0);
    } catch {
      // ignore unlock errors
    }
  }

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    gainPeak = 0.14,
    delay = 0,
    endFreq?: number,
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playCardTap(): void {
    this.playTone(520, 0.07, 'triangle', 0.1, 0, 680);
  }

  public playLockIn(): void {
    this.playTone(440, 0.12, 'triangle', 0.12, 0);
    this.playTone(659.25, 0.18, 'triangle', 0.14, 0.08);
  }

  public playPhase1Reveal(): void {
    // Crisp dramatic whoosh + chord
    this.playTone(220, 0.35, 'sawtooth', 0.06, 0, 440);
    this.playTone(440, 0.4, 'triangle', 0.12, 0.12);
    this.playTone(554.37, 0.4, 'triangle', 0.1, 0.16);
  }

  public playRevealFlip(): void {
    this.playTone(300, 0.15, 'sine', 0.12, 0, 620);
    this.playTone(180, 0.22, 'triangle', 0.14, 0.05, 120);
  }

  /** Heartbeat + rising snare tension buildup before simultaneous card flip. */
  public playTensionDrumroll(): void {
    // Low heartbeat thumps (lub-dub x2)
    this.playTone(72, 0.16, 'sine', 0.22, 0.0, 42);
    this.playTone(62, 0.14, 'sine', 0.16, 0.16, 38);
    this.playTone(76, 0.16, 'sine', 0.24, 0.55, 44);
    this.playTone(66, 0.14, 'sine', 0.18, 0.71, 40);
    // Rising suspense swell leading into the flip at ~1.15s
    this.playTone(160, 0.95, 'sawtooth', 0.045, 0.15, 460);
    this.playTone(240, 0.75, 'triangle', 0.055, 0.35, 620);
  }

  /** Crisp individual card flip snap (can be staggered per card). */
  public playCardFlip(delaySec = 0): void {
    this.playTone(260, 0.09, 'triangle', 0.11, delaySec, 560);
    this.playTone(720, 0.05, 'sine', 0.06, delaySec + 0.03, 420);
  }

  /** Brief metallic warning ping right before clashed cards shatter. */
  public playClashLockOn(): void {
    this.playTone(880, 0.11, 'square', 0.07, 0);
    this.playTone(830.6, 0.14, 'square', 0.08, 0.12);
  }

  public playClash(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    // White noise burst + heavy low thud for card shattering
    const duration = 0.42;
    const bufferSize = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.25));
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1400, ctx.currentTime);
    filter.frequency.exponentialRampToValueAtTime(240, ctx.currentTime + duration);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.28, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start();

    this.playTone(140, 0.35, 'sawtooth', 0.16, 0, 45);
    this.playTone(115, 0.35, 'square', 0.1, 0.03, 38);
  }

  public playWinner(): void {
    // Rich golden triad fanfare
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.playTone(n, 0.45, 'triangle', 0.13, idx * 0.07);
    });
  }

  public playDraw(): void {
    this.playTone(233.08, 0.3, 'sawtooth', 0.1, 0, 196);
    this.playTone(174.61, 0.45, 'sawtooth', 0.1, 0.16, 130.81);
  }

  public playSurvive(): void {
    const notes = [392.0, 493.88, 587.33, 783.99, 987.77, 1174.66];
    notes.forEach((n, idx) => {
      this.playTone(n, 0.55, 'triangle', 0.14, idx * 0.08);
    });
  }

  public playTick(urgent = false): void {
    this.playTone(urgent ? 880 : 600, 0.06, 'square', urgent ? 0.09 : 0.05);
  }
}

export const soundEngine = new SoundEngine();
