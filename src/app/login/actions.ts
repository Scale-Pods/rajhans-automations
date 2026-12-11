"use server";

import { timingSafeEqual } from "node:crypto";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { canSee, moduleForPath } from "@/lib/auth/roles";
import { COOKIE, createToken, SESSION_HOURS } from "@/lib/auth/token";
import { demoPassword, USERS } from "@/lib/auth/users";

export type SignInState = { error: string; email: string };

const failures = new Map<string, { count: number; until: number }>();

const same = (a: string, b: string) => {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

export async function signIn(_previous: SignInState, form: FormData): Promise<SignInState> {
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const password = String(form.get("password") ?? "");
  const next = String(form.get("next") ?? "");
  if (!email || !password) return { error: "Enter your email and password.", email };

  const lock = failures.get(email);
  if (lock && lock.count >= 8 && lock.until > Date.now()) return { error: "Too many attempts. Wait a few minutes and try again.", email };

  const user = USERS.find((u) => u.email === email);
  if (!user || !same(password, demoPassword())) {
    failures.set(email, { count: (lock && lock.until > Date.now() ? lock.count : 0) + 1, until: Date.now() + 5 * 60_000 });
    return { error: "That email and password do not match.", email };
  }
  failures.delete(email);

  // Secure cookies only over HTTPS, so a production build still signs in on http://localhost or a LAN address.
  const secure = (await headers()).get("x-forwarded-proto")?.split(",")[0] === "https";
  (await cookies()).set(COOKIE, createToken(user.id), { httpOnly: true, sameSite: "lax", secure, path: "/", maxAge: SESSION_HOURS * 3600 });

  // Only follow same-site paths the role may open.
  const area = next.startsWith("/") && !next.startsWith("//") ? moduleForPath(next.split("?")[0]) : null;
  redirect(area && canSee(user.role, area) ? next : "/dashboard");
}

export async function signOut() {
  (await cookies()).delete(COOKIE);
  redirect("/login");
}
