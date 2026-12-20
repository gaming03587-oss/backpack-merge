import type { GridTier, HeroClassId, ItemId, ItemLevel, MetaState, UpgradeId } from '../types';
import { WAVES_PER_BIOME, WAVES_PER_LOOP, getLoopNumber } from './biomes';
import { getHeroClass } from './heroes';
import { aggregateModifiers, type ModifierMap } from './modifiers';

export interface GridDims {
  cols: number;
  rows: number;
}

export const GRID_TIERS: Record<GridTier, GridDims> = {
  0: { cols: 3, rows: 3 },
  1: { cols: 4, rows: 3 },
  2: { cols: 4, rows: 4 },
  3: { cols: 5, rows: 4 },
};

/** Цена расширения с Tier 0->1, 1->2, 2->3 */
export const GRID_EXPAND_COSTS: Record<0 | 1 | 2, number> = {
  0: 8,
  1: 14,
  2: 22,
};

export const BENCH_MAX_SLOTS = 4;
export const SHOP_SLOTS_COUNT = 3;
export const START_LIVES = 2;
export const LOOP_BONUS_GOLD = 15;
export const LOOP_BONUS_HP = 25;
export const LOOP_BONUS_POWER_PCT = 0.1; // +10% урона, брони и хила за каждый пройденный Круг

export function getGridDims(tier: GridTier): GridDims {
  return GRID_TIERS[tier] ?? GRID_TIERS[0];
}

export function getExpandCost(tier: GridTier): number | null {
  if (!Object.prototype.hasOwnProperty.call(GRID_EXPAND_COSTS, tier)) return null;
  return GRID_EXPAND_COSTS[tier as 0 | 1 | 2];
}

/**
 * Скейлинг стата от уровня L ∈ [1..5]:
 * - Руна силы: 18 * L
 * - Остальные: round(baseValue * 1.85^(L - 1))
 */
export function scaleItemValue(defId: ItemId, baseValue: number, level: ItemLevel): number {
  if (defId === 'power_rune') {
    return 18 * level;
  }
  return Math.round(baseValue * Math.pow(1.85, level - 1));
}

export interface EnemyWaveStats {
  wave: number;
  isBoss: boolean;
  name: string;
  maxHp: number;
  attack: number;
  cooldown: number;
  goldReward: number;
}

const REGULAR_NAMES = [
  'Гоблин-вор',
  'Скелет-воин',
  'Орк-громила',
  'Тёмный культист',
  'Каменный голем',
  'Вампир-охотник',
];

const BOSS_NAMES = [
  'Вождь гоблинов',
  'Рыцарь склепа',
  'Повелитель чумы',
  'Дракон Бездны',
];

export function getEnemyStats(wave: number): EnemyWaveStats {
  const w = Math.max(1, wave);
  const isBoss = w % 5 === 0;
  const loopIdx = getLoopNumber(w) - 1; // 0 = Круг I, 1 = Круг II...

  let baseHp: number;
  let baseAtk: number;

  if (w <= WAVES_PER_LOOP) {
    // Круг I (волны 1..20): откалибровано под тетрис-сетку (1×2 / 2×1 / 2×2), 3 класса и крафт
    const biomesCleared = Math.floor((w - 1) / WAVES_PER_BIOME);
    baseHp = (48 * Math.pow(1.245, w - 1) + 14 * (w - 1)) * (1 + 0.12 * biomesCleared);
    baseAtk = (6 * Math.pow(1.18, w - 1) + 1.6 * (w - 1)) * (1 + 0.08 * biomesCleared);
  } else {
    // Вечное возвращение (Круг II+, волны 21+):
    const hp20 = (48 * Math.pow(1.245, 19) + 14 * 19) * (1 + 0.12 * 3);
    const atk20 = (6 * Math.pow(1.18, 19) + 1.6 * 19) * (1 + 0.08 * 3);
    const extra = w - WAVES_PER_LOOP;
    baseHp = hp20 * Math.pow(1.068, extra) * (1 + 0.08 * loopIdx);
    baseAtk = atk20 * Math.pow(1.052, extra) * (1 + 0.06 * loopIdx);
  }

  const maxHp = Math.round(baseHp * (isBoss ? 1.6 : 1));
  const attack = Math.round(baseAtk * (isBoss ? 1.25 : 1));
  const goldReward = 7 + Math.min(35, Math.floor(w * 1.5)) + (isBoss ? 8 : 0) + loopIdx * 4;

  const name = isBoss
    ? BOSS_NAMES[(Math.floor(w / 5) - 1) % BOSS_NAMES.length]
    : REGULAR_NAMES[(w - 1) % REGULAR_NAMES.length];

  return {
    wave: w,
    isBoss,
    name,
    maxHp,
    attack,
    cooldown: 1.5,
    goldReward,
  };
}

export function getRerollCost(
  rerollCount: number,
  luckyShopLevel: number,
  modifiers?: ModifierMap,
): number {
  const freeRerollMeta = luckyShopLevel >= 3 ? 1 : 0;
  const modDiscount = aggregateModifiers(modifiers).rerollDiscount;
  return Math.max(0, 1 + rerollCount - freeRerollMeta - modDiscount);
}

export function getSellPrice(investedGold: number): number {
  return Math.floor(investedGold * 0.5);
}

export function getCrystalsReward(clearedWaves: number): number {
  const c = Math.max(0, clearedWaves);
  const completedLoops = Math.floor(c / WAVES_PER_LOOP);
  return Math.round(c * 2 + Math.floor(c / 5) * 6 + completedLoops * 25);
}

export interface MetaUpgradeDef {
  id: UpgradeId;
  name: string;
  maxLevel: number;
  baseCost: number;
  describe: (level: number) => string;
}

export const META_UPGRADES: Record<UpgradeId, MetaUpgradeDef> = {
  max_hp: {
    id: 'max_hp',
    name: 'Живучесть',
    maxLevel: 10,
    baseCost: 10,
    describe: (k) => `Макс. HP героя: ${100 + 15 * k} (+15/ур.)`,
  },
  start_gold: {
    id: 'start_gold',
    name: 'Стартовый капитал',
    maxLevel: 8,
    baseCost: 12,
    describe: (k) => `Стартовое золото: ${10 + 3 * k}g (+3g/ур.)`,
  },
  dmg_mult: {
    id: 'dmg_mult',
    name: 'Острые клинки',
    maxLevel: 10,
    baseCost: 15,
    describe: (k) => `Урон оружия: +${k * 5}% (+5%/ур.)`,
  },
  def_mult: {
    id: 'def_mult',
    name: 'Крепкая броня',
    maxLevel: 10,
    baseCost: 15,
    describe: (k) => `Броня и хил: +${k * 6}% (+6%/ур.)`,
  },
  lucky_shop: {
    id: 'lucky_shop',
    name: 'Удача торговца',
    maxLevel: 5,
    baseCost: 20,
    describe: (k) =>
      `Шанс Lv.2 в магазине: ${k * 4}%${k >= 3 ? ' • 1-й реролл 0g' : ' (на ур.3: 1-й реролл 0g)'}`,
  },
};

export const META_UPGRADE_ORDER: UpgradeId[] = [
  'max_hp',
  'start_gold',
  'dmg_mult',
  'def_mult',
  'lucky_shop',
];

export function getUpgradeCost(id: UpgradeId, currentLevel: number): number {
  const def = META_UPGRADES[id];
  return Math.round(def.baseCost * Math.pow(1.6, currentLevel));
}

export function getLoopPowerMult(wave: number): number {
  const completedLoops = Math.max(0, getLoopNumber(wave) - 1);
  return 1 + completedLoops * LOOP_BONUS_POWER_PCT;
}

export function getPlayerMaxHp(
  meta: MetaState,
  wave = 1,
  modifiers?: ModifierMap,
  heroClass?: HeroClassId,
): number {
  const completedLoops = Math.max(0, getLoopNumber(wave) - 1);
  const modHp = aggregateModifiers(modifiers).bonusMaxHp;
  const heroHp = getHeroClass(heroClass).bonusMaxHp;
  return 100 + 15 * (meta.upgrades.max_hp ?? 0) + completedLoops * LOOP_BONUS_HP + modHp + heroHp;
}

export function getStartGold(meta: MetaState, heroClass?: HeroClassId): number {
  return 10 + 3 * (meta.upgrades.start_gold ?? 0) + getHeroClass(heroClass).bonusStartGold;
}

export function getGlobalDmgMult(meta: MetaState): number {
  return 1 + 0.05 * (meta.upgrades.dmg_mult ?? 0);
}

export function getGlobalDefMult(meta: MetaState): number {
  return 1 + 0.06 * (meta.upgrades.def_mult ?? 0);
}

export function getLv2ShopChance(meta: MetaState): number {
  return 0.04 * (meta.upgrades.lucky_shop ?? 0);
}
