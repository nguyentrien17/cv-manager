import { parseArgs } from "node:util";

/**
 * Khởi động ứng dụng.
 *   --dev   nạp trang quản trị qua Vite, sửa mã là trang tự cập nhật
 *   --open  mở trình duyệt ở trang quản trị khi máy chủ sẵn sàng
 */
const { values: flags } = parseArgs({
  options: { dev: { type: "boolean", default: false }, open: { type: "boolean", default: false } },
});

// React và phần dựng CV đọc biến này ngay lúc nạp, nên phải đặt trước khi import chúng.
process.env.NODE_ENV = flags.dev ? "development" : "production";
const { run } = await import("./run");

try {
  await run(flags);
} catch (error) {
  // Lỗi lúc khởi động là chuyện người dùng tự xử lý được (cổng, thư mục, ổ đĩa), không cần cả vệt gọi hàm.
  console.error(`\nChưa khởi động được. ${error instanceof Error ? error.message : String(error)}\n`);
  process.exit(1);
}
