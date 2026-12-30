import { describe, expect, it } from "vitest";
import { toggleBold } from "../../src/admin/editor/model/bold";
import { bulletsToText, cleanPasted, textToBullets, tidyBullets } from "../../src/admin/editor/model/bullets";
import { parseBold } from "../../src/cv/text";

describe("gạch đầu dòng trong một ô nhiều dòng", () => {
  it("đổi qua lại mà không làm mất dòng trống đang gõ dở", () => {
    for (const text of ["", "a", "a\n", "a\n\nb", "\n"]) expect(bulletsToText(textToBullets(text))).toBe(text);
    expect(textToBullets("")).toEqual([]);
  });

  it("dán từ Word: bỏ ký hiệu đầu dòng, tab và dòng trống", () => {
    const word = "•\tPhân tích yêu cầu\r\n\uf0b7\tThiết kế CSDL\r\n\r\no\tViết API\r\n-\tKiểm thử\r\n";
    expect(cleanPasted(word)).toBe("Phân tích yêu cầu\nThiết kế CSDL\nViết API\nKiểm thử");
  });

  it("bỏ các kiểu gạch, đánh số hay gặp trong báo cáo tiếng Việt", () => {
    const report = "- Một\n-Hai\n+ Ba\n* Bốn\n1. Năm\n2) Sáu\n(3) Bảy\na) Tám\n– Chín\n1.Mười";
    expect(cleanPasted(report).split("\n")).toEqual(["Một", "Hai", "Ba", "Bốn", "Năm", "Sáu", "Bảy", "Tám", "Chín", "Mười"]);
  });

  it("không cắt nhầm số liệu và chữ đậm ở đầu dòng", () => {
    const lines = ["-5 độ là mức thấp nhất", "+84 900 000 000", "3.4/4.0 điểm trung bình", "10/2025 bàn giao", "**Đậm** đầu dòng", "2 năm kinh nghiệm", "o tô"];
    expect(tidyBullets(lines)).toBe(lines);
    expect(cleanPasted(lines.join("\n"))).toBe(lines.join("\n"));
  });

  it("nối lại một ý bị PDF ngắt thành nhiều dòng", () => {
    const pdf = "- Xây dựng mô-đun kho gồm nhập, xuất,\n  kiểm kê và cảnh báo tồn\n- Phân quyền theo\nchức năng\nDự án khác:\n- Bản đồ số";
    expect(cleanPasted(pdf).split("\n")).toEqual([
      "Xây dựng mô-đun kho gồm nhập, xuất, kiểm kê và cảnh báo tồn",
      "Phân quyền theo chức năng",
      "Dự án khác:",
      "Bản đồ số",
    ]);
  });

  it("đoạn không phải danh sách thì không tự nối dòng", () => {
    expect(cleanPasted("dòng một\ndòng hai")).toBe("dòng một\ndòng hai");
  });

  it("dán danh sách khi con trỏ đứng giữa dòng có chữ thì tách thành dòng mới", () => {
    expect(cleanPasted("- Một\n- Hai", "Ý có sẵn", "")).toBe("\nMột\nHai");
    expect(cleanPasted("- Một\n- Hai", "", "Ý phía sau")).toBe("Một\nHai\n");
    expect(cleanPasted("vài chữ", "Ý có sẵn ", "")).toBe("vài chữ");
    expect(cleanPasted("\nÝ mới", "Ý có sẵn", "")).toBe("\nÝ mới");
  });

  it("rời ô thì dọn ký hiệu tự gõ, dòng trống; đã sạch thì giữ nguyên tham chiếu", () => {
    expect(tidyBullets(["- Một ", "", "• Hai"])).toEqual(["Một", "Hai"]);
    const clean = ["Một", "Hai"];
    expect(tidyBullets(clean)).toBe(clean);
  });
});

describe("chữ đậm", () => {
  const press = (marked: string) => {
    const start = marked.indexOf("[");
    const end = marked.indexOf("]") - 1;
    const result = toggleBold(marked.replace(/[[\]]/g, ""), start, end);
    return result && `${result.text.slice(0, result.start)}[${result.text.slice(result.start, result.end)}]${result.text.slice(result.end)}`;
  };

  it("bật rồi tắt trả lại đúng như cũ, vùng chọn giữ nguyên chữ", () => {
    expect(press("giảm [30%] thời gian")).toBe("giảm **[30%]** thời gian");
    expect(press("giảm **[30%]** thời gian")).toBe("giảm [30%] thời gian");
    expect(press("giảm [**30%**] thời gian")).toBe("giảm [30%] thời gian");
  });

  it("không bôi đen thì áp dụng cho từ đang đứng", () => {
    expect(press("hệ thống qu[]ản lý")).toBe("hệ thống **[quản]** lý");
    expect(press("hệ thống [] quản lý")).toBeNull();
  });

  it("bỏ dấu cách ở hai đầu vùng chọn", () => {
    expect(press("một[ hai ]ba")).toBe("một **[hai]** ba");
  });

  it("vùng chọn chồng lên phần đã đậm thì gộp lại, không lồng dấu", () => {
    expect(press("[một **hai** ba]")).toBe("**[một hai ba]**");
    expect(press("**một [hai** ba]")).toBe("**một [hai ba]**");
  });

  it("bỏ đậm một phần trong đoạn đậm", () => {
    const result = press("**một [hai] ba**")!;
    expect(parseBold(result.replace(/[[\]]/g, "")).map((part) => [part.bold, part.text])).toEqual([
      [true, "một "],
      [false, "hai"],
      [true, " ba"],
    ]);
    expect(press("**[một] hai**")).toBe("[một]** hai**");
  });

  it("bôi nhiều dòng thì mỗi dòng đậm riêng, dòng trống bỏ qua", () => {
    expect(press("đầu [một\n\nhai] cuối")).toBe("đầu **[một**\n\n**hai]** cuối");
    expect(press("**[một**\n**hai]**")).toBe("[một\nhai]");
  });
});
