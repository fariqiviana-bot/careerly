import { requireSessionUser } from "@/lib/server/auth";
import { buildEntitlementsResponse } from "@/lib/server/entitlements";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireSessionUser();
  if (!auth.ok) return auth.response;
  return buildEntitlementsResponse(auth.user);
}