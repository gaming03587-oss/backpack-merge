import { sound } from '../audio/sound';
import { getBiomeForWave, type BiomeId } from '../config/biomes';
import { t, tEnemyName } from '../i18n';
import type { BattleSimulation } from '../systems/battleEngine';
import type { ActiveTrigger, BattleEvent, ItemId } from '../types';
import { drawBiomeBackdrop, roundRectPath } from './biomeBackdrops';

interface FloatingText {
  side: 'player' | 'enemy';
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  scale: number;
  age: number;
  life: number;
  maxLife: number;
  isBlocked?: boolean;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  gravity?: number;
  round?: boolean;
}

type EffectKind =
  | 'sword_slash'
  | 'dagger_slash'
  | 'axe_cleave'
  | 'arrow'
  | 'shield_arc'
  | 'heal_motes'
  | 'poison_orb'
  | 'enemy_strike'
  | 'hit_ring';

interface VisualEffect {
  kind: EffectKind;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  life: number;
  maxLife: number;
  seed: number;
  color?: string;
  radius?: number;
}

export interface BattleRenderOptions {
  battleOver?: boolean;
  winner?: 'player' | 'enemy' | 'draw';
}

const ITEM_ACCENT: Record<ItemId, string> = {
  sword: '#d9c49e',
  dagger: '#cfdbe6',
  axe: '#e0b688',
  bow: '#a3c995',
  shield: '#76a9db',
  potion: '#6ecc82',
  poison_staff: '#69d173',
  power_rune: '#e5b54f',
};

export class BattleCanvasRenderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D | null;
  private floats: FloatingText[] = [];
  private particles: Particle[] = [];
  private effects: VisualEffect[] = [];

  private playerLunge = 0;
  private enemyLunge = 0;
  private playerRecoil = 0;
  private enemyRecoil = 0;
  private playerHitFlash = 0;
  private enemyHitFlash = 0;
  private playerKoProgress = 0;
  private enemyKoProgress = 0;

  private playerDisplayHp: number | null = null;
  private enemyDisplayHp: number | null = null;
  private lastKnownPlayerHp: number | null = null;
  private lastKnownEnemyHp: number | null = null;

  private shakeTime = 0;
  private maxShake = 0.001;
  private shakeMag = 0;
  private hitstopTime = 0;
  private poisonBubbleTimer = 0;

  private fxClock = 0;
  private lastFloatTimePlayer = -10;
  private lastFloatStackPlayer = 0;
  private lastFloatTimeEnemy = -10;
  private lastFloatStackEnemy = 0;

  private menuElapsed = 0;
  private menuLastNow = 0;

  private width = 0;
  private height = 0;
  private readonly onResize = (): void => this.resize();

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    if (!this.ctx) {
      console.warn('[BattleCanvasRenderer] Canvas 2D context unavailable');
      return;
    }
    this.resize();
    window.addEventListener('resize', this.onResize);
  }

  public dispose(): void {
    window.removeEventListener('resize', this.onResize);
  }

  private prefersReducedMotion(): boolean {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  private syncSize(): boolean {
    if (!this.ctx) return false;
    const rect = this.canvas.getBoundingClientRect();
    const cssW = Math.floor(rect.width);
    const cssH = Math.floor(rect.height);
    if (cssW <= 0 || cssH <= 0) {
      return false;
    }
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetW = Math.floor(cssW * dpr);
    const targetH = Math.floor(cssH * dpr);
    if (
      this.width !== cssW ||
      this.height !== cssH ||
      this.canvas.width !== targetW ||
      this.canvas.height !== targetH
    ) {
      this.width = cssW;
      this.height = cssH;
      this.canvas.width = targetW;
      this.canvas.height = targetH;
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    return true;
  }

  public resize(): void {
    this.syncSize();
  }

  public resetEffects(): void {
    this.floats = [];
    this.particles = [];
    this.effects = [];
    this.playerLunge = 0;
    this.enemyLunge = 0;
    this.playerRecoil = 0;
    this.enemyRecoil = 0;
    this.playerHitFlash = 0;
    this.enemyHitFlash = 0;
    this.playerKoProgress = 0;
    this.enemyKoProgress = 0;
    this.playerDisplayHp = null;
    this.enemyDisplayHp = null;
    this.lastKnownPlayerHp = null;
    this.lastKnownEnemyHp = null;
    this.shakeTime = 0;
    this.maxShake = 0.001;
    this.shakeMag = 0;
    this.hitstopTime = 0;
    this.poisonBubbleTimer = 0;
    this.fxClock = 0;
    this.lastFloatTimePlayer = -10;
    this.lastFloatStackPlayer = 0;
    this.lastFloatTimeEnemy = -10;
    this.lastFloatStackEnemy = 0;
  }

  private triggerShake(mag: number, duration: number): void {
    if (this.prefersReducedMotion()) return;
    if (this.shakeTime <= 0 || mag >= this.shakeMag) {
      this.shakeMag = mag;
      this.shakeTime = duration;
      this.maxShake = Math.max(0.001, duration);
    }
  }

  private pushFloat(
    side: 'player' | 'enemy',
    baseX: number,
    baseY: number,
    vy: number,
    text: string,
    color: string,
    scale: number,
    life: number,
    isBlocked = false,
  ): void {
    const now = this.fxClock;
    const prevTime = side === 'player' ? this.lastFloatTimePlayer : this.lastFloatTimeEnemy;
    let stack = side === 'player' ? this.lastFloatStackPlayer : this.lastFloatStackEnemy;

    if (now - prevTime <= 0.25) {
      stack = Math.min(4, stack + 1);
    } else {
      stack = 0;
    }

    if (side === 'player') {
      this.lastFloatTimePlayer = now;
      this.lastFloatStackPlayer = stack;
    } else {
      this.lastFloatTimeEnemy = now;
      this.lastFloatStackEnemy = stack;
    }

    const jitterX = (Math.random() - 0.5) * 26;
    this.floats.push({
      side,
      x: baseX + jitterX,
      y: baseY - stack * 20,
      vy,
      text,
      color,
      scale,
      age: 0,
      life,
      maxLife: life,
      isBlocked,
    });
  }

  public pushEvents(events: BattleEvent[]): void {
    const w = Math.max(1, this.width || 640);
    const h = Math.max(1, this.height || 480);
    const px = w * 0.28;
    const ex = w * 0.72;
    const floorY = h * 0.62;
    const cy = floorY - 38;
    const reduced = this.prefersReducedMotion();

    for (const ev of events) {
      const targetX = ev.target === 'player' ? px : ex;

      if (ev.type === 'damage' || ev.type === 'crit') {
        const isCrit = ev.type === 'crit';
        const fullyBlocked =
          ev.target === 'player' && (ev.absorbed ?? 0) >= ev.amount && ev.amount > 0;
        if (ev.target === 'enemy') {
          this.enemyHitFlash = reduced ? 0.35 : 1;
          this.enemyRecoil = 1;
          if (ev.sourceDefId !== undefined) {
            sound.playWeaponHit(ev.sourceDefId, isCrit);
            this.playerLunge = 1;
            this.spawnWeaponEffect(ev.sourceDefId, px, cy, ex, cy);
            if (!isCrit && ev.sourceDefId === 'axe') {
              this.triggerShake(3, 0.1);
            }
          }
        } else {
          sound.playEnemyHit(fullyBlocked);
          this.enemyLunge = 1;
          this.playerHitFlash = reduced ? 0.3 : 1;
          this.playerRecoil = fullyBlocked ? 0.5 : 1;
          this.effects.push({
            kind: 'enemy_strike',
            x1: px,
            y1: cy,
            x2: px,
            y2: cy,
            life: 0.24,
            maxLife: 0.24,
            seed: Math.random(),
          });
        }

        if (!reduced) {
          this.effects.push({
            kind: 'hit_ring',
            x1: targetX,
            y1: cy,
            x2: targetX,
            y2: cy,
            life: isCrit ? 0.28 : 0.19,
            maxLife: isCrit ? 0.28 : 0.19,
            seed: Math.random(),
            color: fullyBlocked ? '#8ec0f2' : isCrit ? '#ffe399' : '#ffffff',
            radius: isCrit ? 48 : 32,
          });
        }

        if (isCrit) {
          this.triggerShake(6, 0.22);
          if (!reduced) {
            this.hitstopTime = Math.max(this.hitstopTime, 0.04);
          }
        }

        if (fullyBlocked) {
          this.pushFloat(
            ev.target,
            targetX,
            cy - 40,
            -40,
            t('blockedLabel'),
            '#96c5f2',
            0.96,
            0.85,
            true,
          );
          this.effects.push({
            kind: 'shield_arc',
            x1: px + 24,
            y1: cy,
            x2: px + 24,
            y2: cy,
            life: 0.3,
            maxLife: 0.3,
            seed: Math.random(),
          });
        } else {
          this.pushFloat(
            ev.target,
            targetX,
            cy - 38,
            isCrit ? -66 : -48,
            isCrit ? `-${ev.amount}!` : `-${ev.amount}`,
            isCrit ? '#f2c14e' : '#eb5950',
            isCrit ? 1.38 : 1.04,
            0.9,
          );
        }

        this.spawnParticles(
          targetX,
          cy,
          fullyBlocked ? '#7aaee0' : isCrit ? '#f2c14e' : '#c93e36',
          isCrit ? 12 : 6,
        );
      } else if (ev.type === 'armor') {
        sound.playShield();
        this.effects.push({
          kind: 'shield_arc',
          x1: px + 26,
          y1: cy,
          x2: px + 26,
          y2: cy,
          life: 0.34,
          maxLife: 0.34,
          seed: Math.random(),
        });
        this.pushFloat(
          'player',
          px,
          cy - 44,
          -38,
          `+${ev.amount} ${t('armorLabel')}`,
          '#84b2e0',
          0.92,
          0.85,
        );
      } else if (ev.type === 'heal') {
        sound.playHeal();
        this.effects.push({
          kind: 'heal_motes',
          x1: px,
          y1: floorY - 12,
          x2: px,
          y2: cy - 30,
          life: 0.45,
          maxLife: 0.45,
          seed: Math.random(),
        });
        this.pushFloat(
          'player',
          px,
          cy - 48,
          -42,
          `+${ev.amount} ${t('hpShort')}`,
          '#72c481',
          1.0,
          0.9,
        );
      } else if (ev.type === 'poison_apply') {
        sound.playPoison();
        this.effects.push({
          kind: 'poison_orb',
          x1: px + 24,
          y1: cy - 8,
          x2: ex - 10,
          y2: cy - 4,
          life: 0.26,
          maxLife: 0.26,
          seed: Math.random(),
        });
        this.pushFloat(
          'enemy',
          ex,
          cy - 50,
          -36,
          `+${ev.amount} ${t('poisonLabel')}`,
          '#76cf7e',
          0.9,
          0.85,
        );
      } else if (ev.type === 'poison_tick') {
        sound.playPoisonTick();
        this.pushFloat(
          ev.target,
          targetX,
          cy - 28,
          -36,
          `-${ev.amount}`,
          '#5ec467',
          0.98,
          0.8,
        );
      } else if (ev.type === 'fatigue') {
        this.pushFloat(
          ev.target,
          targetX,
          cy - 60,
          -32,
          `-${ev.amount}`,
          '#c285e8',
          1.05,
          0.9,
        );
      }
    }
  }

  private spawnWeaponEffect(
    defId: BattleEvent['sourceDefId'],
    px: number,
    py: number,
    ex: number,
    ey: number,
  ): void {
    const seed = Math.random();
    if (defId === 'bow') {
      this.effects.push({
        kind: 'arrow',
        x1: px + 22,
        y1: py - 10 + (seed - 0.5) * 14,
        x2: ex - 10,
        y2: ey - 6 + (seed - 0.5) * 14,
        life: 0.22,
        maxLife: 0.22,
        seed,
      });
    } else if (defId === 'dagger') {
      this.effects.push({
        kind: 'dagger_slash',
        x1: ex,
        y1: ey,
        x2: ex,
        y2: ey,
        life: 0.19,
        maxLife: 0.19,
        seed,
      });
    } else if (defId === 'axe') {
      this.effects.push({
        kind: 'axe_cleave',
        x1: ex,
        y1: ey,
        x2: ex,
        y2: ey,
        life: 0.28,
        maxLife: 0.28,
        seed,
      });
    } else {
      this.effects.push({
        kind: 'sword_slash',
        x1: ex,
        y1: ey,
        x2: ex,
        y2: ey,
        life: 0.24,
        maxLife: 0.24,
        seed,
      });
    }
  }

  private spawnParticles(x: number, y: number, color: string, count: number): void {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 55 + Math.random() * 115;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 30,
        size: 2.5 + Math.random() * 3.2,
        color,
        life: 0.44,
        maxLife: 0.44,
        gravity: 260,
      });
    }
  }

  private spawnPoisonBubbles(x: number, y: number): void {
    this.particles.push({
      x: x + (Math.random() - 0.5) * 30,
      y: y - 16 - Math.random() * 44,
      vx: (Math.random() - 0.5) * 14,
      vy: -28 - Math.random() * 24,
      size: 3 + Math.random() * 3,
      color: Math.random() > 0.4 ? '#63d16e' : '#9cf0a1',
      life: 0.72,
      maxLife: 0.72,
      gravity: -18,
      round: true,
    });
  }

  /** Renders the animated atmospheric biome backdrop behind the Menu screen. */
  public renderMenuBackdrop(biome: BiomeId = 'tavern'): void {
    const ctx = this.ctx;
    if (!ctx) return;
    if (!this.syncSize()) return;

    const now = performance.now();
    const dt = this.menuLastNow > 0 ? Math.min(0.1, (now - this.menuLastNow) / 1000) : 0.016;
    this.menuLastNow = now;
    if (!this.prefersReducedMotion()) {
      this.menuElapsed += dt;
    }

    const w = this.width;
    const h = this.height;
    const floorY = h * 0.68;

    drawBiomeBackdrop(ctx, biome, w, h, floorY, this.menuElapsed);

    // Subtle warm vignette scrim so menu text stays crisp & legible
    const scrim = ctx.createRadialGradient(
      w * 0.5,
      h * 0.44,
      Math.min(w, h) * 0.14,
      w * 0.5,
      h * 0.5,
      Math.max(w, h) * 0.78,
    );
    scrim.addColorStop(0, 'rgba(18, 12, 8, 0.22)');
    scrim.addColorStop(1, 'rgba(12, 8, 6, 0.7)');
    ctx.fillStyle = scrim;
    ctx.fillRect(0, 0, w, h);
  }

  public render(sim: BattleSimulation, dt: number, opts?: BattleRenderOptions): void {
    const ctx = this.ctx;
    if (!ctx) return;
    if (!this.syncSize()) return;

    const w = this.width;
    const h = this.height;
    const reduced = this.prefersReducedMotion();

    // Detect KO edge to trigger brief hitstop & KO shake
    if (this.lastKnownPlayerHp === null) {
      this.lastKnownPlayerHp = sim.player.hp;
      this.playerDisplayHp = sim.player.hp;
    }
    if (this.lastKnownEnemyHp === null) {
      this.lastKnownEnemyHp = sim.enemy.hp;
      this.enemyDisplayHp = sim.enemy.hp;
    }
    if (
      (this.lastKnownEnemyHp > 0 && sim.enemy.hp <= 0) ||
      (this.lastKnownPlayerHp > 0 && sim.player.hp <= 0)
    ) {
      this.triggerShake(5, 0.2);
      if (!reduced) {
        this.hitstopTime = Math.max(this.hitstopTime, 0.04);
      }
    }
    this.lastKnownPlayerHp = sim.player.hp;
    this.lastKnownEnemyHp = sim.enemy.hp;

    // Hitstop pauses visual decay momentarily for crisp impact punch
    const inHitstop = this.hitstopTime > 0;
    if (inHitstop) {
      this.hitstopTime = Math.max(0, this.hitstopTime - dt);
    }
    const animDt = inHitstop ? 0 : dt;
    this.fxClock += animDt;

    this.playerLunge = Math.max(0, this.playerLunge - animDt * 5);
    this.enemyLunge = Math.max(0, this.enemyLunge - animDt * 5);
    this.playerRecoil = Math.max(0, this.playerRecoil - animDt * 6.5);
    this.enemyRecoil = Math.max(0, this.enemyRecoil - animDt * 6.5);
    this.playerHitFlash = Math.max(0, this.playerHitFlash - animDt * 5.2);
    this.enemyHitFlash = Math.max(0, this.enemyHitFlash - animDt * 5.2);
    this.shakeTime = Math.max(0, this.shakeTime - dt);

    // Lerp trailing HP lag bars
    const lerpRate = Math.min(1, animDt * 5.5);
    if (this.playerDisplayHp !== null) {
      if (sim.player.hp > this.playerDisplayHp) {
        this.playerDisplayHp = sim.player.hp;
      } else {
        this.playerDisplayHp += (sim.player.hp - this.playerDisplayHp) * lerpRate;
        if (Math.abs(this.playerDisplayHp - sim.player.hp) < 0.25) {
          this.playerDisplayHp = sim.player.hp;
        }
      }
    }
    if (this.enemyDisplayHp !== null) {
      if (sim.enemy.hp > this.enemyDisplayHp) {
        this.enemyDisplayHp = sim.enemy.hp;
      } else {
        this.enemyDisplayHp += (sim.enemy.hp - this.enemyDisplayHp) * lerpRate;
        if (Math.abs(this.enemyDisplayHp - sim.enemy.hp) < 0.25) {
          this.enemyDisplayHp = sim.enemy.hp;
        }
      }
    }

    // Determine KO state during battle end delay
    const battleOver = opts?.battleOver ?? sim.outcome !== 'ongoing';
    const winner =
      opts?.winner ??
      (sim.outcome === 'victory'
        ? 'player'
        : sim.outcome === 'defeat'
          ? 'enemy'
          : undefined);

    const playerDead =
      sim.player.hp <= 0 || (battleOver && winner === 'enemy') || (battleOver && winner === 'draw');
    const enemyDead =
      sim.enemy.hp <= 0 || (battleOver && winner === 'player') || (battleOver && winner === 'draw');

    if (playerDead) {
      this.playerKoProgress = Math.min(1, this.playerKoProgress + animDt * 2.2);
    } else {
      this.playerKoProgress = Math.max(0, this.playerKoProgress - animDt * 4);
    }
    if (enemyDead) {
      this.enemyKoProgress = Math.min(1, this.enemyKoProgress + animDt * 2.2);
    } else {
      this.enemyKoProgress = Math.max(0, this.enemyKoProgress - animDt * 4);
    }

    const floorY = h * 0.62;
    const biome = getBiomeForWave(sim.wave);

    // Floating poison bubbles
    if (!inHitstop && !reduced && (sim.enemy.poisonStacks > 0 || sim.player.poisonStacks > 0)) {
      this.poisonBubbleTimer += animDt;
      if (this.poisonBubbleTimer >= 0.26) {
        this.poisonBubbleTimer = 0;
        if (sim.enemy.poisonStacks > 0 && !enemyDead) {
          this.spawnPoisonBubbles(w * 0.72, floorY);
        }
        if (sim.player.poisonStacks > 0 && !playerDead) {
          this.spawnPoisonBubbles(w * 0.28, floorY);
        }
      }
    }

    ctx.save();
    if (this.shakeTime > 0 && !reduced) {
      const decay = this.shakeTime / Math.max(0.001, this.maxShake);
      const mag = this.shakeMag * decay * decay;
      const dx = (Math.random() - 0.5) * mag * 2;
      const dy = (Math.random() - 0.5) * mag * 2;
      ctx.translate(dx, dy);
    }

    drawBiomeBackdrop(ctx, biome.id, w, h, floorY, sim.elapsed);

    const playerRecoilPx = -Math.sin(this.playerRecoil * Math.PI) * 10;
    const enemyRecoilPx = Math.sin(this.enemyRecoil * Math.PI) * 10;
    const px = w * 0.28 + Math.sin(this.playerLunge * Math.PI) * 26 + playerRecoilPx;
    const ex = w * 0.72 - Math.sin(this.enemyLunge * Math.PI) * 26 + enemyRecoilPx;
    const baseY = floorY;

    this.drawFighter(
      ctx,
      px,
      baseY,
      true,
      false,
      biome.id,
      this.playerHitFlash,
      this.playerLunge,
      this.playerKoProgress,
      sim.elapsed,
    );
    this.drawFighter(
      ctx,
      ex,
      baseY,
      false,
      sim.isBoss,
      biome.id,
      this.enemyHitFlash,
      this.enemyLunge,
      this.enemyKoProgress,
      sim.elapsed,
    );

    // Weapon & skill effects
    this.renderVisualEffects(ctx, animDt);

    // Status bars
    const barW = Math.min(200, w * 0.37);
    const localizedEnemy = tEnemyName(sim.wave, sim.isBoss);
    const panelY = baseY + 46;
    this.drawStatusPanel(
      ctx,
      w * 0.28,
      panelY,
      barW,
      t('hero'),
      sim.player,
      this.playerDisplayHp ?? sim.player.hp,
      false,
      sim.elapsed,
      reduced,
    );
    this.drawStatusPanel(
      ctx,
      w * 0.72,
      panelY,
      barW,
      localizedEnemy,
      sim.enemy,
      this.enemyDisplayHp ?? sim.enemy.hp,
      sim.isBoss,
      sim.elapsed,
      reduced,
    );

    // Active item cooldown strip in bottom dead band (skip if too cramped)
    const statusBottom = panelY + 54;
    if (h >= 360 && h - statusBottom >= 50 && sim.player.triggers.length > 0) {
      this.drawCooldownStrip(ctx, w, h, sim.player.triggers);
    }

    // Elapsed clock & Fatigue
    ctx.fillStyle = sim.elapsed >= 30 ? '#d28ef0' : '#a8967e';
    ctx.font = '700 12px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    const fatigueLabel = sim.elapsed >= 30 ? ` · ${t('fatigue').toUpperCase()}` : '';
    ctx.fillText(`${sim.elapsed.toFixed(1)}${t('sec')}${fatigueLabel}`, w * 0.5, floorY - 124);

    // Particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= animDt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * animDt;
      p.y += p.vy * animDt;
      p.vy += (p.gravity ?? 260) * animDt;
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      if (p.round) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * 0.55, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(20, 48, 22, 0.5)';
        ctx.lineWidth = 1;
        ctx.stroke();
      } else {
        ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
      }
    }
    ctx.globalAlpha = 1;

    // Floating combat numbers with spring pop-in
    for (let i = this.floats.length - 1; i >= 0; i--) {
      const f = this.floats[i];
      f.life -= animDt;
      f.age += animDt;
      if (f.life <= 0) {
        this.floats.splice(i, 1);
        continue;
      }
      f.y += f.vy * animDt;
      f.vy *= Math.pow(0.96, animDt * 60);
      const popT = Math.min(1, f.age / 0.12);
      const popScale = reduced ? 1 : 1.35 - 0.35 * (1 - Math.pow(1 - popT, 3));
      const alpha = Math.min(1, (f.life / f.maxLife) * 1.45);
      ctx.save();
      ctx.translate(f.x, f.y);
      ctx.scale(popScale, popScale);
      ctx.globalAlpha = alpha;
      ctx.font = `800 ${Math.round(17 * f.scale)}px "Segoe UI", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if (f.isBlocked) {
        // Subtle shield backdrop pill for blocked hits
        const tw = ctx.measureText(f.text).width;
        const pw = tw + 16;
        ctx.fillStyle = 'rgba(25, 48, 74, 0.85)';
        ctx.strokeStyle = '#7bb4eb';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        roundRectPath(ctx, -pw / 2, -12, pw, 24, 6);
        ctx.fill();
        ctx.stroke();
      }
      ctx.lineWidth = 3.2;
      ctx.strokeStyle = 'rgba(12, 9, 6, 0.92)';
      ctx.strokeText(f.text, 0, 0);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, 0, 0);
      ctx.restore();
    }

    ctx.restore();
  }

  private renderVisualEffects(ctx: CanvasRenderingContext2D, dt: number): void {
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const fx = this.effects[i];
      fx.life -= dt;
      if (fx.life <= 0) {
        this.effects.splice(i, 1);
        continue;
      }

      const progress = 1 - fx.life / fx.maxLife; // 0 -> 1
      const fade = Math.max(0, 1 - progress);

      ctx.save();
      if (fx.kind === 'hit_ring') {
        const radius = (fx.radius ?? 34) * (0.35 + progress * 0.85);
        ctx.globalAlpha = fade * 0.78;
        ctx.strokeStyle = fx.color ?? '#ffffff';
        ctx.lineWidth = 3.5 * fade + 0.8;
        ctx.beginPath();
        ctx.arc(fx.x1, fx.y1, radius, 0, Math.PI * 2);
        ctx.stroke();
      } else if (fx.kind === 'sword_slash') {
        // Double-layer tapered arc: warm steel outer trail + bright white core
        const cx = fx.x1 - 24;
        const cy = fx.y1 + 2;
        const r = 38;
        const startA = -0.95 + progress * 0.5;
        const endA = 0.58 + progress * 0.22;
        ctx.lineCap = 'round';
        ctx.globalAlpha = fade * 0.65;
        ctx.strokeStyle = '#d7c3a0';
        ctx.lineWidth = 9.5 * fade + 1.5;
        ctx.beginPath();
        ctx.arc(cx, cy, r, startA, endA);
        ctx.stroke();

        ctx.globalAlpha = fade * 0.92;
        ctx.strokeStyle = '#f8fbff';
        ctx.lineWidth = 3.4 * fade + 0.8;
        ctx.beginPath();
        ctx.arc(cx, cy, r + 1.5, startA + 0.08, endA - 0.05);
        ctx.stroke();
      } else if (fx.kind === 'dagger_slash') {
        // Crisp double-layer twin quick slashes
        const ox = (fx.seed - 0.5) * 16;
        const oy = (fx.seed - 0.5) * 14;
        ctx.lineCap = 'round';

        ctx.globalAlpha = fade * 0.6;
        ctx.strokeStyle = '#9ec0de';
        ctx.lineWidth = 6 * fade + 1;
        ctx.beginPath();
        ctx.moveTo(fx.x1 - 20 + ox, fx.y1 - 15 + oy);
        ctx.lineTo(fx.x1 + 16 + ox, fx.y1 + 12 + oy);
        ctx.moveTo(fx.x1 + 14 + ox, fx.y1 - 18 + oy);
        ctx.lineTo(fx.x1 - 16 + ox, fx.y1 + 10 + oy);
        ctx.stroke();

        ctx.globalAlpha = fade * 0.9;
        ctx.strokeStyle = '#f4f9ff';
        ctx.lineWidth = 2.4 * fade + 0.6;
        ctx.beginPath();
        ctx.moveTo(fx.x1 - 18 + ox, fx.y1 - 13 + oy);
        ctx.lineTo(fx.x1 + 14 + ox, fx.y1 + 10 + oy);
        ctx.moveTo(fx.x1 + 12 + ox, fx.y1 - 16 + oy);
        ctx.lineTo(fx.x1 - 14 + ox, fx.y1 + 8 + oy);
        ctx.stroke();
      } else if (fx.kind === 'axe_cleave') {
        // Heavy double-layer downward arc
        const cx = fx.x1 - 20;
        const cy = fx.y1 + 10;
        const r = 47;
        const startA = -1.32 + progress * 0.5;
        const endA = 0.34 + progress * 0.2;
        ctx.lineCap = 'round';

        ctx.globalAlpha = fade * 0.68;
        ctx.strokeStyle = '#e0a96e';
        ctx.lineWidth = 13 * fade + 2;
        ctx.beginPath();
        ctx.arc(cx, cy, r, startA, endA);
        ctx.stroke();

        ctx.globalAlpha = fade * 0.95;
        ctx.strokeStyle = '#fff5df';
        ctx.lineWidth = 4.6 * fade + 1;
        ctx.beginPath();
        ctx.arc(cx, cy, r + 2, startA + 0.08, endA - 0.06);
        ctx.stroke();
      } else if (fx.kind === 'arrow') {
        const prog = Math.min(1, progress * 1.25);
        const curX = fx.x1 + (fx.x2 - fx.x1) * prog;
        const arcY = -Math.sin(prog * Math.PI) * 18;
        const curY = fx.y1 + (fx.y2 - fx.y1) * prog + arcY;
        const prevProg = Math.max(0, prog - 0.16);
        const tailX = fx.x1 + (fx.x2 - fx.x1) * prevProg;
        const tailY = fx.y1 + (fx.y2 - fx.y1) * prevProg - Math.sin(prevProg * Math.PI) * 18;

        ctx.globalAlpha = fade * 0.85;
        ctx.strokeStyle = '#e8d0a0';
        ctx.lineWidth = 2.6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(tailX, tailY);
        ctx.lineTo(curX, curY);
        ctx.stroke();

        ctx.fillStyle = '#f5f8fc';
        ctx.beginPath();
        ctx.arc(curX, curY, 2.8, 0, Math.PI * 2);
        ctx.fill();
      } else if (fx.kind === 'shield_arc') {
        ctx.globalAlpha = fade * 0.7;
        ctx.strokeStyle = '#7bb4eb';
        ctx.lineWidth = 5.5 * fade + 1;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(fx.x1 - 18, fx.y1, 35 + progress * 6, -0.82, 0.82);
        ctx.stroke();

        ctx.globalAlpha = fade * 0.88;
        ctx.strokeStyle = '#e1f0ff';
        ctx.lineWidth = 2 * fade + 0.5;
        ctx.beginPath();
        ctx.arc(fx.x1 - 18, fx.y1, 36 + progress * 6, -0.68, 0.68);
        ctx.stroke();
      } else if (fx.kind === 'heal_motes') {
        ctx.globalAlpha = fade * 0.78;
        ctx.strokeStyle = '#7be08d';
        ctx.lineWidth = 2.2;
        ctx.lineCap = 'round';
        for (let k = -1; k <= 1; k++) {
          const mx = fx.x1 + k * 15 + Math.sin(progress * 5 + k) * 3;
          const my = fx.y1 - progress * 40 - Math.abs(k) * 8;
          ctx.beginPath();
          ctx.moveTo(mx - 3.5, my);
          ctx.lineTo(mx + 3.5, my);
          ctx.moveTo(mx, my - 3.5);
          ctx.lineTo(mx, my + 3.5);
          ctx.stroke();
        }
      } else if (fx.kind === 'poison_orb') {
        const prog = Math.min(1, progress * 1.15);
        const curX = fx.x1 + (fx.x2 - fx.x1) * prog;
        const curY = fx.y1 + (fx.y2 - fx.y1) * prog - Math.sin(prog * Math.PI) * 24;
        ctx.globalAlpha = fade * 0.8;
        ctx.fillStyle = '#5ec467';
        ctx.beginPath();
        ctx.arc(curX, curY, 5.2 * fade + 1.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#c4f5c7';
        ctx.beginPath();
        ctx.arc(curX, curY, 2.2 * fade + 0.8, 0, Math.PI * 2);
        ctx.fill();
      } else if (fx.kind === 'enemy_strike') {
        ctx.lineCap = 'round';
        ctx.globalAlpha = fade * 0.6;
        ctx.strokeStyle = '#cf3f36';
        ctx.lineWidth = 7.5 * fade + 1.2;
        ctx.beginPath();
        ctx.moveTo(fx.x1 + 18, fx.y1 - 20);
        ctx.lineTo(fx.x1 - 16, fx.y1 + 16);
        ctx.stroke();

        ctx.globalAlpha = fade * 0.9;
        ctx.strokeStyle = '#ffd6cf';
        ctx.lineWidth = 2.6 * fade + 0.7;
        ctx.beginPath();
        ctx.moveTo(fx.x1 + 16, fx.y1 - 18);
        ctx.lineTo(fx.x1 - 14, fx.y1 + 14);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  private drawFighter(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    isHero: boolean,
    isBoss: boolean,
    biome: BiomeId,
    hitFlash: number,
    lunge: number,
    koProgress: number,
    elapsed: number,
  ): void {
    const breathPhase = elapsed * 3.8 + (isHero ? 0 : 1.9);
    const breath = Math.sin(breathPhase);
    const bob = breath * 2.2 * (1 - koProgress);
    const baseScale = isBoss ? 1.26 : 1.0;
    const stretchY = 1 + breath * 0.025 * (1 - koProgress);
    const squashX = 1 - breath * 0.02 * (1 - koProgress);
    const swing = Math.sin(lunge * Math.PI);

    ctx.save();
    // Ground shadow stays planted on floor
    ctx.fillStyle = `rgba(0, 0, 0, ${(0.45 * (1 - koProgress * 0.45)).toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(x, y + 7, (isBoss ? 36 : 28) * (1 + koProgress * 0.25), 9, 0, 0, Math.PI * 2);
    ctx.fill();

    // Fighter transform with KO tilt/fade
    ctx.globalAlpha = 1 - koProgress * 0.65;
    ctx.translate(x, y + bob);
    if (koProgress > 0) {
      const eased = 1 - Math.pow(1 - koProgress, 3);
      const tiltDir = isHero ? -1 : 1;
      ctx.translate(0, eased * 8);
      ctx.rotate(tiltDir * eased * 1.15);
    }
    ctx.scale(baseScale * squashX, baseScale * stretchY);

    const flashing = hitFlash > 0.2;

    if (isHero) {
      this.drawHeroSilhouette(ctx, flashing, swing);
    } else {
      this.drawEnemySilhouette(ctx, biome, isBoss, flashing, swing, elapsed);
    }

    ctx.restore();
  }

  private drawHeroSilhouette(
    ctx: CanvasRenderingContext2D,
    flashing: boolean,
    swing: number,
  ): void {
    // Peeked leather backpack behind hero
    ctx.fillStyle = flashing ? '#fff5e4' : '#6e4522';
    ctx.strokeStyle = '#21150c';
    ctx.lineWidth = 2;
    ctx.beginPath();
    roundRectPath(ctx, -31, -55, 18, 36, 5);
    ctx.fill();
    ctx.stroke();
    // Rolled bedroll on top of pack
    ctx.fillStyle = flashing ? '#fff5e4' : '#8c5a32';
    ctx.beginPath();
    roundRectPath(ctx, -33, -63, 18, 10, 4);
    ctx.fill();
    ctx.stroke();
    // Brass pack buckle
    ctx.fillStyle = '#e5b54f';
    ctx.fillRect(-25, -40, 6, 5);

    // Tunic / Torso
    ctx.fillStyle = flashing ? '#fff5e4' : '#7a3329';
    ctx.beginPath();
    roundRectPath(ctx, -20, -58, 40, 52, 10);
    ctx.fill();
    ctx.strokeStyle = '#c9a66b';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Cross-chest leather strap
    ctx.strokeStyle = '#3b2414';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-16, -54);
    ctx.lineTo(14, -22);
    ctx.stroke();

    // Belt
    ctx.fillStyle = '#241810';
    ctx.fillRect(-20, -24, 40, 6);
    ctx.fillStyle = '#d9a441';
    ctx.fillRect(-4, -25, 8, 8);

    // Head
    ctx.fillStyle = flashing ? '#fff5e4' : '#e6bc98';
    ctx.beginPath();
    ctx.arc(0, -72, 15.5, 0, Math.PI * 2);
    ctx.fill();

    // Iron Helm & crest
    ctx.fillStyle = flashing ? '#fff5e4' : '#9aa6b2';
    ctx.beginPath();
    ctx.arc(0, -75, 16.5, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = '#6f7b87';
    ctx.fillRect(-16.5, -76, 33, 3.5);
    ctx.fillStyle = '#c43c35';
    ctx.fillRect(-3, -96, 6, 10);

    // Eyes
    ctx.fillStyle = '#1c150f';
    ctx.fillRect(0, -74, 3.5, 3.5);
    ctx.fillRect(7.5, -74, 3.5, 3.5);

    // Curved steel blade swinging with lunge
    ctx.save();
    ctx.translate(18, -32);
    ctx.rotate(-0.45 + swing * 1.45);
    // Guard & grip
    ctx.fillStyle = '#3b2414';
    ctx.fillRect(-3, -2, 6, 11);
    ctx.fillStyle = '#d9a441';
    ctx.fillRect(-8, -4, 16, 4);
    // Curved blade path
    ctx.fillStyle = flashing ? '#ffffff' : '#dce4ec';
    ctx.strokeStyle = '#3d4854';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-2, -4);
    ctx.quadraticCurveTo(8, -24, 6, -46);
    ctx.quadraticCurveTo(-4, -30, -5, -4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  private drawEnemySilhouette(
    ctx: CanvasRenderingContext2D,
    biome: BiomeId,
    isBoss: boolean,
    flashing: boolean,
    swing: number,
    elapsed: number,
  ): void {
    // Boss dragon/bat wings behind torso
    if (isBoss) {
      const flap = Math.sin(elapsed * 5.2) * 0.14;
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.scale(side, 1);
        ctx.translate(14, -46);
        ctx.rotate(flap);
        ctx.fillStyle = flashing ? '#fff5e4' : '#3a151b';
        ctx.strokeStyle = '#e5b54f';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(28, -26);
        ctx.lineTo(36, -6);
        ctx.lineTo(22, 6);
        ctx.lineTo(14, 14);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }

    const bodyColor = flashing
      ? '#fff5e4'
      : isBoss
        ? '#612128'
        : biome === 'tavern'
          ? '#4e5938'
          : biome === 'crypt'
            ? '#2a3340'
            : biome === 'forest'
              ? '#263d2d'
              : '#4d2024';

    // Torso
    ctx.fillStyle = bodyColor;
    ctx.beginPath();
    roundRectPath(ctx, -21, -58, 42, 52, biome === 'forest' ? [14, 14, 6, 6] : 10);
    ctx.fill();
    ctx.strokeStyle = isBoss ? '#e5b54f' : 'rgba(255, 235, 205, 0.2)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Biome-specific torso detail
    if (biome === 'crypt' && !flashing) {
      // Skeleton ribcage slats
      ctx.strokeStyle = '#cfd6dc';
      ctx.lineWidth = 2.6;
      for (let ry = -48; ry <= -30; ry += 7) {
        ctx.beginPath();
        ctx.moveTo(-11, ry);
        ctx.lineTo(11, ry);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(0, -52);
      ctx.lineTo(0, -24);
      ctx.stroke();
    } else if (biome === 'forest' && !flashing) {
      // Cultist robe trim
      ctx.strokeStyle = '#6bbd7a';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(0, -56);
      ctx.lineTo(0, -8);
      ctx.stroke();
    } else {
      // Belt
      ctx.fillStyle = '#241810';
      ctx.fillRect(-21, -24, 42, 6);
      ctx.fillStyle = isBoss ? '#e5b54f' : '#8a6b3f';
      ctx.fillRect(-4, -25, 8, 8);
    }

    // Head
    const headColor = flashing
      ? '#fff5e4'
      : biome === 'tavern'
        ? '#7b8c54'
        : biome === 'crypt'
          ? '#cfd6dc'
          : biome === 'forest'
            ? '#1d2d22'
            : '#6e3430';

    if (biome === 'tavern' && !isBoss) {
      // Pointed goblin ears
      ctx.fillStyle = headColor;
      ctx.beginPath();
      ctx.moveTo(-13, -76);
      ctx.lineTo(-27, -82);
      ctx.lineTo(-14, -67);
      ctx.moveTo(13, -76);
      ctx.lineTo(27, -82);
      ctx.lineTo(14, -67);
      ctx.fill();
    }

    ctx.fillStyle = headColor;
    ctx.beginPath();
    ctx.arc(0, -72, 16, 0, Math.PI * 2);
    ctx.fill();

    if (biome === 'crypt' && !flashing) {
      // Skeleton jaw
      ctx.fillStyle = '#cfd6dc';
      ctx.fillRect(-8, -60, 16, 6);
      ctx.strokeStyle = '#1b2029';
      ctx.lineWidth = 1.4;
      for (let tx = -4; tx <= 4; tx += 4) {
        ctx.beginPath();
        ctx.moveTo(tx, -60);
        ctx.lineTo(tx, -54);
        ctx.stroke();
      }
    }

    if (biome === 'forest' && !isBoss) {
      // Cultist pointed hood
      ctx.fillStyle = flashing ? '#fff5e4' : '#213627';
      ctx.beginPath();
      ctx.moveTo(-18, -64);
      ctx.quadraticCurveTo(-14, -92, 3, -98);
      ctx.quadraticCurveTo(18, -88, 18, -64);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#0e1711';
      ctx.beginPath();
      ctx.arc(-2, -72, 11, 0, Math.PI * 2);
      ctx.fill();
    }

    if (isBoss) {
      // Grand curved horns
      ctx.fillStyle = '#e5b54f';
      ctx.beginPath();
      ctx.moveTo(-14, -82);
      ctx.lineTo(-25, -104);
      ctx.lineTo(-4, -86);
      ctx.moveTo(14, -82);
      ctx.lineTo(25, -104);
      ctx.lineTo(4, -86);
      ctx.fill();
    } else if (biome === 'citadel') {
      // Smaller demon horns
      ctx.fillStyle = '#d98a45';
      ctx.beginPath();
      ctx.moveTo(-12, -82);
      ctx.lineTo(-18, -96);
      ctx.lineTo(-5, -85);
      ctx.moveTo(12, -82);
      ctx.lineTo(18, -96);
      ctx.lineTo(5, -85);
      ctx.fill();
    }

    // Eyes (glowing for boss/cultist/citadel)
    const eyeGlow = isBoss || biome === 'citadel' || biome === 'forest';
    ctx.fillStyle =
      biome === 'crypt'
        ? '#141921'
        : biome === 'forest'
          ? '#82f09a'
          : biome === 'citadel' || isBoss
            ? '#ffcf48'
            : '#f2c94c';
    if (eyeGlow && !flashing) {
      ctx.save();
      ctx.shadowColor = ctx.fillStyle;
      ctx.shadowBlur = 7;
      ctx.fillRect(-10, -75, 4, 3.5);
      ctx.fillRect(-2, -75, 4, 3.5);
      ctx.restore();
    } else {
      ctx.fillRect(-10, -75, 4, 3.5);
      ctx.fillRect(-2, -75, 4, 3.5);
    }

    // Enemy weapon swinging with lunge
    ctx.save();
    ctx.translate(-19, -32);
    ctx.rotate(0.45 - swing * 1.4);

    if (biome === 'crypt' && !isBoss) {
      // Skeleton battleaxe
      ctx.strokeStyle = '#6b4f35';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(0, 6);
      ctx.lineTo(0, -44);
      ctx.stroke();
      ctx.fillStyle = '#aeb9c4';
      ctx.beginPath();
      ctx.moveTo(-2, -40);
      ctx.quadraticCurveTo(-18, -32, -16, -20);
      ctx.lineTo(-2, -26);
      ctx.closePath();
      ctx.fill();
    } else if (biome === 'forest' && !isBoss) {
      // Cultist gnarled staff with green orb
      ctx.strokeStyle = '#5c4128';
      ctx.lineWidth = 3.8;
      ctx.beginPath();
      ctx.moveTo(0, 12);
      ctx.lineTo(-2, -42);
      ctx.stroke();
      ctx.fillStyle = '#6ee882';
      ctx.beginPath();
      ctx.arc(-2, -46, 5.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (biome === 'tavern' && !isBoss) {
      // Goblin wicked dagger
      ctx.fillStyle = '#3b2b1d';
      ctx.fillRect(-2.5, -2, 5, 9);
      ctx.fillStyle = '#cfd6dc';
      ctx.beginPath();
      ctx.moveTo(0, -2);
      ctx.lineTo(-4, -26);
      ctx.lineTo(3, -18);
      ctx.closePath();
      ctx.fill();
    } else {
      // Heavy blade / boss greatsword
      ctx.fillStyle = '#3b2414';
      ctx.fillRect(-3, -2, 6, 12);
      ctx.fillStyle = isBoss ? '#e5b54f' : '#8a6b3f';
      ctx.fillRect(-9, -4, 18, 4);
      ctx.fillStyle = isBoss ? '#d98862' : '#c9b399';
      ctx.beginPath();
      ctx.moveTo(-3, -4);
      ctx.lineTo(-2, isBoss ? -52 : -42);
      ctx.lineTo(3, -42);
      ctx.lineTo(3, -4);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  private drawStatusPanel(
    ctx: CanvasRenderingContext2D,
    cx: number,
    y: number,
    barW: number,
    label: string,
    entity: BattleSimulation['player'],
    displayHp: number,
    isBoss: boolean,
    elapsed: number,
    reduced: boolean,
  ): void {
    const left = cx - barW / 2;

    // Nameplate
    ctx.fillStyle = isBoss ? '#e5b54f' : '#f3ead8';
    ctx.font = '700 13px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, cx, y, barW);

    // HP Bar Frame
    const barY = y + 8;
    const barH = 17;
    const maxHp = Math.max(1, entity.maxHp);
    const hpRatio = Math.max(0, Math.min(1, entity.hp / maxHp));
    const lagRatio = Math.max(hpRatio, Math.min(1, displayHp / maxHp));
    const isLowHp = hpRatio > 0 && hpRatio < 0.25;

    ctx.fillStyle = '#17110c';
    ctx.beginPath();
    roundRectPath(ctx, left, barY, barW, barH, 4);
    ctx.fill();

    // Trailing amber/ivory damage lag bar
    if (lagRatio > hpRatio) {
      ctx.fillStyle = '#e8c474';
      ctx.beginPath();
      roundRectPath(ctx, left, barY, barW * lagRatio, barH, 4);
      ctx.fill();
    }

    // Current HP Fill
    if (hpRatio > 0) {
      ctx.fillStyle = entity.isPlayer ? '#529e60' : '#c43c35';
      ctx.beginPath();
      roundRectPath(ctx, left, barY, barW * hpRatio, barH, 4);
      ctx.fill();
    }

    // Blue Armor overlay bar segment (bottom edge ribbon / overlay)
    if (entity.armor > 0) {
      const armorRatio = Math.max(0, Math.min(1, entity.armor / maxHp));
      ctx.fillStyle = 'rgba(116, 174, 232, 0.72)';
      ctx.beginPath();
      roundRectPath(ctx, left, barY + barH - 4, Math.max(4, barW * armorRatio), 4, 2);
      ctx.fill();
    }

    // Border with low-HP (<25%) crimson pulse
    if (isLowHp && !reduced) {
      const pulse = 0.55 + Math.sin(elapsed * 8) * 0.45;
      ctx.strokeStyle = `rgba(235, 69, 60, ${(0.55 + pulse * 0.45).toFixed(3)})`;
      ctx.lineWidth = 2;
    } else {
      ctx.strokeStyle = isLowHp ? '#eb453c' : '#57422f';
      ctx.lineWidth = isLowHp ? 1.8 : 1;
    }
    ctx.beginPath();
    roundRectPath(ctx, left, barY, barW, barH, 4);
    ctx.stroke();

    // HP Numerals
    ctx.fillStyle = '#f3ead8';
    ctx.font = '800 11px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(
      `${Math.ceil(entity.hp)} / ${entity.maxHp} ${t('hpShort')}`,
      cx,
      barY + 12.5,
      Math.max(1, barW - 8),
    );

    // Vector Status Chips with shield/droplet micro-icons
    const chips: {
      icon: 'armor' | 'poison';
      text: string;
      bg: string;
      border: string;
      iconColor: string;
    }[] = [];
    if (entity.armor > 0) {
      chips.push({
        icon: 'armor',
        text: `${entity.armor} ${t('armorLabel')}`,
        bg: 'rgba(66, 107, 148, 0.38)',
        border: '#6899cc',
        iconColor: '#96c5f2',
      });
    }
    if (entity.poisonStacks > 0) {
      chips.push({
        icon: 'poison',
        text: `${entity.poisonStacks} ${t('poisonLabel')}`,
        bg: 'rgba(76, 168, 84, 0.3)',
        border: '#5ec467',
        iconColor: '#82eb8b',
      });
    }

    if (chips.length > 0) {
      let fontSize = 11;
      let iconSpace = 14;
      let chipPad = 12;
      let chipGap = 6;
      ctx.font = `700 ${fontSize}px "Segoe UI", sans-serif`;
      let widths = chips.map((c) => ctx.measureText(c.text).width + chipPad + iconSpace);
      let totalW = widths.reduce((a, b) => a + b, 0) + chipGap * (chips.length - 1);

      if (totalW > barW) {
        fontSize = 9.5;
        iconSpace = 11;
        chipPad = 8;
        chipGap = 4;
        ctx.font = `700 ${fontSize}px "Segoe UI", sans-serif`;
        widths = chips.map((c) =>
          Math.min(barW, ctx.measureText(c.text).width + chipPad + iconSpace),
        );
        totalW = widths.reduce((a, b) => a + b, 0) + chipGap * (chips.length - 1);
      }

      const chipH = fontSize < 11 ? 16 : 18;
      const chipTextYOffset = fontSize < 11 ? 11.5 : 13;
      const stackVertical = totalW > barW;
      let curX = cx - totalW / 2;
      let chipY = barY + 22;

      chips.forEach((chip, idx) => {
        const cw = widths[idx];
        const drawX = stackVertical ? cx - cw / 2 : curX;
        ctx.fillStyle = chip.bg;
        ctx.strokeStyle = chip.border;
        ctx.lineWidth = 1;
        ctx.beginPath();
        roundRectPath(ctx, drawX, chipY, cw, chipH, 4);
        ctx.fill();
        ctx.stroke();

        // Micro-icon
        const ix = drawX + 8;
        const iy = chipY + chipH / 2;
        ctx.fillStyle = chip.iconColor;
        if (chip.icon === 'armor') {
          ctx.beginPath();
          ctx.moveTo(ix, iy - 4.5);
          ctx.lineTo(ix + 4, iy - 2.8);
          ctx.lineTo(ix + 3.2, iy + 2);
          ctx.lineTo(ix, iy + 4.8);
          ctx.lineTo(ix - 3.2, iy + 2);
          ctx.lineTo(ix - 4, iy - 2.8);
          ctx.closePath();
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.moveTo(ix, iy - 4.8);
          ctx.quadraticCurveTo(ix + 4.2, iy + 0.5, ix, iy + 4.5);
          ctx.quadraticCurveTo(ix - 4.2, iy + 0.5, ix, iy - 4.8);
          ctx.fill();
        }

        ctx.fillStyle = '#f3ead8';
        ctx.textAlign = 'left';
        ctx.fillText(
          chip.text,
          drawX + iconSpace + 2,
          chipY + chipTextYOffset,
          Math.max(1, cw - iconSpace - 6),
        );
        if (stackVertical) {
          chipY += chipH + 3;
        } else {
          curX += cw + chipGap;
        }
      });
    }
  }

  private drawCooldownStrip(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    triggers: ActiveTrigger[],
  ): void {
    const active = triggers.filter((tr) => tr.cooldown > 0);
    if (active.length === 0) return;

    const maxVisible = Math.min(active.length, Math.max(1, Math.floor((w - 28) / 38)));
    const shown = active.slice(0, maxVisible);
    const size = w < 400 ? 30 : 34;
    const gap = 6;
    const totalW = shown.length * size + (shown.length - 1) * gap;
    const startX = (w - totalW) / 2;
    const y = h - size - 18;

    // Backing leather strip
    ctx.fillStyle = 'rgba(18, 13, 9, 0.78)';
    ctx.strokeStyle = 'rgba(110, 82, 54, 0.65)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    roundRectPath(ctx, startX - 8, y - 6, totalW + 16, size + 16, 8);
    ctx.fill();
    ctx.stroke();

    for (let i = 0; i < shown.length; i++) {
      const tr = shown[i];
      const bx = startX + i * (size + gap);
      const ratio = Math.max(0, Math.min(1, tr.timer / Math.max(0.001, tr.cooldown)));
      const accent = ITEM_ACCENT[tr.defId] ?? '#d9c49e';
      const justFired = ratio < 0.08 && tr.cooldown > 0.2;

      ctx.fillStyle = justFired ? 'rgba(229, 181, 79, 0.22)' : 'rgba(32, 23, 16, 0.92)';
      ctx.strokeStyle = justFired ? '#f2c14e' : accent;
      ctx.lineWidth = justFired ? 1.8 : 1.1;
      ctx.beginPath();
      roundRectPath(ctx, bx, y, size, size, 6);
      ctx.fill();
      ctx.stroke();

      // Mini item glyph
      this.drawMiniItemGlyph(ctx, tr.defId, bx + size / 2, y + size / 2 - 1, accent);

      // Linear cooldown bar at bottom inside badge
      const barPad = 3;
      const barY = y + size + 3;
      const barW = size - barPad * 2;
      ctx.fillStyle = '#120d09';
      ctx.beginPath();
      roundRectPath(ctx, bx + barPad, barY, barW, 4, 2);
      ctx.fill();
      if (ratio > 0) {
        ctx.fillStyle = accent;
        ctx.beginPath();
        roundRectPath(ctx, bx + barPad, barY, barW * ratio, 4, 2);
        ctx.fill();
      }
    }
  }

  private drawMiniItemGlyph(
    ctx: CanvasRenderingContext2D,
    defId: ItemId,
    cx: number,
    cy: number,
    color: string,
  ): void {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';

    switch (defId) {
      case 'sword':
        ctx.beginPath();
        ctx.moveTo(-6, 6);
        ctx.lineTo(6, -6);
        ctx.moveTo(-5, 0);
        ctx.lineTo(0, 5);
        ctx.stroke();
        break;
      case 'dagger':
        ctx.beginPath();
        ctx.moveTo(-4, 5);
        ctx.lineTo(5, -5);
        ctx.stroke();
        break;
      case 'axe':
        ctx.beginPath();
        ctx.moveTo(-5, 6);
        ctx.lineTo(4, -5);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(3, -3, 4.5, -0.6, 1.4);
        ctx.fill();
        break;
      case 'bow':
        ctx.beginPath();
        ctx.arc(-2, 0, 7, -1.2, 1.2);
        ctx.stroke();
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(-1, -6.5);
        ctx.lineTo(-1, 6.5);
        ctx.stroke();
        break;
      case 'shield':
        ctx.beginPath();
        ctx.moveTo(0, -7);
        ctx.lineTo(6, -4);
        ctx.lineTo(5, 3);
        ctx.lineTo(0, 7);
        ctx.lineTo(-5, 3);
        ctx.lineTo(-6, -4);
        ctx.closePath();
        ctx.stroke();
        break;
      case 'potion':
        ctx.beginPath();
        ctx.arc(0, 2, 5.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillRect(-2, -6.5, 4, 4);
        break;
      case 'poison_staff':
        ctx.beginPath();
        ctx.moveTo(-3, 7);
        ctx.lineTo(2, -3);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(3, -5, 3.2, 0, Math.PI * 2);
        ctx.fill();
        break;
      case 'power_rune':
        ctx.beginPath();
        ctx.moveTo(0, -7);
        ctx.lineTo(6, 0);
        ctx.lineTo(0, 7);
        ctx.lineTo(-6, 0);
        ctx.closePath();
        ctx.stroke();
        break;
    }

    ctx.restore();
  }
}
