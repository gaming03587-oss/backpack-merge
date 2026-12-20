"""agy CLI runner and Russian moderation analyzer for Backpack Merge Tracker."""
from __future__ import annotations

import json
import os
import re
import shutil
import subprocess
import threading
import time
import uuid
from datetime import datetime, timezone
from pathlib import Path

TRACKER_DIR = Path(__file__).resolve().parent
WORK_DIR = TRACKER_DIR / ".agy_work"

DEFAULT_MODEL = "gemini-helium-low"
AVAILABLE_MODELS = [
    "gemini-helium-low",
    "gemini-helium-medium",
    "gemini-neon-low",
]
AGY_TIMEOUT = 90
NOWIN = 0x08000000 if os.name == "nt" else 0
EFFORT_SUFFIX_RE = re.compile(r"-(low|medium|high|xhigh)$", re.I)
FATAL_ERR_RE = re.compile(
    r"RESOURCE_EXHAUSTED|quota reached|code 429|invalid model selection|code 401|code 403|unauthorized",
    re.I,
)


class FatalAgyError(RuntimeError):
    """Raised on unrecoverable quota, auth, or model errors."""


def find_agy() -> str:
    found = shutil.which("agy")
    if found:
        return found
    candidate = Path(os.environ.get("LOCALAPPDATA", "")) / "agy" / "bin" / "agy.exe"
    if candidate.exists():
        return str(candidate)
    raise RuntimeError("agy не найден (нет в PATH и в %LOCALAPPDATA%\\agy\\bin\\agy.exe)")


def get_agy_status() -> dict:
    try:
        path = find_agy()
        return {
            "available": True,
            "path": path,
            "model": DEFAULT_MODEL,
            "default_model": DEFAULT_MODEL,
            "models": list(AVAILABLE_MODELS),
            "error": "",
        }
    except RuntimeError as exc:
        return {
            "available": False,
            "path": "",
            "model": DEFAULT_MODEL,
            "default_model": DEFAULT_MODEL,
            "models": list(AVAILABLE_MODELS),
            "error": str(exc),
        }


def _normalize_platform_id(platform_id: str | None) -> str:
    val = str(platform_id or "").strip()
    return "all" if not val or val.lower() == "all" else val


def agy_env() -> dict[str, str]:
    env = os.environ.copy()
    for key in ("GEMINI_API_KEY", "GOOGLE_API_KEY", "GOOGLE_GENAI_USE_VERTEXAI"):
        env.pop(key, None)
    return env


def _kill_proc(proc: subprocess.Popen | None) -> None:
    if proc is not None and proc.poll() is None:
        if os.name == "nt":
            subprocess.run(
                ["taskkill", "/T", "/F", "/PID", str(proc.pid)],
                capture_output=True,
                creationflags=NOWIN,
            )
        else:
            proc.terminate()


def run_agy(prompt: str, model: str = DEFAULT_MODEL, effort: str = "", timeout: int = AGY_TIMEOUT) -> str:
    WORK_DIR.mkdir(parents=True, exist_ok=True)
    agy_bin = find_agy()
    selected_model = (model or DEFAULT_MODEL).strip()
    cmd = [
        agy_bin,
        "--output-format",
        "stream-json",
        "--disable-slash-commands",
        "--model",
        selected_model,
    ]
    if effort and not EFFORT_SUFFIX_RE.search(selected_model):
        cmd += ["--effort", effort]
    cmd.append(f"--print={prompt}")

    proc = subprocess.Popen(
        cmd,
        cwd=WORK_DIR,
        env=agy_env(),
        stdin=subprocess.DEVNULL,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
        encoding="utf8",
        errors="replace",
        bufsize=1,
        creationflags=NOWIN,
    )

    timed_out = threading.Event()

    def _on_timeout() -> None:
        timed_out.set()
        _kill_proc(proc)

    timer = threading.Timer(timeout, _on_timeout)
    timer.start()

    err_lines: list[str] = []
    err_thread = threading.Thread(target=lambda: err_lines.extend(proc.stderr or []), daemon=True)
    err_thread.start()

    final_response = ""
    deltas: list[str] = []
    try:
        assert proc.stdout is not None
        for raw in proc.stdout:
            line = raw.strip()
            if not line:
                continue
            try:
                ev = json.loads(line)
            except ValueError:
                continue
            kind = ev.get("event")
            if kind == "step_update":
                st = ev.get("step_update") or {}
                if st.get("step_type") == "agent_response" and st.get("text_delta"):
                    deltas.append(str(st["text_delta"]))
            elif kind == "result":
                res = ev.get("result") or {}
                final_response = str(res.get("response") or "")
        rc = proc.wait()
        err_thread.join(timeout=2)
    finally:
        timer.cancel()

    text = (final_response or "".join(deltas)).strip()
    if timed_out.is_set() and not text:
        raise RuntimeError(f"Таймаут agy ({timeout} с) для модели {selected_model}")

    if rc != 0 and not text:
        err_full = "".join(err_lines)
        match = re.search(r"AGY_ERROR:\s*(\{.*\})", err_full)
        short = ""
        if match:
            try:
                short = str(json.loads(match.group(1)).get("short_error") or "")
            except ValueError:
                pass
        detail = short or err_full[-800:].strip() or "без сообщения"
        msg = f"agy вернул код {rc}: {detail}"
        if FATAL_ERR_RE.search(err_full):
            raise FatalAgyError(msg)
        raise RuntimeError(msg)

    return text


def _format_context(state: dict, platform_id: str | None) -> str:
    norm_pid = _normalize_platform_id(platform_id)
    project = state.get("project") or {}
    platforms = state.get("platforms") or []
    target_platforms = (
        [p for p in platforms if p.get("id") == norm_pid] if norm_pid != "all" else platforms
    )
    if not target_platforms:
        target_platforms = platforms

    lines: list[str] = [
        f"Игра: {project.get('name', 'Backpack Merge')} (v{project.get('version', '0.1.0')})",
        f"Названия: {json.dumps(project.get('titles', {}), ensure_ascii=False)}",
        "",
        "ПЛОЩАДКИ:",
    ]
    for p in target_platforms:
        checklist = p.get("checklist") or []
        done = [c.get("label", "") for c in checklist if c.get("done")]
        pending = [c.get("label", "") for c in checklist if not c.get("done")]
        lines += [
            f"- {p.get('name')} (id={p.get('id')}, project_id={p.get('project_id') or 'не задан'})",
            f"  status={p.get('status')}, moderation_status={p.get('moderation_status')}",
            f"  uploaded_version={p.get('uploaded_version') or 'не указана'}",
            f"  url={p.get('url') or '—'} | draft_url={p.get('draft_url') or '—'} | panel_url={p.get('panel_url') or '—'}",
            f"  notes={p.get('notes') or '—'}",
            f"  check={json.dumps(p.get('last_check') or {}, ensure_ascii=False)}",
            f"  checklist_done ({len(done)}/{len(checklist)}): " + ("; ".join(done) if done else "нет"),
            f"  checklist_pending ({len(pending)}): " + ("; ".join(pending) if pending else "нет"),
        ]
        events = p.get("moderation_events") or []
        if events:
            lines.append("  moderation_events:")
            for ev in events[-8:]:
                lines.append(
                    f"    * [{ev.get('date')}] ({ev.get('type')}) {ev.get('title')}: {ev.get('body')} [{ev.get('source')}]"
                )
        else:
            lines.append("  moderation_events: нет")

    versions = (state.get("versions") or [])[:8]
    if versions:
        lines.append("")
        lines.append("СБОРКИ (последние 8):")
        for v in versions:
            size_kb = round(int(v.get("size_bytes") or 0) / 1024, 1)
            lines.append(
                f"- {v.get('name')} ({v.get('source_label')}), {size_kb} KB, mod={v.get('modified_at')}, "
                f"index={v.get('has_index_html')}, bg={len(v.get('bg_assets') or [])}, items={len(v.get('item_assets') or [])}"
            )

    git_info = state.get("git_info") or {}
    if git_info:
        lines += [
            "",
            "GIT:",
            f"- branch={git_info.get('branch')}, last_commit={git_info.get('last_commit')}, dirty={git_info.get('dirty_count')}",
        ]
        if git_info.get("gp_last_commit"):
            lines.append(f"- gp_repo_last_commit={git_info.get('gp_last_commit')}")

    return "\n".join(lines)


MODE_INSTRUCTIONS: dict[str, str] = {
    "moderation_audit": (
        "Проведи аудит статуса модерации: оцени шансы прохождения, ключевые риски, "
        "незакрытые пункты чеклиста и дай конкретный план действий на ближайшие 24-48 часов."
    ),
    "release_readiness": (
        "Оцени готовность релиза и синхронизацию версий между сборками (v14/v5 vs v15/dist.zip) "
        "и площадками (GamePush, itch.io, VK). Укажи блокеры перед публикацией."
    ),
    "appeal_draft": (
        "Составь вежливый, краткий и предметный черновик письма/апелляции или follow-up ответа "
        "в поддержку/модерацию выбранной площадки (помести его в поле draft_reply). "
        "Упомяни реальные ссылки и изменения, без лишней воды."
    ),
    "custom": (
        "Ответь на пользовательский запрос ниже, опираясь строго на фактические данные трекера."
    ),
}


def build_prompt(mode: str, platform_id: str | None, state: dict, custom_prompt: str = "") -> str:
    task_key = mode if mode in MODE_INSTRUCTIONS else "moderation_audit"
    instruction = MODE_INSTRUCTIONS[task_key]
    extra = f"\nЗапрос пользователя:\n{custom_prompt.strip()}\n" if custom_prompt.strip() else ""
    context = _format_context(state, platform_id)

    return (
        "Ты помощник инди-разработчика по релизу и модерации HTML5-игр (GamePush, itch.io, VK Games).\n"
        "Не используй инструменты и не создавай файлы.\n"
        f"Задача ({task_key}): {instruction}\n"
        f"{extra}\n"
        "Ответь СТРОГО одним JSON-объектом без markdown-текста вокруг:\n"
        "{\n"
        '  "summary": "краткий вывод по-русски (2-4 предложения)",\n'
        '  "score": 0,\n'
        '  "risks": ["риск 1", "риск 2"],\n'
        '  "recommendations": ["действие 1", "действие 2"],\n'
        '  "checklist_gaps": ["пробел 1"],\n'
        '  "draft_reply": "текст письма/ответа (или пустая строка, если не требуется)"\n'
        "}\n"
        "Поле score — целое число 0..100 (оценка готовности/шанса прохождения).\n\n"
        "ДАННЫЕ ТРЕКЕРА:\n"
        f"{context}"
    )


def _ensure_str_list(val: object) -> list[str]:
    if isinstance(val, list):
        return [str(item).strip() for item in val if str(item).strip()]
    if isinstance(val, str) and val.strip():
        return [val.strip()]
    return []


def parse_analysis_json(raw_text: str) -> tuple[dict, bool]:
    cleaned = raw_text.strip()
    start = cleaned.find("{")
    end = cleaned.rfind("}")
    if start >= 0 and end > start:
        try:
            obj = json.loads(cleaned[start : end + 1])
            if isinstance(obj, dict):
                try:
                    score = int(obj.get("score")) if obj.get("score") is not None else None
                except (ValueError, TypeError):
                    score = None
                if score is not None:
                    score = max(0, min(100, score))
                return {
                    "summary": str(obj.get("summary") or "").strip(),
                    "score": score,
                    "risks": _ensure_str_list(obj.get("risks")),
                    "recommendations": _ensure_str_list(obj.get("recommendations")),
                    "checklist_gaps": _ensure_str_list(obj.get("checklist_gaps")),
                    "draft_reply": str(obj.get("draft_reply") or "").strip(),
                }, True
        except ValueError:
            pass
    return {
        "summary": cleaned[:2000],
        "score": None,
        "risks": [],
        "recommendations": [],
        "checklist_gaps": [],
        "draft_reply": "",
    }, False


def analyze(
    mode: str,
    platform_id: str | None,
    state: dict,
    custom_prompt: str = "",
    model: str | None = None,
) -> dict:
    selected_model = (model or DEFAULT_MODEL).strip()
    norm_pid = _normalize_platform_id(platform_id)
    prompt = build_prompt(mode, norm_pid, state, custom_prompt)
    started = time.monotonic()
    raw = run_agy(prompt, model=selected_model)
    duration = round(time.monotonic() - started, 2)
    parsed, json_ok = parse_analysis_json(raw)
    return {
        "id": f"an-{uuid.uuid4().hex[:8]}",
        "created_at": datetime.now(timezone.utc).astimezone().isoformat(timespec="seconds"),
        "mode": mode or "moderation_audit",
        "platform_id": norm_pid,
        "model": selected_model,
        "custom_prompt": custom_prompt.strip(),
        "duration_seconds": duration,
        "json_parsed": json_ok,
        **parsed,
        "raw_text": raw if not json_ok else "",
        "raw": raw if not json_ok else "",
        "error": "",
    }
