import http.client
import json
import sqlite3
import tempfile
import threading
import unittest
from pathlib import Path
from consent_test import build_server, TEXT_HASH, VERSION, TEXT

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

    def choice(self, action, version=VERSION, origin=None):
        return self.req("/api/consent/choice", {"action": action, "version": version}, origin)

    def test_grant_revoke(self):
        self.assertFalse(self.req("/api/consent/state")[1]["allowed"])
        self.assertTrue(self.choice("grant")[1]["allowed"])
        self.assertTrue(self.req("/api/consent/state")[1]["allowed"])
        self.assertFalse(self.choice("revoke")[1]["allowed"])
        self.assertFalse(self.req("/api/consent/state")[1]["allowed"])
        with sqlite3.connect(self.server.db) as c:
            rows = c.execute("SELECT action, text_hash, session FROM events ORDER BY id").fetchall()
        self.assertEqual([r[0] for r in rows], ["grant", "revoke"])
        self.assertTrue(all(r[1] == TEXT_HASH for r in rows))
        self.assertNotIn(self.cookie.split("=")[1], [r[2] for r in rows])

    def test_reject(self):
        self.assertEqual(self.choice("grant", origin="https://example.org")[0], 403)
        self.assertEqual(self.choice("grant", version="other")[0], 400)
        self.assertFalse(self.req("/api/consent/state")[1]["allowed"])
        with sqlite3.connect(self.server.db) as c:
            self.assertEqual(c.execute("SELECT count(*) FROM events").fetchone()[0], 0)

    def test_expiry_and_private_paths(self):
        self.choice("grant")
        with sqlite3.connect(self.server.db) as c:
            c.execute("UPDATE events SET epoch=0")
        self.assertFalse(self.req("/api/consent/state")[1]["allowed"])
        for path in ("/server/consent_test.py", "/.git/config", "/docs/", "/assets/../server/consent_test.py"):
            self.assertEqual(self.req(path, raw=True)[0], 404)

    def test_text_matches_page(self):
        from html.parser import HTMLParser
        html = (Path(__file__).resolve().parents[1] / "osago/index.html").read_text(encoding="utf-8")
        for snippet in TEXT.split(". "):
            self.assertIn(snippet, html)

    def test_db_failure(self):
        with sqlite3.connect(self.server.db) as c:
            c.execute("DROP TABLE events")
        self.assertEqual(self.choice("grant")[0], 503)
        self.assertEqual(self.req("/api/consent/state")[0], 503)

if __name__ == "__main__":
    unittest.main()
