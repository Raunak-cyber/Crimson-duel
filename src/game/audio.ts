import type { CombatEvent } from './types.ts';

class CombatAudioEngine {
  private ctx: AudioContext | null = null;
  public muted = false;

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public unlock(): void {
    this.ensureContext();
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
  }

  private jitter(base: number): number {
    return base * (0.92 + Math.random() * 0.16);
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType,
    gainPeak: number
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(this.jitter(freqStart), now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, this.jitter(freqEnd)), now + duration);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public handleEvents(events: CombatEvent[]): void {
    if (this.muted || events.length === 0) return;
    for (const ev of events) {
      switch (ev.type) {
        case 'swing':
          this.playTone(420, 140, 0.11, 'triangle', 0.09);
          break;
        case 'shoot':
          this.playTone(720, 210, 0.14, 'sawtooth', 0.08);
          break;
        case 'hit':
          if (ev.heavy) {
            this.playTone(170, 48, 0.19, 'sawtooth', 0.18);
            this.playTone(320, 90, 0.1, 'square', 0.08);
          } else {
            this.playTone(240, 72, 0.11, 'triangle', 0.13);
          }
          break;
        case 'parry':
          this.playTone(1350, 880, 0.18, 'square', 0.13);
          this.playTone(2100, 1420, 0.12, 'sine', 0.09);
          break;
        case 'kill':
          this.playTone(220, 44, 0.34, 'sawtooth', 0.2);
          break;
        case 'dash':
          this.playTone(280, 560, 0.09, 'sine', 0.07);
          break;
        case 'jump':
          this.playTone(190, 390, 0.08, 'sine', 0.06);
          break;
        case 'special':
          this.playTone(300, 740, 0.22, 'sawtooth', 0.13);
          break;
        case 'wave_clear':
          this.playTone(330, 660, 0.28, 'triangle', 0.12);
          break;
      }
    }
  }
}

export const combatAudio = new CombatAudioEngine();
