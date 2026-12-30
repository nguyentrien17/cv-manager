import type { CvInput, CvRecord } from "../../../cv/schema";

/**
 * Hai bản dịch của cùng một CV có chung `groupId`. Mỗi nhóm chỉ nên có một bản cho mỗi ngôn
 * ngữ, nếu không nút đổi ngôn ngữ ở trang công khai sẽ không biết dẫn tới bản nào.
 */

type Current = Pick<CvInput, "lang" | "groupId">;

const candidates = (cvs: readonly CvRecord[], cvId: string, current: Current) =>
  cvs.filter((cv) => cv.id !== cvId && cv.deletedAt === null && cv.lang !== current.lang);

/** Bản dịch đang nối với CV này. */
export function translationOf(cvs: readonly CvRecord[], cvId: string, current: Current): CvRecord | null {
  if (!current.groupId) return null;
  return candidates(cvs, cvId, current).find((cv) => cv.groupId === current.groupId) ?? null;
}

/** Các CV nối được làm bản dịch. `takenBy` là CV khác đã nối với nó, khi đó không chọn được nữa. */
export function translationOptions(cvs: readonly CvRecord[], cvId: string, current: Current) {
  return candidates(cvs, cvId, current).map((cv) => ({
    cv,
    takenBy:
      (cv.groupId &&
        cvs.find(
          (other) =>
            other.id !== cvId && other.deletedAt === null && other.lang === current.lang && other.groupId === cv.groupId,
        )?.title) ||
      null,
  }));
}
