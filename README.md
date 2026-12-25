# Bản sao mô hình giọng của TransNow

Chỉ cần khi nguồn tải gốc bị mất. Bình thường `run.bat` tự tải từ Hugging Face.

Cần có Git LFS (đi kèm Git for Windows):

```
git clone --single-branch --branch mo-hinh https://github.com/datnvq/TransNow.git TransNow-mo-hinh
```

- **Giọng đọc:** chép thư mục `vieneu-v3-turbo` vào `data/models/` của TransNow.
- **Thư viện sea-g2p:** trong thư mục TransNow, chạy `.venv\Scripts\python -m pip install <đường dẫn tới tệp .whl>`.

Kiểm tra tệp bằng `sha256sum -c SHA256SUMS`. Nguồn gốc và giấy phép nằm trong `NOTICE` và `LICENSE` (Apache 2.0).
