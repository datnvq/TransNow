from dataclasses import replace

from server import config
from server.config import DATA_DIR, LISTENER_FILES, TRANSLATOR_FILES, VOICE_FILES
from server.listen import local as hearing
from server.translate import local


def test_downloads_are_pinned_and_stay_in_data():
    for d in TRANSLATOR_FILES:
        assert d.url.startswith("https://") and "/main/" not in d.url and "/latest/" not in d.url
        assert len(d.sha256) == 64 and d.bytes > 0
        assert DATA_DIR in d.path.parents


def test_missing_until_every_file_is_there(tmp_path, monkeypatch):
    files = [replace(d, path=tmp_path / d.path.name, unpack_to=d.unpack_to and tmp_path / "llama") for d in TRANSLATOR_FILES]
    monkeypatch.setattr(local, "TRANSLATOR_FILES", files)
    monkeypatch.setattr(local, "DATA_DIR", tmp_path)
    translator = local.local_translator()
    assert translator.state()["state"] == "missing"
    for d in files:
        if d.unpack_to:
            d.unpack_to.mkdir(exist_ok=True)
            d.marker.touch()
        else:
            with open(d.path, "wb") as f:
                f.truncate(d.bytes)
    assert translator.state()["state"] == "off"


def test_without_nvidia_only_the_voice_is_downloaded(tmp_path, monkeypatch):
    monkeypatch.setattr(config, "NVIDIA_DRIVER", tmp_path / "nvcuda.dll")
    assert config.wanted_files() == VOICE_FILES
    (tmp_path / "nvcuda.dll").touch()
    assert config.wanted_files() == VOICE_FILES + TRANSLATOR_FILES + LISTENER_FILES


def test_without_nvidia_the_message_says_so(tmp_path, monkeypatch):
    monkeypatch.setattr(config, "NVIDIA_DRIVER", tmp_path / "nvcuda.dll")
    missing = [replace(d, path=tmp_path / "thieu", unpack_to=None) for d in TRANSLATOR_FILES[:1]]
    monkeypatch.setattr(local, "TRANSLATOR_FILES", missing)
    monkeypatch.setattr(hearing, "LISTENER_FILES", missing)
    for part in (local.local_translator(), hearing.local_listener()):
        assert part.state() == {"state": "missing", "message": config.NO_NVIDIA}
