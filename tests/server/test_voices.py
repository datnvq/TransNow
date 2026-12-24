import threading
import time

import pytest

from server.voices.manager import VoiceManager, VoiceUnavailable
from tests.server.fakes import FakeEngine


def started(primary, fallback):
    manager = VoiceManager(primary, fallback)
    manager.start()
    manager.wait_loaded(5)
    return manager


def test_uses_primary_when_it_loads():
    m = started(FakeEngine("vieneu"), FakeEngine("windows"))
    status = m.status()
    assert status["ready"] and not status["loading"] and status["engine"] == "vieneu"
    assert status["voices"][0] == {"id": "Trúc Ly", "label": "Trúc Ly"}


def test_falls_back_when_primary_cannot_load():
    m = started(FakeEngine("vieneu", load_error=True), FakeEngine("windows"))
    assert m.status()["engine"] == "windows"
    assert "giọng An" in m.status()["message"]


def test_falls_back_after_three_errors_in_a_row():
    m = started(FakeEngine("vieneu", speak_errors=3), FakeEngine("windows"))
    assert [m.speak("a", None)[1] for _ in range(4)] == ["windows"] * 4
    assert m.status()["engine"] == "windows"


def test_one_error_does_not_switch_for_good():
    m = started(FakeEngine("vieneu", speak_errors=1), FakeEngine("windows"))
    assert [m.speak("a", None)[1] for _ in range(2)] == ["windows", "vieneu"]
    assert m.status()["engine"] == "vieneu"


def test_calls_do_not_overlap():
    primary = FakeEngine("vieneu")
    m = started(primary, FakeEngine("windows"))
    threads = [threading.Thread(target=m.speak, args=(str(i), None)) for i in range(4)]
    [t.start() for t in threads]
    [t.join() for t in threads]
    assert len(primary.spoken) == 4 and primary.max_concurrent == 1


def test_status_answers_while_loading():
    gate = threading.Event()
    m = VoiceManager(FakeEngine("vieneu", gate=gate), FakeEngine("windows"))
    m.start()
    try:
        begin = time.perf_counter()
        status = m.status()
        assert time.perf_counter() - begin < 0.2
        assert status["loading"] and not status["ready"] and status["engine"] is None
        with pytest.raises(VoiceUnavailable):
            m.speak("a", None)
    finally:
        gate.set()


def test_unknown_voice_uses_default():
    primary = FakeEngine("vieneu")
    m = started(primary, FakeEngine("windows"))
    m.speak("a", "không có")
    m.speak("b", "Hải Đăng")
    assert primary.spoken == [("a", "Trúc Ly"), ("b", "Hải Đăng")]


def test_no_engine_at_all():
    m = started(FakeEngine("vieneu", load_error=True), FakeEngine("windows", load_error=True))
    assert m.status()["engine"] is None and not m.status()["ready"] and not m.status()["loading"]
    assert m.status()["message"]
    with pytest.raises(VoiceUnavailable):
        m.speak("a", None)
