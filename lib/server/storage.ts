import crypto from "crypto";
import fs from "fs/promises";
import path from "path";
import { logger } from "@/lib/server/logger";

const LOCAL_STORAGE_ROOT = path.resolve(
  process.cwd(),
  (process.env.LOCAL_STORAGE_DIR || ".farnavi-storage").trim()
);
const LEGACY_UPLOAD_ROOT = path.resolve(process.cwd(), ".farnavi-uploads");
const S3_TIMEOUT_MS = 15_000;

interface S3Config {
  endpoint: string;
  bucket: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  publicBaseUrl: string;
}

function getS3Config(): S3Config | null {
  const endpoint = (process.env.S3_ENDPOINT || "").trim().replace(/\/+$/, "");
  const bucket = (process.env.S3_BUCKET || "").trim();
  const accessKeyId = (process.env.S3_ACCESS_KEY_ID || "").trim();
  const secretAccessKey = (process.env.S3_SECRET_ACCESS_KEY || "").trim();
  if (!endpoint || !bucket || !accessKeyId || !secretAccessKey) return null;
  const region = (process.env.S3_REGION || "auto").trim();
  const publicBaseUrl = (process.env.STORAGE_PUBLIC_URL || "").trim().replace(/\/+$/, "");
  return { endpoint, bucket, region, accessKeyId, secretAccessKey, publicBaseUrl };
}

function sha256Hex(data: Buffer | string): string {
  return crypto.createHash("sha256").update(data).digest("hex");
}

function hmac(key: Buffer | string, data: string): Buffer {
  return crypto.createHmac("sha256", key).update(data).digest();
}

function buildSigV4Headers(
  cfg: S3Config,
  method: "PUT" | "DELETE" | "GET",
  objectKey: string,
  body: Buffer,
  contentType?: string
): { url: string; headers: Record<string, string> } {
  const safeKey = objectKey.replace(/^\/+/, "");
  const urlObj = new URL(`${cfg.endpoint}/${cfg.bucket}/${safeKey}`);
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);
  const payloadHash = sha256Hex(body);

  const canonicalHeadersList: Array<[string, string]> = [
    ["host", urlObj.host],
    ["x-amz-content-sha256", payloadHash],
    ["x-amz-date", amzDate],
  ];
  if (contentType) canonicalHeadersList.push(["content-type", contentType]);
  canonicalHeadersList.sort((a, b) => a[0].localeCompare(b[0]));

  const canonicalHeaders = canonicalHeadersList.map(([k, v]) => `${k}:${v}\n`).join("");
  const signedHeaders = canonicalHeadersList.map(([k]) => k).join(";");
  const canonicalRequest = [
    method,
    urlObj.pathname,
    "",
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join("\n");

  const scope = `${dateStamp}/${cfg.region}/s3/aws4_request`;
  const stringToSign = ["AWS4-HMAC-SHA256", amzDate, scope, sha256Hex(canonicalRequest)].join("\n");

  const kDate = hmac(`AWS4${cfg.secretAccessKey}`, dateStamp);
  const kRegion = hmac(kDate, cfg.region);
  const kService = hmac(kRegion, "s3");
  const kSigning = hmac(kService, "aws4_request");
  const signature = crypto.createHmac("sha256", kSigning).update(stringToSign).digest("hex");

  const headers: Record<string, string> = {
    "x-amz-content-sha256": payloadHash,
    "x-amz-date": amzDate,
    Authorization: `AWS4-HMAC-SHA256 Credential=${cfg.accessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
  };
  if (contentType) headers["content-type"] = contentType;

  return { url: urlObj.toString(), headers };
}

async function fetchS3(url: string, init: RequestInit): Promise<Response> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), S3_TIMEOUT_MS);
  try {
    return await fetch(url, { ...init, signal: ctrl.signal });
  } finally {
    clearTimeout(timer);
  }
}

function resolveLocalPath(root: string, storageKey: string): string {
  const safe = storageKey.replace(/[^a-zA-Z0-9/_.-]/g, "_").replace(/\.\./g, "");
  const full = path.resolve(root, safe);
  if (!full.startsWith(root + path.sep)) {
    throw new Error("Invalid storage path");
  }
  return full;
}

export async function putStorageObject(
  storageKey: string,
  buffer: Buffer,
  contentType: string
): Promise<{ driver: "s3" | "local"; publicUrl: string | null }> {
  const s3 = getS3Config();
  if (s3) {
    const { url, headers } = buildSigV4Headers(s3, "PUT", storageKey, buffer, contentType);
    const res = await fetchS3(url, { method: "PUT", headers, body: new Uint8Array(buffer) });
    if (!res.ok) {
      throw new Error(`Object storage upload failed (HTTP ${res.status})`);
    }
    const publicUrl = s3.publicBaseUrl ? `${s3.publicBaseUrl}/${storageKey.replace(/^\/+/, "")}` : null;
    return { driver: "s3", publicUrl };
  }

  const fullPath = resolveLocalPath(LOCAL_STORAGE_ROOT, storageKey);
  await fs.mkdir(path.dirname(fullPath), { recursive: true });
  await fs.writeFile(fullPath, buffer);
  return { driver: "local", publicUrl: null };
}

export async function getStorageObject(storageKey: string): Promise<Buffer | null> {
  const s3 = getS3Config();
  if (s3) {
    const { url, headers } = buildSigV4Headers(s3, "GET", storageKey, Buffer.alloc(0));
    const res = await fetchS3(url, { method: "GET", headers });
    if (!res.ok) return null;
    return Buffer.from(await res.arrayBuffer());
  }

  for (const root of [LOCAL_STORAGE_ROOT, LEGACY_UPLOAD_ROOT]) {
    try {
      const fullPath = resolveLocalPath(root, storageKey);
      return await fs.readFile(fullPath);
    } catch {}
  }
  return null;
}

export async function deleteStorageObject(storageKey: string): Promise<void> {
  const s3 = getS3Config();
  if (s3) {
    try {
      const { url, headers } = buildSigV4Headers(s3, "DELETE", storageKey, Buffer.alloc(0));
      await fetchS3(url, { method: "DELETE", headers });
    } catch (err) {
      logger.warn("storage.s3_delete_warning", { error: err });
    }
    return;
  }

  for (const root of [LOCAL_STORAGE_ROOT, LEGACY_UPLOAD_ROOT]) {
    try {
      const fullPath = resolveLocalPath(root, storageKey);
      await fs.unlink(fullPath);
    } catch {}
  }
}
