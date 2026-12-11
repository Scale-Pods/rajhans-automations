import { NextResponse, type NextRequest } from "next/server";
import { canSee, moduleForPath } from "./lib/auth/roles";
import { COOKIE, readToken } from "./lib/auth/token";

// First line of defence: sign-in and role checks before anything renders.
// Pages, actions and the assistant check again on their own.
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const user = readToken(request.cookies.get(COOKIE)?.value);

  if (pathname === "/login") {
    return user ? NextResponse.redirect(new URL("/dashboard", request.url)) : NextResponse.next();
  }

  const area = moduleForPath(pathname);
  if (!area) return NextResponse.next();

  if (!user) {
    const login = new URL("/login", request.url);
    login.searchParams.set("next", `${pathname}${search}`);
    return NextResponse.redirect(login);
  }
  if (!canSee(user.role, area)) {
    return NextResponse.redirect(new URL(`/no-access?module=${area}`, request.url));
  }
  return NextResponse.next();
}

export const config = { matcher: ["/((?!_next|api|brand|icon.png|favicon.ico).*)"] };
