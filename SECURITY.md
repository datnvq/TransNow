# Bảo mật

## Báo lỗi bảo mật

Đừng mở issue công khai. Hãy gửi báo cáo riêng tại [Security → Report a vulnerability](https://github.com/datnvq/TransNow/security/advisories/new), kèm cách tái hiện và ảnh hưởng.

Dự án do cá nhân duy trì nên không cam kết thời hạn phản hồi. Chỉ bản mới nhất trên nhánh `main` được sửa lỗi.

## Những điều TransNow phải bảo đảm

Phá được một trong các điều sau là lỗi bảo mật:

- Chương trình chỉ nghe trên `127.0.0.1` và từ chối mọi yêu cầu không đến từ tiện ích TransNow. Trang web khác không điều khiển được nó.
- Phụ đề, âm thanh và bản dịch không bị gửi ra khỏi máy.
- Âm thanh không bị ghi ra tệp hay nhật ký.
- Mô hình và chương trình tải về được kiểm tra SHA-256 trước khi dùng.
- Nội dung phụ đề không chạy được mã trong trang hay trên máy.

## Ngoài phạm vi

- Phần mềm khác đang chạy trên cùng máy. Nó có thể giả làm tiện ích để gọi TransNow, hoặc đọc thẳng thư mục `data/`.
- Bản dịch hay giọng đọc sai nội dung. Hãy báo bằng issue thường.
- Lỗi của YouTube, Udemy hay trình duyệt.
