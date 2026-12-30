import type { CvInput, CvRecord, Profile } from "../cv/schema";
import type {
  ApiErrorBody,
  BackupFile,
  CvList,
  CvUpdate,
  DuplicateRequest,
  ErrorCode,
  FieldError,
  PasswordChange,
  PhotoUploaded,
  RestoreResult,
  SessionInfo,
  Settings,
  SettingsInfo,
  VersionDetail,
  VersionList,
} from "../shared/api";

/** Lỗi nghiệp vụ do máy chủ trả về, hoặc "offline" khi không gọi được máy chủ. */
export class ApiError extends Error {
  readonly code: ErrorCode | "offline";
  readonly fields: FieldError[];
  readonly retryAfterSeconds?: number;

  constructor(code: ErrorCode | "offline", message: string, fields: FieldError[] = [], retryAfterSeconds?: number) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.fields = fields;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

/** Câu báo lỗi hiển thị được cho người dùng, dù `error` là gì. */
export function errorMessage(error: unknown): string {
  return error instanceof ApiError ? error.message : "Có lỗi ngoài dự kiến. Hãy thử lại.";
}

async function send(path: string, init: RequestInit = {}): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(path, { credentials: "same-origin", ...init });
  } catch {
    throw new ApiError("offline", "Không kết nối được máy chủ. Kiểm tra cửa sổ chạy ứng dụng còn mở không.");
  }
  if (response.ok) return response;
  const body = (await response.json().catch(() => null)) as ApiErrorBody | null;
  if (body?.error) {
    const { code, message, fields, retryAfterSeconds } = body.error;
    throw new ApiError(code, message, fields, retryAfterSeconds);
  }
  throw new ApiError("internal", `Máy chủ trả về lỗi ${response.status}. Hãy thử lại.`);
}

async function json<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  const response = await send(path, {
    method,
    ...(body === undefined ? {} : { body: JSON.stringify(body), headers: { "content-type": "application/json" } }),
  });
  return (response.status === 204 ? undefined : await response.json()) as T;
}

/** Tải tệp qua fetch để còn báo được lỗi và trạng thái đang xử lý. Trả về tên tệp. */
async function download(path: string, method = "GET"): Promise<string> {
  const response = await send(path, { method });
  const blob = await response.blob();
  const disposition = response.headers.get("content-disposition") ?? "";
  const encoded = /filename\*=UTF-8''([^;]+)/i.exec(disposition)?.[1];
  const name = encoded ? decodeURIComponent(encoded) : (/filename="([^"]+)"/i.exec(disposition)?.[1] ?? "tai-xuong");
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return name;
}

const cv = (id: string) => `/api/admin/cvs/${encodeURIComponent(id)}`;

export const api = {
  session: () => json<SessionInfo>("/api/session"),
  login: (password: string) => json<{ ok: true }>("/api/login", "POST", { password }),
  logout: () => json<void>("/api/logout", "POST"),

  listCvs: () => json<CvList>("/api/admin/cvs").then((list) => list.items),
  createCv: (input: CvInput) => json<CvRecord>("/api/admin/cvs", "POST", input),
  updateCv: (id: string, update: CvUpdate) => json<CvRecord>(cv(id), "PUT", update),
  duplicateCv: (id: string, options: DuplicateRequest = {}) => json<CvRecord>(`${cv(id)}/duplicate`, "POST", options),
  trashCv: (id: string) => json<CvRecord>(cv(id), "DELETE"),
  restoreCv: (id: string) => json<CvRecord>(`${cv(id)}/restore`, "POST"),
  deleteCvForever: (id: string) => json<void>(`${cv(id)}/permanent`, "DELETE"),
  listVersions: (id: string) => json<VersionList>(`${cv(id)}/versions`).then((list) => list.items),
  getVersion: (id: string, versionId: string) =>
    json<VersionDetail>(`${cv(id)}/versions/${encodeURIComponent(versionId)}`),
  downloadPdf: (id: string) => download(`${cv(id)}/pdf`),
  /** Bản A4 mở trong thẻ mới để tự in khi máy không có Chrome hoặc Edge. */
  printUrl: (id: string) => `${cv(id)}/a4`,

  getProfile: () => json<Profile>("/api/admin/profile"),
  updateProfile: (profile: Profile) => json<Profile>("/api/admin/profile", "PUT", profile),
  uploadPhoto: async (photo: Blob) => {
    const response = await send("/api/admin/photo", {
      method: "POST",
      body: photo,
      headers: { "content-type": photo.type || "application/octet-stream" },
    });
    return (await response.json()) as PhotoUploaded;
  },
  photoUrl: (id: string) => `/api/admin/photo/${encodeURIComponent(id)}`,

  getSettings: () => json<SettingsInfo>("/api/admin/settings"),
  updateSettings: (settings: Settings) => json<SettingsInfo>("/api/admin/settings", "PUT", settings),
  changePassword: (change: PasswordChange) => json<{ ok: true }>("/api/admin/password", "POST", change),
  downloadBackup: () => download("/api/admin/backup"),
  restoreBackup: (backup: BackupFile) => json<RestoreResult>("/api/admin/backup", "POST", backup),
  downloadSite: () => download("/api/admin/export", "POST"),
};
