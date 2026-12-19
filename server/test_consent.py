import http.client
import json
import sqlite3
import tempfile
import threading
import unittest
from pathlib import Path
from consent_test import build_server, terms, VERSION, LABELS

class JournalTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.server = build_server(0, self.tmp.name)
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()
        self.origin = f"http://127.0.0.1:{self.server.server_port}"
        self.cookie = None

    def tearDown(self):
        self.server.shutdown()
        self.server.server_close()
        self.thread.join()
        self.tmp.cleanup()

    def req(self, path, data=None, origin=None, raw=False):
        c = http.client.HTTPConnection("127.0.0.1", self.server.server_port)
        headers = {}
        if self.cookie:
            headers["Cookie"] = self.cookie
        if data is not None:
            headers.update({"Origin": origin or self.origin, "Content-Type": "application/json"})
        c.request("POST" if data is not None else "GET", path, body=json.dumps(data) if data is not None else None, headers=headers)
        r = c.getresponse()
        cookie = r.getheader("Set-Cookie")
        if cookie:
            self.cookie = cookie.split(";")[0]
        body = r.read()
        status = r.status
        c.close()
        return status, body if raw else json.loads(body)

    def state(self, scope="osago"):
        return self.req("/api/consent/state?scope=" + scope)

    def choice(self, action, scope="osago", version=VERSION, origin=None, text_hash=None):
        return self.req("/api/consent/choice", {"action": action, "scope": scope,
            "version": version, "text_hash": text_hash or terms(scope)["text_hash"]}, origin)

    def test_grant_revoke(self):
        self.assertFalse(self.state()[1]["allowed"])
        self.assertTrue(self.choice("grant")[1]["allowed"])
        self.assertTrue(self.state()[1]["allowed"])
        self.assertFalse(self.choice("revoke")[1]["allowed"])
        self.assertFalse(self.state()[1]["allowed"])
        with sqlite3.connect(self.server.db) as c:
            rows = c.execute("SELECT action, text_hash, session FROM events ORDER BY id").fetchall()
        self.assertEqual([r[0] for r in rows], ["grant", "revoke"])
        self.assertTrue(all(r[1] == terms("osago")["text_hash"] for r in rows))
        self.assertNotIn(self.cookie.split("=")[1], [r[2] for r in rows])

    def test_scope_isolation(self):
        self.state()
        for scope in LABELS:
            self.assertFalse(self.state(scope)[1]["allowed"])
            self.assertTrue(self.choice("grant", scope)[1]["allowed"])
        for scope in LABELS:
            self.assertTrue(self.state(scope)[1]["allowed"])
        self.choice("revoke", "banking-view")
        for scope in LABELS:
            self.assertEqual(self.state(scope)[1]["allowed"], scope != "banking-view")

    def test_banking_view_shared_and_separate(self):
        self.state("banking-view")
        self.assertTrue(self.choice("grant", "banking-view")[1]["allowed"])
        for category in ("debit", "credit", "deposits", "loans"):
            # Old category scopes must not accidentally create separate agreements.
            self.assertEqual(self.state(category)[0], 400)
        self.assertTrue(self.state("banking-view")[1]["allowed"])
        for scope in ("osago", "ipoteka", "mixed-catalog"):
            self.assertFalse(self.state(scope)[1]["allowed"])
        self.choice("revoke", "banking-view")
        self.assertFalse(self.state("banking-view")[1]["allowed"])

    def test_banking_catalog_separate_from_consent_script(self):
        js = (Path(__file__).resolve().parents[1] / "assets/banking.js").read_text(encoding="utf-8")
        self.assertIn("frame.src = catalog ? catalog.url : generalUrl", js)
        self.assertIn("window.location.hostname !== '127.0.0.1'", js)
        self.assertNotIn("/api/consent/", js)

    def test_reject(self):
        self.state()
        self.assertEqual(self.choice("grant", origin="https://example.org")[0], 403)
        self.assertEqual(self.choice("grant", version="test-v6")[0], 400)
        self.assertEqual(self.choice("grant", text_hash="0"*64)[0], 400)
        self.assertEqual(self.state("invalid")[0], 400)
        self.assertEqual(self.req("/api/consent/choice", {"action":"grant","scope":"invalid","version":VERSION,"text_hash":"a"*64})[0], 400)
        self.assertFalse(self.state()[1]["allowed"])
        with sqlite3.connect(self.server.db) as c:
            self.assertEqual(c.execute("SELECT count(*) FROM events").fetchone()[0], 0)

    def test_requires_session(self):
        self.assertEqual(self.choice("grant")[0], 409)
        self.assertFalse(self.state()[1]["allowed"])

    def test_expiry_and_private_paths(self):
        self.state()
        self.choice("grant")
        with sqlite3.connect(self.server.db) as c:
            c.execute("UPDATE events SET epoch=0")
        self.assertFalse(self.state()[1]["allowed"])
        for path in ("/server/consent_test.py", "/.git/config", "/docs/", "/assets/../server/consent_test.py"):
            self.assertEqual(self.req(path, raw=True)[0], 404)

    def test_text_and_hash(self):
        import hashlib
        hashes = set()
        for scope in LABELS:
            payload = self.state(scope)[1]
            expected = hashlib.sha256((payload["label"] + "\n" + payload["details"]).encode()).hexdigest()
            self.assertEqual(payload["text_hash"], expected)
            hashes.add(expected)
        self.assertEqual(len(hashes), len(LABELS))

    def test_insurance_templates_are_inert(self):
        from html.parser import HTMLParser
        class Frames(HTMLParser):
            def __init__(self):
                super().__init__()
                self.frames = []
            def handle_starttag(self, tag, attrs):
                if tag == "iframe":
                    self.frames.append(dict(attrs))
        for page in ("osago","ipoteka","property","travel"):
            html = (Path(__file__).resolve().parents[1] / page / "index.html").read_text(encoding="utf-8")
            frames = Frames()
            frames.feed(html)
            self.assertEqual(len(frames.frames), 1)
            self.assertNotIn("src", frames.frames[0])
            self.assertIn("data-insurance-template", html)
            self.assertNotIn("data-widget-choice", html)
            self.assertNotIn("data-widget-gate", html)
            self.assertNotIn("assets/widget-consent.js", html)
            self.assertIn("assets/insurance-direct-test.js", html)
            self.assertNotIn("assets/osago-preview.js", html)

    def test_new_insurance_routes(self):
        for page in ("property", "travel"):
            status, body = self.req("/" + page + "/", raw=True)
            self.assertEqual(status, 200)
            self.assertIn(b'data-insurance-widget="' + page.encode() + b'"', body)
        html = (Path(__file__).resolve().parents[1] / "insurance/index.html").read_text(encoding="utf-8")
        for page in ("property", "travel"):
            self.assertIn('class="btn" href="../' + page + '/">', html)
        self.assertNotIn("В общем каталоге", html)
        self.assertNotIn("Открыть общий каталог", html)

    def test_partner_catalog_ad_label(self):
        from pathlib import Path
        root = Path(__file__).resolve().parents[1]
        for page in ("banking", "property", "travel"):
            html = (root / page / "index.html").read_text(encoding="utf-8")
            self.assertEqual(html.count('<p class="partner-ad-label">Реклама</p>'), 1)
            self.assertLess(html.index('class="partner-ad-label"'), html.index("<template"))
        for page in ("osago", "ipoteka"):
            html = (root / page / "index.html").read_text(encoding="utf-8")
            self.assertNotIn('class="partner-ad-label"', html)

    def test_banking_html_has_no_gate(self):
        html = (Path(__file__).resolve().parents[1] / "banking/index.html").read_text(encoding="utf-8")
        self.assertIn("data-bank-widget-template", html)
        self.assertIn("assets/banking.js", html)
        self.assertNotIn("data-widget-choice", html)
        self.assertNotIn("data-widget-gate", html)
        self.assertNotIn("assets/widget-consent.js", html)

    def test_db_failure(self):
        self.state()
        with sqlite3.connect(self.server.db) as c:
            c.execute("DROP TABLE events")
        self.assertEqual(self.choice("grant")[0], 503)
        self.assertEqual(self.state()[0], 503)

    def test_browser_sessions_independent(self):
        self.state()
        self.choice("grant", "banking-view")
        first_cookie = self.cookie
        self.cookie = None
        self.assertFalse(self.state("banking-view")[1]["allowed"])
        self.assertNotEqual(first_cookie, self.cookie)

if __name__ == "__main__":
    unittest.main()
