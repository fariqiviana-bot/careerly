import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireSessionUser } from "@/lib/server/auth";
import { countWords, guardAiRequest, PROMPT_INJECTION_DEFENSE, readBoundedJson } from "@/lib/server/ai-guard";
import { ANTI_HALLUCINATION_RULE, BANNED_AI_CLICHES_RULE, callAiJsonStream, getAiStatus } from "@/lib/server/ai-client";
import { mergeFactCheckResults, verifyAndSanitizeAiText, type FactCheckResult } from "@/lib/server/ai-fact-guard";
import { createSseResponse, splitTextChunks } from "@/lib/server/sse";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CoverLetterReqSchema = z.object({
  content: z.record(z.any()),
  jobTitle: z.string().max(180).optional().default(""),
  company: z.string().max(180).optional().default(""),
  jobDescription: z.string().max(30_000).optional().default(""),
  tone: z.enum(["confident", "warm", "executive"]).optional().default("confident"),
});

export async function POST(req: NextRequest) {
  try {
    const auth = await requireSessionUser();
    if (!auth.ok) return auth.response;
    const bodyRes = await readBoundedJson(req, 256 * 1024);
    if (!bodyRes.ok) return bodyRes.response;
    const raw = bodyRes.data;
    const parsed = CoverLetterReqSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid cover letter request", issues: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { content, jobTitle, company, jobDescription, tone } = parsed.data;
    const guard = await guardAiRequest({
      req,
      user: auth.user,
      feature: "aiWriting",
      estimatedWords: 250,
      untrustedInputs: [jobTitle, company, jobDescription, String(content?.summary || "")],
    });
    if (!guard.ok) return guard.response;

    const fullName = String(content.name || content.fullName || "Candidate").trim();
    const role = jobTitle.trim() || String(content.role || "the open position").trim();
    const comp = company.trim() || "your team";
    const exp: any[] = Array.isArray(content.experience) ? content.experience : [];
    const skills: string[] = Array.isArray(content.skills) ? content.skills.slice(0, 6) : [];
    const today = new Date().toLocaleDateString("en-US", {
      month: "long",
      day: "numeric",
      year: "numeric",
    });

    // Strictly ground against candidate resume fields only (never jobDescription)
    const resumeSourceContext = JSON.stringify({
      role: content.role,
      summary: content.summary,
      experience: content.experience,
      skills: content.skills,
    });

    const aiStatus = getAiStatus();

    return createSseResponse(req.signal, async (writer) => {
      let actualWords = 0;
      let streamedChars = "";
      let usedFallback = false;

      try {
        writer.send("status", { stage: "analyzing", message: `Mapping your experience to ${role}...` });

        if (aiStatus.configured) {
          writer.send("status", { stage: "writing", message: "Drafting cover letter paragraphs..." });
          const ai = await callAiJsonStream<{
            greeting: string;
            openingParagraph: string;
            bodyParagraph: string;
            bulletHighlights: string[];
            closingParagraph: string;
            signOff: string;
          }>({
            role: "writing",
            temperature: 0.5,
            maxTokens: 1100,
            signal: req.signal,
            onToken: (chunk) => {
              streamedChars += chunk;
              writer.sendDelta({ text: chunk });
            },
            messages: [
              {
                role: "system",
                content: `Write a crisp, human, high-converting cover letter in a "${tone}" tone tailored to the job posting and candidate's actual experience. ${ANTI_HALLUCINATION_RULE} ${BANNED_AI_CLICHES_RULE} ${PROMPT_INJECTION_DEFENSE} Return strict JSON with exactly these 6 keys: { "greeting": string, "openingParagraph": string, "bodyParagraph": string, "bulletHighlights": string[], "closingParagraph": string, "signOff": string }.`,
              },
              {
                role: "user",
                content: JSON.stringify({
                  candidateName: fullName,
                  targetRole: role,
                  targetCompany: comp,
                  jobDescription: jobDescription.slice(0, 4000),
                  summary: content.summary,
                  experience: exp.slice(0, 3),
                  skills,
                }),
              },
            ],
          });

          if (writer.aborted || (!ai.ok && ai.aborted)) {
            actualWords = Math.max(guard.reservedWords, countWords(streamedChars));
            return;
          }

          if (ai.ok && ai.data?.openingParagraph) {
            const checkResults: FactCheckResult[] = [];
            const openingCheck = verifyAndSanitizeAiText(ai.data.openingParagraph, resumeSourceContext);
            const bodyCheck = verifyAndSanitizeAiText(ai.data.bodyParagraph || "", resumeSourceContext);
            const rawBullets = Array.isArray(ai.data.bulletHighlights) ? ai.data.bulletHighlights.slice(0, 3) : [];
            const bulletChecks = rawBullets.map((b) => verifyAndSanitizeAiText(String(b), resumeSourceContext));
            const closingCheck = verifyAndSanitizeAiText(ai.data.closingParagraph || "", resumeSourceContext);
            checkResults.push(openingCheck, bodyCheck, ...bulletChecks, closingCheck);
            const factCheck = mergeFactCheckResults(checkResults);

            const coverLetter = {
              date: today,
              recipientName: "Hiring Manager",
              recipientTitle: "Hiring Team",
              companyName: company.trim() || "Company Name",
              companyAddress: "",
              reSubject: `Application for ${role}`,
              greeting: ai.data.greeting || "Dear Hiring Manager,",
              openingParagraph: openingCheck.text,
              bodyParagraph: bodyCheck.text,
              highlightsIntro: "Key highlights I would bring to this role include:",
              bulletHighlights: bulletChecks.map((c) => c.text),
              closingParagraph: closingCheck.text,
              signOff: ai.data.signOff || "Sincerely,",
              signatureText: fullName,
            };
            actualWords = Math.max(
              1,
              countWords([
                coverLetter.greeting,
                coverLetter.openingParagraph,
                coverLetter.bodyParagraph,
                ...coverLetter.bulletHighlights,
                coverLetter.closingParagraph,
                coverLetter.signOff,
              ].join(" "))
            );
            writer.send("result", {
              coverLetter,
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
        writer.send("status", { stage: "writing", message: "Composing cover letter from verified resume highlights..." });

        const topBullets: string[] = [];
        for (const e of exp.slice(0, 2)) {
          const bl: string[] = Array.isArray(e.bullets) ? e.bullets : [];
          if (bl[0]) topBullets.push(bl[0]);
          if (bl[1] && topBullets.length < 3) topBullets.push(bl[1]);
        }
        const latestRole = exp[0]?.role ? `${exp[0].role}${exp[0].company ? ` at ${exp[0].company}` : ""}` : role;
        const skillPhrase = skills.length > 0 ? skills.slice(0, 4).join(", ") : "strategic execution and collaboration";

        const rawOpening = `I am excited to apply for the ${role} position at ${comp}. Having built hands-on experience as ${latestRole}, I bring a practical combination of ${skillPhrase} focused on delivering measurable outcomes.`;
        const rawBody = `Throughout my career, I have prioritized aligning daily execution with broader product and business goals. I work closely with cross-functional teams where clear communication, ownership, and continuous improvement directly elevate results.`;
        const rawBullets =
          topBullets.length > 0
            ? topBullets.slice(0, 3)
            : [
                `Delivered high-priority ${role} initiatives with measurable gains in quality and speed ([X%] improvement).`,
                `Partnered across [N] teams using ${skillPhrase} to solve complex operational challenges.`,
              ];
        const rawClosing = `I would welcome the opportunity to discuss how my background aligns with ${comp}'s roadmap for the ${role} role. Thank you for your time and consideration.`;

        const openingCheck = verifyAndSanitizeAiText(rawOpening, resumeSourceContext);
        const bodyCheck = verifyAndSanitizeAiText(rawBody, resumeSourceContext);
        const bulletChecks = rawBullets.map((b) => verifyAndSanitizeAiText(b, resumeSourceContext));
        const closingCheck = verifyAndSanitizeAiText(rawClosing, resumeSourceContext);
        const factCheck = mergeFactCheckResults([openingCheck, bodyCheck, ...bulletChecks, closingCheck]);

        const coverLetter = {
          date: today,
          recipientName: "Hiring Manager",
          recipientTitle: "Talent Acquisition",
          companyName: company.trim() || "Company Name",
          companyAddress: "",
          reSubject: `Application for ${role}`,
          greeting: "Dear Hiring Manager,",
          openingParagraph: openingCheck.text,
          bodyParagraph: bodyCheck.text,
          highlightsIntro: "A few highlights from my recent work include:",
          bulletHighlights: bulletChecks.map((c) => c.text),
          closingParagraph: closingCheck.text,
          signOff: "Sincerely,",
          signatureText: fullName,
        };

        const previewText = [
          coverLetter.greeting,
          coverLetter.openingParagraph,
          coverLetter.bodyParagraph,
          coverLetter.closingParagraph,
          coverLetter.signOff,
        ].join("\n\n");

        for (const chunk of splitTextChunks(previewText, 56)) {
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
          coverLetter,
          mode: "smart-local",
          provider: "local",
          model: "cover-letter-deterministic",
          factCheck,
        });
        writer.send("done", { ok: true, wordsUsed: 0 });
      } finally {
        const finalWords = usedFallback ? 0 : (actualWords > 0 ? actualWords : countWords(streamedChars));
        await guard.reconcile(finalWords).catch(() => {});
      }
    });
  } catch (err: any) {
    console.error("[app/api/ai/cover-letter/route.ts]", err);
    return NextResponse.json({ error: "Failed to generate cover letter" }, { status: 500 });
  }
}
