import { describe, expect, it } from "vitest";
import {
  ASPECT,
  clampView,
  cropRect,
  initialView,
  MAX_ZOOM,
  outputSize,
  pan,
  type Size,
  type View,
  zoomAt,
} from "../../src/admin/pages/profile/crop";

const IMAGES: Size[] = [
  { width: 3000, height: 4000 },
  { width: 4000, height: 3000 },
  { width: 800, height: 1000 },
  { width: 90, height: 3000 },
  { width: 1, height: 1 },
];

function expectInside(image: Size, view: View) {
  const rect = cropRect(image, view);
  expect(rect.x).toBeGreaterThanOrEqual(-1e-6);
  expect(rect.y).toBeGreaterThanOrEqual(-1e-6);
  expect(rect.x + rect.width).toBeLessThanOrEqual(image.width + 1e-6);
  expect(rect.y + rect.height).toBeLessThanOrEqual(image.height + 1e-6);
  expect(rect.width / rect.height).toBeCloseTo(ASPECT, 6);
}

describe.each(IMAGES)("ảnh $width×$height", (image) => {
  it("lúc mở: vùng cắt 4:5 lớn nhất, nằm trọn trong ảnh", () => {
    const view = initialView(image);
    const rect = cropRect(image, view);
    expectInside(image, view);
    expect(rect.width === image.width || Math.abs(rect.height - image.height) < 1e-6).toBe(true);
  });

  it("kéo quá đà hay phóng quá mức vẫn không lọt ra ngoài ảnh", () => {
    let view = initialView(image);
    for (const [x, y] of [[9, 9], [-9, 0], [0, -9], [0.3, -0.2]]) {
      view = pan(image, zoomAt(image, view, view.zoom * 2.7, { x: 0.1, y: 0.9 }), { x, y });
      expectInside(image, view);
      expect(view.zoom).toBeLessThanOrEqual(MAX_ZOOM);
    }
    expectInside(image, zoomAt(image, view, 0.01));
  });
});

describe("thao tác", () => {
  const image = { width: 3000, height: 4000 };
  const middle: View = { x: 1500, y: 2000, zoom: 2 };

  it("ảnh đi theo tay: kéo sang phải nửa khung thì vùng cắt lùi sang trái nửa khung", () => {
    const before = cropRect(image, middle);
    const after = cropRect(image, pan(image, middle, { x: 0.5, y: 0 }));
    expect(before.x - after.x).toBeCloseTo(before.width / 2, 6);
    expect(after.y).toBeCloseTo(before.y, 6);
  });

  it("phóng to: điểm dưới con trỏ đứng yên", () => {
    const anchor = { x: 0.25, y: 0.7 };
    const under = (view: View) => {
      const rect = cropRect(image, view);
      return [rect.x + anchor.x * rect.width, rect.y + anchor.y * rect.height];
    };
    const [x, y] = under(middle);
    const [nextX, nextY] = under(zoomAt(image, middle, 3.5, anchor));
    expect(nextX).toBeCloseTo(x, 6);
    expect(nextY).toBeCloseTo(y, 6);
  });

  it("clampView đưa giá trị vô lý về trong giới hạn", () => {
    expect(clampView(image, { x: -50, y: 99_999, zoom: 100 }).zoom).toBe(MAX_ZOOM);
    expectInside(image, clampView(image, { x: -50, y: 99_999, zoom: 0 }));
  });
});

describe("outputSize", () => {
  it("thu ảnh lớn về 800×1000", () => {
    expect(outputSize({ x: 0, y: 0, width: 3000, height: 3750 })).toEqual({ width: 800, height: 1000 });
  });
  it("không phóng to ảnh nhỏ", () => {
    expect(outputSize({ x: 0, y: 0, width: 200, height: 250 })).toEqual({ width: 200, height: 250 });
  });
  it("vùng cắt nhỏ hơn 1 điểm ảnh vẫn ra ảnh hợp lệ", () => {
    expect(outputSize({ x: 0, y: 0, width: 0.2, height: 0.25 })).toEqual({ width: 1, height: 1 });
  });
});
