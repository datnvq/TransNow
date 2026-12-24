import http.client
import json
import socket
import sys
import threading

import uvicorn

from .app import create_app
from .config import EXTENSION_ID, HOST, PORT
from .voices.manager import VoiceManager
from .voices.vieneu_voice import READY_FILE, VieNeuVoice
from .voices.windows_voice import WindowsVoice

ALREADY_RUNNING = "TransNow đang chạy rồi. Đạt có thể đóng cửa sổ này."
PORT_TAKEN = "Cổng {port} đang bị một chương trình khác dùng. Hãy tắt chương trình đó rồi mở lại TransNow."


def port_problem(port: int) -> str | None:
    """Lý do không mở được cổng, hoặc None nếu cổng trống."""
    with socket.socket() as probe:
        probe.settimeout(1)
        if probe.connect_ex((HOST, port)) != 0:
            return None
    try:
        connection = http.client.HTTPConnection(HOST, port, timeout=2)
        connection.request("POST", "/status", headers={"Origin": f"chrome-extension://{EXTENSION_ID}"})
        if "engine" in json.loads(connection.getresponse().read()):
            return ALREADY_RUNNING
    except (OSError, ValueError, http.client.HTTPException):
        pass
    return PORT_TAKEN.format(port=port)


def announce(voices: VoiceManager) -> None:
    voices.wait_loaded()
    status = voices.status()
    if status["message"]:
        print(status["message"], flush=True)
    if status["ready"]:
        print("Sẵn sàng. Mở YouTube và bấm nút TransNow trên video. Đóng cửa sổ này là tắt.", flush=True)


def main(port: int = PORT) -> int:
    problem = port_problem(port)
    if problem:
        print(problem)
        return 1
    if READY_FILE.exists():
        print("Đang nạp giọng đọc, khoảng 10 giây.", flush=True)
    else:
        print("Lần đầu: đang tải giọng đọc về máy. Xin đợi, đừng đóng cửa sổ.", flush=True)
    voices = VoiceManager(VieNeuVoice(), WindowsVoice())
    voices.start()
    threading.Thread(target=announce, args=(voices,), daemon=True).start()
    uvicorn.run(create_app(voices), host=HOST, port=port, log_level="warning")
    return 0


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    sys.exit(main())
