import { z } from "zod";

/**
 * zod thử `new Function` để chạy nhanh hơn. Chính sách bảo mật của trang này cấm việc đó, nên lần
 * nào mở trang cũng hiện một lỗi đỏ trong bảng điều khiển của trình duyệt. Tệp này phải được import
 * trước mọi schema.
 */
z.config({ jitless: true });
