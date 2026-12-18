export function getSiteUrl(): string {
  return (process.env.APP_URL || process.env.NEXT_PUBLIC_APP_URL || "https://farnavi.com")
    .trim()
    .replace(/\/+$/, "");
}

export function getSiteUrlObject(): URL {
  try {
    return new URL(getSiteUrl());
  } catch {
    return new URL("https://farnavi.com");
  }
}

/**
 * Safely serializes JSON-LD for <script type="application/ld+json">,
 * escaping "<" as "\u003c" so </script> breakout is impossible.
 */
export function serializeJsonLd(data: Record<string, unknown>): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
