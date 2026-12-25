"""Nghe tiếng Anh trên máy: tiếng vào, từ kèm mốc giờ ra. Không giữ lại tiếng."""
import logging
import math
import threading
import time
from collections.abc import Callable

import numpy as np

log = logging.getLogger("transnow")

RATE = 16000
MAX_BYTES = 30 * RATE * 2
SURE_ENOUGH = -0.3  # đoạn từ 8 giây: tiếng Anh từ -0,11 trở lên, tiếng Việt từ -0,44 trở xuống
FEW_TOKENS = 8  # ít hơn thì chưa đủ để nói là tiếng khác
MISSING = "Chưa có mô hình nghe. Hãy bấm lại biểu tượng TransNow khi có mạng để tải."
FAILED = "Phần nghe bị lỗi. Hãy tắt hẳn TransNow rồi mở lại."


class ListenerUnavailable(Exception):
    pass


class Listener:
    def __init__(
        self,
        load: Callable,
        files_present: Callable[[], bool],
        idle_seconds: float = 300,
        retry_seconds: float = 30,
        missing_message: str = MISSING,
    ):
        self._load = load
        self._files_present = files_present
        self._idle_seconds = idle_seconds
        self._retry_seconds = retry_seconds
        self._missing_message = missing_message
        self._lock = threading.Lock()  # mỗi lúc chỉ nạp hoặc nghe một việc
        self._model = None
        self._timer: threading.Timer | None = None
        self._last_used = 0.0
        self._broken = False
        self._retry_at = 0.0

    def state(self) -> dict:
        if self._model:
            return {"state": "ready", "message": ""}
        if self._broken:
            return {"state": "error", "message": FAILED}
        if not self._files_present():
            return {"state": "missing", "message": self._missing_message}
        return {"state": "off", "message": ""}

    def hear(self, pcm: bytes) -> dict:
        """"english": True, False, hoặc None khi không có lời hay chưa đủ để biết."""
        samples = np.frombuffer(pcm, "<i2").astype(np.float32) / 32768
        with self._lock:
            self._require_model()
            try:
                result = self._model.recognize(samples, sample_rate=RATE)
            except Exception as error:
                self._fail()
                raise ListenerUnavailable(FAILED) from error
            self._last_used = time.monotonic()
        tokens = result.tokens or []
        if not len(tokens):
            return {"words": [], "english": None}
        if result.logprobs is not None and np.mean(result.logprobs) < SURE_ENOUGH:
            return {"words": [], "english": None if len(tokens) < FEW_TOKENS else False}
        return {"words": _words(tokens, result.timestamps), "english": True}

    def prepare(self) -> None:
        with self._lock:
            self._require_model()

    def set_idle(self, seconds: float) -> None:
        with self._lock:
            self._idle_seconds = seconds
            if self._model:
                self._unload_later(seconds)

    def free(self) -> None:
        with self._lock:
            self._model = None

    def _require_model(self) -> None:
        if self._model:
            self._last_used = time.monotonic()
            return
        if self._broken and time.monotonic() < self._retry_at:
            raise ListenerUnavailable(FAILED)
        if not self._files_present():
            raise ListenerUnavailable(self._missing_message)
        try:
            self._model = self._load()
        except Exception as error:
            self._fail()
            raise ListenerUnavailable(FAILED) from error
        self._broken = False
        self._last_used = time.monotonic()
        self._unload_later(self._idle_seconds)

    def _fail(self) -> None:
        log.exception("Phần nghe bị lỗi")
        self._model = None
        self._broken = True
        self._retry_at = time.monotonic() + self._retry_seconds

    def _unload_later(self, seconds: float) -> None:
        if self._timer:
            self._timer.cancel()
            self._timer = None
        if seconds == math.inf:
            return
        self._timer = threading.Timer(seconds, self._unload_if_idle)
        self._timer.daemon = True
        self._timer.start()

    def _unload_if_idle(self) -> None:
        with self._lock:
            if not self._model:
                return
            left = self._last_used + self._idle_seconds - time.monotonic()
            if left > 0:
                self._unload_later(left)
            else:
                self._model = None


def _words(tokens, times) -> list[dict]:
    words = []
    for token, second in zip(tokens, times):
        if token.startswith(" ") or not words:
            words.append({"text": token.strip(), "ms": round(float(second) * 1000)})
        else:
            words[-1]["text"] += token
    return [w for w in words if w["text"]]
