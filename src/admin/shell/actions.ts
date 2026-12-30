import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { ApiError, errorMessage } from "../api";
import { queryClient } from "../queries";

export function isSignedOut(error: unknown): boolean {
  return error instanceof ApiError && error.code === "unauthenticated";
}

/** Khi hết phiên thì hộp đăng nhập lại đã hiện ra, không báo thêm lần nữa. */
export function showError(error: unknown) {
  if (isSignedOut(error)) return;
  if (!(error instanceof ApiError)) console.error(error);
  toast.error(errorMessage(error));
}

/** Gắn vào `meta` của mutation nào muốn được tự chạy tiếp sau khi đăng nhập lại. */
export const RESUMABLE = { resumeAfterLogin: true };

/** Một thao tác gọi máy chủ từ nút bấm: có trạng thái đang chạy, tự báo lỗi, tự chạy tiếp sau khi đăng nhập lại. */
export function useAction<Input = void>(action: (input: Input) => Promise<unknown>, onError = showError) {
  return useMutation({ mutationFn: (input: Input) => action(input), meta: RESUMABLE, onError });
}

function interrupted() {
  return queryClient.getMutationCache().findAll({
    status: "error",
    predicate: (mutation) => mutation.meta?.resumeAfterLogin === true && isSignedOut(mutation.state.error),
  });
}

/** Sau khi đăng nhập lại: tải lại dữ liệu bị từ chối và chạy tiếp thao tác đang dở. */
export function resumeInterrupted() {
  void queryClient.refetchQueries({ predicate: (query) => isSignedOut(query.state.error) });
  for (const mutation of interrupted()) {
    // Lỗi lần này đã được chính thao tác đó báo qua onError.
    mutation.execute(mutation.state.variables).catch(() => undefined);
  }
}

/** Người dùng đóng hộp đăng nhập lại: thao tác dở coi như bỏ, không bất ngờ chạy lại về sau. */
export function dropInterrupted() {
  for (const mutation of interrupted()) queryClient.getMutationCache().remove(mutation);
}
