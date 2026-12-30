import { describe, expect, it, vi } from "vitest";
import type { Config } from "../../src/server/config";
import type { SessionInfo } from "../../src/shared/api";
import { browser, errorOf, ownerBrowser, testApp } from "./api-setup";

type Visitor = ReturnType<typeof browser>;

const PASSWORD = "mat-khau-thu-nghiem";

async function appWithPassword() {
  const setup = await testApp();
  await setup.store.setPassword(PASSWORD);
  return setup;
}

/** Bỏ qua phép băm cố ý chạy chậm, cho những kiểm thử chỉ quan tâm nó được gọi mấy lần. */
async function appWithInstantCheck(config: Partial<Config> = {}) {
  const setup = await testApp(config);
  vi.spyOn(setup.store, "hasPassword").mockResolvedValue(true);
  const verify = vi.spyOn(setup.store, "verifyPassword").mockImplementation(async (password) => password === PASSWORD);
  return { ...setup, verify };
}

const login = (visitor: Visitor, password: string) => visitor.json("POST", "/api/login", { password });
const session = async (visitor: Visitor) => (await (await visitor.get("/api/session")).json()) as SessionInfo;

describe("đăng nhập", () => {
  it("chưa đặt mật khẩu thì chỉ cách đặt, và không mật khẩu nào vào được", async () => {
    const { app } = await testApp();
    const visitor = browser(app);
    expect(await session(visitor)).toEqual({ authenticated: false, passwordSet: false });
    const error = await errorOf(await login(visitor, ""));
    expect(error).toMatchObject({ status: 409, code: "password_not_set" });
    expect(error.message).toContain("npm run password");
  });

  it("đúng mật khẩu thì vào được, đăng xuất thì cookie cũ cũng vô dụng", async () => {
    const { app } = await appWithPassword();
    const owner = browser(app);
    expect(await errorOf(await login(owner, "sai-mat-khau"))).toMatchObject({ status: 401, code: "bad_password" });
    expect(owner.cookies.size).toBe(0);
    expect((await owner.get("/api/admin/cvs")).status).toBe(401);

    expect((await login(owner, PASSWORD)).status).toBe(200);
    expect(await session(owner)).toEqual({ authenticated: true, passwordSet: true });
    expect((await owner.get("/api/admin/cvs")).status).toBe(200);

    const thief = browser(app);
    for (const [name, value] of owner.cookies) thief.cookies.set(name, value);
    expect((await owner.send("/api/logout", { method: "POST" })).status).toBe(204);
    expect(owner.cookies.size).toBe(0);
    expect((await thief.get("/api/admin/cvs")).status).toBe(401);
  });

  it.each<{
    name: string;
    config?: Partial<Config>;
    headers?: Record<string, string>;
    origin?: string;
    secure: boolean;
  }>([
    { name: "http", secure: false },
    { name: "https", origin: "https://localhost:3100", secure: true },
    {
      name: "https qua proxy tin cậy",
      config: { trustProxy: true },
      headers: { "x-forwarded-proto": "https", origin: "https://cv.example.com" },
      origin: "http://cv.example.com",
      secure: true,
    },
    { name: "tự khai https khi không có proxy", headers: { "x-forwarded-proto": "https" }, secure: false },
  ])("cookie an toàn: $name", async ({ config, headers, origin, secure }) => {
    const { app } = await appWithInstantCheck(config);
    const response = await browser(app, { headers, origin }).json("POST", "/api/login", { password: PASSWORD });
    const [cookie, ...others] = response.headers.getSetCookie();
    expect(others).toEqual([]);
    expect(cookie).toMatch(/^cv_session=[\w-]{43}; /);
    const flags = cookie.split("; ").slice(1);
    expect(flags).toEqual(expect.arrayContaining(["Path=/", "HttpOnly", "SameSite=Strict"]));
    expect(flags.includes("Secure")).toBe(secure);
    expect(cookie).not.toContain("Domain");
  });
});

describe("chặn dò mật khẩu", () => {
  it("sau 8 lần sai thì mật khẩu đúng cũng phải chờ, máy khác vẫn đăng nhập được", async () => {
    const { app, verify } = await appWithInstantCheck();
    const guesser = browser(app, { address: "10.0.0.5" });
    // Gửi dồn cùng lúc: nếu chỉ đếm sau khi kiểm tra xong thì cả 12 lần đều lọt.
    const statuses = await Promise.all(Array.from({ length: 12 }, async () => (await login(guesser, "sai")).status));
    expect(statuses.filter((status) => status === 429)).toHaveLength(4);
    expect(verify).toHaveBeenCalledTimes(8);

    const response = await login(guesser, PASSWORD);
    const seconds = Number(response.headers.get("Retry-After"));
    expect(seconds).toBeGreaterThan(14 * 60);
    expect(await errorOf(response)).toMatchObject({ status: 429, code: "rate_limited", retryAfterSeconds: seconds });
    expect((await login(browser(app, { address: "10.0.0.6" }), PASSWORD)).status).toBe(200);
  });

  it.each([
    { name: "không có proxy", trustProxy: false, forwardedFor: (n: number) => `1.1.1.${n}`, checked: 8 },
    // Proxy ghi thêm địa chỉ thật vào cuối phần người gửi tự khai.
    { name: "sau proxy", trustProxy: true, forwardedFor: (n: number) => `1.1.1.${n}, 203.0.113.7`, checked: 8 },
    { name: "sau proxy, người gửi khác nhau", trustProxy: true, forwardedFor: (n: number) => `203.0.113.${n}`, checked: 10 },
  ])("khai địa chỉ giả không lách được: $name", async ({ trustProxy, forwardedFor, checked }) => {
    const { app, verify } = await appWithInstantCheck({ trustProxy });
    for (let n = 0; n < 10; n++)
      await login(browser(app, { address: "10.0.0.5", headers: { "x-forwarded-for": forwardedFor(n) } }), "sai");
    expect(verify).toHaveBeenCalledTimes(checked);
  });
});

describe("đổi mật khẩu", () => {
  const change = (owner: Visitor, current: string, next: string) =>
    owner.json("POST", "/api/admin/password", { current, next });

  it("người vừa đổi vẫn đăng nhập, mọi nơi khác bị đăng xuất", async () => {
    const { app, store } = await appWithPassword();
    const owner = await ownerBrowser(app, store);
    const elsewhere = await ownerBrowser(app, store);
    expect((await change(owner, PASSWORD, "mat-khau-moi-hon")).status).toBe(200);
    expect((await owner.get("/api/admin/cvs")).status).toBe(200);
    expect((await elsewhere.get("/api/admin/cvs")).status).toBe(401);
    expect((await login(browser(app), PASSWORD)).status).toBe(401);
    expect((await login(browser(app), "mat-khau-moi-hon")).status).toBe(200);
  });

  it("sai mật khẩu hiện tại hoặc mật khẩu mới quá ngắn thì không đổi gì", async () => {
    const { app, store } = await appWithPassword();
    const owner = await ownerBrowser(app, store);
    expect(await errorOf(await change(owner, "sai", "mat-khau-moi-hon"))).toMatchObject({ code: "bad_password" });
    const tooShort = await errorOf(await change(owner, PASSWORD, "ngan"));
    expect(tooShort).toMatchObject({ code: "invalid", fields: [{ path: "next", message: "Cần ít nhất 10 ký tự" }] });
    expect(await store.verifyPassword(PASSWORD)).toBe(true);
    expect((await owner.get("/api/admin/cvs")).status).toBe(200);
  });

  it("có phiên lấy trộm cũng không dò được mật khẩu hiện tại", async () => {
    const { app, store, verify } = await appWithInstantCheck();
    const thief = await ownerBrowser(app, store);
    for (let n = 0; n < 9; n++) await change(thief, "sai", "mat-khau-moi-hon");
    expect(verify).toHaveBeenCalledTimes(8);
  });
});
