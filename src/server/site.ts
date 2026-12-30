import { readFile } from "node:fs/promises";
import { isPublic, publicTranslations } from "../cv/publish";
import { renderMessageHtml, renderWebHtml } from "../cv/render/html";
import type { CvRecord } from "../cv/schema";
import { AppError } from "./errors";
import { fontFaceCss, fontFilePath, fontFiles } from "./fonts";
import { visiblePhoto, withoutPrivateData } from "./http";
import { PUBLIC_CSP } from "./security";
import type { BuildSite, SiteFile } from "./types";

/**
 * Dựng trang tĩnh từ các CV đang công khai.
 *
 * Mọi liên kết trong trang đều tương đối và trỏ tới đúng tên tệp (có cả index.html), nên trang chạy
 * được ở gốc tên miền, trong thư mục con như GitHub Pages, và khi mở thẳng từ ổ đĩa.
 */
export const buildSite: BuildSite = async ({ store, pdf }) => {
  const [all, profile, settings] = await Promise.all([store.listCvs(), store.getProfile(), store.getSettings()]);
  const published = all.filter(isPublic);
  if (published.length === 0)
    throw new AppError(
      "nothing_published",
      "Chưa có CV nào đang công khai nên chưa có gì để xuất. Hãy công khai ít nhất một CV rồi thử lại.",
    );

  const files = new Map<string, Uint8Array>();
  const add = (path: string, content: string | Uint8Array) => files.set(path, Buffer.from(content));

  const pages = await Promise.all(
    published.map(async (cv) => {
      const view = withoutPrivateData(profile, cv);
      const photo = await visiblePhoto(store, profile, cv.content, "web");
      const { bytes, fileName } = await pdf.cvPdf({ ...view, surface: "web", photo });
      const pdfPath = `${folderOf(cv)}/${fileName}`;
      const photoPath = photo && `assets/photo.${PHOTO_EXTENSIONS[photo.mime]}`;
      add(pdfPath, bytes);
      if (photo && photoPath) add(photoPath, photo.bytes);

      const translations = publicTranslations(all, cv);
      const address = (item: CvRecord) => `${settings.publicBaseUrl}/${folderOf(item)}/`;
      /** `root` là đường từ trang đang dựng về gốc của trang tĩnh. */
      const render = (root: string) =>
        renderWebHtml({
          ...view,
          photoUrl: photoPath && root + photoPath,
          fontCss: fontFaceCss(cv.content.theme.font, (file) => `${root}fonts/${file}`),
          links: {
            pdfHref: root + pdfPath,
            languages: translations.map(({ lang, cv: item }) => ({
              lang,
              href: `${root}${folderOf(item)}/index.html`,
              current: item.id === cv.id,
            })),
          },
          updatedAt: cv.updatedAt,
          iconHref: `${root}favicon.svg`,
          canonical: settings.publicBaseUrl ? address(cv) : null,
          // Máy tìm kiếm chỉ nhận địa chỉ đầy đủ ở đây, nên chưa biết tên miền thì bỏ hẳn.
          alternates:
            settings.publicBaseUrl && translations.length > 1
              ? translations.map(({ lang, cv: item }) => ({ lang, href: address(item) }))
              : [],
        });
      return { cv, render };
    }),
  );
  for (const { cv, render } of pages) add(`${folderOf(cv)}/index.html`, render("../../"));

  const home = pages.find(({ cv }) => cv.id === settings.defaultCvId);
  add(
    "index.html",
    home?.render("") ??
      renderMessageHtml({
        title: "Chưa có trang chính",
        message: "Hãy mở đúng liên kết bạn nhận được.",
        fontCss: "",
        iconHref: "favicon.svg",
      }),
  );
  // Máy chủ trả trang này về cho địa chỉ sâu bao nhiêu cấp cũng được, nên nó không dùng tệp nào khác.
  add(
    "404.html",
    renderMessageHtml({
      title: "Không tìm thấy trang này",
      message:
        "Liên kết có thể đã thay đổi hoặc không còn được chia sẻ. Hãy kiểm tra lại địa chỉ, hoặc hỏi người đã gửi cho bạn.",
      fontCss: "",
      iconHref: "",
    }),
  );

  for (const font of new Set(published.map((cv) => cv.content.theme.font)))
    for (const file of fontFiles(font)) add(`fonts/${file}`, await readFile(fontFilePath(file)!));
  add("favicon.svg", await readFile(new URL("../../public/favicon.svg", import.meta.url)));
  add("robots.txt", ROBOTS);
  add("_headers", headersFile(published, home?.cv.indexable ?? false));

  return [...files].map(([path, bytes]): SiteFile => ({ path, bytes }));
};

const folderOf = (cv: CvRecord) => `cv/${cv.slug}`;

const PHOTO_EXTENSIONS: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };

const ROBOTS = `# CV nào không cho tìm kiếm thì trang của nó tự báo "noindex".
# Không chặn ở đây: bị chặn thì máy tìm kiếm không đọc được chữ "noindex" đó.
User-agent: *
Allow: /
`;

/** Tiêu đề HTTP giống trang đang chạy (security.ts), viết theo cú pháp của Netlify và Cloudflare Pages. */
function headersFile(published: CvRecord[], homeIndexable: boolean): string {
  const rule = (path: string, ...headers: string[]) => [path, ...headers.map((header) => `  ${header}`), ""];
  const hidden = published.filter((cv) => !cv.indexable);
  // Nơi khác có thể để lộ tệp này cho mọi người đọc, nên chỉ kể tên CV khi không còn cách nào khác.
  const hiddenPaths = hidden.length === published.length ? ["/cv/*"] : hidden.map((cv) => `/${folderOf(cv)}/*`);
  const csp = `Content-Security-Policy: ${PUBLIC_CSP}`;
  const noindex = "X-Robots-Tag: noindex";
  // Mỗi đường dẫn chỉ được có một khối: gặp hai khối cùng đường dẫn, Cloudflare Pages chỉ giữ khối sau.
  return [
    ...rule(
      "/*",
      "X-Content-Type-Options: nosniff",
      "Referrer-Policy: same-origin",
      "Cross-Origin-Resource-Policy: same-origin",
    ),
    // Chỉ gắn cho trang HTML: trình xem PDF của một số bản Chrome cũ bị chặn theo.
    ...["/", "/index.html"].flatMap((path) => rule(path, csp, ...(homeIndexable ? [] : [noindex]))),
    ...["/404.html", "/cv/:slug", "/cv/:slug/", "/cv/:slug/index.html"].flatMap((path) => rule(path, csp)),
    ...rule("/fonts/*", "Cache-Control: public, max-age=31536000, immutable"),
    ...hiddenPaths.flatMap((path) => rule(path, noindex)),
  ].join("\n");
}
