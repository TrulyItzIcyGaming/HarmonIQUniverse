import { chromium } from "playwright";
import { serve } from "./server.mjs";
import { build } from "astro";
import fs from "node:fs";
import assert from "node:assert/strict";
import path from "node:path";
const root = fs.mkdtempSync(path.resolve(".fixture-"));
const base = "http://127.0.0.1:4179";
const sample = {
  published: true,
  featured: true,
  title: "Fixture",

  channel: "music",
  summary: "Test description",
  date: "2026-01-01",
};
const records = [
  {
    slug: "test",
    kind: "release",
    format: "EP",
    tracks: [{ title: "A", lyrics: "Test lyric" }],
    spotify: "album/" + "a".repeat(22),
  },
  {
    slug: "print",
    kind: "product",
    division: "Official merchandise",
    price: "Test price",
    url: "https://example.invalid/print",
  },
  {
    slug: "disc",
    kind: "product",
    release: "test",
    division: "Physical music",
    price: "Test price",
    url: "https://example.invalid/disc",
  },
  {
    slug: "film",
    channel: "side-quest",
    kind: "project",
    format: "Interview",
    body: ["Test paragraph"],
  },
  {
    slug: "essay",
    channel: "side-quest",
    kind: "article",
    format: "Essay",
    body: ["Test paragraph"],
  },
  {
    slug: "video",
    channel: "gaming",
    kind: "video",
    format: "Series",
    youtube: "12345678901",
  },
  {
    slug: "draft",
    kind: "article",
    published: false,
    format: "Essay",
    body: ["draft"],
  },
  {
    slug: "unsafe",
    kind: "product",
    price: "invalid",
    url: "javascript:void(0)",
    division: "Physical music",
  },
];
try {
  for (const f of [
    "data",
    "src",
    "public",
    "astro.config.mjs",
    "tsconfig.json",
  ])
    fs.cpSync(f, path.join(root, f), { recursive: true });
  const products = records
    .filter((r) => r.kind === "product")
    .map((r) => ({ ...sample, ...r }));
  const demo = Array.from({ length: 201 }, (_, i) => ({
    ...sample,
    channel: "gaming",
    title: "Archive item " + i,
    kind: "video",
    format: "YouTube",
    slug: "video-" + (10000000000 + i),
    youtube: String(10000000000 + i),
    image: "https://i.ytimg.com/vi/" + (10000000000 + i) + "/hqdefault.jpg",
    featured: false,
  }));
  const demoAlbum = {
    ...sample,
    id: 100,
    slug: "apple-100",
    kind: "release",
    title:
      "An unusually long title for a release that needs room to breathe across several lines on a small screen",
    format: "Album",
    tracks: Array.from({ length: 70 }, (_, i) => ({ title: "Track " + i })),
  };
  fs.writeFileSync(
    path.join(root, "data/editorial.json"),
    JSON.stringify({
      products,
      storefronts: {},
      hidden: [],
      featured: { gaming: "video-10000000199" },
      overrides: {
        "apple-100": { body: ["Editorial text"], lyrics: { 1: "First lyric" } },
      },
    }),
  );
  fs.writeFileSync(
    path.join(root, "data/snapshot.json"),
    JSON.stringify({
      gaming: { success: new Date().toISOString(), items: demo },
      apple: { success: new Date().toISOString(), items: [demoAlbum] },
    }),
  );
  fs.appendFileSync(
    path.join(root, "src/content.ts"),
    "\nprofile.email='test@example.invalid';stores['Physical music'].url='https://example.invalid/shop';entries.push(..." +
      JSON.stringify(
        records
          .filter((r) => r.kind !== "product")
          .map((r) => ({ ...sample, ...r })),
      ) +
      ")",
  );
  process.env.HARMONIQ_TEST_SNAPSHOT = path.join(root, "data/snapshot.json");
  await build({ root, site: "https://example.invalid", logLevel: "error" });
  const server = serve(4179, path.join(root, "dist"));
  const b = await chromium.launch();
  try {
    const p = await b.newPage();
    p.setDefaultTimeout(4000);
    const requests = [];
    await p.route(/^https:/, (route) => {
      if (route.request().resourceType() === "image")
        return route.fulfill({
          contentType: "image/svg+xml",
          body: fs.readFileSync("public/mark.svg"),
        });
      requests.push(route.request().url());
      return route.fulfill({ contentType: "text/html", body: "Fixture" });
    });
    for (const width of [360, 1440]) {
      await p.setViewportSize({ width, height: 900 });
      await p.goto(base + "/gaming/");
      assert.equal(
        await p.locator(".listing.video h3").first().textContent(),
        "Archive item 199",
      );
      await p.goto(base + "/gaming/uploads/11/");
      assert.equal(await p.locator(".listing.video").count(), 2);
      await p.goto(base + "/music/apple-100/");
      assert.equal(await p.locator("li").count(), 70);
      assert.ok(await p.getByText("Editorial text").isVisible());
      await p.click("li summary");
      assert.ok(await p.getByText("First lyric").isVisible());
      assert.ok(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      fs.mkdirSync("reports", { recursive: true });
      await p.screenshot({
        path: "reports/stress-" + width + ".jpg",
        fullPage: true,
      });
      for (const url of [
        "/music/test/",
        "/side-quest/film/",
        "/side-quest/essay/",
        "/gaming/video/",
        "/store/disc/",
        "/store/print/",
        "/store/",
        "/contact/",
      ]) {
        assert.equal((await p.goto(base + url)).status(), 200);
        assert.equal(
          await p.locator("link[rel=canonical]").getAttribute("href"),
          "https://example.invalid" + url,
        );
        assert.ok(
          await p.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        );
        if (url === "/music/test/") {
          await p.click("li summary");
          assert.ok(await p.getByText("Test lyric").isVisible());
          assert.equal(await p.locator('[href="/store/disc/"]').count(), 1);
        }
        if (await p.locator("iframe").count()) {
          await p.click("article summary");
          await p.locator("iframe").scrollIntoViewIfNeeded();
          await p.frameLocator("iframe").getByText("Fixture").waitFor();
        }
        if (url.startsWith("/store/")) {
          await p.locator('main a[href^="https"]').first().click();
          assert.equal(
            p.url(),
            "https://example.invalid/" + (url.split("/")[2] || "shop"),
          );
        }
        if (url === "/contact/")
          assert.equal(
            await p
              .locator('main a[href^="mailto:test@example.invalid"]')
              .count(),
            6,
          );
      }
    }
    for (const url of ["/music/draft/", "/store/unsafe/"])
      assert.equal((await p.goto(base + url)).status(), 404);
    console.log("Fixture checks passed", requests);
  } finally {
    await b.close();
    server.close();
  }
} finally {
  if (
    path.dirname(root) === process.cwd() &&
    path.basename(root).startsWith(".fixture-")
  )
    fs.rmSync(root, { recursive: true, force: true });
}
