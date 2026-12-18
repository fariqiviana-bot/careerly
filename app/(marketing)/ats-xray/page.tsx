import type { Metadata } from "next";
import { AtsXrayView } from "@/components/marketing/ats-xray-view";

export const metadata: Metadata = {
  title: "Free ATS Resume X-Ray — See What Workday & Greenhouse Actually Parse | Farnavi",
  description:
    "No-login ATS resume parser & raw-text X-Ray. Upload PDF, DOCX, or TXT to inspect the exact reading-order text ATS parsers extract, detect scanned PDFs, and see 100% unblurred blockers.",
  alternates: {
    canonical: "/ats-xray",
  },
  openGraph: {
    title: "Free ATS Resume X-Ray — No Login Required | Farnavi",
    description:
      "See the exact raw reading-order text ATS parsers extract from your resume. Zero login, zero blurred blockers, zero fake scores.",
    url: "/ats-xray",
    type: "website",
  },
};

export default function AtsXrayPage() {
  return <AtsXrayView />;
}
