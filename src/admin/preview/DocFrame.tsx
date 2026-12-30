import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import a4Css from "../../cv/styles/a4.css?inline";
import webCss from "../../cv/styles/web.css?inline";
import type { FontId } from "../../cv/schema";
import { cx } from "../ui";

export const A4_WIDTH = 794;
const A4_HEIGHT = 1123;

/**
 * Khung hiển thị CV cách ly khỏi CSS của trang quản trị.
 *
 * Nội dung được gắn thẳng vào iframe bằng portal nên gõ tới đâu thấy tới đó, không nạp
 * lại tài liệu và không nhấp nháy. Khung bên trong luôn rộng `docWidth` px rồi được thu
 * nhỏ cho vừa chỗ trống, nên bố cục y hệt bản thật dù màn hình nhỏ.
 */
export function DocFrame({
  css,
  font,
  title,
  docWidth = A4_WIDTH,
  minHeight = css === "a4" ? A4_HEIGHT : 600,
  maxScale = 1,
  interactive = true,
  className,
  onReady,
  children,
}: {
  css: "a4" | "web";
  font: FontId;
  /** Tên khung cho trình đọc màn hình. */
  title: string;
  docWidth?: number;
  minHeight?: number;
  maxScale?: number;
  /** false: chỉ là hình thu nhỏ, bấm xuyên qua. */
  interactive?: boolean;
  className?: string;
  /** Gọi khi tài liệu đã nạp xong CSS và phông (và gọi lại mỗi khi đổi phông). */
  onReady?: (doc: Document) => void;
  children: ReactNode;
}) {
  const holder = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const ready = useRef(onReady);
  const [body, setBody] = useState<HTMLElement | null>(null);
  const [available, setAvailable] = useState(0);
  const [height, setHeight] = useState(minHeight);

  useEffect(() => {
    ready.current = onReady;
  });

  useLayoutEffect(() => {
    const element = holder.current;
    if (!element) return;
    setAvailable(element.clientWidth);
    const observer = new ResizeObserver(() => setAvailable(element.clientWidth));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!body) return;
    const measure = () => setHeight(Math.max(minHeight, Math.ceil(body.getBoundingClientRect().height)));
    const observer = new ResizeObserver(measure);
    observer.observe(body);
    measure();
    return () => observer.disconnect();
  }, [body, minHeight]);

  useEffect(() => {
    if (!body) return;
    const doc = body.ownerDocument;
    let cancelled = false;
    void doc.fonts.ready.then(() => {
      if (!cancelled) ready.current?.(doc);
    });
    return () => {
      cancelled = true;
    };
  }, [body, font]);

  const srcDoc =
    `<!doctype html><html><head><meta charset="utf-8"><base target="_blank">` +
    `<link rel="stylesheet" href="/fonts/be-vietnam.css"><link rel="stylesheet" href="/fonts/inter.css">` +
    `<link rel="stylesheet" href="/fonts/source-serif.css">` +
    `<style>${css === "a4" ? a4Css : webCss}</style></head><body></body></html>`;
  const scale = available > 0 ? Math.min(maxScale, available / docWidth) : 0;

  return (
    <div ref={holder} className={cx("w-full overflow-hidden", className)}>
      <div className="relative mx-auto" style={{ width: docWidth * scale, height: height * scale }}>
        <iframe
          ref={frame}
          title={title}
          srcDoc={srcDoc}
          sandbox="allow-same-origin allow-popups"
          tabIndex={interactive ? undefined : -1}
          onLoad={() => setBody(frame.current?.contentDocument?.body ?? null)}
          className={cx("absolute top-0 left-0 border-0 bg-white", !interactive && "pointer-events-none")}
          style={{ width: docWidth, height, transform: `scale(${scale})`, transformOrigin: "0 0" }}
        />
      </div>
      {body && createPortal(children, body)}
    </div>
  );
}
