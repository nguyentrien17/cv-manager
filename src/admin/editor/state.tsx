import { createContext, useContext, useSyncExternalStore } from "react";
import type { EditorState, EditorStore } from "./model/store";

export const StoreContext = createContext<EditorStore | null>(null);

export function useStore(): EditorStore {
  const store = useContext(StoreContext);
  if (!store) throw new Error("Thành phần này phải nằm trong trang soạn CV");
  return store;
}

/** Thành phần chỉ vẽ lại khi giá trị `select` trả về đổi, nên `select` không được tạo đối tượng mới. */
export function useEditor<T>(select: (state: EditorState) => T): T {
  const store = useStore();
  return useSyncExternalStore(store.subscribe, () => select(store.get()));
}

const WIDE = "(min-width: 1100px)";

/** Đủ rộng để đặt ô nhập và bản xem trước cạnh nhau. */
export function useWide(): boolean {
  return useSyncExternalStore(
    (listener) => {
      const query = window.matchMedia(WIDE);
      query.addEventListener("change", listener);
      return () => query.removeEventListener("change", listener);
    },
    () => window.matchMedia(WIDE).matches,
  );
}
