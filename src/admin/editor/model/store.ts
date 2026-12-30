import { type CvInput, cvInputSchema, type CvRecord } from "../../../cv/schema";
import type { FieldError } from "../../../shared/api";
import { sameCv } from "./compare";
import { endTyping, type History, record, redo, startHistory, undo } from "./history";
import { changedPath, getAt, updateAt } from "./path";
import { checkCv, type Errors, fieldOf, locate, type Place, type TabId } from "./validate";

export type EditorState = {
  readonly history: History<CvInput>;
  /** Bản trên máy chủ mà phần sửa hiện tại dựa vào. */
  readonly base: { readonly version: number; readonly savedAt: number; readonly input: CvInput };
  readonly dirty: boolean;
  readonly errors: Errors;
  readonly tab: TabId;
  /** Khung đang xem trên màn hình hẹp. */
  readonly pane: "edit" | "preview";
  readonly openCards: ReadonlySet<string>;
  /** Ô cần đưa vào tầm nhìn; mỗi lần yêu cầu là một đối tượng mới. */
  readonly target: { readonly field: string; readonly focus: boolean } | null;
};

export const toInput = (cv: CvRecord): CvInput => cvInputSchema.parse(cv);

const baseOf = (cv: CvRecord): EditorState["base"] => ({
  version: cv.version,
  savedAt: cv.updatedAt,
  input: toInput(cv),
});

/**
 * Trạng thái của trang soạn, tách khỏi React: phím tắt, lưu và bản nháp luôn đọc được giá trị
 * mới nhất, còn mỗi thành phần chỉ vẽ lại khi phần nó quan tâm thay đổi.
 */
export class EditorStore {
  #state: EditorState;
  #listeners = new Set<() => void>();
  /** Sau một lần lưu hỏng, lỗi được tính lại theo từng thay đổi để ô sửa xong hết báo đỏ ngay. */
  #checking = false;
  /** Lỗi chỉ máy chủ mới biết (địa chỉ trùng…); hết hiệu lực khi ô đó đổi giá trị. */
  #remote: (FieldError & { value: unknown })[] = [];

  constructor(cv: CvRecord) {
    const base = baseOf(cv);
    this.#state = {
      history: startHistory(base.input),
      base,
      dirty: false,
      errors: {},
      tab: "content",
      pane: "edit",
      openCards: new Set(),
      target: null,
    };
  }

  subscribe = (listener: () => void) => {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  };
  get = () => this.#state;
  get input() {
    return this.#state.history.present;
  }

  #commit(patch: Partial<EditorState>) {
    const next = { ...this.#state, ...patch };
    const input = next.history.present;
    if (input !== this.input || next.base !== this.#state.base) next.dirty = !sameCv(input, next.base.input);
    this.#state = { ...next, errors: this.#findErrors(input) };
    for (const listener of this.#listeners) listener();
  }

  #findErrors(input: CvInput): Errors {
    const errors: Record<string, string> = {};
    const result = this.#checking ? checkCv(input) : null;
    if (result && "problems" in result)
      for (const { path, message } of result.problems) errors[fieldOf(path)] ??= message;
    for (const { path, message, value } of this.#remote)
      if (Object.is(getAt(input, path), value)) errors[fieldOf(path)] ??= message;
    return errors;
  }

  /** `typing`: đang gõ trong ô, các lần gõ liền nhau gộp thành một bước hoàn tác. */
  edit<V>(path: string, change: (value: V) => V, typing = false) {
    const present = updateAt(this.input, path, change);
    this.#commit({ history: record(this.#state.history, present, typing ? path : null) });
  }
  set(path: string, value: unknown, typing = false) {
    this.edit(path, () => value, typing);
  }
  /** Thay cả bản đang soạn (khôi phục bản cũ, lấy lại bản nháp) trong một bước hoàn tác được. */
  replace(input: CvInput) {
    this.#commit({ history: record(this.#state.history, input) });
  }

  /** Trả về nơi vừa đổi để giao diện đưa người dùng tới đó. */
  undo = () => this.#travel(undo(this.#state.history));
  redo = () => this.#travel(redo(this.#state.history));
  #travel(history: History<CvInput>): Place | null {
    const path = changedPath(this.input, history.present);
    if (path === null) return null;
    this.#commit({ history });
    return locate(this.input, path);
  }

  /** Bắt đầu lưu. Phần gõ sau lúc này là bước riêng, để hoàn tác nó không cuốn theo phần đã lưu. */
  startSaving() {
    this.#commit({ history: endTyping(this.#state.history) });
  }
  /** Lưu xong. Không đụng vào nội dung đang mở vì người dùng có thể đã gõ tiếp trong lúc chờ. */
  saved(cv: CvRecord) {
    this.#checking = false;
    this.#remote = [];
    this.#commit({ base: baseOf(cv) });
  }
  /** Giữ phần đang sửa, đặt nó lên trên bản mới nhất của máy chủ. */
  rebase(cv: CvRecord) {
    this.#commit({ base: baseOf(cv) });
  }
  /** Chuyển sang bản trên máy chủ; phần đang sửa vẫn lấy lại được bằng hoàn tác. */
  adopt(cv: CvRecord) {
    const base = baseOf(cv);
    this.#checking = false;
    this.#remote = [];
    this.#commit({ base, history: record(this.#state.history, base.input) });
  }

  /** Lưu không được vì có ô sai: báo ở từng ô và đưa người dùng tới ô đầu tiên. */
  reject(problems: FieldError[], from: "client" | "server") {
    if (from === "client") this.#checking = true;
    else this.#remote = problems.map((problem) => ({ ...problem, value: getAt(this.input, problem.path) }));
    if (problems.length > 0) this.reveal(locate(this.input, problems[0].path), true);
    else this.#commit({});
  }

  /** Mở đúng thẻ, đúng mục rồi cuộn tới ô. */
  reveal({ tab, cards, field }: Place, focus = false) {
    const openCards = cards.every((id) => this.#state.openCards.has(id))
      ? this.#state.openCards
      : new Set([...this.#state.openCards, ...cards]);
    this.#commit({ tab, openCards, pane: "edit", target: { field, focus } });
  }
  setTab = (tab: TabId) => this.#commit({ tab });
  setPane = (pane: EditorState["pane"]) => this.#commit({ pane });
  toggleCard(id: string, open = !this.#state.openCards.has(id)) {
    const openCards = new Set(this.#state.openCards);
    if (open) openCards.add(id);
    else openCards.delete(id);
    this.#commit({ openCards });
  }
}
