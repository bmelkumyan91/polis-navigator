"""Loopback-only OSAGO experiment. Never use for real applicants."""
import argparse
import hashlib
import json
import secrets
import sqlite3
import time
from datetime import datetime, timezone
from contextlib import closing
from http.cookies import SimpleCookie
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit, unquote

ROOT = Path(__file__).resolve().parents[1]
SCOPE = "osago"
VERSION = "test-v4"
TEXT = "Разрешаю подключение Pampadu для тестирования. При установке галочки браузер подключится к партнёрскому сервису Pampadu. Это техническая проверка, а не утверждённое согласие на обработку персональных данных. Не вводите реальные данные. Тестовый выбор фиксируется на локальном сервере и действует до 12 часов в этом браузере; его можно сбросить в настройках подключения."
TEXT_HASH = hashlib.sha256(TEXT.encode()).hexdigest()
COOKIE = "plusom_test_session"
TTL = 12 * 3600
PAGES = {"", "osago", "banking", "insurance", "ipoteka", "information"}

def digest(value):
    return hashlib.sha256(value.encode()).hexdigest()

class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def log_message(self, *args):
        pass  # no IP, user agent, or request details in test logs

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Robots-Tag", "noindex, nofollow")
        self.send_header("X-Content-Type-Options", "nosniff")
        super().end_headers()

    def host_ok(self):
        return self.headers.get("Host") == f"127.0.0.1:{self.server.server_port}"

    def reply(self, code, data, token=None):
        raw = json.dumps(data).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        if token:
            self.send_header("Set-Cookie", f"{COOKIE}={token}; Path=/api/consent/; HttpOnly; SameSite=Strict; Max-Age={TTL}")
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(raw)

    def session(self):
        try:
            cookies = SimpleCookie(self.headers.get("Cookie", ""))
            token = cookies[COOKIE].value
            if len(token) == 64 and all(c in "0123456789abcdef" for c in token):
                return token
        except (KeyError, ValueError):
            pass
        return None

    def connect(self):
        return sqlite3.connect(self.server.db, timeout=5, isolation_level=None)

    def state(self, conn, token):
        row = conn.execute("SELECT action, epoch FROM events WHERE session = ? AND scope = ? AND version = ? AND text_hash = ? ORDER BY id DESC LIMIT 1", (digest(token) if token else "", SCOPE, VERSION, TEXT_HASH)).fetchone()
        return bool(row and row[0] == "grant" and time.time() - row[1] < TTL)

    def static_ok(self):
        path = unquote(urlsplit(self.path).path).strip("/")
        parts = path.split("/")
        if any(p.startswith(".") or "\\" in p for p in parts):
            return False
        if path in ("", "index.html"):
            return True
        if parts[0] in PAGES and len(parts) <= 2:
            return len(parts) == 1 or parts[1] == "index.html"
        if parts[0] == "assets" and len(parts) > 1:
            target = ROOT.joinpath(*parts)
            return target.is_file() and target.resolve().is_relative_to(ROOT / "assets")
        return False

    def list_directory(self, path):
        self.send_error(404)
        return None

    def do_HEAD(self):
        if not self.host_ok() or not self.static_ok():
            self.send_error(404)
            return
        super().do_HEAD()

    def do_GET(self):
        if not self.host_ok():
            self.reply(403, {"error": "host"})
            return
        if self.path == "/api/consent/state":
            try:
                with closing(self.connect()) as conn:
                    self.reply(200, {"allowed": self.state(conn, self.session()), "version": VERSION})
            except sqlite3.Error:
                self.reply(503, {"error": "journal unavailable"})
            return
        if not self.static_ok():
            self.send_error(404)
            return
        super().do_GET()

    def do_POST(self):
        if not self.host_ok() or self.headers.get("Origin") != f"http://127.0.0.1:{self.server.server_port}":
            self.reply(403, {"error": "origin"})
            return
        if self.path != "/api/consent/choice":
            self.reply(404, {"error": "path"})
            return
        if self.headers.get("Content-Type") != "application/json":
            self.reply(415, {"error": "content type"})
            return
        try:
            size = int(self.headers.get("Content-Length", "0"))
            if not 0 < size <= 1024:
                raise ValueError()
            data = json.loads(self.rfile.read(size))
            if data not in ({"action": "grant", "version": VERSION}, {"action": "revoke", "version": VERSION}):
                raise ValueError()
        except (ValueError, UnicodeError):
            self.reply(400, {"error": "invalid choice"})
            return
        action = data["action"]
        token = self.session() or secrets.token_hex(32)
        try:
            with closing(self.connect()) as conn:
                conn.execute("BEGIN IMMEDIATE")
                conn.execute("INSERT INTO events(session,scope,version,text_hash,action,epoch,utc) VALUES(?,?,?,?,?,?,?)",
                    (digest(token), SCOPE, VERSION, TEXT_HASH, action, time.time(), datetime.now(timezone.utc).isoformat()))
                conn.commit()
            self.reply(200, {"allowed": action == "grant", "version": VERSION}, token)
        except sqlite3.Error:
            self.reply(503, {"error": "journal unavailable"})

def build_server(port, data_dir):
    data_dir = Path(data_dir).resolve()
    if data_dir == ROOT or ROOT in data_dir.parents:
        raise ValueError("Journal must be outside the repository")
    data_dir.mkdir(mode=0o700, parents=True, exist_ok=True)
    db = data_dir / "consent-test.sqlite3"
    with sqlite3.connect(db) as conn:
        conn.execute("""CREATE TABLE IF NOT EXISTS events (
            id INTEGER PRIMARY KEY, session TEXT NOT NULL, scope TEXT NOT NULL,
            version TEXT NOT NULL, text_hash TEXT NOT NULL, action TEXT NOT NULL,
            epoch REAL NOT NULL, utc TEXT NOT NULL)""")
        conn.execute("CREATE INDEX IF NOT EXISTS events_session ON events(session,scope,version,id)")
    server = ThreadingHTTPServer(("127.0.0.1", port), Handler)
    server.db = db
    return server

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=8765)
    parser.add_argument("--data-dir", type=Path, default=Path.home() / ".plusom-consent-test")
    args = parser.parse_args()
    with build_server(args.port, args.data_dir) as server:
        print(f"TEST ONLY: http://127.0.0.1:{server.server_port}/osago/; journal: {server.db}", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
