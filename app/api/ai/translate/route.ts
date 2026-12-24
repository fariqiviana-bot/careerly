import { NextRequest, NextResponse } from "next/server";
import { requireSessionUser } from "@/lib/server/auth";
import { countWords, guardAiRequest, PROMPT_INJECTION_DEFENSE, readBoundedJson } from "@/lib/server/ai-guard";
import { z } from "zod";
import { callAiJson } from "@/lib/server/ai-client";

export const runtime = "nodejs";

const TranslateReqSchema = z.object({
  content: z.record(z.any()),
  targetLanguage: z.string().min(2).max(60),
});

interface TranslatedResumePayload {
  role?: string;
  summary?: string;
  skills?: string[];
  technicalSkills?: string[];
  experience?: Array<{ id: string; role: string; overview?: string; bullets: string[] }>;
  education?: Array<{ id: string; degree: string }>;
}

function countTranslatedWords(t: TranslatedResumePayload): number {
  const parts: string[] = [];
  if (t.role) parts.push(t.role);
  if (t.summary) parts.push(t.summary);
  if (Array.isArray(t.skills)) parts.push(...t.skills.map(String));
  if (Array.isArray(t.technicalSkills)) parts.push(...t.technicalSkills.map(String));
  if (Array.isArray(t.experience)) {
    for (const exp of t.experience) {
      if (exp?.role) parts.push(String(exp.role));
      if (exp?.overview) parts.push(String(exp.overview));
      if (Array.isArray(exp?.bullets)) parts.push(...exp.bullets.map(String));
    }
  }
  if (Array.isArray(t.education)) {
    for (const ed of t.education) {
      if (ed?.degree) parts.push(String(ed.degree));
    }
  }
  return countWords(parts.join(" "));
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireSessionUser();
    if (!auth.ok) return auth.response;
    const bodyRes = await readBoundedJson(req, 256 * 1024);
    if (!bodyRes.ok) return bodyRes.response;
    const raw = bodyRes.data;
    const parsed = TranslateReqSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid translate request", issues: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { content, targetLanguage } = parsed.data;
    const guard = await guardAiRequest({
      req,
      user: auth.user,
      feature: "translate",
      estimatedWords: 250,
      untrustedInputs: [targetLanguage, String(content?.summary || ""), String(content?.role || "")],
    });
    if (!guard.ok) return guard.response;

    let actualWords = 0;
    try {
      const ai = await callAiJson<TranslatedResumePayload>({
        role: "writing",
        temperature: 0.2,
        maxTokens: 2000,
        signal: req.signal,
        messages: [
          {
            role: "system",
            content: `Translate the resume content naturally and professionally into ${targetLanguage}. Preserve exact JSON structure and all IDs. Do NOT alter email addresses, URLs, phone numbers, company proper names, or numerical metrics. Return strict JSON with keys: role, summary, skills, technicalSkills, experience (array of {id, role, overview, bullets}), education (array of {id, degree}). ${PROMPT_INJECTION_DEFENSE}`,
          },
          {
            role: "user",
            content: JSON.stringify({
              role: content.role,
              summary: content.summary,
              skills: content.skills || [],
              technicalSkills: content.technicalSkills || [],
              experience: (content.experience || []).map((e: any) => ({
                id: e.id,
                role: e.role,
                overview: e.overview || "",
                bullets: Array.isArray(e.bullets) ? e.bullets : [],
              })),
              education: (content.education || []).map((ed: any) => ({
                id: ed.id,
                degree: ed.degree,
              })),
            }),
          },
        ],
      });

      if (req.signal.aborted || (!ai.ok && ai.aborted)) {
        actualWords = guard.reservedWords;
        await guard.reconcile(guard.reservedWords);
        return NextResponse.json(
          { error: "Request aborted", code: "REQUEST_ABORTED" },
          { status: 499, headers: { "Cache-Control": "no-store" } }
        );
      }

      if (ai.ok && ai.data) {
        const t = ai.data;
        actualWords = Math.max(1, countTranslatedWords(t));
        await guard.reconcile(actualWords);

        const merged = {
          ...content,
          role: t.role || content.role,
          summary: t.summary || content.summary,
          skills: Array.isArray(t.skills) && t.skills.length > 0 ? t.skills : content.skills,
          technicalSkills:
            Array.isArray(t.technicalSkills) && t.technicalSkills.length > 0
              ? t.technicalSkills
              : content.technicalSkills,
          experience: (content.experience || []).map((e: any) => {
            const match = (t.experience || []).find((te) => te.id === e.id);
            if (!match) return e;
            const bullets = Array.isArray(match.bullets) && match.bullets.length > 0 ? match.bullets : e.bullets;
            return {
              ...e,
              role: match.role || e.role,
              overview: match.overview ?? e.overview,
              bullets,
              description: Array.isArray(bullets)
                ? bullets.map((b: string) => `\u2022 ${b}`).join("\n")
                : e.description,
            };
          }),
          education: (content.education || []).map((ed: any) => {
            const match = (t.education || []).find((ted) => ted.id === ed.id);
            return match ? { ...ed, degree: match.degree || ed.degree } : ed;
          }),
        };

        return NextResponse.json(
          {
            translated: merged,
            mode: "ai",
            provider: ai.provider,
            model: ai.model,
          },
          { status: 200, headers: { "Cache-Control": "no-store" } }
        );
      }

      actualWords = 0;
      await guard.reconcile(0);
      return NextResponse.json(
        {
          translated: null,
          mode: "fallback-dictionary",
          note: "Add AI_API_KEY in .env for full neural translation of custom bullets.",
        },
        { status: 200, headers: { "Cache-Control": "no-store" } }
      );
    } finally {
      await guard.reconcile(actualWords).catch(() => {});
    }
  } catch (err: any) {
    console.error("[app/api/ai/translate/route.ts]", err);
    return NextResponse.json({ error: "Translation failed" }, { status: 500 });
  }
}
