"""The main shell and embedded tools must not retain an old UI build."""

import unittest

from fastapi.testclient import TestClient

from app.main import app


class InterfacePageTests(unittest.TestCase):
    def test_old_modern_links_open_the_integrated_shell(self):
        client = TestClient(app)
        cases = {
            "/review/example?from=modern&filter=error": "/?job=example&filter=error#subtitles",
            "/review/example?from=modern&filter=error&line=32": "/?job=example&filter=error&line=32#subtitles",
            "/prompt-lab?from=modern": "/#prompt-defaults",
            "/prompt-lab?from=modern&job=example": "/?job=example#prompt",
        }
        for path, target in cases.items():
            with self.subTest(path=path):
                response = client.get(path, follow_redirects=False)
                self.assertEqual(response.status_code, 307)
                self.assertEqual(response.headers["location"], target)
                self.assertEqual(response.headers["cache-control"], "no-cache")

    def test_embedded_tools_do_not_redirect_back_into_the_shell(self):
        client = TestClient(app)
        for path in ("/review/example?from=modern&embedded=modern", "/prompt-lab?from=modern&embedded=modern"):
            with self.subTest(path=path):
                self.assertEqual(client.get(path, follow_redirects=False).status_code, 200)

    def test_every_interface_entry_point_revalidates_html(self):
        client = TestClient(app)
        for path in ("/", "/modern", "/legacy", "/review/example", "/prompt-lab?embedded=modern"):
            with self.subTest(path=path):
                response = client.get(path)
                self.assertEqual(response.status_code, 200)
                self.assertIn("text/html", response.headers["content-type"])
                self.assertEqual(response.headers["cache-control"], "no-cache")


if __name__ == "__main__":
    unittest.main()
