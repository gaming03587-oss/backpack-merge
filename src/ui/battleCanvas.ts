import { FloorMarks } from './arenaEnvironment';
import { sound } from '../audio/sound';
import { getBiomeForWave } from '../config/biomes';
import { formatStat, t, tEnemyName, tHeroName } from '../i18n';
import { FATIGUE_START_SECONDS, type BattleSimulation } from '../systems/battleEngine';
import type { BattleEvent } from '../types';
import { ArenaBackdrop, roundRectPath } from './biomeBackdrops';
import { drawFighterSprite, type AttackStyle, type RigWeaponKind, type FighterDrawParams } from './fighterArt';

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
  kind?: 'spark' | 'dust';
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

  private readonly ground = new FloorMarks();
  private readonly backdrop = new ArenaBackdrop();
  private ambientTime = 0;
  private animTime = 0;
  private playerAttack = 0; // 0..1 when attacking
  private playerAttackStyle: AttackStyle = 'slash';
  private enemyAttack = 0; // 0..1 when attacking
  private playerBlock = 0;
  private enemyBlock = 0;
  private playerRecoil = 0;
  private enemyRecoil = 0;
  private playerHitFlash = 0;
  private enemyHitFlash = 0;
  private playerDeath = 0;
  private enemyDeath = 0;
  private outcomeBannerShown = false;
  private outcomeTimer = 0;
  private shakeTime = 0;
  private shakeMag = 0;
  private hitStop = 0;
  private playerGhostHp: number | null = null;
  private enemyGhostHp: number | null = null;
  private fatigueStarted = false;
  private bossTelegraphPlayed = false;

  private width = 640;
  private height = 480;
  private reducedMotion = false;
  private reducedMotionQuery: MediaQueryList | null = null;
  private readonly onResize = (): void => this.resize();
  private readonly onReducedMotionChange = (e: MediaQueryListEvent): void => {
    this.reducedMotion = e.matches;
  };

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    if (!this.ctx) {
      console.warn('[BattleCanvasRenderer] Canvas 2D context unavailable');
      return;
    }
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
      this.reducedMotionQuery = mq;
      this.reducedMotion = mq.matches;
      if (typeof mq.addEventListener === 'function') {
        mq.addEventListener('change', this.onReducedMotionChange);
      } else if (typeof mq.addListener === 'function') {
        mq.addListener(this.onReducedMotionChange);
      }
    }
    this.resize();
    window.addEventListener('resize', this.onResize);
  }

  public dispose(): void {
    window.removeEventListener('resize', this.onResize);
    if (this.reducedMotionQuery) {
      if (typeof this.reducedMotionQuery.removeEventListener === 'function') {
        this.reducedMotionQuery.removeEventListener('change', this.onReducedMotionChange);
      } else if (typeof this.reducedMotionQuery.removeListener === 'function') {
        this.reducedMotionQuery.removeListener(this.onReducedMotionChange);
      }
      this.reducedMotionQuery = null;
    }
  }

  private prefersReducedMotion(): boolean {
    return this.reducedMotion;
  }

  public resize(): void {
    if (!this.ctx) return;
    const parent = this.canvas.parentElement;
    const rect = parent ? parent.getBoundingClientRect() : { width: 640, height: 480 };
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (this.width !== Math.floor(rect.width) || this.height !== Math.floor(rect.height)) {
      // These short-lived effects use screen coordinates from the previous viewport.
      this.floats.length = this.effects.length = this.particles.length = 0;
    }
    this.width = Math.max(1, Math.floor(rect.width));
    this.height = Math.max(1, Math.floor(rect.height));
    this.canvas.width = Math.floor(this.width * dpr);
    this.canvas.height = Math.floor(this.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  public resetEffects(): void {
    this.ground.clear();
    this.floats = [];
    this.particles = [];
    this.effects = [];
    this.animTime = 0;
    this.playerAttack = 0;
    this.playerAttackStyle = 'slash';
    this.enemyAttack = 0;
    this.playerBlock = 0;
    this.enemyBlock = 0;
    this.playerRecoil = 0;
    this.enemyRecoil = 0;
    this.playerHitFlash = 0;
    this.enemyHitFlash = 0;
    this.playerDeath = 0;
    this.enemyDeath = 0;
    this.outcomeBannerShown = false;
    this.outcomeTimer = 0;
    this.shakeTime = 0;
    this.hitStop = 0;
    this.playerGhostHp = null;
    this.enemyGhostHp = null;
    this.fatigueStarted = false;
    this.bossTelegraphPlayed = false;
  }

  private get fighterScale(): number {
    return Math.max(0.76, Math.min(1.91, this.width / 296, this.height / 375));
  }

  // Keep the staging, hit effects, labels and persistent marks in the same space.
  private get heroAnchor(): number {
    return 0.5 - Math.min(0.22, Math.max(115, 103 * this.fighterScale) / this.width);
  }

  public pushEvents(events: BattleEvent[]): void {
    const px = this.width * this.heroAnchor;
    let fatigueSoundPlayed = false;
    const ex = this.width * (1 - this.heroAnchor);
    const floorY = this.height * 0.56;
    const cy = floorY - 46 * this.fighterScale;
    const reduced = this.prefersReducedMotion();

    for (const ev of events) {
      const targetX = ev.target === 'player' ? px : ex;
      const jitterX = (Math.random() - 0.5) * 32;

      if (ev.type === 'damage' || ev.type === 'crit') {
        const isCrit = ev.type === 'crit';
        const fullyBlocked =
          ev.target === 'player' && (ev.absorbed ?? 0) >= ev.amount && ev.amount > 0;
        const at = ev.target === 'enemy' ? 1 - this.heroAnchor : this.heroAnchor;
        if (ev.sourceDefId === 'flame_blade' || ev.sourceDefId === 'fire_orb') this.ground.add('burn', at);
        if (!fullyBlocked && (isCrit || ev.sourceDefId === 'axe' || ev.sourceDefId === 'greatsword')) {
          this.ground.add('crack', at);
        }
        if (ev.target === 'enemy') {
          this.enemyRecoil = isCrit ? 1 : 0.72;
          this.enemyHitFlash = reduced ? 0.32 : 1;
          if (ev.sourceDefId !== undefined) {
            sound.playWeaponHit(ev.sourceDefId, isCrit);
            this.playerAttack = 0.001;
            this.playerAttackStyle =
              ev.sourceDefId === 'dagger'
                ? 'stab'
                : ev.sourceDefId === 'axe'
                  ? 'cleave'
                  : ev.sourceDefId === 'bow'
                    ? 'shoot'
                    : 'slash';
            this.spawnWeaponEffect(ev.sourceDefId, px, cy, ex, cy);
            this.spawnDust(px - 8, floorY + 2, -1);
          }
        } else {
          sound.playEnemyHit(fullyBlocked);
          this.enemyAttack = 0.001;
          this.bossTelegraphPlayed = false;
          if (fullyBlocked) {
            this.playerBlock = 1;
            this.playerRecoil = 0.3;
          } else {
            this.playerRecoil = 0.8;
          }
          this.playerHitFlash = reduced ? 0.25 : fullyBlocked ? 0.38 : 1;
          this.spawnDust(ex + 8, floorY + 2, 1);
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
          if (isCrit) {
            this.shakeTime = 0.19;
            this.shakeMag = 6.5;
            this.hitStop = 0.028;
          } else {
            this.shakeTime = Math.max(this.shakeTime, 0.07);
            this.shakeMag = Math.max(this.shakeMag, 2.0);
          }
        }
        this.showNumber({
          x: targetX + jitterX,
          vy: isCrit ? -66 : -46,
          text: fullyBlocked
            ? t('blockedLabel')
            : isCrit
              ? `-${ev.amount}!`
              : `-${ev.amount}`,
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
        this.playerBlock = 0.85;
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
        this.showNumber({
          x: px + jitterX,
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
        this.showNumber({
          x: px + jitterX,
          vy: -42,
          text: `+${ev.amount} ${t('hpShort')}`,
          color: '#72c481',
          scale: 1.0,
          life: 0.9,
          maxLife: 0.9,
        });
      } else if (ev.type === 'poison_apply') {
        this.ground.add('acid', ev.target === 'enemy' ? 1 - this.heroAnchor : this.heroAnchor);
        sound.playPoison();
        this.playerAttack = 0.001;
        this.playerAttackStyle = 'cast';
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
        this.showNumber({
          x: ex + jitterX,
          vy: -36,
          text: `+${ev.amount} ${t('poisonLabel')}`,
          color: '#76cf7e',
          scale: 0.9,
          life: 0.85,
          maxLife: 0.85,
        });
      } else if (ev.type === 'poison_tick') {
        sound.playPoisonTick();
        this.showNumber({
          x: targetX + jitterX,
          vy: -36,
          text: `-${ev.amount}`,
          color: '#5ec467',
          scale: 0.98,
          life: 0.8,
          maxLife: 0.8,
        });
      } else if (ev.type === 'fatigue') {
        if (!fatigueSoundPlayed) {
          fatigueSoundPlayed = true;
          sound.playFatigue(!this.fatigueStarted);
          this.fatigueStarted = true;
        }
        this.showNumber({
          x: targetX + jitterX,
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

  // Keep consecutive hits readable without hiding the newest value behind an older one.
  private showNumber(next: Omit<FloatingText, 'y'>): void {
    const sameSide = (value: FloatingText) => (value.x < this.width / 2) === (next.x < this.width / 2);
    const previous = this.floats.find(value =>
      sameSide(value) && value.color === next.color && value.maxLife - value.life < 0.1);
    if (previous) {
      const first = previous.text.match(/^[+-](\d+)/);
      const second = next.text.match(/^[+-](\d+)/);
      if (first && second) {
        previous.text = previous.text.replace(/\d+/, String(Number(first[1]) + Number(second[1])));
        return;
      }
      if (previous.text === next.text) return;
    }
    const spacing = this.height < 400 ? 23 : 30;
    const incoming = {
      ...next,
      y: Math.max(74, this.height * 0.56 - (next.x < this.width / 2 ? 130 : 157) * this.fighterScale),
    };
    let lastY = incoming.y;
    for (let i = this.floats.length - 1; i >= 0; i--) {
      const other = this.floats[i];
      if (!sameSide(other)) continue;
      other.y = Math.min(other.y, lastY - spacing);
      if (other.y < 68) this.floats.splice(i, 1);
      else lastY = other.y;
    }
    this.floats.push(incoming);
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
    if (this.particles.length > 160) return;
    const allowed = Math.min(count, 160 - this.particles.length);
    for (let i = 0; i < allowed; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 75 + Math.random() * 145;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 40,
        size: 2.2 + Math.random() * 2.4,
        color,
        life: 0.34 + Math.random() * 0.14,
        maxLife: 0.48,
        kind: 'spark',
      });
    }
  }

  private spawnDust(x: number, y: number, dir: number): void {
    if (this.prefersReducedMotion() || this.particles.length > 156) return;
    this.ground.add('dust', x / this.width);
    for (let i = 0; i < 4; i++) {
      this.particles.push({
        x: x + (Math.random() - 0.5) * 14,
        y: y - Math.random() * 4,
        vx: dir * (24 + Math.random() * 42),
        vy: -14 - Math.random() * 20,
        size: 4 + Math.random() * 4,
        color: '#c9b79c',
        life: 0.32 + Math.random() * 0.12,
        maxLife: 0.44,
        kind: 'dust',
      });
    }
  }

  public render(sim: BattleSimulation, rawDt: number, speedMult = 1, simInterp = 0): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const w = this.width;
    const h = this.height;
    const reduced = this.prefersReducedMotion();
    let dt = rawDt;

    if (this.hitStop > 0 && !reduced) {
      this.hitStop = Math.max(0, this.hitStop - rawDt);
      dt *= 0.18;
    } else if (reduced) {
      this.hitStop = 0;
    }

    // Continuous render-rate clock (60–144 FPS) so breathing/capes/wings never stutter at 20 Hz
    const biome = getBiomeForWave(sim.wave);
    const animDt = dt * speedMult;
    this.animTime += animDt;

    let heroLanded = false;
    let foeLanded = false;
    if (this.playerAttack > 0) {
      const rate = this.playerAttackStyle === 'stab' ? 4.4 : this.playerAttackStyle === 'cleave' ? 2.6 : 3.3;
      const landing = !reduced && this.playerAttack < 0.56 && this.playerAttack + animDt * rate >= 0.56;
      heroLanded = landing && this.playerAttackStyle === 'cleave';
      this.playerAttack += animDt * rate;
      if (this.playerAttack >= 1) this.playerAttack = 0;
    }
    if (this.enemyAttack > 0) {
      const step = animDt * (sim.isBoss ? 2.7 : 3.2);
      const landing = !reduced && this.enemyAttack < 0.56 && this.enemyAttack + step >= 0.56;
      foeLanded = landing && sim.isBoss && biome.id !== 'forest';
      this.enemyAttack += step;
      if (this.enemyAttack >= 1) this.enemyAttack = 0;
    }

    this.playerBlock = Math.max(0, this.playerBlock - animDt * 3.8);
    this.enemyBlock = Math.max(0, this.enemyBlock - animDt * 3.8);
    this.playerRecoil = Math.max(0, this.playerRecoil - animDt * 5.2);
    this.enemyRecoil = Math.max(0, this.enemyRecoil - animDt * 5.2);
    this.playerHitFlash = Math.max(0, this.playerHitFlash - dt * 6.5);
    this.enemyHitFlash = Math.max(0, this.enemyHitFlash - dt * 6.5);
    this.shakeTime = Math.max(0, this.shakeTime - rawDt);

    if (sim.player.hp <= 0) {
      this.playerDeath = Math.min(1, this.playerDeath + dt * 2.4);
    }
    if (sim.enemy.hp <= 0) {
      this.enemyDeath = Math.min(1, this.enemyDeath + dt * 2.4);
    }

    if (this.playerGhostHp === null || sim.player.hp > this.playerGhostHp) {
      this.playerGhostHp = sim.player.hp;
    } else {
      this.playerGhostHp += (sim.player.hp - this.playerGhostHp) * Math.min(1, dt * 5.5);
    }
    if (this.enemyGhostHp === null || sim.enemy.hp > this.enemyGhostHp) {
      this.enemyGhostHp = sim.enemy.hp;
    } else {
      this.enemyGhostHp += (sim.enemy.hp - this.enemyGhostHp) * Math.min(1, dt * 5.5);
    }

    ctx.save();
    if (this.shakeTime > 0 && !reduced) {
      const decay = this.shakeTime / 0.2;
      const dx = (Math.random() - 0.5) * this.shakeMag * 2 * Math.min(1, decay);
      const dy = (Math.random() - 0.5) * this.shakeMag * 2 * Math.min(1, decay);
      ctx.translate(dx, dy);
    }

    const floorY = h * 0.56;
    if (!reduced) this.ambientTime += rawDt;
    const time = reduced ? 0 : this.ambientTime;
    const lightAt = this.backdrop.draw(ctx, biome.id, w, h, floorY, time);
    const fighterScale = this.fighterScale;
    this.ground.draw(ctx, w, floorY, fighterScale, animDt, reduced);
    // Smooth entrance slide-in during the opening 0.34s
    const intro = reduced ? 1 : Math.min(1, this.animTime / 0.34);
    const introEase = 1 - Math.pow(1 - intro, 3);
    const slideOffset = (1 - introEase) * Math.min(140, w * 0.24);
    const px = w * this.heroAnchor - slideOffset;
    const ex = w * (1 - this.heroAnchor) + slideOffset;
    const baseY = floorY;

    // Pick hero's visually equipped strongest weapon & shield from triggers
    let heroWeapon: RigWeaponKind =
      sim.heroClass === 'rogue' ? 'dagger' : sim.heroClass === 'alchemist' ? 'staff' : 'sword';
    let focus: FighterDrawParams['focus'];
    let bestPower = -1;
    let hasShieldEquipped = false;
    for (const tr of sim.player.triggers) {
      if (tr.defId === 'shield' || tr.defId === 'aegis') {
        hasShieldEquipped = true;
      } else if (
        tr.defId === 'sword' ||
        tr.defId === 'dagger' ||
        tr.defId === 'axe' ||
        tr.defId === 'bow' ||
        tr.defId === 'poison_staff' ||
        tr.defId === 'greatsword' ||
        tr.defId === 'flame_blade' ||
        tr.defId === 'venom_fang' ||
        tr.defId === 'vamp_fang' ||
        tr.defId === 'fire_orb'
      ) {
        if (tr.power > bestPower) {
          bestPower = tr.power;
          focus = tr.defId === 'fire_orb' || tr.defId === 'venom_fang' || tr.defId === 'vamp_fang'
            ? tr.defId : undefined;
          if (tr.defId === 'poison_staff' || tr.defId === 'fire_orb') heroWeapon = 'staff';
          else if (tr.defId === 'flame_blade') heroWeapon = 'ember_blade';
          else if (tr.defId === 'venom_fang' || tr.defId === 'vamp_fang') heroWeapon = 'dagger';
          else heroWeapon = tr.defId;
        }
      }
    }

    // Close only the gap the extended arm and blade cannot cover. Both
    // combatants share the available space during simultaneous attacks.
    const stride = (phase: number, reach: number) => {
      if (reduced || phase < 0.22) return 0;
      const k = phase < 0.56 ? (phase - 0.22) / 0.34 : (1 - phase) / 0.44;
      const available = Math.max(0, ex - px - reach * fighterScale);
      return available * k * k * (3 - 2 * k);
    };
    const heroStep = heroWeapon === 'staff' || heroWeapon === 'bow' ||
      this.playerAttackStyle === 'cast' || this.playerAttackStyle === 'shoot'
      ? 0 : stride(this.playerAttack, heroWeapon === 'dagger' ? 100 : 116);
    const enemyStep = sim.isBoss && biome.id === 'forest' ? 0 : stride(this.enemyAttack, sim.isBoss ? 134 : 106);
    const travel = Math.min(1, Math.max(0, ex - px - fighterScale * 117) / Math.max(1, heroStep + enemyStep));
    const heroX = px + heroStep * travel;
    const foeX = ex - enemyStep * travel;
    if (heroLanded) this.ground.add('dust', (heroX + 28 * fighterScale) / w);
    if (foeLanded) this.ground.add('dust', (foeX - 28 * fighterScale) / w);

    drawFighterSprite(ctx, {
      x: heroX,
      light: lightAt(heroX),
      reduced,
      y: baseY,
      isHero: true,
      heroClass: sim.heroClass,
      isBoss: false,
      biome: biome.id,
      animTime: reduced ? 0 : this.animTime,
      attackPhase: this.playerAttack,
      attackStyle: this.playerAttackStyle,
      recoil: this.playerRecoil,
      block: this.playerBlock,
      hitFlash: this.playerHitFlash,
      death: this.playerDeath,
      hasArmor: sim.player.armor > 0,
      isPoisoned: sim.player.poisonStacks > 0,
      weaponOverride: heroWeapon,
      focus,
      hasShieldOverride: hasShieldEquipped,
      aegis: hasShieldEquipped && sim.player.triggers.some(tr => tr.defId === 'aegis'),
      scale: fighterScale,
    });
    drawFighterSprite(ctx, {
      x: foeX,
      light: lightAt(foeX),
      reduced,
      y: baseY,
      isHero: false,
      isBoss: sim.isBoss,
      biome: biome.id,
      wave: sim.wave,
      animTime: reduced ? 0 : this.animTime,
      attackPhase: this.enemyAttack,
      attackStyle: 'slash',
      recoil: this.enemyRecoil,
      block: this.enemyBlock,
      hitFlash: this.enemyHitFlash,
      death: this.enemyDeath,
      hasArmor: sim.enemy.armor > 0,
      isPoisoned: sim.enemy.poisonStacks > 0,
      scale: fighterScale,
    });

    if (!reduced) this.backdrop.foreground(ctx, biome.id, w, h, time);

    // Active rising poison bubbles on poisoned targets
    if (!reduced && sim.enemy.poisonStacks > 0 && sim.enemy.hp > 0 && this.particles.length < 160 && Math.random() < dt * 7) {
      this.particles.push({
        x: ex + (Math.random() - 0.5) * 34,
        y: baseY - 22 - Math.random() * 28,
        vx: (Math.random() - 0.5) * 14,
        vy: -24 - Math.random() * 24,
        size: 3 + Math.random() * 2.5,
        color: '#63e86f',
        life: 0.45,
        maxLife: 0.45,
        kind: 'dust',
      });
    }

    // Cap floating numbers and effects on extreme late-game Loop V+ builds
    if (this.floats.length > 36) this.floats.splice(0, this.floats.length - 36);
    if (this.effects.length > 32) this.effects.splice(0, this.effects.length - 32);

    // Weapon & skill VFX
    this.renderVisualEffects(ctx, dt);

    // Status bars with trailing ghost damage & smoothly interpolated enemy attack wind-up
    const barW = Math.min(196, w * 0.39);
    const localizedEnemy = tEnemyName(sim.wave, sim.isBoss);
    const enemyTrigger = sim.enemy.triggers[0];
    const smoothEnemyTimer = enemyTrigger ? enemyTrigger.timer + (sim.outcome === 'ongoing' ? simInterp : 0) : 0;
    const enemyCdRatio = enemyTrigger ? Math.max(0, Math.min(1, smoothEnemyTimer / enemyTrigger.cooldown)) : 0;

    // Enemy attack telegraph glint right before strike
    if (enemyCdRatio > 0.84 && sim.outcome === 'ongoing') {
      if (sim.isBoss && !this.bossTelegraphPlayed) {
        this.bossTelegraphPlayed = true;
        sound.playBossTelegraph();
      }
      const pulse = (enemyCdRatio - 0.84) / 0.16;
      const gx = foeX - 22 * fighterScale;
      const gy = baseY - (sim.isBoss ? 88 : 74) * fighterScale;
      ctx.save();
      ctx.globalAlpha = pulse * 0.9;
      ctx.strokeStyle = sim.isBoss ? '#ff6b4a' : '#ffd257';
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      const r = 6 + pulse * 8;
      ctx.beginPath();
      ctx.moveTo(gx - r, gy);
      ctx.lineTo(gx + r, gy);
      ctx.moveTo(gx, gy - r);
      ctx.lineTo(gx, gy + r);
      ctx.stroke();
      ctx.restore();
    } else if (enemyCdRatio < 0.5) {
      this.bossTelegraphPlayed = false;
    }

    const statusY = baseY + (h <= 500 ? 21 : 38);
    this.drawStatusPanel(
      ctx,
      w * this.heroAnchor,
      statusY,
      barW,
      tHeroName(sim.heroClass),
      sim.player,
      this.playerGhostHp,
      false,
      null,
    );
    this.drawStatusPanel(
      ctx,
      w * (1 - this.heroAnchor),
      statusY,
      barW,
      localizedEnemy,
      sim.enemy,
      this.enemyGhostHp,
      sim.isBoss,
      enemyCdRatio,
    );

    // Elapsed clock & Fatigue with crisp dark pill backdrop
    ctx.font = '700 12px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    const isFatigue = sim.elapsed >= FATIGUE_START_SECONDS;
    const fatigueLabel = isFatigue ? ` · ${t('fatigue').toUpperCase()}` : '';
    const clockText = `${formatStat(sim.elapsed, 1)} ${t('sec')}${fatigueLabel}`;
    const clockW = Math.max(54, ctx.measureText(clockText).width + 20);
    const clockY = Math.max(62, floorY - Math.min(240, 126 * fighterScale));
    ctx.save();
    ctx.fillStyle = 'rgba(14, 10, 7, 0.72)';
    ctx.strokeStyle = isFatigue ? 'rgba(210, 142, 240, 0.65)' : 'rgba(255, 224, 170, 0.22)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    roundRectPath(ctx, w * 0.5 - clockW / 2, clockY - 14, clockW, 20, 10);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = isFatigue ? '#e3b0ff' : '#e6d5b8';
    ctx.fillText(clockText, w * 0.5, clockY);
    ctx.restore();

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
      if (p.kind === 'dust') {
        p.vx *= 0.94;
        p.vy *= 0.94;
        const tLife = p.life / p.maxLife;
        ctx.globalAlpha = Math.max(0, tLife * 0.35);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (1.4 - tLife * 0.4), 0, Math.PI * 2);
        ctx.fill();
      } else {
        p.vy += 320 * dt;
        ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
        ctx.strokeStyle = p.color;
        ctx.lineWidth = p.size * 0.75;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * 0.032, p.y - p.vy * 0.032);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;

    // Floating combat numbers with snappy pop-in spring
    for (let i = this.floats.length - 1; i >= 0; i--) {
      const f = this.floats[i];
      f.life -= dt;
      if (f.life <= 0) {
        this.floats.splice(i, 1);
        continue;
      }
      f.y += f.vy * dt;
      f.vy *= 0.95;
      const age = f.maxLife - f.life;
      const pop = age < 0.12 ? 0.55 + Math.sin((age / 0.12) * Math.PI * 0.75) * 0.72 : 1;
      const alpha = Math.min(1, (f.life / f.maxLife) * 1.45);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(f.x, f.y);
      ctx.scale(pop, pop);
      ctx.font = `900 ${Math.round(17 * f.scale)}px "Segoe UI", sans-serif`;
      ctx.textAlign = 'center';
      ctx.lineWidth = 3.2;
      ctx.strokeStyle = 'rgba(12, 9, 6, 0.92)';
      ctx.strokeText(f.text, 0, 0);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, 0, 0);
      ctx.restore();
    }

    // Outcome stamp banner during end delay
    if (sim.outcome !== 'ongoing') {
      if (!this.outcomeBannerShown) {
        this.outcomeBannerShown = true;
        if (sim.outcome === 'victory') {
          this.spawnParticles(w * 0.5, floorY - 76, '#f0c259', 18);
          this.spawnParticles(px, floorY - 60, '#fff0b8', 10);
        }
      }
      this.outcomeTimer = Math.min(1, this.outcomeTimer + rawDt * 4.5);
      const ease = 1 - Math.pow(1 - this.outcomeTimer, 3);
      const isWin = sim.outcome === 'victory';
      const bannerText = (isWin ? t('victoryTitle') : t('defeatTitle')).toUpperCase();
      ctx.save();
      ctx.translate(w * 0.5, floorY - 88);
      ctx.scale(0.65 + ease * 0.35, 0.65 + ease * 0.35);
      ctx.globalAlpha = ease;
      ctx.font = '900 32px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 6;
      ctx.strokeStyle = 'rgba(14, 9, 5, 0.92)';
      ctx.strokeText(bannerText, 0, 0);
      ctx.fillStyle = isWin ? '#f0c259' : '#e0534b';
      ctx.fillText(bannerText, 0, 0);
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
        const x = fx.x1 - 8;
        const y = fx.y1 - 4;
        const a0 = -0.95 + t * 0.45;
        const a1 = 0.5 + t * 0.25;
        ctx.lineCap = 'round';
        ctx.globalAlpha = fade * 0.35;
        ctx.strokeStyle = '#f0c259';
        ctx.lineWidth = 11 * fade + 2;
        ctx.beginPath();
        ctx.arc(x - 16, y + 6, 38, a0, a1);
        ctx.stroke();
        ctx.globalAlpha = fade * 0.88;
        ctx.strokeStyle = '#fff5e0';
        ctx.lineWidth = 3.6 * fade + 1;
        ctx.beginPath();
        ctx.arc(x - 16, y + 6, 38, a0 + 0.08, a1 - 0.04);
        ctx.stroke();
      } else if (fx.kind === 'dagger_slash') {
        const ox = (fx.seed - 0.5) * 16;
        const oy = (fx.seed - 0.5) * 14;
        ctx.lineCap = 'round';
        ctx.globalAlpha = fade * 0.32;
        ctx.strokeStyle = '#9ec7f0';
        ctx.lineWidth = 6 * fade + 1;
        ctx.beginPath();
        ctx.moveTo(fx.x1 - 20 + ox, fx.y1 - 15 + oy);
        ctx.lineTo(fx.x1 + 16 + ox, fx.y1 + 11 + oy);
        ctx.moveTo(fx.x1 + 14 + ox, fx.y1 - 17 + oy);
        ctx.lineTo(fx.x1 - 16 + ox, fx.y1 + 9 + oy);
        ctx.stroke();
        ctx.globalAlpha = fade * 0.82;
        ctx.strokeStyle = '#eef5fc';
        ctx.lineWidth = 2.2;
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

  private drawStatusPanel(
    ctx: CanvasRenderingContext2D,
    cx: number,
    y: number,
    barW: number,
    label: string,
    entity: BattleSimulation['player'],
    ghostHp: number,
    isBoss: boolean,
    cdRatio: number | null,
  ): void {
    const left = cx - barW / 2;

    // A dark tapered backing keeps the label legible on glowing ground.
    const backing = ctx.createLinearGradient(left, y, left + barW, y);
    backing.addColorStop(0, '#100b1100');
    backing.addColorStop(0.23, '#100b11cc');
    backing.addColorStop(0.77, '#100b11cc');
    backing.addColorStop(1, '#100b1100');
    ctx.fillStyle = backing;
    ctx.fillRect(left, y - 14, barW, 21);

    ctx.save();
    ctx.font = '700 13px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(10, 7, 4, 0.9)';
    ctx.strokeText(label, cx, y, barW);
    ctx.fillStyle = isBoss ? '#f0c259' : '#f3ead8';
    ctx.fillText(label, cx, y, barW);
    ctx.restore();

    // HP Bar Frame
    const barY = y + 8;
    const barH = 17;
    ctx.fillStyle = '#140e0a';
    ctx.beginPath();
    roundRectPath(ctx, left, barY, barW, barH, 5);
    ctx.fill();

    // Trailing ghost damage fill
    const ghostRatio = Math.max(0, Math.min(1, ghostHp / Math.max(1, entity.maxHp)));
    if (ghostRatio > 0) {
      ctx.fillStyle = '#b57449';
      ctx.beginPath();
      roundRectPath(ctx, left + 1, barY + 1, Math.max(0, (barW - 2) * ghostRatio), barH - 2, 4);
      ctx.fill();
    }

    // HP Fill with gradient
    const ratio = Math.max(0, Math.min(1, entity.hp / Math.max(1, entity.maxHp)));
    if (ratio > 0) {
      const fillGrad = ctx.createLinearGradient(0, barY, 0, barY + barH);
      if (entity.isPlayer) {
        fillGrad.addColorStop(0, '#6bc77c');
        fillGrad.addColorStop(1, '#367542');
      } else {
        fillGrad.addColorStop(0, '#e0534b');
        fillGrad.addColorStop(1, '#8c221c');
      }
      ctx.fillStyle = fillGrad;
      ctx.beginPath();
      roundRectPath(ctx, left + 1, barY + 1, Math.max(0, (barW - 2) * ratio), barH - 2, 4);
      ctx.fill();
    }

    const brass = ctx.createLinearGradient(0, barY, 0, barY + barH);
    brass.addColorStop(0, isBoss ? '#ffdd83' : '#f0ce91');
    brass.addColorStop(0.38, '#876543');
    brass.addColorStop(1, '#533321');
    ctx.fillStyle = '#ffffff38';
    ctx.fillRect(left + 4, barY + 2, Math.max(0, (barW - 8) * ratio), 1.5);
    ctx.strokeStyle = brass;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    roundRectPath(ctx, left, barY, barW, barH, 5);
    ctx.stroke();

    for (const x of [left, left + barW]) {
      ctx.save();
      ctx.translate(x, barY + barH / 2);
      ctx.scale(0.65, 1);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = brass;
      ctx.fillRect(-6, -6, 12, 12);
      ctx.strokeStyle = '#201018';
      ctx.strokeRect(-6, -6, 12, 12);
      ctx.fillStyle = isBoss ? '#ffb34e' : entity.isPlayer ? '#226042' : '#812726';
      ctx.fillRect(-3, -3, 6, 6);
      ctx.restore();
    }
    // HP Numerals
    ctx.fillStyle = '#f8f2e6';
    ctx.font = '800 11px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 3;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#130a11';
    ctx.strokeText(`${Math.ceil(entity.hp)} / ${entity.maxHp} ${t('hpShort')}`, cx, barY + 12.5, barW - 12);
    ctx.fillText(
      `${Math.ceil(entity.hp)} / ${entity.maxHp} ${t('hpShort')}`,
      cx,
      barY + 12.5,
      Math.max(1, barW - 12),
    );

    // Enemy attack wind-up bar
    let nextY = barY + 22;
    if (cdRatio !== null) {
      const cdH = 4;
      ctx.fillStyle = 'rgba(15, 10, 7, 0.75)';
      ctx.beginPath();
      roundRectPath(ctx, left, barY + barH + 3, barW, cdH, 2);
      ctx.fill();
      ctx.fillStyle = cdRatio > 0.82 ? '#ffd266' : '#c98e32';
      ctx.beginPath();
      roundRectPath(ctx, left, barY + barH + 3, barW * cdRatio, cdH, 2);
      ctx.fill();
      nextY = barY + barH + 11;
    }

    // Clean Vector Status Chips (Armor & Poison — zero emojis)
    const chips: { text: string; bg: string; border: string }[] = [];
    if (entity.armor > 0) {
      chips.push({
        text: `${t('armorLabel')} ${entity.armor}`,
        bg: '#11243bee',
        border: '#6899cc',
      });
    }
    if (entity.poisonStacks > 0) {
      chips.push({
        text: `${t('poisonLabel')} ${entity.poisonStacks}`,
        bg: '#152c1bee',
        border: '#5ec467',
      });
    }

    if (chips.length > 0) {
      let fontSize = 11;
      let chipPad = 22;
      let chipGap = 6;
      ctx.font = `700 ${fontSize}px "Segoe UI", sans-serif`;
      let widths = chips.map(c => ctx.measureText(c.text).width + chipPad);
      let totalW = widths.reduce((a, b) => a + b, 0) + chipGap * (chips.length - 1);

      if (totalW > barW) {
        fontSize = 9.5;
        chipPad = 17;
        chipGap = 4;
        ctx.font = `700 ${fontSize}px "Segoe UI", sans-serif`;
        widths = chips.map(c => Math.min(barW, ctx.measureText(c.text).width + chipPad));
        totalW = widths.reduce((a, b) => a + b, 0) + chipGap * (chips.length - 1);
      }

      const chipH = fontSize < 11 ? 16 : 18;
      const chipTextYOffset = fontSize < 11 ? 11.5 : 13;
      const stackVertical = totalW > barW;
      let curX = cx - totalW / 2;
      let chipY = nextY;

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
        ctx.save();
        ctx.translate(drawX + 8, chipY + chipH / 2);
        ctx.fillStyle = chip.border;
        ctx.beginPath();
        if (idx === 0 && entity.armor > 0) {
          ctx.moveTo(-4,-4); ctx.lineTo(4,-4);
          ctx.quadraticCurveTo(5,2,0,5); ctx.quadraticCurveTo(-5,2,-4,-4);
        } else {
          ctx.moveTo(0,-5);
          ctx.bezierCurveTo(13,9,-13,9,0,-5);
        }
        ctx.fill();
        ctx.restore();
        ctx.fillText(chip.text, drawX + cw / 2 + 5, chipY + chipTextYOffset, Math.max(1, cw - 15));
        if (stackVertical) {
          chipY += chipH + 3;
        } else {
          curX += cw + chipGap;
        }
      });
    }
  }
}
