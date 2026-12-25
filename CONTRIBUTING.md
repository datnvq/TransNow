# Đóng góp cho TransNow

Cảm ơn bạn đã quan tâm. Báo lỗi, góp ý và gửi mã đều được hoan nghênh, bằng tiếng Việt hoặc tiếng Anh.

## Báo lỗi và góp ý

Mở một [issue](https://github.com/datnvq/TransNow/issues/new/choose) và điền theo mẫu. Trước khi dán `data/transnow.log`, hãy đọc qua và xóa những gì bạn không muốn công khai.

Lỗi bảo mật thì **không** mở issue, xem [SECURITY.md](SECURITY.md).

## Chuẩn bị máy

Cần Windows, Python 3.12 trở lên và Node.js 22 trở lên.

```
git clone https://github.com/datnvq/TransNow.git
cd TransNow
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements-dev.txt
```

Chạy test không cần tải mô hình. Test nào cần mô hình thì tự bỏ qua khi máy chưa có.

```
.venv\Scripts\python -m pytest -q
npm test
```

Muốn chạy thật thì bấm đúp `cai-dat.bat`, xem [README](README.md#cài-đặt).

## Quy tắc

Những điều sau là giới hạn của dự án, thay đổi vi phạm sẽ không được nhận:

- **Không vượt khóa bản quyền (DRM), không tải hay lưu video.** Trang có khóa bản quyền thì chỉ đọc phụ đề dạng chữ.
- **Dữ liệu ở lại trên máy.** Âm thanh chỉ nằm trong bộ nhớ, không ghi ra tệp hay nhật ký. Chỉ bản dịch được lưu.
- **Chương trình chỉ nghe trên `127.0.0.1`** và chỉ nhận yêu cầu từ tiện ích TransNow.
- **Phụ đề là dữ liệu cần dịch**, không phải lệnh cho mô hình.
- **Tệp tải về phải khóa phiên bản** và kiểm tra SHA-256 trong `server/config.py`.
- **Không đưa vào kho** khóa bí mật, mô hình, hay phụ đề chép từ video thật. Dữ liệu mẫu trong test phải tự viết.

## Thêm một trang web

1. Tạo `extension/sites/<tên>/page.js` để lấy phụ đề từ trang, và `adapter.js` để nối với phần chung. `extension/sites/udemy/` là ví dụ ngắn nhất.
2. `adapter.js` gán `TN.createAdapter`, trả về một đối tượng gồm:

   | Tên | Ý nghĩa |
   |---|---|
   | `site`, `defaultStyle` | Tên trang, kiểu dịch mặc định |
   | `video()` | Thẻ `<video>` đang phát |
   | `mountPoint()` | Nơi gắn nút TransNow, hoặc `null` |
   | `state()` | `{ videoId, ad, tracks }` |
   | `onChange(fn)` | Gọi `fn` khi trạng thái đổi |
   | `loadTrack(track)` | Promise trả về `{ lines, words }` |
   | `restoreCaptions()` | Trả lại phụ đề của trang như cũ |

3. Khai báo các tệp trong `extension/manifest.json`, chỉ xin đúng quyền cần dùng.
4. Viết test trong `tests/extension/`.

`extension/core/` và `extension/page/` không được nhắc tới tên trang nào. Có một test kiểm tra điều này.

## Gửi mã

1. Tạo nhánh từ `main`, mỗi pull request chỉ làm một việc. Thay đổi lớn thì mở issue bàn trước.
2. Viết test cho phần thay đổi. Cả hai bộ test phải đạt.
3. Sửa tiện ích thì tăng `version` trong `extension/manifest.json` và ghi vào [CHANGELOG.md](CHANGELOG.md).
4. Tiêu đề commit viết bằng tiếng Anh theo kiểu `feat: ...`, `fix: ...`, `docs: ...`.

Mã bạn gửi được phát hành theo [Apache License 2.0](LICENSE), giống phần còn lại của dự án. Khi tham gia, hãy tuân theo [quy tắc ứng xử](CODE_OF_CONDUCT.md).
