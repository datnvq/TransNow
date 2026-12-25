# TransNow

Đọc thuyết minh tiếng Việt cho video đang phát trên trang web. Chạy hoàn toàn trên máy này.

Hiện dùng được với **YouTube** và **Udemy**. Video có phụ đề Việt do người làm thì đọc luôn. Chỉ có phụ đề **Anh, Hàn, Trung hoặc Nhật**, kể cả phụ đề tự động, thì dịch ngay trên máy rồi đọc. Không có phụ đề mà nói tiếng Anh thì chương trình tự nghe, dịch rồi đọc.

Phần dịch cần card NVIDIA còn trống khoảng 3,5 GB bộ nhớ. Phần nghe chạy bằng CPU, thêm khoảng 1 GB RAM khi đang nghe.

## Cài lần đầu

1. Cài Python 3.10 trở lên, nếu chưa có: `winget install Python.Python.3.13`
2. Bấm đúp `run.bat`. Lần đầu nó tải thư viện, giọng đọc, mô hình nghe và mô hình dịch, chiếm khoảng 8 GB. Mất mạng giữa chừng thì mở lại để tải tiếp. Đợi tới khi hiện "Sẵn sàng".
3. Mở Edge, vào `edge://extensions`.
4. Bật **Developer mode** (Chế độ nhà phát triển).
5. Bấm **Load unpacked** (Tải tiện ích đã giải nén), chọn thư mục `extension` trong thư mục này.

Tiện ích phải có ID `dcdmcdclbgclnljcdekfddoljadglhjd`. ID khác thì chương trình sẽ từ chối.

Chrome cũng làm tương tự tại `chrome://extensions`, nhưng chưa thử trên Chrome.

## Mỗi lần dùng

1. Bấm đúp biểu tượng **TransNow** trên màn hình nền (hoặc `run.bat`), để cửa sổ đó mở. Biểu tượng mở cửa sổ thu nhỏ dưới thanh tác vụ. Sau lần đầu thì không cần mạng để dịch và đọc.
2. Mở video YouTube hoặc bài học Udemy, rê chuột lên video, bấm nút **TransNow**, rồi **Bật thuyết minh**.

Đóng cửa sổ `run.bat` là tắt chương trình.

Video phải dịch thì lần đầu đợi thêm khoảng 10 đến 30 giây để nạp mô hình. Video đã dịch rồi thì xem lại không phải dịch lại. Không dịch gì trong 5 phút thì card đồ họa được trả lại.

**Udemy:** chỉ dùng phụ đề có sẵn của bài học, không cần bật CC. Bài không có phụ đề Việt, Anh, Hàn, Trung hoặc Nhật thì không thuyết minh được, vì video Udemy thường khóa bản quyền.

**Video YouTube không có phụ đề, hoặc YouTube không giao nội dung phụ đề:** chương trình nghe trước phần tiếng mà YouTube đã tải sẵn, nên giọng đọc vẫn khớp video.
- Vài câu trong 10 đến 30 giây đầu có thể bị bỏ, vì chưa kịp chuẩn bị. Muốn nghe đủ thì tua về đầu.
- Nghe có thể sai, nhất là khi nhạc to hoặc nhiều người nói cùng lúc.
- Tiếng chỉ nằm trong bộ nhớ và không rời khỏi máy. Chương trình không lưu tiếng, chỉ lưu bản dịch.

**Nhiều phụ đề cùng lúc:** chọn theo thứ tự Việt do người làm, Anh, rồi tới Hàn, Trung, Nhật. Phần nghe tiếng chỉ hiểu tiếng Anh.

**Kiểu dịch** trong bảng có tác dụng khi video phải dịch, và nhớ riêng cho từng trang web:
- **Khóa học:** sát nghĩa, giữ thuật ngữ tiếng Anh. Đây là mặc định trên YouTube và Udemy.
- **Giải trí:** văn nói, ngắn gọn, hợp với phim.

## Khi có lỗi

| Bảng báo | Cách xử lý |
|---|---|
| Chương trình chưa bật | Bấm đúp `run.bat`. Video tự đọc tiếp, không cần tải lại trang. |
| Video này không có phụ đề Việt, Anh, Hàn, Trung hoặc Nhật | Chọn bài học khác. |
| Chưa lấy được phụ đề, hoặc danh sách phụ đề | Tải lại trang rồi bật lại. |
| Video này không nói tiếng Anh | Hiện chỉ nghe được tiếng Anh. Chọn video khác. |
| Chưa nghe được tiếng của video này | Tải lại trang rồi bật lại. |
| Trang này khóa bản quyền | Video này chỉ đọc được khi có phụ đề. |
| Chưa có mô hình nghe | Đóng `run.bat` rồi mở lại khi có mạng để tải. |
| Phần nghe bị lỗi | Đóng `run.bat` rồi mở lại. |
| Phụ đề của video này không có lời nói | Phụ đề chỉ có chú thích như [âm nhạc]. Chọn video khác. |
| Chưa có mô hình dịch | Đóng `run.bat` rồi mở lại khi có mạng để tải. |
| Không nạp được mô hình dịch | Đóng game hoặc phần mềm nặng đang dùng card đồ họa. Chương trình tự thử lại. |
| Đang dùng giọng An của Windows | VieNeu bị lỗi. Đóng `run.bat` rồi mở lại. |

Không thấy nút TransNow: tải lại trang. Vừa sửa mã tiện ích: bấm nút tải lại của nó trong `edge://extensions`, rồi tải lại trang.

## Ghi công

Phần nghe dùng mô hình [Parakeet TDT 0.6B v2](https://huggingface.co/nvidia/parakeet-tdt-0.6b-v2) của NVIDIA, giấy phép CC BY 4.0, [bản ONNX](https://huggingface.co/istupakov/parakeet-tdt-0.6b-v2-onnx) của istupakov.

## Chạy test

```
.venv\Scripts\python -m pip install -r requirements-dev.txt
.venv\Scripts\python -m pytest -q
npm test
```
