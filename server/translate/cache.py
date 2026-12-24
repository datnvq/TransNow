import logging
import sqlite3
import threading
from pathlib import Path

COLUMNS = "site, video, track, style, engine, model, prompt_version, source"

log = logging.getLogger("transnow")


def _connect(target) -> sqlite3.Connection:
    db = sqlite3.connect(target, check_same_thread=False, timeout=1)
    try:
        db.execute(f"CREATE TABLE IF NOT EXISTS translations ({COLUMNS}, text, PRIMARY KEY ({COLUMNS})) WITHOUT ROWID")
    except sqlite3.Error:
        db.close()
        raise
    return db


class TranslationCache:
    """Bản dịch đã có, để xem lại video không phải dịch lại."""

    def __init__(self, file: Path):
        self._lock = threading.Lock()
        self._db = self._open(file)

    def _open(self, file: Path) -> sqlite3.Connection:
        """File hỏng thì cất sang bên rồi tạo mới; không tạo được thì chỉ nhớ tới khi tắt."""
        try:
            file.parent.mkdir(parents=True, exist_ok=True)
            return _connect(file)
        except sqlite3.OperationalError:
            log.exception("Không mở được %s", file)
        except sqlite3.DatabaseError:
            log.exception("File %s bị hỏng", file)
            try:
                file.replace(file.with_name(file.name + ".hong"))
                return _connect(file)
            except (OSError, sqlite3.Error):
                log.exception("Không tạo lại được %s", file)
        except OSError:
            log.exception("Không mở được %s", file)
        return _connect(":memory:")

    def get(self, scope: tuple, sources: list[str]) -> dict[str, str]:
        marks = ",".join("?" * len(sources))
        where = " AND ".join(f"{c} = ?" for c in COLUMNS.split(", ")[:-1])
        try:
            with self._lock:
                rows = self._db.execute(f"SELECT source, text FROM translations WHERE {where} AND source IN ({marks})", (*scope, *sources))
                return dict(rows.fetchall())
        except sqlite3.Error:
            log.exception("Không đọc được bản dịch đã lưu")
            return {}

    def put(self, scope: tuple, texts: dict[str, str]) -> None:
        try:
            with self._lock, self._db:
                self._db.executemany(
                    f"INSERT OR REPLACE INTO translations ({COLUMNS}, text) VALUES ({','.join('?' * (len(scope) + 2))})",
                    [(*scope, source, text) for source, text in texts.items()],
                )
        except sqlite3.Error:
            log.exception("Không lưu được bản dịch")
