import { Field, Select } from "../../ui";

export function VisibilitySelect({
  of,
  pdfOnly,
  onChange,
  className,
}: {
  /** Tên thông tin, ví dụ "Số điện thoại". Trình đọc màn hình cần nó để phân biệt các ô "Hiện ở". */
  of: string;
  pdfOnly: boolean;
  onChange: (pdfOnly: boolean) => void;
  className?: string;
}) {
  return (
    <Field label="Hiện ở" className={className}>
      {(control) => (
        <Select
          {...control}
          aria-label={`Hiện ở: ${of}`}
          value={pdfOnly ? "pdf" : "both"}
          onChange={(event) => onChange(event.target.value === "pdf")}
        >
          <option value="both">PDF và trang công khai</option>
          <option value="pdf">Chỉ trong PDF</option>
        </Select>
      )}
    </Field>
  );
}
