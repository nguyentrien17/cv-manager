import { MutationObserver, QueryObserver } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "../../src/admin/api";
import { onSessionExpired, queryClient } from "../../src/admin/queries";
import { dropInterrupted, RESUMABLE, resumeInterrupted } from "../../src/admin/shell/actions";

const signedOut = () => new ApiError("unauthenticated", "Hết phiên");

/** Một thao tác bị từ chối ở lần gọi đầu vì hết phiên, các lần sau thì chạy được. */
function failingOnce(meta?: typeof RESUMABLE) {
  const mutationFn = vi.fn(async (input: string) => {
    if (mutationFn.mock.calls.length === 1) throw signedOut();
    return `đã lưu ${input}`;
  });
  const onSuccess = vi.fn();
  return { observer: new MutationObserver(queryClient, { mutationFn, meta, onSuccess }), mutationFn, onSuccess };
}

beforeEach(() => queryClient.clear());
afterEach(() => queryClient.clear());

describe("đăng nhập lại giữa chừng", () => {
  it("chạy tiếp thao tác bị từ chối với đúng dữ liệu cũ", async () => {
    const { observer, mutationFn, onSuccess } = failingOnce(RESUMABLE);
    await expect(observer.mutate("bản đang sửa")).rejects.toThrow("Hết phiên");
    expect(onSuccess).not.toHaveBeenCalled();

    resumeInterrupted();
    await vi.waitFor(() => expect(onSuccess).toHaveBeenCalledOnce());
    expect(mutationFn).toHaveBeenLastCalledWith("bản đang sửa", expect.anything());
    expect(observer.getCurrentResult().data).toBe("đã lưu bản đang sửa");
  });

  it("chỉ chạy tiếp thao tác đã đăng ký, không tự lưu thay trang soạn", async () => {
    const { observer, mutationFn } = failingOnce();
    await expect(observer.mutate("x")).rejects.toThrow();
    resumeInterrupted();
    await Promise.resolve();
    expect(mutationFn).toHaveBeenCalledOnce();
  });

  it("không chạy lại thao tác hỏng vì lý do khác", async () => {
    const mutationFn = vi.fn().mockRejectedValue(new ApiError("invalid", "Sai dữ liệu"));
    const observer = new MutationObserver(queryClient, { mutationFn, meta: RESUMABLE });
    await expect(observer.mutate(undefined)).rejects.toThrow("Sai dữ liệu");
    resumeInterrupted();
    await Promise.resolve();
    expect(mutationFn).toHaveBeenCalledOnce();
  });

  it("đóng hộp đăng nhập thì thao tác dở bị bỏ hẳn", async () => {
    const { observer, mutationFn } = failingOnce(RESUMABLE);
    await expect(observer.mutate("x")).rejects.toThrow();
    dropInterrupted();
    resumeInterrupted();
    await Promise.resolve();
    expect(mutationFn).toHaveBeenCalledOnce();
  });

  it("tải lại dữ liệu bị từ chối và báo cho hộp đăng nhập", async () => {
    const expired = vi.fn();
    const stop = onSessionExpired(expired);
    const queryFn = vi.fn().mockRejectedValueOnce(signedOut()).mockResolvedValue(["cv"]);
    const observer = new QueryObserver(queryClient, { queryKey: ["thử"], queryFn });
    const unsubscribe = observer.subscribe(() => undefined);
    await vi.waitFor(() => expect(expired).toHaveBeenCalledOnce());

    resumeInterrupted();
    await vi.waitFor(() => expect(observer.getCurrentResult().data).toEqual(["cv"]));
    unsubscribe();
    stop();
  });
});
