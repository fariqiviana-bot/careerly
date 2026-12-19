import type { MetadataRoute } from "next";

function getSiteUrl(): string {
  return (process.env.APP_URL || process.env.NEXT_PUBLIC_APP_URL || "https://farnavi.com")
    .trim()
    .replace(/\/+$/, "");
}

export default function robots(): MetadataRoute.Robots {
  const baseUrl = getSiteUrl();
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/try", "/ats-xray", "/pricing", "/templates", "/checker", "/tools", "/help", "/compare", "/cv/"],
        disallow: ["/api/", "/print/", "/s/", "/documents", "/settings", "/tracker", "/login"],
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
  };
}
