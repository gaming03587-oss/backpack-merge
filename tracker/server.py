"""Localhost HTTP server for Backpack Merge Release & Moderation Tracker (port 8780)."""
from __future__ import annotations

import concurrent.futures
import json
import os
import socket
import ssl
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import webbrowser
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import agy_analyzer
import storage

HERE = Path(__file__).resolve().parent
STATIC_DIR = HERE / "static"
PORT = 8780
CHECK_TIMEOUT = 6

MIME_TYPES = {
    ".html": "text/html",
    ".css": "text/css",
    ".js": "application/javascript",
    ".json": "application/json",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".ico": "image/x-icon",
    ".txt": "text/plain",
}


def _now_iso() -> str:
    return datetime.now(timezone.utc).astimezone().isoformat(timespec="seconds")


def _probe_url(url: str) -> dict:
    result = {
        "url": url,
        "ok": False,
        "status": None,
        "final_url": url,
        "error": "",
        "latency_ms": None,
        "checked_at": _now_iso(),
    }
    if not url or not url.startswith(("http://", "https://")):
        result["error"] = "не задан HTTP/HTTPS URL"
        return result

    ctx = ssl.create_default_context()
    headers = {"User-Agent": "BackpackMergeTracker/1.0"}
    started = time.monotonic()
    for method in ("HEAD", "GET"):
        req = urllib.request.Request(url, headers=headers, method=method)
        try:
            with urllib.request.urlopen(req, timeout=CHECK_TIMEOUT, context=ctx) as resp:
                result["status"] = int(resp.status)
                result["ok"] = 200 <= resp.status < 400
                result["final_url"] = resp.geturl()
                result["error"] = ""
                result["latency_ms"] = int(round((time.monotonic() - started) * 1000))
                return result
        except urllib.error.HTTPError as exc:
            if method == "HEAD" and exc.code in (403, 405, 501):
                continue
            result["status"] = int(exc.code)
            result["ok"] = False
            result["error"] = f"HTTP {exc.code}: {exc.reason}"
            result["latency_ms"] = int(round((time.monotonic() - started) * 1000))
            return result
        except Exception as exc:
            if method == "HEAD":
                continue
            result["error"] = str(exc)[:240]
            result["latency_ms"] = int(round((time.monotonic() - started) * 1000))
            return result
    result["latency_ms"] = int(round((time.monotonic() - started) * 1000))
    return result


def _run_all_checks(state: dict) -> dict[str, dict]:
    checks: dict[str, dict] = {}
    tasks: list[tuple[str, str, str]] = []
    for plat in state.get("platforms") or []:
        pid = plat.get("id")
        if not pid:
            continue
        checks[pid] = {"checked_at": _now_iso(), "urls": {}}
        for field in ("url", "draft_url", "panel_url"):
            u = (plat.get(field) or "").strip()
            if u:
                tasks.append((pid, field, u))

    if tasks:
        with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool:
            future_map = {
                pool.submit(_probe_url, u): (pid, field)
                for pid, field, u in tasks
            }
            for fut in concurrent.futures.as_completed(future_map):
                pid, field = future_map[fut]
                checks[pid]["urls"][field] = fut.result()
        finished_at = _now_iso()
        for pid in checks:
            checks[pid]["checked_at"] = finished_at

    return checks


def _is_allowed_path(resolved: Path) -> bool:
    for root in storage.ALLOWED_OPEN_ROOTS:
        try:
            resolved.relative_to(root)
            return True
        except ValueError:
            continue
    return False


def _build_full_state(state: dict | None = None) -> dict:
    data = state if state is not None else storage.load_state()
    data["agy_status"] = agy_analyzer.get_agy_status()
    return data


class TrackerHandler(BaseHTTPRequestHandler):
    def send_json(self, code: int, payload: object) -> None:
        body = json.dumps(payload, ensure_ascii=False).encode("utf8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def send_bytes(self, code: int, body: bytes, ctype: str) -> None:
        self.send_response(code)
        header_type = ctype + "; charset=utf-8" if ctype.startswith(("text/", "application/javascript", "application/json")) else ctype
        self.send_header("Content-Type", header_type)
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def read_json(self) -> tuple[dict | None, bool]:
        length = int(self.headers.get("Content-Length") or 0)
        if not length:
            return {}, True
        try:
            parsed = json.loads(self.rfile.read(length).decode("utf8"))
            return (parsed if isinstance(parsed, dict) else {}), True
        except (ValueError, UnicodeDecodeError):
            return None, False

    def do_OPTIONS(self) -> None:
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.end_headers()

    def do_GET(self) -> None:
        path = urllib.parse.urlparse(self.path).path
        if path == "/api/health":
            agy_info = agy_analyzer.get_agy_status()
            return self.send_json(
                200,
                {
                    "ok": True,
                    "agy_available": agy_info["available"],
                    "agy_path": agy_info["path"],
                    "model": agy_analyzer.DEFAULT_MODEL,
                    "port": PORT,
                },
            )
        if path == "/api/state":
            return self.send_json(200, _build_full_state())
        if path == "/api/export":
            data = storage.load_state()
            body = json.dumps(data, ensure_ascii=False, indent=2).encode("utf8")
            self.send_response(200)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header(
                "Content-Disposition",
                'attachment; filename="backpack-merge-tracker-backup.json"',
            )
            self.send_header("Access-Control-Allow-Origin", "*")
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(body)
            return

        rel = "index.html" if path in ("/", "") else path.lstrip("/")
        if rel.startswith("static/"):
            rel = rel[len("static/"):]
        target = (STATIC_DIR / rel).resolve()
        if target.is_file() and STATIC_DIR.resolve() in target.parents:
            ctype = MIME_TYPES.get(target.suffix.lower(), "application/octet-stream")
            return self.send_bytes(200, target.read_bytes(), ctype)
        if path in ("/", "") and not target.is_file():
            return self.send_json(200, {"ok": True, "message": "Static UI not found in tracker/static/"})
        return self.send_json(404, {"error": "not found"})

    def do_POST(self) -> None:
        path = urllib.parse.urlparse(self.path).path
        body, ok = self.read_json()
        if not ok or body is None:
            return self.send_json(400, {"error": "invalid json"})

        parts = [p for p in path.split("/") if p]
        # POST /api/platforms/<id>
        if len(parts) == 3 and parts[0] == "api" and parts[1] == "platforms":
            pid = parts[2]
            updated = storage.update_platform(pid, body)
            if updated is None:
                return self.send_json(404, {"error": f"platform '{pid}' not found"})
            return self.send_json(200, _build_full_state(updated))

        # POST /api/platforms/<id>/checklist
        if len(parts) == 4 and parts[0] == "api" and parts[1] == "platforms" and parts[3] == "checklist":
            pid = parts[2]
            if not str(body.get("label") or "").strip():
                return self.send_json(400, {"error": "label is required"})
            updated, item = storage.add_checklist_item(pid, body)
            if updated is None:
                return self.send_json(404, {"error": f"platform '{pid}' not found"})
            return self.send_json(200, {"item": item, "state": _build_full_state(updated)})

        # POST /api/platforms/<id>/events
        if len(parts) == 4 and parts[0] == "api" and parts[1] == "platforms" and parts[3] == "events":
            pid = parts[2]
            updated, event = storage.add_platform_event(pid, body)
            if updated is None:
                return self.send_json(404, {"error": f"platform '{pid}' not found"})
            return self.send_json(200, {"event": event, "state": _build_full_state(updated)})

        # POST /api/open-path
        if path == "/api/open-path":
            raw_path = str(body.get("path") or "").strip()
            if not raw_path:
                return self.send_json(400, {"error": "path is required"})
            try:
                resolved = Path(raw_path).resolve()
            except OSError as exc:
                return self.send_json(400, {"error": str(exc)})
            if not _is_allowed_path(resolved):
                return self.send_json(403, {"error": "path is outside allowed directories"})
            if not resolved.exists():
                return self.send_json(404, {"error": f"path not found: {resolved}"})
            try:
                if os.name == "nt":
                    if resolved.is_file():
                        subprocess.Popen(
                            ["explorer", f"/select,{resolved}"],
                            creationflags=storage.NOWIN,
                        )
                    else:
                        os.startfile(str(resolved))
            except OSError as exc:
                return self.send_json(500, {"error": str(exc)})
            return self.send_json(200, {"ok": True, "path": str(resolved)})

        # POST /api/sync-context
        if path == "/api/sync-context":
            try:
                result = storage.sync_context_md()
            except OSError as exc:
                return self.send_json(500, {"error": str(exc)})
            return self.send_json(200, result)

        # POST /api/check
        if path == "/api/check":
            current = storage.load_state()
            checks = _run_all_checks(current)
            updated = storage.update_platform_checks(checks)
            return self.send_json(200, _build_full_state(updated))

        # POST /api/analyze
        if path == "/api/analyze":
            mode = str(body.get("mode") or "moderation_audit").strip()
            platform_id = str(body.get("platform_id") or "all").strip()
            custom_prompt = str(body.get("custom_prompt") or "").strip()
            model = str(body.get("model") or agy_analyzer.DEFAULT_MODEL).strip()
            current = storage.refresh_inventory()
            try:
                analysis = agy_analyzer.analyze(
                    mode=mode,
                    platform_id=platform_id,
                    state=current,
                    custom_prompt=custom_prompt,
                    model=model,
                )
            except agy_analyzer.FatalAgyError as exc:
                return self.send_json(503, {"error": str(exc), "fatal": True})
            except Exception as exc:
                return self.send_json(500, {"error": str(exc)})
            updated = storage.append_analysis(analysis)
            return self.send_json(200, {"analysis": analysis, "state": _build_full_state(updated)})

        return self.send_json(404, {"error": "not found"})

    def do_DELETE(self) -> None:
        path = urllib.parse.urlparse(self.path).path
        parts = [p for p in path.split("/") if p]
        # DELETE /api/platforms/<id>/events/<event_id>
        if len(parts) == 5 and parts[0] == "api" and parts[1] == "platforms" and parts[3] == "events":
            pid, event_id = parts[2], parts[4]
            updated, deleted = storage.delete_platform_event(pid, event_id)
            if updated is None:
                return self.send_json(404, {"error": f"platform '{pid}' not found"})
            if not deleted:
                return self.send_json(404, {"error": f"event '{event_id}' not found"})
            return self.send_json(200, _build_full_state(updated))
        # DELETE /api/platforms/<id>/checklist/<item_id>
        if len(parts) == 5 and parts[0] == "api" and parts[1] == "platforms" and parts[3] == "checklist":
            pid, item_id = parts[2], parts[4]
            updated, deleted = storage.delete_checklist_item(pid, item_id)
            if updated is None:
                return self.send_json(404, {"error": f"platform '{pid}' not found"})
            if not deleted:
                return self.send_json(404, {"error": f"checklist item '{item_id}' not found"})
            return self.send_json(200, _build_full_state(updated))
        # DELETE /api/analyses/<analysis_id>
        if len(parts) == 3 and parts[0] == "api" and parts[1] == "analyses":
            analysis_id = parts[2]
            updated, deleted = storage.delete_analysis(analysis_id)
            if not deleted:
                return self.send_json(404, {"error": f"analysis '{analysis_id}' not found"})
            return self.send_json(200, _build_full_state(updated))
        return self.send_json(404, {"error": "not found"})

    def log_message(self, format: str, *args: object) -> None:
        pass


class ExclusiveHTTPServer(ThreadingHTTPServer):
    allow_reuse_address = False

    def server_bind(self) -> None:
        if os.name == "nt" and hasattr(socket, "SO_EXCLUSIVEADDRUSE"):
            self.socket.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
        super().server_bind()


def main() -> None:
    no_browser = "--no-browser" in sys.argv
    url = f"http://127.0.0.1:{PORT}"
    try:
        srv = ExclusiveHTTPServer(("127.0.0.1", PORT), TrackerHandler)
    except OSError:
        if not no_browser:
            webbrowser.open(url)
        return
    storage.refresh_inventory()
    print(f"Backpack Merge Tracker running at {url}")
    if not no_browser:
        webbrowser.open(url)
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        srv.server_close()


if __name__ == "__main__":
    main()
