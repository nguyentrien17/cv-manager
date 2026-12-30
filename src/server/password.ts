import { randomBytes, scrypt, type ScryptOptions, timingSafeEqual } from "node:crypto";

/** Tham số được lưu cùng mã băm, nên sau này tăng độ khó thì mật khẩu cũ vẫn kiểm tra được. */
export type StoredPassword = { N: number; r: number; p: number; salt: string; hash: string };

/** Mức OWASP khuyến nghị cho scrypt khi chỉ dùng 32 MB bộ nhớ mỗi lần tính. */
const COST = { N: 2 ** 15, r: 8, p: 3 };
const HASH_BYTES = 32;

function derive(password: string, salt: Buffer, { N, r, p }: typeof COST): Promise<Buffer> {
  const options: ScryptOptions = { N, r, p, maxmem: 256 * N * r };
  // Bộ gõ tiếng Việt khác nhau có thể tạo cùng một chữ bằng chuỗi byte khác nhau.
  const normalized = password.normalize("NFKC");
  return new Promise((resolve, reject) => {
    scrypt(normalized, salt, HASH_BYTES, options, (error, key) => (error ? reject(error) : resolve(key)));
  });
}

export async function hashPassword(password: string): Promise<StoredPassword> {
  const salt = randomBytes(16);
  const hash = await derive(password, salt, COST);
  return { ...COST, salt: salt.toString("base64"), hash: hash.toString("base64") };
}

export async function matchesPassword(password: string, stored: StoredPassword): Promise<boolean> {
  const actual = await derive(password, Buffer.from(stored.salt, "base64"), stored);
  return timingSafeEqual(actual, Buffer.from(stored.hash, "base64"));
}
