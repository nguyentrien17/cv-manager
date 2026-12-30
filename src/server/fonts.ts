import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import type { FontId } from "../cv/schema";

/**
 * Phông chữ lấy từ gói @fontsource trong node_modules, không tải từ Google Fonts:
 * trang công khai không gửi địa chỉ của người xem cho bên thứ ba và PDF xuất được khi mất mạng.
 */

const require = createRequire(import.meta.url);

const PACKAGES: Record<FontId, string> = {
  "be-vietnam": "@fontsource/be-vietnam-pro",
  inter: "@fontsource/inter",
  "source-serif": "@fontsource/source-serif-4",
};

/** Kiểu chữ mà các mẫu CV dùng. Dùng tệp tĩnh từng độ đậm để PDF giữ đúng lớp chữ. */
const SHEETS = ["400", "600", "700", "400-italic"];
const SUBSETS = /-(latin|latin-ext|vietnamese|extra)-\d+-(normal|italic)\.woff2$/;

type Face = { file: string; css: string };

function load(font: FontId): { dir: string; faces: Face[] } {
  const dir = path.dirname(require.resolve(`${PACKAGES[font]}/400.css`));
  const faces: Face[] = [];
  for (const sheet of SHEETS) {
    const css = readFileSync(path.join(dir, `${sheet}.css`), "utf8");
    for (const block of css.match(/@font-face\s*\{[^}]*\}/g) ?? []) {
      const file = /url\(\.\/files\/([^)]+\.woff2)\)/.exec(block)?.[1];
      if (file && SUBSETS.test(file)) faces.push({ file, css: block.replace(/\s+/g, " ") });
    }
  }
  if (faces.length === 0) throw new Error(`Không đọc được phông chữ từ ${PACKAGES[font]}`);
  return { dir: path.join(dir, "files"), faces };
}

const cache = new Map<FontId, ReturnType<typeof load>>();

function get(font: FontId) {
  let entry = cache.get(font);
  if (!entry) cache.set(font, (entry = load(font)));
  return entry;
}

/** Các tệp .woff2 mà một phông cần. */
export function fontFiles(font: FontId): string[] {
  return get(font).faces.map((face) => face.file);
}

/** Khối @font-face, đường dẫn tệp do nơi gọi quyết định (máy chủ, bản tĩnh hay nhúng thẳng). */
export function fontFaceCss(font: FontId, href: (file: string) => string): string {
  return get(font)
    .faces.map((face) => face.css.replace(/url\([^)]+\) format\([^)]+\)/, `url("${href(face.file)}") format("woff2")`))
    .join("\n");
}

/** Đường dẫn thật của một tệp phông; null nếu tên không nằm trong danh sách cho phép. */
export function fontFilePath(file: string): string | null {
  for (const font of Object.keys(PACKAGES) as FontId[]) {
    const { dir, faces } = get(font);
    if (faces.some((face) => face.file === file)) return path.join(dir, file);
  }
  return null;
}

/**
 * Phông cho PDF phải là tệp đầy đủ, không phải bộ @fontsource chia nhỏ theo nhóm ký tự.
 * Với bộ chia nhỏ, "quản" được ghép từ hai phông khác nhau và nhiều phần mềm đọc PDF tách
 * thành "quả n": hồ sơ sẽ trượt khi nhà tuyển dụng tìm theo từ khoá. Kích thước chữ của hai
 * bộ giống hệt nhau nên khung xem trước vẫn khớp với bản in.
 */
const FULL_FONTS: Record<FontId, { pkg: string; prefix: string; family: string }> = {
  "be-vietnam": { pkg: "@expo-google-fonts/be-vietnam-pro", prefix: "BeVietnamPro", family: "Be Vietnam Pro" },
  inter: { pkg: "@expo-google-fonts/inter", prefix: "Inter", family: "Inter" },
  "source-serif": { pkg: "@expo-google-fonts/source-serif-4", prefix: "SourceSerif4", family: "Source Serif 4" },
};
const FULL_STYLES = [
  { name: "400Regular", weight: 400, style: "normal" },
  { name: "600SemiBold", weight: 600, style: "normal" },
  { name: "700Bold", weight: 700, style: "normal" },
  { name: "400Regular_Italic", weight: 400, style: "italic" },
];

const embedded = new Map<FontId, string>();

/** @font-face nhúng sẵn dữ liệu, dùng khi in PDF để không phụ thuộc mạng hay máy chủ. */
export function embeddedFontCss(font: FontId): string {
  let css = embedded.get(font);
  if (!css) {
    const { pkg, prefix, family } = FULL_FONTS[font];
    const dir = path.dirname(require.resolve(`${pkg}/package.json`));
    css = FULL_STYLES.map(({ name, weight, style }) => {
      const data = readFileSync(path.join(dir, name, `${prefix}_${name}.ttf`)).toString("base64");
      return (
        `@font-face { font-family: "${family}"; font-style: ${style}; font-weight: ${weight}; ` +
        `src: url("data:font/ttf;base64,${data}") format("truetype"); }`
      );
    }).join("\n");
    embedded.set(font, css);
  }
  return css;
}
