/**
 * Browser-and-server-safe structured AST for rich-text resume content.
 * Preserves **bold** formatting and [label](https://...) links losslessly
 * while strictly degrading unsafe link schemes (javascript:, data:, vbscript:, file:)
 * to plain text. Zero node:*, Prisma, React, or Next.js imports allowed.
 */

export type RichTextBlock =
  | { type: "text"; text: string }
  | { type: "bold"; text: string }
  | { type: "link"; text: string; href: string };

/**
 * Validates that a link href uses strictly http: or https: and contains no
 * whitespace, control characters, or markdown-breaking parentheses.
 * Returns the original trimmed href on success for lossless round-tripping, or null.
 */
export function normalizeSafeLinkHref(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2048) return null;
  if (/[\s\u0000-\u001f\u007f<>()"`]/.test(trimmed)) return null;
  if (/^(?:javascript|data|vbscript|file):/i.test(trimmed)) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    if (!parsed.hostname) return null;
    return trimmed;
  } catch {
    return null;
  }
}

function coalesceTextBlocks(blocks: RichTextBlock[]): RichTextBlock[] {
  const out: RichTextBlock[] = [];
  for (const b of blocks) {
    if (!b.text) continue;
    if (b.type === "text" && out.length > 0 && out[out.length - 1].type === "text") {
      out[out.length - 1] = { type: "text", text: out[out.length - 1].text + b.text };
    } else {
      out.push(b);
    }
  }
  return out;
}

/**
 * Normalizes an array of RichTextBlock items, degrading unsafe link hrefs to plain text.
 */
export function normalizeRichTextBlocks(blocks: RichTextBlock[]): RichTextBlock[] {
  if (!Array.isArray(blocks) || blocks.length === 0) return [];
  const out: RichTextBlock[] = [];
  for (const block of blocks) {
    if (!block || typeof block !== "object") continue;
    const text = typeof block.text === "string" ? block.text.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "") : "";
    if (!text) continue;
    if (block.type === "bold") {
      const cleanBold = text.replace(/\*\*/g, "");
      if (cleanBold) out.push({ type: "bold", text: cleanBold });
    } else if (block.type === "link") {
      const safeHref = normalizeSafeLinkHref((block as { href?: unknown }).href);
      if (safeHref) {
        const cleanLabel = text.replace(/[\r\n]+/g, " ").replace(/\]/g, "");
        if (cleanLabel) out.push({ type: "link", text: cleanLabel, href: safeHref });
      } else {
        out.push({ type: "text", text });
      }
    } else {
      out.push({ type: "text", text });
    }
  }
  return coalesceTextBlocks(out);
}

function findClosingParen(input: string, openIdx: number): number {
  let depth = 1;
  for (let i = openIdx + 1; i < input.length; i++) {
    const ch = input[i];
    if (ch === "(") depth++;
    else if (ch === ")") {
      depth--;
      if (depth === 0) return i;
    } else if (ch === "\n") {
      return -1;
    }
  }
  return -1;
}

/**
 * Parses inline markdown containing **bold** spans and [label](href) links into
 * RichTextBlock[]. Unsafe link protocols are degraded to plain text blocks.
 */
export function parseMarkdownToBlocks(input: string): RichTextBlock[] {
  if (typeof input !== "string" || !input) return [];
  const src = input.replace(/\r\n?/g, "\n").slice(0, 20_000);
  const blocks: RichTextBlock[] = [];
  let cursor = 0;

  while (cursor < src.length) {
    const boldIdx = src.indexOf("**", cursor);
    const linkIdx = src.indexOf("[", cursor);

    let nextIdx = -1;
    let kind: "bold" | "link" | null = null;
    if (boldIdx !== -1 && (linkIdx === -1 || boldIdx <= linkIdx)) {
      nextIdx = boldIdx;
      kind = "bold";
    } else if (linkIdx !== -1) {
      nextIdx = linkIdx;
      kind = "link";
    }

    if (nextIdx === -1 || !kind) {
      blocks.push({ type: "text", text: src.slice(cursor) });
      break;
    }

    if (nextIdx > cursor) {
      blocks.push({ type: "text", text: src.slice(cursor, nextIdx) });
    }

    if (kind === "bold") {
      const endBold = src.indexOf("**", nextIdx + 2);
      if (endBold !== -1 && endBold > nextIdx + 2) {
        const inner = src.slice(nextIdx + 2, endBold);
        if (!inner.includes("\n")) {
          blocks.push({ type: "bold", text: inner });
          cursor = endBold + 2;
          continue;
        }
      }
      blocks.push({ type: "text", text: "**" });
      cursor = nextIdx + 2;
    } else {
      const closeBracket = src.indexOf("]", nextIdx + 1);
      if (closeBracket !== -1 && src[closeBracket + 1] === "(") {
        const closeParen = findClosingParen(src, closeBracket + 1);
        if (closeParen !== -1) {
          const label = src.slice(nextIdx + 1, closeBracket);
          const rawHref = src.slice(closeBracket + 2, closeParen).trim();
          const safeHref = normalizeSafeLinkHref(rawHref);
          if (label && !label.includes("\n")) {
            if (safeHref) {
              blocks.push({ type: "link", text: label, href: safeHref });
            } else {
              // Degrade unsafe or invalid link protocols to plain text
              blocks.push({ type: "text", text: label });
            }
            cursor = closeParen + 1;
            continue;
          }
        }
      }
      blocks.push({ type: "text", text: "[" });
      cursor = nextIdx + 1;
    }
  }

  return coalesceTextBlocks(blocks);
}

/**
 * Serializes RichTextBlock[] back to inline markdown, re-verifying every link href
 * so unsafe URLs are always degraded to plain text.
 */
export function serializeBlocksToMarkdown(blocks: RichTextBlock[]): string {
  const normalized = normalizeRichTextBlocks(blocks);
  return normalized
    .map((b) => {
      if (b.type === "bold") return `**${b.text}**`;
      if (b.type === "link") {
        const safeHref = normalizeSafeLinkHref(b.href);
        return safeHref ? `[${b.text}](${safeHref})` : b.text;
      }
      return b.text;
    })
    .join("");
}

/**
 * Extracts visible plain text (no markdown syntax, no raw hrefs) for clean
 * fact-guard verification and ATS plain-text rendering.
 */
export function extractPlainTextFromBlocks(blocks: RichTextBlock[]): string {
  if (!Array.isArray(blocks) || blocks.length === 0) return "";
  return blocks
    .map((b) => (b && typeof b.text === "string" ? b.text : ""))
    .join("");
}
