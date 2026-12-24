#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import JSZip from "jszip";

const extDir = path.resolve("extension");
const outDir = path.resolve("public/downloads");
const outFile = path.join(outDir, "farnavi-extension.zip");

const zip = new JSZip();

function addDir(currentDir, prefix = "") {
  const entries = fs.readdirSync(currentDir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
  for (const entry of entries) {
    const full = path.join(currentDir, entry.name);
    const relPosix = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      addDir(full, relPosix);
    } else if (entry.isFile()) {
      zip.file(relPosix, fs.readFileSync(full));
    }
  }
}

addDir(extDir);

const names = Object.keys(zip.files);
const bad = names.filter((n) => n.includes("\\"));
if (bad.length > 0) {
  throw new Error(`Backslash entries detected in zip: ${bad.join(", ")}`);
}

fs.mkdirSync(outDir, { recursive: true });
const buf = await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE", compressionOptions: { level: 9 } });
fs.writeFileSync(outFile, buf);
console.log(`[ZIP OK] ${outFile} (${buf.length} bytes, ${names.length} POSIX-slash entries)`);
