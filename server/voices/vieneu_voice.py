import io
import wave

from .vieneu import RATE

THREADS = 4  # nhanh gần bằng dùng hết mà chừa CPU cho video


def to_wav(samples, rate: int) -> bytes:
    import numpy as np

    pcm = (np.clip(np.asarray(samples, dtype=np.float32).ravel(), -1, 1) * 32767).astype("<i2")
    out = io.BytesIO()
    with wave.open(out, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(rate)
        w.writeframes(pcm.tobytes())
    return out.getvalue()


class VieNeuVoice:
    name = "vieneu"
    default_voice = "Trúc Ly"

    def load(self) -> None:
        from .vieneu.engine import VieNeu

        self._tts = VieNeu(THREADS)
        self.speak("Xin chào.", self.default_voice)

    def voices(self) -> list[dict]:
        return self._tts.voices()

    def speak(self, text: str, voice: str) -> bytes:
        return to_wav(self._tts.speak(text, voice), RATE)
