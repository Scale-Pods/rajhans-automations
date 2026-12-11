import "server-only";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { SessionUser } from "./roles";
import { USERS } from "./users";

export const COOKIE = "rj_session";
export const SESSION_HOURS = 12;

function secret(): string {
  if (process.env.SESSION_SECRET) return process.env.SESSION_SECRET;
  // Local fallback: a random secret kept outside the source tree.
  const file = path.join(process.cwd(), ".data", "session-secret");
  try {
    return readFileSync(file, "utf8");
  } catch {
    const value = randomBytes(32).toString("hex");
    try {
      mkdirSync(path.dirname(file), { recursive: true });
      writeFileSync(file, value, { flag: "wx" });
      return value;
    } catch {
      try {
        return readFileSync(file, "utf8");
      } catch {
        process.env.SESSION_SECRET = value;
        return value;
      }
    }
  }
}

const sign = (payload: string) => createHmac("sha256", secret()).update(payload).digest("base64url");

export function createToken(userId: string): string {
  const payload = Buffer.from(JSON.stringify({ u: userId, e: Date.now() + SESSION_HOURS * 3_600_000 })).toString("base64url");
  return `${payload}.${sign(payload)}`;
}

export function readToken(token: string | undefined): SessionUser | null {
  if (!token) return null;
  const [payload, signature] = token.split(".");
  if (!payload || !signature) return null;
  const expected = Buffer.from(sign(payload));
  const given = Buffer.from(signature);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  try {
    const { u, e } = JSON.parse(Buffer.from(payload, "base64url").toString());
    if (typeof e !== "number" || e < Date.now()) return null;
    return USERS.find((user) => user.id === u) ?? null;
  } catch {
    return null;
  }
}
