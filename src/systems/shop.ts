import {
  BENCH_MAX_SLOTS,
  SHOP_SLOTS_COUNT,
  getExpandCost,
  getLv2ShopChance,
  getRerollCost,
  getSellPrice,
} from '../config/balance';
import { getLoopNumber } from '../config/biomes';
import { ITEMS, SHOP_WEIGHTS } from '../config/items';
import type { GridTier, ItemId, ItemLevel, MetaState, PlacedItem, RunState } from '../types';
import { createItemUid, findFirstEmptyCell } from './grid';

const TOTAL_WEIGHT = SHOP_WEIGHTS.reduce((acc, w) => acc + w.weight, 0);
const MIN_SHOP_COST = Math.min(...Object.values(ITEMS).map((def) => def.shopCost));

function pickWeightedItemId(): ItemId {
  let r = Math.random() * TOTAL_WEIGHT;
  for (const entry of SHOP_WEIGHTS) {
    r -= entry.weight;
    if (r <= 0) return entry.id;
  }
  return SHOP_WEIGHTS[0].id;
}

export function rollShopSlots(meta: MetaState, wave = 1): (PlacedItem | null)[] {
  const metaLv2 = getLv2ShopChance(meta);
  const loop = getLoopNumber(wave);
  const slots: (PlacedItem | null)[] = [];

  for (let i = 0; i < SHOP_SLOTS_COUNT; i++) {
    const defId = pickWeightedItemId();
    const def = ITEMS[defId];
    let level: ItemLevel = 1;

    if (loop === 1) {
      if (Math.random() < metaLv2) level = 2;
    } else if (loop === 2) {
      if (Math.random() < Math.min(0.85, 0.35 + metaLv2)) level = 2;
    } else {
      // Круг III+: минимум Lv.2, плюс растущий шанс Lv.3
      const lv3Chance = Math.min(0.5, 0.15 * (loop - 2) + metaLv2);
      level = Math.random() < lv3Chance ? 3 : 2;
    }

    slots.push({
      uid: createItemUid(),
      defId,
      level,
      col: -1,
      row: -1,
      investedGold: def.shopCost,
    });
  }

  return slots;
}

export interface ShopActionResult {
  ok: boolean;
  message?: string;
  code?: 'empty' | 'no_gold' | 'full' | 'invalid';
}

export function buyShopSlot(run: RunState, slotIndex: number): ShopActionResult {
  const item = run.shopSlots[slotIndex];
  if (!item) return { ok: false, code: 'empty', message: 'Слот пуст' };

  const cost = ITEMS[item.defId].shopCost;
  if (run.gold < cost) {
    return { ok: false, code: 'no_gold', message: 'Недостаточно золота' };
  }

  const freeCell = findFirstEmptyCell(run.items, run.gridTier);
  if (freeCell) {
    run.gold -= cost;
    run.shopSlots[slotIndex] = null;
    run.items.push({
      ...item,
      col: freeCell.col,
      row: freeCell.row,
    });
    return { ok: true };
  }

  if (run.bench.length < BENCH_MAX_SLOTS) {
    run.gold -= cost;
    run.shopSlots[slotIndex] = null;
    run.bench.push({
      ...item,
      col: -1,
      row: -1,
    });
    return { ok: true };
  }

  return { ok: false, code: 'full', message: 'Рюкзак и скамейка заполнены!' };
}

export function rerollShop(run: RunState, meta: MetaState): ShopActionResult {
  const cost = getRerollCost(run.rerollCount, meta.upgrades.lucky_shop ?? 0, run.modifiers);
  if (run.gold < cost) {
    return { ok: false, message: 'Недостаточно золота для обновления' };
  }
  run.gold -= cost;
  run.rerollCount += 1;
  run.shopSlots = rollShopSlots(meta, run.wave);
  return { ok: true };
}

function canRecoverAfterSell(run: RunState, goldAfterSell: number, rerollCost?: number): boolean {
  const hasAffordableSlot = run.shopSlots.some(
    (slot) => slot !== null && ITEMS[slot.defId].shopCost <= goldAfterSell,
  );
  if (hasAffordableSlot) return true;
  const effectiveRerollCost = rerollCost ?? getRerollCost(run.rerollCount, 0, run.modifiers);
  return goldAfterSell >= effectiveRerollCost + MIN_SHOP_COST;
}

export function sellPlacedItem(
  run: RunState,
  uid: string,
  rerollCost?: number,
): ShopActionResult {
  const totalOwned = run.items.length + run.bench.length;
  const gridIdx = run.items.findIndex((i) => i.uid === uid);
  if (gridIdx !== -1) {
    const refund = getSellPrice(run.items[gridIdx].investedGold);
    if (totalOwned === 1 && !canRecoverAfterSell(run, run.gold + refund, rerollCost)) {
      return { ok: false, code: 'invalid', message: 'Нельзя продать последний предмет' };
    }
    run.items.splice(gridIdx, 1);
    run.gold += refund;
    return { ok: true, message: `Продано за +${refund}g` };
  }

  const benchIdx = run.bench.findIndex((i) => i.uid === uid);
  if (benchIdx !== -1) {
    const refund = getSellPrice(run.bench[benchIdx].investedGold);
    if (totalOwned === 1 && !canRecoverAfterSell(run, run.gold + refund, rerollCost)) {
      return { ok: false, code: 'invalid', message: 'Нельзя продать последний предмет' };
    }
    run.bench.splice(benchIdx, 1);
    run.gold += refund;
    return { ok: true, message: `Продано за +${refund}g` };
  }

  return { ok: false, code: 'empty', message: 'Предмет не найден' };
}

export function expandBackpack(run: RunState): ShopActionResult {
  const cost = getExpandCost(run.gridTier);
  if (cost === null) {
    return { ok: false, message: 'Максимальный размер рюкзака' };
  }
  if (run.gold < cost) {
    return { ok: false, message: 'Недостаточно золота' };
  }
  run.gold -= cost;
  run.gridTier = (run.gridTier + 1) as GridTier;
  return { ok: true, message: 'Рюкзак расширен!' };
}
