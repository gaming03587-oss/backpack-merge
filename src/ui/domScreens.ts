import { getRigAtlas, getGearAtlas, getRelicAtlas, onAtlasReady } from './sprites';
import { lights } from './biomeBackdrops';
import { drawFighterSprite, getEnemyArchetype, getEnemyPortraitSvg } from './fighterArt';
import { heroPortrait } from './heroPortrait';
import { WAVES_PER_BIOME, formatLoopNumeral, getBiomeForWave, getLoopNumber, type BiomeId } from '../config/biomes';
import { sound } from '../audio/sound';
import {
  BENCH_MAX_SLOTS,
  META_UPGRADES,
  META_UPGRADE_ORDER,
  START_LIVES,
  getEnemyStats,
  getExpandCost,
  getGridDims,
  getPlayerMaxHp,
  getRerollCost,
  getSellPrice,
  getUpgradeCost,
  scaleItemValue,
} from '../config/balance';
import { HERO_CLASS_ORDER, HERO_CLASSES, getHeroClass } from '../config/heroes';
import { ITEMS, isArmor, isHeal } from '../config/items';
import {
  MODIFIERS,
  MODIFIER_ORDER,
  aggregateModifiers,
  getModifierCount,
} from '../config/modifiers';
import { CRAFT_RECIPES } from '../config/recipes';
import {
  getLang,
  formatStat,
  t,
  tBiomeName,
  tEnemyName,
  tHeroName,
  tHeroPerk,
  tHeroTitle,
  tItemName,
  tItemSynergy,
  tModifierDesc,
  tModifierName,
  tModifierTag,
  tModifierTotalDesc,
  tUpgradeDesc,
  tUpgradeName,
  toggleLang,
} from '../i18n';
import type { GameStore } from '../state/store';
import type { IapCatalogItem, LeaderboardEntry } from '../platform/gamepush';
import { FATIGUE_START_SECONDS, type BattleSimulation } from '../systems/battleEngine';
import {
  canCraft,
  canMerge,
  clampAnchor,
  computeItemStats,
  getItemAt,
  getItemFootprint,
  getItemSize,
  getOrthogonalInfo,
} from '../systems/grid';
import type { HeroClassId, IapProductId, ItemId, ModifierId, PlacedItem } from '../types';
import { getItemArtSvg } from './itemArt';

const upgradeIcons = {
  max_hp: 'heart', start_gold: 'coin', dmg_mult: 'swords', def_mult: 'shield_hp', lucky_shop: 'pouch',
} as const;

function waveTrail(wave: number): string {
  const current = (wave - 1) % WAVES_PER_BIOME;
  const nodes = Array.from({ length: WAVES_PER_BIOME }, (_, i) => {
    const state = i < current ? 'cleared' : i === current ? 'current' : 'next';
    return `<span class="${state}">${i === WAVES_PER_BIOME - 1 ? uiIcon('crown') : ''}</span>`;
  });
  return `<div class="wave-trail" role="img" aria-label="${t('boss')} · ${t('wave')} ${wave - current + WAVES_PER_BIOME - 1}">${nodes.join('')}</div>`;
}

function currencySuffix(): string {
  return getLang() === 'ru' ? ' з.' : getLang() === 'tr' ? ' a.' : 'g';
}

const MIN_ITEM_COST = Math.min(...Object.values(ITEMS).map((i) => i.shopCost));

// Crop the actual lit rig once for each encounter art variant.
const portraits = new Map<string, string>();
const fallbackPortraits = new Map<string, string>();

function getPrepFoePortrait(biome: BiomeId, isBoss: boolean, wave: number): string {
  const arch = getEnemyArchetype(biome, wave);
  const key = biome + (isBoss ? '-boss' : arch + (wave % 5));
  const atlasesReady = Boolean(getGearAtlas() && getRigAtlas() && getRelicAtlas());
  const cache = atlasesReady ? portraits : fallbackPortraits;
  const cached = cache.get(key);
  if (cached) return cached;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) return getEnemyPortraitSvg(biome, isBoss, wave);

  const {key: color, rim, bounce} = lights[biome];
  const halo = ctx.createRadialGradient(64, 57, 8, 64, 57, 80);
  halo.addColorStop(0, color);
  halo.addColorStop(1, '#110e19');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, 128, 128);
  const headHeight = isBoss
    ? { tavern: 85, crypt: 92, forest: 103, citadel: 92 }[biome]
    : { goblin: 61, brute: 74, skeleton: 72, demon: 80 }[arch];
  const scale = isBoss || arch === 'demon' ? 1.67 : 2.14;
  drawFighterSprite(ctx, {
    x: 70, y: 65 + headHeight * scale, scale: scale / (isBoss ? 1.12 : 1),
    isHero: false, isBoss, wave, biome, animTime: 0, reduced: true,
    attackPhase: 0, attackStyle: 'slash', recoil: 0, block: 0, hitFlash: 0,
    death: 0, isPoisoned: false, hasArmor: false,
    light: { key: color, rim, bounce, dx: -0.75, dy: -0.66, intensity: 0.85 },
  });
  const html = `<img class="foe-portrait${isBoss ? ' is-boss' : ''}" alt="" src="${canvas.toDataURL()}">`;
  cache.set(key, html);
  return html;
}

type UiIconName =
  | 'coin'
  | 'shard'
  | 'heart'
  | 'shield_hp'
  | 'swords'
  | 'crown'
  | 'reroll'
  | 'pack'
  | 'pouch'
  | 'ad'
  | 'sound_on'
  | 'sound_off'
  | 'trophy'
  | 'skull'
  | 'gem_bag'
  | 'no_ads'
  | 'lock_open'
  | 'lock_closed';

export function uiIcon(name: UiIconName, large = false): string {
  const cls = large ? 'ui-ico ui-ico-lg' : 'ui-ico';
  switch (name) {
    case 'coin':
      return `<svg class="${cls}" viewBox="0 0 20 20"><circle cx="10" cy="10" r="8" fill="#e5b54f" stroke="#9e7322" stroke-width="1.6"/><circle cx="10" cy="10" r="4.5" fill="none" stroke="#9e7322" stroke-width="1.2"/></svg>`;
    case 'shard':
      return `<svg class="${cls}" viewBox="0 0 20 20"><polygon points="10,2 16,9 10,18 4,9" fill="#6fb3d2" stroke="#b9e2f5" stroke-width="1.2"/><polygon points="10,2 13,9 10,18" fill="#4b8dab" opacity="0.55"/></svg>`;
    case 'heart':
      return `<svg class="${cls}" viewBox="0 0 20 20"><path d="M10 17.2S3 12.6 3 7.3A3.9 3.9 0 0 1 10 4.9a3.9 3.9 0 0 1 7 2.4c0 5.3-7 9.9-7 9.9z" fill="currentColor"/></svg>`;
    case 'shield_hp':
      return `<svg class="${cls}" viewBox="0 0 20 20"><path d="M10 2.5L4 5v5c0 4.2 2.6 6.9 6 8 3.4-1.1 6-3.8 6-8V5l-6-2.5z" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M10 6.5v6M7 9.5h6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>`;
    case 'swords':
      return `<svg class="${cls}" viewBox="0 0 20 20"><path d="M15.5 3.5L6 13M4.5 11.5l4 4M4 16l2-2" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/><path d="M4.5 3.5L14 13M15.5 11.5l-4 4M16 16l-2-2" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>`;
    case 'crown':
      return `<svg class="${cls}" viewBox="0 0 20 20"><path d="M3 15h14l1-9-4.5 3.5L10 4 6.5 9.5 2 6l1 9z" fill="currentColor"/></svg>`;
    case 'reroll':
      return `<svg class="${cls}" viewBox="0 0 20 20"><path d="M15.5 8A6 6 0 0 0 5 6.5M4.5 4v3h3M4.5 12A6 6 0 0 0 15 13.5M15.5 16v-3h-3" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    case 'pack':
      return `<svg class="${cls}" viewBox="0 0 20 20"><rect x="4" y="6" width="12" height="11" rx="2.5" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M7.5 6V4.5a2.5 2.5 0 0 1 5 0V6M4 10.5h12" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>`;
    case 'pouch':
      return `<svg class="${cls}" viewBox="0 0 20 20"><path d="M7 5h6l-1 2.5c3 1.2 4.5 3.6 4.5 6.2 0 2.2-1.8 3.8-6.5 3.8s-6.5-1.6-6.5-3.8c0-2.6 1.5-5 4.5-6.2L7 5z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>`;
    case 'ad':
      return `<svg class="${cls}" viewBox="0 0 20 20"><rect x="2.5" y="4" width="15" height="12" rx="2.5" fill="none" stroke="currentColor" stroke-width="1.6"/><polygon points="8.5,7 13.5,10 8.5,13" fill="currentColor"/></svg>`;
    case 'sound_on':
      return `<svg class="${cls}" viewBox="0 0 20 20"><path d="M4 8h3l4-3.5v11L7 12H4V8z" fill="currentColor"/><path d="M13.5 7.5a3.5 3.5 0 0 1 0 5M15.5 5.5a6.5 6.5 0 0 1 0 9" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>`;
    case 'sound_off':
      return `<svg class="${cls}" viewBox="0 0 20 20"><path d="M4 8h3l4-3.5v11L7 12H4V8z" fill="currentColor"/><path d="M13.5 8l4 4M17.5 8l-4 4" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>`;
    case 'trophy':
      return `<svg class="${cls}" viewBox="0 0 20 20"><path d="M6 3h8v5a4 4 0 0 1-8 0V3zM6 5H3.5a2 2 0 0 0 2 3M14 5h2.5a2 2 0 0 1-2 3M10 12v4M7 16h6" fill="none" stroke="#e5b54f" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    case 'skull':
      return `<svg class="${cls}" viewBox="0 0 20 20"><path d="M10 3a6 6 0 0 0-6 6c0 2.2 1.1 4 2.8 5v2.5h6.4V14c1.7-1 2.8-2.8 2.8-5a6 6 0 0 0-6-6z" fill="none" stroke="currentColor" stroke-width="1.7"/><circle cx="7.8" cy="9.5" r="1.2" fill="currentColor"/><circle cx="12.2" cy="9.5" r="1.2" fill="currentColor"/></svg>`;
    case 'gem_bag':
      return `<svg class="${cls}" viewBox="0 0 20 20"><path d="M4.5 7.5h11l-.9 8.2a2 2 0 0 1-2 1.8H7.4a2 2 0 0 1-2-1.8l-.9-8.2z" fill="none" stroke="#e5b54f" stroke-width="1.6" stroke-linejoin="round"/><path d="M7.2 7.5V6a2.8 2.8 0 0 1 5.6 0v1.5" fill="none" stroke="#e5b54f" stroke-width="1.6" stroke-linecap="round"/><polygon points="10,9.7 12.4,12.5 10,15.5 7.6,12.5" fill="#6fb3d2"/></svg>`;
    case 'no_ads':
      return `<svg class="${cls}" viewBox="0 0 20 20"><circle cx="10" cy="10" r="7.5" fill="none" stroke="#e5b54f" stroke-width="1.6"/><polygon points="8.2,7.2 13,10 8.2,12.8" fill="currentColor" opacity="0.6"/><line x1="4.8" y1="15.2" x2="15.2" y2="4.8" stroke="#e0534b" stroke-width="1.8" stroke-linecap="round"/></svg>`;
    case 'lock_open':
      return `<svg class="${cls}" viewBox="0 0 20 20"><rect x="4.5" y="9.5" width="11" height="7.5" rx="2" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M7 9.5V6.5a3 3 0 0 1 5.6-1.4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>`;
    case 'lock_closed':
      return `<svg class="${cls}" viewBox="0 0 20 20"><rect x="4.5" y="9.5" width="11" height="7.5" rx="2" fill="currentColor" opacity="0.22" stroke="currentColor" stroke-width="1.6"/><path d="M7 9.5V6.5a3 3 0 0 1 6 0v3" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>`;
  }
}

// Frame, native display width at 192 high, optional tilt in square slots.
const paintedItems: Record<ItemId, ['kit' | 'relics', number, number, number?]> = {
  sword: ['kit', 8, 84], dagger: ['kit', 9, 98, 36], flame_blade: ['kit', 10, 87],
  poison_staff: ['kit', 12, 86], shield: ['kit', 15, 134],
  axe: ['relics', 0, 144, 48], bow: ['relics', 1, 86], greatsword: ['relics', 2, 112, 42],
  potion: ['relics', 4, 146], power_rune: ['relics', 5, 159], helm: ['relics', 6, 164],
  vamp_fang: ['relics', 7, 96, 22], fire_orb: ['relics', 8, 168], venom_fang: ['relics', 9, 90, 22],
  aegis: ['relics', 10, 192], blood_elixir: ['relics', 11, 182],
};

export function getItemSvg(defId: ItemId): string {
  const [sheet, frame, width, tilt = 0] = paintedItems[defId];
  if (!(sheet === 'kit' ? getGearAtlas() : getRelicAtlas())) return getItemArtSvg(defId);
  const x = (frame % 4) * 160;
  const y = Math.floor(frame / 4) * 192;
  const def = ITEMS[defId];
  const tall = def.height > def.width;
  const shape = tall ? 'tall' : def.width > def.height ? 'wide' : 'big';
  const box = tall ? Math.max(width, 92) : defId === 'axe' ? 226 : 192;
  return `<svg class="item-svg item-svg-${shape}" viewBox="${96 - box / 2} ${96 - Math.max(box, 192) / 2} ${box} ${Math.max(box, 192)}" aria-hidden="true">
    <g transform="rotate(${tilt} 96 96)">
      <svg overflow="hidden" x="${96 - width / 2}" width="${width}" height="192" viewBox="${x} ${y} 160 192" preserveAspectRatio="none">
        <image href="./assets/${sheet}.webp" width="640" height="768"/>
      </svg>
    </g>
  </svg>`;
}

export function getModifierSvg(id: ModifierId): string {
  switch (id) {
    case 'blood_edge':
      return `<svg class="mod-svg" viewBox="0 0 32 32"><path d="M25 5l-3 1L9 19l4 4L26 10z" fill="#d9e0e8"/><path d="M25 5l1 5-13 13-2-2z" fill="#d96b4f"/><path d="M8 18l6 6M7 25l4-4" stroke="#e5b54f" stroke-width="2.4" stroke-linecap="round"/></svg>`;
    case 'iron_bulwark':
      return `<svg class="mod-svg" viewBox="0 0 32 32"><path d="M16 4L6 8v8c0 6.5 4.2 10.8 10 12.5C21.8 26.8 26 22.5 26 16V8L16 4z" fill="#3a5d80" stroke="#9fc0e0" stroke-width="1.8"/><path d="M16 10v10M11 15h10" stroke="#e5b54f" stroke-width="2.2" stroke-linecap="round"/></svg>`;
    case 'swift_hands':
      return `<svg class="mod-svg" viewBox="0 0 32 32"><path d="M6 12h13l-3-4M4 18h18l-3 4M10 24h12" fill="none" stroke="#e5b54f" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/><circle cx="24" cy="11" r="3" fill="#f3d280"/></svg>`;
    case 'keen_eye':
      return `<svg class="mod-svg" viewBox="0 0 32 32"><path d="M4 16s4.5-7 12-7 12 7 12 7-4.5 7-12 7-12-7-12-7z" fill="#2d2017" stroke="#e08b3e" stroke-width="2"/><circle cx="16" cy="16" r="4" fill="#e08b3e"/><circle cx="16" cy="16" r="1.6" fill="#fff2d6"/></svg>`;
    case 'venom_vial':
      return `<svg class="mod-svg" viewBox="0 0 32 32"><rect x="13" y="4" width="6" height="4" rx="1" fill="#b5834d"/><path d="M12 8h8v4l5 8c1.5 3-.5 8-5 8h-8c-4.5 0-6.5-5-5-8l5-8V8z" fill="#2e5e33" stroke="#9be3a0" stroke-width="1.8"/><path d="M10 20h12c1 2.5-.5 6-3.5 6h-5c-3 0-4.5-3.5-3.5-6z" fill="#5fb865"/></svg>`;
    case 'titan_heart':
      return `<svg class="mod-svg" viewBox="0 0 32 32"><path d="M16 27S5 20.2 5 12.2A6.2 6.2 0 0 1 16 8.3a6.2 6.2 0 0 1 11 3.9C27 20.2 16 27 16 27z" fill="#b83b3b" stroke="#f0a8a8" stroke-width="1.6"/><path d="M16 12v8M12 16h8" stroke="#f7e8d4" stroke-width="2.2" stroke-linecap="round"/></svg>`;
    case 'bastion_start':
      return `<svg class="mod-svg" viewBox="0 0 32 32"><path d="M7 9h4v4h3V9h4v4h3V9h4v16H7V9z" fill="#4b6885" stroke="#b9d4ee" stroke-width="1.8" stroke-linejoin="round"/><rect x="13" y="18" width="6" height="7" fill="#1e2a36"/></svg>`;
    case 'vampiric_strikes':
      return `<svg class="mod-svg" viewBox="0 0 32 32"><path d="M16 5c4 6 8 10.5 8 14.5a8 8 0 1 1-16 0C8 15.5 12 11 16 5z" fill="#a82c48" stroke="#f09bb0" stroke-width="1.8"/><path d="M13 20c0 2 1.5 3.5 3.5 3.5" fill="none" stroke="#ffd4de" stroke-width="1.8" stroke-linecap="round"/></svg>`;
    case 'thorns_mail':
      return `<svg class="mod-svg" viewBox="0 0 32 32"><polygon points="16,4 19,11 27,10 21,16 26,23 18,21 16,28 14,21 6,23 11,16 5,10 13,11" fill="#7d6048" stroke="#e5c8a8" stroke-width="1.5" stroke-linejoin="round"/></svg>`;
    case 'merchant_favor':
      return `<svg class="mod-svg" viewBox="0 0 32 32"><circle cx="16" cy="16" r="10.5" fill="#e5b54f" stroke="#8f641c" stroke-width="2"/><polygon points="16,9 18.2,13.5 23,14.2 19.5,17.6 20.3,22.4 16,20.1 11.7,22.4 12.5,17.6 9,14.2 13.8,13.5" fill="#8f641c"/></svg>`;
  }
}

export interface DomUiCallbacks {
  onStartNewRun: () => void;
  onContinueRun: () => void;
  onStartBattle: () => void;
  onToggleSpeed: () => void;
  onBackToMenu: () => void;
  onRewardedDoubleCrystals: () => void;
  onRewardedReroll: () => void;
  onRewardedGold: () => void;
  onRewardedRevive: () => void;
  onDeclineRevive: () => void;
  onOpenLeaderboard: () => Promise<LeaderboardEntry[]>;
  isRewardedAvailable: () => boolean;
  isLeaderboardAvailable: () => boolean;
  isPaymentsAvailable: () => boolean;
  onFetchIapCatalog: () => Promise<IapCatalogItem[]>;
  onPurchaseIap: (id: IapProductId) => Promise<boolean>;
  onRestoreIap: () => Promise<number>;
  onLangChanged: (lang: string) => void;
  onMuteChanged: (muted: boolean) => void;
  onTrackGoal?: (event: string, value?: string | number, onceKey?: string) => void;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export class DomScreens {
  private root: HTMLElement;
  private store: GameStore;
  private callbacks: DomUiCallbacks;

  private activeDrag: {
    uid: string;
    item: PlacedItem;
    pointerId: number;
    startX: number;
    startY: number;
    started: boolean;
    ghost: HTMLElement | null;
    sourceEl: HTMLElement;
  } | null = null;

  private shopTooltipEl: HTMLElement | null = null;
  private shopHoldTimer: number | null = null;
  private dragCleanup: (() => void) | null = null;
  private leaderboardOpen = false;
  private leaderboardLoading = false;
  private leaderboardEntries: LeaderboardEntry[] = [];
  private lbRequestId = 0;
  private iapOpen = false;
  private iapLoading = false;
  private iapProducts: IapCatalogItem[] = [];
  private iapRequestId = 0;
  private iapBusyId: IapProductId | 'restore' | null = null;
  private recipesOpen = false;
  private lastMergedUid: string | null = null;
  private battleClock: HTMLElement | null = null;
  private lastTriggerTimers = new Map<string, number>();
  private dockEls = new Map<string, { tile: HTMLElement; mask: HTMLElement | null; charge: HTMLElement | null }>();
  private unsubAtlas: (() => void) | null = null;

  private readonly onWindowBlur = (): void => {
    this.cancelActiveDrag();
  };

  private readonly onWindowKeydown = (e: KeyboardEvent): void => {
    if (e.key !== 'Escape') return;
    if (this.store.screen === 'MENU') {
      if (this.iapOpen && !this.iapBusyId) {
        sound.playClick();
        this.iapOpen = false;
        this.render();
      } else if (this.leaderboardOpen) {
        sound.playClick();
        this.leaderboardOpen = false;
        this.render();
      }
    } else if (this.store.screen === 'PREP') {
      if (this.recipesOpen) {
        sound.playClick();
        this.closeRecipes();
      } else if (this.store.tutorialStep !== null) {
        sound.playClick();
        this.store.skipTutorial();
      }
    }
  };

  constructor(root: HTMLElement, store: GameStore, callbacks: DomUiCallbacks) {
    this.root = root;
    this.store = store;
    this.callbacks = callbacks;
    window.addEventListener('blur', this.onWindowBlur);
    window.addEventListener('keydown', this.onWindowKeydown);
    this.unsubAtlas = onAtlasReady(() => {
      fallbackPortraits.clear();
      if (
        !this.hasActiveDrag() &&
        !this.root.querySelector('dialog[open]') &&
        (this.store.screen === 'PREP' || this.store.screen === 'MENU')
      ) {
        this.render();
      }
    });
  }

  public dispose(): void {
    this.cancelActiveDrag();
    this.hideShopTooltip();
    this.unsubAtlas?.();
    this.unsubAtlas = null;
    window.removeEventListener('blur', this.onWindowBlur);
    window.removeEventListener('keydown', this.onWindowKeydown);
  }

  public hasActiveDrag(): boolean {
    return this.activeDrag !== null;
  }

  private cancelActiveDrag(): void {
    if (this.dragCleanup) {
      this.dragCleanup();
      return;
    }
    if (!this.activeDrag) return;
    this.activeDrag.sourceEl.classList.remove('dragging-source');
    this.activeDrag.ghost?.remove();
    this.activeDrag = null;
    this.resetSellZonePreview();
    this.clearDropHighlights();
    this.clearMergeCandidates();
  }

  public showToast(text: string): void {
    document.querySelectorAll('.toast').forEach((old) => old.remove());
    const el = document.createElement('div');
    el.className = 'toast';
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    el.textContent = text;
    el.dataset.screen = this.store.screen;
    (this.root.querySelector('.inspector-bar') ?? document.body).appendChild(el);
    window.setTimeout(() => el.remove(), 2500);
  }

  public render(): void {
    this.cancelActiveDrag();
    this.hideShopTooltip();
    this.clearPreview();
    const toast = document.querySelector<HTMLElement>('.toast');
    if (toast && toast.dataset.screen !== this.store.screen) toast.remove();
    const before = this.root.firstElementChild?.className;
    const wave = this.store.save.activeRun?.wave ?? 1;
    const biome = getBiomeForWave(wave);
    const screen = this.store.screen;
    document.body.className = `${biome.cssClass}${screen === 'BATTLE' ? ' in-battle' : ''}`;
    this.root.classList.toggle('battle-mode', screen === 'BATTLE' && !this.store.pendingRevive);

    if (screen !== 'PREP') {
      this.previousGold = undefined;
      this.offers = [];
    }
    if (screen === 'MENU') {
      this.renderMenu();
    } else if (screen === 'PREP') {
      this.renderPrep();
      if (toast?.dataset.screen === screen) this.root.querySelector('.inspector-bar')?.appendChild(toast);
    } else if (screen === 'BATTLE') {
      this.renderBattleHud();
    } else if (screen === 'RESULT') {
      this.renderResult();
    }
    const surface = this.root.firstElementChild;
    if (surface && before !== surface.className && !this.reducedMotion()) {
      surface.animate([{ opacity: 0.4 }, { opacity: 1 }], { duration: 180, easing: 'ease-out' });
    }
  }

  private reducedMotion(): boolean {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  private renderUtilityButtons(): string {
    const muted = sound.isMuted();
    const lang = getLang().toUpperCase();
    return `
      <button class="btn btn-ghost interactive" data-action="toggle-mute" aria-label="${t('soundLabel')}">
        ${uiIcon(muted ? 'sound_off' : 'sound_on')}
      </button>
      <button class="btn btn-ghost interactive" data-action="toggle-lang" aria-label="${t('langLabel')}">${lang}</button>
    `;
  }

  private bindUtilityButtons(): void {
    this.root.querySelector('[data-action="toggle-mute"]')?.addEventListener('click', () => {
      const muted = sound.toggleMute();
      this.callbacks.onMuteChanged(muted);
      this.render();
    });
    this.root.querySelector('[data-action="toggle-lang"]')?.addEventListener('click', () => {
      sound.playClick();
      const lang = toggleLang();
      this.callbacks.onLangChanged(lang);
      this.render();
    });
  }

  private renderMenu(): void {
    const { meta, activeRun } = this.store.save;

    const upgradesHtml = META_UPGRADE_ORDER.map((id) => {
      const def = META_UPGRADES[id];
      const lvl = meta.upgrades[id] ?? 0;
      const isMax = lvl >= def.maxLevel;
      const cost = getUpgradeCost(id, lvl);
      const canBuy = !isMax && meta.crystals >= cost;

      const pct = Math.round((lvl / def.maxLevel) * 100);
      return `
        <div class="upgrade-row${isMax ? ' is-max' : ''}">
          <span class="upgrade-emblem" aria-hidden="true">${uiIcon(upgradeIcons[id], true)}</span>
          <div class="upgrade-info">
            <div class="upgrade-name">
              <span>${tUpgradeName(id)}</span>
              <span class="upgrade-lvl">${lvl}/${def.maxLevel}</span>
            </div>
            <div class="upgrade-desc">${tUpgradeDesc(id, lvl)}</div>
            <div class="upgrade-track" aria-hidden="true"><div class="upgrade-fill" style="width:${pct}%"></div></div>
          </div>
          <button class="btn btn-sm upgrade-buy-btn ${canBuy ? 'btn-forest' : ''}" data-upgrade="${id}" ${canBuy ? '' : 'disabled'}>
            ${isMax ? t('max') : `${uiIcon('shard')} ${cost}`}
          </button>
        </div>
      `;
    }).join('');

    const selectedHero = getHeroClass(meta.selectedHero).id;
    const heroCardsHtml = HERO_CLASS_ORDER.map((hid) => {
      const hdef = HERO_CLASSES[hid];
      const active = hid === selectedHero ? ' is-selected' : '';
      return `
        <button type="button" class="hero-card${active}" aria-pressed="${hid === selectedHero}" data-select-hero="${hid}" style="--hero-accent:${hdef.accentColor}">
          ${heroPortrait(hid)}
          <div class="hero-card-head">
            <span class="hero-card-name">${tHeroName(hid)}</span>
            <span class="hero-card-title">${tHeroTitle(hid)}</span>
          </div>
        </button>
      `;
    }).join('');

    const menuInertAttr = this.iapOpen || this.leaderboardOpen ? ' inert' : '';
    this.root.innerHTML = `
      <div class="menu-screen" data-drawn="1" style="background-image: url('./assets/bg/menu_cover.jpg');">
        <div class="menu-scrim" aria-hidden="true"></div>
        <div class="menu-embers" aria-hidden="true">
          <span></span><span></span><span></span><span></span><span></span><span></span>
        </div>
        <div class="menu-topbar"${menuInertAttr}>
          <div class="menu-ledger">
            <span class="ledger-item">${uiIcon('trophy')} ${t('bestRecord')}: <strong>${t('wave')} ${meta.bestWave}</strong></span>
          </div>
          <div class="menu-top-controls">
            <button class="btn btn-ghost interactive mixer-open" data-action="mixer" aria-label="${t('mixer')}" title="${t('mixer')}">⚙</button>
            ${
              this.callbacks.isPaymentsAvailable()
                ? `<button class="btn btn-ghost btn-shop-top interactive" data-action="open-iap" aria-label="${t('iapTitle')}">${uiIcon('gem_bag')} <span>${t('iapBtn')}</span></button>`
                : ''
            }
            ${
              this.callbacks.isLeaderboardAvailable()
                ? `<button class="btn btn-ghost interactive" data-action="open-leaderboard" aria-label="${t('lbTitle')}">${uiIcon('trophy')}</button>`
                : ''
            }
            ${this.renderUtilityButtons()}
          </div>
        </div>

        <div class="menu-stage"${menuInertAttr}>
          <div class="menu-hero-col">
            <h1 class="menu-title" aria-label="Backpack Merge">
              <span class="wordmark-top">BACK<span class="wordmark-p">P<svg aria-hidden="true" viewBox="0 0 64 72"><path
                fill-rule="evenodd" d="M1 0H35C53 0 62 7 62 20S51 41 34 41H24V61Q24 68 35 68V72H1V68Q9 68 9 61V11Q9 4 1 4ZM24 5V36H31C41 36 46 31 46 20S41 5 31 5Z"/></svg></span>ACK</span>
              <span class="wordmark-bot">MERGE</span>
            </h1>
            <p class="menu-subtitle">${t('subtitle')}</p>

            <div class="hero-picker" aria-label="${t('heroSelectLabel')}">
              <div class="hero-picker-label">${t('heroSelectLabel')}</div>
              <div class="hero-picker-grid">${heroCardsHtml}</div>
              <div class="hero-loadout" aria-live="polite">
                <span class="starter-items" aria-hidden="true">${HERO_CLASSES[selectedHero].startItems.map(item => getItemSvg(item.defId)).join('')}</span>
                <span>${tHeroPerk(selectedHero)}</span>
              </div>
            </div>

            <div class="menu-actions">
              ${
                activeRun
                  ? `<button class="btn btn-primary btn-cta resume-run" data-action="continue">${t('continueRun')}
                       <small>${tHeroName(getHeroClass(activeRun.heroClass).id)} · ${t('wave')} ${activeRun.wave}</small>
                     </button>`
                  : ''
              }
              <button class="btn ${activeRun ? 'btn-ghost' : 'btn-primary'} btn-cta" data-action="new-run">${uiIcon('swords')} ${t(activeRun ? 'freshRun' : 'newRun')}</button>
            </div>
          </div>

          <section class="forge-section" aria-label="${t('upgradesTitle')}">
            <div class="forge-header">
              <h2 class="forge-title">${t('upgradesTitle')}</h2>
              ${
                this.callbacks.isPaymentsAvailable()
                  ? `<button class="forge-shards forge-shards-btn" data-action="open-iap" aria-label="${t('iapTitle')}">${uiIcon('shard')} ${meta.crystals} <span class="forge-plus">+</span></button>`
                  : `<span class="forge-shards">${uiIcon('shard')} ${meta.crystals}</span>`
              }
            </div>
            <div class="upgrade-list">${upgradesHtml}</div>
          </section>
        </div>
        ${activeRun ? `
          <dialog class="game-dialog restart-dialog" aria-labelledby="restart-title" aria-describedby="restart-warning">
            <form method="dialog" class="result-card">
              <h2 id="restart-title">${t('replaceTitle')}</h2>
              <p id="restart-warning">${tHeroName(getHeroClass(activeRun.heroClass).id)} · ${t('wave')} ${activeRun.wave}<br>${t('replaceWarning')}</p>
              <button autofocus class="btn btn-brass" value="cancel">${t('cancelRun')}</button>
              <button class="btn btn-ghost" value="replace">${t('freshRun')} · ${tHeroName(selectedHero)}</button>
            </form>
          </dialog>` : ''}
        <dialog class="game-dialog mixer" aria-labelledby="mixer-title">
          <form method="dialog" class="result-card">
            <h2 id="mixer-title">${t('mixer')}</h2>
            ${(['music', 'effects'] as const).map(channel => `
              <label>${t(channel)}
                <output>${sound.volume(channel)}%</output>
                <input type="range" min="0" max="100" data-channel="${channel}" value="${sound.volume(channel)}">
              </label>`).join('')}
            <button class="btn btn-brass">${t('close')}</button>
          </form>
        </dialog>
        ${this.renderLeaderboardModalHtml()}
        ${this.renderIapModalHtml()}
      </div>
    `;

    this.bindUtilityButtons();
    const mixer = this.root.querySelector<HTMLDialogElement>('.mixer')!;
    this.root.querySelector('[data-action="mixer"]')?.addEventListener('click', () => {
      sound.unlock();
      mixer.showModal();
    });
    for (const input of mixer.querySelectorAll<HTMLInputElement>('[data-channel]')) {
      const channel = input.dataset.channel === 'music' ? 'music' : 'effects';
      input.addEventListener('input', () => {
        sound.setVolume(channel, input.valueAsNumber);
        input.parentElement!.querySelector('output')!.textContent = input.value + '%';
      });
      if (channel === 'effects') input.addEventListener('change', () => sound.playClick());
    }
    this.root.querySelectorAll<HTMLButtonElement>('[data-select-hero]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const hid = btn.dataset.selectHero as HeroClassId;
        if (!hid) return;
        sound.playHeroSelect(hid);
        this.store.selectHeroClass(hid);
      });
    });
    this.root.querySelectorAll('[data-action="open-iap"]').forEach((el) => {
      el.addEventListener('click', () => {
        sound.playClick();
        this.callbacks.onTrackGoal?.('iap_shop_open');
        this.openIapModal();
      });
    });
    this.root.querySelector('[data-action="close-iap"]')?.addEventListener('click', () => {
      if (this.iapBusyId) return;
      sound.playClick();
      this.iapOpen = false;
      this.render();
    });
    const iapOverlay = this.root.querySelector('[data-iap-overlay]');
    iapOverlay?.addEventListener('click', (e) => {
      if (e.target === iapOverlay && !this.iapBusyId) {
        sound.playClick();
        this.iapOpen = false;
        this.render();
      }
    });
    this.root.querySelector('[data-action="restore-iap"]')?.addEventListener('click', () => {
      if (this.iapBusyId) return;
      sound.playClick();
      this.iapBusyId = 'restore';
      this.render();
      void this.callbacks.onRestoreIap().then((count) => {
        this.iapBusyId = null;
        if (count > 0) {
          sound.playVictory();
          this.showToast(t('iapToastRestored'));
        } else {
          this.showToast(t('iapToastNone'));
        }
        if (this.iapOpen && this.store.screen === 'MENU') {
          this.refreshIapCatalog();
        } else {
          this.render();
        }
      });
    });
    this.root.querySelectorAll<HTMLButtonElement>('[data-buy-iap]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.buyIap as IapProductId;
        if (!id || this.iapBusyId) return;
        sound.playClick();
        this.iapBusyId = id;
        this.render();
        void this.callbacks.onPurchaseIap(id).then((ok) => {
          this.iapBusyId = null;
          if (ok && this.iapOpen && this.store.screen === 'MENU') {
            this.refreshIapCatalog();
          } else {
            this.render();
          }
        });
      });
    });
    this.root.querySelector('[data-action="open-leaderboard"]')?.addEventListener('click', () => {
      sound.playClick();
      this.openLeaderboard();
    });
    this.root.querySelector('[data-action="close-leaderboard"]')?.addEventListener('click', () => {
      sound.playClick();
      this.leaderboardOpen = false;
      this.render();
    });
    const lbOverlay = this.root.querySelector('[data-lb-overlay]');
    lbOverlay?.addEventListener('click', (e) => {
      if (e.target === lbOverlay) {
        sound.playClick();
        this.leaderboardOpen = false;
        this.render();
      }
    });
    this.root.querySelector('[data-action="new-run"]')?.addEventListener('click', () => {
      sound.playClick();
      const dialog = this.root.querySelector<HTMLDialogElement>('.restart-dialog');
      if (!dialog) {
        if (!this.store.save.activeRun) this.callbacks.onStartNewRun();
        else this.render();
        return;
      }
      dialog.returnValue = '';
      dialog.addEventListener('close', () => {
        if (dialog.isConnected && dialog.returnValue === 'replace' && activeRun === this.store.save.activeRun) {
          this.callbacks.onStartNewRun();
        }
      }, { once: true });
      dialog.showModal();
    });
    this.root.querySelector('[data-action="continue"]')?.addEventListener('click', () => {
      sound.playClick();
      this.callbacks.onContinueRun();
    });
    this.root.querySelectorAll<HTMLButtonElement>('[data-upgrade]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.upgrade as keyof typeof META_UPGRADES;
        if (this.store.buyMetaUpgrade(id)) {
          sound.playBuy();
          this.showToast(`${t('toastUpgraded')}: ${tUpgradeName(id)}`);
        }
      });
    });
  }

  private openIapModal(): void {
    this.iapOpen = true;
    this.refreshIapCatalog();
  }

  private refreshIapCatalog(): void {
    this.iapLoading = true;
    const reqId = ++this.iapRequestId;
    this.render();
    void this.callbacks
      .onFetchIapCatalog()
      .then((products) => {
        if (reqId !== this.iapRequestId) return;
        this.iapProducts = products;
        this.iapLoading = false;
        if (this.iapOpen && this.store.screen === 'MENU') {
          this.render();
        }
      })
      .catch(() => {
        if (reqId !== this.iapRequestId) return;
        this.iapProducts = [];
        this.iapLoading = false;
        if (this.iapOpen && this.store.screen === 'MENU') {
          this.render();
        }
      });
  }

  private getIapProductCopy(item: IapCatalogItem): {
    name: string;
    desc: string;
    icon: UiIconName;
    featured?: boolean;
  } {
    switch (item.id) {
      case 'starter_pack':
        return {
          name: item.sdkTitle || t('iapStarterName'),
          desc: t('iapStarterDesc'),
          icon: 'crown',
          featured: true,
        };
      case 'no_ads':
        return {
          name: item.sdkTitle || t('iapNoAdsName'),
          desc: t('iapNoAdsDesc'),
          icon: 'no_ads',
        };
      case 'shards_small':
        return {
          name: item.sdkTitle || t('iapShardsSmallName'),
          desc: t('iapShardsSmallDesc'),
          icon: 'shard',
        };
      case 'shards_large':
        return {
          name: item.sdkTitle || t('iapShardsLargeName'),
          desc: t('iapShardsLargeDesc'),
          icon: 'gem_bag',
        };
    }
  }

  private renderIapModalHtml(): string {
    if (!this.iapOpen) return '';
    let bodyHtml = '';
    if (this.iapLoading && this.iapProducts.length === 0) {
      bodyHtml = `<div class="lb-empty">${t('iapLoading')}</div>`;
    } else if (this.iapProducts.length === 0) {
      bodyHtml = `<div class="lb-empty">${t('iapEmpty')}</div>`;
    } else {
      bodyHtml = `<div class="iap-list">${this.iapProducts
        .map((item) => {
          const copy = this.getIapProductCopy(item);
          const owned = item.owned || this.store.isIapOwned(item.id);
          const isBusy = this.iapBusyId === item.id;
          const disabled = owned || this.iapBusyId !== null;
          const btnLabel = owned ? t('iapOwned') : isBusy ? '…' : escapeHtml(item.priceLabel);
          const btnClass = owned ? 'btn btn-sm' : copy.featured ? 'btn btn-sm btn-brass' : 'btn btn-sm btn-forest';

          return `
            <div class="iap-row${copy.featured ? ' is-featured' : ''}${owned ? ' is-owned' : ''}">
              <div class="iap-icon">${uiIcon(copy.icon, true)}</div>
              <div class="iap-info">
                <div class="iap-name">
                  <span>${escapeHtml(copy.name)}</span>
                  ${copy.featured && !owned ? `<span class="iap-badge">${t('iapBadgeBest')}</span>` : ''}
                </div>
                <div class="iap-desc">${escapeHtml(copy.desc)}</div>
              </div>
              <button class="${btnClass} iap-buy-btn" data-buy-iap="${item.id}" ${disabled ? 'disabled' : ''}>
                ${btnLabel}
              </button>
            </div>
          `;
        })
        .join('')}</div>`;
    }

    return `
      <div class="modal-overlay" data-iap-overlay="1" role="dialog" aria-modal="true" aria-label="${t('iapTitle')}">
        <div class="result-card iap-modal-card">
          <h2>${uiIcon('gem_bag', true)} ${t('iapTitle')}</h2>
          <p class="iap-subtitle">${t('iapSubtitle')}</p>
          ${bodyHtml}
          <div class="iap-footer">
            <button class="btn btn-ghost btn-sm" data-action="restore-iap" ${this.iapBusyId ? 'disabled' : ''}>
              ${this.iapBusyId === 'restore' ? '…' : t('iapRestore')}
            </button>
            <button class="btn btn-brass" data-action="close-iap" ${this.iapBusyId ? 'disabled' : ''}>
              ${t('close')}
            </button>
          </div>
        </div>
      </div>
    `;
  }

  private openLeaderboard(): void {
    this.leaderboardOpen = true;
    this.leaderboardLoading = true;
    const reqId = ++this.lbRequestId;
    this.render();
    void this.callbacks
      .onOpenLeaderboard()
      .then((entries) => {
        if (reqId !== this.lbRequestId) return;
        this.leaderboardEntries = entries;
        this.leaderboardLoading = false;
        if (this.leaderboardOpen && this.store.screen === 'MENU') {
          this.render();
        }
      })
      .catch(() => {
        if (reqId !== this.lbRequestId) return;
        this.leaderboardEntries = [];
        this.leaderboardLoading = false;
        if (this.leaderboardOpen && this.store.screen === 'MENU') {
          this.render();
        }
      });
  }

  private renderLeaderboardModalHtml(): string {
    if (!this.leaderboardOpen) return '';
    let bodyHtml = '';
    if (this.leaderboardLoading) {
      bodyHtml = `<div class="lb-empty">${t('lbLoading')}</div>`;
    } else if (this.leaderboardEntries.length === 0) {
      bodyHtml = `<div class="lb-empty">${t('lbEmpty')}</div>`;
    } else {
      bodyHtml = `<div class="lb-list">${this.leaderboardEntries
        .map(
          (e) => `
          <div class="lb-row${e.isCurrentUser ? ' is-me' : ''}">
            <span class="lb-rank">#${e.rank}</span>
            <span class="lb-name">${escapeHtml(e.name)}</span>
            <span class="lb-score">${t('wave')} ${e.score}</span>
          </div>
        `,
        )
        .join('')}</div>`;
    }

    return `
      <div class="modal-overlay" data-lb-overlay="1" role="dialog" aria-modal="true" aria-label="${t('lbTitle')}">
        <div class="result-card lb-modal-card">
          <h2>${uiIcon('trophy', true)} ${t('lbTitle')}</h2>
          ${bodyHtml}
          <button class="btn btn-brass" data-action="close-leaderboard">${t('close')}</button>
        </div>
      </div>
    `;
  }

  private buildRates(items: PlacedItem[]): number[] {
    const run = this.store.save.activeRun!;
    // Compute live build summary (DPS incl. crits, armor/s, heal/s, poison/s)
    let dps = 0;
    let armPerSec = 0;
    let healPerSec = 0;
    let poisonPerSec = 0;
    for (const it of items) {
      if (it.defId === 'power_rune') continue;
      const st = computeItemStats(it, items, run.gridTier, this.store.save.meta, run.wave, run.modifiers, run.heroClass);
      if (st.cooldown <= 0) continue;
      if (isArmor(it.defId)) {
        armPerSec += st.finalPower / st.cooldown;
      } else if (isHeal(it.defId)) {
        healPerSec += st.finalPower / st.cooldown;
      } else if (it.defId === 'poison_staff') {
        poisonPerSec += st.finalPower / st.cooldown;
      } else {
        const expectedCritMult = 1 + st.critChance * (st.critMult - 1);
        dps += (st.finalPower * expectedCritMult) / st.cooldown;
        if (st.bonusPoison > 0) poisonPerSec += st.bonusPoison / st.cooldown;
      }
    }
    return [dps, armPerSec, healPerSec, poisonPerSec];
  }

  private animateShop(gold: number, offers: (string | undefined)[]): void {
    const start = this.previousGold;
    const previous = this.offers;
    this.previousGold = gold;
    this.offers = offers;
    if (this.reducedMotion()) return;
    this.root.querySelectorAll<HTMLElement>('.shop-slot-wrap').forEach((el, i) => {
      if (!offers[i] || previous[i] === offers[i]) return;
      el.animate([{ opacity: 0.45, transform: 'translateY(5px)' }, { opacity: 1, transform: 'none' }],
        { delay: i * 36, duration: 180, easing: 'ease-out', fill: 'backwards' });
    });
    if (start === undefined || start === gold) return;
    const label = this.root.querySelector<HTMLElement>('[data-gold]')!;
    const begin = performance.now();
    const update = (now: number) => {
      if (!label.isConnected) return;
      const t = Math.max(0, Math.min(1, (now - begin) / 230));
      label.textContent = String(Math.round(start + (gold - start) * t * (2 - t)));
      if (t < 1 && !document.documentElement.classList.contains('game-paused')) requestAnimationFrame(update);
      else label.textContent = String(gold);
    };
    update(begin);
  }

  private renderUndoSale(): void {
    const sale = this.store.recentSale;
    if (!sale || this.recipesOpen) return;
    const notice = document.createElement('div');
    notice.className = 'sale-notice';
    notice.setAttribute('role', 'status');
    notice.innerHTML = `<span>${tItemName(sale.defId)} · +${sale.refund}${currencySuffix()}</span>
      <button class="btn btn-brass btn-sm" data-action="undo-sale">${t('undoSale')}</button>`;
    notice.querySelector('button')!.addEventListener('click', () => {
      if (this.store.undoSale()) sound.playDrop(sale.defId);
      notice.remove();
    });
    this.root.appendChild(notice);
    window.setTimeout(() => notice.remove(), Math.max(0, sale.expires - Date.now()));
  }

  private previewSlot: HTMLElement | null = null;
  private previewLabel: HTMLElement | null = null;

  private clearPreview(): void {
    this.previewSlot?.classList.remove('drop-invalid');
    this.previewSlot = null;
    this.previewLabel?.remove();
    this.previewLabel = null;
  }

  private previewPlacement(slot: HTMLElement, item: PlacedItem): void {
    if (this.previewSlot === slot) return;
    this.clearPreview();
    this.previewSlot = slot;
    const run = this.store.save.activeRun;
    if (!run) return;
    const { gridCol, gridRow, benchIdx } = slot.dataset;
    const col = Number(gridCol);
    const row = Number(gridRow);
    const target = benchIdx === undefined ? getItemAt(run.items, col, row) : run.bench[Number(benchIdx)];
    const after = this.store.previewMove(item.uid, benchIdx === undefined ? { col, row } : { bench: Number(benchIdx) });
    if (!after && target?.uid === item.uid) return;
    const label = document.createElement('div');
    label.className = 'move-preview';
    if (after) {
      const current = this.buildRates(run.items);
      const next = this.buildRates(after);
      const labels = [uiIcon('swords'), uiIcon('shield_hp'), t('hpShort'), t('poisonLabel')];
      const changes = next.map((value, i) => {
        const delta = Math.round((value - current[i]) * 10) / 10;
        if (!delta) return '';
        return `<span class="${delta > 0 ? 'gain' : 'loss'}">${labels[i]} ${delta > 0 ? '+' : ''}${formatStat(delta)}/${t('sec')}</span>`;
      }).join('');
      label.innerHTML = changes || t('noDelta');
    } else {
      label.textContent = t('noSpace');
      slot.classList.add('drop-invalid');
    }
    document.body.appendChild(label);
    this.previewLabel = label;
  }

  private returnGhost(ghost: HTMLElement, source: HTMLElement): void {
    if (this.reducedMotion() || !source.isConnected) return;
    const dest = source.getBoundingClientRect();
    const dx = dest.left + dest.width / 2 - parseFloat(ghost.style.left);
    const dy = dest.top + dest.height / 2 - parseFloat(ghost.style.top);
    source.classList.add('dragging-source');
    document.body.appendChild(ghost);
    const finish = () => {
      ghost.remove();
      if (this.activeDrag?.sourceEl !== source) source.classList.remove('dragging-source');
    };
    const animation = ghost.animate([
      { transform: 'translate(-50%, -50%) scale(1.05)' },
      { transform: `translate(-50%, -50%) translate(${dx}px,${dy}px)` },
    ], { duration: 175, easing: 'cubic-bezier(.16,.76,.35,1)' });
    animation.onfinish = animation.oncancel = finish;
  }

  private previousGold?: number;
  private offers: (string | undefined)[] = [];

  private renderPrep(): void {
    const run = this.store.save.activeRun;
    if (!run) return;

    const meta = this.store.save.meta;
    const { cols, rows } = getGridDims(run.gridTier);
    const enemy = getEnemyStats(run.wave);
    const enemyName = tEnemyName(run.wave, enemy.isBoss);
    const playerMaxHp = getPlayerMaxHp(meta, run.wave, run.modifiers, run.heroClass);
    const rerollCost = getRerollCost(
      run.rerollCount,
      meta.upgrades.lucky_shop ?? 0,
      run.modifiers,
    );
    const expandCost = getExpandCost(run.gridTier);
    const modGoldBonus = aggregateModifiers(run.modifiers).winGoldBonus;

    const litCoords = new Set<string>();
    const selectedOnGrid = run.items.find((i) => i.uid === this.store.selectedItemUid);
    if (selectedOnGrid) {
      const { neighbors } = getOrthogonalInfo(selectedOnGrid, run.items, run.gridTier);
      for (const n of neighbors) {
        for (const cell of getItemFootprint(n)) {
          litCoords.add(`${cell.col},${cell.row}`);
        }
      }
    }

    let cellsHtml = '';
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const litClass = litCoords.has(`${c},${r}`) ? ' synergy-lit' : '';
        cellsHtml += `<div class="grid-cell${litClass}" style="grid-column:${c + 1};grid-row:${r + 1};" data-grid-col="${c}" data-grid-row="${r}"></div>`;
      }
    }
    for (const item of run.items) {
      const sz = getItemSize(item.defId);
      cellsHtml += `<div class="grid-item-slot" style="grid-column:${item.col + 1} / span ${sz.width};grid-row:${item.row + 1} / span ${sz.height};">${this.renderItemCardHtml(item, true)}</div>`;
    }

    let benchHtml = '';
    for (let i = 0; i < BENCH_MAX_SLOTS; i++) {
      const item = run.bench[i];
      const cardHtml = item ? this.renderItemCardHtml(item, false) : '';
      benchHtml += `<div class="bench-cell" data-bench-idx="${i}">${cardHtml}</div>`;
    }

    const allOwned = [...run.items, ...run.bench];
    const shopHtml = run.shopSlots
      .map((slot, idx) => {
        if (!slot) {
          return `<div class="shop-slot-wrap"><button class="shop-card is-empty" disabled><span class="shop-card-name">${t('sold')}</span></button></div>`;
        }
        const def = ITEMS[slot.defId];
        const canAfford = run.gold >= def.shopCost;
        const isLocked = Boolean(run.lockedShopSlots?.[idx]);
        const canMergeOwned = allOwned.some((o) => canMerge(o, slot));
        const canCraftOwned = allOwned.some((o) => canCraft(o, slot) !== null);
        const sizeTag =
          def.width > 1 || def.height > 1
            ? `<span class="item-size-tag">${def.width}×${def.height}</span>`
            : '';
        const lvClass = slot.level >= 3 ? 'shop-card-lv3' : 'shop-card-lv2';
        const lvTag = slot.level > 1 ? ` <span class="${lvClass}">${t('lvl')}${slot.level}</span>` : '';
        return `
          <div class="shop-slot-wrap">
            <button class="shop-card ${canAfford ? '' : 'cant-afford'}${isLocked ? ' is-locked' : ''}${canMergeOwned ? ' can-merge' : ''}${canCraftOwned ? ' can-craft' : ''}" data-buy-slot="${idx}">
              ${canMergeOwned ? '<span class="shop-merge-pip" aria-hidden="true">▲</span>' : ''}
              ${canCraftOwned ? '<span class="shop-craft-pip" aria-hidden="true">✦</span>' : ''}
              ${sizeTag}
              <div class="shop-card-icon">${getItemSvg(slot.defId)}</div>
              <div class="shop-card-name">${tItemName(slot.defId)}${lvTag}</div>
              <div class="shop-card-price">${uiIcon('coin')} ${def.shopCost}</div>
            </button>
            <button class="shop-lock-btn${isLocked ? ' is-locked' : ''}" data-lock-slot="${idx}" aria-label="${t('lockOffer')} · ${tItemName(slot.defId)}" aria-pressed="${isLocked}">
              ${uiIcon(isLocked ? 'lock_closed' : 'lock_open')}
            </button>
          </div>
        `;
      })
      .join('');

    const rewardedOk = this.callbacks.isRewardedAvailable();
    const canAdReroll = rewardedOk && this.store.canUseAdReroll();
    const canAdGold = rewardedOk && this.store.canUseAdGold();
    const adChipsHtml =
      canAdReroll || canAdGold
        ? `
          <div class="ad-chips">
            ${canAdReroll ? `<button class="ad-chip" data-action="ad-reroll">${uiIcon('ad')} ${t('adReroll')}</button>` : ''}
            ${canAdGold ? `<button class="ad-chip ad-chip-gold" data-action="ad-gold">${uiIcon('ad')} ${t('adGold')}</button>` : ''}
          </div>
        `
        : '';

    let heartsHtml = '';
    for (let i = 0; i < START_LIVES; i++) {
      const alive = i < run.lives;
      heartsHtml += `<span class="${alive ? '' : 'heart-lost'}">${uiIcon('heart')}</span>`;
    }

    const tutStep = this.store.tutorialStep;
    const tutPackLit = tutStep === 0 || tutStep === 2 ? ' tut-highlight' : '';
    const tutShopLit = tutStep === 1 ? ' tut-highlight' : '';
    const tutBenchLit = tutStep === 3 ? ' tut-highlight' : '';
    const tutorialHtml = this.renderTutorialHtml();
    const loopBannerHtml = this.renderLoopBannerHtml();
    const modifierModalHtml = this.renderModifierModalHtml();
    const activeModsHtml = this.renderActiveModifiersBarHtml();

    const biome = getBiomeForWave(run.wave);
    const loopNum = formatLoopNumeral(getLoopNumber(run.wave));

    const [dps, armPerSec, healPerSec, poisonPerSec] = this.buildRates(run.items);
    const buildStatsHtml = `
      <div class="build-stats-bar">
        ${dps > 0 || !poisonPerSec ? `<span class="bs-chip bs-dps">${uiIcon('swords')} ${formatStat(dps, 1)}/${t('sec')}</span>` : ''}
        ${armPerSec > 0 ? `<span class="bs-chip bs-arm">${uiIcon('shield_hp')} ${formatStat(armPerSec, 1)}/${t('sec')}</span>` : ''}
        ${healPerSec > 0 ? `<span class="bs-chip bs-heal">+${formatStat(healPerSec, 1)} ${t('hpShort')}/${t('sec')}</span>` : ''}
        ${poisonPerSec > 0 ? `<button class="bs-chip bs-psn" data-action="poison-info" title="${t('poisonHint')}">+${formatStat(poisonPerSec, 1)} ${t('poisonLabel')}/${t('sec')} ⓘ</button>` : ''}
      </div>
    `;

    const prepBgUrl =
      biome.id === 'tavern'
        ? './assets/bg/tavern.jpg'
        : biome.id === 'crypt'
          ? './assets/bg/crypt.jpg'
          : biome.id === 'forest'
            ? './assets/bg/forest.jpg'
            : biome.id === 'citadel'
              ? './assets/bg/citadel.jpg'
              : null;
    const prepBgStyle = prepBgUrl
      ? ` style="background-image: linear-gradient(180deg, rgba(14,10,7,0.46) 0%, rgba(14,10,7,0.76) 100%), url('${prepBgUrl}'); background-size: cover; background-position: center;"`
      : '';

    const hasPrepModal = Boolean(
      this.recipesOpen ||
        this.store.loopBanner ||
        (run.pendingModifiers && run.pendingModifiers.length > 0),
    );

    let coachHtml = '';
    if (run.wave === 1 && tutStep === null && !hasPrepModal) {
      const ownedAll = [...run.items, ...run.bench];
      let hasMergePair = false;
      for (let i = 0; i < ownedAll.length && !hasMergePair; i++) {
        for (let j = i + 1; j < ownedAll.length; j++) {
          if (canMerge(ownedAll[i], ownedAll[j])) {
            hasMergePair = true;
            break;
          }
        }
      }
      if (hasMergePair) {
        coachHtml = `<div class="ftue-coach-pill" role="status">${t('coachDoMerge')}</div>`;
      } else {
        const hasAffordableMergeOffer = run.shopSlots.some(
          (slot) =>
            slot !== null &&
            ITEMS[slot.defId].shopCost <= run.gold &&
            ownedAll.some((o) => canMerge(o, slot)),
        );
        if (hasAffordableMergeOffer) {
          coachHtml = `<div class="ftue-coach-pill" role="status">${t('coachBuyMerge')}</div>`;
        }
      }
    }
    const prepInertAttr = hasPrepModal ? ' inert' : '';
    const emptyBag = run.items.length === 0;
    const allSlotsLocked =
      run.shopSlots.some((s) => s !== null) &&
      run.shopSlots.every((s, idx) => !s || Boolean(run.lockedShopSlots?.[idx]));

    this.root.innerHTML = `
      <div class="prep-backdrop"${prepBgStyle}>
      <div class="atmosphere" aria-hidden="true"><i></i><i></i><i></i></div>
      <div class="prep-screen" style="--biome:${biome.accentColor}">
        <header class="prep-header"${tutStep !== null ? ' inert' : prepInertAttr}>
          <div class="prep-header-left">
            <span class="wave-heading ${enemy.isBoss ? 'is-boss' : ''}">
              ${enemy.isBoss ? uiIcon('crown') : ''}
              ${enemy.isBoss ? t('boss') : t('wave')} ${run.wave}
            </span>
            <span class="biome-tag">${tBiomeName(biome.id)} · ${t('loopLabel')} ${loopNum}</span>
            <div class="hero-vitals">
              ${heroPortrait(getHeroClass(run.heroClass).id)}
              <span class="vitals-hearts">${heartsHtml}</span>
              <span class="vitals-hp">${uiIcon('shield_hp')} ${playerMaxHp} ${t('hpShort')}</span>
            </div>
          </div>
          ${waveTrail(run.wave)}
          <div class="prep-header-right">
            <button class="btn btn-ghost btn-recipes" data-action="open-recipes">✦ ${t('recipesBtn')}</button>
            ${this.renderUtilityButtons()}
            <button class="btn btn-ghost" data-action="menu">${t('menu')}</button>
          </div>
        </header>

        <div class="prep-layout"${prepInertAttr}>
          <div class="prep-left">
            ${coachHtml}
            <div class="pack-stage">
              <div class="backpack-grid${tutPackLit}" style="--grid-cols:${cols};--grid-rows:${rows};">
                ${cellsHtml}
              </div>
              ${buildStatsHtml}
            </div>

            <div class="bench-row${tutBenchLit}">
              <div class="bench-slots" data-label="${t('storageLabel')}" role="group" aria-label="${t('storageLabel')}">${benchHtml}</div>
              <div class="sell-zone" data-sell-zone="1">
                <span>${uiIcon('pouch')} ${t('sell')}</span>
                <strong>+50%</strong>
              </div>
            </div>

            <div class="inspector-bar"><div class="inspector-content">${this.renderInspectorHtml()}</div></div>
            ${activeModsHtml}
          </div>

          <div class="prep-right">
            <div class="foe-strip${enemy.isBoss ? ' is-boss' : ''}">
              ${getPrepFoePortrait(biome.id, enemy.isBoss, run.wave)}
              <div class="foe-meta">
                <span class="foe-name">${t('enemy')}: <strong>${enemyName}</strong></span>
                <span class="foe-stats">
                  <span>${enemy.maxHp} ${t('hpShort')}</span>
                  <span>·</span>
                  <span>${enemy.attack} ${t('dmgShort')} / ${formatStat(enemy.cooldown)} ${t('sec')}</span>
                  <span>·</span>
                  <span class="foe-stat-gold">+${enemy.goldReward + modGoldBonus}${currencySuffix()}</span>
                </span>
              </div>
              ${waveTrail(run.wave)}
            </div>

            <section class="shop-panel">
              <div class="shop-header">
                <div class="shop-title-group">
                  <span class="shop-title">${t('shopTitle')}</span>
                  ${adChipsHtml}
                </div>
                <div class="purse-badge">${uiIcon('coin', true)} <span data-gold>${run.gold}</span></div>
              </div>

              <div class="shop-slots${tutShopLit}">${shopHtml}</div>

              <div class="shop-actions">
                <button class="btn btn-sm" data-action="reroll" ${run.gold < rerollCost || allSlotsLocked ? 'disabled' : ''}>
                  ${uiIcon('reroll')} ${rerollCost === 0 ? t('free') : `${rerollCost}${currencySuffix()}`}
                </button>
                <button class="btn btn-sm" data-action="expand" ${expandCost === null || run.gold < expandCost ? 'disabled' : ''}>
                  ${uiIcon('pack')} ${expandCost === null ? t('expandMax') : `${t('expandGrid')} ${expandCost}${currencySuffix()}`}
                </button>
                <button class="btn btn-primary${emptyBag ? ' btn-muted' : ''}" data-action="battle"${tutStep !== null ? ' disabled' : ''}${emptyBag ? ' aria-disabled="true"' : ''}>
                  ${uiIcon('swords')} ${t('toBattle')}
                </button>
              </div>
            </section>
          </div>
        </div>
        ${tutorialHtml}
        ${loopBannerHtml}
        ${modifierModalHtml}
        ${this.renderRecipesModalHtml()}
      </div>
      </div>
    `;

    this.bindUtilityButtons();
    this.animateShop(run.gold, run.shopSlots.map(slot => slot?.uid));
    this.renderUndoSale();
    this.root.querySelector('[data-action="poison-info"]')?.addEventListener('click', () => this.showToast(t('poisonHint')));
    this.root.querySelector<HTMLElement>('[data-action="close-recipes"]')?.focus({ preventScroll: true });
    this.root.querySelector('[data-action="open-recipes"]')?.addEventListener('click', () => {
      sound.playClick();
      this.recipesOpen = true;
      this.render();
    });
    this.root.querySelector('[data-action="close-recipes"]')?.addEventListener('click', () => {
      sound.playClick();
      this.closeRecipes();
    });
    const recipesOverlay = this.root.querySelector('[data-recipes-overlay]');
    recipesOverlay?.addEventListener('click', (e) => {
      if (e.target === recipesOverlay) {
        sound.playClick();
        this.closeRecipes();
      }
    });
    this.root.querySelector('[data-action="menu"]')?.addEventListener('click', () => {
      sound.playClick();
      this.callbacks.onBackToMenu();
    });
    this.root.querySelectorAll<HTMLButtonElement>('[data-lock-slot]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const idx = Number(btn.dataset.lockSlot);
        const locked = this.store.toggleShopLock(idx);
        sound.playSlotLock(locked);
      });
    });
    this.root.querySelector('[data-action="reroll"]')?.addEventListener('click', () => {
      const res = this.store.reroll();
      if (res.ok) sound.playReroll();
      else {
        const code = (res as { ok: boolean; code?: string }).code;
        this.showToast(code === 'invalid' ? t('toastAllSlotsLocked') : t('toastNoGold'));
      }
    });
    this.root.querySelector('[data-action="expand"]')?.addEventListener('click', () => {
      const res = this.store.expandGrid();
      if (res.ok) {
        sound.playExpand();
        this.showToast(t('toastExpanded'));
      } else {
        this.showToast(t('toastNoGold'));
      }
    });
    this.root.querySelector('[data-action="ad-reroll"]')?.addEventListener('click', () => {
      sound.playClick();
      this.callbacks.onRewardedReroll();
    });
    this.root.querySelector('[data-action="ad-gold"]')?.addEventListener('click', () => {
      sound.playClick();
      this.callbacks.onRewardedGold();
    });
    this.root.querySelector('[data-action="battle"]')?.addEventListener('click', () => {
      sound.playClick();
      this.callbacks.onStartBattle();
    });
    this.root.querySelectorAll<HTMLButtonElement>('[data-buy-slot]').forEach((btn) => {
      const idx = Number(btn.dataset.buySlot);
      const slot = run.shopSlots[idx];
      let suppressClick = false;

      const clearHold = () => {
        if (this.shopHoldTimer !== null) {
          window.clearTimeout(this.shopHoldTimer);
          this.shopHoldTimer = null;
        }
      };

      btn.addEventListener('pointerenter', (e) => {
        if (e.pointerType === 'mouse' && slot) {
          this.showShopTooltip(btn, slot);
        }
      });

      btn.addEventListener('pointerleave', () => {
        clearHold();
        this.hideShopTooltip();
      });

      btn.addEventListener('pointerdown', (e) => {
        if (e.pointerType !== 'mouse' && slot) {
          suppressClick = false;
          clearHold();
          this.shopHoldTimer = window.setTimeout(() => {
            this.shopHoldTimer = null;
            if (!btn.isConnected) return;
            suppressClick = true;
            this.showShopTooltip(btn, slot);
          }, 260);
        }
      });

      const endTouch = () => {
        clearHold();
        if (suppressClick) {
          this.hideShopTooltip();
        }
      };
      btn.addEventListener('pointerup', endTouch);
      btn.addEventListener('pointercancel', endTouch);

      btn.addEventListener('click', () => {
        if (suppressClick) {
          suppressClick = false;
          return;
        }
        this.hideShopTooltip();
        const res = this.store.buyFromShop(idx);
        if (res.ok) {
          sound.playBuy();
        } else {
          const code = (res as { ok: boolean; code?: string }).code;
          this.showToast(code === 'full' ? t('toastFull') : t('toastNoGold'));
        }
      });
    });

    if (tutStep === null && !hasPrepModal) this.bindInventoryKeys(cols);
    this.root.querySelectorAll<HTMLElement>('.item-card[data-uid]').forEach((card) => {
      card.addEventListener('pointerdown', (e) => this.onCardPointerDown(e, card));
    });

    this.root.querySelector('[data-action="tut-next"]')?.addEventListener('click', () => {
      sound.playClick();
      const completed = this.store.nextTutorialStep();
      if (completed) {
        this.callbacks.onTrackGoal?.('tutorial_complete', undefined, 'tutorial_done');
      }
    });
    this.root.querySelector('[data-action="tut-skip"]')?.addEventListener('click', () => {
      const skippedAt = (this.store.tutorialStep ?? 0) + 1;
      sound.playClick();
      this.store.skipTutorial();
      this.callbacks.onTrackGoal?.('tutorial_skip', skippedAt, 'tutorial_done');
    });
    this.root.querySelector('[data-action="loop-banner-ok"]')?.addEventListener('click', () => {
      sound.playClick();
      this.store.dismissLoopBanner();
    });
    this.root.querySelectorAll<HTMLButtonElement>('[data-pick-mod]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.pickMod as ModifierId;
        if (this.store.pickModifier(id)) {
          sound.playModifierPick();
          this.showToast(`${t('modToastPicked')} ${tModifierName(id)}`);
        }
      });
    });
    this.root.querySelector('.prep-screen')?.addEventListener('click', () => {
      this.hideShopTooltip();
    });
    this.root.querySelectorAll<HTMLElement>('[data-mod-chip]').forEach((chip) => {
      const id = chip.dataset.modChip as ModifierId;
      const stacks = Number(chip.dataset.modStacks || 1);
      chip.addEventListener('pointerenter', (e) => {
        if (e.pointerType === 'mouse') {
          this.showModifierTooltip(chip, id, stacks);
        }
      });
      chip.addEventListener('pointerleave', () => {
        this.hideShopTooltip();
      });
      chip.addEventListener('click', (e) => {
        e.stopPropagation();
        this.showModifierTooltip(chip, id, stacks);
      });
    });
  }

  private renderActiveModifiersBarHtml(): string {
    const run = this.store.save.activeRun;
    if (!run || !run.modifiers) return '';
    const active = MODIFIER_ORDER.filter((id) => getModifierCount(run.modifiers, id) > 0);
    if (active.length === 0) return '';

    const chips = active
      .map((id) => {
        const stacks = getModifierCount(run.modifiers, id);
        return `
          <button type="button" class="mod-chip" data-mod-chip="${id}" data-mod-stacks="${stacks}" aria-label="${tModifierName(id)}">
            ${getModifierSvg(id)}
            ${stacks > 1 ? `<span class="mod-chip-count">×${stacks}</span>` : ''}
          </button>
        `;
      })
      .join('');

    return `
      <div class="mod-bar">
        <span class="mod-bar-label">${t('modBarLabel')}</span>
        <div class="mod-bar-list">${chips}</div>
      </div>
    `;
  }

  private renderModifierModalHtml(): string {
    const run = this.store.save.activeRun;
    if (!run || this.store.loopBanner || !run.pendingModifiers || run.pendingModifiers.length === 0) {
      return '';
    }

    const cardsHtml = run.pendingModifiers
      .map((id) => {
        const def = MODIFIERS[id];
        const curStacks = getModifierCount(run.modifiers, id);
        const stackBadge =
          curStacks > 0
            ? `<span class="mod-card-stack">×${curStacks} → ×${curStacks + 1}</span>`
            : '';

        return `
          <button type="button" class="mod-choice-card" data-pick-mod="${id}" style="--mod-accent: ${def.accent}">
            <div class="mod-choice-top">
              <div class="mod-choice-icon">${getModifierSvg(id)}</div>
              <div class="mod-choice-meta">
                <div class="mod-choice-tag">${tModifierTag(def.tag)}</div>
                <div class="mod-choice-name">${tModifierName(id)}</div>
              </div>
              ${stackBadge}
            </div>
            <p class="mod-choice-desc">${tModifierDesc(id)}</p>
            <span class="mod-choice-cta">${t('modPickBtn')}</span>
          </button>
        `;
      })
      .join('');

    return `
      <div class="modal-overlay" role="dialog" aria-modal="true" aria-label="${t('modModalTitle')}">
        <div class="mod-modal-card">
          <div class="mod-modal-head">
            <h2>${uiIcon('crown', true)} ${t('modModalTitle')}</h2>
            <p class="result-desc">${t('modModalSub')}</p>
          </div>
          <div class="mod-choice-grid">${cardsHtml}</div>
        </div>
      </div>
    `;
  }

  private showModifierTooltip(anchor: HTMLElement, id: ModifierId, stacks: number): void {
    this.hideShopTooltip();
    const tip = document.createElement('div');
    tip.className = 'shop-tooltip';
    tip.innerHTML = `
      <div class="shop-tooltip-head">
        <span>${tModifierName(id)}${stacks > 1 ? ` ×${stacks}` : ''}</span>
        <span class="shop-tooltip-stat">${tModifierTag(MODIFIERS[id].tag)}</span>
      </div>
      <div class="shop-tooltip-syn">${tModifierTotalDesc(id, stacks)}</div>
    `;
    document.body.appendChild(tip);
    this.shopTooltipEl = tip;

    const rect = anchor.getBoundingClientRect();
    const tipRect = tip.getBoundingClientRect();
    const margin = 8;
    const left = Math.min(
      Math.max(margin, rect.left + rect.width / 2 - tipRect.width / 2),
      window.innerWidth - tipRect.width - margin,
    );
    let top = rect.top - tipRect.height - 8;
    if (top < margin) {
      top = Math.min(window.innerHeight - tipRect.height - margin, rect.bottom + 8);
    }
    top = Math.max(margin, top);
    tip.style.left = `${left}px`;
    tip.style.top = `${top}px`;
  }

  private renderLoopBannerHtml(): string {
    const info = this.store.loopBanner;
    if (!info) return '';
    const numeral = formatLoopNumeral(info.newLoop);
    const shopLine = info.newLoop >= 3 ? t('loopBonusShop3') : t('loopBonusShop2');

    return `
      <div class="modal-overlay" role="dialog" aria-modal="true" aria-label="${t('loopLabel')} ${numeral}">
        <div class="result-card loop-banner-card">
          <h2>${uiIcon('crown', true)} ${t('loopLabel')} ${numeral}</h2>
          <p class="result-desc">${t('loopBannerSub')}</p>
          <div class="loop-bonus-list">
            <div class="loop-bonus-row">
              <span>${t('loopBonusPower')}</span>
              <strong>+${info.addedPowerPct}% <small>(+${info.totalPowerPct}%)</small></strong>
            </div>
            <div class="loop-bonus-row">
              <span>${t('loopBonusHp')}</span>
              <strong>+${info.addedHp} <small>(+${info.totalBonusHp})</small></strong>
            </div>
            <div class="loop-bonus-row">
              <span>${t('loopBonusGold')}</span>
              <strong style="color:var(--gold)">+${info.bonusGold}${currencySuffix()}</strong>
            </div>
            <div class="loop-bonus-note">${shopLine}</div>
          </div>
          <button class="btn btn-brass" data-action="loop-banner-ok">${t('loopBannerBtn')}</button>
        </div>
      </div>
    `;
  }

  private renderTutorialHtml(): string {
    const step = this.store.tutorialStep;
    if (step === null) return '';

    const steps = [
      { title: t('tut1Title'), text: t('tut1Text') },
      { title: t('tut2Title'), text: t('tut2Text') },
      { title: t('tut3Title'), text: t('tut3Text') },
      { title: t('tut4Title'), text: t('tut4Text') },
    ];
    const cur = steps[step];
    if (!cur) return '';
    const isLast = step === steps.length - 1;
    // Позиционируем карточку подальше от подсвеченной области
    const posClass =
      step === 1
        ? 'tut-pos-away-shop'
        : step === 3
          ? 'tut-pos-upper'
          : 'tut-pos-away-pack';

    return `
      <div class="tut-backdrop"></div>
      <div class="tut-card ${posClass}" role="dialog" aria-modal="true" aria-label="${cur.title}">
        <div class="tut-head">
          <h3 class="tut-title">${cur.title}</h3>
          <span class="tut-step">${step + 1} / ${steps.length}</span>
        </div>
        <p class="tut-body">${cur.text}</p>
        <div class="tut-actions">
          <button class="btn btn-ghost" data-action="tut-skip">${t('tutSkip')}</button>
          <button class="btn btn-brass btn-sm" data-action="tut-next">
            ${isLast ? t('tutStart') : t('tutNext')}
          </button>
        </div>
      </div>
    `;
  }

  private showShopTooltip(anchor: HTMLElement, slot: PlacedItem): void {
    this.hideShopTooltip();
    this.markMergeCandidates(slot);
    const def = ITEMS[slot.defId];
    const power = scaleItemValue(slot.defId, def.baseValue, slot.level);
    let statShort = '';
    if (def.id === 'power_rune') {
      statShort = `${t('aura')} +${power}%`;
    } else if (isArmor(def.id)) {
      statShort = `+${power} ${t('armorLabel')} · ${formatStat(def.cooldown)} ${t('sec')}`;
    } else if (isHeal(def.id)) {
      statShort = `+${power} ${t('hpShort')} · ${formatStat(def.cooldown)} ${t('sec')}`;
    } else if (def.id === 'poison_staff') {
      statShort = `+${power} ${t('poisonLabel')} · ${formatStat(def.cooldown)} ${t('sec')}`;
    } else {
      statShort = `${power} ${t('dmgShort')} · ${formatStat(def.cooldown)} ${t('sec')}`;
    }

    const tip = document.createElement('div');
    tip.className = 'shop-tooltip';
    tip.innerHTML = `
      <div class="shop-tooltip-head">
        <span>${tItemName(def.id)} ${t('lvl')}${slot.level}</span>
        <span class="shop-tooltip-stat">${statShort}</span>
      </div>
      <div class="shop-tooltip-syn">${tItemSynergy(def.id)}</div>
    `;
    document.body.appendChild(tip);
    this.shopTooltipEl = tip;

    const rect = anchor.getBoundingClientRect();
    const tipRect = tip.getBoundingClientRect();
    const margin = 8;
    const left = Math.min(
      Math.max(margin, rect.left + rect.width / 2 - tipRect.width / 2),
      window.innerWidth - tipRect.width - margin,
    );
    let top = rect.top - tipRect.height - 8;
    if (top < margin) {
      top = Math.min(window.innerHeight - tipRect.height - margin, rect.bottom + 8);
    }
    top = Math.max(margin, top);
    tip.style.left = `${left}px`;
    tip.style.top = `${top}px`;
  }

  private hideShopTooltip(): void {
    if (this.shopHoldTimer !== null) {
      window.clearTimeout(this.shopHoldTimer);
      this.shopHoldTimer = null;
    }
    if (this.shopTooltipEl) {
      this.clearMergeCandidates();
      this.shopTooltipEl.remove();
      this.shopTooltipEl = null;
    }
  }

  private closeRecipes(): void {
    this.recipesOpen = false;
    this.render();
    this.root.querySelector<HTMLElement>('[data-action="open-recipes"]')?.focus();
  }

  private renderRecipesModalHtml(): string {
    if (!this.recipesOpen) return '';
    const rowsHtml = CRAFT_RECIPES.map((r) => {
      const [a, b] = r.ingredients;
      const resDef = ITEMS[r.result];
      return `
        <div class="recipe-row">
          <div class="recipe-eq">
            <div class="recipe-item">${getItemSvg(a)}<span>${tItemName(a)}</span></div>
            <span class="recipe-op">+</span>
            <div class="recipe-item">${getItemSvg(b)}<span>${tItemName(b)}</span></div>
            <span class="recipe-op">→</span>
            <div class="recipe-item is-result">${getItemSvg(r.result)}<span>${tItemName(r.result)} (${resDef.width}×${resDef.height})</span></div>
          </div>
          <div class="recipe-desc">${tItemSynergy(r.result)}</div>
        </div>
      `;
    }).join('');

    return `
      <div class="modal-overlay" data-recipes-overlay="1" role="dialog" aria-modal="true" aria-label="${t('recipesTitle')}">
        <div class="result-card recipes-modal-card">
          <header class="recipes-header">
            <h2>✦ ${t('recipesTitle')}</h2>
            <button class="btn btn-ghost" data-action="close-recipes" aria-label="${t('close')}">×</button>
          </header>
          <div class="recipe-scroll">
            <p class="result-desc">${t('recipesSub')}</p>
            <div class="recipes-list">${rowsHtml}</div>
          </div>
        </div>
      </div>
    `;
  }

  private renderItemCardHtml(item: PlacedItem, onGrid: boolean): string {
    const run = this.store.save.activeRun!;
    const def = ITEMS[item.defId];
    const stats = onGrid
      ? computeItemStats(
          item,
          run.items,
          run.gridTier,
          this.store.save.meta,
          run.wave,
          run.modifiers,
          run.heroClass,
        )
      : null;
    const valLabel =
      item.defId === 'power_rune'
        ? `+${stats ? stats.finalPower : 18 * item.level}%`
        : `${stats ? stats.finalPower : ''}`;
    const selectedClass = item.uid === this.store.selectedItemUid ? ' is-selected' : '';
    const mergedClass = item.uid === this.lastMergedUid ? ' just-merged' : '';
    const pair = run.shopSlots.some(slot => slot && canMerge(item, slot)) ||
      [...run.items, ...run.bench].some(other => other.uid !== item.uid && canMerge(item, other));
    const craftedClass = def.crafted ? ' is-crafted' : '';
    const sizeTag =
      !onGrid && (def.width > 1 || def.height > 1)
        ? `<span class="item-size-tag">${def.width}×${def.height}</span>`
        : '';

    return `
      <div class="item-card lv-${item.level}${selectedClass}${mergedClass}${craftedClass}${pair ? ' has-pair' : ''}" data-uid="${item.uid}">
        <span class="item-lv${def.width === 1 && def.height === 1 ? ' single' : ''}"><span>${t('lvl')}</span>${item.level}</span>
        ${pair ? '<span class="pair-pip" aria-hidden="true">▲</span>' : ''}
        ${sizeTag}
        ${stats?.hasSynergy ? '<span class="item-syn-pip"></span>' : ''}
        ${getItemSvg(item.defId)}
        ${valLabel ? `<span class="item-val">${valLabel}</span>` : ''}
      </div>
    `;
  }

  private renderInspectorHtml(): string {
    const run = this.store.save.activeRun;
    if (!run) return '';

    const selected =
      run.items.find((i) => i.uid === this.store.selectedItemUid) ??
      run.bench.find((i) => i.uid === this.store.selectedItemUid);

    if (!selected) {
      const hint =
        run.items.length === 0 && run.bench.length > 0
          ? t('emptyBagHint')
          : t('inspectorHint');
      return `<div class="inspector-hint">${hint}</div>`;
    }

    const def = ITEMS[selected.defId];
    const onGrid = selected.col >= 0;
    const stats = computeItemStats(
      selected,
      onGrid ? run.items : [],
      run.gridTier,
      this.store.save.meta,
      run.wave,
      run.modifiers,
      run.heroClass,
    );
    const sellPrice = getSellPrice(selected.investedGold);

    const statText =
      def.id === 'power_rune'
        ? `${t('aura')} +${stats.finalPower}%`
        : `${stats.finalPower} · ${t('cd')} ${formatStat(stats.cooldown)} ${t('sec')}${stats.critChance > 0 ? ` · ${t('crit')} ${Math.round(stats.critChance * 100)}%` : ''}`;

    return `
      <div class="inspector-head">
        <span>${tItemName(def.id)} ${t('lvl')}${selected.level} <span class="inspector-meta">${statText}</span></span>
        <span class="inspector-sell">${t('sellPrice')} ${sellPrice}${currencySuffix()}</span>
      </div>
      <div class="inspector-syn ${stats.hasSynergy ? 'is-active' : ''}">
        ${stats.hasSynergy ? `[${t('synergyActive')}] ` : ''}${tItemSynergy(def.id)}
      </div>
    `;
  }

  private onCardPointerDown(e: PointerEvent, card: HTMLElement): void {
    if (this.activeDrag) return;
    const run = this.store.save.activeRun;
    if (!run) return;
    const uid = card.dataset.uid;
    if (!uid) return;

    const item =
      run.items.find((i) => i.uid === uid) ??
      run.bench.find((i) => i.uid === uid);
    if (!item) return;

    sound.unlock();
    e.preventDefault();
    try {
      card.setPointerCapture(e.pointerId);
    } catch {
      // ignore synthetic/inactive pointer capture errors
    }

    const pointerId = e.pointerId;
    this.activeDrag = {
      uid,
      item,
      pointerId,
      startX: e.clientX,
      startY: e.clientY,
      started: false,
      ghost: null,
      sourceEl: card,
    };

    const onMove = (ev: PointerEvent) => this.onPointerMove(ev);
    const onCancel = (ev: PointerEvent) => {
      if (!this.activeDrag || ev.pointerId !== pointerId) return;
      this.cancelActiveDrag();
    };
    const cleanup = () => {
      card.removeEventListener('pointermove', onMove);
      card.removeEventListener('pointerup', onUp);
      card.removeEventListener('pointercancel', onCancel);
      card.removeEventListener('lostpointercapture', onCancel);
      try {
        if (card.hasPointerCapture(pointerId)) {
          card.releasePointerCapture(pointerId);
        }
      } catch {
        // ignore
      }
      if (this.activeDrag?.sourceEl === card) {
        this.activeDrag.sourceEl.classList.remove('dragging-source');
        this.activeDrag.ghost?.remove();
        this.activeDrag = null;
      }
      this.clearPreview();
      this.resetSellZonePreview();
      this.clearDropHighlights();
      this.clearMergeCandidates();
      if (this.dragCleanup === cleanup) {
        this.dragCleanup = null;
      }
    };
    const onUp = (ev: PointerEvent) => {
      const drag = this.activeDrag;
      if (!drag || ev.pointerId !== pointerId) return;
      const ghostRect = drag.ghost ? drag.ghost.getBoundingClientRect() : null;
      cleanup();
      this.onPointerUp(drag, ev, ghostRect);
      // A successful drop re-renders the inventory synchronously.
      if (drag.ghost && drag.sourceEl.isConnected) this.returnGhost(drag.ghost, drag.sourceEl);
    };

    this.dragCleanup = cleanup;
    card.addEventListener('pointermove', onMove);
    card.addEventListener('pointerup', onUp);
    card.addEventListener('pointercancel', onCancel);
    card.addEventListener('lostpointercapture', onCancel);
  }

  private onPointerMove(e: PointerEvent): void {
    const drag = this.activeDrag;
    if (!drag || e.pointerId !== drag.pointerId) return;

    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;

    if (!drag.started && Math.hypot(dx, dy) > 6) {
      drag.started = true;
      this.hideShopTooltip();
      sound.playPick();
      const srcRect = drag.sourceEl.getBoundingClientRect();
      drag.sourceEl.classList.add('dragging-source');
      const ghost = drag.sourceEl.cloneNode(true) as HTMLElement;
      ghost.classList.remove('dragging-source', 'is-selected');
      ghost.classList.add('drag-ghost');
      ghost.style.width = `${Math.round(srcRect.width)}px`;
      ghost.style.height = `${Math.round(srcRect.height)}px`;
      document.body.appendChild(ghost);
      drag.ghost = ghost;
      this.markMergeCandidates(drag.item);
      this.updateSellZonePreview(drag.item);
    }

    if (drag.started && drag.ghost) {
      drag.ghost.style.left = `${e.clientX}px`;
      drag.ghost.style.top = `${e.clientY}px`;
      this.highlightDropTarget(e.clientX, e.clientY, drag.item, drag.ghost.getBoundingClientRect());
    }
  }

  private isItemUnsellable(item: PlacedItem): boolean {
    const run = this.store.save.activeRun;
    if (!run) return false;
    if (run.items.length + run.bench.length !== 1) return false;
    const refund = getSellPrice(item.investedGold);
    const totalGold = run.gold + refund;
    const hasAffordableOffer = run.shopSlots.some(
      (s) => s !== null && ITEMS[s.defId].shopCost <= totalGold,
    );
    if (hasAffordableOffer) return false;
    const rerollCost = getRerollCost(
      run.rerollCount,
      this.store.save.meta.upgrades.lucky_shop ?? 0,
      run.modifiers,
    );
    return totalGold < rerollCost + MIN_ITEM_COST;
  }

  private updateSellZonePreview(item: PlacedItem): void {
    const zone = this.root.querySelector<HTMLElement>('.sell-zone');
    if (!zone) return;
    const refundEl = zone.querySelector('strong');
    if (this.isItemUnsellable(item)) {
      zone.dataset.invalid = 'true';
      if (refundEl) refundEl.textContent = '×';
    } else {
      delete zone.dataset.invalid;
      if (refundEl) refundEl.textContent = `+${getSellPrice(item.investedGold)}${currencySuffix()}`;
    }
  }

  private resetSellZonePreview(): void {
    const zone = this.root.querySelector<HTMLElement>('.sell-zone');
    if (!zone) return;
    delete zone.dataset.invalid;
    const refundEl = zone.querySelector('strong');
    if (refundEl) refundEl.textContent = '+50%';
  }

  private markMergeCandidates(dragged: PlacedItem): void {
    const run = this.store.save.activeRun;
    if (!run) return;
    const all = [...run.items, ...run.bench];
    for (const other of all) {
      if (other.uid === dragged.uid) continue;
      if (canMerge(dragged, other)) {
        const el = this.root.querySelector(`.item-card[data-uid="${other.uid}"]`);
        el?.classList.add('merge-candidate');
      } else if (canCraft(dragged, other) !== null) {
        const el = this.root.querySelector(`.item-card[data-uid="${other.uid}"]`);
        el?.classList.add('craft-candidate');
      }
    }
  }

  private clearMergeCandidates(): void {
    this.root
      .querySelectorAll('.merge-candidate, .craft-candidate')
      .forEach((el) => el.classList.remove('merge-candidate', 'craft-candidate'));
  }

  private flagMergedCard(popLabel?: string, isCraft = false): void {
    this.lastMergedUid = this.store.selectedItemUid;
    if (!this.lastMergedUid) return;
    const uid = this.lastMergedUid;
    const el = this.root.querySelector(`.item-card[data-uid="${uid}"]`) as HTMLElement | null;
    if (el) {
      el.classList.remove('just-merged');
      void el.offsetWidth;
      el.classList.add('just-merged');
      if (popLabel) {
        const pop = document.createElement('span');
        pop.className = `grid-float-pop${isCraft ? ' is-craft' : ''}`;
        pop.textContent = popLabel;
        el.appendChild(pop);
        window.setTimeout(() => pop.remove(), 860);
      }
    }
    window.setTimeout(() => {
      if (this.lastMergedUid === uid) this.lastMergedUid = null;
    }, 460);
  }

  private clearDropHighlights(): void {
    this.root
      .querySelectorAll('.drop-valid, .drop-merge, .drop-craft, .drop-sell')
      .forEach((el) => el.classList.remove('drop-valid', 'drop-merge', 'drop-craft', 'drop-sell'));
  }

  private resolveDropTarget(
    x: number,
    y: number,
    dragged: PlacedItem,
    ghostRect: DOMRect | null,
  ):
    | { kind: 'sell'; el: HTMLElement }
    | { kind: 'grid'; slot: HTMLElement; target: PlacedItem | null; mode: 'merge' | 'craft' | 'place' }
    | { kind: 'bench'; slot: HTMLElement; target: PlacedItem | null; mode: 'merge' | 'craft' | 'place' }
    | null {
    const run = this.store.save.activeRun;
    if (!run) return null;

    const els = document.elementsFromPoint(x, y);
    for (const el of els) {
      if (el instanceof HTMLElement && el.dataset.sellZone) {
        return { kind: 'sell', el };
      }
    }

    const directSlot = els.find(
      (el): el is HTMLElement => el instanceof HTMLElement && el.matches('.grid-cell,.bench-cell'),
    );

    if (directSlot) {
      if (directSlot.dataset.gridCol !== undefined && directSlot.dataset.gridRow !== undefined) {
        const c = Number(directSlot.dataset.gridCol);
        const r = Number(directSlot.dataset.gridRow);
        const directTarget = getItemAt(run.items, c, r);
        if (directTarget && directTarget.uid !== dragged.uid) {
          if (canMerge(dragged, directTarget)) {
            return { kind: 'grid', slot: directSlot, target: directTarget, mode: 'merge' };
          }
          if (canCraft(dragged, directTarget) !== null) {
            return { kind: 'grid', slot: directSlot, target: directTarget, mode: 'craft' };
          }
        }
      } else if (directSlot.dataset.benchIdx !== undefined) {
        const idx = Number(directSlot.dataset.benchIdx);
        const directTarget = run.bench[idx];
        if (directTarget && directTarget.uid !== dragged.uid) {
          if (canMerge(dragged, directTarget)) {
            return { kind: 'bench', slot: directSlot, target: directTarget, mode: 'merge' };
          }
          if (canCraft(dragged, directTarget) !== null) {
            return { kind: 'bench', slot: directSlot, target: directTarget, mode: 'craft' };
          }
        }
      }
    }

    // Check full dragged weapon bounding box against all merge/craft targets so any part of a tall/wide weapon triggers merge/craft.
    if (ghostRect && ghostRect.width > 0 && ghostRect.height > 0) {
      let best:
        | { kind: 'grid' | 'bench'; slot: HTMLElement; target: PlacedItem; mode: 'merge' | 'craft'; area: number }
        | null = null;

      const consider = (
        kind: 'grid' | 'bench',
        slot: HTMLElement,
        target: PlacedItem | undefined,
      ): void => {
        if (!target || target.uid === dragged.uid) return;
        const mode: 'merge' | 'craft' | null = canMerge(dragged, target)
          ? 'merge'
          : canCraft(dragged, target) !== null
            ? 'craft'
            : null;
        if (!mode) return;
        const rect = slot.getBoundingClientRect();
        const ix = Math.max(0, Math.min(ghostRect.right, rect.right) - Math.max(ghostRect.left, rect.left));
        const iy = Math.max(0, Math.min(ghostRect.bottom, rect.bottom) - Math.max(ghostRect.top, rect.top));
        const area = ix * iy;
        const cellArea = Math.max(1, rect.width * rect.height);
        if (area / cellArea < 0.12) return;
        if (!best || area > best.area) {
          best = { kind, slot, target, mode, area };
        }
      };

      this.root.querySelectorAll<HTMLElement>('.grid-cell').forEach((cell) => {
        const c = Number(cell.dataset.gridCol);
        const r = Number(cell.dataset.gridRow);
        consider('grid', cell, getItemAt(run.items, c, r));
      });
      this.root.querySelectorAll<HTMLElement>('.bench-cell').forEach((cell) => {
        const idx = Number(cell.dataset.benchIdx);
        consider('bench', cell, run.bench[idx]);
      });

      if (best) {
        const found = best as {
          kind: 'grid' | 'bench';
          slot: HTMLElement;
          target: PlacedItem;
          mode: 'merge' | 'craft';
        };
        return found.kind === 'grid'
          ? { kind: 'grid', slot: found.slot, target: found.target, mode: found.mode }
          : { kind: 'bench', slot: found.slot, target: found.target, mode: found.mode };
      }
    }

    if (directSlot) {
      if (directSlot.dataset.gridCol !== undefined && directSlot.dataset.gridRow !== undefined) {
        return { kind: 'grid', slot: directSlot, target: null, mode: 'place' };
      }
      if (directSlot.dataset.benchIdx !== undefined) {
        return { kind: 'bench', slot: directSlot, target: null, mode: 'place' };
      }
    }
    return null;
  }

  private highlightDropTarget(
    x: number,
    y: number,
    dragged: PlacedItem,
    ghostRect: DOMRect | null = null,
  ): void {
    this.clearDropHighlights();
    const run = this.store.save.activeRun;
    if (!run) return;

    const resolved = this.resolveDropTarget(x, y, dragged, ghostRect);
    if (!resolved) {
      this.clearPreview();
      return;
    }
    if (resolved.kind === 'sell') {
      this.clearPreview();
      resolved.el.classList.add('drop-sell');
      return;
    }

    this.previewPlacement(resolved.slot, dragged);

    if (resolved.kind === 'grid') {
      if (resolved.target && resolved.mode === 'merge') {
        for (const cell of getItemFootprint(resolved.target)) {
          this.root
            .querySelector(`.grid-cell[data-grid-col="${cell.col}"][data-grid-row="${cell.row}"]`)
            ?.classList.add('drop-merge');
        }
        return;
      }
      if (resolved.target && resolved.mode === 'craft') {
        for (const cell of getItemFootprint(resolved.target)) {
          this.root
            .querySelector(`.grid-cell[data-grid-col="${cell.col}"][data-grid-row="${cell.row}"]`)
            ?.classList.add('drop-craft');
        }
        return;
      }
      const c = Number(resolved.slot.dataset.gridCol);
      const r = Number(resolved.slot.dataset.gridRow);
      const sz = getItemSize(dragged.defId);
      const anchor = clampAnchor(c, r, sz.width, sz.height, run.gridTier);
      for (let dr = 0; dr < sz.height; dr++) {
        for (let dc = 0; dc < sz.width; dc++) {
          this.root
            .querySelector(`.grid-cell[data-grid-col="${anchor.col + dc}"][data-grid-row="${anchor.row + dr}"]`)
            ?.classList.add('drop-valid');
        }
      }
      return;
    }

    if (resolved.mode === 'merge') {
      resolved.slot.classList.add('drop-merge');
    } else if (resolved.mode === 'craft') {
      resolved.slot.classList.add('drop-craft');
    } else {
      resolved.slot.classList.add('drop-valid');
    }
  }

  private onPointerUp(
    drag: NonNullable<DomScreens['activeDrag']>,
    e: PointerEvent,
    ghostRect: DOMRect | null = null,
  ): void {
    if (!drag.started) {
      sound.playClick();
      this.store.selectItem(drag.uid);
      return;
    }

    const resolved = this.resolveDropTarget(e.clientX, e.clientY, drag.item, ghostRect);
    if (!resolved) return;
    if (resolved.kind === 'sell') {
      const res = this.store.sellItem(drag.uid);
      if (res.ok) {
        sound.playSell();
      } else {
        this.showToast(t('toastCantSellLast'));
      }
      return;
    }
    this.placeItem(drag.item, resolved.slot);
  }

  private placeItem(source: PlacedItem, slot: HTMLElement): void {
    const { uid } = source;
    const { gridCol, gridRow, benchIdx } = slot.dataset;
    const res = benchIdx === undefined
      ? this.store.dropOnGridCell(uid, Number(gridCol), Number(gridRow))
      : this.store.dropOnBenchSlot(uid, Number(benchIdx));
    if (res.crafted) {
      this.flagMergedCard('✦', true);
      sound.playCraft();
      this.showToast(`✦ ${t('toastCraft')} ${tItemName(res.crafted)}`);
      this.callbacks.onTrackGoal?.('first_craft', res.crafted, 'first_craft');
      this.callbacks.onTrackGoal?.('item_craft', res.crafted);
    } else if (res.merged) {
      const mergedLevel = this.store.save.activeRun?.items
        .concat(this.store.save.activeRun.bench)
        .find((i) => i.uid === this.store.selectedItemUid)?.level ?? 2;
      this.flagMergedCard(`${t('lvl')}${mergedLevel} ▲`);
      sound.playMerge(mergedLevel);
      this.showToast(t('toastMerge'));
      this.callbacks.onTrackGoal?.('first_merge', mergedLevel, 'first_merge');
      this.callbacks.onTrackGoal?.('item_merge', mergedLevel);
    } else if (res.changed !== false) {
      sound.playDrop(source.defId);
    }
  }

  private bindInventoryKeys(cols: number): void {
    const run = this.store.save.activeRun;
    if (!run) return;
    const selector = '.grid-cell, .bench-cell';
    const slots = Array.from(this.root.querySelectorAll<HTMLElement>(selector));
    let source: HTMLElement | null = null;
    let held: PlacedItem | null = null;
    const reset = () => {
      source?.classList.remove('key-source');
      source = null;
      held = null;
      this.clearMergeCandidates();
      this.clearPreview();
    };
    const screen = this.root.querySelector('.prep-screen')!;
    screen.addEventListener('pointerdown', reset);
    screen.addEventListener('focusout', e => {
      const next = (e as FocusEvent).relatedTarget;
      if (!(next instanceof HTMLElement && next.matches(selector))) reset();
    });
    slots.forEach((slot, index) => {
      const { gridCol, gridRow, benchIdx } = slot.dataset;
      const item = benchIdx === undefined
        ? getItemAt(run.items, Number(gridCol), Number(gridRow))
        : run.bench[Number(benchIdx)];
      const label = benchIdx === undefined
        ? `${t('slotLabel')} ${Number(gridCol) + 1}, ${Number(gridRow) + 1}`
        : `${t('beltLabel')} ${Number(benchIdx) + 1}`;
      slot.tabIndex = index === 0 ? 0 : -1;
      slot.setAttribute('role', 'button');
      slot.setAttribute('aria-label', item ? `${label} · ${tItemName(item.defId)} ${t('lvl')}${item.level}` : label);
      slot.setAttribute('aria-description', t('moveHelp'));
      slot.addEventListener('focus', () => {
        if (held) this.previewPlacement(slot, held);
        for (const other of slots) other.tabIndex = other === slot ? 0 : -1;
      });
      slot.addEventListener('keydown', e => {
        if (this.activeDrag || e.altKey || e.ctrlKey || e.metaKey) return;
        const offsets: Record<string, number> = {
          ArrowRight: 1, ArrowLeft: -1, ArrowDown: cols, ArrowUp: -cols,
        };
        if (e.key in offsets) {
          e.preventDefault();
          slots[Math.min(slots.length - 1, Math.max(0, index + offsets[e.key]))].focus();
        } else if (e.key === 'Escape') {
          reset();
        } else if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          if (e.repeat) return;
          if (!source && item) {
            source = slot;
            held = item;
            source.classList.add('key-source');
            this.markMergeCandidates(item);
            sound.playPick();
          } else if (source) {
            const picked = held;
            reset();
            if (picked && picked.uid !== item?.uid) this.placeItem(picked, slot);
            this.root.querySelectorAll<HTMLElement>(selector)[index]?.focus();
          }
        }
      });
    });
  }

  private renderBattleHud(): void {
    const run = this.store.save.activeRun;
    if (!run) return;
    const enemy = getEnemyStats(run.wave);

    const reviveModal = this.store.pendingRevive
      ? `
        <div class="modal-overlay" role="dialog" aria-modal="true" aria-label="${t('reviveTitle')}">
          <div class="result-card">
            <h2>${uiIcon('heart', true)} ${t('reviveTitle')}</h2>
            <p class="result-desc">${t('reviveDesc')}</p>
            ${
              this.callbacks.isRewardedAvailable()
                ? `<button class="btn btn-forest" data-action="revive-accept">${uiIcon('ad')} ${t('reviveBtn')}</button>`
                : ''
            }
            <button class="btn btn-ghost" data-action="revive-decline">${t('giveUpBtn')}</button>
          </div>
        </div>
      `
      : '';

    const biome = getBiomeForWave(run.wave);
    const loopNum = formatLoopNumeral(getLoopNumber(run.wave));
    this.lastTriggerTimers.clear();
    this.dockEls.clear();

    const activeItems = [...run.items].sort((a, b) => a.row - b.row || a.col - b.col);
    const dockHtml = activeItems
      .map((it) => {
        const isPassive = it.defId === 'power_rune';
        return `
          <div class="dock-item lv-${it.level}${isPassive ? ' is-passive' : ''}" data-dock-uid="${it.uid}">
            ${getItemSvg(it.defId)}
            ${it.level > 1 ? `<span class="dock-lv">${t('lvl')}${it.level}</span>` : ''}
            ${isPassive ? '' : '<div class="dock-cd-mask"></div><div class="dock-charge"></div>'}
          </div>
        `;
      })
      .join('');

    const battleInert = this.store.pendingRevive ? ' inert' : '';
    this.root.innerHTML = `
      <div class="battle-hud" style="--biome:${biome.accentColor}"${battleInert}>
        <div class="battle-banner${enemy.isBoss ? ' is-boss' : ''}">
          ${enemy.isBoss ? uiIcon('crown') : ''}
          <span>${tBiomeName(biome.id)} · ${t('loopLabel')} ${loopNum} · ${enemy.isBoss ? t('boss') : t('wave')} ${run.wave}</span>
          ${waveTrail(run.wave)}
        </div>
        <div class="prep-header-right">
          <span class="battle-clock"></span>
          <button class="btn btn-sm interactive" data-action="speed">
            ${t('speed')} ×${run.speedMult}
          </button>
          <button class="btn btn-ghost interactive" data-action="toggle-mute" aria-label="${t('soundLabel')}">
            ${uiIcon(sound.isMuted() ? 'sound_off' : 'sound_on')}
          </button>
        </div>
      </div>
      ${dockHtml ? `<div class="battle-dock${activeItems.length <= 6 ? ' compact-loadout' : ''}" style="--count:${activeItems.length};--biome:${biome.accentColor}"${battleInert}>${dockHtml}</div>` : ''}
      ${reviveModal}
    `;

    this.battleClock = this.root.querySelector('.battle-clock');
    this.root.querySelectorAll<HTMLElement>('.dock-item[data-dock-uid]').forEach((tile) => {
      const uid = tile.dataset.dockUid;
      if (uid) {
        tile.addEventListener('animationend', (event) => {
          if (event.animationName === 'dockFire') tile.classList.remove('is-firing');
        });
        this.dockEls.set(uid, { tile, mask: tile.querySelector('.dock-cd-mask'), charge: tile.querySelector('.dock-charge') });
      }
    });

    this.root.querySelector('[data-action="speed"]')?.addEventListener('click', () => {
      sound.playClick();
      this.callbacks.onToggleSpeed();
    });
    this.root.querySelector('[data-action="toggle-mute"]')?.addEventListener('click', () => {
      const muted = sound.toggleMute();
      this.callbacks.onMuteChanged(muted);
      this.render();
    });
    this.root.querySelector('[data-action="revive-accept"]')?.addEventListener('click', () => {
      sound.playClick();
      this.callbacks.onRewardedRevive();
    });
    this.root.querySelector('[data-action="revive-decline"]')?.addEventListener('click', () => {
      sound.playClick();
      this.callbacks.onDeclineRevive();
    });
  }

  public updateBattleDock(sim: BattleSimulation, simInterp = 0): void {
    if (this.store.screen !== 'BATTLE' || this.store.pendingRevive) return;
    if (this.battleClock) {
      const fatigue = sim.elapsed >= FATIGUE_START_SECONDS;
      const label = `${formatStat(sim.elapsed, 1)} ${t('sec')}${fatigue ? ' · ' + t('fatigue') : ''}`;
      if (label !== this.battleClock.textContent) {
        this.battleClock.textContent = label;
        this.battleClock.classList.toggle('fatigue', fatigue);
      }
    }
    const activeInterp = sim.outcome === 'ongoing' ? simInterp : 0;
    for (const tr of sim.player.triggers) {
      const ref = this.dockEls.get(tr.sourceUid);
      if (!ref) continue;
      if (ref.mask && ref.charge && tr.cooldown > 0) {
        const remaining = Math.max(0, Math.min(1, 1 - (tr.timer + activeInterp) / tr.cooldown));
        ref.charge.style.transform = `scaleX(${(1 - remaining).toFixed(3)})`;
        ref.mask.style.transform = `scaleY(${remaining.toFixed(3)})`;
      }
      const prev = this.lastTriggerTimers.get(tr.sourceUid);
      if (prev === undefined) {
        // Leave a gap between pulses even at double speed. Speed changes rebuild the dock.
        const speed = this.store.save.activeRun?.speedMult ?? 1;
        ref.tile.style.setProperty('--pulse-time', Math.min(360, 750 * tr.cooldown / speed) + 'ms');
      } else if (tr.timer < prev - 0.01) {
        // A slow frame can still deliver two triggers closer together.
        if (ref.tile.classList.contains('is-firing')) {
          const pulse = ref.tile.getAnimations().find(a => 'animationName' in a && a.animationName === 'dockFire');
          if (pulse) pulse.currentTime = 0;
        } else {
          ref.tile.classList.add('is-firing');
        }
      }
      this.lastTriggerTimers.set(tr.sourceUid, tr.timer);
    }
  }

  private renderResult(): void {
    const res = this.store.lastResult;
    if (!res) {
      this.callbacks.onBackToMenu();
      return;
    }

    const totalCrystals = res.doubledCrystals ? res.baseCrystals * 2 : res.baseCrystals;
    const canDouble =
      !res.doubledCrystals && res.baseCrystals > 0 && this.callbacks.isRewardedAvailable();
    const loopNum = formatLoopNumeral(res.reachedLoop);
    const completedLoopHero = res.completedLoops > 0;

    this.root.innerHTML = `
      <div class="result-screen">
        <div class="result-card">
          <div class="result-utility">${this.renderUtilityButtons()}</div>
          <h2 class="${completedLoopHero ? '' : 'is-defeat'}">
            ${completedLoopHero ? uiIcon('trophy', true) : uiIcon('skull', true)}
            ${completedLoopHero ? t('loopClearedTitle') : t('defeatTitle')}
          </h2>
          <p class="result-desc">
            ${t('reachedWave')} ${res.reachedWave} (${t('loopLabel')} ${loopNum})
            ${res.isNewBest ? ` · ${t('newBest')}` : ''}
          </p>
          <div class="result-stats">
            <div class="result-stat">${t('clearedWaves')}<strong>${res.clearedWaves}</strong></div>
            <div class="result-stat">${t('crystals')}<strong style="color:var(--shard)">${uiIcon('shard', true)} +${totalCrystals}</strong></div>
          </div>
          ${
            canDouble
              ? `<button class="btn btn-forest" data-action="double-crystals">${uiIcon('ad')} ${t('doubleCrystals')} (+${res.baseCrystals})</button>`
              : ''
          }
          <button class="btn btn-primary" data-action="play-again">${uiIcon('swords')} ${t('playAgain')}</button>
          <button class="btn btn-ghost" data-action="to-menu">${t('toMenu')}</button>
        </div>
      </div>
    `;

    this.bindUtilityButtons();
    this.root.querySelector('[data-action="double-crystals"]')?.addEventListener('click', () => {
      sound.playClick();
      this.callbacks.onRewardedDoubleCrystals();
    });
    this.root.querySelector('[data-action="play-again"]')?.addEventListener('click', () => {
      sound.playClick();
      this.callbacks.onStartNewRun();
    });
    this.root.querySelector('[data-action="to-menu"]')?.addEventListener('click', () => {
      sound.playClick();
      this.callbacks.onBackToMenu();
    });
  }
}
