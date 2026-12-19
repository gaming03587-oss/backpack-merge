import {
  BENCH_MAX_SLOTS,
  LOOP_BONUS_GOLD,
  LOOP_BONUS_HP,
  LOOP_BONUS_POWER_PCT,
  META_UPGRADES,
  META_UPGRADE_ORDER,
  SHOP_SLOTS_COUNT,
  START_LIVES,
  getCrystalsReward,
  getEnemyStats,
  getRerollCost,
  getStartGold,
  getUpgradeCost,
} from '../config/balance';
import { WAVES_PER_BIOME, WAVES_PER_LOOP, getLoopNumber } from '../config/biomes';
import { ITEMS } from '../config/items';
import { MODIFIERS, aggregateModifiers, rollModifierChoices } from '../config/modifiers';
import {
  canMerge,
  createItemUid,
  getItemAt,
  isInsideGrid,
  mergeItems,
} from '../systems/grid';
import {
  buyShopSlot,
  expandBackpack,
  rerollShop,
  rollShopSlots,
  sellPlacedItem,
  type ShopActionResult,
} from '../systems/shop';
import type {
  BattleOutcome,
  GridTier,
  ItemId,
  ItemLevel,
  MetaState,
  ModifierId,
  PlacedItem,
  RunResultSummary,
  RunState,
  SaveData,
  ScreenState,
  UpgradeId,
} from '../types';

type Listener = () => void;

export function createDefaultMeta(): MetaState {
  return {
    crystals: 0,
    bestWave: 0,
    upgrades: {
      max_hp: 0,
      start_gold: 0,
      dmg_mult: 0,
      def_mult: 0,
      lucky_shop: 0,
    },
  };
}

export function createDefaultSave(): SaveData {
  return {
    version: 1,
    meta: createDefaultMeta(),
    activeRun: null,
  };
}

export interface LoopBannerInfo {
  newLoop: number;
  bonusGold: number;
  addedPowerPct: number;
  totalPowerPct: number;
  addedHp: number;
  totalBonusHp: number;
}

function isPlainObject(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

function sanitizeNonNegInt(val: unknown, fallback = 0): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.max(0, Math.floor(val));
}

function sanitizePlacedItem(
  raw: unknown,
  allowGridCoords: boolean,
  tier: GridTier,
): PlacedItem | null {
  if (!isPlainObject(raw)) return null;
  if (typeof raw.uid !== 'string' || raw.uid.length === 0) return null;
  if (typeof raw.defId !== 'string' || !Object.prototype.hasOwnProperty.call(ITEMS, raw.defId)) {
    return null;
  }
  const defId = raw.defId as ItemId;
  if (
    typeof raw.level !== 'number' ||
    !Number.isInteger(raw.level) ||
    raw.level < 1 ||
    raw.level > 5
  ) {
    return null;
  }
  const investedGold =
    typeof raw.investedGold === 'number' && Number.isFinite(raw.investedGold) && raw.investedGold >= 0
      ? Math.floor(raw.investedGold)
      : ITEMS[defId].shopCost;

  let col = -1;
  let row = -1;
  if (allowGridCoords) {
    if (
      typeof raw.col !== 'number' ||
      typeof raw.row !== 'number' ||
      !Number.isInteger(raw.col) ||
      !Number.isInteger(raw.row) ||
      !isInsideGrid(raw.col, raw.row, tier)
    ) {
      return null;
    }
    col = raw.col;
    row = raw.row;
  }

  return {
    uid: raw.uid,
    defId,
    level: raw.level as ItemLevel,
    col,
    row,
    investedGold,
  };
}

function sanitizeRunState(raw: unknown, pendingRevive: boolean): RunState | null {
  if (!isPlainObject(raw)) return null;

  if (
    typeof raw.gridTier !== 'number' ||
    !Number.isInteger(raw.gridTier) ||
    raw.gridTier < 0 ||
    raw.gridTier > 3
  ) {
    return null;
  }
  const gridTier = raw.gridTier as GridTier;

  if (typeof raw.wave !== 'number' || !Number.isFinite(raw.wave) || raw.wave < 1) {
    return null;
  }
  const wave = Math.floor(raw.wave);

  if (typeof raw.lives !== 'number' || !Number.isFinite(raw.lives)) {
    return null;
  }
  const lives = Math.floor(raw.lives);
  const reviveUsed = Boolean(raw.reviveUsed);
  if (lives <= 0 && (!pendingRevive || reviveUsed)) {
    return null;
  }

  if (typeof raw.gold !== 'number' || !Number.isFinite(raw.gold) || raw.gold < 0) {
    return null;
  }
  const gold = Math.floor(raw.gold);

  if (!Array.isArray(raw.items) || !Array.isArray(raw.bench) || !Array.isArray(raw.shopSlots)) {
    return null;
  }
  if (raw.bench.length > BENCH_MAX_SLOTS || raw.shopSlots.length !== SHOP_SLOTS_COUNT) {
    return null;
  }

  const seenUids = new Set<string>();
  const seenCoords = new Set<string>();

  const items: PlacedItem[] = [];
  for (const entry of raw.items) {
    const item = sanitizePlacedItem(entry, true, gridTier);
    if (!item || seenUids.has(item.uid)) return null;
    const coordKey = `${item.col},${item.row}`;
    if (seenCoords.has(coordKey)) return null;
    seenUids.add(item.uid);
    seenCoords.add(coordKey);
    items.push(item);
  }

  const bench: PlacedItem[] = [];
  for (const entry of raw.bench) {
    const item = sanitizePlacedItem(entry, false, gridTier);
    if (!item || seenUids.has(item.uid)) return null;
    seenUids.add(item.uid);
    bench.push(item);
  }

  const shopSlots: (PlacedItem | null)[] = [];
  for (const entry of raw.shopSlots) {
    if (entry === null) {
      shopSlots.push(null);
      continue;
    }
    const item = sanitizePlacedItem(entry, false, gridTier);
    if (!item || seenUids.has(item.uid)) return null;
    seenUids.add(item.uid);
    shopSlots.push(item);
  }

  const modifiers: Partial<Record<ModifierId, number>> = {};
  if (isPlainObject(raw.modifiers)) {
    for (const key of Object.keys(raw.modifiers)) {
      if (!Object.prototype.hasOwnProperty.call(MODIFIERS, key)) continue;
      const id = key as ModifierId;
      const count = Math.min(MODIFIERS[id].maxStacks, sanitizeNonNegInt(raw.modifiers[key], 0));
      if (count > 0) modifiers[id] = count;
    }
  }

  let pendingModifiers: ModifierId[] | null = null;
  if (Array.isArray(raw.pendingModifiers)) {
    const validPending: ModifierId[] = [];
    for (const entry of raw.pendingModifiers) {
      if (
        typeof entry === 'string' &&
        Object.prototype.hasOwnProperty.call(MODIFIERS, entry) &&
        !validPending.includes(entry as ModifierId)
      ) {
        validPending.push(entry as ModifierId);
      }
    }
    if (validPending.length > 0) {
      pendingModifiers = validPending.slice(0, 3);
    }
  }

  const run: RunState = {
    wave,
    lives,
    gold,
    gridTier,
    rerollCount: sanitizeNonNegInt(raw.rerollCount, 0),
    items,
    bench,
    shopSlots,
    speedMult: raw.speedMult === 2 ? 2 : 1,
    reviveUsed,
    modifiers,
    pendingModifiers,
  };

  if (typeof raw.adRerollUsedWave === 'number' && Number.isFinite(raw.adRerollUsedWave) && raw.adRerollUsedWave >= 1) {
    run.adRerollUsedWave = Math.floor(raw.adRerollUsedWave);
  }
  if (typeof raw.adGoldLastWave === 'number' && Number.isFinite(raw.adGoldLastWave) && raw.adGoldLastWave >= 1) {
    run.adGoldLastWave = Math.floor(raw.adGoldLastWave);
  }

  return run;
}

export class GameStore {
  public save: SaveData = createDefaultSave();
  public screen: ScreenState = 'MENU';
  public lastResult: RunResultSummary | null = null;
  public selectedItemUid: string | null = null;
  public pendingRevive = false;
  public tutorialStep: number | null = null;
  public loopBanner: LoopBannerInfo | null = null;

  private listeners = new Set<Listener>();
  private persistCb: ((data: SaveData) => void) | null = null;

  public setPersistCallback(cb: (data: SaveData) => void): void {
    this.persistCb = cb;
  }

  public hydrate(loaded: SaveData | null): void {
    if (isPlainObject(loaded) && loaded.version === 1 && isPlainObject(loaded.meta)) {
      const meta = createDefaultMeta();
      meta.crystals = sanitizeNonNegInt(loaded.meta.crystals, 0);
      meta.bestWave = sanitizeNonNegInt(loaded.meta.bestWave, 0);
      if (isPlainObject(loaded.meta.upgrades)) {
        for (const id of META_UPGRADE_ORDER) {
          const lvl = sanitizeNonNegInt(loaded.meta.upgrades[id], 0);
          meta.upgrades[id] = Math.min(META_UPGRADES[id].maxLevel, lvl);
        }
      }
      meta.tutorialDone = Boolean(loaded.meta.tutorialDone);

      // Preserve unknown v14 meta fields (e.g. selectedHero, noAds, starterPackBought)
      // so writing back to GamePush cloud 'save' does not wipe them.
      const knownMetaKeys = new Set(['crystals', 'bestWave', 'upgrades', 'tutorialDone']);
      const unsafeKeys = new Set(['__proto__', 'constructor', 'prototype']);
      const metaRecord = meta as unknown as Record<string, unknown>;
      const rawMetaRecord = loaded.meta as unknown as Record<string, unknown>;
      for (const key of Object.keys(rawMetaRecord)) {
        if (knownMetaKeys.has(key) || unsafeKeys.has(key)) continue;
        metaRecord[key] = rawMetaRecord[key];
      }

      const rawPendingRevive = Boolean(loaded.pendingRevive);
      const activeRun = sanitizeRunState(loaded.activeRun, rawPendingRevive);
      const restoreRevive = Boolean(
        activeRun && rawPendingRevive && activeRun.lives <= 0 && !activeRun.reviveUsed,
      );

      this.save = {
        version: 1,
        meta,
        activeRun,
      };
      if (typeof loaded.updatedAt === 'number' && Number.isFinite(loaded.updatedAt) && loaded.updatedAt > 0) {
        this.save.updatedAt = loaded.updatedAt;
      }
      if (restoreRevive) {
        this.save.pendingRevive = true;
        this.pendingRevive = true;
        this.screen = 'BATTLE';
      } else {
        this.pendingRevive = false;
      }
    }
    this.notify();
  }

  public subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private notify(): void {
    for (const fn of this.listeners) fn();
  }

  public persist(): void {
    this.save.updatedAt = Date.now();
    if (this.pendingRevive && this.save.activeRun) {
      this.save.pendingRevive = true;
    } else {
      delete this.save.pendingRevive;
    }
    if (this.persistCb) {
      this.persistCb(this.save);
    }
  }

  public selectItem(uid: string | null): void {
    this.selectedItemUid = uid;
    this.notify();
  }

  public startNewRun(): void {
    const startSword: PlacedItem = {
      uid: createItemUid(),
      defId: 'sword',
      level: 1,
      col: 1,
      row: 1,
      investedGold: ITEMS.sword.shopCost,
    };

    const run: RunState = {
      wave: 1,
      lives: START_LIVES,
      gold: getStartGold(this.save.meta),
      gridTier: 0,
      rerollCount: 0,
      items: [startSword],
      bench: [],
      shopSlots: rollShopSlots(this.save.meta, 1),
      speedMult: 1,
      modifiers: {},
      pendingModifiers: null,
    };

    this.save.activeRun = run;
    this.lastResult = null;
    this.pendingRevive = false;
    this.loopBanner = null;
    this.selectedItemUid = startSword.uid;
    this.tutorialStep = this.save.meta.tutorialDone ? null : 0;
    this.screen = 'PREP';
    this.persist();
    this.notify();
  }

  public nextTutorialStep(): void {
    if (this.tutorialStep === null) return;
    if (this.tutorialStep >= 4) {
      this.skipTutorial();
      return;
    }
    this.tutorialStep += 1;
    this.notify();
  }

  public skipTutorial(): void {
    this.tutorialStep = null;
    this.save.meta.tutorialDone = true;
    this.persist();
    this.notify();
  }

  public continueRun(): void {
    if (!this.save.activeRun) {
      this.startNewRun();
      return;
    }
    this.lastResult = null;
    this.screen = 'PREP';
    this.notify();
  }

  public goToMenu(): void {
    this.screen = 'MENU';
    this.selectedItemUid = null;
    this.notify();
  }

  public startBattle(): boolean {
    const run = this.save.activeRun;
    if (!run) return false;
    if (run.items.length === 0) return false;
    if (run.pendingModifiers && run.pendingModifiers.length > 0) return false;
    this.selectedItemUid = null;
    this.screen = 'BATTLE';
    this.notify();
    return true;
  }

  public toggleSpeed(): void {
    const run = this.save.activeRun;
    if (!run) return;
    run.speedMult = run.speedMult === 1 ? 2 : 1;
    this.notify();
  }

  public dismissLoopBanner(): void {
    this.loopBanner = null;
    this.notify();
  }

  public pickModifier(id: ModifierId): boolean {
    const run = this.save.activeRun;
    if (!run || !run.pendingModifiers || !run.pendingModifiers.includes(id)) {
      return false;
    }
    if (!run.modifiers) {
      run.modifiers = {};
    }
    run.modifiers[id] = (run.modifiers[id] ?? 0) + 1;
    run.pendingModifiers = null;
    this.persist();
    this.notify();
    return true;
  }

  public finishBattle(outcome: Exclude<BattleOutcome, 'ongoing'>): {
    type: 'victory_wave' | 'loop_complete' | 'lose_life' | 'offer_revive' | 'defeat_run';
    goldReward?: number;
    livesLeft?: number;
    waveCompleted?: number;
    newLoop?: number;
  } {
    const run = this.save.activeRun;
    if (!run) return { type: 'defeat_run' };

    if (outcome === 'victory') {
      const stats = getEnemyStats(run.wave);
      const completed = run.wave;
      const finishedBiome = completed % WAVES_PER_BIOME === 0;
      const finishedLoop = completed % WAVES_PER_LOOP === 0;
      const modGoldBonus = aggregateModifiers(run.modifiers).winGoldBonus;
      const totalGold = stats.goldReward + modGoldBonus + (finishedLoop ? LOOP_BONUS_GOLD : 0);
      run.gold += totalGold;

      if (completed > this.save.meta.bestWave) {
        this.save.meta.bestWave = completed;
      }

      if (finishedLoop) {
        run.lives = Math.max(run.lives, START_LIVES);
      }

      if (finishedBiome) {
        run.pendingModifiers = rollModifierChoices(run.modifiers, 3);
      }

      run.wave += 1;
      run.rerollCount = 0;
      run.shopSlots = rollShopSlots(this.save.meta, run.wave);
      this.screen = 'PREP';

      if (finishedLoop) {
        const newLoop = getLoopNumber(run.wave);
        const completedLoops = newLoop - 1;
        this.loopBanner = {
          newLoop,
          bonusGold: LOOP_BONUS_GOLD,
          addedPowerPct: Math.round(LOOP_BONUS_POWER_PCT * 100),
          totalPowerPct: Math.round(completedLoops * LOOP_BONUS_POWER_PCT * 100),
          addedHp: LOOP_BONUS_HP,
          totalBonusHp: completedLoops * LOOP_BONUS_HP,
        };
      }

      this.persist();
      this.notify();

      if (finishedLoop) {
        return {
          type: 'loop_complete',
          goldReward: totalGold,
          waveCompleted: completed,
          newLoop: getLoopNumber(run.wave),
        };
      }
      return { type: 'victory_wave', goldReward: totalGold, waveCompleted: completed };
    }

    // Поражение
    run.lives -= 1;
    if (run.lives <= 0) {
      if (!run.reviveUsed) {
        this.pendingRevive = true;
        this.persist();
        this.notify();
        return { type: 'offer_revive' };
      }
      this.finalizeDefeat(run);
      return { type: 'defeat_run' };
    }

    // Остались жизни — возвращаем в PREP на ту же волну с новым магазином
    run.rerollCount = 0;
    run.shopSlots = rollShopSlots(this.save.meta, run.wave);
    this.screen = 'PREP';
    this.persist();
    this.notify();
    return { type: 'lose_life', livesLeft: run.lives };
  }

  private finalizeDefeat(run: RunState): void {
    const cleared = Math.max(0, run.wave - 1);
    const isNewBest = cleared > this.save.meta.bestWave;
    if (isNewBest) {
      this.save.meta.bestWave = cleared;
    }
    const crystals = getCrystalsReward(cleared);
    this.save.meta.crystals += crystals;
    this.lastResult = {
      completedLoops: Math.floor(cleared / WAVES_PER_LOOP),
      reachedLoop: getLoopNumber(run.wave),
      reachedWave: run.wave,
      clearedWaves: cleared,
      baseCrystals: crystals,
      doubledCrystals: false,
      isNewBest,
    };
    this.save.activeRun = null;
    this.pendingRevive = false;
    this.screen = 'RESULT';
    this.persist();
    this.notify();
  }

  public reviveFromDefeat(): boolean {
    const run = this.save.activeRun;
    if (!run || !this.pendingRevive || run.reviveUsed) return false;
    run.reviveUsed = true;
    run.lives = 1;
    run.rerollCount = 0;
    run.shopSlots = rollShopSlots(this.save.meta, run.wave);
    this.pendingRevive = false;
    this.screen = 'PREP';
    this.persist();
    this.notify();
    return true;
  }

  public declineRevive(): void {
    const run = this.save.activeRun;
    if (!run) {
      this.pendingRevive = false;
      this.screen = 'MENU';
      this.notify();
      return;
    }
    this.finalizeDefeat(run);
  }

  public canUseAdReroll(): boolean {
    const run = this.save.activeRun;
    if (!run) return false;
    return run.adRerollUsedWave !== run.wave;
  }

  public applyAdReroll(): boolean {
    const run = this.save.activeRun;
    if (!run || !this.canUseAdReroll()) return false;
    run.adRerollUsedWave = run.wave;
    run.shopSlots = rollShopSlots(this.save.meta, run.wave);
    this.persist();
    this.notify();
    return true;
  }

  public canUseAdGold(): boolean {
    const run = this.save.activeRun;
    if (!run) return false;
    if (run.wave < 2) return false;
    if (run.adGoldLastWave === undefined) return true;
    return run.wave - run.adGoldLastWave >= 3;
  }

  public applyAdGold(): boolean {
    const run = this.save.activeRun;
    if (!run || !this.canUseAdGold()) return false;
    run.adGoldLastWave = run.wave;
    run.gold += 8;
    this.persist();
    this.notify();
    return true;
  }

  public doubleResultCrystals(): boolean {
    if (!this.lastResult || this.lastResult.doubledCrystals) return false;
    if (this.lastResult.baseCrystals <= 0) return false;
    this.save.meta.crystals += this.lastResult.baseCrystals;
    this.lastResult.doubledCrystals = true;
    this.persist();
    this.notify();
    return true;
  }

  // === SHOP ACTIONS ===
  public buyFromShop(slotIndex: number): ShopActionResult {
    const run = this.save.activeRun;
    if (!run) return { ok: false };
    const res = buyShopSlot(run, slotIndex);
    if (res.ok) {
      this.persist();
      this.notify();
    }
    return res;
  }

  public reroll(): ShopActionResult {
    const run = this.save.activeRun;
    if (!run) return { ok: false };
    const res = rerollShop(run, this.save.meta);
    if (res.ok) {
      this.persist();
      this.notify();
    }
    return res;
  }

  public sellItem(uid: string): ShopActionResult {
    const run = this.save.activeRun;
    if (!run) return { ok: false };
    const rerollCost = getRerollCost(
      run.rerollCount,
      this.save.meta.upgrades.lucky_shop ?? 0,
      run.modifiers,
    );
    const res = sellPlacedItem(run, uid, rerollCost);
    if (res.ok) {
      if (this.selectedItemUid === uid) this.selectedItemUid = null;
      this.persist();
      this.notify();
    }
    return res;
  }

  public expandGrid(): ShopActionResult {
    const run = this.save.activeRun;
    if (!run) return { ok: false };
    const res = expandBackpack(run);
    if (res.ok) {
      this.persist();
      this.notify();
    }
    return res;
  }

  // === DRAG & DROP / MERGE ===
  private detachItem(uid: string): { item: PlacedItem; from: 'grid' | 'bench'; index: number } | null {
    const run = this.save.activeRun;
    if (!run) return null;
    const gIdx = run.items.findIndex((i) => i.uid === uid);
    if (gIdx !== -1) {
      return { item: run.items[gIdx], from: 'grid', index: gIdx };
    }
    const bIdx = run.bench.findIndex((i) => i.uid === uid);
    if (bIdx !== -1) {
      return { item: run.bench[bIdx], from: 'bench', index: bIdx };
    }
    return null;
  }

  public dropOnGridCell(
    uid: string,
    col: number,
    row: number,
  ): { merged?: boolean; changed?: boolean } {
    const run = this.save.activeRun;
    if (!run || !isInsideGrid(col, row, run.gridTier)) return { changed: false };

    const src = this.detachItem(uid);
    if (!src) return { changed: false };

    const target = getItemAt(run.items, col, row);
    if (target && target.uid === uid) return { changed: false };

    if (target) {
      if (canMerge(src.item, target)) {
        // Удаляем источник
        if (src.from === 'grid') run.items.splice(src.index, 1);
        else run.bench.splice(src.index, 1);
        // Заменяем цель новым предметом Lv+1
        const tIdx = run.items.findIndex((i) => i.uid === target.uid);
        const merged = mergeItems(src.item, target);
        run.items[tIdx] = merged;
        this.selectedItemUid = merged.uid;
        this.persist();
        this.notify();
        return { merged: true, changed: true };
      }

      // Swap: меняем местами
      if (src.from === 'grid') {
        const oldCol = src.item.col;
        const oldRow = src.item.row;
        src.item.col = target.col;
        src.item.row = target.row;
        target.col = oldCol;
        target.row = oldRow;
      } else {
        // src со скамейки <-> target из сетки
        const tIdx = run.items.findIndex((i) => i.uid === target.uid);
        run.bench[src.index] = { ...target, col: -1, row: -1 };
        run.items[tIdx] = { ...src.item, col, row };
      }
      this.selectedItemUid = src.item.uid;
      this.persist();
      this.notify();
      return { changed: true };
    }

    // Пустая клетка сетки
    if (src.from === 'grid') {
      src.item.col = col;
      src.item.row = row;
    } else {
      run.bench.splice(src.index, 1);
      run.items.push({ ...src.item, col, row });
    }
    this.selectedItemUid = src.item.uid;
    this.persist();
    this.notify();
    return { changed: true };
  }

  public dropOnBenchSlot(
    uid: string,
    benchIdx: number,
  ): { merged?: boolean; changed?: boolean } {
    const run = this.save.activeRun;
    if (!run || benchIdx < 0 || benchIdx >= BENCH_MAX_SLOTS) return { changed: false };

    const src = this.detachItem(uid);
    if (!src) return { changed: false };

    const target = run.bench[benchIdx];
    if (target && target.uid === uid) return { changed: false };

    if (target) {
      if (canMerge(src.item, target)) {
        if (src.from === 'grid') run.items.splice(src.index, 1);
        else run.bench.splice(src.index, 1);
        const tIdx = run.bench.findIndex((i) => i.uid === target.uid);
        const merged = mergeItems(src.item, target);
        merged.col = -1;
        merged.row = -1;
        run.bench[tIdx] = merged;
        this.selectedItemUid = merged.uid;
        this.persist();
        this.notify();
        return { merged: true, changed: true };
      }

      // Swap
      if (src.from === 'bench') {
        const tmp = run.bench[benchIdx];
        run.bench[benchIdx] = src.item;
        run.bench[src.index] = tmp;
      } else {
        const oldCol = src.item.col;
        const oldRow = src.item.row;
        run.items[src.index] = { ...target, col: oldCol, row: oldRow };
        run.bench[benchIdx] = { ...src.item, col: -1, row: -1 };
      }
      this.selectedItemUid = src.item.uid;
      this.persist();
      this.notify();
      return { changed: true };
    }

    // Пустой слот скамейки
    if (src.from === 'bench') {
      return { changed: false };
    }
    if (run.bench.length >= BENCH_MAX_SLOTS) return { changed: false };
    run.items.splice(src.index, 1);
    run.bench.push({ ...src.item, col: -1, row: -1 });
    this.selectedItemUid = src.item.uid;
    this.persist();
    this.notify();
    return { changed: true };
  }

  // === META UPGRADES ===
  public buyMetaUpgrade(id: UpgradeId): boolean {
    const def = META_UPGRADES[id];
    const current = this.save.meta.upgrades[id] ?? 0;
    if (current >= def.maxLevel) return false;
    const cost = getUpgradeCost(id, current);
    if (this.save.meta.crystals < cost) return false;
    this.save.meta.crystals -= cost;
    this.save.meta.upgrades[id] = current + 1;
    this.persist();
    this.notify();
    return true;
  }
}
