import { notFound } from "next/navigation";
import { prisma } from "@/lib/server/prisma";
import SharedResumePage from "./shared-resume-client";

export const dynamic = "force-dynamic";

export default async function SharedResumeServerPage(props: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await props.params;
  const token = (id || "").trim();
  if (!token || token.length > 128) {
    notFound();
  }

  const share = await prisma.shareLink.findUnique({
    where: { token },
    select: {
      id: true,
      active: true,
      expiresAt: true,
      document: { select: { deletedAt: true } },
    },
  });

  if (
    !share ||
    !share.active ||
    (share.expiresAt && share.expiresAt.getTime() < Date.now()) ||
    !share.document ||
    share.document.deletedAt
  ) {
    notFound();
  }

  return <SharedResumePage />;
}
