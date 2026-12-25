import threading
import time
from types import SimpleNamespace

import numpy as np
import pytest
from fastapi.testclient import TestClient

from server.app import create_app
from server.listen.service import FAILED, MISSING, Listener, ListenerUnavailable

from .test_speak import loaded

SECOND = b"\0\0" * 16000
TOKENS = [" m", "is", "ter", " Q", "u", "il", "ter", "."]
TIMES = [0.32, 0.48, 0.64, 0.8, 0.8, 0.96, 1.12, 1.2]


def heard(tokens=TOKENS, times=TIMES, sure=-0.05):
    return SimpleNamespace(tokens=tokens, timestamps=times, logprobs=[sure] * len(tokens) or None)


class FakeModel:
    def __init__(self, result=None):
        self.result, self.active, self.most, self.samples = result or heard(), 0, 0, []

    def recognize(self, samples, sample_rate):
        assert samples.dtype == np.float32 and sample_rate == 16000
        self.active += 1
        self.most = max(self.most, self.active)
        time.sleep(0.02)
        self.samples.append(samples)
        self.active -= 1
        return self.result


def listener(model=None, present=True, **kw):
    loads = []
    result = Listener(lambda: loads.append(1) or model or FakeModel(), lambda: present, **kw)
    result.loads = loads
    return result


def test_tokens_become_words():
    assert listener().hear(SECOND) == {"words": [{"text": "mister", "ms": 320}, {"text": "Quilter.", "ms": 800}], "english": True}


def test_empty_words_are_dropped():
    model = FakeModel(heard([" ", " Hi"], [0.1, 0.2]))
    assert listener(model).hear(SECOND)["words"] == [{"text": "Hi", "ms": 200}]


def test_samples_are_scaled_to_one():
    model = FakeModel()
    listener(model).hear(np.array([-32768, 0, 16384], "<i2").tobytes())
    assert model.samples[0].tolist() == [-1.0, 0.0, 0.5]


def test_unsure_speech_is_not_english():
    assert listener(FakeModel(heard(sure=-0.56))).hear(SECOND) == {"words": [], "english": False}
    assert listener(FakeModel(heard(sure=-0.06))).hear(SECOND)["english"] is True


def test_silence_has_no_words():
    assert listener(FakeModel(heard([], []))).hear(SECOND) == {"words": [], "english": None}


def test_model_loads_once_and_unloads_when_idle():
    ear = listener(idle_seconds=0.2)
    assert ear.state() == {"state": "off", "message": ""}
    ear.hear(SECOND)
    ear.hear(SECOND)
    assert (len(ear.loads), ear.state()["state"]) == (1, "ready")
    time.sleep(0.5)
    assert ear.state()["state"] == "off"
    ear.hear(SECOND)
    assert len(ear.loads) == 2


def test_two_requests_do_not_run_the_model_together():
    model = FakeModel()
    ear = listener(model)
    threads = [threading.Thread(target=ear.hear, args=(SECOND,)) for _ in range(4)]
    [t.start() for t in threads]
    [t.join() for t in threads]
    assert (model.most, len(ear.loads)) == (1, 1)


def test_failed_load_is_reported_and_tried_again_later():
    answers = iter([RuntimeError("hỏng"), FakeModel()])

    def load():
        answer = next(answers)
        if isinstance(answer, Exception):
            raise answer
        return answer

    ear = Listener(load, lambda: True, retry_seconds=0.1)
    for _ in range(2):  # lần hai chưa tới giờ thử lại
        with pytest.raises(ListenerUnavailable, match="bị lỗi"):
            ear.hear(SECOND)
    assert ear.state() == {"state": "error", "message": FAILED}
    time.sleep(0.15)
    assert ear.hear(SECOND)["words"]
    assert ear.state() == {"state": "ready", "message": ""}


def test_model_that_breaks_while_listening_is_unavailable():
    class Broken(FakeModel):
        def recognize(self, samples, sample_rate):
            raise RuntimeError("hỏng")

    with pytest.raises(ListenerUnavailable):
        listener(Broken()).hear(SECOND)


def client(ear, headers):
    result = TestClient(create_app(loaded(), None, ear))
    result.headers.update(headers)
    return result


def test_listen_answers_words(headers):
    reply = client(listener(), headers).post("/listen", content=SECOND)
    assert (reply.status_code, reply.json()["words"][0]) == (200, {"text": "mister", "ms": 320})


def test_missing_model_is_503(headers):
    web = client(listener(present=False), headers)
    reply = web.post("/listen", content=SECOND)
    assert (reply.status_code, reply.json()["detail"]) == (503, MISSING)
    assert web.post("/status").json()["listener"] == {"state": "missing", "message": MISSING}


@pytest.mark.parametrize("body", [b"", b"\0", b"\0\0" * 480001])
def test_bad_audio_is_400(headers, body):
    ear = listener()
    assert client(ear, headers).post("/listen", content=body).status_code == 400
    assert ear.loads == []


def test_thirty_seconds_is_allowed(headers):
    assert client(listener(), headers).post("/listen", content=b"\0\0" * 480000).status_code == 200


def test_listen_needs_the_extension(headers):
    web = client(listener(), {**headers, "origin": "https://www.youtube.com"})
    assert web.post("/listen", content=SECOND).status_code == 403


def test_without_a_listener_nothing_is_heard(headers):
    web = client(None, headers)
    assert web.post("/listen", content=SECOND).status_code == 503
    assert web.post("/status").json()["listener"]["state"] == "missing"


def test_listening_starts_loading_the_translator(headers):
    order = []

    class Translator:
        def warm(self):
            order.append("warm")

    ear = Listener(lambda: order.append("load") or FakeModel(), lambda: True)
    web = TestClient(create_app(loaded(), Translator(), ear))
    web.headers.update(headers)
    assert web.post("/listen", content=SECOND).status_code == 200
    assert order == ["load", "warm"], "mô hình dịch chiếm ổ đĩa, nên phần nghe nạp trước"


def test_a_few_unsure_sounds_say_nothing_about_the_language():
    few = heard([" M", "m", "-", "h", "mm", "."], [0.1] * 6, sure=-0.31)
    assert listener(FakeModel(few)).hear(SECOND) == {"words": [], "english": None}


def test_missing_model_does_not_load_the_translator(headers):
    class Translator:
        def warm(self):
            raise AssertionError("không được gọi")

        def state(self):
            return {"state": "off", "message": ""}

    web = TestClient(create_app(loaded(), Translator(), listener(present=False)))
    web.headers.update(headers)
    assert web.post("/listen", content=SECOND).status_code == 503


def test_idle_time_can_change_and_memory_can_be_freed():
    ear = listener(idle_seconds=0.2)
    ear.set_idle(float("inf"))
    ear.prepare()
    time.sleep(0.5)
    assert ear.state()["state"] == "ready"
    ear.set_idle(0.2)
    time.sleep(0.6)
    assert ear.state()["state"] == "off"
    ear.prepare()
    ear.free()
    assert ear.state()["state"] == "off"
    ear.prepare()
    assert ear.state()["state"] == "ready"
