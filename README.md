# TransNow

Đọc thuyết minh tiếng Việt cho video đang phát trên trang web. Chạy hoàn toàn trên máy này.

Hiện dùng được với **YouTube** và **Udemy**. Video có phụ đề Việt do người làm thì đọc luôn. Chỉ có phụ đề **Anh, Hàn, Trung hoặc Nhật**, kể cả phụ đề tự động, thì dịch ngay trên máy rồi đọc. Không có phụ đề mà nói tiếng Anh thì chương trình tự nghe, dịch rồi đọc.

Phần dịch cần card NVIDIA còn trống khoảng 3,5 GB bộ nhớ. Phần nghe chạy bằng CPU, thêm khoảng 1 GB RAM khi đang nghe.

## Cài lần đầu

1. Cài Python 3.12 trở lên, nếu chưa có: `winget install Python.Python.3.13`
2. Bấm đúp `cai-dat.bat`. Nó tải thư viện, giọng đọc, mô hình nghe và mô hình dịch, chiếm khoảng 8 GB, rồi tạo biểu tượng **TransNow** trên màn hình nền. Mất mạng giữa chừng thì mở lại để tải tiếp.
3. Làm theo hai bước hiện trong cửa sổ đó để thêm tiện ích vào Edge. Địa chỉ và đường dẫn thư mục đã được chép sẵn, chỉ cần dán.

Trình duyệt không cho chương trình tự cài tiện ích, nên bước 3 phải làm tay một lần. Đừng chuyển hay xóa thư mục TransNow sau khi cài.

Tiện ích phải có ID `dcdmcdclbgclnljcdekfddoljadglhjd`. ID khác thì chương trình sẽ từ chối.

Chrome cũng làm tương tự tại `chrome://extensions`, nhưng chưa thử trên Chrome.

## Mỗi lần dùng

1. Bấm đúp biểu tượng **TransNow** trên màn hình nền (hoặc `run.bat`). Cửa sổ TransNow hiện ra và báo **Sẵn sàng** sau khoảng 10 giây. Sau lần đầu thì không cần mạng để dịch và đọc.
2. Mở video YouTube hoặc bài học Udemy, rê chuột lên video, bấm nút **TransNow**, rồi **Bật thuyết minh**.

**Bấm X** thì TransNow vẫn chạy ngầm, cạnh đồng hồ: bấm biểu tượng đó để mở lại cửa sổ. **Tắt hẳn** bằng nút trong cửa sổ, hoặc bấm chuột phải vào biểu tượng cạnh đồng hồ. Mỗi lúc chỉ có một bản chạy, bấm biểu tượng lần nữa chỉ hiện lại cửa sổ đang có.

Video phải dịch thì lần đầu đợi thêm khoảng 10 đến 30 giây để nạp mô hình. Video đã dịch rồi thì xem lại không phải dịch lại. 

**Nạp sẵn dịch và nghe:** mở app là nạp luôn, không cần mở video. Chọn kiểu trong cửa sổ TransNow:
- **Luôn sẵn sàng:** giữ tới khi tắt hẳn, chiếm thêm khoảng 0,7 đến 1 GB RAM và 3,5 GB card đồ họa.
- **Tự động** (mặc định): không dùng 15 phút thì nhả bộ nhớ, mở một video cần dịch thì nạp lại.
- **Tiết kiệm:** không dùng 15 phút thì nhả, mở bảng TransNow trên video mới nạp lại.

**Giải phóng bộ nhớ** nhả ngay phần dịch và nghe, nên bấm trước khi chơi game. Giọng đọc vẫn giữ, muốn trả hết thì chọn **Tắt hẳn**.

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
| Chương trình chưa bật | Bấm đúp biểu tượng TransNow. Video tự đọc tiếp, không cần tải lại trang. |
| TransNow vừa được cập nhật | Tải lại trang. |
| Video này không có phụ đề Việt, Anh, Hàn, Trung hoặc Nhật | Chọn bài học khác. |
| Chưa lấy được phụ đề, hoặc danh sách phụ đề | Tải lại trang rồi bật lại. |
| Video này không nói tiếng Anh | Hiện chỉ nghe được tiếng Anh. Chọn video khác. |
| Chưa nghe được tiếng của video này | Tải lại trang rồi bật lại. |
| Trang này khóa bản quyền | Video này chỉ đọc được khi có phụ đề. |
| Chưa có mô hình nghe | Bấm lại biểu tượng TransNow khi có mạng để tải. |
| Phần nghe bị lỗi | Tắt hẳn TransNow rồi mở lại. |
| Phụ đề của video này không có lời nói | Phụ đề chỉ có chú thích như [âm nhạc]. Chọn video khác. |
| Chưa có mô hình dịch | Bấm lại biểu tượng TransNow khi có mạng để tải. |
| Không nạp được mô hình dịch | Đóng game hoặc phần mềm nặng đang dùng card đồ họa. Chương trình tự thử lại. |
| Đang dùng giọng An của Windows | VieNeu bị lỗi hoặc chưa tải đủ. Tắt hẳn TransNow rồi mở lại khi có mạng. |

Lỗi của chương trình được ghi vào `data/transnow.log`.

Không thấy nút TransNow: tải lại trang. 

**Cập nhật:** sửa mã tiện ích thì tăng `version` trong `extension/manifest.json`. Mở lại chương trình, tiện ích sẽ tự tải lại khi Đạt mở bảng hoặc bật thuyết minh; sau đó tải lại trang video. Mỗi phiên bản chỉ tự tải lại một lần.

## Ghi công

Giọng đọc là [VieNeu-TTS v3 Turbo](https://github.com/pnnbao97/VieNeu-TTS) của Phạm Nguyễn Ngọc Bảo, giấy phép Apache 2.0. Bộ tạo âm thanh là [MOSS-Audio-Tokenizer-Nano](https://huggingface.co/OpenMOSS-Team/MOSS-Audio-Tokenizer-Nano-ONNX) của OpenMOSS-Team, giấy phép Apache 2.0.

TransNow không cài gói `vieneu`. Phần mã cần dùng được trích từ bản 3.9.1 vào `server/voices/vieneu/`, kèm giấy phép. Mô hình nằm trong `data/models/vieneu-v3-turbo/`, khóa đúng phiên bản và có mã kiểm tra. Muốn giữ phòng khi nguồn tải mất thì sao lưu thư mục `data/models/`. Giọng mới hoặc bản sửa lỗi của tác giả không tự về, phải chép sang bằng tay.

Phần nghe dùng mô hình [Parakeet TDT 0.6B v2](https://huggingface.co/nvidia/parakeet-tdt-0.6b-v2) của NVIDIA, giấy phép CC BY 4.0, [bản ONNX](https://huggingface.co/istupakov/parakeet-tdt-0.6b-v2-onnx) của istupakov.

## Chạy test

```
.venv\Scripts\python -m pip install -r requirements-dev.txt
.venv\Scripts\python -m pytest -q
npm test
```
