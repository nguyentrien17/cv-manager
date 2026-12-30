import { useEffect, useState } from "react";
import type { Theme } from "../../../cv/schema";
import { measurePages, type PageFit } from "../../../cv/render/measure";
import { pageBreaks } from "../model/pages";

export type Fit = PageFit & { breaks: number[] };

export const articleOf = (doc: Document | null) => doc?.querySelector<HTMLElement>("article.cv") ?? null;

/** Đếm trang mỗi khi chiều cao bản A4 đổi. Chờ `doc` có đủ phông rồi mới đo, nếu không số sẽ nhảy. */
export function usePageFit(doc: Document | null, theme: Theme): Fit | null {
  const [fit, setFit] = useState<Fit | null>(null);
  useEffect(() => {
    const article = articleOf(doc);
    const inner = article?.querySelector<HTMLElement>(".cv-inner");
    if (!article || !inner) return;
    const observer = new ResizeObserver(() => {
      // Khung đang bị ẩn thì không có kích thước để đo.
      if (inner.offsetHeight === 0) return;
      const pages = measurePages(article);
      const { paddingTop, paddingBottom } = getComputedStyle(inner);
      setFit({ ...pages, breaks: pageBreaks(pages.pages, Number.parseFloat(paddingTop), Number.parseFloat(paddingBottom)) });
    });
    observer.observe(inner);
    return () => observer.disconnect();
  }, [doc, theme]);
  return fit;
}
