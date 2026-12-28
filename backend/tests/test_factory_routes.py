import unittest
import sys
from unittest.mock import patch
from pathlib import Path
from types import SimpleNamespace

from flask import Flask

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from factory.routes import factory_bp


class MemoryCollection:
    def __init__(self):
        self.items = []

    def find_one(self, query, projection=None, sort=None):
        for item in self.items:
            if all(item.get(key) == value for key, value in query.items()):
                return item
        return None

    def insert_one(self, document):
        from bson import ObjectId
        saved = dict(document)
        saved["_id"] = ObjectId()
        self.items.append(saved)
        return SimpleNamespace(inserted_id=saved["_id"])


class FactoryRouteTests(unittest.TestCase):
    def setUp(self):
        self.owner_env = patch.dict("os.environ", {"FACTORY_OWNER_USERNAME": "yash", "FACTORY_OWNER_PASSWORD": "test-owner-password", "FACTORY_SESSION_SECRET": "test-session-secret"})
        self.owner_env.start()
        self.db = SimpleNamespace(factories=MemoryCollection(), factory_managers=MemoryCollection())
        app = Flask(__name__)
        app.config["TESTING"] = True
        app.config["DB"] = self.db
        app.register_blueprint(factory_bp)
        self.client = app.test_client()

    def tearDown(self):
        self.owner_env.stop()

    def test_owner_login_returns_signed_session(self):
        response = self.client.post("/api/factory/signin", json={"username": "yash", "password": "test-owner-password"})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json["user"]["role"], "owner")
        self.assertTrue(response.json["token"])

    def test_factory_create_requires_owner_session(self):
        denied = self.client.post("/api/factory/factories", json={"name": "West Unit"})
        self.assertEqual(denied.status_code, 403)
        login = self.client.post("/api/factory/signin", json={"username": "yash", "password": "test-owner-password"})
        created = self.client.post("/api/factory/factories", json={"name": "West Unit", "location": "Pune"}, headers={"Authorization": f"Bearer {login.json['token']}"})
        self.assertEqual(created.status_code, 201)
        self.assertEqual(len(self.db.factories.items), 1)

    def test_wrong_owner_password_is_rejected(self):
        response = self.client.post("/api/factory/signin", json={"username": "yash", "password": "wrong"})
        self.assertEqual(response.status_code, 401)

    def test_owner_can_create_manager_but_manager_cannot_create_factory(self):
        owner = self.client.post("/api/factory/signin", json={"username": "yash", "password": "test-owner-password"}).json["token"]
        created = self.client.post("/api/factory/managers", json={"name": "Ravi Kumar", "username": "ravi", "password": "safe-pass", "factory_ids": ["factory-1"]}, headers={"Authorization": f"Bearer {owner}"})
        self.assertEqual(created.status_code, 201)
        login = self.client.post("/api/factory/signin", json={"username": "ravi", "password": "safe-pass"})
        self.assertEqual(login.status_code, 200)
        denied = self.client.post("/api/factory/factories", json={"name": "Unapproved"}, headers={"Authorization": f"Bearer {login.json['token']}"})
        self.assertEqual(denied.status_code, 403)


if __name__ == "__main__":
    unittest.main()
