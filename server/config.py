"""Cấu hình cố định của chương trình trên máy."""
from pathlib import Path

HOST = "127.0.0.1"
PORT = 8765
EXTENSION_ID = "dcdmcdclbgclnljcdekfddoljadglhjd"  # suy ra từ "key" trong extension/manifest.json

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "data"
