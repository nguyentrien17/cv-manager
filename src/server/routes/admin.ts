import { type Zippable, zipSync } from "fflate";
import { type Context, Hono } from "hono";
import { z } from "zod";
import { profileSchema } from "../../cv/schema";
import {
  type BackupFile,
  MIN_PASSWORD_LENGTH,
  type PhotoUploaded,
  type Settings,
  type SettingsInfo,
} from "../../shared/api";
import { backupName } from "../auto-backup";
import { AppError } from "../errors";
import { type AppEnv, type Deps, readJson, sendFile } from "../http";
import type { LoginLimiter } from "../limiter";
import { sniffImage } from "../photo";
import { clientAddress, startSession } from "../security";
import { buildSite } from "../site";
import { settingsSchema } from "../validation";

const passwordSchema = z.object({ current: z.string(), next: z.string().min(MIN_PASSWORD_LENGTH) });

/** /api/admin, trừ phần CV. */
export function adminRoutes(deps: Deps, limiter: LoginLimiter) {
  const { store, pdf, config } = deps;
  const app = new Hono<AppEnv>();

  app.get("/profile", async (c) => c.json(await store.getProfile()));
  app.put("/profile", async (c) => c.json(await store.saveProfile(await readJson(c, profileSchema))));

  app.post("/photo", async (c) => {
    const bytes = await c.req.bytes();
    const mime = sniffImage(bytes);
    if (!mime) throw new AppError("unsupported_image", "Tệp này không phải ảnh PNG, JPEG hoặc WebP. Hãy chọn ảnh khác.");
    return c.json<PhotoUploaded>({ photoId: await store.savePhoto(bytes, mime) }, 201);
  });
  app.get("/photo/:id", async (c) => {
    const photo = await store.getPhoto(c.req.param("id"));
    if (!photo) throw new AppError("not_found", "Không tìm thấy ảnh này.");
    return sendFile(c, photo.bytes, photo.mime);
  });

  const settingsInfo = (c: Context, settings: Settings) =>
    c.json<SettingsInfo>({ ...settings, browser: pdf.browserInfo(), dataDir: config.dataDir });
  app.get("/settings", async (c) => settingsInfo(c, await store.getSettings()));
  app.put("/settings", async (c) => settingsInfo(c, await store.saveSettings(await readJson(c, settingsSchema))));

  app.post("/password", async (c) => {
    const { current, next } = await readJson(c, passwordSchema);
    const succeed = limiter.attempt(clientAddress(c, config));
    if (!(await store.verifyPassword(current))) throw new AppError("bad_password", "Mật khẩu hiện tại chưa đúng.");
    succeed();
    await store.setPassword(next);
    // Đổi mật khẩu huỷ mọi phiên; cấp phiên mới để người vừa đổi không bị đẩy ra trang đăng nhập.
    await startSession(c, deps);
    return c.json({ ok: true });
  });

  app.get("/backup", async (c) => {
    c.header("Content-Disposition", `attachment; filename="${backupName("cv-manager")}"`);
    return c.json(await store.exportBackup());
  });
  app.post("/backup", async (c) => {
    // Chưa kiểm tra gì ở đây: restoreBackup tự kiểm tra toàn bộ tệp trước khi ghi.
    const backup = await readJson(c, z.custom<BackupFile>());
    return c.json(await store.restoreBackup(backup));
  });

  app.post("/export", async (c) => {
    const entries: Zippable = {};
    for (const { path, bytes } of await buildSite({ store, pdf })) entries[path] = bytes;
    return sendFile(c, zipSync(entries), "application/zip", 'attachment; filename="trang-cv.zip"');
  });

  return app;
}
