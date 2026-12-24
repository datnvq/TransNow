import sqlite3
import threading
from pathlib import Path

COLUMNS = "site, video, track, style, engine, model, prompt_version, source"


class TranslationCache:
    """Bản dịch đã có, để xem lại video không phải dịch lại."""

    def __init__(self, file: Path):
        file.parent.mkdir(parents=True, exist_ok=True)
        self._lock = threading.Lock()
        self._db = sqlite3.connect(file, check_same_thread=False)
        self._db.execute(f"CREATE TABLE IF NOT EXISTS translations ({COLUMNS}, text, PRIMARY KEY ({COLUMNS})) WITHOUT ROWID")

    def get(self, scope: tuple, sources: list[str]) -> dict[str, str]:
        marks = ",".join("?" * len(sources))
        where = " AND ".join(f"{c} = ?" for c in COLUMNS.split(", ")[:-1])
        with self._lock:
            rows = self._db.execute(f"SELECT source, text FROM translations WHERE {where} AND source IN ({marks})", (*scope, *sources))
            return dict(rows.fetchall())

    def put(self, scope: tuple, texts: dict[str, str]) -> None:
        with self._lock, self._db:
            self._db.executemany(
                f"INSERT OR REPLACE INTO translations ({COLUMNS}, text) VALUES ({','.join('?' * (len(scope) + 2))})",
                [(*scope, source, text) for source, text in texts.items()],
            )
