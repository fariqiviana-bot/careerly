export interface UploadedMediaAsset {
  id: string;
  url: string;
  kind: "photo" | "signature";
  mimeType: string;
  sizeBytes: number;
  width?: number | null;
  height?: number | null;
}

export async function apiUploadMedia(
  file: File,
  kind: "photo" | "signature",
  documentId?: string
): Promise<UploadedMediaAsset> {
  const form = new FormData();
  form.append("file", file);
  form.append("kind", kind);
  if (documentId) form.append("documentId", documentId);

  const res = await fetch("/api/media/upload", {
    method: "POST",
    body: form,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `Image upload failed (${res.status})`);
  }
  return data.asset as UploadedMediaAsset;
}
