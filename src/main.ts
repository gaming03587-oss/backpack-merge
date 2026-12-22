import './style.css';
import './ui/theme.css';
import { sound } from './audio/sound';
import { formatLoopNumeral, getBiomeForWave } from './config/biomes';
import { IAP_PRODUCTS } from './config/iap';
import { rollModifierChoices } from './config/modifiers';
import { getLang, initLang, t } from './i18n';
import { GamePushPlatform } from './platform/gamepush';
import { GameStore } from './state/store';
import {
  FIXED_DT,
  createBattleSimulation,
  stepBattle,
  type BattleSimulation,
} from './systems/battleEngine';
import { BattleCanvasRenderer } from './ui/battleCanvas';
import { DomScreens } from './ui/domScreens';
import { ensureItemArtDefs } from './ui/itemArt';
import { preloadBattleAssets } from './ui/sprites';
import type { IapProductId } from './types';

// Отключаем контекстное меню и случайный скролл клавиатурой (требования модерации веб-площадок)
window.addEventListener('contextmenu', (e) => e.preventDefault());
window.addEventListener(
  'keydown',
  (e) => {
    if (e.target instanceof HTMLInputElement && e.target.type === 'range') return;
    if (e.code === 'Space') {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (
        tag === 'BUTTON' ||
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        tag === 'A' ||
        target?.isContentEditable
      ) {
        return;
      }
      e.preventDefault();
      return;
    }
    if (
      e.code === 'ArrowUp' ||
      e.code === 'ArrowDown' ||
      e.code === 'ArrowLeft' ||
      e.code === 'ArrowRight'
    ) {
      e.preventDefault();
    }
  },
  { passive: false },
);

async function bootstrap(): Promise<void> {
  ensureItemArtDefs();
  preloadBattleAssets();
  const uiRoot = document.getElementById('ui-root');
  const canvas = document.getElementById('battle') as HTMLCanvasElement | null;
  if (!uiRoot || !canvas) {
    throw new Error('Root elements #ui-root or #battle not found');
  }

  const platform = new GamePushPlatform();
  initLang(null);
  canvas.setAttribute('aria-label', t('battleArenaLabel'));

  const store = new GameStore();
  store.setPersistCallback((data) => platform.saveData(data));

  // Hydrate synchronously from localStorage for instant 0ms first paint
  store.hydrate(platform.loadLocalSaveSync());
  platform.setAdsDisabled(store.isNoAds());

  let purchaseFlowActive = false;

  const syncPurchases = async (): Promise<number> => {
    if (purchaseFlowActive) return 0;
    purchaseFlowActive = true;
    try {
      const ownedOrPending = await platform.fetchOwnedOrPendingPurchases();
      let appliedCount = 0;
      let needsFlush = false;

      for (const entry of ownedOrPending) {
        const id: IapProductId = typeof entry === 'string' ? entry : entry;
        const def = IAP_PRODUCTS[id];
        if (!def) continue;
        if (def.consumable) {
          // Consume only if confirmed applied or already granted; avoid re-granting on failed consume
          const consumeKey = `pending_consume:${id}`;
          const alreadyGranted = store.hasGrantedPurchase?.(consumeKey) ?? false;
          if (!alreadyGranted) {
            const applied = store.applyIapProduct(id);
            if (applied) {
              appliedCount += 1;
              needsFlush = true;
            }
          }
          if (needsFlush) {
            await platform.flushCloudSave();
            needsFlush = false;
          }
          await platform.consumeProduct(id);
        } else {
          const applied = store.applyIapProduct(id);
          if (applied) {
            appliedCount += 1;
            needsFlush = true;
          }
        }
      }

      platform.setAdsDisabled(store.isNoAds());
      if (needsFlush) {
        await platform.flushCloudSave();
      }
      return appliedCount;
    } finally {
      purchaseFlowActive = false;
    }
  };

  const renderer = new BattleCanvasRenderer(canvas);

  let currentSim: BattleSimulation | null = null;
  let accumulator = 0;
  let battleEndDelay = 0;
  let isPaused = false;
  let sdkMuted = false;
  let godMode = false;
  let lastFrameTime = performance.now();

  let frame: number | null = null;
  function scheduleBattle(): void {
    if (frame === null && !isPaused && currentSim && store.screen === 'BATTLE') {
      frame = requestAnimationFrame(loop);
    }
  }

  platform.onPauseChange((paused) => {
    isPaused = paused;
    sound.setSystemMuted(isPaused || sdkMuted);
    document.documentElement.classList.toggle('game-paused', paused);
    if (paused) {
      if (frame !== null) cancelAnimationFrame(frame);
      frame = null;
    } else {
      lastFrameTime = performance.now();
      if (currentSim) renderer.resize();
      scheduleBattle();
    }
  });

  platform.onSdkMuteChange((muted) => {
    sdkMuted = muted;
    sound.setSystemMuted(isPaused || sdkMuted);
  });

  const ui = new DomScreens(uiRoot, store, {
    onStartNewRun: () => {
      store.startNewRun();
      platform.gameplayStart();
      platform.trackGoal('run_start', store.save.meta.selectedHero);
    },
    onContinueRun: () => {
      store.continueRun();
      platform.gameplayStart();
    },
    onStartBattle: () => {
      const run = store.save.activeRun;
      if (!run) return;
      if (!store.startBattle()) {
        if (run.pendingModifiers && run.pendingModifiers.length > 0) {
          ui.showToast(t('modModalSub'));
        } else {
          ui.showToast(t('toastNeedItem'));
        }
        return;
      }
      if (run.wave <= 3 || run.wave % 5 === 0) {
        platform.trackGoal('wave_start', run.wave);
      }
      currentSim = createBattleSimulation(run, store.save.meta, godMode);
      accumulator = 0;
      battleEndDelay = 0;
      renderer.resetEffects();
      renderer.resize();
      if (currentSim.events.length > 0) {
        renderer.pushEvents(currentSim.events);
      }
      if (currentSim.isBoss) {
        sound.playBossHorn();
      }
      sound.setBiome(getBiomeForWave(run.wave).id);
      sound.setBattleSpeed(run.speedMult);
      canvas.classList.add('visible');
      lastFrameTime = performance.now();
      scheduleBattle();
    },
    onToggleSpeed: () => {
      store.toggleSpeed();
      sound.setBattleSpeed(store.save.activeRun?.speedMult ?? 1);
    },
    onBackToMenu: () => {
      const fromResult = store.screen === 'RESULT';
      currentSim = null;
      canvas.classList.remove('visible');
      platform.gameplayStop();
      platform.flushCloudSave();
      store.goToMenu();
      if (fromResult) {
        void platform.showInterstitial();
      }
    },
    onRewardedDoubleCrystals: async () => {
      const ok = await platform.showRewarded();
      if (!ok) {
        ui.showToast(t('toastAdUnavailable'));
        return;
      }
      if (store.doubleResultCrystals()) {
        sound.playVictory();
        ui.showToast(t('toastDoubled'));
        platform.trackGoal('ad_rewarded_complete', 'double_crystals');
      }
    },
    onRewardedReroll: async () => {
      const ok = await platform.showRewarded();
      if (!ok) {
        ui.showToast(t('toastAdUnavailable'));
        return;
      }
      if (store.applyAdReroll()) {
        sound.playBuy();
        ui.showToast(t('toastAdReroll'));
        platform.trackGoal('ad_rewarded_complete', 'reroll');
      }
    },
    onRewardedGold: async () => {
      const ok = await platform.showRewarded();
      if (!ok) {
        ui.showToast(t('toastAdUnavailable'));
        return;
      }
      if (store.applyAdGold()) {
        sound.playBuy();
        ui.showToast(t('toastAdGold'));
        platform.trackGoal('ad_rewarded_complete', 'gold');
      }
    },
    onRewardedRevive: async () => {
      const ok = await platform.showRewarded();
      if (!ok) {
        ui.showToast(t('toastAdUnavailable'));
        return;
      }
      if (store.reviveFromDefeat()) {
        platform.gameplayStart();
        sound.playHeal();
        ui.showToast(t('toastRevived'));
        platform.trackGoal('ad_rewarded_complete', 'revive');
      }
    },
    onDeclineRevive: () => {
      const waveReached = store.save.activeRun?.wave ?? 1;
      sound.playDefeat();
      store.declineRevive();
      platform.gameplayStop();
      platform.flushCloudSave();
      platform.trackGoal('run_end', waveReached);
      void platform.submitScore(store.save.meta.bestWave);
    },
    onOpenLeaderboard: () =>
      platform.getLeaderboardTop(
        store.save.meta.bestWave,
        t('lbAnonymous'),
        t('lbYou'),
      ),
    isRewardedAvailable: () => platform.isRewardedAvailable(),
    isLeaderboardAvailable: () => platform.isLeaderboardAvailable(),
    isPaymentsAvailable: () => platform.isPaymentsAvailable(),
    onFetchIapCatalog: () => platform.fetchIapCatalog(),
    onPurchaseIap: async (id: IapProductId) => {
      const def = IAP_PRODUCTS[id];
      if (!def || purchaseFlowActive) return false;
      if (!def.consumable && store.isIapOwned(id)) return false;
      purchaseFlowActive = true;
      platform.trackGoal('iap_purchase_attempt', id);
      try {
        const res = await platform.purchaseProduct(id);
        if (!res.ok) {
          platform.trackGoal('iap_purchase_fail', res.cancelled ? `${id}:cancelled` : id);
          if (!res.cancelled) {
            ui.showToast(t('toastPurchaseFailed'));
          }
          return false;
        }
        const purchaseId = (res as { ok: boolean; cancelled?: boolean; purchaseId?: string }).purchaseId;
        const applied = store.applyIapProduct(id, purchaseId);
        platform.setAdsDisabled(store.isNoAds());
        await platform.flushCloudSave();
        if (def.consumable) {
          await platform.consumeProduct(id);
        }
        if (applied) {
          sound.playVictory();
          ui.showToast(t('iapToastSuccess'));
          platform.trackGoal('iap_purchase_success', id);
        }
        return true;
      } catch {
        platform.trackGoal('iap_purchase_fail', `${id}:error`);
        ui.showToast(t('toastPurchaseFailed'));
        return false;
      } finally {
        purchaseFlowActive = false;
      }
    },
    onRestoreIap: () => syncPurchases(),
    onLangChanged: (lang) => {
      canvas.setAttribute('aria-label', t('battleArenaLabel'));
      platform.setLang(lang);
    },
    onMuteChanged: (muted) => platform.notifyUserMute(muted),
    onTrackGoal: (event, value, onceKey) => platform.trackGoal(event, value, onceKey),
  });

  platform.onLangChange((lang) => {
    initLang(lang);
    canvas.setAttribute('aria-label', t('battleArenaLabel'));
    if (!ui.hasActiveDrag()) {
      ui.render();
    }
  });

  let sdkHydrated = false;
  let readyCalled = false;
  const hydrateFromSdk = async (): Promise<void> => {
    const sdkLang = platform.getLang();
    if (sdkLang) {
      initLang(sdkLang);
      canvas.setAttribute('aria-label', t('battleArenaLabel'));
    }
    if (platform.isSdkLoaded() && !sdkHydrated) {
      sdkHydrated = true;
      if (store.screen === 'MENU') {
        const cloudSave = await platform.loadSave();
        store.mergeCloudSave(cloudSave);
      }
      platform.setAdsDisabled(store.isNoAds());
      await syncPurchases();
      if (store.save.meta.bestWave > 0) {
        void platform.submitScore(store.save.meta.bestWave);
      }
    }
    if (!readyCalled) {
      readyCalled = true;
      platform.ready();
      platform.trackGoal('session_start', platform.getPlatformType(), 'session_start');
    }
    if (store.screen === 'MENU') {
      void platform.showPreloaderOnce();
    }
    if (!ui.hasActiveDrag() && store.screen !== 'BATTLE') {
      ui.render();
    }
  };

  platform.onLateInit(() => {
    void hydrateFromSdk();
  });

  store.subscribe(() => {
    const activeRun = store.save.activeRun;
    sound.setBiome(getBiomeForWave(activeRun?.wave ?? 1).id);
    sound.setBattleSpeed(activeRun?.speedMult ?? 1);
    if (store.screen !== 'BATTLE') {
      canvas.classList.remove('visible');
      sound.setAmbienceMode(store.screen === 'RESULT' ? 'none' : 'prep');
    } else {
      sound.setAmbienceMode('battle');
    }
    ui.render();
  });

  // Paint immediately so players never stare at a blank screen waiting for SDK CDN
  ui.render();
  void platform.init().then(() => hydrateFromSdk());

  // Отладочный режим (только в npm run dev; полностью вырезается из production dist.zip)
  if (import.meta.env.DEV) {
    const debugApi = {
      god: (on = true) => {
        godMode = on;
        ui.showToast(on ? 'GOD MODE: ON' : 'GOD MODE: OFF');
        return godMode;
      },
      wave: (n: number) => {
        if (!store.save.activeRun) store.startNewRun();
        const run = store.save.activeRun!;
        run.wave = Math.max(1, Math.floor(n));
        store.screen = 'PREP';
        store.persist();
        ui.render();
        return run.wave;
      },
      gold: (amount = 999) => {
        if (!store.save.activeRun) store.startNewRun();
        store.save.activeRun!.gold += amount;
        store.persist();
        ui.render();
        return store.save.activeRun!.gold;
      },
      crystals: (amount = 999) => {
        store.save.meta.crystals += amount;
        store.persist();
        ui.render();
        return store.save.meta.crystals;
      },
      tutorial: () => {
        store.save.meta.tutorialDone = false;
        store.tutorialStep = 0;
        if (!store.save.activeRun) store.startNewRun();
        store.screen = 'PREP';
        ui.render();
      },
      modifier: () => {
        if (!store.save.activeRun) store.startNewRun();
        const run = store.save.activeRun!;
        run.pendingModifiers = rollModifierChoices(run.modifiers, 3);
        store.screen = 'PREP';
        store.persist();
        ui.render();
        return run.pendingModifiers;
      },
    };
    (window as unknown as { __debug: typeof debugApi }).__debug = debugApi;
    console.info('[DEV] __debug ready: __debug.god(), __debug.wave(5|6|11|16|21), __debug.gold(), __debug.crystals(), __debug.modifier(), __debug.tutorial()');
  }

  // Главный цикл requestAnimationFrame (активен для Canvas-автобоя)
  function loop(now: number): void {
    frame = null;
    const rawDt = Math.max(0, Math.min((now - lastFrameTime) / 1000, 0.1));
    lastFrameTime = now;

    if (!isPaused && store.screen === 'BATTLE' && currentSim) {
      const run = store.save.activeRun;
      const speedMult = run ? run.speedMult : 1;

      if (currentSim.outcome === 'ongoing') {
        accumulator += rawDt * speedMult;
        while (accumulator >= FIXED_DT && currentSim.outcome === 'ongoing') {
          const events = stepBattle(currentSim, FIXED_DT);
          renderer.pushEvents(events);
          accumulator -= FIXED_DT;
        }
      } else {
        battleEndDelay += rawDt;
        if (battleEndDelay >= 0.85) {
          const outcome = currentSim.outcome;
          currentSim = null;
          const res = store.finishBattle(outcome);
          const goldSuffix = getLang() === 'ru' ? ' з.' : getLang() === 'tr' ? ' a.' : 'g';
          if (res.type === 'loop_complete') {
            sound.playLoopAdvance();
            const numeral = formatLoopNumeral(res.newLoop ?? 2);
            ui.showToast(`${t('loopLabel')} ${numeral}! +${res.goldReward ?? 0}${goldSuffix}`);
            platform.flushCloudSave();
            platform.trackGoal('loop_complete', res.newLoop ?? 2);
            void platform.submitScore(store.save.meta.bestWave);
            void platform.showInterstitial();
            if (res.waveCompleted === 20) {
              void platform.maybeRequestReview();
            }
          } else if (res.type === 'victory_wave') {
            sound.playVictory();
            ui.showToast(`${t('toastWin')} +${res.goldReward ?? 0}${goldSuffix}`);
            platform.flushCloudSave();
            if (res.waveCompleted && (res.waveCompleted <= 3 || res.waveCompleted % 5 === 0)) {
              platform.trackGoal('wave_win', res.waveCompleted);
            }
            void platform.submitScore(store.save.meta.bestWave);
            if (res.waveCompleted === 5) {
              void platform.maybeRequestReview();
            } else if (res.waveCompleted === 10) {
              void platform.maybePromptShortcut();
            }
            // Interstitial каждые 3 волны (никогда на 1-й волне; кулдаун >= 90с внутри SDK)
            if (res.waveCompleted && res.waveCompleted >= 3 && res.waveCompleted % 3 === 0) {
              void platform.showInterstitial();
            }
          } else if (res.type === 'lose_life') {
            sound.playDefeat();
            ui.showToast(`${t('toastLoseLife')} ${res.livesLeft ?? 0}`);
            platform.flushCloudSave();
          } else if (res.type === 'offer_revive') {
            platform.gameplayStop();
            if (!platform.isRewardedAvailable()) {
              const waveReached = store.save.activeRun?.wave ?? 1;
              sound.playDefeat();
              store.declineRevive();
              platform.flushCloudSave();
              platform.trackGoal('run_end', waveReached);
              void platform.submitScore(store.save.meta.bestWave);
            }
          } else if (res.type === 'defeat_run') {
            const waveReached = store.lastResult?.reachedWave ?? 1;
            sound.playDefeat();
            platform.gameplayStop();
            platform.flushCloudSave();
            platform.trackGoal('run_end', waveReached);
            void platform.submitScore(store.save.meta.bestWave);
          }
        }
      }

      if (currentSim) {
        renderer.render(currentSim, rawDt, speedMult, accumulator);
        ui.updateBattleDock(currentSim, accumulator);
      }
    }

    scheduleBattle();
  }
}

void bootstrap().catch((err) => {
  console.error('[Backpack Merge] Bootstrap failed:', err);
  const lang = (navigator.language || 'en').toLowerCase().slice(0, 2);
  const msg =
    lang === 'ru' || lang === 'uk' || lang === 'be' || lang === 'kk'
      ? 'Не удалось запустить игру. Обновите страницу.'
      : lang === 'tr'
        ? 'Oyun başlatılamadı. Lütfen sayfayı yenileyin.'
        : 'Failed to start game. Please reload the page.';
  const root = document.getElementById('ui-root') ?? document.body;
  root.textContent = msg;
  root.style.cssText =
    'display:flex;align-items:center;justify-content:center;min-height:100vh;padding:24px;color:#f3ead8;background:#14100c;font-family:sans-serif;text-align:center;';
});
