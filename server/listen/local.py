"""Mô hình nghe đã chọn ngày 24/12/2026: Parakeet TDT 0.6B v2 của NVIDIA (CC BY 4.0), chạy bằng CPU."""
from .. import config
from ..config import LISTENER_DIR, LISTENER_FILES
from ..install import missing_files
from .service import MISSING, Listener

THREADS = 4  # chừa CPU cho giọng đọc


def _load():
    import onnx_asr
    import onnxruntime

    options = onnxruntime.SessionOptions()
    options.intra_op_num_threads = THREADS
    return onnx_asr.load_model(
        "nemo-parakeet-tdt-0.6b-v2", LISTENER_DIR, quantization="int8", sess_options=options, providers=["CPUExecutionProvider"]
    ).with_timestamps()


def local_listener() -> Listener:
    message = MISSING if config.NVIDIA_DRIVER.exists() else config.NO_NVIDIA
    return Listener(_load, lambda: not missing_files(LISTENER_FILES), missing_message=message)
