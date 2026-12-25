"""TransNow có cửa sổ: chạy bằng pythonw, chỉ một bản, bấm X thì chạy ngầm."""
import ctypes
import http.client
import logging
import os
import socket
import sys
import threading

import uvicorn

from .__main__ import ALREADY_RUNNING, hold_port, why_port_is_held
from .app import create_app
from .config import DATA_DIR, EXTENSION_ID, HOST, PORT
from .listen.local import local_listener
from .preload import Preloader
from .translate.local import local_translator
from .voices.manager import VoiceManager
from .voices.vieneu_voice import READY_FILE, VieNeuVoice
from .voices.windows_voice import WindowsVoice

OLD_VERSION = "TransNow bản cũ đang chạy trong cửa sổ đen. Hãy đóng cửa sổ đó dưới thanh tác vụ, rồi bấm lại biểu tượng TransNow."
CRASHED = "TransNow bị lỗi và đã dừng. Hãy mở lại."
ENGINES = {"vieneu": "VieNeu", "windows": "An (Windows)"}
STATES = {
    "off": ("Đang nghỉ", "off"), "loading": ("Đang nạp", "loading"), "ready": ("Đang chạy", "ready"),
    "missing": ("Chưa tải", "error"), "error": ("Lỗi", "error"),
}


def describe(voices: dict, translator: dict, listener: dict, extension: str | None, first_time: bool = False) -> dict:
    """Những gì cửa sổ hiện ra. extension: None là chưa thấy, rỗng là bản cũ không cho biết số."""
    if voices["loading"]:
        kind, title, voice = "loading", "Đang chuẩn bị giọng đọc", ("Đang nạp", "loading")
        detail = "Lần đầu phải tải giọng đọc về máy. Xin đợi, đừng tắt TransNow." if first_time else "Khoảng 10 giây."
    elif not voices["ready"]:
        kind, title, voice, detail = "error", "Chưa đọc được", ("Lỗi", "error"), voices["message"]
    else:
        kind, title, voice = "ready", "Sẵn sàng", (ENGINES[voices["engine"]], "ready")
        problems = [part["message"] for part in (translator, listener) if part["state"] in ("missing", "error")]
        detail = voices["message"] or next(iter(problems), "Mở video, bấm nút TransNow trên video rồi Bật thuyết minh.")
    if extension is None:
        seen = ("Chưa thấy, hãy mở một video", "off")
    else:
        seen = (f"Đã kết nối, bản {extension}" if extension else "Đã kết nối", "ready")
    rows = [("Giọng đọc", *voice), ("Dịch", *STATES[translator["state"]]), ("Nghe", *STATES[listener["state"]]), ("Tiện ích", *seen)]
    return {"kind": kind, "title": title, "detail": detail, "rows": rows}


def message_box(text: str) -> None:
    ctypes.windll.user32.MessageBoxW(None, text, "TransNow", 0x40 | 0x10000)


def raise_running_window(port: int) -> bool:
    ctypes.windll.user32.AllowSetForegroundWindow(-1)  # Windows chỉ cho bản vừa được bấm nhường quyền hiện lên trước
    connection = http.client.HTTPConnection(HOST, port, timeout=5)
    try:
        connection.request("POST", "/show", headers={"Origin": f"chrome-extension://{EXTENSION_ID}"})
        return connection.getresponse().status == 200
    except (OSError, http.client.HTTPException):
        return False
    finally:
        connection.close()


class _PowerThrottling(ctypes.Structure):
    _fields_ = [("Version", ctypes.c_ulong), ("ControlMask", ctypes.c_ulong), ("StateMask", ctypes.c_ulong)]


def keep_full_speed() -> bool:
    """Windows 11 cho chương trình không có cửa sổ chạy chậm để tiết kiệm điện, làm giọng đọc chậm hơn 45%."""
    kernel32 = ctypes.WinDLL("kernel32")
    kernel32.GetCurrentProcess.restype = ctypes.c_void_p
    kernel32.SetProcessInformation.argtypes = [ctypes.c_void_p, ctypes.c_int, ctypes.c_void_p, ctypes.c_ulong]
    never = _PowerThrottling(1, 1, 0)  # tự quyết việc giảm tốc, và chọn không giảm
    return bool(kernel32.SetProcessInformation(kernel32.GetCurrentProcess(), 4, ctypes.byref(never), ctypes.sizeof(never)))


def write_log() -> None:
    """pythonw không có chỗ in ra. Chỉ ghi lỗi của TransNow, mỗi lần mở ghi lại từ đầu."""
    for name in ("stdout", "stderr"):
        if getattr(sys, name) is None:
            setattr(sys, name, open(os.devnull, "w", encoding="utf-8"))
    DATA_DIR.mkdir(exist_ok=True)
    handler = logging.FileHandler(DATA_DIR / "transnow.log", "w", encoding="utf-8")
    handler.setFormatter(logging.Formatter("%(asctime)s %(name)s %(message)s"))
    for name in ("transnow", "uvicorn.error"):
        logger = logging.getLogger(name)
        logger.addHandler(handler)
        logger.setLevel(logging.WARNING)


def run(held: socket.socket) -> None:
    from .window import Window

    first_time = not READY_FILE.exists()
    voices, translator, listener = VoiceManager(VieNeuVoice(), WindowsVoice()), local_translator(), local_listener()
    preloader = Preloader(voices, translator, listener, DATA_DIR / "settings.json")
    app = create_app(voices, translator, listener, on_show=lambda: window.show(), on_opened=preloader.opened)
    window = Window(
        lambda: describe(voices.status(), translator.state(), listener.state(), app.state.extension_seen, first_time),
        preloader,
        on_quit=lambda: os._exit(0),  # Windows tắt llama-server theo
    )
    server = uvicorn.Server(uvicorn.Config(app, log_config=None))

    def serve() -> None:
        try:
            server.run(sockets=[held])
        except BaseException:
            logging.getLogger("transnow").exception("Phần chạy nền bị lỗi")
        window.tray.close()
        message_box(CRASHED)
        os._exit(1)

    voices.start()
    preloader.start()
    threading.Thread(target=serve, daemon=True).start()
    window.run()


def main(port: int = PORT) -> int:
    held = hold_port(port)
    if held is None:
        reason = why_port_is_held(port)
        if reason == ALREADY_RUNNING:
            if raise_running_window(port):
                return 0
            reason = OLD_VERSION
        message_box(reason)
        return 1
    write_log()
    keep_full_speed()
    run(held)
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Exception as error:
        logging.getLogger("transnow").exception("Không mở được cửa sổ")
        message_box(f"Không mở được TransNow: {error}")
        sys.exit(1)
