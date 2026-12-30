/**
 * Ngăn xếp hoàn tác / làm lại. Mỗi bước giữ nguyên cả bản CV; các bản dùng chung phần
 * không đổi nên vài trăm bước vẫn rất nhẹ.
 */
export type History<T> = {
  readonly past: readonly T[];
  readonly present: T;
  readonly future: readonly T[];
  /** Ô đang gõ dở: lần gõ kế tiếp ở đúng ô đó được nhập vào cùng một bước. */
  readonly typing: { key: string; at: number } | null;
};

export const HISTORY_LIMIT = 300;
/** Ngừng gõ lâu hơn mức này thì lần gõ sau là bước mới, để hoàn tác không cuốn đi cả đoạn dài. */
export const TYPING_PAUSE_MS = 5000;

export function startHistory<T>(present: T): History<T> {
  return { past: [], present, future: [], typing: null };
}

/** `typingKey` khác null khi người dùng đang gõ trong một ô. */
export function record<T>(history: History<T>, next: T, typingKey: string | null = null, now = Date.now()): History<T> {
  if (Object.is(next, history.present)) return history;
  const { typing } = history;
  const sameStep = typingKey !== null && typing?.key === typingKey && now - typing.at < TYPING_PAUSE_MS;
  return {
    past: sameStep ? history.past : [...history.past, history.present].slice(-HISTORY_LIMIT),
    present: next,
    future: [],
    typing: typingKey === null ? null : { key: typingKey, at: now },
  };
}

/** Kết thúc bước đang gõ dở: gõ tiếp ở cùng ô sẽ là bước mới. */
export function endTyping<T>(history: History<T>): History<T> {
  return history.typing ? { ...history, typing: null } : history;
}

export function undo<T>(history: History<T>): History<T> {
  if (history.past.length === 0) return history;
  return {
    past: history.past.slice(0, -1),
    present: history.past[history.past.length - 1],
    future: [history.present, ...history.future],
    typing: null,
  };
}

export function redo<T>(history: History<T>): History<T> {
  if (history.future.length === 0) return history;
  return {
    past: [...history.past, history.present],
    present: history.future[0],
    future: history.future.slice(1),
    typing: null,
  };
}

/** Vị trí con trỏ sau khi chữ trong ô đổi từ `before` sang `after`: ngay sau chỗ vừa đổi. */
export function caretAfter(before: string, after: string): number {
  const shorter = Math.min(before.length, after.length);
  let tail = 0;
  while (tail < shorter && before[before.length - 1 - tail] === after[after.length - 1 - tail]) tail++;
  return after.length - tail;
}

/**
 * Lần nhập này có phải gõ phím bình thường không. Dán, cắt, kéo thả, sửa chính tả là
 * bước riêng, giống cách ô nhập của trình duyệt tự hoàn tác. Bộ gõ tiếng Việt có chế độ
 * gửi từng chữ qua bộ nhớ tạm, nên thay đổi vài ký tự vẫn tính là đang gõ.
 */
export function isTyping(inputType: string | undefined, before: string, after: string): boolean {
  if (inputType === undefined || /^(insertText|insertComposition|insertLineBreak|insertParagraph|deleteContent|deleteWord|deleteSoftLine|deleteHardLine)/.test(inputType))
    return true;
  return inputType === "insertFromPaste" && Math.abs(after.length - before.length) <= 2;
}
