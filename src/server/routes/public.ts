import { type Context, Hono } from "hono";
import { isPublic, publicTranslations } from "../../cv/publish";
import { renderWebHtml } from "../../cv/render/html";
import type { CvRecord } from "../../cv/schema";
import { pdfFileName } from "../../cv/text";
import { fontFaceCss } from "../fonts";
import { type AppEnv, type Deps, fontHref, messagePage, sendFile, visiblePhoto, withoutPrivateData } from "../http";
import { hasSession } from "../security";

/** Trang cho nhà tuyển dụng. */
export function publicRoutes({ store, pdf }: Deps) {
  const app = new Hono<AppEnv>();

  /**
   * CV mà người đang xem được mở. Trả về null cho cả ba trường hợp không có, đã xoá và còn là bản nháp,
   * để người ngoài không phân biệt được. Chủ trang đang đăng nhập thì xem được bản nháp của mình.
   */
  async function openCv(c: Context<AppEnv>): Promise<CvRecord | null> {
    const cv = await store.getCvBySlug(c.req.param("slug") ?? "");
    if (!cv) return null;
    if (!isPublic(cv)) {
      if (!(await hasSession(c, store))) return null;
      c.header("Cache-Control", "no-store");
    } else c.header("Cache-Control", "no-cache");
    if (!(isPublic(cv) && cv.indexable)) c.header("X-Robots-Tag", "noindex");
    return cv;
  }

  app.get("/", async (c) => {
    const { defaultCvId } = await store.getSettings();
    const cv = defaultCvId ? await store.getCv(defaultCvId) : null;
    if (cv && isPublic(cv)) {
      c.header("Cache-Control", "no-store");
      return c.redirect(`/cv/${cv.slug}`);
    }
    return messagePage(
      c,
      200,
      "Chưa có trang chính",
      "Hãy mở đúng liên kết bạn nhận được. Nếu đây là trang của bạn, hãy chọn CV mặc định trong phần Cài đặt của trang quản trị.",
    );
  });

  app.get("/cv/:slug", async (c) => {
    const cv = await openCv(c);
    if (!cv) return c.notFound();
    const [profile, { publicBaseUrl }, all] = await Promise.all([
      store.getProfile(),
      store.getSettings(),
      store.listCvs(),
    ]);
    const photo = await visiblePhoto(store, profile, cv.content, "web");
    const translations = publicTranslations(all, cv);
    const address = (item: CvRecord) => `${publicBaseUrl}/cv/${item.slug}`;
    return c.html(
      renderWebHtml({
        ...withoutPrivateData(profile, cv),
        photoUrl: photo && `/cv/${cv.slug}/photo?v=${photo.id}`,
        fontCss: fontFaceCss(cv.content.theme.font, fontHref),
        links: {
          pdfHref: `/cv/${cv.slug}/${pdfFileName(profile, cv.content.headline)}`,
          languages: translations.map(({ lang, cv: item }) => ({
            lang,
            href: `/cv/${item.slug}`,
            current: item.id === cv.id,
          })),
        },
        updatedAt: cv.updatedAt,
        canonical: publicBaseUrl ? address(cv) : null,
        // Máy tìm kiếm chỉ nhận địa chỉ đầy đủ ở đây.
        alternates:
          publicBaseUrl && translations.length > 1
            ? translations.map(({ lang, cv: item }) => ({ lang, href: address(item) }))
            : undefined,
        notice: isPublic(cv)
          ? undefined
          : "Bản nháp: chỉ mình bạn xem được trang này vì bạn đang đăng nhập. Người khác mở liên kết sẽ thấy trang không tồn tại.",
      }),
    );
  });

  // Trang tĩnh dùng địa chỉ có dấu "/" ở cuối; liên kết đã gửi đi từ đó phải mở được cả ở đây.
  app.get("/cv/:slug{[a-z0-9-]+}/", (c) => c.redirect(`/cv/${c.req.param("slug")}`));

  app.get("/cv/:slug/photo", async (c) => {
    const cv = await openCv(c);
    const profile = await store.getProfile();
    const photo = cv && (await visiblePhoto(store, profile, cv.content, "web"));
    if (!photo) return c.notFound();
    // "private": máy chủ trung gian không được giữ bản sao, nếu không thì ẩn ảnh rồi nó vẫn còn trên mạng.
    if (c.req.query("v") === photo.id && isPublic(cv)) c.header("Cache-Control", "private, max-age=86400");
    return sendFile(c, photo.bytes, photo.mime);
  });

  app.get("/cv/:slug/:file{[^/]+\\.pdf}", async (c) => {
    const cv = await openCv(c);
    if (!cv) return c.notFound();
    const profile = await store.getProfile();
    const fileName = pdfFileName(profile, cv.content.headline);
    // Liên kết cũ trong thư đã gửi vẫn phải tải được sau khi đổi họ tên hoặc vị trí ứng tuyển.
    if (c.req.param("file") !== fileName) return c.redirect(`/cv/${cv.slug}/${fileName}`);
    const photo = await visiblePhoto(store, profile, cv.content, "web");
    const { bytes } = await pdf.cvPdf({ ...withoutPrivateData(profile, cv), surface: "web", photo });
    return sendFile(c, bytes, "application/pdf", `inline; filename="${fileName}"`);
  });

  return app;
}
