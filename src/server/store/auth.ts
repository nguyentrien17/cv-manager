import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, lte } from "drizzle-orm";
import { z } from "zod";
import { MIN_PASSWORD_LENGTH } from "../../shared/api";
import { AppError } from "../errors";
import { hashPassword, matchesPassword, type StoredPassword } from "../password";
import type { Store } from "../types";
import type { Connection } from "./connection";
import { readMeta, writeMeta } from "./meta";
import { sessions } from "./tables";

const SESSION_MS = 14 * 24 * 60 * 60 * 1000;

const storedPassword: z.ZodType<StoredPassword> = z.object({
  N: z.number(),
  r: z.number(),
  p: z.number(),
  salt: z.string(),
  hash: z.string(),
});

type AuthStore = Pick<
  Store,
  "hasPassword" | "setPassword" | "verifyPassword" | "createSession" | "checkSession" | "endSession"
>;

/** CSDL chỉ giữ mã băm của phiên, nên lộ tệp dữ liệu hay bản chép của nó cũng không đăng nhập được. */
const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export function authStore({ read, write }: Connection): AuthStore {
  const readPassword = () => read((db) => readMeta(db, "password", storedPassword));
  return {
    hasPassword: async () => (await readPassword()) !== null,
    setPassword: async (password) => {
      if (password.length < MIN_PASSWORD_LENGTH)
        throw new AppError("invalid", `Mật khẩu cần ít nhất ${MIN_PASSWORD_LENGTH} ký tự.`);
      const stored = await hashPassword(password);
      await write(async (tx) => {
        await writeMeta(tx, "password", stored);
        await tx.delete(sessions);
      });
    },
    verifyPassword: async (password) => {
      const stored = await readPassword();
      return stored !== null && matchesPassword(password, stored);
    },

    createSession: async () => {
      const token = randomBytes(32).toString("base64url");
      const expiresAt = Date.now() + SESSION_MS;
      await write(async (tx) => {
        await tx.delete(sessions).where(lte(sessions.expiresAt, Date.now()));
        await tx.insert(sessions).values({ tokenHash: hashToken(token), expiresAt });
      });
      return { token, expiresAt };
    },
    checkSession: async (token) => {
      const live = and(eq(sessions.tokenHash, hashToken(token)), gt(sessions.expiresAt, Date.now()));
      return (await read((db) => db.select().from(sessions).where(live).get())) !== undefined;
    },
    endSession: async (token) => {
      await write((tx) => tx.delete(sessions).where(eq(sessions.tokenHash, hashToken(token))));
    },
  };
}
