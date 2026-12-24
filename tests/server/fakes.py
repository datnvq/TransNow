import io
import threading
import time
import wave


def wav_bytes(ms=100):
    out = io.BytesIO()
    with wave.open(out, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(8000)
        w.writeframes(b"\0\0" * (8 * ms))
    return out.getvalue()


class FakeEngine:
    def __init__(self, name, load_error=False, speak_errors=0, gate=None, default="Trúc Ly"):
        self.name = name
        self.default_voice = default
        self.load_error = load_error
        self.speak_errors = speak_errors
        self.gate = gate
        self.spoken = []
        self.active = 0
        self.max_concurrent = 0
        self._count = threading.Lock()

    def load(self):
        if self.gate:
            self.gate.wait(5)
        if self.load_error:
            raise RuntimeError("không nạp được")

    def voices(self):
        return [{"id": self.default_voice, "label": self.default_voice}, {"id": "Hải Đăng", "label": "Hải Đăng"}]

    def speak(self, text, voice):
        with self._count:
            self.active += 1
            self.max_concurrent = max(self.max_concurrent, self.active)
        try:
            time.sleep(0.01)
            if self.speak_errors:
                self.speak_errors -= 1
                raise RuntimeError("lỗi giọng")
            self.spoken.append((text, voice))
            return wav_bytes()
        finally:
            with self._count:
                self.active -= 1
