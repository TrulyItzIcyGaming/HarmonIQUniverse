import { defineConfig } from "astro/config";
import sitemap from "@astrojs/sitemap";
const site = process.env.SITE_URL || process.env.CF_PAGES_URL || undefined;
export default defineConfig({
  site,
  integrations: site ? [sitemap()] : [],
  trailingSlash: "always",
  build: { inlineStylesheets: "never" },
});
