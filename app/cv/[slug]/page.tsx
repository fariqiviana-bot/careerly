import { notFound } from "next/navigation";
import { prisma } from "@/lib/server/prisma";
import PersonalWebsitePage from "./personal-website-client";

export const dynamic = "force-dynamic";

export default async function PersonalWebsiteServerPage(props: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await props.params;
  let decoded = "";
  try {
    decoded = decodeURIComponent(slug || "");
  } catch {
    notFound();
  }
  const cleanSlug = decoded.trim().toLowerCase();
  if (!cleanSlug || cleanSlug.length > 120) {
    notFound();
  }

  const doc = await prisma.document.findFirst({
    where: {
      type: "website",
      deletedAt: null,
      OR: [{ slug: cleanSlug }, { id: cleanSlug }],
    },
    select: { id: true },
  });

  if (!doc) {
    notFound();
  }

  return <PersonalWebsitePage />;
}
