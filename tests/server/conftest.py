import pytest
from fastapi.testclient import TestClient

from server.config import EXTENSION_ID


@pytest.fixture
def headers():
    return {"origin": f"chrome-extension://{EXTENSION_ID}", "host": "127.0.0.1:8765"}


@pytest.fixture
def make_client():
    from server.app import create_app
    return lambda voices: TestClient(create_app(voices))
