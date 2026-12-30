import { useRef, useState } from "react";
import { toast } from "sonner";
import type { CvRecord } from "../../cv/schema";
import { api, ApiError } from "../api";
import { cvsQuery, putCv, queryClient } from "../queries";
import { isSignedOut, useAction } from "../shell/actions";
import { tidyCv } from "./model/compare";
import { checkCv } from "./model/validate";
import { useStore } from "./state";
import { BESIDE_FORM, toastAction } from "./toasts";
import { versionsKey } from "./versions/VersionsTab";

/** Một thông báo dùng lại cho mọi lần: bấm Lưu nhiều lượt không xếp chồng, lưu được rồi thì tự mất. */
const PROBLEM = "cv-save-problem";

async function latestCv(id: string): Promise<CvRecord | undefined> {
  const list = await queryClient.fetchQuery({ ...cvsQuery, staleTime: 0 });
  return list.find((cv) => cv.id === id);
}

/** Lưu, tải PDF và xử lý khi CV đã bị sửa ở nơi khác. */
export function useSave(cvId: string) {
  const store = useStore();
  /** Bản trên máy chủ đang tranh chấp với bản đang sửa; hộp thoại hiện khi khác null. */
  const [conflict, setConflict] = useState<CvRecord | null>(null);
  const queue = useRef<Promise<unknown>>(Promise.resolve());

  /** Trả về true khi máy chủ đã có đúng nội dung đang mở, false khi người dùng còn phải xử lý thêm. */
  const send = async (): Promise<boolean> => {
    const { dirty, base } = store.get();
    if (!dirty) return true;
    const checked = checkCv(tidyCv(store.input));
    if ("problems" in checked) {
      store.reject(checked.problems, "client");
      toast.error("Chưa lưu được, có ô cần sửa", {
        ...BESIDE_FORM,
        id: PROBLEM,
        description: checked.problems[0].message,
      });
      return false;
    }
    store.startSaving();
    try {
      const saved = await api.updateCv(cvId, { ...checked.data, version: base.version });
      store.saved(saved);
      toast.dismiss(PROBLEM);
      putCv(saved);
      void queryClient.invalidateQueries({ queryKey: versionsKey(cvId) });
      return true;
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      if (error.code === "version_conflict") {
        const latest = await latestCv(cvId);
        if (!latest) throw error;
        setConflict(latest);
        return false;
      }
      if (error.fields.length === 0) throw error;
      store.reject(error.fields, "server");
      toast.error("Chưa lưu được, có ô cần sửa", { ...BESIDE_FORM, id: PROBLEM, description: error.message });
      return false;
    }
  };

  /** Các lần lưu xếp hàng: lần sau phải dựa trên phiên bản mà lần trước vừa tạo ra. */
  const save = (): Promise<boolean> => {
    const run = queue.current.then(send);
    queue.current = run.catch(() => undefined);
    return run;
  };

  const saving = useAction(save);
  const pdf = useAction(async () => {
    const id = toast.loading("Đang tạo PDF…", BESIDE_FORM);
    try {
      if (!(await save())) {
        toast.dismiss(id);
        return;
      }
      toast.success(`Đã tải ${await api.downloadPdf(cvId)}`, { ...BESIDE_FORM, id });
    } catch (error) {
      if (!(error instanceof ApiError) || error.code !== "no_browser") {
        toast.dismiss(id);
        throw error;
      }
      toast.error(error.message, {
        ...BESIDE_FORM,
        id,
        duration: 20_000,
        action: toastAction("Mở bản để tự in", () => window.open(api.printUrl(cvId), "_blank", "noopener")),
      });
    }
  });

  return {
    save,
    startSave: () => saving.mutate(),
    isSaving: saving.isPending,
    /** Lần lưu gần nhất hỏng vì máy chủ hoặc mạng (hết phiên thì đã có hộp đăng nhập lại). */
    failed: saving.isError && !isSignedOut(saving.error),
    startPdf: () => pdf.mutate(),
    isMakingPdf: pdf.isPending,
    conflict,
    keepMine: () => {
      if (!conflict) return;
      store.rebase(conflict);
      setConflict(null);
      saving.mutate();
    },
    takeTheirs: () => {
      if (!conflict) return;
      store.adopt(conflict);
      setConflict(null);
    },
    closeConflict: () => setConflict(null),
  };
}

export type Saver = ReturnType<typeof useSave>;
