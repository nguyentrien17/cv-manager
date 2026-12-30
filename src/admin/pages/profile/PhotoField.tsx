import { ImagePlus, Trash2 } from "lucide-react";
import { type DragEvent, useRef, useState } from "react";
import { toast } from "sonner";
import { api } from "../../api";
import { Button, cx } from "../../ui";
import { CropDialog } from "./CropDialog";
import { VisibilitySelect } from "./VisibilitySelect";

export function PhotoField({
  photoId,
  pdfOnly,
  onChange,
  onVisibility,
}: {
  photoId: string | null;
  pdfOnly: boolean;
  onChange: (photoId: string | null) => void;
  onVisibility: (pdfOnly: boolean) => void;
}) {
  const picker = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [dropping, setDropping] = useState(false);

  const choose = (picked: File | undefined) => {
    if (!picked) return;
    if (picked.type.startsWith("image/")) setFile(picked);
    else toast.error("Tệp này không phải ảnh. Hãy chọn ảnh JPG, PNG hoặc WebP.");
  };
  const drop = (event: DragEvent) => {
    event.preventDefault();
    setDropping(false);
    choose(event.dataTransfer.files[0]);
  };

  return (
    <div
      onDragOver={(event) => {
        event.preventDefault();
        setDropping(true);
      }}
      onDragLeave={(event) => {
        // Đi qua phần tử con cũng phát sự kiện này; chỉ tính khi thật sự ra khỏi khung.
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDropping(false);
      }}
      onDrop={drop}
      className={cx(
        "flex flex-wrap items-start gap-5 rounded-lg outline-2 outline-offset-8 outline-transparent transition-colors outline-dashed",
        dropping && "bg-brand-soft outline-brand",
      )}
    >
      {photoId ? (
        <img
          src={api.photoUrl(photoId)}
          alt="Ảnh hồ sơ hiện tại"
          className="aspect-[4/5] w-28 rounded-lg border border-line bg-white object-cover"
        />
      ) : (
        <p className="flex aspect-[4/5] w-28 items-center justify-center rounded-lg border border-dashed border-line-strong bg-canvas px-3 text-center text-sm text-muted">
          Chưa có ảnh
        </p>
      )}
      <div className="min-w-56 flex-1 space-y-4">
        <div>
          <div className="flex flex-wrap gap-2">
            <Button icon={ImagePlus} onClick={() => picker.current?.click()}>
              {photoId ? "Đổi ảnh" : "Chọn ảnh"}
            </Button>
            {photoId && (
              <Button variant="ghost" icon={Trash2} className="text-danger!" onClick={() => onChange(null)}>
                Bỏ ảnh
              </Button>
            )}
          </div>
          <p className="mt-2 text-sm text-muted">
            JPG, PNG hoặc WebP; kéo thả vào đây cũng được. Ảnh được cắt theo tỷ lệ 4:5, nền trong suốt được giữ nguyên.
          </p>
        </div>
        <VisibilitySelect of="Ảnh" pdfOnly={pdfOnly} onChange={onVisibility} className="max-w-68" />
      </div>

      <input
        ref={picker}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        hidden
        onChange={(event) => {
          choose(event.target.files?.[0]);
          // Để chọn lại đúng tệp cũ vẫn mở được hộp căn ảnh.
          event.target.value = "";
        }}
      />
      {file && (
        <CropDialog
          file={file}
          onClose={() => setFile(null)}
          onDone={async (photo) => {
            onChange((await api.uploadPhoto(photo)).photoId);
            setFile(null);
          }}
        />
      )}
    </div>
  );
}
