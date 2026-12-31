import { NextResponse, type NextRequest } from "next/server";

const PUBLIC_PREFIXES = [
  "/login",
  "/api/auth/",
  "/api/v1/modules",
  "/_next/",
  "/icon.svg",
  "/favicon",
  "/neural_head.",
  "/mempo_",
  "/mobo_edo_bg.",
];

export function proxy(request: NextRequest) {
  const enabled = ["1", "true", "yes", "on"].includes(
    (process.env.OIDC_ENABLED ?? "").trim().toLowerCase(),
  );
  if (!enabled) {
    return NextResponse.next();
  }

  const { pathname } = request.nextUrl;
  if (PUBLIC_PREFIXES.some((prefix) => pathname.startsWith(prefix))) {
    return NextResponse.next();
  }

  const sessionCookie = (request.cookies.get("imobos_core_session")?.value ?? "").trim();
  const hasCookieShape = sessionCookie.length > 10 && sessionCookie.includes(".");
  if (!hasCookieShape) {
    if (pathname.startsWith("/api/v1/neural/")) {
      return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
    }
    const loginUrl = new URL("/login", request.url);
    return NextResponse.redirect(loginUrl, 302);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
