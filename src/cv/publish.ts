import type { CvRecord, Lang } from "./schema";

export function isPublic(cv: CvRecord): boolean {
  return cv.status === "published" && cv.deletedAt === null;
}

/**
 * Các ngôn ngữ mà người xem chuyển qua lại được: chỉ bản dịch đang công khai của
 * chính CV này. Không bao giờ dẫn sang CV của vị trí khác.
 */
export function publicTranslations(all: CvRecord[], current: CvRecord): { lang: Lang; cv: CvRecord }[] {
  const result: { lang: Lang; cv: CvRecord }[] = [{ lang: current.lang, cv: current }];
  if (current.groupId)
    for (const cv of all)
      if (cv.groupId === current.groupId && isPublic(cv) && !result.some((item) => item.lang === cv.lang))
        result.push({ lang: cv.lang, cv });
  return result.sort((a, b) => (a.lang === b.lang ? 0 : a.lang === "vi" ? -1 : 1));
}
