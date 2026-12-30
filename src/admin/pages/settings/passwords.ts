import { MIN_PASSWORD_LENGTH } from "../../../shared/api";

export type Passwords = { current: string; next: string; repeat: string };

/** Lỗi thấy được ngay, không cần hỏi máy chủ. Rỗng nghĩa là gửi đi được. */
export function checkPasswords({ current, next, repeat }: Passwords): Partial<Passwords> {
  const problems: Partial<Passwords> = {};
  if (!current) problems.current = "Nhập mật khẩu đang dùng.";
  if (next.length < MIN_PASSWORD_LENGTH) problems.next = `Mật khẩu mới cần ít nhất ${MIN_PASSWORD_LENGTH} ký tự.`;
  else if (next === current) problems.next = "Mật khẩu mới phải khác mật khẩu đang dùng.";
  else if (repeat !== next) problems.repeat = "Hai lần nhập mật khẩu mới chưa giống nhau.";
  return problems;
}
