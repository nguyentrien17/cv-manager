import { Link, useLocation } from "@tanstack/react-router";
import { ArrowLeft, Plus } from "lucide-react";
import { useState } from "react";
import { useCvs } from "../queries";
import { LoadError, PageHeading } from "../shell/page";
import { Button, buttonClass, Spinner } from "../ui";
import { CreateCvDialog } from "./dashboard/CreateCvDialog";
import { CvList } from "./dashboard/CvList";
import { TrashView } from "./dashboard/TrashView";

export function DashboardPage() {
  const cvs = useCvs();
  const [creating, setCreating] = useState(false);
  // Thùng rác có địa chỉ riêng (dấu #) để nút Quay lại của trình duyệt và điện thoại đóng được nó.
  const trashOpen = useLocation({ select: (location) => location.hash === "thung-rac" });

  const all = cvs.data ?? [];
  const active = all.filter((cv) => cv.deletedAt === null);
  const trashed = all.filter((cv) => cv.deletedAt !== null);

  return (
    <>
      <PageHeading title={trashOpen ? "Thùng rác" : "CV của tôi"}>
        {trashOpen ? (
          <Link to="/" className={buttonClass("secondary")}>
            <ArrowLeft aria-hidden className="size-4" />
            Về danh sách CV
          </Link>
        ) : (
          active.length > 0 && (
            <Button variant="primary" icon={Plus} onClick={() => setCreating(true)}>
              Tạo CV mới
            </Button>
          )
        )}
      </PageHeading>

      {cvs.isPending ? (
        <Spinner />
      ) : !cvs.data ? (
        <LoadError error={cvs.error} onRetry={() => void cvs.refetch()} />
      ) : trashOpen ? (
        <TrashView cvs={trashed} />
      ) : (
        <CvList cvs={active} trashed={trashed.length} onCreate={() => setCreating(true)} />
      )}

      {/* Gỡ hẳn khi đóng để lần mở sau bắt đầu từ biểu mẫu trống. */}
      {creating && <CreateCvDialog onClose={() => setCreating(false)} sources={active} takenSlugs={all.map((cv) => cv.slug)} />}
    </>
  );
}
