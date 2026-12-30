import { queryOptions, useQuery } from "@tanstack/react-query";
import { History } from "lucide-react";
import { useState } from "react";
import type { CvInput, Profile } from "../../../cv/schema";
import { MAX_VERSIONS_PER_CV, type VersionSummary } from "../../../shared/api";
import { api } from "../../api";
import { LoadError } from "../../shell/page";
import { exactTime, relativeTime, useNow } from "../../shell/time";
import { Badge, Button, Modal, Spinner } from "../../ui";
import { describeChanges } from "../model/changes";
import { A4Sheet } from "../preview/A4Sheet";
import { useEditor, useStore } from "../state";
import { toastWithUndo } from "../toasts";

export const versionsKey = (cvId: string) => ["versions", cvId];

const versionQuery = (cvId: string, versionId: string) =>
  queryOptions({
    queryKey: [...versionsKey(cvId), versionId],
    queryFn: () => api.getVersion(cvId, versionId),
    staleTime: Infinity,
  });

/** Các lần lưu trước: xem lại và đưa về trình soạn. */
export function VersionsTab({ cvId, profile }: { cvId: string; profile: Profile }) {
  const current = useEditor((state) => state.base.version);
  const now = useNow();
  const versions = useQuery({ queryKey: versionsKey(cvId), queryFn: () => api.listVersions(cvId) });
  const [viewing, setViewing] = useState<VersionSummary | null>(null);

  if (versions.isPending) return <Spinner />;
  if (versions.isError) return <LoadError error={versions.error} onRetry={() => void versions.refetch()} />;
  return (
    <section aria-labelledby="lich-su">
      <h2 id="lich-su" className="font-bold">
        Các lần lưu
      </h2>
      <p className="mt-1 mb-3 text-sm text-muted">Giữ {MAX_VERSIONS_PER_CV} lần lưu gần nhất của CV này.</p>
      <ol className="divide-y divide-line rounded-xl border border-line bg-surface">
        {versions.data.map((version) => (
          <li key={version.id} className="flex items-center gap-3 px-3 py-2.5 sm:px-4">
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-center gap-x-2 font-semibold first-letter:uppercase">
                {relativeTime(version.savedAt, now)}
                {version.version === current && <Badge tone="neutral">Bản đang dùng</Badge>}
              </p>
              <p className="text-sm text-muted">{exactTime(version.savedAt)}</p>
              <p className="truncate text-sm text-muted">{version.headline || version.title}</p>
            </div>
            <Button size="sm" onClick={() => setViewing(version)} aria-label={`Xem bản lưu ${exactTime(version.savedAt)}`}>
              Xem
            </Button>
          </li>
        ))}
      </ol>
      {viewing && <VersionDialog cvId={cvId} version={viewing} profile={profile} onClose={() => setViewing(null)} />}
    </section>
  );
}

function VersionDialog({ cvId, version, profile, onClose }: {
  cvId: string;
  version: VersionSummary;
  profile: Profile;
  onClose: () => void;
}) {
  const store = useStore();
  const input = useEditor((state) => state.history.present);
  const detail = useQuery(versionQuery(cvId, version.id));
  const old = detail.data ? restored(input, detail.data.input) : null;
  const changes = old ? describeChanges(input, old) : [];

  const restore = () => {
    if (!old) return;
    store.replace(old);
    onClose();
    toastWithUndo(store, `Đã lấy lại bản lưu ${exactTime(version.savedAt)}`, "Xem lại rồi bấm Lưu để giữ.");
  };

  return (
    <Modal
      open
      onOpenChange={(open) => !open && onClose()}
      size="lg"
      title={`Bản lưu ${exactTime(version.savedAt)}`}
      footer={
        <>
          <Button onClick={onClose}>Đóng</Button>
          <Button variant="primary" icon={History} disabled={changes.length === 0} onClick={restore}>
            Lấy lại bản này
          </Button>
        </>
      }
    >
      {detail.isPending && <Spinner />}
      {detail.isError && <LoadError error={detail.error} onRetry={() => void detail.refetch()} />}
      {old && (
        <>
          <p className="mb-3 text-sm">
            {changes.length > 0
              ? `Khác bản đang mở ở: ${changes.join(", ")}. Lấy lại xong vẫn hoàn tác được; địa chỉ và trạng thái công khai giữ như hiện tại.`
              : "Giống hệt bản đang mở."}
          </p>
          <div className="[&_iframe]:outline-1 [&_iframe]:-outline-offset-1 [&_iframe]:outline-line">
            <A4Sheet profile={profile} content={old.content} lang={old.lang} title="Bản lưu cũ khổ A4" />
          </div>
        </>
      )}
    </Modal>
  );
}

/** Chỉ lấy lại phần nội dung. Xem lại bản cũ không được vô tình đổi địa chỉ hay ngừng công khai trang. */
const restored = (current: CvInput, { title, lang, notes, content }: CvInput): CvInput => ({
  ...current,
  title,
  lang,
  notes,
  content,
});
