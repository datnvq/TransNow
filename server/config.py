"""Cấu hình cố định của chương trình trên máy."""
from pathlib import Path

from .install import Download

HOST = "127.0.0.1"
PORT = 8765
EXTENSION_ID = "dcdmcdclbgclnljcdekfddoljadglhjd"  # suy ra từ "key" trong extension/manifest.json

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "data"

LLAMA_DIR = DATA_DIR / "llama"
_LLAMA = "https://github.com/ggml-org/llama.cpp/releases/download/b13683/"
TRANSLATOR_MODEL = "gemma-4-E4B-it-Q4_K_M"
TRANSLATOR_FILES = [
    Download(
        url=_LLAMA + "llama-b13683-bin-win-cuda-13.5-x64.zip",
        path=DATA_DIR / "downloads" / "llama-b13683-bin-win-cuda-13.5-x64.zip",
        bytes=229772825,
        sha256="e4b31c154a891aa564cf9ede066c5d15fd4aab19fc716a5cfb4c082b0052f561",
        unpack_to=LLAMA_DIR,
    ),
    Download(
        url=_LLAMA + "cudart-llama-bin-win-cuda-13.5-x64.zip",
        path=DATA_DIR / "downloads" / "cudart-llama-bin-win-cuda-13.5-x64.zip",
        bytes=426314199,
        sha256="c2bf4cc202bfbaaa7a0b75f5082457c3811326947bb216059b72839d844e9cba",
        unpack_to=LLAMA_DIR,
    ),
    Download(
        url="https://huggingface.co/unsloth/gemma-4-E4B-it-GGUF/resolve/"
        "bfc15c382204943c3a8fff0c750b94ae2364d7a3/gemma-4-E4B-it-Q4_K_M.gguf",
        path=DATA_DIR / "models" / TRANSLATOR_MODEL / f"{TRANSLATOR_MODEL}.gguf",
        bytes=4977171584,
        sha256="85a896a047553e842f25297ee5b031d64ff30147d9c4af17b1e4b394cd1fab87",
    ),
]
