"""Bộ dịch chạy trên máy, với mô hình đã chọn ngày 24/12/2026."""
from .. import config
from ..config import DATA_DIR, LLAMA_DIR, TRANSLATOR_FILES, TRANSLATOR_MODEL
from ..install import missing_files
from .cache import TranslationCache
from .runtime import MISSING, LlamaRuntime
from .service import Translator

OPTIONS = {"temperature": 0.3, "top_p": 0.95, "top_k": 64, "chat_template_kwargs": {"enable_thinking": False}}


def local_translator() -> Translator:
    model_file = DATA_DIR / "models" / TRANSLATOR_MODEL / f"{TRANSLATOR_MODEL}.gguf"
    command = [str(LLAMA_DIR / "llama-server.exe"), "-m", str(model_file), "-ngl", "all", "-c", "8192", "-np", "1", "--no-webui"]
    runtime = LlamaRuntime(
        command,
        DATA_DIR / "llama.log",
        missing=lambda: bool(missing_files(TRANSLATOR_FILES)),
        missing_message=MISSING if config.NVIDIA_DRIVER.exists() else config.NO_NVIDIA,
    )
    return Translator(runtime, TranslationCache(DATA_DIR / "translations.db"), TRANSLATOR_MODEL, OPTIONS)
