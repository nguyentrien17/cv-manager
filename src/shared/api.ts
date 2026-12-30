import type { CvInput, CvRecord, Profile } from "../cv/schema";

/**
 * Hợp đồng dữ liệu giữa máy chủ (src/server) và trang quản trị (src/admin).
 * Hai bên cùng dùng tệp này nên đổi một chỗ là trình biên dịch báo lỗi ở chỗ còn lại.
 */

export type ErrorCode =
  | "unauthenticated"
  | "bad_password"
  | "password_not_set"
  | "rate_limited"
  | "forbidden_origin"
  | "not_found"
  | "invalid"
  | "slug_taken"
  | "version_conflict"
  | "too_large"
  | "unsupported_image"
  | "no_browser"
  | "nothing_published"
  | "internal";

export type FieldError = {
  /** Vị trí ô nhập, ví dụ "content.sections.0.title". */
  path: string;
  message: string;
};

export type ApiErrorBody = {
  error: {
    code: ErrorCode;
    /** Câu tiếng Việt, hiển thị thẳng cho người dùng được. */
    message: string;
    fields?: FieldError[];
    retryAfterSeconds?: number;
  };
};

/** GET /api/session */
export type SessionInfo = { authenticated: boolean; passwordSet: boolean };

/** GET /api/admin/cvs (gồm cả CV trong thùng rác, phân biệt bằng `deletedAt`) */
export type CvList = { items: CvRecord[] };

/** PUT /api/admin/cvs/:id. `version` là bản đang mở, dùng để phát hiện sửa chồng. */
export type CvUpdate = CvInput & { version: number };

/** POST /api/admin/cvs/:id/duplicate */
export type DuplicateRequest = {
  /** Có giá trị thì tạo bản dịch: đổi ngôn ngữ và nối cùng nhóm với bản gốc. */
  translateTo?: "vi" | "en";
};

/** GET /api/admin/cvs/:id/versions */
export type VersionSummary = {
  id: string;
  version: number;
  savedAt: number;
  title: string;
  headline: string;
};
export type VersionList = { items: VersionSummary[] };

/** GET /api/admin/cvs/:id/versions/:versionId */
export type VersionDetail = VersionSummary & { input: CvInput };

/** POST /api/admin/photo (thân yêu cầu là tệp ảnh) */
export type PhotoUploaded = { photoId: string };

/** PUT /api/admin/settings */
export type Settings = {
  /** CV mở ra khi vào địa chỉ gốc "/". */
  defaultCvId: string | null;
  /** Địa chỉ trên internet sau khi đưa trang lên mạng, ví dụ https://trien.pages.dev */
  publicBaseUrl: string;
};

/** GET /api/admin/settings */
export type SettingsInfo = Settings & {
  /** Trình duyệt dùng để xuất PDF. */
  browser: { found: boolean; name: string | null };
  dataDir: string;
};

/** POST /api/admin/password */
export type PasswordChange = { current: string; next: string };

/** GET và POST /api/admin/backup */
export type BackupFile = {
  format: "cv-manager-backup";
  formatVersion: 1;
  exportedAt: string;
  profile: Profile;
  settings: Settings;
  cvs: CvRecord[];
  photos: { id: string; mime: string; base64: string }[];
};
export type RestoreResult = { cvs: number; photos: number };

export const MIN_PASSWORD_LENGTH = 10;
export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
export const MAX_VERSIONS_PER_CV = 30;
