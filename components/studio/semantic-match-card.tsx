"use client";

import React, { useState } from "react";
import { toast } from "sonner";
import type { Content } from "@/lib/store";
import {
  apiSemanticMatch,
  type DirectSkillMatch,
  type SemanticCriticalGap,
  type TransferableSkillItem,
} from "@/lib/api/ai-client";
import {
  useEntitlements,
  PaywallError,
  type PaywallErrorInfo,
} from "@/lib/api/entitlements-client";
import { FarnaviPaywallModal } from "@/components/ds/primitives";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Sparkles,
  Loader2,
  CheckCircle2,
  ArrowRightLeft,
  AlertTriangle,
  Wand2,
  Check,
} from "lucide-react";

interface SemanticResultState {
  matchScore: number;
  directMatches: DirectSkillMatch[];
  transferableSkills: TransferableSkillItem[];
  criticalGaps: SemanticCriticalGap[];
  mode: string;
}

export function SemanticMatchCard({
  authenticated,
  content,
  jobTitle,
  company,
  jobDescription,
  onApplyTransferable,
}: {
  authenticated: boolean;
  content: Content;
  jobTitle?: string;
  company?: string;
  jobDescription: string;
  onApplyTransferable: (item: TransferableSkillItem) => void;
}) {
  const { entitlements, refresh: refreshEntitlements } = useEntitlements(authenticated);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<SemanticResultState | null>(null);
  const [appliedKeys, setAppliedKeys] = useState<Record<string, boolean>>({});
  const [paywallInfo, setPaywallInfo] = useState<PaywallErrorInfo | null>(null);
  const [paywallOpen, setPaywallOpen] = useState(false);

  const isPro = entitlements?.tier === "pro";
  const remainingFreeScans = entitlements?.freeCredits?.semanticAudits?.remaining;

  const runScan = async () => {
    if (!jobDescription || jobDescription.trim().length < 20) {
      toast.info("Paste or clip a job description (20+ chars) before running a Semantic JD Scan.");
      return;
    }
    setBusy(true);
    setAppliedKeys({});
    try {
      const res = await apiSemanticMatch({
        content,
        jobTitle,
        company,
        jobDescription,
      });
      setResult({
        matchScore: res.matchScore,
        directMatches: res.directMatches || [],
        transferableSkills: res.transferableSkills || [],
        criticalGaps: res.criticalGaps || [],
        mode: res.mode,
      });
      refreshEntitlements();
      toast.success(`Semantic JD scan complete (${res.matchScore}% match)`);
    } catch (err: any) {
      if (err instanceof PaywallError) {
        setPaywallInfo(err.info);
        setPaywallOpen(true);
      } else {
        toast.error(err?.message || "Semantic JD scan failed");
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-[14px] border border-[#EFEFEE] bg-[#FAFBFA] p-3.5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold text-foreground">
            <Sparkles className="h-3.5 w-3.5 text-primary" />
            <span>Deep Semantic JD Match</span>
            {!isPro && typeof remainingFreeScans === "number" && (
              <Badge variant="secondary" className="rounded-full text-[10px]">
                {remainingFreeScans} free scan{remainingFreeScans === 1 ? "" : "s"} left
              </Badge>
            )}
          </div>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            Separates direct matches, grounded transferable skills (with source IDs), and true gaps.
          </p>
        </div>

        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={busy}
          onClick={runScan}
          className="h-8 rounded-full text-xs"
        >
          {busy ? (
            <>
              <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> Scanning...
            </>
          ) : (
            <>
              <Sparkles className="mr-1.5 h-3.5 w-3.5" /> Run Semantic Scan
            </>
          )}
        </Button>
      </div>

      {result && (
        <div className="space-y-3 pt-1 border-t border-border">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-muted-foreground">Semantic Alignment Score</span>
            <span className="rounded-full bg-[#EDF4EF] px-2.5 py-0.5 font-semibold text-[#22704C]">
              {result.matchScore}%
            </span>
          </div>

          {/* 1. Direct Matches */}
          {result.directMatches.length > 0 && (
            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#22704C]">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Direct Matches ({result.directMatches.length})
              </div>
              <div className="flex flex-wrap gap-1.5">
                {result.directMatches.map((m, i) => (
                  <Badge
                    key={`${m.jdKeyword}-${i}`}
                    variant="secondary"
                    className="rounded-full rounded-[6px] bg-[#EDF4EF] text-[10.5px] font-medium text-[#17432F]"
                  >
                    {m.jdKeyword}
                    {m.matchType === "synonym" && m.matchedTerm !== m.jdKeyword
                      ? ` ≈ ${m.matchedTerm}`
                      : ""}
                  </Badge>
                ))}
              </div>
            </div>
          )}

          {/* 2. Transferable Skills (with sourceItemId + Before/After rewrite) */}
          {result.transferableSkills.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-primary">
                <ArrowRightLeft className="h-3.5 w-3.5" />
                Transferable Skills ({result.transferableSkills.length})
              </div>
              <div className="space-y-2">
                {result.transferableSkills.map((t, idx) => {
                  const key = `${t.sourceItemId}-${idx}`;
                  const applied = Boolean(appliedKeys[key]);
                  return (
                    <div
                      key={key}
                      className="rounded-xl border border-sage-line bg-sage-mist/25 p-3 text-xs space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <span className="font-semibold text-foreground">{t.jdRequirement}</span>
                          <Badge variant="outline" className="rounded-full text-[9.5px]">
                            source: {t.sourceItemId}
                          </Badge>
                        </div>
                        <Button
                          type="button"
                          size="sm"
                          disabled={applied}
                          className="h-6 rounded-full px-2.5 text-[10px]"
                          onClick={() => {
                            onApplyTransferable(t);
                            setAppliedKeys((prev) => ({ ...prev, [key]: true }));
                          }}
                        >
                          {applied ? (
                            <>
                              <Check className="mr-1 h-3 w-3" /> Applied
                            </>
                          ) : (
                            <>
                              <Wand2 className="mr-1 h-3 w-3" /> Apply Rewrite
                            </>
                          )}
                        </Button>
                      </div>

                      <div className="grid gap-1.5 text-[11px]">
                        <div className="rounded-lg bg-muted/60 px-2.5 py-1.5 text-muted-foreground">
                          <span className="font-semibold text-foreground/70">From your resume: </span>
                          {t.sourceEvidence}
                        </div>
                        <div className="rounded-lg border border-[#C3D8CA] bg-card px-2.5 py-1.5 text-foreground">
                          <span className="font-semibold text-[#22704C]">Suggested rewrite: </span>
                          {t.suggestedRewrite}
                        </div>
                      </div>
                      <p className="text-[10.5px] text-muted-foreground">{t.transferRationale}</p>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* 3. True Gaps (honest — never fabricated; neutral grey chips with thin ring) */}
          {result.criticalGaps.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#878C89]">
                <AlertTriangle strokeWidth={1.5} className="h-3.5 w-3.5 text-[#878C89]" />
                <span>True gaps · never added for you ({result.criticalGaps.length})</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {result.criticalGaps.map((g, idx) => (
                  <span
                    key={`${g.keyword}-${idx}`}
                    title={g.reason}
                    className="inline-flex items-center rounded-[6px] bg-[#F4F5F3] px-2.5 py-1 text-[11px] font-medium text-[#4A4F4C] ring-1 ring-[#E7E7E6]"
                  >
                    {g.keyword}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      <FarnaviPaywallModal
        open={paywallOpen}
        onOpenChange={setPaywallOpen}
        paywall={paywallInfo}
      />
    </div>
  );
}