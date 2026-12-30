import { eq } from "drizzle-orm";
import type { z } from "zod";
import type { Settings } from "../../shared/api";
import { settingsSchema } from "../validation";
import type { Db } from "./connection";
import { meta } from "./tables";

type Key = "profile" | "settings" | "password";

export async function readMeta<T>(db: Db, key: Key, schema: z.ZodType<T>): Promise<T | null> {
  const row = await db.select().from(meta).where(eq(meta.key, key)).get();
  return row ? schema.parse(JSON.parse(row.value)) : null;
}

export async function writeMeta(tx: Db, key: Key, data: unknown) {
  const value = JSON.stringify(data);
  await tx.insert(meta).values({ key, value }).onConflictDoUpdate({ target: meta.key, set: { value } });
}

export async function readSettings(db: Db): Promise<Settings> {
  return (await readMeta(db, "settings", settingsSchema)) ?? { defaultCvId: null, publicBaseUrl: "" };
}
