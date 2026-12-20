import { getEnemyStats, getPlayerMaxHp } from '../config/balance';
import { getHeroClass } from '../config/heroes';
import { ITEMS, isArmor, isHeal, isWeapon } from '../config/items';
import { aggregateModifiers, type AggregatedModifiers } from '../config/modifiers';
import type {
  ActiveTrigger,
  BattleEntity,
  BattleEvent,
  BattleOutcome,
  HeroClassId,
  MetaState,
  RunState,
} from '../types';
import { compilePlayerTriggers } from './grid';

export const FIXED_DT = 0.05; // 20 тиков/сек
export const FATIGUE_START_SECONDS = 22;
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
  const heroId = getHeroClass(run.heroClass).id;
  for (let i = 0; i < heroId.length; i++) {
    h = Math.imul(h ^ heroId.charCodeAt(i), 16777619) >>> 0;
  }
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
  heroClass: HeroClassId;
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
  itemThornsPct: number;
}

export function createBattleSimulation(
  run: RunState,
  meta: MetaState,
  godMode = false,
): BattleSimulation {
  const mods = aggregateModifiers(run.modifiers);
  const hero = getHeroClass(run.heroClass);
  const baseMaxHp = getPlayerMaxHp(meta, run.wave, run.modifiers, hero.id);
  const playerMaxHp = godMode ? 999999 : baseMaxHp;
  const enemyStats = getEnemyStats(run.wave);

  const playerTriggers = compilePlayerTriggers(
    run.items,
    run.gridTier,
    meta,
    run.wave,
    run.modifiers,
    hero.id,
  );
  if (godMode) {
    for (const trig of playerTriggers) {
      trig.power = Math.max(100, trig.power * 20);
    }
  }
  let itemArmor = 0;
  let itemArmorSource: ActiveTrigger['defId'] | undefined;
  let multipleArmorSources = false;
  let itemThornsPct = 0;
  const initialEvents: BattleEvent[] = [];
  for (const trig of playerTriggers) {
    const def = ITEMS[trig.defId];
    if (isArmor(trig.defId)) {
      itemArmor += trig.power;
      if (!itemArmorSource) itemArmorSource = trig.defId;
      else if (itemArmorSource !== trig.defId) multipleArmorSources = true;
    }
    if (def.thornsPct) {
      itemThornsPct += def.thornsPct;
    }
  }
  if (itemArmor > 0) {
    initialEvents.push({
      type: 'armor',
      target: 'player',
      amount: itemArmor,
      ...(itemArmorSource && !multipleArmorSources ? { sourceDefId: itemArmorSource } : {}),
    });
  }
  const passiveArmor =
    hero.startArmor + (mods.startArmorHpPct > 0 ? Math.round(baseMaxHp * mods.startArmorHpPct) : 0);
  if (passiveArmor > 0) {
    initialEvents.push({
      type: 'armor',
      target: 'player',
      amount: passiveArmor,
    });
  }
  const initialArmor = itemArmor + passiveArmor;

  const startPoison = mods.startEnemyPoison + hero.startEnemyPoison;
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

  // Боссы и бронированные враги (волны >= 5) начинают бой со стартовой бронёй — делает пробитие брони (fire_orb / flame_blade) реально полезным
  const enemyStartArmor = enemyStats.isBoss
    ? Math.round(enemyStats.maxHp * 0.14)
    : run.wave >= 6 && run.wave % 2 === 0
      ? Math.round(enemyStats.maxHp * 0.08)
      : 0;

  const enemy: BattleEntity = {
    isPlayer: false,
    maxHp: enemyStats.maxHp,
    hp: enemyStats.maxHp,
    armor: enemyStartArmor,
    poisonStacks: startPoison,
    triggers: [enemyTrigger],
  };

  return {
    wave: run.wave,
    heroClass: hero.id,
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
    itemThornsPct,
  };
}

interface PendingDamage {
  rawDmg: number;
  isCrit: boolean;
  sourceDefId: ActiveTrigger['defId'];
  pure?: boolean;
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
  let armorSourceDefId: ActiveTrigger['defId'] | undefined;
  let multipleArmorSources = false;
  let itemHealGain = 0;
  let healSourceDefId: ActiveTrigger['defId'] | undefined;
  let multipleHealSources = false;
  let otherHealGain = 0;

  for (const trig of readyPlayer) {
    const def = ITEMS[trig.defId];
    if (isWeapon(trig.defId)) {
      const isCrit = trig.critChance > 0 && sim.rng() < trig.critChance;
      const rawDmg = Math.round(trig.power * (isCrit ? trig.critMult : 1));
      playerHits.push({ rawDmg, isCrit, sourceDefId: trig.defId });
      if (trig.bonusPoison && trig.bonusPoison > 0) {
        sim.enemy.poisonStacks += trig.bonusPoison;
        tickEvents.push({
          type: 'poison_apply',
          target: 'enemy',
          amount: trig.bonusPoison,
          sourceDefId: trig.defId,
        });
      }
    } else if (trig.defId === 'poison_staff') {
      sim.enemy.poisonStacks += trig.power;
      tickEvents.push({
        type: 'poison_apply',
        target: 'enemy',
        amount: trig.power,
        sourceDefId: trig.defId,
      });
    } else if (isArmor(trig.defId)) {
      playerArmorGain += trig.power;
      if (!armorSourceDefId) armorSourceDefId = trig.defId;
      else if (armorSourceDefId !== trig.defId) multipleArmorSources = true;
    } else if (isHeal(trig.defId)) {
      itemHealGain += trig.power;
      if (!healSourceDefId) healSourceDefId = trig.defId;
      else if (healSourceDefId !== trig.defId) multipleHealSources = true;
      if (def.drainRatio && def.drainRatio > 0) {
        const drainDmg = Math.max(2, Math.round(trig.power * def.drainRatio));
        playerHits.push({ rawDmg: drainDmg, isCrit: false, sourceDefId: trig.defId, pure: true });
      }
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
      ...(armorSourceDefId && !multipleArmorSources ? { sourceDefId: armorSourceDefId } : {}),
    });
  }

  for (const hit of playerHits) {
    if (sim.enemy.hp <= 0) break;
    const def = ITEMS[hit.sourceDefId];
    const absorbed = hit.pure
      ? 0
      : (() => {
          const pierce = def?.armorPiercePct ?? 0;
          const blockable = Math.round(hit.rawDmg * (1 - pierce));
          return Math.min(sim.enemy.armor, blockable);
        })();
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
    if (def?.lifestealPct && hpDmg > 0) {
      otherHealGain += Math.max(1, Math.round(hpDmg * def.lifestealPct));
    }
    if (hit.isCrit && sim.mods.critHealHpPct > 0) {
      otherHealGain += Math.max(1, Math.round(sim.player.maxHp * sim.mods.critHealHpPct));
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
    const totalThornsPct = sim.mods.thornsAtkPct + sim.itemThornsPct;
    if (totalThornsPct > 0 && sim.enemy.hp > 0 && sim.player.hp > 0) {
      const thornsDmg = Math.max(4, Math.round(hit.rawDmg * totalThornsPct));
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

  // === ФАЗА 5: Хил и усталость (после 22.0с) ===
  if (sim.player.hp > 0) {
    if (itemHealGain > 0) {
      const actualHeal = Math.min(sim.player.maxHp - sim.player.hp, itemHealGain);
      sim.player.hp += actualHeal;
      if (actualHeal > 0) {
        tickEvents.push({
          type: 'heal',
          target: 'player',
          amount: actualHeal,
          ...(healSourceDefId && !multipleHealSources ? { sourceDefId: healSourceDefId } : {}),
        });
      }
    }
    if (otherHealGain > 0) {
      const actualHeal = Math.min(sim.player.maxHp - sim.player.hp, otherHealGain);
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
      const secInFatigue = secAtTick - FATIGUE_START_SECONDS + 1;
      const flatDmg = 4 * secInFatigue + Math.round(0.8 * secInFatigue * secInFatigue);
      const pct = 0.04 * secInFatigue;
      const playerFatigue = Math.max(flatDmg, Math.round(sim.player.maxHp * pct));
      const enemyFatigue = Math.max(flatDmg, Math.round(sim.enemy.maxHp * pct));
      if (playerFatigue > 0) {
        sim.player.hp = Math.max(0, sim.player.hp - playerFatigue);
        tickEvents.push({ type: 'fatigue', target: 'player', amount: playerFatigue });
      }
      if (enemyFatigue > 0) {
        sim.enemy.hp = Math.max(0, sim.enemy.hp - enemyFatigue);
        tickEvents.push({ type: 'fatigue', target: 'enemy', amount: enemyFatigue });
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
