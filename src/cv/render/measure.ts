import type { Density } from "../schema";

/**
 * Ước lượng số trang A4 ngay trong khung xem trước, không cần xuất PDF.
 * Nhận phần tử `article.cv` đã được dựng trong một tài liệu có nạp a4.css.
 */

const PX_PER_MM = 96 / 25.4;
const PAGE_HEIGHT = 297 * PX_PER_MM;
/** Khi in, Chrome làm tròn trang A4 (1122,52px) lên 1123px. Không nới thêm: tràn hơn mức này là sang trang 2. */
const TOLERANCE = 0.5;

export type PageFit = {
  pages: number;
  /** Phần chiều cao của trang cuối đã dùng, 0–1. */
  lastPageUsed: number;
  /** Số mm tràn khỏi trang 1; 0 nếu vừa một trang. */
  overflowMm: number;
};

function innerOf(article: HTMLElement): HTMLElement {
  const inner = article.querySelector<HTMLElement>(".cv-inner");
  if (!inner) throw new Error("Thiếu .cv-inner");
  return inner;
}

export function measurePages(article: HTMLElement): PageFit {
  const inner = innerOf(article);
  const style = inner.ownerDocument.defaultView!.getComputedStyle(inner);
  // Không bị transform thu nhỏ của khung xem trước ảnh hưởng, và có phần lẻ (offsetHeight thì làm tròn).
  const height = Number.parseFloat(style.height) || inner.offsetHeight;
  if (height <= PAGE_HEIGHT + TOLERANCE) return { pages: 1, lastPageUsed: height / PAGE_HEIGHT, overflowMm: 0 };

  const padding = Number.parseFloat(style.paddingTop) + Number.parseFloat(style.paddingBottom);
  const usable = PAGE_HEIGHT - padding;
  const content = height - padding;
  const pages = Math.ceil((content - TOLERANCE) / usable);
  return {
    pages,
    lastPageUsed: (content - (pages - 1) * usable) / usable,
    overflowMm: Math.round((height - PAGE_HEIGHT) / PX_PER_MM),
  };
}

/**
 * Tìm cỡ chữ lớn nhất giúp CV vừa một trang. Thử giãn cách hiện tại trước, rồi mới tới
 * kiểu gọn; không xuống dưới 88% vì chữ nhỏ hơn thế khó đọc khi in.
 * Trả về null nếu vẫn tràn: khi đó phải bớt nội dung chứ không nên ép chữ nhỏ thêm.
 */
export const MIN_FIT_SCALE = 0.88;

export function findOnePageFit(
  article: HTMLElement,
  current: { scale: number; density: Density },
): { scale: number; density: Density } | null {
  const before = { density: article.dataset.density, scale: article.style.getPropertyValue("--scale") };
  const order: Density[] = ["relaxed", "normal", "compact"];
  const densities = order.slice(order.indexOf(current.density));
  const start = Math.round(Math.max(current.scale, MIN_FIT_SCALE) * 100);
  try {
    for (const density of densities) {
      article.dataset.density = density;
      // Ở kiểu giãn cách rộng hơn chỉ thu chữ nhẹ, tránh chữ nhỏ mà dòng lại thưa.
      const floor = density === "compact" ? MIN_FIT_SCALE * 100 : 95;
      for (let percent = start; percent >= floor; percent--) {
        article.style.setProperty("--scale", String(percent / 100));
        if (measurePages(article).pages === 1) return { density, scale: percent / 100 };
      }
    }
    return null;
  } finally {
    article.dataset.density = before.density;
    article.style.setProperty("--scale", before.scale);
  }
}
