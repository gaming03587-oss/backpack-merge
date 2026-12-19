# Витрина GamePush — Backpack Merge

> **Примечание:** Этот файл описывает сборку на ветке `main` (GamePush SDK, `projectId=35502`). В локальной папке `upload-v14/` лежит отдельный архив v14 (с доп. контентом).

Технические настройки в панели GamePush:
- **Архив игры:** `dist.zip`
- **Project ID:** `35502`
- **Ориентация:** любая (поддерживается портрет на мобильных и ландшафт на ПК)
- **Языки:** Русский (`ru`), Английский (`en`), Турецкий (`tr`)
- **Лидерборд:** поле игрока **`score`**, сортировка `DESC` (по убыванию), `limit: 10`, `withMe: 'first'`.
- **Облачные сохранения:** ключ **`save`** (`gp.player.get` / `gp.player.set` + `gp.player.sync`).
- **Реклама:** Preloader (один раз при старте) + Fullscreen (кулдаун ≥90с, каждые 3 волны, при завершении Круга на волнах 20, 40... и при выходе с экрана результатов) + 4 Rewarded-слота (бесплатное обновление лавки, +8g, воскрешение +1 жизнь, ×2 кристаллов).

---

## Русский (RU)

### Название
`Backpack Merge: Рюкзак Героя`

### Короткое описание (до 100 символов)
`Собирай рюкзак, объединяй снаряжение до L5, лови синергии и пройди бесконечный цикл подземелий!`
*(95 символов)*

### Полное описание
Уложи снаряжение с умом и отправь героя в автобой!

**Backpack Merge** — тактический рогалик про организацию рюкзака и слияние предметов. Между волнами закупайся в лавке, объединяй одинаковое оружие, щиты и зелья до 5-го уровня и расставляй их так, чтобы соседние клетки усиливали друг друга.

- **Слияние и синергии:** мечи усиливаются рядом со щитами, кинжалы ускоряют друг друга, лук получает криты от пустых клеток, а Руна силы усиливает соседние оружие, щиты и зелья (кроме яда и других рун).
- **4 локации и Вечное возвращение:** пройди Таверну, Забытый склеп, Тёмный лес и Цитадель Бездны. После 20-й волны круг замкнётся — враги станут сильнее, но и герой получит бонусы к силе, здоровью и более редкие товары в лавке.
- **Дары локаций:** после каждого босса выбирай 1 из 3 модификаторов на забег — от вампиризма на критах и шипастой брони до стартового яда и скидок в лавке.
- **Кузница наследия:** трать добытые кристаллы на постоянные улучшения и бей рекорды в таблице лидеров.

### Как играть
Перетаскивай предметы в рюкзак, накладывай одинаковые друг на друга для повышения уровня и следи за подсветкой синергий. Лишнее снаряжение держи на поясе или перетаскивай к скупщику за половину цены. Наведи курсор или зажми товар в лавке, чтобы посмотреть его характеристики. Когда сборка готова — жми «В бой»!

### Теги / Категория
Категория: **Стратегии** (или **Ролевые / RPG**)  
Теги: `рюкзак`, `мердж`, `автобаттлер`, `рогалик`, `фэнтези`, `подземелье`

---

## English (EN)

### Title
`Backpack Merge: Hero's Pack`

### Short Description (under 100 chars)
`Pack your gear, merge items up to L5, trigger synergies, and conquer endless dungeon loops!`
*(91 chars)*

### Full Description
Pack smart, merge duplicates, and watch your build crush dungeon bosses!

**Backpack Merge** is a tactical inventory-management roguelite auto-battler. Between waves, browse the merchant stall, merge matching weapons, shields, and potions up to Level 5, and arrange adjacent tiles to unlock powerful synergies.

- **Merge & Synergies:** Swords gain damage next to Shields, Daggers speed each other up, Bows gain crit chance from empty slots, and Power Runes boost adjacent weapons, shields, and potions (excluding poison and other runes).
- **4 Realms & Eternal Return:** Fight through the Tavern, Forgotten Crypt, Dark Forest, and Abyss Citadel. Clear Wave 20 to enter a new Loop with tougher foes, permanent run bonuses, and higher-tier merchant stock.
- **Realm Boons:** After every biome boss, pick 1 of 3 modifiers for your run — from crit lifesteal and thorned armor to opening poison and merchant discounts.
- **Legacy Forge:** Spend shards on permanent upgrades and climb the wave leaderboard.

### How to Play
Drag gear into your backpack, drop matching items together to merge them, and check adjacent synergy highlights. Store spares on the belt or drag unwanted items to Sell for 50% gold. Hover or press-and-hold any merchant item to inspect its stats. Hit Fight when ready!

### Tags / Category
Category: **Strategy** (or **RPG**)  
Tags: `backpack`, `merge`, `auto-battler`, `roguelite`, `fantasy`, `dungeon`

---

## Türkçe (TR)

### Title
`Backpack Merge: Kahramanın Çantası`

### Short Description (under 100 chars)
`Çantanı diz, eşyaları L5'e kadar birleştir, sinerjileri aç ve sonsuz zindan döngüsünü fethet!`
*(93 chars)*

### Full Description
Ekipmanını akıllıca yerleştir, aynı eşyaları birleştir ve otomatik savaşta bossları alt et!

**Backpack Merge**, çanta düzenleme ve eşya birleştirme odaklı taktiksel bir roguelite oyunudur. Dalgalar arasında dükkandan ekipman al, aynı silahları, kalkanları ve iksirleri 5. seviyeye kadar birleştir ve komşu yuvalardan sinerji bonusları kazan.

- **Birleştirme ve Sinerjiler:** Kılıçlar Kalkanların yanında güçlenir, Hançerler birbirini hızlandırır, Yaylar boş yuvalardan kritik kazanır ve Güç Rünü komşu silahları, kalkanları ve iksirleri güçlendirir (zehir ve diğer rünler hariç).
- **4 Diyar ve Ebedi Dönüş:** Han, Unutulmuş Mahzen, Karanlık Orman ve Hiçlik Kalesi boyunca savaş. 20. dalgayı geçerek daha güçlü düşmanlar, kalıcı tur bonusları ve daha yüksek seviyeli dükkan eşyalarıyla yeni Tura başla.
- **Diyar Armağanları:** Her bölge bossundan sonra sefer boyunca geçerli 3 güçlendirmeden 1’ini seç.
- **Miras Ocağı:** Kazandığın kristallerle kalıcı geliştirmeler aç ve liderlik tablosunda yüksel.

### How to Play
Eşyaları çantaya sürükle, seviyelerini yükseltmek için aynılarını üst üste bırak ve komşu sinerjilerine dikkat et. Yedekleri kemerde sakla veya istemediklerini %50 altına sat. Özelliklerini görmek için dükkandaki eşyaların üzerine gel ya da basılı tut. Hazır olunca «Savaş» tuşuna bas!

### Tags / Category
Category: **Strategy** (or **RPG**)  
Tags: `çanta`, `birleştirme`, `otomatik savaş`, `roguelite`, `fantastik`, `zindan`
