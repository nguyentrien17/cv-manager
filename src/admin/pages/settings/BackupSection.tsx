import { Download, FolderOpen } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import type { CvRecord } from "../../../cv/schema";
import type { BackupFile } from "../../../shared/api";
import { api, errorMessage } from "../../api";
import { queryClient } from "../../queries";
import { isSignedOut, useAction } from "../../shell/actions";
import { FormSection } from "../../shell/page";
import { exactTime } from "../../shell/time";
import { Button, Modal } from "../../ui";
import { LANG_LABEL } from "../dashboard/groups";
import { describeCvs, readBackup } from "./backupFile";

/** Tệp sao lưu chỉ gồm chữ và một ảnh nhỏ; lớn hơn mức này chắc chắn là chọn nhầm tệp. */
const MAX_FILE_BYTES = 50 * 1024 * 1024;

export function BackupSection({ cvs }: { cvs: CvRecord[] }) {
  const picker = useRef<HTMLInputElement>(null);
  const [problem, setProblem] = useState("");
  const [backup, setBackup] = useState<BackupFile | null>(null);
  const download = useDownloadBackup();

  const read = async (file: File | undefined) => {
    if (!file) return;
    setProblem("");
    if (file.size > MAX_FILE_BYTES) return setProblem("Tệp quá lớn, không phải tệp sao lưu của ứng dụng này.");
    const result = readBackup(await file.text());
    if (result.ok) setBackup(result.backup);
    else setProblem(result.problem);
  };

  return (
    <FormSection
      id="sao-luu"
      title="Sao lưu và khôi phục"
      description={<p>Một tệp gồm mọi CV, thông tin cá nhân, ảnh và cài đặt. Không gồm mật khẩu và lịch sử sửa.</p>}
    >
      <div>
        <Button icon={Download} loading={download.isPending} onClick={() => download.mutate()}>
          Tải bản sao lưu
        </Button>
        <p className="mt-2 text-sm text-muted">
          Cất tệp ở ổ đĩa khác hoặc USB. Trong tệp có số điện thoại, địa chỉ của bạn nên đừng gửi cho người khác.
        </p>
      </div>
      <div className="border-t border-line pt-4">
        <Button icon={FolderOpen} onClick={() => picker.current?.click()}>
          Khôi phục từ tệp…
        </Button>
        <p className="mt-2 text-sm text-muted">Bạn sẽ được xem nội dung trong tệp trước khi quyết định.</p>
        {problem && (
          <p role="alert" className="mt-2 text-sm text-danger">
            {problem}
          </p>
        )}
        <input
          ref={picker}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={(event) => {
            void read(event.target.files?.[0]);
            event.target.value = "";
          }}
        />
      </div>
      {backup && <RestoreDialog backup={backup} current={cvs} onClose={() => setBackup(null)} />}
    </FormSection>
  );
}

function useDownloadBackup() {
  return useAction(async () => {
    toast.success(`Đã tải ${await api.downloadBackup()}`);
  });
}

function RestoreDialog({ backup, current, onClose }: { backup: BackupFile; current: CvRecord[]; onClose: () => void }) {
  const download = useDownloadBackup();
  const [error, setError] = useState("");
  const exportedAt = Date.parse(backup.exportedAt);

  const restore = useAction(
    async () => {
      setError("");
      const { cvs } = await api.restoreBackup(backup);
      onClose();
      await queryClient.invalidateQueries();
      toast.success(`Đã khôi phục ${cvs} CV từ tệp sao lưu`);
    },
    (failure) => {
      if (!isSignedOut(failure)) setError(errorMessage(failure));
    },
  );

  return (
    <Modal
      open
      onOpenChange={onClose}
      title="Khôi phục từ tệp sao lưu"
      footer={
        <>
          <Button data-first-focus onClick={onClose}>
            Huỷ
          </Button>
          <Button variant="danger" loading={restore.isPending} onClick={() => restore.mutate()}>
            Thay toàn bộ dữ liệu
          </Button>
        </>
      }
    >
      {error && (
        <p role="alert" ref={(element) => element?.scrollIntoView({ block: "nearest" })} className="mb-3 text-danger">
          {error}
        </p>
      )}
      {/* Cảnh báo đứng trước: màn hình thấp phải cuộn mới thấy hết nội dung, còn nút xác nhận thì luôn hiện. */}
      <div className="rounded-lg bg-danger-soft px-4 py-3">
        <p className="font-semibold text-danger">Nội dung tệp sẽ thay hết dữ liệu hiện tại, không hoàn tác được.</p>
        <p className="mt-1">
          Đang có: {describeCvs(current)}, cùng thông tin cá nhân, ảnh, cài đặt và lịch sử sửa. Mật khẩu đăng nhập không đổi.
        </p>
        <Button size="sm" icon={Download} className="mt-3" loading={download.isPending} onClick={() => download.mutate()}>
          Sao lưu dữ liệu hiện tại
        </Button>
      </div>
      <h3 className="mt-4 font-bold">Trong tệp có</h3>
      <dl className="mt-2 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1">
        <dt className="text-muted">Sao lưu lúc</dt>
        <dd>{Number.isNaN(exportedAt) ? "không rõ" : exactTime(exportedAt)}</dd>
        <dt className="text-muted">Họ tên</dt>
        <dd>{backup.profile.fullName}</dd>
        <dt className="text-muted">Ảnh</dt>
        <dd>{backup.photos.length > 0 ? "có" : "không có"}</dd>
        <dt className="text-muted">CV</dt>
        <dd>{describeCvs(backup.cvs)}</dd>
      </dl>
      {backup.cvs.length > 0 && (
        <ul className="mt-3 list-disc space-y-0.5 rounded-lg bg-canvas py-2 pr-3 pl-8" aria-label="Các CV trong tệp">
          {backup.cvs.map((cv) => (
            <li key={cv.id}>
              {cv.title} <span className="text-muted">({LANG_LABEL[cv.lang]})</span>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}
