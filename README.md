# TransNow

Đọc thuyết minh tiếng Việt cho video đang phát trên trang web. Chạy hoàn toàn trên máy này.

Hiện dùng được với **YouTube**. Video có phụ đề Việt do người làm thì đọc luôn. Chỉ có phụ đề Anh, kể cả phụ đề tự động, thì dịch ngay trên máy rồi đọc.

Phần dịch cần card NVIDIA còn trống khoảng 3,5 GB bộ nhớ.

## Cài lần đầu

1. Cài Python 3.10 trở lên, nếu chưa có: `winget install Python.Python.3.13`
2. Bấm đúp `run.bat`. Lần đầu nó tải thư viện, giọng đọc và mô hình dịch, chiếm khoảng 7,5 GB. Mất mạng giữa chừng thì mở lại để tải tiếp. Đợi tới khi hiện "Sẵn sàng".
3. Mở Edge, vào `edge://extensions`.
4. Bật **Developer mode** (Chế độ nhà phát triển).
5. Bấm **Load unpacked** (Tải tiện ích đã giải nén), chọn thư mục `extension` trong thư mục này.

Tiện ích phải có ID `dcdmcdclbgclnljcdekfddoljadglhjd`. ID khác thì chương trình sẽ từ chối.

Chrome cũng làm tương tự tại `chrome://extensions`, nhưng chưa thử trên Chrome.

## Mỗi lần dùng

1. Bấm đúp `run.bat`, để cửa sổ đó mở. Sau lần đầu thì không cần mạng để dịch và đọc.
2. Mở video YouTube, rê chuột lên video, bấm nút **TransNow**, rồi **Bật thuyết minh**.

Đóng cửa sổ `run.bat` là tắt chương trình.

Video phải dịch thì lần đầu đợi thêm khoảng 10 đến 30 giây để nạp mô hình. Video đã dịch rồi thì xem lại không phải dịch lại. Không dịch gì trong 5 phút thì card đồ họa được trả lại.

**Kiểu dịch** trong bảng có tác dụng khi video phải dịch từ tiếng Anh, và nhớ riêng cho từng trang web:
- **Khóa học:** sát nghĩa, giữ thuật ngữ tiếng Anh. Đây là mặc định trên YouTube.
- **Giải trí:** văn nói, ngắn gọn, hợp với phim.

## Khi có lỗi

| Bảng báo | Cách xử lý |
|---|---|
| Chương trình chưa bật | Bấm đúp `run.bat`. Video tự đọc tiếp, không cần tải lại trang. |
| Video này không có phụ đề Việt hoặc Anh | Chọn video khác. |
| Phụ đề của video này không có lời nói | Phụ đề chỉ có chú thích như [âm nhạc]. Chọn video khác. |
| Chưa có mô hình dịch | Đóng `run.bat` rồi mở lại khi có mạng để tải. |
| Không nạp được mô hình dịch | Đóng game hoặc phần mềm nặng đang dùng card đồ họa. Chương trình tự thử lại. |
| Chưa lấy được phụ đề | Bấm nút CC trên video rồi đợi khoảng 10 giây. Chưa được thì tải lại trang. |
| Đang dùng giọng An của Windows | VieNeu bị lỗi. Đóng `run.bat` rồi mở lại. |

Không thấy nút TransNow: tải lại trang YouTube. Vừa sửa mã tiện ích: bấm nút tải lại của nó trong `edge://extensions`, rồi tải lại trang.

## Chạy test

```
.venv\Scripts\python -m pip install -r requirements-dev.txt
.venv\Scripts\python -m pytest -q
npm test
```
