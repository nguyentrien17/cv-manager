import { Hono } from "hono";
import { AppError } from "./errors";
import { type AppEnv, type Deps, messagePage } from "./http";
import { createLoginLimiter } from "./limiter";
import { adminRoutes } from "./routes/admin";
import { cvRoutes } from "./routes/cvs";
import { fileRoutes } from "./routes/files";
import { publicRoutes } from "./routes/public";
import { sessionRoutes } from "./routes/session";
import { limitBody, localNamesOnly, noStore, requireSession, sameOriginWrites, securityHeaders } from "./security";

export function createApp(deps: Deps) {
  const { store, config } = deps;
  const app = new Hono<AppEnv>();
  const limiter = createLoginLimiter();

  app.use(securityHeaders, localNamesOnly(config));
  app.use("/api/*", noStore, sameOriginWrites(config));
  // Đứng trước mọi route quản trị, nên route thêm sau này cũng tự động cần đăng nhập.
  app.use("/api/admin/*", requireSession(store));
  // Sau bước kiểm tra phiên: người lạ không bắt được máy chủ đọc 40 MB vào bộ nhớ.
  app.use("/api/*", limitBody);

  app.route("/api", sessionRoutes(deps, limiter));
  app.route("/api/admin/cvs", cvRoutes(deps));
  app.route("/api/admin", adminRoutes(deps, limiter));
  app.route("/", publicRoutes(deps));
  app.route("/", fileRoutes(deps));

  app.notFound((c) => {
    if (c.req.path.startsWith("/api/"))
      return c.json(new AppError("not_found", "Không có địa chỉ này trên máy chủ.").toBody(), 404);
    return messagePage(
      c,
      404,
      "Không tìm thấy trang này",
      "Liên kết có thể đã thay đổi hoặc không còn được chia sẻ. Hãy kiểm tra lại địa chỉ, hoặc hỏi người đã gửi cho bạn.",
    );
  });

  app.onError((error, c) => {
    if (!(error instanceof AppError)) console.error(`${c.req.method} ${c.req.path}`, error);
    if (!c.req.path.startsWith("/api/"))
      return messagePage(
        c,
        error instanceof AppError && error.code === "no_browser" ? 503 : 500,
        "Tạm thời chưa mở được trang này",
        "Máy chủ đang gặp trục trặc. Hãy thử lại sau ít phút.",
      );
    const known =
      error instanceof AppError
        ? error
        : new AppError("internal", "Máy chủ gặp lỗi ngoài dự kiến. Hãy thử lại; chi tiết được ghi ở cửa sổ đang chạy ứng dụng.");
    if (known.retryAfterSeconds) c.header("Retry-After", String(known.retryAfterSeconds));
    return c.json(known.toBody(), known.status);
  });

  return app;
}
