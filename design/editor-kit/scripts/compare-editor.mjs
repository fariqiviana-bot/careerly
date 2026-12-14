// FARNAVI · visual check: app editor screen vs golden reference
// Usage (dev server running):  node design/editor-kit/scripts/compare-editor.mjs <screen> [url]
// Example: node design/editor-kit/scripts/compare-editor.mjs 01-write-root "http://localhost:3000/editor/demo?panel=write"
// Output: design-check/app.png, golden.png, diff.png, compare.html (open it in a browser)
import { chromium } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const kit = path.resolve(here, "..");
const screen = process.argv[2];
const url = process.argv[3];
if (!screen || !url) { console.error("Usage: node compare-editor.mjs <screen e.g. 01-write-root> <app url>"); process.exit(1); }
const dir = fs.existsSync(path.join(kit, "golden", screen + ".html")) ? "golden" : "gallery";
const out = path.resolve(process.cwd(), "design-check", "editor-" + screen);
fs.mkdirSync(out, { recursive: true });

const VIEW = { width: 1440, height: 900 };
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
const ctx = await browser.newContext({ viewport: VIEW, deviceScaleFactor: 1, reducedMotion: "reduce" });
const page = await ctx.newPage();

async function shot(target, file) {
  await page.goto(target, { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts && document.fonts.ready);
  // RULE #1: the document page is a real template in the app and a placeholder in the golden, so hide its content on both sides
  await page.addStyleTag({ content: ".paper *, [data-ed-paper] * { visibility: hidden !important; }" });
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(out, file), fullPage: false });
}

await shot(pathToFileURL(path.join(kit, dir, screen + ".html")).href, "golden.png");
await shot(url, "app.png");

// pixel diff inside the browser (no extra packages)
const toData = (f) => "data:image/png;base64," + fs.readFileSync(path.join(out, f)).toString("base64");
await page.setContent("<canvas id=c></canvas>");
const result = await page.evaluate(async ([a, b]) => {
  const load = (src) => new Promise((r) => { const i = new Image(); i.onload = () => r(i); i.src = src; });
  const [ia, ib] = await Promise.all([load(a), load(b)]);
  const w = Math.min(ia.width, ib.width), h = Math.min(ia.height, ib.height);
  const c = document.getElementById("c"); c.width = w; c.height = h;
  const g = c.getContext("2d");
  g.drawImage(ia, 0, 0); const da = g.getImageData(0, 0, w, h);
  g.clearRect(0, 0, w, h); g.drawImage(ib, 0, 0); const db = g.getImageData(0, 0, w, h);
  const outImg = g.createImageData(w, h); let bad = 0;
  for (let i = 0; i < da.data.length; i += 4) {
    const d = Math.abs(da.data[i] - db.data[i]) + Math.abs(da.data[i + 1] - db.data[i + 1]) + Math.abs(da.data[i + 2] - db.data[i + 2]);
    const off = d > 60; if (off) bad++;
    const v = 255 - (da.data[i] + da.data[i + 1] + da.data[i + 2]) / 12;
    outImg.data[i] = off ? 220 : v; outImg.data[i + 1] = off ? 40 : v; outImg.data[i + 2] = off ? 60 : v; outImg.data[i + 3] = 255;
  }
  g.putImageData(outImg, 0, 0);
  return { diff: c.toDataURL("image/png"), pct: (100 * bad) / (w * h), size: [ia.width, ia.height, ib.width, ib.height] };
}, [toData("golden.png"), toData("app.png")]);
fs.writeFileSync(path.join(out, "diff.png"), Buffer.from(result.diff.split(",")[1], "base64"));

fs.writeFileSync(path.join(out, "compare.html"), `<!doctype html><meta charset=utf-8><title>Editor ${screen} vs golden</title>
<style>body{font:14px system-ui;margin:20px;background:#eee}.w{position:relative;display:inline-block}#t{position:absolute;left:0;top:0;opacity:.5}
.row{display:flex;gap:16px;align-items:flex-start}img{max-width:100%;box-shadow:0 0 0 1px #ccc}</style>
<h2>Editor ${screen} vs golden · ${result.pct.toFixed(2)}% pixels differ</h2>
<p>Golden ${result.size[0]}×${result.size[1]} · App ${result.size[2]}×${result.size[3]}. Overlay opacity: <input type=range min=0 max=100 value=50 oninput="t.style.opacity=this.value/100"></p>
<div class=w><img src="golden.png"><img id=t src="app.png"></div>
<h3>Red = different</h3><img src="diff.png">
<h3>Side by side</h3><div class=row><div>Golden<br><img src="golden.png"></div><div>App<br><img src="app.png"></div></div>`);

console.log(`Diff: ${result.pct.toFixed(2)}% of pixels · golden ${result.size[0]}x${result.size[1]} · app ${result.size[2]}x${result.size[3]}`);
console.log(`Open ${path.join(out, "compare.html")}`);
await browser.close();
