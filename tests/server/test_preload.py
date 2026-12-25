import math
import threading

import pytest
from fastapi.testclient import TestClient

from server.app import create_app
from server.listen.service import ListenerUnavailable
from server.preload import IDLE_SECONDS, Preloader

from .test_speak import loaded


class Part:
    """Đóng vai cả bộ dịch lẫn phần nghe, ghi lại mọi việc vào một sổ chung."""

    def __init__(self, name, book, fails=False):
        self.name, self.book, self.fails, self.idle, self.on = name, book, fails, None, False

    def _load(self):
        self.book.append(self.name)
        if self.fails:
            raise ListenerUnavailable("hỏng")
        self.on = True

    warm = prepare = _load

    def state(self):
        return {"state": "ready" if self.on else "error" if self.fails else "off", "message": ""}

    def set_idle(self, seconds):
        self.idle = seconds

    def free(self):
        self.book.append(f"nhả {self.name}")
        self.on = False


class Case:
    def __init__(self, tmp_path, fails=False):
        self.book, self.file = [], tmp_path / "settings.json"
        self.translator, self.listener = Part("dịch", self.book, fails), Part("nghe", self.book, fails)
        self.voices = loaded()

    def open(self):
        self.preloader = Preloader(self.voices, self.translator, self.listener, self.file)
        self.preloader.start()
        return self.done()

    def done(self):
        self.preloader.wait(5)
        seen, self.book[:] = list(self.book), []
        return seen


@pytest.fixture
def case(tmp_path):
    return Case(tmp_path)


def test_opening_the_app_loads_both_one_after_the_other(case):
    assert case.open() == ["dịch", "nghe"]
    assert case.preloader.mode == "auto"
    assert case.translator.idle == case.listener.idle == IDLE_SECONDS == 900


def test_nothing_loads_before_the_voice(case):
    gate = threading.Event()
    case.voices.wait_loaded = lambda timeout=None: gate.wait(5)
    case.preloader = Preloader(case.voices, case.translator, case.listener, case.file)
    case.preloader.start()
    assert not case.preloader.wait(0.2) and case.book == []
    gate.set()
    assert case.done() == ["dịch", "nghe"]


@pytest.mark.parametrize("mode, on_video, on_panel", [("always", [], []), ("auto", ["dịch"], ["dịch"]), ("saver", [], ["dịch"])])
def test_what_reloads_after_the_memory_was_freed(case, mode, on_video, on_panel):
    case.open()
    case.preloader.set_mode(mode)
    for event, expected in (("video", on_video), ("panel", on_panel)):
        case.preloader.free()
        case.done()
        case.preloader.opened(event, "translate")
        assert case.done() == expected


def test_only_what_the_video_needs(case):
    case.open()
    case.preloader.opened("video", "none")
    assert case.done() == []
    case.preloader.opened("video", "listen")
    assert case.done() == ["dịch", "nghe"]


def test_mode_is_remembered_and_applies_at_once(case):
    case.open()
    case.preloader.set_mode("always")
    case.done()
    assert case.translator.idle == case.listener.idle == math.inf
    case.open()
    assert case.preloader.mode == "always" and case.translator.idle == math.inf


@pytest.mark.parametrize("content", ["", "{", "[]", '{"preload": "lạ"}', '{"preload": []}'])
def test_broken_settings_fall_back(case, content):
    case.file.write_text(content, encoding="utf-8")
    assert case.open() == ["dịch", "nghe"] and case.preloader.mode == "auto"


def test_choosing_always_loads_what_is_missing(case):
    case.open()
    case.preloader.free()
    case.done()
    case.preloader.set_mode("always")
    assert case.done() == ["dịch", "nghe"]


def test_free_wins_over_loading_that_has_not_started(case):
    gate = threading.Event()
    case.voices.wait_loaded = lambda timeout=None: gate.wait(5)
    case.preloader = Preloader(case.voices, case.translator, case.listener, case.file)
    case.preloader.start()
    case.preloader.free()
    gate.set()
    assert case.done() == ["nhả dịch", "nhả nghe"]


def test_failed_loading_is_not_repeated(tmp_path):
    case = Case(tmp_path, fails=True)
    assert case.open() == ["dịch", "nghe"]
    assert case.done() == []


def test_unwritable_settings_do_not_stop_the_change(case):
    case.open()
    case.file.mkdir()
    case.preloader.set_mode("saver")
    case.done()
    assert case.preloader.mode == "saver"


def test_extension_tells_what_was_opened(headers):
    seen = []
    client = TestClient(create_app(loaded(), on_opened=lambda *a: seen.append(a)))
    assert client.post("/opened", json={"event": "video", "need": "listen"}, headers=headers).status_code == 200
    assert client.post("/opened", json={"event": "lạ", "need": "listen"}, headers=headers).status_code == 400
    assert client.post("/opened", json={"event": "video", "need": "listen"}, headers={**headers, "origin": "https://evil.example"}).status_code == 403
    assert seen == [("video", "listen")]
    assert TestClient(create_app(loaded())).post("/opened", json={"event": "video", "need": "none"}, headers=headers).status_code == 200
