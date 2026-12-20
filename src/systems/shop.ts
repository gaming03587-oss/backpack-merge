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
import { createItemUid, findFirstEmptySpot } from './grid';

const TOTAL_WEIGHT = SHOP_WEIGHTS.reduce((acc, w) => acc + w.weight, 0);
const MIN_SHOP_COST = Math.min(...SHOP_WEIGHTS.map((w) => ITEMS[w.id].shopCost));

function pickWeightedItemId(): ItemId {
  let r = Math.random() * TOTAL_WEIGHT;
  for (const entry of SHOP_WEIGHTS) {
    r -= entry.weight;
    if (r <= 0) return entry.id;
  }
  return SHOP_WEIGHTS[0].id;
}

export function rollShopSlots(
  meta: MetaState,
  wave = 1,
  prevSlots?: (PlacedItem | null)[],
  locked?: boolean[],
): (PlacedItem | null)[] {
  const metaLv2 = getLv2ShopChance(meta);
  const loop = getLoopNumber(wave);
  const slots: (PlacedItem | null)[] = [];

  for (let i = 0; i < SHOP_SLOTS_COUNT; i++) {
    if (locked?.[i]) {
      if (prevSlots?.[i]) {
        slots.push(prevSlots[i]);
        continue;
      }
      locked[i] = false;
    }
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
  if (!item) return { ok: false, code: 'empty', message: 'Slot is empty' };

  const def = ITEMS[item.defId];
  const cost = def.shopCost;
  if (run.gold < cost) {
    return { ok: false, code: 'no_gold', message: 'Not enough gold' };
  }

  const freeCell = findFirstEmptySpot(run.items, def.width, def.height, run.gridTier);
  if (freeCell) {
    run.gold -= cost;
    run.shopSlots[slotIndex] = null;
    if (run.lockedShopSlots) run.lockedShopSlots[slotIndex] = false;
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
    if (run.lockedShopSlots) run.lockedShopSlots[slotIndex] = false;
    run.bench.push({
      ...item,
      col: -1,
      row: -1,
    });
    return { ok: true };
  }

  return { ok: false, code: 'full', message: 'Backpack and belt are full' };
}

export function rerollShop(run: RunState, meta: MetaState): ShopActionResult {
  const hasUnlockedSlot = run.shopSlots.some(
    (slot, idx) => !slot || !run.lockedShopSlots?.[idx],
  );
  if (!hasUnlockedSlot) {
    return { ok: false, code: 'invalid', message: 'All slots are locked' };
  }
  const cost = getRerollCost(run.rerollCount, meta.upgrades.lucky_shop ?? 0, run.modifiers);
  if (run.gold < cost) {
    return { ok: false, code: 'no_gold', message: 'Not enough gold to reroll' };
  }
  run.gold -= cost;
  run.rerollCount += 1;
  run.shopSlots = rollShopSlots(meta, run.wave, run.shopSlots, run.lockedShopSlots);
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
      return { ok: false, code: 'invalid', message: "Can't sell the last item" };
    }
    run.items.splice(gridIdx, 1);
    run.gold += refund;
    return { ok: true, message: `Sold for +${refund}g` };
  }

  const benchIdx = run.bench.findIndex((i) => i.uid === uid);
  if (benchIdx !== -1) {
    const refund = getSellPrice(run.bench[benchIdx].investedGold);
    if (totalOwned === 1 && !canRecoverAfterSell(run, run.gold + refund, rerollCost)) {
      return { ok: false, code: 'invalid', message: "Can't sell the last item" };
    }
    run.bench.splice(benchIdx, 1);
    run.gold += refund;
    return { ok: true, message: `Sold for +${refund}g` };
  }

  return { ok: false, code: 'empty', message: 'Item not found' };
}

export function expandBackpack(run: RunState): ShopActionResult {
  const cost = getExpandCost(run.gridTier);
  if (cost === null) {
    return { ok: false, code: 'invalid', message: 'Backpack is at max size' };
  }
  if (run.gold < cost) {
    return { ok: false, code: 'no_gold', message: 'Not enough gold' };
  }
  run.gold -= cost;
  run.gridTier = (run.gridTier + 1) as GridTier;
  return { ok: true, message: 'Backpack expanded' };
}
