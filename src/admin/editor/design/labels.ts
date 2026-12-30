import type { ContactField, Density, TemplateId } from "../../../cv/schema";

export const TEMPLATE_INFO: Record<TemplateId, { name: string; use: string }> = {
  classic: { name: "Cổ điển", use: "Canh trái, tên mục trên dải nền nhạt. Hợp với hầu hết công việc." },
  margin: { name: "Tiêu đề bên lề", use: "Tên mục đứng riêng ở cột trái, thoáng và dễ lướt. Hợp ngành phần mềm." },
  timeline: { name: "Dòng thời gian", use: "Các mốc làm việc nối tiếp nhau. Hợp khi muốn cho thấy quá trình đi làm." },
  modern: { name: "Hiện đại", use: "Dải màu trên cùng, có ảnh. Hợp nơi trẻ trung, thiết kế." },
  sidebar: { name: "Hai cột", use: "Chứa được nhiều hơn trên một trang. Một số phần mềm lọc CV đọc cột sai thứ tự." },
  solid: { name: "Cột đậm", use: "Cột trái nền đậm chứa ảnh và kỹ năng. Kiểu quen thuộc khi nộp kho, vận hành." },
  panel: { name: "Cột phải", use: "Dải màu trên cùng, cột phải chứa ảnh và kỹ năng. Hợp khối văn phòng, nhà máy." },
  harvard: { name: "Harvard", use: "Đen trắng, không ảnh. An toàn nhất với phần mềm lọc CV và công ty nước ngoài." },
};

export const DENSITY_LABEL: Record<Density, string> = { compact: "Gọn", normal: "Vừa", relaxed: "Thoáng" };

/** Đều đủ tương phản để làm chữ trên nền trắng và làm nền cho chữ trắng (có kiểm thử). */
export const ACCENTS = [
  { color: "#0b4fb3", name: "Xanh dương" },
  { color: "#0e6b75", name: "Xanh cổ vịt" },
  { color: "#146c43", name: "Xanh lá" },
  { color: "#9a3412", name: "Cam đất" },
  { color: "#a61b2b", name: "Đỏ đô" },
  { color: "#9d174d", name: "Hồng đậm" },
  { color: "#5b21b6", name: "Tím" },
  { color: "#1f2937", name: "Xám than" },
] as const;

export const CONTACT_LABEL: Record<ContactField, string> = {
  photo: "Ảnh",
  phone: "Điện thoại",
  email: "Email",
  links: "Liên kết",
  address: "Địa chỉ",
  dob: "Ngày sinh",
};
