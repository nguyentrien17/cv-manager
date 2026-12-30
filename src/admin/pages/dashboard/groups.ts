import { type CvRecord, type Lang, LANGS } from "../../../cv/schema";
import { stripDiacritics } from "../../../cv/text";

export const LANG_LABEL: Record<Lang, string> = { vi: "Tiếng Việt", en: "Tiếng Anh" };
/** Dùng giữa câu. */
export const LANG_NAME: Record<Lang, string> = { vi: "tiếng Việt", en: "tiếng Anh" };

/** Một vị trí ứng tuyển, gồm các bản ngôn ngữ của cùng một CV. */
export type CvGroup = { key: string; cvs: CvRecord[] };

/** Gom các bản dịch với nhau: tiếng Việt trước, nhóm vừa sửa gần nhất lên đầu. */
export function groupCvs(cvs: CvRecord[]): CvGroup[] {
  const byKey = new Map<string, CvRecord[]>();
  for (const cv of cvs) {
    const key = cv.groupId ? `group:${cv.groupId}` : `cv:${cv.id}`;
    byKey.set(key, [...(byKey.get(key) ?? []), cv]);
  }
  const lastEdit = (group: CvGroup) => Math.max(...group.cvs.map((cv) => cv.updatedAt));
  return [...byKey]
    .map(([key, list]) => ({
      key,
      cvs: list.sort((a, b) => LANGS.indexOf(a.lang) - LANGS.indexOf(b.lang) || b.updatedAt - a.updatedAt),
    }))
    .sort((a, b) => lastEdit(b) - lastEdit(a));
}

/**
 * Giữ thứ tự lúc mở trang, để dòng vừa bấm Công khai không nhảy lên đầu ngay dưới tay người dùng.
 * So theo mã CV vì mã nhóm có thể đổi khi tạo bản dịch. CV mới tạo đứng trước.
 */
export function keepOrder(groups: CvGroup[], knownIds: string[]): CvGroup[] {
  const rank = (group: CvGroup) => {
    const known = group.cvs.map((cv) => knownIds.indexOf(cv.id)).filter((index) => index >= 0);
    return known.length > 0 ? Math.min(...known) : -1;
  };
  return [...groups].sort((a, b) => rank(a) - rank(b));
}

/** Ngôn ngữ chưa có trong nhóm; null khi đã đủ. */
export function missingLang(group: CvGroup): Lang | null {
  return LANGS.find((lang) => group.cvs.every((cv) => cv.lang !== lang)) ?? null;
}

export type StatusFilter = "all" | CvRecord["status"];

const fold = (text: string) => stripDiacritics(text).toLowerCase();

/** Tìm không phân biệt dấu và thứ tự từ: "web trinh" ra "Lập trình viên web". */
export function filterCvs(cvs: CvRecord[], query: string, status: StatusFilter): CvRecord[] {
  const words = fold(query).split(/\s+/).filter(Boolean);
  return cvs.filter((cv) => {
    if (status !== "all" && cv.status !== status) return false;
    const text = fold(`${cv.title} ${cv.content.headline} ${cv.slug}`);
    return words.every((word) => text.includes(word));
  });
}
