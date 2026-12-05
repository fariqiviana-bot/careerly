import type { Browser } from "playwright";

const MAX_CONCURRENT_RENDERS = 2;
const RENDER_TIMEOUT_MS = 28_000;

interface QueueItem {
  resolve: () => void;
}

const g = globalThis as unknown as {
  __farnaviPdfBrowserPromise?: Promise<Browser> | null;
  __farnaviPdfActive?: number;
  __farnaviPdfQueue?: QueueItem[];
};

function acquireSlot(): Promise<void> {
  g.__farnaviPdfActive = g.__farnaviPdfActive ?? 0;
  g.__farnaviPdfQueue = g.__farnaviPdfQueue ?? [];
  if (g.__farnaviPdfActive < MAX_CONCURRENT_RENDERS) {
    g.__farnaviPdfActive++;
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    g.__farnaviPdfQueue!.push({ resolve });
  });
}

function releaseSlot(): void {
  g.__farnaviPdfActive = Math.max(0, (g.__farnaviPdfActive ?? 1) - 1);
  const next = g.__farnaviPdfQueue?.shift();
  if (next) {
    g.__farnaviPdfActive++;
    next.resolve();
  }
}

async function getBrowser(): Promise<Browser> {
  if (g.__farnaviPdfBrowserPromise) {
    try {
      const existing = await g.__farnaviPdfBrowserPromise;
      if (existing.isConnected()) return existing;
    } catch {
      g.__farnaviPdfBrowserPromise = null;
    }
  }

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
  // Strict loopback origin enforcement (anti-SSRF)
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
    context = await browser.newContext({
      viewport: { width: 1200, height: 1600 },
      deviceScaleFactor: 2,
    });
    const page = await context.newPage();

    // Block all external outbound requests during render (anti-SSRF + faster deterministic render)
    await page.route("**/*", (route: any) => {
      const url = route.request().url();
      if (url.startsWith("data:") || url.startsWith("blob:") || url.startsWith("about:")) {
        return route.continue();
      }
      try {
        const u = new URL(url);
        if (u.origin === parsedOrigin.origin || (allowedStorageOrigin && u.origin === allowedStorageOrigin)) {
          return route.continue();
        }
      } catch {}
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
