import socket
import threading

import pytest
import uvicorn
from fastapi.testclient import TestClient

from server import desktop
from server.app import create_app

from .test_speak import free_port, loaded

READY = {"ready": True, "loading": False, "engine": "vieneu", "message": ""}
OFF = {"state": "off", "message": ""}


def rows(view):
    return {name: (text, kind) for name, text, kind in view["rows"]}


def test_ready_view():
    view = desktop.describe(READY, OFF, {"state": "ready", "message": ""}, "0.7.0")
    assert (view["kind"], view["title"]) == ("ready", "Sẵn sàng")
    assert rows(view) == {
        "Giọng đọc": ("VieNeu", "ready"), "Dịch": ("Đang nghỉ", "off"),
        "Nghe": ("Đang chạy", "ready"), "Tiện ích": ("Đã kết nối, bản 0.7.0", "ready"),
    }


def test_loading_view_warns_about_the_first_download():
    status = {"ready": False, "loading": True, "engine": None, "message": "Đang nạp giọng đọc."}
    assert desktop.describe(status, OFF, OFF, None)["kind"] == "loading"
    assert "tải" in desktop.describe(status, OFF, OFF, None, first_time=True)["detail"]


def test_problems_are_explained():
    broken = {"ready": False, "loading": False, "engine": None, "message": "Không nạp được VieNeu. lý do"}
    view = desktop.describe(broken, OFF, OFF, None)
    assert (view["kind"], view["detail"]) == ("error", "Không nạp được VieNeu. lý do")
    view = desktop.describe(READY, {"state": "error", "message": "hết bộ nhớ"}, OFF, "")
    assert view["detail"] == "hết bộ nhớ" and rows(view)["Dịch"] == ("Lỗi", "error")
    assert rows(view)["Tiện ích"] == ("Đã kết nối", "ready")  # tiện ích bản cũ không cho biết phiên bản
    view = desktop.describe({**READY, "engine": "windows", "message": "Đang dùng giọng An"}, OFF, OFF, None)
    assert view["detail"] == "Đang dùng giọng An" and rows(view)["Tiện ích"][1] == "off"


def test_status_remembers_which_extension_asked(headers):
    app = create_app(loaded())
    client = TestClient(app)
    client.post("/status", headers=headers)  # cửa sổ thứ hai cũng hỏi, nhưng không phải tiện ích
    assert app.state.extension_seen is None
    client.post("/status", json={}, headers=headers)
    assert app.state.extension_seen == ""
    client.post("/status", json={"version": "0.7.0"}, headers=headers)
    assert app.state.extension_seen == "0.7.0"


def test_only_our_own_program_can_raise_the_window(headers):
    shown = []
    client = TestClient(create_app(loaded(), on_show=lambda: shown.append(1)))
    assert client.post("/show", headers={**headers, "origin": "https://evil.example"}).status_code == 403
    assert shown == []
    assert client.post("/show", headers=headers).status_code == 200
    assert shown == [1]
    assert TestClient(create_app(loaded())).post("/show", headers=headers).status_code == 404


@pytest.fixture
def running(monkeypatch):
    """Một bản đang chạy; trả về cổng của nó."""
    started = []

    def start(on_show):
        port = free_port()
        monkeypatch.setattr("server.security.ALLOWED_HOST", f"127.0.0.1:{port}")
        server = uvicorn.Server(uvicorn.Config(create_app(loaded(), on_show=on_show), host="127.0.0.1", port=port, log_level="error"))
        thread = threading.Thread(target=server.run)
        thread.start()
        started.append((server, thread))
        while not server.started:
            pass
        return port

    yield start
    for server, thread in started:
        server.should_exit = True
        thread.join()


@pytest.fixture
def boxes(monkeypatch):
    seen = []
    monkeypatch.setattr(desktop, "message_box", seen.append)
    monkeypatch.setattr(desktop, "run", lambda *_: pytest.fail("không được chạy bản thứ hai"))
    return seen


def test_second_start_only_raises_the_first_window(running, boxes):
    shown = []
    assert desktop.main(running(lambda: shown.append(1))) == 0
    assert (shown, boxes) == ([1], [])


def test_old_console_version_still_running_is_explained(running, boxes):
    assert desktop.main(running(None)) == 1
    assert boxes == [desktop.OLD_VERSION]


def test_port_taken_by_another_program_is_explained(boxes, monkeypatch):
    monkeypatch.setattr("server.__main__.WAIT_FOR_FIRST_S", 0.2)
    with socket.socket() as other:
        other.bind(("127.0.0.1", 0))
        other.listen()
        assert desktop.main(other.getsockname()[1]) == 1
    assert "chương trình khác" in boxes[0]


def test_windows_accepts_the_full_speed_request():
    assert desktop.keep_full_speed()
