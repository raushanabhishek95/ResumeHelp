import type { MetadataRoute } from "next";

const BASE_URL = "https://resumehelp.in";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    {
      url: BASE_URL,
      lastModified: "2026-12-17",
    },
    {
      url: `${BASE_URL}/free-resume-check`,
      lastModified: "2026-12-17",
    },
    {
      url: `${BASE_URL}/order`,
      lastModified: "2026-12-17",
    },
    {
      url: `${BASE_URL}/about`,
      lastModified: "2026-12-17",
    },
    {
      url: `${BASE_URL}/contact`,
      lastModified: "2026-12-17",
    },
    {
      url: `${BASE_URL}/privacy`,
      lastModified: "2026-12-17",
    },
    {
      url: `${BASE_URL}/terms`,
      lastModified: "2026-12-17",
    },
    {
      url: `${BASE_URL}/refund-policy`,
      lastModified: "2026-12-17",
    },
  ];
}
