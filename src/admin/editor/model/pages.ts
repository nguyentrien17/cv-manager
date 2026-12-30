import type { PageFit } from "../../../cv/render/measure";

const A4_PX = (297 * 96) / 25.4;

/** Câu trạng thái dưới bản A4. `fits` là đã gọn trong một trang. */
export function describeFit({ pages, lastPageUsed, overflowMm }: PageFit): { fits: boolean; text: string } {
  if (pages === 1) {
    const free = Math.round((1 - lastPageUsed) * 100);
    return { fits: true, text: free > 0 ? `Vừa 1 trang, còn trống ${free}%` : "Vừa kín 1 trang" };
  }
  if (pages === 2) return { fits: false, text: `Tràn sang trang 2 khoảng ${overflowMm} mm` };
  return { fits: false, text: `Dài ${pages} trang, trang cuối dùng ${Math.max(1, Math.round(lastPageUsed * 100))}%` };
}

/**
 * Vị trí (px) kết thúc từng trang trên bản xem trước liền mạch. Chỉ gần đúng: khi in, một dòng
 * hay một tiêu đề nằm ngay chỗ ngắt sẽ được đẩy cả sang trang sau.
 */
export function pageBreaks(pages: number, paddingTop: number, paddingBottom: number): number[] {
  const usable = A4_PX - paddingTop - paddingBottom;
  return Array.from({ length: pages - 1 }, (_, index) => paddingTop + usable * (index + 1));
}
