import { readFileSync } from "node:fs";
import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { CvInput, Profile } from "../schema";
import { displayName, plainText, type Surface } from "../text";
import { CvDocument } from "./CvDocument";
import { CvWebPage, type WebLinks } from "./CvWebPage";

/**
 * Dựng tài liệu HTML hoàn chỉnh ở phía máy chủ. Trang quản trị không dùng tệp này
 * mà dùng thẳng CvDocument và CvWebPage.
 */

/** Bỏ chú thích của lập trình viên: nhà tuyển dụng mở mã nguồn trang ra không cần thấy. */
const readCss = (name: string) =>
  readFileSync(new URL(`../styles/${name}`, import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\/\s*/g, "");
const live = process.env.NODE_ENV === "development";
const a4 = readCss("a4.css");
const web = readCss("web.css");
export const a4Css = () => (live ? readCss("a4.css") : a4);
export const webCss = () => (live ? readCss("web.css") : web);

/** Trang tĩnh nằm trong thư mục con thì truyền đường dẫn tương đối thay cho giá trị này. */
const ICON = "/favicon.svg";

type HeadOptions = {
  lang: string;
  title: string;
  description?: string;
  indexable?: boolean;
  canonical?: string | null;
  alternates?: { lang: string; href: string }[];
  iconHref?: string;
  css: string[];
};

function page(head: HeadOptions, body: ReactElement): string {
  // CSS là tệp của ứng dụng, không chứa dữ liệu người dùng; vẫn chặn chuỗi đóng thẻ cho chắc.
  const css = head.css.join("\n").replace(/<\/style/gi, "<\\/style");
  const markup = renderToStaticMarkup(
    <html lang={head.lang}>
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>{head.title}</title>
        {head.description && <meta name="description" content={head.description} />}
        {!head.indexable && <meta name="robots" content="noindex, nofollow" />}
        <meta name="format-detection" content="telephone=no" />
        {head.iconHref && <link rel="icon" href={head.iconHref} type="image/svg+xml" />}
        {head.canonical && <link rel="canonical" href={head.canonical} />}
        {head.alternates?.map((alt) => (
          <link key={alt.lang} rel="alternate" hrefLang={alt.lang} href={alt.href} />
        ))}
        <meta property="og:type" content="profile" />
        <meta property="og:title" content={head.title} />
        {head.description && <meta property="og:description" content={head.description} />}
        {head.canonical && <meta property="og:url" content={head.canonical} />}
        <style dangerouslySetInnerHTML={{ __html: css }} />
      </head>
      <body>{body}</body>
    </html>,
  );
  return `<!DOCTYPE html>${markup}`;
}

/** Câu mô tả ngắn cho kết quả tìm kiếm và khi dán liên kết vào Zalo, Messenger. */
export function describe(cv: CvInput): string {
  const intro = cv.content.sections.find((s) => s.visible && s.kind === "text" && s.text.trim());
  const text = intro?.kind === "text" ? plainText(intro.text).replace(/\s+/g, " ").trim() : "";
  if (text.length <= 180) return text;
  return `${text.slice(0, 180).replace(/\s+\S*$/, "")}…`;
}

export function pageTitle(profile: Profile, cv: CvInput): string {
  const name = displayName(profile, cv.lang);
  return cv.content.headline ? `${name} – ${cv.content.headline}` : name;
}

/** Tài liệu A4 tự chứa (phông, ảnh nhúng sẵn) để in ra PDF hoặc mở trong trình duyệt rồi in. */
export function renderA4Html(options: {
  profile: Profile;
  cv: CvInput;
  surface: Surface;
  photoUrl: string | null;
  fontCss: string;
}): string {
  const { profile, cv, surface, photoUrl, fontCss } = options;
  return page(
    { lang: cv.lang, title: pageTitle(profile, cv), css: [fontCss, a4Css()] },
    <CvDocument profile={profile} content={cv.content} lang={cv.lang} surface={surface} photoUrl={photoUrl} />,
  );
}

export function renderWebHtml(options: {
  profile: Profile;
  cv: CvInput;
  photoUrl: string | null;
  fontCss: string;
  links: WebLinks;
  updatedAt: number;
  iconHref?: string;
  canonical?: string | null;
  /** Địa chỉ đầy đủ của các bản dịch, dành cho máy tìm kiếm. Bỏ trống thì lấy theo `links.languages`. */
  alternates?: { lang: string; href: string }[];
  /** Dòng nhắc phía trên trang, chỉ dùng khi quản trị viên xem bản nháp. */
  notice?: string;
}): string {
  const { profile, cv, photoUrl, fontCss, links, updatedAt, iconHref = ICON, canonical, notice } = options;
  return page(
    {
      lang: cv.lang,
      title: pageTitle(profile, cv),
      description: describe(cv),
      indexable: cv.indexable && cv.status === "published",
      canonical,
      alternates: options.alternates ?? (links.languages.length > 1 ? links.languages : []),
      iconHref,
      css: [fontCss, webCss()],
    },
    <>
      {notice && (
        <p className="web-notice" role="status">
          {notice}
        </p>
      )}
      <CvWebPage
        profile={profile}
        content={cv.content}
        lang={cv.lang}
        photoUrl={photoUrl}
        links={links}
        updatedAt={updatedAt}
      />
    </>,
  );
}

/** Trang báo ngắn: không tìm thấy CV, hoặc trang gốc khi chưa chọn CV mặc định. */
export function renderMessageHtml(options: {
  title: string;
  message: string;
  fontCss: string;
  iconHref?: string;
}): string {
  const { title, fontCss, iconHref = ICON } = options;
  return page(
    { lang: "vi", title, iconHref, css: [fontCss, webCss()] },
    <main className="web-message">
      <h1>{options.title}</h1>
      <p>{options.message}</p>
    </main>,
  );
}
