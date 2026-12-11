"use client";
import React, { useRef, useState, useEffect } from "react";
import { PageCanvas, PageHeader } from "@/components/shared";
import { Sparkles, Send, Upload, Linkedin, HelpCircle } from "lucide-react";
import { cn } from "@/lib/utils";

const REPLIES: [RegExp, string][] = [
  [
    /tailor|match/i,
    "Paste a job ad in ATS Checker and I'll score the match and rewrite your bullets to mirror the role's language. Want me to open it?",
  ],
  [
    /interview/i,
    "I can generate questions for any role. Tell me the job title and seniority, or open Interviews to practice with STAR hints.",
  ],
  [
    /linkedin/i,
    "Open LinkedIn Coach to run the 15-step checklist. Start with a custom URL and a headline that states your target role and proof.",
  ],
  [
    /summary|resume|cv/i,
    'Try: "Product designer with 4+ years in B2B SaaS; shipped a design system used by 30+ engineers; lifted activation 18%." Specific, quantified, short.',
  ],
];

const QUICK_CHIPS = [
  { l: "Import your old resume", i: Upload },
  { l: "Import from LinkedIn", i: Linkedin },
  { l: "Ask me questions", i: HelpCircle },
];

export default function AI() {
  const [msgs, setMsgs] = useState([
    {
      me: false,
      text: "You are back. What has happened since? I can write, tailor, review, or plan your next move.",
    },
  ]);
  const [input, setInput] = useState("");
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [msgs]);

  const send = (t?: string) => {
    const q = t ?? input;
    if (!q.trim()) return;
    setMsgs((m) => [...m, { me: true, text: q }]);
    setInput("");
    const reply =
      REPLIES.find(([re]) => re.test(q))?.[1] ??
      "Got it. I can help with resumes, cover letters, job search, interviews, and your LinkedIn. What outcome do you want this week?";
    setTimeout(() => setMsgs((m) => [...m, { me: false, text: reply }]), 500);
  };

  return (
    <PageCanvas>
      <div className="flex h-[calc(100vh-148px)] min-h-[520px] flex-col">
        <PageHeader
          title="Sage"
          sub="Your AI career assistant for resumes, tailoring, interviews, and job search."
        />

        {/* Centered Conversation Column (max-width 760px) */}
        <div className="mx-auto flex min-h-0 w-full max-w-[760px] flex-1 flex-col">
          {/* Messages Stream */}
          <div className="flex-1 space-y-3 overflow-y-auto pb-5 pr-1 scrollbar-thin">
            {msgs.map((m, i) => (
              <div
                key={i}
                className={cn(
                  "flex items-start gap-2.5",
                  m.me ? "justify-end" : "justify-start"
                )}
              >
                {!m.me && (
                  <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] bg-[#EDF4EF] text-[#22704C]">
                    <Sparkles strokeWidth={1.5} className="h-3.5 w-3.5" />
                  </div>
                )}
                <div
                  className={cn(
                    "max-w-[82%] rounded-[14px] px-4 py-2.5 text-[13.5px] leading-relaxed",
                    m.me
                      ? "bg-[#0E100F] text-white"
                      : "bg-[#F7F8F6] text-[#0E100F] ring-1 ring-[#EFEFEE]"
                  )}
                >
                  {m.text}
                </div>
              </div>
            ))}
            <div ref={endRef} />
          </div>

          {/* Pinned Bottom Area: 3 Quick Chips + White Radius-14 Ringed Composer */}
          <div className="shrink-0 border-t border-[#EFEFEE] bg-white pt-3">
            <div className="mb-2.5 flex flex-wrap gap-1.5">
              {QUICK_CHIPS.map((c) => (
                <button
                  key={c.l}
                  type="button"
                  onClick={() => send(c.l)}
                  className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-[9px] bg-[#F4F4F5] px-3 text-[12px] font-medium text-[#4A4F4C] transition-colors hover:bg-[#EAEAEC] hover:text-[#0E100F]"
                >
                  <c.i strokeWidth={1.5} className="h-3.5 w-3.5 text-[#22704C]" />
                  {c.l}
                </button>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                send();
              }}
              className="flex items-center gap-2 rounded-[14px] bg-white p-1.5 pl-3.5 ring-1 ring-[#E7E7E6] transition-shadow focus-within:ring-[#22704C] focus-within:shadow-[0_0_0_2px_rgba(34,112,76,0.16)]"
            >
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask Sage to tailor bullets, prep an interview, or review your resume..."
                className="min-w-0 flex-1 bg-transparent py-2 text-[13.5px] text-[#0E100F] placeholder:text-[#878C89] focus:outline-none"
              />
              <button
                type="submit"
                disabled={!input.trim()}
                aria-label="Send message"
                className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-[10px] bg-[#17432F] text-white transition-colors hover:bg-[#113525] disabled:cursor-not-allowed disabled:opacity-45"
              >
                <Send strokeWidth={1.5} className="h-4 w-4" />
              </button>
            </form>
          </div>
        </div>
      </div>
    </PageCanvas>
  );
}