import { AppError } from "./errors";

const WINDOW_MS = 15 * 60 * 1000;
const MAX_PER_CLIENT = 8;
/** Chặn cả trường hợp dò mật khẩu từ nhiều địa chỉ cùng lúc. */
const MAX_OVERALL = 60;

export type LoginLimiter = {
  /**
   * Gọi trước khi kiểm tra mật khẩu; ném "rate_limited" nếu đã sai quá nhiều.
   * Trả về hàm để gọi khi mật khẩu đúng.
   */
  attempt(client: string): () => void;
};

export function createLoginLimiter(): LoginLimiter {
  let failures: { client: string; at: number }[] = [];

  return {
    attempt(client) {
      const now = Date.now();
      failures = failures.filter((item) => now - item.at < WINDOW_MS);
      const own = failures.filter((item) => item.client === client);
      const full = own.length >= MAX_PER_CLIENT ? own : failures.length >= MAX_OVERALL ? failures : null;
      if (full) {
        const retryAfterSeconds = Math.ceil((full[0].at + WINDOW_MS - now) / 1000);
        const minutes = Math.ceil(retryAfterSeconds / 60);
        throw new AppError("rate_limited", `Nhập sai mật khẩu quá nhiều lần. Hãy thử lại sau ${minutes} phút.`, {
          retryAfterSeconds,
        });
      }
      // Tính là một lần sai ngay từ đầu, nên gửi dồn nhiều yêu cầu cùng lúc cũng không vượt được giới hạn.
      failures.push({ client, at: now });
      return () => {
        failures = failures.filter((item) => item.client !== client);
      };
    },
  };
}
