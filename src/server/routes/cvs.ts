import { Hono } from "hono";
import { z } from "zod";
import { renderA4Html } from "../../cv/render/html";
import { cvInputSchema, LANGS } from "../../cv/schema";
import type { CvList, VersionList } from "../../shared/api";
import { AppError } from "../errors";
import { embeddedFontCss } from "../fonts";
import { type AppEnv, type Deps, readJson, sendFile, visiblePhoto } from "../http";
import { A4_CSP } from "../security";

const updateSchema = cvInputSchema.extend({ version: z.number().int().positive() });
const duplicateSchema = z.object({ translateTo: z.enum(LANGS).optional() });

/** /api/admin/cvs */
export function cvRoutes({ store, pdf }: Deps) {
  const app = new Hono<AppEnv>();

  async function requireCv(id: string) {
    const cv = await store.getCv(id);
    if (!cv) throw new AppError("not_found", "CV này không còn tồn tại. Tải lại trang để xem danh sách mới nhất.");
    return cv;
  }

  app.get("/", async (c) => c.json<CvList>({ items: await store.listCvs() }));
  app.post("/", async (c) => c.json(await store.createCv(await readJson(c, cvInputSchema)), 201));

  app.get("/:id", async (c) => c.json(await requireCv(c.req.param("id"))));
  app.put("/:id", async (c) => c.json(await store.updateCv(c.req.param("id"), await readJson(c, updateSchema))));
  app.delete("/:id", async (c) => c.json(await store.trashCv(c.req.param("id"))));

  app.post("/:id/duplicate", async (c) => {
    const options = await readJson(c, duplicateSchema);
    return c.json(await store.duplicateCv(c.req.param("id"), options), 201);
  });
  app.post("/:id/restore", async (c) => c.json(await store.restoreCv(c.req.param("id"))));
  app.delete("/:id/permanent", async (c) => {
    await store.deleteCvForever(c.req.param("id"));
    return c.body(null, 204);
  });

  app.get("/:id/versions", async (c) => {
    const { id } = await requireCv(c.req.param("id"));
    return c.json<VersionList>({ items: await store.listVersions(id) });
  });
  app.get("/:id/versions/:versionId", async (c) => {
    const version = await store.getVersion(c.req.param("id"), c.req.param("versionId"));
    if (!version) throw new AppError("not_found", "Bản lưu này không còn. Tải lại danh sách lịch sử rồi chọn bản khác.");
    return c.json(version);
  });

  app.get("/:id/pdf", async (c) => {
    const cv = await requireCv(c.req.param("id"));
    const profile = await store.getProfile();
    const photo = await visiblePhoto(store, profile, cv.content, "pdf");
    const { bytes, fileName } = await pdf.cvPdf({ profile, cv, surface: "pdf", photo });
    return sendFile(c, bytes, "application/pdf", `attachment; filename="${fileName}"`);
  });

  /** Bản A4 để tự in khi máy không có Chrome hoặc Edge. */
  app.get("/:id/a4", async (c) => {
    const cv = await requireCv(c.req.param("id"));
    const profile = await store.getProfile();
    const photo = await visiblePhoto(store, profile, cv.content, "pdf");
    c.header("Content-Security-Policy", A4_CSP);
    return c.html(
      renderA4Html({
        profile,
        cv,
        surface: "pdf",
        photoUrl: photo && `data:${photo.mime};base64,${Buffer.from(photo.bytes).toString("base64")}`,
        fontCss: embeddedFontCss(cv.content.theme.font),
      }),
    );
  });

  return app;
}
