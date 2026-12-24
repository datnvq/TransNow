import logging
import threading

from .base import VoiceEngine

log = logging.getLogger("transnow")

ERRORS_BEFORE_SWITCH = 3


class VoiceUnavailable(Exception):
    pass


class VoiceManager:
    """Đọc bằng giọng chính, chuyển sang giọng dự phòng khi giọng chính hỏng."""

    def __init__(self, primary: VoiceEngine, fallback: VoiceEngine):
        self._primary = primary
        self._fallback = fallback
        self._current: VoiceEngine | None = None
        self._fallback_ready = False
        self._errors = 0
        self._loading = True
        self._message = "Đang nạp giọng đọc."
        self._loaded = threading.Event()
        self._speaking = threading.Lock()

    def start(self) -> None:
        threading.Thread(target=self._load, daemon=True).start()

    def wait_loaded(self, timeout: float | None = None) -> bool:
        return self._loaded.wait(timeout)

    def _load(self) -> None:
        try:
            self._primary.load()
            self._current, self._message = self._primary, ""
        except Exception:
            log.exception("Không nạp được giọng chính")
            self._switch_to_fallback("Không nạp được VieNeu")
        finally:
            self._loading = False
            self._loaded.set()

    def _prepare_fallback(self) -> None:
        if not self._fallback_ready:
            self._fallback.load()
            self._fallback_ready = True

    def _switch_to_fallback(self, reason: str) -> None:
        try:
            self._prepare_fallback()
            self._current = self._fallback
            self._message = f"{reason}. Đang dùng giọng An của Windows."
        except Exception as error:
            log.exception("Không nạp được giọng dự phòng")
            self._current = None
            self._message = f"{reason}. {error}"

    def status(self) -> dict:
        engine = self._current
        return {
            "ready": engine is not None,
            "loading": self._loading,
            "engine": engine.name if engine else None,
            "message": self._message,
            "voices": engine.voices() if engine else [],
        }

    def speak(self, text: str, voice: str | None) -> tuple[bytes, str]:
        with self._speaking:
            engine = self._current
            if engine is None:
                raise VoiceUnavailable(self._message)
            try:
                audio = engine.speak(text, self._known_voice(engine, voice))
                self._errors = 0
                return audio, engine.name
            except Exception as error:
                log.exception("Lỗi khi đọc bằng %s", engine.name)
                if engine is self._fallback:
                    raise VoiceUnavailable(str(error)) from error
            self._errors += 1
            if self._errors >= ERRORS_BEFORE_SWITCH:
                self._switch_to_fallback("VieNeu bị lỗi liên tục")
            return self._speak_with_fallback(text)

    def _speak_with_fallback(self, text: str) -> tuple[bytes, str]:
        try:
            self._prepare_fallback()
            return self._fallback.speak(text, self._fallback.default_voice), self._fallback.name
        except Exception as error:
            raise VoiceUnavailable(str(error)) from error

    @staticmethod
    def _known_voice(engine: VoiceEngine, voice: str | None) -> str:
        return voice if any(v["id"] == voice for v in engine.voices()) else engine.default_voice
