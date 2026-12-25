import os
import subprocess
import time

import pytest

from server import guide


@pytest.fixture
def steps(monkeypatch):
    """Ghi lại từng việc, theo đúng thứ tự người dùng gặp."""
    seen = []
    monkeypatch.setattr(guide, "make_shortcut", lambda: seen.append("biểu tượng"))
    monkeypatch.setattr(guide, "open_edge", lambda: seen.append("mở Edge"))
    monkeypatch.setattr(guide, "copy", lambda text: seen.append(("chép", text)))
    monkeypatch.setattr("builtins.input", lambda *_: seen.append("đợi Enter"))
    return seen


def test_address_then_folder_are_ready_to_paste(steps, capsys):
    assert guide.main() == 0
    folder = str(guide.EXTENSION_DIR)
    assert steps == ["biểu tượng", ("chép", "edge://extensions"), "mở Edge", "đợi Enter", ("chép", folder), "đợi Enter"]
    assert (guide.EXTENSION_DIR / "manifest.json").exists()
    out = capsys.readouterr().out
    assert "edge://extensions" in out and folder in out  # chép hỏng thì vẫn gõ tay được


def test_a_failing_helper_never_stops_the_guide(steps, monkeypatch, capsys):
    def broken(*_):
        raise subprocess.CalledProcessError(1, "powershell")

    def no_edge():
        raise FileNotFoundError

    for name in ("make_shortcut", "copy"):
        monkeypatch.setattr(guide, name, broken)
    monkeypatch.setattr(guide, "open_edge", no_edge)
    assert guide.main() == 0
    out = capsys.readouterr().out
    assert "Chưa tạo được biểu tượng" in out and "tự mở Edge" in out


def test_closed_input_does_not_crash(steps, monkeypatch):
    def closed(*_):
        raise EOFError

    monkeypatch.setattr("builtins.input", closed)
    assert guide.main() == 0


def test_shortcut_starts_run_bat_minimized(tmp_path, monkeypatch):
    odd = tmp_path / "Màn hình nền & 'việc'"
    root = tmp_path / "Dự án của tôi"
    for folder in (odd, root):
        folder.mkdir()
    (root / "run.bat").write_text("@echo CHAY %CD%> ket-qua.txt", encoding="ascii")
    monkeypatch.setattr(guide, "ROOT", root)
    for _ in range(2):  # cài lại thì ghi đè
        guide.make_shortcut(odd)
    read = (
        "[Console]::OutputEncoding = [Text.Encoding]::UTF8;"
        "$s = (New-Object -ComObject Shell.Application).NameSpace($env:TN_DIR).ParseName('TransNow.lnk').GetLink;"
        "$s.Path; $s.Arguments; $s.WorkingDirectory; $s.ShowCommand"
    )
    target, arguments, folder, style = guide.powershell(read, TN_DIR=str(odd)).splitlines()
    assert target.lower().endswith("cmd.exe") and arguments == f'/c ""{root}\\run.bat""'
    assert (folder, style) == (str(root), "7")
    assert "transnow.ico".encode("utf-16-le") in (odd / "TransNow.lnk").read_bytes()
    os.startfile(odd / "TransNow.lnk")
    deadline = time.monotonic() + 10
    while not (root / "ket-qua.txt").exists() and time.monotonic() < deadline:
        time.sleep(0.1)
    assert (root / "ket-qua.txt").exists()


def test_ignores_modules_inherited_from_powershell_7(tmp_path, monkeypatch):
    monkeypatch.setenv("PSModulePath", str(tmp_path))
    assert str(tmp_path) not in guide.powershell("$env:PSModulePath")
