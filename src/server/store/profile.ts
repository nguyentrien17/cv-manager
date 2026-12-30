import { eq, ne } from "drizzle-orm";
import { EMPTY_PROFILE, type Profile, profileSchema } from "../../cv/schema";
import { AppError } from "../errors";
import { photoIdOf } from "../photo";
import type { Photo, Store } from "../types";
import { parseInput, settingsSchema } from "../validation";
import type { Connection, Db } from "./connection";
import { readMeta, readSettings, writeMeta } from "./meta";
import { cvs, photos } from "./tables";

type ProfileStore = Pick<
  Store,
  "getProfile" | "saveProfile" | "getPhoto" | "savePhoto" | "getSettings" | "saveSettings"
>;

export function profileStore({ read, write }: Connection): ProfileStore {
  return {
    getProfile: () => read(readProfile),
    saveProfile: (input) =>
      write(async (tx) => {
        const profile = parseInput(profileSchema, input);
        if (profile.photoId && !(await findPhoto(tx, profile.photoId)))
          throw invalidField("photoId", "Ảnh vừa chọn không còn trên máy chủ. Hãy tải ảnh lên lại.");
        await writeMeta(tx, "profile", profile);
        // Bỏ hoặc thay ảnh là xoá hẳn ảnh cũ, không giữ lại trong CSDL và bản sao lưu.
        await tx.delete(photos).where(profile.photoId ? ne(photos.id, profile.photoId) : undefined);
        return profile;
      }),

    getPhoto: (id) => read((db) => findPhoto(db, id)),
    savePhoto: async (bytes, mime) => {
      const id = photoIdOf(bytes);
      await write((tx) => insertPhoto(tx, { id, mime, bytes }));
      return id;
    },

    getSettings: () => read(readSettings),
    saveSettings: (input) =>
      write(async (tx) => {
        const settings = parseInput(settingsSchema, input);
        const { defaultCvId } = settings;
        if (defaultCvId && !(await tx.select({ id: cvs.id }).from(cvs).where(eq(cvs.id, defaultCvId)).get()))
          throw invalidField("defaultCvId", "CV được chọn làm trang chính không còn tồn tại. Hãy chọn CV khác.");
        await writeMeta(tx, "settings", settings);
        return settings;
      }),
  };
}

function invalidField(path: string, message: string) {
  return new AppError("invalid", message, { fields: [{ path, message }] });
}

export async function readProfile(db: Db): Promise<Profile> {
  return (await readMeta(db, "profile", profileSchema)) ?? EMPTY_PROFILE;
}

export async function findPhoto(db: Db, id: string): Promise<Photo | null> {
  return (await db.select().from(photos).where(eq(photos.id, id)).get()) ?? null;
}

export async function insertPhoto(tx: Db, { id, mime, bytes }: Photo) {
  await tx.insert(photos).values({ id, mime, bytes: Buffer.from(bytes) }).onConflictDoNothing();
}
