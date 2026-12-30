import { Fragment } from "react";
import type { Lang } from "../schema";
import { prettyUrl } from "../text";

export const WEB_LABELS = {
  vi: {
    pdf: "Tải CV (PDF)",
    languages: "Ngôn ngữ",
    updated: "Cập nhật ngày",
    newTab: "mở trong thẻ mới",
    photo: "Ảnh chân dung",
  },
  en: {
    pdf: "Download CV (PDF)",
    languages: "Language",
    updated: "Last updated",
    newTab: "opens in a new tab",
    photo: "Portrait",
  },
} satisfies Record<Lang, Record<string, string>>;

/** Địa chỉ dài được xuống dòng sau "@" và "/", thay vì bị bẻ giữa một từ. */
export function Address({ text }: { text: string }) {
  return text.split(/(?<=[@/])/).map((part, index) => (
    <Fragment key={index}>
      {index > 0 && <wbr />}
      {part}
    </Fragment>
  ));
}

/**
 * Liên kết ra ngoài: chữ hiện ra chính là địa chỉ sẽ mở. `noreferrer` để trang đích không
 * biết đường dẫn của CV, vì đường dẫn đó có thể chỉ gửi riêng cho một nhà tuyển dụng.
 */
export function ExternalLink({ href, lang, className }: { href: string; lang: Lang; className?: string }) {
  return (
    <a className={className} href={href} target="_blank" rel="noopener noreferrer">
      <span>
        <Address text={prettyUrl(href)} />
        <span className="web-sr"> ({WEB_LABELS[lang].newTab})</span>
      </span>
    </a>
  );
}
