import type { ItemId } from '../types';

const MUTE_KEY = 'backpack_merge_muted';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private userMuted = false;
  private systemMuted = false;

  constructor() {
    try {
      this.userMuted = localStorage.getItem(MUTE_KEY) === '1';
    } catch {
      this.userMuted = false;
    }
  }

  public isMuted(): boolean {
    return this.userMuted;
  }

  public toggleMute(): boolean {
    this.userMuted = !this.userMuted;
    try {
      localStorage.setItem(MUTE_KEY, this.userMuted ? '1' : '0');
    } catch {
      // ignore
    }
    if (!this.userMuted) {
      this.unlock();
      this.playClick();
    }
    return this.userMuted;
  }

  private resumeCtx(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const state = ctx.state as string;
    if (state === 'suspended' || state === 'interrupted') {
      ctx
        .resume()
        .then(() => {
          if (this.systemMuted && ctx.state === 'running') {
            ctx.suspend().catch(() => {});
          }
        })
        .catch(() => {});
    }
  }

  /** Вызывается при visibilitychange и показе рекламы (требование Яндекс Игр) */
  public setSystemMuted(muted: boolean): void {
    this.systemMuted = muted;
    if (!this.ctx) return;
    if (muted) {
      if (this.ctx.state === 'running') {
        this.ctx.suspend().catch(() => {});
      }
    } else if (!this.userMuted) {
      this.resumeCtx();
    }
  }

  public unlock(): void {
    if (this.userMuted || this.systemMuted) return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (AudioCtx) {
        try {
          this.ctx = new AudioCtx();
        } catch {
          this.ctx = null;
          return;
        }
      }
    }
    this.resumeCtx();
  }

  private get canPlay(): boolean {
    return (
      !this.userMuted &&
      !this.systemMuted &&
      this.ctx !== null &&
      this.ctx.state === 'running'
    );
  }

  private jitter(base: number, pct = 0.06): number {
    return base * (1 + (Math.random() * 2 - 1) * pct);
  }

  private getNoiseBuffer(): AudioBuffer | null {
    if (!this.ctx) return null;
    if (!this.noiseBuffer) {
      const len = Math.floor(this.ctx.sampleRate * 0.25);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buf;
    }
    return this.noiseBuffer;
  }

  private tone(
    freq: number,
    duration: number,
    type: OscillatorType = 'triangle',
    volume = 0.11,
    delay = 0,
    freqEnd?: number,
  ): void {
    if (!this.canPlay || !this.ctx) return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (freqEnd !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
    };
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  private noise(
    duration: number,
    filterType: BiquadFilterType,
    freq: number,
    volume = 0.08,
    delay = 0,
    q = 1.2,
  ): void {
    if (!this.canPlay || !this.ctx) return;
    const buf = this.getNoiseBuffer();
    if (!buf) return;

    const now = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;

    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(freq, now);
    filter.Q.setValueAtTime(q, now);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.onended = () => {
      src.disconnect();
      filter.disconnect();
      gain.disconnect();
    };
    src.start(now);
    src.stop(now + duration + 0.02);
  }

  // === UI & BACKPACK ===
  public playClick(): void {
    this.unlock();
    this.tone(this.jitter(480, 0.04), 0.04, 'triangle', 0.07, 0, 560);
  }

  public playPick(): void {
    this.unlock();
    this.tone(this.jitter(320, 0.05), 0.045, 'sine', 0.07, 0, 440);
  }

  public playDrop(): void {
    this.unlock();
    this.tone(this.jitter(260, 0.05), 0.055, 'triangle', 0.08, 0, 175);
    this.noise(0.035, 'lowpass', 700, 0.04);
  }

  public playBuy(): void {
    this.unlock();
    this.tone(this.jitter(780, 0.03), 0.07, 'sine', 0.09, 0);
    this.tone(this.jitter(1040, 0.03), 0.1, 'sine', 0.08, 0.055);
  }

  public playSell(): void {
    this.unlock();
    this.tone(this.jitter(820, 0.04), 0.06, 'sine', 0.08, 0);
    this.tone(this.jitter(640, 0.04), 0.08, 'sine', 0.07, 0.045);
    this.tone(this.jitter(960, 0.04), 0.07, 'sine', 0.06, 0.09);
  }

  public playReroll(): void {
    this.unlock();
    this.noise(0.04, 'bandpass', 1100, 0.06, 0);
    this.tone(this.jitter(410, 0.06), 0.04, 'triangle', 0.06, 0.02, 520);
    this.noise(0.04, 'bandpass', 1400, 0.05, 0.06);
  }

  public playExpand(): void {
    this.unlock();
    this.tone(330, 0.09, 'triangle', 0.1, 0);
    this.tone(440, 0.1, 'triangle', 0.1, 0.06);
    this.tone(660, 0.16, 'sine', 0.1, 0.12);
  }

  public playMerge(): void {
    this.unlock();
    this.tone(440, 0.09, 'triangle', 0.11, 0);
    this.tone(554, 0.09, 'triangle', 0.11, 0.055);
    this.tone(659, 0.12, 'triangle', 0.12, 0.11);
    this.tone(880, 0.2, 'sine', 0.12, 0.165);
  }

  // === COMBAT ===
  public playWeaponHit(defId: ItemId | undefined, isCrit: boolean): void {
    if (defId === 'dagger') {
      // Быстрый тонкий «чик»
      this.noise(0.045, 'highpass', this.jitter(2900, 0.08), 0.07);
      this.tone(this.jitter(880, 0.08), 0.05, 'triangle', 0.07, 0, 380);
    } else if (defId === 'axe') {
      // Тяжёлый глухой рубящий удар
      this.tone(this.jitter(135, 0.06), 0.13, 'sawtooth', 0.12, 0, 48);
      this.noise(0.11, 'lowpass', this.jitter(620, 0.08), 0.11);
    } else if (defId === 'bow') {
      // Щипок тетивы + мягкое попадание
      this.tone(this.jitter(440, 0.07), 0.065, 'triangle', 0.07, 0, 190);
      this.noise(0.04, 'bandpass', this.jitter(1600, 0.08), 0.055, 0.05);
    } else {
      // Меч (по умолчанию): свист клинка + стальной удар
      this.noise(0.07, 'bandpass', this.jitter(1850, 0.08), 0.085, 0, 1.8);
      this.tone(this.jitter(290, 0.07), 0.08, 'sawtooth', 0.08, 0, 110);
    }

    if (isCrit) {
      // Яркий стальной обертон крита
      this.tone(this.jitter(760, 0.05), 0.11, 'triangle', 0.1, 0.015, 480);
      this.tone(this.jitter(1140, 0.05), 0.09, 'sine', 0.07, 0.025, 860);
    }
  }

  public playEnemyHit(fullyBlocked: boolean): void {
    if (fullyBlocked) {
      // Глухой металлический звон по броне
      this.tone(this.jitter(520, 0.06), 0.08, 'triangle', 0.08, 0, 360);
      this.tone(this.jitter(810, 0.06), 0.07, 'sine', 0.05, 0.01, 680);
    } else {
      // Плотный удар врага по герою
      this.tone(this.jitter(155, 0.07), 0.09, 'sawtooth', 0.09, 0, 62);
      this.noise(0.065, 'lowpass', this.jitter(520, 0.08), 0.075);
    }
  }

  public playShield(): void {
    this.tone(this.jitter(390, 0.05), 0.09, 'sine', 0.075, 0, 520);
    this.tone(this.jitter(780, 0.05), 0.08, 'sine', 0.045, 0.02, 660);
  }

  public playHeal(): void {
    this.tone(this.jitter(490, 0.04), 0.1, 'sine', 0.075, 0, 660);
    this.tone(this.jitter(660, 0.04), 0.12, 'sine', 0.065, 0.055, 840);
  }

  public playPoison(): void {
    this.noise(0.09, 'bandpass', this.jitter(2200, 0.1), 0.055, 0, 2.4);
    this.tone(this.jitter(260, 0.08), 0.07, 'sine', 0.055, 0.02, 340);
  }

  public playPoisonTick(): void {
    this.noise(0.055, 'bandpass', this.jitter(2500, 0.1), 0.035, 0, 3.0);
  }

  public playVictory(): void {
    this.tone(523, 0.11, 'triangle', 0.11, 0);
    this.tone(659, 0.11, 'triangle', 0.11, 0.095);
    this.tone(784, 0.13, 'triangle', 0.12, 0.19);
    this.tone(1046, 0.26, 'sine', 0.13, 0.285);
  }

  public playDefeat(): void {
    this.tone(330, 0.15, 'sawtooth', 0.09, 0, 260);
    this.tone(247, 0.18, 'sawtooth', 0.09, 0.15, 175);
    this.tone(185, 0.28, 'triangle', 0.1, 0.32, 120);
  }
}

export const sound = new SoundEngine();
