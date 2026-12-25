"""Chạy install.ps1 thật, chỉ thay nơi tải mã nguồn và cổng, để không đụng tới TransNow đang mở."""
import io
import os
import socket
import subprocess
import threading
import zipfile
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import pytest

from server.config import PORT, ROOT

RUN_BAT = "@echo CHAY %1> \"%~dp0ket-qua.txt\"\r\n@python -c \"import sys; print(sys.version_info[:2])\">> \"%~dp0ket-qua.txt\"\r\n"
MANIFEST = '{ "name": "TransNow", "version": "9.9.9" }'


def free_port():
    with socket.socket() as probe:
        probe.bind(("127.0.0.1", 0))
        return probe.getsockname()[1]


@pytest.fixture
def install(tmp_path):
    files = {"run.bat": RUN_BAT, "extension/manifest.json": MANIFEST, "server/moi.py": "moi"}

    class Handler(BaseHTTPRequestHandler):
        def do_GET(self):
            out = io.BytesIO()
            with zipfile.ZipFile(out, "w") as z:
                for name, text in files.items():
                    z.writestr(f"TransNow-main/{name}", text)
            self.send_response(200)
            self.send_header("Content-Length", str(len(out.getvalue())))
            self.end_headers()
            self.wfile.write(out.getvalue())

        def log_message(self, *_):
            pass

    server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    folder = tmp_path / "Của tôi & bạn" / "TransNow"

    def run(port=None):
        script = (ROOT / "install.ps1").read_text(encoding="utf-8")
        assert str(PORT) in script
        env = {
            **os.environ,
            "TRANSNOW_DIR": str(folder),
            "TRANSNOW_ZIP": f"http://127.0.0.1:{server.server_port}/main.zip",
            "TN_SCRIPT": script.replace(str(PORT), str(port or free_port())),
        }
        done = subprocess.run(
            ["powershell.exe", "-NoProfile", "-Command", "[Console]::OutputEncoding = [Text.Encoding]::UTF8; $env:TN_SCRIPT | iex"],
            env=env, stdin=subprocess.DEVNULL, capture_output=True, timeout=60,
        )
        return (done.stdout + done.stderr).decode("utf-8", "replace")

    run.folder, run.files = folder, files
    yield run
    server.shutdown()


def test_fresh_install_runs_the_guided_setup(install):
    out = install()
    result = (install.folder / "ket-qua.txt").read_text().splitlines()
    assert result[0].strip() == "CHAY cai-dat", out
    assert result[1] in ("(3, 12)", "(3, 13)", "(3, 14)")
    assert (install.folder / "server" / "moi.py").exists()


def test_update_keeps_data_and_drops_old_code(install):
    for name, text in {"extension/manifest.json": MANIFEST, "server/cu.py": "cu", "data/translations.db": "giu", ".venv/x": "giu"}.items():
        path = install.folder / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text)
    out = install()
    assert (install.folder / "ket-qua.txt").exists(), out
    assert (install.folder / "data" / "translations.db").read_text() == "giu"
    assert (install.folder / ".venv" / "x").exists()
    assert not (install.folder / "server" / "cu.py").exists()


def test_never_touches_a_folder_that_is_not_transnow(install):
    install.folder.mkdir(parents=True)
    (install.folder / "luan-van.docx").write_text("quan trong")
    assert "không phải TransNow" in install()
    assert [p.name for p in install.folder.iterdir()] == ["luan-van.docx"]


def test_leaves_a_git_clone_to_git(install):
    (install.folder / "extension").mkdir(parents=True)
    (install.folder / "extension" / "manifest.json").write_text(MANIFEST)
    (install.folder / ".git").mkdir()
    assert "git pull" in install()
    assert not (install.folder / "run.bat").exists()


def test_asks_to_close_a_running_transnow_first(install):
    with socket.socket() as busy:
        busy.bind(("127.0.0.1", 0))
        busy.listen()
        assert "Tắt hẳn" in install(busy.getsockname()[1])
    assert not install.folder.exists()


def test_a_failed_setup_is_not_reported_as_done(install):
    install.files["run.bat"] = "@exit /b 1\r\n"
    out = install()
    assert "Chưa cài xong" in out
