import { describe, expect, it } from "vitest";
import { exactTime, formatWait, relativeTime } from "../../src/admin/shell/time";

/** Giờ địa phương, để kết quả không phụ thuộc múi giờ của máy chạy kiểm thử. */
const at = (day: number, hour: number, minute = 0, month = 3) => new Date(2026, month - 1, day, hour, minute).getTime();

describe("relativeTime", () => {
  const now = at(12, 15, 30);

  it.each([
    ["vừa xong", at(12, 15, 30)],
    ["1 phút trước", at(12, 15, 29)],
    ["59 phút trước", at(12, 14, 31)],
    ["1 giờ trước", at(12, 14, 30)],
    ["15 giờ trước", at(12, 0, 5)],
    ["hôm qua lúc 23:50", at(11, 23, 50)],
    ["2 ngày trước", at(10, 23, 59)],
    ["6 ngày trước", at(6, 8)],
    ["ngày 05/03/2026", at(5, 8)],
  ])("%s", (expected, time) => {
    expect(relativeTime(time, now)).toBe(expected);
  });

  it("qua nửa đêm chưa lâu thì vẫn đếm theo giờ", () => {
    expect(relativeTime(at(11, 23), at(12, 1))).toBe("2 giờ trước");
    expect(relativeTime(at(11, 18), at(12, 1))).toBe("hôm qua lúc 18:00");
  });

  it("đồng hồ máy chủ chạy nhanh hơn máy xem thì không ra số âm", () => {
    expect(relativeTime(now + 5_000, now)).toBe("vừa xong");
  });

  it("ngày hôm qua tính theo lịch, kể cả khi sang tháng", () => {
    expect(relativeTime(at(28, 9, 0, 2), at(1, 20))).toBe("hôm qua lúc 09:00");
  });
});

it("exactTime ghi đủ giờ và ngày tháng năm", () => {
  expect(exactTime(at(9, 7, 5))).toBe("07:05 ngày 09/03/2026");
});

it.each([
  [0, "0 giây"],
  [45, "45 giây"],
  [60, "1 phút"],
  [125, "2 phút 5 giây"],
  [900, "15 phút"],
])("formatWait(%i) = %s", (seconds, expected) => {
  expect(formatWait(seconds)).toBe(expected);
});
