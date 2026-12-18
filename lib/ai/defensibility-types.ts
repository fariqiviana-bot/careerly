/**
 * Browser-safe shared types for Interview Defensibility Sheets & Fact-Guard provenance.
 * Zero server-only, Node.js, or Prisma imports allowed in this module.
 */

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

export interface AggregatedFactCheck {
  unverifiedMetricsQuarantined: string[];
  clichesCleaned: string[];
}
