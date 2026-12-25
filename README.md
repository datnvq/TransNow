# TransNow

[![Test](https://github.com/datnvq/TransNow/actions/workflows/test.yml/badge.svg?branch=main)](https://github.com/datnvq/TransNow/actions/workflows/test.yml)
[![Giấy phép: Apache 2.0](https://img.shields.io/badge/gi%E1%BA%A5y%20ph%C3%A9p-Apache%202.0-blue)](LICENSE)

Thuyết minh tiếng Việt cho video đang phát trên trình duyệt, **chạy hoàn toàn trên máy của bạn**. Không cần tài khoản, không cần API key, không gửi phụ đề hay âm thanh đi đâu.

*TransNow narrates YouTube and Udemy videos in Vietnamese, live, using speech, translation and voice models that run entirely on your own Windows PC.*

Hiện hỗ trợ **YouTube** và **Udemy**, trên **Windows** với **Microsoft Edge**.

| Video có gì | TransNow làm gì |
|---|---|
| Phụ đề Việt do người làm | Đọc luôn |
| Phụ đề Anh, Hàn, Trung hoặc Nhật, kể cả phụ đề tự động | Dịch trên máy rồi đọc |
| Không có phụ đề, nói tiếng Anh (chỉ YouTube) | Nghe trước, dịch rồi đọc |

## Tính năng

- 25 giọng đọc tiếng Việt, tốc độ đọc khớp với video, tự giảm tiếng gốc khi đang đọc.
- Hai kiểu dịch: **Khóa học** (sát nghĩa, giữ thuật ngữ tiếng Anh) và **Giải trí** (văn nói, ngắn gọn). Nhớ riêng cho từng trang web.
- Lưu bản dịch, nên xem lại không phải dịch lại.
- Chạy ngầm cạnh đồng hồ, mỗi lúc chỉ một bản.
- Tự nạp sẵn phần dịch và nghe, có nút giải phóng bộ nhớ trước khi chơi game.

## Yêu cầu

- Windows 10 hoặc 11 bản 64-bit. Mới thử trên Windows 11.
- Khoảng 8 GB ổ đĩa, và nên có 16 GB RAM.
- Card NVIDIA còn trống khoảng 3,5 GB bộ nhớ, dùng cho phần dịch. Không có card thì vẫn đọc được video có phụ đề Việt.

## Cài đặt

1. Bấm chuột phải vào nút Start, chọn **Terminal** hoặc **PowerShell**, dán dòng này rồi bấm Enter:
   ```powershell
   irm https://raw.githubusercontent.com/datnvq/TransNow/main/install.ps1 | iex
   ```
   Nó tự cài Python nếu máy chưa có, tải TransNow vào thư mục `TransNow` trong thư mục người dùng, rồi tải thư viện, giọng đọc và các mô hình. Cuối cùng nó tạo biểu tượng **TransNow** trên màn hình nền. Mất mạng giữa chừng thì chạy lại dòng đó để tải tiếp.
2. Làm theo hai bước hiện trong cửa sổ đó để thêm tiện ích vào Edge. Địa chỉ và đường dẫn đã được chép sẵn, chỉ cần dán.

Máy không có card NVIDIA thì chỉ tải khoảng 800 MB, và chỉ đọc được video có phụ đề Việt.

**Cập nhật:** bấm **Tắt hẳn** trong cửa sổ TransNow rồi chạy lại dòng lệnh trên. Bản dịch, cài đặt và mô hình được giữ nguyên.

**Cài bằng tay:** cài Python 3.12 đến 3.14, chạy `git clone https://github.com/datnvq/TransNow.git`, rồi bấm đúp `cai-dat.bat`.

Trình duyệt không cho chương trình tự cài tiện ích, nên bước 2 phải làm tay một lần. Đừng chuyển hay xóa thư mục TransNow sau khi cài.

Tiện ích phải có ID `dcdmcdclbgclnljcdekfddoljadglhjd`, ID khác thì chương trình sẽ từ chối. Chrome cũng cài tương tự tại `chrome://extensions`, nhưng chưa được thử.

## Sử dụng

1. Bấm đúp biểu tượng **TransNow** và đợi cửa sổ báo **Sẵn sàng**, khoảng 10 giây.
2. Mở video, rê chuột lên video, bấm nút **TransNow**, rồi **Bật thuyết minh**.

Bấm **X** thì TransNow vẫn chạy ngầm. Muốn tắt hẳn thì bấm **Tắt hẳn** trong cửa sổ, hoặc bấm chuột phải vào biểu tượng cạnh đồng hồ.

### Nạp sẵn dịch và nghe

Mở app là phần dịch và nghe được nạp luôn. Chọn cách giữ chúng trong cửa sổ TransNow:

| Kiểu | Khi không dùng 15 phút | Nạp lại khi |
|---|---|---|
| Luôn sẵn sàng | Vẫn giữ | Không cần |
| Tự động (mặc định) | Nhả bộ nhớ | Mở một video cần dịch |
| Tiết kiệm | Nhả bộ nhớ | Mở bảng TransNow trên video |

**Giải phóng bộ nhớ** nhả ngay phần dịch và nghe. Giọng đọc vẫn giữ, muốn trả hết thì chọn **Tắt hẳn**.

### Giới hạn cần biết

- **Udemy** chỉ dùng phụ đề có sẵn của bài học, vì video thường khóa bản quyền. TransNow không vượt khóa bản quyền và không tải video.
- **Khi phải nghe tiếng**, vài câu trong 10 đến 30 giây đầu có thể bị bỏ. Muốn nghe đủ thì tua về đầu. Nghe có thể sai khi nhạc to hoặc nhiều người nói cùng lúc.
- **Bản dịch do máy làm**, nên có thể sai, nhất là thành ngữ và cách xưng hô.

## Khi có lỗi

| Bảng báo | Cách xử lý |
|---|---|
| Chương trình chưa bật | Bấm đúp biểu tượng TransNow. Video tự đọc tiếp, không cần tải lại trang. |
| TransNow vừa được cập nhật | Tải lại trang. |
| Video này không có phụ đề Việt, Anh, Hàn, Trung hoặc Nhật | Chọn bài học khác. |
| Chưa lấy được phụ đề, hoặc danh sách phụ đề | Tải lại trang rồi bật lại. |
| Video này không nói tiếng Anh | Phần nghe chỉ hiểu tiếng Anh. Chọn video khác. |
| Chưa nghe được tiếng của video này | Tải lại trang rồi bật lại. |
| Trang này khóa bản quyền | Video này chỉ đọc được khi có phụ đề. |
| Phụ đề của video này không có lời nói | Phụ đề chỉ có chú thích như [âm nhạc]. Chọn video khác. |
| Chưa có mô hình nghe, hoặc mô hình dịch | Bấm lại biểu tượng TransNow khi có mạng để tải. |
| Phần nghe bị lỗi | Tắt hẳn TransNow rồi mở lại. |
| Không nạp được mô hình dịch | Đóng game hoặc phần mềm nặng đang dùng card đồ họa. Chương trình tự thử lại. |
| Đang dùng giọng An của Windows | Giọng chính bị lỗi hoặc chưa tải đủ. Tắt hẳn TransNow rồi mở lại khi có mạng. |

Không thấy nút TransNow thì tải lại trang. Lỗi của chương trình được ghi vào `data/transnow.log`.

## Quyền riêng tư

- Mạng chỉ cần khi cài đặt và tải mô hình. Sau đó việc nghe, dịch và đọc đều chạy trên máy.
- Âm thanh chỉ nằm trong bộ nhớ, không được ghi ra tệp. Chỉ bản dịch được lưu, trong `data/translations.db`.
- Chương trình chỉ nghe trên `127.0.0.1:8765` và chỉ nhận yêu cầu từ tiện ích TransNow, nên trang web khác không gọi được.

## Cách hoạt động

```
Trang video ── tiện ích Edge ── 127.0.0.1:8765 ── chương trình Python
               lấy phụ đề hoặc tiếng              nghe  → Parakeet (CPU)
               phát giọng đọc khớp video          dịch  → Gemma 4 qua llama.cpp (card NVIDIA)
                                                  đọc   → VieNeu-TTS (CPU)
```

| Thư mục | Nội dung |
|---|---|
| `extension/core/`, `extension/page/` | Phần chung cho mọi trang web |
| `extension/sites/` | Phần riêng của từng trang. Thêm trang mới thì viết ở đây |
| `server/` | Chương trình trên máy, cửa sổ và biểu tượng cạnh đồng hồ |
| `server/listen/`, `server/translate/`, `server/voices/` | Nghe, dịch, đọc |
| `data/` | Mô hình, bản dịch và cài đặt. Không nằm trong mã nguồn |

## Đóng góp

Báo lỗi, góp ý và gửi mã đều được hoan nghênh. Cách chuẩn bị máy, chạy test và thêm trang web mới có trong [CONTRIBUTING.md](CONTRIBUTING.md). Thay đổi của từng bản nằm trong [CHANGELOG.md](CHANGELOG.md).

Lỗi bảo mật thì báo riêng theo [SECURITY.md](SECURITY.md).

### Khi nguồn tải mô hình giọng bị mất

Nhánh [`mo-hinh`](https://github.com/datnvq/TransNow/tree/mo-hinh) giữ một bản sao của mô hình giọng và thư viện `sea-g2p`, kèm hướng dẫn khôi phục.

## Giấy phép

TransNow được phát hành theo [Apache License 2.0](LICENSE). Các mô hình và thư viện tải về giữ giấy phép riêng của chúng, liệt kê ngay dưới đây.

TransNow là dự án độc lập, không liên kết với YouTube, Udemy, Google, NVIDIA hay Microsoft. Hãy dùng theo điều khoản của trang web bạn xem.

## Ghi công

| Thành phần | Dùng để | Giấy phép |
|---|---|---|
| [VieNeu-TTS v3 Turbo](https://github.com/pnnbao97/VieNeu-TTS) của Phạm Nguyễn Ngọc Bảo | Giọng đọc | Apache 2.0 |
| [sea-g2p](https://github.com/pnnbao97/sea-g2p) của cùng tác giả | Chuyển chữ thành âm | Apache 2.0 |
| [MOSS-Audio-Tokenizer-Nano](https://huggingface.co/OpenMOSS-Team/MOSS-Audio-Tokenizer-Nano-ONNX) của OpenMOSS-Team | Tạo âm thanh | Apache 2.0 |
| [Parakeet TDT 0.6B v2](https://huggingface.co/nvidia/parakeet-tdt-0.6b-v2) của NVIDIA, [bản ONNX](https://huggingface.co/istupakov/parakeet-tdt-0.6b-v2-onnx) của istupakov | Nghe | CC BY 4.0 |
| [Gemma 4 E4B](https://huggingface.co/unsloth/gemma-4-E4B-it-GGUF) của Google, bản GGUF của Unsloth | Dịch | Apache 2.0 |
| [llama.cpp](https://github.com/ggml-org/llama.cpp) | Chạy mô hình dịch | MIT |

Mã trong `server/voices/vieneu/` được trích từ VieNeu-TTS 3.9.1 và đã được sửa, kèm [giấy phép](server/voices/vieneu/LICENSE) và [ghi chú](server/voices/vieneu/NOTICE).
