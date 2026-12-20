# CONTEXT.md — Backpack Merge (единый источник правды)

> **Обновлено:** 2026-12-20  
> **Назначение:** компактная кросс-сессионная сводка по проекту, сборкам, модерации и инструментам. Не храните здесь приватные токены/ключи.

---

## 1. TL;DR / Текущий статус

- **Игра:** *Backpack Merge: Рюкзак Героя* / *Hero's Pack* / *Kahramanın Çantası* — тактический рогалик-автобаттлер про организацию рюкзака и слияние предметов (RU/EN/TR).
- **GamePush (`projectId=35502`):** дистрибуция отклонена (`rejected` — «не соответствует минимальному качеству»), отправлена апелляция на `official@gamepush.com` от **2026-12-19 13:51 (-0600)** по `v4` и follow-up от **2026-12-19 15:47 (-0600)** по черновику `v5` (загружен 20.12.2026 00:46 из `backpack-merge-gp-v14.zip`). Ответа на **2026-12-20** нет.
- **Локальные сборки:** актуальный архив в `upload-v14/` — `backpack-merge-gp-v14.zip` (799 521 B). Более свежая ветка **v15** собрана в отдельном репозитории `C:\Users\dcp\backpack-merge-gp` (`dist.zip`, 806 551 B, 2026-12-20 00:27).
- **itch.io (`ID 5673861`):** опубликовано (`Public / Released`, `https://gaming03587-oss.itch.io/backpack-merge`, загружен `backpack-merge-gp-v14.zip`, 781 KB, 20.12.2026 01:20). Нужно дозаполнить витрину (описание, жанр/теги, скриншоты 0/4, AI disclosure).
- **VK Games (`App ID 54980034`):** на модерации (`in_review`, `https://vk.com/app54980034`, подано 20.12.2026 01:50). **Внимание:** iframe указывает на GitHub Pages ветки `main` (`https://gaming03587-oss.github.io/backpack-merge/`), где нет фонов/классов из v14/v15.
- **Трекер:** локальная утилита в `tracker/` (`http://127.0.0.1:8780`, запуск `tracker/run.bat`, AI-помощник через `agy` модель `gemini-helium-low`).

---

## 2. Репозитории и Git

| Репозиторий | Назначение | Ветка / коммит | Примечания |
| --- | --- | --- | --- |
| `C:\Users\dcp\backpack-merge` | Основной репо (`origin`: `https://github.com/gaming03587-oss/backpack-merge.git`) | `main` (`2085881 ci: add GitHub Pages deployment workflow`) | `.github/workflows/pages.yml` деплоит `dist` на GitHub Pages. Неотслеживаемые: `store-assets/favicon-32x32.png`, `store-assets/icon-576x576.png`, `store-assets/vk/`. |
| `C:\Users\dcp\backpack-merge-gp` | Отдельный GP-репо (v14/v15) | `1e8014a feat: audited, fixed, and polished backpack-merge-gp v15 for GamePush` | Содержит классы героев, рецепты крафта, IAP-магазин, раскрашенные фоны, `GAMEPUSH_SETUP.md` и `dist.zip` (v15). |

---

## 3. Все сборки и версии на Desktop

Источник архивов: `C:\Users\dcp\Desktop\bpm_v\` (+ `gamepush_assets\` — 14 PNG/MP4 файлов).

| Файл / путь | Размер (байт) | Дата | Содержимое / отличия |
| --- | ---: | --- | --- |
| `bpm_v\dist.zip` | 43 201 | 2026-12-15 17:43 | `index.html`, `assets/index-{Cm-_lq6K.css, D51PlOUv.js}` |
| `bpm_v\backpack-merge-gp.zip` | 45 572 | 2026-12-17 16:28 | `index.html`, `assets/index-{Ba8n-rxc.js, DWrDt-AO.css}` |
| `bpm_v\backpack-merge-gp-v9.zip` | 654 386 | 2026-12-18 13:28 | Добавлены `assets/bg/{citadel,crypt,forest,menu_cover}.jpg` |
| `bpm_v\backpack-merge-gp-v10.zip` | 791 287 | 2026-12-19 20:32 | Добавлен `assets/bg/tavern.jpg` |
| `bpm_v\backpack-merge-gp-v11.zip` | 871 198 | 2026-12-19 20:43 | Добавлены 12 `assets/items/*.jpg` |
| `bpm_v\backpack-merge-gp-v12.zip` | 799 343 | 2026-12-19 20:58 | Убраны `assets/items/*.jpg`, оставлены 5 `bg/*.jpg` |
| `bpm_v\backpack-merge-gp-v13.zip` | 799 435 | 2026-12-19 21:08 | Та же структура ассетов, новый JS-бандл |
| `bpm_v\backpack-merge-gp-v14.zip` | 799 521 | 2026-12-19 21:57 | `index-Ch3Cmn04.js`, совпадает с `upload-v14\backpack-merge-gp-v14.zip` |
| `upload-v14\backpack-merge-gp-v14.zip` | 799 521 | 2026-12-19 | Вместе с 4 скриншотами `1280x720` и `unpacked/` |
| `C:\Users\dcp\backpack-merge-gp\dist.zip` | 806 551 | 2026-12-20 00:27 | Актуальный билд **v15** (после аудита и фиксов) |

---

## 4. Матрица платформ

### GamePush
- **Project ID:** `35502` (`publicToken` встроен в `index.html`, строка 99 — не копировать сюда).
- **Разработчик / возраст:** Oakward Games, 6+. В Public Zone: 3/3 категорий, 3/10 тегов, 10/10 ключевых слов. Каналы дистрибуции не активны.
- **Статус:** `rejected` (дистрибуция отклонена, ожидается ответ на апелляцию).
- **Панель:** `https://gamepush.com/panel/projects/35502/distribution/`
- **Загрузчик SDK:** 4 хоста (`gs.eponesh.com`, `s3.gamepush.com`, `s3-eu.gamepush.com`, `gamepush.com`).
- **Названия:** `Backpack Merge: Рюкзак Героя` / `Hero's Pack` / `Kahramanın Çantası`.
- **URL сборок:**
  - `v4`: `https://s3.eponesh.com/games/35502/v4/`
  - `v5` (draft, загружен 20.12.2026 00:46 из `backpack-merge-gp-v14.zip`): `https://s3.eponesh.com/games/draft/35502/v5/`
- **Хронология модерации** (`mdub03587@gmail.com` → `official@gamepush.com`, тред `1a28fdc6df8631b9`):
  - **2026-12-18:** дистрибуция отклонена: «Игра не подходит для дистрибуции: на данный момент игра не соответствует минимальному качеству, которое мы ожидаем от проектов по распространению; предложено публиковать самостоятельно через единый SDK.»
  - **2026-12-19 13:51 (-0600, msg `1a28fdc6df8631b9`):** отправлена апелляция по `v4` — отмечены Tetris-сетка рюкзака (`1x1`, `1x2`, `2x1`, `2x2`), 16 предметов + 4 легендарных рецепта крафта, 3 класса героев (Рыцарь, Разбойник, Алхимик), раскрашенный фон Таверны, биомные враги, ребаланс волн 1–20+.
  - **2026-12-19 15:47 (-0600, msg `1a290462d03d631d`):** отправлен follow-up с указанием на черновик `v5`.
  - **2026-12-20:** ответа от `official@gamepush.com` пока нет.
- **Интеграции SDK:**
  - Облачное сохранение: ключ `save` (`gp.player.get` / `gp.player.set` + `gp.player.sync`).
  - Лидерборд: поле `score`, сортировка `DESC`, `limit: 10`, `withMe: 'first'`.
  - Реклама: Preloader + Fullscreen/Interstitial (кулдаун ≥90с) + 4 Rewarded-слота.
  - IAP-теги (из `backpack-merge-gp\GAMEPUSH_SETUP.md`): `starter_pack`, `no_ads`, `shards_small`, `shards_large`.

### itch.io
- **Project ID:** `5673861` (Creator: `gaming03587-oss`)
- **Статус:** `published` (`Public / Released`)
- **URL:** `https://gaming03587-oss.itch.io/backpack-merge`
- **Summary / Edit:** `https://itch.io/game/summary/5673861` | `https://itch.io/game/edit/5673861`
- **Сборка:** `backpack-merge-gp-v14.zip` (781 KB, загружена 20.12.2026 01:20), HTML5 1280×720 (Mobile friendly + Fullscreen).
- **Статистика (20.12.2026):** 1 просмотр, 1 запуск в браузере, 126 показов за 7д (CTR 0.79%). Платежи не настроены (Suggested $2.00, но `$0 or donate` работает); не выбран AI generation disclosure.
- **Чек-лист:**
  - [x] Страница игры создана (`ID 5673861`) и зафиксирована в `tracker/`.
  - [x] Веб-билд (`backpack-merge-gp-v14.zip`) загружен, HTML5 1280×720 (Mobile friendly + Fullscreen), цена `$0 or donate`.
  - [ ] Добавить скриншоты (обложка есть, скриншоты 0/4).
  - [ ] Добавить EN/RU описания из `store-assets/STORE_COPY.md`, жанр/теги и AI generation disclosure.

### VK (VK Play / VK Games)
- **App ID:** `54980034` (Company: Oakward Games)
- **Статус:** `in_review` (Включено как непроверенное, доступно по ссылке; проверка ВК: `Mobile=Проверка`, `m.web=Проверка`, `Web=-`; ОК: не подано).
- **URL приложения:** `https://vk.com/app54980034`
- **Панель модерации:** `https://dev.vk.ru/ru/admin/app-settings/54980034/moderation`
- **Хостинг iframe:** `https://gaming03587-oss.github.io/backpack-merge/` (**ВАЖНО:** указывает на GitHub Pages ветки `main` без фонов/классов из v14/v15 — нужно проверить, что именно видят модераторы!).
- **Хронология:**
  - **2026-12-20 01:32 (+03:00):** приложение создано в `dev.vk.ru` (ID `54980034`).
  - **2026-12-20 01:48 (+03:00):** приложение включено на всех пользователей (непроверенное, по ссылке).
  - **2026-12-20 01:50 (+03:00):** отправлено на проверку модерации VK (Mob.Web, Android, Web).
- **Ассеты готовы в `store-assets/vk/`:** скриншоты `1200x600`, `600x1200`, `1280x720`, обложки, `icon-96x96.png`, `snippet-1120x630.png`, Lottie-иконка `launch-icon-96x96.json`.
- **Чек-лист:**
  - [x] Карточка приложения VK создана (`App ID 54980034`) и внесена в `tracker/`.
  - [x] Графика из `store-assets/vk/` и `launch-icon-96x96.json` подготовлены.
  - [ ] Проверить, что отдаётся на GitHub Pages (`main` vs v14/v15), и проверить VK Bridge / GamePush SDK внутри VK iframe.
  - [ ] Дождаться ответа модерации VK Games.

---

## 5. Ключевая архитектура и скрипты

- **`package.json`:** `backpack-merge@0.1.0`, TypeScript `5.8.2` + Vite `6.2.0`.
  - `npm run dev` — локальный dev-сервер Vite.
  - `npm run build` — `tsc --noEmit && vite build`.
  - `npm run preview` — предпросмотр собранного `dist/`.
  - `npm run pack` — `node scripts/pack.mjs` (упаковка архива для загрузки).
- **`src/platform/gamepush.ts`** (699 строк): адаптер GamePush SDK — облачное сохранение `save`, лидерборд `score`, preloader / interstitial (90s cooldown) / 4 rewarded-слота, события паузы/мута/языка и защита `DENIED_BACKEND_PLATFORMS`.
- **`store-assets/STORE_COPY.md`:** готовые тексты витрины (RU / EN / TR), технические параметры GamePush и описание механик.
- **`store-assets/`:** `cover-800x470.png`, `icon-512x512.png`, `icon-576x576.png`, `favicon-32x32.png`, `vk/`.

---

## 6. Утилита трекера (`tracker/`)

- **Запуск:** `tracker/run.bat`
- **Адрес:** `http://127.0.0.1:8780`
- **AI-модель (`agy` CLI):** `gemini-helium-low` (`Gemini Helium (Low)`)
- **Назначение:** локальный дашборд для отслеживания версий сборок, статусов модерации (GamePush / itch.io / VK), заметок и черновиков ответов.

---

## 7. Открытые задачи и следующие шаги

1. Дождаться ответа `official@gamepush.com` на апелляцию/follow-up (тред `1a28fdc6df8631b9`).
2. Проверить деплой GitHub Pages (`https://gaming03587-oss.github.io/backpack-merge/`) для VK Games (`App ID 54980034`) — ветка `main` сейчас не содержит фоны/классы из v14/v15.
3. Дозаполнить витрину itch.io (`ID 5673861`): описание, жанр/теги, 4 скриншота, AI generation disclosure.
4. Решить, выкладывать ли **v15** (`C:\Users\dcp\backpack-merge-gp\dist.zip`) в GamePush после проверки и синхронизировать ли код с `C:\Users\dcp\backpack-merge`.
5. Закоммитить или рассортировать неотслеживаемые ассеты (`store-assets/favicon-32x32.png`, `icon-576x576.png`, `store-assets/vk/`).

### Как обновлять этот файл между сессиями
- После каждой новой сборки добавляйте строку в раздел **3** (путь, размер, дата, что изменилось).
- После писем/ответов модерации обновляйте дату в заголовке, **TL;DR** и хронологию в разделе **4**.
- Когда появляются URL/ID площадок или меняется статус коммитов, синхронизируйте разделы **2** и **4** и локальные записи в `tracker/`.
- Никогда не вставляйте сюда приватные токены, ключи API и пароли — только ссылки на файлы, где они подключены.

<!-- TRACKER_SYNC_START -->
## Снимок трекера (автосинхронизация)

- **Синхронизировано:** `2026-12-21T00:29:51+03:00`
- **Последняя проверка URL:** `2026-12-21T00:07:18+03:00`

| Площадка | Статус | Модерация | Чек-лист | Версия | HTTP |
| --- | --- | --- | --- | --- | --- |
| GamePush | `rejected` | `rejected` | 6/7 | v5 (20.12.2026 00:46, из backpack-merge-gp-v14.zip) | 200 |
| itch.io | `published` | `published` | 7/7 | dist.zip v16 (789 KB, upload ID 21682011, 21.12.2026) | 200 |
| VK Games | `in_review` | `in_review` | 6/7 | v16 (GitHub Pages auto-deploy, commit 3f129cd) | 418 |
| Яндекс Игры | `draft` | `not_submitted` | 3/4 | 0.16 (dist.zip v16, archive ID 15511115, 21.12.2026) | 200 |
| CrazyGames | `in_review` | `in_review` | 4/5 | v16 Build #2 (191d932b, 1 MB, 20.12.2026) | — |

**Последние сборки:**

| Архив | Источник | Размер | JS / CSS | Дата |
| --- | --- | ---: | ---: | --- |
| `dist.zip` | backpack-merge | 789.0 KB | 227.6 / 48.1 KB | `2026-12-21T00:05:27+03:00` |
| `dist.zip` | backpack-merge-gp | 787.6 KB | 223.9 / 47.0 KB | `2026-12-20T00:27:23+03:00` |
| `backpack-merge-gp-v14.zip` | Desktop/bpm_v | 780.8 KB | 206.7 / 42.7 KB | `2026-12-19T21:57:18+03:00` |
| `backpack-merge-gp-v14.zip` | upload-v14 | 780.8 KB | 206.7 / 42.7 KB | `2026-12-19T21:57:18+03:00` |
| `backpack-merge-gp-v13.zip` | Desktop/bpm_v | 780.7 KB | 206.4 / 42.7 KB | `2026-12-19T21:08:55+03:00` |
<!-- TRACKER_SYNC_END -->
