import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireSessionUser } from "@/lib/server/auth";
import { countWords, guardAiRequest, PROMPT_INJECTION_DEFENSE, readBoundedJson, sanitizeChatHistoryForPrompt } from "@/lib/server/ai-guard";
import { ANTI_HALLUCINATION_RULE, BANNED_AI_CLICHES_RULE, callAiJsonStream, getAiStatus } from "@/lib/server/ai-client";
import { mergeFactCheckResults, verifyAndSanitizeAiText, type FactCheckResult } from "@/lib/server/ai-fact-guard";
import { analyzeResume } from "@/lib/server/resume-analyzer";
import { createSseResponse, splitTextChunks } from "@/lib/server/sse";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ChatReqSchema = z.object({
  message: z.string().min(1).max(4000),
  history: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().max(2000),
      })
    )
    .max(20)
    .optional()
    .default([]),
  content: z.record(z.any()),
  seriesId: z.string().max(40).optional().default("11"),
});

export interface AiChatPatch {
  id: string;
  label: string;
  target: "summary" | "role" | "add-skills" | "replace-bullet";
  expId?: string;
  bulletIndex?: number;
  value: string | string[];
}

function buildLocalCopilotReply(message: string, content: Record<string, any>, seriesId: string): {
  reply: string;
  patches: AiChatPatch[];
} {
  const lower = message.toLowerCase();
  const report = analyzeResume({ content, seriesId });
  const patches: AiChatPatch[] = [];

  if (/summary|bio|intro|about/.test(lower)) {
    const role = String(content.role || "Professional");
    const skills = Array.isArray(content.skills) ? content.skills.slice(0, 4).join(", ") : "cross-functional delivery";
    const suggested = `${role} focused on ${skills}, streamlining workflows by [X%], collaborating across teams, and shipping reliable work against core business goals.`;
    patches.push({
      id: `patch-sum-${Date.now()}`,
      label: "Update Professional Summary",
      target: "summary",
      value: suggested,
    });
    return {
      reply: `I drafted a tighter, ATS-ready Professional Summary tailored to "${role}". Notice the [X%] placeholder so you can enter your real metric before exporting.`,
      patches,
    };
  }

  if (/bullet|weak|rewrite|experience|impact|metric/.test(lower)) {
    const fixCheck = report.checks.find((ch) => ch.quickFix?.kind === "replace-bullet");
    if (fixCheck?.quickFix) {
      patches.push({
        id: `patch-bl-${Date.now()}`,
        label: fixCheck.quickFix.buttonLabel,
        target: "replace-bullet",
        expId: fixCheck.quickFix.expId,
        bulletIndex: fixCheck.quickFix.bulletIndex,
        value: fixCheck.quickFix.replacement,
      });
      return {
        reply: `I found an easy win in your experience bullets (${fixCheck.title}): "${fixCheck.quickFix.original}". Click Apply below to upgrade it immediately.`,
        patches,
      };
    }

    const firstExp = Array.isArray(content.experience) ? content.experience[0] : null;
    const firstBullet = Array.isArray(firstExp?.bullets) ? firstExp.bullets[0] : "";
    if (firstExp && firstBullet) {
      const upgraded = `${firstBullet.replace(/\.?\s*$/, "")}, driving a [X%] improvement across [N] key deliverables.`;
      patches.push({
        id: `patch-bl-xyz-${Date.now()}`,
        label: `Strengthen top bullet (${firstExp.role || "Role"})`,
        target: "replace-bullet",
        expId: firstExp.id,
        bulletIndex: 0,
        value: upgraded,
      });
      return {
        reply: `Your bullets already use strong action verbs! To push your Quantified Impact score higher, add a measurable outcome using the XYZ formula (fill in [X%] and [N] with your real numbers).`,
        patches,
      };
    }
  }

  if (/skill|keyword/.test(lower)) {
    const role = String(content.role || "").toLowerCase();
    const suggested = /design|ux|ui/.test(role)
      ? ["Design Systems", "Usability Testing", "Prototyping", "A/B Testing"]
      : /bio|genom|lab/.test(role)
      ? ["Python", "R", "NGS Analysis", "Biostatistics"]
      : ["Strategic Planning", "Data Analysis", "Cross-Functional Leadership", "Process Optimization"];
    const cur = new Set((content.skills || []).map((s: string) => s.toLowerCase()));
    const fresh = suggested.filter((s) => !cur.has(s.toLowerCase()));
    if (fresh.length > 0) {
      patches.push({
        id: `patch-sk-${Date.now()}`,
        label: `Add ${fresh.length} Role Skills`,
        target: "add-skills",
        value: fresh,
      });
    }
    return {
      reply:
        fresh.length > 0
          ? `Based on your target role ("${content.role || "General"}"), adding ${fresh.join(", ")} will boost ATS keyword coverage.`
          : `Your Skills section already covers the core keywords for "${content.role}". Try pasting a specific job description in the Job Matcher tab for role-specific gaps.`,
      patches,
    };
  }

  const topIssues = report.checks
    .filter((ch) => ch.severity === "error" || ch.severity === "warning")
    .slice(0, 3);

  const summaryMsg =
    topIssues.length > 0
      ? `Your current Resume Health score is ${report.overallScore}/100 (${report.grade}). Top ${topIssues.length} priorities to boost interviews:\n` +
        topIssues.map((it, i) => `${i + 1}. ${it.title}: ${it.message}`).join("\n")
      : `Your resume is scoring ${report.overallScore}/100 (${report.grade})! Ask me to rewrite a summary, sharpen a bullet with the XYZ formula, or tailor for a specific job description.`;

  return { reply: summaryMsg, patches };
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireSessionUser();
    if (!auth.ok) return auth.response;
    const bodyRes = await readBoundedJson(req, 192 * 1024);
    if (!bodyRes.ok) return bodyRes.response;
    const raw = bodyRes.data;
    const parsed = ChatReqSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid chat request", issues: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { message, history, content, seriesId } = parsed.data;
    const guard = await guardAiRequest({
      req,
      user: auth.user,
      feature: "aiWriting",
      estimatedWords: 120,
      untrustedInputs: [
        message,
        ...history.map((h) => h.content),
        String(content?.name || ""),
        String(content?.role || ""),
        String(content?.summary || ""),
      ],
    });
    if (!guard.ok) return guard.response;

    const aiStatus = getAiStatus();

    return createSseResponse(req.signal, async (writer) => {
      let actualWords = 0;
      let streamedChars = "";
      let usedFallback = false;

      try {
        writer.send("status", { stage: "analyzing", message: "Reviewing your resume context..." });

        if (aiStatus.configured) {
          writer.send("status", { stage: "generating", message: "Drafting tailored copilot guidance..." });
          const ai = await callAiJsonStream<{ reply: string; patches?: AiChatPatch[] }>({
            role: "writing",
            temperature: 0.45,
            maxTokens: 1200,
            signal: req.signal,
            onToken: (chunk) => {
              streamedChars += chunk;
              writer.sendDelta({ text: chunk });
            },
            messages: [
              {
                role: "system",
                content: `You are Farnavi AI Copilot, an expert career coach embedded inside a resume editor. Be concise, specific, and practical. ${ANTI_HALLUCINATION_RULE} ${BANNED_AI_CLICHES_RULE} ${PROMPT_INJECTION_DEFENSE} When the user asks to edit, improve, or rewrite part of their resume, include actionable patches in JSON. Return strict JSON: { "reply": string, "patches": [{ "id": string, "label": string, "target": "summary"|"role"|"add-skills"|"replace-bullet", "expId"?: string, "bulletIndex"?: number, "value": string | string[] }] }.`,
              },
              {
                role: "user",
                content: `CURRENT RESUME SNAPSHOT:\n${JSON.stringify({
                  name: content.name,
                  role: content.role,
                  summary: content.summary,
                  skills: content.skills,
                  experience: (content.experience || []).slice(0, 4).map((e: any) => ({
                    id: e.id,
                    role: e.role,
                    company: e.company,
                    bullets: Array.isArray(e.bullets) ? e.bullets : [],
                  })),
                })}`,
              },
              ...(history.length > 0
                ? [{ role: "user" as const, content: sanitizeChatHistoryForPrompt(history, 6, 1200) }]
                : []),
              { role: "user", content: message },
            ],
          });

          if (writer.aborted || (!ai.ok && ai.aborted)) {
            actualWords = Math.max(guard.reservedWords, countWords(streamedChars));
            return;
          }

          if (ai.ok && ai.data?.reply) {
            const resumeSourceContext = JSON.stringify(content);
            const checks: FactCheckResult[] = [];
            const replyCheck = verifyAndSanitizeAiText(ai.data.reply, resumeSourceContext);
            checks.push(replyCheck);
            const rawPatches = Array.isArray(ai.data.patches) ? ai.data.patches : [];
            const sanitizedPatches = rawPatches.map((patch) => {
              if ((patch.target === "summary" || patch.target === "replace-bullet") && typeof patch.value === "string") {
                const checked = verifyAndSanitizeAiText(patch.value, resumeSourceContext);
                checks.push(checked);
                return { ...patch, value: checked.text };
              }
              return patch;
            });
            const factCheck = mergeFactCheckResults(checks);
            actualWords = Math.max(1, countWords(replyCheck.text));
            writer.send("result", {
              reply: replyCheck.text,
              patches: sanitizedPatches,
              mode: "ai",
              provider: ai.provider,
              model: ai.model,
              factCheck,
            });
            writer.send("done", { ok: true, wordsUsed: actualWords });
            return;
          }
        }

        if (writer.aborted) return;
        usedFallback = true;
        actualWords = 0;
        writer.send("status", { stage: "generating", message: "Composing structured recommendations..." });
        const local = buildLocalCopilotReply(message, content, seriesId);
        const resumeSourceContext = JSON.stringify(content);
        const localChecks: FactCheckResult[] = [];
        const localReplyCheck = verifyAndSanitizeAiText(local.reply, resumeSourceContext);
        localChecks.push(localReplyCheck);
        const sanitizedLocalPatches = local.patches.map((patch) => {
          if ((patch.target === "summary" || patch.target === "replace-bullet") && typeof patch.value === "string") {
            const checked = verifyAndSanitizeAiText(patch.value, resumeSourceContext);
            localChecks.push(checked);
            return { ...patch, value: checked.text };
          }
          return patch;
        });
        const factCheck = mergeFactCheckResults(localChecks);
        for (const chunk of splitTextChunks(localReplyCheck.text, 44)) {
          if (writer.aborted) break;
          streamedChars += chunk;
          writer.sendDelta({ text: chunk });
        }

        if (writer.aborted) {
          actualWords = 0;
          return;
        }

        actualWords = 0;
        writer.send("result", {
          reply: localReplyCheck.text,
          patches: sanitizedLocalPatches,
          mode: "smart-local",
          provider: "local",
          model: "copilot-deterministic",
          factCheck,
        });
        writer.send("done", { ok: true, wordsUsed: 0 });
      } finally {
        const finalWords = usedFallback ? 0 : (actualWords > 0 ? actualWords : countWords(streamedChars));
        await guard.reconcile(finalWords).catch(() => {});
      }
    });
  } catch (err: any) {
    console.error("[app/api/ai/chat/route.ts]", err);
    return NextResponse.json({ error: "AI Copilot failed" }, { status: 500 });
  }
}