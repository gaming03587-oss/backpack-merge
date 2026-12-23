export type ScreenState = 'MENU' | 'PREP' | 'BATTLE' | 'RESULT';

export type HeroClassId = 'knight' | 'rogue' | 'alchemist';

export type ItemId =
  | 'sword'
  | 'dagger'
  | 'axe'
  | 'shield'
  | 'potion'
  | 'poison_staff'
  | 'bow'
  | 'power_rune'
  | 'helm'
  | 'vamp_fang'
  | 'fire_orb'
  | 'greatsword'
  | 'flame_blade'
  | 'venom_fang'
  | 'aegis'
  | 'blood_elixir';

export type ItemCategory = 'weapon' | 'armor' | 'consumable' | 'magic' | 'rune';

export type UpgradeId =
  | 'max_hp'
  | 'start_gold'
  | 'dmg_mult'
  | 'def_mult'
  | 'lucky_shop';

export type IapProductId =
  | 'no_ads'
  | 'starter_pack'
  | 'shards_small'
  | 'shards_large';

export type ModifierId =
  | 'blood_edge'
  | 'iron_bulwark'
  | 'swift_hands'
  | 'keen_eye'
  | 'venom_vial'
  | 'titan_heart'
  | 'bastion_start'
  | 'vampiric_strikes'
  | 'thorns_mail'
  | 'merchant_favor';

export type ItemLevel = 1 | 2 | 3 | 4 | 5;
export type GridTier = 0 | 1 | 2 | 3;

export interface ItemRuntimeMod {
  dmgPct?: number;       // +% к урону (напр. 0.2 = +20%)
  defPct?: number;       // +% к броне/хилу
  cdMult?: number;       // множитель КД (мин. 0.5)
  critBonus?: number;    // +шанс крита (0..1)
  extraPoison?: number;  // +стаки яда
}

export interface SynergyRule {
  id: string;
  description: string;
  calcBonus: (
    self: PlacedItem,
    neighbors: PlacedItem[],
    emptyOrthogonal: number,
  ) => ItemRuntimeMod;
}

export interface ItemDef {
  id: ItemId;
  name: string;
  category: ItemCategory;
  width: 1 | 2;          // ширина в клетках сетки
  height: 1 | 2;         // высота в клетках сетки
  shopCost: number;      // цена Lv.1
  cooldown: number;      // сек (0 для пассивных рун)
  baseValue: number;     // базовый урон / броня / хил / стаки яда / % ауры
  critChance: number;    // 0..1
  critMult: number;      // напр. 1.5 или 2.0
  crafted?: boolean;     // создаётся только крафтом (не выпадает в лавке)
  lifestealPct?: number; // доля урона, возвращаемая в HP (0..1)
  armorPiercePct?: number; // доля урона, игнорирующая броню (0..1)
  bonusPoison?: number;  // доп. стаки яда при срабатывании оружия
  thornsPct?: number;    // отражение урона при получении удара (если есть предмет)
  drainRatio?: number;   // для зелий-вампиров: доля силы, наносимая врагу чистым уроном
  synergy: SynergyRule;
}

export interface PlacedItem {
  uid: string;
  defId: ItemId;
  level: ItemLevel;
  col: number;           // 0..cols-1 (или -1 если на скамейке/в магазине)
  row: number;           // 0..rows-1 (или -1 если на скамейке/в магазине)
  investedGold: number;  // суммарная стоимость влитых копий для продажи за 50%
}

export interface ActiveTrigger {
  sourceUid: string;
  defId: ItemId;
  cooldown: number;      // итоговый КД с учётом синергий
  timer: number;         // текущий аккумулятор времени до срабатывания
  power: number;         // итоговая величина эффекта (урон/броня/хил/яд)
  critChance: number;
  critMult: number;
  bonusPoison?: number;  // масштабированный яд на оружии (напр. venom_fang)
}

export interface BattleEntity {
  isPlayer: boolean;
  maxHp: number;
  hp: number;
  armor: number;
  poisonStacks: number;
  triggers: ActiveTrigger[];
}

export interface RunState {
  wave: number;                     // 1..20+
  lives: number;                    // старт: 2 (0 -> конец забега)
  gold: number;
  heroClass?: HeroClassId;          // класс героя на текущий забег
  gridTier: GridTier;               // 0: 3×3, 1: 4×3, 2: 4×4, 3: 5×4
  rerollCount: number;              // число рероллов на текущей волне
  items: PlacedItem[];              // предметы в сетке
  bench: PlacedItem[];              // буфер покупки/перестановки (до 4 слотов)
  shopSlots: (PlacedItem | null)[]; // 3 слота магазина
  lockedShopSlots?: boolean[];      // замороженные слоты (сохраняются между рероллами/волнами)
  speedMult: 1 | 2;
  adRerollUsedWave?: number;        // волна последнего бесплатного реролла за рекламу
  adGoldLastWave?: number;          // волна последнего бонуса +8g за рекламу
  reviveUsed?: boolean;             // использовано ли воскрешение в этом забеге
  modifiers?: Partial<Record<ModifierId, number>>; // выбранные модификаторы забега и их стаки
  pendingModifiers?: ModifierId[] | null;          // 3 варианта на выбор после локации
}

export interface MetaState {
  crystals: number;
  bestWave: number;
  upgrades: Record<UpgradeId, number>;
  selectedHero?: HeroClassId;
  preferredSpeed?: 1 | 2;
  tutorialDone?: boolean;
  noAds?: boolean;
  starterPackBought?: boolean;
  grantedPurchaseIds?: string[];
}

export interface SaveData {
  version: 1;
  meta: MetaState;
  activeRun: RunState | null;
  updatedAt?: number;
  pendingRevive?: boolean;
}

export interface BattleEvent {
  type: 'damage' | 'crit' | 'armor' | 'heal' | 'poison_apply' | 'poison_tick' | 'fatigue';
  target: 'player' | 'enemy';
  amount: number;
  absorbed?: number;
  sourceDefId?: ItemId;
}

export type BattleOutcome = 'ongoing' | 'victory' | 'defeat';

export interface RunResultSummary {
  completedLoops: number;
  reachedLoop: number;
  reachedWave: number;
  clearedWaves: number;
  baseCrystals: number;
  doubledCrystals: boolean;
  isNewBest: boolean;
}
