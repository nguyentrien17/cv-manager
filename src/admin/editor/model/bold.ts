/** Bật tắt chữ đậm `**như thế này**` cho phần đang bôi đen. */

type Selection = { text: string; start: number; end: number };

/** Tách một dòng thành từng ký tự kèm cờ đậm; `at[i]` là vị trí của ký tự gốc thứ i khi bỏ dấu **. */
function scan(line: string): { chars: string; bold: boolean[]; at: number[] } {
  let chars = "";
  const bold: boolean[] = [];
  const at: number[] = [];
  const push = (text: string, isBold: boolean) => {
    for (const unit of text.split("")) {
      at.push(chars.length);
      chars += unit;
      bold.push(isBold);
    }
  };
  let last = 0;
  // Cùng quy tắc với parseBold ở src/cv/text.ts: dấu ** không khép kín là chữ bình thường.
  for (const match of line.matchAll(/\*\*(.+?)\*\*/g)) {
    push(line.slice(last, match.index), false);
    at.push(chars.length, chars.length);
    push(match[1], true);
    at.push(chars.length, chars.length);
    last = match.index + match[0].length;
  }
  push(line.slice(last), false);
  at.push(chars.length);
  return { chars, bold, at };
}

/** Ghép lại thành dòng có dấu **, đồng thời cho biết vị trí mới của từng ký tự. */
function join(chars: string, bold: boolean[]): { line: string; at: number[] } {
  let line = "";
  const at: number[] = [];
  for (let index = 0; index < chars.length; index++) {
    if (bold[index] !== (bold[index - 1] ?? false)) line += "**";
    at.push(line.length);
    line += chars[index];
  }
  at.push(line.length);
  if (bold[chars.length - 1]) line += "**";
  return { line, at };
}

function wordAround(text: string, caret: number): [number, number] {
  const isWord = (char: string | undefined) => char !== undefined && /[\p{L}\p{M}\p{N}]/u.test(char);
  let start = caret;
  let end = caret;
  while (isWord(text[start - 1])) start--;
  while (isWord(text[end])) end++;
  return [start, end];
}

/**
 * Không bôi đen gì thì áp dụng cho từ đang đứng, giống Word. Bôi nhiều dòng thì xử lý từng
 * dòng, vì mỗi dòng là một ý riêng. Trả về null nếu không có chữ nào để đổi.
 */
export function toggleBold(text: string, start: number, end: number): Selection | null {
  if (start === end) [start, end] = wordAround(text, start);

  const parts = [];
  let offset = 0;
  for (const source of text.split("\n")) {
    const { chars, bold, at } = scan(source);
    let from = at[Math.min(Math.max(start - offset, 0), source.length)];
    let to = at[Math.min(Math.max(end - offset, 0), source.length)];
    while (from < to && chars[from].trim() === "") from++;
    while (to > from && chars[to - 1].trim() === "") to--;
    parts.push({ source, chars, bold, from, to });
    offset += source.length + 1;
  }
  const chosen = parts.filter((part) => part.from < part.to);
  if (chosen.length === 0) return null;

  const turnOn = chosen.some((part) => part.bold.slice(part.from, part.to).includes(false));
  let result = "";
  let selection: { start: number; end: number } | null = null;
  parts.forEach((part, index) => {
    if (index > 0) result += "\n";
    if (part.from === part.to) {
      result += part.source;
      return;
    }
    const { line, at } = join(part.chars, part.bold.map((flag, i) => (i >= part.from && i < part.to ? turnOn : flag)));
    const lineEnd = result.length + at[part.to - 1] + 1;
    selection = { start: selection?.start ?? result.length + at[part.from], end: lineEnd };
    result += line;
  });
  return { text: result, ...selection! };
}
