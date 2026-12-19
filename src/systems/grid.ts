import {
  getGlobalDefMult,
  getGlobalDmgMult,
  getGridDims,
  getLoopPowerMult,
  scaleItemValue,
} from '../config/balance';
import { ITEMS, isWeapon } from '../config/items';
import { aggregateModifiers, type ModifierMap } from '../config/modifiers';
import type {
  ActiveTrigger,
  GridTier,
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

export function isInsideGrid(col: number, row: number, tier: GridTier): boolean {
  if (!Number.isInteger(col) || !Number.isInteger(row)) return false;
  const { cols, rows } = getGridDims(tier);
  return col >= 0 && col < cols && row >= 0 && row < rows;
}

export function getItemAt(
  items: PlacedItem[],
  col: number,
  row: number,
): PlacedItem | undefined {
  return items.find((i) => i.col === col && i.row === row);
}

export function findFirstEmptyCell(
  items: PlacedItem[],
  tier: GridTier,
): { col: number; row: number } | null {
  const { cols, rows } = getGridDims(tier);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (!getItemAt(items, c, r)) {
        return { col: c, row: r };
      }
    }
  }
  return null;
}

export function canMerge(source: PlacedItem, target: PlacedItem): boolean {
  return (
    source.uid !== target.uid &&
    source.defId === target.defId &&
    source.level === target.level &&
    source.level < 5
  );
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
  let emptyOrthogonal = 0;

  if (!isInsideGrid(item.col, item.row, tier)) {
    return { neighbors, emptyOrthogonal };
  }

  for (const [dc, dr] of ORTHO_DIRS) {
    const nc = item.col + dc;
    const nr = item.row + dr;
    if (!isInsideGrid(nc, nr, tier)) continue;
    const neighbor = getItemAt(allItems, nc, nr);
    if (neighbor) {
      neighbors.push(neighbor);
    } else {
      emptyOrthogonal += 1;
    }
  }

  return { neighbors, emptyOrthogonal };
}

export interface ComputedItemStats {
  basePower: number;
  finalPower: number;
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
): ComputedItemStats {
  const def = ITEMS[item.defId];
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
  } else if (item.defId === 'shield' || item.defId === 'potion') {
    const mult =
      (1 + (mod.defPct ?? 0) + runeBonusPct) *
      getGlobalDefMult(meta) *
      loopMult *
      (1 + runMods.defPct);
    finalPower = Math.max(1, Math.round(basePower * mult));
  } else if (item.defId === 'poison_staff') {
    finalPower = basePower + (mod.extraPoison ?? 0) + runMods.extraPoison;
  }

  const cdMult = Math.max(0.5, (mod.cdMult ?? 1) * runMods.cdMult);
  const cooldown = def.cooldown > 0 ? Number((def.cooldown * cdMult).toFixed(2)) : 0;
  const weapon = isWeapon(item.defId);
  const critChance = weapon
    ? Math.min(1, def.critChance + (mod.critBonus ?? 0) + runMods.critChance)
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

  return {
    basePower,
    finalPower,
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
): ActiveTrigger[] {
  const sorted = [...items].sort((a, b) =>
    a.row !== b.row ? a.row - b.row : a.col - b.col,
  );

  const triggers: ActiveTrigger[] = [];
  for (const item of sorted) {
    if (!isInsideGrid(item.col, item.row, tier)) continue;
    const stats = computeItemStats(item, items, tier, meta, wave, modifiers);
    if (stats.cooldown <= 0) continue; // пассивные руны не имеют триггера
    triggers.push({
      sourceUid: item.uid,
      defId: item.defId,
      cooldown: stats.cooldown,
      timer: 0,
      power: stats.finalPower,
      critChance: stats.critChance,
      critMult: stats.critMult,
    });
  }

  return triggers;
}
