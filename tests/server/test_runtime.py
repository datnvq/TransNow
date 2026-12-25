import json
import subprocess
import sys
import threading
import time
from pathlib import Path

import pytest

from server.translate.runtime import LOAD_FAILED, LlamaRuntime, TranslatorUnavailable

FAKE = str(Path(__file__).with_name("fake_llama.py"))
PYTHON = sys._base_executable  # python của .venv là vỏ bọc, mã tiến trình của nó không phải của máy chủ giả


def alive(pid):
    out = subprocess.run(["tasklist", "/FI", f"PID eq {pid}", "/NH"], capture_output=True, text=True).stdout
    return str(pid) in out


def until(check, seconds=5):
    end = time.monotonic() + seconds
    while time.monotonic() < end:
        if check():
            return True
        time.sleep(0.02)
    return False


@pytest.fixture
def start(tmp_path):
    made = []

    def make(mode="ok", **options):
        record = tmp_path / f"{len(made)}.jsonl"
        runtime = LlamaRuntime([PYTHON, FAKE, mode, str(record)], log_file=tmp_path / "llama.log", **options)
        runtime.runs = lambda: [json.loads(x) for x in record.read_text(encoding="utf-8").splitlines()] if record.exists() else []
        made.append(runtime)
        return runtime

    yield make
    for runtime in made:
        runtime.stop()


def is_state(runtime, name):
    return lambda: runtime.state()["state"] == name


def ready(runtime):
    runtime.ensure()
    assert until(is_state(runtime, "ready"))
    return runtime


def test_goes_from_off_to_ready_with_one_process(start):
    r = start()
    assert r.state()["state"] == "off"
    r.ensure()
    r.ensure()
    assert r.state()["state"] == "loading"
    with pytest.raises(TranslatorUnavailable):
        r.chat([{"role": "user", "content": "a"}], None, 5)
    assert until(is_state(r, "ready"))
    r.ensure()
    assert len(r.runs()) == 1


def test_only_local_and_a_new_key_each_time(start, tmp_path):
    r = ready(start())
    r.stop()
    ready(r)
    first, second = r.runs()
    assert first["args"][first["args"].index("--host") + 1] == "127.0.0.1"
    assert "--offline" in first["args"]
    assert len(first["key"]) >= 32 and first["key"] != second["key"]
    assert first["key"] not in " ".join(first["args"])
    assert first["key"] not in (tmp_path / "llama.log").read_text()


def test_chat_returns_text(start):
    r = ready(start())
    assert r.chat([{"role": "user", "content": "xin chào"}], None, 7) == "xin chào|False|7"
    assert r.chat([{"role": "user", "content": "a"}], {"type": "object"}, 7) == "a|True|7"


def test_failed_load_explains_and_retries_later(start):
    r = start("die", retry_seconds=0.8)
    r.ensure()
    assert until(is_state(r, "error"))
    assert r.state()["message"] == LOAD_FAILED
    r.ensure()
    time.sleep(0.2)
    assert len(r.runs()) == 1
    time.sleep(0.8)
    r.ensure()
    assert until(lambda: len(r.runs()) == 2)


def test_load_that_never_ends_is_stopped(start):
    r = start("hang", load_seconds=1)
    r.ensure()
    assert until(is_state(r, "error"))
    assert until(lambda: not alive(r.runs()[0]["pid"]))


def test_frees_the_gpu_when_idle(start):
    r = ready(start(idle_seconds=0.8))
    pid = r.runs()[0]["pid"]
    assert until(is_state(r, "off"))
    assert until(lambda: not alive(pid))
    ready(r)


def test_not_idle_while_translating(start):
    r = ready(start(idle_seconds=0.7))
    assert r.chat([{"role": "user", "content": "slow"}], None, 5).startswith("slow")


def test_crash_while_translating_is_unavailable_then_recovers(start):
    r = ready(start(retry_seconds=0.1))
    with pytest.raises(TranslatorUnavailable):
        r.chat([{"role": "user", "content": "crash"}], None, 5)
    assert until(is_state(r, "error"))
    time.sleep(0.15)
    ready(r)


def test_missing_files(start):
    r = start(missing=lambda: True)
    r.ensure()
    assert r.state()["state"] == "missing"
    assert r.runs() == []


def test_stop_during_load(start):
    r = start()
    r.ensure()
    assert until(lambda: r.runs())
    r.stop()
    time.sleep(0.8)
    assert r.state()["state"] == "off"
    assert not alive(r.runs()[0]["pid"])


def test_child_dies_when_the_window_is_closed(tmp_path):
    record = tmp_path / "r.jsonl"
    code = (
        "import sys,time;from server.translate.runtime import LlamaRuntime;from pathlib import Path;"
        f"r=LlamaRuntime([{PYTHON!r},{FAKE!r},'ok',{str(record)!r}],log_file=Path({str(tmp_path / 'l.log')!r}));r.ensure();time.sleep(60)"
    )
    parent = subprocess.Popen([PYTHON, "-c", code])
    assert until(record.exists) and until(lambda: record.read_text().endswith("\n"))
    pid = json.loads(record.read_text())["pid"]
    time.sleep(0.5)
    assert alive(pid)
    parent.kill()
    parent.wait()
    assert until(lambda: not alive(pid))


def test_chat_gives_up_after_the_given_time(start):
    r = ready(start())
    before = time.monotonic()
    with pytest.raises(TranslatorUnavailable):
        r.chat([{"role": "user", "content": "slow"}], None, 5, seconds=0.2)
    assert time.monotonic() - before < 0.8


def test_idle_time_can_change(start):
    r = ready(start(idle_seconds=0.4))
    r.set_idle(float("inf"))
    time.sleep(0.9)
    assert r.state()["state"] == "ready"
    r.set_idle(0.4)
    assert until(is_state(r, "off"))


def test_asking_again_keeps_it_loaded(start):
    r = ready(start(idle_seconds=0.8))
    for _ in range(4):
        time.sleep(0.4)
        r.ensure()
    assert r.state()["state"] == "ready"
