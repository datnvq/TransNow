"""Cấu hình cố định của chương trình trên máy."""
from pathlib import Path

from .install import Download

HOST = "127.0.0.1"
PORT = 8765
EXTENSION_ID = "dcdmcdclbgclnljcdekfddoljadglhjd"  # suy ra từ "key" trong extension/manifest.json

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "data"
MANIFEST = ROOT / "extension" / "manifest.json"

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

LISTENER_DIR = DATA_DIR / "models" / "parakeet-v2-int8"
_PARAKEET = "https://huggingface.co/istupakov/parakeet-tdt-0.6b-v2-onnx/resolve/13288b36e8b7a7e90d46f10cae60d9c5ec7b1d45/"
LISTENER_FILES = [
    Download(url=_PARAKEET + name, path=LISTENER_DIR / name, bytes=size, sha256=sha256)
    for name, size, sha256 in [
        ("encoder-model.int8.onnx", 636386400, "4aa078000b297e76b2620d1d07becfb1fd612971845fd3e27fcca35e9114d89d"),
        ("decoder_joint-model.int8.onnx", 9716793, "097d6c656ab40d266b8030c369a4d836934cb7f3aaea7b8827a37784a1b6ee19"),
        ("nemo128.onnx", 138778, "52a876971ab68a567d3654ae5790234601146ca2808381204e00fdc5b99a3c07"),
        ("vocab.txt", 9384, "ec182b70dd42113aff6c5372c75cac58c952443eb22322f57bbd7f53977d497d"),
        ("config.json", 221, "eaab520009b972fb278a2ecdadb80661031aac7d14cda8b23b6a89eefe1ddd1c"),
    ]
]
