import { readFile } from "node:fs/promises";
import path from "node:path";
import { type Context, Hono } from "hono";
import { getMimeType } from "hono/utils/mime";
import { FONTS } from "../../cv/schema";
import { fontFaceCss, fontFilePath } from "../fonts";
import { type AppEnv, type Deps, fontHref, messagePage, sendFile } from "../http";
import { ADMIN_CSP } from "../security";

const IMMUTABLE = "public, max-age=31536000, immutable";

/** Tệp tĩnh: phông chữ, biểu tượng và bản dựng của trang quản trị. */
export function fileRoutes({ config }: Deps) {
  const app = new Hono<AppEnv>();

  async function send(c: Context, file: string, cacheControl: string) {
    const bytes = await readFile(file).catch((error: NodeJS.ErrnoException) => {
      if (error.code === "ENOENT") return null;
      throw error;
    });
    if (!bytes) return null;
    c.header("Cache-Control", cacheControl);
    return sendFile(c, bytes, getMimeType(file) ?? "application/octet-stream");
  }

  app.get("/healthz", (c) => {
    c.header("Cache-Control", "no-store");
    return c.json({ ok: true, app: "cv-manager" });
  });
  app.get("/robots.txt", (c) => c.text("User-agent: *\nDisallow: /admin\nDisallow: /api\n"));
  app.get(
    "/favicon.svg",
    async (c) => (await send(c, path.join(config.publicDir, "favicon.svg"), "public, max-age=86400")) ?? c.notFound(),
  );

  app.get("/fonts/:name{[\\w-]+\\.css}", (c) => {
    const font = FONTS.find((id) => `${id}.css` === c.req.param("name"));
    if (!font) return c.notFound();
    c.header("Cache-Control", "public, max-age=3600");
    c.header("Content-Type", "text/css; charset=utf-8");
    return c.body(fontFaceCss(font, fontHref));
  });
  app.get("/fonts/:name{[\\w-]+\\.woff2}", async (c) => {
    // fontFilePath chỉ nhận tên có trong danh sách nên không dò được tệp khác trên máy.
    const file = fontFilePath(c.req.param("name"));
    return (file && (await send(c, file, IMMUTABLE))) || c.notFound();
  });

  // Tên tệp có phần băm nên đổi nội dung là đổi tên, trình duyệt giữ bao lâu cũng được.
  app.get("/admin/assets/:name{\\w[\\w.-]*}", async (c) => {
    const file = path.join(config.adminDir, "assets", c.req.param("name"));
    return (await send(c, file, IMMUTABLE)) ?? c.notFound();
  });
  app.get("/admin/*", async (c) => {
    // Địa chỉ có đuôi tệp là tệp bị thiếu; trả về trang quản trị cho nó chỉ làm lỗi khó hiểu hơn.
    if (path.posix.extname(c.req.path)) return c.notFound();
    const page = await send(c, path.join(config.adminDir, "index.html"), "no-cache");
    if (page) {
      page.headers.set("Content-Security-Policy", ADMIN_CSP);
      return page;
    }
    return messagePage(
      c,
      503,
      "Chưa có bản dựng của trang quản trị",
      "Mở cửa sổ lệnh ở thư mục ứng dụng, chạy npm run build, đợi chạy xong rồi tải lại trang này.",
    );
  });

  return app;
}
