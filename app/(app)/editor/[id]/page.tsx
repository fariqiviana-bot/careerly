"use client";
import React, { useEffect, useRef, useState , useCallback } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { useStore, calculateDocScore, type Content , JUST_CREATED_DOC_IDS , type Doc } from "@/lib/store";
import { TEMPLATE_CATALOG } from "@/lib/template-catalog";
import { LANGS } from "@/lib/catalog";
import { ResumeRender } from "@/components/render";
import { WebsiteView } from "@/components/website-view";
import { ContentEditorPanel } from "@/components/studio/content-editor-panel";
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
import { FarnaviPaywallModal } from "@/components/ds/primitives";
import { Lock as LockIcon } from "lucide-react";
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
} from "lucide-react";
import { cn } from "@/lib/utils";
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
const STUDIO_INSPECTOR_DEFAULT = 420;
const STUDIO_INSPECTOR_MIN = 360;
const STUDIO_INSPECTOR_MAX = 600;

function clampInspectorWidth(w: number): number {
  if (!Number.isFinite(w)) return STUDIO_INSPECTOR_DEFAULT;
  return Math.min(STUDIO_INSPECTOR_MAX, Math.max(STUDIO_INSPECTOR_MIN, Math.round(w)));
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
  const [undoStack, setUndoStack] = useState<Content[]>([]);
  const [redoStack, setRedoStack] = useState<Content[]>([]);
  const [exportOpen, setExportOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [translateOpen, setTranslateOpen] = useState(false);
  const [masterOpen, setMasterOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [canvasView, setCanvasView] = useState<"recruiter" | "ats">("recruiter");
  const [aiDrawerOpen, setAiDrawerOpen] = useState(false);
  const [translating, setTranslating] = useState(false);
  const [autoFitBusy, setAutoFitBusy] = useState(false);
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
      }
      const savedOpen = window.localStorage.getItem(STUDIO_OUTLINE_OPEN_KEY);
      if (savedOpen === "true") {
        setOutlineOpen(true);
      }
    } catch {
      // Ignore storage access errors
    }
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
      persistInspectorWidth(next);
    },
    [persistInspectorWidth]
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
  const hydratedDocRef = useRef<string | null>(null);
  const isSavingRef = useRef(false);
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
    const t = sp.get("tab");
    if (t === "tailor" || t === "analyzer" || t === "designer" || t === "content") {
      setStudioTab(t);
    }
    const dl = sp.get("download");
    if (dl) {
      setExportOpen(true);
    }
  }, [sp]);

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
        accent: cur.accent || "#202124",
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
    if (pending.sig === lastSavedSigRef.current) {
      pendingSaveRef.current = null;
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
    if (!currentSig || currentSig === lastSavedSigRef.current) return;

    pendingSaveRef.current = {
      docId: doc.id,
      sig: currentSig,
      payload: {
        title: doc.title,
        seriesId: String(doc.series || doc.template || "11"),
        activeTab: doc.activeTab || "resume",
        language: doc.language || "English",
        accent: doc.accent || "#202124",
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
    setUndoStack((prev) => [JSON.parse(JSON.stringify(doc.content)), ...prev.slice(0, 19)]);
    setRedoStack([]);
    updateDoc(doc.id, { content: nextContentOrPatch });
  };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const [prev, ...rest] = undoStack;
    setRedoStack((r) => [JSON.parse(JSON.stringify(doc.content)), ...r]);
    setUndoStack(rest);
    updateDoc(doc.id, { content: prev });
    toast.success("Undid last change");
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const [next, ...rest] = redoStack;
    setUndoStack((u) => [JSON.parse(JSON.stringify(doc.content)), ...u]);
    setRedoStack(rest);
    updateDoc(doc.id, { content: next });
    toast.success("Redid change");
  };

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
        accent: doc.accent || "#202124",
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

  const handlePrintVectorPdf = async (mode: "resume" | "cover" | "references" | "combined" = "resume") => {
    setExportBusy(`pdf-${mode}`);
    setExportStatusMsg("Preparing your print-ready PDF...");
    try {
      await flushSaveBeforeExternal();
      const pageSize = (String(doc.settings?.pageSize || "A4").toLowerCase() === "letter" ? "Letter" : "A4") as "A4" | "Letter";
      const pageCount = (Math.min(3, Math.max(1, Number(doc.settings?.pageCount) || 1))) as 1 | 2 | 3;
      await apiDownloadVectorPdf(
        {
          documentId: doc.id,
          seriesId: sId,
          mode,
          pageSize,
          pageCount,
          fileName: doc.content.name || doc.title,
          accent: doc.accent || "#202124",
          font: doc.font || "Merriweather",
          language: doc.language || "English",
          content: doc.content,
          settings: doc.settings || {},
          visibility: doc.visibility || {},
          sectionOrder: doc.sectionOrder || [],
          customLabels,
          headerFooter,
        },
        {
          onStatus: (msg) => setExportStatusMsg(msg),
        }
      );
      setExportOpen(false);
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
    mode: "visual" | "ats" = "visual"
  ) => {
    setExportBusy(`docx-${mode}-${kind}`);
    try {
      await apiDownloadInjectedDocx({
        seriesId: sId,
        kind,
        mode,
        accent: doc.accent || "#1F3A5F",
        font: doc.font || "Calibri",
        pageSize: (String(doc.settings?.pageSize || "A4").toLowerCase() === "letter" ? "Letter" : "A4") as "A4" | "Letter",
        pageCount: (Math.min(3, Math.max(1, Number(doc.settings?.pageCount) || 1))) as 1 | 2 | 3,
        fileName: doc.content.name || doc.title,
        content: doc.content,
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
        content: doc.content,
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
        content: doc.content,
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
        const created = await apiUpsertShareLink(doc.id, { active: true, showContact: true });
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

  const handleRunAutoFit = async () => {
    setAutoFitBusy(true);
    try {
      const res = await apiSmartAutoFit({
        content: doc.content,
        seriesId: sId,
        pageSize: activePageSize,
        targetPages: totalPages as 1 | 2 | 3,
      });
      updateDoc(doc.id, {
        settings: {
          ...(doc.settings || {}),
          ...res.settings,
        } as any,
      });
      toast.success(res.summary);
    } catch {
      toast.error("Auto-Fit failed");
    } finally {
      setAutoFitBusy(false);
    }
  };

  const handleAcceptAndSaveTailoredCopy = () => {
    if (!tailorPreview) return;
    const tailoredContent = buildTailoredPreviewContent(doc.content, tailorPreview.proposals);
    const cleanBase = (doc.title || "Resume").replace(/^Series\s+\d+\s*[—\-·]\s*/i, "");
    const copyTitle = tailorPreview.company
      ? `${tailorPreview.company} · ${tailorPreview.jobTitle || cleanBase}`
      : `${cleanBase} (Tailored)`;

    const created = addDoc("tailored", copyTitle, {
      series: sId,
      template: sId,
      content: tailoredContent,
      settings: doc.settings,
      visibility: doc.visibility,
      tailoredJobTitle: tailorPreview.jobTitle,
      tailoredCompany: tailorPreview.company,
      tailoredJd: tailorPreview.jobDescription,
    });
    setTailorPreview(null);
    setTailorResetSignal((n) => n + 1);
    toast.success(`Saved tailored copy "${copyTitle}" (original untouched)`);
    router.push(`/editor/${created.id}`);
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

  const checkTotal = liveAnalysis?.stats?.totalChecks ?? 0;
  const checkPassed = liveAnalysis?.stats?.passedChecks ?? 0;
  const checkToFix =
    (liveAnalysis?.stats?.warningCount ?? 0) + (liveAnalysis?.stats?.errorCount ?? 0);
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
      ariaLabel: "Check - Analyzer & Fix",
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

  return (
    <div className="no-print-shell flex flex-col gap-[12px]">
      {/* PANEL 1: FLOATING LUMINOUS STUDIO TOP BAR */}
      <header className="v5-studio-topbar sticky top-[12px] z-30 flex min-h-[58px] flex-wrap items-center justify-between gap-2 px-3.5 py-2">
        {/* Left: Back Chevron + Forest Monogram + Editable Title + Saved Pill */}
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={() => router.push("/documents")}
            title="Back to Documents"
            aria-label="Back to Documents"
            className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-[10px] text-[#4A4F4C] transition-colors hover:bg-[#EEF2EE] hover:text-[#0E100F]"
          >
            <ChevronLeft strokeWidth={1.75} className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => router.push("/documents")}
            title="Documents"
            aria-label="Farnavi Studio"
            className="grid h-8 w-8 shrink-0 cursor-pointer place-items-center rounded-[10px] bg-[#17432F] text-white shadow-[0_4px_12px_-4px_rgba(23,67,47,0.5)] transition-transform hover:scale-[1.02]"
          >
            <FarnaviMonogram className="h-4 w-4 text-white" />
          </button>

          <Input
            data-testid="editor-title-input"
            value={doc.title}
            onChange={(e) => updateDoc(doc.id, { title: e.target.value })}
            className="h-8 w-36 border-transparent bg-transparent px-1.5 text-[14px] font-semibold tracking-[-0.01em] text-[#0E100F] shadow-none hover:border-[#E7E7E6] focus:border-[#C3D8CA] focus:bg-white sm:w-52"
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
              className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-[8px] bg-[#F8EFF1] px-2.5 py-1 text-[11px] font-medium text-[#A34E62] hover:bg-[#F1DFE4]"
              title="Connection lost or save failed. Click to retry saving."
            >
              <Database strokeWidth={1.5} className="h-3 w-3" /> Offline &middot; Retry
            </button>
          ) : saveState === "conflict" ? (
            <button
              type="button"
              data-testid="save-conflict-reload-btn"
              onClick={() => window.location.reload()}
              className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-[8px] bg-[#F8EFF1] px-2.5 py-1 text-[11px] font-medium text-[#A34E62] hover:bg-[#F1DFE4]"
              title="Updated in another tab. Click to reload latest version."
            >
              <Database strokeWidth={1.5} className="h-3 w-3" /> Conflict &middot; Reload
            </button>
          ) : (
            <span
              data-testid="save-status-badge"
              className="hidden shrink-0 items-center gap-1.5 rounded-[8px] bg-[#F2F4F2] px-2.5 py-1 text-[10.5px] font-medium uppercase tracking-[0.06em] text-[#6B746E] sm:inline-flex"
            >
              {saveState === "saving" || saveState === "syncing" ? (
                <>
                  <Loader2 strokeWidth={1.5} className="h-3 w-3 animate-spin text-[#22704C]" />
                  <span>{saveState === "syncing" ? "Syncing" : "Saving"}</span>
                </>
              ) : (
                <>
                  <span className="h-1.5 w-1.5 rounded-full bg-[#22704C]" />
                  <span>Saved</span>
                </>
              )}
            </span>
          )}
        </div>

        {/* Center: Floating Soft Segmented Sheet Switcher (Resume / Cover Letter / References) */}
        <div className="hidden items-center gap-0.5 rounded-[12px] bg-[#F2F4F2] p-1 ring-1 ring-black/[0.04] md:inline-flex">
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
                onClick={() => updateDoc(doc.id, { activeTab: sheet.id })}
                className={cn(
                  "inline-flex cursor-pointer items-center gap-1.5 rounded-[9px] px-3 py-1.5 text-[12.5px] transition-all",
                  active
                    ? "bg-white font-semibold text-[#0E100F] shadow-[0_2px_6px_-2px_rgba(14,16,15,0.14)]"
                    : "font-medium text-[#5A625D] hover:text-[#0E100F]"
                )}
              >
                <sheet.icon strokeWidth={1.5} className="h-3.5 w-3.5" />
                <span>{sheet.label}</span>
              </button>
            );
          })}
        </div>

        {/* Right: Undo, Redo, Import, Master, History, Translate, Share, Ask Sage, Download/Export */}
        <div className="flex items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-8 w-8 rounded-[9px] text-[#4A4F4C] hover:bg-[#EEF2EE] hover:text-[#0E100F]"
            disabled={undoStack.length === 0}
            onClick={handleUndo}
            title="Undo"
            aria-label="Undo"
          >
            <Undo2 strokeWidth={1.5} className="h-[15px] w-[15px]" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-8 w-8 rounded-[9px] text-[#4A4F4C] hover:bg-[#EEF2EE] hover:text-[#0E100F]"
            disabled={redoStack.length === 0}
            onClick={handleRedo}
            title="Redo"
            aria-label="Redo"
          >
            <Redo2 strokeWidth={1.5} className="h-[15px] w-[15px]" />
          </Button>

          <div className="mx-0.5 hidden h-4 w-px bg-[#E5EAE6] sm:block" />

          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="hidden h-8 w-8 rounded-[9px] text-[#4A4F4C] hover:bg-[#EEF2EE] hover:text-[#0E100F] sm:inline-flex"
            onClick={() => setImportOpen(true)}
            title="Import PDF, DOCX, or LinkedIn resume"
            aria-label="Import resume"
          >
            <Upload strokeWidth={1.5} className="h-[15px] w-[15px]" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="hidden h-8 w-8 rounded-[9px] text-[#4A4F4C] hover:bg-[#EEF2EE] hover:text-[#0E100F] lg:inline-flex"
            onClick={openMasterModal}
            title="Master Profile Sync"
            aria-label="Master Profile Sync"
          >
            <UserCheck strokeWidth={1.5} className="h-[15px] w-[15px]" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="hidden h-8 w-8 rounded-[9px] text-[#4A4F4C] hover:bg-[#EEF2EE] hover:text-[#0E100F] lg:inline-flex"
            onClick={openHistoryModal}
            title="Version History"
            aria-label="Version History"
          >
            <History strokeWidth={1.5} className="h-[15px] w-[15px]" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="hidden h-8 w-8 rounded-[9px] text-[#4A4F4C] hover:bg-[#EEF2EE] hover:text-[#0E100F] xl:inline-flex"
            onClick={() => setTranslateOpen(true)}
            title="Translate Resume"
            aria-label="Translate Resume"
          >
            <Languages strokeWidth={1.5} className="h-[15px] w-[15px]" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="hidden h-8 w-8 rounded-[9px] text-[#4A4F4C] hover:bg-[#EEF2EE] hover:text-[#0E100F] xl:inline-flex"
            onClick={openShareModal}
            title="Share via live link"
            aria-label="Share via live link"
          >
            <Share2 strokeWidth={1.5} className="h-[15px] w-[15px]" />
          </Button>

          {/* Ask Sage (Clean luminous white secondary action matching studio reference) */}
          <button
            type="button"
            onClick={() => setAiDrawerOpen(true)}
            title="Open Farnavi AI Copilot (Ask Sage)"
            className="ml-1 inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-[11px] bg-white px-3.5 text-[12.5px] font-semibold text-[#0E100F] shadow-[0_2px_8px_-4px_rgba(14,16,15,0.16),inset_0_0_0_1px_#E2E6E3] transition-colors hover:bg-[#F5F7F5]"
          >
            <Sparkles strokeWidth={1.5} className="h-3.5 w-3.5 text-[#22704C]" />
            <span>Ask Sage</span>
          </button>

          {/* Primary Forest Green Download / Export CTA */}
          <button
            type="button"
            onClick={() => setExportOpen(true)}
            aria-label="Download / Export"
            className="inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-[11px] bg-[#17432F] px-3.5 text-[12.5px] font-semibold text-white shadow-[0_6px_16px_-8px_rgba(23,67,47,0.55)] transition-colors hover:bg-[#113525]"
          >
            <Download strokeWidth={1.6} className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Download / Export</span>
            <span className="sm:hidden">Export</span>
          </button>
        </div>
      </header>

      {/* Mobile-only Edit / Preview Switcher (Preserved for 390px Responsive Gate) */}
      <div className="flex items-center justify-center lg:hidden" data-testid="mobile-pane-switcher">
        <div className="v5-studio-topbar inline-flex w-full max-w-xs items-center p-1 text-xs">
          <button
            type="button"
            data-testid="mobile-pane-edit"
            onClick={() => setMobilePane("edit")}
            className={cn(
              "flex-1 inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-[11px] px-3 py-1.5 font-medium transition-colors",
              mobilePane === "edit" ? "bg-[#17432F] text-white" : "text-[#4A4F4C]"
            )}
          >
            <FileText strokeWidth={1.5} className="h-3.5 w-3.5" /> Editor
          </button>
          <button
            type="button"
            data-testid="mobile-pane-preview"
            onClick={() => setMobilePane("preview")}
            className={cn(
              "flex-1 inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-[11px] px-3 py-1.5 font-medium transition-colors",
              mobilePane === "preview" ? "bg-[#17432F] text-white" : "text-[#4A4F4C]"
            )}
          >
            <Eye strokeWidth={1.5} className="h-3.5 w-3.5" /> Live Preview
          </button>
        </div>
      </div>

      {/* Mobile 4-Tile Mode Strip (<1024px, shown in Editor pane) */}
      <div
        className={cn(
          "grid grid-cols-4 gap-2 lg:hidden",
          mobilePane === "preview" && "hidden"
        )}
      >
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
              className="v5-mode-tile h-[60px] w-full cursor-pointer px-1"
            >
              {tile.badge > 0 && (
                <span className="absolute right-1.5 top-1.5 flex h-[17px] min-w-[17px] items-center justify-center rounded-full bg-[#5C5470] px-1 text-[9.5px] font-semibold tabular-nums text-white ring-2 ring-white">
                  {tile.badge}
                </span>
              )}
              <Icon strokeWidth={1.5} className="h-4 w-4" />
              <span className="text-[11px] font-medium leading-none">{tile.shortLabel}</span>
            </button>
          );
        })}
      </div>

      {/* MAIN 4-PART STUDIO WORKSPACE: Left 4-Tile Rail -> Resizable Form Panel -> Center Dotted Canvas -> Right Outline */}
      <div
        className="v5-studio-grid"
        data-outline-open={outlineOpen ? "true" : "false"}
        style={{ "--studio-inspector-w": `${inspectorWidth}px` } as React.CSSProperties}
      >
        {/* COLUMN 1: LEFT VERTICAL 4-TILE MODE RAIL (Desktop >=1024px) */}
        <nav
          aria-label="Studio workspace modes"
          className="hidden lg:sticky lg:top-[82px] lg:flex lg:h-[calc(100vh-96px)] lg:flex-col lg:items-center lg:justify-between lg:py-0.5"
        >
          <div className="flex flex-col items-center gap-3">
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
                  onClick={() => setStudioTab(tile.id)}
                  className="v5-mode-tile h-[68px] w-[64px] cursor-pointer"
                >
                  {tile.badge > 0 && (
                    <span className="absolute right-1.5 top-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#5C5470] px-1 text-[10px] font-semibold tabular-nums text-white ring-2 ring-white">
                      {tile.badge}
                    </span>
                  )}
                  <Icon strokeWidth={1.5} className="h-[19px] w-[19px]" />
                  <span className="text-[11.5px] font-medium leading-none tracking-[-0.01em]">
                    {tile.shortLabel}
                  </span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => router.push("/settings")}
            title="Account settings"
            aria-label="Account settings"
            className="grid h-9 w-9 cursor-pointer place-items-center rounded-full bg-[#DDE7DF] text-[11.5px] font-semibold text-[#17432F] shadow-[0_4px_12px_-6px_rgba(23,67,47,0.35),inset_0_0_0_1px_rgba(23,67,47,0.12)] transition-transform hover:scale-105"
          >
            {railInitials}
          </button>
        </nav>

        {/* SPACER BETWEEN RAIL & INSPECTOR (Desktop only) */}
        <div className="hidden lg:block" aria-hidden="true" />

        {/* COLUMN 2: FLOATING WHITE LEFT INSPECTOR (Resizable 360px..600px, default 420px) */}
        <section
          className={cn(
            "v5-studio-card flex min-w-0 flex-col overflow-hidden lg:sticky lg:top-[82px] lg:max-h-[calc(100vh-96px)]",
            mobilePane === "preview" && "hidden lg:flex"
          )}
        >
          {/* Editorial Fraunces Mode / Section Header (Matching Reference Atmosphere) */}
          <div className="shrink-0 border-b border-[#EFEFEE] px-5 pb-3.5 pt-4">
            {studioTab === "content" ? (
              <>
                <div className="flex items-center justify-between gap-2 text-[10.5px] font-semibold uppercase tracking-[0.11em] text-[#7D8580]">
                  <span className="truncate">
                    SECTIONS / {currentSectionMeta.label}
                  </span>
                  <div className="flex shrink-0 items-center gap-1.5">
                    {activeCoreIdx >= 0 && (
                      <span className="tabular-nums text-[#878C89]">
                        {activeCoreIdx + 1} OF {coreSectionsOrder.length}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => stepSection(-1)}
                      aria-label="Previous section"
                      className="grid h-5 w-5 cursor-pointer place-items-center rounded-[6px] text-[#6B746E] transition-colors hover:bg-[#F1F3F1] hover:text-[#0E100F]"
                    >
                      <ChevronUp strokeWidth={1.75} className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => stepSection(1)}
                      aria-label="Next section"
                      className="grid h-5 w-5 cursor-pointer place-items-center rounded-[6px] text-[#6B746E] transition-colors hover:bg-[#F1F3F1] hover:text-[#0E100F]"
                    >
                      <ChevronDown strokeWidth={1.75} className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                <h2 className="mt-1.5 font-serif text-[25px] font-normal leading-tight tracking-[-0.02em] text-[#0E100F]">
                  {currentSectionMeta.label}
                </h2>
                <p className="mt-0.5 text-[12px] text-[#7D8580]">{currentSectionMeta.sub}</p>
              </>
            ) : studioTab === "designer" ? (
              <>
                <div className="text-[10.5px] font-semibold uppercase tracking-[0.11em] text-[#7D8580]">
                  STUDIO / DESIGN
                </div>
                <h2 className="mt-1.5 font-serif text-[25px] font-normal leading-tight tracking-[-0.02em] text-[#0E100F]">
                  Design &amp; Layout
                </h2>
                <p className="mt-0.5 text-[12px] text-[#7D8580]">
                  Templates, typography, spacing, and section formatting.
                </p>
              </>
            ) : studioTab === "analyzer" ? (
              <>
                <div className="flex items-center justify-between text-[10.5px] font-semibold uppercase tracking-[0.11em] text-[#7D8580]">
                  <span>STUDIO / CHECK</span>
                  {checkTotal > 0 && (
                    <span className="tabular-nums text-[#22704C]">
                      {checkPassed}/{checkTotal} PASSED
                    </span>
                  )}
                </div>
                <h2 className="mt-1.5 font-serif text-[25px] font-normal leading-tight tracking-[-0.02em] text-[#0E100F]">
                  Resume Check
                </h2>
                <p className="mt-0.5 text-[12px] text-[#7D8580]">
                  ATS parsing, impact metrics, and instant improvements.
                </p>
              </>
            ) : (
              <>
                <div className="text-[10.5px] font-semibold uppercase tracking-[0.11em] text-[#7D8580]">
                  STUDIO / TAILOR
                </div>
                <h2 className="mt-1.5 font-serif text-[25px] font-normal leading-tight tracking-[-0.02em] text-[#0E100F]">
                  Job Matcher
                </h2>
                <p className="mt-0.5 text-[12px] text-[#7D8580]">
                  Match your resume to a specific role and review grounded diffs.
                </p>
              </>
            )}
          </div>

          {/* Inspector Scrollable Body (All Real Panels Preserved 100%) */}
          <div className="flex-1 overflow-y-auto p-4 scrollbar-thin">
            {studioTab === "content" && (
              <ContentEditorPanel
                doc={doc}
                activeSection={activeSection}
                onSelectSection={setActiveSection}
                onRequestUpgrade={() => router.push("/pricing")}
                hideOverviewCard
                addSectionSignal={addSectionSignal}
              />
            )}

            {studioTab === "designer" && (
              <DesignerPanel
                doc={doc}
                headerFooter={headerFooter}
                customLabels={customLabels}
                onHeaderFooterChange={setHeaderFooter}
                onCustomLabelsChange={setCustomLabels}
                onRequestUpgrade={() => router.push("/pricing")}
              />
            )}

            {(studioTab === "analyzer" || studioTab === "tailor") && (
              <AnalyzerTailorPanel
                doc={doc}
                mode={studioTab}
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
                }}
              />
            )}
          </div>
        </section>

        {/* RESIZE HANDLE BETWEEN INSPECTOR & CANVAS (Desktop >=1024px only) */}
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
          title="Drag to resize - Double-click to reset to 420 px - Use Left/Right arrows (16 px)"
          onPointerDown={handleResizePointerDown}
          onPointerMove={handleResizePointerMove}
          onPointerUp={endInspectorResize}
          onPointerCancel={endInspectorResize}
          onDoubleClick={() => persistInspectorWidth(STUDIO_INSPECTOR_DEFAULT)}
          onKeyDown={handleResizeKeyDown}
          className="v5-resize-handle relative hidden lg:sticky lg:top-[82px] lg:flex lg:h-[calc(100vh-96px)] lg:items-center lg:justify-center"
        >
          <span className="v5-resize-grip" />
          {isResizingInspector && (
            <span className="pointer-events-none absolute left-1/2 top-1/2 z-40 -translate-x-1/2 -translate-y-12 whitespace-nowrap rounded-[7px] bg-[#0E100F] px-2 py-0.5 text-[11px] font-medium tabular-nums text-white shadow-sm">
              {inspectorWidth} px
            </span>
          )}
        </div>

        {/* COLUMN 3: SEAMLESS CENTER CANVAS (Paper floats directly over dotted studio atmosphere) */}
        <section
          className={cn(
            "v5-studio-canvas-col relative flex min-w-0 flex-col px-1 pb-2 pt-0.5 lg:min-h-[calc(100vh-96px)] lg:px-2",
            mobilePane === "edit" && "hidden lg:flex"
          )}
        >
          {/* Floating Top Row: Recruiter / ATS Switcher + Live Checks Progress Ring Pill */}
          <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
            <div className="v5-studio-float-pill inline-flex items-center gap-0.5 p-1">
              <button
                type="button"
                onClick={() => setCanvasView("recruiter")}
                className={cn(
                  "inline-flex cursor-pointer items-center gap-1.5 rounded-[10px] px-3 py-1.5 text-[12px] font-medium transition-colors",
                  canvasView === "recruiter"
                    ? "bg-[#151816] text-white shadow-[0_2px_8px_-2px_rgba(14,16,15,0.4)]"
                    : "text-[#4A4F4C] hover:text-[#0E100F]"
                )}
              >
                <Eye strokeWidth={1.5} className="h-3.5 w-3.5" /> What Recruiters See
              </button>
              <button
                type="button"
                onClick={() => setCanvasView("ats")}
                className={cn(
                  "inline-flex cursor-pointer items-center gap-1.5 rounded-[10px] px-3 py-1.5 text-[12px] font-medium transition-colors",
                  canvasView === "ats"
                    ? "bg-[#151816] text-white shadow-[0_2px_8px_-2px_rgba(14,16,15,0.4)]"
                    : "text-[#4A4F4C] hover:text-[#0E100F]"
                )}
              >
                <Cpu strokeWidth={1.5} className="h-3.5 w-3.5" /> What ATS Sees
              </button>
            </div>

            <div className="hidden items-center gap-2 sm:flex">
              {liveAnalysis && checkTotal > 0 && (
                <button
                  type="button"
                  onClick={() => setStudioTab("analyzer")}
                  className="v5-studio-float-pill inline-flex cursor-pointer items-center gap-2 px-3 py-1.5 text-[12px] transition-colors hover:bg-white"
                >
                  <svg width={22} height={22} className="-rotate-90 shrink-0">
                    <circle cx={11} cy={11} r={checkRingR} fill="none" stroke="#DCE2DE" strokeWidth={2.5} />
                    <circle
                      cx={11}
                      cy={11}
                      r={checkRingR}
                      fill="none"
                      stroke="#17432F"
                      strokeWidth={2.5}
                      strokeLinecap="round"
                      strokeDasharray={checkRingCirc}
                      strokeDashoffset={checkRingCirc * (1 - checkRingPct)}
                    />
                  </svg>
                  <span className="font-semibold tabular-nums text-[#0E100F]">
                    {checkPassed} of {checkTotal}
                  </span>
                  <span className="text-[#6B746E]">checks passed</span>
                  {checkToFix > 0 && (
                    <span className="font-semibold tabular-nums text-[#5C5470]">
                      {checkToFix} to fix
                    </span>
                  )}
                </button>
              )}

              <OutlineToggleChip doc={doc} open={outlineOpen} onToggle={toggleOutlineOpen} />
            </div>
          </div>

          {/* Paper Stage Wrapper */}
          <div className="relative flex flex-1 flex-col lg:px-[14px]">
            {/* Single Uppercase Muted Page Label Above Resume Paper */}
            {canvasView === "recruiter" && (
              <div className="mx-auto mb-2 flex w-full max-w-[794px] items-center justify-between px-1 text-[10px] font-medium uppercase tracking-[0.09em] text-[#7D8580]">
                <span>{sheetMetaLabel}</span>
                <span>{pageSizeLabel}</span>
              </div>
            )}

            {canvasView === "recruiter" ? (
              <div className="relative flex-1">
                <div className="fnv-v5-render-host min-w-0 max-w-full overflow-x-hidden">
                  <ResumeRender
                    doc={previewDocForCanvas}
                    activeTab={activeSheetTab}
                    onPatch={!tailorPreview && editOnPage ? handlePatchContent : undefined}
                    onSelectSection={(sec) => {
                      if (studioTab !== "content") setStudioTab("content");
                      setActiveSection(sec);
                    }}
                  />
                </div>

                {/* Source-fact chips & inline word diff when Tailor After view is active */}
                {tailorPreview && tailorViewMode === "after" && tailorPreview.proposals.length > 0 && (
                  <div className="mx-auto mt-3 max-w-[760px] space-y-2 rounded-[16px] border border-[#C3D8CA] bg-white/95 p-3.5 shadow-[0_10px_28px_-14px_rgba(14,16,15,0.18)]">
                    <div className="flex items-center justify-between text-[11px] font-semibold text-[#0E100F]">
                      <span>Tailored changes preview (grounded in your resume)</span>
                      <span className="text-[#22704C]">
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
                          <div
                            key={prop.id}
                            className="flex flex-col gap-1.5 rounded-[10px] border border-[#EFEFEE] bg-[#FAFBFA] px-3 py-2 text-[11.5px] leading-relaxed sm:flex-row sm:items-start sm:justify-between"
                          >
                            <div className="min-w-0 flex-1 text-[#0E100F]">
                              {renderInlineWordDiff(prop.before, prop.after)}
                            </div>
                            <span className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-[6px] bg-white px-2 py-0.5 text-[10.5px] font-medium text-[#4A4F4C] ring-1 ring-[#E7E7E6]">
                              <span className="h-1.5 w-1.5 rounded-full bg-[#22704C]" />
                              {sourceLabel}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <AtsPlainView data={liveAnalysis?.atsView || null} />
            )}

            {/* FLOATING BLACK TAILOR BEFORE / AFTER BAR */}
            {tailorPreview && (
              <div className="sticky bottom-3 z-20 mx-auto mt-3 flex w-fit max-w-full flex-wrap items-center justify-center gap-2 rounded-[14px] bg-[#0E100F] px-3 py-2 text-white shadow-[0_18px_40px_-14px_rgba(14,16,15,0.45)]">
                <div className="inline-flex items-center rounded-[8px] bg-white/10 p-0.5 text-[11.5px]">
                  <button
                    type="button"
                    onClick={() => setTailorViewMode("before")}
                    className={cn(
                      "cursor-pointer rounded-[6px] px-2.5 py-1 font-medium transition-colors",
                      tailorViewMode === "before"
                        ? "bg-white text-[#0E100F]"
                        : "text-white/75 hover:text-white"
                    )}
                  >
                    Before
                  </button>
                  <button
                    type="button"
                    onClick={() => setTailorViewMode("after")}
                    className={cn(
                      "cursor-pointer rounded-[6px] px-2.5 py-1 font-medium transition-colors",
                      tailorViewMode === "after"
                        ? "bg-white text-[#0E100F]"
                        : "text-white/75 hover:text-white"
                    )}
                  >
                    After
                  </button>
                </div>

                <span className="px-1.5 text-[11.5px] text-white/85">
                  <strong className="font-semibold text-white">
                    {tailorPreview.proposals.length} {tailorPreview.proposals.length === 1 ? "change" : "changes"}
                  </strong>{" "}
                  &middot; match {tailorPreview.beforeMatch} &rarr; {tailorPreview.afterMatch} &middot; all from your resume
                </span>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleRejectAllTailorPreview}
                    className="cursor-pointer rounded-[8px] px-2.5 py-1 text-[11.5px] font-medium text-white/80 transition-colors hover:bg-white/10 hover:text-white"
                  >
                    Reject all
                  </button>
                  <button
                    type="button"
                    onClick={handleAcceptAndSaveTailoredCopy}
                    className="cursor-pointer rounded-[8px] bg-white px-3 py-1 text-[11.5px] font-semibold text-[#0E100F] transition-colors hover:bg-[#EDF4EF]"
                  >
                    Accept &amp; save copy
                  </button>
                </div>
              </div>
            )}

            {/* UNIFIED CENTERED WHITE FLOATING BOTTOM DOCK */}
            {canvasView === "recruiter" && (
              <div className="sticky bottom-3 z-10 mt-auto flex justify-center pt-4">
                <div
                  data-testid="studio-canvas-bottom-dock"
                  className="v5-canvas-dock inline-flex max-w-full flex-wrap items-center justify-center gap-1.5 px-3 py-1.5 text-[12px] text-[#4A4F4C]"
                >
                  {/* Edit on Page toggle */}
                  <button
                    type="button"
                    role="switch"
                    aria-checked={editOnPage}
                    onClick={() => setEditOnPage((v) => !v)}
                    title="Click any text directly on the resume paper to edit"
                    className="inline-flex cursor-pointer items-center gap-2 rounded-[9px] px-2 py-1 text-[12px] font-medium text-[#0E100F] transition-colors hover:bg-[#F1F3F1]"
                  >
                    <span>Edit on Page</span>
                    <span
                      className={cn(
                        "relative inline-flex h-[18px] w-[30px] shrink-0 items-center rounded-full transition-colors",
                        editOnPage ? "bg-[#17432F]" : "bg-[#D3D8D4]"
                      )}
                    >
                      <span
                        className={cn(
                          "inline-block h-3.5 w-3.5 rounded-full bg-white transition-transform",
                          editOnPage ? "translate-x-[14px]" : "translate-x-[2px]"
                        )}
                      />
                    </span>
                  </button>

                  <span className="h-4 w-px bg-[#E6EAE7]" aria-hidden="true" />

                  {/* Auto-Fit */}
                  <button
                    type="button"
                    disabled={autoFitBusy}
                    onClick={handleRunAutoFit}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-[9px] px-2 py-1 text-[12px] font-medium text-[#4A4F4C] transition-colors hover:bg-[#F1F3F1] hover:text-[#0E100F] disabled:opacity-60"
                  >
                    {autoFitBusy ? (
                      <Loader2 strokeWidth={1.5} className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Maximize2 strokeWidth={1.5} className="h-3.5 w-3.5" />
                    )}
                    <span>Auto-Fit</span>
                  </button>

                  <span className="h-4 w-px bg-[#E6EAE7]" aria-hidden="true" />

                  {/* 1P / 2P / 3P */}
                  <div className="inline-flex items-center gap-0.5 rounded-[9px] bg-[#F2F4F2] p-0.5">
                    {([1, 2, 3] as const)
                      .filter((n) => n <= maxPagesForSeries)
                      .map((n) => {
                        const active = activeSheetTab === "resume" && totalPages === n;
                        return (
                          <button
                            key={n}
                            type="button"
                            onClick={() =>
                              updateDoc(doc.id, {
                                activeTab: "resume",
                                settings: { ...(doc.settings || {}), pageCount: n } as any,
                              })
                            }
                            className={cn(
                              "cursor-pointer rounded-[7px] px-2 py-0.5 text-[11.5px] transition-colors",
                              active
                                ? "bg-white font-semibold text-[#0E100F] shadow-[0_1px_2px_rgba(14,16,15,0.08)]"
                                : "font-medium text-[#4A4F4C] hover:text-[#0E100F]"
                            )}
                          >
                            {n}P
                          </button>
                        );
                      })}
                  </div>

                  <span className="h-4 w-px bg-[#E6EAE7]" aria-hidden="true" />

                  {/* A4 / US Letter */}
                  <div className="inline-flex items-center gap-0.5 rounded-[9px] bg-[#F2F4F2] p-0.5">
                    {(["A4", "Letter"] as const).map((sz) => {
                      const active = activePageSize === sz;
                      return (
                        <button
                          key={sz}
                          type="button"
                          onClick={() =>
                            updateDoc(doc.id, {
                              settings: { ...(doc.settings || {}), pageSize: sz } as any,
                            })
                          }
                          className={cn(
                            "cursor-pointer rounded-[7px] px-2 py-0.5 text-[11.5px] transition-colors",
                            active
                              ? "bg-white font-semibold text-[#0E100F] shadow-[0_1px_2px_rgba(14,16,15,0.08)]"
                              : "font-medium text-[#4A4F4C] hover:text-[#0E100F]"
                          )}
                        >
                          {sz === "Letter" ? "US Letter" : "A4"}
                        </button>
                      );
                    })}
                  </div>

                  {activeSheetTab === "resume" && (
                    <>
                      <span className="hidden h-4 w-px bg-[#E6EAE7] sm:inline-block" aria-hidden="true" />
                      <span className="hidden items-center gap-1 px-1.5 text-[11.5px] font-medium text-[#22704C] sm:inline-flex">
                        <Check strokeWidth={2} className="h-3.5 w-3.5" />
                        Fits on {totalPages} {totalPages === 1 ? "page" : "pages"}
                      </span>
                    </>
                  )}
                </div>
              </div>
            )}
          </div>
        </section>

        {/* SPACER BETWEEN CANVAS & OUTLINE (Desktop only when open) */}
        <div className={cn("hidden", outlineOpen && "lg:block")} aria-hidden="true" />

        {/* COLUMN 4: PUSH RIGHT OUTLINE PANEL (0px when closed -> zero overlap with resume paper) */}
        <div
          className={cn(
            "hidden min-w-0 lg:sticky lg:top-[82px] lg:max-h-[calc(100vh-96px)] lg:overflow-y-auto scrollbar-thin",
            outlineOpen && "lg:block"
          )}
        >
          {outlineOpen && (
            <StudioOutline
              doc={doc}
              activeSection={activeSection}
              onClose={toggleOutlineOpen}
              onSelectSection={(sec) => {
                if (studioTab !== "content") setStudioTab("content");
                setActiveSection(sec);
              }}
              onAddNewSection={() => {
                if (studioTab !== "content") setStudioTab("content");
                setAddSectionSignal((n) => n + 1);
              }}
            />
          )}
        </div>
      </div>
      {/* EXPORT MODAL */}
      <ResponsiveModal
        open={exportOpen}
        onOpenChange={setExportOpen}
        title={`Export & Download — (${tplMeta.name})`}
        description="Download your live edited document or access the original static Word, PDF, and Google Docs master files."
      >
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2.5 rounded-2xl border border-border bg-card p-4">
            <div className="flex items-center justify-between">
              <div className="text-xs font-bold uppercase tracking-wider text-primary">
                1. Live Edited Document
              </div>
              <Badge variant="secondary" className="rounded-full text-[10px]">
                {doc.settings?.pageSize || "A4"} · {doc.settings?.pageCount || 1}P
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              Generated directly from the changes you made in the Studio editor.
            </p>

            {exportStatusMsg && (
              <div role="status" className="flex items-center gap-2 rounded-xl border border-[#c9d7c2] bg-[#eef2ea] px-3 py-2 text-xs font-medium text-[#2e4636]">
                <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
                <span>{exportStatusMsg}</span>
              </div>
            )}

            {!isProTier && proSeriesIds.includes(sId) && (
              <div className="rounded-xl border border-[#E7E7E6] bg-[#F7F8F6] px-3 py-2 text-[11px] leading-relaxed text-[#4A4F4C]">
                <strong>Pro Preview active:</strong> Series {sId} is open to edit &amp; preview. Upgrade to export this series, or switch to Free Series 11, 12, or 14 for an instant watermark-free PDF.
              </div>
            )}

            <div className="space-y-2 pt-2">
              <Button
                className="w-full justify-between rounded-xl"
                disabled={Boolean(exportBusy)}
                onClick={() => handlePrintVectorPdf(doc.activeTab === "cover" ? "cover" : doc.activeTab === "references" ? "references" : "resume")}
              >
                <span className="flex items-center gap-2">
                  {exportBusy?.startsWith("pdf-") ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileDown className="h-4 w-4" />} Download Live Vector PDF
                </span>
                <Badge variant="secondary" className="text-[10px]">
                  {!proSeriesIds.includes(sId) ? "Free · Clean PDF" : isProTier ? "Vector PDF" : "Pro Export"}
                </Badge>
              </Button>

              <Button
                variant="outline"
                className="w-full justify-between rounded-xl border-primary/40 bg-sage-mist/25 text-primary hover:bg-sage-mist"
                disabled={Boolean(exportBusy)}
                onClick={() => handleExportLiveDocx(doc.activeTab === "cover" ? "cover" : doc.activeTab === "references" ? "references" : "resume", "visual")}
              >
                <span className="flex items-center gap-2">
                  {exportBusy?.startsWith("docx-visual") ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : !isProTier ? (
                    <LockIcon className="h-4 w-4" />
                  ) : (
                    <FileText className="h-4 w-4" />
                  )}
                  Download True Word (.docx)
                </span>
                <Badge className="bg-[#e6f0e8] text-[10px] text-[#33613d] hover:bg-[#e6f0e8]">
                  {!isProTier ? "Pro · 1:1 Word" : ["11", "12", "14"].includes(sId) ? "100% ATS-Native" : "1:1 Visual \u2192 Word"}
                </Badge>
              </Button>

              <Button
                variant="outline"
                className="w-full justify-between rounded-xl"
                disabled={Boolean(exportBusy)}
                onClick={() => handleExportLiveDocx(doc.activeTab === "cover" ? "cover" : doc.activeTab === "references" ? "references" : "resume", "ats")}
              >
                <span className="flex items-center gap-2">
                  {exportBusy?.startsWith("docx-ats") ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : !isProTier ? (
                    <LockIcon className="h-4 w-4" />
                  ) : (
                    <FileText className="h-4 w-4" />
                  )}
                  Download Strict ATS Word (.docx)
                </span>
                <span className="text-[10px] text-muted-foreground">{!isProTier ? "Pro" : "0 Tables · 0 Boxes"}</span>
              </Button>
              {!isProTier && (
                <p className="px-1 text-[11px] leading-relaxed text-[#4a5a4f]">
                  True 1:1 MS Word (.docx) &amp; ZIP packages keep exact margins, fonts, and spacing — unlock with Monthly Pro ($12/mo) or a one-time Job Hunt Pass (zero auto-renewal).
                </p>
              )}
              {!["11", "12", "14"].includes(sId) && (
                <p className="px-1 text-[11px] leading-relaxed text-muted-foreground">
                  True Word keeps this template&apos;s exact 1:1 layout for Word editing &amp; direct email. For strict ATS portals, download <strong>Vector PDF</strong> or switch to an ATS-Native template (Series 11, 12, or 14).
                </p>
              )}

              <Button
                variant="outline"
                className="w-full justify-between rounded-xl"
                disabled={Boolean(exportBusy)}
                onClick={() => handlePrintVectorPdf("combined")}
              >
                <span className="flex items-center gap-2">
                  <Layers className="h-4 w-4" /> Combine Resume + Cover Letter (PDF)
                </span>
                <span className="text-[10px] text-muted-foreground">Merged</span>
              </Button>

              <Button
                variant="outline"
                className="w-full justify-between rounded-xl"
                disabled={Boolean(exportBusy)}
                onClick={handleExportZipBundle}
              >
                <span className="flex items-center gap-2">
                  {exportBusy === "zip" ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Package className="h-4 w-4" />
                  )}
                  Full Application Bundle (.zip)
                </span>
                <span className="text-[10px] text-muted-foreground">3 DOCX + TXT</span>
              </Button>

              <Button
                variant="outline"
                className="w-full justify-between rounded-xl"
                disabled={Boolean(exportBusy)}
                onClick={handleExportTxt}
              >
                <span className="flex items-center gap-2">
                  <FileText className="h-4 w-4" /> Download Plain Text (.txt)
                </span>
                <span className="text-[10px] text-[#33613d]">ATS Raw</span>
              </Button>
            </div>
          </div>

          <div className="space-y-2.5 rounded-2xl border border-border bg-muted/30 p-4">
            <div className="flex items-center justify-between">
              <div className="text-xs font-bold uppercase tracking-wider text-foreground">
                2. Original {tplMeta.name} Package
              </div>
              <Badge variant="outline" className="rounded-full text-[10px]">
                Master Files
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              Direct downloads of the master `.docx`, `.pdf`, and Google Docs template files.
            </p>

            <div className="max-h-[210px] space-y-1.5 overflow-y-auto pr-1 pt-1">
              {tplMeta.files
                .filter((f) => f.size === (doc.settings?.pageSize === "Letter" ? "letter" : "a4"))
                .map((f, i) => (
                  <a
                    key={i}
                    href={f.url || f.path}
                    download
                    className="flex items-center justify-between rounded-xl border border-border bg-card px-3 py-2 text-xs font-medium transition-colors hover:border-primary hover:bg-sage-mist/30"
                  >
                    <span className="capitalize">
                      {f.doc} {f.pages ? `(${f.pages}P)` : ""} — {f.size.toUpperCase()}
                    </span>
                    <Badge variant="secondary" className="uppercase text-[10px]">
                      .{f.format}
                    </Badge>
                  </a>
                ))}

              {tplMeta.gdocs.slice(0, 4).map((g) => (
                <a
                  key={g.id}
                  href={g.url}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center justify-between rounded-xl border border-sage-line bg-sage-mist/30 px-3 py-2 text-xs font-medium text-primary hover:bg-sage-mist"
                >
                  <span className="truncate">{g.label || `Google Docs — ${g.doc}`}</span>
                  <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                </a>
              ))}
            </div>
          </div>
        </div>
      </ResponsiveModal>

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
        description="Save named milestones or restore any previous version. Restoring automatically backs up your current draft first."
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
              dbVersions.map((v) => (
                <div
                  key={v.id}
                  className="flex items-center justify-between rounded-xl border border-border bg-card p-3"
                >
                  <div>
                    <div className="flex items-center gap-2 text-xs font-semibold">
                      <span>{v.label}</span>
                      <Badge variant="outline" className="text-[9px] uppercase">
                        {v.trigger}
                      </Badge>
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      Template {v.seriesId} · {new Date(v.savedAt).toLocaleString()}
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    className="rounded-full text-xs"
                    onClick={() => handleRestoreSnapshot(v.id)}
                  >
                    Restore
                  </Button>
                </div>
              ))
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
        onCreateNewFromImport={(merged, title) => {
          const created = addDoc("resume", title, {
            series: sId,
            template: sId,
            content: merged,
          });
          toast.success(`Created "${title}" from imported resume`);
          router.push(`/editor/${created.id}`);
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
                    const updated = await apiUpsertShareLink(doc.id, { showContact: v });
                    setShareLink(updated);
                    toast.success(v ? "Contact details visible on link" : "Contact details hidden on link");
                  }}
                />
              </div>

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
                  Stored: {masterProfile.experience.length} roles · {masterProfile.education.length} education ·{" "}
                  {masterProfile.skills.length} skills · Updated{" "}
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