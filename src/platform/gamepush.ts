import type { SaveData } from '../types';

const LOCAL_STORAGE_KEY = 'backpack_merge_gp_save_v1';
const LEGACY_LOCAL_STORAGE_KEY = 'backpack_merge_save_v1';
const REVIEW_ASKED_KEY = 'backpack_merge_gp_review_asked_v1';
const SHORTCUT_ASKED_KEY = 'backpack_merge_gp_shortcut_asked_v1';
const CLOUD_SAVE_KEY = 'save';

const INTERSTITIAL_COOLDOWN_MS = 90_000;
const CLOUD_SAVE_DEBOUNCE_MS = 2_000;
const GP_INIT_TIMEOUT_MS = 6_000;
const GP_PLAYER_READY_TIMEOUT_MS = 4_000;
const SDK_CALL_TIMEOUT_MS = 8_000;
const AD_CALL_TIMEOUT_MS = 120_000;

export const LEADERBOARD_NAME = 'score';

const DENIED_BACKEND_PLATFORMS = new Set([
  'GAME_DISTRIBUTION',
  'POKI',
  'YOUTUBE_PLAYABLES',
  'COOLMATH',
  'PLAYDIA',
]);

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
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

function hasGpScriptLoader(): boolean {
  if (
    window.__gpInstance ||
    Array.isArray(window.__gpCallbacks) ||
    typeof window.__gpOnFail === 'function'
  ) {
    return true;
  }
  const scripts = document.querySelectorAll('script');
  for (const script of scripts) {
    if (script.src && /gamepush|eponesh/i.test(script.src)) {
      return true;
    }
    const text = script.textContent || '';
    if (
      text &&
      /publicToken|s3\.gamepush\.com|eponesh/i.test(text) &&
      !text.includes('__gpCallbacks')
    ) {
      return true;
    }
  }
  return false;
}

export interface LeaderboardEntry {
  rank: number;
  name: string;
  score: number;
  isCurrentUser?: boolean;
}

interface GpLeaderboardPlayer {
  id?: string | number;
  name?: string;
  score?: number;
  position?: number;
}

interface GamePushSdk {
  language?: string;
  isPaused?: boolean;
  isBackendAllowed?: boolean;
  platform?: {
    type?: string;
    isBackendAllowed?: boolean;
  };
  on?: (eventName: string, cb: (...args: unknown[]) => void) => void;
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
    on?: (eventName: string, cb: () => void) => void;
  };
  player?: {
    id?: string | number;
    ready?: Promise<unknown>;
    get?: (key: string) => unknown;
    set?: (key: string, value: unknown) => void;
    sync?: () => Promise<unknown> | unknown;
  };
  leaderboard?: {
    isAvailable?: boolean;
    fetch?: (opts: {
      orderBy: string[];
      order: 'DESC' | 'ASC';
      limit: number;
      withMe?: 'first' | 'last' | 'none';
    }) => Promise<{ players?: GpLeaderboardPlayer[] }>;
  };
  ads?: {
    isPreloaderAvailable?: boolean;
    isFullscreenAvailable?: boolean;
    isRewardedAvailable?: boolean;
    showPreloader?: () => Promise<unknown> | unknown;
    showFullscreen?: () => Promise<unknown> | unknown;
    showRewardedVideo?: () => Promise<unknown> | unknown;
  };
  app?: {
    canRequestReview?: boolean;
    requestReview?: () => Promise<unknown> | unknown;
    canAddShortcut?: boolean;
    addShortcut?: () => Promise<unknown> | unknown;
  };
}

declare global {
  interface Window {
    __gpInstance?: GamePushSdk | null;
    __gpCallbacks?: Array<(gp: GamePushSdk) => void>;
    __gpLoadFailed?: boolean;
    __gpFailCallbacks?: Array<() => void>;
    __gpOnFail?: (cb: () => void) => void;
    onGPInit?: (gp: GamePushSdk) => void;
  }
}

export class GamePushPlatform {
  private gp: GamePushSdk | null = null;
  private initialized = false;
  private readyCalled = false;
  private preloaderShown = false;
  private lastInterstitialAt = 0;
  private lastSubmittedScore = 0;
  private gameplayActive = false;
  private adInProgress = false;

  private hiddenPaused = false;
  private blurPaused = false;
  private sdkPaused = false;
  private adPaused = false;
  private lastEffectivePaused = false;
  private pauseHandler: ((paused: boolean) => void) | null = null;

  private sdkMuted = false;
  private lastEffectiveMuted = false;
  private muteHandler: ((muted: boolean) => void) | null = null;
  private langHandler: ((lang: string) => void) | null = null;

  private pendingCloudJson: string | null = null;
  private cloudSaveTimer: number | null = null;

  public onPauseChange(cb: (paused: boolean) => void): void {
    this.pauseHandler = cb;
  }

  public onMuteChange(cb: (muted: boolean) => void): void {
    this.muteHandler = cb;
    if (this.sdkMuted !== this.lastEffectiveMuted) {
      this.syncMuted();
    }
  }

  public onLangChange(cb: (lang: string) => void): void {
    this.langHandler = cb;
  }

  public isSystemMuted(): boolean {
    return this.sdkMuted;
  }

  private syncPaused(): void {
    const paused = this.hiddenPaused || this.blurPaused || this.sdkPaused || this.adPaused;
    if (paused === this.lastEffectivePaused) return;
    this.lastEffectivePaused = paused;
    if (this.pauseHandler) {
      this.pauseHandler(paused);
    }
  }

  private syncMuted(): void {
    const muted = this.sdkMuted;
    if (muted === this.lastEffectiveMuted) return;
    this.lastEffectiveMuted = muted;
    if (this.muteHandler) {
      this.muteHandler(muted);
    }
  }

  private isBackendAllowed(): boolean {
    if (!this.gp) return false;
    if (this.gp.isBackendAllowed === false) return false;
    if (this.gp.platform?.isBackendAllowed === false) return false;
    const type = (this.gp.platform?.type ?? '').toUpperCase();
    if (type && DENIED_BACKEND_PLATFORMS.has(type)) return false;
    return true;
  }

  private waitForGamePush(): Promise<GamePushSdk | null> {
    if (window.__gpInstance) {
      return Promise.resolve(window.__gpInstance);
    }
    if (window.__gpLoadFailed || !hasGpScriptLoader()) {
      return Promise.resolve(null);
    }

    return new Promise((resolve) => {
      let settled = false;
      const timer = window.setTimeout(() => done(null), GP_INIT_TIMEOUT_MS);

      const done = (gp: GamePushSdk | null) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        resolve(gp);
      };

      if (!Array.isArray(window.__gpCallbacks)) {
        window.__gpCallbacks = [];
      }
      window.__gpCallbacks.push((gp) => done(gp));

      if (typeof window.__gpOnFail === 'function') {
        window.__gpOnFail(() => done(null));
      } else {
        if (!Array.isArray(window.__gpFailCallbacks)) {
          window.__gpFailCallbacks = [];
        }
        window.__gpFailCallbacks.push(() => done(null));
      }
    });
  }

  private bindGpEvents(gp: GamePushSdk): void {
    this.sdkPaused = Boolean(gp.isPaused);
    this.syncPaused();

    this.sdkMuted = Boolean(gp.sounds?.isMuted || gp.sounds?.isSFXMuted);
    this.syncMuted();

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
        const nextLang = gp.language;
        if (nextLang && this.langHandler) {
          this.langHandler(nextLang);
        }
      });
    }

    if (typeof gp.sounds?.on === 'function') {
      const updateMute = () => {
        this.sdkMuted = Boolean(gp.sounds?.isMuted || gp.sounds?.isSFXMuted);
        this.syncMuted();
      };
      gp.sounds.on('mute', updateMute);
      gp.sounds.on('unmute', updateMute);
      gp.sounds.on('mute:sfx', updateMute);
      gp.sounds.on('unmute:sfx', updateMute);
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

    window.addEventListener('pagehide', () => {
      this.flushCloudSave();
    });

    try {
      const gp = await this.waitForGamePush();
      if (!gp) return;

      this.gp = gp;
      this.bindGpEvents(gp);

      if (gp.player?.ready) {
        try {
          await withTimeout(Promise.resolve(gp.player.ready), GP_PLAYER_READY_TIMEOUT_MS);
        } catch {
          // continue gracefully without blocking boot
        }
      }
    } catch {
      this.gp = null;
    }
  }

  public getLang(): string | null {
    const sdkLang = this.gp?.language?.trim();
    if (sdkLang) return sdkLang;
    try {
      const urlLang = new URLSearchParams(window.location.search).get('lang')?.trim();
      if (urlLang) return urlLang;
    } catch {
      // ignore
    }
    return null;
  }

  public hasRewardedAds(): boolean {
    return Boolean(this.gp?.ads?.isRewardedAvailable || import.meta.env.DEV);
  }

  public hasLeaderboard(): boolean {
    return Boolean(this.gp?.leaderboard?.isAvailable && this.isBackendAllowed());
  }

  public ready(): void {
    if (this.readyCalled) return;
    this.readyCalled = true;
    try {
      this.gp?.gameStart?.();
    } catch {
      // ignore
    }
    if (!this.preloaderShown && this.gp?.ads?.isPreloaderAvailable && this.gp.ads.showPreloader) {
      this.preloaderShown = true;
      void this.showPreloaderSafe();
    }
  }

  private async showPreloaderSafe(): Promise<void> {
    if (!this.gp?.ads?.showPreloader || this.adInProgress) return;
    this.adInProgress = true;
    this.adPaused = true;
    this.syncPaused();
    try {
      await withTimeout(Promise.resolve(this.gp.ads.showPreloader()), AD_CALL_TIMEOUT_MS);
    } catch {
      // ignore
    } finally {
      this.adInProgress = false;
      this.adPaused = false;
      this.syncPaused();
    }
  }

  public gameplayStart(): void {
    if (this.gameplayActive) return;
    this.gameplayActive = true;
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

  public gameplayStop(): void {
    if (!this.gameplayActive) return;
    this.gameplayActive = false;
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

  private parseSaveValue(raw: unknown): SaveData | null {
    if (isValidSaveCandidate(raw)) {
      return raw;
    }
    if (typeof raw === 'string' && raw.length > 0) {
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

  public async loadSave(): Promise<SaveData | null> {
    let cloudSave: SaveData | null = null;
    if (this.gp?.player?.get) {
      try {
        cloudSave = this.parseSaveValue(this.gp.player.get(CLOUD_SAVE_KEY));
      } catch {
        cloudSave = null;
      }
    }

    let localSave: SaveData | null = null;
    try {
      localSave = this.parseSaveValue(localStorage.getItem(LOCAL_STORAGE_KEY));
      if (!localSave) {
        localSave = this.parseSaveValue(localStorage.getItem(LEGACY_LOCAL_STORAGE_KEY));
      }
    } catch {
      localSave = null;
    }

    if (cloudSave && localSave) {
      return getSaveUpdatedAt(localSave) > getSaveUpdatedAt(cloudSave)
        ? localSave
        : cloudSave;
    }

    return cloudSave ?? localSave;
  }

  /**
   * localStorage пишется сразу, а облачный gp.player.sync() — с debounce,
   * чтобы не упираться в rate-limit при частых кликах/перетаскиваниях.
   */
  public saveData(data: SaveData): void {
    let serialized: string | null = null;
    try {
      serialized = JSON.stringify(data);
      localStorage.setItem(LOCAL_STORAGE_KEY, serialized);
    } catch {
      // ignore quota/serialization errors
    }

    if (!this.gp?.player?.set || serialized === null) return;

    this.pendingCloudJson = serialized;

    if (this.cloudSaveTimer !== null) {
      window.clearTimeout(this.cloudSaveTimer);
    }
    this.cloudSaveTimer = window.setTimeout(() => {
      this.flushCloudSave();
    }, CLOUD_SAVE_DEBOUNCE_MS);
  }

  public flushCloudSave(): void {
    if (this.cloudSaveTimer !== null) {
      window.clearTimeout(this.cloudSaveTimer);
      this.cloudSaveTimer = null;
    }
    if (!this.gp?.player?.set || !this.pendingCloudJson) return;
    const json = this.pendingCloudJson;
    this.pendingCloudJson = null;
    try {
      this.gp.player.set(CLOUD_SAVE_KEY, json);
      const syncResult = this.gp.player.sync?.();
      if (syncResult && typeof (syncResult as Promise<unknown>).catch === 'function') {
        (syncResult as Promise<unknown>).catch(() => {
          if (!this.pendingCloudJson) {
            this.pendingCloudJson = json;
          }
        });
      }
    } catch {
      if (!this.pendingCloudJson) {
        this.pendingCloudJson = json;
      }
    }
  }

  public async submitScore(bestWave: number): Promise<void> {
    if (!this.gp?.player?.set || !this.isBackendAllowed()) return;
    const score = Math.max(0, Math.floor(bestWave));
    if (score <= 0 || score <= this.lastSubmittedScore) return;

    try {
      this.gp.player.set(LEADERBOARD_NAME, score);
      if (this.gp.player.sync) {
        await withTimeout(Promise.resolve(this.gp.player.sync()), SDK_CALL_TIMEOUT_MS);
      }
      this.lastSubmittedScore = Math.max(this.lastSubmittedScore, score);
    } catch {
      // ignore transient network/guest errors so score can retry later
    }
  }

  public async getLeaderboardTop(
    fallbackBestWave: number,
    anonymousLabel: string,
    youLabel: string,
  ): Promise<LeaderboardEntry[]> {
    if (this.hasLeaderboard() && this.gp?.leaderboard?.fetch) {
      try {
        const res = await withTimeout(
          this.gp.leaderboard.fetch({
            orderBy: [LEADERBOARD_NAME],
            order: 'DESC',
            limit: 10,
            withMe: 'first',
          }),
          SDK_CALL_TIMEOUT_MS,
        );
        const players = res?.players ?? [];
        if (players.length > 0) {
          const myId =
            this.gp.player?.id !== undefined && this.gp.player?.id !== null
              ? String(this.gp.player.id)
              : null;
          return players.map((p, idx) => ({
            rank: typeof p.position === 'number' && p.position > 0 ? p.position : idx + 1,
            name: (p.name ?? '').trim() || anonymousLabel,
            score: Math.max(0, Math.floor(Number(p.score) || 0)),
            isCurrentUser: myId !== null && p.id !== undefined && String(p.id) === myId,
          }));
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

  public fetchLeaderboard(
    fallbackBestWave: number,
    anonymousLabel: string,
    youLabel: string,
  ): Promise<LeaderboardEntry[]> {
    return this.getLeaderboardTop(fallbackBestWave, anonymousLabel, youLabel);
  }

  public async maybeRequestReview(): Promise<boolean> {
    if (!this.gp?.app?.canRequestReview || !this.gp.app.requestReview) return false;
    try {
      if (localStorage.getItem(REVIEW_ASKED_KEY) === '1') return false;
    } catch {
      // ignore
    }

    try {
      await withTimeout(Promise.resolve(this.gp.app.requestReview()), SDK_CALL_TIMEOUT_MS);
      try {
        localStorage.setItem(REVIEW_ASKED_KEY, '1');
      } catch {
        // ignore
      }
      return true;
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
      const res = await withTimeout(
        Promise.resolve(this.gp.app.addShortcut()),
        SDK_CALL_TIMEOUT_MS,
      );
      try {
        localStorage.setItem(SHORTCUT_ASKED_KEY, '1');
      } catch {
        // ignore
      }
      return Boolean(res);
    } catch {
      return false;
    }
  }

  public async showInterstitial(): Promise<void> {
    if (this.adInProgress) return;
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
      const res = await withTimeout(
        Promise.resolve(this.gp.ads.showFullscreen()),
        AD_CALL_TIMEOUT_MS,
      );
      if (res !== false) {
        this.lastInterstitialAt = Date.now();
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
    if (this.adInProgress) return false;
    if (!this.gp?.ads?.showRewardedVideo || !this.gp.ads.isRewardedAvailable) {
      return Boolean(import.meta.env.DEV);
    }

    this.adInProgress = true;
    const wasGameplayActive = this.gameplayActive;
    if (wasGameplayActive) this.gameplayStop();
    this.adPaused = true;
    this.syncPaused();

    try {
      const ok = await withTimeout(
        Promise.resolve(this.gp.ads.showRewardedVideo()),
        AD_CALL_TIMEOUT_MS,
      );
      if (ok) {
        this.lastInterstitialAt = Date.now();
      }
      return Boolean(ok);
    } catch {
      return false;
    } finally {
      this.adInProgress = false;
      this.adPaused = false;
      this.syncPaused();
      if (wasGameplayActive) this.gameplayStart();
    }
  }
}

export const platform = new GamePushPlatform();
