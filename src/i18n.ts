import { WAVES_PER_BIOME, getBiomeForWave, type BiomeId } from './config/biomes';
import type { ModifierTag } from './config/modifiers';
import type { HeroClassId, ItemId, ModifierId, UpgradeId } from './types';

export type Lang = 'ru' | 'en' | 'tr';

const LANG_KEY = 'backpack_merge_lang';
const RU_LANGS = new Set(['ru', 'be', 'kk', 'uk']);
const LANG_CYCLE: readonly Lang[] = ['ru', 'en', 'tr'];

let currentLang: Lang = 'ru';

export function initLang(sdkLang?: string | null): Lang {
  // Язык из SDK платформы (GamePush) имеет высший приоритет (требование модерации)
  if (sdkLang) {
    const rawSdk = sdkLang.toLowerCase().slice(0, 2);
    if (RU_LANGS.has(rawSdk)) {
      currentLang = 'ru';
    } else if (rawSdk === 'tr') {
      currentLang = 'tr';
    } else {
      currentLang = 'en';
    }
    document.documentElement.lang = currentLang;
    return currentLang;
  }

  try {
    const saved = localStorage.getItem(LANG_KEY);
    if (saved === 'ru' || saved === 'en' || saved === 'tr') {
      currentLang = saved;
      document.documentElement.lang = currentLang;
      return currentLang;
    }
  } catch {
    // ignore
  }

  const raw = (navigator.language || 'ru').toLowerCase().slice(0, 2);
  if (RU_LANGS.has(raw)) {
    currentLang = 'ru';
  } else if (raw === 'tr') {
    currentLang = 'tr';
  } else {
    currentLang = 'en';
  }
  document.documentElement.lang = currentLang;
  return currentLang;
}

export function getLang(): Lang {
  return currentLang;
}

// Combat readouts update each frame. Keep decimal formatting cheap and consistent.
export function formatStat(value: number, precision?: number): string {
  const raw = precision === undefined ? String(value) : value.toFixed(precision);
  return currentLang === 'en' ? raw : raw.replace('.', ',');
}

export function toggleLang(): Lang {
  const idx = LANG_CYCLE.indexOf(currentLang);
  currentLang = LANG_CYCLE[(idx + 1) % LANG_CYCLE.length];
  document.documentElement.lang = currentLang;
  try {
    localStorage.setItem(LANG_KEY, currentLang);
  } catch {
    // ignore
  }
  return currentLang;
}

const STRINGS = {
  ru: {
    subtitle: 'Укладывай снаряжение, объединяй дубликаты и круши боссов',
    crystals: 'Кристаллы',
    bestRecord: 'Рекорд',
    wave: 'Волна',
    boss: 'Босс',
    loopLabel: 'Круг',
    loopsCleared: 'Пройдено кругов',
    continueRun: 'Продолжить',
    newRun: 'В поход',
    mixer: 'Звук',
    music: 'Музыка',
    effects: 'Эффекты',
    undoSale: 'Вернуть',
    noSpace: 'Не помещается',
    noDelta: 'Без изменений',
    freshRun: 'Новый поход',
    replaceTitle: 'Начать заново?',
    replaceWarning: 'Текущий поход будет потерян.',
    cancelRun: 'Отмена',
    lockOffer: 'Закрепить товар',
    poisonHint: 'Яд накапливается и наносит урон каждую секунду.',
    moveHelp: 'Выбери предмет и ячейку клавишей Enter. Esc отменяет перенос.',
    slotLabel: 'Ячейка',
    beltLabel: 'Пояс',
    storageLabel: 'Склад · вне боя',
    upgradesTitle: 'Кузница наследия',
    lvl: 'Ур.',
    max: 'МАКС',
    menu: 'Меню',
    shopTitle: 'Лавка',
    packTitle: 'Рюкзак',
    beltTitle: 'Пояс',
    enemy: 'Враг',
    hero: 'Герой',
    armorLabel: 'Броня',
    poisonLabel: 'Яд',
    hpShort: 'ОЗ',
    blockedLabel: 'БЛОК',
    battleArenaLabel: 'Арена боя',
    soundLabel: 'Звук',
    langLabel: 'Язык',
    emptyBagHint: 'Перетащи предмет с пояса в рюкзак',
    sell: 'Скупщик',
    sold: 'Пусто',
    free: '0 з.',
    expandMax: 'Макс.',
    expandGrid: '+Слоты',
    toBattle: 'В бой',
    speed: 'Темп',
    fatigue: 'Изнурение',
    inspectorHint: 'Соединяй одинаковые предметы (Lv.1 → Lv.5). Соседние клетки дают синергию.',
    sellPrice: 'Скупка',
    aura: 'Аура',
    cd: 'КД',
    sec: 'с',
    crit: 'Крит',
    dmgShort: 'урона',
    victoryTitle: 'Победа',
    loopClearedTitle: 'Круг пройден',
    defeatTitle: 'Поход окончен',
    victoryDesc: 'Двадцатая волна и Дракон Бездны пали.',
    reachedWave: 'Пал на волне',
    newBest: 'Новый рекорд',
    clearedWaves: 'Пройдено волн',
    doubleCrystals: '×2 кристаллы (видео)',
    toMenu: 'В лагерь',
    reviveTitle: 'Второе дыхание',
    reviveDesc: 'Восстановить 1 жизнь за просмотр ролика и повторить бой?',
    reviveBtn: 'Вернуться в строй (+1 жизнь)',
    giveUpBtn: 'Завершить поход',
    adReroll: 'Обновить (видео)',
    adGold: '+8 золота',
    synergyActive: 'Синергия',
    toastMerge: 'Уровень предмета повышен',
    toastNeedItem: 'Положи хотя бы один предмет в рюкзак',
    toastAdUnavailable: 'Реклама сейчас недоступна',
    toastPurchaseFailed: 'Не удалось завершить покупку',
    toastAllSlotsLocked: 'Все слоты заморожены',
    toastDoubled: 'Награда удвоена',
    toastUpgraded: 'Улучшено',
    toastWin: 'Победа',
    toastLoseLife: 'Потеряна жизнь. Осталось:',
    toastAdGold: 'Получено +8 золота',
    toastAdReroll: 'Лавка обновлена',
    toastRevived: 'Герой снова в строю',
    toastFull: 'Нет свободных слотов',
    toastNoGold: 'Не хватает золота',
    toastExpanded: 'Рюкзак расширен',
    toastSold: 'Продано:',
    toastCantSellLast: 'Нужен предмет для боя — не хватит на замену',
    tutSkip: 'Пропустить',
    tutNext: 'Далее',
    tutDone: 'Понятно',
    tut1Title: 'Рюкзак героя',
    tut1Text: 'Снаряжение бьёт в бою само по таймеру. Перетаскивай предметы по клеткам.',
    tut2Title: 'Лавка торговца',
    tut2Text: 'Покупай снаряжение за золото. Наведи или зажми товар, чтобы увидеть статы.',
    tut3Title: 'Слияние и синергии',
    tut3Text: 'Соедини два одинаковых предмета — поднимешь уровень до Ур.5. Соседние клетки дают синергию.',
    tut4Title: 'Пояс, скупщик и бой',
    tut4Text: 'Запас храни на поясе, лишнее продавай за 50%. Готов — жми «В бой».',
    tut5Title: 'Вечное возвращение',
    tut5Text: 'Путь ведёт через 4 локации: Таверну, Склеп, Тёмный лес и Цитадель. После 20-й волны цикл замкнётся — ты вернёшься в Таверну на новом Круге с более сильными врагами и большей наградой. Приятной игры!',
    tutStart: 'В поход!',
    coachBuyMerge: 'Купи предмет с ▲ в лавке — его можно сразу объединить!',
    coachDoMerge: 'Перетащи одинаковые предметы друг на друга, чтобы усилить! ▲',
    loopBannerSub: 'Цикл пройден — ты вернулся в Таверну сильнее прежнего.',
    loopBonusPower: 'Урон, броня и лечение',
    loopBonusHp: 'Макс. ОЗ героя',
    loopBonusGold: 'Награда за круг и жизни',
    loopBonusShop2: 'В лавке чаще выпадают предметы Ур.2',
    loopBonusShop3: 'В лавке гарантированно Ур.2 и шанс Ур.3',
    loopBannerBtn: 'Продолжить путь',
    modModalTitle: 'Дар локации',
    modModalSub: 'Локация зачищена — выбери 1 модификатор на весь поход',
    modPickBtn: 'Взять',
    modToastPicked: 'Модификатор:',
    modBarLabel: 'Дары',
    playAgain: 'В новый поход',
    lbTitle: 'Таблица рекордов',
    lbLoading: 'Загрузка…',
    lbEmpty: 'Рекордов пока нет. Пройди первую волну!',
    lbAnonymous: 'Путник',
    lbYou: 'Вы',
    close: 'Закрыть',
    iapBtn: 'Магазин',
    iapTitle: 'Лавка казначея',
    iapSubtitle: 'Поддержка игры и ускорение прокачки Кузницы',
    iapLoading: 'Загрузка товаров…',
    iapEmpty: 'Товары пока недоступны на этой площадке.',
    iapOwned: 'Куплено',
    iapRestore: 'Восстановить',
    iapBadgeBest: 'Выгодно',
    iapToastSuccess: 'Покупка получена!',
    iapToastRestored: 'Покупки восстановлены',
    iapToastNone: 'Новых покупок не найдено',
    iapToastError: 'Не удалось завершить покупку',
    iapNoAdsName: 'Без рекламы',
    iapNoAdsDesc: 'Навсегда отключает межстраничную рекламу. Видео за награду остаются по желанию.',
    iapStarterName: 'Набор путника',
    iapStarterDesc: '+120 кристаллов и отключение межстраничной рекламы навсегда.',
    iapShardsSmallName: 'Мешочек кристаллов',
    iapShardsSmallDesc: '+60 кристаллов для улучшений в Кузнице наследия.',
    iapShardsLargeName: 'Сундук кристаллов',
    iapShardsLargeDesc: '+250 кристаллов для улучшений в Кузнице наследия.',
    heroSelectLabel: 'Выбери героя',
    recipesBtn: 'Рецепты',
    recipesTitle: 'Рецепты крафта',
    recipesSub: 'Перетащи два предмета одинакового уровня друг на друга в рюкзаке или на поясе, чтобы выковать легендарный артефакт.',
    toastCraft: 'Выковано:',
    craftedTag: 'Крафт',
  },
  en: {
    subtitle: 'Pack your gear, merge duplicates, and slay dungeon bosses',
    crystals: 'Shards',
    bestRecord: 'Best',
    wave: 'Wave',
    boss: 'Boss',
    loopLabel: 'Loop',
    loopsCleared: 'Loops Cleared',
    continueRun: 'Continue',
    newRun: 'Start Run',
    mixer: 'Sound',
    music: 'Music',
    effects: 'Effects',
    undoSale: 'Undo',
    noSpace: 'Doesn’t fit',
    noDelta: 'No change',
    freshRun: 'New run',
    replaceTitle: 'Start over?',
    replaceWarning: 'Your current run will be lost.',
    cancelRun: 'Cancel',
    lockOffer: 'Lock offer',
    poisonHint: 'Poison stacks and deals damage every second.',
    moveHelp: 'Press Enter on an item, then on a slot. Press Esc to cancel.',
    slotLabel: 'Slot',
    beltLabel: 'Belt',
    storageLabel: 'Storage · out of combat',
    upgradesTitle: 'Legacy Forge',
    lvl: 'Lv.',
    max: 'MAX',
    menu: 'Menu',
    shopTitle: 'Merchant',
    packTitle: 'Backpack',
    beltTitle: 'Belt',
    enemy: 'Foe',
    hero: 'Hero',
    armorLabel: 'Armor',
    poisonLabel: 'Poison',
    hpShort: 'HP',
    blockedLabel: 'BLOCK',
    battleArenaLabel: 'Battle Arena',
    soundLabel: 'Sound',
    langLabel: 'Language',
    emptyBagHint: 'Move an item from belt to backpack',
    sell: 'Sell',
    sold: 'Empty',
    free: '0g',
    expandMax: 'Max',
    expandGrid: '+Slots',
    toBattle: 'Fight',
    speed: 'Pace',
    fatigue: 'Fatigue',
    inspectorHint: 'Drag matching gear to merge (Lv.1 → Lv.5). Adjacent slots trigger synergies.',
    sellPrice: 'Sell',
    aura: 'Aura',
    cd: 'CD',
    sec: 's',
    crit: 'Crit',
    dmgShort: 'dmg',
    victoryTitle: 'Victory',
    loopClearedTitle: 'Loop Cleared',
    defeatTitle: 'Run Ended',
    victoryDesc: 'Wave 20 cleared and the Abyss Dragon is slain.',
    reachedWave: 'Fell on wave',
    newBest: 'New Best',
    clearedWaves: 'Waves Cleared',
    doubleCrystals: '×2 Crystals (Ad)',
    toMenu: 'Return to Camp',
    reviveTitle: 'Second Wind',
    reviveDesc: 'Watch a short ad to restore 1 life and retry this wave?',
    reviveBtn: 'Revive (+1 Life)',
    giveUpBtn: 'End Run',
    adReroll: 'Ad: Reroll',
    adGold: '+8 Gold',
    synergyActive: 'Synergy',
    toastMerge: 'Gear upgraded',
    toastNeedItem: 'Place at least one item in the backpack',
    toastAdUnavailable: 'Ad unavailable right now',
    toastPurchaseFailed: 'Could not complete purchase',
    toastAllSlotsLocked: 'All slots are locked',
    toastDoubled: 'Shards doubled',
    toastUpgraded: 'Upgraded',
    toastWin: 'Victory',
    toastLoseLife: 'Life lost. Remaining:',
    toastAdGold: 'Gained +8 gold',
    toastAdReroll: 'Merchant restocked',
    toastRevived: 'Back in the fight',
    toastFull: 'No free slots left',
    toastNoGold: 'Not enough gold',
    toastExpanded: 'Backpack expanded',
    toastSold: 'Sold:',
    toastCantSellLast: "Need gear to fight — can't afford a replacement",
    tutSkip: 'Skip',
    tutNext: 'Next',
    tutDone: 'Got it',
    tut1Title: 'Hero Backpack',
    tut1Text: 'Gear triggers automatically on its cooldown. Drag items freely across slots.',
    tut2Title: 'Merchant Stall',
    tut2Text: 'Buy gear with gold. Hover or hold any item to check its stats first.',
    tut3Title: 'Merge & Synergies',
    tut3Text: 'Merge two matching items to upgrade up to Lv.5. Adjacent slots grant synergies.',
    tut4Title: 'Belt, Sell & Fight',
    tut4Text: 'Keep spares on the belt or drag extras to Sell for 50%. Press Fight when ready.',
    tut5Title: 'Eternal Return',
    tut5Text: 'Your path crosses 4 realms: Tavern, Crypt, Dark Forest, and Citadel. After Wave 20 the cycle loops back to the Tavern with stronger foes and richer rewards. Enjoy the game!',
    tutStart: 'Let’s play!',
    coachBuyMerge: 'Buy the ▲ item in the shop — you can merge it right away!',
    coachDoMerge: 'Drag identical items onto each other to upgrade! ▲',
    loopBannerSub: 'Cycle cleared — you return to the Tavern stronger than before.',
    loopBonusPower: 'Damage, Armor & Heal',
    loopBonusHp: 'Hero Max HP',
    loopBonusGold: 'Loop bounty & lives restored',
    loopBonusShop2: 'Merchant now frequently stocks Lv.2 gear',
    loopBonusShop3: 'Merchant now guarantees Lv.2+ and stocks Lv.3',
    loopBannerBtn: 'Continue Journey',
    modModalTitle: 'Realm Boon',
    modModalSub: 'Realm cleared — choose 1 modifier for this run',
    modPickBtn: 'Choose',
    modToastPicked: 'Boon:',
    modBarLabel: 'Boons',
    playAgain: 'Play Again',
    lbTitle: 'Leaderboard',
    lbLoading: 'Loading…',
    lbEmpty: 'No records yet. Clear your first wave!',
    lbAnonymous: 'Traveler',
    lbYou: 'You',
    close: 'Close',
    iapBtn: 'Shop',
    iapTitle: 'Treasury',
    iapSubtitle: 'Support the game and speed up Forge upgrades',
    iapLoading: 'Loading offers…',
    iapEmpty: 'No offers are available on this platform yet.',
    iapOwned: 'Owned',
    iapRestore: 'Restore',
    iapBadgeBest: 'Best Value',
    iapToastSuccess: 'Purchase complete!',
    iapToastRestored: 'Purchases restored',
    iapToastNone: 'No new purchases found',
    iapToastError: 'Could not complete purchase',
    iapNoAdsName: 'No Ads',
    iapNoAdsDesc: 'Permanently removes interstitial ads. Rewarded videos remain optional.',
    iapStarterName: 'Starter Pack',
    iapStarterDesc: '+120 shards and permanent removal of interstitial ads.',
    iapShardsSmallName: 'Pouch of Shards',
    iapShardsSmallDesc: '+60 shards for permanent Legacy Forge upgrades.',
    iapShardsLargeName: 'Chest of Shards',
    iapShardsLargeDesc: '+250 shards for permanent Legacy Forge upgrades.',
    heroSelectLabel: 'Choose Hero',
    recipesBtn: 'Recipes',
    recipesTitle: 'Craft Recipes',
    recipesSub: 'Drag two matching-level ingredients onto each other in your pack or belt to forge a legendary item.',
    toastCraft: 'Forged:',
    craftedTag: 'Crafted',
  },
  tr: {
    subtitle: 'Ekipmanını yerleştir, aynılarını birleştir ve bossları yen',
    crystals: 'Kristal',
    bestRecord: 'Rekor',
    wave: 'Dalga',
    boss: 'Boss',
    loopLabel: 'Tur',
    loopsCleared: 'Tamamlanan Tur',
    continueRun: 'Devam Et',
    newRun: 'Yola Çık',
    mixer: 'Ses',
    music: 'Müzik',
    effects: 'Efektler',
    undoSale: 'Geri al',
    noSpace: 'Sığmıyor',
    noDelta: 'Değişiklik yok',
    freshRun: 'Yeni sefer',
    replaceTitle: 'Yeniden başla?',
    replaceWarning: 'Mevcut seferin kaybolacak.',
    cancelRun: 'İptal',
    lockOffer: 'Ürünü kilitle',
    poisonHint: 'Zehir birikir ve her saniye hasar verir.',
    moveHelp: 'Enter ile eşya ve yuva seç. Esc ile iptal et.',
    slotLabel: 'Yuva',
    beltLabel: 'Kemer',
    storageLabel: 'Depo · savaş dışı',
    upgradesTitle: 'Miras Ocağı',
    lvl: 'Sv.',
    max: 'MAKS',
    menu: 'Menü',
    shopTitle: 'Dükkan',
    packTitle: 'Çanta',
    beltTitle: 'Kemer',
    enemy: 'Düşman',
    hero: 'Kahraman',
    armorLabel: 'Zırh',
    poisonLabel: 'Zehir',
    hpShort: 'Can',
    blockedLabel: 'BLOK',
    battleArenaLabel: 'Savaş Arenası',
    soundLabel: 'Ses',
    langLabel: 'Dil',
    emptyBagHint: 'Kemerden çantaya bir eşya taşı',
    sell: 'Sat',
    sold: 'Boş',
    free: '0 a.',
    expandMax: 'Maks',
    expandGrid: '+Yuva',
    toBattle: 'Savaş',
    speed: 'Hız',
    fatigue: 'Yorgunluk',
    inspectorHint: 'Aynı eşyaları üst üste sürükleyip birleştir (Sv.1 → Sv.5). Komşu yuvalar sinerji verir.',
    sellPrice: 'Satış',
    aura: 'Aura',
    cd: 'BS',
    sec: 'sn',
    crit: 'Kritik',
    dmgShort: 'hsr',
    victoryTitle: 'Zafer',
    loopClearedTitle: 'Tur Tamamlandı',
    defeatTitle: 'Sefer Bitti',
    victoryDesc: '20. dalga geçildi ve Hiçlik Ejderhası yenildi.',
    reachedWave: 'Ulaşılan dalga',
    newBest: 'Yeni Rekor',
    clearedWaves: 'Geçilen Dalga',
    doubleCrystals: '×2 Kristal (Reklam)',
    toMenu: 'Kampa Dön',
    reviveTitle: 'İkinci Nefes',
    reviveDesc: 'Kısa reklam izleyip +1 can kazan ve bu dalgayı tekrar dene?',
    reviveBtn: 'Diril (+1 Can)',
    giveUpBtn: 'Seferi Bitir',
    adReroll: 'Reklam: Yenile',
    adGold: '+8 Altın',
    synergyActive: 'Sinerji',
    toastMerge: 'Eşya seviyesi yükseldi',
    toastNeedItem: 'Çantaya en az bir eşya koy',
    toastAdUnavailable: 'Reklam şu an kullanılamıyor',
    toastPurchaseFailed: 'Satın alma tamamlanamadı',
    toastAllSlotsLocked: 'Tüm yuvalar kilitli',
    toastDoubled: 'Ödül ikiye katlandı',
    toastUpgraded: 'Geliştirildi',
    toastWin: 'Zafer',
    toastLoseLife: 'Can kaybedildi. Kalan:',
    toastAdGold: '+8 altın kazanıldı',
    toastAdReroll: 'Dükkan yenilendi',
    toastRevived: 'Savaşa geri döndün',
    toastFull: 'Boş yuva kalmadı',
    toastNoGold: 'Yeterli altın yok',
    toastExpanded: 'Çanta genişletildi',
    toastSold: 'Satıldı:',
    toastCantSellLast: 'Savaşmak için eşya lazım — yenisini alamazsın',
    tutSkip: 'Geç',
    tutNext: 'İleri',
    tutDone: 'Tamam',
    tut1Title: 'Kahramanın Çantası',
    tut1Text: 'Çantadaki eşyalar savaşta otomatik çalışır. Eşyaları dilediğin yuvaya sürükle.',
    tut2Title: 'Tüccar Tezgahı',
    tut2Text: 'Altınla eşya al. Özelliklerini görmek için üzerine gel veya basılı tut.',
    tut3Title: 'Birleştirme ve Sinerji',
    tut3Text: 'Aynı iki eşyayı birleştirip Sv.5’e yükselt. Komşu yuvalar sinerji verir.',
    tut4Title: 'Kemer, Satış ve Savaş',
    tut4Text: 'Yedekleri kemerde tut, fazlalıkları %50 fiyatına sat. Hazırsan «Savaş»a bas.',
    tut5Title: 'Ebedi Dönüş',
    tut5Text: 'Yolun 4 diyardan geçer: Han, Mahzen, Karanlık Orman ve Kale. 20. dalgadan sonra döngü yeni bir Turda daha güçlü düşmanlar ve daha büyük ödüllerle devam eder. İyi oyunlar!',
    tutStart: 'Başla!',
    coachBuyMerge: 'Dükkândan ▲ eşyasını al — hemen birleştirebilirsin!',
    coachDoMerge: 'Güçlendirmek için aynı eşyaları üst üste sürükle! ▲',
    loopBannerSub: 'Tur tamamlandı — Hana her zamankinden daha güçlü döndün.',
    loopBonusPower: 'Hasar, Zırh ve İyileşme',
    loopBonusHp: 'Kahraman Maks. Can',
    loopBonusGold: 'Tur ödülü ve canlar yenilendi',
    loopBonusShop2: 'Dükkanda artık sıkça Sv.2 eşya çıkar',
    loopBonusShop3: 'Dükkanda en az Sv.2 ve Sv.3 şansı açıldı',
    loopBannerBtn: 'Yola Devam Et',
    modModalTitle: 'Diyar Armağanı',
    modModalSub: 'Diyar temizlendi — bu sefer için 1 güçlendirme seç',
    modPickBtn: 'Seç',
    modToastPicked: 'Güçlendirme:',
    modBarLabel: 'Armağanlar',
    playAgain: 'Tekrar Oyna',
    lbTitle: 'Liderlik Tablosu',
    lbLoading: 'Yükleniyor…',
    lbEmpty: 'Henüz rekor yok. İlk dalgayı geç!',
    lbAnonymous: 'Gezgin',
    lbYou: 'Sen',
    close: 'Kapat',
    iapBtn: 'Mağaza',
    iapTitle: 'Hazine',
    iapSubtitle: 'Oyunu destekle ve Ocak geliştirmelerini hızlandır',
    iapLoading: 'Teklifler yükleniyor…',
    iapEmpty: 'Bu platformda henüz teklif bulunmuyor.',
    iapOwned: 'Alındı',
    iapRestore: 'Geri Yükle',
    iapBadgeBest: 'En İyi',
    iapToastSuccess: 'Satın alma tamamlandı!',
    iapToastRestored: 'Satın alımlar geri yüklendi',
    iapToastNone: 'Yeni satın alım bulunamadı',
    iapToastError: 'Satın alma tamamlanamadı',
    iapNoAdsName: 'Reklamsız',
    iapNoAdsDesc: 'Geçiş reklamlarını kalıcı olarak kaldırır. Ödüllü videolar isteğe bağlı kalır.',
    iapStarterName: 'Başlangıç Paketi',
    iapStarterDesc: '+120 kristal ve geçiş reklamlarının kalıcı olarak kaldırılması.',
    iapShardsSmallName: 'Kristal Kesesi',
    iapShardsSmallDesc: 'Miras Ocağı geliştirmeleri için +60 kristal.',
    iapShardsLargeName: 'Kristal Sandığı',
    iapShardsLargeDesc: 'Miras Ocağı geliştirmeleri için +250 kristal.',
    heroSelectLabel: 'Kahraman Seç',
    recipesBtn: 'Tarifler',
    recipesTitle: 'Üretim Tarifleri',
    recipesSub: 'Efsanevi eşya dövmek için çantada veya kemerde aynı seviyedeki iki malzemeyi üst üste sürükle.',
    toastCraft: 'Dövüldü:',
    craftedTag: 'Üretim',
  },
} as const;

export type StringKey = keyof typeof STRINGS.ru;

export function t(key: StringKey): string {
  return STRINGS[currentLang][key];
}

const ITEM_TEXT: Record<Lang, Record<ItemId, { name: string; syn: string }>> = {
  ru: {
    sword: { name: 'Меч', syn: '+20% урона за соседнюю Броню или Меч' },
    dagger: { name: 'Кинжал', syn: '-10% КД (до -40%) за соседний Кинжал или Яд' },
    axe: { name: 'Топор', syn: '+35% урона, если рядом нет другого оружия' },
    shield: { name: 'Щит', syn: 'Броня в начале боя и по КД • +25% за соседнее оружие' },
    potion: { name: 'Зелье', syn: '+25% лечения за Броню, Посох яда или Эликсир крови рядом' },
    poison_staff: { name: 'Посох яда', syn: '+1 яд (макс. +3) за соседнее Зелье или Кинжал' },
    bow: { name: 'Лук', syn: '+12% шанса крита за пустую клетку рядом' },
    power_rune: { name: 'Руна силы', syn: 'Соседним оружию, броне и зельям: +18%×Ур. (без яда и рун)' },
    helm: { name: 'Шлем рыцаря', syn: 'Броня на старте и по КД • +20% за Броню или Зелье рядом' },
    vamp_fang: { name: 'Клык вампира', syn: 'Вампиризм 45% • +25% урона за Зелье или Яд рядом' },
    fire_orb: { name: 'Сфера огня', syn: 'Пробивает 50% брони • +20% урона за Руну или Оружие' },
    greatsword: { name: 'Двуручник', syn: 'Мощь 2×2 • +15% урона за соседнюю Броню или Руну' },
    flame_blade: { name: 'Огненный клинок', syn: 'Пробивает 40% брони • +20% за Броню, Руну или Сферу огня' },
    venom_fang: { name: 'Ядовитый клинок', syn: 'Удар +2 яда • -12% КД и +1 яд (до +2) за Кинжал, Зелье или Посох' },
    aegis: { name: 'Эгида света', syn: 'Броня + шипы 30% • +18% за Оружие или Руну' },
    blood_elixir: { name: 'Эликсир крови', syn: 'Хилит и тянет ОЗ • +22% за Броню, Посох яда или Клык вампира' },
  },
  en: {
    sword: { name: 'Sword', syn: '+20% DMG per adjacent Armor or Sword' },
    dagger: { name: 'Dagger', syn: '-10% CD (cap -40%) per adjacent Dagger or Poison' },
    axe: { name: 'Axe', syn: '+35% DMG when no other weapon is adjacent' },
    shield: { name: 'Shield', syn: 'Armor at start & on CD • +25% per adjacent weapon' },
    potion: { name: 'Potion', syn: '+25% Heal per adjacent Armor, Poison Staff, or Blood Elixir' },
    poison_staff: { name: 'Poison Staff', syn: '+1 Poison (max +3) per adjacent Potion or Dagger' },
    bow: { name: 'Bow', syn: '+12% Crit per empty side slot' },
    power_rune: { name: 'Power Rune', syn: 'Adjacent weapons, armor & heals: +18%×Lv (no poison/runes)' },
    helm: { name: 'Knight Helm', syn: 'Armor at start & on CD • +20% per adjacent Armor or Potion' },
    vamp_fang: { name: 'Vampire Fang', syn: '45% Lifesteal • +25% DMG per adjacent Potion or Poison' },
    fire_orb: { name: 'Fire Orb', syn: '50% Armor Pierce • +20% DMG per adjacent Rune or Weapon' },
    greatsword: { name: 'Greatsword', syn: 'Heavy 2×2 blade • +15% DMG per adjacent Armor or Rune' },
    flame_blade: { name: 'Flame Blade', syn: '40% Armor Pierce • +20% per Armor, Rune, or Fire Orb' },
    venom_fang: { name: 'Venom Blade', syn: 'Strike +2 Poison • -12% CD & +1 Poison (max +2) per Dagger, Potion, or Staff' },
    aegis: { name: 'Radiant Aegis', syn: 'Armor + 30% Thorns • +18% per Weapon or Rune' },
    blood_elixir: { name: 'Blood Elixir', syn: 'Heals & drains foe HP • +22% per Armor, Poison Staff, or Vamp Fang' },
  },
  tr: {
    sword: { name: 'Kılıç', syn: 'Komşu her Zırh veya Kılıç başına +%20 hasar' },
    dagger: { name: 'Hançer', syn: 'Komşu her Hançer veya Zehir başına -%10 BS (maks. -%40)' },
    axe: { name: 'Balta', syn: 'Yanında başka silah yoksa +%35 hasar' },
    shield: { name: 'Kalkan', syn: 'Savaş başında ve BS’de Zırh • komşu her silah için +%25' },
    potion: { name: 'İksir', syn: 'Komşu Zırh, Zehir Asası veya Kan İksiri için +%25 iyileşme' },
    poison_staff: { name: 'Zehir Asası', syn: 'Komşu her İksir veya Hançer için +1 zehir (maks. +3)' },
    bow: { name: 'Yay', syn: 'Komşu her boş yuva için +%12 kritik şansı' },
    power_rune: { name: 'Güç Rünü', syn: 'Komşu silah, zırh ve iksirlere +%18×Sv (zehir ve rün hariç)' },
    helm: { name: 'Şövalye Miğferi', syn: 'Başlangıçta ve BS’de Zırh • komşu Zırh veya İksir için +%20' },
    vamp_fang: { name: 'Vampir Dişi', syn: '%45 Can Çalma • komşu İksir veya Zehir için +%25' },
    fire_orb: { name: 'Ateş Küresi', syn: '%50 Zırh Delme • komşu Rün veya Silah için +%20' },
    greatsword: { name: 'Çift Elli Kılıç', syn: 'Güçlü 2×2 kılıç • komşu Zırh veya Rün için +%15' },
    flame_blade: { name: 'Alev Kılıcı', syn: '%40 Zırh Delme • komşu Zırh, Rün veya Ateş Küresi için +%20' },
    venom_fang: { name: 'Zehir Hançeri', syn: 'Vuruş +2 Zehir • Hançer, İksir veya Asa için -%12 BS ve +1 Zehir (maks. +2)' },
    aegis: { name: 'Işık Kalkanı', syn: 'Zırh + %30 Diken • Silah veya Rün için +%18' },
    blood_elixir: { name: 'Kan İksiri', syn: 'İyileştirir ve can emer • Zırh, Zehir Asası veya Vampir Dişi için +%22' },
  },
};

const HERO_TEXT: Record<Lang, Record<HeroClassId, { name: string; title: string; perk: string }>> = {
  ru: {
    knight: { name: 'Рыцарь', title: 'Стальной оплот', perk: '+20 ОЗ · +12 брони в начале боя · Меч + Щит' },
    rogue: { name: 'Разбойник', title: 'Тень клинка', perk: '+12% крит · -10% КД оружия · +3 з. · 2× Кинжал' },
    alchemist: { name: 'Алхимик', title: 'Мастер склянок', perk: '+15 ОЗ · +3 яда врагу на старте · +20% яд/хил' },
  },
  en: {
    knight: { name: 'Knight', title: 'Iron Bulwark', perk: '+20 HP · +12 Start Armor · Sword + Shield' },
    rogue: { name: 'Rogue', title: 'Shadow Blade', perk: '+12% Crit · -10% Weapon CD · +3g · 2× Dagger' },
    alchemist: { name: 'Alchemist', title: 'Plague Brewer', perk: '+15 HP · +3 Start Enemy Poison · +20% Poison & Heal' },
  },
  tr: {
    knight: { name: 'Şövalye', title: 'Demir Siper', perk: '+20 Can · +12 Başlangıç Zırhı · Kılıç + Kalkan' },
    rogue: { name: 'Haydut', title: 'Gölge Bıçağı', perk: '+%12 Kritik · -%10 Silah BS · +3 a. · 2× Hançer' },
    alchemist: { name: 'Simyacı', title: 'İksir Ustası', perk: '+15 Can · Düşmana +3 Zehir · +%20 Zehir/İyileşme' },
  },
};

export function tHeroName(id: HeroClassId): string {
  return HERO_TEXT[currentLang][id].name;
}

export function tHeroTitle(id: HeroClassId): string {
  return HERO_TEXT[currentLang][id].title;
}

export function tHeroPerk(id: HeroClassId): string {
  return HERO_TEXT[currentLang][id].perk;
}

export function tItemName(id: ItemId): string {
  return ITEM_TEXT[currentLang][id].name;
}

export function tItemSynergy(id: ItemId): string {
  return ITEM_TEXT[currentLang][id].syn;
}

export function tUpgradeName(id: UpgradeId): string {
  const names: Record<Lang, Record<UpgradeId, string>> = {
    ru: {
      max_hp: 'Закалка тела',
      start_gold: 'Кошель путника',
      dmg_mult: 'Острая сталь',
      def_mult: 'Крепкие латы',
      lucky_shop: 'Связи в гильдии',
    },
    en: {
      max_hp: 'Vitality',
      start_gold: 'Traveler’s Purse',
      dmg_mult: 'Keen Steel',
      def_mult: 'Heavy Plating',
      lucky_shop: 'Guild Favor',
    },
    tr: {
      max_hp: 'Dayanıklılık',
      start_gold: 'Yolcu Kesesi',
      dmg_mult: 'Keskin Çelik',
      def_mult: 'Kalın Zırh',
      lucky_shop: 'Tüccar Şansı',
    },
  };
  return names[currentLang][id];
}

export function tUpgradeDesc(id: UpgradeId, k: number): string {
  if (currentLang === 'ru') {
    switch (id) {
      case 'max_hp': return `${100 + 15 * k} ОЗ (+15 за ур.)`;
      case 'start_gold': return `${10 + 3 * k} золота на старте (+3 з.)`;
      case 'dmg_mult': return `+${k * 5}% к урону оружия`;
      case 'def_mult': return `+${k * 6}% к броне и зельям`;
      case 'lucky_shop':
        return `${k * 4}% шанс Ур.2 в лавке${k >= 3 ? ' · 1-е обновление 0 з.' : ' (с Ур.3 — 1-е обновление 0 з.)'}`;
    }
  }
  if (currentLang === 'tr') {
    switch (id) {
      case 'max_hp': return `${100 + 15 * k} Maks. Can (+15/sv)`;
      case 'start_gold': return `Başlangıçta ${10 + 3 * k} altın (+3 a.)`;
      case 'dmg_mult': return `Silah hasarı +%${k * 5}`;
      case 'def_mult': return `Zırh ve iksir +%${k * 6}`;
      case 'lucky_shop':
        return `Dükkanda %${k * 4} L2 şansı${k >= 3 ? ' · 1. yenileme 0 a.' : ' (Sv.3: 1. yenileme 0 a.)'}`;
    }
  }
  switch (id) {
    case 'max_hp': return `${100 + 15 * k} Max HP (+15/lv)`;
    case 'start_gold': return `${10 + 3 * k} starting gold (+3g)`;
    case 'dmg_mult': return `+${k * 5}% weapon damage`;
    case 'def_mult': return `+${k * 6}% armor & healing`;
    case 'lucky_shop':
      return `${k * 4}% Lv.2 shop chance${k >= 3 ? ' · 1st reroll 0g' : ' (Lv.3: 1st reroll 0g)'}`;
  }
}

const BIOME_NAMES: Record<Lang, Record<BiomeId, string>> = {
  ru: {
    tavern: 'Таверна',
    crypt: 'Забытый склеп',
    forest: 'Тёмный лес',
    citadel: 'Цитадель Бездны',
  },
  en: {
    tavern: 'Tavern',
    crypt: 'Forgotten Crypt',
    forest: 'Dark Forest',
    citadel: 'Abyss Citadel',
  },
  tr: {
    tavern: 'Han',
    crypt: 'Unutulmuş Mahzen',
    forest: 'Karanlık Orman',
    citadel: 'Hiçlik Kalesi',
  },
};

export function tBiomeName(id: BiomeId): string {
  return BIOME_NAMES[currentLang][id];
}

const ENEMY_NAMES: Record<Lang, Record<BiomeId, { regular: string[]; boss: string }>> = {
  ru: {
    tavern: {
      regular: ['Гоблин-налётчик', 'Пьяный громила', 'Разбойник с ножом', 'Орк-вышибала'],
      boss: 'Вожак стаи',
    },
    crypt: {
      regular: ['Костяной страж', 'Скелет-лучник', 'Склепный упырь', 'Павший латник'],
      boss: 'Рыцарь склепа',
    },
    forest: {
      regular: ['Лесной волк', 'Мшистый тролль', 'Тёмный друид', 'Ловчий ночи'],
      boss: 'Чумной владыка',
    },
    citadel: {
      regular: ['Адепт пепла', 'Базальтовый голем', 'Клинок Бездны', 'Страж врат'],
      boss: 'Дракон Бездны',
    },
  },
  en: {
    tavern: {
      regular: ['Goblin Raider', 'Tavern Brawler', 'Cutthroat', 'Orc Bouncer'],
      boss: 'Pack Warchief',
    },
    crypt: {
      regular: ['Bone Sentinel', 'Crypt Archer', 'Tomb Ghoul', 'Fallen Knight'],
      boss: 'Crypt Lord',
    },
    forest: {
      regular: ['Dire Wolf', 'Moss Troll', 'Dark Druid', 'Night Stalker'],
      boss: 'Plague Sovereign',
    },
    citadel: {
      regular: ['Ash Cultist', 'Basalt Golem', 'Abyss Blade', 'Gate Warden'],
      boss: 'Abyss Dragon',
    },
  },
  tr: {
    tavern: {
      regular: ['Goblin Akıncı', 'Han Kavgacısı', 'Bıçaklı Haydut', 'Ork Fedaisi'],
      boss: 'Sürü Lideri',
    },
    crypt: {
      regular: ['Kemik Nöbetçi', 'Mahzen Okçusu', 'Mezar Gulyabanisi', 'Düşmüş Şövalye'],
      boss: 'Mahzen Lordu',
    },
    forest: {
      regular: ['Korkunç Kurt', 'Yosun Trolü', 'Karanlık Druid', 'Gece Avcısı'],
      boss: 'Veba Hükümdarı',
    },
    citadel: {
      regular: ['Kül Müridi', 'Bazalt Golem', 'Hiçlik Kılıcı', 'Kapı Muhafızı'],
      boss: 'Hiçlik Ejderhası',
    },
  },
};

export function tEnemyName(wave: number, isBoss: boolean): string {
  const w = Number.isFinite(wave) ? Math.max(1, Math.floor(wave)) : 1;
  const biome = getBiomeForWave(w).id;
  const group = ENEMY_NAMES[currentLang][biome];
  if (isBoss) return group.boss;
  const slotInBiome = (w - 1) % WAVES_PER_BIOME;
  return group.regular[slotInBiome % group.regular.length];
}

const MODIFIER_TAG_TEXT: Record<Lang, Record<ModifierTag, string>> = {
  ru: {
    offense: 'Оружие',
    defense: 'Защита',
    tempo: 'Темп',
    crit: 'Крит',
    poison: 'Яд',
    vitality: 'Живучесть',
    economy: 'Лавка',
  },
  en: {
    offense: 'Offense',
    defense: 'Defense',
    tempo: 'Tempo',
    crit: 'Crit',
    poison: 'Poison',
    vitality: 'Vitality',
    economy: 'Economy',
  },
  tr: {
    offense: 'Saldırı',
    defense: 'Savunma',
    tempo: 'Hız',
    crit: 'Kritik',
    poison: 'Zehir',
    vitality: 'Can',
    economy: 'Ekonomi',
  },
};

export function tModifierTag(tag: ModifierTag): string {
  return MODIFIER_TAG_TEXT[currentLang][tag];
}

const MODIFIER_TEXT: Record<Lang, Record<ModifierId, { name: string; desc: string }>> = {
  ru: {
    blood_edge: {
      name: 'Заточка клинков',
      desc: '+14% к урону всего оружия в рюкзаке',
    },
    iron_bulwark: {
      name: 'Железный оплот',
      desc: '+16% к броне от щитов и лечению от зелий',
    },
    swift_hands: {
      name: 'Проворные руки',
      desc: '-7% к перезарядке всех предметов',
    },
    keen_eye: {
      name: 'Зоркий глаз',
      desc: '+8% к шансу крита оружия и +0,2× к силе крита',
    },
    venom_vial: {
      name: 'Едкий яд',
      desc: 'Посох яда даёт +2 яда, а враг начинает бой с +4 яда',
    },
    titan_heart: {
      name: 'Сердце титана',
      desc: '+35 к максимальному запасу ОЗ героя',
    },
    bastion_start: {
      name: 'Стартовый бастион',
      desc: 'В начале боя герой получает броню в размере 18% макс. ОЗ',
    },
    vampiric_strikes: {
      name: 'Кровожадность',
      desc: 'Каждый критический удар восстанавливает 5% макс. ОЗ',
    },
    thorns_mail: {
      name: 'Шипастая кольчуга',
      desc: 'Возвращает врагу 12% урона от каждой его атаки (мин. 4)',
    },
    merchant_favor: {
      name: 'Грамота гильдии',
      desc: '+4 з. за каждую победу и скидка 1 з. на обновление лавки',
    },
  },
  en: {
    blood_edge: {
      name: 'Blood Edge',
      desc: '+14% damage to all weapons in your pack',
    },
    iron_bulwark: {
      name: 'Iron Bulwark',
      desc: '+16% armor from shields and healing from potions',
    },
    swift_hands: {
      name: 'Swift Hands',
      desc: '-7% cooldown on all backpack gear',
    },
    keen_eye: {
      name: 'Keen Eye',
      desc: '+8% weapon crit chance and +0.2× crit multiplier',
    },
    venom_vial: {
      name: 'Venom Vial',
      desc: 'Poison Staff applies +2 poison; foes start battle with +4 poison',
    },
    titan_heart: {
      name: 'Titan Heart',
      desc: '+35 hero Max HP for this run',
    },
    bastion_start: {
      name: 'Opening Bastion',
      desc: 'Start every battle with Armor equal to 18% of Max HP',
    },
    vampiric_strikes: {
      name: 'Bloodthirst',
      desc: 'Every critical hit restores 5% of hero Max HP',
    },
    thorns_mail: {
      name: 'Thorned Mail',
      desc: 'Reflects 12% of each enemy attack back at them (min 4)',
    },
    merchant_favor: {
      name: 'Guild Charter',
      desc: '+4g after every victory and -1g shop reroll cost',
    },
  },
  tr: {
    blood_edge: {
      name: 'Keskin Ağız',
      desc: 'Çantadaki tüm silahların hasarına +%14',
    },
    iron_bulwark: {
      name: 'Demir Siper',
      desc: 'Kalkan zırhı ve iksir iyileşmesine +%16',
    },
    swift_hands: {
      name: 'Çevik Eller',
      desc: 'Tüm eşyaların bekleme süresine -%7',
    },
    keen_eye: {
      name: 'Keskin Göz',
      desc: 'Silah kritik şansına +%8 ve kritik çarpanına +0,2×',
    },
    venom_vial: {
      name: 'Yakıcı Zehir',
      desc: 'Zehir Asası +2 zehir verir; düşman savaşa +4 zehirle başlar',
    },
    titan_heart: {
      name: 'Titan Kalbi',
      desc: 'Kahramanın maksimum canına +35',
    },
    bastion_start: {
      name: 'Başlangıç Siperi',
      desc: 'Her savaşa Maks. Canın %18’i kadar Zırhla başla',
    },
    vampiric_strikes: {
      name: 'Kan Susuzluğu',
      desc: 'Her kritik vuruş Maks. Canın %5’ini yeniler',
    },
    thorns_mail: {
      name: 'Dikenli Zırh',
      desc: 'Düşmanın her saldırısının %12’sini geri yansıtır (en az 4)',
    },
    merchant_favor: {
      name: 'Lonca Beratı',
      desc: 'Her zaferde +4 a. ve dükkan yenileme ücretinde -1 a. indirim',
    },
  },
};

export function tModifierName(id: ModifierId): string {
  return MODIFIER_TEXT[currentLang][id].name;
}

export function tModifierDesc(id: ModifierId): string {
  return MODIFIER_TEXT[currentLang][id].desc;
}

export function tModifierTotalDesc(id: ModifierId, stacks: number): string {
  const n = Math.max(1, stacks);
  if (currentLang === 'ru') {
    switch (id) {
      case 'blood_edge': return `+${n * 14}% к урону всего оружия`;
      case 'iron_bulwark': return `+${n * 16}% к броне и лечению`;
      case 'swift_hands': return `-${n * 7}% к перезарядке всех предметов`;
      case 'keen_eye': return `+${n * 8}% крит. шанса и +${formatStat(n * 0.2, 1)}× крит. урона`;
      case 'venom_vial': return `+${n * 2} яда с посоха и +${n * 4} яда врагу на старте`;
      case 'titan_heart': return `+${n * 35} к макс. ОЗ героя`;
      case 'bastion_start': return `+${n * 18}% макс. ОЗ в виде стартовой брони`;
      case 'vampiric_strikes': return `Криты лечат на ${n * 5}% макс. ОЗ`;
      case 'thorns_mail': return `Отражает ${n * 12}% атаки врага обратно (мин. 4)`;
      case 'merchant_favor': return `+${n * 4} з. за победу и -${n} з. к цене обновления`;
    }
  }
  if (currentLang === 'tr') {
    switch (id) {
      case 'blood_edge': return `Tüm silah hasarına +%${n * 14}`;
      case 'iron_bulwark': return `Zırh ve iyileşmeye +%${n * 16}`;
      case 'swift_hands': return `Tüm bekleme sürelerine -%${n * 7}`;
      case 'keen_eye': return `+%${n * 8} kritik şansı ve +${formatStat(n * 0.2, 1)}× kritik hasar`;
      case 'venom_vial': return `Asadan +${n * 2} zehir ve savaş başında düşmana +${n * 4} zehir`;
      case 'titan_heart': return `Kahraman Maks. Canına +${n * 35}`;
      case 'bastion_start': return `Savaş başında +%${n * 18} Maks. Can kadar Zırh`;
      case 'vampiric_strikes': return `Kritik vuruşlar Maks. Canın %${n * 5}’ini yeniler`;
      case 'thorns_mail': return `Düşman saldırısının %${n * 12}’ini geri yansıtır (en az 4)`;
      case 'merchant_favor': return `Zafer başına +${n * 4} a. ve yenilemede -${n} a.`;
    }
  }
  switch (id) {
    case 'blood_edge': return `+${n * 14}% damage to all weapons`;
    case 'iron_bulwark': return `+${n * 16}% armor & healing`;
    case 'swift_hands': return `-${n * 7}% cooldown on all gear`;
    case 'keen_eye': return `+${n * 8}% crit chance and +${formatStat(n * 0.2, 1)}× crit dmg`;
    case 'venom_vial': return `+${n * 2} staff poison & +${n * 4} start poison`;
    case 'titan_heart': return `+${n * 35} Hero Max HP`;
    case 'bastion_start': return `Start combat with +${n * 18}% Max HP as Armor`;
    case 'vampiric_strikes': return `Critical hits heal ${n * 5}% Max HP`;
    case 'thorns_mail': return `Reflects ${n * 12}% of enemy attack damage (min 4)`;
    case 'merchant_favor': return `+${n * 4}g per win and -${n}g reroll cost`;
  }
}
