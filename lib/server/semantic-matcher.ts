import { z } from "zod";
import { analyzeResume } from "@/lib/server/resume-analyzer";

export interface DirectSkillMatch {
  jdKeyword: string;
  matchedTerm: string;
  matchType: "exact" | "synonym";
}

export interface TransferableSkillItem {
  jdRequirement: string;
  sourceItemId: string;
  sourceEvidence: string;
  transferRationale: string;
  suggestedRewrite: string;
}

export interface SemanticCriticalGap {
  keyword: string;
  reason: string;
  category: "hard_skill" | "soft_skill" | "requirement";
}

export interface SemanticMatchResult {
  matchScore: number;
  directMatches: DirectSkillMatch[];
  transferableSkills: TransferableSkillItem[];
  criticalGaps: SemanticCriticalGap[];
}

export function collectValidSourceItemIds(content: Record<string, any>): Set<string> {
  const valid = new Set<string>(["summary", "skills", "role"]);
  const lists = [
    content.experience,
    content.education,
    content.projects,
    content.certifications,
    content.publications,
    content.volunteering,
  ];
  for (const list of lists) {
    if (!Array.isArray(list)) continue;
    for (const item of list) {
      if (item && typeof item === "object" && typeof item.id === "string" && item.id.trim()) {
        valid.add(item.id.trim());
      }
    }
  }
  return valid;
}

export function buildSemanticOutputSchema(validSourceIds: Set<string>) {
  const TransferableSchema = z.object({
    jdRequirement: z.string().min(1).max(160),
    sourceItemId: z
      .string()
      .min(1)
      .max(120)
      .refine((id) => validSourceIds.has(id), {
        message: "sourceItemId must reference an existing item in the user's resume",
      }),
    sourceEvidence: z.string().min(1).max(400),
    transferRationale: z.string().min(1).max(400),
    suggestedRewrite: z.string().min(1).max(500),
  });

  const DirectSchema = z.object({
    jdKeyword: z.string().min(1).max(120),
    matchedTerm: z.string().min(1).max(120),
    matchType: z.enum(["exact", "synonym"]).optional().default("exact"),
  });

  const GapSchema = z.object({
    keyword: z.string().min(1).max(120),
    reason: z.string().min(1).max(400),
    category: z.enum(["hard_skill", "soft_skill", "requirement"]).optional().default("hard_skill"),
  });

  return z.object({
    directMatches: z.array(DirectSchema).optional().default([]),
    transferableSkills: z.array(TransferableSchema).optional().default([]),
    criticalGaps: z.array(GapSchema).optional().default([]),
  });
}

// Curated adjacency map for deterministic transferable skill detection (grounded strictly in real resume evidence)
const TRANSFER_ADJACENCY: Record<string, { related: string[]; rationale: string }> = {
  "Kubernetes": {
    related: ["Docker", "AWS", "GCP", "Azure", "Linux", "Terraform"],
    rationale: "Containerization and cloud infrastructure work transfers directly to Kubernetes orchestration.",
  },
  "Next.js": {
    related: ["React", "TypeScript", "Node.js", "JavaScript"],
    rationale: "Production React and Node.js engineering transfers rapidly to Next.js full-stack apps.",
  },
  "PostgreSQL": {
    related: ["SQL", "MySQL", "Snowflake", "Prisma", "Data Analysis"],
    rationale: "Relational SQL modeling and query optimization transfer directly to PostgreSQL.",
  },
  "AWS": {
    related: ["GCP", "Azure", "Docker", "Terraform", "Linux"],
    rationale: "Cloud architecture and IaC experience on peer cloud platforms maps cleanly to AWS.",
  },
  "GCP": {
    related: ["AWS", "Azure", "Docker", "Terraform", "Kubernetes"],
    rationale: "Multi-cloud deployment experience transfers directly to Google Cloud Platform.",
  },
  "Terraform": {
    related: ["AWS", "GCP", "Azure", "Docker", "CI/CD", "Kubernetes"],
    rationale: "Automated cloud provisioning and CI/CD workflows transfer directly to Terraform IaC.",
  },
  "GraphQL": {
    related: ["REST API", "TypeScript", "Node.js"],
    rationale: "Schema-driven REST API design transfers cleanly to GraphQL API development.",
  },
  "PyTorch": {
    related: ["TensorFlow", "Python", "Machine Learning", "Deep Learning"],
    rationale: "Python deep learning and neural network modeling transfer directly to PyTorch.",
  },
  "Spark": {
    related: ["Python", "SQL", "Snowflake", "Kafka", "Data Analysis"],
    rationale: "Large-scale SQL/Python ETL pipeline engineering transfers well to Apache Spark.",
  },
  "Kafka": {
    related: ["Redis", "Node.js", "Go", "PostgreSQL", "AWS"],
    rationale: "Asynchronous distributed backend messaging transfers directly to event streaming with Kafka.",
  },
  "Power BI": {
    related: ["Tableau", "SQL", "Excel", "Data Visualization", "Data Analysis"],
    rationale: "Executive BI dashboarding and SQL analytics transfer directly to Power BI.",
  },
  "Tableau": {
    related: ["Power BI", "SQL", "Data Visualization", "Data Analysis"],
    rationale: "Interactive analytics and KPI dashboard creation transfer directly to Tableau.",
  },
  "Nextflow": {
    related: ["Python", "Docker", "RNA-seq", "Bioinformatics", "Linux"],
    rationale: "Reproducible containerized bioinformatics pipelines transfer directly to Nextflow.",
  },
};

export function buildDeterministicSemanticMatch(params: {
  content: Record<string, any>;
  jobTitle?: string;
  company?: string;
  jobDescription: string;
}): SemanticMatchResult {
  const analysis = analyzeResume({
    content: params.content,
    jobTitle: params.jobTitle,
    jobCompany: params.company,
    jobDescription: params.jobDescription,
  });

  const jm = analysis.jobMatch;
  const synonymMap = new Map<string, string>();
  for (const sm of jm?.synonymMatches || []) {
    synonymMap.set(sm.jdKeyword.toLowerCase(), sm.matchedResumeTerm);
  }

  const directMatches: DirectSkillMatch[] = [
    ...(jm?.matchedHard || []).map((k) => {
      const syn = synonymMap.get(k.toLowerCase());
      return {
        jdKeyword: k,
        matchedTerm: syn || k,
        matchType: (syn ? "synonym" : "exact") as "exact" | "synonym",
      };
    }),
    ...(jm?.matchedSoft || []).map((k) => {
      const syn = synonymMap.get(k.toLowerCase());
      return {
        jdKeyword: k,
        matchedTerm: syn || k,
        matchType: (syn ? "synonym" : "exact") as "exact" | "synonym",
      };
    }),
  ];

  // Collect searchable resume items anchored to real IDs
  const resumeEvidencePool: Array<{ sourceItemId: string; text: string }> = [];
  const expList: any[] = Array.isArray(params.content.experience) ? params.content.experience : [];
  for (const exp of expList) {
    if (!exp?.id) continue;
    const bullets = Array.isArray(exp.bullets) ? exp.bullets.join(" ") : String(exp.description || "");
    const text = [exp.role || exp.title, exp.company, exp.overview, bullets].filter(Boolean).join(" — ");
    if (text) resumeEvidencePool.push({ sourceItemId: String(exp.id), text });
  }
  if (typeof params.content.summary === "string" && params.content.summary.trim()) {
    resumeEvidencePool.push({ sourceItemId: "summary", text: params.content.summary.trim() });
  }
  const allSkills = [
    ...(Array.isArray(params.content.skills) ? params.content.skills : []),
    ...(Array.isArray(params.content.technicalSkills) ? params.content.technicalSkills : []),
  ];
  if (allSkills.length > 0) {
    resumeEvidencePool.push({ sourceItemId: "skills", text: allSkills.join(", ") });
  }

  const transferableSkills: TransferableSkillItem[] = [];
  const remainingMissingHard: string[] = [];

  for (const missingKw of jm?.missingHard || []) {
    const adj = TRANSFER_ADJACENCY[missingKw];
    let matchedTransfer: TransferableSkillItem | null = null;
    if (adj) {
      for (const rel of adj.related) {
        const hitItem = resumeEvidencePool.find((ev) =>
          new RegExp(`(?:^|[^A-Za-z0-9])${rel.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?:$|[^A-Za-z0-9])`, "i").test(ev.text)
        );
        if (hitItem) {
          matchedTransfer = {
            jdRequirement: missingKw,
            sourceItemId: hitItem.sourceItemId,
            sourceEvidence: hitItem.text.slice(0, 220),
            transferRationale: adj.rationale,
            suggestedRewrite: `Highlight transferable ${rel} experience relevant to ${missingKw} workflows (without claiming unverified ${missingKw} production ownership; quantify with [X%] / [N]).`,
          };
          break;
        }
      }
    }
    if (matchedTransfer && transferableSkills.length < 5) {
      transferableSkills.push(matchedTransfer);
    } else {
      remainingMissingHard.push(missingKw);
    }
  }

  const criticalGaps: SemanticCriticalGap[] = [
    ...remainingMissingHard.slice(0, 8).map((kw) => ({
      keyword: kw,
      reason: `Required in the ${params.company || "target"} job description with no verified evidence in your resume. Do not fabricate; address via upskilling or cover letter if applicable.`,
      category: "hard_skill" as const,
    })),
    ...(jm?.missingSoft || []).slice(0, 4).map((kw) => ({
      keyword: kw,
      reason: `Highlighted in the job description; surface a genuine example from your background where applicable.`,
      category: "soft_skill" as const,
    })),
  ];

  const baseScore = jm?.matchScore ?? 50;
  const transferBonus = Math.min(12, transferableSkills.length * 4);
  const matchScore = Math.min(98, baseScore + transferBonus);

  return {
    matchScore,
    directMatches,
    transferableSkills,
    criticalGaps,
  };
}