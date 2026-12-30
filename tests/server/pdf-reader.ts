import { inflateSync } from "node:zlib";

/**
 * Đọc chữ trong PDF do Chrome in ra, theo đúng thứ tự phần mềm lọc hồ sơ nhìn thấy.
 * Chỉ đủ cho định dạng của Skia (bộ xuất PDF của Chrome), nhờ vậy kiểm thử không cần công cụ ngoài.
 */
export type PdfText = {
  pages: number;
  /** Tên các phông được nhúng, đã bỏ tiền tố ABCDEF+; nhúng hai lần thì có hai phần tử. */
  fonts: string[];
  /** Mỗi phần tử là một đoạn chữ liền, vẽ bằng đúng một phông. */
  runs: string[];
};

export function readPdf(bytes: Uint8Array): PdfText {
  const raw = Buffer.from(bytes).toString("latin1");
  const objects = new Map<string, string>();
  for (const [, id, body] of raw.matchAll(/(\d+) 0 obj\r?\n([\s\S]*?)\r?\nendobj/g)) objects.set(id, body);

  const stream = (id: string) => {
    const body = objects.get(id)!;
    // Lấy theo độ dài đã khai: dữ liệu nén có thể tình cờ kết thúc bằng ký tự xuống dòng.
    const start = /stream\r?\n/.exec(body)!;
    const from = start.index + start[0].length;
    const data = body.slice(from, from + Number(/\/Length (\d+)/.exec(body)![1]));
    return inflateSync(Buffer.from(data, "latin1")).toString("latin1");
  };
  const dictionaries = [...objects].map(([id, body]) => ({ id, head: body.split("stream")[0] }));
  const fonts = dictionaries.filter(({ head }) => /\/Subtype \/Type0/.test(head));
  const maps = new Map(fonts.map(({ id, head }) => [id, unicodeMap(stream(/\/ToUnicode (\d+)/.exec(head)![1]))]));

  const pages = dictionaries.filter(({ head }) => /\/Type \/Page\b/.test(head));
  const runs = pages.flatMap(({ head }) => {
    const fontIds = new Map([...head.matchAll(/\/(F\d+) (\d+) 0 R/g)].map(([, name, id]) => [name, id]));
    return [...stream(/\/Contents (\d+)/.exec(head)![1]).matchAll(/\bBT\b[\s\S]*?\bET\b/g)].map(([block]) => {
      const map = maps.get(fontIds.get(/\/(F\d+) /.exec(block)![1])!)!;
      return [...block.matchAll(/<([0-9A-F]+)> Tj/g)]
        .flatMap(([, hex]) => hex.match(/.{4}/g)!)
        .map((glyph) => map.get(Number.parseInt(glyph, 16)) ?? "\uFFFD")
        .join("");
    });
  });
  return {
    pages: pages.length,
    fonts: fonts.map(({ head }) => /\/BaseFont \/(?:[A-Z]{6}\+)?([^\s/]+)/.exec(head)![1]).sort(),
    runs,
  };
}

/** Bảng "số hiệu nét chữ → ký tự" nằm kèm trong mỗi phông. */
function unicodeMap(cmap: string): Map<number, string> {
  const map = new Map<number, string>();
  const text = (hex: string) => String.fromCharCode(...hex.match(/.{4}/g)!.map((unit) => Number.parseInt(unit, 16)));
  for (const [, block] of cmap.matchAll(/beginbfchar([\s\S]*?)endbfchar/g))
    for (const [, glyph, unicode] of block.matchAll(/<(\w+)> <(\w+)>/g)) map.set(Number.parseInt(glyph, 16), text(unicode));
  for (const [, block] of cmap.matchAll(/beginbfrange([\s\S]*?)endbfrange/g))
    for (const [, first, last, unicode] of block.matchAll(/<(\w+)> <(\w+)> <(\w+)>/g)) {
      const start = Number.parseInt(first, 16);
      for (let glyph = start; glyph <= Number.parseInt(last, 16); glyph++)
        map.set(glyph, String.fromCharCode(Number.parseInt(unicode, 16) + glyph - start));
    }
  return map;
}
