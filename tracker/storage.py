"""Thread-safe JSON storage, version scanner, and git status inspector for Backpack Merge Tracker."""
from __future__ import annotations

import json
import os
import subprocess
import threading
import uuid
from datetime import datetime, timezone
from pathlib import Path
from zipfile import BadZipFile, ZipFile

TRACKER_DIR = Path(__file__).resolve().parent
REPO_DIR = TRACKER_DIR.parent
DATA_DIR = TRACKER_DIR / "data"
STATE_FILE = DATA_DIR / "state.json"
MAX_ANALYSES = 25

NOWIN = 0x08000000 if os.name == "nt" else 0
CONTEXT_MD = REPO_DIR / "CONTEXT.md"
SYNC_START = "<!-- TRACKER_SYNC_START -->"
SYNC_END = "<!-- TRACKER_SYNC_END -->"

VALID_STATUSES = (
    "not_started",
    "draft",
    "in_review",
    "changes_requested",
    "rejected",
    "published",
    "paused",
)
LEGACY_STATUS_MAP = {
    "under_moderation": "in_review",
    "submitted": "in_review",
    "published_or_draft": "draft",
}

VALID_MODERATION_STATUSES = (
    "not_submitted",
    "pending",
    "in_review",
    "changes_requested",
    "rejected",
    "approved",
    "published",
)
LEGACY_MODERATION_STATUS_MAP = {
    "pending_review": "pending",
    "unverified": "not_submitted",
}

VALID_EVENT_TYPES = (
    "submission",
    "rejection",
    "appeal",
    "update",
    "approval",
    "reply",
    "note",
)
LEGACY_EVENT_TYPE_MAP = {
    "appeal_sent": "appeal",
    "followup_sent": "update",
}

ALLOWED_OPEN_ROOTS: tuple[Path, ...] = (
    REPO_DIR.resolve(),
    (Path.home() / "Desktop" / "bpm_v").resolve(),
    (Path.home() / "backpack-merge-gp").resolve(),
)

EDITABLE_PLATFORM_FIELDS = (
    "status",
    "moderation_status",
    "url",
    "panel_url",
    "draft_url",
    "project_id",
    "uploaded_version",
    "notes",
    "checklist",
)

VERSION_SOURCES: list[tuple[str, str, Path]] = [
    ("desktop_bpm_v", "Desktop/bpm_v", Path.home() / "Desktop" / "bpm_v"),
    ("upload_v14", "upload-v14", REPO_DIR / "upload-v14"),
    ("repo_dist", "backpack-merge", REPO_DIR / "dist.zip"),
    ("gp_repo_dist", "backpack-merge-gp", Path.home() / "backpack-merge-gp" / "dist.zip"),
]

_LOCK = threading.RLock()


def now_iso() -> str:
    return datetime.now(timezone.utc).astimezone().isoformat(timespec="seconds")


def normalize_status(value: object, default: str = "not_started") -> str:
    raw = str(value or "").strip()
    mapped = LEGACY_STATUS_MAP.get(raw, raw)
    return mapped if mapped in VALID_STATUSES else default


def normalize_moderation_status(value: object, default: str = "not_submitted") -> str:
    raw = str(value or "").strip()
    mapped = LEGACY_MODERATION_STATUS_MAP.get(raw, raw)
    return mapped if mapped in VALID_MODERATION_STATUSES else default


def normalize_event_type(value: object, default: str = "note") -> str:
    raw = str(value or "").strip()
    mapped = LEGACY_EVENT_TYPE_MAP.get(raw, raw)
    return mapped if mapped in VALID_EVENT_TYPES else default


def get_quick_folders() -> list[dict]:
    entries = [
        ("desktop_bpm_v", "Desktop/bpm_v", Path.home() / "Desktop" / "bpm_v"),
        ("vk_assets", "store-assets/vk", REPO_DIR / "store-assets" / "vk"),
        ("upload_v14", "upload-v14", REPO_DIR / "upload-v14"),
        ("gp_repo", "backpack-merge-gp", Path.home() / "backpack-merge-gp"),
        ("repo", "backpack-merge", REPO_DIR),
    ]
    return [
        {
            "id": fid,
            "label": label,
            "path": str(path),
            "exists": path.exists(),
        }
        for fid, label, path in entries
    ]


def default_state() -> dict:
    return {
        "updated_at": now_iso(),
        "project": {
            "name": "Backpack Merge",
            "titles": {
                "ru": "Backpack Merge: Рюкзак Героя",
                "en": "Backpack Merge: Hero's Pack",
                "tr": "Backpack Merge: Kahramanın Çantası",
            },
            "repo_path": str(REPO_DIR),
            "gp_repo_path": str(Path.home() / "backpack-merge-gp"),
            "version": "0.1.0",
            "notes": "HTML5 merge/auto-battler игра (TypeScript + Vite). Основной канал публикации — GamePush, также загружено на itch.io и VK.",
            "quick_folders": get_quick_folders(),
        },
        "platforms": [
            {
                "id": "gamepush",
                "name": "GamePush",
                "short_name": "GP",
                "project_id": "35502",
                "status": "rejected",
                "moderation_status": "rejected",
                "url": "https://s3.eponesh.com/games/35502/v4/",
                "draft_url": "https://s3.eponesh.com/games/draft/35502/v5/",
                "panel_url": "https://gamepush.com/panel/projects/35502/distribution/",
                "uploaded_version": "v5 (20.12.2026 00:46, из backpack-merge-gp-v14.zip)",
                "notes": (
                    "Разработчик: Oakward Games, возраст: 6+. Дистрибуция отклонена («не соответствует минимальному качеству»), "
                    "отправлена апелляция на official@gamepush.com (v4) + follow-up (draft v5). "
                    "В Public Zone: 3/3 категорий, 3/10 тегов, 10/10 ключевых слов. Каналы дистрибуции не активны."
                ),
                "last_checked": "",
                "http_status": None,
                "last_check": {},
                "checklist": [
                    {
                        "id": "gp-screenshots",
                        "label": "Скриншоты RU/EN загружены (1280x720, 4 шт. в upload-v14)",
                        "done": True,
                        "category": "assets",
                    },
                    {
                        "id": "gp-bg",
                        "label": "Фоны assets/bg/* включены в билд (citadel, crypt, forest, menu_cover, tavern)",
                        "done": True,
                        "category": "build",
                    },
                    {
                        "id": "gp-ads",
                        "label": "Реклама / preloader / interstitial (cooldown 90s) и 4 rewarded слота настроены",
                        "done": True,
                        "category": "sdk",
                    },
                    {
                        "id": "gp-cloud-save",
                        "label": "Облачное сохранение (ключ save) подключено в gamepush.ts",
                        "done": True,
                        "category": "sdk",
                    },
                    {
                        "id": "gp-leaderboard",
                        "label": "Таблица лидеров (score, DESC, limit 10, withMe: first) проверена",
                        "done": True,
                        "category": "sdk",
                    },
                    {
                        "id": "gp-iap",
                        "label": "IAP теги настроены (starter_pack, no_ads, shards_small, shards_large)",
                        "done": False,
                        "category": "monetization",
                    },
                    {
                        "id": "gp-reply",
                        "label": "Получен ответ от модерации GamePush (official@gamepush.com)",
                        "done": False,
                        "category": "moderation",
                    },
                ],
                "moderation_events": [
                    {
                        "id": "gp-evt-1",
                        "date": "2026-12-18T12:00:00-06:00",
                        "type": "rejection",
                        "title": "Раннее отклонение модерации",
                        "body": (
                            "«Игра не подходит для дистрибуции: на данный момент игра не соответствует минимальному качеству, "
                            "которое мы ожидаем от проектов по распространению; предложено публиковать самостоятельно через единый SDK.» "
                            "После этого добавлены фоны, обновлён UI и собрана v14 (загружена как v5)."
                        ),
                        "source": "moderation",
                    },
                    {
                        "id": "gp-evt-2",
                        "date": "2026-12-19T13:51:00-06:00",
                        "type": "appeal",
                        "title": "Письмо-апелляция в official@gamepush.com",
                        "body": "Отправлена апелляция на повторную проверку с ссылкой на опубликованную версию v4 (https://s3.eponesh.com/games/35502/v4/). Thread ID: 1a28fdc6df8631b9.",
                        "source": "email:thread:1a28fdc6df8631b9",
                    },
                    {
                        "id": "gp-evt-3",
                        "date": "2026-12-19T15:47:00-06:00",
                        "type": "update",
                        "title": "Follow-up письмо со ссылкой на draft v5",
                        "body": "Отправлено уточнение со ссылкой на новый черновик v5 (https://s3.eponesh.com/games/draft/35502/v5/). Message ID: 1a290462d03d631d.",
                        "source": "email:msg:1a290462d03d631d",
                    },
                ],
            },
            {
                "id": "itchio",
                "name": "itch.io",
                "short_name": "itch",
                "project_id": "5673861",
                "status": "published",
                "moderation_status": "published",
                "url": "https://gaming03587-oss.itch.io/backpack-merge",
                "draft_url": "https://itch.io/game/summary/5673861",
                "panel_url": "https://itch.io/game/edit/5673861",
                "uploaded_version": "backpack-merge-gp-v14.zip (781 KB, 20.12.2026 01:20)",
                "notes": (
                    "Creator: gaming03587-oss. Статус: Public / Released, HTML5 1280×720 (Mobile friendly + Fullscreen). "
                    "Статистика: 1 просмотр, 1 запуск в браузере, 126 показов за 7д (CTR 0.79%). "
                    "Внимание: не настроены платежи (Suggested $2.00, но $0 or donate работает); не выбран AI generation disclosure."
                ),
                "last_checked": "",
                "http_status": None,
                "last_check": {},
                "checklist": [
                    {
                        "id": "itch-zip",
                        "label": "HTML5 embed zip загружен с index.html в корне архива",
                        "done": True,
                        "category": "build",
                    },
                    {
                        "id": "itch-viewport",
                        "label": "Viewport / размер фрейма и мобильная адаптивность проверены",
                        "done": True,
                        "category": "qa",
                        "note": "1280x720 + mobile friendly + fullscreen",
                    },
                    {
                        "id": "itch-cover",
                        "label": "Обложка и скриншоты добавлены на страницу itch.io",
                        "done": True,
                        "category": "assets",
                        "note": "Обложка + 4 скриншота 1280x720 загружены",
                    },
                    {
                        "id": "itch-tags",
                        "label": "Теги и жанр настроены (merge, strategy, rpg, html5)",
                        "done": True,
                        "category": "store",
                        "note": "Жанр Strategy + теги roguelite, auto-battler, fantasy, dungeon, html5, singleplayer",
                    },
                    {
                        "id": "itch-desc",
                        "label": "Описание RU/EN заполнено (можно взять из store-assets/STORE_COPY.md)",
                        "done": True,
                        "category": "store",
                        "note": "EN описание + How to Play заполнены",
                    },
                    {
                        "id": "itch-pricing",
                        "label": "Цена / модель распространения выбрана (Free / Donation)",
                        "done": True,
                        "category": "store",
                        "note": "$0 or donate",
                    },
                    {
                        "id": "itch-url",
                        "label": "URL страницы добавлен в трекер для автопроверки",
                        "done": True,
                        "category": "moderation",
                    },
                ],
                "moderation_events": [
                    {
                        "id": "itchio-evt-1",
                        "date": "2026-12-20T01:20:00+03:00",
                        "type": "approval",
                        "title": "Опубликовано на itch.io (ID 5673861)",
                        "body": "Загружен backpack-merge-gp-v14.zip (781 KB), статус Public / Released. Выявлены пробелы витрины: пустое описание, нет жанра/тегов, 0 скриншотов, не заполнен AI disclosure.",
                        "source": "itch.io/dashboard",
                    },
                    {
                        "id": "itchio-evt-2",
                        "date": "2026-12-20T23:20:00+03:00",
                        "type": "update",
                        "title": "Витрина itch.io заполнена и проверена",
                        "body": "Добавлено EN описание и How to Play, жанр Strategy, 7 тегов и 4 скриншота 1280×720. Сохранено и проверено на https://gaming03587-oss.itch.io/backpack-merge. Осталось вручную указать AI disclosure (если нужно).",
                        "source": "browser",
                    },
                ],
            },
            {
                "id": "vk",
                "name": "VK Games",
                "short_name": "VK",
                "project_id": "54980034",
                "status": "in_review",
                "moderation_status": "in_review",
                "url": "https://vk.com/app54980034",
                "draft_url": "https://gaming03587-oss.github.io/backpack-merge/",
                "panel_url": "https://dev.vk.ru/ru/admin/app-settings/54980034/moderation",
                "uploaded_version": "GitHub Pages (gaming03587-oss.github.io/backpack-merge/)",
                "notes": (
                    "Company: Oakward Games. Доступность: Включено (непроверенное, по ссылке). "
                    "Статус проверки ВК: Mobile=Проверка, m.web=Проверка, Web=-. ОК: не подано. "
                    "ВАЖНО: iframe указывает на GitHub Pages ветки main (без фонов/классов из v14/v15) — нужно проверить, что именно видят модераторы!"
                ),
                "last_checked": "",
                "http_status": None,
                "last_check": {},
                "checklist": [
                    {
                        "id": "vk-appid",
                        "label": "App ID и ссылка приложения VK добавлены в трекер",
                        "done": True,
                        "category": "store",
                        "note": "App ID 54980034",
                    },
                    {
                        "id": "vk-lottie",
                        "label": "Launch icon Lottie (store-assets/vk/launch-icon-96x96.json) готов",
                        "done": True,
                        "category": "assets",
                    },
                    {
                        "id": "vk-snippet",
                        "label": "Сниппет 1120x630 (store-assets/vk/snippet-1120x630.png) готов",
                        "done": True,
                        "category": "assets",
                    },
                    {
                        "id": "vk-covers",
                        "label": "Обложки 1200x600 и 600x1200 (store-assets/vk/) готовы",
                        "done": True,
                        "category": "assets",
                    },
                    {
                        "id": "vk-screenshots",
                        "label": "Скриншоты (1200x600, 600x1200, 1280x720) готовы в store-assets/vk/",
                        "done": True,
                        "category": "assets",
                    },
                    {
                        "id": "vk-bridge",
                        "label": "Проверка VK Bridge / GamePush SDK внутри VK iframe",
                        "done": False,
                        "category": "sdk",
                    },
                    {
                        "id": "vk-feedback",
                        "label": "Получен ответ модерации VK Games",
                        "done": False,
                        "category": "moderation",
                    },
                ],
                "moderation_events": [
                    {
                        "id": "vk-evt-1",
                        "date": "2026-12-20T01:32:00+03:00",
                        "type": "note",
                        "title": "Приложение VK создано (ID 54980034)",
                        "body": "Создано приложение Backpack Merge в dev.vk.ru (Oakward Games).",
                        "source": "dev.vk.ru/history",
                    },
                    {
                        "id": "vk-evt-2",
                        "date": "2026-12-20T01:48:00+03:00",
                        "type": "update",
                        "title": "Приложение включено на всех пользователей",
                        "body": "Статус: Непроверенное приложение (доступно по ссылке). URL хостинга: https://gaming03587-oss.github.io/backpack-merge/",
                        "source": "dev.vk.ru/history",
                    },
                    {
                        "id": "vk-evt-3",
                        "date": "2026-12-20T01:50:00+03:00",
                        "type": "submission",
                        "title": "Отправлено на проверку модерации VK",
                        "body": "Платформы: Mob.Web, Android, Web. Площадка: ВКонтакте. Ответ модератора пока не получен.",
                        "source": "dev.vk.ru/moderation",
                    },
                    {
                        "id": "vk-evt-4",
                        "date": "2026-12-20T23:20:00+03:00",
                        "type": "note",
                        "title": "Критическая находка: GitHub Pages отдавал /src/main.ts (404)",
                        "body": "https://gaming03587-oss.github.io/backpack-merge/ (URL для iframe VK) отдавал сырой index.html из корня ветки main вместо собранного dist/ — игра не запускалась. Запущено переключение GitHub Pages на GitHub Actions.",
                        "source": "browser",
                    },
                ],
            },
        ],
        "versions": [],
        "analyses": [],
        "git_info": {},
    }


def _inspect_zip(path: Path, source_id: str, source_label: str) -> dict:
    stat = path.stat()
    info = {
        "id": f"{source_id}:{path.name}",
        "source": source_id,
        "source_label": source_label,
        "name": path.name,
        "path": str(path),
        "size_bytes": stat.st_size,
        "modified_at": datetime.fromtimestamp(stat.st_mtime).astimezone().isoformat(timespec="seconds"),
        "has_index_html": False,
        "bg_assets": [],
        "item_assets": [],
        "js_files": [],
        "css_files": [],
        "total_js_bytes": 0,
        "total_css_bytes": 0,
        "files": [],
        "file_count": 0,
        "error": "",
    }
    try:
        with ZipFile(path, "r") as zf:
            entries = [zi for zi in zf.infolist() if not zi.is_dir()]
            info["file_count"] = len(entries)
            all_files: list[str] = []
            for zi in entries:
                norm = zi.filename.replace("\\", "/")
                all_files.append(norm)
                low = norm.lower()
                if low == "index.html" or low.endswith("/index.html"):
                    info["has_index_html"] = True
                if "assets/bg/" in low:
                    info["bg_assets"].append(norm.split("assets/bg/", 1)[1])
                elif "assets/items/" in low:
                    info["item_assets"].append(norm.split("assets/items/", 1)[1])
                elif low.endswith(".js"):
                    info["js_files"].append({"name": Path(norm).name, "size": zi.file_size})
                    info["total_js_bytes"] += zi.file_size
                elif low.endswith(".css"):
                    info["css_files"].append({"name": Path(norm).name, "size": zi.file_size})
                    info["total_css_bytes"] += zi.file_size
            info["bg_assets"].sort()
            info["item_assets"].sort()
            info["files"] = all_files[:50]
    except (BadZipFile, OSError, ValueError) as exc:
        info["error"] = str(exc)
    info["modified"] = info["modified_at"]
    info["has_bg"] = bool(info["bg_assets"])
    info["has_items"] = bool(info["item_assets"])
    summary_parts = [f"{info['file_count']} файлов"]
    if info["bg_assets"]:
        summary_parts.append(f"фоны: {len(info['bg_assets'])}")
    if info["item_assets"]:
        summary_parts.append(f"предметы: {len(info['item_assets'])}")
    if info["js_files"]:
        summary_parts.append(f"JS: {len(info['js_files'])}")
    if info["css_files"]:
        summary_parts.append(f"CSS: {len(info['css_files'])}")
    if info["error"]:
        summary_parts.append(f"ошибка: {info['error']}")
    info["asset_summary"] = ", ".join(summary_parts)
    return info


def scan_versions() -> list[dict]:
    found: list[dict] = []
    seen_paths: set[str] = set()
    for source_id, source_label, target in VERSION_SOURCES:
        if target.is_dir():
            zips = sorted(target.glob("*.zip"), key=lambda p: p.stat().st_mtime, reverse=True)
        elif target.is_file() and target.suffix.lower() == ".zip":
            zips = [target]
        else:
            continue
        for zp in zips:
            resolved = str(zp.resolve())
            if resolved in seen_paths:
                continue
            seen_paths.add(resolved)
            found.append(_inspect_zip(zp, source_id, source_label))
    found.sort(key=lambda item: item["modified_at"], reverse=True)
    return found


def _run_git(cwd: Path, args: list[str]) -> str:
    try:
        proc = subprocess.run(
            ["git", *args],
            cwd=cwd,
            capture_output=True,
            text=True,
            encoding="utf8",
            errors="replace",
            timeout=10,
            stdin=subprocess.DEVNULL,
            creationflags=NOWIN,
        )
        if proc.returncode == 0:
            return proc.stdout.strip()
    except Exception:
        pass
    return ""


def get_git_info() -> dict:
    branch = _run_git(REPO_DIR, ["rev-parse", "--abbrev-ref", "HEAD"])
    commit = _run_git(REPO_DIR, ["log", "-1", "--format=%h %s (%ci)"])
    status_raw = _run_git(REPO_DIR, ["status", "--short"])
    changed_files = [line for line in status_raw.splitlines() if line.strip()]
    gp_dir = Path.home() / "backpack-merge-gp"
    gp_commit = _run_git(gp_dir, ["log", "-1", "--format=%h %s (%ci)"]) if gp_dir.is_dir() else ""
    return {
        "checked_at": now_iso(),
        "repo": str(REPO_DIR),
        "branch": branch or "unknown",
        "last_commit": commit or "",
        "dirty_count": len(changed_files),
        "changed_files": changed_files[:40],
        "gp_repo": str(gp_dir) if gp_dir.is_dir() else "",
        "gp_last_commit": gp_commit,
    }


def _save_unlocked(data: dict) -> dict:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    data["updated_at"] = now_iso()
    tmp = STATE_FILE.with_suffix(".tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf8")
    tmp.replace(STATE_FILE)
    return data


def _normalize_state(data: dict) -> bool:
    changed = False

    project = data.get("project")
    if not isinstance(project, dict):
        project = default_state()["project"]
        data["project"] = project
        changed = True
    quick = get_quick_folders()
    if project.get("quick_folders") != quick:
        project["quick_folders"] = quick
        changed = True

    for plat in data.get("platforms") or []:
        if not isinstance(plat, dict):
            continue
        norm_status = normalize_status(plat.get("status"))
        if plat.get("status") != norm_status:
            plat["status"] = norm_status
            changed = True
        norm_mod = normalize_moderation_status(plat.get("moderation_status"))
        if plat.get("moderation_status") != norm_mod:
            plat["moderation_status"] = norm_mod
            changed = True
        events = plat.get("moderation_events")
        if isinstance(events, list):
            for ev in events:
                if not isinstance(ev, dict):
                    continue
                norm_type = normalize_event_type(ev.get("type"))
                if ev.get("type") != norm_type:
                    ev["type"] = norm_type
                    changed = True

    analyses = data.get("analyses")
    if not isinstance(analyses, list):
        data["analyses"] = []
        changed = True
    else:
        sorted_analyses = sorted(
            analyses,
            key=lambda item: str(item.get("created_at") or "") if isinstance(item, dict) else "",
            reverse=True,
        )[:MAX_ANALYSES]
        if sorted_analyses != analyses:
            data["analyses"] = sorted_analyses
            changed = True

    return changed


def _load_unlocked() -> dict:
    if STATE_FILE.is_file():
        try:
            loaded = json.loads(STATE_FILE.read_text(encoding="utf8"))
            if isinstance(loaded, dict) and isinstance(loaded.get("platforms"), list):
                if _normalize_state(loaded):
                    return _save_unlocked(loaded)
                return loaded
        except (ValueError, OSError):
            pass
    seeded = default_state()
    seeded["versions"] = scan_versions()
    seeded["git_info"] = get_git_info()
    return _save_unlocked(seeded)


def load_state() -> dict:
    with _LOCK:
        return _load_unlocked()


def save_state(data: dict) -> dict:
    with _LOCK:
        return _save_unlocked(data)


def refresh_inventory() -> dict:
    with _LOCK:
        data = _load_unlocked()
        data["versions"] = scan_versions()
        data["git_info"] = get_git_info()
        project = data.setdefault("project", {})
        if isinstance(project, dict):
            project["quick_folders"] = get_quick_folders()
        return _save_unlocked(data)


def update_platform(platform_id: str, patch: dict) -> dict | None:
    with _LOCK:
        data = _load_unlocked()
        target = next((p for p in data["platforms"] if p.get("id") == platform_id), None)
        if target is None:
            return None
        for key in EDITABLE_PLATFORM_FIELDS:
            if key in patch:
                val = patch[key]
                if key == "checklist" and isinstance(val, list):
                    cleaned = []
                    for item in val:
                        if not isinstance(item, dict):
                            continue
                        cleaned.append({
                            "id": str(item.get("id") or f"{platform_id}-{uuid.uuid4().hex[:6]}"),
                            "label": str(item.get("label") or "").strip(),
                            "done": bool(item.get("done")),
                            "category": str(item.get("category") or "general").strip(),
                            "note": str(item.get("note") or "").strip(),
                        })
                    target["checklist"] = cleaned
                elif key == "status":
                    target["status"] = normalize_status(val, default=target.get("status") or "not_started")
                elif key == "moderation_status":
                    target["moderation_status"] = normalize_moderation_status(
                        val, default=target.get("moderation_status") or "not_submitted"
                    )
                else:
                    target[key] = "" if val is None else str(val).strip()
        _save_unlocked(data)
        return data


def add_checklist_item(platform_id: str, payload: dict) -> tuple[dict | None, dict | None]:
    with _LOCK:
        data = _load_unlocked()
        target = next((p for p in data["platforms"] if p.get("id") == platform_id), None)
        if target is None:
            return None, None
        label = str(payload.get("label") or "").strip()
        item = {
            "id": str(payload.get("id") or f"{platform_id}-{uuid.uuid4().hex[:8]}").strip(),
            "label": label,
            "done": bool(payload.get("done", False)),
            "category": str(payload.get("category") or "general").strip() or "general",
            "note": str(payload.get("note") or "").strip(),
        }
        target.setdefault("checklist", []).append(item)
        _save_unlocked(data)
        return data, item


def delete_checklist_item(platform_id: str, item_id: str) -> tuple[dict | None, bool]:
    with _LOCK:
        data = _load_unlocked()
        target = next((p for p in data["platforms"] if p.get("id") == platform_id), None)
        if target is None:
            return None, False
        checklist = target.get("checklist") or []
        new_checklist = [c for c in checklist if str(c.get("id")) != item_id]
        if len(new_checklist) == len(checklist):
            return data, False
        target["checklist"] = new_checklist
        _save_unlocked(data)
        return data, True


def add_platform_event(platform_id: str, payload: dict) -> tuple[dict | None, dict | None]:
    with _LOCK:
        data = _load_unlocked()
        target = next((p for p in data["platforms"] if p.get("id") == platform_id), None)
        if target is None:
            return None, None
        event = {
            "id": f"{platform_id}-evt-{uuid.uuid4().hex[:8]}",
            "date": str(payload.get("date") or now_iso()).strip(),
            "type": normalize_event_type(payload.get("type"), default="note"),
            "title": str(payload.get("title") or "").strip() or "Событие модерации",
            "body": str(payload.get("body") or "").strip(),
            "source": str(payload.get("source") or "manual").strip(),
        }
        events = target.setdefault("moderation_events", [])
        events.append(event)
        events.sort(key=lambda e: str(e.get("date") or ""))
        _save_unlocked(data)
        return data, event


def delete_platform_event(platform_id: str, event_id: str) -> tuple[dict | None, bool]:
    with _LOCK:
        data = _load_unlocked()
        target = next((p for p in data["platforms"] if p.get("id") == platform_id), None)
        if target is None:
            return None, False
        events = target.get("moderation_events") or []
        new_events = [e for e in events if str(e.get("id")) != event_id]
        if len(new_events) == len(events):
            return data, False
        target["moderation_events"] = new_events
        _save_unlocked(data)
        return data, True


def update_platform_checks(results_by_id: dict[str, dict]) -> dict:
    with _LOCK:
        data = _load_unlocked()
        for plat in data["platforms"]:
            pid = plat.get("id")
            if pid in results_by_id:
                check_res = results_by_id[pid]
                plat["last_check"] = check_res
                plat["last_checked"] = check_res.get("checked_at", "")
                urls_map = check_res.get("urls") or {}
                primary = urls_map.get("url") or urls_map.get("draft_url") or urls_map.get("panel_url")
                plat["http_status"] = primary.get("status") if isinstance(primary, dict) else None
        data["versions"] = scan_versions()
        data["git_info"] = get_git_info()
        return _save_unlocked(data)


def append_analysis(record: dict) -> dict:
    with _LOCK:
        data = _load_unlocked()
        analyses = data.setdefault("analyses", [])
        analyses.insert(0, record)
        if len(analyses) > MAX_ANALYSES:
            del analyses[MAX_ANALYSES:]
        return _save_unlocked(data)


def delete_analysis(analysis_id: str) -> tuple[dict, bool]:
    with _LOCK:
        data = _load_unlocked()
        analyses = data.get("analyses") or []
        new_analyses = [a for a in analyses if str(a.get("id")) != analysis_id]
        if len(new_analyses) == len(analyses):
            return data, False
        data["analyses"] = new_analyses
        return _save_unlocked(data), True


def _esc_md(val: object) -> str:
    return str(val or "—").replace("|", "\\|").replace("\n", " ").strip() or "—"


def sync_context_md(state: dict | None = None) -> dict:
    with _LOCK:
        data = state if state is not None else _load_unlocked()
        updated_at = now_iso()
        platforms = data.get("platforms") or []
        versions = (data.get("versions") or [])[:5]

        last_checks = [str(p.get("last_checked") or "") for p in platforms if p.get("last_checked")]
        last_check_str = max(last_checks) if last_checks else "—"

        lines = [
            SYNC_START,
            "## Снимок трекера (автосинхронизация)",
            "",
            f"- **Синхронизировано:** `{updated_at}`",
            f"- **Последняя проверка URL:** `{last_check_str}`",
            "",
            "| Площадка | Статус | Модерация | Чек-лист | Версия | HTTP |",
            "| --- | --- | --- | --- | --- | --- |",
        ]
        for p in platforms:
            checklist = p.get("checklist") or []
            done_cnt = sum(1 for c in checklist if isinstance(c, dict) and c.get("done"))
            http_val = p.get("http_status")
            http_str = str(http_val) if http_val is not None else "—"
            lines.append(
                f"| {_esc_md(p.get('name'))} | `{_esc_md(p.get('status'))}` | `{_esc_md(p.get('moderation_status'))}` "
                f"| {done_cnt}/{len(checklist)} | {_esc_md(p.get('uploaded_version'))} | {http_str} |"
            )

        if versions:
            lines += [
                "",
                "**Последние сборки:**",
                "",
                "| Архив | Источник | Размер | JS / CSS | Дата |",
                "| --- | --- | ---: | ---: | --- |",
            ]
            for v in versions:
                size_kb = round(int(v.get("size_bytes") or 0) / 1024, 1)
                js_kb = round(int(v.get("total_js_bytes") or 0) / 1024, 1)
                css_kb = round(int(v.get("total_css_bytes") or 0) / 1024, 1)
                lines.append(
                    f"| `{_esc_md(v.get('name'))}` | {_esc_md(v.get('source_label'))} | {size_kb} KB "
                    f"| {js_kb} / {css_kb} KB | `{_esc_md(v.get('modified_at'))}` |"
                )

        lines.append(SYNC_END)
        block = "\n".join(lines)

        if CONTEXT_MD.is_file():
            existing = CONTEXT_MD.read_text(encoding="utf8")
            start_idx = existing.find(SYNC_START)
            end_idx = existing.find(SYNC_END)
            if start_idx != -1 and end_idx != -1 and end_idx > start_idx:
                new_text = existing[:start_idx] + block + existing[end_idx + len(SYNC_END) :]
            else:
                sep = "\n\n" if existing.endswith("\n") else "\n\n"
                new_text = existing.rstrip() + sep + block + "\n"
        else:
            new_text = block + "\n"

        CONTEXT_MD.write_text(new_text, encoding="utf8")
        return {"ok": True, "path": str(CONTEXT_MD), "updated_at": updated_at}
