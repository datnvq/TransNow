from typing import Protocol


class VoiceEngine(Protocol):
    name: str
    default_voice: str

    def load(self) -> None:
        """Nạp giọng. Ném lỗi có lời giải thích nếu không dùng được."""

    def voices(self) -> list[dict]:
        """[{"id", "label"}, ...]"""

    def speak(self, text: str, voice: str) -> bytes:
        """Trả về file WAV PCM 16 bit."""
