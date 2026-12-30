/** Phép tính cắt ảnh, tách khỏi giao diện để kiểm thử được. Mọi toạ độ tính theo điểm ảnh của ảnh gốc. */

export type Size = { width: number; height: number };
export type Point = { x: number; y: number };
export type Rect = Point & Size;

/** Vùng đang chọn: tâm vùng cắt và mức phóng. Mức 1 là vùng lớn nhất còn nằm trọn trong ảnh. */
export type View = Point & { zoom: number };

/** Ảnh hồ sơ 4:5, đúng tỷ lệ khung ảnh trong các mẫu CV. */
export const ASPECT = 4 / 5;
export const MAX_ZOOM = 5;
const MAX_OUTPUT_WIDTH = 800;

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

export function cropSize(image: Size, zoom: number): Size {
  const width = Math.min(image.width, image.height * ASPECT) / zoom;
  return { width, height: width / ASPECT };
}

/** Đưa mức phóng và tâm về giới hạn để vùng cắt không bao giờ lọt ra ngoài ảnh. */
export function clampView(image: Size, view: View): View {
  const zoom = clamp(view.zoom, 1, MAX_ZOOM);
  const { width, height } = cropSize(image, zoom);
  return {
    zoom,
    x: clamp(view.x, width / 2, image.width - width / 2),
    y: clamp(view.y, height / 2, image.height - height / 2),
  };
}

/** Ảnh chân dung thường có khuôn mặt ở nửa trên, nên bắt đầu lệch lên một chút. */
export function initialView(image: Size): View {
  return clampView(image, { zoom: 1, x: image.width / 2, y: image.height * 0.42 });
}

export function cropRect(image: Size, view: View): Rect {
  const { width, height } = cropSize(image, view.zoom);
  return { x: view.x - width / 2, y: view.y - height / 2, width, height };
}

/** Kéo ảnh đi `move`, tính theo phần của khung (0.5 là nửa khung). Kéo sang phải thì vùng cắt lùi sang trái. */
export function pan(image: Size, view: View, move: Point): View {
  const { width, height } = cropSize(image, view.zoom);
  return clampView(image, { ...view, x: view.x - move.x * width, y: view.y - move.y * height });
}

/** Phóng tới mức `zoom` mà điểm `anchor` (0–1 trong khung) đứng yên dưới con trỏ hoặc giữa hai ngón tay. */
export function zoomAt(image: Size, view: View, zoom: number, anchor: Point = { x: 0.5, y: 0.5 }): View {
  const next = clamp(zoom, 1, MAX_ZOOM);
  const before = cropSize(image, view.zoom);
  const after = cropSize(image, next);
  return clampView(image, {
    zoom: next,
    x: view.x + (anchor.x - 0.5) * (before.width - after.width),
    y: view.y + (anchor.y - 0.5) * (before.height - after.height),
  });
}

/** Kích thước ảnh lưu lại: tối đa 800px chiều ngang và không phóng to ảnh nhỏ. */
export function outputSize(rect: Rect): Size {
  const width = Math.max(1, Math.round(Math.min(rect.width, MAX_OUTPUT_WIDTH)));
  return { width, height: Math.round(width / ASPECT) };
}
