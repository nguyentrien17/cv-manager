/** Các gạch đầu dòng được sửa trong một ô nhiều dòng, mỗi dòng là một ý. */

export const bulletsToText = (bullets: readonly string[]) => bullets.join("\n");

/** Giữ nguyên dòng trống và dấu cách đang gõ dở; `tidyBullets` mới dọn khi rời ô. */
export const textToBullets = (text: string) => (text === "" ? [] : text.split("\n"));

const SPACE = "[ \\t\\u00a0]";
/** Ký hiệu chỉ có thể là đầu dòng; mã \uf0xx là hình Wingdings mà Word chép ra. */
const GLYPH = `[•●○◦▪■□‣⁃·➢➤►✓✔\\uf0b7\\uf0a7\\uf0d8\\uf0fc]${SPACE}*`;
/** "- ý", "-Ý", "1. ý", "2)ý" là đầu dòng, còn "-5 độ", "+84 900", "3.4/4.0" thì không. */
const SIGN = `(?:[-–—+]|\\(?\\d{1,2}[.)])(?:${SPACE}+|(?=\\p{L}))`;
/** Dấu * phải có dấu cách theo sau để không nhầm với **chữ đậm**; Word dùng "o" + tab cho cấp hai. */
const SPACED = `(?:\\*|[a-zđ]\\))${SPACE}+|o\\t+`;
const MARKER = new RegExp(`^${SPACE}*(?:${GLYPH}|${SIGN}|${SPACED})`, "u");

const stripMarker = (line: string) => line.replace(MARKER, "").trim();

/** Bỏ ký hiệu đầu dòng người dùng tự gõ, dòng trống và dấu cách thừa. */
export function tidyBullets(bullets: readonly string[]): string[] {
  const next = bullets.map(stripMarker).filter(Boolean);
  return next.length === bullets.length && next.every((line, index) => line === bullets[index]) ? (bullets as string[]) : next;
}

/**
 * Dọn đoạn chép từ Word, PDF hay báo cáo trước khi chèn vào ô.
 * `before` và `after` là phần chữ nằm hai bên con trỏ trên cùng dòng.
 */
export function cleanPasted(text: string, before = "", after = ""): string {
  const lines = text.replace(/\r\n?|\u2028|\u2029|\v/g, "\n").split("\n");
  if (lines.length === 1 && !MARKER.test(text)) return text;

  const items: string[] = [];
  let inList = false;
  for (const line of lines) {
    const marked = MARKER.test(line);
    const content = stripMarker(line);
    if (!content) continue;
    // Bản PDF ngắt một ý thành nhiều dòng: dòng sau không có ký hiệu và viết thường là phần nối tiếp.
    if (!marked && inList && /^\p{Ll}/u.test(content)) items[items.length - 1] += ` ${content}`;
    else items.push(content);
    inList ||= marked;
  }
  if (items.length === 0) return "";
  const body = items.join("\n");
  const startsItem = MARKER.test(lines.find((line) => line.trim()) ?? "") || /^\s*\n/.test(text.replace(/\r/g, ""));
  return (startsItem && before.trim() ? "\n" : "") + body + (after.trim() && items.length > 1 ? "\n" : "");
}
