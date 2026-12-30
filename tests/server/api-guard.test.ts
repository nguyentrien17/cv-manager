import { describe, expect, it, vi } from "vitest";
import { MAX_PHOTO_BYTES } from "../../src/shared/api";
import { sampleCvVi } from "../fixtures/sample";
import { browser, errorOf, ownerBrowser, testApp } from "./api-setup";

type App = Awaited<ReturnType<typeof testApp>>["app"];

/** Mọi route có thật, lấy từ chính ứng dụng nên route thêm sau này cũng tự được kiểm tra. */
function routesOf(app: App, prefix: string) {
  const routes = app.routes
    .filter(({ method, path }) => method !== "ALL" && path.startsWith(prefix))
    .map(({ method, path }) => ({ method, path: path.replace(/:\w+/g, "x") }));
  return [...new Map(routes.map((route) => [`${route.method} ${route.path}`, route])).values()];
}

describe("trang quản trị chỉ dành cho người đã đăng nhập", () => {
  it("mọi route /api/admin đều từ chối khi không có phiên hợp lệ", async () => {
    const { app, store } = await testApp();
    const routes = routesOf(app, "/api/admin");
    expect(routes.length).toBeGreaterThanOrEqual(20);
    const { token } = await store.createSession();
    await store.endSession(token);

    for (const cookie of [undefined, "", "khong-co-that", token]) {
      const stranger = browser(app);
      if (cookie !== undefined) stranger.cookies.set("cv_session", cookie);
      for (const { method, path } of routes) {
        const error = await errorOf(await stranger.send(path, { method }));
        expect(error, `${method} ${path}`).toMatchObject({ status: 401, code: "unauthenticated" });
      }
    }
  });

  it("không đọc tệp lớn do người lạ gửi", async () => {
    const { app } = await testApp();
    let pulled = 0;
    const body = new ReadableStream({
      pull(controller) {
        controller.enqueue(new Uint8Array(64 * 1024));
        if (++pulled === 100) controller.close();
      },
    });
    const init: RequestInit & { duplex: "half" } = { method: "POST", body, duplex: "half" };
    expect((await browser(app).send("/api/admin/backup", init)).status).toBe(401);
    // Luồng dữ liệu tự nạp sẵn một khúc trước khi có ai đọc.
    expect(pulled).toBeLessThanOrEqual(1);
  });
});

describe("yêu cầu từ trang khác", () => {
  it("mọi route thay đổi dữ liệu đều từ chối, kể cả khi trình duyệt có gửi cookie", async () => {
    const { app, store } = await testApp();
    await store.createCv(sampleCvVi);
    const before = await store.listCvs();
    const writes = routesOf(app, "/api/").filter(({ method }) => method !== "GET");
    expect(writes.length).toBeGreaterThanOrEqual(12);

    const foreign: Record<string, string>[] = [
      { Origin: "https://trang-la.example" },
      { Origin: "http://localhost:5173", "Sec-Fetch-Site": "same-site" },
      { Origin: "http://localhost:3100.trang-la.example" },
      { Origin: "https://localhost:3100" },
      { Origin: "null", "Sec-Fetch-Site": "cross-site" },
      { Origin: "" },
    ];
    const owner = await ownerBrowser(app, store);
    for (const headers of foreign)
      for (const { method, path } of writes) {
        const error = await errorOf(await owner.send(path, { method, headers }));
        expect(error, `${method} ${path} ${JSON.stringify(headers)}`).toMatchObject({ status: 403, code: "forbidden_origin" });
      }
    expect(await store.listCvs()).toEqual(before);
    expect((await owner.get("/api/admin/cvs")).status).toBe(200);
  });

  it("chấp nhận khi trình duyệt xác nhận cùng trang, dù không có Origin", async () => {
    const { app, store } = await testApp();
    const owner = await ownerBrowser(app, store);
    const headers = { Origin: "", "Sec-Fetch-Site": "same-origin", "Content-Type": "application/json" };
    const response = await owner.send("/api/admin/cvs", { method: "POST", headers, body: JSON.stringify(sampleCvVi) });
    expect(response.status).toBe(201);
  });
});

describe("tên miền lạ trỏ về máy này", () => {
  const statusAt = async (app: App, origin: string) => (await browser(app, { origin }).get("/healthz")).status;

  it("chỉ mở cho máy này thì chỉ nhận tên của máy này", async () => {
    const { app } = await testApp();
    for (const own of ["http://localhost:3100", "http://127.0.0.1:3100", "http://[::1]:3100", "http://localhost:9999"])
      expect(await statusAt(app, own), own).toBe(200);
    for (const foreign of ["http://trang-la.example:3100", "http://localhost.trang-la.example", "http://127.0.0.1.nip.io"]) {
      expect(await statusAt(app, foreign), foreign).toBe(403);
      const visitor = browser(app, { origin: foreign });
      expect((await visitor.json("POST", "/api/login", { password: "x" })).status).toBe(403);
      expect(await (await visitor.get("/")).text()).toContain("http://localhost:3100/admin");
    }
  });

  it("không cản khi chủ trang cho máy khác vào hoặc đặt sau proxy", async () => {
    for (const config of [{ host: "0.0.0.0" }, { host: "192.168.1.10" }, { trustProxy: true }]) {
      const { app } = await testApp(config);
      expect(await statusAt(app, "http://cv.example.com"), JSON.stringify(config)).toBe(200);
    }
  });
});

describe("giới hạn dung lượng", () => {
  /** Thân gửi theo từng khúc, không khai trước độ dài. */
  function chunked(bytes: number): RequestInit {
    let left = bytes;
    const body = new ReadableStream({
      pull(controller) {
        const size = Math.min(left, 256 * 1024);
        if (size === 0) return controller.close();
        left -= size;
        controller.enqueue(new Uint8Array(size).fill(32));
      },
    });
    return { body, duplex: "half" } as RequestInit;
  }

  it.each([
    ["PUT", "/api/admin/profile", 1024 * 1024, "1 MB"],
    ["POST", "/api/admin/photo", MAX_PHOTO_BYTES, "5 MB"],
    ["POST", "/api/admin/backup", 40 * 1024 * 1024, "40 MB"],
  ])("%s %s nhận tối đa %i byte", async (method, path, limit, label) => {
    const { app, store } = await testApp();
    const owner = await ownerBrowser(app, store);
    const declared = { method, headers: { "Content-Length": String(limit + 1) }, body: "x" };
    const tooLarge = [declared, { method, ...chunked(limit + 1) }];
    for (const init of tooLarge) {
      const error = await errorOf(await owner.send(path, init));
      expect(error).toMatchObject({ status: 413, code: "too_large" });
      expect(error.message).toContain(label);
    }
    // Vừa đúng giới hạn thì qua bước này và chỉ bị chê nội dung.
    const status = (await owner.send(path, { method, ...chunked(limit) })).status;
    expect([415, 422]).toContain(status);
  });
});

describe("mọi câu trả lời của API", () => {
  it("không được lưu đệm và không bị đoán kiểu, kể cả câu báo lỗi", async () => {
    const { app, store } = await testApp();
    const owner = await ownerBrowser(app, store);
    const responses = [
      await owner.get("/api/session"),
      await owner.get("/api/admin/cvs"),
      await owner.get("/api/admin/backup"),
      await owner.get("/api/khong-co"),
      await browser(app).get("/api/admin/cvs"),
      await owner.send("/api/admin/cvs", { method: "POST", headers: { Origin: "https://trang-la.example" } }),
      await owner.json("POST", "/api/admin/cvs", {}),
    ];
    expect(responses.map(({ status }) => status)).toEqual([200, 200, 200, 404, 401, 403, 422]);
    for (const { headers } of responses) {
      expect(headers.get("Cache-Control")).toBe("no-store");
      expect(headers.get("X-Content-Type-Options")).toBe("nosniff");
      expect(headers.get("Content-Type")).toMatch(/^application\/json/);
    }
  });

  it("lỗi ngoài dự kiến: máy chủ ghi lại chi tiết, người dùng chỉ thấy câu chung", async () => {
    const { app, store } = await testApp();
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(store, "listCvs").mockRejectedValue(new Error("SQLITE_IOERR ở D:/bi-mat/cv.db"));
    const response = await (await ownerBrowser(app, store)).get("/api/admin/cvs");
    const text = await response.text();
    expect(response.status).toBe(500);
    expect(JSON.parse(text).error.code).toBe("internal");
    expect(text).not.toMatch(/SQLITE|bi-mat|\.ts/);
    expect(log.mock.calls.flat().join(" ")).toContain("SQLITE_IOERR");
    log.mockRestore();
  });
});
