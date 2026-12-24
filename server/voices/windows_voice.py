import subprocess
import tempfile
from pathlib import Path

SCRIPT = Path(__file__).with_name("windows_speak.ps1")


def run_script(*args: str) -> int:
    command = ["powershell.exe", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", str(SCRIPT), *args]
    return subprocess.run(command, capture_output=True, timeout=25, creationflags=subprocess.CREATE_NO_WINDOW).returncode


class WindowsVoice:
    name = "windows"
    default_voice = "An"

    def load(self) -> None:
        if run_script() != 0:
            raise RuntimeError(
                "Windows chưa có giọng tiếng Việt. Vào Settings > Time & language > Speech > Add voices, chọn Vietnamese."
            )

    def voices(self) -> list[dict]:
        return [{"id": "An", "label": "An (Windows)"}]

    def speak(self, text: str, voice: str) -> bytes:
        with tempfile.TemporaryDirectory() as folder:
            source, target = Path(folder, "text.txt"), Path(folder, "voice.wav")
            source.write_text(text, encoding="utf-8")
            code = run_script("-TextFile", str(source), "-OutFile", str(target))
            if code != 0 or not target.exists():
                raise RuntimeError(f"Giọng Windows bị lỗi (mã {code}).")
            return target.read_bytes()
