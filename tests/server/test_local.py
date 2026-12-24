from dataclasses import replace

from server.config import DATA_DIR, TRANSLATOR_FILES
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
