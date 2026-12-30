import { Link } from "@tanstack/react-router";
import { ArrowLeft, Ellipsis, ExternalLink, FileDown, Redo2, Save, Undo2 } from "lucide-react";
import { type ReactNode, useEffect, useRef } from "react";
import { publicPath } from "../pages/dashboard/publicLink";
import { useNow } from "../shell/time";
import { Badge, Button, buttonClass, cx, IconButton, Menu, MenuItem } from "../ui";
import { useEditor } from "./state";
import type { Saver } from "./useSave";

export type Travel = { undo: () => void; redo: () => void };

/** `switcher` là nút chuyển "Soạn / Xem trước" trên màn hình chưa đủ rộng cho hai khung. */
export function Toolbar({ saver, travel, switcher }: { saver: Saver; travel: Travel; switcher: ReactNode }) {
  const title = useEditor((state) => state.history.present.title);
  const slug = useEditor((state) => state.base.input.slug);
  const published = useEditor((state) => state.base.input.status === "published");
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    document.title = `${title.trim() || "CV chưa đặt tên"} – Quản lý CV`;
  }, [title]);
  // Trang mở không qua nạp lại tài liệu, nên phải tự đưa trình đọc màn hình tới tên CV.
  useEffect(() => heading.current?.focus({ preventScroll: true }), []);

  const publicHref = publicPath(slug);
  const viewLabel = published ? "Xem trang công khai" : "Xem thử trang công khai";
  return (
    <header className="z-20 flex min-h-14 items-center gap-1 border-b border-line bg-surface py-1.5 pr-[max(0.5rem,env(safe-area-inset-right))] pl-[max(0.25rem,env(safe-area-inset-left))] sm:gap-2 sm:pr-[max(1rem,env(safe-area-inset-right))] sm:pl-[max(0.5rem,env(safe-area-inset-left))]">
      <Link
        to="/"
        aria-label="Về danh sách CV"
        title="Về danh sách CV"
        className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-ink/6 hover:text-ink pointer-coarse:size-11"
      >
        <ArrowLeft aria-hidden className="size-5" />
      </Link>
      <div className="@container min-w-0 flex-1">
        <h1 ref={heading} tabIndex={-1} className="truncate leading-snug font-bold outline-none">
          {title.trim() || "CV chưa đặt tên"}
        </h1>
        <div className="flex items-center gap-1.5 text-[13px] leading-tight whitespace-nowrap sm:gap-2">
          {/* Chật quá thì bỏ nhãn này trước, để tình trạng lưu luôn đọc được trọn vẹn. */}
          <span className="hidden @min-[12.5rem]:inline-flex">
            <Badge tone={published ? "ok" : "neutral"}>{published ? "Công khai" : "Bản nháp"}</Badge>
          </span>
          <SaveState saver={saver} />
        </div>
      </div>

      <UndoButtons travel={travel} className="hidden sm:flex" />
      {switcher && <div className="hidden w-52 shrink-0 sm:block">{switcher}</div>}
      <div className="hidden shrink-0 items-center gap-2 lg:flex">
        <a href={publicHref} target="_blank" rel="noreferrer" className={buttonClass("ghost", "md", "px-3")}>
          <ExternalLink aria-hidden className="size-4" />
          {viewLabel}
        </a>
        <Button icon={FileDown} loading={saver.isMakingPdf} onClick={saver.startPdf}>
          Tải PDF
        </Button>
        {published && (
          <p className="hidden w-32 text-right text-xs leading-tight text-muted min-[1200px]:block">
            Bấm Lưu là trang công khai đổi ngay
          </p>
        )}
      </div>
      <SaveButton saver={saver} />
      <div className="lg:hidden">
        <Menu trigger={<IconButton label="Thao tác khác" icon={Ellipsis} />}>
          <MenuItem icon={FileDown} disabled={saver.isMakingPdf} onSelect={saver.startPdf}>
            Tải PDF
          </MenuItem>
          <MenuItem icon={ExternalLink} onSelect={() => window.open(publicHref, "_blank", "noopener")}>
            {viewLabel}
          </MenuItem>
        </Menu>
      </div>
    </header>
  );
}

export function UndoButtons({ travel, className }: { travel: Travel; className?: string }) {
  const canUndo = useEditor((state) => state.history.past.length > 0);
  const canRedo = useEditor((state) => state.history.future.length > 0);
  return (
    <div className={cx("shrink-0", className)}>
      <IconButton label="Hoàn tác (Ctrl+Z)" icon={Undo2} disabled={!canUndo} onClick={travel.undo} />
      <IconButton label="Làm lại (Ctrl+Y)" icon={Redo2} disabled={!canRedo} onClick={travel.redo} />
    </div>
  );
}

function SaveButton({ saver }: { saver: Saver }) {
  const dirty = useEditor((state) => state.dirty);
  // Không khoá nút khi đã lưu: bấm thêm cũng vô hại, mà nút mờ dễ bị hiểu là hỏng.
  return (
    <Button
      variant={dirty ? "primary" : "secondary"}
      icon={Save}
      loading={saver.isSaving}
      onClick={saver.startSave}
      title="Lưu (Ctrl+S)"
      className="px-3 sm:px-4"
    >
      Lưu
    </Button>
  );
}

const clock = new Intl.DateTimeFormat("vi-VN", { hour: "2-digit", minute: "2-digit" });
const day = new Intl.DateTimeFormat("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric" });

function SaveState({ saver }: { saver: Saver }) {
  const dirty = useEditor((state) => state.dirty);
  const savedAt = useEditor((state) => state.base.savedAt);
  const now = useNow();
  const today = new Date(savedAt).toDateString() === new Date(now).toDateString();
  const [text, tone] = saver.isSaving
    ? ["Đang lưu…", "text-muted"]
    : dirty
      ? [saver.failed ? "Lưu bị lỗi" : "Chưa lưu", saver.failed ? "font-semibold text-danger" : "font-semibold text-warn"]
      : [today ? `Đã lưu lúc ${clock.format(savedAt)}` : `Đã lưu ${day.format(savedAt)}`, "text-muted"];
  return (
    <span role="status" className={cx("truncate", tone)}>
      {text}
    </span>
  );
}
