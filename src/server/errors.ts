import type { ApiErrorBody, ErrorCode, FieldError } from "../shared/api";

const STATUS: Record<ErrorCode, 400 | 401 | 403 | 404 | 409 | 413 | 415 | 422 | 429 | 500 | 503> = {
  unauthenticated: 401,
  bad_password: 401,
  password_not_set: 409,
  rate_limited: 429,
  forbidden_origin: 403,
  not_found: 404,
  invalid: 422,
  slug_taken: 409,
  version_conflict: 409,
  too_large: 413,
  unsupported_image: 415,
  no_browser: 503,
  nothing_published: 409,
  internal: 500,
};

/** Lỗi có chủ đích: mã cho máy đọc, câu tiếng Việt cho người dùng. */
export class AppError extends Error {
  readonly code: ErrorCode;
  readonly fields?: FieldError[];
  readonly retryAfterSeconds?: number;

  constructor(code: ErrorCode, message: string, extra: { fields?: FieldError[]; retryAfterSeconds?: number } = {}) {
    super(message);
    this.name = "AppError";
    this.code = code;
    this.fields = extra.fields;
    this.retryAfterSeconds = extra.retryAfterSeconds;
  }

  get status() {
    return STATUS[this.code];
  }

  toBody(): ApiErrorBody {
    const { code, message, fields, retryAfterSeconds } = this;
    return { error: { code, message, ...(fields && { fields }), ...(retryAfterSeconds && { retryAfterSeconds }) } };
  }
}
