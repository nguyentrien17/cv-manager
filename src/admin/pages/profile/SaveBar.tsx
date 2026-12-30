import { Button, useConfirm } from "../../ui";

// Lề hẹp để hai nút nằm vừa một hàng trên màn hình 320px.
const BUTTON = "flex-1 px-2! sm:flex-none sm:px-4!";

/** Thanh dính ở đáy khi có thay đổi chưa lưu, để không phải cuộn hết biểu mẫu dài mới thấy nút Lưu. */
export function SaveBar({ note, saving, onDiscard }: { note: string; saving: boolean; onDiscard: () => void }) {
  const confirm = useConfirm();
  const discard = async () => {
    const agreed = await confirm({
      title: "Bỏ mọi thay đổi chưa lưu?",
      body: "Các ô trở về nội dung đã lưu lần trước.",
      confirmLabel: "Bỏ thay đổi",
      cancelLabel: "Sửa tiếp",
      danger: true,
    });
    if (agreed) onDiscard();
  };
  return (
    <div className="sticky bottom-(--tabbar) z-20 mt-4 flex flex-wrap items-center justify-end gap-x-4 gap-y-2 rounded-t-xl border border-line bg-surface px-4 py-3 shadow-[0_-4px_16px_rgb(21_27_38/0.08)] sm:px-6">
      <p role="status" className="min-w-0 flex-1 basis-56 text-sm [@media(max-height:479px)]:hidden">
        <strong>Có thay đổi chưa lưu.</strong> {note}
      </p>
      <div className="flex flex-1 flex-wrap gap-2 sm:flex-none">
        <Button className={BUTTON} disabled={saving} onClick={() => void discard()}>
          Bỏ thay đổi
        </Button>
        <Button type="submit" variant="primary" className={BUTTON} loading={saving}>
          Lưu cho mọi CV
        </Button>
      </div>
    </div>
  );
}
