import type {
  DirectSkillMatch,
  SemanticCriticalGap,
  TransferableSkillItem,
} from "@/lib/server/semantic-matcher";

export interface DefensibilityProposalInput {
  id: string;
  sourceItemId: string;
  target: "role" | "summary" | "skills" | "bullet";
  label: string;
  reason?: string;
  before: string;
  after: string;
  addedSkills?: string[];
}

export interface DefendChangeItem {
  proposalId: string;
  target: DefensibilityProposalInput["target"];
  label: string;
  before: string;
  after: string;
  placeholdersToFill: string[];
  talkingPoint: string;
}

export interface TransferableBridgeItem {
  jdRequirement: string;
  sourceEvidence: string;
  suggestedAnswer: string;
}

export interface GapHonestyScriptItem {
  keyword: string;
  reason: string;
  honestPivotScript: string;
}

export interface InterviewDefensibilitySheet {
  jobTitle: string;
  company: string;
  summary: {
    totalChanges: number;
    metricsToVerifyCount: number;
    transferableCount: number;
    gapCount: number;
    readinessNote: string;
  };
  defendChanges: DefendChangeItem[];
  transferableBridges: TransferableBridgeItem[];
  gapHonestyScripts: GapHonestyScriptItem[];
}

const PLACEHOLDER_RE = /\[(?:X%|N|Nx|\$X|\$Xk|N\+|N users\/clients)\]/g;

export function extractPlaceholdersToFill(text: string): string[] {
  const matches = String(text || "").match(PLACEHOLDER_RE);
  if (!matches) return [];
  return Array.from(new Set(matches));
}

export function buildInterviewDefensibilitySheet(params: {
  proposals: DefensibilityProposalInput[];
  directMatches?: DirectSkillMatch[];
  transferableSkills?: TransferableSkillItem[];
  criticalGaps?: SemanticCriticalGap[];
  jobTitle?: string;
  company?: string;
}): InterviewDefensibilitySheet {
  const proposals = Array.isArray(params.proposals) ? params.proposals : [];
  const transferableSkills = Array.isArray(params.transferableSkills) ? params.transferableSkills : [];
  const criticalGaps = Array.isArray(params.criticalGaps) ? params.criticalGaps : [];
  const jobTitle = (params.jobTitle || "").trim() || "this role";
  const company = (params.company || "").trim() || "the team";

  let metricsToVerifyCount = 0;

  const defendChanges: DefendChangeItem[] = proposals.map((prop) => {
    const placeholdersToFill = extractPlaceholdersToFill(prop.after);
    if (placeholdersToFill.length > 0) {
      metricsToVerifyCount += placeholdersToFill.length;
    }

    let talkingPoint = "";
    if (prop.target === "role") {
      talkingPoint = `Explain that your headline aligns with ${jobTitle} responsibilities while your underlying experience remains anchored to "${prop.before}".`;
    } else if (prop.target === "skills") {
      const added = Array.isArray(prop.addedSkills) && prop.addedSkills.length > 0
        ? prop.addedSkills.join(", ")
        : "normalized ATS terms";
      talkingPoint = `Be ready to cite concrete projects where you used ${added} (listed under your existing synonyms in "${prop.before}").`;
    } else if (placeholdersToFill.length > 0) {
      talkingPoint = `Replace ${placeholdersToFill.join(", ")} with your exact verified figure before sending, and prepare a 30-second STAR example starting from: "${prop.before.slice(0, 140)}".`;
    } else {
      talkingPoint = `Walk through the original work ("${prop.before.slice(0, 140)}") and explain how you drove the outcome highlighted in this revision.`;
    }

    return {
      proposalId: prop.id,
      target: prop.target,
      label: prop.label,
      before: prop.before,
      after: prop.after,
      placeholdersToFill,
      talkingPoint,
    };
  });

  const transferableBridges: TransferableBridgeItem[] = transferableSkills.slice(0, 6).map((item) => ({
    jdRequirement: item.jdRequirement,
    sourceEvidence: item.sourceEvidence,
    suggestedAnswer: `While my resume highlights ${item.sourceEvidence}, the core workflow maps directly to ${item.jdRequirement} because ${item.transferRationale.replace(/\.+$/, "")}.`,
  }));

  const gapHonestyScripts: GapHonestyScriptItem[] = criticalGaps.slice(0, 5).map((gap) => ({
    keyword: gap.keyword,
    reason: gap.reason,
    honestPivotScript: `I have not used ${gap.keyword} in production yet, so I did not claim it on my resume. Given my existing stack for ${jobTitle}, I can ramp up on ${gap.keyword} quickly with ${company}'s codebase.`,
  }));

  const readinessNote =
    metricsToVerifyCount > 0
      ? `Fill in ${metricsToVerifyCount} bracketed metric placeholder(s) with real numbers before submitting, and review ${gapHonestyScripts.length} gap pivot script(s) prior to your screening call.`
      : `All ${defendChanges.length} tailored change(s) are free of unverified placeholders. Review ${transferableBridges.length} transferable bridge(s) and ${gapHonestyScripts.length} gap script(s) before your screening call.`;

  return {
    jobTitle,
    company,
    summary: {
      totalChanges: defendChanges.length,
      metricsToVerifyCount,
      transferableCount: transferableBridges.length,
      gapCount: gapHonestyScripts.length,
      readinessNote,
    },
    defendChanges,
    transferableBridges,
    gapHonestyScripts,
  };
}
