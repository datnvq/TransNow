# TransNow

Đọc thuyết minh tiếng Việt cho video đang phát trên trang web. Chạy hoàn toàn trên máy này.

Hiện dùng được với **YouTube**, cho video có phụ đề tiếng Việt do người làm. Chưa dịch từ tiếng Anh.

## Cài lần đầu

1. Cài Python 3.10 trở lên, nếu chưa có: `winget install Python.Python.3.13`
2. Bấm đúp `run.bat`. Lần đầu nó tải thư viện và giọng đọc, chiếm khoảng 1,4 GB. Đợi tới khi hiện "Sẵn sàng".
3. Mở Edge, vào `edge://extensions`.
4. Bật **Developer mode** (Chế độ nhà phát triển).
5. Bấm **Load unpacked** (Tải tiện ích đã giải nén), chọn thư mục `extension` trong thư mục này.

Tiện ích phải có ID `dcdmcdclbgclnljcdekfddoljadglhjd`. ID khác thì chương trình sẽ từ chối.

Chrome cũng làm tương tự tại `chrome://extensions`, nhưng chưa thử trên Chrome.

## Mỗi lần dùng

1. Bấm đúp `run.bat`, để cửa sổ đó mở. Sau lần đầu thì không cần mạng để đọc.
2. Mở video YouTube, rê chuột lên video, bấm nút **TransNow**, rồi **Bật thuyết minh**.

Đóng cửa sổ `run.bat` là tắt chương trình.

## Khi có lỗi

| Bảng báo | Cách xử lý |
|---|---|
| Chương trình chưa bật | Bấm đúp `run.bat`. Video tự đọc tiếp, không cần tải lại trang. |
| Video này chưa có phụ đề tiếng Việt | Video không có phụ đề Việt do người làm. Chọn video khác. |
| Chưa lấy được phụ đề | Bấm nút CC trên video rồi đợi khoảng 10 giây. Chưa được thì tải lại trang. |
| Đang dùng giọng An của Windows | VieNeu bị lỗi. Đóng `run.bat` rồi mở lại. |

Không thấy nút TransNow: tải lại trang YouTube. Vừa sửa mã tiện ích: bấm nút tải lại của nó trong `edge://extensions`, rồi tải lại trang.

## Chạy test

```
.venv\Scripts\python -m pip install -r requirements-dev.txt
.venv\Scripts\python -m pytest -q
npm test
```
