import { NextResponse, type NextRequest } from "next/server";

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const CSRF_EXEMPT_PREFIXES = ["/api/billing/webhook", "/api/webhooks/"];
// Exact-path exemptions so cookie-authenticated /api/mcp/tokens stays CSRF-protected.
const CSRF_EXEMPT_EXACT = new Set(["/api/mcp", "/api/oauth/token", "/api/oauth/revoke"]);

function getAllowedHosts(req: NextRequest): Set<string> {
  const hosts = new Set<string>();
  const host = req.headers.get("host")?.trim().toLowerCase();
  if (host) hosts.add(host);
  if (process.env.TRUST_PROXY === "true") {
    const fwdHost = req.headers.get("x-forwarded-host")?.split(",").at(0)?.trim().toLowerCase();
    if (fwdHost) hosts.add(fwdHost);
  }

  const extra = (process.env.ALLOWED_ORIGINS || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  for (const origin of extra) {
    try {
      hosts.add(new URL(origin).host.toLowerCase());
    } catch {
      hosts.add(origin.toLowerCase());
    }
  }
  return hosts;
}

export function middleware(req: NextRequest) {
  if (!MUTATING_METHODS.has(req.method)) {
    return NextResponse.next();
  }

  const pathname = req.nextUrl.pathname;
  if (CSRF_EXEMPT_EXACT.has(pathname) || CSRF_EXEMPT_PREFIXES.some((p) => pathname.startsWith(p))) {
    return NextResponse.next();
  }

  const fetchSite = req.headers.get("sec-fetch-site")?.trim().toLowerCase();
  if (fetchSite === "cross-site") {
    return NextResponse.json(
      { error: "Cross-site state-changing request blocked" },
      { status: 403 }
    );
  }

  const allowedHosts = getAllowedHosts(req);
  const origin = req.headers.get("origin")?.trim();
  if (origin) {
    try {
      const originHost = new URL(origin).host.toLowerCase();
      if (!allowedHosts.has(originHost)) {
        return NextResponse.json(
          { error: "Invalid request origin" },
          { status: 403 }
        );
      }
    } catch {
      return NextResponse.json(
        { error: "Malformed request origin" },
        { status: 403 }
      );
    }
    return NextResponse.next();
  }

  const referer = req.headers.get("referer")?.trim();
  if (referer) {
    try {
      const refererHost = new URL(referer).host.toLowerCase();
      if (!allowedHosts.has(refererHost)) {
        return NextResponse.json(
          { error: "Invalid request referer" },
          { status: 403 }
        );
      }
    } catch {
      return NextResponse.json(
        { error: "Malformed request referer" },
        { status: 403 }
      );
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/api/:path*"],
};
