/** Ảnh PNG 1×1 hợp lệ. */
export const PNG = new Uint8Array(
  Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
    "base64",
  ),
);

/** Chỉ đúng phần đầu của tệp JPEG và WebP: máy chủ nhận dạng theo phần đó, không giải mã ảnh. */
export const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1]);
export const WEBP = new Uint8Array(Buffer.from("RIFF\x24\0\0\0WEBPVP8 ", "latin1"));
export const GIF = new Uint8Array(Buffer.from("GIF89a\x01\0\x01\0", "latin1"));
export const SVG = new Uint8Array(
  Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'),
);
