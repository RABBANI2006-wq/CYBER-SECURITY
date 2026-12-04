"""PhishGuard AI service: GenAI / ML / LLM / RAG engine exposed as a JSON API (Python standard library only).

Used by the Node/Express backend (../backend). It also serves a simple built-in UI so the
AI engine can be tried on its own without Node.

Run:  python server.py            -> http://localhost:8000
      python server.py --port 9000 --offline

API
  GET  /api/status          system status (LLM, ML model, threat-intel providers)
  GET  /api/samples         list of sample emails
  GET  /api/samples/<name>  raw text of one sample
  POST /api/analyze         {"text": "..."} or {"file_b64": "...", "filename": "x.eml"}
  POST /api/chat            {"question": "...", "history": [...], "context": {"email": {...}, "assessment": {...}}}
  GET  /api/history         recent scans
"""
from __future__ import annotations

import argparse
import base64
import json
import mimetypes
import threading
import traceback
from types import SimpleNamespace
from datetime import datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlparse

from phishguard import PhishGuard
from phishguard.report import to_markdown

ROOT = Path(__file__).resolve().parent
FRONTEND = ROOT / "static"   # simple built-in UI (no Node needed); the MERN React app lives in ../frontend
SAMPLES = ROOT / "samples"
HISTORY = ROOT / "outputs" / "history.jsonl"
MAX_BODY = 15 * 1024 * 1024

STATE: dict = {"pg": None, "email": None, "assessment": None, "lock": threading.Lock()}


def engine(online: bool = True) -> PhishGuard:
    if STATE["pg"] is None:
        STATE["pg"] = PhishGuard(online=online)
    return STATE["pg"]


def status() -> dict:
    pg = engine()
    return {
        "llm": pg.llm.label,
        "llm_available": pg.llm.available,
        "ml_available": pg.clf.available,
        "ml_demo_model": bool(pg.clf.meta.get("synthetic_demo_model")) if pg.clf.available else False,
        "threat_intel": pg.intel.providers(),
        "online": pg.intel.online,
    }


def save_history(email, a) -> None:
    HISTORY.parent.mkdir(exist_ok=True)
    rec = {"time": datetime.now().strftime("%Y-%m-%d %H:%M"), "subject": email.subject,
           "from": email.from_addr, "verdict": a.verdict, "risk": a.risk_score}
    with HISTORY.open("a", encoding="utf-8") as f:
        f.write(json.dumps(rec) + "\n")


def read_history(limit: int = 50) -> list[dict]:
    if not HISTORY.exists():
        return []
    rows = []
    for line in HISTORY.read_text(encoding="utf-8").splitlines():
        try:
            rows.append(json.loads(line))
        except ValueError:
            continue
    return rows[-limit:][::-1]


def email_summary(e) -> dict:
    return {
        "subject": e.subject, "from_name": e.from_name, "from_addr": e.from_addr, "reply_to": e.reply_to,
        "return_path": e.return_path, "to": e.to, "date": e.date, "auth_results": e.auth_results,
        "links": [{"url": l.url, "anchor_text": l.anchor_text} for l in e.links],
        "attachments": [a.filename for a in e.attachments],
        "body_preview": e.visible_text[:1500],
    }


class Handler(BaseHTTPRequestHandler):
    server_version = "PhishGuard/1.0"

    # ------------------------------------------------------------ helpers
    def _json(self, obj, code: int = 200) -> None:
        data = json.dumps(obj, default=str).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(data)

    def _body(self) -> dict:
        n = int(self.headers.get("Content-Length") or 0)
        if n > MAX_BODY:
            raise ValueError("Request too large")
        return json.loads(self.rfile.read(n) or b"{}")

    def log_message(self, fmt, *args):  # quieter console
        if "/api/" in (args[0] if args else ""):
            print(f"[{datetime.now():%H:%M:%S}] {args[0]} -> {args[1]}")

    # ------------------------------------------------------------ routes
    def do_GET(self) -> None:
        path = unquote(urlparse(self.path).path)
        try:
            if path == "/api/status":
                return self._json(status())
            if path == "/api/samples":
                return self._json([p.name for p in sorted(SAMPLES.glob("*.eml"))])
            if path.startswith("/api/samples/"):
                f = (SAMPLES / Path(path).name)
                if f.suffix != ".eml" or not f.exists():
                    return self._json({"error": "Sample not found"}, 404)
                return self._json({"name": f.name, "text": f.read_text(errors="replace")})
            if path == "/api/history":
                return self._json(read_history())
            if path.startswith("/api/"):
                return self._json({"error": "Unknown endpoint"}, 404)
            return self._static(path)
        except Exception as exc:  # noqa: BLE001
            traceback.print_exc()
            self._json({"error": f"{type(exc).__name__}: {exc}"}, 500)

    def do_POST(self) -> None:
        path = urlparse(self.path).path
        try:
            body = self._body()
            if path == "/api/analyze":
                return self._analyze(body)
            if path == "/api/chat":
                return self._chat(body)
            return self._json({"error": "Unknown endpoint"}, 404)
        except ValueError as exc:
            self._json({"error": str(exc)}, 400)
        except Exception as exc:  # noqa: BLE001
            traceback.print_exc()
            self._json({"error": f"{type(exc).__name__}: {exc}"}, 500)

    def _analyze(self, body: dict) -> None:
        raw: str | bytes = ""
        if body.get("file_b64"):
            raw = base64.b64decode(body["file_b64"])
        elif body.get("text"):
            raw = body["text"]
        if not raw or (isinstance(raw, str) and not raw.strip()):
            raise ValueError("Upload a file or paste an email first.")
        pg = engine()
        if "online" in body:
            pg.intel.online = bool(body["online"])
        with STATE["lock"]:
            email, a = pg.analyze(raw)
            STATE["email"], STATE["assessment"] = email, a
        if body.get("save_history", True):
            save_history(email, a)
        self._json({"email": email_summary(email), "assessment": a.to_dict(), "report_markdown": to_markdown(email, a)})

    def _chat(self, body: dict) -> None:
        q = (body.get("question") or "").strip()
        if not q:
            raise ValueError("Ask a question first.")
        pg = engine()
        email, assessment = STATE["email"], STATE["assessment"]
        ctx = body.get("context")
        if ctx and ctx.get("email") and ctx.get("assessment"):      # stateless: sent by the Node backend
            email = SimpleNamespace(**{"subject": "", "from_name": "", "from_addr": "", **ctx["email"]})
            a = dict(ctx["assessment"])
            a["indicators"] = [SimpleNamespace(**{"title": "", "detail": "", **i}) for i in a.get("indicators", [])]
            assessment = SimpleNamespace(**{"verdict": "", "risk_score": 0, **a})
        answer = pg.chat(q, email, assessment, body.get("history") or [])
        self._json({"answer": answer})

    # ------------------------------------------------------------ static
    def _static(self, path: str) -> None:
        rel = "index.html" if path in ("", "/") else path.lstrip("/")
        f = (FRONTEND / rel).resolve()
        if FRONTEND.resolve() not in f.parents and f != FRONTEND.resolve():
            return self._json({"error": "Forbidden"}, 403)
        if not f.is_file():
            return self._json({"error": "Not found"}, 404)
        data = f.read_bytes()
        ctype = mimetypes.guess_type(f.name)[0] or "application/octet-stream"
        self.send_response(200)
        self.send_header("Content-Type", ctype + ("; charset=utf-8" if ctype.startswith("text/") or ctype.endswith("javascript") else ""))
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)


def main() -> None:
    ap = argparse.ArgumentParser(description="PhishGuard web server")
    ap.add_argument("--host", default="127.0.0.1")
    ap.add_argument("--port", type=int, default=8000)
    ap.add_argument("--offline", action="store_true", help="skip online threat-intel lookups")
    args = ap.parse_args()
    engine(online=not args.offline)
    srv = ThreadingHTTPServer((args.host, args.port), Handler)
    print(f"\n  PhishGuard is running ->  http://localhost:{args.port}\n  Press Ctrl+C to stop.\n")
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        print("\nStopped.")


if __name__ == "__main__":
    main()
