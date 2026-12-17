import {
  getPdfRenderInternalSecret,
  PDF_RENDER_SECRET_HEADER,
} from "@/lib/server/pdf-render-store";

const SAFE_PDF_DATA_URI_RE =
  /^data:(?:image\/(?:png|jpeg|jpg|webp|gif)|font\/(?:woff2?|ttf|otf)|application\/(?:font-woff2?|x-font-woff|octet-stream));base64,/i;

export function isAllowedPdfDataUri(url: string): boolean {
  return typeof url === "string" && SAFE_PDF_DATA_URI_RE.test(url);
}

export function decidePdfRouteAction(params: {
  url: string;
  loopbackOrigin: string;
  allowedStorageOrigin: string | null;
}): "allow_loopback_with_secret" | "allow_plain" | "abort" {
  const { url, loopbackOrigin, allowedStorageOrigin } = params;
  if (url.startsWith("about:") || url.startsWith("blob:")) {
    return "allow_plain";
  }
  if (url.startsWith("data:")) {
    return isAllowedPdfDataUri(url) ? "allow_plain" : "abort";
  }
  try {
    const u = new URL(url);
    if (u.origin === loopbackOrigin) {
      return "allow_loopback_with_secret";
    }
    if (allowedStorageOrigin && u.origin === allowedStorageOrigin) {
      return "allow_plain";
    }
  } catch {}
  return "abort";
}
import type { Browser } from "playwright";

const MAX_CONCURRENT_RENDERS = 2;
const DEFAULT_MAX_QUEUED_RENDERS = 8;
const RENDER_TIMEOUT_MS = 28_000;
const QUEUE_WAIT_TIMEOUT_MS = 20_000;
const MAX_RENDERS_PER_BROWSER = 40;
const BROWSER_IDLE_TTL_MS = 5 * 60_000;

export class PdfBusyError extends Error {
  code = "PDF_QUEUE_FULL";
  constructor(message = "PDF renderer is busy. Please retry in a few seconds.") {
    super(message);
    this.name = "PdfBusyError";
  }
}

interface QueueItem {
  resolve: () => void;
  reject: (err: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

const g = globalThis as unknown as {
  __farnaviPdfBrowserPromise?: Promise<Browser> | null;
  __farnaviPdfActive?: number;
  __farnaviPdfQueue?: QueueItem[];
  __farnaviPdfRenderCount?: number;
  __farnaviPdfIdleTimer?: ReturnType<typeof setTimeout> | null;
  __farnaviPdfShutdownHooked?: boolean;
};

function getMaxQueue(): number {
  const n = Number(process.env.PDF_MAX_QUEUE || DEFAULT_MAX_QUEUED_RENDERS);
  return Number.isFinite(n) && n >= 1 ? Math.min(32, Math.floor(n)) : DEFAULT_MAX_QUEUED_RENDERS;
}

export function getPdfRendererStats() {
  return {
    active: g.__farnaviPdfActive ?? 0,
    queued: g.__farnaviPdfQueue?.length ?? 0,
    maxConcurrent: MAX_CONCURRENT_RENDERS,
    maxQueued: getMaxQueue(),
    rendersSinceLaunch: g.__farnaviPdfRenderCount ?? 0,
    recycleThreshold: MAX_RENDERS_PER_BROWSER,
    browserWarm: Boolean(g.__farnaviPdfBrowserPromise),
  };
}

export async function closePdfBrowserGracefully(): Promise<void> {
  if (g.__farnaviPdfIdleTimer) {
    clearTimeout(g.__farnaviPdfIdleTimer);
    g.__farnaviPdfIdleTimer = null;
  }
  const bp = g.__farnaviPdfBrowserPromise;
  g.__farnaviPdfBrowserPromise = null;
  g.__farnaviPdfRenderCount = 0;
  if (bp) {
    try {
      const b = await bp;
      await b.close();
    } catch {}
  }
}

function ensureShutdownHooks() {
  if (g.__farnaviPdfShutdownHooked) return;
  g.__farnaviPdfShutdownHooked = true;
  const onSignal = () => {
    void closePdfBrowserGracefully();
  };
  process.once("SIGTERM", onSignal);
  process.once("SIGINT", onSignal);
}

function scheduleIdleRecycle() {
  if (g.__farnaviPdfIdleTimer) clearTimeout(g.__farnaviPdfIdleTimer);
  const timer = setTimeout(() => {
    if ((g.__farnaviPdfActive ?? 0) === 0 && (g.__farnaviPdfQueue?.length ?? 0) === 0) {
      void closePdfBrowserGracefully();
    }
  }, BROWSER_IDLE_TTL_MS);
  if (typeof (timer as any).unref === "function") (timer as any).unref();
  g.__farnaviPdfIdleTimer = timer;
}

function acquireSlot(): Promise<void> {
  g.__farnaviPdfActive = g.__farnaviPdfActive ?? 0;
  g.__farnaviPdfQueue = g.__farnaviPdfQueue ?? [];
  if (g.__farnaviPdfActive < MAX_CONCURRENT_RENDERS) {
    g.__farnaviPdfActive++;
    return Promise.resolve();
  }
  if (g.__farnaviPdfQueue.length >= getMaxQueue()) {
    return Promise.reject(new PdfBusyError());
  }
  return new Promise((resolve, reject) => {
    const item: QueueItem = {
      resolve,
      reject,
      timer: setTimeout(() => {
        const idx = g.__farnaviPdfQueue?.indexOf(item) ?? -1;
        if (idx >= 0) g.__farnaviPdfQueue!.splice(idx, 1);
        reject(new PdfBusyError("PDF render queue wait timed out. Please retry."));
      }, QUEUE_WAIT_TIMEOUT_MS),
    };
    g.__farnaviPdfQueue!.push(item);
  });
}

function releaseSlot(): void {
  g.__farnaviPdfActive = Math.max(0, (g.__farnaviPdfActive ?? 1) - 1);
  const next = g.__farnaviPdfQueue?.shift();
  if (next) {
    clearTimeout(next.timer);
    g.__farnaviPdfActive++;
    next.resolve();
    return;
  }
  if (g.__farnaviPdfActive === 0) {
    if ((g.__farnaviPdfRenderCount ?? 0) >= MAX_RENDERS_PER_BROWSER) {
      void closePdfBrowserGracefully();
    } else {
      scheduleIdleRecycle();
    }
  }
}

async function getBrowser(): Promise<Browser> {
  ensureShutdownHooks();
  if (g.__farnaviPdfBrowserPromise) {
    try {
      const existing = await g.__farnaviPdfBrowserPromise;
      if (existing.isConnected()) return existing;
    } catch {
      g.__farnaviPdfBrowserPromise = null;
    }
  }

  g.__farnaviPdfRenderCount = 0;
  g.__farnaviPdfBrowserPromise = (async () => {
    const pw = await import("playwright-core").catch(() => import("playwright"));
    const baseArgs = [
      "--no-sandbox",
      "--disable-setuid-sandbox",
      "--disable-dev-shm-usage",
      "--disable-gpu",
      "--font-render-hinting=none",
    ];
    const customExe = (process.env.PLAYWRIGHT_EXECUTABLE_PATH || "").trim();
    const candidates: Array<Record<string, any>> = [
      ...(customExe ? [{ executablePath: customExe, headless: true, args: baseArgs }] : []),
      { headless: true, channel: "chromium", args: baseArgs },
      { headless: true, args: baseArgs },
      { headless: true, channel: "msedge", args: baseArgs },
      { headless: true, channel: "chrome", args: baseArgs },
    ];

    let browser: Browser | null = null;
    let lastErr: unknown = null;
    for (const opts of candidates) {
      try {
        browser = await pw.chromium.launch(opts);
        break;
      } catch (err) {
        lastErr = err;
      }
    }
    if (!browser) {
      throw lastErr || new Error("No Chromium/Edge/Chrome executable available for server PDF rendering");
    }
    browser.on("disconnected", () => {
      g.__farnaviPdfBrowserPromise = null;
      g.__farnaviPdfRenderCount = 0;
    });
    return browser;
  })();

  try {
    return await g.__farnaviPdfBrowserPromise;
  } catch (err) {
    g.__farnaviPdfBrowserPromise = null;
    throw err;
  }
}

export async function renderVectorPdfFromLoopback(params: {
  origin: string;
  docId: string;
  seriesId: string;
  mode: "resume" | "cover" | "references" | "combined";
  pageSize: "A4" | "Letter";
  renderToken: string;
}): Promise<Buffer> {
  const parsedOrigin = new URL(params.origin);
  if (!["127.0.0.1", "localhost"].includes(parsedOrigin.hostname)) {
    throw new Error("PDF renderer strictly requires a loopback origin");
  }

  const allowedStorageOrigin = (() => {
    const raw = (process.env.STORAGE_PUBLIC_URL || "").trim();
    if (!raw) return null;
    try {
      return new URL(raw).origin;
    } catch {
      return null;
    }
  })();

  await acquireSlot();
  let context: any = null;
  try {
    const browser = await getBrowser();
    g.__farnaviPdfRenderCount = (g.__farnaviPdfRenderCount ?? 0) + 1;
    context = await browser.newContext({
      viewport: { width: 1200, height: 1600 },
      deviceScaleFactor: 2,
    });
    const page = await context.newPage();

    await page.route("**/*", (route: any) => {
      const url = route.request().url();
      const decision = decidePdfRouteAction({
        url,
        loopbackOrigin: parsedOrigin.origin,
        allowedStorageOrigin,
      });
      if (decision === "allow_loopback_with_secret") {
        return route.continue({
          headers: {
            ...route.request().headers(),
            [PDF_RENDER_SECRET_HEADER]: getPdfRenderInternalSecret(),
          },
        });
      }
      if (decision === "allow_plain") {
        return route.continue();
      }
      return route.abort();
    });

    const targetUrl =
      `${parsedOrigin.origin}/print/${encodeURIComponent(params.docId)}` +
      `?mode=${encodeURIComponent(params.mode)}` +
      `&series=${encodeURIComponent(params.seriesId)}` +
      `&renderToken=${encodeURIComponent(params.renderToken)}`;

    await page.goto(targetUrl, { waitUntil: "networkidle", timeout: RENDER_TIMEOUT_MS });
    await page.waitForFunction(
      () => (window as any).__FARNAVI_PRINT_READY === true,
      { timeout: RENDER_TIMEOUT_MS }
    );
    await page.emulateMedia({ media: "print" });

    const pdfBytes = await page.pdf({
      format: params.pageSize === "Letter" ? "Letter" : "A4",
      printBackground: true,
      preferCSSPageSize: true,
      margin: { top: "0", right: "0", bottom: "0", left: "0" },
    });

    return Buffer.from(pdfBytes);
  } finally {
    if (context) {
      await context.close().catch(() => {});
    }
    releaseSlot();
  }
}
