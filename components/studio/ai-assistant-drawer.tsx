"use client";

import React, { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { useStore, type Content } from "@/lib/store";
import { getBullets } from "@/components/render/series-all";
import {
  apiAiChat,
  apiGenerateSummaries,
  apiGetAiStatus,
  type AiChatPatch,
  type AiRuntimeStatus,
  type SummaryVariant,
} from "@/lib/api/ai-client";
import {
  useEntitlements,
  PaywallError,
  type PaywallErrorInfo,
} from "@/lib/api/entitlements-client";
import { FarnaviPaywallModal } from "@/components/ds/primitives";
import {
  Sparkles,
  X,
  Send,
  Loader2,
  Check,
  Wand2,
  ShieldCheck,
  FileText,
  Square,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface ChatMsg {
  id: string;
  role: "user" | "assistant";
  text: string;
  patches?: AiChatPatch[];
  appliedIds?: string[];
}

function getBeforeTextForPatch(content: Content, patch: AiChatPatch): string | null {
  if (patch.target === "summary") return content.summary || "(empty summary)";
  if (patch.target === "role") return content.role || "(empty title)";
  if (
    patch.target === "replace-bullet" &&
    patch.expId &&
    patch.bulletIndex !== undefined
  ) {
    const exp = (content.experience || []).find((e) => e.id === patch.expId);
    if (!exp) return null;
    const bl = getBullets(exp);
    return bl[patch.bulletIndex] ?? null;
  }
  return null;
}

export function AiAssistantDrawer({
  open,
  onClose,
  content,
  seriesId,
  onApplyContent,
  initialPrompt,
  onInitialPromptConsumed,
}: {
  open: boolean;
  onClose: () => void;
  content: Content;
  seriesId: string;
  onApplyContent: (next: Content) => void;
  initialPrompt?: string | null;
  onInitialPromptConsumed?: () => void;
}) {
  const { authenticated } = useStore();
  const { entitlements, refresh: refreshEntitlements } = useEntitlements(authenticated && open);

  const abortRef = useRef<AbortController | null>(null);
  const [status, setStatus] = useState<AiRuntimeStatus | null>(null);
  const [messages, setMessages] = useState<ChatMsg[]>([
    {
      id: "welcome",
      role: "assistant",
      text: "Hi! I am Farnavi AI Copilot. Ask me to audit your resume, rewrite weak bullets using the XYZ formula (without inventing fake metrics), generate 3 summary options, or suggest role skills.",
    },
  ]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [streamStage, setStreamStage] = useState<string>("");
  const [streamDraft, setStreamDraft] = useState<string>("");
  const [summaryVariants, setSummaryVariants] = useState<SummaryVariant[]>([]);
  const [paywallInfo, setPaywallInfo] = useState<PaywallErrorInfo | null>(null);
  const [paywallOpen, setPaywallOpen] = useState(false);

  useEffect(() => {
    if (!open) {
      abortRef.current?.abort();
      abortRef.current = null;
      return;
    }
    apiGetAiStatus()
      .then(setStatus)
      .catch(() => {});
  }, [open]);

  const lastConsumedPromptRef = useRef<string | null>(null);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (!open) {
      lastConsumedPromptRef.current = null;
      return;
    }
    const clean = (initialPrompt || "").trim();
    if (!clean || lastConsumedPromptRef.current === clean || busy) return;
    lastConsumedPromptRef.current = clean;
    onInitialPromptConsumed?.();
    void sendMessage(clean);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialPrompt]);

  if (!open) return null;

  const stopStreaming = () => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
  };

  const applyPatch = (msgId: string, patch: AiChatPatch) => {
    const next: any = { ...content };
    if (patch.target === "summary" && typeof patch.value === "string") {
      next.summary = patch.value;
    } else if (patch.target === "role" && typeof patch.value === "string") {
      next.role = patch.value;
    } else if (patch.target === "add-skills" && Array.isArray(patch.value)) {
      const merged = Array.from(new Set([...(content.skills || []), ...patch.value]));
      next.skills = merged;
      next.areasOfExpertise = merged;
    } else if (
      patch.target === "replace-bullet" &&
      patch.expId &&
      patch.bulletIndex !== undefined &&
      typeof patch.value === "string"
    ) {
      next.experience = (content.experience || []).map((e) => {
        if (e.id !== patch.expId) return e;
        const bl = getBullets(e);
        if (patch.bulletIndex! < 0 || patch.bulletIndex! >= bl.length) return e;
        const copy = [...bl];
        copy[patch.bulletIndex!] = patch.value as string;
        return { ...e, bullets: copy, description: copy.map((b) => `\u2022 ${b}`).join("\n") };
      });
    }

    onApplyContent(next);
    setMessages((prev) =>
      prev.map((m) =>
        m.id === msgId
          ? { ...m, appliedIds: [...(m.appliedIds || []), patch.id] }
          : m
      )
    );
    toast.success(`Applied: ${patch.label}`);
  };

  const sendMessage = async (promptText?: string) => {
    const text = (promptText ?? input).trim();
    if (!text || busy) return;
    setInput("");
    setSummaryVariants([]);
    setStreamStage("Connecting to Sage\u2026");
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("farnavi:live-job", { detail: { id: "editor-sage", status: "running", title: "Sage is drafting\u2026", progressLabel: "Grounded", percent: 48 } }));
    }
    setStreamDraft("");

    const userMsg: ChatMsg = { id: `u-${Date.now()}`, role: "user", text };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setBusy(true);

    const ctrl = new AbortController();
    abortRef.current = ctrl;
    let accumulated = "";

    try {
      const res = await apiAiChat(
        {
          message: text,
          history: nextHistory
            .filter((m) => m.id !== "welcome")
            .map((m) => ({ role: m.role, content: m.text })),
          content,
          seriesId,
        },
        {
          signal: ctrl.signal,
          onStatus: (s) => {
            if (s.message) setStreamStage(s.message);
          },
          onDelta: (d) => {
            if (d.text) {
              accumulated += d.text;
              setStreamDraft(accumulated);
            }
          },
        }
      );

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          text: res.reply,
          patches: res.patches || [],
          appliedIds: [],
        },
      ]);
      refreshEntitlements();
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("farnavi:live-job", { detail: { id: "editor-sage", status: "done", title: "Sage reply ready", progressLabel: "Review" } }));
      }
    } catch (err: any) {
      if (err?.name === "AbortError") {
        setMessages((prev) => [
          ...prev,
          {
            id: `a-stopped-${Date.now()}`,
            role: "assistant",
            text: accumulated
              ? `${accumulated}\n\n(Stopped by you)`
              : "Generation stopped.",
          },
        ]);
      } else if (err instanceof PaywallError) {
        setPaywallInfo(err.info);
        setPaywallOpen(true);
      } else {
        toast.error(err?.message || "AI Copilot could not respond");
      }
    } finally {
      abortRef.current = null;
      setBusy(false);
      setStreamStage("");
      setStreamDraft("");
    }
  };

  const handleGenerate3Summaries = async () => {
    if (busy) return;
    setBusy(true);
    setStreamStage("Drafting 3 tailored summary options...");
    try {
      const res = await apiGenerateSummaries({
        content,
        targetRole: content.role,
        highlightSkills: (content.skills || []).slice(0, 5),
      });
      setSummaryVariants(res.variants);
      refreshEntitlements();
    } catch (err: any) {
      if (err instanceof PaywallError) {
        setPaywallInfo(err.info);
        setPaywallOpen(true);
      } else {
        toast.error(err?.message || "Failed to generate summaries");
      }
    } finally {
      setBusy(false);
      setStreamStage("");
    }
  };

  const isPro = entitlements?.tier === "pro";
  const rewritesRemaining = entitlements?.freeCredits?.aiRewrites?.remaining;

  return (
    <>
      <div className="fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col border-l border-border bg-card shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary text-primary-foreground">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-1.5 text-sm font-bold">
                <span>Farnavi AI Copilot</span>
                <Badge
                  variant="secondary"
                  className={cn(
                    "text-[9px]",
                    status?.configured ? "bg-[var(--app-ok-bg)] text-[var(--app-ok-ink)]" : ""
                  )}
                >
                  {status?.modeLabel || "Ready"}
                </Badge>
                {!isPro && typeof rewritesRemaining === "number" && (
                  <Badge variant="outline" className="text-[9px]">
                    {rewritesRemaining} free rewrite{rewritesRemaining === 1 ? "" : "s"}
                  </Badge>
                )}
              </div>
              <div className="flex items-center gap-1 text-[10px] text-muted-foreground">
                <ShieldCheck className="h-3 w-3 text-[var(--app-ok-ink)]" />
                <span>Anti-hallucination mode: grounded in your real experience</span>
              </div>
            </div>
          </div>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Close AI Copilot"
            className="h-8 w-8 rounded-full"
            onClick={() => {
              stopStreaming();
              onClose();
            }}
          >
            <X className="h-4 w-4" />
          </Button>
        </div>

        {/* Quick Action Chips */}
        <div className="flex flex-wrap gap-1.5 border-b border-border bg-muted/25 px-4 py-2.5 text-[11px]">
          <button
            type="button"
            disabled={busy}
            onClick={() => sendMessage("Audit my resume and give me the top 3 improvements.")}
            className="rounded-full border border-border bg-card px-2.5 py-1 font-medium hover:border-primary disabled:opacity-50 cursor-pointer"
          >
            Top 3 fixes
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => sendMessage("Rewrite my weakest experience bullet with the XYZ formula.")}
            className="rounded-full border border-border bg-card px-2.5 py-1 font-medium hover:border-primary disabled:opacity-50 cursor-pointer"
          >
            Sharpen weak bullet
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={handleGenerate3Summaries}
            className="inline-flex items-center gap-1 rounded-full border border-primary/40 bg-sage-mist/40 px-2.5 py-1 font-medium text-primary hover:bg-sage-mist disabled:opacity-50 cursor-pointer"
          >
            <FileText className="h-3 w-3" /> 3 Summary Options
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => sendMessage("Suggest high-value skills missing for my target role.")}
            className="rounded-full border border-border bg-card px-2.5 py-1 font-medium hover:border-primary disabled:opacity-50 cursor-pointer"
          >
            Suggest skills
          </button>
        </div>

        {/* Conversation Body */}
        <div className="flex-1 space-y-3 overflow-y-auto p-4 text-xs">
          {summaryVariants.length > 0 && (
            <div className="space-y-2 rounded-2xl border border-sage-line bg-sage-mist/25 p-3">
              <div className="flex items-center justify-between font-bold text-primary">
                <span>3 Tailored Summary Options (Before / After)</span>
                <button
                  type="button"
                  className="text-[10px] underline cursor-pointer"
                  onClick={() => setSummaryVariants([])}
                >
                  Close
                </button>
              </div>
              {content.summary && (
                <div className="rounded-lg bg-muted/60 px-2.5 py-2 text-[11px] text-muted-foreground">
                  <span className="font-semibold text-foreground/70">Current: </span>
                  {content.summary}
                </div>
              )}
              {summaryVariants.map((v) => (
                <div key={v.id} className="space-y-1.5 rounded-xl border border-border bg-card p-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-foreground">{v.label}</span>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-6 rounded-full px-2.5 text-[10px]"
                      onClick={() => {
                        onApplyContent({ ...content, summary: v.text });
                        toast.success(`Applied "${v.label}" summary`);
                      }}
                    >
                      Apply
                    </Button>
                  </div>
                  <p className="leading-relaxed text-foreground">{v.text}</p>
                </div>
              ))}
            </div>
          )}

          {messages.map((m) => (
            <div
              key={m.id}
              className={cn(
                "flex flex-col gap-2",
                m.role === "user" ? "items-end" : "items-start"
              )}
            >
              <div
                className={cn(
                  "max-w-[90%] whitespace-pre-wrap rounded-2xl px-3.5 py-2.5 leading-relaxed",
                  m.role === "user"
                    ? "bg-primary text-primary-foreground"
                    : "border border-border bg-muted/35 text-foreground"
                )}
              >
                {m.text}
              </div>

              {m.patches && m.patches.length > 0 && (
                <div className="w-[94%] space-y-2">
                  {m.patches.map((p) => {
                    const applied = (m.appliedIds || []).includes(p.id);
                    const beforeVal = getBeforeTextForPatch(content, p);
                    return (
                      <div
                        key={p.id}
                        className="rounded-xl border border-sage-line bg-sage-mist/20 p-2.5 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-foreground">{p.label}</span>
                          <Button
                            type="button"
                            size="sm"
                            disabled={applied}
                            className="h-6 rounded-full px-2.5 text-[10px]"
                            onClick={() => applyPatch(m.id, p)}
                          >
                            {applied ? (
                              <>
                                <Check className="mr-1 h-3 w-3" /> Applied
                              </>
                            ) : (
                              <>
                                <Wand2 className="mr-1 h-3 w-3" /> Apply Change
                              </>
                            )}
                          </Button>
                        </div>
                        {beforeVal && (
                          <div className="rounded-lg bg-muted/60 px-2 py-1.5 text-[10.5px] text-muted-foreground line-through">
                            {beforeVal}
                          </div>
                        )}
                        <div className="rounded-lg border border-[var(--app-sage-200)] bg-card p-2 text-[11px] text-foreground">
                          {Array.isArray(p.value) ? p.value.join(", ") : p.value}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ))}

          {busy && (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2 rounded-xl border border-sage-line bg-sage-mist/30 px-3 py-2 text-muted-foreground">
                <span className="flex items-center gap-2 text-[11px] font-medium text-foreground">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
                  {streamStage || "Streaming response..."}
                </span>
                {abortRef.current && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    data-testid="ai-copilot-stop-btn"
                    onClick={stopStreaming}
                    className="h-6 rounded-full px-2.5 text-[10px]"
                  >
                    <Square className="mr-1 h-2.5 w-2.5 fill-current" /> Stop
                  </Button>
                )}
              </div>
              {streamDraft && (
                <div className="max-w-[90%] whitespace-pre-wrap rounded-2xl border border-border bg-muted/25 px-3.5 py-2.5 leading-relaxed text-foreground/90">
                  {streamDraft}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Input Bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage();
          }}
          className="flex items-center gap-2 border-t border-border p-3"
        >
          <Input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask anything or request a rewrite..."
            className="h-9 flex-1 rounded-full text-xs"
          />
          {busy && abortRef.current ? (
            <Button
              type="button"
              size="icon"
              variant="outline"
              aria-label="Stop generating"
              className="h-9 w-9 shrink-0 rounded-full"
              onClick={stopStreaming}
            >
              <Square className="h-3.5 w-3.5 fill-current" />
            </Button>
          ) : (
            <Button
              type="submit"
              size="icon"
              aria-label="Send message"
              className="h-9 w-9 shrink-0 rounded-full"
              disabled={busy || !input.trim()}
            >
              <Send className="h-4 w-4" />
            </Button>
          )}
        </form>
      </div>

      <FarnaviPaywallModal
        open={paywallOpen}
        onOpenChange={setPaywallOpen}
        paywall={paywallInfo}
      />
    </>
  );
}