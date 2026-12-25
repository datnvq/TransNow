"""Tải phần mềm và các mô hình vào data/. Chạy từ run.bat, trước khi bật chương trình."""
import hashlib
import http.client
import msvcrt
import sys
import urllib.request
import zipfile
from collections.abc import Callable, Iterator
from contextlib import contextmanager
from dataclasses import dataclass
from pathlib import Path

CHUNK = 1 << 20
BUSY = 2  # run.bat dừng lại khi gặp mã này


class DownloadError(Exception):
    pass


@dataclass(frozen=True)
class Download:
    url: str
    path: Path
    bytes: int
    sha256: str
    unpack_to: Path | None = None

    @property
    def marker(self) -> Path:
        """Zip đã giải nén thì bị xóa, nên cần một dấu để biết đã xong."""
        return self.unpack_to / f".{self.path.name}.done"

    def is_present(self) -> bool:
        if self.unpack_to:
            return self.marker.exists()
        return self.path.exists() and self.path.stat().st_size == self.bytes


def missing_files(downloads: list[Download]) -> list[Download]:
    return [d for d in downloads if not d.is_present()]


def fetch(download: Download, report: Callable[[int], None]) -> None:
    part = download.path.with_name(download.path.name + ".part")
    part.parent.mkdir(parents=True, exist_ok=True)
    have = part.stat().st_size if part.exists() else 0
    if have < download.bytes:
        request = urllib.request.Request(download.url, headers={"User-Agent": "python"})
        if have:
            request.add_header("Range", f"bytes={have}-")
        with urllib.request.urlopen(request, timeout=30) as response:
            resumed = response.status == 206
            have = have if resumed else 0
            with open(part, "ab" if resumed else "wb") as out:
                while chunk := response.read(CHUNK):
                    out.write(chunk)
                    have += len(chunk)
                    report(have)
        if have < download.bytes:
            raise DownloadError("đứt mạng giữa chừng")
    with open(part, "rb") as file:
        digest = hashlib.file_digest(file, "sha256").hexdigest()
    if digest != download.sha256:
        part.unlink()
        raise DownloadError(f"{download.path.name} tải về bị sai")
    part.replace(download.path)
    if download.unpack_to:
        with zipfile.ZipFile(download.path) as archive:
            archive.extractall(download.unpack_to)
        download.marker.touch()
        download.path.unlink()


def gigabytes(count: int) -> str:
    return f"{count / 1e9:.1f} GB".replace(".", ",")


@contextmanager
def only_one(lock_file: Path) -> Iterator[bool]:
    """Hai cửa sổ cùng tải sẽ ghi đè lên nhau. Windows tự nhả khóa khi cửa sổ bị đóng."""
    lock_file.parent.mkdir(parents=True, exist_ok=True)
    with open(lock_file, "a+b") as file:
        file.seek(0)
        try:
            msvcrt.locking(file.fileno(), msvcrt.LK_NBLCK, 1)
        except OSError:
            yield False
            return
        try:
            yield True
        finally:
            file.seek(0)
            msvcrt.locking(file.fileno(), msvcrt.LK_UNLCK, 1)


def main(downloads: list[Download], lock_file: Path) -> int:
    if not missing_files(downloads):
        return 0
    with only_one(lock_file) as first:
        if not first:
            print("Giọng đọc và các mô hình đang được tải ở cửa sổ khác. Bạn có thể đóng cửa sổ này.", flush=True)
            return BUSY
        return _download(missing_files(downloads))


def _download(missing: list[Download]) -> int:
    if not missing:
        return 0
    print(f"Tải giọng đọc và các mô hình, khoảng {gigabytes(sum(d.bytes for d in missing))}. Chỉ tải một lần.", flush=True)
    try:
        for d in missing:
            fetch(d, lambda have, d=d: print(f"\r  {d.path.name}: {100 * have // d.bytes}%", end="", flush=True))
            print(flush=True)
    except (OSError, http.client.HTTPException, DownloadError, zipfile.BadZipFile) as error:
        print(f"\nChưa tải xong: {error}.")
        print("Video có phụ đề Việt vẫn dùng được. Mở lại TransNow khi có mạng để tải tiếp.", flush=True)
    return 0


if __name__ == "__main__":
    from .config import DATA_DIR, NO_NVIDIA, NVIDIA_DRIVER, wanted_files

    sys.stdout.reconfigure(encoding="utf-8")
    if not NVIDIA_DRIVER.exists():
        print(NO_NVIDIA, flush=True)
    sys.exit(main(wanted_files(), DATA_DIR / "install.lock"))
