import { blob, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

/** Các giá trị đơn lẻ dạng JSON: hồ sơ cá nhân, cài đặt, mật khẩu, phiên bản cấu trúc. */
export const meta = sqliteTable("meta", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});

export const cvs = sqliteTable("cvs", {
  id: text("id").primaryKey(),
  title: text("title").notNull(),
  slug: text("slug").notNull(),
  lang: text("lang").notNull(),
  status: text("status").notNull(),
  groupId: text("group_id"),
  indexable: integer("indexable", { mode: "boolean" }).notNull(),
  notes: text("notes").notNull(),
  content: text("content").notNull(),
  version: integer("version").notNull(),
  createdAt: integer("created_at").notNull(),
  updatedAt: integer("updated_at").notNull(),
  deletedAt: integer("deleted_at"),
});

export const cvVersions = sqliteTable("cv_versions", {
  id: text("id").primaryKey(),
  cvId: text("cv_id").notNull(),
  version: integer("version").notNull(),
  savedAt: integer("saved_at").notNull(),
  title: text("title").notNull(),
  headline: text("headline").notNull(),
  input: text("input").notNull(),
});

export const photos = sqliteTable("photos", {
  id: text("id").primaryKey(),
  mime: text("mime").notNull(),
  bytes: blob("bytes", { mode: "buffer" }).notNull(),
});

export const sessions = sqliteTable("sessions", {
  tokenHash: text("token_hash").primaryKey(),
  expiresAt: integer("expires_at").notNull(),
});

/**
 * Lệnh tạo cấu trúc, mỗi phần tử nâng cấp thêm một phiên bản. Khi cần đổi cấu trúc thì
 * thêm phần tử mới ở cuối, không sửa phần tử cũ vì máy đang dùng đã chạy nó rồi.
 */
export const UPGRADES = [
  `
  CREATE TABLE IF NOT EXISTS cvs (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    slug TEXT NOT NULL,
    lang TEXT NOT NULL,
    status TEXT NOT NULL,
    group_id TEXT,
    indexable INTEGER NOT NULL,
    notes TEXT NOT NULL,
    content TEXT NOT NULL,
    version INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    deleted_at INTEGER
  ) STRICT;
  CREATE UNIQUE INDEX IF NOT EXISTS cvs_live_slug ON cvs (slug) WHERE deleted_at IS NULL;

  CREATE TABLE IF NOT EXISTS cv_versions (
    id TEXT PRIMARY KEY,
    cv_id TEXT NOT NULL REFERENCES cvs (id) ON DELETE CASCADE,
    version INTEGER NOT NULL,
    saved_at INTEGER NOT NULL,
    title TEXT NOT NULL,
    headline TEXT NOT NULL,
    input TEXT NOT NULL,
    UNIQUE (cv_id, version)
  ) STRICT;

  CREATE TABLE IF NOT EXISTS photos (
    id TEXT PRIMARY KEY,
    mime TEXT NOT NULL,
    bytes BLOB NOT NULL
  ) STRICT;

  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    expires_at INTEGER NOT NULL
  ) STRICT;
  `,
];
