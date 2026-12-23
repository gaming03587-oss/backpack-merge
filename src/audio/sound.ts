import type { ItemId } from '../types';

const MUTE_KEY = 'backpack_merge_muted';

export type AudioChannel = 'music' | 'effects';
export type AudioBiome = 'tavern' | 'crypt' | 'forest' | 'citadel';

class SoundEngine {
  private levels = { music: 100, effects: 100 };
  private buses: Partial<Record<AudioChannel, GainNode>> = {};

  public volume(channel: AudioChannel): number {
    return this.levels[channel];
  }

  public setVolume(channel: AudioChannel, value: number): void {
    if (!Number.isFinite(value)) return;
    this.levels[channel] = Math.max(0, Math.min(100, Math.round(value)));
    try {
      localStorage.setItem('backpack_merge_' + channel, String(this.levels[channel]));
    } catch { /* Session-only settings if storage is unavailable. */ }
    this.updateVolume();
    if (this.levels.music === 0) this.stopAmbienceTimer();
    else this.scheduleAmbience();
  }

  private updateVolume(): void {
    if (!this.ctx) return;
    for (const channel of ['music', 'effects'] as const) {
      const level = this.userMuted ? 0 : this.levels[channel] / 100;
      this.buses[channel]?.gain.setTargetAtTime(level, this.ctx.currentTime, 0.015);
    }
  }
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private userMuted = false;
  private systemMuted = false;
  private ambienceMode: 'none' | 'prep' | 'battle' = 'none';
  private ambienceTimer: number | null = null;
  private biome: AudioBiome = 'tavern';
  private battleSpeed = 1;

  constructor() {
    try {
      this.userMuted = localStorage.getItem(MUTE_KEY) === '1';
      for (const key of ['music', 'effects'] as const) {
        const value = Number(localStorage.getItem('backpack_merge_' + key) ?? 100);
        if (value >= 0 && value <= 100) this.levels[key] = value;
      }
    } catch {
      this.userMuted = false;
    }
  }

  public isMuted(): boolean {
    return this.userMuted;
  }

  public toggleMute(): boolean {
    this.userMuted = !this.userMuted;
    this.updateVolume();
    try {
      localStorage.setItem(MUTE_KEY, this.userMuted ? '1' : '0');
    } catch {
      // ignore
    }
    if (!this.userMuted) {
      this.unlock();
      this.playClick();
      this.scheduleAmbience();
    } else {
      this.stopAmbienceTimer();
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

  /** Вызывается при visibilitychange и показе рекламы (требование веб-площадок) */
  public setSystemMuted(muted: boolean): void {
    this.systemMuted = muted;
    if (muted) {
      this.stopAmbienceTimer();
      if (this.ctx && this.ctx.state === 'running') {
        this.ctx.suspend().catch(() => {});
      }
    } else if (!this.userMuted) {
      this.resumeCtx();
      this.scheduleAmbience();
    }
  }

  public setAmbienceMode(mode: 'none' | 'prep' | 'battle'): void {
    if (this.ambienceMode === mode) return;
    this.ambienceMode = mode;
    this.stopAmbienceTimer();
    if (mode !== 'none' && !this.userMuted && !this.systemMuted) {
      this.scheduleAmbience();
    }
  }

  public setBiome(biome: 'tavern' | 'crypt' | 'forest' | 'citadel'): void {
    if (this.biome === biome) return;
    this.biome = biome;
    this.ambienceStep = 0;
    if (this.ambienceMode !== 'none' && !this.userMuted && !this.systemMuted) {
      this.stopAmbienceTimer();
      this.scheduleAmbience();
    }
  }

  public setBattleSpeed(speedMult: number): void {
    if (!Number.isFinite(speedMult)) return;
    this.battleSpeed = Math.max(0.5, Math.min(4, speedMult));
  }

  private getBattleTempoMult(): number {
    // Smoothly scale battle tempo in [1.0, 1.45] so 2x/3x feels tighter without turning to mud
    const excess = Math.max(0, this.battleSpeed - 1);
    return Math.min(1.45, 1 + excess * 0.225);
  }

  private stopAmbienceTimer(): void {
    if (this.ambienceTimer !== null) {
      window.clearTimeout(this.ambienceTimer);
      this.ambienceTimer = null;
    }
  }

  private ambienceStep = 0;

  private playBiomePrepStep(step: number): void {
    switch (this.biome) {
      case 'crypt': {
        // Ghostly cold D harmonic/phrygian minor with rare bell-like overtone
        const motif = [293.66, 311.13, 261.63, 293.66, 220.0, 233.08, 261.63, 220.0];
        const note = motif[step % motif.length];
        this.tone(note, 0.95, 'sine', 0.017, 0, note * 0.992, 'music');
        if (step % 2 === 0) {
          const drone = step % 8 < 4 ? 110.0 : 103.83;
          this.tone(drone, 1.35, 'triangle', 0.013, 0.03, drone * 0.995, 'music');
        }
        if (step % 4 === 3) {
          // Sparse cold bell harmonic
          this.tone(note * 2, 0.85, 'sine', 0.01, 0.06, note * 1.995, 'music');
          this.tone(note * 3.01, 0.55, 'sine', 0.006, 0.065, note * 3.0, 'music');
        }
        break;
      }
      case 'forest': {
        // Airy soft G major / E minor pentatonic
        const motif = [392.0, 440.0, 493.88, 587.33, 659.25, 587.33, 493.88, 440.0];
        const note = motif[step % motif.length];
        this.tone(note, 0.72, 'sine', 0.019, 0, note * 1.002, 'music');
        if (step % 2 === 0) {
          const pad = step % 8 < 4 ? 196.0 : 164.81;
          this.tone(pad, 1.05, 'triangle', 0.013, 0.02, pad * 0.998, 'music');
        }
        if (step % 3 === 1) {
          this.tone(note * 2, 0.45, 'sine', 0.007, 0.08, note * 2.005, 'music');
        }
        break;
      }
      case 'citadel': {
        // Deep tense pulse / low bass ostinato in A Phrygian
        const bass = [110.0, 110.0, 116.54, 110.0, 98.0, 98.0, 116.54, 103.83];
        const root = bass[step % bass.length];
        this.tone(root, 0.85, 'triangle', 0.024, 0, root * 0.994, 'music');
        this.tone(root * 0.5, 1.0, 'sine', 0.022, 0, root * 0.498, 'music');
        if (step % 4 === 0) {
          this.tone(root * 3, 0.55, 'sine', 0.011, 0.05, root * 2.98, 'music');
          this.noise(0.09, 'lowpass', 260, 0.012, 0, 1.0, 'music');
        }
        break;
      }
      case 'tavern':
      default: {
        // Warm folk plucked lute / harp arpeggio in D Dorian
        const motif = [293.66, 349.23, 440.0, 523.25, 440.0, 392.0, 329.63, 293.66];
        const root = step % 8 < 4 ? 146.83 : 130.81;
        const note = motif[step % motif.length];
        this.tone(note, 0.65, 'triangle', 0.022, 0, note * 0.996, 'music');
        if (step % 2 === 0) {
          this.tone(root, 0.9, 'sine', 0.018, 0.02, root * 0.998, 'music');
        }
        break;
      }
    }
  }

  private playBiomeBattleStep(step: number, tempo: number): void {
    const accent = step % 4 === 0;
    const durScale = 1 / Math.sqrt(tempo);
    const dense = tempo >= 1.18;

    switch (this.biome) {
      case 'crypt': {
        // Cold hollow war-pulse with eerie metallic chime on downbeats
        this.tone(accent ? 68 : 55, (accent ? 0.22 : 0.13) * durScale, 'sine', accent ? 0.04 : 0.022, 0, 34, 'music');
        if (accent) {
          this.noise(0.07 * durScale, 'lowpass', 300, 0.02, 0, 1.1, 'music');
          const bell = step % 8 === 0 ? 587.33 : 622.25;
          this.tone(bell, 0.34 * durScale, 'sine', 0.009, 0.015, bell * 0.994, 'music');
        } else if (step % 4 === 2) {
          this.noise(0.045 * durScale, 'bandpass', 1500, 0.013, 0, 2.4, 'music');
        } else if (dense) {
          this.tone(110, 0.07 * durScale, 'triangle', 0.01, 0, 88, 'music');
        }
        break;
      }
      case 'forest': {
        // Agile woodland tom pulse + airy pentatonic pluck
        this.tone(accent ? 92 : 74, (accent ? 0.17 : 0.11) * durScale, 'sine', accent ? 0.036 : 0.022, 0, 48, 'music');
        if (accent) {
          this.noise(0.045 * durScale, 'bandpass', 720, 0.016, 0, 1.4, 'music');
        } else if (step % 4 === 2) {
          this.noise(0.035 * durScale, 'highpass', 2200, 0.011, 0, 1.5, 'music');
        }
        if (step % 2 === 0 || dense) {
          const notes = [392.0, 440.0, 493.88, 587.33];
          const n = notes[step % notes.length];
          this.tone(n, 0.18 * durScale, 'triangle', dense && !accent ? 0.009 : 0.013, 0.01, n * 0.995, 'music');
        }
        break;
      }
      case 'citadel': {
        // Deep tense fortress bass pulse + metallic strike on downbeats
        const bassSeq = [55.0, 55.0, 58.27, 55.0, 49.0, 55.0, 61.74, 55.0];
        const freq = bassSeq[step % bassSeq.length];
        this.tone(freq, (accent ? 0.24 : 0.15) * durScale, 'triangle', accent ? 0.044 : 0.028, 0, freq * 0.86, 'music');
        this.tone(freq * 2, (accent ? 0.14 : 0.09) * durScale, 'sine', accent ? 0.02 : 0.011, 0, freq * 1.85, 'music');
        if (accent) {
          this.noise(0.065 * durScale, 'lowpass', 380, 0.024, 0, 1.2, 'music');
          this.noise(0.035 * durScale, 'bandpass', 1900, 0.012, 0, 2.8, 'music');
        } else if (step % 4 === 2 || dense) {
          this.noise(0.03 * durScale, 'bandpass', 1100, 0.011, 0, 2.0, 'music');
        }
        break;
      }
      case 'tavern':
      default: {
        // Rhythmic war-drum pulse + warm folk accent
        this.tone(accent ? 76 : 62, (accent ? 0.2 : 0.12) * durScale, 'sine', accent ? 0.042 : 0.024, 0, 38, 'music');
        if (accent) {
          this.noise(0.06 * durScale, 'lowpass', 360, 0.022, 0, 1.2, 'music');
        } else if (step % 4 === 2) {
          this.noise(0.035 * durScale, 'bandpass', 1200, 0.014, 0, 2, 'music');
        } else if (dense) {
          const pluck = step % 8 < 4 ? 293.66 : 329.63;
          this.tone(pluck, 0.12 * durScale, 'triangle', 0.01, 0, pluck * 0.99, 'music');
        }
        break;
      }
    }
  }

  private scheduleAmbience(): void {
    if (
      this.levels.music === 0 || !this.ctx ||
      this.ambienceTimer !== null ||
      this.ambienceMode === 'none' ||
      this.userMuted ||
      this.systemMuted
    ) {
      return;
    }
    const baseDelay =
      this.ambienceMode === 'battle'
        ? this.biome === 'crypt'
          ? 520
          : this.biome === 'forest'
            ? 430
            : this.biome === 'citadel'
              ? 440
              : 460
        : this.biome === 'crypt'
          ? 1750
          : this.biome === 'forest'
            ? 1300
            : this.biome === 'citadel'
              ? 1550
              : 1450;
    const tempo = this.ambienceMode === 'battle' ? this.getBattleTempoMult() : 1;
    const delay = Math.round(baseDelay / tempo);

    this.ambienceTimer = window.setTimeout(() => {
      this.ambienceTimer = null;
      if (this.ambienceMode === 'none') return;
      if (this.ctx && this.ctx.state === 'running' && !this.userMuted && !this.systemMuted) {
        const step = this.ambienceStep++;
        if (this.ambienceMode === 'battle') {
          this.playBiomeBattleStep(step, this.getBattleTempoMult());
        } else {
          this.playBiomePrepStep(step);
        }
      }
      this.scheduleAmbience();
    }, delay);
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
          let masterOut: AudioNode = this.ctx.destination;
          if (typeof this.ctx.createDynamicsCompressor === 'function') {
            const compressor = this.ctx.createDynamicsCompressor();
            compressor.threshold.value = -14;
            compressor.knee.value = 12;
            compressor.ratio.value = 4;
            compressor.attack.value = 0.005;
            compressor.release.value = 0.12;
            compressor.connect(this.ctx.destination);
            masterOut = compressor;
          }
          for (const channel of ['music', 'effects'] as const) {
            const bus = this.ctx.createGain();
            bus.gain.value = this.levels[channel] / 100;
            bus.connect(masterOut);
            this.buses[channel] = bus;
          }
          this.scheduleAmbience();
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
    channel: AudioChannel = 'effects',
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
    gain.connect(this.buses[channel]!);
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
    channel: AudioChannel = 'effects',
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
    gain.connect(this.buses[channel]!);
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

  public playDrop(item?: ItemId): void {
    this.unlock();
    if (item === 'bow' || item === 'shield') {
      this.tone(this.jitter(215), 0.09, 'triangle', 0.08, 0, 105);
      this.noise(0.055, 'lowpass', 940, 0.055);
      return;
    }
    if (item && ['poison_staff', 'power_rune', 'fire_orb', 'flame_blade', 'venom_fang', 'aegis', 'potion', 'blood_elixir', 'vamp_fang'].includes(item)) {
      this.tone(660, 0.14, 'sine', 0.048);
      this.tone(990, 0.19, 'sine', 0.035, 0.035);
      return;
    }
    this.tone(this.jitter(1380), 0.103, 'sine', 0.035);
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

  public playMerge(level = 2): void {
    this.unlock();
    const lift = Math.pow(1.06, Math.max(0, level - 2));
    this.tone(440 * lift, 0.09, 'triangle', 0.11, 0);
    this.tone(554 * lift, 0.09, 'triangle', 0.11, 0.05);
    this.tone(659 * lift, 0.12, 'triangle', 0.12, 0.1);
    this.tone(880 * lift, 0.24, 'sine', 0.13, 0.155);
  }

  public playCraft(): void {
    this.unlock();
    // Forge anvil strike + shimmering legendary chord
    this.noise(0.08, 'highpass', 2400, 0.09);
    this.tone(523.25, 0.14, 'triangle', 0.13, 0);
    this.tone(659.25, 0.16, 'triangle', 0.12, 0.06);
    this.tone(783.99, 0.18, 'triangle', 0.13, 0.12);
    this.tone(1046.5, 0.34, 'sine', 0.14, 0.18);
    this.tone(1567.98, 0.28, 'sine', 0.08, 0.22);
  }

  public playBossHorn(): void {
    this.unlock();
    this.tone(110, 0.45, 'sawtooth', 0.09, 0, 98);
    this.tone(164.8, 0.42, 'triangle', 0.07, 0.04, 146.8);
    this.noise(0.28, 'lowpass', 320, 0.05, 0);
  }

  public playHeroSelect(heroClass: 'knight' | 'rogue' | 'alchemist'): void {
    this.unlock();
    if (heroClass === 'knight') {
      // Звон стали и тяжёлой брони
      this.noise(0.055, 'highpass', 2600, 0.07, 0, 1.6);
      this.tone(this.jitter(587.33, 0.03), 0.14, 'triangle', 0.095, 0, 520);
      this.tone(this.jitter(1174.66, 0.03), 0.22, 'sine', 0.065, 0.015, 1090);
      this.tone(this.jitter(1760, 0.03), 0.16, 'sine', 0.038, 0.03, 1680);
    } else if (heroClass === 'rogue') {
      // Быстрый свист клинка
      this.noise(0.075, 'bandpass', this.jitter(2400, 0.06), 0.075, 0, 2.2);
      this.noise(0.045, 'highpass', 3600, 0.05, 0.02, 1.4);
      this.tone(this.jitter(1420, 0.05), 0.085, 'triangle', 0.075, 0, 520);
      this.tone(this.jitter(880, 0.05), 0.07, 'sine', 0.055, 0.03, 420);
    } else {
      // Алхимический бульк + стеклянный звон
      this.tone(this.jitter(280, 0.05), 0.075, 'sine', 0.085, 0, 560);
      this.tone(this.jitter(390, 0.05), 0.08, 'sine', 0.075, 0.045, 720);
      this.tone(this.jitter(1568, 0.03), 0.18, 'sine', 0.05, 0.08, 1540);
      this.tone(this.jitter(2349, 0.03), 0.14, 'sine', 0.032, 0.095, 2320);
    }
  }

  public playModifierPick(): void {
    this.unlock();
    // Благородный магический аккорд (Gadd9)
    this.tone(392.0, 0.18, 'triangle', 0.09, 0);
    this.tone(493.88, 0.2, 'triangle', 0.085, 0.045);
    this.tone(587.33, 0.24, 'sine', 0.09, 0.09);
    this.tone(880.0, 0.34, 'sine', 0.095, 0.135);
    this.tone(1174.66, 0.28, 'sine', 0.05, 0.165);
  }

  public playLoopAdvance(): void {
    this.unlock();
    // Торжественная короткая фанфара перехода на новый Круг
    this.tone(146.83, 0.42, 'triangle', 0.08, 0);
    this.tone(293.66, 0.14, 'triangle', 0.1, 0);
    this.tone(440.0, 0.15, 'triangle', 0.105, 0.09);
    this.tone(587.33, 0.18, 'triangle', 0.115, 0.18);
    this.tone(739.99, 0.28, 'sine', 0.11, 0.27);
    this.tone(880.0, 0.38, 'sine', 0.12, 0.32);
  }

  public playSlotLock(locked: boolean): void {
    this.unlock();
    if (locked) {
      // Чёткий металлический щелчок закрытия замка
      this.noise(0.03, 'highpass', 2800, 0.055, 0, 1.8);
      this.tone(this.jitter(920, 0.04), 0.055, 'triangle', 0.085, 0, 540);
      this.tone(this.jitter(1480, 0.04), 0.05, 'sine', 0.05, 0.012, 1120);
    } else {
      // Более лёгкий восходящий щелчок снятия замка
      this.noise(0.028, 'bandpass', 2200, 0.045, 0, 2.0);
      this.tone(this.jitter(560, 0.04), 0.055, 'triangle', 0.075, 0, 880);
      this.tone(this.jitter(1140, 0.04), 0.05, 'sine', 0.045, 0.012, 1420);
    }
  }

  // === COMBAT ===
  public playWeaponHit(defId: ItemId | undefined, isCrit: boolean): void {
    if (defId === 'dagger' || defId === 'venom_fang') {
      // Быстрый тонкий «чик»
      this.noise(0.045, 'highpass', this.jitter(2900, 0.08), 0.07);
      this.tone(this.jitter(880, 0.08), 0.05, 'triangle', 0.07, 0, 380);
    } else if (defId === 'axe' || defId === 'greatsword') {
      // Тяжёлый глухой рубящий удар
      this.tone(this.jitter(135, 0.06), 0.13, 'sawtooth', 0.12, 0, 48);
      this.noise(0.11, 'lowpass', this.jitter(620, 0.08), 0.11);
    } else if (defId === 'fire_orb' || defId === 'flame_blade') {
      // Огненный всплеск + звон
      this.noise(0.12, 'bandpass', this.jitter(950, 0.1), 0.1, 0, 1.4);
      this.tone(this.jitter(340, 0.07), 0.1, 'sawtooth', 0.09, 0, 140);
    } else if (defId === 'vamp_fang') {
      // Кровавый укус
      this.tone(this.jitter(620, 0.06), 0.08, 'triangle', 0.085, 0, 260);
      this.noise(0.05, 'bandpass', 2100, 0.055);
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

  public playFatigue(isStart = false): void {
    if (isStart) {
      // Тревожный приглушённый двойной импульс старта Изнурения
      this.tone(92, 0.16, 'sine', 0.1, 0, 54);
      this.tone(138, 0.15, 'triangle', 0.06, 0.01, 86);
      this.noise(0.14, 'lowpass', 280, 0.055, 0, 1.0);
      this.tone(86, 0.2, 'sine', 0.095, 0.15, 48);
      this.tone(128, 0.18, 'triangle', 0.055, 0.16, 78);
    } else {
      // Приглушённый тревожный тик Изнурения
      this.tone(this.jitter(96, 0.05), 0.12, 'sine', 0.07, 0, 58);
      this.tone(this.jitter(144, 0.05), 0.1, 'triangle', 0.04, 0.008, 118);
      this.noise(0.075, 'lowpass', 300, 0.035, 0, 1.1);
    }
  }

  public playBossTelegraph(): void {
    // Короткий низкий нарастающий сигнал перед сильным ударом босса
    this.tone(95, 0.26, 'sawtooth', 0.075, 0, 210);
    this.tone(142, 0.24, 'triangle', 0.06, 0.025, 315);
    this.noise(0.22, 'lowpass', 340, 0.045, 0, 1.2);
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
