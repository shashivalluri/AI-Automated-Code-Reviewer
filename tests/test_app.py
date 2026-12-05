import io
import os
import sys
import unittest

SERVER_DIR = os.path.join(os.path.dirname(os.path.dirname(__file__)), "server")
sys.path.insert(0, SERVER_DIR)

os.environ["JWT_SECRET"] = "test-secret-that-is-at-least-32-bytes-long"
os.environ.pop("MONGODB_URI", None)
os.environ.pop("OPENAI_API_KEY", None)
os.environ.pop("GOOGLE_API_KEY", None)
os.environ["NODE_ENV"] = "development"

from app import create_app


class ApplicationTestCase(unittest.TestCase):
    def setUp(self):
        self.app = create_app()
        self.app.config.update(TESTING=True)
        self.client = self.app.test_client()

    def test_health_is_available(self):
        response = self.client.get("/api/health")
        self.assertEqual(response.status_code, 200)
        payload = response.get_json()
        self.assertTrue(payload["ok"])
        self.assertIn("checks", payload)

    def test_production_requires_database_jwt_and_ai_configuration(self):
        previous_node_env = os.environ.get("NODE_ENV")
        os.environ["NODE_ENV"] = "production"
        try:
            with self.assertRaisesRegex(RuntimeError, "MONGODB_URI"):
                create_app()
        finally:
            if previous_node_env is None:
                os.environ.pop("NODE_ENV", None)
            else:
                os.environ["NODE_ENV"] = previous_node_env

    def test_unknown_api_route_returns_json_404(self):
        response = self.client.get("/api/not-a-real-route")
        self.assertEqual(response.status_code, 404)
        self.assertEqual(response.get_json()["message"], "API route not found.")

    def test_demo_login_works_without_database(self):
        response = self.client.post("/api/auth/demo")
        self.assertEqual(response.status_code, 200)
        payload = response.get_json()
        self.assertIn("token", payload)
        self.assertEqual(payload["user"]["email"], "demo@local.dev")

    def test_static_review_returns_honest_unavailable_ai_summary(self):
        response = self.client.post(
            "/api/review-code",
            json={"code": "function test() { eval('1 + 1'); }", "language": "JavaScript"},
        )
        self.assertEqual(response.status_code, 201)
        payload = response.get_json()
        self.assertIn("Static analysis completed", payload["feedback"]["summary"])
        self.assertEqual(payload["feedback"]["improvedCode"], "")
        self.assertTrue(payload["feedback"]["securityRisks"])

    def test_upload_rejects_empty_file(self):
        response = self.client.post(
            "/api/upload-code",
            data={"file": (io.BytesIO(b""), "empty.py")},
            content_type="multipart/form-data",
        )
        self.assertEqual(response.status_code, 400)

    def test_upload_parses_python_file(self):
        response = self.client.post(
            "/api/upload-code",
            data={"file": (io.BytesIO(b"def add(a, b):\n    return a + b\n"), "math.py")},
            content_type="multipart/form-data",
        )
        self.assertEqual(response.status_code, 200)
        payload = response.get_json()
        self.assertEqual(payload["language"], "Python")
        self.assertIn("def add", payload["code"])

    def test_reset_password_rejects_short_password(self):
        response = self.client.post(
            "/api/auth/reset",
            json={"token": "token", "email": "person@example.com", "password": "short"},
        )
        self.assertEqual(response.status_code, 400)


if __name__ == "__main__":
    unittest.main()
