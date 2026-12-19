import type { SaveData } from '../types';

const LOCAL_STORAGE_KEY = 'backpack_merge_save_v1';
const REVIEW_ASKED_KEY = 'backpack_merge_review_asked_v1';
const SHORTCUT_ASKED_KEY = 'backpack_merge_shortcut_asked_v1';
const INTERSTITIAL_COOLDOWN_MS = 90_000;
const CLOUD_SAVE_DEBOUNCE_MS = 1_800;
const SDK_INIT_TIMEOUT_MS = 4_500;
const AD_OPEN_TIMEOUT_MS = 15_000;
const AD_ACTIVE_TIMEOUT_MS = 120_000;
export const LEADERBOARD_NAME = 'best_wave';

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

export interface LeaderboardEntry {
  rank: number;
  name: string;
  score: number;
  isCurrentUser?: boolean;
}

interface YaPlayer {
  getData: (keys?: string[]) => Promise<Record<string, unknown>>;
  setData: (data: Record<string, unknown>, flush?: boolean) => Promise<void>;
  getName?: () => string;
}

interface YaLeaderboards {
  setLeaderboardScore: (name: string, score: number) => Promise<void>;
  getLeaderboardEntries: (
    name: string,
    opts?: { quantityTop?: number; includeUser?: boolean; quantityAround?: number },
  ) => Promise<{
    entries?: Array<{
      rank: number;
      score: number;
      player?: { publicName?: string; uniqueID?: string };
    }>;
    userRank?: number;
  }>;
}

interface YaSdk {
  environment?: {
    i18n?: { lang?: string };
  };
  features?: {
    LoadingAPI?: { ready: () => void };
    GameplayAPI?: { start: () => void; stop: () => void };
  };
  on?: (eventName: string, cb: () => void) => void;
  feedback?: {
    canReview: () => Promise<{ value: boolean; reason?: string }>;
    requestReview: () => Promise<{ feedbackSent: boolean }>;
  };
  shortcut?: {
    canShowPrompt: () => Promise<{ canShow: boolean }>;
    showPrompt: () => Promise<{ outcome: string }>;
  };
  adv?: {
    showFullscreenAdv: (opts: {
      callbacks?: {
        onOpen?: () => void;
        onClose?: (wasShown: boolean) => void;
        onError?: (err: unknown) => void;
      };
    }) => void;
    showRewardedVideo: (opts: {
      callbacks?: {
        onOpen?: () => void;
        onRewarded?: () => void;
        onClose?: () => void;
        onError?: (err: unknown) => void;
      };
    }) => void;
  };
  getPlayer?: (opts?: { scopes?: boolean }) => Promise<YaPlayer>;
  getLeaderboards?: () => Promise<YaLeaderboards>;
}

declare global {
  interface Window {
    YaGames?: {
      init: () => Promise<YaSdk>;
    };
  }
}

export class YandexPlatform {
  private ysdk: YaSdk | null = null;
  private player: YaPlayer | null = null;
  private leaderboards: YaLeaderboards | null = null;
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

  private initialized = false;
  private pendingCloudData: SaveData | null = null;
  private cloudSaveTimer: number | null = null;

  public onPauseChange(cb: (paused: boolean) => void): void {
    this.pauseHandler = cb;
  }

  private syncPaused(): void {
    const paused = this.hiddenPaused || this.blurPaused || this.sdkPaused || this.adPaused;
    if (paused === this.lastEffectivePaused) return;
    this.lastEffectivePaused = paused;
    if (this.pauseHandler) {
      this.pauseHandler(paused);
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

    if (typeof window.YaGames?.init === 'function') {
      try {
        this.ysdk = await withTimeout(window.YaGames.init(), SDK_INIT_TIMEOUT_MS);

        // Системные события паузы Яндекс Игр (шторка, авторизация, оверлеи)
        if (typeof this.ysdk.on === 'function') {
          this.ysdk.on('game_api_pause', () => {
            this.flushCloudSave();
            this.sdkPaused = true;
            this.syncPaused();
          });
          this.ysdk.on('game_api_resume', () => {
            this.sdkPaused = false;
            this.syncPaused();
          });
        }

        if (this.ysdk.getPlayer) {
          try {
            this.player = await withTimeout(
              this.ysdk.getPlayer({ scopes: false }),
              SDK_INIT_TIMEOUT_MS,
            );
          } catch {
            this.player = null;
          }
        }

        if (this.ysdk.getLeaderboards) {
          try {
            this.leaderboards = await withTimeout(
              this.ysdk.getLeaderboards(),
              SDK_INIT_TIMEOUT_MS,
            );
          } catch {
            this.leaderboards = null;
          }
        }
      } catch {
        this.ysdk = null;
      }
    }
  }

  public getLang(): string | null {
    return this.ysdk?.environment?.i18n?.lang ?? null;
  }

  public hasRewardedAds(): boolean {
    return Boolean(this.ysdk?.adv?.showRewardedVideo || import.meta.env.DEV);
  }

  public hasLeaderboard(): boolean {
    return Boolean(this.leaderboards);
  }

  public ready(): void {
    try {
      this.ysdk?.features?.LoadingAPI?.ready();
    } catch {
      // ignore in local mock
    }
  }

  public gameplayStart(): void {
    if (this.gameplayActive) return;
    this.gameplayActive = true;
    try {
      this.ysdk?.features?.GameplayAPI?.start();
    } catch {
      // ignore in local mock
    }
  }

  public gameplayStop(): void {
    if (!this.gameplayActive) return;
    this.gameplayActive = false;
    try {
      this.ysdk?.features?.GameplayAPI?.stop();
    } catch {
      // ignore in local mock
    }
  }

  public async loadSave(): Promise<SaveData | null> {
    let cloudSave: SaveData | null = null;
    if (this.player) {
      try {
        const cloud = await withTimeout(this.player.getData(['save']), SDK_INIT_TIMEOUT_MS);
        if (cloud && isValidSaveCandidate(cloud.save)) {
          cloudSave = cloud.save;
        }
      } catch {
        // fallback to localStorage
      }
    }

    let localSave: SaveData | null = null;
    try {
      const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
      if (raw) {
        const parsed: unknown = JSON.parse(raw);
        if (isValidSaveCandidate(parsed)) {
          localSave = parsed;
        }
      }
    } catch {
      // ignore corrupted storage
    }

    if (cloudSave && localSave) {
      return getSaveUpdatedAt(localSave) > getSaveUpdatedAt(cloudSave)
        ? localSave
        : cloudSave;
    }

    return cloudSave ?? localSave;
  }

  /**
   * localStorage пишется сразу, а облачный player.setData() — с debounce,
   * чтобы не упираться в rate-limit Яндекс Игр при частых кликах/перетаскиваниях.
   */
  public saveData(data: SaveData): void {
    let serialized: string | null = null;
    try {
      serialized = JSON.stringify(data);
      localStorage.setItem(LOCAL_STORAGE_KEY, serialized);
    } catch {
      // ignore quota/serialization errors
    }

    if (!this.player || serialized === null) return;

    try {
      this.pendingCloudData = JSON.parse(serialized) as SaveData;
    } catch {
      return;
    }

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
    if (!this.player || !this.pendingCloudData) return;
    const payload = this.pendingCloudData;
    this.pendingCloudData = null;
    this.player.setData({ save: payload }, true).catch(() => {
      // Сохраняем снимок для повторной попытки, если не пришло более свежее сохранение
      if (!this.pendingCloudData) {
        this.pendingCloudData = payload;
      }
    });
  }

  public async submitScore(bestWave: number): Promise<void> {
    if (!this.leaderboards) return;
    const score = Math.max(0, Math.floor(bestWave));
    if (score <= 0 || score <= this.lastSubmittedScore) return;

    try {
      await this.leaderboards.setLeaderboardScore(LEADERBOARD_NAME, score);
      this.lastSubmittedScore = Math.max(this.lastSubmittedScore, score);
    } catch {
      // ignore if guest or leaderboard not yet configured in console
    }
  }

  public async getLeaderboardTop(
    fallbackBestWave: number,
    anonymousLabel: string,
    youLabel: string,
  ): Promise<LeaderboardEntry[]> {
    if (this.leaderboards) {
      try {
        const res = await this.leaderboards.getLeaderboardEntries(LEADERBOARD_NAME, {
          quantityTop: 10,
          includeUser: true,
          quantityAround: 1,
        });
        const entries = res.entries ?? [];
        if (entries.length > 0) {
          return entries.map((e) => ({
            rank: e.rank,
            name: e.player?.publicName?.trim() || anonymousLabel,
            score: e.score,
            isCurrentUser: res.userRank !== undefined && e.rank === res.userRank,
          }));
        }
      } catch {
        // fallback below
      }
    }

    // Локальный fallback / предпросмотр до публикации таблицы в консоли
    if (fallbackBestWave > 0) {
      return [{ rank: 1, name: youLabel, score: fallbackBestWave, isCurrentUser: true }];
    }
    return [];
  }

  public async maybeRequestReview(): Promise<boolean> {
    if (!this.ysdk?.feedback) return false;
    try {
      if (localStorage.getItem(REVIEW_ASKED_KEY) === '1') return false;
    } catch {
      // ignore
    }

    try {
      const check = await this.ysdk.feedback.canReview();
      if (!check.value) return false;
      const res = await this.ysdk.feedback.requestReview();
      try {
        localStorage.setItem(REVIEW_ASKED_KEY, '1');
      } catch {
        // ignore
      }
      return Boolean(res.feedbackSent);
    } catch {
      return false;
    }
  }

  public async maybePromptShortcut(): Promise<boolean> {
    if (!this.ysdk?.shortcut) return false;
    try {
      if (localStorage.getItem(SHORTCUT_ASKED_KEY) === '1') return false;
    } catch {
      // ignore
    }

    try {
      const check = await this.ysdk.shortcut.canShowPrompt();
      if (!check.canShow) return false;
      const res = await this.ysdk.shortcut.showPrompt();
      try {
        localStorage.setItem(SHORTCUT_ASKED_KEY, '1');
      } catch {
        // ignore
      }
      return res.outcome === 'accepted';
    } catch {
      return false;
    }
  }

  public showInterstitial(): Promise<void> {
    if (this.adInProgress) return Promise.resolve();
    const now = Date.now();
    if (now - this.lastInterstitialAt < INTERSTITIAL_COOLDOWN_MS) {
      return Promise.resolve();
    }

    if (!this.ysdk?.adv?.showFullscreenAdv) {
      this.lastInterstitialAt = now;
      return Promise.resolve();
    }

    this.adInProgress = true;
    const wasGameplayActive = this.gameplayActive;

    return new Promise((resolve) => {
      let settled = false;
      let timeoutId: number | null = null;

      const finish = (wasShown: boolean) => {
        if (settled) return;
        settled = true;
        if (timeoutId !== null) {
          window.clearTimeout(timeoutId);
          timeoutId = null;
        }
        if (wasShown) {
          this.lastInterstitialAt = Date.now();
        }
        this.adInProgress = false;
        this.adPaused = false;
        this.syncPaused();
        if (wasGameplayActive) this.gameplayStart();
        resolve();
      };

      timeoutId = window.setTimeout(() => finish(false), AD_OPEN_TIMEOUT_MS);

      try {
        this.ysdk!.adv!.showFullscreenAdv({
          callbacks: {
            onOpen: () => {
              if (settled) return;
              if (timeoutId !== null) {
                window.clearTimeout(timeoutId);
                timeoutId = window.setTimeout(() => finish(true), AD_ACTIVE_TIMEOUT_MS);
              }
              if (wasGameplayActive) this.gameplayStop();
              this.adPaused = true;
              this.syncPaused();
            },
            onClose: (wasShown) => {
              finish(Boolean(wasShown));
            },
            onError: () => {
              finish(false);
            },
          },
        });
      } catch {
        finish(false);
      }
    });
  }

  public showRewarded(): Promise<boolean> {
    if (this.adInProgress) return Promise.resolve(false);
    if (!this.ysdk?.adv?.showRewardedVideo) {
      // Локальный mock только в dev-режиме; в production без SDK награду не выдаём
      return Promise.resolve(Boolean(import.meta.env.DEV));
    }

    this.adInProgress = true;
    const wasGameplayActive = this.gameplayActive;

    return new Promise((resolve) => {
      let rewarded = false;
      let opened = false;
      let settled = false;
      let timeoutId: number | null = null;

      const finish = (grantReward: boolean) => {
        if (settled) return;
        settled = true;
        if (timeoutId !== null) {
          window.clearTimeout(timeoutId);
          timeoutId = null;
        }
        if (grantReward || opened) {
          this.lastInterstitialAt = Date.now();
        }
        this.adInProgress = false;
        this.adPaused = false;
        this.syncPaused();
        if (wasGameplayActive) this.gameplayStart();
        resolve(grantReward);
      };

      timeoutId = window.setTimeout(() => finish(false), AD_OPEN_TIMEOUT_MS);

      try {
        this.ysdk!.adv!.showRewardedVideo({
          callbacks: {
            onOpen: () => {
              if (settled) return;
              opened = true;
              if (timeoutId !== null) {
                window.clearTimeout(timeoutId);
                timeoutId = window.setTimeout(() => finish(rewarded), AD_ACTIVE_TIMEOUT_MS);
              }
              if (wasGameplayActive) this.gameplayStop();
              this.adPaused = true;
              this.syncPaused();
            },
            onRewarded: () => {
              if (!settled) {
                rewarded = true;
              }
            },
            onClose: () => {
              finish(rewarded);
            },
            onError: () => {
              finish(rewarded);
            },
          },
        });
      } catch {
        finish(rewarded);
      }
    });
  }
}
