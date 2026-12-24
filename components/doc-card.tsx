"use client";
import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { apiDownloadTxt } from "@/lib/api/export-client";
import { useStore, type Doc } from "@/lib/store";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  DropdownMenuSub,
  DropdownMenuSubTrigger,
  DropdownMenuSubContent,
} from "@/components/ui/dropdown-menu";
import { ResponsiveModal, DangerConfirm, Field } from "@/components/shared";
import { TEMPLATE_CATALOG } from "@/lib/template-catalog";
import { LiveDocThumb } from "@/components/render/live-thumb";
import {
  MoreHorizontal,
  Pin,
  Pencil,
  Copy,
  Sparkles,
  Download,
  Trash2,
  FileText,
  Globe,
} from "lucide-react";
import { cn } from "@/lib/utils";

function formatEditedDate(raw?: string): string {
  if (!raw) return "Just now";
  const d = new Date(raw);
  if (isNaN(d.getTime())) return raw;
  return d.toLocaleDateString();
}

function docTypeLabel(type: Doc["type"]): string {
  switch (type) {
    case "cover":
      return "Cover letter";
    case "tailored":
      return "Tailored";
    case "website":
      return "Website";
    default:
      return "Resume";
  }
}

export function DocCard({ doc }: { doc: Doc }) {
  const router = useRouter();
  const { removeDoc, duplicateDoc, renameDoc, togglePinDoc } = useStore();
  const [modal, setModal] = useState<"" | "rename" | "delete">("");
  const [title, setTitle] = useState(doc.title);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  useEffect(() => {
    setTitle(doc.title);
  }, [doc.title]);

  const sId = doc.series || doc.template || "11";
  const tplMeta = TEMPLATE_CATALOG.find((t) => t.id === sId) || TEMPLATE_CATALOG[3];
  const publicUrl = doc.type === "website" ? `/cv/${doc.slug || doc.id}` : `/s/${doc.id}`;
  const cleanTitle = doc.title.replace(/^Series\s+\d+\s*[—\-·]\s*/i, "");
  const scoreVal = Number.isFinite(Number(doc.score)) ? Math.round(Number(doc.score)) : 0;

  const download = async (fmt: "PDF" | "DOCX" | "TXT") => {
    if (fmt === "PDF") {
      router.push(`/editor/${doc.id}?download=pdf`);
      return;
    }
    if (fmt === "DOCX") {
      router.push(`/editor/${doc.id}?download=docx`);
      return;
    }
    try {
      await apiDownloadTxt({
        fileName: doc.content?.name || cleanTitle,
        content: doc.content || {},
        visibility: (doc as any).visibility || {},
        sectionOrder: (doc as any).sectionOrder || [],
        customLabels: (doc as any).customLabels || {},
      });
      toast.success("ATS Plain-Text (.txt) downloaded");
    } catch {
      toast.error("Plain-text export failed");
    }
  };

  return (
    <>
      <div className="group flex min-w-0 flex-col">
        {/* 300px Preview Tile (radius 16px, soft cream -> sage dotted gradient, scaled paper inside) */}
        <div
          role="button"
          tabIndex={0}
          onClick={() => router.push(`/editor/${doc.id}`)}
          onKeyDown={(e) => e.key === "Enter" && router.push(`/editor/${doc.id}`)}
          className="v5-doc-tile-bg relative flex h-[300px] w-full cursor-pointer items-center justify-center overflow-hidden rounded-[16px] p-4 ring-1 ring-[#EFEFEE] transition-all duration-200 group-hover:-translate-y-[3px] group-hover:ring-[#E7E7E6] group-hover:shadow-[0_14px_30px_-18px_rgba(14,16,15,0.22)]"
        >
          {/* Scaled Paper Inside Tile */}
          <div className="v5-resume-paper relative aspect-[210/297] h-full max-w-full overflow-hidden rounded-[3px] bg-white">
            {doc.type === "website" ? (
              <div className="relative flex h-full w-full overflow-hidden bg-[#f7efe2] text-left">
                <div className="flex w-[34%] flex-col items-center bg-[#2d2d2d] pt-5 text-white">
                  <div
                    className="flex h-7 w-7 items-center justify-center rounded-full text-[11px] font-semibold"
                    style={{ background: doc.accent || "#17432F" }}
                  >
                    {(doc.content.name || "V")[0]}
                  </div>
                </div>
                <div className="flex flex-1 flex-col">
                  <div className="bg-[#ede2d0] py-4 text-center text-[11px] font-bold text-[#3b3b3b]">
                    {doc.content.name}
                  </div>
                  <div className="p-2.5 text-[8.5px] text-[#5a5751]">{doc.content.email}</div>
                </div>
              </div>
            ) : (
              <LiveDocThumb doc={doc} />
            )}
          </div>

          {/* Pin Badge Top-Left (white 75% blur) */}
          {doc.pinned && (
            <span
              title="Pinned"
              className="absolute left-2.5 top-2.5 inline-flex h-6 w-6 items-center justify-center rounded-[7px] bg-white/75 text-[#0E100F] ring-1 ring-black/[0.06] backdrop-blur-sm"
            >
              <Pin strokeWidth={1.5} className="h-3.5 w-3.5" />
            </span>
          )}

          {/* Type Chip Top-Right */}
          <span className="absolute right-2.5 top-2.5 inline-flex items-center rounded-[6px] bg-white/85 px-2 py-0.5 text-[11px] font-medium text-[#4A4F4C] ring-1 ring-black/[0.06] backdrop-blur-sm">
            {docTypeLabel(doc.type)}
          </span>

          {/* Hover CTA: Edit in Studio (flat forest #17432F, radius 10px) */}
          <div className="pointer-events-none absolute inset-x-3 bottom-3 translate-y-1.5 opacity-0 transition-all duration-200 group-hover:translate-y-0 group-hover:opacity-100">
            <span className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-[10px] bg-[#17432F] px-3 text-[13px] font-semibold text-white shadow-[0_10px_20px_-10px_rgba(14,16,15,0.45)]">
              <Pencil strokeWidth={1.5} className="h-3.5 w-3.5" />
              Edit in Studio
            </span>
          </div>
        </div>

        {/* Card Footer: Title, "Series · Edited", Score Dot (if score > 0), ⋯ Menu */}
        <div className="mt-2.5 flex items-start justify-between gap-2 px-0.5">
          <div className="min-w-0 flex-1">
            <div className="truncate text-[13.5px] font-semibold text-[#0E100F]">
              {cleanTitle}
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[12px] text-[#878C89]">
              <span className="truncate">
                {tplMeta?.name || "Classic Template"} · Edited {formatEditedDate(doc.updatedAt)}
              </span>
              {scoreVal > 0 && (
                <span className="inline-flex shrink-0 items-center gap-1 tabular-nums text-[#4A4F4C]">
                  <span
                    className={cn(
                      "h-1.5 w-1.5 rounded-full",
                      scoreVal >= 70 ? "bg-[#22704C]" : "bg-[#A34E62]"
                    )}
                  />
                  {scoreVal}%
                </span>
              )}
            </div>
          </div>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Document actions"
                className="h-7 w-7 shrink-0 rounded-[8px] text-[#4A4F4C] hover:bg-[#F1F2F0] hover:text-[#0E100F]"
              >
                <MoreHorizontal strokeWidth={1.5} className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52">
              <DropdownMenuItem onClick={() => router.push(`/editor/${doc.id}`)}>
                <Pencil strokeWidth={1.5} className="mr-2 h-4 w-4" />
                Edit in Studio
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => router.push(publicUrl)}>
                <Globe strokeWidth={1.5} className="mr-2 h-4 w-4" />
                View shared link
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => {
                  setTitle(cleanTitle);
                  setModal("rename");
                }}
              >
                <FileText strokeWidth={1.5} className="mr-2 h-4 w-4" />
                Rename
              </DropdownMenuItem>
              <DropdownMenuItem
                disabled={busyAction === "duplicate"}
                onClick={async () => {
                  if (busyAction) return;
                  setBusyAction("duplicate");
                  try {
                    const copyId = await duplicateDoc(doc.id);
                    if (copyId) toast.success("Document duplicated");
                    else toast.error("Failed to duplicate document");
                  } catch (err: any) {
                    const isPaywall =
                      err?.name === "PaywallError" ||
                      err?.code === "PAYWALL_LIMIT_REACHED" ||
                      err?.status === 402 ||
                      err?.status === 403;
                    toast.error(
                      err?.message || "Failed to duplicate document",
                      isPaywall
                        ? {
                            action: {
                              label: "See Plans",
                              onClick: () => router.push("/pricing"),
                            },
                          }
                        : undefined
                    );
                  } finally {
                    setBusyAction(null);
                  }
                }}
              >
                <Copy strokeWidth={1.5} className="mr-2 h-4 w-4" />
                Duplicate
              </DropdownMenuItem>
              <DropdownMenuItem
                disabled={busyAction === "pin"}
                onClick={async () => {
                  if (busyAction) return;
                  setBusyAction("pin");
                  try {
                    const nextPinned = !doc.pinned;
                    const ok = await togglePinDoc(doc.id, nextPinned);
                    if (ok) toast.success(nextPinned ? "Document pinned" : "Document unpinned");
                    else toast.error("Failed to update pin status");
                  } finally {
                    setBusyAction(null);
                  }
                }}
              >
                <Pin strokeWidth={1.5} className="mr-2 h-4 w-4" />
                {doc.pinned ? "Unpin" : "Pin"}
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => router.push(`/editor/${doc.id}?tab=tailor`)}>
                <Sparkles strokeWidth={1.5} className="mr-2 h-4 w-4" />
                Tailor to job
              </DropdownMenuItem>
              <DropdownMenuSub>
                <DropdownMenuSubTrigger>
                  <Download strokeWidth={1.5} className="mr-2 h-4 w-4" />
                  Download
                </DropdownMenuSubTrigger>
                <DropdownMenuSubContent>
                  <DropdownMenuItem onClick={() => download("PDF")}>PDF</DropdownMenuItem>
                  <DropdownMenuItem onClick={() => download("DOCX")}>DOCX</DropdownMenuItem>
                  <DropdownMenuItem onClick={() => download("TXT")}>TXT</DropdownMenuItem>
                </DropdownMenuSubContent>
              </DropdownMenuSub>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                className="text-[#A34E62] focus:bg-[#F8EFF1] focus:text-[#A34E62]"
                onClick={() => setModal("delete")}
              >
                <Trash2 strokeWidth={1.5} className="mr-2 h-4 w-4" />
                Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      <ResponsiveModal
        open={modal === "rename"}
        onOpenChange={(b) => !b && setModal("")}
        title="Rename document"
        footer={
          <Button
            disabled={busyAction === "rename" || !title.trim()}
            onClick={async () => {
              const trimmed = title.trim();
              if (!trimmed || busyAction) return;
              setBusyAction("rename");
              try {
                const ok = await renameDoc(doc.id, trimmed);
                if (ok) {
                  setModal("");
                  toast.success("Document renamed");
                } else {
                  toast.error("Failed to rename document");
                }
              } finally {
                setBusyAction(null);
              }
            }}
          >
            Save
          </Button>
        }
      >
        <Field label="Title">
          <Input value={title} onChange={(e) => setTitle(e.target.value)} />
        </Field>
      </ResponsiveModal>

      <DangerConfirm
        open={modal === "delete"}
        onOpenChange={(b) => !b && setModal("")}
        title="Delete document?"
        desc={`"${cleanTitle}" will be moved to Trash for 30 days before permanent purge.`}
        onConfirm={async () => {
          const ok = await removeDoc(doc.id);
          if (ok) toast.success("Document deleted");
          else toast.error("Failed to delete document — restored");
        }}
      />
    </>
  );
}