"""Hướng dẫn cài tiện ích. Trình duyệt không cho chương trình tự cài, nên ta chép sẵn những thứ cần dán."""
import os
import subprocess
import sys
from pathlib import Path

from .config import MANIFEST, ROOT

EXTENSION_DIR = MANIFEST.parent
EXTENSIONS_PAGE = "edge://extensions"  # Edge không mở trang này từ dòng lệnh, phải dán vào thanh địa chỉ
# WScript.Shell không nhận chữ như "ề" trong đường dẫn, nên sửa một file .lnk trống bằng Shell.Application.
SHORTCUT = r"""
$folder = $env:TN_FOLDER
if (-not $folder) { $folder = [Environment]::GetFolderPath('Desktop') }
$file = Join-Path $folder 'TransNow.lnk'
[IO.File]::WriteAllBytes($file, [byte[]]@())
$s = (New-Object -ComObject Shell.Application).NameSpace($folder).ParseName('TransNow.lnk').GetLink
$s.Path = $env:SystemRoot + '\System32\cmd.exe'
$s.Arguments = '/c ""' + $env:TN_ROOT + '\run.bat""'
$s.WorkingDirectory = $env:TN_ROOT
$s.SetIconLocation($env:TN_ROOT + '\assets\transnow.ico', 0)
$s.ShowCommand = 7
$s.Save($file)
"""


def powershell(script: str, **values: str) -> str:
    """Đường dẫn đi qua biến môi trường, nên dấu nháy hay chữ có dấu không làm hỏng lệnh."""
    # Mở từ PowerShell 7 thì biến này trỏ tới module của bản 7, PowerShell 5 nạp vào sẽ hỏng.
    inherited = {name: value for name, value in os.environ.items() if name.upper() != "PSMODULEPATH"}
    done = subprocess.run(
        ["powershell.exe", "-NoProfile", "-Command", "$ErrorActionPreference = 'Stop';" + script],
        env={**inherited, **values}, stdin=subprocess.DEVNULL, capture_output=True, check=True, timeout=30,
    )
    return done.stdout.decode("utf-8", "replace")


def make_shortcut(folder: Path | None = None) -> None:
    powershell(SHORTCUT, TN_ROOT=str(ROOT), TN_FOLDER=str(folder or ""))


def copy(text: str) -> None:
    powershell("Set-Clipboard -Value $env:TN_TEXT", TN_TEXT=text)


def open_edge() -> None:
    os.startfile("msedge.exe")


def attempt(action, *args) -> bool:
    try:
        action(*args)
        return True
    except (OSError, subprocess.SubprocessError):
        return False


def wait() -> None:
    try:
        input("Xong thì bấm Enter ở cửa sổ này. ")
    except EOFError:
        pass
    print()


def main() -> int:
    if attempt(make_shortcut):
        print("Đã tạo biểu tượng TransNow trên màn hình nền.\n")
    else:
        print("Chưa tạo được biểu tượng. Có thể mở chương trình bằng run.bat.\n")

    print("BƯỚC 1/2: Mở trang tiện ích của Edge")
    attempt(copy, EXTENSIONS_PAGE)
    if not attempt(open_edge):
        print("  Hãy tự mở Edge.")
    print("  Trong Edge, bấm Ctrl+L, Ctrl+V rồi Enter.")
    print(f"  Không dán được thì gõ: {EXTENSIONS_PAGE}")
    wait()

    print("BƯỚC 2/2: Thêm TransNow (đã có TransNow trong danh sách thì bỏ qua)")
    attempt(copy, str(EXTENSION_DIR))
    print("  1. Bật Chế độ nhà phát triển (Developer mode).")
    print("  2. Bấm Tải tiện ích đã giải nén (Load unpacked).")
    print("  3. Bấm vào ô Thư mục (Folder) ở dưới cùng, bấm Ctrl+V, rồi Chọn thư mục (Select Folder).")
    print(f"  Không dán được thì chọn thư mục: {EXTENSION_DIR}")
    wait()

    print("Cài xong. Lần sau chỉ cần bấm đúp biểu tượng TransNow. Tab đang mở YouTube hoặc Udemy thì tải lại.\n", flush=True)
    return 0


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    sys.exit(main())
