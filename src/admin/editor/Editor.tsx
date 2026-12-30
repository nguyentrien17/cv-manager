import { useQuery } from "@tanstack/react-query";
import { Tabs } from "radix-ui";
import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import type { CvRecord, Profile } from "../../cv/schema";
import { cvsQuery } from "../queries";
import { cx, Segmented } from "../ui";
import { ContentTab } from "./content/ContentTab";
import { DesignTab } from "./design/DesignTab";
import { ConflictDialog, LeaveGuard } from "./dialogs";
import { caretAfter } from "./model/history";
import { EditorStore } from "./model/store";
import type { Place, TabId } from "./model/validate";
import { PreviewPane } from "./preview/PreviewPane";
import { SettingsTab } from "./settings/SettingsTab";
import { useShortcuts } from "./shortcuts";
import { StoreContext, useEditor, useStore, useWide } from "./state";
import { Toolbar, type Travel, UndoButtons } from "./Toolbar";
import { useDraft } from "./useDraft";
import { useReveal } from "./useReveal";
import { useSave } from "./useSave";
import { VersionsTab } from "./versions/VersionsTab";

const TABS: { id: TabId; label: string }[] = [
  { id: "content", label: "Nội dung" },
  { id: "design", label: "Giao diện" },
  { id: "settings", label: "Thiết lập" },
  { id: "versions", label: "Lịch sử" },
];

export function Editor({ cv, profile }: { cv: CvRecord; profile: Profile }) {
  const [store] = useState(() => new EditorStore(cv));
  return (
    <StoreContext value={store}>
      <Workspace cvId={cv.id} profile={profile} />
    </StoreContext>
  );
}

function Workspace({ cvId, profile }: { cvId: string; profile: Profile }) {
  const store = useStore();
  const wide = useWide();
  const saver = useSave(cvId);
  const travel = useTravel(wide);
  const pane = useEditor((state) => state.pane);
  const input = useEditor((state) => state.history.present);
  const savedAt = useEditor((state) => state.base.savedAt);

  useDraft(cvId);
  useFreshVersion(cvId);
  useShortcuts({ save: saver.startSave, ...travel });

  const switcher = wide ? null : (
    <Segmented
      legend="Khung đang xem"
      hideLegend
      value={pane}
      onChange={store.setPane}
      options={[
        { value: "edit", label: "Soạn" },
        { value: "preview", label: "Xem trước" },
      ]}
    />
  );
  const showing = (name: typeof pane) => wide || pane === name;
  // Khung khuất vẫn nằm nguyên chỗ, chỉ tàng hình: chuyển qua lại không mất vị trí cuộn hay ô đang mở.
  // `relative` để các ô ẩn (sr-only) cuộn theo khung, nếu không chúng kéo dài cả trang và lộ khoảng trống ở đáy.
  const paneClass = (name: typeof pane) =>
    cx("relative row-start-1 min-h-0 min-w-0 overscroll-contain", showing(name) ? "" : "invisible");

  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      {/* Hai khung tự cuộn riêng nên trang không cần chừa chỗ cho thanh cuộn chung. */}
      <style>{"html { scrollbar-gutter: auto; }"}</style>
      <Toolbar saver={saver} travel={travel} switcher={switcher} />
      <div
        className={cx(
          "grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)]",
          wide ? "grid-cols-[minmax(0,5fr)_minmax(0,6fr)]" : "grid-cols-[minmax(0,1fr)]",
        )}
      >
        <FormPane className={cx(paneClass("edit"), "col-start-1", wide && "border-r border-line")} cvId={cvId} profile={profile} />
        <section
          aria-label="Xem trước"
          className={cx(paneClass("preview"), "overflow-auto", wide ? "col-start-2" : "col-start-1")}
        >
          <PreviewPane cvId={cvId} input={input} savedAt={savedAt} profile={profile} visible={showing("preview")} />
        </section>
      </div>
      {switcher && <BottomBar travel={travel}>{switcher}</BottomBar>}
      <ConflictDialog saver={saver} />
      <LeaveGuard cvId={cvId} saver={saver} />
    </div>
  );
}

/** Trên điện thoại dọc: nút chuyển khung và hoàn tác nằm sát ngón cái. */
function BottomBar({ travel, children }: { travel: Travel; children: ReactNode }) {
  return (
    <div className="flex items-center gap-1 border-t border-line bg-surface px-2 pt-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] sm:hidden">
      <UndoButtons travel={travel} className="flex" />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

function FormPane({ cvId, profile, className }: { cvId: string; profile: Profile; className: string }) {
  const store = useStore();
  const tab = useEditor((state) => state.tab);
  const pane = useRef<HTMLDivElement>(null);
  const scrolled = useRef<Partial<Record<TabId, number>>>({});
  useReveal(pane);

  // Quay lại thẻ đã xem thì về đúng chỗ đang đọc dở.
  useLayoutEffect(() => {
    const element = pane.current;
    if (!element) return;
    const positions = scrolled.current;
    element.scrollTop = positions[tab] ?? 0;
    const remember = () => {
      positions[tab] = element.scrollTop;
    };
    element.addEventListener("scroll", remember, { passive: true });
    return () => element.removeEventListener("scroll", remember);
  }, [tab]);

  return (
    <Tabs.Root
      ref={pane}
      value={tab}
      onValueChange={(value) => store.setTab(value as TabId)}
      className={cx(className, "scroll-pt-16 overflow-x-hidden overflow-y-auto")}
    >
      <Tabs.List
        aria-label="Phần cần sửa"
        className="z-10 flex border-b border-line bg-surface px-1 sm:px-3 [@media(min-height:560px)]:sticky [@media(min-height:560px)]:top-0"
      >
        {TABS.map(({ id, label }) => (
          <Tabs.Trigger
            key={id}
            value={id}
            className="-mb-px min-h-11 flex-1 border-b-2 border-transparent px-1 text-[15px] font-semibold whitespace-nowrap text-muted hover:text-ink data-[state=active]:border-brand data-[state=active]:text-brand sm:flex-none sm:px-4"
          >
            {label}
          </Tabs.Trigger>
        ))}
      </Tabs.List>
      <div className="mx-auto max-w-3xl px-3 pt-4 pb-24 sm:px-5">
        {/* Thẻ nào cũng có nút hoặc ô nhập, nên bản thân khung không cần là một điểm dừng của phím Tab. */}
        <Tabs.Content value="content" tabIndex={-1} className="outline-none">
          <ContentTab cvId={cvId} />
        </Tabs.Content>
        <Tabs.Content value="design" tabIndex={-1} className="outline-none">
          <DesignTab profile={profile} />
        </Tabs.Content>
        <Tabs.Content value="settings" tabIndex={-1} className="outline-none">
          <SettingsTab cvId={cvId} profile={profile} />
        </Tabs.Content>
        <Tabs.Content value="versions" tabIndex={-1} className="outline-none">
          <VersionsTab cvId={cvId} profile={profile} />
        </Tabs.Content>
      </div>
    </Tabs.Root>
  );
}

/** Hoàn tác, làm lại rồi đưa người dùng tới chỗ vừa đổi, kể cả khi nó ở thẻ khác hay mục đang gập. */
function useTravel(wide: boolean): Travel {
  const store = useStore();
  const travel = (step: () => Place | null) => {
    const active = document.activeElement;
    const field = active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement ? active : null;
    const before = field?.value ?? "";
    let place: Place | null = null;
    flushSync(() => {
      place = step();
    });
    if (field && field.value !== before && field.selectionStart !== null) {
      const caret = caretAfter(before, field.value);
      field.setSelectionRange(caret, caret);
    }
    // Đang ở khung xem trước, hoặc đổi giao diện khi bản xem trước nằm ngay bên cạnh: đã thấy kết quả rồi.
    if (!place || (!wide && store.get().pane === "preview")) return;
    if (wide && (place as Place).tab === "design") return;
    store.reveal(place);
  };
  return { undo: () => travel(store.undo), redo: () => travel(store.redo) };
}

/** CV được lưu ở thẻ khác mà ở đây chưa sửa gì: lấy luôn bản mới, khỏi để tới lúc lưu mới báo trùng. */
function useFreshVersion(cvId: string) {
  const store = useStore();
  const { data } = useQuery({ ...cvsQuery, refetchOnMount: "always" });
  const latest = data?.find((cv) => cv.id === cvId);
  useEffect(() => {
    const { base, dirty } = store.get();
    if (latest && latest.version > base.version && !dirty) store.adopt(latest);
  }, [latest, store]);
}
