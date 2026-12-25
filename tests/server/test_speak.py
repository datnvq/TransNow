import socket
import threading

import pytest
import uvicorn

from server import __main__ as program
from server.app import create_app
from server.voices.manager import VoiceManager
from tests.server.fakes import FakeEngine


def loaded(**kw):
    m = VoiceManager(FakeEngine("vieneu", **kw), FakeEngine("windows", **kw))
    m.start()
    m.wait_loaded(5)
    return m


def test_speak_returns_wav(make_client, headers):
    r = make_client(loaded()).post("/speak", json={"text": "Xin chào", "voice": "Trúc Ly"}, headers=headers)
    assert r.status_code == 200
    assert r.headers["content-type"] == "audio/wav"
    assert r.headers["x-tn-engine"] == "vieneu"
    assert r.content.startswith(b"RIFF")


@pytest.mark.parametrize("text", ["", "   ", "a" * 601])
def test_bad_text_is_400(make_client, headers, text):
    r = make_client(loaded()).post("/speak", json={"text": text}, headers=headers)
    assert r.status_code == 400


def test_no_engine_is_503(make_client, headers):
    r = make_client(loaded(load_error=True)).post("/speak", json={"text": "a"}, headers=headers)
    assert r.status_code == 503


def free_port():
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def test_second_start_says_already_running(capsys, monkeypatch):
    port = free_port()
    monkeypatch.setattr("server.security.ALLOWED_HOST", f"127.0.0.1:{port}")
    server = uvicorn.Server(uvicorn.Config(create_app(loaded()), host="127.0.0.1", port=port, log_level="error"))
    thread = threading.Thread(target=server.run)
    thread.start()
    try:
        while not server.started:
            pass
        assert program.port_problem(port) == program.ALREADY_RUNNING
        assert program.main(port=port) == 0
        assert "TransNow đang chạy rồi" in capsys.readouterr().out
    finally:
        server.should_exit = True
        thread.join()


def test_port_used_by_another_program(capsys):
    with socket.socket() as other:
        other.bind(("127.0.0.1", 0))
        other.listen()
        port = other.getsockname()[1]
        assert program.main(port=port) == 1
        assert "chương trình khác" in capsys.readouterr().out


def test_two_starts_at_once_say_already_running(capsys, monkeypatch):
    """Cửa sổ thứ nhất đã giữ cổng nhưng chưa kịp trả lời."""
    monkeypatch.setattr(program, "VieNeuVoice", lambda: FakeEngine("vieneu"))
    monkeypatch.setattr(program, "WindowsVoice", lambda: FakeEngine("windows"))
    first = socket.socket()
    first.bind(("127.0.0.1", 0))
    port = first.getsockname()[1]
    monkeypatch.setattr("server.security.ALLOWED_HOST", f"127.0.0.1:{port}")
    server = uvicorn.Server(uvicorn.Config(create_app(loaded()), log_level="error"))
    thread = threading.Timer(0.5, server.run, kwargs={"sockets": [first]})
    thread.start()
    try:
        assert program.main(port=port) == 0
        assert "TransNow đang chạy rồi" in capsys.readouterr().out
    finally:
        server.should_exit = True
        thread.join()


def test_status_tells_the_extension_version_on_disk_at_start(make_client, headers, tmp_path, monkeypatch):
    manifest = tmp_path / "manifest.json"
    monkeypatch.setattr("server.app.MANIFEST", manifest)
    ask = lambda client: client.post("/status", headers=headers).json()["extension"]
    assert ask(make_client(loaded())) is None
    manifest.write_text('{"version": "9.8.7"}', encoding="utf-8")
    client = make_client(loaded())
    manifest.write_text('{"version": ', encoding="utf-8")  # đang sửa dở thì tiện ích chưa được tải lại
    assert ask(client) == "9.8.7"
    assert ask(make_client(loaded())) is None
