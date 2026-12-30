# Quản lý CV

Soạn nhiều CV ở một nơi, mỗi CV có trang công khai cho nhà tuyển dụng và tệp PDF để nộp.

## Bắt đầu

Bấm đúp **`start.bat`**. Lần đầu, cửa sổ lệnh sẽ nạp nội dung ban đầu nếu có thư mục `seed` (không nằm trong kho mã vì chứa thông tin cá nhân), rồi hỏi bạn đặt mật khẩu (ít nhất 10 ký tự), sau đó trình duyệt tự mở <http://localhost:3100/admin>.

Giữ cửa sổ lệnh mở trong lúc dùng. Đóng cửa sổ đó là tắt ứng dụng.

Cần có sẵn trên máy: Node.js 22.13 trở lên, và Chrome hoặc Edge để in PDF.

## Lấy PDF để nộp

- **Từng CV:** bấm **Tải PDF** ở danh sách CV hoặc trong trang soạn.
- **Tất cả một lượt:** `npm run pdf`, tệp nằm trong thư mục `dist-pdf`. Chọn nơi khác: `npm run pdf -- --out "D:\Nộp hồ sơ"`.

PDF tải ở trang quản trị có đủ thông tin. PDF người khác tải từ trang công khai không có các mục bạn chọn "Chỉ trong PDF", mặc định là ngày sinh và địa chỉ.

## Đưa trang công khai lên mạng

Lúc này các trang CV chỉ mở được trên máy bạn. Để gửi liên kết cho nhà tuyển dụng:

1. Kiểm tra từng CV đang **Công khai**. CV để **Bản nháp** sẽ không được đưa lên.
2. Chạy `npm run export`. Trang được ghi vào thư mục `dist-public`.
3. Đăng nhập [Cloudflare](https://dash.cloudflare.com), vào **Workers & Pages > Create application > Get started > Drag and drop your files**, đặt tên rồi kéo thư mục `dist-public` vào. Hoặc chạy `npx wrangler pages deploy dist-public`.
4. Chép địa chỉ nhận được (dạng `https://ten-ban-dat.pages.dev`) vào **Cài đặt > Địa chỉ trên mạng**, để nút Sao chép liên kết dùng đúng địa chỉ đó.
5. Mở thử địa chỉ bằng điện thoại trước khi gửi đi.

Trang đã đưa lên **không tự cập nhật**. Mỗi khi sửa CV, đổi thông tin cá nhân hoặc ngừng công khai, hãy làm lại bước 2 và 3.

## Sao lưu và khôi phục

Mọi dữ liệu nằm trong thư mục `data`. Ứng dụng tự sao lưu mỗi ngày vào `data\backups` và giữ 14 bản gần nhất. Các bản này nằm cùng ổ đĩa, nên thỉnh thoảng hãy vào **Cài đặt > Tải bản sao lưu** và cất một bản ở nơi khác.

Khôi phục: **Cài đặt > Khôi phục từ tệp**.

## Các lệnh

Mở cửa sổ lệnh trong thư mục này rồi chạy:

| Lệnh | Việc |
|---|---|
| `npm start` | Chạy ứng dụng |
| `npm run password` | Đặt lại mật khẩu, dùng cả khi quên |
| `npm run pdf` | Xuất PDF của mọi CV |
| `npm run export` | Xuất trang công khai để đưa lên mạng |
| `npm run backup` | Sao lưu ngay |
| `npm run build` | Dựng lại trang quản trị sau khi sửa mã |
| `npm run dev` | Chạy chế độ sửa mã, trang tự cập nhật |
| `npm test`, `npm run typecheck`, `npm run lint` | Kiểm tra mã |

## Khi gặp trục trặc

- **Cổng 3100 đang bị dùng:** trong PowerShell, chạy `$env:PORT=3200; npm start`.
- **Không tạo được PDF:** cài Chrome hoặc Edge, hoặc đặt biến `CHROME_PATH` trỏ tới tệp chạy của trình duyệt.
- **Quên mật khẩu:** chạy `npm run password`.

## Biến môi trường (không bắt buộc)

| Biến | Mặc định | Ý nghĩa |
|---|---|---|
| `PORT` | `3100` | Cổng |
| `HOST` | `127.0.0.1` | Chỉ máy này mở được. Đặt `0.0.0.0` nếu muốn máy khác trong mạng truy cập; khi đó mật khẩu đi qua mạng không mã hoá, nên chỉ dùng ở mạng bạn tin tưởng |
| `CV_DATA_DIR` | `data` | Thư mục dữ liệu |
| `DATABASE_URL`, `DATABASE_AUTH_TOKEN` | trống | Dùng CSDL libSQL ở xa thay cho tệp |
| `TRUST_PROXY` | tắt | Đặt `1` khi chạy sau proxy của chính bạn |
| `CHROME_PATH` | tự tìm | Trình duyệt dùng để in PDF |

## Mã nguồn

- `src/cv`: kiểu dữ liệu và phần vẽ CV, dùng chung cho bản xem trước, trang công khai và PDF
- `src/server`: máy chủ, CSDL, in PDF
- `src/admin`: trang quản trị
- `seed`: nội dung nạp lần đầu. Sau đó mọi thay đổi nằm trong `data`, sửa ở đây không còn tác dụng
- `tests`: kiểm thử
