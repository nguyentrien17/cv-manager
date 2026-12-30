import { Hono } from "hono";
import { z } from "zod";
import type { SessionInfo } from "../../shared/api";
import { AppError } from "../errors";
import { type AppEnv, type Deps, readJson } from "../http";
import type { LoginLimiter } from "../limiter";
import { clientAddress, endSession, hasSession, startSession } from "../security";

const loginSchema = z.object({ password: z.string() });

/** Các đường dẫn dùng được khi chưa đăng nhập. */
export function sessionRoutes(deps: Deps, limiter: LoginLimiter) {
  const { store, config } = deps;
  const app = new Hono<AppEnv>();

  app.get("/session", async (c) => {
    const info: SessionInfo = { authenticated: await hasSession(c, store), passwordSet: await store.hasPassword() };
    return c.json(info);
  });

  app.post("/login", async (c) => {
    const { password } = await readJson(c, loginSchema);
    if (!(await store.hasPassword()))
      throw new AppError(
        "password_not_set",
        "Chưa đặt mật khẩu quản trị. Mở cửa sổ lệnh ở thư mục ứng dụng, chạy npm run password rồi đăng nhập lại.",
      );
    const succeed = limiter.attempt(clientAddress(c, config));
    if (!(await store.verifyPassword(password))) throw new AppError("bad_password", "Mật khẩu chưa đúng.");
    succeed();
    await startSession(c, deps);
    return c.json({ ok: true });
  });

  app.post("/logout", async (c) => {
    await endSession(c, deps);
    return c.body(null, 204);
  });

  return app;
}
