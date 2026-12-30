import { type KeyboardEvent, type PointerEvent, useEffect, useId, useRef, useState } from "react";
import { MAX_PHOTO_BYTES } from "../../../shared/api";
import { useAction } from "../../shell/actions";
import { Button, Modal, Spinner } from "../../ui";
import { cropRect, initialView, MAX_ZOOM, outputSize, pan, type Point, type Rect, type View, zoomAt } from "./crop";

/** Chọn phần ảnh giữ lại bằng cách kéo, chụm hai ngón, lăn chuột, thanh trượt hoặc phím mũi tên. */
export function CropDialog({
  file,
  onClose,
  onDone,
}: {
  file: File;
  onClose: () => void;
  onDone: (photo: Blob) => Promise<void>;
}) {
  const [image, setImage] = useState<HTMLImageElement | "unreadable" | null>(null);
  const [view, setView] = useState<View | null>(null);
  const zoomId = useId();

  useEffect(() => {
    const url = URL.createObjectURL(file);
    const element = new Image();
    let closed = false;
    element.onload = () => {
      if (closed) return;
      setImage(element);
      setView(initialView(element));
    };
    element.onerror = () => {
      if (!closed) setImage("unreadable");
    };
    element.src = url;
    return () => {
      closed = true;
      URL.revokeObjectURL(url);
    };
  }, [file]);

  const ready = image !== null && image !== "unreadable" && view !== null;
  const save = useAction(async () => {
    if (ready) await onDone(await cutOut(image, cropRect(image, view)));
  });

  return (
    <Modal
      open
      onOpenChange={onClose}
      title="Căn ảnh"
      footer={
        <>
          <Button onClick={onClose}>Huỷ</Button>
          <Button variant="primary" disabled={!ready} loading={save.isPending} onClick={() => save.mutate()}>
            Dùng ảnh này
          </Button>
        </>
      }
    >
      {image === "unreadable" ? (
        <p role="alert" className="py-6 text-center text-danger">
          Không đọc được tệp này. Hãy chọn ảnh JPG, PNG hoặc WebP; ảnh HEIC của iPhone cần đổi sang JPG trước.
        </p>
      ) : !ready ? (
        <Spinner label="Đang mở ảnh…" />
      ) : (
        <div className="flex flex-wrap items-center justify-center gap-x-8 gap-y-4">
          <CropFrame image={image} view={view} onChange={(change) => setView((now) => now && change(now))} />
          <div className="w-full max-w-60">
            <label htmlFor={zoomId} className="block text-sm font-semibold">
              Phóng to
            </label>
            <input
              id={zoomId}
              type="range"
              min={1}
              max={MAX_ZOOM}
              step={0.01}
              value={view.zoom}
              aria-valuetext={`${Math.round(view.zoom * 100)}%`}
              onChange={(event) => setView(zoomAt(image, view, Number(event.target.value)))}
              className="h-11 w-full accent-brand"
            />
            <p className="text-sm text-muted">
              Kéo ảnh để chỉnh vị trí.{" "}
              <span className="hidden pointer-coarse:inline">Chụm hai ngón để phóng to.</span>
              <span className="pointer-coarse:hidden">Bằng bàn phím: chọn khung ảnh rồi dùng các phím mũi tên.</span>
            </p>
          </div>
        </div>
      )}
    </Modal>
  );
}

const ARROWS: Record<string, Point> = {
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
};

function CropFrame({
  image,
  view,
  onChange,
}: {
  image: HTMLImageElement;
  view: View;
  onChange: (change: (view: View) => View) => void;
}) {
  const frame = useRef<HTMLDivElement>(null);
  const fingers = useRef(new Map<number, Point>());
  const change = useRef(onChange);
  useEffect(() => {
    change.current = onChange;
  });

  useEffect(() => {
    const element = frame.current;
    if (!element) return;
    // React gắn sự kiện wheel ở chế độ passive nên không chặn được việc cuộn cả hộp thoại.
    const zoomByWheel = (event: WheelEvent) => {
      event.preventDefault();
      const anchor = positionIn(element, event);
      change.current((now) => zoomAt(image, now, now.zoom * Math.exp(-event.deltaY * 0.0015), anchor));
    };
    element.addEventListener("wheel", zoomByWheel, { passive: false });
    return () => element.removeEventListener("wheel", zoomByWheel);
  }, [image]);

  const drag = (event: PointerEvent<HTMLDivElement>) => {
    const from = fingers.current.get(event.pointerId);
    if (!from) return;
    const to = positionIn(event.currentTarget, event);
    fingers.current.set(event.pointerId, to);
    const other = [...fingers.current].find(([id]) => id !== event.pointerId)?.[1];
    if (!other) return onChange((now) => pan(image, now, { x: to.x - from.x, y: to.y - from.y }));
    // Hai ngón: ảnh đi theo điểm giữa hai ngón và phóng theo khoảng cách giữa chúng.
    const spread = distance(to, other) / Math.max(distance(from, other), 0.01);
    onChange((now) =>
      zoomAt(image, pan(image, now, { x: (to.x - from.x) / 2, y: (to.y - from.y) / 2 }), now.zoom * spread, {
        x: (to.x + other.x) / 2,
        y: (to.y + other.y) / 2,
      }),
    );
  };

  const moveByKey = (event: KeyboardEvent) => {
    const direction = ARROWS[event.key];
    if (!direction) return;
    event.preventDefault();
    const step = event.shiftKey ? 0.1 : 0.02;
    onChange((now) => pan(image, now, { x: direction.x * step, y: direction.y * step }));
  };

  const release = (event: PointerEvent) => fingers.current.delete(event.pointerId);
  const rect = cropRect(image, view);
  return (
    <div
      ref={frame}
      role="application"
      tabIndex={0}
      aria-label="Khung ảnh. Dùng phím mũi tên để dời ảnh, giữ Shift để dời nhanh."
      className="relative aspect-[4/5] h-[min(20rem,46dvh)] cursor-grab touch-none overflow-hidden rounded-lg border border-line-strong bg-white select-none active:cursor-grabbing"
      onKeyDown={moveByKey}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        fingers.current.set(event.pointerId, positionIn(event.currentTarget, event));
      }}
      onPointerMove={drag}
      onPointerUp={release}
      onPointerCancel={release}
    >
      <img
        src={image.src}
        alt=""
        draggable={false}
        className="absolute max-w-none"
        style={{
          width: `${(image.naturalWidth / rect.width) * 100}%`,
          height: `${(image.naturalHeight / rect.height) * 100}%`,
          left: `${(-rect.x / rect.width) * 100}%`,
          top: `${(-rect.y / rect.height) * 100}%`,
        }}
      />
    </div>
  );
}

/** Vị trí con trỏ trong khung, 0–1 theo mỗi chiều. */
function positionIn(frame: Element, event: { clientX: number; clientY: number }): Point {
  const box = frame.getBoundingClientRect();
  return { x: (event.clientX - box.left) / box.width, y: (event.clientY - box.top) / box.height };
}

/** Khung cao hơn rộng nên phải đổi về cùng đơn vị trước khi đo khoảng cách. */
const distance = (a: Point, b: Point) => Math.hypot((a.x - b.x) * 4, (a.y - b.y) * 5);

/** WebP giữ được nền trong suốt và nhẹ hơn PNG; trình duyệt không nén được WebP thì tự trả về PNG. */
async function cutOut(image: HTMLImageElement, rect: Rect): Promise<Blob> {
  const canvas = document.createElement("canvas");
  Object.assign(canvas, outputSize(rect));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Trình duyệt không tạo được canvas");
  context.imageSmoothingQuality = "high";
  context.drawImage(image, rect.x, rect.y, rect.width, rect.height, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", 0.92));
  if (!blob || blob.size > MAX_PHOTO_BYTES) throw new Error("Không nén được ảnh xuống dưới 5 MB");
  return blob;
}
