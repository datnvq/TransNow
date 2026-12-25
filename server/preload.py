"""Nạp sẵn phần dịch và nghe theo kiểu đã chọn, để bật thuyết minh là có tiếng sớm."""
import json
import logging
import math
import queue
import threading
import time
from collections.abc import Callable
from pathlib import Path

from .listen.service import ListenerUnavailable

log = logging.getLogger("transnow")

IDLE_SECONDS = 15 * 60
DEFAULT = "auto"
RELOAD_ON = {"always": (), "auto": ("video", "panel"), "saver": ("panel",)}  # luôn sẵn sàng thì chỉ nạp khi mở app


class Preloader:
    """Mọi việc nạp và nhả xếp hàng trong một luồng: máy khá sát giới hạn bộ nhớ, và cửa sổ không được đứng chờ."""

    def __init__(self, voices, translator, listener, settings: Path):
        self._voices, self._translator, self._listener, self._settings = voices, translator, listener, settings
        self._jobs: queue.Queue[Callable] = queue.Queue()
        self._turn = 0  # tăng khi giải phóng bộ nhớ: việc nạp xếp hàng từ trước bị bỏ
        self.mode = self._saved_mode()
        threading.Thread(target=self._work, daemon=True).start()

    def start(self) -> None:
        self._jobs.put(self._apply_idle)
        self._jobs.put(self._voices.wait_loaded)
        self._load(listen=True)

    def set_mode(self, mode: str) -> None:
        self.mode = mode
        self._jobs.put(self._apply_idle)
        try:
            self._settings.write_text(json.dumps({"preload": mode}), encoding="utf-8")
        except OSError:
            log.exception("Không lưu được kiểu nạp")
        if mode == "always":
            self._load(listen=True)

    def opened(self, event: str, need: str) -> None:
        if event in RELOAD_ON[self.mode] and need != "none":
            self._load(listen=need == "listen")

    def free(self) -> None:
        self._turn += 1
        self._jobs.put(self._translator.free)
        self._jobs.put(self._listener.free)

    def wait(self, seconds: float) -> bool:
        """Đợi mọi việc đã xếp hàng tới lúc này."""
        done = threading.Event()
        self._jobs.put(done.set)
        return done.wait(seconds)

    def _saved_mode(self) -> str:
        try:
            mode = json.loads(self._settings.read_text(encoding="utf-8"))["preload"]
            return mode if mode in list(RELOAD_ON) else DEFAULT
        except (OSError, ValueError, KeyError, TypeError):
            return DEFAULT

    def _apply_idle(self) -> None:
        seconds = math.inf if self.mode == "always" else IDLE_SECONDS
        self._translator.set_idle(seconds)
        self._listener.set_idle(seconds)

    def _load(self, listen: bool) -> None:
        turn = self._turn

        def translator() -> None:
            if turn == self._turn:
                self._translator.warm()
                while self._translator.state()["state"] == "loading" and turn == self._turn:
                    time.sleep(0.1)

        def listener() -> None:
            if turn == self._turn:
                self._listener.prepare()

        self._jobs.put(translator)
        if listen:
            self._jobs.put(listener)

    def _work(self) -> None:
        while True:
            job = self._jobs.get()
            try:
                job()
            except ListenerUnavailable:
                pass  # lý do nằm trong trạng thái, cửa sổ tự hiện
            except Exception:
                log.exception("Nạp sẵn bị lỗi")
