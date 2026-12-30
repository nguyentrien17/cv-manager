import { type CvInput, cvInputSchema, type Profile, profileSchema } from "../../src/cv/schema";

/** Người và nội dung hư cấu, dùng cho kiểm thử và xem thử giao diện. */
export const sampleProfile: Profile = profileSchema.parse({
  fullName: "Trần Thị Mẫu",
  fullNameEn: "Mau Tran",
  email: "mau.tran@example.com",
  phone: "0900 000 000",
  dob: "01/01/2000",
  addressVi: "Quận Mẫu, TP. Ví Dụ",
  addressEn: "Sample District, Example City",
  links: [
    { id: "gh", label: "GitHub", url: "https://github.com/example" },
    { id: "web", label: "Portfolio", url: "https://www.example.com/portfolio/" },
  ],
  pdfOnly: ["address", "dob"],
});

const longBullet =
  "Xây dựng mô-đun quản lý kho gồm nhập, xuất, kiểm kê và cảnh báo tồn; **giảm thao tác nhập tay** nhờ quét mã và nhập từ Excel, có phân quyền theo vai trò";

export const sampleCvVi: CvInput = cvInputSchema.parse({
  title: "Lập trình viên web",
  slug: "lap-trinh-vien-web",
  lang: "vi",
  status: "published",
  groupId: "web",
  notes: "GHI-CHU-RIENG không được lộ ra ngoài",
  content: {
    headline: "Lập trình viên Web",
    theme: {},
    show: { photo: true, phone: true, email: true, address: true, dob: true, links: true },
    sections: [
      {
        id: "s1",
        kind: "text",
        title: "Tóm tắt",
        text: "Lập trình viên web với **2 năm kinh nghiệm** xây dựng hệ thống quản lý nội bộ. Quen làm việc từ thiết kế cơ sở dữ liệu tới giao diện và bàn giao cho người dùng.",
      },
      {
        id: "s2",
        kind: "skills",
        title: "Kỹ năng",
        area: "side",
        groups: [
          { id: "g1", name: "Frontend", items: "React 19, TypeScript, Tailwind CSS, Leaflet (bản đồ, vẽ vùng)" },
          { id: "g2", name: "Backend", items: "Node.js (Express, Hono), PostgreSQL, MySQL, Redis" },
          { id: "g3", name: "Công cụ", items: "Git, Docker, Postman, Figma" },
        ],
      },
      {
        id: "s3",
        kind: "entries",
        title: "Kinh nghiệm làm việc",
        entries: [
          {
            id: "e1",
            title: "Lập trình viên Web",
            subtitle: "Công ty Cổ phần Ví Dụ Công Nghệ Việt Nam",
            location: "TP. Ví Dụ",
            period: "07/2025 – nay",
            bullets: ["Tham gia 5 dự án cho khách hàng nhà nước và doanh nghiệp."],
            children: [
              {
                id: "c1",
                title: "Hệ thống quản lý kho",
                subtitle: "3 lập trình viên",
                period: "10/2025 – 01/2026",
                link: "https://example.com/kho",
                tech: "React, Ant Design, Express, MySQL",
                bullets: [longBullet, "Phân quyền theo chức năng và hành động ở cả giao diện lẫn API."],
              },
              {
                id: "c2",
                title: "Bản đồ số nông sản",
                period: "06/2026 – nay",
                tech: "Vue, OpenLayers, Flutter",
                summary: "Bản đồ nhiều lớp cho máy tính, máy tính bảng và điện thoại.",
                bullets: [longBullet, longBullet],
              },
            ],
          },
          {
            id: "e2",
            title: "Nhân viên IT",
            subtitle: "Công ty TNHH Thử Nghiệm",
            period: "10/2024 – 06/2025",
            bullets: ["Hỗ trợ người dùng về máy tính, mạng, phần mềm và máy in.", "Thi công mạng LAN và lắp camera."],
          },
        ],
      },
      {
        id: "s4",
        kind: "entries",
        title: "Học vấn",
        area: "side",
        entries: [
          {
            id: "e3",
            title: "Đại học Ví Dụ",
            subtitle: "Công nghệ thông tin",
            period: "2020 – 2024",
            summary: "Loại Giỏi, 3.4/4.0",
          },
        ],
      },
      {
        id: "s5",
        kind: "list",
        title: "Điểm mạnh",
        area: "side",
        items: ["Đọc tài liệu kỹ thuật tiếng Anh", "Viết tài liệu hướng dẫn cho người dùng"],
      },
    ],
  },
});

export const sampleCvEn: CvInput = cvInputSchema.parse({
  ...sampleCvVi,
  title: "Web developer",
  slug: "web-developer",
  lang: "en",
  notes: "",
  content: {
    ...sampleCvVi.content,
    headline: "Web Developer",
    sections: [
      {
        id: "s1",
        kind: "text",
        title: "Summary",
        text: "Web developer with **2 years of experience** building internal management systems.",
      },
      {
        id: "s2",
        kind: "skills",
        title: "Skills",
        area: "side",
        groups: [{ id: "g1", name: "Frontend", items: "React 19, TypeScript, Tailwind CSS" }],
      },
    ],
  },
});

/** Nội dung cố tình gây khó cho bố cục: chuỗi dài không dấu cách, ký tự đặc biệt, mục trống. */
export const stressCv: CvInput = cvInputSchema.parse({
  title: "Thử bố cục",
  slug: "thu-bo-cuc",
  lang: "vi",
  status: "published",
  content: {
    headline: "Chuyên viên triển khai phần mềm, hỗ trợ kỹ thuật và chuyển đổi số khu vực đồng bằng sông Cửu Long",
    theme: { template: "modern", accent: "#ffd400", scale: 1.15, density: "relaxed" },
    sections: [
      { id: "a", kind: "text", title: "<script>alert(1)</script>", text: "Ký tự đặc biệt: <b>&amp;</b> \"'` **đậm** ** lẻ" },
      { id: "b", kind: "text", title: "Mục trống", text: "   " },
      { id: "c", kind: "skills", title: "Kỹ năng", groups: [{ id: "g", name: "", items: "a".repeat(180) }] },
      {
        id: "d",
        kind: "entries",
        title: "Kinh nghiệm",
        entries: Array.from({ length: 9 }, (_, index) => ({
          id: `d${index}`,
          title: `Vị trí số ${index + 1} có tên rất dài để kiểm tra xuống dòng ở màn hình hẹp`,
          subtitle: "Tổng công ty Có Tên Dài Bất Thường Miền Đông Nam Bộ",
          period: "12/2025 – 12/2026",
          link: `https://example.com/${"duong-dan-rat-dai/".repeat(6)}`,
          tech: "TypeScript, React, Node.js, PostgreSQL, Redis, MinIO, Docker, Leaflet, OpenLayers, ECharts",
          bullets: [longBullet, longBullet, longBullet],
        })),
      },
    ],
  },
});
