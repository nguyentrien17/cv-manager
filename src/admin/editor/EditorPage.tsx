import { Link, useParams } from "@tanstack/react-router";
import { ArchiveRestore } from "lucide-react";
import { type ReactNode, useState } from "react";
import type { CvRecord } from "../../cv/schema";
import { api } from "../api";
import { putCv, useCvs, useProfile } from "../queries";
import { useAction } from "../shell/actions";
import { LoadError, usePageTitle } from "../shell/page";
import { Button, buttonClass, Spinner } from "../ui";
import { Editor } from "./Editor";

export function EditorPage() {
  const { id } = useParams({ from: "/guarded/cv/$id" });
  return <Opener key={id} id={id} />;
}

/** Nạp CV rồi mở trình soạn. Đã mở thì giữ nguyên, dù CV biến mất khỏi danh sách, để không mất phần đang gõ. */
function Opener({ id }: { id: string }) {
  const cvs = useCvs();
  const profile = useProfile();
  const [opened, setOpened] = useState<CvRecord | null>(null);
  const found = cvs.data?.find((cv) => cv.id === id);
  if (!opened && found && found.deletedAt === null) setOpened(found);

  if (opened && profile.data) return <Editor cv={opened} profile={profile.data} />;
  const failed = [cvs, profile].find((query) => query.isError);
  if (failed)
    return (
      <Notice title="Không mở được CV">
        <LoadError error={failed.error} onRetry={() => void Promise.all([cvs.refetch(), profile.refetch()])} />
      </Notice>
    );
  if (cvs.isPending || profile.isPending) return <Spinner label="Đang mở CV…" />;
  if (found) return <InTrash cv={found} />;
  return (
    <Notice title="Không tìm thấy CV này">
      <p className="text-muted">CV đã bị xoá hẳn, hoặc địa chỉ bị gõ sai.</p>
    </Notice>
  );
}

function InTrash({ cv }: { cv: CvRecord }) {
  const restore = useAction(async () => putCv(await api.restoreCv(cv.id)));
  return (
    <Notice title="CV này đang trong thùng rác">
      <p className="text-muted">Khôi phục “{cv.title}” rồi mới sửa được. CV sẽ trở lại dạng bản nháp.</p>
      <Button variant="primary" icon={ArchiveRestore} className="mt-4" loading={restore.isPending} onClick={() => restore.mutate()}>
        Khôi phục và mở
      </Button>
    </Notice>
  );
}

function Notice({ title, children }: { title: string; children: ReactNode }) {
  const heading = usePageTitle(title);
  return (
    <main className="mx-auto max-w-lg px-4 py-16 text-center">
      <h1 ref={heading} tabIndex={-1} className="mb-3 text-2xl font-bold outline-none">
        {title}
      </h1>
      {children}
      <p className="mt-5">
        <Link to="/" className={buttonClass("ghost")}>
          Về danh sách CV
        </Link>
      </p>
    </main>
  );
}
