# CONTEXT.md — Backpack Merge (единый источник правды)

> **Обновлено:** 2026-12-21  
> **Назначение:** компактная кросс-сессионная сводка по проекту, сборкам, модерации, ассетам и инструментам. Не храните здесь приватные токены/ключи.

---

## 1. TL;DR / Текущий статус (на 2026-12-21)

- **Игра:** *Backpack Merge: Рюкзак Героя* / *Hero's Pack* / *Kahramanın Çantası* — тактический рогалик-автобаттлер про организацию рюкзака и слияние предметов (RU/EN/TR, Vite + TypeScript + DOM/CSS Grid + Canvas 2D + GamePush SDK).
- **Актуальная версия кода и билда:** **v16** (`C:\Users\dcp\backpack-merge`, ветка `main`, коммит `3f129cd` + ассеты/трекер). Включает Tetris-сетку, 16 предметов, 4 легендарных рецепта крафта, 3 класса героев, 5 фонов `assets/bg/*.jpg`, IAP-магазин, воронку аналитики `GamePush Analytics`, фикс завершения туториала, гарантированный первый мерж на 1-й волне, контекстную FTUE-подсказку и pop-анимации мержа/крафта.
- **Все 5 площадок синхронизированы на единой универсальной сборке v16 (`dist.zip`):**
  1. **VK Games (`App ID 54980034`):** **на модерации** (`in_review`, Mobile + m.web). Хостинг на GitHub Pages (`https://gaming03587-oss.github.io/backpack-merge/`) — автодеплой v16, GamePush VK (`x-platform: VK`) и 4 IAP-товара настроены.
  2. **CrazyGames (`Game ID 258783`):** **на модерации** (`AWAITING REVIEW`, поток *Basic Launch*, подано 20.12.2026 до праздничной паузы 21 дек – 10 янв). QA пройдено (0 предупреждений). **Важно:** реклама CrazyGames в GamePush временно отключена на время Basic Launch — вернуть галочки при переходе на Full Launch.
  3. **itch.io (`ID 5673861`):** **опубликована** (`Public / Released`, `v16`, upload ID `21682011`), витрина полностью оформлена (EN описание, How to Play, жанр Strategy, 7 тегов, 4 скриншота `1280×720`).
  4. **Яндекс Игры (`App ID 675363`):** **черновик 100%** (`0.16`, archive ID `15511115`, RU 12/12, EN 12/12, 0 предупреждений). Блокер отправки: Яндекс временно приостановил модерацию новых игр и регистрацию ЕЛС.
  5. **GamePush (`Project ID 35502`):** дистрибуция отклонена, отправлена апелляция + follow-up на `official@gamepush.com` (тред `1a28fdc6df8631b9`), ждём ответа. Черновик обновлён до **`v6`** (`v16`, `https://s3.eponesh.com/games/draft/35502/v6/`), прод `v4` не тронут. В SDK подключены площадки VK, Яндекс и CrazyGames + 4 IAP-продукта.
- **Трекер:** локальная утилита в `tracker/` (`http://127.0.0.1:8780`, ярлык на рабочем столе `Backpack Merge Tracker.lnk`, AI-анализ через `agy` модель `gemini-helium-low`).

---

## 2. Репозитории и Git

| Репозиторий | Назначение | Ветка / статус | Примечания |
| --- | --- | --- | --- |
| `C:\Users\dcp\backpack-merge` | **Основной и единственный активный репо** (`origin`: `https://github.com/gaming03587-oss/backpack-merge.git`) | `main` (чистое дерево, синхронизирован с `origin/main`) | `.github/workflows/pages.yml` автоматически деплоит `dist/` на GitHub Pages (используется VK iframe). Содержит `tracker/`, `CONTEXT.md`, `store-assets/{vk,yandex,crazygames}/`. |
| `C:\Users\dcp\backpack-merge-gp` | Архивный GP-репо (источник v14/v15) | `1e8014a` (устарел относительно `backpack-merge` v16) | Вся дальнейшая разработка ведётся строго в `C:\Users\dcp\backpack-merge`. |

---

## 3. Ключевые сборки и история версий

| Файл / путь | Размер | Дата | Содержимое / отличия |
| --- | ---: | --- | --- |
| `C:\Users\dcp\backpack-merge\dist.zip` | ~789 KB | 2026-12-21 | **Актуальный универсальный билд v16** (`index-BNwzq1Xr.js`, `index-B8A2JRMD.css`, 5 фонов `assets/bg/*.jpg`, аналитика + FTUE + фикс туториала). Залит на все 5 площадок. |
| `C:\Users\dcp\backpack-merge-gp\dist.zip` | 787.6 KB | 2026-12-20 | Архивный билд v15 (до v16 аналитики и FTUE). |
| `Desktop\bpm_v\backpack-merge-gp-v14.zip` | 780.8 KB | 2026-12-19 | `index-Ch3Cmn04.js`, был залит как GamePush `v5 draft`. |
| `Desktop\bpm_v\backpack-merge-gp-v9..v13.zip` | 654–871 KB | 2026-12-18–19 | Исторические итерации фонов и UI. |

---

## 4. Матрица платформ (5 площадок)

### 1) VK Games (`App ID 54980034`)
- **Статус:** `in_review` (`Mobile=Проверка`, `m.web=Проверка`; подано 20.12.2026 01:50).
- **URL:** `https://vk.com/app54980034` | **Модерация:** `https://dev.vk.ru/ru/admin/app-settings/54980034/moderation`
- **Хостинг:** `https://gaming03587-oss.github.io/backpack-merge/` (автодеплой `pages.yml` с `main`, v16).
- **GamePush:** площадка `Игры VK (54980034)` подключена в SDK, `FetchPlayerProjectConfig` / `SyncPlayer` (`x-platform: VK`) → `200 OK`, все 4 IAP настроены (голоса VK: 14 / 7 / 7 / 21).
- **Ассеты:** `store-assets/vk/`.

### 2) CrazyGames (`Game ID 258783`)
- **Статус:** `in_review` (`AWAITING REVIEW`, поток *Basic Launch*, подано 20.12.2026 до паузы 21 дек – 10 янв).
- **Аккаунт:** `mmm_company` | **Панель:** `https://developer.crazygames.com/games/71b1934c-9b24-4196-9ff9-1009951512be`
- **Билд:** v16 Build #2 (`191d932b-38c0-4b4d-9845-a00037923f17`, 1 MB, распакованные файлы `dist/`), `LocalStorage (APS)`, `Mute audio support`.
- **QA:** `<50 MB` и `gameplayStart()` — зелёные, **0 предупреждений**.
- **Ассеты:** `store-assets/crazygames/` (`cover_16x9_1920x1080.png`, `cover_2x3_800x1200.png`, `cover_1x1_800x800.png`, `video_portrait_1080x1620.mp4`) + `store-assets/yandex/gameplay_yandex_16x9.mp4`.
- **После одобрения Basic Launch:** включить обратно 4 галочки рекламы CrazyGames в `https://gamepush.com/panel/projects/35502/advertisements/` при переходе на *Full Launch*.

### 3) itch.io (`Project ID 5673861`)
- **Статус:** `published` (`Public / Released`).
- **URL:** `https://gaming03587-oss.itch.io/backpack-merge` | **Edit:** `https://itch.io/game/edit/5673861`
- **Билд:** `dist.zip` v16 (789 KB, upload ID `21682011`), HTML5 1280×720 (Mobile friendly + Fullscreen), live проверен (0 ошибок).
- **Витрина:** EN описание, How to Play, Genre `Strategy`, 7 тегов, 4 скриншота `1280×720`. (AI disclosure и цена `$0 or donate` — на усмотрение автора.)

### 4) Яндекс Игры (`App ID 675363`)
- **Статус:** `draft` (организация `mmm0101` — Одобрена; карточка **RU 100% 12/12**, **EN 100% 12/12**, **0 предупреждений**).
- **Панель:** `https://games.yandex.ru/console/games/675363#draft` | **Превью:** `https://yandex.ru/games/app/675363?draft=true`
- **Билд:** `0.16` (`dist.zip` v16, archive ID `15511115`), проверен на `?draft=true` (0 JS-ошибок, GamePush `x-platform: YANDEX` → `200 OK`).
- **Ассеты:** `store-assets/yandex/` (4 непрозрачных `1080×1920` PNG + `video_1080x1920.mp4` + `gameplay_yandex_16x9.mp4`).
- **Блокер отправки:** Яндекс временно приостановил модерацию новых игр («Сейчас принимаются только обновления опубликованных игр») и регистрацию ЕЛС.

### 5) GamePush (`Project ID 35502`)
- **Статус:** `rejected` (дистрибуция отклонена; апелляция + follow-up отправлены в `official@gamepush.com`, тред `1a28fdc6df8631b9`, ждём ответа).
- **Панель:** `https://gamepush.com/panel/projects/35502/distribution/` (переключатель слева `Дистрибуция` ↔ `SDK` открывает `/platforms/`, `/products`, `/advertisements/`).
- **Сборки на S3 GamePush:**
  - `v4` (live): `https://s3.eponesh.com/games/35502/v4/`
  - `v6` (draft, **v16**, 21.12.2026): `https://s3.eponesh.com/games/draft/35502/v6/` (0 ошибок и 0 предупреждений).
- **Подключённые площадки в SDK:** `Игры VK (54980034)`, `Яндекс Игры (675363)`, `CrazyGames` (реклама CG временно выключена на Basic Launch).
- **Настроенные IAP-продукты (`/products`):**
  - `starter_pack` (ID `27948`, 99₽ / 14 голосов VK)
  - `no_ads` (ID `27949`, 49₽ / 7 голосов VK)
  - `shards_small` (ID `27950`, 49₽ / 7 голосов VK)
  - `shards_large` (ID `27951`, 149₽ / 21 голос VK)

---

## 5. Ключевая архитектура и скрипты

- **`package.json`:** `backpack-merge@0.1.0`, TypeScript `5.8.2` + Vite `6.2.0`.
  - `npm run dev` — локальный dev-сервер Vite (доступен `window.__debug` и `window.__analyticsLog`).
  - `npm run build` — `tsc --noEmit && vite build`.
  - `npm run check` — проверка целостности релиза (`scripts/check.mjs`).
  - `npm run pack` — сборка и упаковка универсального `dist.zip` (`scripts/pack.mjs`).
- **`src/platform/gamepush.ts`:** адаптер GamePush SDK — облачное сохранение `save`, лидерборд `score`, preloader / interstitial (90s cooldown) / 4 rewarded-слота, IAP (`fetchIapCatalog`, `purchaseProduct`, `consumeProduct`), воронка аналитики (`trackGoal`, `trackHit`), пауза/мут/язык.
- **`tracker/`:** локальный дашборд (`tracker/run.bat`, `http://127.0.0.1:8780`, ярлык `Desktop\Backpack Merge Tracker.lnk`, AI-анализ через `agy` `gemini-helium-low`).

---

## 6. План на следующую сессию

1. **Проверить ответы модерации:**
   - **VK Games** (`54980034`) — если есть замечания, оперативно закрыть; если одобрено — провести боевую проверку 4 IAP-товаров и аналитики.
   - **CrazyGames** (`258783`) — как только одобрят *Basic Launch*, включить обратно 4 рекламных формата CrazyGames в GamePush (`35502`) и переходить на *Full Launch*.
   - **GamePush** (`official@gamepush.com`, тред `1a28fdc6df8631b9`) — проверить почту.
   - **Яндекс Игры** (`675363`) — отправить на модерацию, как только Яндекс откроет приём новых игр и ЕЛС.
2. **Расширение площадок (по желанию):** выход на **OK.ru (Одноклассники)** через GamePush SDK.
3. **Продуктовый апдейт v17 (по желанию):** ежедневные награды / квесты для D1/D7 retention перед основным потоком трафика.

---

<!-- TRACKER_SYNC_START -->
## Снимок трекера (автосинхронизация)

- **Синхронизировано:** `2026-12-21T00:38:18+03:00`
- **Последняя проверка URL:** `2026-12-21T00:31:22+03:00`

| Площадка | Статус | Модерация | Чек-лист | Версия | HTTP |
| --- | --- | --- | --- | --- | --- |
| GamePush | `rejected` | `rejected` | 6/7 | v6 draft (dist.zip v16, 21.12.2026) | 200 |
| itch.io | `published` | `published` | 7/7 | dist.zip v16 (789 KB, upload ID 21682011, 21.12.2026) | 200 |
| VK Games | `in_review` | `in_review` | 6/7 | v16 (GitHub Pages auto-deploy, commit 3f129cd) | 418 |
| Яндекс Игры | `draft` | `not_submitted` | 3/4 | 0.16 (dist.zip v16, archive ID 15511115, 21.12.2026) | 200 |
| CrazyGames | `in_review` | `in_review` | 4/5 | v16 Build #2 (191d932b, 1 MB, 20.12.2026) | 200 |

**Последние сборки:**

| Архив | Источник | Размер | JS / CSS | Дата |
| --- | --- | ---: | ---: | --- |
| `dist.zip` | backpack-merge | 789.0 KB | 227.6 / 48.1 KB | `2026-12-21T00:05:27+03:00` |
| `dist.zip` | backpack-merge-gp | 787.6 KB | 223.9 / 47.0 KB | `2026-12-20T00:27:23+03:00` |
| `backpack-merge-gp-v14.zip` | Desktop/bpm_v | 780.8 KB | 206.7 / 42.7 KB | `2026-12-19T21:57:18+03:00` |
| `backpack-merge-gp-v14.zip` | upload-v14 | 780.8 KB | 206.7 / 42.7 KB | `2026-12-19T21:57:18+03:00` |
| `backpack-merge-gp-v13.zip` | Desktop/bpm_v | 780.7 KB | 206.4 / 42.7 KB | `2026-12-19T21:08:55+03:00` |
<!-- TRACKER_SYNC_END -->
