import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/server/prisma";
import { requireSessionUser } from "@/lib/server/auth";

export const runtime = "nodejs";

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireSessionUser();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!id || id.length > 120) {
    return NextResponse.json({ error: "Invalid token ID" }, { status: 400 });
  }

  const updated = await prisma.mcpAccessToken.updateMany({
    where: { id, userId: auth.user.id, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  if (updated.count === 0) {
    return NextResponse.json({ error: "Token not found" }, { status: 404 });
  }
  return NextResponse.json({ revoked: true, id }, { status: 200, headers: { "Cache-Control": "no-store" } });
}
