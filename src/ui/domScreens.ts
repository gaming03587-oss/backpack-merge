import { formatLoopNumeral, getBiomeForWave, getLoopNumber } from '../config/biomes';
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
import { ITEMS } from '../config/items';
import {
  MODIFIERS,
  MODIFIER_ORDER,
  aggregateModifiers,
  getModifierCount,
} from '../config/modifiers';
import {
  getLang,
  t,
  tBiomeName,
  tEnemyName,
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
import type { LeaderboardEntry } from '../platform/gamepush';
import { canMerge, computeItemStats, getOrthogonalInfo } from '../systems/grid';
import type { ItemId, ModifierId, PlacedItem } from '../types';

type UiIconName =
  | 'coin'
  | 'shard'
  | 'heart'
  | 'heart_empty'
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
  | 'skull';

export function uiIcon(name: UiIconName, large = false): string {
  const cls = large ? 'ui-ico ui-ico-lg' : 'ui-ico';
  switch (name) {
    case 'coin':
      return `<svg class="${cls}" viewBox="0 0 20 20"><circle cx="10" cy="10" r="8" fill="#e5b54f" stroke="#9e7322" stroke-width="1.6"/><circle cx="10" cy="10" r="4.5" fill="none" stroke="#9e7322" stroke-width="1.2"/></svg>`;
    case 'shard':
      return `<svg class="${cls}" viewBox="0 0 20 20"><polygon points="10,2 16,9 10,18 4,9" fill="#6fb3d2" stroke="#b9e2f5" stroke-width="1.2"/><polygon points="10,2 13,9 10,18" fill="#4b8dab" opacity="0.55"/></svg>`;
    case 'heart':
      return `<svg class="${cls}" viewBox="0 0 20 20"><path d="M10 17.2S3 12.6 3 7.3A3.9 3.9 0 0 1 10 4.9a3.9 3.9 0 0 1 7 2.4c0 5.3-7 9.9-7 9.9z" fill="currentColor"/></svg>`;
    case 'heart_empty':
      return `<svg class="${cls}" viewBox="0 0 20 20"><path d="M10 17.2S3 12.6 3 7.3A3.9 3.9 0 0 1 10 4.9a3.9 3.9 0 0 1 7 2.4c0 5.3-7 9.9-7 9.9z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>`;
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
  }
}

export function getItemSvg(defId: ItemId): string {
  switch (defId) {
    case 'sword':
      return `<svg class="item-svg" viewBox="0 0 64 64">
        <polygon points="52,10 46,11 21,36 28,43 53,18" fill="#d9e0e8" stroke="#1a120b" stroke-width="2" stroke-linejoin="round"/>
        <polygon points="52,10 53,18 28,43 25,40" fill="#9aa7b8"/>
        <path d="M16 33l15 15-3.5 3.5-15-15z" fill="#d9a441" stroke="#1a120b" stroke-width="1.8" stroke-linejoin="round"/>
        <path d="M18 46l-7 7" stroke="#1a120b" stroke-width="9" stroke-linecap="round"/>
        <path d="M18 46l-7 7" stroke="#6e4726" stroke-width="5.5" stroke-linecap="round"/>
        <circle cx="10" cy="54" r="3.2" fill="#d9a441" stroke="#1a120b" stroke-width="1.6"/>
      </svg>`;
    case 'dagger':
      return `<svg class="item-svg" viewBox="0 0 64 64">
        <polygon points="48,14 40,17 24,35 30,41 47,24" fill="#cfdbe6" stroke="#1a120b" stroke-width="2" stroke-linejoin="round"/>
        <polygon points="48,14 47,24 30,41 27,38" fill="#8b9dad"/>
        <path d="M21 35l9 9" stroke="#1a120b" stroke-width="8" stroke-linecap="round"/>
        <path d="M21 35l9 9" stroke="#c99636" stroke-width="4.5" stroke-linecap="round"/>
        <path d="M22 42l-8 8" stroke="#1a120b" stroke-width="8.5" stroke-linecap="round"/>
        <path d="M22 42l-8 8" stroke="#593a22" stroke-width="5" stroke-linecap="round"/>
      </svg>`;
    case 'axe':
      return `<svg class="item-svg" viewBox="0 0 64 64">
        <path d="M16 52L45 14" stroke="#1a120b" stroke-width="9" stroke-linecap="round"/>
        <path d="M16 52L45 14" stroke="#7a4f2b" stroke-width="5.5" stroke-linecap="round"/>
        <path d="M35 14c12 1 19 9 18 19-8-2-15-5-21-12l3-7z" fill="#cfd8e3" stroke="#1a120b" stroke-width="2" stroke-linejoin="round"/>
        <path d="M49 23c2 3 3 7 4 10-4-1-8-3-12-6l8-4z" fill="#95a3b3"/>
        <path d="M33 21c-6 3-11 3-15 0 3-6 8-9 16-8l-1 8z" fill="#8e9cab" stroke="#1a120b" stroke-width="1.8" stroke-linejoin="round"/>
      </svg>`;
    case 'shield':
      return `<svg class="item-svg" viewBox="0 0 64 64">
        <path d="M32 8L13 15v17c0 13 8 22 19 26 11-4 19-13 19-26V15L32 8z" fill="#426b94" stroke="#c7d3e0" stroke-width="3"/>
        <path d="M32 8v50c11-4 19-13 19-26V15L32 8z" fill="#2e4f70" opacity="0.6"/>
        <circle cx="32" cy="30" r="6" fill="#d9a441" stroke="#f2d28b" stroke-width="1.5"/>
      </svg>`;
    case 'potion':
      return `<svg class="item-svg" viewBox="0 0 64 64">
        <rect x="26" y="9" width="12" height="7" rx="2" fill="#b5834d"/>
        <path d="M25 16h14v5l9 16c3 6-1 15-9 15H25c-8 0-12-9-9-15l9-16v-5z" fill="#b83737" stroke="#e8c8c8" stroke-width="2.4"/>
        <path d="M21 37h22c2 5-1 12-7 12H27c-6 0-8-7-6-12z" fill="#e04f4f"/>
        <circle cx="26" cy="39" r="2.5" fill="#ffb8b8"/>
      </svg>`;
    case 'poison_staff':
      return `<svg class="item-svg" viewBox="0 0 64 64">
        <path d="M16 54L41 21" stroke="#6b4628" stroke-width="5.5" stroke-linecap="round"/>
        <path d="M36 22c-2-6 3-13 10-12 6 1 9 8 5 14-3 4-9 4-15-2z" fill="#4ca854" stroke="#b9f0be" stroke-width="2.2"/>
        <circle cx="45" cy="15" r="2.5" fill="#d8ffdc"/>
      </svg>`;
    case 'bow':
      return `<svg class="item-svg" viewBox="0 0 64 64">
        <path d="M19 11c21 5 28 36 8 43" fill="none" stroke="#1a120b" stroke-width="8.5" stroke-linecap="round"/>
        <path d="M19 11c21 5 28 36 8 43" fill="none" stroke="#9e6734" stroke-width="5" stroke-linecap="round"/>
        <line x1="19" y1="11" x2="27" y2="54" stroke="#d8cfc0" stroke-width="1.8"/>
        <line x1="14" y1="34" x2="50" y2="25" stroke="#1a120b" stroke-width="5.8" stroke-linecap="round"/>
        <line x1="14" y1="34" x2="50" y2="25" stroke="#d9a441" stroke-width="3" stroke-linecap="round"/>
        <polygon points="53,24 46,22 48,29" fill="#d9e0e8" stroke="#1a120b" stroke-width="1.5" stroke-linejoin="round"/>
      </svg>`;
    case 'power_rune':
      return `<svg class="item-svg" viewBox="0 0 64 64">
        <polygon points="32,7 51,24 45,53 19,53 13,24" fill="#4f3961" stroke="#bda0d6" stroke-width="2.5"/>
        <path d="M32 17v28M23 26l9-9 9 9M24 38l8 7 8-7" fill="none" stroke="#e5b54f" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>`;
  }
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
  hasRewardedAds?: () => boolean;
  hasLeaderboard?: () => boolean;
}

const MIN_ITEM_COST = Math.min(...Object.values(ITEMS).map((i) => i.shopCost));

function menuCrestSvg(): string {
  return `<svg class="menu-crest" viewBox="0 0 112 92" aria-hidden="true">
    <defs>
      <radialGradient id="crestGlow" cx="50%" cy="54%" r="50%">
        <stop offset="0%" stop-color="#e5b54f" stop-opacity="0.34"/>
        <stop offset="100%" stop-color="#e5b54f" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="crestLeather" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#8a5429"/>
        <stop offset="100%" stop-color="#4e2c14"/>
      </linearGradient>
    </defs>
    <circle cx="56" cy="48" r="44" fill="url(#crestGlow)"/>
    <g transform="rotate(-36 56 48)">
      <polygon points="56,10 61,18 60,54 52,54 51,18" fill="#d9e0e8" stroke="#1a120b" stroke-width="2" stroke-linejoin="round"/>
      <polygon points="56,10 60,54 56,54" fill="#9aa7b8"/>
    </g>
    <g transform="rotate(36 56 48)">
      <polygon points="56,10 61,18 60,54 52,54 51,18" fill="#d9e0e8" stroke="#1a120b" stroke-width="2" stroke-linejoin="round"/>
      <polygon points="56,10 60,54 56,54" fill="#9aa7b8"/>
    </g>
    <path d="M56 16L86 26v20c0 16-12 28-30 34-18-6-30-18-30-34V26L56 16z" fill="rgba(42,30,20,0.94)" stroke="#e5b54f" stroke-width="2.4" stroke-linejoin="round"/>
    <path d="M36 37h40a7 7 0 0 1 7 7v19a8 8 0 0 1-8 8H37a8 8 0 0 1-8-8V44a7 7 0 0 1 7-7z" fill="url(#crestLeather)" stroke="#1a120b" stroke-width="2.4"/>
    <path d="M44 37v-6a12 12 0 0 1 24 0v6" fill="none" stroke="#c99636" stroke-width="4" stroke-linecap="round"/>
    <path d="M29 50h54" stroke="#1a120b" stroke-width="2.2"/>
    <path d="M29 50h54" stroke="#d9a441" stroke-width="1.2" opacity="0.65"/>
    <rect x="50" y="46" width="12" height="13" rx="2.5" fill="#e5b54f" stroke="#1a120b" stroke-width="2"/>
    <circle cx="56" cy="52.5" r="2" fill="#4e2c14"/>
  </svg>`;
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

  private readonly onWindowBlur = (): void => {
    this.cancelActiveDrag();
  };

  private readonly onWindowKeydown = (e: KeyboardEvent): void => {
    if (e.key === 'Escape') {
      if (this.leaderboardOpen && this.store.screen === 'MENU') {
        sound.playClick();
        this.leaderboardOpen = false;
        this.render();
      } else if (this.store.tutorialStep !== null && this.store.screen === 'PREP') {
        sound.playClick();
        this.store.skipTutorial();
      }
    }
  };

  private hasRewardedAds(): boolean {
    return this.callbacks.hasRewardedAds ? this.callbacks.hasRewardedAds() : true;
  }

  private hasLeaderboard(): boolean {
    return this.callbacks.hasLeaderboard ? this.callbacks.hasLeaderboard() : true;
  }

  private pulseItemPop(uid: string | null | undefined): void {
    if (!uid) return;
    const el = this.root.querySelector<HTMLElement>(`.item-card[data-uid="${uid}"]`);
    if (el) {
      el.classList.add('pop-in');
    }
  }

  constructor(root: HTMLElement, store: GameStore, callbacks: DomUiCallbacks) {
    this.root = root;
    this.store = store;
    this.callbacks = callbacks;
    window.addEventListener('blur', this.onWindowBlur);
    window.addEventListener('keydown', this.onWindowKeydown);
  }

  public dispose(): void {
    this.cancelActiveDrag();
    this.hideShopTooltip();
    window.removeEventListener('blur', this.onWindowBlur);
    window.removeEventListener('keydown', this.onWindowKeydown);
  }

  private cancelActiveDrag(): void {
    if (this.dragCleanup) {
      this.dragCleanup();
      return;
    }
    if (this.activeDrag) {
      this.activeDrag.sourceEl.classList.remove('dragging-source');
      this.activeDrag.ghost?.remove();
      this.activeDrag = null;
    }
    this.clearDropHighlights();
  }

  public showToast(text: string): void {
    document.querySelectorAll('.toast').forEach((n) => n.remove());
    const el = document.createElement('div');
    el.className = 'toast';
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    el.textContent = text;
    document.body.appendChild(el);
    window.setTimeout(() => el.remove(), 2500);
  }

  public render(): void {
    this.cancelActiveDrag();
    this.hideShopTooltip();
    const wave = this.store.save.activeRun?.wave ?? 1;
    const biome = getBiomeForWave(wave);
    document.body.className = biome.cssClass;
    const screen = this.store.screen;
    this.root.classList.toggle('battle-mode', screen === 'BATTLE' && !this.store.pendingRevive);

    if (screen === 'MENU') {
      this.renderMenu();
    } else if (screen === 'PREP') {
      this.renderPrep();
    } else if (screen === 'BATTLE') {
      this.renderBattleHud();
    } else if (screen === 'RESULT') {
      this.renderResult();
    }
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
      sound.toggleMute();
      this.render();
    });
    this.root.querySelector('[data-action="toggle-lang"]')?.addEventListener('click', () => {
      sound.playClick();
      toggleLang();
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

      return `
        <div class="upgrade-row">
          <div class="upgrade-info">
            <div class="upgrade-name">
              <span>${tUpgradeName(id)}</span>
              <span class="upgrade-lvl">${t('lvl')} ${lvl}/${def.maxLevel}</span>
            </div>
            <div class="upgrade-desc">${tUpgradeDesc(id, lvl)}</div>
          </div>
          <button class="btn btn-sm ${canBuy ? 'btn-forest' : ''}" data-upgrade="${id}" ${canBuy ? '' : 'disabled'}>
            ${isMax ? t('max') : `${uiIcon('shard')} ${cost}`}
          </button>
        </div>
      `;
    }).join('');

    const showLbBtn = this.hasLeaderboard();
    const inertAttr = this.leaderboardOpen ? ' inert' : '';
    this.root.innerHTML = `
      <div class="menu-screen">
        <div class="menu-topbar"${inertAttr}>
          <div class="menu-ledger">
            <span class="ledger-item">${uiIcon('trophy')} ${t('bestRecord')}: <strong>${t('wave')} ${meta.bestWave}</strong></span>
          </div>
          <div class="menu-top-controls">
            ${
              showLbBtn
                ? `<button class="btn btn-ghost interactive" data-action="open-leaderboard" aria-label="${t('lbTitle')}">${uiIcon('trophy')}</button>`
                : ''
            }
            ${this.renderUtilityButtons()}
          </div>
        </div>

        <div class="menu-hero"${inertAttr}>
          ${menuCrestSvg()}
          <h1 class="menu-title">Backpack <span>Merge</span></h1>
          <p class="menu-subtitle">${t('subtitle')}</p>
        </div>

        <div class="menu-actions"${inertAttr}>
          ${
            activeRun
              ? `<button class="btn btn-brass" data-action="continue">${t('continueRun')} · ${t('wave')} ${activeRun.wave}</button>`
              : ''
          }
          <button class="btn btn-primary" data-action="new-run">${uiIcon('swords')} ${t('newRun')}</button>
        </div>

        <div class="forge-section"${inertAttr}>
          <div class="forge-header">
            <h2 class="forge-title">${t('upgradesTitle')}</h2>
            <span class="forge-shards">${uiIcon('shard')} ${meta.crystals}</span>
          </div>
          <div class="upgrade-list">${upgradesHtml}</div>
        </div>
        ${this.renderLeaderboardModalHtml()}
      </div>
    `;

    this.bindUtilityButtons();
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
      this.callbacks.onStartNewRun();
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

  private renderPrep(): void {
    const run = this.store.save.activeRun;
    if (!run) return;

    const meta = this.store.save.meta;
    const { cols, rows } = getGridDims(run.gridTier);
    const enemy = getEnemyStats(run.wave);
    const enemyName = tEnemyName(run.wave, enemy.isBoss);
    const playerMaxHp = getPlayerMaxHp(meta, run.wave, run.modifiers);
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
        litCoords.add(`${n.col},${n.row}`);
      }
    }

    const ownedItems = [...run.items, ...run.bench];
    const hasMatchingOwned = (defId: ItemId, level: number, excludeUid?: string): boolean =>
      level < 5 &&
      ownedItems.some((o) => o.uid !== excludeUid && o.defId === defId && o.level === level);

    let cellsHtml = '';
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const item = run.items.find((i) => i.col === c && i.row === r);
        const cardHtml = item
          ? this.renderItemCardHtml(item, true, hasMatchingOwned(item.defId, item.level, item.uid))
          : '';
        const litClass = litCoords.has(`${c},${r}`) ? ' synergy-lit' : '';
        cellsHtml += `<div class="grid-cell${litClass}" data-grid-col="${c}" data-grid-row="${r}">${cardHtml}</div>`;
      }
    }

    let benchHtml = '';
    for (let i = 0; i < BENCH_MAX_SLOTS; i++) {
      const item = run.bench[i];
      const cardHtml = item
        ? this.renderItemCardHtml(item, false, hasMatchingOwned(item.defId, item.level, item.uid))
        : '';
      benchHtml += `<div class="bench-cell" data-bench-idx="${i}">${cardHtml}</div>`;
    }

    const shopHtml = run.shopSlots
      .map((slot, idx) => {
        if (!slot) {
          return `<button class="shop-card is-empty" disabled><span class="shop-card-name">${t('sold')}</span></button>`;
        }
        const def = ITEMS[slot.defId];
        const canAfford = run.gold >= def.shopCost;
        const lvClass = slot.level >= 2 ? ` lv-${slot.level}` : '';
        const hasMatch = hasMatchingOwned(slot.defId, slot.level);
        const matchClass = hasMatch ? ' has-match' : '';
        const power = scaleItemValue(slot.defId, def.baseValue, slot.level);
        const microStat =
          def.id === 'power_rune'
            ? `+${power}%`
            : `${power} · ${def.cooldown}${t('sec')}`;
        return `
          <button class="shop-card${lvClass}${matchClass} ${canAfford ? '' : 'cant-afford'}" data-buy-slot="${idx}" aria-label="${tItemName(slot.defId)} ${t('lvl')} ${slot.level}, ${def.shopCost}g">
            <span class="shop-card-lv lv-${slot.level}">L${slot.level}</span>
            ${hasMatch ? `<span class="shop-card-match">${t('badgeMerge')}</span>` : ''}
            <div class="shop-card-icon">${getItemSvg(slot.defId)}</div>
            <div class="shop-card-name">${tItemName(slot.defId)}</div>
            <div class="shop-card-stat">${microStat}</div>
            <div class="shop-card-price">${uiIcon('coin')} ${def.shopCost}g</div>
          </button>
        `;
      })
      .join('');

    const rewardedAvail = this.hasRewardedAds();
    const canAdReroll = rewardedAvail && this.store.canUseAdReroll();
    const canAdGold = rewardedAvail && this.store.canUseAdGold();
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
      heartsHtml += `<span class="${alive ? '' : 'heart-lost'}">${uiIcon(alive ? 'heart' : 'heart_empty')}</span>`;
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

    const hasPrepModal = Boolean(
      this.store.loopBanner || (run.pendingModifiers && run.pendingModifiers.length > 0),
    );
    const prepInertAttr = hasPrepModal ? ' inert' : '';
    const emptyBag = run.items.length === 0;

    this.root.innerHTML = `
      <div class="prep-screen">
        <header class="prep-header"${prepInertAttr}>
          <div class="prep-header-left">
            <span class="wave-heading ${enemy.isBoss ? 'is-boss' : ''}">
              ${enemy.isBoss ? uiIcon('crown') : ''}
              ${enemy.isBoss ? t('boss') : t('wave')} ${run.wave}
            </span>
            <span class="biome-tag">${tBiomeName(biome.id)} · ${t('loopLabel')} ${loopNum}</span>
            <div class="hero-vitals">
              <span class="vitals-hearts">${heartsHtml}</span>
              <span class="vitals-hp">${uiIcon('shield_hp')} ${playerMaxHp} ${t('hpShort')}</span>
            </div>
          </div>
          <div class="prep-header-right">
            ${this.renderUtilityButtons()}
            <button class="btn btn-ghost" data-action="menu">${t('menu')}</button>
          </div>
        </header>

        <div class="prep-layout"${prepInertAttr}>
          <div class="prep-left">
            <div class="pack-stage">
              <div class="backpack-grid${tutPackLit}" style="grid-template-columns: repeat(${cols}, 1fr);">
                ${cellsHtml}
              </div>
            </div>

            <div class="bench-row${tutBenchLit}">
              <div class="bench-slots">${benchHtml}</div>
              <div class="sell-zone" data-sell-zone="1">
                <span class="sell-zone-label">${uiIcon('pouch')}<span>${t('sell')}</span></span>
                <strong>+50%</strong>
              </div>
            </div>

            <div class="inspector-bar">${this.renderInspectorHtml()}</div>
            ${activeModsHtml}
          </div>

          <div class="prep-right">
            <div class="foe-strip">
              <span class="foe-name">${t('enemy')}: <strong>${enemyName}</strong></span>
              <span class="foe-stats">
                <span>${enemy.maxHp} ${t('hpShort')}</span>
                <span>·</span>
                <span>${enemy.attack} ${t('dmgShort')}/${enemy.cooldown}${t('sec')}</span>
                <span>·</span>
                <span class="foe-stat-gold">+${enemy.goldReward + modGoldBonus}g</span>
              </span>
            </div>

            <section class="shop-panel${tutShopLit}">
              <div class="shop-header">
                <div class="shop-title-group">
                  <span class="shop-title">${t('shopTitle')}</span>
                  ${adChipsHtml}
                </div>
                <div class="purse-badge">${uiIcon('coin', true)} ${run.gold}g</div>
              </div>

              <div class="shop-slots">${shopHtml}</div>

              <div class="shop-actions">
                <button class="btn btn-sm" data-action="reroll" ${run.gold < rerollCost ? 'disabled' : ''}>
                  ${uiIcon('reroll')} ${rerollCost === 0 ? t('free') : `${rerollCost}g`}
                </button>
                <button class="btn btn-sm" data-action="expand" ${expandCost === null || run.gold < expandCost ? 'disabled' : ''}>
                  ${uiIcon('pack')} ${expandCost === null ? t('expandMax') : `${t('expandGrid')} ${expandCost}g`}
                </button>
                <button class="btn btn-primary${emptyBag ? ' btn-muted' : ''}" data-action="battle"${emptyBag ? ' aria-disabled="true"' : ''}>
                  ${uiIcon('swords')} ${t('toBattle')}
                </button>
              </div>
            </section>
          </div>
        </div>
        ${tutorialHtml}
        ${loopBannerHtml}
        ${modifierModalHtml}
      </div>
    `;

    this.bindUtilityButtons();
    this.root.querySelector('[data-action="menu"]')?.addEventListener('click', () => {
      sound.playClick();
      this.callbacks.onBackToMenu();
    });
    this.root.querySelector('[data-action="reroll"]')?.addEventListener('click', () => {
      const res = this.store.reroll();
      if (res.ok) sound.playReroll();
      else this.showToast(t('toastNoGold'));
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
        const prevUids = new Set([...run.items, ...run.bench].map((it) => it.uid));
        const res = this.store.buyFromShop(idx);
        if (res.ok) {
          sound.playBuy();
          const curRun = this.store.save.activeRun;
          if (curRun) {
            const added = [...curRun.items, ...curRun.bench].find((it) => !prevUids.has(it.uid));
            this.pulseItemPop(added?.uid);
          }
        } else {
          this.showToast(res.code === 'full' ? t('toastFull') : t('toastNoGold'));
        }
      });
    });

    this.root.querySelectorAll<HTMLElement>('.item-card[data-uid]').forEach((card) => {
      card.addEventListener('pointerdown', (e) => this.onCardPointerDown(e, card));
      card.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          const uid = card.dataset.uid;
          if (uid) {
            sound.playClick();
            this.store.selectItem(uid);
          }
        }
      });
    });

    this.root.querySelector('[data-action="tut-next"]')?.addEventListener('click', () => {
      sound.playClick();
      this.store.nextTutorialStep();
    });
    this.root.querySelector('[data-action="tut-skip"]')?.addEventListener('click', () => {
      sound.playClick();
      this.store.skipTutorial();
    });
    this.root.querySelector('[data-action="loop-banner-ok"]')?.addEventListener('click', () => {
      sound.playClick();
      this.store.dismissLoopBanner();
    });
    this.root.querySelectorAll<HTMLButtonElement>('[data-pick-mod]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.pickMod as ModifierId;
        if (this.store.pickModifier(id)) {
          sound.playMerge();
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
          <button type="button" class="mod-chip" data-mod-chip="${id}" data-mod-stacks="${stacks}" style="--mod-accent: ${MODIFIERS[id].accent}" aria-label="${tModifierName(id)}">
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
              <strong style="color:var(--gold)">+${info.bonusGold}g · ♥ ${START_LIVES}/${START_LIVES}</strong>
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
    const def = ITEMS[slot.defId];
    const power = scaleItemValue(slot.defId, def.baseValue, slot.level);
    let statShort = '';
    if (def.id === 'power_rune') {
      statShort = `${t('aura')} +${power}%`;
    } else if (def.id === 'shield') {
      statShort = `+${power} ${t('armorLabel')} · ${def.cooldown}${t('sec')}`;
    } else if (def.id === 'potion') {
      statShort = `+${power} ${t('hpShort')} · ${def.cooldown}${t('sec')}`;
    } else if (def.id === 'poison_staff') {
      statShort = `+${power} ${t('poisonLabel')} · ${def.cooldown}${t('sec')}`;
    } else {
      statShort = `${power} ${t('dmgShort')} · ${def.cooldown}${t('sec')}`;
    }

    const tip = document.createElement('div');
    tip.className = 'shop-tooltip';
    tip.innerHTML = `
      <div class="shop-tooltip-head">
        <span>${tItemName(def.id)} L${slot.level}</span>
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
      this.shopTooltipEl.remove();
      this.shopTooltipEl = null;
    }
  }

  private renderItemCardHtml(item: PlacedItem, onGrid: boolean, mergeReady: boolean): string {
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
        )
      : null;
    const valLabel =
      item.defId === 'power_rune'
        ? `+${stats ? stats.finalPower : 18 * item.level}%`
        : `${stats ? stats.finalPower : ''}`;
    const selectedClass = item.uid === this.store.selectedItemUid ? ' is-selected' : '';
    const mergeClass = mergeReady ? ' can-merge' : '';
    const label = `${tItemName(item.defId)} ${t('lvl')} ${item.level}`;

    return `
      <div class="item-card lv-${item.level}${selectedClass}${mergeClass}" data-uid="${item.uid}" tabindex="0" role="button" aria-label="${label}" title="${label}">
        <span class="item-lv">L${item.level}</span>
        ${stats?.hasSynergy ? `<span class="item-syn-pip" title="${t('synergyActive')}"></span>` : ''}
        ${getItemSvg(item.defId)}
        ${valLabel ? `<span class="item-val cat-${def.category}">${valLabel}</span>` : ''}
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
    );
    const sellPrice = getSellPrice(selected.investedGold);

    let statUnit = t('statDmgShort');
    if (def.id === 'shield') statUnit = t('statArmorShort');
    else if (def.id === 'potion') statUnit = t('statHealShort');
    else if (def.id === 'poison_staff') statUnit = t('statPoisonShort');

    const statText =
      def.id === 'power_rune'
        ? `${t('aura')} +${stats.finalPower}%`
        : `${stats.finalPower} ${statUnit} · ${t('cd')} ${stats.cooldown}${t('sec')}${stats.critChance > 0 ? ` · ${t('crit')} ${Math.round(stats.critChance * 100)}%` : ''}`;

    return `
      <div class="inspector-head">
        <span>${tItemName(def.id)} ${t('lvl')} ${selected.level} <span class="inspector-meta">${statText}</span></span>
        <span class="inspector-sell">${t('sellPrice')} ${sellPrice}g</span>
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
      this.resetSellZonePreview();
      this.clearDropHighlights();
      if (this.dragCleanup === cleanup) {
        this.dragCleanup = null;
      }
    };
    const onUp = (ev: PointerEvent) => {
      const drag = this.activeDrag;
      if (!drag || ev.pointerId !== pointerId) return;
      cleanup();
      this.onPointerUp(drag, ev);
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
      sound.playPick();
      const rect = drag.sourceEl.getBoundingClientRect();
      drag.sourceEl.classList.add('dragging-source');
      const ghost = drag.sourceEl.cloneNode(true) as HTMLElement;
      ghost.classList.remove('dragging-source', 'is-selected', 'can-merge', 'pop-in');
      ghost.classList.add('drag-ghost');
      ghost.style.width = `${Math.max(36, rect.width)}px`;
      ghost.style.height = `${Math.max(36, rect.height)}px`;
      document.body.appendChild(ghost);
      drag.ghost = ghost;
      this.updateSellZonePreview(drag.item);
    }

    if (drag.started && drag.ghost) {
      drag.ghost.style.left = `${e.clientX}px`;
      drag.ghost.style.top = `${e.clientY}px`;
      this.highlightDropTarget(e.clientX, e.clientY, drag.item);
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
    const invalid = this.isItemUnsellable(item);
    if (invalid) {
      zone.dataset.invalid = 'true';
      if (refundEl) refundEl.textContent = '×';
    } else {
      delete zone.dataset.invalid;
      if (refundEl) refundEl.textContent = `+${getSellPrice(item.investedGold)}g`;
    }
  }

  private resetSellZonePreview(): void {
    const zone = this.root.querySelector<HTMLElement>('.sell-zone');
    if (!zone) return;
    delete zone.dataset.invalid;
    const refundEl = zone.querySelector('strong');
    if (refundEl) refundEl.textContent = '+50%';
  }

  private clearDropHighlights(): void {
    this.root
      .querySelectorAll('.drop-valid, .drop-merge, .drop-sell')
      .forEach((el) => el.classList.remove('drop-valid', 'drop-merge', 'drop-sell'));
  }

  private highlightDropTarget(x: number, y: number, dragged: PlacedItem): void {
    this.clearDropHighlights();
    const run = this.store.save.activeRun;
    if (!run) return;

    const els = document.elementsFromPoint(x, y);
    for (const el of els) {
      if (!(el instanceof HTMLElement)) continue;
      if (el.dataset.sellZone) {
        el.classList.add('drop-sell');
        return;
      }
      if (el.dataset.gridCol !== undefined && el.dataset.gridRow !== undefined) {
        const c = Number(el.dataset.gridCol);
        const r = Number(el.dataset.gridRow);
        const target = run.items.find((i) => i.col === c && i.row === r);
        el.classList.add(target && canMerge(dragged, target) ? 'drop-merge' : 'drop-valid');
        return;
      }
      if (el.dataset.benchIdx !== undefined) {
        const idx = Number(el.dataset.benchIdx);
        const target = run.bench[idx];
        el.classList.add(target && canMerge(dragged, target) ? 'drop-merge' : 'drop-valid');
        return;
      }
    }
  }

  private onPointerUp(
    drag: NonNullable<DomScreens['activeDrag']>,
    e: PointerEvent,
  ): void {
    if (!drag.started) {
      sound.playClick();
      this.store.selectItem(drag.uid);
      return;
    }

    const els = document.elementsFromPoint(e.clientX, e.clientY);
    for (const el of els) {
      if (!(el instanceof HTMLElement)) continue;
      if (el.dataset.sellZone) {
        const refund = getSellPrice(drag.item.investedGold);
        const res = this.store.sellItem(drag.uid);
        if (res.ok) {
          sound.playSell();
          this.showToast(`${t('toastSold')} +${refund}g`);
        } else if (res.code === 'invalid') {
          this.showToast(t('toastCantSellLast'));
        }
        return;
      }
      if (el.dataset.gridCol !== undefined && el.dataset.gridRow !== undefined) {
        const col = Number(el.dataset.gridCol);
        const row = Number(el.dataset.gridRow);
        const res = this.store.dropOnGridCell(drag.uid, col, row) as {
          merged?: boolean;
          changed?: boolean;
        };
        if (res.merged) {
          sound.playMerge();
          this.showToast(t('toastMerge'));
          this.pulseItemPop(this.store.selectedItemUid);
        } else if (res.changed !== false) {
          sound.playDrop();
        }
        return;
      }
      if (el.dataset.benchIdx !== undefined) {
        const idx = Number(el.dataset.benchIdx);
        const res = this.store.dropOnBenchSlot(drag.uid, idx) as {
          merged?: boolean;
          changed?: boolean;
        };
        if (res.merged) {
          sound.playMerge();
          this.showToast(t('toastMerge'));
          this.pulseItemPop(this.store.selectedItemUid);
        } else if (res.changed !== false) {
          sound.playDrop();
        }
        return;
      }
    }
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
              this.hasRewardedAds()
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

    this.root.innerHTML = `
      <div class="battle-hud"${this.store.pendingRevive ? ' inert' : ''}>
        <div class="battle-banner">
          ${enemy.isBoss ? uiIcon('crown') : ''}
          <span>${tBiomeName(biome.id)} · ${t('loopLabel')} ${loopNum} · ${enemy.isBoss ? t('boss') : t('wave')} ${run.wave}</span>
        </div>
        <div class="prep-header-right">
          <button class="btn btn-sm interactive" data-action="speed">
            ${t('speed')} ×${run.speedMult}
          </button>
          <button class="btn btn-ghost interactive" data-action="toggle-mute" aria-label="${t('soundLabel')}">
            ${uiIcon(sound.isMuted() ? 'sound_off' : 'sound_on')}
          </button>
        </div>
      </div>
      ${reviveModal}
    `;

    this.root.querySelector('[data-action="speed"]')?.addEventListener('click', () => {
      sound.playClick();
      this.callbacks.onToggleSpeed();
    });
    this.root.querySelector('[data-action="toggle-mute"]')?.addEventListener('click', () => {
      sound.toggleMute();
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

  private renderResult(): void {
    const res = this.store.lastResult;
    if (!res) {
      this.callbacks.onBackToMenu();
      return;
    }

    const totalCrystals = res.doubledCrystals ? res.baseCrystals * 2 : res.baseCrystals;
    const canDouble =
      this.hasRewardedAds() && !res.doubledCrystals && res.baseCrystals > 0;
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
