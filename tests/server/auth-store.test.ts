import { afterEach, describe, expect, it, vi } from "vitest";
import { createLoginLimiter } from "../../src/server/limiter";
import { rawDatabase, rejection, tempDir, tempStore } from "./store-setup";

const PASSWORD = "Mật khẩu rất dài";
const DAY = 24 * 60 * 60 * 1000;
const MINUTE = 60 * 1000;

afterEach(() => void vi.useRealTimers());

function setClock(now: number) {
  vi.useFakeTimers({ toFake: ["Date"], now });
}

describe("mật khẩu", () => {
  it("chỉ nhận đúng mật khẩu, và chưa đặt thì không mật khẩu nào đúng", async () => {
    const store = await tempStore();
    expect(await store.hasPassword()).toBe(false);
    expect(await store.verifyPassword("")).toBe(false);
    await store.setPassword(PASSWORD);
    expect(await store.hasPassword()).toBe(true);
    expect(await store.verifyPassword(PASSWORD)).toBe(true);
    for (const wrong of ["", PASSWORD.toLowerCase(), `${PASSWORD} `, PASSWORD.slice(0, -1)])
      expect(await store.verifyPassword(wrong)).toBe(false);
  });

  it("cùng một chữ gõ bằng bộ gõ khác vẫn đăng nhập được", async () => {
    const store = await tempStore();
    await store.setPassword(PASSWORD.normalize("NFD"));
    expect(await store.verifyPassword(PASSWORD.normalize("NFC"))).toBe(true);
  });

  it("từ chối mật khẩu quá ngắn và giữ mật khẩu cũ", async () => {
    const store = await tempStore();
    await store.setPassword(PASSWORD);
    await rejection(store.setPassword("ngan-qua"), "invalid");
    expect(await store.verifyPassword(PASSWORD)).toBe(true);
  });

  it("tệp dữ liệu không chứa mật khẩu hay mã phiên, và hai lần đặt cho hai mã băm khác nhau", async () => {
    const dir = tempDir();
    const store = await tempStore(dir);
    const raw = rawDatabase(dir);
    const stored = async () => (await raw.execute("SELECT value FROM meta WHERE key = 'password'")).rows[0].value;

    await store.setPassword(PASSWORD);
    const first = await stored();
    await store.setPassword(PASSWORD);
    expect(await stored()).not.toBe(first);
    expect(String(first)).not.toContain(PASSWORD);

    const { token } = await store.createSession();
    const { rows } = await raw.execute("SELECT * FROM sessions");
    expect(rows).toHaveLength(1);
    expect(JSON.stringify(rows)).not.toContain(token);
  });
});

describe("phiên đăng nhập", () => {
  it("chỉ mã vừa cấp mới dùng được, và đăng xuất là mất hiệu lực", async () => {
    const store = await tempStore();
    const mine = await store.createSession();
    const other = await store.createSession();
    expect(mine.token).toHaveLength(43);
    expect(await store.checkSession(mine.token)).toBe(true);
    for (const wrong of ["", "x", mine.token.slice(1), `${mine.token}x`]) expect(await store.checkSession(wrong)).toBe(false);
    await store.endSession(mine.token);
    expect(await store.checkSession(mine.token)).toBe(false);
    expect(await store.checkSession(other.token)).toBe(true);
  });

  it("đổi mật khẩu thì mọi phiên cũ hết hiệu lực", async () => {
    const store = await tempStore();
    const { token } = await store.createSession();
    await store.setPassword(PASSWORD);
    expect(await store.checkSession(token)).toBe(false);
  });

  it("hết hạn sau 14 ngày và được dọn khỏi dữ liệu", async () => {
    const dir = tempDir();
    const store = await tempStore(dir);
    const start = Date.now();
    setClock(start);
    const { token, expiresAt } = await store.createSession();
    expect(expiresAt).toBe(start + 14 * DAY);
    setClock(start + 14 * DAY - 1);
    expect(await store.checkSession(token)).toBe(true);
    setClock(start + 14 * DAY);
    expect(await store.checkSession(token)).toBe(false);
    await store.createSession();
    expect((await rawDatabase(dir).execute("SELECT * FROM sessions")).rows).toHaveLength(1);
  });
});

describe("giới hạn số lần nhập sai", () => {
  /** Thử `times` lần sai từ một địa chỉ, trả về số lần được phép kiểm tra mật khẩu. */
  function tryWrong(limiter: ReturnType<typeof createLoginLimiter>, client: string, times: number) {
    let allowed = 0;
    for (let i = 0; i < times; i++) {
      try {
        limiter.attempt(client);
        allowed++;
      } catch {
        // Bị chặn: không tính.
      }
    }
    return allowed;
  }

  it("mỗi địa chỉ sai tối đa 8 lần trong 15 phút, địa chỉ khác không bị vạ lây", async () => {
    const start = Date.now();
    setClock(start);
    const limiter = createLoginLimiter();
    expect(tryWrong(limiter, "a", 5)).toBe(5);
    setClock(start + 5 * MINUTE);
    expect(tryWrong(limiter, "a", 5)).toBe(3);
    const error = await rejection(Promise.resolve().then(() => limiter.attempt("a")), "rate_limited");
    // Lần sai đầu tiên hết tính sau 10 phút nữa.
    expect(error.retryAfterSeconds).toBe(600);
    expect(error.message).toContain("10 phút");
    expect(tryWrong(limiter, "b", 1)).toBe(1);

    setClock(start + 15 * MINUTE);
    expect(tryWrong(limiter, "a", 8)).toBe(5);
  });

  it("nhập đúng thì xoá số lần sai trước đó của chính địa chỉ đó", () => {
    const limiter = createLoginLimiter();
    tryWrong(limiter, "a", 7);
    tryWrong(limiter, "b", 7);
    limiter.attempt("a")();
    expect(tryWrong(limiter, "a", 20)).toBe(8);
    expect(tryWrong(limiter, "b", 20)).toBe(1);
  });

  it("dò từ nhiều địa chỉ vẫn bị chặn ở 60 lần", () => {
    const limiter = createLoginLimiter();
    let allowed = 0;
    for (let n = 0; n < 100; n++) allowed += tryWrong(limiter, `may-${n}`, 1);
    expect(allowed).toBe(60);
  });
});
