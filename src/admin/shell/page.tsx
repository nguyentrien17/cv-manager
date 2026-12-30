import { RotateCcw } from "lucide-react";
import { type ReactNode, type RefObject, useEffect, useId, useRef } from "react";
import { errorMessage } from "../api";
import { Button, cx } from "../ui";

/** Trang mở đầu tiên giữ tiêu điểm mặc định của trình duyệt; từ trang thứ hai mới chuyển. */
let firstPageShown = false;

/**
 * Đặt tiêu đề thẻ trình duyệt và đưa tiêu điểm tới tiêu đề trang vừa mở. Chuyển trang ở đây
 * không nạp lại tài liệu, nên nếu không làm vậy trình đọc màn hình sẽ im lặng và phím Tab
 * vẫn đứng ở nút vừa bấm.
 */
export function usePageTitle(title: string): RefObject<HTMLHeadingElement | null> {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    document.title = `${title} – Quản lý CV`;
    if (firstPageShown) heading.current?.focus({ preventScroll: true });
    firstPageShown = true;
  }, [title]);
  return heading;
}

export function PageHeading({ title, children }: { title: string; children?: ReactNode }) {
  const heading = usePageTitle(title);
  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
      <h1 ref={heading} tabIndex={-1} className="text-2xl font-bold outline-none">
        {title}
      </h1>
      {children}
    </div>
  );
}

/** Khối trắng chứa các FormSection của trang Thông tin cá nhân và Cài đặt. */
export function FormPanel({ children }: { children: ReactNode }) {
  return <div className="rounded-xl border border-line bg-surface px-4 sm:px-6">{children}</div>;
}

/** Tên mục và giải thích ở cột trái, các ô nhập ở cột phải; màn hình hẹp thì xếp dọc. */
export function FormSection({
  id,
  title,
  description,
  className,
  children,
}: {
  id?: string;
  title: string;
  description?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  const headingId = useId();
  return (
    <section
      id={id}
      aria-labelledby={headingId}
      className={cx(
        "grid scroll-mt-20 gap-4 border-t border-line py-6 first:border-t-0 lg:grid-cols-[17rem_minmax(0,1fr)] lg:gap-10",
        className,
      )}
    >
      <div>
        <h2 id={headingId} className="font-bold">
          {title}
        </h2>
        {description && <div className="mt-1 space-y-2 text-sm text-muted">{description}</div>}
      </div>
      <div className="min-w-0 space-y-4">{children}</div>
    </section>
  );
}

export function LoadError({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  return (
    <div role="alert" className="rounded-xl border border-line bg-surface p-6 text-center">
      <p>{errorMessage(error)}</p>
      <Button className="mt-4" icon={RotateCcw} onClick={onRetry}>
        Thử lại
      </Button>
    </div>
  );
}
