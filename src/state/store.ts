import {
  BENCH_MAX_SLOTS,
  LOOP_BONUS_GOLD,
  LOOP_BONUS_HP,
  LOOP_BONUS_POWER_PCT,
  META_UPGRADES,
  SHOP_SLOTS_COUNT,
  START_LIVES,
  getCrystalsReward,
  getEnemyStats,
  getRerollCost,
  getStartGold,
  getUpgradeCost,
} from '../config/balance';
import { WAVES_PER_BIOME, WAVES_PER_LOOP, getLoopNumber } from '../config/biomes';
import { HERO_CLASSES, getHeroClass } from '../config/heroes';
import { IAP_PRODUCTS, isKnownIapProductId } from '../config/iap';
import { ITEMS } from '../config/items';
import { MODIFIERS, aggregateModifiers, rollModifierChoices } from '../config/modifiers';
import {
  canCraft,
  canMerge,
  canPlaceAt,
  clampAnchor,
  craftItems,
  createItemUid,
  findBestPlacementNear,
  getItemAt,
  getItemFootprint,
  getItemSize,
  getOverlappingItems,
  isInsideGrid,
  isRectInsideGrid,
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
  HeroClassId,
  IapProductId,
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

  private sanitizeItem(raw: unknown): PlacedItem | null {
    if (!raw || typeof raw !== 'object') return null;
    const obj = raw as Record<string, unknown>;
    const defId = typeof obj.defId === 'string' ? obj.defId : '';
    if (!Object.prototype.hasOwnProperty.call(ITEMS, defId)) return null;
    const lvlNum = Math.floor(Number(obj.level));
    const level = (lvlNum >= 1 && lvlNum <= 5 ? lvlNum : 1) as ItemLevel;
    const uid = typeof obj.uid === 'string' && obj.uid.trim() ? obj.uid : createItemUid();
    const col = Number.isFinite(Number(obj.col)) ? Math.floor(Number(obj.col)) : -1;
    const row = Number.isFinite(Number(obj.row)) ? Math.floor(Number(obj.row)) : -1;
    const investedGold = Math.max(0, Math.floor(Number(obj.investedGold) || ITEMS[defId as keyof typeof ITEMS].shopCost));
    return { uid, defId: defId as PlacedItem['defId'], level, col, row, investedGold };
  }

  private sanitizeGrantedPurchaseIds(raw: unknown): string[] {
    if (!Array.isArray(raw)) return [];
    const out: string[] = [];
    const seen = new Set<string>();
    for (const entry of raw) {
      if (typeof entry !== 'string' || !entry.trim() || seen.has(entry)) continue;
      seen.add(entry);
      out.push(entry);
    }
    return out.slice(-100);
  }

  private uniqueUid(uid: string, seenUids: Set<string>): string {
    let candidate = uid;
    while (!candidate || seenUids.has(candidate)) {
      candidate = createItemUid();
    }
    seenUids.add(candidate);
    return candidate;
  }

  private sanitizeRun(raw: unknown, meta: MetaState, pendingRevive = false): RunState | null {
    if (!raw || typeof raw !== 'object') return null;
    const obj = raw as Record<string, unknown>;
    const rawWave = Number(obj.wave);
    const wave = Number.isFinite(rawWave) ? Math.max(1, Math.floor(rawWave)) : 1;
    const rawLives = Number(obj.lives);
    const lives = Number.isFinite(rawLives) ? Math.floor(rawLives) : START_LIVES;
    const reviveUsed = Boolean(obj.reviveUsed);
    if (lives <= 0 && (!pendingRevive || reviveUsed)) {
      return null;
    }
    const rawGold = Number(obj.gold);
    const gold = Number.isFinite(rawGold) ? Math.max(0, Math.floor(rawGold)) : 0;
    const tierNum = Math.floor(Number(obj.gridTier) || 0);
    const gridTier = (tierNum >= 0 && tierNum <= 3 ? tierNum : 0) as GridTier;
    const rawRerolls = Number(obj.rerollCount);
    const rerollCount = Number.isFinite(rawRerolls) ? Math.max(0, Math.floor(rawRerolls)) : 0;

    const seenUids = new Set<string>();
    const occupied = new Set<string>();
    const items: PlacedItem[] = [];
    if (Array.isArray(obj.items)) {
      for (const entry of obj.items) {
        const it = this.sanitizeItem(entry);
        if (!it) continue;
        const sz = getItemSize(it.defId);
        if (!isRectInsideGrid(it.col, it.row, sz.width, sz.height, gridTier)) continue;
        const cells = getItemFootprint(it);
        if (cells.some((c) => occupied.has(`${c.col},${c.row}`))) continue;
        for (const c of cells) occupied.add(`${c.col},${c.row}`);
        it.uid = this.uniqueUid(it.uid, seenUids);
        items.push(it);
      }
    }

    const bench: PlacedItem[] = [];
    if (Array.isArray(obj.bench)) {
      for (const entry of obj.bench) {
        if (bench.length >= BENCH_MAX_SLOTS) break;
        const it = this.sanitizeItem(entry);
        if (it) {
          it.uid = this.uniqueUid(it.uid, seenUids);
          bench.push({ ...it, col: -1, row: -1 });
        }
      }
    }

    let shopSlots: (PlacedItem | null)[] = [];
    if (Array.isArray(obj.shopSlots)) {
      for (let i = 0; i < SHOP_SLOTS_COUNT; i++) {
        const entry = obj.shopSlots[i];
        if (entry === null || entry === undefined) {
          shopSlots.push(null);
        } else {
          const it = this.sanitizeItem(entry);
          if (it) {
            it.uid = this.uniqueUid(it.uid, seenUids);
            shopSlots.push({ ...it, col: -1, row: -1 });
          } else {
            shopSlots.push(null);
          }
        }
      }
    }
    if (shopSlots.length !== SHOP_SLOTS_COUNT) {
      shopSlots = rollShopSlots(meta, wave);
    }

    const lockedShopSlots = Array.isArray(obj.lockedShopSlots)
      ? Array.from({ length: SHOP_SLOTS_COUNT }, (_, i) => Boolean((obj.lockedShopSlots as unknown[])[i] && shopSlots[i]))
      : undefined;

    const modifiers: Partial<Record<ModifierId, number>> = {};
    if (obj.modifiers && typeof obj.modifiers === 'object') {
      for (const [k, v] of Object.entries(obj.modifiers as Record<string, unknown>)) {
        if (Object.prototype.hasOwnProperty.call(MODIFIERS, k)) {
          const id = k as ModifierId;
          const rawCount = Number(v);
          const count = Number.isFinite(rawCount)
            ? Math.max(0, Math.min(MODIFIERS[id].maxStacks, Math.floor(rawCount)))
            : 0;
          if (count > 0) modifiers[id] = count;
        }
      }
    }

    let pendingModifiers: ModifierId[] | null = null;
    if (Array.isArray(obj.pendingModifiers)) {
      const valid = obj.pendingModifiers.filter(
        (m): m is ModifierId => typeof m === 'string' && Object.prototype.hasOwnProperty.call(MODIFIERS, m),
      );
      if (valid.length > 0) pendingModifiers = valid;
    }

    const rawHero = typeof obj.heroClass === 'string' && Object.prototype.hasOwnProperty.call(HERO_CLASSES, obj.heroClass)
      ? (obj.heroClass as HeroClassId)
      : 'knight';

    const adRerollUsedWave =
      typeof obj.adRerollUsedWave === 'number' && Number.isFinite(obj.adRerollUsedWave) && obj.adRerollUsedWave >= 1
        ? Math.floor(obj.adRerollUsedWave)
        : undefined;
    const adGoldLastWave =
      typeof obj.adGoldLastWave === 'number' && Number.isFinite(obj.adGoldLastWave) && obj.adGoldLastWave >= 1
        ? Math.floor(obj.adGoldLastWave)
        : undefined;

    return {
      wave,
      lives,
      gold,
      heroClass: rawHero,
      gridTier,
      rerollCount,
      items,
      bench,
      shopSlots,
      lockedShopSlots,
      speedMult: obj.speedMult === 2 ? 2 : 1,
      adRerollUsedWave,
      adGoldLastWave,
      reviveUsed,
      modifiers,
      pendingModifiers,
    };
  }

  public hydrate(loaded: SaveData | null): void {
    if (loaded && loaded.version === 1 && loaded.meta) {
      const upgrades = { ...createDefaultMeta().upgrades };
      for (const key of Object.keys(upgrades) as UpgradeId[]) {
        const rawVal = Number(loaded.meta.upgrades?.[key]);
        const val = Number.isFinite(rawVal) ? Math.floor(rawVal) : 0;
        upgrades[key] = Math.max(0, Math.min(META_UPGRADES[key].maxLevel, val));
      }
      const selectedHero =
        typeof loaded.meta.selectedHero === 'string' &&
        Object.prototype.hasOwnProperty.call(HERO_CLASSES, loaded.meta.selectedHero)
          ? (loaded.meta.selectedHero as HeroClassId)
          : 'knight';
      const rawCrystals = Number(loaded.meta.crystals);
      const rawBest = Number(loaded.meta.bestWave);
      const meta: MetaState = {
        crystals: Number.isFinite(rawCrystals) ? Math.max(0, Math.floor(rawCrystals)) : 0,
        bestWave: Number.isFinite(rawBest) ? Math.max(0, Math.floor(rawBest)) : 0,
        upgrades,
        selectedHero,
        preferredSpeed: loaded.meta.preferredSpeed === 2 ||
          (loaded.meta.preferredSpeed == null && loaded.activeRun?.speedMult === 2) ? 2 : 1,
        tutorialDone: Boolean(loaded.meta.tutorialDone),
        noAds: Boolean(loaded.meta.noAds),
        starterPackBought: Boolean(loaded.meta.starterPackBought),
        grantedPurchaseIds: this.sanitizeGrantedPurchaseIds(loaded.meta.grantedPurchaseIds),
      };
      const rawPendingRevive = Boolean(loaded.pendingRevive);
      const activeRun = this.sanitizeRun(loaded.activeRun, meta, rawPendingRevive);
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

  /** Merges a cloud save using updatedAt freshness to prevent duplicating spent crystals. */
  public mergeCloudSave(cloud: SaveData | null): boolean {
    if (!cloud || cloud.version !== 1 || !cloud.meta) return false;
    const local = this.save;
    const localTs =
      typeof local.updatedAt === 'number' && Number.isFinite(local.updatedAt) && local.updatedAt > 0
        ? local.updatedAt
        : 0;
    const cloudTs =
      typeof cloud.updatedAt === 'number' && Number.isFinite(cloud.updatedAt) && cloud.updatedAt > 0
        ? cloud.updatedAt
        : 0;

    const localHasProgress =
      local.meta.bestWave > 0 ||
      local.meta.crystals > 0 ||
      Object.values(local.meta.upgrades).some((v) => v > 0) ||
      Boolean(local.activeRun);

    const preferCloudSnapshot =
      (cloudTs > 0 && localTs > 0 && cloudTs > localTs) ||
      (cloudTs > 0 && localTs === 0) ||
      (cloudTs === 0 && localTs === 0 && !localHasProgress);

    let changed = false;

    const upgrades = { ...local.meta.upgrades };
    let crystals = local.meta.crystals;
    if (preferCloudSnapshot) {
      const cCrystalsRaw = Number(cloud.meta.crystals);
      const cCrystals = Number.isFinite(cCrystalsRaw) ? Math.max(0, Math.floor(cCrystalsRaw)) : 0;
      if (cCrystals !== crystals) {
        crystals = cCrystals;
        changed = true;
      }
      for (const key of Object.keys(upgrades) as UpgradeId[]) {
        const rawVal = Number(cloud.meta.upgrades?.[key]);
        const cVal = Number.isFinite(rawVal)
          ? Math.max(0, Math.min(META_UPGRADES[key].maxLevel, Math.floor(rawVal)))
          : 0;
        if (cVal !== upgrades[key]) {
          upgrades[key] = cVal;
          changed = true;
        }
      }
    }

    const rawCBest = Number(cloud.meta.bestWave);
    const cBest = Number.isFinite(rawCBest) ? Math.max(0, Math.floor(rawCBest)) : 0;
    const bestWave = Math.max(local.meta.bestWave, cBest);
    if (bestWave !== local.meta.bestWave) changed = true;

    const tutorialDone = Boolean(local.meta.tutorialDone || cloud.meta.tutorialDone);
    const noAds = Boolean(local.meta.noAds || cloud.meta.noAds);
    const starterPackBought = Boolean(local.meta.starterPackBought || cloud.meta.starterPackBought);
    if (
      tutorialDone !== Boolean(local.meta.tutorialDone) ||
      noAds !== Boolean(local.meta.noAds) ||
      starterPackBought !== Boolean(local.meta.starterPackBought)
    ) {
      changed = true;
    }

    const cloudHero =
      typeof cloud.meta.selectedHero === 'string' &&
      Object.prototype.hasOwnProperty.call(HERO_CLASSES, cloud.meta.selectedHero)
        ? (cloud.meta.selectedHero as HeroClassId)
        : undefined;
    const selectedHero = local.meta.selectedHero ?? cloudHero;
    if (selectedHero !== local.meta.selectedHero) changed = true;

    const localIds = this.sanitizeGrantedPurchaseIds(local.meta.grantedPurchaseIds);
    const cloudIds = this.sanitizeGrantedPurchaseIds(cloud.meta.grantedPurchaseIds);
    const grantedPurchaseIds = this.sanitizeGrantedPurchaseIds([...localIds, ...cloudIds]);
    if (grantedPurchaseIds.length !== localIds.length) changed = true;

    const preferredSpeed = preferCloudSnapshot && (cloud.meta.preferredSpeed === 1 || cloud.meta.preferredSpeed === 2)
      ? cloud.meta.preferredSpeed : local.meta.preferredSpeed;
    if (preferredSpeed !== local.meta.preferredSpeed) changed = true;

    const mergedMeta: MetaState = {
      crystals,
      bestWave,
      upgrades,
      selectedHero,
      preferredSpeed,
      tutorialDone,
      noAds,
      starterPackBought,
      grantedPurchaseIds,
    };

    const cloudPendingRevive = Boolean(cloud.pendingRevive);
    const cloudRun = this.sanitizeRun(cloud.activeRun, mergedMeta, cloudPendingRevive);
    let activeRun = local.activeRun;
    let nextPendingRevive = this.pendingRevive;
    if (cloudRun && (!local.activeRun || preferCloudSnapshot)) {
      activeRun = cloudRun;
      nextPendingRevive = Boolean(cloudPendingRevive && cloudRun.lives <= 0 && !cloudRun.reviveUsed);
      changed = true;
    }

    if (changed) {
      this.save = {
        version: 1,
        meta: mergedMeta,
        activeRun,
        updatedAt: Math.max(localTs, cloudTs, Date.now()),
      };
      this.pendingRevive = nextPendingRevive;
      if (this.pendingRevive && activeRun) {
        this.save.pendingRevive = true;
        this.screen = 'BATTLE';
      }
      this.persist();
      this.notify();
    }
    return changed;
  }

  public subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private notify(): void {
    for (const fn of this.listeners) fn();
  }

  // A sale can only be reversed before the next saved mutation.
  private sale: {
    run: RunState;
    source: 'grid' | 'bench';
    index: number;
    item: PlacedItem;
    refund: number;
    expires: number;
  } | null = null;

  public get recentSale() {
    const sale = this.sale;
    if (!sale || this.screen !== 'PREP' || this.save.activeRun !== sale.run || Date.now() >= sale.expires) return null;
    return { expires: sale.expires, refund: sale.refund, defId: sale.item.defId };
  }

  public undoSale(): boolean {
    const sale = this.sale;
    if (!sale || !this.recentSale || sale.run.gold < sale.refund) return false;
    const items = sale.source === 'grid' ? sale.run.items : sale.run.bench;
    items.splice(sale.index, 0, sale.item);
    sale.run.gold -= sale.refund;
    this.selectedItemUid = sale.item.uid;
    this.persist();
    this.notify();
    return true;
  }

  public persist(): void {
    this.sale = null;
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

  public selectHeroClass(id: HeroClassId): void {
    if (!Object.prototype.hasOwnProperty.call(HERO_CLASSES, id)) return;
    this.save.meta.selectedHero = id;
    this.persist();
    this.notify();
  }

  public startNewRun(heroOverride?: HeroClassId): void {
    const hero = getHeroClass(heroOverride ?? this.save.meta.selectedHero);
    this.save.meta.selectedHero = hero.id;
    const startItems: PlacedItem[] = hero.startItems.map((si) => ({
      uid: createItemUid(),
      defId: si.defId,
      level: 1,
      col: si.col,
      row: si.row,
      investedGold: ITEMS[si.defId].shopCost,
    }));

    const initialShopSlots = rollShopSlots(this.save.meta, 1);
    if (!this.save.meta.tutorialDone && this.save.meta.bestWave === 0 && startItems.length > 0) {
      const starterId = startItems[0].defId;
      const starterDef = ITEMS[starterId];
      if (starterDef && !initialShopSlots.some((s) => s && s.defId === starterId && s.level === 1)) {
        initialShopSlots[0] = {
          uid: createItemUid(),
          defId: starterId,
          level: 1,
          col: -1,
          row: -1,
          investedGold: starterDef.shopCost,
        };
      }
    }

    const run: RunState = {
      wave: 1,
      lives: START_LIVES,
      gold: getStartGold(this.save.meta, hero.id),
      heroClass: hero.id,
      gridTier: 0,
      rerollCount: 0,
      items: startItems,
      bench: [],
      shopSlots: initialShopSlots,
      speedMult: this.save.meta.preferredSpeed ?? 1,
      modifiers: {},
      pendingModifiers: null,
    };

    this.save.activeRun = run;
    this.lastResult = null;
    this.pendingRevive = false;
    this.loopBanner = null;
    this.selectedItemUid = startItems[0]?.uid ?? null;
    this.tutorialStep = this.save.meta.tutorialDone ? null : 0;
    this.screen = 'PREP';
    this.persist();
    this.notify();
  }

  public nextTutorialStep(): boolean {
    if (this.tutorialStep === null) return false;
    if (this.tutorialStep >= 3) {
      this.skipTutorial();
      return true;
    }
    this.tutorialStep += 1;
    this.notify();
    return false;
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
    this.sale = null;
    this.screen = 'MENU';
    this.selectedItemUid = null;
    this.notify();
  }

  public startBattle(): boolean {
    if (this.tutorialStep !== null) return false;
    const run = this.save.activeRun;
    if (!run) return false;
    if (run.items.length === 0) return false;
    if (run.pendingModifiers && run.pendingModifiers.length > 0) return false;
    this.sale = null;
    this.selectedItemUid = null;
    this.screen = 'BATTLE';
    this.notify();
    return true;
  }

  public toggleSpeed(): void {
    const run = this.save.activeRun;
    if (!run) return;
    run.speedMult = run.speedMult === 1 ? 2 : 1;
    this.save.meta.preferredSpeed = run.speedMult;
    this.persist();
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
      run.shopSlots = rollShopSlots(this.save.meta, run.wave, run.shopSlots, run.lockedShopSlots);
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
    run.shopSlots = rollShopSlots(this.save.meta, run.wave, run.shopSlots, run.lockedShopSlots);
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
    run.shopSlots = rollShopSlots(this.save.meta, run.wave, run.shopSlots, run.lockedShopSlots);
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
    run.shopSlots = rollShopSlots(this.save.meta, run.wave, run.shopSlots, run.lockedShopSlots);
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

  public toggleShopLock(slotIndex: number): boolean {
    const run = this.save.activeRun;
    if (!run || !run.shopSlots[slotIndex]) return false;
    if (!Array.isArray(run.lockedShopSlots)) {
      run.lockedShopSlots = run.shopSlots.map(() => false);
    }
    run.lockedShopSlots[slotIndex] = !run.lockedShopSlots[slotIndex];
    this.persist();
    this.notify();
    return Boolean(run.lockedShopSlots[slotIndex]);
  }

  public sellItem(uid: string): ShopActionResult {
    const run = this.save.activeRun;
    if (!run) return { ok: false };
    const rerollCost = getRerollCost(
      run.rerollCount,
      this.save.meta.upgrades.lucky_shop ?? 0,
      run.modifiers,
    );
    const src = this.detachItem(uid);
    if (!src) return { ok: false };
    const gold = run.gold;
    const res = sellPlacedItem(run, uid, rerollCost);
    if (res.ok) {
      if (this.selectedItemUid === uid) this.selectedItemUid = null;
      this.persist();
      this.sale = { run, source: src.from, index: src.index, item: src.item, refund: run.gold - gold, expires: Date.now() + 5000 };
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

  // Reuse the actual swap, merge and craft rules with detached inventory and no subscribers.
  public previewMove(uid: string, target: { col: number; row: number } | { bench: number }): PlacedItem[] | null {
    const run = this.save.activeRun;
    if (!run) return null;
    const trial = new GameStore();
    const copy = {
      ...run,
      items: run.items.map(item => ({ ...item })),
      bench: run.bench.map(item => ({ ...item })),
    };
    trial.save.activeRun = copy;
    const result = 'bench' in target
      ? trial.dropOnBenchSlot(uid, target.bench)
      : trial.dropOnGridCell(uid, target.col, target.row);
    return result.changed ? copy.items : null;
  }

  public dropOnGridCell(
    uid: string,
    col: number,
    row: number,
  ): { merged?: boolean; crafted?: ItemId; changed?: boolean } {
    const run = this.save.activeRun;
    if (!run || !isInsideGrid(col, row, run.gridTier)) return { changed: false };

    const src = this.detachItem(uid);
    if (!src) return { changed: false };

    const srcSize = getItemSize(src.item.defId);
    const directTarget = getItemAt(run.items, col, row);

    // 1) Прямой мердж или крафт по предмету под курсором
    if (directTarget && directTarget.uid !== uid) {
      if (canMerge(src.item, directTarget)) {
        if (src.from === 'grid') run.items.splice(src.index, 1);
        else run.bench.splice(src.index, 1);
        const tIdx = run.items.findIndex((i) => i.uid === directTarget.uid);
        const merged = mergeItems(src.item, directTarget);
        run.items[tIdx] = merged;
        this.selectedItemUid = merged.uid;
        this.persist();
        this.notify();
        return { merged: true, changed: true };
      }

      const craftResult = canCraft(src.item, directTarget);
      if (craftResult) {
        const resSize = getItemSize(craftResult);
        const ignore = new Set([src.item.uid, directTarget.uid]);
        const spot = findBestPlacementNear(
          run.items,
          directTarget.col,
          directTarget.row,
          resSize.width,
          resSize.height,
          run.gridTier,
          ignore,
        );
        if (spot) {
          if (src.from === 'grid') run.items.splice(src.index, 1);
          else run.bench.splice(src.index, 1);
          const tIdx = run.items.findIndex((i) => i.uid === directTarget.uid);
          const crafted = craftItems(src.item, directTarget, craftResult, spot.col, spot.row);
          run.items[tIdx] = crafted;
          this.selectedItemUid = crafted.uid;
          this.persist();
          this.notify();
          return { crafted: craftResult, changed: true };
        }
        if (run.bench.length < BENCH_MAX_SLOTS || src.from === 'bench') {
          if (src.from === 'grid') run.items.splice(src.index, 1);
          else run.bench.splice(src.index, 1);
          const tIdx = run.items.findIndex((i) => i.uid === directTarget.uid);
          run.items.splice(tIdx, 1);
          const crafted = craftItems(src.item, directTarget, craftResult, -1, -1);
          run.bench.push(crafted);
          this.selectedItemUid = crafted.uid;
          this.persist();
          this.notify();
          return { crafted: craftResult, changed: true };
        }
        return { changed: false };
      }
    }

    // 2) Обычное размещение с клампом в границы сетки
    const anchor = clampAnchor(col, row, srcSize.width, srcSize.height, run.gridTier);
    const ignoreSelf = new Set([uid]);
    const overlaps = getOverlappingItems(
      run.items,
      anchor.col,
      anchor.row,
      srcSize.width,
      srcSize.height,
      ignoreSelf,
    );

    if (overlaps.length === 0) {
      if (src.from === 'grid') {
        if (src.item.col === anchor.col && src.item.row === anchor.row) {
          return { changed: false };
        }
        src.item.col = anchor.col;
        src.item.row = anchor.row;
      } else {
        run.bench.splice(src.index, 1);
        run.items.push({ ...src.item, col: anchor.col, row: anchor.row });
      }
      this.selectedItemUid = src.item.uid;
      this.persist();
      this.notify();
      return { changed: true };
    }

    // 3) Если среди перекрытых есть цель для мерджа/крафта — выполняем даже при перекрытии >1 предмета
    const mergeTarget = overlaps.find((t) => canMerge(src.item, t));
    if (mergeTarget) {
      if (src.from === 'grid') run.items.splice(src.index, 1);
      else run.bench.splice(src.index, 1);
      const tIdx = run.items.findIndex((i) => i.uid === mergeTarget.uid);
      const merged = mergeItems(src.item, mergeTarget);
      run.items[tIdx] = merged;
      this.selectedItemUid = merged.uid;
      this.persist();
      this.notify();
      return { merged: true, changed: true };
    }

    const craftTarget = overlaps.find((t) => canCraft(src.item, t) !== null);
    if (craftTarget) {
      const craftResult = canCraft(src.item, craftTarget)!;
      const resSize = getItemSize(craftResult);
      const ignore = new Set([src.item.uid, craftTarget.uid]);
      const spot = findBestPlacementNear(
        run.items,
        craftTarget.col,
        craftTarget.row,
        resSize.width,
        resSize.height,
        run.gridTier,
        ignore,
      );
      if (spot) {
        if (src.from === 'grid') run.items.splice(src.index, 1);
        else run.bench.splice(src.index, 1);
        const tIdx = run.items.findIndex((i) => i.uid === craftTarget.uid);
        const crafted = craftItems(src.item, craftTarget, craftResult, spot.col, spot.row);
        run.items[tIdx] = crafted;
        this.selectedItemUid = crafted.uid;
        this.persist();
        this.notify();
        return { crafted: craftResult, changed: true };
      }
      if (run.bench.length < BENCH_MAX_SLOTS || src.from === 'bench') {
        if (src.from === 'grid') run.items.splice(src.index, 1);
        else run.bench.splice(src.index, 1);
        const tIdx = run.items.findIndex((i) => i.uid === craftTarget.uid);
        run.items.splice(tIdx, 1);
        const crafted = craftItems(src.item, craftTarget, craftResult, -1, -1);
        run.bench.push(crafted);
        this.selectedItemUid = crafted.uid;
        this.persist();
        this.notify();
        return { crafted: craftResult, changed: true };
      }
    }

    // 4) Если перекрыт ровно 1 предмет — пробуем своп
    if (overlaps.length === 1) {
      const target = overlaps[0];

      // Своп: проверяем, влезают ли оба
      const targetSize = getItemSize(target.defId);
      if (src.from === 'grid') {
        const ignoreBoth = new Set([src.item.uid, target.uid]);
        const oldCol = src.item.col;
        const oldRow = src.item.row;
        const targetDest = clampAnchor(oldCol, oldRow, targetSize.width, targetSize.height, run.gridTier);
        if (
          canPlaceAt(run.items, anchor.col, anchor.row, srcSize.width, srcSize.height, run.gridTier, ignoreBoth) &&
          canPlaceAt(
            [...run.items.filter((i) => !ignoreBoth.has(i.uid)), { ...src.item, col: anchor.col, row: anchor.row }],
            targetDest.col,
            targetDest.row,
            targetSize.width,
            targetSize.height,
            run.gridTier,
          )
        ) {
          src.item.col = anchor.col;
          src.item.row = anchor.row;
          target.col = targetDest.col;
          target.row = targetDest.row;
          this.selectedItemUid = src.item.uid;
          this.persist();
          this.notify();
          return { changed: true };
        }
      } else {
        // src со скамейки <-> target из сетки
        const tIdx = run.items.findIndex((i) => i.uid === target.uid);
        run.bench[src.index] = { ...target, col: -1, row: -1 };
        run.items[tIdx] = { ...src.item, col: anchor.col, row: anchor.row };
        this.selectedItemUid = src.item.uid;
        this.persist();
        this.notify();
        return { changed: true };
      }
    }

    return { changed: false };
  }

  public dropOnBenchSlot(
    uid: string,
    benchIdx: number,
  ): { merged?: boolean; crafted?: ItemId; changed?: boolean } {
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

      const craftResult = canCraft(src.item, target);
      if (craftResult) {
        if (src.from === 'grid') run.items.splice(src.index, 1);
        else run.bench.splice(src.index, 1);
        const tIdx = run.bench.findIndex((i) => i.uid === target.uid);
        const crafted = craftItems(src.item, target, craftResult, -1, -1);
        run.bench[tIdx] = crafted;
        this.selectedItemUid = crafted.uid;
        this.persist();
        this.notify();
        return { crafted: craftResult, changed: true };
      }

      // Swap
      if (src.from === 'bench') {
        const tmp = run.bench[benchIdx];
        run.bench[benchIdx] = src.item;
        run.bench[src.index] = tmp;
      } else {
        const tSize = getItemSize(target.defId);
        const ignoreSrc = new Set([src.item.uid]);
        const spot = findBestPlacementNear(
          run.items,
          src.item.col,
          src.item.row,
          tSize.width,
          tSize.height,
          run.gridTier,
          ignoreSrc,
        );
        if (!spot) return { changed: false };
        run.items[src.index] = { ...target, col: spot.col, row: spot.row };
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

  // === IN-APP PURCHASES ===
  public isNoAds(): boolean {
    return Boolean(this.save.meta.noAds);
  }

  public isIapOwned(id: IapProductId): boolean {
    if (id === 'no_ads') return Boolean(this.save.meta.noAds);
    if (id === 'starter_pack') return Boolean(this.save.meta.starterPackBought);
    return false;
  }

  public hasGrantedPurchase(purchaseId: string): boolean {
    if (!purchaseId) return false;
    return Boolean(this.save.meta.grantedPurchaseIds?.includes(purchaseId));
  }

  public applyIapProduct(id: IapProductId, purchaseId?: string): boolean {
    if (!isKnownIapProductId(id)) return false;
    const def = IAP_PRODUCTS[id];
    const meta = this.save.meta;

    const cleanPurchaseId = typeof purchaseId === 'string' && purchaseId.trim() ? purchaseId.trim() : '';
    if (cleanPurchaseId && this.hasGrantedPurchase(cleanPurchaseId)) {
      return false;
    }

    const recordPurchase = () => {
      if (!cleanPurchaseId) return;
      const list = this.sanitizeGrantedPurchaseIds([...(meta.grantedPurchaseIds ?? []), cleanPurchaseId]);
      meta.grantedPurchaseIds = list;
    };

    if (id === 'no_ads') {
      if (meta.noAds) {
        recordPurchase();
        return false;
      }
      meta.noAds = true;
      recordPurchase();
    } else if (id === 'starter_pack') {
      if (meta.starterPackBought) {
        let changed = false;
        if (!meta.noAds) {
          meta.noAds = true;
          changed = true;
        }
        recordPurchase();
        if (changed) {
          this.persist();
          this.notify();
        }
        return false;
      }
      meta.starterPackBought = true;
      meta.noAds = true;
      meta.crystals += def.shards;
      recordPurchase();
    } else {
      meta.crystals += def.shards;
      recordPurchase();
    }

    this.persist();
    this.notify();
    return true;
  }
}
