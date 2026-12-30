import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { FONTS } from "../../src/cv/schema";
import { browser, testApp } from "./api-setup";
import { tempDir } from "./store-setup";

const IMMUTABLE = "public, max-age=31536000, immutable";

/** Ứng dụng với một bản dựng trang quản trị giả, cạnh một tệp không được phép lộ ra. */
async function appWithBuild() {
  const root = tempDir();
  const adminDir = path.join(root, "admin");
  mkdirSync(path.join(adminDir, "assets"), { recursive: true });
  writeFileSync(path.join(root, "bi-mat.txt"), "BI-MAT");
  writeFileSync(path.join(root, "bi-mat.woff2"), "BI-MAT");
  writeFileSync(path.join(adminDir, "index.html"), "<!DOCTYPE html><title>Quản lý CV</title>");
  writeFileSync(path.join(adminDir, "assets", "index-Ab_1.c2.js"), "export {}");
  writeFileSync(path.join(adminDir, "assets", "index-Ab_1.css"), "a{}");
  const { app } = await testApp({ adminDir });
  return browser(app);
}

describe("trang quản trị đã dựng", () => {
  it("mọi địa chỉ trang trả về index.html, luôn hỏi lại bản mới", async () => {
    const visitor = await appWithBuild();
    for (const address of ["/admin", "/admin/", "/admin/login", "/admin/cvs/abc-123/edit"]) {
      const response = await visitor.get(address);
      expect(response.status, address).toBe(200);
      expect(await response.text()).toContain("Quản lý CV");
      expect(response.headers.get("Content-Type")).toMatch(/^text\/html/);
      expect(response.headers.get("Cache-Control")).toBe("no-cache");
      const policy = response.headers.get("Content-Security-Policy");
      expect(policy).toContain("default-src 'self'");
      expect(policy).toContain("frame-ancestors 'none'");
      expect(policy).not.toMatch(/script-src|unsafe-eval/);
    }
  });

  it("tệp có phần băm được giữ lâu dài, tệp thiếu là 404 chứ không phải trang quản trị", async () => {
    const visitor = await appWithBuild();
    const script = await visitor.get("/admin/assets/index-Ab_1.c2.js");
    expect(script.headers.get("Content-Type")).toMatch(/javascript/);
    expect(script.headers.get("Cache-Control")).toBe(IMMUTABLE);
    expect((await visitor.get("/admin/assets/index-Ab_1.css")).headers.get("Content-Type")).toMatch(/^text\/css/);
    for (const missing of ["/admin/assets/index-cu.js", "/admin/favicon.ico", "/admin/a.js.map"]) {
      const response = await visitor.get(missing);
      expect(response.status, missing).toBe(404);
      expect(await response.text()).not.toContain("Quản lý CV");
    }
  });

  it("chưa dựng thì chỉ cách dựng", async () => {
    const { app } = await testApp({ adminDir: path.join(tempDir(), "khong-co") });
    const response = await browser(app).get("/admin");
    expect(response.status).toBe(503);
    expect(await response.text()).toContain("npm run build");
  });
});

describe("không đọc được tệp ngoài danh sách", () => {
  it.each([
    "/admin/assets/..%2f..%2fbi-mat.txt",
    "/admin/assets/%2e%2e%2f%2e%2e%2fbi-mat.txt",
    "/admin/assets/..%5c..%5cbi-mat.txt",
    "/admin/assets/../../bi-mat.txt",
    "/admin/..%2fbi-mat.txt",
    "/fonts/..%2f..%2fbi-mat.woff2",
    "/fonts/..%5c..%5cbi-mat.woff2",
    "/fonts/package.json",
    "/fonts/khong-co.woff2",
    "/fonts/khong-co.css",
    "/data/cv.db",
    "/package.json",
    "/src/server/app.ts",
  ])("%s", async (address) => {
    const visitor = await appWithBuild();
    const response = await visitor.get(address);
    expect(response.status).toBe(404);
    expect(await response.text()).not.toMatch(/BI-MAT|"dependencies"|import /);
  });
});

describe("phông chữ và tệp chung", () => {
  it.each(FONTS)("mọi tệp mà phông %s cần đều tải được", async (font) => {
    const visitor = await appWithBuild();
    const sheet = await visitor.get(`/fonts/${font}.css`);
    expect(sheet.headers.get("Content-Type")).toMatch(/^text\/css/);
    const files = [...(await sheet.text()).matchAll(/url\("([^"]+)"\)/g)].map(([, href]) => href);
    expect(files.length).toBeGreaterThanOrEqual(8);
    for (const file of files) {
      const response = await visitor.get(file);
      expect(response.status, file).toBe(200);
      expect(response.headers.get("Content-Type")).toBe("font/woff2");
      expect(response.headers.get("Cache-Control")).toBe(IMMUTABLE);
      expect(Buffer.from(await response.arrayBuffer()).toString("latin1", 0, 4)).toBe("wOF2");
    }
  });

  it("robots.txt chỉ chặn phần quản trị, vì trang CV tự báo noindex", async () => {
    const visitor = await appWithBuild();
    const lines = (await (await visitor.get("/robots.txt")).text()).trim().split("\n");
    expect(lines).toEqual(["User-agent: *", "Disallow: /admin", "Disallow: /api"]);
  });

  it("biểu tượng và địa chỉ báo còn sống", async () => {
    const visitor = await appWithBuild();
    const icon = await visitor.get("/favicon.svg");
    expect(icon.headers.get("Content-Type")).toMatch(/^image\/svg\+xml/);
    expect(icon.headers.get("Content-Security-Policy")).toContain("default-src 'none'");
    const health = await visitor.get("/healthz");
    expect(await health.json()).toEqual({ ok: true, app: "cv-manager" });
    expect(health.headers.get("Cache-Control")).toBe("no-store");
  });
});
