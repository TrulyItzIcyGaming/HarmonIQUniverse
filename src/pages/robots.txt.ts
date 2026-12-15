import type { APIRoute } from "astro";
export const GET: APIRoute = ({ site }) =>
  new Response(
    site
      ? "User-agent: *\nAllow: /\nSitemap: " +
          new URL("/sitemap-index.xml", site)
      : "User-agent: *\nDisallow: /",
  );
