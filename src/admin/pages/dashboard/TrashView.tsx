import { RotateCcw } from "lucide-react";
import { toast } from "sonner";
import type { CvRecord } from "../../../cv/schema";
import { api } from "../../api";
import { dropCv, putCv, queryClient, settingsQuery } from "../../queries";
import { useAction } from "../../shell/actions";
import { exactTime, relativeTime, useNow } from "../../shell/time";
import { Button, useConfirm } from "../../ui";
import { LANG_LABEL } from "./groups";

/** `cvs` chỉ gồm các CV đang nằm trong thùng rác. */
export function TrashView({ cvs }: { cvs: CvRecord[] }) {
  const now = useNow();
  const newestFirst = [...cvs].sort((a, b) => (b.deletedAt ?? 0) - (a.deletedAt ?? 0));
  return (
    <div id="thung-rac" className="scroll-mt-40">
      {newestFirst.length === 0 ? (
        <p className="rounded-xl border border-line bg-surface p-6 text-center text-muted">Thùng rác đang trống.</p>
      ) : (
        <>
          <p className="mb-4 text-muted">CV ở đây không xem được từ bên ngoài và được giữ cho tới khi bạn xoá vĩnh viễn.</p>
          <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
            {newestFirst.map((cv) => (
              <TrashedCv key={cv.id} cv={cv} now={now} />
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

function TrashedCv({ cv, now }: { cv: CvRecord; now: number }) {
  const confirm = useConfirm();
  const deletedAt = cv.deletedAt ?? cv.updatedAt;

  const restore = useAction(async () => {
    putCv(await api.restoreCv(cv.id));
    toast.success(`Đã khôi phục “${cv.title}”`, {
      description: cv.status === "published" ? "CV trở lại dưới dạng bản nháp. Muốn người khác xem được thì công khai lại." : undefined,
    });
  });
  const remove = useAction(async () => {
    await api.deleteCvForever(cv.id);
    dropCv(cv.id);
    // Xoá đúng CV mặc định thì máy chủ cũng bỏ chọn nó trong Cài đặt.
    void queryClient.invalidateQueries({ queryKey: settingsQuery.queryKey });
    toast.success(`Đã xoá vĩnh viễn “${cv.title}”`);
  });

  const askRemove = async () => {
    const agreed = await confirm({
      title: `Xoá vĩnh viễn “${cv.title}”?`,
      body: "Nội dung và toàn bộ lịch sử sửa của CV này sẽ mất, không khôi phục được.",
      confirmLabel: "Xoá vĩnh viễn",
      danger: true,
    });
    if (agreed) remove.mutate();
  };

  return (
    <li className="flex flex-wrap items-center gap-x-6 gap-y-3 p-4">
      <div className="min-w-48 flex-1">
        <h2 className="font-bold">{cv.title}</h2>
        <p className="text-sm text-muted">
          {LANG_LABEL[cv.lang]}, bỏ vào thùng rác{" "}
          <time dateTime={new Date(deletedAt).toISOString()} title={exactTime(deletedAt)}>
            {relativeTime(deletedAt, now)}
          </time>
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" icon={RotateCcw} loading={restore.isPending} onClick={() => restore.mutate()}>
          Khôi phục <span className="sr-only">{cv.title}</span>
        </Button>
        <Button size="sm" variant="ghost" className="text-danger!" loading={remove.isPending} onClick={() => void askRemove()}>
          Xoá vĩnh viễn <span className="sr-only">{cv.title}</span>
        </Button>
      </div>
    </li>
  );
}
