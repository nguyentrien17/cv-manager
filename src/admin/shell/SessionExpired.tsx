import { useEffect, useState } from "react";
import { toast } from "sonner";
import { onSessionExpired } from "../queries";
import { Modal } from "../ui";
import { dropInterrupted, resumeInterrupted } from "./actions";
import { LoginForm } from "./LoginForm";

const REMINDER = "session-expired";

/**
 * Hỏi lại mật khẩu ngay trên trang đang mở. Trang bên dưới không bị gỡ xuống, nên nội dung
 * đang sửa còn nguyên và thao tác vừa bị từ chối được chạy tiếp sau khi đăng nhập.
 */
export function SessionExpired() {
  const [open, setOpen] = useState(false);

  useEffect(
    () =>
      onSessionExpired(() => {
        toast.dismiss(REMINDER);
        setOpen(true);
      }),
    [],
  );

  const postpone = () => {
    setOpen(false);
    dropInterrupted();
    toast.warning("Bạn chưa đăng nhập lại", {
      id: REMINDER,
      description: "Thay đổi trên trang này chưa lưu được cho tới khi bạn đăng nhập.",
      duration: Infinity,
      action: { label: "Đăng nhập", onClick: () => setOpen(true) },
    });
  };

  return (
    <Modal
      open={open}
      onOpenChange={(next) => !next && postpone()}
      title="Đăng nhập lại để tiếp tục"
      description="Phiên đăng nhập đã hết hạn. Những gì bạn đang sửa trên trang vẫn còn nguyên."
    >
      <LoginForm
        onSuccess={() => {
          setOpen(false);
          resumeInterrupted();
        }}
      />
    </Modal>
  );
}
