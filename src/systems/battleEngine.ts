import { getEnemyStats, getPlayerMaxHp } from '../config/balance';
import { isWeapon } from '../config/items';
import { aggregateModifiers, type AggregatedModifiers } from '../config/modifiers';
import type {
  ActiveTrigger,
  BattleEntity,
  BattleEvent,
  BattleOutcome,
  MetaState,
  RunState,
} from '../types';
import { compilePlayerTriggers } from './grid';

export const FIXED_DT = 0.05; // 20 тиков/сек
const FATIGUE_START_SECONDS = 30;
const EPS = 1e-9;

/** Детерминированный PRNG mulberry32 */
function createMulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashRunSeed(run: RunState): number {
  let h = (run.wave * 2654435761) >>> 0;
  const sorted = [...run.items].sort((a, b) =>
    a.row !== b.row ? a.row - b.row : a.col - b.col,
  );
  for (const it of sorted) {
    let defHash = 0;
    for (let i = 0; i < it.defId.length; i++) {
      defHash = (Math.imul(defHash, 31) + it.defId.charCodeAt(i)) >>> 0;
    }
    h = Math.imul(h ^ (it.col * 31 + it.row * 17 + it.level * 7 + defHash), 16777619) >>> 0;
  }
  return h || 1337;
}

export interface BattleSimulation {
  wave: number;
  enemyName: string;
  isBoss: boolean;
  player: BattleEntity;
  enemy: BattleEntity;
  elapsed: number;
  secondAccum: number;
  tickCount: number;
  outcome: BattleOutcome;
  events: BattleEvent[];
  rng: () => number;
  mods: AggregatedModifiers;
}

export function createBattleSimulation(
  run: RunState,
  meta: MetaState,
  godMode = false,
): BattleSimulation {
  const mods = aggregateModifiers(run.modifiers);
  const baseMaxHp = getPlayerMaxHp(meta, run.wave, run.modifiers);
  const playerMaxHp = godMode ? 999999 : baseMaxHp;
  const enemyStats = getEnemyStats(run.wave);

  const playerTriggers = compilePlayerTriggers(
    run.items,
    run.gridTier,
    meta,
    run.wave,
    run.modifiers,
  );
  if (godMode) {
    for (const trig of playerTriggers) {
      trig.power = Math.max(100, trig.power * 20);
    }
  }
  let shieldArmor = 0;
  const initialEvents: BattleEvent[] = [];
  for (const trig of playerTriggers) {
    if (trig.defId === 'shield') {
      shieldArmor += trig.power;
    }
  }
  if (shieldArmor > 0) {
    initialEvents.push({
      type: 'armor',
      target: 'player',
      amount: shieldArmor,
      sourceDefId: 'shield',
    });
  }
  let modArmor = 0;
  if (mods.startArmorHpPct > 0) {
    modArmor = Math.round(baseMaxHp * mods.startArmorHpPct);
    if (modArmor > 0) {
      initialEvents.push({
        type: 'armor',
        target: 'player',
        amount: modArmor,
      });
    }
  }
  const initialArmor = shieldArmor + modArmor;

  const startPoison = mods.startEnemyPoison;
  if (startPoison > 0) {
    initialEvents.push({
      type: 'poison_apply',
      target: 'enemy',
      amount: startPoison,
    });
  }

  const player: BattleEntity = {
    isPlayer: true,
    maxHp: playerMaxHp,
    hp: playerMaxHp,
    armor: initialArmor,
    poisonStacks: 0,
    triggers: playerTriggers,
  };

  const enemyTrigger: ActiveTrigger = {
    sourceUid: 'enemy_atk',
    defId: 'sword',
    cooldown: enemyStats.cooldown,
    timer: 0,
    power: enemyStats.attack,
    critChance: 0,
    critMult: 1,
  };

  const enemy: BattleEntity = {
    isPlayer: false,
    maxHp: enemyStats.maxHp,
    hp: enemyStats.maxHp,
    armor: 0,
    poisonStacks: startPoison,
    triggers: [enemyTrigger],
  };

  return {
    wave: run.wave,
    enemyName: enemyStats.name,
    isBoss: enemyStats.isBoss,
    player,
    enemy,
    elapsed: 0,
    secondAccum: 0,
    tickCount: 0,
    outcome: 'ongoing',
    events: initialEvents,
    rng: createMulberry32(hashRunSeed(run)),
    mods,
  };
}

interface PendingDamage {
  rawDmg: number;
  isCrit: boolean;
  sourceDefId: ActiveTrigger['defId'];
}

export function stepBattle(sim: BattleSimulation, dt: number = FIXED_DT): BattleEvent[] {
  if (sim.outcome !== 'ongoing') return [];

  const tickEvents: BattleEvent[] = [];
  sim.tickCount += 1;
  sim.elapsed += dt;
  sim.secondAccum += dt;
  let fullSeconds = 0;
  while (sim.secondAccum + EPS >= 1) {
    sim.secondAccum -= 1;
    if (sim.secondAccum < 0) sim.secondAccum = 0;
    fullSeconds += 1;
  }

  // === ФАЗА 1: Кулдауны (герой перед врагом) ===
  const readyPlayer: ActiveTrigger[] = [];
  for (const trig of sim.player.triggers) {
    if (trig.cooldown <= 0) continue;
    trig.timer += dt;
    while (trig.timer + EPS >= trig.cooldown) {
      trig.timer -= trig.cooldown;
      if (trig.timer < 0) trig.timer = 0;
      readyPlayer.push(trig);
    }
  }

  const readyEnemy: ActiveTrigger[] = [];
  for (const trig of sim.enemy.triggers) {
    if (trig.cooldown <= 0) continue;
    trig.timer += dt;
    while (trig.timer + EPS >= trig.cooldown) {
      trig.timer -= trig.cooldown;
      if (trig.timer < 0) trig.timer = 0;
      readyEnemy.push(trig);
    }
  }

  // === ФАЗА 2: Урон, криты и наложение яда ===
  const playerHits: PendingDamage[] = [];
  const enemyHits: PendingDamage[] = [];
  let playerArmorGain = 0;
  let potionHealGain = 0;
  let modHealGain = 0;

  for (const trig of readyPlayer) {
    if (isWeapon(trig.defId)) {
      const isCrit = trig.critChance > 0 && sim.rng() < trig.critChance;
      const rawDmg = Math.round(trig.power * (isCrit ? trig.critMult : 1));
      playerHits.push({ rawDmg, isCrit, sourceDefId: trig.defId });
    } else if (trig.defId === 'poison_staff') {
      sim.enemy.poisonStacks += trig.power;
      tickEvents.push({
        type: 'poison_apply',
        target: 'enemy',
        amount: trig.power,
        sourceDefId: trig.defId,
      });
    } else if (trig.defId === 'shield') {
      playerArmorGain += trig.power;
    } else if (trig.defId === 'potion') {
      potionHealGain += trig.power;
    }
  }

  for (const trig of readyEnemy) {
    enemyHits.push({
      rawDmg: trig.power,
      isCrit: false,
      sourceDefId: trig.defId,
    });
  }

  // === ФАЗА 3: Броня и поглощение физического урона ===
  if (playerArmorGain > 0) {
    sim.player.armor += playerArmorGain;
    tickEvents.push({
      type: 'armor',
      target: 'player',
      amount: playerArmorGain,
      sourceDefId: 'shield',
    });
  }

  for (const hit of playerHits) {
    if (sim.enemy.hp <= 0) break;
    const absorbed = Math.min(sim.enemy.armor, hit.rawDmg);
    sim.enemy.armor -= absorbed;
    const hpDmg = hit.rawDmg - absorbed;
    sim.enemy.hp = Math.max(0, sim.enemy.hp - hpDmg);
    tickEvents.push({
      type: hit.isCrit ? 'crit' : 'damage',
      target: 'enemy',
      amount: hit.rawDmg,
      absorbed,
      sourceDefId: hit.sourceDefId,
    });
    if (hit.isCrit && sim.mods.critHealHpPct > 0) {
      modHealGain += Math.max(1, Math.round(sim.player.maxHp * sim.mods.critHealHpPct));
    }
  }

  for (const hit of enemyHits) {
    const absorbed = Math.min(sim.player.armor, hit.rawDmg);
    sim.player.armor -= absorbed;
    const hpDmg = hit.rawDmg - absorbed;
    sim.player.hp = Math.max(0, sim.player.hp - hpDmg);
    tickEvents.push({
      type: 'damage',
      target: 'player',
      amount: hit.rawDmg,
      absorbed,
    });
    if (sim.mods.thornsAtkPct > 0 && sim.enemy.hp > 0 && sim.player.hp > 0) {
      const thornsDmg = Math.max(4, Math.round(hit.rawDmg * sim.mods.thornsAtkPct));
      sim.enemy.hp = Math.max(0, sim.enemy.hp - thornsDmg);
      tickEvents.push({
        type: 'damage',
        target: 'enemy',
        amount: thornsDmg,
        absorbed: 0,
      });
    }
  }

  const playerHpBeforePhase4 = sim.player.hp;

  // === ФАЗА 4: Яд (раз в 1.0с, в обход брони) ===
  for (let s = 0; s < fullSeconds; s++) {
    if (sim.player.hp <= 0 || sim.enemy.hp <= 0) break;
    if (sim.enemy.poisonStacks > 0) {
      const dmg = sim.enemy.poisonStacks;
      sim.enemy.hp = Math.max(0, sim.enemy.hp - dmg);
      sim.enemy.poisonStacks = Math.max(0, sim.enemy.poisonStacks - 1);
      tickEvents.push({ type: 'poison_tick', target: 'enemy', amount: dmg });
    }
    if (sim.player.poisonStacks > 0) {
      const dmg = sim.player.poisonStacks;
      sim.player.hp = Math.max(0, sim.player.hp - dmg);
      sim.player.poisonStacks = Math.max(0, sim.player.poisonStacks - 1);
      tickEvents.push({ type: 'poison_tick', target: 'player', amount: dmg });
    }
  }

  // === ФАЗА 5: Хил и усталость (после 30.0с) ===
  if (sim.player.hp > 0) {
    if (potionHealGain > 0) {
      const actualHeal = Math.min(sim.player.maxHp - sim.player.hp, potionHealGain);
      sim.player.hp += actualHeal;
      if (actualHeal > 0) {
        tickEvents.push({
          type: 'heal',
          target: 'player',
          amount: actualHeal,
          sourceDefId: 'potion',
        });
      }
    }
    if (modHealGain > 0) {
      const actualHeal = Math.min(sim.player.maxHp - sim.player.hp, modHealGain);
      sim.player.hp += actualHeal;
      if (actualHeal > 0) {
        tickEvents.push({
          type: 'heal',
          target: 'player',
          amount: actualHeal,
        });
      }
    }
  }

  const elapsedSec = Math.floor(sim.elapsed + EPS);
  for (let s = 0; s < fullSeconds; s++) {
    if (sim.player.hp <= 0 || sim.enemy.hp <= 0) break;
    const secAtTick = elapsedSec - (fullSeconds - 1 - s);
    if (secAtTick >= FATIGUE_START_SECONDS) {
      const fatigueDmg = 2 * (secAtTick - 29);
      if (fatigueDmg > 0) {
        sim.player.hp = Math.max(0, sim.player.hp - fatigueDmg);
        sim.enemy.hp = Math.max(0, sim.enemy.hp - fatigueDmg);
        tickEvents.push({ type: 'fatigue', target: 'player', amount: fatigueDmg });
        tickEvents.push({ type: 'fatigue', target: 'enemy', amount: fatigueDmg });
      }
    }
  }

  // === ЗАВЕРШЕНИЕ БОЯ ===
  if (sim.enemy.hp <= 0) {
    if (sim.player.hp <= 0 && playerHpBeforePhase4 <= 0) {
      sim.outcome = 'defeat';
    } else {
      sim.outcome = 'victory';
    }
  } else if (sim.player.hp <= 0) {
    sim.outcome = 'defeat';
  }

  sim.events.push(...tickEvents);
  return tickEvents;
}
