import type { CvContent, SubEntry } from "../../../cv/schema";
import { paragraphs, printableSections } from "../../../cv/render/shared";
import { plainText } from "../../../cv/text";

/** Khoảng hai dòng in ở cỡ chữ chuẩn. */
export const LONG_BULLET = 170;
export const MANY_BULLETS = 6;
const LINE = LONG_BULLET / 2;

/** Thứ tự (từ 0) của những ý dài hơn hai dòng in. */
export function longBullets(bullets: readonly string[]): number[] {
  return bullets.flatMap((text, index) => (plainText(text).trim().length > LONG_BULLET ? [index] : []));
}

const linesOf = (text: string) => Math.ceil(plainText(text).length / LINE);
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

export type Advice = { sectionId: string; title: string; text: string };

/**
 * Khi thu nhỏ chữ cũng không đủ: chỉ ra vài mục chiếm nhiều chỗ nhất và nên bớt gì ở đó.
 * Chỉ ước lượng theo số ký tự, đủ để xếp thứ tự.
 */
export function shortenAdvice(content: CvContent, limit = 2): Advice[] {
  const weighed = printableSections(content).map((section) => {
    const title = section.title.trim() || "chưa đặt tên";
    if (section.kind === "text")
      return { section, title, lines: sum(paragraphs(section.text).map(linesOf)), text: "rút đoạn văn còn 2–3 câu" };
    if (section.kind === "skills")
      return {
        section,
        title,
        lines: sum(section.groups.map((group) => linesOf(`${group.name}: ${group.items}`))),
        text: "chỉ giữ kỹ năng đúng với vị trí ứng tuyển",
      };
    if (section.kind === "list")
      return { section, title, lines: sum(section.items.map(linesOf)), text: "bỏ bớt những dòng ít quan trọng" };

    const entries: SubEntry[] = section.entries.flatMap((entry) => [entry, ...entry.children]);
    const long = sum(entries.map((entry) => longBullets(entry.bullets).length));
    const crowded = entries.filter((entry) => entry.bullets.length > MANY_BULLETS).length;
    const total = sum(entries.map((entry) => entry.bullets.length));
    const tips = [
      long > 0 && `rút ngắn ${long} ý dài hơn 2 dòng in`,
      crowded > 0 && `${crowded} phần có quá ${MANY_BULLETS} ý, nên bỏ bớt`,
      long === 0 && crowded === 0 && `đang có ${entries.length} phần và ${total} ý, nên ẩn phần cũ hoặc ít liên quan`,
    ].filter((tip): tip is string => Boolean(tip));
    return {
      section,
      title,
      lines: sum(
        entries.map(
          (entry) => 1 + sum([...paragraphs(entry.summary), ...entry.bullets, entry.tech].filter(Boolean).map(linesOf)),
        ),
      ),
      text: tips.join("; "),
    };
  });
  return weighed
    .sort((a, b) => b.lines - a.lines)
    .slice(0, limit)
    .map(({ section, title, text }) => ({ sectionId: section.id, title, text }));
}
