"use client";

import React, { useEffect, useState } from "react";
import { inchesToMm } from "@/lib/editor/margin-bounds";
import { formatPeriodString, type ResumeDateFormat } from "@/lib/editor/date-format";
import { FREE_PDF_BRANDING } from "@/lib/billing/branding";
import { useParams, useSearchParams } from "next/navigation";
import { useStore, type Doc, type ResumeContent, type DocumentStyleSettings } from "@/lib/store";
import { apiGetDocument } from "@/lib/api/documents-client";
import { Series2Exact, Series2CoverLetter, Series2References } from "@/components/render/series-2";
import { Series3Exact, Series3CoverLetter, Series3References } from "@/components/render/series-3";
import { Series4Exact, Series4CoverLetter, Series4References } from "@/components/render/series-4";
import { Series11Exact, Series11CoverLetter, Series11References } from "@/components/render/series-11";
import { Series12Exact, Series12CoverLetter, Series12References } from "@/components/render/series-12";
import { Series14Exact, Series14CoverLetter, Series14References } from "@/components/render/series-14";
import { Series22Exact, Series22CoverLetter, Series22References } from "@/components/render/series-22";
import { Series24Exact, Series24CoverLetter, Series24References } from "@/components/render/series-24";

function toResumeContent(
  c: any,
  settings?: { dateFormat?: ResumeDateFormat; showDescriptions?: boolean }
): ResumeContent {
  const dateFormat = (settings?.dateFormat || "Jan YYYY") as ResumeDateFormat;
  const showDescriptions = settings?.showDescriptions !== false;
  const rawName = String(c?.name || c?.fullName || "").trim();
  const isStarterOrEmpty =
    !rawName ||
    /^(jennifer davis|james smith|olivia anderson|blake truman|jonah romano|jackson caldwell|theo finch|florence nightingale|alex rivera|your name|jane doe)$/i.test(
      rawName
    );
  const opt = (val: any) => (val ? String(val) : isStarterOrEmpty ? (undefined as any) : "");
  const optArr = (arr: any) =>
    Array.isArray(arr) && arr.length > 0 ? arr : isStarterOrEmpty ? (undefined as any) : [];

  const rawExp = Array.isArray(c?.experience) ? c.experience : [];
  const mappedExp = rawExp
    .filter((e: any) => !e?.hidden)
    .map((e: any) => ({
      id: e.id,
      title: e.role || e.title || "",
      company: e.company || "",
      location: e.location || "",
      period: formatPeriodString(e.period || e.date || "", dateFormat),
      summaryParagraph: showDescriptions ? (e.showOverview ? e.overview : e.summaryParagraph) : "",
      bullets: showDescriptions
        ? Array.isArray(e.bullets) && e.bullets.length > 0
          ? e.bullets
          : String(e.description || "")
              .split(/\r?\n/)
              .map((l) => l.replace(/^[\u2022\-*]\s*/, "").trim())
              .filter(Boolean)
        : [],
    }));

  const rawEdu = Array.isArray(c?.education) ? c.education : [];
  const mappedEdu = rawEdu.map((ed: any) => ({
    id: ed.id,
    degree: ed.degree || "",
    school: ed.school || "",
    location: ed.location || "",
    date: formatPeriodString(ed.period || ed.date || "", dateFormat),
  }));

  const rawProSkills = Array.isArray(c?.skills)
    ? c.skills
    : Array.isArray(c?.professionalSkills)
    ? c.professionalSkills
    : [];

  return {
    fullName: rawName || (isStarterOrEmpty ? (undefined as any) : ""),
    profession: opt(c?.role || c?.profession),
    phone: opt(c?.phone),
    email: opt(c?.email),
    linkedin: opt(c?.linkedin),
    location: opt(c?.location),
    summary: opt(c?.summary),
    areasOfExpertise: optArr(Array.isArray(c?.areasOfExpertise) && c.areasOfExpertise.length > 0 ? c.areasOfExpertise : rawProSkills),
    professionalSkills: optArr(rawProSkills),
    technicalSkills: optArr(c?.technicalSkills),
    experience: mappedExp.length > 0 ? mappedExp : isStarterOrEmpty ? (undefined as any) : [],
    education: mappedEdu.length > 0 ? mappedEdu : isStarterOrEmpty ? (undefined as any) : [],
    certifications: optArr(c?.certifications),
    courses: optArr(c?.courses),
    awards: optArr(c?.awards),
    volunteering: optArr(c?.volunteering),
    memberships: optArr(c?.memberships),
    interests: optArr(c?.interests),
    customSections: [],
    photoUrl: c?.photoUrl || c?.photo,
    coverLetter:
      c?.coverLetter ||
      (isStarterOrEmpty
        ? (undefined as any)
        : {
            date: "",
            recipientName: "",
            recipientTitle: "",
            companyName: "",
            companyAddress: "",
            greeting: "",
            openingParagraph: "",
            bodyParagraph: "",
            highlightsIntro: "",
            bulletHighlights: [],
            closingParagraph: "",
            signOff: "",
            signatureText: "",
          }),
    references: optArr(c?.references),
  };
}

function renderResumePage(
  sId: string,
  content: ResumeContent,
  style: DocumentStyleSettings,
  pageIndex: number,
  totalPages: number
) {
  const props = { content, style, pageIndex, totalPages, editable: false };
  switch (sId) {
    case "2": return <Series2Exact {...props} />;
    case "3": return <Series3Exact {...props} />;
    case "4": return <Series4Exact {...props} />;
    case "11": return <Series11Exact {...props} />;
    case "12": return <Series12Exact {...props} />;
    case "14": return <Series14Exact {...props} />;
    case "22": return <Series22Exact {...props} />;
    case "24": return <Series24Exact {...props} />;
    default: return <Series11Exact {...props} />;
  }
}

function renderCoverPage(sId: string, content: ResumeContent, style: DocumentStyleSettings) {
  const props = { content, style, editable: false };
  switch (sId) {
    case "2": return <Series2CoverLetter {...props} />;
    case "3": return <Series3CoverLetter {...props} />;
    case "4": return <Series4CoverLetter {...props} />;
    case "11": return <Series11CoverLetter {...props} />;
    case "12": return <Series12CoverLetter {...props} />;
    case "14": return <Series14CoverLetter {...props} />;
    case "22": return <Series22CoverLetter {...props} />;
    case "24": return <Series24CoverLetter {...props} />;
    default: return <Series11CoverLetter {...props} />;
  }
}

function renderReferencesPage(sId: string, content: ResumeContent, style: DocumentStyleSettings) {
  const props = { content, style, editable: false };
  switch (sId) {
    case "2": return <Series2References {...props} />;
    case "3": return <Series3References {...props} />;
    case "4": return <Series4References {...props} />;
    case "11": return <Series11References {...props} />;
    case "12": return <Series12References {...props} />;
    case "14": return <Series14References {...props} />;
    case "22": return <Series22References {...props} />;
    case "24": return <Series24References {...props} />;
    default: return <Series11References {...props} />;
  }
}

export default function VectorPrintPage() {
  const params = useParams<{ id: string }>();
  const sp = useSearchParams();
  const { docs } = useStore();
  const mode = sp.get("mode") || "resume"; // resume | cover | references | combined
  const autoprint = sp.get("autoprint") === "1";
  const querySeries = sp.get("series") || "";
  const renderToken = sp.get("renderToken") || "";
  const [showFreeBranding, setShowFreeBranding] = useState(false);

  const [doc, setDoc] = useState<Doc | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      // 0. Server-side PDF renderer single-use loopback snapshot
      if (renderToken) {
        try {
          const r = await fetch(`/api/export/pdf/snapshot/${encodeURIComponent(renderToken)}`, { cache: "no-store" });
          if (r.ok) {
            const data = await r.json();
            if (!cancelled && data?.snapshot) {
              setShowFreeBranding(Boolean(data.snapshot.showFreeBranding));
              setDoc(data.snapshot);
              setReady(true);
              return;
            }
          }
        } catch {}
      }
      // 1. Fresh live snapshot from Editor (guarantees exact current template & unsaved edits)
      try {
        const snapRaw = localStorage.getItem(`farnavi_print_snapshot_${params.id}`);
        if (snapRaw) {
          const snap = JSON.parse(snapRaw);
          if (snap && snap.id === params.id && Date.now() - Number(snap._snapAt || 0) < 5 * 60 * 1000) {
            if (!cancelled) { setDoc(snap); setReady(true); }
            return;
          }
        }
      } catch {}
      // 2. Live DB document
      try {
        const remote = await apiGetDocument(params.id);
        if (!cancelled && remote) {
          setDoc(remote);
          setReady(true);
          return;
        }
      } catch (err) { console.warn("[print] fallback to local store:", err); }
      // 3. Hydrated localStorage store (avoids unhydrated seed fallback to Series 2)
      try {
        const storeRaw = localStorage.getItem("farnavi_store_v36");
        if (storeRaw) {
          const parsed = JSON.parse(storeRaw);
          const found = Array.isArray(parsed?.docs) ? parsed.docs.find((d: any) => d.id === params.id) : null;
          if (!cancelled && found) { setDoc(found); setReady(true); return; }
        }
      } catch {}
      const local = docs.find((d) => d.id === params.id) || null;
      if (!cancelled) {
        setDoc(local);
        setReady(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [params.id]);

  useEffect(() => {
    if (!ready || !doc) return;
    let cancelled = false;
    (async () => {
      try {
        if (document.fonts && document.fonts.ready) await document.fonts.ready;
        const imgs = Array.from(document.querySelectorAll("img"));
        await Promise.all(
          imgs.map((img) =>
            img.complete
              ? Promise.resolve()
              : new Promise<void>((res) => {
                  img.addEventListener("load", () => res(), { once: true });
                  img.addEventListener("error", () => res(), { once: true });
                  setTimeout(() => res(), 3000);
                })
          )
        );
      } catch {}
      if (!cancelled) {
        (window as any).__FARNAVI_PRINT_READY = true;
      }
    })();
    return () => { cancelled = true; };
  }, [ready, doc]);

  useEffect(() => {
    if (!ready || !doc || !autoprint) return;
    let done = false;
    const trigger = () => {
      if (done) return;
      done = true;
      setTimeout(() => window.print(), 350);
    };
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(trigger);
    } else {
      trigger();
    }
  }, [ready, doc, autoprint]);

  if (!ready || !doc) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-neutral-100 text-sm text-neutral-600">
        Preparing high-resolution vector document...
      </div>
    );
  }

  const sId = String(querySeries || (doc as any).seriesId || doc.series || doc.template || "11");
  const isLetter = doc.settings?.pageSize === "Letter";
  const pageCount = (doc.settings?.pageCount || 1) as 1 | 2 | 3;
  const content = toResumeContent(doc.content, doc.settings as any);
  const style: DocumentStyleSettings = {
    pageSize: isLetter ? "Letter" : "A4",
    pageCount,
    accentColor: doc.accent || "#202124",
    fontScale: doc.settings?.fontSize
      ? Math.round((doc.settings.fontSize / 10) * 100)
      : 100,
    lineSpacing: doc.settings?.lineHeight || 1.35,
    sectionGapPx: doc.settings?.sectionSpacing || 14,
    pageMarginMm: doc.settings?.pageMargin
      ? inchesToMm(doc.settings.pageMargin)
      : 12.7,
    showPhoto: true,
    showIcons: doc.settings?.showIcons !== false,
    showEmblem: true,
    showSignature: true,
  };

  const pageWidth = isLetter ? "8.5in" : "210mm";
  const pageHeight = isLetter ? "11in" : "297mm";

  const pages: React.ReactNode[] = [];
  if (mode === "cover") {
    pages.push(renderCoverPage(sId, content, style));
  } else if (mode === "references") {
    pages.push(renderReferencesPage(sId, content, style));
  } else if (mode === "combined") {
    for (let i = 0; i < pageCount; i++) {
      pages.push(renderResumePage(sId, content, style, i, pageCount));
    }
    pages.push(renderCoverPage(sId, content, style));
  } else {
    for (let i = 0; i < pageCount; i++) {
      pages.push(renderResumePage(sId, content, style, i, pageCount));
    }
  }

  return (
    <div className="min-h-screen bg-neutral-200 py-6 print:bg-white print:py-0">
      <style
        dangerouslySetInnerHTML={{
          __html: `
            @page {
              size: ${isLetter ? "letter" : "A4"} portrait;
              margin: 0;
            }
            @media print {
              html, body {
                margin: 0 !important;
                padding: 0 !important;
                background: #FFFFFF !important;
                -webkit-print-color-adjust: exact !important;
                print-color-adjust: exact !important;
              }
              .print-toolbar { display: none !important; }
              .print-sheet {
                box-shadow: none !important;
                margin: 0 !important;
                page-break-after: always;
                break-after: page;
              }
              .print-sheet:last-child {
                page-break-after: auto;
                break-after: auto;
              }
              .print-sheet,
              .print-sheet * {
                letter-spacing: normal !important;
              }
            }
          `,
        }}
      />

      {/* Screen-only toolbar */}
      <div className="print-toolbar mx-auto mb-4 flex max-w-[820px] items-center justify-between rounded-xl bg-white px-4 py-2.5 shadow-sm">
        <div className="text-xs font-medium text-neutral-700">
          {doc.title} · {mode === "combined" ? "Combined Resume + Cover Letter" : mode.toUpperCase()} · {isLetter ? "US Letter" : "A4"} ({pages.length} page{pages.length > 1 ? "s" : ""})
        </div>
        <button
          type="button"
          onClick={() => window.print()}
          className="rounded-full bg-[#202124] px-4 py-1.5 text-xs font-semibold text-white hover:bg-black"
        >
          Save / Print Vector PDF
        </button>
      </div>

      <div className="flex flex-col items-center gap-6 print:gap-0">
        {pages.map((node, idx) => (
          <div
            key={idx}
            className="print-sheet relative overflow-hidden bg-white shadow-xl"
            style={{ width: pageWidth, height: pageHeight }}
          >
            {node}
            {showFreeBranding && (
              <a
                href={FREE_PDF_BRANDING.linkUrl}
                target="_blank"
                rel="noopener noreferrer"
                data-farnavi-free-branding="1"
                aria-label={FREE_PDF_BRANDING.wordmark}
                style={{
                  position: "absolute",
                  bottom: `${FREE_PDF_BRANDING.baselineFromBottomMm}mm`,
                  right: "8mm",
                  display: "inline-flex",
                  alignItems: "center",
                  textDecoration: "none",
                  lineHeight: 0,
                  zIndex: 40,
                }}
              >
                <svg
                  aria-hidden="true"
                  viewBox="0 0 101 16"
                  style={{ height: "2.8mm", width: "17.7mm", display: "block" }}
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                >
                  <path
                    d="M2.2 13.2 C2.0 7.4 5.2 3.2 9.8 2.2 C9.4 7.4 6.6 11.2 2.2 13.2 Z"
                    fill={FREE_PDF_BRANDING.colorHex}
                    opacity="0.9"
                  />
                  <path
                    d="M2.0 13.4 L7.2 6.0"
                    stroke="#FFFFFF"
                    strokeWidth="0.7"
                    strokeLinecap="round"
                  />
                  <g
                    stroke={FREE_PDF_BRANDING.colorHex}
                    strokeWidth="1.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M19.8 3.0 C18.2 2.6 17.2 3.4 17.2 5.0 L17.2 12.5 M15.2 6.5 L19.4 6.5" />
                    <path d="M27.6 6.2 L27.6 12.5" />
                    <ellipse cx="24.7" cy="9.3" rx="2.9" ry="3.1" />
                    <path d="M31.2 6.2 L31.2 12.5 M31.2 8.6 C31.6 6.8 32.8 6.1 34.8 6.2" />
                    <path d="M37.5 6.2 L37.5 12.5 M37.5 8.5 C38.0 6.7 39.2 6.0 40.8 6.0 C42.4 6.0 43.3 7.0 43.3 8.8 L43.3 12.5" />
                    <path d="M52.3 6.2 L52.3 12.5" />
                    <ellipse cx="49.4" cy="9.3" rx="2.9" ry="3.1" />
                    <path d="M55.2 6.2 L58.2 12.5 L61.2 6.2" />
                    <path d="M64.2 6.2 L64.2 12.5" />
                    <path d="M76.3 7.4 C75.7 6.4 74.7 6.0 73.6 6.0 C71.9 6.0 70.8 7.4 70.8 9.3 C70.8 11.2 71.9 12.6 73.6 12.6 C74.7 12.6 75.7 12.1 76.3 11.1" />
                    <ellipse cx="82.2" cy="9.3" rx="3.0" ry="3.2" />
                    <path d="M88.2 6.2 L88.2 12.5 M88.2 8.4 C88.6 6.7 89.6 6.0 90.9 6.0 C92.2 6.0 93.2 6.9 93.4 8.3 L93.4 12.5 M93.4 8.4 C93.8 6.7 94.8 6.0 96.1 6.0 C97.5 6.0 98.4 7.0 98.4 8.8 L98.4 12.5" />
                  </g>
                  <circle cx="64.2" cy="3.4" r="0.78" fill={FREE_PDF_BRANDING.colorHex} />
                  <circle cx="67.6" cy="12.1" r="0.82" fill={FREE_PDF_BRANDING.colorHex} />
                </svg>
              </a>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}