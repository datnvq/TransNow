import base64
import hashlib
import json

import pytest
from fastapi.testclient import TestClient

from server.app import create_app
from server.config import EXTENSION_ID, ROOT

GOOD = {"origin": f"chrome-extension://{EXTENSION_ID}", "host": "127.0.0.1:8765"}


class StubVoices:
    def status(self):
        return {"ready": True, "loading": False, "engine": "vieneu", "message": "", "voices": []}


@pytest.fixture
def client():
    return TestClient(create_app(StubVoices()))


def extension_id_from_manifest():
    manifest = json.loads((ROOT / "extension" / "manifest.json").read_text(encoding="utf-8"))
    digest = hashlib.sha256(base64.b64decode(manifest["key"])).hexdigest()[:32]
    return "".join(chr(ord("a") + int(c, 16)) for c in digest)


def test_id_matches_manifest_key():
    assert extension_id_from_manifest() == EXTENSION_ID


def test_accepts_own_extension(client):
    response = client.post("/status", headers=GOOD)
    assert response.status_code == 200
    assert response.json()["engine"] == "vieneu"


@pytest.mark.parametrize("bad", [
    {"origin": "https://www.youtube.com"},
    {"origin": "chrome-extension://" + "a" * 32},
    {"origin": "null"},
    {"origin": None},
    {"host": "evil.test:8765"},
    {"host": "localhost:8765"},
])
def test_rejects_everything_else(client, bad):
    headers = {k: v for k, v in {**GOOD, **bad}.items() if v is not None}
    assert client.post("/status", headers=headers).status_code == 403


def test_docs_are_off(client):
    assert client.get("/docs", headers=GOOD).status_code == 404
