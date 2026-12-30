import { MutationCache, QueryCache, QueryClient, queryOptions, useQuery } from "@tanstack/react-query";
import type { CvRecord } from "../cv/schema";
import { api, ApiError } from "./api";

/** Các nơi muốn biết phiên đăng nhập đã hết hạn (hộp đăng nhập lại) đăng ký ở đây. */
const expiredListeners = new Set<() => void>();
export function onSessionExpired(listener: () => void): () => void {
  expiredListeners.add(listener);
  return () => expiredListeners.delete(listener);
}
function noticeExpired(error: unknown) {
  if (error instanceof ApiError && error.code === "unauthenticated") for (const listener of expiredListeners) listener();
}

export const queryClient = new QueryClient({
  queryCache: new QueryCache({ onError: noticeExpired }),
  mutationCache: new MutationCache({ onError: noticeExpired }),
  defaultOptions: {
    // Máy chủ nằm ngay trên máy này: mất mạng vẫn gọi được, nên không để thư viện tự hoãn yêu cầu lại.
    queries: { networkMode: "always", staleTime: 30_000, retry: (count, error) => count < 1 && !(error instanceof ApiError) },
    mutations: { networkMode: "always", retry: false },
  },
});

export const sessionQuery = queryOptions({ queryKey: ["session"], queryFn: api.session, staleTime: 0 });
export const cvsQuery = queryOptions({ queryKey: ["cvs"], queryFn: api.listCvs });
export const profileQuery = queryOptions({ queryKey: ["profile"], queryFn: api.getProfile });
export const settingsQuery = queryOptions({ queryKey: ["settings"], queryFn: api.getSettings });

export const useCvs = () => useQuery(cvsQuery);
export const useProfile = () => useQuery(profileQuery);
export const useSettings = () => useQuery(settingsQuery);

/** Danh sách CV là nguồn duy nhất trong bộ nhớ đệm; sau mỗi lần ghi, đặt lại đúng bản ghi đó. */
export function putCv(record: CvRecord) {
  queryClient.setQueryData(cvsQuery.queryKey, (list) => {
    if (!list) return list;
    return list.some((item) => item.id === record.id)
      ? list.map((item) => (item.id === record.id ? record : item))
      : [record, ...list];
  });
}

export function dropCv(id: string) {
  queryClient.setQueryData(cvsQuery.queryKey, (list) => list?.filter((item) => item.id !== id));
}
