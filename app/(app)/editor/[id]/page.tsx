"use client";
import React, { useEffect, useRef, useState , useCallback } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { useStore, calculateDocScore, type Content , type ResumeContent , JUST_CREATED_DOC_IDS , type Doc } from "@/lib/store";
import { TEMPLATE_CATALOG } from "@/lib/template-catalog";
import { LANGS } from "@/lib/catalog";
import { ResumeRender } from "@/components/render";
import { WebsiteView } from "@/components/website-view";
import { WritePanel, type WriteViewMode } from "@/components/editor/write-panel";
import { CoverLetterPanel, ReferencesPanel } from "@/components/editor/doc-sheet-panels";
import { DesignPanel } from "@/components/editor/design-panel";
import { CheckPanel, TailorPanel, AtsCanvasView } from "@/components/editor/check-tailor-panels";
import { CAPTURE_TAILOR_HANDOFF_KEY, parseCaptureTailorHandoff, type CaptureTailorHandoff } from "@/lib/jobs/capture-cleaner";
import { ExportPopover, PlansModal, ExportDoneCard, type ExportDoneInfo } from "@/components/editor/export-overlays";
import { getTemplateManifest } from "@/lib/editor/template-manifest";
import { findUnfilledBlanks, stripLinesWithBlanks } from "@/lib/editor/sage-blanks";
import { estimateLivePageFit, MIN_SAFE_FONT_PT } from "@/lib/editor/page-fit";
import { filterExportableReferences, getWaitingReferences } from "@/lib/editor/doc-sheets";
import { DesignerPanel, type HeaderFooterConfig } from "@/components/studio/designer-panel";
import { AnalyzerTailorPanel, type TailorPreviewPayload } from "@/components/studio/analyzer-tailor-panel";
import { StudioOutline, OutlineToggleChip } from "@/components/studio/studio-outline";
import { FarnaviMonogram } from "@/components/farnavi-logo";
import { getBullets } from "@/components/render/series-all";
import { ImportResumeModal } from "@/components/studio/import-resume-modal";
import { AtsPlainView } from "@/components/studio/ats-plain-view";
import { AiAssistantDrawer } from "@/components/studio/ai-assistant-drawer";
import { apiTranslateResume } from "@/lib/api/ai-client";
import { useEntitlements, PaywallError, type PaywallErrorInfo } from "@/lib/api/entitlements-client";
import { FREE_BASIC_VERSION_RESTORE_LIMIT } from "@/lib/billing/plan-policy";
import { FEATURES } from "@/lib/billing/features";
import { FarnaviPaywallModal } from "@/components/ds/primitives";
import { Lock as LockIcon } from "lucide-react";
import { defaultSeriesAccent } from "@/lib/editor/design-tokens";
import { apiSmartAutoFit } from "@/lib/api/editor-client";
import {
  apiDownloadInjectedDocx,
  apiDownloadZipBundle,
  apiDownloadTxt,
  apiDownloadVectorPdf,
  apiGetShareLink,
  apiUpsertShareLink,
  type ShareLinkRecord,
} from "@/lib/api/export-client";
import { Switch } from "@/components/ui/switch";
import { apiAnalyzeResume, type ResumeAnalysisReport } from "@/lib/api/analyze-client";
import { evaluateResumeScoreChecklist, type ResumeScoreChecklistReport } from "@/lib/resume-score-checklist";
import { ResponsiveModal, Field } from "@/components/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  ArrowLeft,
  FileText,
  Palette,
  ScanSearch,
  Sparkles,
  Download,
  History,
  Languages,
  Undo2,
  Redo2,
  Check,
  ExternalLink,
  FileDown,
  Loader2,
  Database,
  UserCheck,
  RefreshCw,
  Upload,
  Eye,
  Cpu,
  Maximize2,
  Share2,
  Package,
  Copy,
  Layers,
  Mail,
  Users,
  PenLine,
  Target,
  ChevronLeft,
  ChevronUp,
  ChevronDown,
  Leaf,
  CircleHelp,
  MoreHorizontal,
  Minus,
  Plus,
  PanelLeftOpen,
  MessageSquare,
} from "lucide-react";
import { cn, pluralize } from "@/lib/utils";
import {
  apiGetDocument,
  apiUpsertDocument,
  apiPatchDocument,
  apiListVersions,
  apiCreateVersion,
  apiRestoreVersion,
  apiGetMasterProfile,
  apiSaveMasterProfile,
  apiSyncContactToAll,
  type BackendVersion,
  type BackendMasterProfile,
} from "@/lib/api/documents-client";

type StudioTab = "content" | "designer" | "analyzer" | "tailor";
type SaveState = "syncing" | "saving" | "saved" | "offline" | "conflict";

const STUDIO_INSPECTOR_STORAGE_KEY = "farnavi.studio.inspectorWidth";
const STUDIO_OUTLINE_OPEN_KEY = "farnavi.studio.outlineOpen";
const STUDIO_INSPECTOR_DEFAULT = 404;
const STUDIO_INSPECTOR_WIDE = 440;
const STUDIO_INSPECTOR_MIN = 360;
const STUDIO_INSPECTOR_MAX = 560;
const STUDIO_INSPECTOR_COLLAPSE_BELOW = 290;

function getDefaultInspectorWidth(): number {
  if (typeof window !== "undefined" && window.innerWidth > 1600) {
    return STUDIO_INSPECTOR_WIDE;
  }
  return STUDIO_INSPECTOR_DEFAULT;
}

function clampInspectorWidth(w: number): number {
  if (!Number.isFinite(w)) return STUDIO_INSPECTOR_DEFAULT;
  return Math.min(STUDIO_INSPECTOR_MAX, Math.max(STUDIO_INSPECTOR_MIN, Math.round(w)));
}

function dispatchEditorLiveJob(detail: {
  id: string;
  status: "running" | "done" | "need" | "error";
  title: string;
  progressLabel?: string;
  percent?: number;
} | null) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent("farnavi:live-job", { detail }));
}

function buildTailoredPreviewContent(base: Content, proposals: TailorPreviewPayload["proposals"]): Content {
  const next: any = JSON.parse(JSON.stringify(base));
  for (const prop of proposals) {
    if (prop.target === "role") {
      next.role = prop.after;
    } else if (prop.target === "summary") {
      next.summary = prop.after;
    } else if (prop.target === "skills") {
      const additions =
        prop.addedSkills && prop.addedSkills.length > 0
          ? prop.addedSkills
          : prop.after.split(",").map((s) => s.trim()).filter(Boolean);
      const merged = Array.from(new Set([...(next.skills || []), ...additions]));
      next.skills = merged;
      next.areasOfExpertise = merged;
    } else if (prop.target === "bullet" && prop.expId && prop.bulletIndex !== undefined) {
      next.experience = (next.experience || []).map((e: any) => {
        if (e.id !== prop.expId) return e;
        const bl = getBullets(e);
        if (prop.bulletIndex! < 0 || prop.bulletIndex! >= bl.length) return e;
        const copy = [...bl];
        copy[prop.bulletIndex!] = prop.after;
        return { ...e, bullets: copy, description: copy.map((b: string) => `\u2022 ${b}`).join("\n") };
      });
    }
  }
  return next as Content;
}

function renderInlineWordDiff(beforeText: string, afterText: string): React.ReactNode {
  const a = (beforeText || "").trim().split(/\s+/).filter(Boolean);
  const b = (afterText || "").trim().split(/\s+/).filter(Boolean);
  const m = a.length;
  const n = b.length;
  if (m * n > 2500) {
    return (
      <>
        <span className="v5-diff-del">{beforeText}</span>{" "}
        <span className="v5-diff-add">{afterText}</span>
      </>
    );
  }
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  const parts: { kind: "eq" | "del" | "add"; word: string }[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      parts.push({ kind: "eq", word: a[i] });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      parts.push({ kind: "del", word: a[i] });
      i++;
    } else {
      parts.push({ kind: "add", word: b[j] });
      j++;
    }
  }
  while (i < m) { parts.push({ kind: "del", word: a[i++] }); }
  while (j < n) { parts.push({ kind: "add", word: b[j++] }); }

  return parts.map((p, idx) => (
    <React.Fragment key={idx}>
      {idx > 0 ? " " : ""}
      {p.kind === "add" ? (
        <span className="v5-diff-add">{p.word}</span>
      ) : p.kind === "del" ? (
        <span className="v5-diff-del">{p.word}</span>
      ) : (
        <span>{p.word}</span>
      )}
    </React.Fragment>
  ));
}

export default function EditorStudioPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { docs, upsertDocFromRemote } = useStore();
  const matched = docs.find((d) => d.id === params.id);
  const [loadState, setLoadState] = useState<"loading" | "not_found">("loading");

  useEffect(() => {
    if (matched) return;
    let cancelled = false;
    (async () => {
      try {
        const remote = await apiGetDocument(params.id);
        if (cancelled) return;
        if (remote) {
          upsertDocFromRemote(remote);
        } else {
          setLoadState("not_found");
        }
      } catch (err) {
        console.warn("[editor] document lookup failed:", err);
        if (!cancelled) setLoadState("not_found");
      }
    })();
    return () => { cancelled = true; };
  }, [params.id, matched, upsertDocFromRemote]);

  if (matched) {
    return <EditorStudioInner key={matched.id} doc={matched} />;
  }
  if (loadState === "not_found") {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 p-8 text-center">
        <h1 className="font-serif text-2xl">Document not found</h1>
        <p className="text-sm text-muted-foreground">This document may have been deleted or has not been saved yet.</p>
        <button type="button" onClick={() => router.push("/documents")} className="text-sm font-medium text-primary underline">
          Return to Documents
        </button>
      </div>
    );
  }
  return (
    <div className="flex min-h-[60vh] items-center justify-center gap-2 text-sm text-muted-foreground">
      <Loader2 className="h-4 w-4 animate-spin" /> Loading document from workspace...
    </div>
  );
}

function EditorStudioInner({ doc }: { doc: Doc }) {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const sp = useSearchParams();
  const {
    docs,
    addDoc,
    authenticated,
    createDocOnServer,
    updateDoc,
    translateDoc,
    resetDocToTemplateSample,
  } = useStore();
  const { entitlements } = useEntitlements(authenticated);
  const isProTier = entitlements?.tier === "pro";
  const proSeriesIds = entitlements?.limits?.proSeriesIds ?? ["2", "3", "4", "22", "24"];

  // doc is guaranteed by EditorStudioPage wrapper (never falls back to docs[0])
  const [studioTab, setStudioTab] = useState<StudioTab>("content");
  const [activeSection, setActiveSection] = useState<string>("personal");
  const [writeView, setWriteView] = useState<WriteViewMode>("section");
  const [hoverSeriesId, setHoverSeriesId] = useState<string | null>(null);
  const [hydratedTargetJob, setHydratedTargetJob] = useState<{ title?: string; company?: string; jd?: string }>({});
  const [captureHandoffVersion, setCaptureHandoffVersion] = useState(0);
  const captureHandoffConsumedRef = useRef<string | null>(null);
  const pendingCaptureTargetRef = useRef<CaptureTailorHandoff | null>(null);
  const cloneContent = useCallback((c: Content): Content => {
    try {
      return typeof structuredClone === "function" ? structuredClone(c) : JSON.parse(JSON.stringify(c));
    } catch {
      return JSON.parse(JSON.stringify(c));
    }
  }, []);

  const [undoStack, setUndoStack] = useState<Content[]>([]);
  const [redoStack, setRedoStack] = useState<Content[]>([]);
  const undoHandlerRef = useRef<() => void>(() => {});
  const redoHandlerRef = useRef<() => void>(() => {});
  const prevContentRef = useRef<{ docId: string | undefined; content: Content | null }>({
    docId: undefined,
    content: null,
  });
  const skipNextUndoCaptureRef = useRef(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [plansOpen, setPlansOpen] = useState(false);
  const [exportDone, setExportDone] = useState<ExportDoneInfo | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [translateOpen, setTranslateOpen] = useState(false);
  const [masterOpen, setMasterOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [canvasView, setCanvasView] = useState<"recruiter" | "ats" | "original">("recruiter");
  const [aiDrawerOpen, setAiDrawerOpen] = useState(false);
  const [translating, setTranslating] = useState(false);
  const [autoFitBusy, setAutoFitBusy] = useState(false);
  const [keepRolesTogether, setKeepRolesTogether] = useState(true);
  const [fitChangeCard, setFitChangeCard] = useState<{ detail: string; prevSettings: any } | null>(null);
  const [editOnPage, setEditOnPage] = useState(true);
  const [headerFooter, setHeaderFooter] = useState<HeaderFooterConfig>({
    headerText: "",
    footerText: "",
    pageNumbering: "none",
  });
  const [customLabels, setCustomLabels] = useState<Record<string, string>>({});
  const [exportBusy, setExportBusy] = useState<string | null>(null);
  const [exportStatusMsg, setExportStatusMsg] = useState<string>("");
  const [paywallInfo, setPaywallInfo] = useState<PaywallErrorInfo | null>(null);
  const [paywallOpen, setPaywallOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [shareBusy, setShareBusy] = useState(false);
  const [shareLink, setShareLink] = useState<ShareLinkRecord | null>(null);
  const [liveAnalysis, setLiveAnalysis] = useState<ResumeAnalysisReport | null>(null);
  const [targetLang, setTargetLang] = useState("English (US)");

  // Backend persistence state
  const [saveState, setSaveState] = useState<SaveState>("saved");
  const [mobilePane, setMobilePane] = useState<"edit" | "preview">("edit");
  const [addSectionSignal, setAddSectionSignal] = useState(0);
  const [tailorPreview, setTailorPreview] = useState<TailorPreviewPayload | null>(null);
  const [tailorViewMode, setTailorViewMode] = useState<"before" | "after">("after");
  const [tailorResetSignal, setTailorResetSignal] = useState(0);
  const [inspectorWidth, setInspectorWidth] = useState<number>(STUDIO_INSPECTOR_DEFAULT);
  const [panelCollapsed, setPanelCollapsed] = useState<boolean>(false);
  const [zoomPct, setZoomPct] = useState<number>(92);
  const [toolsMenuOpen, setToolsMenuOpen] = useState<boolean>(false);
  const [isResizingInspector, setIsResizingInspector] = useState(false);
  const [outlineOpen, setOutlineOpen] = useState(false);
  const resizeDragRef = useRef<{ startX: number; startWidth: number } | null>(null);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STUDIO_INSPECTOR_STORAGE_KEY);
      if (saved !== null) {
        const parsed = Number(saved);
        if (Number.isFinite(parsed)) {
          setInspectorWidth(clampInspectorWidth(parsed));
        }
      } else {
        setInspectorWidth(getDefaultInspectorWidth());
      }
      const savedOpen = window.localStorage.getItem(STUDIO_OUTLINE_OPEN_KEY);
      if (savedOpen === "true") {
        setOutlineOpen(true);
      }
      if (window.innerWidth < 1024) {
        setZoomPct(100);
      }
    } catch {
      // Ignore storage access errors
    }
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      const target = e.target as HTMLElement | null;
      const isEditable = Boolean(
        target &&
          (target.tagName === "INPUT" ||
            target.tagName === "TEXTAREA" ||
            target.tagName === "SELECT" ||
            target.isContentEditable)
      );
      if (mod && e.key === "\\") {
        e.preventDefault();
        e.stopPropagation();
        setPanelCollapsed((v) => !v);
      } else if (mod && !isEditable && e.key.toLowerCase() === "z" && !e.shiftKey) {
        e.preventDefault();
        e.stopPropagation();
        undoHandlerRef.current();
      } else if (
        mod &&
        !isEditable &&
        ((e.key.toLowerCase() === "z" && e.shiftKey) || e.key.toLowerCase() === "y")
      ) {
        e.preventDefault();
        e.stopPropagation();
        redoHandlerRef.current();
      } else if (e.key === "Escape") {
        setToolsMenuOpen(false);
      }
    };
    const onAskSage = (e: Event) => {
      e.preventDefault();
      setAiDrawerOpen((v) => !v);
    };
    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("farnavi:ask-sage", onAskSage);
    return () => {
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("farnavi:ask-sage", onAskSage);
    };
  }, []);

  const persistInspectorWidth = useCallback((nextWidth: number) => {
    const clamped = clampInspectorWidth(nextWidth);
    setInspectorWidth(clamped);
    try {
      window.localStorage.setItem(STUDIO_INSPECTOR_STORAGE_KEY, String(clamped));
    } catch {
      // Ignore storage write errors
    }
  }, []);

  const toggleOutlineOpen = useCallback(() => {
    setOutlineOpen((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(STUDIO_OUTLINE_OPEN_KEY, next ? "true" : "false");
      } catch {
        // Ignore storage write errors
      }
      return next;
    });
  }, []);

  useEffect(() => {
    return () => {
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
    };
  }, []);

  const handleResizePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.button !== 0) return;
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      resizeDragRef.current = { startX: e.clientX, startWidth: inspectorWidth };
      setIsResizingInspector(true);
      document.body.style.cursor = "col-resize";
      document.body.style.userSelect = "none";
    },
    [inspectorWidth]
  );

  const handleResizePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const drag = resizeDragRef.current;
      if (!drag) return;
      const next = drag.startWidth + (e.clientX - drag.startX);
      if (panelCollapsed) setPanelCollapsed(false);
      persistInspectorWidth(Math.max(STUDIO_INSPECTOR_MIN, next));
    },
    [panelCollapsed, persistInspectorWidth]
  );

  const endInspectorResize = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (!resizeDragRef.current) return;
    resizeDragRef.current = null;
    setIsResizingInspector(false);
    document.body.style.cursor = "";
    document.body.style.userSelect = "";
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore release errors
    }
  }, []);

  const handleResizeKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        persistInspectorWidth(inspectorWidth - 16);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        persistInspectorWidth(inspectorWidth + 16);
      } else if (e.key === "Home") {
        e.preventDefault();
        persistInspectorWidth(STUDIO_INSPECTOR_MIN);
      } else if (e.key === "End") {
        e.preventDefault();
        persistInspectorWidth(STUDIO_INSPECTOR_MAX);
      }
    },
    [inspectorWidth, persistInspectorWidth]
  );
  const [dbVersions, setDbVersions] = useState<BackendVersion[]>([]);
  const [loadingVersions, setLoadingVersions] = useState(false);
  const [snapshotLabel, setSnapshotLabel] = useState("");
  const [masterProfile, setMasterProfile] = useState<BackendMasterProfile | null>(null);
  const [masterBusy, setMasterBusy] = useState(false);

  const initialSeriesRef = useRef<string | null>(null);
  const prevSeriesForManifestRef = useRef<string | null>(null);
  const hydratedDocRef = useRef<string | null>(null);
  const isSavingRef = useRef(false);
  const editedTelemetrySentRef = useRef<Set<string>>(new Set());
  const lastSyncedSnapshotRef = useRef<{
    title?: string;
    seriesId?: string;
    activeTab?: string;
    content?: Record<string, any>;
    settings?: Record<string, any>;
    visibility?: Record<string, any>;
  } | null>(null);
  const updateDocRef = useRef(updateDoc);
  updateDocRef.current = updateDoc;
  const lastSavedSigRef = useRef<string>("");
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const serverUpdatedAtRef = useRef<string | null>(null);
  const saveSeqRef = useRef<number>(0);
  const abortCtrlRef = useRef<AbortController | null>(null);
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const retryAttemptRef = useRef<number>(0);
  const pendingSaveRef = useRef<{ docId: string; sig: string; payload: Record<string, any> } | null>(null);

  useEffect(() => {
    const panelParam = sp.get("panel") || sp.get("tab");
    if (panelParam === "write" || panelParam === "content") {
      setStudioTab("content");
      const viewParam = sp.get("view");
      const secParam = sp.get("section");
      if (secParam) {
        setActiveSection(secParam);
        setWriteView("section");
      } else if (
        viewParam === "root" ||
        viewParam === "sections" ||
        viewParam === "pages" ||
        viewParam === "add" ||
        viewParam === "custom"
      ) {
        setWriteView(viewParam);
      } else if (panelParam === "write") {
        setWriteView("root");
      }
    }
    else if (panelParam === "design" || panelParam === "designer") setStudioTab("designer");
    else if (panelParam === "check" || panelParam === "analyzer") { setStudioTab("analyzer"); const vp = sp.get("view"); if (vp === "ats" || vp === "original") setCanvasView(vp); }
    else if (panelParam === "tailor") setStudioTab("tailor");
    const overlayParam = (sp.get("overlay") || "").toLowerCase();
    if (overlayParam === "export") {
      setExportOpen(true);
      setPlansOpen(false);
    } else if (overlayParam === "plans") {
      setPlansOpen(true);
      setExportOpen(false);
    } else if (overlayParam === "done") {
      setExportOpen(false);
      setExportDone({
        fileName: `${(doc.content.name || doc.title || "Resume").replace(/\s+/g, "-")}.pdf`,
        format: "PDF",
        pageCount: Number(doc.settings?.pageCount) || 1,
        pageSize: String(doc.settings?.pageSize || "A4").toLowerCase() === "letter" ? "Letter" : "A4",
        isFree: !proSeriesIds.includes(String(doc.series || doc.template || "11")),
        versionLabel: `Downloaded ${new Date().toLocaleDateString("en-US", { month: "short", day: "numeric" })}`,
        companyName: doc.tailoredCompany || hydratedTargetJob.company,
      });
    }

    const docParam = sp.get("doc");
    if (docParam === "resume" || docParam === "cover" || docParam === "references") {
      if (doc.activeTab !== docParam) {
        updateDocRef.current(doc.id, { activeTab: docParam });
      }
    }

    const dl = sp.get("download");
    if (dl) {
      setExportOpen(true);
    }
  }, [sp, doc.id, doc.activeTab]);

  // One-shot Studio handoff from /capture or /tracker (?from=capture)
  useEffect(() => {
    if (sp.get("from") !== "capture") return;
    if (captureHandoffConsumedRef.current === doc.id) return;
    captureHandoffConsumedRef.current = doc.id;

    let raw: string | null = null;
    try {
      raw = window.sessionStorage.getItem(CAPTURE_TAILOR_HANDOFF_KEY);
      window.sessionStorage.removeItem(CAPTURE_TAILOR_HANDOFF_KEY);
    } catch {
      raw = null;
    }

    setStudioTab("tailor");
    const handoff = parseCaptureTailorHandoff(raw);
    if (!handoff) return;

    pendingCaptureTargetRef.current = handoff;
    setHydratedTargetJob({
      title: handoff.title || undefined,
      company: handoff.company || undefined,
      jd: handoff.jd || undefined,
    });
    updateDocRef.current(doc.id, {
      ...(handoff.title ? { tailoredJobTitle: handoff.title } : {}),
      ...(handoff.company ? { tailoredCompany: handoff.company } : {}),
      ...(handoff.jd ? { tailoredJd: handoff.jd } : {}),
    });
    setCaptureHandoffVersion((v) => v + 1);
  }, [sp, doc.id]);

  const [hydratedTick, setHydratedTick] = useState(0);
  const latestDocRef = useRef(doc);
  latestDocRef.current = doc;

  // 1. Hydrate from SQLite backend on open (or seed into DB if first time opening)
  useEffect(() => {
    if (!doc?.id || hydratedDocRef.current === doc.id) return;
    initialSeriesRef.current = String(doc.series || doc.template || '11');
    let cancelled = false;

    const buildPayload = () => {
      const cur = latestDocRef.current || doc;
      return {
        id: cur.id,
        type: cur.type || "resume",
        title: cur.title || "Untitled Resume",
        seriesId: String(cur.series || cur.template || "11"),
        activeTab: cur.activeTab || "resume",
        language: cur.language || "English",
        accent: cur.accent || defaultSeriesAccent("11"),
        font: cur.font || "Merriweather",
        score: calculateDocScore(cur.content).score,
        pinned: Boolean(cur.pinned),
        label: cur.label || null,
        targetJobTitle: cur.tailoredJobTitle || null,
        targetCompany: cur.tailoredCompany || null,
        targetJd: cur.tailoredJd || null,
        content: cur.content,
        settings: cur.settings || {},
        visibility: cur.visibility || {},
        sectionOrder: cur.sectionOrder || [],
      };
    };

    (async () => {
      setSaveState("syncing");
      try {
        const isBrandNew = JUST_CREATED_DOC_IDS.has(doc.id);
        const remote = isBrandNew ? null : await apiGetDocument(doc.id);
        if (isBrandNew) JUST_CREATED_DOC_IDS.delete(doc.id);
        if (cancelled) return;
        if (remote) {
          if (remote.updatedAt) serverUpdatedAtRef.current = remote.updatedAt;
          const captureOverride = pendingCaptureTargetRef.current;
          if (captureOverride) {
            setHydratedTargetJob({
              title: captureOverride.title || undefined,
              company: captureOverride.company || undefined,
              jd: captureOverride.jd || undefined,
            });
          } else if (remote.targetJobTitle || remote.targetCompany || remote.targetJd) {
            setHydratedTargetJob({
              title: remote.targetJobTitle || undefined,
              company: remote.targetCompany || undefined,
              jd: remote.targetJd || undefined,
            });
          }
          hydratedDocRef.current = doc.id;
          setHydratedTick((t) => t + 1);
          lastSavedSigRef.current = JSON.stringify({
            title: remote.title,
            seriesId: remote.seriesId,
            activeTab: remote.activeTab,
            content: remote.content,
            settings: remote.settings || {},
            visibility: remote.visibility || {},
            headerFooter: (remote.headerFooter as HeaderFooterConfig) || headerFooter,
            customLabels: remote.customLabels || customLabels,
          });
          lastSyncedSnapshotRef.current = {
            title: remote.title,
            seriesId: remote.seriesId,
            activeTab: remote.activeTab,
            content: JSON.parse(JSON.stringify(remote.content || {})),
            settings: JSON.parse(JSON.stringify(remote.settings || {})),
            visibility: JSON.parse(JSON.stringify(remote.visibility || {})),
          };
          setDbVersions(Array.isArray(remote.versions) ? remote.versions : []);
          if (remote.headerFooter) setHeaderFooter(remote.headerFooter as HeaderFooterConfig);
          if (remote.customLabels) setCustomLabels(remote.customLabels);
          const localSwitched = initialSeriesRef.current && String(doc.series || doc.template || '11') !== initialSeriesRef.current;
          if (!localSwitched && remote.content && Object.keys(remote.content).length > 0) {
            updateDoc(doc.id, {
              title: remote.title,
              series: remote.seriesId,
              template: remote.seriesId,
              activeTab: remote.activeTab,
              content: remote.content,
              settings: remote.settings,
              visibility: remote.visibility,
              sectionOrder: remote.sectionOrder,
              tailoredJobTitle: pendingCaptureTargetRef.current?.title ?? remote.targetJobTitle ?? doc.tailoredJobTitle,
              tailoredCompany: pendingCaptureTargetRef.current?.company ?? remote.targetCompany ?? doc.tailoredCompany,
              tailoredJd: pendingCaptureTargetRef.current?.jd ?? remote.targetJd ?? doc.tailoredJd,
            });
          }
          setSaveState("saved");
        } else {
          const payload = buildPayload();
          const created = await apiUpsertDocument(payload);
          if (created?.updatedAt) serverUpdatedAtRef.current = created.updatedAt;
          if (cancelled) return;
          hydratedDocRef.current = doc.id;
          setHydratedTick((t) => t + 1);
          lastSavedSigRef.current = JSON.stringify({
            title: payload.title,
            seriesId: payload.seriesId,
            activeTab: payload.activeTab,
            content: payload.content,
            settings: payload.settings || {},
            visibility: payload.visibility || {},
            headerFooter,
            customLabels,
          });
          lastSyncedSnapshotRef.current = {
            title: payload.title,
            seriesId: payload.seriesId,
            activeTab: payload.activeTab,
            content: JSON.parse(JSON.stringify(payload.content || {})),
            settings: JSON.parse(JSON.stringify(payload.settings || {})),
            visibility: JSON.parse(JSON.stringify(payload.visibility || {})),
          };
          setDbVersions(Array.isArray(created?.versions) ? created.versions : []);
          setSaveState("saved");
        }
      } catch {
        if (!cancelled) {
          hydratedDocRef.current = doc.id;
          setHydratedTick((t) => t + 1);
          setSaveState("offline");
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [doc?.id]);

  // 2. Debounced real autosave to SQLite DB on any edit
  const currentSig = doc
    ? JSON.stringify({
        title: doc.title,
        seriesId: String(doc.series || doc.template || "11"),
        activeTab: doc.activeTab || "resume",
        content: doc.content,
        settings: doc.settings || {},
        visibility: doc.visibility || {},
        headerFooter,
        customLabels,
      })
    : "";

  const flushAutosave = useCallback(async (opts?: { keepalive?: boolean }) => {
    const pending = pendingSaveRef.current;
    if (!pending) return;
    if (pending.sig === lastSavedSigRef.current && !isSavingRef.current) {
      pendingSaveRef.current = null;
      setSaveState((prev) => (prev === "saving" ? "saved" : prev));
      return;
    }

    // Never abort an in-flight DB commit; let it finish updating serverUpdatedAtRef, then drain latest pending state
    if (!opts?.keepalive && isSavingRef.current) {
      return;
    }

    if (retryTimerRef.current) {
      clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }

    if (!opts?.keepalive) isSavingRef.current = true;
    const seq = ++saveSeqRef.current;
    setSaveState("saving");
    let shouldDrain = false;

    try {
      const saved = await apiPatchDocument(
        pending.docId,
        {
          ...pending.payload,
          ...(serverUpdatedAtRef.current ? { expectedUpdatedAt: serverUpdatedAtRef.current } : {}),
        },
        { keepalive: opts?.keepalive }
      );
      if (saved?.updatedAt) serverUpdatedAtRef.current = saved.updatedAt;
      if (!editedTelemetrySentRef.current.has(pending.docId)) {
        editedTelemetrySentRef.current.add(pending.docId);
        try {
          const key = `fnv_edited_${pending.docId}`;
          if (!window.sessionStorage.getItem(key)) {
            window.sessionStorage.setItem(key, "1");
            const payload = JSON.stringify({ event: "resume_edited", meta: { seriesId: pending.payload.seriesId || "11" } });
            if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
              navigator.sendBeacon("/api/telemetry/event", new Blob([payload], { type: "application/json" }));
            } else {
              fetch("/api/telemetry/event", { method: "POST", headers: { "Content-Type": "application/json" }, body: payload, keepalive: true }).catch(() => {});
            }
          }
        } catch {
          // ignore telemetry/storage errors
        }
      }
      lastSyncedSnapshotRef.current = {
        title: pending.payload.title,
        seriesId: pending.payload.seriesId,
        activeTab: pending.payload.activeTab,
        content: JSON.parse(JSON.stringify(pending.payload.content || {})),
        settings: JSON.parse(JSON.stringify(pending.payload.settings || {})),
        visibility: JSON.parse(JSON.stringify(pending.payload.visibility || {})),
      };
      lastSavedSigRef.current = pending.sig;
      if (pendingSaveRef.current?.sig === pending.sig) {
        pendingSaveRef.current = null;
        if (seq === saveSeqRef.current) {
          retryAttemptRef.current = 0;
          setSaveState("saved");
        }
      } else if (pendingSaveRef.current) {
        shouldDrain = true;
      }
    } catch (err: any) {
      if (err?.name === "AbortError") return;
      if (err?.status === 409) {
        const remoteDoc = err?.serverDocument;
        if (remoteDoc && !opts?.keepalive) {
          try {
            const base = lastSyncedSnapshotRef.current || {};
            let hasTrueConflict = false;
            const isPlainObject = (v: any): v is Record<string, any> =>
              Boolean(v) && typeof v === "object" && !Array.isArray(v);
            const eqJson = (a: any, b: any) => JSON.stringify(a) === JSON.stringify(b);

            const mergeArray = (bArr: any[], rArr: any[], lArr: any[]): any[] => {
              const isObjWithId = (arr: any[]) =>
                arr.length > 0 &&
                arr.every((x) => isPlainObject(x) && typeof x.id === "string" && x.id.length > 0);

              if (
                (bArr.length === 0 || isObjWithId(bArr)) &&
                (rArr.length === 0 || isObjWithId(rArr)) &&
                (lArr.length === 0 || isObjWithId(lArr)) &&
                (isObjWithId(rArr) || isObjWithId(lArr))
              ) {
                const bMap = new Map<string, any>(bArr.map((x) => [x.id, x]));
                const lMap = new Map<string, any>(lArr.map((x) => [x.id, x]));
                const merged: any[] = [];
                const seen = new Set<string>();

                for (const rItem of rArr) {
                  const id = rItem.id;
                  seen.add(id);
                  const bItem = bMap.get(id);
                  const lItem = lMap.get(id);
                  if (lItem !== undefined) {
                    merged.push(merge3Way(bItem, rItem, lItem));
                  } else if (bItem !== undefined) {
                    if (!eqJson(rItem, bItem)) merged.push(rItem);
                  } else {
                    merged.push(rItem);
                  }
                }

                for (const lItem of lArr) {
                  const id = lItem.id;
                  if (seen.has(id)) continue;
                  const bItem = bMap.get(id);
                  if (bItem === undefined) {
                    merged.push(lItem);
                  } else if (!eqJson(lItem, bItem)) {
                    merged.push(lItem);
                  }
                }
                return merged;
              }

              const isPrimArr = (arr: any[]) =>
                arr.every((x) => x === null || (typeof x !== "object" && typeof x !== "function"));
              if (isPrimArr(bArr) && isPrimArr(rArr) && isPrimArr(lArr)) {
                if (bArr.length === rArr.length && rArr.length === lArr.length) {
                  return rArr.map((rVal, idx) => {
                    const localChanged = !eqJson(lArr[idx], bArr[idx]);
                    const remoteChanged = !eqJson(rVal, bArr[idx]);
                    if (localChanged && remoteChanged && !eqJson(lArr[idx], rVal)) {
                      hasTrueConflict = true;
                      return rVal;
                    }
                    return localChanged ? lArr[idx] : rVal;
                  });
                }
                const lSet = new Set(lArr);
                const bSet = new Set(bArr);
                const removedByLocal = new Set(bArr.filter((x) => !lSet.has(x)));
                const addedByLocal = lArr.filter((x) => !bSet.has(x));
                const out = rArr.filter((x) => !removedByLocal.has(x));
                for (const item of addedByLocal) {
                  if (!out.includes(item)) out.push(item);
                }
                return out;
              }

              const maxLen = Math.max(rArr.length, lArr.length);
              const out: any[] = [];
              for (let i = 0; i < maxLen; i++) {
                const hasR = i < rArr.length;
                const hasL = i < lArr.length;
                const hasB = i < bArr.length;
                if (hasR && hasL) {
                  out.push(merge3Way(hasB ? bArr[i] : undefined, rArr[i], lArr[i]));
                } else if (hasR && !hasL) {
                  if (!hasB) out.push(rArr[i]);
                } else if (!hasR && hasL) {
                  if (!hasB) out.push(lArr[i]);
                }
              }
              return out;
            };

            const merge3Way = (b: any, r: any, l: any): any => {
              if (eqJson(l, r)) return r;
              if (eqJson(l, b)) return r;
              if (eqJson(r, b)) return l;
              if (Array.isArray(r) && Array.isArray(l)) {
                return mergeArray(Array.isArray(b) ? b : [], r, l);
              }
              if (isPlainObject(r) && isPlainObject(l)) {
                const bObj = isPlainObject(b) ? b : {};
                const out: Record<string, any> = {};
                const keys = new Set([...Object.keys(r), ...Object.keys(l)]);
                for (const k of keys) {
                  if (!(k in l)) {
                    if (!(k in bObj)) out[k] = r[k];
                  } else if (!(k in r)) {
                    if (!(k in bObj) || !eqJson(l[k], bObj[k])) out[k] = l[k];
                  } else {
                    out[k] = merge3Way(bObj[k], r[k], l[k]);
                  }
                }
                return out;
              }
              // Both tabs modified the exact same scalar field to different values -> true conflict!
              hasTrueConflict = true;
              return r;
            };

            const mergeScalarField = (bVal: any, rVal: any, lVal: any) => {
              if (eqJson(lVal, rVal)) return rVal ?? lVal;
              if (eqJson(lVal, bVal)) return rVal ?? lVal;
              if (eqJson(rVal, bVal)) return lVal;
              hasTrueConflict = true;
              return rVal ?? lVal;
            };

            const mergedContent = merge3Way(base.content || {}, remoteDoc.content || {}, pending.payload.content || {});
            const mergedSettings = merge3Way(base.settings || {}, remoteDoc.settings || {}, pending.payload.settings || {});
            const mergedVisibility = merge3Way(base.visibility || {}, remoteDoc.visibility || {}, pending.payload.visibility || {});
            const mergedTitle = mergeScalarField(base.title, remoteDoc.title, pending.payload.title);
            const mergedSeries = mergeScalarField(base.seriesId, remoteDoc.seriesId, pending.payload.seriesId);
            const mergedTab = mergeScalarField(base.activeTab, remoteDoc.activeTab, pending.payload.activeTab);

            if (hasTrueConflict) {
              // Abort auto-merge so we NEVER silently overwrite another tab's conflicting edit
              pendingSaveRef.current = null;
              setSaveState("conflict");
              toast.error("Updated in another tab. Refresh to avoid overwriting newer edits.", {
                id: "doc-conflict",
              });
              return;
            }

            const mergedPayload: Record<string, any> = {
              ...pending.payload,
              title: mergedTitle,
              seriesId: mergedSeries,
              activeTab: mergedTab,
              content: mergedContent,
              settings: mergedSettings,
              visibility: mergedVisibility,
            };

            const retried = await apiPatchDocument(pending.docId, {
              ...mergedPayload,
              ...(remoteDoc.updatedAt ? { expectedUpdatedAt: remoteDoc.updatedAt } : {}),
            });
            if (retried?.updatedAt) serverUpdatedAtRef.current = retried.updatedAt;
            lastSyncedSnapshotRef.current = {
              title: mergedTitle,
              seriesId: mergedSeries,
              activeTab: mergedTab,
              content: JSON.parse(JSON.stringify(mergedContent)),
              settings: JSON.parse(JSON.stringify(mergedSettings)),
              visibility: JSON.parse(JSON.stringify(mergedVisibility)),
            };
            lastSavedSigRef.current = JSON.stringify({
              title: mergedTitle,
              seriesId: mergedSeries,
              activeTab: mergedTab,
              content: mergedContent,
              settings: mergedSettings,
              visibility: mergedVisibility,
              headerFooter: mergedPayload.headerFooter,
              customLabels: mergedPayload.customLabels,
            });
            pendingSaveRef.current = null;
            updateDocRef.current(pending.docId, {
              title: mergedTitle,
              series: mergedSeries,
              template: mergedSeries,
              activeTab: mergedTab,
              content: mergedContent as any,
              settings: mergedSettings as any,
              visibility: mergedVisibility as any,
            });
            retryAttemptRef.current = 0;
            setSaveState("saved");
            return;
          } catch (mergeErr) {
            console.warn("[editor] auto-merge retry failed:", mergeErr);
          }
        }
        setSaveState("conflict");
        toast.error("Updated in another tab. Refresh to avoid overwriting newer edits.", {
          id: "doc-conflict",
        });
        return;
      }
      const errStatus = Number((err as any)?.status || 0);
      if (errStatus === 401 || errStatus === 403 || errStatus === 404) {
        try {
          const meRes = await fetch("/api/auth/me", { cache: "no-store" });
          const meData = await meRes.json().catch(() => null);
          if (!meData?.user) {
            setSaveState("offline");
            toast.error("Your session expired. Sign in again to save your latest edits.", {
              id: "session-expired",
              duration: 10000,
            });
            return;
          }
        } catch {}
      }
      if (errStatus === 400 || errStatus === 413) {
        setSaveState("offline");
        toast.error((err as any)?.message || "Could not save: content limit exceeded.", {
          id: "doc-validation-error",
        });
        return;
      }
      setSaveState("offline");
      const delay = Math.min(15000, 2000 * Math.pow(2, retryAttemptRef.current++));
      retryTimerRef.current = setTimeout(() => {
        flushAutosave();
      }, delay);
    } finally {
      if (!opts?.keepalive) {
        isSavingRef.current = false;
        if (shouldDrain && pendingSaveRef.current && pendingSaveRef.current.sig !== lastSavedSigRef.current) {
          setTimeout(() => {
            flushAutosave();
          }, 40);
        }
      }
    }
  }, []);

  useEffect(() => {
    const onOffline = () => {
      setSaveState("offline");
    };
    const onOnline = () => {
      retryAttemptRef.current = 0;
      if (retryTimerRef.current) {
        clearTimeout(retryTimerRef.current);
        retryTimerRef.current = null;
      }
      if (pendingSaveRef.current && pendingSaveRef.current.sig !== lastSavedSigRef.current) {
        flushAutosave();
      } else {
        setSaveState("saved");
      }
    };
    window.addEventListener("offline", onOffline);
    window.addEventListener("online", onOnline);
    return () => {
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("online", onOnline);
    };
  }, [flushAutosave]);

  useEffect(() => {
    if (!doc?.id || hydratedDocRef.current !== doc.id) return;
    if (!currentSig) return;
    if (currentSig === lastSavedSigRef.current && !isSavingRef.current) {
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      if (retryTimerRef.current) {
        clearTimeout(retryTimerRef.current);
        retryTimerRef.current = null;
      }
      pendingSaveRef.current = null;
      setSaveState((prev) => (prev === "saving" ? "saved" : prev));
      return;
    }

    pendingSaveRef.current = {
      docId: doc.id,
      sig: currentSig,
      payload: {
        title: doc.title,
        seriesId: String(doc.series || doc.template || "11"),
        activeTab: doc.activeTab || "resume",
        language: doc.language || "English",
        accent: doc.accent || defaultSeriesAccent(sId),
        font: doc.font || "Merriweather",
        score: calculateDocScore(doc.content).score,
        targetJobTitle: doc.tailoredJobTitle || null,
        targetCompany: doc.tailoredCompany || null,
        targetJd: doc.tailoredJd || null,
        content: doc.content,
        settings: doc.settings || {},
        visibility: doc.visibility || {},
        sectionOrder: doc.sectionOrder || [],
        headerFooter,
        customLabels,
      },
    };

    setSaveState("saving");
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);

    saveTimerRef.current = setTimeout(() => {
      flushAutosave();
    }, 650);

    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, [currentSig, doc?.id, hydratedTick, flushAutosave]);

  useEffect(() => {
    const onOnline = () => {
      if (pendingSaveRef.current) {
        retryAttemptRef.current = 0;
        flushAutosave();
      }
    };
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (pendingSaveRef.current && pendingSaveRef.current.sig !== lastSavedSigRef.current) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    const onPageHide = () => {
      if (pendingSaveRef.current && pendingSaveRef.current.sig !== lastSavedSigRef.current) {
        flushAutosave({ keepalive: true });
      }
    };
    window.addEventListener("online", onOnline);
    window.addEventListener("beforeunload", onBeforeUnload);
    window.addEventListener("pagehide", onPageHide);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("beforeunload", onBeforeUnload);
      window.removeEventListener("pagehide", onPageHide);
      if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
    };
  }, [flushAutosave]);

  // 3. Live 28-point analysis for topbar issue badge & "What ATS Sees" view
  useEffect(() => {
    if (!doc?.id) return;
    let cancelled = false;
    const t = setTimeout(async () => {
      try {
        const rep = await apiAnalyzeResume({
          content: doc.content,
          seriesId: String(doc.series || doc.template || "11"),
          settings: doc.settings || {},
        });
        if (!cancelled) setLiveAnalysis(rep);
      } catch (err) { console.warn("[editor]", err); }
    }, 350);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [currentSig, doc?.id]);

  // 3b. Instant <1ms deterministic 26-criteria checklist (100ms debounced to match ResumeScoreChecklist 1:1)
  const [liveChecklist, setLiveChecklist] = useState<ResumeScoreChecklistReport>(() =>
    evaluateResumeScoreChecklist({
      content: (doc?.content || {}) as unknown as Partial<ResumeContent>,
      seriesId: String(doc?.series || doc?.template || "11"),
    })
  );
  const checklistDocIdRef = useRef<string | undefined>(doc?.id);

  useEffect(() => {
    const nextSeriesId = String(doc?.series || doc?.template || "11");
    const runEval = () =>
      setLiveChecklist(
        evaluateResumeScoreChecklist({
          content: (doc?.content || {}) as unknown as Partial<ResumeContent>,
          seriesId: nextSeriesId,
        })
      );
    if (checklistDocIdRef.current !== doc?.id) {
      checklistDocIdRef.current = doc?.id;
      runEval();
      return;
    }
    const timer = window.setTimeout(runEval, 100);
    return () => window.clearTimeout(timer);
  }, [doc?.id, doc?.content, doc?.series, doc?.template]);

  // Capture immutable snapshots for direct left-form updateDoc edits (Dual-Sync Undo/Redo parity)
  useEffect(() => {
    if (!doc?.id || !doc?.content) return;
    if (prevContentRef.current.docId !== doc.id || !prevContentRef.current.content) {
      prevContentRef.current = { docId: doc.id, content: cloneContent(doc.content) };
      setUndoStack([]);
      setRedoStack([]);
      return;
    }
    if (skipNextUndoCaptureRef.current) {
      skipNextUndoCaptureRef.current = false;
      prevContentRef.current = { docId: doc.id, content: cloneContent(doc.content) };
      return;
    }
    const prevSnap = prevContentRef.current.content;
    if (JSON.stringify(prevSnap) !== JSON.stringify(doc.content)) {
      setUndoStack((prev) => [prevSnap, ...prev.slice(0, 39)]);
      setRedoStack([]);
      prevContentRef.current = { docId: doc.id, content: cloneContent(doc.content) };
    }
  }, [doc?.id, doc?.content, cloneContent]);

  if (!doc) {
    return (
      <div className="py-20 text-center text-sm text-muted-foreground">
        Document not found.{" "}
        <button onClick={() => router.push("/documents")} className="text-primary underline">
          Return to Documents
        </button>
      </div>
    );
  }

  const sId = String(doc.series || doc.template || "11");
  const tplMeta = TEMPLATE_CATALOG.find((t) => t.id === sId) || TEMPLATE_CATALOG[0];
  const calc = calculateDocScore(doc.content);

  const handlePatchContent = (nextContentOrPatch: any) => {
    if (nextContentOrPatch && nextContentOrPatch.__settings) {
      updateDoc(doc.id, { settings: nextContentOrPatch.__settings });
      return;
    }
    if (nextContentOrPatch && nextContentOrPatch.__visibility) {
      updateDoc(doc.id, { visibility: nextContentOrPatch.__visibility });
      return;
    }
    skipNextUndoCaptureRef.current = true;
    setUndoStack((prev) => [cloneContent(doc.content), ...prev.slice(0, 39)]);
    setRedoStack([]);
    prevContentRef.current = { docId: doc.id, content: cloneContent(nextContentOrPatch) };
    updateDoc(doc.id, { content: nextContentOrPatch });
  };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const [prev, ...rest] = undoStack;
    skipNextUndoCaptureRef.current = true;
    setRedoStack((r) => [cloneContent(doc.content), ...r.slice(0, 39)]);
    setUndoStack(rest);
    const restored = cloneContent(prev);
    prevContentRef.current = { docId: doc.id, content: restored };
    updateDoc(doc.id, { content: restored });
    toast.success("Undid last change");
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const [next, ...rest] = redoStack;
    skipNextUndoCaptureRef.current = true;
    setUndoStack((u) => [cloneContent(doc.content), ...u.slice(0, 39)]);
    setRedoStack(rest);
    const restored = cloneContent(next);
    prevContentRef.current = { docId: doc.id, content: restored };
    updateDoc(doc.id, { content: restored });
    toast.success("Redid change");
  };

  undoHandlerRef.current = handleUndo;
  redoHandlerRef.current = handleRedo;

  const openHistoryModal = async () => {
    setHistoryOpen(true);
    setLoadingVersions(true);
    try {
      const list = await apiListVersions(doc.id);
      setDbVersions(list);
    } catch {
      toast.error("Could not load version history from database");
    } finally {
      setLoadingVersions(false);
    }
  };

  const handleSaveSnapshot = async () => {
    try {
      // Flush latest state before snapshotting
      const savedSnap = await apiPatchDocument(doc.id, {
        title: doc.title,
        seriesId: sId,
        content: doc.content,
        settings: doc.settings || {},
        visibility: doc.visibility || {},
        headerFooter,
        customLabels,
      });
      if (savedSnap?.updatedAt) serverUpdatedAtRef.current = savedSnap.updatedAt;
      const label =
        snapshotLabel.trim() ||
        `Manual Snapshot (${new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })})`;
      const created = await apiCreateVersion(doc.id, label, "manual");
      setDbVersions((prev) => [created, ...prev]);
      setSnapshotLabel("");
      toast.success("Snapshot saved to database");
    } catch {
      toast.error("Failed to save snapshot");
    }
  };

  const handleRestoreSnapshot = async (versionId: string) => {
    try {
      // Cancel queued autosave before restoring so stale edits never overwrite the restored version
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      if (retryTimerRef.current) {
        clearTimeout(retryTimerRef.current);
        retryTimerRef.current = null;
      }
      pendingSaveRef.current = null;
      const restored = await apiRestoreVersion(doc.id, versionId);
      if ((restored as any)?.updatedAt) serverUpdatedAtRef.current = (restored as any).updatedAt;
      lastSavedSigRef.current = JSON.stringify({
        title: restored.title,
        seriesId: restored.seriesId,
        activeTab: restored.activeTab,
        content: restored.content,
        settings: restored.settings,
        visibility: restored.visibility,
      });
      updateDoc(doc.id, {
        series: restored.seriesId,
        template: restored.seriesId,
        content: restored.content,
        settings: restored.settings,
        visibility: restored.visibility,
      });
      if (Array.isArray(restored.versions)) {
        setDbVersions(restored.versions);
      }
      setHistoryOpen(false);
      lastSyncedSnapshotRef.current = {
        title: restored.title,
        seriesId: restored.seriesId,
        activeTab: restored.activeTab,
        content: restored.content,
        settings: restored.settings,
        visibility: restored.visibility,
      };
      setSaveState("saved");
      toast.success("Version restored (previous state auto-backed up)");
    } catch (err: any) {
      if (err instanceof PaywallError) {
        setPaywallInfo(err.info);
        setPaywallOpen(true);
      } else {
        toast.error(err?.message || "Failed to restore version");
      }
    }
  };

  const openMasterModal = async () => {
    setMasterOpen(true);
    setMasterBusy(true);
    try {
      const mp = await apiGetMasterProfile();
      setMasterProfile(mp);
    } catch {
      toast.error("Could not load Master Profile");
    } finally {
      setMasterBusy(false);
    }
  };

  const handleSaveToMaster = async () => {
    setMasterBusy(true);
    try {
      const c = doc.content;
      const saved = await apiSaveMasterProfile({
        contact: {
          name: c.name,
          role: c.role,
          email: c.email,
          phone: c.phone,
          location: c.location,
          linkedin: c.linkedin,
          website: c.website,
        },
        summary: c.summary || "",
        experience: c.experience || [],
        education: c.education || [],
        skills: c.skills || [],
        technicalSkills: c.technicalSkills || [],
        certifications: c.certifications || [],
        courses: c.courses || [],
        awards: c.awards || [],
        volunteering: c.volunteering || [],
        memberships: c.memberships || [],
        references: c.references || [],
      });
      setMasterProfile(saved);
      toast.success("Saved current resume into Master Profile");
    } catch {
      toast.error("Failed to save Master Profile");
    } finally {
      setMasterBusy(false);
    }
  };

  const handleSyncContactToAll = async () => {
    setMasterBusy(true);
    try {
      const c = doc.content;
      const res = await apiSyncContactToAll({
        name: c.name,
        role: c.role,
        email: c.email,
        phone: c.phone,
        location: c.location,
        linkedin: c.linkedin,
        website: c.website,
      });
      toast.success(`Contact info synced across ${res.updatedCount} saved resume(s)`);
    } catch {
      toast.error("Failed to sync contact info");
    } finally {
      setMasterBusy(false);
    }
  };

  const handlePullFromMaster = () => {
    if (!masterProfile) return;
    const mc = masterProfile.contact || {};
    const nextContent: Content = {
      ...doc.content,
      name: mc.name || doc.content.name,
      role: mc.role || doc.content.role,
      email: mc.email || doc.content.email,
      phone: mc.phone || doc.content.phone,
      location: mc.location || doc.content.location,
      linkedin: mc.linkedin || doc.content.linkedin,
      website: mc.website || doc.content.website,
      summary: masterProfile.summary || doc.content.summary,
      experience:
        masterProfile.experience.length > 0 ? masterProfile.experience : doc.content.experience,
      education:
        masterProfile.education.length > 0 ? masterProfile.education : doc.content.education,
      skills: masterProfile.skills.length > 0 ? masterProfile.skills : doc.content.skills,
      technicalSkills:
        masterProfile.technicalSkills.length > 0
          ? masterProfile.technicalSkills
          : doc.content.technicalSkills,
      certifications:
        masterProfile.certifications.length > 0
          ? masterProfile.certifications
          : doc.content.certifications,
      courses: masterProfile.courses.length > 0 ? masterProfile.courses : doc.content.courses,
      awards: masterProfile.awards.length > 0 ? masterProfile.awards : doc.content.awards,
      volunteering:
        masterProfile.volunteering.length > 0
          ? masterProfile.volunteering
          : doc.content.volunteering,
      memberships:
        masterProfile.memberships.length > 0
          ? masterProfile.memberships
          : doc.content.memberships,
      references:
        masterProfile.references.length > 0 ? masterProfile.references : doc.content.references,
    };
    handlePatchContent(nextContent);
    setMasterOpen(false);
    toast.success("Master Profile applied to current resume");
  };

  const flushSaveBeforeExternal = async () => {
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    try {
      const savedExt = await apiUpsertDocument({
        id: doc.id,
        type: doc.type || "resume",
        title: doc.title || "Untitled Resume",
        seriesId: sId,
        activeTab: doc.activeTab || "resume",
        language: doc.language || "English",
        accent: doc.accent || defaultSeriesAccent(sId),
        font: doc.font || "Merriweather",
        score: calculateDocScore(doc.content).score,
        pinned: Boolean(doc.pinned),
        label: doc.label || null,
        targetJobTitle: doc.tailoredJobTitle || null,
        targetCompany: doc.tailoredCompany || null,
        targetJd: doc.tailoredJd || null,
        content: doc.content,
        settings: doc.settings || {},
        visibility: doc.visibility || {},
        sectionOrder: doc.sectionOrder || [],
        headerFooter,
        customLabels,
      });
      if (savedExt?.updatedAt) serverUpdatedAtRef.current = savedExt.updatedAt;
      lastSavedSigRef.current = currentSig;
      pendingSaveRef.current = null;
      setSaveState("saved");
    } catch (err) {
      console.warn("[editor] pre-export sync failed:", err);
    }
  };

  const handlePrintVectorPdf = async (mode: "resume" | "cover" | "references" | "combined" = "resume", overrideContent?: Content, opts?: { overrideSeriesId?: string; fileName?: string }) => {
    setExportBusy(`pdf-${mode}`);
    setExportStatusMsg("Preparing your print-ready PDF\u2026");
    dispatchEditorLiveJob({ id: "editor-export", status: "running", title: "Exporting PDF\u2026", progressLabel: "Preparing", percent: 35 });
    try {
      await flushSaveBeforeExternal();
      const pageSize = (String(doc.settings?.pageSize || "A4").toLowerCase() === "letter" ? "Letter" : "A4") as "A4" | "Letter";
      const pageCount = (Math.min(3, Math.max(1, Number(doc.settings?.pageCount) || 1))) as 1 | 2 | 3;
      await apiDownloadVectorPdf(
        {
          documentId: doc.id,
          seriesId: opts?.overrideSeriesId || sId,
          mode,
          pageSize,
          pageCount,
          fileName: opts?.fileName || doc.content.name || doc.title,
          accent: doc.accent || defaultSeriesAccent(sId),
          font: doc.font || "Merriweather",
          language: doc.language || "English",
          content: filterExportableReferences(overrideContent || doc.content),
          settings: doc.settings || {},
          visibility: doc.visibility || {},
          sectionOrder: doc.sectionOrder || [],
          customLabels,
          headerFooter,
        },
        {
          onStatus: (msg) => {
            setExportStatusMsg(msg);
            dispatchEditorLiveJob({ id: "editor-export", status: "running", title: "Exporting PDF\u2026", progressLabel: msg, percent: 72 });
          },
        }
      );
      setExportOpen(false);
      dispatchEditorLiveJob({ id: "editor-export", status: "done", title: "PDF downloaded", progressLabel: "Ready" });
      const dlStamp = `Downloaded ${new Date().toLocaleDateString("en-US", { month: "short", day: "numeric" })}`;
      apiCreateVersion(doc.id, dlStamp, "manual").catch(() => {});
      const usedSeries = opts?.overrideSeriesId || sId;
      setExportDone({
        fileName: `${(opts?.fileName || doc.content.name || doc.title || "Resume").replace(/\s+/g, "-")}.pdf`,
        format: "PDF",
        pageCount,
        pageSize,
        isFree: !proSeriesIds.includes(usedSeries),
        versionLabel: dlStamp,
        companyName: doc.tailoredCompany || hydratedTargetJob.company,
      });
      toast.success(
        mode === "combined"
          ? "Vector PDF (Resume + Cover Letter) downloaded!"
          : "High-resolution 1:1 Vector PDF downloaded!"
      );
    } catch (err: any) {
      if (err instanceof PaywallError) {
        setPaywallInfo(err.info);
        setPaywallOpen(true);
      } else if (String(err?.message || "").includes("PRO") || String(err?.message || "").includes("Pro")) {
        toast.error(err.message);
      } else {
        try {
          const snapPayload = JSON.stringify(
            { ...doc, customLabels, headerFooter, series: sId, seriesId: sId, template: sId, _snapAt: Date.now() },
            (_k, v) => (typeof v === "string" && v.startsWith("data:image/") ? "" : v)
          );
          if (snapPayload.length <= 500_000) {
            localStorage.setItem(`farnavi_print_snapshot_${doc.id}`, snapPayload);
          }
        } catch {
          try {
            for (let i = localStorage.length - 1; i >= 0; i--) {
              const k = localStorage.key(i);
              if (k && k.startsWith("farnavi_print_snapshot_")) localStorage.removeItem(k);
            }
          } catch {}
        }
        const printUrl = `/print/${encodeURIComponent(doc.id)}?mode=${mode}&series=${encodeURIComponent(sId)}&autoprint=1`;
        window.open(printUrl, "_blank");
        toast.info("Opened Vector PDF print view");
      }
    } finally {
      setExportBusy(null);
      setExportStatusMsg("");
    }
  };

  const handleExportLiveDocx = async (
    kind: "resume" | "cover" | "references" = "resume",
    mode: "visual" | "ats" = "visual",
    overrideContent?: Content
  ) => {
    setExportBusy(`docx-${mode}-${kind}`);
    try {
      await apiDownloadInjectedDocx({
        seriesId: sId,
        kind,
        mode,
        accent: doc.accent || defaultSeriesAccent(sId),
        font: doc.font || "Calibri",
        pageSize: (String(doc.settings?.pageSize || "A4").toLowerCase() === "letter" ? "Letter" : "A4") as "A4" | "Letter",
        pageCount: (Math.min(3, Math.max(1, Number(doc.settings?.pageCount) || 1))) as 1 | 2 | 3,
        fileName: doc.content.name || doc.title,
        content: filterExportableReferences(overrideContent || doc.content),
        visibility: doc.visibility || {},
        sectionOrder: doc.sectionOrder || [],
        customLabels,
      });
      toast.success(
        mode === "ats"
          ? "ATS-Safe Word (.docx) downloaded \u2014 0 Tables, 0 TextBoxes, 100% machine-readable"
          : `Live-injected Word (.docx) downloaded using original ${tplMeta.name} template`
      );
    } catch (err: any) {
      if (err instanceof PaywallError) {
        setPaywallInfo(err.info);
        setPaywallOpen(true);
      } else {
        toast.error(err?.message || "DOCX export failed");
      }
    } finally {
      setExportBusy(null);
    }
  };

  const handleExportZipBundle = async () => {
    setExportBusy("zip");
    try {
      await apiDownloadZipBundle({
        seriesId: sId,
        pageSize: (String(doc.settings?.pageSize || "A4").toLowerCase() === "letter" ? "Letter" : "A4") as "A4" | "Letter",
        pageCount: (Math.min(3, Math.max(1, Number(doc.settings?.pageCount) || 1))) as 1 | 2 | 3,
        fileName: doc.content.name || doc.title,
        content: filterExportableReferences(doc.content),
        visibility: doc.visibility || {},
        sectionOrder: doc.sectionOrder || [],
        customLabels,
      });
      toast.success("Complete Application Package (.zip) downloaded");
    } catch (err: any) {
      if (err instanceof PaywallError) {
        setPaywallInfo(err.info);
        setPaywallOpen(true);
      } else {
        toast.error(err?.message || "ZIP export failed");
      }
    } finally {
      setExportBusy(null);
    }
  };

  const handleExportTxt = async () => {
    setExportBusy("txt");
    try {
      await apiDownloadTxt({
        fileName: doc.content.name || doc.title,
        content: filterExportableReferences(doc.content),
        visibility: doc.visibility || {},
        sectionOrder: doc.sectionOrder || [],
        customLabels,
      });
      toast.success("ATS Plain-Text (.txt) downloaded");
    } catch {
      toast.error("TXT export failed");
    } finally {
      setExportBusy(null);
    }
  };

  const openShareModal = async () => {
    setShareOpen(true);
    setShareBusy(true);
    try {
      await flushSaveBeforeExternal();
      const existing = await apiGetShareLink(doc.id);
      if (existing) {
        setShareLink(existing);
      } else {
        const created = await apiUpsertShareLink(doc.id, { active: true, showContact: false });
        setShareLink(created);
      }
    } catch (err: any) {
      toast.error(err?.message || "Could not load share link");
    } finally {
      setShareBusy(false);
    }
  };

  if (doc.type === "website") {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between rounded-2xl border border-border bg-card px-4 py-3">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => router.push("/documents")}>
              <ArrowLeft className="h-4 w-4" />
            </Button>
            <Input
              value={(doc.title || "").replace(/^Series\s+\d+\s*[\u2014\u2013\-\u00b7]+\s*/i, "")}
              onChange={(e) => updateDoc(doc.id, { title: e.target.value })}
              className="h-8 w-64 border-transparent bg-transparent font-medium hover:border-border focus:bg-background"
            />
          </div>
          <Button onClick={() => router.push(`/cv/${doc.slug || doc.id}`)}>
            <ExternalLink className="mr-1.5 h-4 w-4" /> Open Live Portfolio Website
          </Button>
        </div>
        <WebsiteView doc={doc} compact />
      </div>
    );
  }

  const switchActiveDoc = useCallback(
    (nextDoc: "resume" | "cover" | "references") => {
      updateDoc(doc.id, { activeTab: nextDoc });
      try {
        const u = new URL(window.location.href);
        u.searchParams.set("doc", nextDoc);
        window.history.replaceState(null, "", u.pathname + u.search);
      } catch {}
    },
    [doc.id, updateDoc]
  );

  const activeSheetTab: "resume" | "cover" | "references" =
    doc.activeTab === "cover" || doc.activeTab === "references" ? doc.activeTab : "resume";

  const previewDocForCanvas: Doc =
    tailorPreview && tailorViewMode === "after"
      ? { ...doc, content: buildTailoredPreviewContent(doc.content, tailorPreview.proposals) }
      : doc;

  const pageSizeLabel =
    String(doc.settings?.pageSize || "A4").toLowerCase() === "letter"
      ? "US LETTER · 8.5 × 11 IN"
      : "A4 · 210 × 297 MM";
  const maxPagesForSeries = ["11", "12", "14"].includes(sId) ? 2 : 3;
  const activePageSize: "A4" | "Letter" =
    String(doc.settings?.pageSize || "A4").toLowerCase() === "letter" ? "Letter" : "A4";
  const totalPages = Math.min(
    maxPagesForSeries,
    Math.max(1, Number(doc.settings?.pageCount) || 1)
  );
  const sheetMetaLabel =
    activeSheetTab === "cover"
      ? "COVER LETTER"
      : activeSheetTab === "references"
        ? "REFERENCES"
        : `PAGE 1 OF ${totalPages}`;

  const handleRunAutoFit = async (targetOverride?: 1 | 2 | 3) => {
    const goalPages = (targetOverride ?? totalPages) as 1 | 2 | 3;
    const prevSettings = { ...(doc.settings || {}) };
    setAutoFitBusy(true);
    dispatchEditorLiveJob({
      id: "editor-autofit",
      status: "running",
      title: `Fitting to ${goalPages} ${goalPages === 1 ? "page" : "pages"}\u2026`,
      progressLabel: `${goalPages}p`,
      percent: 55,
    });
    try {
      const res = await apiSmartAutoFit({
        content: doc.content,
        seriesId: sId,
        pageSize: activePageSize,
        targetPages: goalPages,
      });
      const safeFont = Math.max(MIN_SAFE_FONT_PT, Number(res.settings?.fontSize) || 10);
      const nextSettings = {
        ...(doc.settings || {}),
        ...res.settings,
        pageCount: goalPages,
        fontSize: safeFont,
      };
      updateDoc(doc.id, {
        activeTab: "resume",
        settings: nextSettings as any,
      });
      const spacingLabel =
        (nextSettings.sectionSpacing ?? 14) <= 11
          ? "spacing compact"
          : (nextSettings.sectionSpacing ?? 14) >= 16
            ? "spacing airy"
            : "spacing balanced";
      setFitChangeCard({
        detail: `${spacingLabel}, text ${safeFont} pt`,
        prevSettings,
      });
      dispatchEditorLiveJob({
        id: "editor-autofit",
        status: "done",
        title: `Fitted to ${goalPages} ${goalPages === 1 ? "page" : "pages"}`,
        progressLabel: `${safeFont} pt`,
      });
    } catch {
      toast.error("Auto-Fit failed");
    } finally {
      setAutoFitBusy(false);
    }
  };

  const handleAcceptAndSaveTailoredCopy = async () => {
    if (!tailorPreview) return;
    const tailoredContent = buildTailoredPreviewContent(doc.content, tailorPreview.proposals);
    const cleanBase = (doc.title || "Resume").replace(/^Series\s+\d+\s*[—\-·]\s*/i, "");
    const copyTitle = tailorPreview.company
      ? `${tailorPreview.company} · ${tailorPreview.jobTitle || cleanBase}`
      : `${cleanBase} (Tailored)`;

    const res = await createDocOnServer("tailored", copyTitle, {
      series: sId,
      template: sId,
      content: tailoredContent,
      settings: doc.settings,
      visibility: doc.visibility,
      tailoredJobTitle: tailorPreview.jobTitle,
      tailoredCompany: tailorPreview.company,
      tailoredJd: tailorPreview.jobDescription,
    });
    if (!res.ok) {
      toast.error(res.error || "Could not save tailored copy.");
      return;
    }
    setTailorPreview(null);
    setTailorResetSignal((n) => n + 1);
    toast.success(`Saved tailored copy "${copyTitle}" (original untouched)`);
    router.push(`/editor/${res.doc.id}`);
  };

  const handleRejectAllTailorPreview = () => {
    setTailorPreview(null);
    setTailorResetSignal((n) => n + 1);
    toast.info("Tailor diff rejected — original resume unchanged");
  };

  const coreSectionsOrder = [
    { id: "personal", label: "Personal Details", sub: "Your name, role, and contact details." },
    { id: "summary", label: "Professional Summary", sub: "A focused pitch tailored to your target role." },
    { id: "experience", label: "Experience", sub: "Newest first. Reorder or refine your impact bullets." },
    { id: "education", label: "Education", sub: "Degrees, institutions, and academic highlights." },
    { id: "certifications", label: "Certifications", sub: "Licenses, credentials, and specialized training." },
    { id: "skills", label: "Skills", sub: "Core strengths and technical competencies." },
  ] as const;

  const activeCoreIdx = coreSectionsOrder.findIndex((s) => s.id === activeSection);
  const currentSectionMeta =
    activeCoreIdx >= 0
      ? coreSectionsOrder[activeCoreIdx]
      : activeSection.startsWith("extra:")
        ? {
            id: activeSection,
            label: activeSection.slice(6),
            sub: "Custom section included in your resume.",
          }
        : coreSectionsOrder[0];

  const stepSection = (dir: -1 | 1) => {
    const baseIdx = activeCoreIdx >= 0 ? activeCoreIdx : 0;
    const nextIdx = (baseIdx + dir + coreSectionsOrder.length) % coreSectionsOrder.length;
    setActiveSection(coreSectionsOrder[nextIdx].id);
  };

  const checkTotal = liveChecklist.totalCount;
  const checkPassed = liveChecklist.passedCount;
  const checkToFix = liveChecklist.issueCount;
  const checkRingR = 8.5;
  const checkRingCirc = 2 * Math.PI * checkRingR;
  const checkRingPct = checkTotal > 0 ? Math.min(1, Math.max(0, checkPassed / checkTotal)) : 0;

  const railInitials = (() => {
    const raw = (doc.content?.name || doc.title || "FN").trim();
    const parts = raw.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
    return (parts[0] || "FN").slice(0, 2).toUpperCase();
  })();

  const modeTiles = [
    {
      id: "content" as const,
      shortLabel: "Write",
      ariaLabel: "Write - Content Editor",
      icon: PenLine,
      badge: 0,
    },
    {
      id: "designer" as const,
      shortLabel: "Design",
      ariaLabel: "Design - Designer & Layout",
      icon: Palette,
      badge: 0,
    },
    {
      id: "analyzer" as const,
      shortLabel: "Check",
      ariaLabel:
        checkToFix > 0
          ? `Check - Analyzer & Fix - ${checkToFix} ${checkToFix === 1 ? "issue" : "issues"} to fix`
          : "Check - Analyzer & Fix - All clear",
      icon: ScanSearch,
      badge: checkToFix,
    },
    {
      id: "tailor" as const,
      shortLabel: "Tailor",
      ariaLabel: "Tailor - Job Matcher",
      icon: Target,
      badge: 0,
    },
  ];

  // Lossless template switch reconciliation (toast ONLY when sidebar sections move to main column)
  useEffect(() => {
    if (!prevSeriesForManifestRef.current) {
      prevSeriesForManifestRef.current = sId;
      return;
    }
    const prevId = prevSeriesForManifestRef.current;
    if (prevId === sId) return;
    prevSeriesForManifestRef.current = sId;
    const prevManifest = getTemplateManifest(prevId);
    const nextManifest = getTemplateManifest(sId);
    if (prevManifest.columns === 2 && nextManifest.columns === 1) {
      const movedNames = ["Skills", "Education", ...(doc.content.extras || []).filter((x) => x === "Languages")];
      if (movedNames.length > 0) {
        const label = movedNames.slice(0, 2).join(" & ");
        toast(`${label} moved to the main column in ${nextManifest.name}`, {
          action: {
            label: "Undo",
            onClick: () => updateDoc(doc.id, { series: prevId, template: prevId }),
          },
        });
      }
    }
  }, [sId, doc.id, doc.content.extras, updateDoc]);

  // Panel <-> Canvas sync: highlight active section heading on paper & scroll to it
  useEffect(() => {
    if (studioTab !== "content" || writeView !== "section" || canvasView !== "recruiter") return;
    const host = document.querySelector<HTMLElement>("[data-ed-paper]");
    if (!host) return;
    host.querySelectorAll<HTMLElement>('[data-ed-hl="1"]').forEach((el) => {
      el.removeAttribute("data-ed-hl");
    });
    const keywords: Record<string, string[]> = {
      personal: [(doc.content.name || "").trim().toLowerCase()].filter(Boolean),
      summary: ["summary", "profile", "about"],
      experience: ["experience", "employment", "work history"],
      education: ["education", "academic"],
      skills: ["skills", "expertise", "competencies"],
      certifications: ["certifications", "licenses", "credentials"],
    };
    const targets = activeSection.startsWith("extra:")
      ? [activeSection.slice(6).toLowerCase()]
      : keywords[activeSection] || [];
    if (targets.length === 0) return;

    const nodes = Array.from(host.querySelectorAll<HTMLElement>("h1, h2, h3, h4, div, span, p"));
    const match = nodes.find((el) => {
      if (el.children.length > 2) return false;
      const t = (el.textContent || "").trim().toLowerCase();
      if (!t || t.length > 48) return false;
      return targets.some((k) => t === k || t.includes(k));
    });
    if (match) {
      match.setAttribute("data-ed-hl", "1");
      const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
      match.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "nearest" });
    }
  }, [studioTab, writeView, activeSection, canvasView, doc.content.name]);

  const unfilledBlanks = findUnfilledBlanks(doc.content);
  const blankCount = unfilledBlanks.length;

  const jumpToFirstBlank = () => {
    const first = unfilledBlanks[0];
    if (!first) return;
    setExportOpen(false);
    if (first.section === "cover") {
      updateDoc(doc.id, { activeTab: "cover" });
      return;
    }
    setStudioTab("content");
    if (panelCollapsed) setPanelCollapsed(false);
    setActiveSection(first.section);
    setWriteView("section");
  };

  useEffect(() => { if (studioTab !== "designer" && hoverSeriesId) setHoverSeriesId(null); }, [studioTab, hoverSeriesId]);

  const hoverTplMeta = hoverSeriesId ? TEMPLATE_CATALOG.find((t) => t.id === hoverSeriesId) || null : null;
  const livePageFit = estimateLivePageFit(doc.content, sId, activePageSize, totalPages as 1 | 2 | 3);
  const isFreeSeries = !proSeriesIds.includes(sId);
  const checkPctCss = `${Math.round((checkTotal > 0 ? checkPassed / checkTotal : 0) * 100)}%`;

  return (
    <div className="no-print-shell ed-shell">
      {/* LEFT 76PX TRANSPARENT MODE RAIL (Desktop >= 1024px) */}
      <aside className="ed-rail" aria-label="Studio workspace modes">
        <button
          type="button"
          onClick={() => router.push("/documents")}
          title="Back to Documents"
          aria-label="Farnavi Home"
          className="ed-rmark"
        >
          <FarnaviMonogram alt="" className="h-[28px] w-auto" />
        </button>

        {modeTiles.map((tile) => {
          const active = studioTab === tile.id;
          const Icon = tile.icon;
          return (
            <button
              key={tile.id}
              type="button"
              data-mode={tile.id}
              data-active={active ? "true" : "false"}
              aria-pressed={active}
              aria-label={tile.ariaLabel}
              title={tile.ariaLabel}
              onClick={() => {
                if (tile.id === "content" && studioTab === "content") {
                  setWriteView("root");
                }
                setStudioTab(tile.id);
                if (panelCollapsed) setPanelCollapsed(false);
              }}
              className="ed-rail-tile"
            >
              <Icon strokeWidth={1.7} />
              <span>{tile.shortLabel}</span>
              {tile.id === "analyzer" ? (
                <b
                  data-testid="analyzer-issue-badge"
                  className={cn("ed-rail-badge", tile.badge === 0 && "ed-rail-badge-ok")}
                  title={
                    tile.badge === 0
                      ? "All clear"
                      : `${tile.badge} ${tile.badge === 1 ? "issue" : "issues"} to fix`
                  }
                >
                  {tile.badge}
                </b>
              ) : (
                tile.badge > 0 && <b className="ed-rail-badge">{tile.badge}</b>
              )}
            </button>
          );
        })}

        <div className="ed-rail-bot">
          <button
            type="button"
            onClick={() => router.push("/help")}
            title="Help"
            aria-label="Help"
            className="ed-rail-help"
          >
            <CircleHelp strokeWidth={1.7} className="h-[18px] w-[18px]" />
          </button>
          <button
            type="button"
            onClick={() => router.push("/settings")}
            title="Account settings"
            aria-label="Account settings"
            className="ed-rail-avatar"
          >
            {railInitials}
          </button>
        </div>
      </aside>

      {/* MAIN AREA: CARDLESS TOP BAR + FLAT PANEL + CENTER CANVAS */}
      <div className="ed-main">
        <header className="ed-top">
          <div className="ed-top-left">
            <button
              type="button"
              onClick={() => router.push("/documents")}
              title="Back to Documents"
              aria-label="Back to Documents"
              className="ed-ib"
            >
              <ChevronLeft strokeWidth={1.7} className="h-4 w-4" />
            </button>

            <Input
              data-testid="editor-title-input"
              value={doc.title}
              onChange={(e) => updateDoc(doc.id, { title: e.target.value })}
              className="ed-doc-input shadow-none focus-visible:ring-0"
            />

            {saveState === "offline" ? (
              <button
                type="button"
                data-testid="save-retry-btn"
                onClick={() => {
                  retryAttemptRef.current = 0;
                  if (retryTimerRef.current) {
                    clearTimeout(retryTimerRef.current);
                    retryTimerRef.current = null;
                  }
                  flushAutosave();
                }}
                className="ed-saved-err"
                title="Connection lost or save failed. Click to retry saving."
              >
                <Database strokeWidth={1.7} className="h-3 w-3" /> Not saved {"\u00B7"} Retry
              </button>
            ) : saveState === "conflict" ? (
              <button
                type="button"
                data-testid="save-conflict-reload-btn"
                onClick={() => window.location.reload()}
                className="ed-saved-err"
                title="Updated in another tab. Click to reload latest version."
              >
                <Database strokeWidth={1.7} className="h-3 w-3" /> Conflict {"\u00B7"} Reload
              </button>
            ) : (
              <span data-testid="save-status-badge" className="ed-saved hidden sm:inline-flex">
                {saveState === "saving" || saveState === "syncing" ? (
                  <>
                    <Loader2 strokeWidth={1.7} className="h-3 w-3 animate-spin" />
                    <span>{saveState === "syncing" ? "Syncing\u2026" : "Saving\u2026"}</span>
                  </>
                ) : (
                  <>
                    <i className="ed-saved-dot" aria-hidden="true" />
                    <span>Saved</span>
                  </>
                )}
              </span>
            )}
          </div>

          <div className="ed-tabs" role="tablist" aria-label="Document tabs">
            {[
              { id: "resume" as const, label: "Resume", icon: FileText },
              { id: "cover" as const, label: "Cover letter", icon: Mail },
              { id: "references" as const, label: "References", icon: Users },
            ].map((sheet) => {
              const active = activeSheetTab === sheet.id;
              return (
                <button
                  key={sheet.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  data-active={active ? "true" : "false"}
                  onClick={() => switchActiveDoc(sheet.id)}
                  className="ed-tab"
                >
                  <sheet.icon strokeWidth={1.7} className="h-3.5 w-3.5" />
                  <span>{sheet.label}</span>
                </button>
              );
            })}
          </div>

          <div className="ed-top-right">
            <button
              type="button"
              data-testid="editor-undo-btn"
              className="ed-ib"
              disabled={undoStack.length === 0}
              onClick={handleUndo}
              title="Undo"
              aria-label="Undo (Ctrl+Z)"
            >
              <Undo2 strokeWidth={1.7} className="h-4 w-4" />
            </button>
            <button
              type="button"
              data-testid="editor-redo-btn"
              className="ed-ib"
              disabled={redoStack.length === 0}
              onClick={handleRedo}
              title="Redo"
              aria-label="Redo (Ctrl+Shift+Z)"
            >
              <Redo2 strokeWidth={1.7} className="h-4 w-4" />
            </button>

            <div className="relative">
              <button
                type="button"
                className="ed-ib"
                onClick={() => setToolsMenuOpen((v) => !v)}
                aria-expanded={toolsMenuOpen}
                aria-label="More editor tools"
                title="Import, History, Master Profile, Translate, Share"
              >
                <MoreHorizontal strokeWidth={1.7} className="h-4 w-4" />
              </button>
              {toolsMenuOpen && (
                <>
                  <div className="fixed inset-0 z-50" onClick={() => setToolsMenuOpen(false)} />
                  <div role="menu" className="ed-glass-menu absolute right-0 top-10">
                    <button
                      type="button"
                      role="menuitem"
                      className="ed-menu-item"
                      onClick={() => {
                        setToolsMenuOpen(false);
                        setImportOpen(true);
                      }}
                    >
                      <Upload strokeWidth={1.7} className="h-4 w-4" />
                      <span>Import PDF / DOCX</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      className="ed-menu-item"
                      onClick={() => {
                        setToolsMenuOpen(false);
                        openMasterModal();
                      }}
                    >
                      <UserCheck strokeWidth={1.7} className="h-4 w-4" />
                      <span>Master Profile Sync</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      className="ed-menu-item"
                      onClick={() => {
                        setToolsMenuOpen(false);
                        openHistoryModal();
                      }}
                    >
                      <History strokeWidth={1.7} className="h-4 w-4" />
                      <span>Version History</span>
                    </button>
                    <div className="ed-menu-sep" role="separator" />
                    <button
                      type="button"
                      role="menuitem"
                      className="ed-menu-item"
                      onClick={() => {
                        setToolsMenuOpen(false);
                        setTranslateOpen(true);
                      }}
                    >
                      <Languages strokeWidth={1.7} className="h-4 w-4" />
                      <span>Translate Resume</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      className="ed-menu-item"
                      onClick={() => {
                        setToolsMenuOpen(false);
                        openShareModal();
                      }}
                    >
                      <Share2 strokeWidth={1.7} className="h-4 w-4" />
                      <span>Share Live Link</span>
                    </button>
                    <div className="ed-menu-sep" role="separator" />
                    <button
                      type="button"
                      role="menuitem"
                      className="ed-menu-item"
                      onClick={() => {
                        setToolsMenuOpen(false);
                        toggleOutlineOpen();
                      }}
                    >
                      <Layers strokeWidth={1.7} className="h-4 w-4" />
                      <span>{outlineOpen ? "Hide Section Outline" : "Show Section Outline"}</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      className="ed-menu-item"
                      onClick={() => {
                        setToolsMenuOpen(false);
                        handleRunAutoFit();
                      }}
                    >
                      <Maximize2 strokeWidth={1.7} className="h-4 w-4" />
                      <span>Auto-Fit to {totalPages} {totalPages === 1 ? "page" : "pages"}</span>
                    </button>
                  </div>
                </>
              )}
            </div>

            {checkTotal > 0 && (
              <button
                type="button"
                data-testid="topbar-check-pill"
                aria-label={
                  checkToFix > 0
                    ? `${checkPassed}/${checkTotal} checks passed — ${checkToFix} ${checkToFix === 1 ? "issue" : "issues"} to fix`
                    : `${checkPassed}/${checkTotal} checks passed — All clear`
                }
                onClick={() => {
                  setStudioTab("analyzer");
                  if (panelCollapsed) setPanelCollapsed(false);
                }}
                className="ed-hp hidden xl:inline-flex"
                title={
                  checkToFix > 0
                    ? `Open Resume Check (${checkToFix} to fix)`
                    : "Open Resume Check (All clear)"
                }
              >
                <span
                  className="ed-hp-ring"
                  style={{ "--ed-ring-pct": checkPctCss } as React.CSSProperties}
                  aria-hidden="true"
                />
                <b className="app-tnum font-semibold">
                  {checkPassed}/{checkTotal}
                </b>
                <span className="text-[var(--app-ink-3)]">checks</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setAiDrawerOpen(true)}
              title="Ask Sage (Cmd+J)"
              className="ed-btn ed-btn-sage hidden md:inline-flex"
            >
              <Sparkles strokeWidth={1.7} className="h-4 w-4" />
              <span>Ask Sage</span>
              <span className="ed-kbd">{"\u2318J"}</span>
            </button>

            <button
              type="button"
              onClick={() => setExportOpen(true)}
              aria-label="Export — Download / Export"
              className="ed-btn ed-btn-primary"
            >
              <Download strokeWidth={1.7} className="h-[15px] w-[15px]" />
              <span>Export</span>
            </button>
          </div>
        </header>

        {/* MOBILE CONTROLS (< 1024px) */}
        <div className="ed-mob-bar">
          <div className="flex items-center justify-center" data-testid="mobile-pane-switcher">
            <div className="ed-mob-pane-wrap">
              <button
                type="button"
                data-testid="mobile-pane-edit"
                data-active={mobilePane === "edit" ? "true" : "false"}
                onClick={() => setMobilePane("edit")}
                className="ed-mob-pane-btn"
              >
                <FileText strokeWidth={1.7} className="h-3.5 w-3.5" /> Editor
              </button>
              <button
                type="button"
                data-testid="mobile-pane-preview"
                data-active={mobilePane === "preview" ? "true" : "false"}
                onClick={() => setMobilePane("preview")}
                className="ed-mob-pane-btn"
              >
                <Eye strokeWidth={1.7} className="h-3.5 w-3.5" /> Live Preview
              </button>
            </div>
          </div>

          <div className={cn("ed-mob-modes", mobilePane === "preview" && "hidden")}>
            {modeTiles.map((tile) => {
              const active = studioTab === tile.id;
              const Icon = tile.icon;
              return (
                <button
                  key={tile.id}
                  type="button"
                  data-mode={tile.id}
                  data-active={active ? "true" : "false"}
                  aria-pressed={active}
                  aria-label={tile.ariaLabel}
                  onClick={() => setStudioTab(tile.id)}
                  className="ed-rail-tile"
                >
                  <Icon strokeWidth={1.7} />
                  <span>{tile.shortLabel}</span>
                  {tile.id === "analyzer" ? (
                    <b
                      data-testid="analyzer-issue-badge-mobile"
                      className={cn("ed-rail-badge", tile.badge === 0 && "ed-rail-badge-ok")}
                      title={
                        tile.badge === 0
                          ? "All clear"
                          : `${tile.badge} ${tile.badge === 1 ? "issue" : "issues"} to fix`
                      }
                    >
                      {tile.badge}
                    </b>
                  ) : (
                    tile.badge > 0 && <b className="ed-rail-badge">{tile.badge}</b>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* WORKSPACE BODY */}
        <div
          className="ed-body"
          style={{ "--ed-panel-cur-w": `${inspectorWidth}px` } as React.CSSProperties}
        >
          <section
            data-collapsed={panelCollapsed ? "true" : "false"}
            data-resizing={isResizingInspector ? "true" : "false"}
            className={cn(
              "ed-panel",
              mobilePane === "preview" && "hidden lg:flex"
            )}
          >
            {studioTab === "content" && activeSheetTab === "cover" ? (
              <CoverLetterPanel
                doc={doc}
                onSwitchDoc={switchActiveDoc}
                onBackToDocs={() => router.push("/documents")}
                onOpenTailor={() => setStudioTab("tailor")}
                onSaveSentSnapshot={async (label) => {
                  try {
                    await apiCreateVersion(doc.id, label, "manual");
                    toast.success(`Saved & locked "${label}"`);
                  } catch {
                    toast.success(`Locked "${label}"`);
                  }
                }}
              />
            ) : studioTab === "content" && activeSheetTab === "references" ? (
              <ReferencesPanel
                doc={doc}
                onSwitchDoc={switchActiveDoc}
                onBackToDocs={() => router.push("/documents")}
              />
            ) : studioTab === "content" ? (
              <WritePanel
                doc={doc}
                viewMode={writeView}
                onViewModeChange={setWriteView}
                activeSection={activeSection}
                onSelectSection={setActiveSection}
                customLabels={customLabels}
                onCustomLabelsChange={setCustomLabels}
                onRequestUpgrade={() => router.push("/pricing")}
                onOpenImport={() => setImportOpen(true)}
                onOpenSage={() => setAiDrawerOpen(true)}
                onRunAutoFit={handleRunAutoFit}
                onPatchContent={handlePatchContent}
                keepRolesTogether={keepRolesTogether}
                onToggleKeepRolesTogether={() => setKeepRolesTogether((v) => !v)}
                addSectionSignal={addSectionSignal}
              />
            ) : studioTab === "designer" ? (
              <DesignPanel
                doc={doc}
                hoverSeriesId={hoverSeriesId}
                onHoverSeriesChange={setHoverSeriesId}
                headerFooter={headerFooter}
                customLabels={customLabels}
                onHeaderFooterChange={setHeaderFooter}
                onCustomLabelsChange={setCustomLabels}
                onRequestUpgrade={() => router.push("/pricing")}
              />
            ) : studioTab === "analyzer" ? (
              <CheckPanel
                doc={doc}
                canvasView={canvasView}
                onCanvasViewChange={setCanvasView}
                onOpenTailor={() => setStudioTab("tailor")}
                onOpenSage={() => setAiDrawerOpen(true)}
                onRequestUpgrade={() => router.push("/pricing")}
                onJumpToSection={(sec) => {
                  if (sec === "designer") {
                    setStudioTab("designer");
                    return;
                  }
                  setStudioTab("content");
                  setActiveSection(sec);
                  setWriteView("section");
                }}
              />
            ) : (
              <TailorPanel
                hydratedTargetJob={hydratedTargetJob}
                externalTargetVersion={captureHandoffVersion}
                doc={doc}
                onRequestUpgrade={() => router.push("/pricing")}
                onTailorPreviewChange={(preview) => {
                  setTailorPreview(preview);
                  if (preview) setTailorViewMode("after");
                }}
                externalTailorResetSignal={tailorResetSignal}
                onJumpToSection={(sec) => {
                  if (sec === "designer") {
                    setStudioTab("designer");
                    return;
                  }
                  setStudioTab("content");
                  setActiveSection(sec);
                  setWriteView("section");
                }}
              />
            )}
          </section>

          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize editor panel"
            aria-valuemin={STUDIO_INSPECTOR_MIN}
            aria-valuemax={STUDIO_INSPECTOR_MAX}
            aria-valuenow={inspectorWidth}
            tabIndex={0}
            data-testid="studio-inspector-resize-handle"
            data-dragging={isResizingInspector ? "true" : "false"}
            title="Drag to resize · Double-click to reset"
            onPointerDown={handleResizePointerDown}
            onPointerMove={handleResizePointerMove}
            onPointerUp={endInspectorResize}
            onPointerCancel={endInspectorResize}
            onDoubleClick={() => {
              setPanelCollapsed(false);
              persistInspectorWidth(getDefaultInspectorWidth());
            }}
            onKeyDown={handleResizeKeyDown}
            className="ed-resize-handle"
          >
            {isResizingInspector && <span className="ed-resize-badge">{inspectorWidth} px</span>}
          </div>

          <section className={cn("ed-canvas", mobilePane === "edit" && "hidden lg:flex")}>
            <div className="ed-canvas-top">
              <div className="flex items-center gap-2">
                {panelCollapsed && (
                  <button
                    type="button"
                    onClick={() => setPanelCollapsed(false)}
                    className="ed-vt-btn hidden lg:inline-flex"
                    title="Show panel (Cmd+\)"
                    aria-label="Show panel"
                  >
                    <PanelLeftOpen strokeWidth={1.7} className="h-3.5 w-3.5" />
                  </button>
                )}

                <div
                  className="ed-vt"
                  role="tablist"
                  aria-label="Canvas view"
                  onKeyDown={(e) => {
                    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
                    e.preventDefault();
                    const order: Array<"recruiter" | "ats" | "original"> = ["recruiter", "ats", "original"];
                    const idx = order.indexOf(canvasView);
                    const next = order[(idx + (e.key === "ArrowRight" ? 1 : -1) + order.length) % order.length];
                    setCanvasView(next);
                  }}
                >
                  <button
                    type="button"
                    role="tab"
                    data-testid="canvas-view-recruiter"
                    aria-selected={canvasView === "recruiter"}
                    aria-label="Recruiters — What Recruiters See"
                    title="What Recruiters See — visual layout recruiters read"
                    tabIndex={canvasView === "recruiter" ? 0 : -1}
                    data-active={canvasView === "recruiter" ? "true" : "false"}
                    onClick={() => setCanvasView("recruiter")}
                    className="ed-vt-btn"
                  >
                    <Eye strokeWidth={1.7} className="h-3.5 w-3.5" />
                    <span>Recruiters</span>
                  </button>
                  <button
                    type="button"
                    role="tab"
                    data-testid="canvas-view-ats"
                    aria-selected={canvasView === "ats"}
                    aria-label="ATS — What ATS Sees"
                    title="What ATS Sees — exact plain-text reading order hiring software parses"
                    tabIndex={canvasView === "ats" ? 0 : -1}
                    data-active={canvasView === "ats" ? "true" : "false"}
                    onClick={() => setCanvasView("ats")}
                    className="ed-vt-btn"
                  >
                    <Cpu strokeWidth={1.7} className="h-3.5 w-3.5" />
                    <span>ATS</span>
                  </button>
                  <button
                    type="button"
                    role="tab"
                    data-testid="canvas-view-original"
                    aria-selected={canvasView === "original"}
                    aria-label="Original File — Original Word .docx"
                    title="Original Word .docx — 1:1 reference comparison against the original template file"
                    tabIndex={canvasView === "original" ? 0 : -1}
                    data-active={canvasView === "original" ? "true" : "false"}
                    onClick={() => setCanvasView("original")}
                    className="ed-vt-btn"
                  >
                    <FileText strokeWidth={1.7} className="h-3.5 w-3.5" />
                    <span>Original File</span>
                  </button>
                </div>
              </div>

              <div className="hidden items-center gap-2 sm:flex">
                <OutlineToggleChip doc={doc} open={outlineOpen} onToggle={toggleOutlineOpen} />
              </div>
            </div>

            <div data-testid="canvas-view-caption" className="ed-vt-caption" role="status" aria-live="polite">
              <span className="min-w-0 truncate">
                {canvasView === "recruiter" ? (
                  <>
                    <strong>What Recruiters See</strong> — visual layout hiring managers read.
                  </>
                ) : canvasView === "ats" ? (
                  <>
                    <strong>What ATS Sees</strong> — exact plain-text reading order hiring software parses.
                  </>
                ) : (
                  <>
                    <strong>Original Word .docx</strong> — 1:1 reference for {tplMeta.name} ({activePageSize}).
                  </>
                )}
              </span>
              <div className="flex shrink-0 items-center gap-2">
                {canvasView !== "recruiter" && (
                  <button
                    type="button"
                    onClick={() => setCanvasView("recruiter")}
                    className="ed-vt-caption-link"
                  >
                    Recruiters
                  </button>
                )}
                {canvasView !== "ats" && (
                  <button
                    type="button"
                    onClick={() => setCanvasView("ats")}
                    className="ed-vt-caption-link"
                  >
                    ATS
                  </button>
                )}
                {canvasView !== "original" && (
                  <button
                    type="button"
                    onClick={() => setCanvasView("original")}
                    className="ed-vt-caption-link"
                  >
                    Original File
                  </button>
                )}
              </div>
            </div>

            <div className="ed-stage scrollbar-thin">
              {canvasView === "recruiter" ? (
                <div className="ed-paper-wrap">
                  {studioTab === "tailor" && !hoverTplMeta && (
                    <div className="ed-pvpill-wrap w-full">
                      <div data-testid="tailor-copy-pill" className="ed-tbar">
                        <span className="ed-pill ed-pill-gold">Tailored copy</span>
                        <span className="truncate">
                          {tailorPreview?.company || doc.tailoredCompany || hydratedTargetJob.company || "Target"}{" "}
                          {"\u00B7"} {tailorPreview?.jobTitle || doc.tailoredJobTitle || hydratedTargetJob.title || doc.content.role || "Role"}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setTailorPreview(null);
                            setTailorResetSignal((n) => n + 1);
                            setStudioTab("content");
                            setWriteView("root");
                          }}
                          className="ed-dock-fit-btn h-6 px-2.5 text-[11.5px]"
                        >
                          Open original
                        </button>
                      </div>
                    </div>
                  )}
                  {hoverTplMeta && (
                    <div className="ed-pvpill-wrap w-full">
                      <div data-testid="design-hover-pill" className="ed-pvpill">
                        <span className="ed-pvpill-dot" aria-hidden="true" />
                        <span>
                          Previewing <strong>{hoverTplMeta.name}</strong> {"\u00B7"} click card to apply
                        </span>
                      </div>
                    </div>
                  )}
                  <div
                    data-ed-paper=""
                    data-ed-keep-together={keepRolesTogether ? "true" : "false"}
                    className="fnv-v5-render-host min-w-0 max-w-full overflow-x-hidden"
                    style={
                      zoomPct !== 100
                        ? { transform: `scale(${zoomPct / 100})`, transformOrigin: "top center" }
                        : undefined
                    }
                  >
                    <ResumeRender
                      doc={
                        hoverSeriesId
                          ? {
                              ...previewDocForCanvas,
                              series: hoverSeriesId,
                              template: hoverSeriesId,
                              accent: defaultSeriesAccent(hoverSeriesId),
                            }
                          : previewDocForCanvas
                      }
                      activeTab={activeSheetTab}
                      onPatch={!tailorPreview && !hoverSeriesId && editOnPage ? handlePatchContent : undefined}
                      onSelectSection={(sec) => {
                        if (studioTab !== "content") setStudioTab("content");
                        if (panelCollapsed) setPanelCollapsed(false);
                        setActiveSection(sec); setWriteView("section");
                      }}
                    />
                  </div>
                  {activeSheetTab === "references" && getWaitingReferences(doc.content).length > 0 && (
                    <div data-testid="ref-waiting-canvas-tag" className="ed-ref-wait-pill no-print">
                      <span>
                        Waiting for OK {"\u00B7"} not sent yet ({getWaitingReferences(doc.content).map((r) => r.name || "Reference").join(", ")})
                      </span>
                    </div>
                  )}

                  {activeSheetTab === "resume" && (totalPages >= 2 || livePageFit.isOverflowing) && (
                    <div className="ed-page-break-bar" aria-label="Page break indicator">
                      <span className="ed-page-break-line" />
                      <span className="ed-page-break-pill">
                        {totalPages >= 2
                          ? `${doc.content.name?.trim() || "Resume"} \u00B7 Page 2 of ${totalPages}`
                          : `Page 1 break \u00B7 ${livePageFit.overflowLines} ${livePageFit.overflowLines === 1 ? "line" : "lines"} over`}
                      </span>
                      <span className="ed-page-break-line" />
                    </div>
                  )}

                  {tailorPreview && tailorViewMode === "after" && tailorPreview.proposals.length > 0 && (
                    <div className="ed-tailor-card space-y-2">
                      <div className="flex items-center justify-between text-[11px] font-semibold text-[var(--app-ink)]">
                        <span>Tailored changes preview (grounded in your resume)</span>
                        <span className="text-[var(--app-ok-ink)]">
                          {tailorPreview.proposals.length} change{tailorPreview.proposals.length === 1 ? "" : "s"}
                        </span>
                      </div>
                      <div className="space-y-2">
                        {tailorPreview.proposals.map((prop, idx) => {
                          const sourceLabel =
                            (prop as any).sourceItemId ||
                            (prop.expId
                              ? `${(doc.content.experience || []).find((e) => e.id === prop.expId)?.company || "Experience"} \u00B7 bullet ${(prop.bulletIndex ?? 0) + 1}`
                              : prop.target === "summary"
                                ? "Summary \u00B7 source"
                                : `Resume \u00B7 change ${idx + 1}`);
                          return (
                            <div key={prop.id} className="ed-tailor-row">
                              <div className="min-w-0 flex-1 text-[var(--app-ink)]">
                                {renderInlineWordDiff(prop.before, prop.after)}
                              </div>
                              <span className="ed-tailor-chip">
                                <span className="ed-saved-dot" />
                                {sourceLabel}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              ) : canvasView === "ats" ? (
                <AtsCanvasView doc={doc} />
              ) : (
                <div data-testid="original-file-canvas" className="ed-paper-wrap">
                  <div className="mx-auto w-full max-w-[794px] overflow-hidden rounded-[12px] border border-[#dad5cb] bg-white shadow-[0_14px_30px_-14px_rgba(29,42,34,0.22)]">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#ece7de] bg-[#f7f4ee] px-4 py-2.5 text-[12px]">
                      <div className="flex items-center gap-2 font-medium text-[#1d2a22]">
                        <FileText strokeWidth={1.7} className="h-3.5 w-3.5 text-[#2e4636]" />
                        <span>
                          Original Word .docx Reference — {tplMeta.name} ({activePageSize})
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setCanvasView("recruiter")}
                        className="rounded-full border border-[#dad5cb] bg-white px-2.5 py-0.5 text-[11px] font-medium text-[#2e4636] transition-colors hover:bg-[#eef3ee] cursor-pointer"
                      >
                        Back to Recruiters
                      </button>
                    </div>
                    <div className="bg-white p-2 sm:p-4">
                      <img
                        data-testid="original-file-preview-img"
                        src={`/templates/${["2", "3", "4", "11", "12", "14", "22", "24"].includes(sId) ? sId : "11"}/preview-resume-1p-${activePageSize === "Letter" ? "letter" : "a4"}.png`}
                        alt={`${tplMeta.name} original Word template reference (${activePageSize})`}
                        className="mx-auto block h-auto w-full max-w-[760px] rounded-[4px] border border-[#ece7de]"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>

            {canvasView === "recruiter" && (
              <div className="ed-dock-wrap">
                {fitChangeCard && (
                  <div data-testid="fit-what-changed-card" className="ed-fit-card">
                    <span>
                      <strong>What changed:</strong> {fitChangeCard.detail}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        updateDoc(doc.id, { settings: fitChangeCard.prevSettings });
                        setFitChangeCard(null);
                        toast("Reverted layout fit");
                      }}
                      className="ed-fit-undo"
                    >
                      Undo
                    </button>
                    <button
                      type="button"
                      onClick={() => setFitChangeCard(null)}
                      aria-label="Dismiss fit summary"
                      className="ed-fit-close"
                    >
                      {"\u00D7"}
                    </button>
                  </div>
                )}

                <div data-testid="studio-canvas-bottom-dock" className="ed-dock">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={editOnPage}
                    onClick={() => setEditOnPage((v) => !v)}
                    className="ed-dock-btn"
                    title="Click any text directly on the resume paper to edit"
                  >
                    <span>Edit on page</span>
                    <i className="ed-switch" data-on={editOnPage ? "true" : "false"} aria-hidden="true" />
                  </button>

                  <span className="ed-dock-sep" aria-hidden="true" />

                  {([1, 2, 3] as const)
                    .filter((n) => n <= maxPagesForSeries)
                    .map((n) => {
                      const active = activeSheetTab === "resume" && totalPages === n;
                      return (
                        <button
                          key={n}
                          type="button"
                          data-active={active ? "true" : "false"}
                          onClick={() =>
                            updateDoc(doc.id, {
                              activeTab: "resume",
                              settings: { ...(doc.settings || {}), pageCount: n } as any,
                            })
                          }
                          className="ed-dock-btn"
                        >
                          {n === 1 ? "1 page" : `${n} pages`}
                        </button>
                      );
                    })}

                  <span className="ed-dock-sep" aria-hidden="true" />

                  {(["A4", "Letter"] as const).map((sz) => {
                    const active = activePageSize === sz;
                    return (
                      <button
                        key={sz}
                        type="button"
                        data-active={active ? "true" : "false"}
                        onClick={() =>
                          updateDoc(doc.id, {
                            settings: { ...(doc.settings || {}), pageSize: sz } as any,
                          })
                        }
                        className="ed-dock-btn"
                      >
                        {sz}
                      </button>
                    );
                  })}

                  <span className="ed-dock-sep hidden sm:block" aria-hidden="true" />

                  <div className="hidden items-center gap-0.5 sm:inline-flex">
                    <button
                      type="button"
                      onClick={() => setZoomPct((z) => Math.max(60, z - 8))}
                      aria-label="Zoom out"
                      className="ed-dock-btn px-1.5"
                    >
                      <Minus strokeWidth={1.7} className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setZoomPct(92)}
                      title="Reset zoom to 92%"
                      className="ed-dock-btn app-tnum px-1.5 font-medium"
                    >
                      {zoomPct}%
                    </button>
                    <button
                      type="button"
                      onClick={() => setZoomPct((z) => Math.min(125, z + 8))}
                      aria-label="Zoom in"
                      className="ed-dock-btn px-1.5"
                    >
                      <Plus strokeWidth={1.7} className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <span className="ed-dock-sep hidden md:block" aria-hidden="true" />

                  {blankCount > 0 ? (
                    <button
                      type="button"
                      onClick={jumpToFirstBlank}
                      className="ed-dock-status ed-dock-status-btn hidden md:inline-flex"
                      data-tone="warn"
                      title="Jump to unfilled Sage blank"
                    >
                      <MessageSquare strokeWidth={1.7} className="h-3.5 w-3.5" />
                      <span>
                        {blankCount} {blankCount === 1 ? "blank" : "blanks"} to fill before download
                      </span>
                    </button>
                  ) : activeSheetTab === "resume" && (livePageFit.isOverflowing || totalPages >= 2) ? (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setStudioTab("content");
                          setWriteView("pages");
                          if (panelCollapsed) setPanelCollapsed(false);
                        }}
                        className="ed-dock-status ed-dock-status-btn hidden lg:inline-flex"
                        data-tone={livePageFit.isOverflowing ? "warn" : "muted"}
                      >
                        <MessageSquare strokeWidth={1.7} className="h-3.5 w-3.5" />
                        <span>{livePageFit.statusText}</span>
                      </button>
                      <button
                        type="button"
                        data-testid="dock-fit-page-btn"
                        disabled={autoFitBusy}
                        onClick={() => handleRunAutoFit(1)}
                        className="ed-dock-fit-btn hidden md:inline-flex"
                      >
                        {autoFitBusy ? "Fitting\u2026" : "Fit to 1 page"}
                      </button>
                      {isFreeSeries && (
                        <>
                          <span className="ed-dock-sep hidden xl:block" aria-hidden="true" />
                          <span className="ed-dock-status hidden xl:inline-flex">
                            <span>Free {"\u2713"}</span>
                          </span>
                        </>
                      )}
                    </>
                  ) : isFreeSeries ? (
                    <span className="ed-dock-status hidden md:inline-flex">
                      <span>Free {"\u2713"}</span>
                    </span>
                  ) : (
                    <span className="ed-dock-status hidden md:inline-flex" data-tone="muted">
                      <span>{isProTier ? "Pro \u2713" : "Pro preview"}</span>
                    </span>
                  )}
                </div>
              </div>
            )}
          </section>

          <aside className="ed-outline-col scrollbar-thin" data-open={outlineOpen ? "true" : "false"}>
            {outlineOpen && (
              <StudioOutline
                doc={doc}
                activeSection={activeSection}
                onClose={toggleOutlineOpen}
                onSelectSection={(sec) => {
                  if (studioTab !== "content") setStudioTab("content");
                  if (panelCollapsed) setPanelCollapsed(false);
                  setActiveSection(sec); setWriteView("section");
                }}
                onAddNewSection={() => {
                  if (studioTab !== "content") setStudioTab("content");
                  if (panelCollapsed) setPanelCollapsed(false);
                  setAddSectionSignal((n) => n + 1);
                }}
              />
            )}
          </aside>
        </div>
      </div>
      {/* EXPORT POPOVER, PASS GATE, PLANS MODAL & EXPORT DONE (Task 9 · golden 13-16) */}
      <ExportPopover
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        doc={doc}
        tplMeta={tplMeta}
        activeSheet={activeSheetTab}
        onSwitchSheet={switchActiveDoc}
        isProTier={isProTier}
        isProSeries={proSeriesIds.includes(sId)}
        blankHits={unfilledBlanks}
        onFillBlank={jumpToFirstBlank}
        onExportWithoutBlanks={() =>
          handlePrintVectorPdf(
            activeSheetTab,
            stripLinesWithBlanks(doc.content),
            !isProTier && proSeriesIds.includes(sId) ? { overrideSeriesId: "11" } : undefined
          )
        }
        exportBusy={exportBusy}
        exportStatusMsg={exportStatusMsg}
        onDownloadPdf={(opts) => handlePrintVectorPdf(activeSheetTab, undefined, opts)}
        onDownloadTxt={async (fileStem) => {
          await handleExportTxt();
          setExportOpen(false);
          const dlStamp = `Downloaded ${new Date().toLocaleDateString("en-US", { month: "short", day: "numeric" })}`;
          setExportDone({
            fileName: `${(fileStem || doc.content.name || doc.title || "Resume").replace(/\s+/g, "-")}.txt`,
            format: "TXT",
            pageCount: totalPages,
            pageSize: activePageSize,
            isFree: true,
            versionLabel: dlStamp,
            companyName: doc.tailoredCompany || hydratedTargetJob.company,
          });
        }}
        onDownloadDocx={(mode) => handleExportLiveDocx(activeSheetTab, mode)}
        onDownloadCombinedPdf={() => handlePrintVectorPdf("combined")}
        onDownloadZipBundle={handleExportZipBundle}
        onOpenPlans={() => {
          setExportOpen(false);
          setPlansOpen(true);
        }}
        companyLabel={doc.tailoredCompany || hydratedTargetJob.company || undefined}
      />

      <PlansModal
        open={plansOpen}
        onClose={() => setPlansOpen(false)}
        isProTier={isProTier}
        onSelectPlan={(planSku) => {
          setPlansOpen(false);
          router.push(`/pricing?plan=${encodeURIComponent(planSku)}`);
        }}
      />

      <ExportDoneCard
        info={exportDone}
        onClose={() => setExportDone(null)}
        onOpenHistory={() => {
          setExportDone(null);
          setHistoryOpen(true);
        }}
        onWriteCoverLetter={() => {
          setExportDone(null);
          switchActiveDoc("cover");
          setStudioTab("content");
          if (panelCollapsed) setPanelCollapsed(false);
        }}
        onOpenTracker={() => {
          setExportDone(null);
          router.push("/tracker");
        }}
        onOpenShare={() => {
          setExportDone(null);
          setShareOpen(true);
        }}
      />

      <FarnaviPaywallModal
        open={paywallOpen}
        onOpenChange={setPaywallOpen}
        paywall={paywallInfo}
      />

      {/* REAL DATABASE VERSION HISTORY MODAL */}
      <ResponsiveModal
        open={historyOpen}
        onOpenChange={setHistoryOpen}
        title="Version History (Database Snapshots)"
        description={
          Boolean(entitlements?.can?.versionHistory || isProTier)
            ? "Save named milestones or restore any previous version. Restoring automatically backs up your current draft first."
            : `Save named milestones and restore your latest ${pluralize(FREE_BASIC_VERSION_RESTORE_LIMIT, "version")} free. Pro unlocks full history.`
        }
      >
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <Input
              value={snapshotLabel}
              onChange={(e) => setSnapshotLabel(e.target.value)}
              placeholder="Optional label (e.g., Before tailoring for Stripe)"
              className="h-8 flex-1 text-xs"
            />
            <Button
              size="sm"
              className="h-8 text-xs"
              onClick={handleSaveSnapshot}
            >
              + Save Snapshot
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="h-8 rounded-full text-xs text-primary"
              onClick={() => {
                resetDocToTemplateSample(doc.id);
                setHistoryOpen(false);
                toast.success("Reset to original template sample text");
              }}
            >
              Reset Sample
            </Button>
          </div>

          <div className="max-h-[300px] space-y-2 overflow-y-auto pr-1">
            {loadingVersions ? (
              <div className="flex items-center justify-center py-8 text-xs text-muted-foreground">
                <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading snapshots...
              </div>
            ) : dbVersions.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
                No saved snapshots yet. Click &ldquo;+ Save Snapshot&rdquo; to create your first milestone.
              </div>
            ) : (
              dbVersions.map((v, idx) => {
                const canRestoreAll = Boolean(entitlements?.can?.versionHistory || isProTier);
                const isFreeSlot = idx < FREE_BASIC_VERSION_RESTORE_LIMIT;
                const isLocked = !canRestoreAll && !isFreeSlot;
                return (
                  <div
                    key={v.id}
                    data-testid={`version-row-${idx}`}
                    className="flex items-center justify-between rounded-xl border border-border bg-card p-3"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold">
                        <span>{v.label}</span>
                        <Badge variant="outline" className="text-[9px] uppercase">
                          {v.trigger}
                        </Badge>
                        {!canRestoreAll && isFreeSlot && (
                          <Badge
                            variant="secondary"
                            className="bg-[#eef3ee] text-[9px] uppercase text-[#2e4636]"
                          >
                            Free
                          </Badge>
                        )}
                        {isLocked && (
                          <Badge variant="outline" className="text-[9px] uppercase text-muted-foreground">
                            Pro
                          </Badge>
                        )}
                      </div>
                      <div className="text-[11px] text-muted-foreground">
                        Template {v.seriesId} · {new Date(v.savedAt).toLocaleString()}
                      </div>
                    </div>
                    {isLocked ? (
                      <Button
                        size="sm"
                        variant="outline"
                        data-testid={`version-locked-btn-${idx}`}
                        className="rounded-full text-xs"
                        onClick={() => {
                          setPaywallInfo({
                            code: "PAYWALL_FEATURE_LOCKED",
                            feature: "versionHistory",
                            reason: FEATURES.versionHistory.reason,
                            upgradeUrl: "/pricing",
                          });
                          setPaywallOpen(true);
                        }}
                      >
                        Pro
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        variant="outline"
                        data-testid={`version-restore-btn-${idx}`}
                        className="rounded-full text-xs"
                        onClick={() => handleRestoreSnapshot(v.id)}
                      >
                        Restore
                      </Button>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      </ResponsiveModal>

      {/* FARNAVI AI COPILOT DRAWER (Phase 4) */}
      <AiAssistantDrawer
        open={aiDrawerOpen}
        onClose={() => setAiDrawerOpen(false)}
        content={doc.content}
        seriesId={sId}
        onApplyContent={(next) => handlePatchContent(next)}
      />

      {/* SMART IMPORT + DIFF MODAL (Phase 2) */}
      <ImportResumeModal
        open={importOpen}
        onOpenChange={setImportOpen}
        currentContent={doc.content}
        onApplyToCurrent={async (merged, sourceLabel) => {
          try {
            await apiCreateVersion(doc.id, `Auto-Backup before importing ${sourceLabel}`, "pre-import");
          } catch (err) { console.warn("[editor]", err); }
          handlePatchContent(merged);
          toast.success("Imported sections applied (previous version auto-backed up)");
        }}
        onCreateNewFromImport={async (merged, title) => {
          const res = await createDocOnServer("resume", title, {
            series: sId,
            template: sId,
            content: merged,
          });
          if (!res.ok) {
            toast.error(res.error || "Could not create resume from import.");
            return;
          }
          toast.success(`Created "${title}" from imported resume`);
          router.push(`/editor/${res.doc.id}`);
        }}
      />

      {/* LIVE SHARE LINK MODAL (Phase 6) */}
      <ResponsiveModal
        open={shareOpen}
        onOpenChange={setShareOpen}
        title="Share via Live Link"
        description="Send a clean, always-up-to-date link to recruiters or mentors, with optional contact privacy."
      >
        <div className="space-y-3.5 text-xs">
          {shareBusy && !shareLink ? (
            <div className="flex items-center justify-center py-6 text-muted-foreground">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Generating share link...
            </div>
          ) : shareLink ? (
            <>
              <div className="flex items-center justify-between rounded-xl border border-border bg-muted/25 px-3 py-2.5">
                <div>
                  <div className="font-semibold text-foreground">Public Link Active</div>
                  <div className="text-[11px] text-muted-foreground">
                    {shareLink.viewCount} total view(s)
                  </div>
                </div>
                <Switch
                  checked={shareLink.active}
                  onCheckedChange={async (v) => {
                    const updated = await apiUpsertShareLink(doc.id, { active: v });
                    setShareLink(updated);
                    toast.success(v ? "Share link enabled" : "Share link disabled");
                  }}
                />
              </div>

              <div className="flex items-center justify-between rounded-xl border border-border bg-muted/25 px-3 py-2.5">
                <div>
                  <div className="font-semibold text-foreground">Show Email & Phone on Link</div>
                  <div className="text-[11px] text-muted-foreground">
                    Turn off to redact personal contact details for public/Reddit feedback.
                  </div>
                </div>
                <Switch
                  checked={shareLink.showContact}
                  onCheckedChange={async (v) => {
                    const updated = await apiUpsertShareLink(doc.id, { showContact: v, active: shareLink.active });
                    setShareLink(updated);
                    toast.success(v ? "Contact details visible on link" : "Contact details hidden on link");
                  }}
                />
              </div>

              {shareLink.active && (
                <div className="flex justify-end">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-8 rounded-lg border-destructive/30 text-xs text-destructive hover:bg-destructive/10"
                    onClick={async () => {
                      try {
                        const r = await fetch(`/api/documents/${encodeURIComponent(doc.id)}/share`, {
                          method: "DELETE",
                        });
                        if (!r.ok) throw new Error("Failed to revoke link");
                        setShareLink({ ...shareLink, active: false });
                        toast.success("Share link permanently revoked");
                      } catch (err: any) {
                        toast.error(err?.message || "Could not revoke share link");
                      }
                    }}
                  >
                    Revoke Link
                  </Button>
                </div>
              )}

              <div className="flex items-center gap-2">
                <Input
                  readOnly
                  value={
                    typeof window !== "undefined"
                      ? `${window.location.origin}/s/${shareLink.token}`
                      : `/s/${shareLink.token}`
                  }
                  className="h-9 flex-1 font-mono text-[11px]"
                />
                <Button
                  type="button"
                  size="sm"
                  className="h-9 rounded-lg text-xs"
                  onClick={() => {
                    const url = `${window.location.origin}/s/${shareLink.token}`;
                    navigator.clipboard?.writeText(url);
                    toast.success("Live share link copied to clipboard");
                  }}
                >
                  <Copy className="mr-1.5 h-3.5 w-3.5" /> Copy
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-9 rounded-lg text-xs"
                  onClick={() => window.open(`/s/${shareLink.token}`, "_blank")}
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                </Button>
              </div>
            </>
          ) : null}
        </div>
      </ResponsiveModal>

      {/* MASTER PROFILE MODAL */}
      <ResponsiveModal
        open={masterOpen}
        onOpenChange={setMasterOpen}
        title="Master Profile Sync"
        description="Maintain one master career profile and push contact details across all your tailored resumes in one click."
      >
        <div className="space-y-3 text-xs">
          <div className="rounded-xl border border-border bg-muted/30 p-3.5">
            {masterBusy && !masterProfile ? (
              <div className="flex items-center gap-2 text-muted-foreground">
                <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading Master Profile...
              </div>
            ) : masterProfile && masterProfile.contact?.name ? (
              <div className="space-y-1">
                <div className="font-semibold text-foreground">{masterProfile.contact.name}</div>
                <div className="text-muted-foreground">
                  {masterProfile.contact.role || "No title"} · {masterProfile.contact.email || "No email"}
                </div>
                <div className="text-[11px] text-muted-foreground">
                  Stored: {pluralize(masterProfile.experience.length, "role")} · {masterProfile.education.length} education ·{" "}
                  {pluralize(masterProfile.skills.length, "skill")} · Updated{" "}
                  {new Date(masterProfile.updatedAt).toLocaleString()}
                </div>
              </div>
            ) : (
              <div className="text-muted-foreground">
                Your Master Profile is empty. Save this resume as your Master Profile to reuse it across tailored applications.
              </div>
            )}
          </div>

          <div className="grid gap-2">
            <Button
              size="sm"
              className="w-full justify-between rounded-xl"
              disabled={masterBusy}
              onClick={handleSaveToMaster}
            >
              <span>Save Current Resume to Master Profile</span>
              <UserCheck className="h-4 w-4" />
            </Button>

            <Button
              size="sm"
              variant="outline"
              className="w-full justify-between rounded-xl"
              disabled={masterBusy}
              onClick={handleSyncContactToAll}
            >
              <span>Sync Current Contact Details to All Saved Resumes</span>
              <RefreshCw className="h-3.5 w-3.5" />
            </Button>

            <Button
              size="sm"
              variant="outline"
              className="w-full justify-between rounded-xl"
              disabled={masterBusy || !masterProfile?.contact?.name}
              onClick={handlePullFromMaster}
            >
              <span>Pull Master Profile into This Resume</span>
              <Database className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      </ResponsiveModal>

      {/* TRANSLATE MODAL */}
      <ResponsiveModal
        open={translateOpen}
        onOpenChange={setTranslateOpen}
        title="Translate Resume"
        description="In which language would you like to translate your resume section headings and content?"
        footer={
          <Button
            disabled={translating}
            onClick={async () => {
              setTranslating(true);
              try {
                const res = await apiTranslateResume({
                  content: doc.content,
                  targetLanguage: targetLang,
                });
                if (res.translated) {
                  handlePatchContent(res.translated);
                  toast.success(`Neural AI translated your resume to ${targetLang}`);
                } else {
                  translateDoc(doc.id, targetLang);
                  toast.success(`Translated template headings & text to ${targetLang}`);
                }
                setTranslateOpen(false);
              } catch {
                translateDoc(doc.id, targetLang);
                toast.success(`Translated to ${targetLang}`);
                setTranslateOpen(false);
              } finally {
                setTranslating(false);
              }
            }}
          >
            {translating && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
            Translate to {targetLang}
          </Button>
        }
      >
        <Field label="Target Language">
          <Select value={targetLang} onValueChange={setTargetLang}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {LANGS.map((l) => (
                <SelectItem key={l} value={l}>
                  {l}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      </ResponsiveModal>
    </div>
  );
}