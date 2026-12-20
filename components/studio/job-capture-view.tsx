"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  BookmarkPlus,
  Check,
  Copy,
  ArrowLeft,
  ArrowRight,
  AlertCircle,
  ExternalLink,
  RefreshCw,
} from "lucide-react";
import { PageCanvas, PageHeader, Field } from "@/components/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useStore } from "@/lib/store";
import {
  apiCreateTracker,
  apiListDocuments,
  apiListTracker,
  apiUpdateTracker,
} from "@/lib/api/workspace-client";
import {
  CAPTURE_TAILOR_HANDOFF_KEY,
  CAPTURE_TRACKER_NOTES_MAX_LENGTH,
  buildJobCaptureBookmarklet,
  canonicalCapturedUrlKey,
  cleanCapturedJobText,
  extractQuickJobMeta,
  normalizeCapturedUrl,
  toTrackerSafeUrl,
} from "@/lib/jobs/capture-cleaner";

interface TrackerSummary {
  id: string;
  title: string;
  company: string;
  url: string;
  location?: string;
  notes?: string;
}

export function JobCaptureView({
  initialUrl,
  initialTitle,
  initialText,
}: {
  initialUrl: string;
  initialTitle: string;
  initialText: string;
}) {
  const router = useRouter();
  const { docs, tracker } = useStore();

  const initialMeta = useMemo(
    () => extractQuickJobMeta({ url: initialUrl, title: initialTitle, text: initialText }),
    [initialUrl, initialTitle, initialText]
  );

  const [role, setRole] = useState(initialMeta.title);
  const [company, setCompany] = useState(initialMeta.company);
  const [location, setLocation] = useState(initialMeta.location || "Remote");
  const [url, setUrl] = useState(initialMeta.url || "");
  const [jd, setJd] = useState(initialMeta.cleanedText);

  const [knownItems, setKnownItems] = useState<TrackerSummary[]>([]);
  const [duplicateItem, setDuplicateItem] = useState<TrackerSummary | null>(null);
  const [showDuplicateNotice, setShowDuplicateNotice] = useState(false);
  const [savedItemId, setSavedItemId] = useState<string | null>(null);
  const [urlWarning, setUrlWarning] = useState<string | null>(() => {
    const trimmed = initialUrl.trim();
    return trimmed && !initialMeta.url
      ? "Ignored an unsupported URL scheme. Only http:// and https:// links are allowed."
      : null;
  });

  const [saving, setSaving] = useState(false);
  const [tailoring, setTailoring] = useState(false);
  const [updatingExisting, setUpdatingExisting] = useState(false);
  const [copied, setCopied] = useState(false);
  const [bookmarkletCode, setBookmarkletCode] = useState(() =>
    buildJobCaptureBookmarklet("https://www.farnavi.com")
  );
  const bookmarkletRef = useRef<HTMLAnchorElement | null>(null);
  const savingRef = useRef(false);

  // Attach bookmarklet href via DOM ref post-mount (React 19 blocks javascript: href in JSX)
  useEffect(() => {
    const origin =
      typeof window !== "undefined" && window.location?.origin
        ? window.location.origin
        : "https://www.farnavi.com";
    const code = buildJobCaptureBookmarklet(origin);
    setBookmarkletCode(code);
    if (bookmarkletRef.current) {
      bookmarkletRef.current.setAttribute("href", code);
    }
  }, []);

  // Load latest tracker items from DB on mount for accurate duplicate detection
  useEffect(() => {
    let active = true;
    apiListTracker()
      .then((rows) => {
        if (!active || !Array.isArray(rows)) return;
        const mapped: TrackerSummary[] = rows.map((r: any) => ({
          id: String(r.id || ""),
          title: String(r.title || ""),
          company: String(r.company || ""),
          url: String(r.url || ""),
          location: typeof r.location === "string" ? r.location : undefined,
          notes: typeof r.notes === "string" ? r.notes : undefined,
        }));
        setKnownItems(mapped);
        const key = canonicalCapturedUrlKey(initialMeta.url);
        if (key) {
          const match = mapped.find((it) => canonicalCapturedUrlKey(it.url) === key);
          if (match) {
            setDuplicateItem(match);
            setShowDuplicateNotice(true);
          }
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [initialMeta.url]);

  const allKnownItems = useMemo(() => {
    const map = new Map<string, TrackerSummary>();
    for (const t of tracker) {
      map.set(t.id, {
        id: t.id,
        title: t.title,
        company: t.company,
        url: t.url || "",
        location: t.location,
        notes: t.notes,
      });
    }
    for (const k of knownItems) {
      map.set(k.id, k);
    }
    return Array.from(map.values());
  }, [tracker, knownItems]);

  const findDuplicateByUrl = (rawUrl: string): TrackerSummary | null => {
    const key = canonicalCapturedUrlKey(rawUrl);
    if (!key) return null;
    return allKnownItems.find((it) => canonicalCapturedUrlKey(it.url) === key) || null;
  };

  const handleCopyBookmarklet = async () => {
    try {
      await navigator.clipboard.writeText(bookmarkletCode);
      setCopied(true);
      toast.success("Bookmarklet copied. Paste it into a new bookmark URL.");
      setTimeout(() => setCopied(false), 2200);
    } catch {
      toast.error("Could not access clipboard. Drag the Save to Farnavi button instead.");
    }
  };

  const saveToTracker = async (): Promise<{ ok: boolean; duplicate?: boolean; itemId?: string }> => {
    if (savingRef.current) return { ok: false };
    const cleanRole = role.trim();
    const cleanCompany = company.trim();
    if (!cleanRole || !cleanCompany) {
      toast.error("Please enter both a job role and a company name.");
      return { ok: false };
    }

    const trimmedUrl = url.trim();
    const normalized = trimmedUrl ? normalizeCapturedUrl(trimmedUrl) : null;
    if (trimmedUrl && !normalized) {
      setUrlWarning("Only http:// and https:// URLs are supported.");
      toast.error("Please enter a valid http:// or https:// job URL (or leave it blank).");
      return { ok: false };
    }
    setUrlWarning(null);

    const existing = normalized ? findDuplicateByUrl(normalized) : null;
    if (existing) {
      setDuplicateItem(existing);
      setShowDuplicateNotice(true);
      toast.info("This job URL is already saved in your Job Tracker.");
      return { ok: true, duplicate: true, itemId: existing.id };
    }

    savingRef.current = true;
    try {
      const cleanedJd = cleanCapturedJobText(jd);
      const safeUrl = toTrackerSafeUrl(normalized);
      const created = await apiCreateTracker({
        title: cleanRole.slice(0, 200),
        company: cleanCompany.slice(0, 200),
        location: (location.trim() || "Remote").slice(0, 160),
        url: safeUrl,
        status: "shortlist",
        notes: cleanedJd.slice(0, CAPTURE_TRACKER_NOTES_MAX_LENGTH),
      });
      if (created?.id) {
        const entry: TrackerSummary = {
          id: String(created.id),
          title: cleanRole.slice(0, 200),
          company: cleanCompany.slice(0, 200),
          url: safeUrl,
          location: (location.trim() || "Remote").slice(0, 160),
          notes: cleanedJd.slice(0, CAPTURE_TRACKER_NOTES_MAX_LENGTH),
        };
        setKnownItems((prev) => [entry, ...prev]);
        setSavedItemId(entry.id);
        setDuplicateItem(null);
        setShowDuplicateNotice(false);
        toast.success("Saved to your Job Tracker.");
        return { ok: true, duplicate: false, itemId: entry.id };
      }
      throw new Error("Could not save job to tracker.");
    } catch (err: any) {
      toast.error(err?.message || "Failed to save job to tracker.");
      return { ok: false };
    } finally {
      savingRef.current = false;
    }
  };

  const handleSaveClick = async () => {
    setSaving(true);
    try {
      await saveToTracker();
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateExisting = async () => {
    if (!duplicateItem) return;
    const cleanRole = role.trim();
    const cleanCompany = company.trim();
    if (!cleanRole || !cleanCompany) {
      toast.error("Please enter both a job role and a company name.");
      return;
    }
    setUpdatingExisting(true);
    try {
      const cleanedJd = cleanCapturedJobText(jd);
      await apiUpdateTracker(duplicateItem.id, {
        title: cleanRole.slice(0, 200),
        company: cleanCompany.slice(0, 200),
        location: (location.trim() || "Remote").slice(0, 160),
        notes: cleanedJd.slice(0, CAPTURE_TRACKER_NOTES_MAX_LENGTH),
      });
      setKnownItems((prev) =>
        prev.map((it) =>
          it.id === duplicateItem.id
            ? { ...it, title: cleanRole, company: cleanCompany, notes: cleanedJd }
            : it
        )
      );
      toast.success("Updated existing tracker card.");
    } catch (err: any) {
      toast.error(err?.message || "Could not update existing tracker card.");
    } finally {
      setUpdatingExisting(false);
    }
  };

  const handleSaveAndTailor = async () => {
    setTailoring(true);
    try {
      const result = await saveToTracker();
      if (!result.ok) return;

      const cleanedJd = cleanCapturedJobText(jd);
      const normalized = normalizeCapturedUrl(url.trim());
      try {
        window.sessionStorage.setItem(
          CAPTURE_TAILOR_HANDOFF_KEY,
          JSON.stringify({
            title: role.trim().slice(0, 200),
            company: company.trim().slice(0, 200),
            jd: cleanedJd,
            ...(normalized ? { url: normalized } : {}),
            capturedAt: new Date().toISOString(),
          })
        );
      } catch {
        // Ignore storage quota failures; URL still opens Tailor tab
      }

      let targetResumeId =
        docs.find((d) => !d.type || d.type === "resume" || d.type === "tailored")?.id || "";

      if (!targetResumeId) {
        try {
          const listRes: any = await apiListDocuments({ limit: 15, fields: "summary" });
          const items: any[] = Array.isArray(listRes)
            ? listRes
            : Array.isArray(listRes?.items)
              ? listRes.items
              : [];
          const found = items.find(
            (d) => d && typeof d.id === "string" && (!d.type || d.type === "resume" || d.type === "tailored")
          );
          if (found?.id) targetResumeId = found.id;
        } catch {
          // Fall back to /documents?from=capture
        }
      }

      if (targetResumeId) {
        router.push(`/editor/${encodeURIComponent(targetResumeId)}?tab=tailor&from=capture`);
      } else {
        router.push("/documents?from=capture");
      }
    } finally {
      setTailoring(false);
    }
  };

  return (
    <PageCanvas>
      <PageHeader
        title="1-Click Job Capture"
        sub="Save any role from LinkedIn, Indeed, Greenhouse, Lever, Ashby, or Workday — then tailor your resume in one click."
        actions={
          <Button variant="outline" className="h-9" asChild>
            <Link href="/tracker">
              <ArrowLeft strokeWidth={1.5} className="h-4 w-4" />
              Back to Tracker
            </Link>
          </Button>
        }
      />

      <div className="grid min-w-0 grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Captured Job Quick-Save Form */}
        <section className="min-w-0 rounded-[14px] bg-white p-5 ring-1 ring-[#EFEFEE] lg:col-span-7">
          <h2 className="text-[15px] font-semibold text-[#0E100F]">Captured job details</h2>
          <p className="mt-1 text-[13px] text-[#4A4F4C]">
            Review or edit the cleaned fields below before saving to your shortlist.
          </p>

          {urlWarning && (
            <div
              role="status"
              className="mt-4 flex items-start gap-2 rounded-[10px] border border-[#E7D8B9] bg-[#FBF7EE] px-3.5 py-2.5 text-[12.5px] text-[#6E531A]"
            >
              <AlertCircle strokeWidth={1.6} className="mt-0.5 h-4 w-4 shrink-0" />
              <span className="min-w-0 break-words">{urlWarning}</span>
            </div>
          )}

          {showDuplicateNotice && duplicateItem && (
            <div
              data-testid="capture-duplicate-notice"
              role="status"
              className="mt-4 flex flex-col gap-2 rounded-[10px] border border-[#D3D6D2] bg-[#F7F8F6] px-3.5 py-3 text-[12.5px] text-[#0E100F] sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex min-w-0 items-start gap-2">
                <AlertCircle strokeWidth={1.6} className="mt-0.5 h-4 w-4 shrink-0 text-[#22704C]" />
                <span className="min-w-0 break-words">
                  Already saved in your Job Tracker as <strong>{duplicateItem.title}</strong> at{" "}
                  <strong>{duplicateItem.company}</strong>. No duplicate card was created.
                </span>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="shrink-0"
                disabled={updatingExisting}
                onClick={handleUpdateExisting}
              >
                <RefreshCw strokeWidth={1.5} className="h-3.5 w-3.5" />
                {updatingExisting ? "Updating..." : "Update existing"}
              </Button>
            </div>
          )}

          {savedItemId && !showDuplicateNotice && (
            <div
              data-testid="capture-saved-notice"
              role="status"
              className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[#CBE0D5] bg-[#F2F8F5] px-3.5 py-2.5 text-[12.5px] text-[#17432F]"
            >
              <span className="inline-flex items-center gap-2 font-medium">
                <Check strokeWidth={1.8} className="h-4 w-4 shrink-0" />
                Saved to Job Tracker (Shortlist).
              </span>
              <Link
                href="/tracker"
                className="inline-flex items-center gap-1 text-[12px] font-semibold underline underline-offset-2"
              >
                View in Tracker
                <ExternalLink strokeWidth={1.5} className="h-3 w-3" />
              </Link>
            </div>
          )}

          <div className="mt-5 grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Role title">
              <Input
                data-testid="capture-role-input"
                value={role}
                onChange={(e) => {
                  setRole(e.target.value);
                  setSavedItemId(null);
                }}
                placeholder="Senior Product Designer"
                maxLength={200}
              />
            </Field>
            <Field label="Company">
              <Input
                data-testid="capture-company-input"
                value={company}
                onChange={(e) => {
                  setCompany(e.target.value);
                  setSavedItemId(null);
                }}
                placeholder="Northstar Labs"
                maxLength={200}
              />
            </Field>
            <Field label="Location">
              <Input
                data-testid="capture-location-input"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Remote"
                maxLength={160}
              />
            </Field>
            <Field label="Job URL">
              <Input
                data-testid="capture-url-input"
                type="url"
                value={url}
                onChange={(e) => {
                  setUrl(e.target.value);
                  setUrlWarning(null);
                  setShowDuplicateNotice(false);
                  setDuplicateItem(null);
                  setSavedItemId(null);
                }}
                placeholder="https://www.linkedin.com/jobs/view/..."
              />
            </Field>
          </div>

          <div className="mt-4">
            <Field label="Cleaned job description">
              <Textarea
                data-testid="capture-jd-textarea"
                rows={10}
                value={jd}
                onChange={(e) => setJd(e.target.value)}
                placeholder="Paste or highlight a job description before clicking your Save to Farnavi bookmark..."
                className="min-h-[180px] w-full resize-y font-sans text-[13px] leading-relaxed"
              />
            </Field>
            <p className="mt-1.5 text-[11.5px] text-[#878C89]">
              {jd.length.toLocaleString()} / 12,000 characters · HTML and cookie banners are stripped automatically.
            </p>
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-2.5">
            <Button
              type="button"
              variant="outline"
              data-testid="capture-save-tracker-btn"
              disabled={saving || tailoring}
              onClick={handleSaveClick}
              className="h-10"
            >
              <BookmarkPlus strokeWidth={1.6} className="h-4 w-4" />
              {saving ? "Saving..." : "Save to Job Tracker"}
            </Button>
            <Button
              type="button"
              data-testid="capture-tailor-studio-btn"
              disabled={saving || tailoring}
              onClick={handleSaveAndTailor}
              className="h-10 bg-[#17432F] text-white hover:bg-[#22704C]"
            >
              {tailoring ? "Opening Studio..." : "Save & Tailor in Studio"}
              <ArrowRight strokeWidth={1.6} className="h-4 w-4" />
            </Button>
          </div>
        </section>

        {/* Right: 1-Click Bookmarklet Setup Card */}
        <aside className="min-w-0 rounded-[14px] bg-[#F7F8F6] p-5 ring-1 ring-[#E7E7E6] lg:col-span-5">
          <div className="inline-flex items-center rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#17432F] ring-1 ring-[#D3D6D2]">
            Zero-install bookmarklet
          </div>
          <h2 className="mt-3 text-[15px] font-semibold text-[#0E100F]">
            Save jobs in 1 click from any browser
          </h2>
          <p className="mt-1 text-[13px] leading-relaxed text-[#4A4F4C]">
            No Chrome extension or $29–$40/mo add-on required. Works even on bot-blocked job boards
            like LinkedIn and Indeed because it reads the page right inside your open tab.
          </p>

          <div className="mt-4 flex flex-wrap items-center gap-2.5 rounded-[12px] border border-dashed border-[#C7CCC6] bg-white p-4">
            <a
              ref={bookmarkletRef}
              data-testid="capture-bookmarklet-link"
              draggable
              onClick={(e) => {
                e.preventDefault();
                toast.info("Drag this button to your bookmarks bar, or click Copy bookmarklet.");
              }}
              className="inline-flex cursor-grab items-center gap-2 rounded-[9px] bg-[#17432F] px-3.5 py-2 text-[13px] font-semibold text-white active:cursor-grabbing"
              title="Drag to your bookmarks bar"
            >
              <BookmarkPlus strokeWidth={1.6} className="h-4 w-4" />
              Save to Farnavi
            </a>
            <Button
              type="button"
              variant="outline"
              size="sm"
              data-testid="capture-copy-bookmarklet-btn"
              onClick={handleCopyBookmarklet}
              className="h-9"
            >
              {copied ? (
                <>
                  <Check strokeWidth={1.8} className="h-3.5 w-3.5 text-[#17432F]" />
                  Copied
                </>
              ) : (
                <>
                  <Copy strokeWidth={1.5} className="h-3.5 w-3.5" />
                  Copy bookmarklet
                </>
              )}
            </Button>
          </div>

          <ol className="mt-4 space-y-2.5 text-[13px] text-[#4A4F4C]">
            <li className="flex gap-2.5">
              <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white text-[11.5px] font-semibold text-[#0E100F] ring-1 ring-[#D3D6D2]">
                1
              </span>
              <span>
                Drag <strong>Save to Farnavi</strong> to your browser&apos;s bookmarks bar (or click{" "}
                <strong>Copy bookmarklet</strong> and paste it as a new bookmark&apos;s URL).
              </span>
            </li>
            <li className="flex gap-2.5">
              <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white text-[11.5px] font-semibold text-[#0E100F] ring-1 ring-[#D3D6D2]">
                2
              </span>
              <span>
                Open any job posting on LinkedIn, Indeed, Greenhouse, Lever, Ashby, Workday, or a
                company careers page, optionally highlight the description, and click{" "}
                <strong>Save to Farnavi</strong>.
              </span>
            </li>
          </ol>

          <p className="mt-4 border-t border-[#E7E7E6] pt-3 text-[11.5px] leading-relaxed text-[#878C89]">
            Privacy first: the bookmarklet loads zero external scripts and only sends the job page
            text when you explicitly click it (capped at 3,200 characters for safe URLs).
          </p>
        </aside>
      </div>
    </PageCanvas>
  );
}
