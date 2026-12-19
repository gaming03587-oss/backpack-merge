# Спецификация: Backpack Merge + Auto-battler (Яндекс Игры, HTML5)

Стек: **Vite + TypeScript**, без движков. Рюкзак/магазин — **DOM + CSS Grid + Pointer Events**, автобой — **HTML5 Canvas 2D**, сохранения — `ysdk.getPlayer().setData()` с fallback в `localStorage`.

---

## 1. Структура проекта (12 файлов)

| Файл | Зона ответственности |
|---|---|
| `index.html` | Корневая разметка: `#ui-root` (экраны, сетка, магазин), `<canvas id="battle">`, подключение Yandex Games SDK. |
| `src/main.ts` | Точка входа: инициализация SDK/сейвов, запуск контроллера стейт-машины экранов и игрового цикла. |
| `src/types.ts` | Все доменные контракты и типы (`ItemDef`, `PlacedItem`, `BattleEntity`, `RunState`, `MetaState`, `SaveData`). |
| `src/config/items.ts` | Статический справочник 8 предметов (`Record<ItemId, ItemDef>`), веса выпадения в магазине. |
| `src/config/balance.ts` | Чистые формулы скейлинга уровней, волн, цен расширения сетки, наград и 5 мета-апгрейдов. |
| `src/state/store.ts` | Реактивное хранилище `SaveData` и `ScreenState`, переходы `MENU -> PREP -> BATTLE -> RESULT`. |
| `src/systems/grid.ts` | Логика сетки (от `3×3` до `5×4`), проверка границ, мердж `Lv.L + Lv.L -> Lv.(L+1)` (макс. `Lv.5`), расчёт 4-соседних синергий. |
| `src/systems/shop.ts` | Генерация 3 слотов магазина, покупка, продажа (50%), прогрессивный реролл, покупка расширения сетки. |
| `src/systems/battleEngine.ts` | Детерминированная симуляция автобоя с фиксированным тиком `dt`, очередь событий для рендера, скорость `x1/x2`. |
| `src/ui/domScreens.ts` | DOM-рендер экранов `MENU`, `PREP`, `RESULT`, Drag-and-Drop предметов через Pointer Events (`setPointerCapture`). |
| `src/ui/battleCanvas.ts` | Отрисовка `BATTLE` на Canvas 2D: спрайты/примитивы героя и врага, HP/броня/яд, всплывающий урон, анимации ударов. |
| `src/platform/yandex.ts` | Обёртка Яндекс Игр: `GameplayAPI.start/stop`, облачное/локальное сохранение, Rewarded/Interstitial реклама. |

---

## 2. TypeScript-интерфейсы и стейт-машина экранов

```ts
export type ScreenState = 'MENU' | 'PREP' | 'BATTLE' | 'RESULT';
export type ItemId = 'sword' | 'dagger' | 'axe' | 'shield' | 'potion' | 'poison_staff' | 'bow' | 'power_rune';
export type ItemCategory = 'weapon' | 'armor' | 'consumable' | 'magic' | 'rune';
export type UpgradeId = 'max_hp' | 'start_gold' | 'dmg_mult' | 'def_mult' | 'lucky_shop';

export interface SynergyRule {
  id: string;
  description: string;
  calcBonus: (self: PlacedItem, neighbors: PlacedItem[], emptyOrthogonal: number) => ItemRuntimeMod;
}

export interface ItemRuntimeMod {
  dmgPct?: number;       // +% к урону
  defPct?: number;       // +% к броне/хилу
  cdMult?: number;       // множитель КД (мин. 0.5)
  critBonus?: number;    // +шанс крита (0..1)
  extraPoison?: number;  // +стаки яда
}

export interface ItemDef {
  id: ItemId;
  name: string;
  category: ItemCategory;
  shopCost: number;      // цена Lv.1
  cooldown: number;      // сек (0 для пассивных рун)
  baseValue: number;     // базовый урон / броня / хил / стаки яда / % ауры
  critChance: number;    // 0..1
  critMult: number;      // напр. 1.5 или 2.0
  synergy: SynergyRule;
}

export interface PlacedItem {
  uid: string;
  defId: ItemId;
  level: 1 | 2 | 3 | 4 | 5;
  col: number;           // 0..cols-1 (размер всегда 1×1)
  row: number;           // 0..rows-1
  investedGold: number;  // суммарная стоимость влитых копий для продажи за 50%
}

export interface ActiveTrigger {
  sourceUid: string;
  defId: ItemId;
  cooldown: number;      // итоговый КД с учётом синергий
  timer: number;         // текущий аккумулятор времени до срабатывания
  power: number;         // итоговая величина эффекта (урон/броня/хил/яд)
  critChance: number;
  critMult: number;
}

export interface BattleEntity {
  isPlayer: boolean;
  maxHp: number;
  hp: number;
  armor: number;
  poisonStacks: number;
  triggers: ActiveTrigger[];
}

export interface RunState {
  wave: number;                  // 1..20+
  lives: number;                 // старт: 2 (0 -> конец забега)
  gold: number;
  gridTier: 0 | 1 | 2 | 3;       // 0: 3×3, 1: 4×3, 2: 4×4, 3: 5×4
  rerollCount: number;           // число рероллов на текущей волне
  items: PlacedItem[];           // предметы в сетке
  bench: PlacedItem[];           // буфер покупки/перестановки (до 4 слотов)
  shopSlots: (PlacedItem | null)[]; // 3 слота магазина
  speedMult: 1 | 2;
}

export interface MetaState {
  crystals: number;
  bestWave: number;
  upgrades: Record<UpgradeId, number>; // уровень каждого из 5 апгрейдов
}

export interface SaveData {
  version: 1;
  meta: MetaState;
  activeRun: RunState | null;    // автосейв перед каждой фазой PREP
}
```

### Стейт-машина экранов (`MENU -> PREP -> BATTLE -> RESULT`)

| Экран | Вход / Действия | Условие перехода -> Следующий экран |
|---|---|---|
| `MENU` | Показ рекорда, кристаллов, витрины 5 мета-апгрейдов, кнопки «Новый забег» / «Продолжить». | Старт/продолжение забега -> `PREP` (+ `GameplayAPI.start()`). |
| `PREP` | Покупка/продажа, реролл, расширение сетки, Drag&Drop и мердж `Lv.1..5`, превью активных синергий. | Кнопка «В бой!» (компиляция `PlacedItem[]` в `BattleEntity`) -> `BATTLE`. |
| `BATTLE` | Canvas-автобой (`x1/x2`), блокировка редактирования рюкзака, рендер тиков. | Победа (`wave < 20` или бесконечный режим): начисление золота, `wave++` -> `PREP`. Победа на `wave === 20` (первая) или `lives === 0` -> `RESULT`. Поражение при `lives > 0`: `lives--`, повтор/пропуск волны -> `PREP`. |
| `RESULT` | Итог забега, расчёт и начисление кристаллов (опционально `x2` за Rewarded Ad), сброс `activeRun = null`. | Кнопка «В меню» (`GameplayAPI.stop()`, Interstitial Ad по таймеру) -> `MENU`. |

---

## 3. Математика баланса

### 3.1. Предметы (1×1) и скейлинг `Lv.1–Lv.5`

- **Формула скейлинга стата (`baseValue`) от уровня `L ∈ [1..5]`:**
  `Value(L) = round(baseValue * 1.85^(L - 1))` *(множители: Lv.1 = `1.0×`, Lv.2 = `1.85×`, Lv.3 = `3.42×`, Lv.4 = `6.33×`, Lv.5 = `11.71×`)*.
  Мердж двух одинаковых предметов `Lv.L` освобождает 1 клетку и даёт `+85%` плотности стата на слот.
- **Соседство:** ортогональное (4 клетки: вверх, вниз, влево, вправо в пределах текущей сетки).

| ID (`ItemId`) | Название | Цена | КД (с) | База (Lv.1) | Крит | Правило соседней синергии (за каждого подходящего соседа) |
|---|---|---:|---:|---|---:|---|
| `sword` | Меч | 4g | 1.4 | `8` урона | 5% (`×1.5`) | `+20%` урона за соседний **Щит** или **Меч**. |
| `dagger` | Кинжал | 4g | 0.7 | `4` урона | 20% (`×1.5`) | `-10%` КД (до капа `-40%`) за соседний **Кинжал** или **Посох яда**. |
| `axe` | Топор | 5g | 2.4 | `16` урона | 15% (`×2.0`) | `+35%` урона, если рядом **нет** другого оружия (`sword`/`dagger`/`axe`/`bow`). |
| `shield` | Щит | 4g | 2.2 | `10` брони | — | `+25%` брони за каждое соседнее оружие (`sword`/`dagger`/`axe`/`bow`). |
| `potion` | Зелье | 4g | 2.5 | `9` хила | — | `+25%` хила за соседний **Щит** или **Посох яда**. |
| `poison_staff` | Посох яда | 5g | 1.8 | `3` стака яда | — | `+1` стак яда к срабатыванию за соседнее **Зелье** или **Кинжал** (макс. `+3`). |
| `bow` | Лук | 5g | 1.6 | `10` урона | 25% (`×1.75`) | `+15%` к шансу крита за каждую **пустую** соседнюю клетку сетки. |
| `power_rune` | Руна силы | 6g | 0 (аура) | `+18%` стата | — | Раздаёт соседям `+Value(L)%` к урону/броне/хилу (для Руны `Value(L) = 18 * L`). |

### 3.2. Волны `1–20+` и кривая сложности

- HP героя полностью восстанавливается в начале каждого боя (`BaseMaxHP = 100 + MetaHP`). Старт забега: сетка `3×3`, `10g` + `Меч Lv.1`, `2` жизни.
- Враг имеет 1 атаку с фиксированным `CD = 1.5с`. Босс — каждая 5-я волна (`w % 5 === 0`): множители `HP ×1.6`, `Atk ×1.25`.
- **Формулы волны `w` (`w >= 1`):**
  - `EnemyHP(w) = round((45 * 1.24^(w - 1) + 12 * (w - 1)) * (isBoss ? 1.6 : 1))`
  - `EnemyAtk(w) = round((6 * 1.19^(w - 1) + 1.5 * (w - 1)) * (isBoss ? 1.25 : 1))`
  - `GoldReward(w) = 7 + floor(w * 1.5) + (isBoss ? 8 : 0)`

| Волна | Тип | HP врага | Урон врага (DPS) | Награда | Ожидание от билда игрока |
|---:|---|---:|---:|---:|---|
| 1 | Обычная | 45 | 6 (`4.0/с`) | 8g | 2–3 предмета Lv.1 (~13 DPS) убивают за ~3.5с, потеря <15 HP (смерть исключена). |
| 3 | Обычная | 93 | 12 (`8.0/с`) | 11g | 4–5 предметов Lv.1 без строгих синергий спокойно побеждают за ~4.5с. |
| 5 | **Босс 1** | 247 | 23 (`15.3/с`) | 22g | Первая проверка: нужен хотя бы 1–2 мерджа в `Lv.2` и базовый блок/хил. |
| 7 | Обычная | 236 | 26 (`17.3/с`) | 17g | Сетка из случайных Lv.1 уже не тянет; нужны `Lv.2`, синергии и сетка `4×3`. |
| 8 | Обычная | 287 | 31 (`20.7/с`) | 19g | Требуется связка танк/сустейн + синергия урона (`Lv.2–Lv.3`), сетка `4×4`. |
| 10 | **Босс 2** | 672 | 53 (`35.3/с`) | 30g | Ядро из `Lv.3` предметов под `power_rune` или разогнанный яд + щиты. |
| 15 | **Босс 3** | 1 735 | 114 (`76.0/с`) | 37g | Сетка `5×4`, ключевые слоты `Lv.3–Lv.4`, выстроенная позиционка. |
| 20 | **Босс 4** | 4 648 | 240 (`160.0/с`) | 45g | Финал: `Lv.4–Lv.5` комбо + полная синергия сетки `5×4` + мета-прокачка. |

### 3.3. Экономика забега и мета-прогрессия

- **Магазин:** 3 слота; базово выпадают `Lv.1` (веса: цена `4g` — 60%, `5g` — 30%, `6g` — 10%).
- **Реролл:** цена `RerollCost(n) = max(0, 1 + n - freeRerollMeta)`, где `n` — номер реролла в текущей фазе `PREP` (`0, 1, 2...`); сбрасывается каждую волну.
- **Продажа:** `SellPrice = floor(investedGold * 0.5)`. При мердже двух предметов их `investedGold` суммируется.
- **Расширение сетки рюкзака:** `Tier 0 (3×3, 9 кл.) -> Tier 1 (4×3, 12 кл.): 8g -> Tier 2 (4×4, 16 кл.): 14g -> Tier 3 (5×4, 20 кл.): 22g`.
- **Кристаллы за забег (`cleared = wave - 1`, либо `20` при победе на W20):**
  `Crystals = round((cleared * 2 + floor(cleared / 5) * 6) * (wonWave20 ? 1.5 : 1))`
- **5 перманентных апгрейдов** (уровень `k = 0..Max`, цена перехода `k -> k+1`: `Cost(k) = round(BaseCost * 1.6^k)`):

| ID (`UpgradeId`) | Название | Макс. ур. | `BaseCost` | Формула эффекта на уровне `k` |
|---|---|---:|---:|---|
| `max_hp` | Живучесть | 10 | 10 | `MaxHP = 100 + 15 * k` |
| `start_gold` | Стартовый капитал | 8 | 12 | `StartGold = 10 + 3 * k` |
| `dmg_mult` | Острые клинки | 10 | 15 | `GlobalDmgMult = 1 + 0.05 * k` (`+5%` урона оружия за ур.) |
| `def_mult` | Крепкая броня | 10 | 15 | `GlobalDefMult = 1 + 0.06 * k` (`+6%` брони и хила за ур.) |
| `lucky_shop` | Удача торговца | 5 | 20 | `Lv2ShopChance = 0.04 * k` (`+4%` шанс слота Lv.2 по цене Lv.1; на `k >= 3` 1-й реролл `0g`) |

---

## 4. Контракт движка автобоя (`battleEngine.ts`)

1. **Фиксированный шаг симуляции:** `FIXED_DT = 0.05` сек (20 тиков/с).
2. **Аккумулятор и скорость `x1/x2`:** в `requestAnimationFrame` вычисляется `frameDt = min(rawDt, 0.1) * runState.speedMult`; пока `accumulator >= FIXED_DT`, вызывается `stepBattle(FIXED_DT)` и `accumulator -= FIXED_DT`. Смена `x1/x2` не меняет исход боя.
3. **Строгий порядок расчёта внутри одного тика (`stepBattle(dt)`):**
   - **Фаза 1 — Кулдауны:** для всех `triggers` героя и врага `timer += dt`. Триггеры с `timer >= cooldown` помечаются готовыми (`timer -= cooldown`) в порядке чтения сетки (слева направо, сверху вниз; герой перед врагом при одновременном тике).
   - **Фаза 2 — Урон и криты:** расчёт исходящего физического урона сработавших атак (`rawDmg = round(power * (rng() < critChance ? critMult : 1))`, используется детерминированный PRNG `mulberry32` с сидом волны). Наложение новых стаков яда от `poison_staff`.
   - **Фаза 3 — Броня:** сначала начисляется броня от сработавших в этом тике `shield`; затем входящий `rawDmg` поглощается бронёй цели (`absorbed = min(target.armor, rawDmg)`, `target.armor -= absorbed`, `target.hp -= (rawDmg - absorbed)`).
   - **Фаза 4 — Яд (раз в `1.0с`, каждые 20 тиков):** если `poisonStacks > 0`, цель получает чистый урон `poisonStacks` **в обход брони**, затем `poisonStacks = max(0, poisonStacks - 1)`.
   - **Фаза 5 — Хил и усталость:** сработавшие `potion` восстанавливают HP (`hp = min(maxHp, hp + power)`). После `30.0с` боя включается *Усталость* (Fatigue): каждую секунду обе стороны получают `2 * floor(elapsed - 29)` чистого урона, исключая бесконечные ничьи.
4. **Завершение боя:** проверка после Фазы 5. Если `enemy.hp <= 0` — **Победа** (при обоюдной смерти на одном тике приоритет победы у игрока, если `player.hp` до Фазы 4 был `> 0`, иначе поражение). Если `player.hp <= 0` — **Поражение**.
