import {
  getGlobalDefMult,
  getGlobalDmgMult,
  getGridDims,
  getLoopPowerMult,
  scaleItemValue,
} from '../config/balance';
import { getHeroClass } from '../config/heroes';
import { ITEMS, isArmor, isHeal, isWeapon } from '../config/items';
import { aggregateModifiers, type ModifierMap } from '../config/modifiers';
import { findCraftRecipe } from '../config/recipes';
import type {
  ActiveTrigger,
  GridTier,
  HeroClassId,
  ItemId,
  ItemLevel,
  ItemRuntimeMod,
  MetaState,
  PlacedItem,
} from '../types';

let uidCounter = 0;

export function createItemUid(): string {
  uidCounter += 1;
  const rand = Math.random().toString(36).slice(2, 8);
  return `it_${Date.now().toString(36)}_${uidCounter.toString(36)}_${rand}`;
}

export function getItemSize(defId: ItemId): { width: 1 | 2; height: 1 | 2 } {
  const def = ITEMS[defId];
  return { width: def.width, height: def.height };
}

export function isInsideGrid(col: number, row: number, tier: GridTier): boolean {
  if (!Number.isInteger(col) || !Number.isInteger(row)) return false;
  const { cols, rows } = getGridDims(tier);
  return col >= 0 && col < cols && row >= 0 && row < rows;
}

export function isRectInsideGrid(
  col: number,
  row: number,
  w: number,
  h: number,
  tier: GridTier,
): boolean {
  if (
    !Number.isInteger(col) ||
    !Number.isInteger(row) ||
    !Number.isInteger(w) ||
    !Number.isInteger(h) ||
    w < 1 ||
    h < 1
  ) {
    return false;
  }
  const { cols, rows } = getGridDims(tier);
  return col >= 0 && row >= 0 && col + w <= cols && row + h <= rows;
}

export function getItemFootprint(item: PlacedItem): { col: number; row: number }[] {
  if (item.col < 0 || item.row < 0) return [];
  const { width, height } = getItemSize(item.defId);
  const cells: { col: number; row: number }[] = [];
  for (let dr = 0; dr < height; dr++) {
    for (let dc = 0; dc < width; dc++) {
      cells.push({ col: item.col + dc, row: item.row + dr });
    }
  }
  return cells;
}

export function getItemAt(
  items: PlacedItem[],
  col: number,
  row: number,
): PlacedItem | undefined {
  for (const it of items) {
    if (it.col < 0 || it.row < 0) continue;
    const { width, height } = getItemSize(it.defId);
    if (col >= it.col && col < it.col + width && row >= it.row && row < it.row + height) {
      return it;
    }
  }
  return undefined;
}

export function getOverlappingItems(
  items: PlacedItem[],
  col: number,
  row: number,
  w: number,
  h: number,
  ignoreUids?: ReadonlySet<string>,
): PlacedItem[] {
  const hits: PlacedItem[] = [];
  for (const it of items) {
    if (it.col < 0 || it.row < 0) continue;
    if (ignoreUids?.has(it.uid)) continue;
    const sz = getItemSize(it.defId);
    const overlaps =
      col < it.col + sz.width &&
      col + w > it.col &&
      row < it.row + sz.height &&
      row + h > it.row;
    if (overlaps) hits.push(it);
  }
  return hits;
}

export function canPlaceAt(
  items: PlacedItem[],
  col: number,
  row: number,
  w: number,
  h: number,
  tier: GridTier,
  ignoreUids?: ReadonlySet<string>,
): boolean {
  if (!isRectInsideGrid(col, row, w, h, tier)) return false;
  return getOverlappingItems(items, col, row, w, h, ignoreUids).length === 0;
}

export function findFirstEmptySpot(
  items: PlacedItem[],
  w: number,
  h: number,
  tier: GridTier,
  ignoreUids?: ReadonlySet<string>,
): { col: number; row: number } | null {
  const { cols, rows } = getGridDims(tier);
  for (let r = 0; r <= rows - h; r++) {
    for (let c = 0; c <= cols - w; c++) {
      if (canPlaceAt(items, c, r, w, h, tier, ignoreUids)) {
        return { col: c, row: r };
      }
    }
  }
  return null;
}

export function findFirstEmptyCell(
  items: PlacedItem[],
  tier: GridTier,
): { col: number; row: number } | null {
  return findFirstEmptySpot(items, 1, 1, tier);
}

/** Клампает якорь (col, row) внутрь сетки для заданного размера w×h */
export function clampAnchor(
  col: number,
  row: number,
  w: number,
  h: number,
  tier: GridTier,
): { col: number; row: number } {
  const { cols, rows } = getGridDims(tier);
  return {
    col: Math.max(0, Math.min(cols - w, col)),
    row: Math.max(0, Math.min(rows - h, row)),
  };
}

export function findBestPlacementNear(
  items: PlacedItem[],
  prefCol: number,
  prefRow: number,
  w: number,
  h: number,
  tier: GridTier,
  ignoreUids?: ReadonlySet<string>,
): { col: number; row: number } | null {
  const clamped = clampAnchor(prefCol, prefRow, w, h, tier);
  if (canPlaceAt(items, clamped.col, clamped.row, w, h, tier, ignoreUids)) {
    return clamped;
  }
  const offsets: [number, number][] = [
    [-1, 0],
    [0, -1],
    [1, 0],
    [0, 1],
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ];
  for (const [dc, dr] of offsets) {
    const nc = clamped.col + dc;
    const nr = clamped.row + dr;
    if (canPlaceAt(items, nc, nr, w, h, tier, ignoreUids)) {
      return { col: nc, row: nr };
    }
  }
  return findFirstEmptySpot(items, w, h, tier, ignoreUids);
}

export function canMerge(source: PlacedItem, target: PlacedItem): boolean {
  return (
    source.uid !== target.uid &&
    source.defId === target.defId &&
    source.level === target.level &&
    source.level < 5
  );
}

export function canCraft(source: PlacedItem, target: PlacedItem): ItemId | null {
  if (source.uid === target.uid) return null;
  if (source.level !== target.level) return null;
  const recipe = findCraftRecipe(source.defId, target.defId);
  return recipe ? recipe.result : null;
}

export function mergeItems(source: PlacedItem, target: PlacedItem): PlacedItem {
  return {
    uid: createItemUid(),
    defId: target.defId,
    level: (target.level + 1) as ItemLevel,
    col: target.col,
    row: target.row,
    investedGold: source.investedGold + target.investedGold,
  };
}

export function craftItems(
  source: PlacedItem,
  target: PlacedItem,
  resultDefId: ItemId,
  col: number,
  row: number,
): PlacedItem {
  const newLevel = Math.min(5, Math.min(source.level, target.level)) as ItemLevel;
  return {
    uid: createItemUid(),
    defId: resultDefId,
    level: newLevel,
    col,
    row,
    investedGold: source.investedGold + target.investedGold,
  };
}

export interface OrthogonalInfo {
  neighbors: PlacedItem[];
  emptyOrthogonal: number;
}

const ORTHO_DIRS: readonly [number, number][] = [
  [0, -1],
  [0, 1],
  [-1, 0],
  [1, 0],
];

export function getOrthogonalInfo(
  item: PlacedItem,
  allItems: PlacedItem[],
  tier: GridTier,
): OrthogonalInfo {
  const neighbors: PlacedItem[] = [];
  const seenNeighborUids = new Set<string>();
  const emptyCellKeys = new Set<string>();

  const { width, height } = getItemSize(item.defId);
  if (!isRectInsideGrid(item.col, item.row, width, height, tier)) {
    return { neighbors, emptyOrthogonal: 0 };
  }

  const footprint = getItemFootprint(item);
  const selfKeys = new Set(footprint.map((c) => `${c.col},${c.row}`));

  for (const cell of footprint) {
    for (const [dc, dr] of ORTHO_DIRS) {
      const nc = cell.col + dc;
      const nr = cell.row + dr;
      const key = `${nc},${nr}`;
      if (selfKeys.has(key)) continue;
      if (!isInsideGrid(nc, nr, tier)) continue;
      const neighbor = getItemAt(allItems, nc, nr);
      if (neighbor && neighbor.uid !== item.uid) {
        if (!seenNeighborUids.has(neighbor.uid)) {
          seenNeighborUids.add(neighbor.uid);
          neighbors.push(neighbor);
        }
      } else if (!neighbor) {
        emptyCellKeys.add(key);
      }
    }
  }

  return { neighbors, emptyOrthogonal: emptyCellKeys.size };
}

export interface ComputedItemStats {
  basePower: number;
  finalPower: number;
  bonusPoison: number;
  cooldown: number;
  critChance: number;
  critMult: number;
  hasSynergy: boolean;
  runeBonusPct: number;
  mod: ItemRuntimeMod;
}

export function computeItemStats(
  item: PlacedItem,
  allItems: PlacedItem[],
  tier: GridTier,
  meta: MetaState,
  wave = 1,
  modifiers?: ModifierMap,
  heroClassId?: HeroClassId,
): ComputedItemStats {
  const def = ITEMS[item.defId];
  const hero = getHeroClass(heroClassId);
  const basePower = scaleItemValue(item.defId, def.baseValue, item.level);
  const { neighbors, emptyOrthogonal } = getOrthogonalInfo(item, allItems, tier);
  const mod = def.synergy.calcBonus(item, neighbors, emptyOrthogonal);
  const runMods = aggregateModifiers(modifiers);

  // Аура соседних Рун силы
  let runeBonusPct = 0;
  if (item.defId !== 'power_rune' && item.defId !== 'poison_staff') {
    for (const n of neighbors) {
      if (n.defId === 'power_rune') {
        runeBonusPct += scaleItemValue('power_rune', ITEMS.power_rune.baseValue, n.level) / 100;
      }
    }
  }

  const loopMult = getLoopPowerMult(wave);
  let finalPower = basePower;
  if (isWeapon(item.defId)) {
    const mult =
      (1 + (mod.dmgPct ?? 0) + runeBonusPct) *
      getGlobalDmgMult(meta) *
      loopMult *
      (1 + runMods.dmgPct);
    finalPower = Math.max(1, Math.round(basePower * mult));
  } else if (isArmor(item.defId) || isHeal(item.defId)) {
    const heroHealBonus = isHeal(item.defId) ? hero.poisonHealPctBonus : 0;
    const mult =
      (1 + (mod.defPct ?? 0) + runeBonusPct + heroHealBonus) *
      getGlobalDefMult(meta) *
      loopMult *
      (1 + runMods.defPct);
    finalPower = Math.max(1, Math.round(basePower * mult));
  } else if (item.defId === 'poison_staff') {
    const rawPoison = basePower + (mod.extraPoison ?? 0) + runMods.extraPoison;
    finalPower = Math.max(1, Math.round(rawPoison * (1 + hero.poisonHealPctBonus)));
  }

  const weapon = isWeapon(item.defId);
  const heroCdMult = weapon ? hero.weaponCdMult : 1;
  const cdMult = Math.max(0.48, (mod.cdMult ?? 1) * runMods.cdMult * heroCdMult);
  const cooldown = def.cooldown > 0 ? Number((def.cooldown * cdMult).toFixed(2)) : 0;

  const critChance = weapon
    ? Math.min(1, def.critChance + (mod.critBonus ?? 0) + runMods.critChance + hero.critChanceBonus)
    : 0;
  const critMult = weapon
    ? Number((def.critMult + runMods.critMultBonus).toFixed(2))
    : def.critMult;

  const ownSynergyActive =
    (mod.dmgPct ?? 0) > 0 ||
    (mod.defPct ?? 0) > 0 ||
    (mod.cdMult !== undefined && mod.cdMult < 1) ||
    (mod.critBonus ?? 0) > 0 ||
    (mod.extraPoison ?? 0) > 0;

  const runeActive =
    item.defId === 'power_rune'
      ? neighbors.some((n) => n.defId !== 'power_rune' && n.defId !== 'poison_staff')
      : runeBonusPct > 0;

  let bonusPoison = 0;
  if (def.bonusPoison && def.bonusPoison > 0) {
    const rawBonusPoison =
      scaleItemValue(item.defId, def.bonusPoison, item.level) +
      (mod.extraPoison ?? 0) +
      runMods.extraPoison;
    bonusPoison = Math.max(1, Math.round(rawBonusPoison * (1 + hero.poisonHealPctBonus)));
  }

  return {
    basePower,
    finalPower,
    bonusPoison,
    cooldown,
    critChance,
    critMult,
    hasSynergy: ownSynergyActive || runeActive,
    runeBonusPct,
    mod,
  };
}

/**
 * Компиляция предметов сетки в ActiveTrigger[] (слева направо, сверху вниз).
 */
export function compilePlayerTriggers(
  items: PlacedItem[],
  tier: GridTier,
  meta: MetaState,
  wave = 1,
  modifiers?: ModifierMap,
  heroClassId?: HeroClassId,
): ActiveTrigger[] {
  const sorted = [...items].sort((a, b) =>
    a.row !== b.row ? a.row - b.row : a.col - b.col,
  );

  const triggers: ActiveTrigger[] = [];
  for (const item of sorted) {
    const sz = getItemSize(item.defId);
    if (!isRectInsideGrid(item.col, item.row, sz.width, sz.height, tier)) continue;
    const stats = computeItemStats(item, items, tier, meta, wave, modifiers, heroClassId);
    if (stats.cooldown <= 0) continue; // пассивные руны не имеют триггера
    triggers.push({
      sourceUid: item.uid,
      defId: item.defId,
      cooldown: stats.cooldown,
      timer: 0,
      power: stats.finalPower,
      critChance: stats.critChance,
      critMult: stats.critMult,
      bonusPoison: stats.bonusPoison > 0 ? stats.bonusPoison : undefined,
    });
  }

  return triggers;
}
