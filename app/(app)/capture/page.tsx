import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/server/auth";
import { sanitizeNextRedirect } from "@/lib/safe-redirect";
import { JobCaptureView } from "@/components/studio/job-capture-view";

export const dynamic = "force-dynamic";

type SearchParamsInput = Record<string, string | string[] | undefined>;

function firstParam(val: string | string[] | undefined): string {
  if (typeof val === "string") return val;
  if (Array.isArray(val) && typeof val[0] === "string") return val[0];
  return "";
}

export default async function CapturePage({
  searchParams,
}: {
  searchParams: Promise<SearchParamsInput>;
}) {
  const sp = await searchParams;
  const rawUrl = firstParam(sp?.url).slice(0, 2048);
  const rawTitle = firstParam(sp?.title).slice(0, 500);
  const rawText = firstParam(sp?.text).slice(0, 40_000);

  const user = await getSessionUser();
  if (!user) {
    const qs = new URLSearchParams();
    if (rawUrl) qs.set("url", rawUrl);
    if (rawTitle) qs.set("title", rawTitle);
    if (rawText) qs.set("text", rawText.slice(0, 4000));
    const query = qs.toString();
    const safeNext = sanitizeNextRedirect(query ? `/capture?${query}` : "/capture", "/capture");
    redirect(`/login?next=${encodeURIComponent(safeNext)}`);
  }

  return (
    <JobCaptureView
      initialUrl={rawUrl}
      initialTitle={rawTitle}
      initialText={rawText}
    />
  );
}
