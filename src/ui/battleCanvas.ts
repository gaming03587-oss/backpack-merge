import { sound } from '../audio/sound';
import { getBiomeForWave, type BiomeId } from '../config/biomes';
import { t, tEnemyName } from '../i18n';
import type { BattleSimulation } from '../systems/battleEngine';
import type { BattleEvent } from '../types';
import { drawBiomeBackdrop, roundRectPath } from './biomeBackdrops';

interface FloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  scale: number;
  life: number;
  maxLife: number;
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
}

type EffectKind =
  | 'sword_slash'
  | 'dagger_slash'
  | 'axe_cleave'
  | 'arrow'
  | 'shield_arc'
  | 'heal_motes'
  | 'poison_orb'
  | 'enemy_strike';

interface VisualEffect {
  kind: EffectKind;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  life: number;
  maxLife: number;
  seed: number;
}

export class BattleCanvasRenderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D | null;
  private floats: FloatingText[] = [];
  private particles: Particle[] = [];
  private effects: VisualEffect[] = [];

  private playerLunge = 0;
  private enemyLunge = 0;
  private playerHitFlash = 0;
  private enemyHitFlash = 0;
  private shakeTime = 0;
  private shakeMag = 0;

  private width = 640;
  private height = 480;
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

  public resize(): void {
    if (!this.ctx) return;
    const parent = this.canvas.parentElement;
    const rect = parent ? parent.getBoundingClientRect() : { width: 640, height: 480 };
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = Math.max(1, Math.floor(rect.width));
    this.height = Math.max(1, Math.floor(rect.height));
    this.canvas.width = Math.floor(this.width * dpr);
    this.canvas.height = Math.floor(this.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  public resetEffects(): void {
    this.floats = [];
    this.particles = [];
    this.effects = [];
    this.playerLunge = 0;
    this.enemyLunge = 0;
    this.playerHitFlash = 0;
    this.enemyHitFlash = 0;
    this.shakeTime = 0;
  }

  public pushEvents(events: BattleEvent[]): void {
    const px = this.width * 0.28;
    const ex = this.width * 0.72;
    const floorY = this.height * 0.62;
    const cy = floorY - 38;

    for (const ev of events) {
      const targetX = ev.target === 'player' ? px : ex;
      const jitterX = (Math.random() - 0.5) * 32;
      const jitterY = (Math.random() - 0.5) * 18;

      if (ev.type === 'damage' || ev.type === 'crit') {
        const isCrit = ev.type === 'crit';
        const fullyBlocked =
          ev.target === 'player' && (ev.absorbed ?? 0) >= ev.amount && ev.amount > 0;
        if (ev.target === 'enemy') {
          this.enemyHitFlash = 1;
          if (ev.sourceDefId !== undefined) {
            sound.playWeaponHit(ev.sourceDefId, isCrit);
            this.playerLunge = 1;
            this.spawnWeaponEffect(ev.sourceDefId, px, cy, ex, cy);
          }
        } else {
          sound.playEnemyHit(fullyBlocked);
          this.enemyLunge = 1;
          this.playerHitFlash = 1;
          this.effects.push({
            kind: 'enemy_strike',
            x1: px,
            y1: cy,
            x2: px,
            y2: cy,
            life: 0.22,
            maxLife: 0.22,
            seed: Math.random(),
          });
        }
        if (isCrit) {
          this.shakeTime = 0.2;
          this.shakeMag = 6;
        }
        this.floats.push({
          x: targetX + jitterX,
          y: cy - 36 + jitterY,
          vy: isCrit ? -66 : -46,
          text: isCrit ? `-${ev.amount}!` : `-${ev.amount}`,
          color: fullyBlocked ? '#84b2e0' : isCrit ? '#e5b54f' : '#e0534b',
          scale: isCrit ? 1.4 : fullyBlocked ? 0.98 : 1.05,
          life: 0.88,
          maxLife: 0.88,
        });
        this.spawnParticles(
          targetX,
          cy,
          fullyBlocked ? '#6899cc' : isCrit ? '#e5b54f' : '#c43c35',
          isCrit ? 10 : 5,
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
        this.floats.push({
          x: px + jitterX,
          y: cy - 42 + jitterY,
          vy: -38,
          text: `+${ev.amount} ${t('armorLabel')}`,
          color: '#84b2e0',
          scale: 0.92,
          life: 0.85,
          maxLife: 0.85,
        });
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
        this.floats.push({
          x: px + jitterX,
          y: cy - 46 + jitterY,
          vy: -42,
          text: `+${ev.amount} HP`,
          color: '#72c481',
          scale: 1.0,
          life: 0.9,
          maxLife: 0.9,
        });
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
        this.floats.push({
          x: ex + jitterX,
          y: cy - 50 + jitterY,
          vy: -36,
          text: `+${ev.amount} ${t('poisonLabel')}`,
          color: '#76cf7e',
          scale: 0.9,
          life: 0.85,
          maxLife: 0.85,
        });
      } else if (ev.type === 'poison_tick') {
        sound.playPoisonTick();
        this.floats.push({
          x: targetX + jitterX,
          y: cy - 26 + jitterY,
          vy: -36,
          text: `-${ev.amount}`,
          color: '#5ec467',
          scale: 0.98,
          life: 0.8,
          maxLife: 0.8,
        });
      } else if (ev.type === 'fatigue') {
        this.floats.push({
          x: targetX + jitterX,
          y: cy - 60,
          vy: -32,
          text: `-${ev.amount}`,
          color: '#c285e8',
          scale: 1.05,
          life: 0.9,
          maxLife: 0.9,
        });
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
        life: 0.18,
        maxLife: 0.18,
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
      const speed = 50 + Math.random() * 110;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 30,
        size: 2.5 + Math.random() * 3.2,
        color,
        life: 0.44,
        maxLife: 0.44,
      });
    }
  }

  public render(sim: BattleSimulation, dt: number): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const w = this.width;
    const h = this.height;

    this.playerLunge = Math.max(0, this.playerLunge - dt * 5);
    this.enemyLunge = Math.max(0, this.enemyLunge - dt * 5);
    this.playerHitFlash = Math.max(0, this.playerHitFlash - dt * 5);
    this.enemyHitFlash = Math.max(0, this.enemyHitFlash - dt * 5);
    this.shakeTime = Math.max(0, this.shakeTime - dt);

    ctx.save();
    if (this.shakeTime > 0) {
      const dx = (Math.random() - 0.5) * this.shakeMag * 2;
      const dy = (Math.random() - 0.5) * this.shakeMag * 2;
      ctx.translate(dx, dy);
    }

    const floorY = h * 0.62;
    const biome = getBiomeForWave(sim.wave);
    drawBiomeBackdrop(ctx, biome.id, w, h, floorY, sim.elapsed);

    const px = w * 0.28 + Math.sin(this.playerLunge * Math.PI) * 26;
    const ex = w * 0.72 - Math.sin(this.enemyLunge * Math.PI) * 26;
    const baseY = floorY;

    this.drawFighter(ctx, px, baseY, true, false, biome.id, this.playerHitFlash, sim.elapsed);
    this.drawFighter(ctx, ex, baseY, false, sim.isBoss, biome.id, this.enemyHitFlash, sim.elapsed);

    // Subtle weapon & skill effects
    this.renderVisualEffects(ctx, dt);

    // Status bars
    const barW = Math.min(186, w * 0.37);
    const localizedEnemy = tEnemyName(sim.wave, sim.isBoss);
    this.drawStatusPanel(ctx, w * 0.28, baseY + 46, barW, t('hero'), sim.player, false);
    this.drawStatusPanel(ctx, w * 0.72, baseY + 46, barW, localizedEnemy, sim.enemy, sim.isBoss);

    // Elapsed clock & Fatigue
    ctx.fillStyle = sim.elapsed >= 30 ? '#d28ef0' : '#a8967e';
    ctx.font = '700 12px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    const fatigueLabel = sim.elapsed >= 30 ? ` · ${t('fatigue').toUpperCase()}` : '';
    ctx.fillText(`${sim.elapsed.toFixed(1)}${t('sec')}${fatigueLabel}`, w * 0.5, floorY - 124);

    // Particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 260 * dt;
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    ctx.globalAlpha = 1;

    // Floating combat numbers
    for (let i = this.floats.length - 1; i >= 0; i--) {
      const f = this.floats[i];
      f.life -= dt;
      if (f.life <= 0) {
        this.floats.splice(i, 1);
        continue;
      }
      f.y += f.vy * dt;
      f.vy *= 0.96;
      const alpha = Math.min(1, (f.life / f.maxLife) * 1.4);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = `800 ${Math.round(17 * f.scale)}px "Segoe UI", sans-serif`;
      ctx.textAlign = 'center';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(12, 9, 6, 0.9)';
      ctx.strokeText(f.text, f.x, f.y);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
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

      const t = 1 - fx.life / fx.maxLife; // 0 -> 1
      const fade = Math.max(0, 1 - t);

      ctx.save();
      if (fx.kind === 'sword_slash') {
        // Тонкий белый рассекающий след по дуге
        const x = fx.x1 - 8;
        const y = fx.y1 - 4;
        ctx.globalAlpha = fade * 0.72;
        ctx.strokeStyle = '#f3f6fa';
        ctx.lineWidth = 3.2 * fade + 1;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(x - 16, y + 6, 36, -0.85 + t * 0.45, 0.45 + t * 0.25);
        ctx.stroke();
      } else if (fx.kind === 'dagger_slash') {
        // Пара быстрых коротких росчерков
        const ox = (fx.seed - 0.5) * 16;
        const oy = (fx.seed - 0.5) * 14;
        ctx.globalAlpha = fade * 0.65;
        ctx.strokeStyle = '#dce8f5';
        ctx.lineWidth = 2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(fx.x1 - 18 + ox, fx.y1 - 14 + oy);
        ctx.lineTo(fx.x1 + 14 + ox, fx.y1 + 10 + oy);
        ctx.moveTo(fx.x1 + 12 + ox, fx.y1 - 16 + oy);
        ctx.lineTo(fx.x1 - 14 + ox, fx.y1 + 8 + oy);
        ctx.stroke();
      } else if (fx.kind === 'axe_cleave') {
        // Более тяжёлая дуга сверху вниз
        ctx.globalAlpha = fade * 0.68;
        ctx.strokeStyle = '#ead7b7';
        ctx.lineWidth = 5 * fade + 1.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(fx.x1 - 18, fx.y1 + 10, 44, -1.25 + t * 0.5, 0.25 + t * 0.2);
        ctx.stroke();
      } else if (fx.kind === 'arrow') {
        // Стрела по лёгкой параболе, быстро тающая у цели
        const prog = Math.min(1, t * 1.25);
        const curX = fx.x1 + (fx.x2 - fx.x1) * prog;
        const arcY = -Math.sin(prog * Math.PI) * 18;
        const curY = fx.y1 + (fx.y2 - fx.y1) * prog + arcY;
        const prevProg = Math.max(0, prog - 0.14);
        const tailX = fx.x1 + (fx.x2 - fx.x1) * prevProg;
        const tailY = fx.y1 + (fx.y2 - fx.y1) * prevProg - Math.sin(prevProg * Math.PI) * 18;

        ctx.globalAlpha = fade * 0.78;
        ctx.strokeStyle = '#e5cf9e';
        ctx.lineWidth = 2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(tailX, tailY);
        ctx.lineTo(curX, curY);
        ctx.stroke();

        // Наконечник
        ctx.fillStyle = '#eef3f8';
        ctx.beginPath();
        ctx.arc(curX, curY, 2.2, 0, Math.PI * 2);
        ctx.fill();
      } else if (fx.kind === 'shield_arc') {
        // Сдержанная стальная дуга-барьер перед героем
        ctx.globalAlpha = fade * 0.58;
        ctx.strokeStyle = '#84b2e0';
        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(fx.x1 - 18, fx.y1, 34 + t * 5, -0.75, 0.75);
        ctx.stroke();
      } else if (fx.kind === 'heal_motes') {
        // 3 мягких зелёных искорки, поднимающихся вверх
        ctx.globalAlpha = fade * 0.68;
        ctx.strokeStyle = '#72c481';
        ctx.lineWidth = 1.8;
        ctx.lineCap = 'round';
        for (let k = -1; k <= 1; k++) {
          const mx = fx.x1 + k * 15 + Math.sin(t * 5 + k) * 3;
          const my = fx.y1 - t * 38 - Math.abs(k) * 8;
          ctx.beginPath();
          ctx.moveTo(mx - 3, my);
          ctx.lineTo(mx + 3, my);
          ctx.moveTo(mx, my - 3);
          ctx.lineTo(mx, my + 3);
          ctx.stroke();
        }
      } else if (fx.kind === 'poison_orb') {
        // Маленький зелёный сгусток со шлейфом
        const prog = Math.min(1, t * 1.15);
        const curX = fx.x1 + (fx.x2 - fx.x1) * prog;
        const curY = fx.y1 + (fx.y2 - fx.y1) * prog - Math.sin(prog * Math.PI) * 24;
        ctx.globalAlpha = fade * 0.7;
        ctx.fillStyle = '#5ec467';
        ctx.beginPath();
        ctx.arc(curX, curY, 4.2 * fade + 1.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (fx.kind === 'enemy_strike') {
        // Короткий багровый росчерк удара врага
        ctx.globalAlpha = fade * 0.62;
        ctx.strokeStyle = '#e0534b';
        ctx.lineWidth = 2.6;
        ctx.lineCap = 'round';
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
    elapsed: number,
  ): void {
    const bob = Math.sin(elapsed * 4 + (isHero ? 0 : 2)) * 2.5;
    const scale = isBoss ? 1.24 : 1.0;

    ctx.save();
    ctx.translate(x, y + bob);
    ctx.scale(scale, scale);

    // Ground shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.beginPath();
    ctx.ellipse(0, 7, 28, 9, 0, 0, Math.PI * 2);
    ctx.fill();

    // Палитра врагов зависит от локации
    const enemyBodyByBiome: Record<BiomeId, string> = {
      tavern: '#4e5938',
      crypt: '#3b4859',
      forest: '#2f4a37',
      citadel: '#4d2326',
    };
    const enemyHeadByBiome: Record<BiomeId, string> = {
      tavern: '#7b8c54',
      crypt: '#cfd6dc',
      forest: '#5c7a58',
      citadel: '#6e3430',
    };

    const bodyColor =
      hitFlash > 0.2
        ? '#fff5e4'
        : isHero
          ? '#7a3329'
          : isBoss
            ? '#612128'
            : enemyBodyByBiome[biome];

    ctx.fillStyle = bodyColor;
    ctx.beginPath();
    roundRectPath(ctx, -21, -58, 42, 52, 10);
    ctx.fill();
    ctx.strokeStyle = isHero ? '#c9a66b' : 'rgba(255, 235, 205, 0.2)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Belt
    ctx.fillStyle = '#241810';
    ctx.fillRect(-21, -24, 42, 6);
    ctx.fillStyle = '#d9a441';
    ctx.fillRect(-4, -25, 8, 8);

    // Head
    ctx.fillStyle =
      hitFlash > 0.2 ? '#fff5e4' : isHero ? '#e6bc98' : enemyHeadByBiome[biome];
    ctx.beginPath();
    ctx.arc(0, -72, 16, 0, Math.PI * 2);
    ctx.fill();

    // Iron Helm or Boss Horns
    if (isHero) {
      ctx.fillStyle = '#9aa6b2';
      ctx.beginPath();
      ctx.arc(0, -75, 16.5, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = '#c43c35';
      ctx.fillRect(-3, -96, 6, 10);
    } else if (isBoss) {
      ctx.fillStyle = '#e5b54f';
      ctx.beginPath();
      ctx.moveTo(-15, -83);
      ctx.lineTo(-22, -103);
      ctx.lineTo(-5, -87);
      ctx.moveTo(15, -83);
      ctx.lineTo(22, -103);
      ctx.lineTo(5, -87);
      ctx.fill();
    }

    // Eyes
    ctx.fillStyle = isHero ? '#1c150f' : '#f2c94c';
    const eyeDir = isHero ? 5 : -5;
    ctx.fillRect(eyeDir - 5, -75, 3.5, 3.5);
    ctx.fillRect(eyeDir + 3, -75, 3.5, 3.5);

    // Weapon
    ctx.strokeStyle = isHero ? '#d9e0e8' : '#b8764b';
    ctx.lineWidth = 4.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    if (isHero) {
      ctx.moveTo(21, -30);
      ctx.lineTo(42, -62);
    } else {
      ctx.moveTo(-21, -30);
      ctx.lineTo(-42, -62);
    }
    ctx.stroke();

    ctx.restore();
  }

  private drawStatusPanel(
    ctx: CanvasRenderingContext2D,
    cx: number,
    y: number,
    barW: number,
    label: string,
    entity: BattleSimulation['player'],
    isBoss: boolean,
  ): void {
    const left = cx - barW / 2;

    // Nameplate
    ctx.fillStyle = isBoss ? '#e5b54f' : '#f3ead8';
    ctx.font = '700 13px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, cx, y, barW);

    // HP Bar Frame
    const barY = y + 8;
    const barH = 16;
    ctx.fillStyle = '#17110c';
    ctx.beginPath();
    roundRectPath(ctx, left, barY, barW, barH, 4);
    ctx.fill();

    // HP Fill
    const ratio = Math.max(0, Math.min(1, entity.hp / Math.max(1, entity.maxHp)));
    ctx.fillStyle = entity.isPlayer ? '#529e60' : '#c43c35';
    if (ratio > 0) {
      ctx.beginPath();
      roundRectPath(ctx, left, barY, barW * ratio, barH, 4);
      ctx.fill();
    }

    ctx.strokeStyle = '#57422f';
    ctx.lineWidth = 1;
    ctx.beginPath();
    roundRectPath(ctx, left, barY, barW, barH, 4);
    ctx.stroke();

    // HP Numerals
    ctx.fillStyle = '#f3ead8';
    ctx.font = '800 11px "Segoe UI", sans-serif';
    ctx.fillText(`${Math.ceil(entity.hp)} / ${entity.maxHp}`, cx, barY + 12, Math.max(1, barW - 8));

    // Clean Vector Status Chips (Armor & Poison — zero emojis)
    const chips: { text: string; bg: string; border: string }[] = [];
    if (entity.armor > 0) {
      chips.push({
        text: `${t('armorLabel')} ${entity.armor}`,
        bg: 'rgba(66, 107, 148, 0.35)',
        border: '#6899cc',
      });
    }
    if (entity.poisonStacks > 0) {
      chips.push({
        text: `${t('poisonLabel')} ${entity.poisonStacks}`,
        bg: 'rgba(76, 168, 84, 0.28)',
        border: '#5ec467',
      });
    }

    if (chips.length > 0) {
      let fontSize = 11;
      let chipPad = 14;
      let chipGap = 6;
      ctx.font = `700 ${fontSize}px "Segoe UI", sans-serif`;
      let widths = chips.map((c) => ctx.measureText(c.text).width + chipPad);
      let totalW = widths.reduce((a, b) => a + b, 0) + chipGap * (chips.length - 1);

      if (totalW > barW) {
        fontSize = 9.5;
        chipPad = 8;
        chipGap = 4;
        ctx.font = `700 ${fontSize}px "Segoe UI", sans-serif`;
        widths = chips.map((c) => Math.min(barW, ctx.measureText(c.text).width + chipPad));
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

        ctx.fillStyle = '#f3ead8';
        ctx.textAlign = 'center';
        ctx.fillText(chip.text, drawX + cw / 2, chipY + chipTextYOffset, Math.max(1, cw - 4));
        if (stackVertical) {
          chipY += chipH + 3;
        } else {
          curX += cw + chipGap;
        }
      });
    }
  }
}
