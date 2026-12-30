import { useEffect } from "react";
import { toast } from "sonner";
import { exactTime } from "../shell/time";
import { useConfirm } from "../ui";
import { describeChanges } from "./model/changes";
import { sameCv } from "./model/compare";
import { type DraftBox, dropDraft, readDraft, writeDraft } from "./model/draft";
import { useStore } from "./state";
import { BESIDE_FORM, toastAction } from "./toasts";

const WAIT_MS = 600;
/** Lời mời lấy lại phần chưa lưu; rời trang thì đóng, vì nút của nó chỉ có tác dụng với CV đang mở. */
const OFFER = "draft-offer";

/** Trình duyệt chặn bộ nhớ thì ngay việc đọc `localStorage` cũng ném lỗi. */
function storage(): DraftBox {
  try {
    return window.localStorage;
  } catch {
    return { getItem: () => null, setItem: () => undefined, removeItem: () => undefined };
  }
}

export const forgetDraft = (cvId: string) => dropDraft(storage(), cvId);

/** Giữ phần chưa lưu trên máy này và hỏi lấy lại khi mở CV sau một lần bị tắt đột ngột. */
export function useDraft(cvId: string) {
  const store = useStore();
  const confirm = useConfirm();

  useEffect(() => {
    const draft = readDraft(storage(), cvId);
    if (!draft) return;
    if (sameCv(draft.input, store.input)) {
      forgetDraft(cvId);
      return;
    }
    const closing = new AbortController();
    const { version } = store.get().base;
    const changes = describeChanges(store.input, draft.input);
    void confirm({
      title: "Lấy lại phần chưa lưu?",
      body: (
        `Lần sửa lúc ${exactTime(draft.savedAt)} chưa được lưu, khác ở: ${changes.join(", ")}.` +
        (draft.baseVersion < version ? " Sau đó CV đã được lưu ở nơi khác, nên hãy xem lại trước khi lưu." : "") +
        " Nếu bạn đang sửa CV này ở một thẻ khác thì hãy dùng bản đã lưu."
      ),
      confirmLabel: "Lấy lại phần chưa lưu",
      cancelLabel: "Dùng bản đã lưu",
      signal: closing.signal,
    }).then((restore) => {
      if (closing.signal.aborted) return;
      if (restore) {
        store.replace(draft.input);
        return;
      }
      const later = restore === null;
      if (!later) forgetDraft(cvId);
      toast(later ? "Phần chưa lưu vẫn được giữ" : "Đã bỏ phần chưa lưu", {
        ...BESIDE_FORM,
        id: OFFER,
        description: later ? "Lần mở sau sẽ hỏi lại. Nếu bạn sửa tiếp ở đây, phần sửa mới sẽ thay chỗ nó." : undefined,
        duration: later ? Infinity : 10_000,
        action: toastAction("Lấy lại", () => store.replace(draft.input)),
      });
    });
    return () => {
      closing.abort();
      toast.dismiss(OFFER);
    };
  }, [cvId, store, confirm]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let { history, base } = store.get();
    const write = () => {
      clearTimeout(timer);
      timer = undefined;
      const state = store.get();
      if (state.dirty)
        writeDraft(storage(), cvId, { baseVersion: state.base.version, savedAt: Date.now(), input: state.history.present });
      else forgetDraft(cvId);
    };
    const stop = store.subscribe(() => {
      const state = store.get();
      if (state.history.present === history.present && state.base === base) return;
      ({ history, base } = state);
      clearTimeout(timer);
      if (state.dirty) timer = setTimeout(write, WAIT_MS);
      else write();
    });
    // Đóng thẻ hoặc chuyển ứng dụng trên điện thoại có thể là cơ hội cuối để ghi.
    const flush = () => {
      if (timer !== undefined) write();
    };
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", flush);
    return () => {
      stop();
      clearTimeout(timer);
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", flush);
    };
  }, [cvId, store]);
}
