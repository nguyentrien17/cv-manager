/**
 * Tính các sắc độ từ một màu nhấn duy nhất.
 *
 * Người dùng chọn màu tự do nên phải tự bảo đảm chữ luôn đọc được: màu quá nhạt
 * thì làm đậm lại trước khi dùng cho chữ trên nền trắng.
 */

type Rgb = readonly [number, number, number];

const WHITE = "#ffffff";
const INK = "#111827";
/** Ngưỡng tương phản WCAG AA cho chữ thường. */
export const MIN_CONTRAST = 4.5;

function toRgb(hex: string): Rgb {
  const value = Number.parseInt(hex.slice(1), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

function toHex(rgb: Rgb): string {
  return `#${rgb.map((c) => Math.round(c).toString(16).padStart(2, "0")).join("")}`;
}

function luminance(hex: string): number {
  const [r, g, b] = toRgb(hex).map((c) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** Trộn hai màu, `amount` là tỷ lệ của màu thứ hai (0–1). */
export function mix(a: string, b: string, amount: number): string {
  const from = toRgb(a);
  const to = toRgb(b);
  return toHex([0, 1, 2].map((i) => from[i] + (to[i] - from[i]) * amount) as unknown as Rgb);
}

/** Màu nhấn dùng được cho chữ trên `background`; tự làm đậm khi màu gốc quá nhạt. */
export function readableAccent(accent: string, background = WHITE): string {
  for (let step = 0; step <= 20; step++) {
    const candidate = mix(accent, "#000000", step * 0.05);
    if (contrast(candidate, background) >= MIN_CONTRAST) return candidate;
  }
  return INK;
}

/** Màu chữ trên một nền bất kỳ: ưu tiên trắng, rồi xanh đen; nền màu trung tính thì đen hẳn mới đủ rõ. */
export function textOn(background: string): string {
  return [WHITE, INK].find((color) => contrast(color, background) >= MIN_CONTRAST) ?? "#000000";
}

export type AccentVars = Record<
  "--accent" | "--accent-ink" | "--on-accent" | "--on-accent-soft" | "--accent-soft" | "--accent-line",
  string
>;

export function accentVars(accent: string): AccentVars {
  const soft = mix(accent, WHITE, 0.92);
  const onAccent = textOn(accent);
  const onAccentSoft = mix(onAccent, accent, 0.12);
  return {
    "--accent": accent,
    "--accent-ink": readableAccent(accent, soft),
    "--on-accent": onAccent,
    "--on-accent-soft": contrast(onAccentSoft, accent) >= MIN_CONTRAST ? onAccentSoft : onAccent,
    "--accent-soft": soft,
    "--accent-line": mix(accent, WHITE, 0.68),
  };
}
