"""Chạy llama-server như tiến trình con: chỉ nạp khi cần, tự tắt khi rảnh hoặc khi cửa sổ bị đóng."""
import ctypes
import http.client
import json
import logging
import os
import secrets
import socket
import subprocess
import threading
import time
from collections.abc import Callable
from ctypes import wintypes
from pathlib import Path

log = logging.getLogger("transnow")

HOST = "127.0.0.1"
CHAT_SECONDS = 55
LOAD_FAILED = (
    "Không nạp được mô hình dịch. Có thể card đồ họa đang hết bộ nhớ: "
    "đóng game hoặc phần mềm nặng rồi thử lại."
)
MISSING = "Chưa có mô hình dịch. Hãy bấm lại biểu tượng TransNow khi có mạng để tải."
LOADING = "Đang nạp mô hình dịch"


class TranslatorUnavailable(Exception):
    pass


class LlamaRuntime:
    def __init__(
        self,
        command: list[str],
        log_file: Path,
        idle_seconds: float = 300,
        load_seconds: float = 120,
        retry_seconds: float = 30,
        missing: Callable[[], bool] = lambda: False,
        missing_message: str = MISSING,
    ):
        self._command = command
        self._log_file = log_file
        self._idle_seconds = idle_seconds
        self._load_seconds = load_seconds
        self._retry_seconds = retry_seconds
        self._missing = missing
        self._missing_message = missing_message
        self._lock = threading.Lock()
        self._state = "off"
        self._message = ""
        self._process: subprocess.Popen | None = None
        self._job = None
        self._port = 0
        self._key = ""
        self._active = 0
        self._last_used = 0.0
        self._retry_at = 0.0

    def state(self) -> dict:
        with self._lock:
            if self._state in ("off", "missing"):
                self._note_missing()
            return {"state": self._state, "message": self._message}

    def _note_missing(self) -> None:
        self._state, self._message = ("missing", self._missing_message) if self._missing() else ("off", "")

    def set_idle(self, seconds: float) -> None:
        self._idle_seconds = seconds

    def ensure(self) -> None:
        with self._lock:
            if self._state in ("off", "missing"):
                self._note_missing()
            if self._state in ("loading", "ready", "missing"):
                self._last_used = time.monotonic()  # sắp dùng tới, đừng nhả lúc này
                return
            if self._state == "error" and time.monotonic() < self._retry_at:
                return
            self._state, self._message = "loading", LOADING
            try:
                process = self._launch()
            except OSError:
                log.exception("Không chạy được llama-server")
                self._fail()
                return
        threading.Thread(target=self._watch, args=(process,), daemon=True).start()

    def _launch(self) -> subprocess.Popen:
        with socket.socket() as probe:
            probe.bind((HOST, 0))
            self._port = probe.getsockname()[1]
        self._key = secrets.token_hex(24)
        self._log_file.parent.mkdir(parents=True, exist_ok=True)
        with open(self._log_file, "wb") as output:
            self._process = subprocess.Popen(
                [*self._command, "--host", HOST, "--port", str(self._port), "--offline"],
                stdin=subprocess.DEVNULL,
                stdout=output,
                stderr=subprocess.STDOUT,
                env={**os.environ, "LLAMA_API_KEY": self._key},
                creationflags=subprocess.CREATE_NO_WINDOW,
            )
        self._job = _kill_with_us(self._process)
        return self._process

    def _watch(self, process: subprocess.Popen) -> None:
        """Theo dõi một tiến trình từ lúc nạp tới lúc tắt."""
        deadline = time.monotonic() + self._load_seconds
        while True:
            healthy = self._healthy() if self._state == "loading" else True
            with self._lock:
                if self._process is not process:
                    return
                now = time.monotonic()
                if process.poll() is not None or (self._state == "loading" and not healthy and now > deadline):
                    self._fail()
                    return
                if self._state == "loading" and healthy:
                    self._state, self._message, self._last_used = "ready", "", now
                elif self._state == "ready" and not self._active and now - self._last_used > self._idle_seconds:
                    self._kill()
                    self._state = "off"
                    return
            time.sleep(0.1)

    def _healthy(self) -> bool:
        connection = http.client.HTTPConnection(HOST, self._port, timeout=2)
        try:
            connection.request("GET", "/health")
            return connection.getresponse().status == 200
        except (OSError, http.client.HTTPException):
            return False
        finally:
            connection.close()

    def _fail(self) -> None:
        self._kill()
        self._state, self._message = "error", LOAD_FAILED
        self._retry_at = time.monotonic() + self._retry_seconds

    def _kill(self) -> None:
        process, self._process = self._process, None
        if process:
            process.kill()
            process.wait()
        if self._job:
            ctypes.windll.kernel32.CloseHandle(self._job)
            self._job = None

    def stop(self) -> None:
        with self._lock:
            self._kill()
            self._state, self._message = "off", ""

    def chat(self, messages: list[dict], schema: dict | None, max_tokens: int, seconds: float = CHAT_SECONDS, **options) -> str:
        with self._lock:
            if self._state != "ready":
                raise TranslatorUnavailable(self._message or LOADING)
            self._active += 1
            port, key = self._port, self._key
        body = {**options, "messages": messages, "max_tokens": max_tokens}
        if schema:
            body["response_format"] = {"type": "json_schema", "json_schema": {"name": "reply", "schema": schema}}
        connection = http.client.HTTPConnection(HOST, port, timeout=seconds)
        try:
            headers = {"Content-Type": "application/json", "Authorization": f"Bearer {key}"}
            connection.request("POST", "/v1/chat/completions", json.dumps(body), headers)
            response = connection.getresponse()
            reply = json.loads(response.read())
            if response.status != 200:
                raise TranslatorUnavailable(f"llama-server trả về {response.status}")
            return (reply["choices"][0]["message"]["content"] or "").strip()
        except (OSError, ValueError, http.client.HTTPException) as error:
            raise TranslatorUnavailable(str(error)) from error
        finally:
            connection.close()
            with self._lock:
                self._active -= 1
                self._last_used = time.monotonic()


class _BasicLimits(ctypes.Structure):
    _fields_ = [
        ("PerProcessUserTimeLimit", ctypes.c_int64),
        ("PerJobUserTimeLimit", ctypes.c_int64),
        ("LimitFlags", wintypes.DWORD),
        ("MinimumWorkingSetSize", ctypes.c_size_t),
        ("MaximumWorkingSetSize", ctypes.c_size_t),
        ("ActiveProcessLimit", wintypes.DWORD),
        ("Affinity", ctypes.c_size_t),
        ("PriorityClass", wintypes.DWORD),
        ("SchedulingClass", wintypes.DWORD),
    ]


class _ExtendedLimits(ctypes.Structure):
    _fields_ = [
        ("BasicLimitInformation", _BasicLimits),
        ("IoInfo", ctypes.c_uint64 * 6),
        ("ProcessMemoryLimit", ctypes.c_size_t),
        ("JobMemoryLimit", ctypes.c_size_t),
        ("PeakProcessMemoryUsed", ctypes.c_size_t),
        ("PeakJobMemoryUsed", ctypes.c_size_t),
    ]


KILL_ON_JOB_CLOSE = 0x2000
EXTENDED_LIMIT_INFORMATION = 9


def _kill_with_us(process: subprocess.Popen):
    """Đóng cửa sổ bằng nút X không chạy mã dọn dẹp nào, nên nhờ Windows tắt tiến trình con."""
    kernel = ctypes.windll.kernel32
    kernel.CreateJobObjectW.restype = wintypes.HANDLE
    kernel.SetInformationJobObject.argtypes = [wintypes.HANDLE, ctypes.c_int, ctypes.c_void_p, wintypes.DWORD]
    kernel.AssignProcessToJobObject.argtypes = [wintypes.HANDLE, wintypes.HANDLE]
    kernel.CloseHandle.argtypes = [wintypes.HANDLE]
    job = kernel.CreateJobObjectW(None, None)
    limits = _ExtendedLimits()
    limits.BasicLimitInformation.LimitFlags = KILL_ON_JOB_CLOSE
    ok = kernel.SetInformationJobObject(job, EXTENDED_LIMIT_INFORMATION, ctypes.byref(limits), ctypes.sizeof(limits))
    if not ok or not kernel.AssignProcessToJobObject(job, int(process._handle)):
        log.warning("Không gắn được llama-server vào cửa sổ này: %s", ctypes.WinError())
    return job
