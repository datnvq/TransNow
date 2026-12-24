import io
import os
import wave

from ..config import DATA_DIR

READY_FILE = DATA_DIR / "models-ready"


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
        # Phải đặt trước khi import vieneu. Đã tải đủ mô hình thì không hỏi mạng nữa.
        if READY_FILE.exists():
            os.environ["HF_HUB_OFFLINE"] = "1"
        os.environ.setdefault("HF_HUB_DISABLE_SYMLINKS_WARNING", "1")
        from vieneu.factory import Vieneu

        # 4 luồng: nhanh gần bằng mặc định mà chừa CPU cho video.
        self._tts = Vieneu(mode="v3turbo", backend="onnx", device="cpu", precision="fp32", threads=4)
        self._voices = [{"id": voice_id, "label": label} for label, voice_id in self._tts.list_preset_voices()]
        self.speak("Xin chào.", self.default_voice)
        DATA_DIR.mkdir(exist_ok=True)
        READY_FILE.touch()

    def voices(self) -> list[dict]:
        return self._voices

    def speak(self, text: str, voice: str) -> bytes:
        return to_wav(self._tts.infer(text, voice=voice), self._tts.sample_rate)
