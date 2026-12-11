import "server-only";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { canSee, type Module, type SessionUser } from "./roles";
import { COOKIE, readToken } from "./token";

export const getUser = cache(async (): Promise<SessionUser | null> => {
  const token = (await cookies()).get(COOKIE)?.value;
  // Checking expiry reads the clock, which has to happen at request time.
  await io();
  return readToken(token);
});

export async function requireUser(): Promise<SessionUser> {
  const user = await getUser();
  if (!user) redirect("/login");
  return user;
}

export async function requireModule(module: Module): Promise<SessionUser> {
  const user = await requireUser();
  if (!canSee(user.role, module)) redirect(`/no-access?module=${module}`);
  return user;
}
