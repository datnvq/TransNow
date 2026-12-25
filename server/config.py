"""Cấu hình cố định của chương trình trên máy."""
import os
from pathlib import Path

from .install import Download

HOST = "127.0.0.1"
PORT = 8765
EXTENSION_ID = "dcdmcdclbgclnljcdekfddoljadglhjd"  # suy ra từ "key" trong extension/manifest.json

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "data"
MANIFEST = ROOT / "extension" / "manifest.json"

# Có driver NVIDIA thì có tệp này. Bộ dịch cần nó, và phần nghe vô ích khi không dịch được.
NVIDIA_DRIVER = Path(os.environ["SystemRoot"]) / "System32" / "nvcuda.dll"
NO_NVIDIA = "Máy không có card NVIDIA hoặc chưa cài driver, nên chỉ đọc được video có phụ đề Việt."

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

VOICE_DIR = DATA_DIR / "models" / "vieneu-v3-turbo"
_VIENEU = "https://huggingface.co/pnnbao-ump/VieNeu-TTS-v3-Turbo/resolve/b5daee790bf7f94da74232259b4d8388dd2b80a7/onnx_update/"
_MOSS = "https://huggingface.co/OpenMOSS-Team/MOSS-Audio-Tokenizer-Nano-ONNX/resolve/ceff0d0749bfb3fa2d61149794ec6feef0d1e1ae/"
VOICE_FILES = [
    Download(url=source + name, path=VOICE_DIR / name, bytes=size, sha256=sha256)
    for source, name, size, sha256 in [
        (_VIENEU, "config.json", 2152, "17d89d414ee302a82db7b330bf57b4cdf8541569392119c81f552178cafcb79b"),
        (_VIENEU, "tokenizer.json", 22320, "6cc6bcbe380b8c37bd9f2514e37c5dfa3e00e122c6e3125dae5c4afe48e39158"),
        (_VIENEU, "vieneu_acoustic_cached.onnx", 7207223, "f631e3387c788c3d8b9a5ac5df94952af5bc4c4d1049ff8a751e76a246fff2d4"),
        (_VIENEU, "vieneu_backbone_shared.data", 415319040, "c7c072193db33d0542457e2612c7272c44c4279d1cafaf0aa4c379964911db2f"),
        (_VIENEU, "vieneu_decode_step.onnx", 306134, "bedc379cea61ea5d616312750d95ad3924e055856662d19187a889a5edc24ceb"),
        (_VIENEU, "vieneu_prefill.onnx", 324499, "27f8b064f6b57b5448e95d095f1959588c005d614678045c2b97ecccf3b7a0f7"),
        (_VIENEU, "vieneu_v3_heads.npz", 52219622, "fb22484baa424bbb775133a6e5f0d00d6299b2b256fbe3312a864b85b9aed01e"),
        (_MOSS, "codec_browser_onnx_meta.json", 17036, "3e291c883bb7d11ff2fe8e964e3e495519760358859f35c951254c7741592731"),
        (_MOSS, "moss_audio_tokenizer_decode_shared.data", 44198912, "e69d52e0f4e84ca27850557ee54face46632d3a5a16c89bd246c7c408466dcad"),
        (_MOSS, "moss_audio_tokenizer_decode_step.onnx", 351400, "9527c86a29e1837edec1f74db57d5eeaadb3a715af3382703566460afed25855"),
    ]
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


def wanted_files() -> list[Download]:
    """Những gì đáng tải cho máy này."""
    return VOICE_FILES + (TRANSLATOR_FILES + LISTENER_FILES if NVIDIA_DRIVER.exists() else [])
