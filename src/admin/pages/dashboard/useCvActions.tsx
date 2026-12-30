import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import type { CvRecord, Lang, Profile } from "../../../cv/schema";
import type { SettingsInfo } from "../../../shared/api";
import { api, ApiError } from "../../api";
import { cvsQuery, putCv, queryClient, settingsQuery } from "../../queries";
import { showError, useAction } from "../../shell/actions";
import { useConfirm } from "../../ui";
import { LANG_NAME } from "./groups";
import { copyText, hasStaticCopy, personalData, shareLink } from "./publicLink";

const reloadCvs = () => queryClient.invalidateQueries({ queryKey: cvsQuery.queryKey });

/** Danh sách đang xem có thể đã cũ (CV vừa được sửa hoặc xoá ở thẻ khác), nên báo lỗi xong thì tải lại. */
function showErrorAndReload(error: unknown) {
  showError(error);
  if (error instanceof ApiError && ["version_conflict", "not_found", "invalid"].includes(error.code)) void reloadCvs();
}

export function useCvActions(cv: CvRecord, profile: Profile | undefined, settings: SettingsInfo | undefined) {
  const navigate = useNavigate();
  const confirm = useConfirm();
  const staticCopy = hasStaticCopy(settings?.publicBaseUrl ?? "", location.origin);
  const open = (id: string) => void navigate({ to: "/cv/$id", params: { id } });

  const download = useAction(
    async () => {
      toast.success(`Đã tải ${await api.downloadPdf(cv.id)}`);
    },
    (error) => {
      if (!(error instanceof ApiError && error.code === "no_browser")) return showError(error);
      toast.error(error.message, {
        duration: 15_000,
        action: { label: "Mở bản in", onClick: () => window.open(api.printUrl(cv.id), "_blank", "noopener") },
      });
    },
  );

  const setStatus = useAction(async (status: CvRecord["status"]) => {
    putCv(await api.updateCv(cv.id, { ...cv, status }));
    toast.success(status === "published" ? `Đã công khai “${cv.title}”` : `“${cv.title}” đã về bản nháp`);
  }, showErrorAndReload);

  const undoTrash = useAction(async () => {
    const restored = await api.restoreCv(cv.id);
    // Máy chủ luôn khôi phục về bản nháp. Hoàn tác thì phải trở lại đúng như trước khi bấm.
    putCv(cv.status === "published" ? await api.updateCv(cv.id, { ...restored, status: "published" }) : restored);
    toast.success(`“${cv.title}” đã trở lại danh sách`);
  }, showErrorAndReload);

  const trash = useAction(async () => {
    putCv(await api.trashCv(cv.id));
    toast(`Đã đưa “${cv.title}” vào thùng rác`, {
      description:
        cv.status === "draft"
          ? undefined
          : staticCopy
            ? "Bản đã đưa lên mạng vẫn xem được cho tới khi bạn xuất trang tĩnh và tải lên lại."
            : "Trang công khai của CV này đã đóng.",
      duration: 10_000,
      action: { label: "Hoàn tác", onClick: () => undoTrash.mutate() },
    });
  }, showErrorAndReload);

  const duplicate = useAction(async () => {
    const copy = await api.duplicateCv(cv.id);
    putCv(copy);
    toast.success(`Đã tạo “${copy.title}”`, { action: { label: "Mở để sửa", onClick: () => open(copy.id) } });
  }, showErrorAndReload);

  const translate = useAction(async (lang: Lang) => {
    const copy = await api.duplicateCv(cv.id, { translateTo: lang });
    // Bản gốc cũng vừa được gắn vào nhóm chung, nên tải lại cả danh sách.
    await reloadCvs();
    toast.success(`Đã tạo bản ${LANG_NAME[lang]}`, {
      description: `Nội dung vẫn là ${LANG_NAME[cv.lang]}, bạn cần dịch lại trước khi dùng.`,
      duration: 10_000,
      action: { label: "Mở để dịch", onClick: () => open(copy.id) },
    });
  }, showErrorAndReload);

  const copyLink = useAction(async () => {
    const { publicBaseUrl } = await queryClient.ensureQueryData(settingsQuery);
    const { url, problem, advice, needsAddress } = shareLink(cv, publicBaseUrl, location.origin);
    if (!(await copyText(url)))
      toast.error("Trình duyệt không cho sao chép tự động", { description: `Hãy chép tay: ${url}`, duration: Infinity });
    else if (problem)
      toast.warning(problem, {
        description: `Đã sao chép ${url}. ${advice}`,
        duration: 15_000,
        action: needsAddress && {
          label: "Mở Cài đặt",
          onClick: () => void navigate({ to: "/settings", hash: "trang-cong-khai" }),
        },
      });
    else
      toast.success("Đã sao chép liên kết", {
        description: `${url} ${advice}`,
        duration: 8_000,
        action: { label: "Mở thử", onClick: () => window.open(url, "_blank", "noopener") },
      });
  });

  const publish = async () => {
    const data = profile && personalData(profile, cv);
    const agreed = await confirm({
      title: `Công khai “${cv.title}”?`,
      confirmLabel: "Công khai",
      body: (
        <div className="space-y-2">
          <p>Ai có liên kết cũng xem được trang và tải được PDF, không cần đăng nhập.</p>
          {data && (
            <p>
              <strong className="text-ink">Người xem sẽ thấy:</strong> {data.shown.join(", ")}.
            </p>
          )}
          {data && data.hidden.length > 0 && (
            <p>
              <strong className="text-ink">Không hiện:</strong> {data.hidden.join(", ")} (chỉ có trong PDF bạn tải ở đây).
            </p>
          )}
          {cv.indexable && <p>CV này đang cho phép Google và các công cụ tìm kiếm đưa vào kết quả.</p>}
          {staticCopy && <p>Trang trên mạng chỉ có CV này sau khi bạn xuất trang tĩnh và tải lên lại.</p>}
        </div>
      ),
    });
    if (agreed) setStatus.mutate("published");
  };

  const unpublish = async () => {
    const agreed = await confirm({
      title: `Ngừng công khai “${cv.title}”?`,
      confirmLabel: "Ngừng công khai",
      body: (
        <div className="space-y-2">
          <p>Người đang giữ liên kết sẽ không mở được nữa. CV trở về bản nháp, nội dung giữ nguyên.</p>
          {settings?.defaultCvId === cv.id && (
            <p>Đây là CV mặc định, nên địa chỉ gốc của trang cũng sẽ không mở CV nào.</p>
          )}
          {staticCopy && <p>Bản đã đưa lên mạng vẫn xem được cho tới khi bạn xuất trang tĩnh và tải lên lại.</p>}
        </div>
      ),
    });
    if (agreed) setStatus.mutate("draft");
  };

  return {
    download,
    copyLink: () => copyLink.mutate(),
    publish: () => void publish(),
    unpublish: () => void unpublish(),
    duplicate: () => duplicate.mutate(),
    translate: (lang: Lang) => translate.mutate(lang),
    trash: () => trash.mutate(),
    /** Đang ghi thay đổi lên CV này: khoá menu để không bấm chồng. */
    busy: [setStatus, trash, duplicate, translate].some((action) => action.isPending),
  };
}
