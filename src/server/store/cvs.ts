import { randomUUID } from "node:crypto";
import { and, desc, eq, isNull, lte } from "drizzle-orm";
import { type CvInput, cvInputSchema, type CvRecord, type Lang } from "../../cv/schema";
import { MAX_VERSIONS_PER_CV } from "../../shared/api";
import { AppError } from "../errors";
import type { Store } from "../types";
import { parseInput } from "../validation";
import type { Connection, Db } from "./connection";
import { readSettings, writeMeta } from "./meta";
import { cvs, cvVersions } from "./tables";

const LANG_NAME: Record<Lang, string> = { vi: "tiếng Việt", en: "tiếng Anh" };
const TRANSLATION_SUFFIX: Record<Lang, string> = { vi: " (Tiếng Việt)", en: " (English)" };
const MAX_TITLE = 120;
const MAX_SLUG = 80;

type CvStore = Pick<
  Store,
  | "listCvs"
  | "getCv"
  | "getCvBySlug"
  | "createCv"
  | "updateCv"
  | "duplicateCv"
  | "trashCv"
  | "restoreCv"
  | "deleteCvForever"
  | "listVersions"
  | "getVersion"
>;

export function cvStore({ read, write }: Connection): CvStore {
  let lastTime = 0;
  /** Luôn tăng, để hai lần lưu trong cùng một mili giây vẫn xếp đúng thứ tự trước sau. */
  const now = () => (lastTime = Math.max(Date.now(), lastTime + 1));

  return {
    listCvs: () => read(listCvs),
    getCv: (id) => read((db) => findCv(db, id)),
    getCvBySlug: (slug) =>
      read(async (db) => {
        const row = await db
          .select()
          .from(cvs)
          .where(and(eq(cvs.slug, slug), isNull(cvs.deletedAt)))
          .get();
        return row ? fromRow(row) : null;
      }),

    createCv: (input) =>
      write(async (tx) => {
        const at = now();
        return insertCv(tx, { ...parseInput(cvInputSchema, input), ...fresh(at) }, at);
      }),

    updateCv: (id, { version, ...changes }) =>
      write(async (tx) => {
        const current = await requireLive(tx, id);
        const input = parseInput(cvInputSchema, changes);
        // So nội dung trước khi so phiên bản: gửi lại một lần lưu đã thành công (mất mạng giữa chừng)
        // không bị coi là sửa chồng.
        if (JSON.stringify(input) === JSON.stringify(cvInputSchema.parse(current))) return current;
        const at = now();
        return replaceCv(tx, { ...current, ...input, version: version + 1, updatedAt: at }, at);
      }),

    duplicateCv: (id, { translateTo } = {}) =>
      write(async (tx) => {
        const source = await requireLive(tx, id);
        const at = now();
        const copy: CvRecord = { ...source, ...fresh(at), status: "draft", groupId: null };
        if (!translateTo) {
          copy.title = withSuffix(source.title, " (bản sao)", MAX_TITLE);
          copy.slug = await freeSlug(tx, source.slug);
          return insertCv(tx, copy, at);
        }

        await assertCanTranslate(tx, source, translateTo);
        copy.lang = translateTo;
        copy.title = withSuffix(source.title, TRANSLATION_SUFFIX[translateTo], MAX_TITLE);
        copy.slug = await freeSlug(tx, withSuffix(source.slug.replace(/-(vi|en)$/, ""), `-${translateTo}`, MAX_SLUG));
        copy.groupId = source.groupId ?? randomUUID();
        // Giữ nguyên updatedAt của bản gốc: ngày này hiện ở trang công khai mà nội dung thì chưa đổi.
        if (!source.groupId) await replaceCv(tx, { ...source, groupId: copy.groupId, version: source.version + 1 }, at);
        return insertCv(tx, copy, at);
      }),

    trashCv: (id) =>
      write(async (tx) => {
        const current = await requireCv(tx, id);
        if (current.deletedAt !== null) return current;
        const deletedAt = now();
        await tx.update(cvs).set({ deletedAt }).where(eq(cvs.id, id));
        return { ...current, deletedAt };
      }),

    restoreCv: (id) =>
      write(async (tx) => {
        const current = await requireCv(tx, id);
        if (current.deletedAt === null) return current;
        const at = now();
        const restored: CvRecord = {
          ...current,
          status: "draft",
          slug: await freeSlug(tx, current.slug),
          deletedAt: null,
          version: current.version + 1,
          updatedAt: at,
        };
        return replaceCv(tx, restored, at);
      }),

    deleteCvForever: (id) =>
      write(async (tx) => {
        await requireCv(tx, id);
        // Lịch sử cũng bị xoá theo khoá ngoại; xoá thẳng ở đây để không phụ thuộc cài đặt của CSDL từ xa.
        await tx.delete(cvVersions).where(eq(cvVersions.cvId, id));
        await tx.delete(cvs).where(eq(cvs.id, id));
        const settings = await readSettings(tx);
        if (settings.defaultCvId === id) await writeMeta(tx, "settings", { ...settings, defaultCvId: null });
      }),

    listVersions: (cvId) =>
      read((db) =>
        db
          .select({
            id: cvVersions.id,
            version: cvVersions.version,
            savedAt: cvVersions.savedAt,
            title: cvVersions.title,
            headline: cvVersions.headline,
          })
          .from(cvVersions)
          .where(eq(cvVersions.cvId, cvId))
          .orderBy(desc(cvVersions.version)),
      ),
    getVersion: (cvId, versionId) =>
      read(async (db) => {
        const row = await db
          .select()
          .from(cvVersions)
          .where(and(eq(cvVersions.id, versionId), eq(cvVersions.cvId, cvId)))
          .get();
        if (!row) return null;
        const { id, version, savedAt, title, headline } = row;
        return { id, version, savedAt, title, headline, input: cvInputSchema.parse(JSON.parse(row.input)) };
      }),
  };
}

const fresh = (at: number) => ({ id: randomUUID(), version: 1, createdAt: at, updatedAt: at, deletedAt: null });

/** Đọc qua schema để dữ liệu lưu từ trước có đủ giá trị mặc định của các trường mới thêm. */
function fromRow({ id, version, createdAt, updatedAt, deletedAt, content, ...rest }: typeof cvs.$inferSelect): CvRecord {
  return { ...cvInputSchema.parse({ ...rest, content: JSON.parse(content) }), id, version, createdAt, updatedAt, deletedAt };
}

const toRow = (record: CvRecord) => ({ ...record, content: JSON.stringify(record.content) });

export async function listCvs(db: Db): Promise<CvRecord[]> {
  return (await db.select().from(cvs).orderBy(desc(cvs.updatedAt), cvs.id)).map(fromRow);
}

async function findCv(db: Db, id: string): Promise<CvRecord | null> {
  const row = await db.select().from(cvs).where(eq(cvs.id, id)).get();
  return row ? fromRow(row) : null;
}

async function requireCv(tx: Db, id: string): Promise<CvRecord> {
  const record = await findCv(tx, id);
  if (!record) throw new AppError("not_found", "CV này không còn tồn tại. Tải lại trang để xem danh sách mới nhất.");
  return record;
}

async function requireLive(tx: Db, id: string): Promise<CvRecord> {
  const record = await requireCv(tx, id);
  if (record.deletedAt !== null)
    throw new AppError("not_found", "CV này đang nằm trong thùng rác. Hãy khôi phục trước rồi mới sửa hoặc nhân bản.");
  return record;
}

export async function insertCv(tx: Db, record: CvRecord, at: number): Promise<CvRecord> {
  await tx.insert(cvs).values(toRow(record)).catch(explainSlugClash);
  await saveSnapshot(tx, record, at);
  return record;
}

/** Ghi đè CV, chỉ khi phiên bản trong CSDL đúng là bản ngay trước `next`. */
async function replaceCv(tx: Db, next: CvRecord, at: number): Promise<CvRecord> {
  const changed = await tx
    .update(cvs)
    .set(toRow(next))
    .where(and(eq(cvs.id, next.id), eq(cvs.version, next.version - 1)))
    .returning({ id: cvs.id })
    .catch(explainSlugClash);
  if (changed.length === 0)
    throw new AppError(
      "version_conflict",
      "CV này vừa được lưu ở một thẻ hoặc máy khác. Hãy tải bản mới nhất rồi sửa tiếp để không ghi đè lên nhau.",
    );
  await saveSnapshot(tx, next, at);
  return next;
}

async function saveSnapshot(tx: Db, record: CvRecord, savedAt: number) {
  const { id: cvId, version, title } = record;
  const input: CvInput = cvInputSchema.parse(record);
  await tx.insert(cvVersions).values({
    id: randomUUID(),
    cvId,
    version,
    savedAt,
    title,
    headline: input.content.headline,
    input: JSON.stringify(input),
  });
  await tx
    .delete(cvVersions)
    .where(and(eq(cvVersions.cvId, cvId), lte(cvVersions.version, version - MAX_VERSIONS_PER_CV)));
}

/** Chỉ mục duy nhất trong CSDL mới là chốt chặn; ở đây chỉ đổi lỗi của SQLite thành câu dễ hiểu. */
function explainSlugClash(error: unknown): never {
  for (let cause = error; cause instanceof Error; cause = cause.cause)
    if (cause.message.includes("UNIQUE constraint failed: cvs.slug")) {
      const message = "Đường dẫn này đã dùng cho CV khác. Hãy chọn đường dẫn khác.";
      throw new AppError("slug_taken", message, { fields: [{ path: "slug", message }] });
    }
  throw error;
}

async function assertCanTranslate(tx: Db, source: CvRecord, target: Lang) {
  if (source.lang === target) throw new AppError("invalid", `CV này đã là ${LANG_NAME[target]}.`);
  if (!source.groupId) return;
  const existing = await tx
    .select({ title: cvs.title })
    .from(cvs)
    .where(and(eq(cvs.groupId, source.groupId), eq(cvs.lang, target), isNull(cvs.deletedAt)))
    .get();
  if (existing)
    throw new AppError(
      "invalid",
      `Đã có bản ${LANG_NAME[target]} là "${existing.title}". Hãy sửa bản đó, hoặc xoá nó rồi tạo lại.`,
    );
}

function withSuffix(text: string, suffix: string, max: number): string {
  return text.slice(0, max - suffix.length).replace(/[\s-]+$/, "") + suffix;
}

/** Trả về `wanted` nếu chưa ai dùng, nếu không thì thêm -2, -3… */
async function freeSlug(tx: Db, wanted: string): Promise<string> {
  const rows = await tx.select({ slug: cvs.slug }).from(cvs).where(isNull(cvs.deletedAt));
  const taken = new Set(rows.map((row) => row.slug));
  let slug = wanted;
  for (let n = 2; taken.has(slug); n++) slug = withSuffix(wanted, `-${n}`, MAX_SLUG);
  return slug;
}
