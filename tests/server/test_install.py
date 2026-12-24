import hashlib
import io
import threading
import zipfile
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import pytest

from server import install
from server.install import Download, DownloadError

DATA = bytes(range(256)) * 4000


@pytest.fixture
def web():
    class Handler(BaseHTTPRequestHandler):
        ranges = []
        body = DATA

        def do_GET(self):
            start = self.headers.get("Range")
            Handler.ranges.append(start)
            offset = int(start[6:-1]) if start else 0
            self.send_response(206 if start else 200)
            self.send_header("Content-Length", str(len(Handler.body) - offset))
            self.end_headers()
            self.wfile.write(Handler.body[offset:])

        def log_message(self, *_):
            pass

    Handler.ranges = []
    server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    Handler.url = f"http://127.0.0.1:{server.server_port}/f"
    yield Handler
    server.shutdown()


def item(web, path, data=DATA, **kw):
    return Download(url=web.url, path=path, bytes=len(data), sha256=hashlib.sha256(data).hexdigest(), **kw)


def test_downloads_and_reports(web, tmp_path):
    seen = []
    d = item(web, tmp_path / "m" / "a.gguf")
    assert install.missing_files([d]) == [d]
    install.fetch(d, seen.append)
    assert d.path.read_bytes() == DATA
    assert seen[-1] == len(DATA)
    assert install.missing_files([d]) == []


def test_continues_a_partial_file(web, tmp_path):
    d = item(web, tmp_path / "a.gguf")
    (tmp_path / "a.gguf.part").write_bytes(DATA[:1000])
    install.fetch(d, lambda _: None)
    assert web.ranges == ["bytes=1000-"]
    assert d.path.read_bytes() == DATA


def test_wrong_content_is_deleted(web, tmp_path):
    d = item(web, tmp_path / "a.gguf")
    (tmp_path / "a.gguf.part").write_bytes(b"x" * 1000)
    with pytest.raises(DownloadError):
        install.fetch(d, lambda _: None)
    assert list(tmp_path.iterdir()) == []


def test_unpacks_zip_and_removes_it(web, tmp_path):
    out = io.BytesIO()
    with zipfile.ZipFile(out, "w") as z:
        z.writestr("llama-server.exe", "x")
    web.body = out.getvalue()
    d = item(web, tmp_path / "l.zip", web.body, unpack_to=tmp_path / "llama")
    install.fetch(d, lambda _: None)
    assert (tmp_path / "llama" / "llama-server.exe").exists()
    assert not d.path.exists()
    assert install.missing_files([d]) == []


def test_no_network_still_lets_the_program_start(tmp_path, capsys):
    d = Download(url="http://127.0.0.1:9/f", path=tmp_path / "a", bytes=2_000_000_000, sha256="0")
    assert install.main([d], tmp_path / "lock") == 0
    out = capsys.readouterr().out
    assert "2,0 GB" in out
    assert "phụ đề Việt vẫn dùng được" in out


def test_second_window_leaves_the_running_download_alone(web, tmp_path, monkeypatch, capsys):
    lock = tmp_path / "lock"
    d = item(web, tmp_path / "a.gguf")
    with install.only_one(lock) as first:
        assert first
        assert install.main([d], lock) == install.BUSY
        assert web.ranges == []
    assert "cửa sổ khác" in capsys.readouterr().out
    assert install.main([d], lock) == 0
    assert d.path.exists()


def test_nothing_to_download_ignores_the_lock(web, tmp_path):
    d = item(web, tmp_path / "a.gguf")
    install.fetch(d, lambda _: None)
    with install.only_one(tmp_path / "lock"):
        assert install.main([d], tmp_path / "lock") == 0


def test_pinned_listener_files_match_this_machine():
    from server.config import LISTENER_FILES

    assert len(LISTENER_FILES) == 5
    if install.missing_files(LISTENER_FILES):
        pytest.skip("chưa tải mô hình nghe")
    for d in LISTENER_FILES:
        with open(d.path, "rb") as file:
            assert hashlib.file_digest(file, "sha256").hexdigest() == d.sha256, d.path.name
