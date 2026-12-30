import type { CvInput, CvRecord, Profile } from "../cv/schema";
import type { Surface } from "../cv/text";
import type {
  BackupFile,
  CvUpdate,
  DuplicateRequest,
  RestoreResult,
  Settings,
  VersionDetail,
  VersionSummary,
} from "../shared/api";

/**
 * Ranh giới giữa các phần của máy chủ. Route chỉ nói chuyện với các giao diện này
 * nên kiểm thử thay được phần lưu trữ hoặc phần in PDF bằng bản giả.
 */

export type Photo = { id: string; mime: string; bytes: Uint8Array };

export interface Store {
  /** Mọi CV, kể cả trong thùng rác, mới sửa đứng trước. */
  listCvs(): Promise<CvRecord[]>;
  getCv(id: string): Promise<CvRecord | null>;
  /** Bỏ qua CV trong thùng rác. */
  getCvBySlug(slug: string): Promise<CvRecord | null>;
  createCv(input: CvInput): Promise<CvRecord>;
  updateCv(id: string, update: CvUpdate): Promise<CvRecord>;
  duplicateCv(id: string, options?: DuplicateRequest): Promise<CvRecord>;
  trashCv(id: string): Promise<CvRecord>;
  restoreCv(id: string): Promise<CvRecord>;
  deleteCvForever(id: string): Promise<void>;

  listVersions(cvId: string): Promise<VersionSummary[]>;
  getVersion(cvId: string, versionId: string): Promise<VersionDetail | null>;

  getProfile(): Promise<Profile>;
  saveProfile(profile: Profile): Promise<Profile>;
  getPhoto(id: string): Promise<Photo | null>;
  /** Trả về mã ảnh; cùng nội dung thì cùng mã. */
  savePhoto(bytes: Uint8Array, mime: string): Promise<string>;

  getSettings(): Promise<Settings>;
  saveSettings(settings: Settings): Promise<Settings>;

  exportBackup(): Promise<BackupFile>;
  /** Thay toàn bộ dữ liệu trong một giao dịch: hoặc xong hết, hoặc không đổi gì. */
  restoreBackup(backup: BackupFile): Promise<RestoreResult>;

  hasPassword(): Promise<boolean>;
  /** Đặt mật khẩu mới và huỷ mọi phiên đăng nhập đang có. */
  setPassword(password: string): Promise<void>;
  verifyPassword(password: string): Promise<boolean>;
  createSession(): Promise<{ token: string; expiresAt: number }>;
  checkSession(token: string): Promise<boolean>;
  endSession(token: string): Promise<void>;

  close(): Promise<void>;
}

export type OpenStore = (options: {
  dataDir: string;
  /** Mặc định là tệp cv.db trong dataDir. Có thể trỏ tới libsql://… (Turso). */
  databaseUrl?: string;
  authToken?: string;
}) => Promise<Store>;

export interface PdfService {
  browserInfo(): { found: boolean; name: string | null };
  /** In CV ra PDF, có bộ nhớ đệm theo nội dung. Ném AppError "no_browser" nếu máy không có Chrome/Edge. */
  cvPdf(input: {
    profile: Profile;
    cv: CvInput;
    surface: Surface;
    photo: Photo | null;
  }): Promise<{ bytes: Uint8Array; fileName: string }>;
  close(): Promise<void>;
}

export type CreatePdfService = (options: { cacheDir: string }) => PdfService;

/** Một tệp của trang tĩnh, đường dẫn tương đối dùng dấu "/". */
export type SiteFile = { path: string; bytes: Uint8Array };

/** Dựng trang tĩnh từ các CV đang công khai. Ném AppError "nothing_published" nếu chưa có CV nào. */
export type BuildSite = (options: { store: Store; pdf: PdfService }) => Promise<SiteFile[]>;
