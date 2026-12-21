import { IAP_PRODUCTS, IAP_PRODUCT_ORDER, isKnownIapProductId } from '../config/iap';
import type { IapProductId, SaveData } from '../types';

const LOCAL_STORAGE_KEY = 'backpack_merge_gp_save_v1';
const REVIEW_ASKED_KEY = 'backpack_merge_gp_review_asked_v1';
const SHORTCUT_ASKED_KEY = 'backpack_merge_gp_shortcut_asked_v1';
const INTERSTITIAL_COOLDOWN_MS = 90_000;
const CLOUD_SAVE_DEBOUNCE_MS = 2_000;
const SDK_WAIT_TIMEOUT_MS = 6_000;
const PLAYER_READY_TIMEOUT_MS = 4_000;
const SDK_CALL_TIMEOUT_MS = 8_000;
const AD_CALL_TIMEOUT_MS = 120_000;

export const LEADERBOARD_FIELD = 'score';
export const SAVE_FIELD = 'save';

export interface LeaderboardEntry {
  rank: number;
  name: string;
  score: number;
  isCurrentUser?: boolean;
}

export interface IapCatalogItem {
  id: IapProductId;
  consumable: boolean;
  priceLabel: string;
  sdkTitle?: string;
  sdkDescription?: string;
  owned: boolean;
}

interface GpProduct {
  id?: number | string;
  tag?: string;
  name?: string;
  title?: string;
  description?: string;
  price?: number | string;
  currency?: string;
  currencySymbol?: string;
}

interface GpPurchase {
  productId?: number | string;
  tag?: string;
}

interface GpFetchProductsResponse {
  products?: GpProduct[];
  playerPurchases?: GpPurchase[];
  purchases?: GpPurchase[];
}

interface GpPlayerRecord {
  id?: number | string;
  name?: string;
  position?: number;
  score?: number;
}

interface GpLeaderboardResponse {
  players?: GpPlayerRecord[];
}

interface GpSdk {
  language?: string;
  isPaused?: boolean;
  isBackendAllowed?: boolean;
  platform?: {
    type?: string;
    isBackendAllowed?: boolean;
    hasIntegratedAuth?: boolean;
  };
  on?: (event: string, cb: (...args: unknown[]) => void) => void;
  changeLanguage?: (lang: string) => void;
  gameStart?: () => void;
  gameplayStart?: () => void;
  gameplayStop?: () => void;
  gameplay?: {
    start?: () => void;
    stop?: () => void;
  };
  sounds?: {
    isMuted?: boolean;
    isSFXMuted?: boolean;
    mute?: () => void;
    unmute?: () => void;
    on?: (event: string, cb: () => void) => void;
  };
  player?: {
    id?: number | string;
    ready?: Promise<unknown>;
    has?: (key: string) => boolean;
    get?: (key: string) => unknown;
    set?: (key: string, value: unknown) => void;
    sync?: (opts?: { override?: boolean }) => Promise<unknown>;
  };
  leaderboard?: {
    isAvailable?: boolean;
    fetch?: (opts: {
      orderBy: string[];
      order?: 'DESC' | 'ASC';
      limit?: number;
      withMe?: 'first' | 'last' | 'none';
    }) => Promise<GpLeaderboardResponse | GpPlayerRecord[]>;
  };
  ads?: {
    isFullscreenAvailable?: boolean;
    isRewardedAvailable?: boolean;
    isPreloaderAvailable?: boolean;
    showPreloader?: () => Promise<boolean>;
    showFullscreen?: (opts?: { showCountdownOverlay?: boolean }) => Promise<boolean>;
    showRewardedVideo?: () => Promise<boolean>;
    on?: (event: string, cb: (...args: unknown[]) => void) => void;
  };
  app?: {
    canRequestReview?: boolean;
    requestReview?: () => Promise<{ success?: boolean; rating?: number } | boolean>;
    canAddShortcut?: boolean;
    addShortcut?: () => Promise<boolean | { success?: boolean }>;
  };
  analytics?: {
    hit?: (url: string) => void;
    goal?: (event: string, value?: string | number) => void;
  };
  payments?: {
    isAvailable?: boolean;
    products?: GpProduct[];
    purchases?: GpPurchase[];
    fetchProducts?: () => Promise<GpFetchProductsResponse | GpProduct[]>;
    purchase?: (opts: { tag: string }) => Promise<unknown> | unknown;
    consume?: (opts: { tag: string }) => Promise<unknown> | unknown;
    has?: (idOrTag: string | number) => boolean;
    on?: (event: string, cb: (...args: unknown[]) => void) => void;
  };
}

declare global {
  interface Window {
    __gpInstance?: GpSdk | null;
    __gpCallbacks?: Array<(gp: GpSdk) => void>;
    __gpLoadFailed?: boolean;
    __gpFailCallbacks?: Array<() => void>;
    __gpOnFail?: (cb: () => void) => void;
    onGPInit?: (gp: GpSdk) => void;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isValidSaveCandidate(value: unknown): value is SaveData {
  return isRecord(value) && value.version === 1 && isRecord(value.meta);
}

function getSaveUpdatedAt(save: SaveData): number {
  const ts = (save as SaveData & { updatedAt?: unknown }).updatedAt;
  return typeof ts === 'number' && Number.isFinite(ts) ? ts : 0;
}

function extractPurchaseId(res: Record<string, unknown>): string | undefined {
  const pur = isRecord(res.purchase) ? res.purchase : null;
  const rawId = pur?.id ?? res.id;
  if (rawId !== undefined && rawId !== null && String(rawId).trim() !== '') {
    return String(rawId).trim();
  }
  return undefined;
}

function withTimeoutReject<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => {
      reject(new Error(`Timeout after ${ms}ms`));
    }, ms);
    promise.then(
      (value) => {
        window.clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        window.clearTimeout(timer);
        reject(err);
      },
    );
  });
}

function withTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  return new Promise((resolve) => {
    let settled = false;
    const timer = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(fallback);
      }
    }, ms);
    promise
      .then((val) => {
        if (!settled) {
          settled = true;
          window.clearTimeout(timer);
          resolve(val);
        }
      })
      .catch(() => {
        if (!settled) {
          settled = true;
          window.clearTimeout(timer);
          resolve(fallback);
        }
      });
  });
}

function hasGamePushScriptTag(): boolean {
  const scripts = document.querySelectorAll('script');
  for (const s of scripts) {
    const src = s.getAttribute('src') ?? '';
    if (/gamepush|eponesh/i.test(src)) return true;
    const text = s.textContent ?? '';
    if (
      (text.includes('publicToken') || text.includes('s3.gamepush.com') || text.includes('eponesh')) &&
      !text.includes('__gpCallbacks')
    ) {
      return true;
    }
  }
  return false;
}

export class GamePushPlatform {
  private gp: GpSdk | null = null;
  private initialized = false;
  private attached = false;
  private readySent = false;
  private preloaderShown = false;
  private lastInterstitialAt = 0;
  private lastSubmittedScore = 0;
  private gameplayActive = false;
  private adInProgress = false;
  private purchaseInProgress = false;
  private adsDisabled = false;

  private hiddenPaused = false;
  private blurPaused = false;
  private sdkPaused = false;
  private adPaused = false;
  private lastEffectivePaused = false;

  private sdkMuted = false;
  private syncingMute = false;
  private syncingLang = false;

  private pauseHandler: ((paused: boolean) => void) | null = null;
  private muteHandler: ((muted: boolean) => void) | null = null;
  private langHandler: ((lang: string) => void) | null = null;
  private lateInitHandler: (() => void) | null = null;

  private pendingCloudJson: string | null = null;
  private pendingScore: number | null = null;
  private cloudSaveTimer: number | null = null;
  private pendingGoals: Array<{ event: string; value?: string | number }> = [];
  private sentOnceGoals = new Set<string>();

  public onPauseChange(cb: (paused: boolean) => void): void {
    this.pauseHandler = cb;
    cb(this.lastEffectivePaused);
  }

  public onSdkMuteChange(cb: (muted: boolean) => void): void {
    this.muteHandler = cb;
    cb(this.sdkMuted);
  }

  public onLangChange(cb: (lang: string) => void): void {
    this.langHandler = cb;
  }

  public onLateInit(cb: () => void): void {
    this.lateInitHandler = cb;
  }

  public isSdkLoaded(): boolean {
    return this.gp !== null;
  }

  public isRewardedAvailable(): boolean {
    if (this.gp) {
      return Boolean(this.gp.ads?.isRewardedAvailable);
    }
    return Boolean(import.meta.env.DEV);
  }

  public setAdsDisabled(disabled: boolean): void {
    this.adsDisabled = disabled;
  }

  private isBackendAllowedOnPlatform(): boolean {
    if (!this.gp) return true;
    const p = this.gp.platform;
    if (p && typeof p.isBackendAllowed === 'boolean' && !p.isBackendAllowed) return false;
    if (typeof this.gp.isBackendAllowed === 'boolean' && !this.gp.isBackendAllowed) return false;
    const noBackendPlatforms = new Set([
      'GAME_DISTRIBUTION',
      'POKI',
      'YOUTUBE_PLAYABLES',
      'COOLMATH',
      'PLAYDIA',
    ]);
    if (p?.type && noBackendPlatforms.has(p.type.toUpperCase())) return false;
    return true;
  }

  public isPaymentsAvailable(): boolean {
    if (this.gp) {
      if (!this.isBackendAllowedOnPlatform()) return false;
      return Boolean(this.gp.payments?.isAvailable);
    }
    return Boolean(import.meta.env.DEV);
  }

  public isLeaderboardAvailable(): boolean {
    if (!this.gp) return true;
    if (!this.isBackendAllowedOnPlatform()) return false;
    const lb = this.gp.leaderboard;
    if (lb && typeof lb.isAvailable === 'boolean' && !lb.isAvailable) return false;
    return Boolean(lb?.fetch);
  }

  private syncPaused(): void {
    const paused = this.hiddenPaused || this.blurPaused || this.sdkPaused || this.adPaused;
    if (paused === this.lastEffectivePaused) return;
    this.lastEffectivePaused = paused;
    if (this.pauseHandler) {
      this.pauseHandler(paused);
    }
  }

  private setSdkMuted(muted: boolean): void {
    if (this.syncingMute || this.sdkMuted === muted) return;
    this.sdkMuted = muted;
    if (this.muteHandler) {
      this.muteHandler(muted);
    }
  }

  public async init(): Promise<void> {
    if (this.initialized) return;
    this.initialized = true;

    this.hiddenPaused = document.hidden;
    this.syncPaused();

    document.addEventListener('visibilitychange', () => {
      this.hiddenPaused = document.hidden;
      if (document.hidden) {
        this.flushCloudSave();
      }
      this.syncPaused();
    });

    window.addEventListener('blur', () => {
      this.blurPaused = true;
      this.syncPaused();
    });

    window.addEventListener('focus', () => {
      this.blurPaused = false;
      this.syncPaused();
    });

    window.addEventListener('pageshow', () => {
      this.hiddenPaused = document.hidden;
      if (document.hasFocus()) this.blurPaused = false;
      this.syncPaused();
    });

    window.addEventListener('pagehide', () => {
      this.hiddenPaused = true;
      this.syncPaused();
      this.flushCloudSave();
    });

    if (window.__gpInstance) {
      await this.attachSdk(window.__gpInstance);
      return;
    }

    if (window.__gpLoadFailed || !hasGamePushScriptTag()) {
      // Локальный запуск или недоступный CDN — не задерживаем старт
      return;
    }

    let lateResolve: ((gp: GpSdk) => void) | null = null;
    const waitForLateGp = new Promise<GpSdk>((resolve) => {
      lateResolve = resolve;
    });

    const waitForGp = new Promise<GpSdk | null>((resolve) => {
      let settled = false;
      const done = (gp: GpSdk | null) => {
        if (settled) return;
        settled = true;
        resolve(gp);
      };

      const onGpReady = (gp: GpSdk) => {
        done(gp);
        if (lateResolve) {
          lateResolve(gp);
          lateResolve = null;
        }
      };

      if (!Array.isArray(window.__gpCallbacks)) {
        window.__gpCallbacks = [];
      }
      window.__gpCallbacks.push(onGpReady);

      if (typeof window.__gpOnFail === 'function') {
        window.__gpOnFail(() => done(null));
      } else {
        if (!Array.isArray(window.__gpFailCallbacks)) {
          window.__gpFailCallbacks = [];
        }
        window.__gpFailCallbacks.push(() => done(null));
      }

      const prevInit = window.onGPInit;
      window.onGPInit = (gp: GpSdk) => {
        window.__gpInstance = gp;
        if (typeof prevInit === 'function' && prevInit !== window.onGPInit) {
          try {
            prevInit(gp);
          } catch {
            // ignore
          }
        }
        onGpReady(gp);
      };
    });

    const gp = await withTimeout(waitForGp, SDK_WAIT_TIMEOUT_MS, null);
    if (gp) {
      await this.attachSdk(gp);
    } else if (!window.__gpLoadFailed) {
      // Если SDK всё же догрузится позже — подключим его мягко
      void waitForLateGp.then(async (lateGp) => {
        if (lateGp && !this.attached) {
          await this.attachSdk(lateGp);
          if (this.lateInitHandler) {
            this.lateInitHandler();
          }
        }
      });
    }
  }

  private async attachSdk(gp: GpSdk): Promise<void> {
    if (this.attached) return;
    this.attached = true;
    this.gp = gp;

    if (gp.player?.ready) {
      await withTimeout(Promise.resolve(gp.player.ready), PLAYER_READY_TIMEOUT_MS, undefined);
    }

    this.sdkPaused = Boolean(gp.isPaused);
    this.sdkMuted = Boolean(gp.sounds?.isMuted || gp.sounds?.isSFXMuted);
    this.syncPaused();
    if (this.muteHandler) {
      this.muteHandler(this.sdkMuted);
    }

    if (typeof gp.on === 'function') {
      gp.on('pause', () => {
        this.flushCloudSave();
        this.sdkPaused = true;
        this.syncPaused();
      });
      gp.on('resume', () => {
        this.sdkPaused = false;
        this.syncPaused();
      });
      gp.on('change:language', () => {
        if (this.syncingLang) return;
        const lang = gp.language;
        if (lang && this.langHandler) {
          this.langHandler(lang);
        }
      });
    }

    if (typeof gp.sounds?.on === 'function') {
      const syncSoundMute = () => {
        this.setSdkMuted(Boolean(gp.sounds?.isMuted || gp.sounds?.isSFXMuted));
      };
      gp.sounds.on('mute', syncSoundMute);
      gp.sounds.on('unmute', syncSoundMute);
      gp.sounds.on('mute:sfx', syncSoundMute);
      gp.sounds.on('unmute:sfx', syncSoundMute);
    }

    if (this.readySent) {
      this.sendGameStart();
    }
    if (this.gameplayActive) {
      this.sendGameplayStart();
    }
    this.flushPendingGoals();
  }

  public getPlatformType(): string {
    return (this.gp?.platform?.type ?? 'STANDALONE').toUpperCase();
  }

  private flushPendingGoals(): void {
    if (!this.gp?.analytics?.goal || this.pendingGoals.length === 0) return;
    const queued = this.pendingGoals.splice(0, this.pendingGoals.length);
    for (const item of queued) {
      try {
        this.gp.analytics.goal(item.event, item.value);
      } catch {
        // ignore analytics errors
      }
    }
  }

  public trackGoal(event: string, value?: string | number, onceKey?: string): void {
    if (onceKey) {
      if (this.sentOnceGoals.has(onceKey)) return;
      this.sentOnceGoals.add(onceKey);
    }
    if (import.meta.env.DEV) {
      const w = window as unknown as {
        __analyticsLog?: Array<{ ts: number; event: string; value?: string | number }>;
      };
      if (!Array.isArray(w.__analyticsLog)) w.__analyticsLog = [];
      w.__analyticsLog.push({ ts: Date.now(), event, value });
      if (w.__analyticsLog.length > 100) w.__analyticsLog.shift();
    }
    if (this.gp?.analytics?.goal) {
      try {
        this.gp.analytics.goal(event, value);
      } catch {
        // ignore analytics errors
      }
    } else if (!this.attached && this.pendingGoals.length < 25) {
      this.pendingGoals.push({ event, value });
    }
  }

  public trackHit(url: string): void {
    if (!this.gp?.analytics?.hit) return;
    try {
      this.gp.analytics.hit(url);
    } catch {
      // ignore analytics errors
    }
  }

  public getLang(): string | null {
    return this.gp?.language ?? null;
  }

  public setLang(lang: string): void {
    if (!this.gp?.changeLanguage) return;
    this.syncingLang = true;
    try {
      this.gp.changeLanguage(lang);
    } catch {
      // ignore
    } finally {
      this.syncingLang = false;
    }
  }

  public notifyUserMute(muted: boolean): void {
    if (!this.gp?.sounds) return;
    this.syncingMute = true;
    try {
      if (muted) {
        this.gp.sounds.mute?.();
      } else {
        this.gp.sounds.unmute?.();
      }
    } catch {
      // ignore
    } finally {
      this.syncingMute = false;
    }
  }

  private sendGameStart(): void {
    try {
      this.gp?.gameStart?.();
    } catch {
      // ignore
    }
  }

  private sendGameplayStart(): void {
    try {
      if (typeof this.gp?.gameplayStart === 'function') {
        this.gp.gameplayStart();
      } else {
        this.gp?.gameplay?.start?.();
      }
    } catch {
      // ignore
    }
  }

  private sendGameplayStop(): void {
    try {
      if (typeof this.gp?.gameplayStop === 'function') {
        this.gp.gameplayStop();
      } else {
        this.gp?.gameplay?.stop?.();
      }
    } catch {
      // ignore
    }
  }

  public ready(): void {
    if (this.readySent) return;
    this.readySent = true;
    if (this.gp) {
      this.sendGameStart();
    }
  }

  public gameplayStart(): void {
    if (this.gameplayActive) return;
    this.gameplayActive = true;
    if (this.gp) {
      this.sendGameplayStart();
    }
  }

  public gameplayStop(): void {
    if (!this.gameplayActive) return;
    this.gameplayActive = false;
    if (this.gp) {
      this.sendGameplayStop();
    }
  }

  private parseSaveValue(raw: unknown): SaveData | null {
    if (isValidSaveCandidate(raw)) {
      return raw;
    }
    if (typeof raw === 'string' && raw.trim().startsWith('{')) {
      try {
        const parsed: unknown = JSON.parse(raw);
        if (isValidSaveCandidate(parsed)) {
          return parsed;
        }
      } catch {
        return null;
      }
    }
    return null;
  }

  public loadLocalSaveSync(): SaveData | null {
    try {
      return this.parseSaveValue(localStorage.getItem(LOCAL_STORAGE_KEY));
    } catch {
      return null;
    }
  }

  public async loadSave(): Promise<SaveData | null> {
    let cloudSave: SaveData | null = null;
    if (this.gp?.player?.get) {
      try {
        cloudSave = this.parseSaveValue(this.gp.player.get(SAVE_FIELD));
      } catch {
        cloudSave = null;
      }
    }

    const localSave = this.loadLocalSaveSync();
    if (cloudSave && localSave) {
      return getSaveUpdatedAt(localSave) > getSaveUpdatedAt(cloudSave)
        ? localSave
        : cloudSave;
    }

    return cloudSave ?? localSave;
  }

  public saveData(data: SaveData): void {
    let serialized: string | null = null;
    try {
      serialized = JSON.stringify(data);
      localStorage.setItem(LOCAL_STORAGE_KEY, serialized);
    } catch {
      // ignore quota/serialization errors
    }

    if (!this.gp?.player || serialized === null) return;

    this.pendingCloudJson = serialized;
    if (this.cloudSaveTimer !== null) {
      window.clearTimeout(this.cloudSaveTimer);
    }
    this.cloudSaveTimer = window.setTimeout(() => {
      void this.flushCloudSave();
    }, CLOUD_SAVE_DEBOUNCE_MS);
  }

  public flushCloudSave(): Promise<void> {
    if (this.cloudSaveTimer !== null) {
      window.clearTimeout(this.cloudSaveTimer);
      this.cloudSaveTimer = null;
    }
    if (!this.gp?.player?.set || !this.gp?.player?.sync) return Promise.resolve();
    if (!this.pendingCloudJson && this.pendingScore === null) return Promise.resolve();

    const json = this.pendingCloudJson;
    const score = this.pendingScore;
    this.pendingCloudJson = null;
    this.pendingScore = null;

    let changed = false;
    if (json !== null) {
      try {
        this.gp.player.set(SAVE_FIELD, json);
        changed = true;
      } catch {
        // Поле "save" (String) ещё не создано в панели GamePush -> Игроки -> Поля
        if (!this.pendingCloudJson) {
          this.pendingCloudJson = json;
        }
      }
    }
    if (score !== null && this.isBackendAllowedOnPlatform()) {
      try {
        this.gp.player.set(LEADERBOARD_FIELD, score);
        changed = true;
      } catch {
        if (this.pendingScore === null) {
          this.pendingScore = score;
        }
      }
    }

    if (!changed) return Promise.resolve();

    return withTimeoutReject(Promise.resolve(this.gp.player.sync()), SDK_CALL_TIMEOUT_MS)
      .then(() => {
        if (score !== null && this.isBackendAllowedOnPlatform()) {
          this.lastSubmittedScore = Math.max(this.lastSubmittedScore, score);
        }
      })
      .catch(() => {
        if (json !== null && !this.pendingCloudJson) {
          this.pendingCloudJson = json;
        }
        if (score !== null && this.pendingScore === null && score > this.lastSubmittedScore) {
          this.pendingScore = score;
        }
      });
  }

  public async submitScore(bestWave: number): Promise<void> {
    if (!this.gp?.player || !this.isBackendAllowedOnPlatform()) return;
    const score = Math.max(0, Math.floor(bestWave));
    if (score <= 0 || score <= this.lastSubmittedScore) return;

    this.pendingScore = Math.max(this.pendingScore ?? 0, score);
    await this.flushCloudSave();
  }

  public async getLeaderboardTop(
    fallbackBestWave: number,
    anonymousLabel: string,
    youLabel: string,
  ): Promise<LeaderboardEntry[]> {
    if (
      this.isLeaderboardAvailable() &&
      this.isBackendAllowedOnPlatform() &&
      this.gp?.leaderboard?.fetch
    ) {
      try {
        const res = await withTimeoutReject(
          Promise.resolve(
            this.gp.leaderboard.fetch({
              orderBy: [LEADERBOARD_FIELD],
              order: 'DESC',
              limit: 10,
              withMe: 'first',
            }),
          ),
          SDK_CALL_TIMEOUT_MS,
        );
        const players = Array.isArray(res) ? res : (res?.players ?? []);
        const myId = this.gp.player?.id;
        const normalized = players
          .filter((p) => Number(p.score ?? 0) > 0)
          .map((p, idx) => ({
            rank: typeof p.position === 'number' && p.position > 0 ? p.position : idx + 1,
            name: (p.name ?? '').trim() || anonymousLabel,
            score: Math.floor(Number(p.score ?? 0)),
            isCurrentUser: myId !== undefined && p.id !== undefined && String(p.id) === String(myId),
          }));

        if (normalized.length > 0) {
          return normalized;
        }
      } catch {
        // fallback below
      }
    }

    if (fallbackBestWave > 0) {
      return [{ rank: 1, name: youLabel, score: fallbackBestWave, isCurrentUser: true }];
    }
    return [];
  }

  public async maybeRequestReview(): Promise<boolean> {
    if (!this.gp?.app?.canRequestReview || !this.gp.app.requestReview) return false;
    try {
      if (localStorage.getItem(REVIEW_ASKED_KEY) === '1') return false;
    } catch {
      // ignore
    }

    try {
      const res = await withTimeoutReject(
        Promise.resolve(this.gp.app.requestReview()),
        SDK_CALL_TIMEOUT_MS,
      );
      try {
        localStorage.setItem(REVIEW_ASKED_KEY, '1');
      } catch {
        // ignore
      }
      return typeof res === 'boolean' ? res : Boolean(res?.success);
    } catch {
      return false;
    }
  }

  public async maybePromptShortcut(): Promise<boolean> {
    if (!this.gp?.app?.canAddShortcut || !this.gp.app.addShortcut) return false;
    try {
      if (localStorage.getItem(SHORTCUT_ASKED_KEY) === '1') return false;
    } catch {
      // ignore
    }

    try {
      const res = await withTimeoutReject(
        Promise.resolve(this.gp.app.addShortcut()),
        SDK_CALL_TIMEOUT_MS,
      );
      try {
        localStorage.setItem(SHORTCUT_ASKED_KEY, '1');
      } catch {
        // ignore
      }
      return typeof res === 'boolean' ? res : Boolean(res?.success);
    } catch {
      return false;
    }
  }

  public async showPreloaderOnce(): Promise<void> {
    if (this.adsDisabled || this.preloaderShown || this.adInProgress || this.purchaseInProgress) return;
    if (!this.gp?.ads?.showPreloader || !this.gp.ads.isPreloaderAvailable) return;

    this.preloaderShown = true;
    this.adInProgress = true;
    const wasGameplayActive = this.gameplayActive;
    if (wasGameplayActive) this.gameplayStop();
    this.adPaused = true;
    this.syncPaused();

    try {
      await withTimeoutReject(Promise.resolve(this.gp.ads.showPreloader()), AD_CALL_TIMEOUT_MS);
    } catch {
      // ignore preloader errors
    } finally {
      this.adInProgress = false;
      this.adPaused = false;
      this.syncPaused();
      if (wasGameplayActive) this.gameplayStart();
    }
  }

  public async showInterstitial(): Promise<void> {
    if (this.adsDisabled || this.adInProgress || this.purchaseInProgress) return;
    const now = Date.now();
    if (now - this.lastInterstitialAt < INTERSTITIAL_COOLDOWN_MS) return;

    if (!this.gp?.ads?.showFullscreen || !this.gp.ads.isFullscreenAvailable) {
      return;
    }

    this.adInProgress = true;
    const wasGameplayActive = this.gameplayActive;
    if (wasGameplayActive) this.gameplayStop();
    this.adPaused = true;
    this.syncPaused();

    try {
      const shown = await withTimeoutReject(
        Promise.resolve(this.gp.ads.showFullscreen()),
        AD_CALL_TIMEOUT_MS,
      );
      if (shown !== false) {
        this.lastInterstitialAt = Date.now();
        this.trackGoal('ad_interstitial_shown');
      }
    } catch {
      // ignore ad errors
    } finally {
      this.adInProgress = false;
      this.adPaused = false;
      this.syncPaused();
      if (wasGameplayActive) this.gameplayStart();
    }
  }

  public async showRewarded(): Promise<boolean> {
    if (this.adInProgress || this.purchaseInProgress) return false;
    if (!this.gp) {
      return Boolean(import.meta.env.DEV);
    }
    if (!this.gp.ads?.showRewardedVideo || !this.gp.ads.isRewardedAvailable) {
      return false;
    }

    this.adInProgress = true;
    const wasGameplayActive = this.gameplayActive;
    if (wasGameplayActive) this.gameplayStop();
    this.adPaused = true;
    this.syncPaused();

    try {
      const success = await withTimeoutReject(
        Promise.resolve(this.gp.ads.showRewardedVideo()),
        AD_CALL_TIMEOUT_MS,
      );
      if (success) {
        this.lastInterstitialAt = Date.now();
      }
      return Boolean(success);
    } catch {
      return false;
    } finally {
      this.adInProgress = false;
      this.adPaused = false;
      this.syncPaused();
      if (wasGameplayActive) this.gameplayStart();
    }
  }

  private async loadRawPayments(): Promise<{ products: GpProduct[]; purchases: GpPurchase[] }> {
    const payments = this.gp?.payments;
    if (!payments) return { products: [], purchases: [] };

    let products: GpProduct[] = Array.isArray(payments.products) ? payments.products : [];
    let purchases: GpPurchase[] = Array.isArray(payments.purchases) ? payments.purchases : [];

    if (typeof payments.fetchProducts === 'function') {
      try {
        const res = await withTimeout(payments.fetchProducts(), 5_000, null);
        if (Array.isArray(res)) {
          products = res;
        } else if (res && typeof res === 'object') {
          if (Array.isArray(res.products)) products = res.products;
          if (Array.isArray(res.playerPurchases)) purchases = res.playerPurchases;
          else if (Array.isArray(res.purchases)) purchases = res.purchases;
        }
        if (Array.isArray(payments.products) && products.length === 0) {
          products = payments.products;
        }
        if (Array.isArray(payments.purchases) && purchases.length === 0) {
          purchases = payments.purchases;
        }
      } catch {
        // use cached products/purchases if any
      }
    }

    return { products, purchases };
  }

  private formatProductPrice(product: GpProduct): string {
    const rawPrice = product.price;
    const symbol = (product.currencySymbol ?? product.currency ?? '').trim();
    if (rawPrice === undefined || rawPrice === null || String(rawPrice).trim() === '') {
      return symbol || '—';
    }
    const priceStr = String(rawPrice).trim();
    if (!symbol) return priceStr;
    return `${priceStr} ${symbol}`;
  }

  public async fetchIapCatalog(): Promise<IapCatalogItem[]> {
    if (!this.isPaymentsAvailable()) return [];

    if (!this.gp) {
      return IAP_PRODUCT_ORDER.map((id) => {
        const def = IAP_PRODUCTS[id];
        return {
          id,
          consumable: def.consumable,
          priceLabel: def.devPrice,
          owned: false,
        };
      });
    }

    const { products } = await this.loadRawPayments();
    const byTag = new Map<IapProductId, GpProduct>();
    for (const p of products) {
      const tag = (p.tag ?? '').trim();
      if (isKnownIapProductId(tag)) {
        byTag.set(tag, p);
      }
    }

    const catalog: IapCatalogItem[] = [];
    for (const id of IAP_PRODUCT_ORDER) {
      const sdkProd = byTag.get(id);
      if (!sdkProd) continue;
      const def = IAP_PRODUCTS[id];
      const owned = !def.consumable && Boolean(this.gp.payments?.has?.(id));
      const sdkTitle = (sdkProd.name ?? sdkProd.title ?? '').trim() || undefined;
      const sdkDescription = (sdkProd.description ?? '').trim() || undefined;
      catalog.push({
        id,
        consumable: def.consumable,
        priceLabel: this.formatProductPrice(sdkProd),
        sdkTitle,
        sdkDescription,
        owned,
      });
    }

    return catalog;
  }

  public async fetchOwnedOrPendingPurchases(): Promise<IapProductId[]> {
    if (!this.gp || !this.isPaymentsAvailable()) return [];

    const { products, purchases } = await this.loadRawPayments();
    const idToTag = new Map<string, IapProductId>();
    for (const p of products) {
      const tag = (p.tag ?? '').trim();
      if (isKnownIapProductId(tag) && p.id !== undefined) {
        idToTag.set(String(p.id), tag);
      }
    }

    const found: IapProductId[] = [];
    for (const pur of purchases) {
      const rawTag = (pur.tag ?? '').trim();
      if (isKnownIapProductId(rawTag)) {
        found.push(rawTag);
        continue;
      }
      if (pur.productId !== undefined) {
        const mapped = idToTag.get(String(pur.productId));
        if (mapped) found.push(mapped);
      }
    }

    for (const id of IAP_PRODUCT_ORDER) {
      if (!IAP_PRODUCTS[id].consumable && this.gp.payments?.has?.(id) && !found.includes(id)) {
        found.push(id);
      }
    }

    return found;
  }

  public async purchaseProduct(
    id: IapProductId,
  ): Promise<{ ok: boolean; cancelled?: boolean; purchaseId?: string }> {
    if (this.purchaseInProgress || this.adInProgress) return { ok: false };
    if (!this.isPaymentsAvailable()) return { ok: false };

    if (!this.gp) {
      // Локальный dev-режим без SDK
      return { ok: true, purchaseId: `dev_${id}_${Date.now()}` };
    }

    if (typeof this.gp.payments?.purchase !== 'function') return { ok: false };

    this.purchaseInProgress = true;
    const wasGameplayActive = this.gameplayActive;
    if (wasGameplayActive) this.gameplayStop();
    this.adPaused = true;
    this.syncPaused();

    try {
      const res = await withTimeoutReject(
        Promise.resolve(this.gp.payments.purchase({ tag: id })),
        AD_CALL_TIMEOUT_MS,
      );
      if (res === true) return { ok: true };
      if (res === false) return { ok: false, cancelled: true };
      if (isRecord(res)) {
        if (res.success === true) {
          return { ok: true, purchaseId: extractPurchaseId(res) };
        }
        if (res.success === false) {
          return { ok: false, cancelled: !res.error };
        }
        if (!res.error && Boolean(res.purchase)) {
          return { ok: true, purchaseId: extractPurchaseId(res) };
        }
        return { ok: false, cancelled: !res.error };
      }
      return { ok: false };
    } catch {
      return { ok: false, cancelled: true };
    } finally {
      this.purchaseInProgress = false;
      this.adPaused = false;
      this.syncPaused();
      if (wasGameplayActive) this.gameplayStart();
    }
  }

  public async consumeProduct(id: IapProductId): Promise<boolean> {
    if (!this.gp?.payments?.consume) return false;
    try {
      const res = await withTimeoutReject(
        Promise.resolve(this.gp.payments.consume({ tag: id })),
        SDK_CALL_TIMEOUT_MS,
      );
      if (typeof res === 'boolean') return res;
      if (isRecord(res) && typeof res.success === 'boolean') return res.success;
      return false;
    } catch {
      return false;
    }
  }
}
