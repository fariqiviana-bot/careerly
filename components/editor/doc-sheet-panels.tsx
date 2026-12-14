"use client";

import React, { useMemo, useState } from "react";
import { toast } from "sonner";
import { useStore, uid, type Doc, type Content } from "@/lib/store";
import {
  countCoverLetterWords,
  extractResumeProofLines,
  normalizeConsent,
  type ManagedReference,
  type ReferenceConsentStatus,
} from "@/lib/editor/doc-sheets";
import {
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Sparkles,
  Check,
  Plus,
  Lock,
  Unlock,
  Trash2,
  Link2,
  ShieldCheck,
} from "lucide-react";

type SheetTab = "resume" | "cover" | "references";

function DocTabSegment({
  activeDoc,
  onSwitchDoc,
}: {
  activeDoc: SheetTab;
  onSwitchDoc: (next: SheetTab) => void;
}) {
  return (
    <div className="ed-ios-seg mb-3.5" role="tablist" aria-label="Active document">
      {(
        [
          { id: "resume", label: "Resume" },
          { id: "cover", label: "Cover letter" },
          { id: "references", label: "References" },
        ] as const
      ).map((tab) => (
        <button
          key={tab.id}
          type="button"
          role="tab"
          aria-selected={activeDoc === tab.id}
          data-active={activeDoc === tab.id ? "true" : "false"}
          data-testid={`panel-doc-tab-${tab.id}`}
          onClick={() => onSwitchDoc(tab.id)}
          className="ed-ios-seg-btn"
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}

// ============================================================================
// 1. COVER LETTER PANEL (golden 07-cover-letter)
// ============================================================================
export function CoverLetterPanel({
  doc,
  onSwitchDoc,
  onBackToDocs,
  onOpenTailor,
  onSaveSentSnapshot,
}: {
  doc: Doc;
  onSwitchDoc: (next: SheetTab) => void;
  onBackToDocs: () => void;
  onOpenTailor: () => void;
  onSaveSentSnapshot: (label: string) => Promise<void> | void;
}) {
  const { updateDoc } = useStore();
  const c = doc.content;
  const cl: Record<string, any> = (c.coverLetter && typeof c.coverLetter === "object" ? c.coverLetter : {}) as Record<string, any>;

  const [openBlock, setOpenBlock] = useState<"opening" | "whyme" | "first" | "closing" | null>("opening");
  const [whyCompanyPrompt, setWhyCompanyPrompt] = useState("");
  const [proofIdx, setProofIdx] = useState(0);
  const [sageSkipped, setSageSkipped] = useState(false);
  const [editingMeta, setEditingMeta] = useState(false);

  const isLocked = Boolean(cl.sentLocked);
  const recipientName = String(cl.recipientName ?? c.letter?.to ?? "");
  const companyName = String(cl.companyName ?? c.letter?.company ?? doc.tailoredCompany ?? "");
  const roleTitle = String(cl.reSubject ?? c.letter?.subject ?? doc.tailoredJobTitle ?? c.role ?? "");
  const openingText = String(
    cl.openingParagraph ?? (Array.isArray(cl.paragraphs) ? cl.paragraphs[0] : "") ?? ""
  );
  const whyMeText = String(
    cl.bodyParagraph ?? (Array.isArray(cl.paragraphs) ? cl.paragraphs[1] : "") ?? ""
  );
  const firstStepText = String(cl.firstStepNote ?? "");
  const closingText = String(
    cl.closingParagraph ?? (Array.isArray(cl.paragraphs) ? cl.paragraphs[2] : "") ?? ""
  );
  const signOff = String(cl.signOff ?? "Sincerely,");

  const proofCandidates = useMemo(() => extractResumeProofLines(c), [c]);
  const activeProof = proofCandidates.length > 0 ? proofCandidates[proofIdx % proofCandidates.length] : null;
  const wordCount = useMemo(() => countCoverLetterWords(cl), [cl]);
  const fitsOnePage = wordCount <= 360;
  const jobLinked = Boolean(doc.tailoredCompany || doc.tailoredJd);

  const patchCover = (partial: Record<string, any>) => {
    if (isLocked) return;
    const nextCl: Record<string, any> = {
      ...cl,
      ...partial,
    };
    const p0 = String(nextCl.openingParagraph ?? openingText ?? "");
    const p1Base = String(nextCl.bodyParagraph ?? whyMeText ?? "");
    const pFirst = String(nextCl.firstStepNote ?? firstStepText ?? "").trim();
    const p1 = pFirst ? `${p1Base}\n\n${pFirst}`.trim() : p1Base;
    const p2 = String(nextCl.closingParagraph ?? closingText ?? "");

    nextCl.paragraphs = [p0, p1, p2].filter((x) => x.trim().length > 0);
    if (!nextCl.greeting) {
      nextCl.greeting = nextCl.recipientName ? `Dear ${nextCl.recipientName},` : "Dear Hiring Manager,";
      nextCl.salutation = nextCl.greeting;
    }
    if (!nextCl.signatureText && c.name) {
      nextCl.signatureText = c.name;
    }

    updateDoc(doc.id, {
      content: {
        ...c,
        coverLetter: nextCl,
        letter: {
          to: String(nextCl.recipientName ?? recipientName),
          company: String(nextCl.companyName ?? companyName),
          subject: String(nextCl.reSubject ?? roleTitle),
          body: [p0, p1, p2].filter(Boolean).join("\n\n"),
        },
      },
    });
  };

  const handleInsertProofLine = (line: { text: string; sourceLabel: string }) => {
    const clean = line.text.trim();
    const nextBody = whyMeText.trim()
      ? whyMeText.includes(clean)
        ? whyMeText
        : `${whyMeText.trim()} ${clean}`
      : clean;
    patchCover({
      bodyParagraph: nextBody,
      proofSources: Array.from(new Set([...(cl.proofSources || []), line.sourceLabel])),
    });
    toast.success("Proof line added from your resume");
  };

  const handleLockAndSaveSent = async () => {
    if (isLocked) {
      updateDoc(doc.id, {
        content: { ...c, coverLetter: { ...cl, sentLocked: false } },
      });
      toast("Cover letter unlocked for editing");
      return;
    }
    const label = companyName ? `Sent cover letter · ${companyName}` : "Sent cover letter";
    updateDoc(doc.id, {
      content: { ...c, coverLetter: { ...cl, sentLocked: true, sentAt: new Date().toISOString() } },
    });
    await onSaveSentSnapshot(label);
  };

  const toSummary = [recipientName || "Hiring Manager", companyName || "Company"].filter(Boolean).join(" \u00B7 ");

  return (
    <div className="ed-ios-view">
      <div className="ed-ios-nav">
        <button type="button" onClick={onBackToDocs} className="ed-ios-bk">
          <ChevronLeft strokeWidth={2.2} className="h-[17px] w-[17px]" />
          <span>Docs</span>
        </button>
        <span className="ed-ios-ct" />
        <button
          type="button"
          onClick={() => setEditingMeta((v) => !v)}
          className="ed-ios-rt"
        >
          {editingMeta ? "Done" : "Edit"}
        </button>
      </div>

      <div className="ed-ios-bd scrollbar-thin">
        <DocTabSegment activeDoc="cover" onSwitchDoc={onSwitchDoc} />

        {/* Linked Resume Header Notice */}
        <div className="mb-2.5 flex items-center justify-between px-1 text-[11.5px] text-[var(--app-ink-3)]">
          <span>Header updated from your resume</span>
          <button
            type="button"
            onClick={handleLockAndSaveSent}
            className="inline-flex items-center gap-1 font-medium text-[var(--app-forest)]"
          >
            {isLocked ? (
              <>
                <Unlock strokeWidth={1.7} className="h-3 w-3" /> Unlock
              </>
            ) : (
              <>
                <Lock strokeWidth={1.7} className="h-3 w-3" /> Save sent version
              </>
            )}
          </button>
        </div>

        {/* Recipient / Role / Job ad card (07-cover-letter) */}
        <div className="ed-ios-g">
          <div className="ed-ios-fld">
            <span className="ed-ios-fld-lb">To</span>
            {editingMeta ? (
              <div className="flex min-w-0 flex-1 items-center gap-1.5">
                <input
                  type="text"
                  disabled={isLocked}
                  data-testid="cover-recipient-input"
                  value={recipientName}
                  onChange={(e) =>
                    patchCover({
                      recipientName: e.target.value,
                      greeting: e.target.value.trim() ? `Dear ${e.target.value.trim()},` : "Dear Hiring Manager,",
                      salutation: e.target.value.trim() ? `Dear ${e.target.value.trim()},` : "Dear Hiring Manager,",
                    })
                  }
                  placeholder="Recipient name"
                  className="ed-ios-fld-in"
                />
                <span className="text-[var(--app-ink-3)]">{"\u00B7"}</span>
                <input
                  type="text"
                  disabled={isLocked}
                  data-testid="cover-company-input"
                  value={companyName}
                  onChange={(e) => patchCover({ companyName: e.target.value })}
                  placeholder="Company"
                  className="ed-ios-fld-in"
                />
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setEditingMeta(true)}
                data-testid="cover-to-trigger"
                className="flex min-w-0 flex-1 items-center justify-between text-left"
              >
                <span className="truncate text-[14px] text-[var(--app-ink)]">{toSummary}</span>
                <ChevronRight strokeWidth={2} className="ed-ios-chev" />
              </button>
            )}
          </div>

          <div className="ed-ios-fld">
            <span className="ed-ios-fld-lb">Role</span>
            <input
              type="text"
              disabled={isLocked}
              data-testid="cover-role-input"
              value={roleTitle}
              onChange={(e) => patchCover({ reSubject: e.target.value, subjectLine: e.target.value })}
              placeholder="Senior Product Designer"
              className="ed-ios-fld-in"
            />
          </div>

          <button type="button" onClick={onOpenTailor} className="ed-ios-c">
            <span className="ed-ios-fld-lb text-left">Job ad</span>
            <span
              className={`flex-1 text-left text-[14px] font-medium ${
                jobLinked ? "text-[var(--app-forest)]" : "text-[var(--app-ink-3)]"
              }`}
            >
              {jobLinked ? "Linked \u2713" : "Link a job ad"}
            </span>
            <ChevronRight strokeWidth={2} className="ed-ios-chev" />
          </button>
        </div>

        {/* LETTER blocks with word counter */}
        <div className="ed-ios-gh">
          <span>LETTER</span>
          <span className="ed-ios-gh-r app-tnum">
            {wordCount} / ~300 words {"\u00B7"} {fitsOnePage ? "fits 1 page" : "over 1 page"}
          </span>
        </div>

        <div className="ed-ios-g">
          {/* 1. Opening */}
          <div className="ed-cl-block">
            <button
              type="button"
              onClick={() => setOpenBlock(openBlock === "opening" ? null : "opening")}
              className="ed-ios-c"
            >
              <div className="ed-ios-v">
                <b>Opening</b>
                <span>Why {companyName || "this company"}, in your words</span>
              </div>
              {openBlock === "opening" ? (
                <ChevronDown strokeWidth={2} className="ed-ios-chev" />
              ) : (
                <ChevronRight strokeWidth={2} className="ed-ios-chev" />
              )}
            </button>
            {openBlock === "opening" && (
              <div className="ed-cl-body">
                <textarea
                  rows={3}
                  disabled={isLocked}
                  data-testid="cover-opening-textarea"
                  value={openingText}
                  onChange={(e) => patchCover({ openingParagraph: e.target.value })}
                  placeholder={`Why ${companyName || "this company"} stands out to you, in your own words\u2026`}
                  className="ed-ios-textarea text-[13.5px]"
                />
                {!isLocked && (
                  <div className="ed-cl-ask-row">
                    <input
                      type="text"
                      value={whyCompanyPrompt}
                      onChange={(e) => setWhyCompanyPrompt(e.target.value)}
                      placeholder="Why this company, in your words?"
                      className="ed-blank-in"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const reason = whyCompanyPrompt.trim();
                        if (!reason) {
                          toast.info("Tell Sage why this company appeals to you first");
                          return;
                        }
                        const drafted = `I am writing to apply for the ${roleTitle || "open"} role at ${companyName || "your team"}. ${reason.charAt(0).toUpperCase() + reason.slice(1).replace(/\.$/, "")}.`;
                        patchCover({ openingParagraph: drafted });
                        setWhyCompanyPrompt("");
                        toast.success("Opening drafted from your words");
                      }}
                      className="ed-blank-apply"
                    >
                      Draft
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 2. Why me (2-3 proof lines from resume bullets) */}
          <div className="ed-cl-block">
            <button
              type="button"
              onClick={() => setOpenBlock(openBlock === "whyme" ? null : "whyme")}
              className="ed-ios-c"
            >
              <div className="ed-ios-v">
                <b>Why me</b>
                <span>
                  {proofCandidates.length > 0
                    ? `${Math.min(3, proofCandidates.length)} proof lines from Experience`
                    : "Connect your experience to the role"}
                </span>
              </div>
              {openBlock === "whyme" ? (
                <ChevronDown strokeWidth={2} className="ed-ios-chev" />
              ) : (
                <ChevronRight strokeWidth={2} className="ed-ios-chev" />
              )}
            </button>
            {openBlock === "whyme" && (
              <div className="ed-cl-body">
                <textarea
                  rows={4}
                  disabled={isLocked}
                  value={whyMeText}
                  onChange={(e) => patchCover({ bodyParagraph: e.target.value })}
                  placeholder="Share 2\u20133 concrete results directly from your resume\u2026"
                  className="ed-ios-textarea text-[13.5px]"
                />
                {Array.isArray(cl.proofSources) && cl.proofSources.length > 0 && (
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {cl.proofSources.slice(0, 3).map((src: string, idx: number) => (
                      <span key={idx} className="ed-src-chip">
                        <Sparkles strokeWidth={1.7} className="h-3 w-3" />
                        <span>{src}</span>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 3. What I'd do first (optional) */}
          <div className="ed-cl-block">
            <button
              type="button"
              onClick={() => setOpenBlock(openBlock === "first" ? null : "first")}
              className="ed-ios-c"
            >
              <div className="ed-ios-v">
                <b>What I&rsquo;d do first</b>
                <span>{firstStepText ? "Added" : "Optional"}</span>
              </div>
              {openBlock === "first" ? (
                <ChevronDown strokeWidth={2} className="ed-ios-chev" />
              ) : (
                <ChevronRight strokeWidth={2} className="ed-ios-chev" />
              )}
            </button>
            {openBlock === "first" && (
              <div className="ed-cl-body">
                <textarea
                  rows={2}
                  disabled={isLocked}
                  value={firstStepText}
                  onChange={(e) => patchCover({ firstStepNote: e.target.value })}
                  placeholder="Optional: one concrete idea for your first 30\u201360 days\u2026"
                  className="ed-ios-textarea text-[13.5px]"
                />
              </div>
            )}
          </div>

          {/* 4. Closing */}
          <div className="ed-cl-block">
            <button
              type="button"
              onClick={() => setOpenBlock(openBlock === "closing" ? null : "closing")}
              className="ed-ios-c"
            >
              <div className="ed-ios-v">
                <b>Closing</b>
                <span>Call to action + sign-off</span>
              </div>
              {openBlock === "closing" ? (
                <ChevronDown strokeWidth={2} className="ed-ios-chev" />
              ) : (
                <ChevronRight strokeWidth={2} className="ed-ios-chev" />
              )}
            </button>
            {openBlock === "closing" && (
              <div className="ed-cl-body space-y-2">
                <textarea
                  rows={2}
                  disabled={isLocked}
                  value={closingText}
                  onChange={(e) => patchCover({ closingParagraph: e.target.value })}
                  placeholder="Thank them for their time and invite a conversation\u2026"
                  className="ed-ios-textarea text-[13.5px]"
                />
                <div className="flex items-center gap-2 text-[12.5px]">
                  <span className="text-[var(--app-ink-3)]">Sign-off</span>
                  <input
                    type="text"
                    disabled={isLocked}
                    value={signOff}
                    onChange={(e) => patchCover({ signOff: e.target.value, closingGreeting: e.target.value })}
                    className="ed-ios-fld-in"
                  />
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Sage Proof-Line Bubble (07-cover-letter: Use it · Pick another · Skip) */}
        {activeProof && !sageSkipped && !isLocked && (
          <div className="ed-tg mt-3">
            <div className="ed-tg-bub">
              <div className="ed-tg-who">
                <Sparkles strokeWidth={1.7} className="h-3 w-3" />
                <span>Sage</span>
              </div>
              <div>
                Use your {activeProof.company} line: <i>&ldquo;{activeProof.text}&rdquo;</i>?
              </div>
              <div className="ed-tg-tm">from your resume, nothing new added</div>
            </div>
            <div className="ed-prop-acts">
              <button
                type="button"
                onClick={() => handleInsertProofLine(activeProof)}
                className="ed-prop-btn ed-prop-btn-pri"
              >
                Use it
              </button>
              <button
                type="button"
                onClick={() => setProofIdx((n) => n + 1)}
                className="ed-prop-btn"
              >
                Pick another
              </button>
              <button
                type="button"
                onClick={() => setSageSkipped(true)}
                className="ed-prop-btn"
              >
                Skip
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ============================================================================
// 2. REFERENCES PANEL (golden 08-references)
// ============================================================================
export function ReferencesPanel({
  doc,
  onSwitchDoc,
  onBackToDocs,
}: {
  doc: Doc;
  onSwitchDoc: (next: SheetTab) => void;
  onBackToDocs: () => void;
}) {
  const { updateDoc } = useStore();
  const c = doc.content;
  const vis = (doc.visibility || {}) as Record<string, boolean>;
  const refs = (c.references || []) as ManagedReference[];
  const [editingId, setEditingId] = useState<string | null>(null);

  const showOnRequest = vis.referencesOnRequest !== false;

  const patchRefs = (next: ManagedReference[]) => {
    updateDoc(doc.id, {
      content: { ...c, references: next },
    });
  };

  const addReference = () => {
    const created: ManagedReference = {
      id: uid(),
      name: "",
      title: "",
      company: "",
      email: "",
      phone: "",
      consentStatus: "not_asked",
      includeInApp: false,
    };
    patchRefs([...refs, created]);
    setEditingId(created.id);
  };

  const updateRef = (id: string, patch: Partial<ManagedReference>) => {
    patchRefs(
      refs.map((r) => {
        if (r.id !== id) return r;
        const merged = { ...r, ...patch };
        if (patch.consentStatus && patch.consentStatus !== "agreed") {
          merged.includeInApp = false;
        }
        if (patch.consentStatus === "agreed" && !merged.agreedDate) {
          merged.agreedDate = new Date().toLocaleDateString("en-US", { month: "short", day: "numeric" });
          merged.includeInApp = true;
        }
        return merged;
      })
    );
  };

  const removeRef = (ref: ManagedReference) => {
    const prev = [...refs];
    patchRefs(refs.filter((r) => r.id !== ref.id));
    if (editingId === ref.id) setEditingId(null);
    toast(`Removed ${ref.name || "reference"}`, {
      action: { label: "Undo", onClick: () => patchRefs(prev) },
    });
  };

  const consentBadge = (ref: ManagedReference) => {
    const st = normalizeConsent(ref);
    if (st === "agreed") {
      return {
        label: ref.agreedDate ? `Agreed \u00B7 ${ref.agreedDate}` : "Agreed",
        cls: "ed-pill ed-pill-ok",
      };
    }
    if (st === "asked") {
      return { label: "Asked \u00B7 waiting", cls: "ed-pill ed-pill-gold" };
    }
    return { label: "Not asked", cls: "ed-pill ed-pill-gray" };
  };

  return (
    <div className="ed-ios-view">
      <div className="ed-ios-nav">
        <button type="button" onClick={onBackToDocs} className="ed-ios-bk">
          <ChevronLeft strokeWidth={2.2} className="h-[17px] w-[17px]" />
          <span>Docs</span>
        </button>
        <span className="ed-ios-ct" />
        <button
          type="button"
          onClick={() => setEditingId(editingId ? null : refs[0]?.id ?? null)}
          className="ed-ios-rt"
        >
          {editingId ? "Done" : "Edit"}
        </button>
      </div>

      <div className="ed-ios-bd scrollbar-thin">
        <DocTabSegment activeDoc="references" onSwitchDoc={onSwitchDoc} />

        {/* Show on resume as "References available on request" */}
        <div className="ed-ios-g">
          <button
            type="button"
            role="switch"
            aria-checked={showOnRequest}
            onClick={() =>
              updateDoc(doc.id, {
                visibility: { ...vis, referencesOnRequest: !showOnRequest },
              })
            }
            className="ed-ios-c justify-between"
          >
            <div className="ed-ios-v">
              <b>Show on resume as</b>
              <span>&ldquo;References available on request&rdquo;</span>
            </div>
            <i className="ed-switch" data-on={showOnRequest ? "true" : "false"} aria-hidden="true" />
          </button>
        </div>

        {/* PEOPLE list with consent status pills */}
        <div className="ed-ios-gh">
          <span>PEOPLE</span>
          <span className="ed-ios-gh-r">ask before you share</span>
        </div>
        <div className="ed-ios-g">
          {refs.map((ref) => {
            const isEd = editingId === ref.id;
            const badge = consentBadge(ref);
            const st = normalizeConsent(ref);

            return (
              <div key={ref.id} className="ed-cl-block">
                <button
                  type="button"
                  onClick={() => setEditingId(isEd ? null : ref.id)}
                  className="ed-ios-c"
                >
                  <div className="ed-ios-v">
                    <b>{ref.name?.trim() || "New reference"}</b>
                    <span>{[ref.title, ref.company].filter(Boolean).join(", ") || "Title, Company"}</span>
                  </div>
                  <span className={badge.cls}>{badge.label}</span>
                </button>

                {isEd && (
                  <div className="ed-ref-edit">
                    <div className="ed-ios-fld px-0">
                      <span className="ed-ios-fld-lb">Name</span>
                      <input
                        type="text"
                        data-testid="ref-name-input"
                        value={ref.name || ""}
                        onChange={(e) => updateRef(ref.id, { name: e.target.value })}
                        placeholder="Jonas Berg"
                        className="ed-ios-fld-in"
                      />
                    </div>
                    <div className="ed-ios-fld px-0">
                      <span className="ed-ios-fld-lb">Title</span>
                      <input
                        type="text"
                        value={ref.title || ""}
                        onChange={(e) => updateRef(ref.id, { title: e.target.value })}
                        placeholder="Design Director"
                        className="ed-ios-fld-in"
                      />
                    </div>
                    <div className="ed-ios-fld px-0">
                      <span className="ed-ios-fld-lb">Company</span>
                      <input
                        type="text"
                        value={ref.company || ""}
                        onChange={(e) => updateRef(ref.id, { company: e.target.value })}
                        placeholder="Company name"
                        className="ed-ios-fld-in"
                      />
                    </div>
                    <div className="ed-ios-fld px-0">
                      <span className="ed-ios-fld-lb">Work email</span>
                      <input
                        type="email"
                        value={ref.email || ""}
                        onChange={(e) => updateRef(ref.id, { email: e.target.value })}
                        placeholder="name@company.com"
                        className="ed-ios-fld-in"
                      />
                    </div>
                    <div className="ed-ios-fld px-0">
                      <span className="ed-ios-fld-lb">Work phone</span>
                      <input
                        type="tel"
                        value={ref.phone || ""}
                        onChange={(e) => updateRef(ref.id, { phone: e.target.value })}
                        placeholder="+49 30 0000 000"
                        className="ed-ios-fld-in"
                      />
                    </div>

                    <div className="mt-2">
                      <div className="mb-1 text-[11px] font-medium uppercase tracking-wider text-[var(--app-ink-3)]">
                        Consent status
                      </div>
                      <div className="ed-ios-seg" role="radiogroup" aria-label="Consent status">
                        {(
                          [
                            { id: "agreed", label: "Agreed" },
                            { id: "asked", label: "Asked" },
                            { id: "not_asked", label: "Not asked" },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            role="radio"
                            aria-checked={st === opt.id}
                            data-active={st === opt.id ? "true" : "false"}
                            onClick={() => updateRef(ref.id, { consentStatus: opt.id })}
                            className="ed-ios-seg-btn text-[12px]"
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="mt-2.5 flex justify-end">
                      <button
                        type="button"
                        onClick={() => removeRef(ref)}
                        className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[12px] font-medium text-[var(--app-stop-ink)] hover:bg-[var(--app-stop-bg)]"
                      >
                        <Trash2 strokeWidth={1.7} className="h-3.5 w-3.5" /> Remove
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}

          <button
            type="button"
            data-testid="add-reference-btn"
            onClick={addReference}
            className="ed-ios-c ed-ios-add-row"
          >
            <span className="ed-ios-pc">
              <Plus strokeWidth={2.5} className="h-3 w-3" />
            </span>
            <span className="font-medium">Add a reference</span>
          </button>
        </div>

        {/* FOR THIS APPLICATION checklist — strictly enforces Agreed consent */}
        <div className="ed-ios-gh">
          FOR THIS APPLICATION
          {doc.tailoredCompany ? ` \u00B7 ${doc.tailoredCompany.toUpperCase()}` : ""}
        </div>
        <div className="ed-ios-g">
          {refs.length === 0 ? (
            <div className="ed-ios-empty-drop">Add references above once they agree to be contacted.</div>
          ) : (
            refs.map((ref) => {
              const agreed = normalizeConsent(ref) === "agreed";
              const checked = agreed && ref.includeInApp !== false;
              return (
                <button
                  key={`chk-${ref.id}`}
                  type="button"
                  disabled={!agreed}
                  onClick={() => {
                    if (!agreed) return;
                    updateRef(ref.id, { includeInApp: !checked });
                  }}
                  className={`ed-ios-c ${!agreed ? "ed-ios-off cursor-not-allowed" : ""}`}
                >
                  {checked ? (
                    <span className="ed-ios-rc-on">
                      <Check strokeWidth={2.8} className="h-3 w-3" />
                    </span>
                  ) : (
                    <span className="ed-ios-rc-off" />
                  )}
                  <span className="flex-1 text-left text-[13.5px]">
                    {ref.name?.trim() || "Reference"}
                    {!agreed && (
                      <span className="text-[var(--app-ink-3)]">
                        {" "}
                        {"\u00B7"} send after they agree
                      </span>
                    )}
                  </span>
                </button>
              );
            })
          )}
        </div>

        <p className="ed-ios-gf">
          Only people who agreed can be sent. Use work contacts, not personal numbers.
        </p>
      </div>
    </div>
  );
}