<div align="center">

<img src="assets/transnow-96.png" width="88" alt="">

# TransNow

**Nghe video nước ngoài bằng tiếng Việt, ngay khi đang xem.**<br>
Dịch và đọc hoàn toàn trên máy bạn. Miễn phí, không cần tài khoản hay API key.

[![Test](https://github.com/datnvq/TransNow/actions/workflows/test.yml/badge.svg?branch=main)](https://github.com/datnvq/TransNow/actions/workflows/test.yml)
[![Giấy phép: Apache 2.0](https://img.shields.io/badge/gi%E1%BA%A5y%20ph%C3%A9p-Apache%202.0-blue)](LICENSE)
![Windows 10 | 11](https://img.shields.io/badge/Windows-10%20%7C%2011-0078D4)
![YouTube | Udemy](https://img.shields.io/badge/YouTube%20%7C%20Udemy-3ecf6a)

[Cài đặt](#cài-đặt) · [Sử dụng](#sử-dụng) · [Khi có lỗi](#khi-có-lỗi) · [Cách hoạt động](#cách-hoạt-động) · [Đóng góp](#đóng-góp)

<img src="assets/readme/bang-dieu-khien.png" width="800" alt="Bảng điều khiển TransNow nằm trên video, đang dịch và hiện phụ đề tiếng Việt">

<sub>Bảng điều khiển TransNow trên một khung video mẫu.</sub>

</div>

> **In English:** TransNow narrates YouTube and Udemy videos in Vietnamese as you watch. Speech recognition, translation and voice all run on your own Windows PC.

## TransNow làm được gì

| Video có gì | TransNow làm gì | Cần card NVIDIA |
|---|---|:-:|
| Phụ đề Việt do người làm | Đọc luôn | Không |
| Phụ đề Anh, Hàn, Trung hoặc Nhật, kể cả phụ đề tự động | Dịch rồi đọc | Có |
| Không có phụ đề, nói tiếng Anh (chỉ YouTube) | Nghe trước, dịch rồi đọc | Có |

- **Khớp với video.** Giọng đọc theo kịp khi bạn tua, tạm dừng hay đổi tốc độ, và tiếng gốc tự nhỏ lại khi đang đọc.
- **25 giọng tiếng Việt**, chỉnh được tốc độ và âm lượng.
- **Hai kiểu dịch.** *Khóa học* sát nghĩa, giữ thuật ngữ tiếng Anh. *Giải trí* dùng văn nói, ngắn gọn. Mỗi trang web nhớ một kiểu riêng.
- **Bảng thuật ngữ riêng.** Bạn tự quy định từ nào dịch ra sao, từ nào giữ nguyên.
- **Phím tắt Alt+V** để bật hoặc tắt thuyết minh.
- **Xem lại không phải chờ**, vì bản dịch đã được lưu trên máy.
- **Riêng tư.** Phụ đề và âm thanh không rời khỏi máy bạn.

## Yêu cầu

| | Chỉ đọc phụ đề Việt | Dịch và nghe |
|---|---|---|
| Hệ điều hành | Windows 10 hoặc 11, 64-bit | Như bên trái |
| Trình duyệt | Microsoft Edge | Như bên trái |
| Card đồ họa | Không cần | NVIDIA, còn trống khoảng 3,5 GB bộ nhớ |
| Tải về | Khoảng 800 MB | Khoảng 7 GB |

Nên có 16 GB RAM nếu dùng phần dịch và nghe. TransNow mới được dùng thực tế trên Windows 11.

## Cài đặt

**1.** Bấm chuột phải vào nút Start, chọn **Terminal** hoặc **PowerShell**, dán dòng này rồi bấm Enter:

```powershell
irm https://raw.githubusercontent.com/datnvq/TransNow/main/install.ps1 | iex
```

Lệnh này tự cài Python nếu máy chưa có, tải TransNow cùng các mô hình phù hợp với máy, rồi tạo biểu tượng trên màn hình nền. Mất mạng giữa chừng thì chạy lại để tải tiếp.

**2.** Làm theo hai bước hiện trong cửa sổ đó để thêm tiện ích vào Edge. Trình duyệt không cho chương trình tự cài tiện ích, nên bước này phải làm tay một lần.

> [!IMPORTANT]
> Đừng chuyển hay xóa thư mục `TransNow` trong thư mục người dùng của bạn. Edge chạy tiện ích từ chính thư mục đó.

**Cập nhật:** bấm **Tắt hẳn** trong cửa sổ TransNow rồi chạy lại dòng lệnh trên. Bản dịch, cài đặt và mô hình được giữ nguyên.

<details>
<summary><b>Cài bằng tay, hoặc dùng Chrome</b></summary>

<br>

Cài Python 3.12 đến 3.14 bản 64-bit, rồi chạy:

```powershell
git clone https://github.com/datnvq/TransNow.git
```

Sau đó bấm đúp `cai-dat.bat` trong thư mục vừa tải.

Chrome cài tương tự tại `chrome://extensions`, nhưng chưa được thử. Tiện ích phải có ID `dcdmcdclbgclnljcdekfddoljadglhjd`, ID khác thì chương trình sẽ từ chối.

</details>

## Sử dụng

<img src="assets/readme/cua-so.png" width="270" align="right" alt="Cửa sổ TransNow báo Sẵn sàng">

1. Bấm đúp biểu tượng **TransNow** và đợi cửa sổ báo **Sẵn sàng**, khoảng 10 giây.
2. Mở một video trên YouTube hoặc Udemy, rê chuột lên video.
3. Bấm nút **TransNow** ở góc trên bên phải, rồi **Bật thuyết minh**.

Bấm **X** thì TransNow vẫn chạy ngầm cạnh đồng hồ. Muốn tắt thì bấm **Tắt hẳn**.

### Tự quy định cách dịch một từ

Mở mục **Thuật ngữ** trong bảng TransNow, nhập từ gốc và cách dịch rồi bấm **Thêm**. Để trống ô *Dịch là* thì TransNow giữ nguyên từ gốc. Danh sách dùng chung cho mọi trang, tối đa 200 từ, và có tác dụng với những câu chưa đọc tới.

Bảng này chỉ dùng khi video phải dịch. Phụ đề Việt có sẵn được đọc nguyên văn. Thỉnh thoảng mô hình vẫn có thể bỏ sót một từ.

### Đổi phím tắt

Vào `edge://extensions/shortcuts` để đổi phím Alt+V. Nếu bấm mà không có gì xảy ra, có thể một tiện ích khác đang giữ phím này.

### Chọn cách dùng bộ nhớ

Mô hình dịch và nghe chiếm khá nhiều bộ nhớ, nên bạn chọn được khi nào giữ, khi nào nhả:

- **Luôn sẵn sàng:** không bao giờ nhả, nhanh nhất.
- **Tự động** (mặc định): nhả sau 15 phút không dùng, nạp lại khi bạn mở một video cần dịch.
- **Tiết kiệm:** nhả sau 15 phút không dùng, nạp lại khi bạn mở bảng TransNow.

Trước khi chơi game, bấm **Giải phóng bộ nhớ** để nhả ngay.

<br clear="right">

### Giới hạn cần biết

- **Bản dịch do máy làm**, nên có thể sai, nhất là thành ngữ và cách xưng hô.
- **Udemy** chỉ dùng phụ đề có sẵn của bài học. TransNow không vượt khóa bản quyền và không tải video.
- **Video không có phụ đề:** có thể thiếu vài câu trong 10 đến 30 giây đầu, tua về đầu để nghe đủ. Nhạc to hoặc nhiều người nói cùng lúc thì dễ nghe sai.

## Khi có lỗi

Thử theo thứ tự: **tải lại trang video**, rồi **Tắt hẳn** TransNow và mở lại.

<details>
<summary><b>Tra theo câu báo lỗi</b></summary>

<br>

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
| Máy không có card NVIDIA hoặc chưa cài driver | Có card thì cài driver NVIDIA rồi mở lại TransNow để tải phần dịch. |
| Chưa có mô hình nghe, hoặc mô hình dịch | Bấm lại biểu tượng TransNow khi có mạng để tải. |
| Phần nghe bị lỗi | Tắt hẳn TransNow rồi mở lại. |
| Không nạp được mô hình dịch | Đóng game hoặc phần mềm nặng đang dùng card đồ họa. Chương trình tự thử lại. |
| Đang dùng giọng An của Windows | Giọng chính bị lỗi hoặc chưa tải đủ. Tắt hẳn TransNow rồi mở lại khi có mạng. |

</details>

Vẫn chưa được thì [báo lỗi tại đây](https://github.com/datnvq/TransNow/issues/new/choose), kèm vài dòng cuối của `data/transnow.log`.

## Quyền riêng tư

- Mạng chỉ cần khi cài đặt và tải mô hình. Việc nghe, dịch và đọc đều chạy trên máy.
- Âm thanh chỉ nằm trong bộ nhớ, không ghi ra tệp. Chỉ bản dịch được lưu, trong `data/translations.db`.
- Chương trình chỉ nghe trên `127.0.0.1`, tức là chỉ trong máy bạn, và chỉ nhận yêu cầu từ tiện ích TransNow.

## Cách hoạt động

```mermaid
flowchart LR
    V["Video trên Edge"] <--> E["Tiện ích TransNow"]
    E <-->|"127.0.0.1:8765"| S["Chương trình trên máy"]
    S --> N["Nghe<br>Parakeet, CPU"]
    S --> D["Dịch<br>Gemma 4, card NVIDIA"]
    S --> G["Đọc<br>VieNeu-TTS, CPU"]
```

Tiện ích lấy phụ đề hoặc tiếng của video và phát giọng đọc cho khớp. Chương trình Python trên máy lo phần nghe, dịch và đọc.

| Thư mục | Nội dung |
|---|---|
| `extension/core/`, `extension/page/` | Phần chung cho mọi trang web |
| `extension/sites/` | Phần riêng của từng trang. Thêm trang mới thì viết ở đây |
| `server/` | Chương trình trên máy, cửa sổ và biểu tượng cạnh đồng hồ |
| `server/listen/`, `server/translate/`, `server/voices/` | Nghe, dịch, đọc |
| `data/` | Mô hình, bản dịch và cài đặt. Không nằm trong mã nguồn |

Nhánh [`mo-hinh`](https://github.com/datnvq/TransNow/tree/mo-hinh) giữ bản sao mô hình giọng và thư viện `sea-g2p`, phòng khi nguồn gốc bị mất.

## Đóng góp

Báo lỗi, góp ý và gửi mã đều được hoan nghênh, kể cả thêm trang web mới. Bắt đầu từ [CONTRIBUTING.md](CONTRIBUTING.md). Thay đổi của từng bản nằm trong [CHANGELOG.md](CHANGELOG.md), còn lỗi bảo mật thì báo riêng theo [SECURITY.md](SECURITY.md).

## Giấy phép và ghi công

TransNow phát hành theo [Apache License 2.0](LICENSE) và được xây trên các dự án mở sau. Mỗi phần giữ giấy phép riêng:

| Thành phần | Dùng để | Giấy phép |
|---|---|---|
| [VieNeu-TTS v3 Turbo](https://github.com/pnnbao97/VieNeu-TTS) của Phạm Nguyễn Ngọc Bảo | Giọng đọc | Apache 2.0 |
| [sea-g2p](https://github.com/pnnbao97/sea-g2p) của cùng tác giả | Chuyển chữ thành âm | Apache 2.0 |
| [MOSS-Audio-Tokenizer-Nano](https://huggingface.co/OpenMOSS-Team/MOSS-Audio-Tokenizer-Nano-ONNX) của OpenMOSS-Team | Tạo âm thanh | Apache 2.0 |
| [Parakeet TDT 0.6B v2](https://huggingface.co/nvidia/parakeet-tdt-0.6b-v2) của NVIDIA, [bản ONNX](https://huggingface.co/istupakov/parakeet-tdt-0.6b-v2-onnx) của istupakov | Nghe | CC BY 4.0 |
| [Gemma 4 E4B](https://huggingface.co/unsloth/gemma-4-E4B-it-GGUF) của Google, bản GGUF của Unsloth | Dịch | Apache 2.0 |
| [llama.cpp](https://github.com/ggml-org/llama.cpp) | Chạy mô hình dịch | MIT |

Mã trong `server/voices/vieneu/` được trích từ VieNeu-TTS 3.9.1 và đã được sửa, kèm [giấy phép](server/voices/vieneu/LICENSE) và [ghi chú](server/voices/vieneu/NOTICE).

TransNow là dự án độc lập, không liên kết với YouTube, Udemy, Google, NVIDIA hay Microsoft. Hãy dùng theo điều khoản của trang web bạn xem.
