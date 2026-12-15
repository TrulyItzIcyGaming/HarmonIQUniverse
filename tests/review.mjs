import { chromium } from "playwright";
import { serve } from "./server.mjs";
import fs from "node:fs";
import sharp from "sharp";
const server = serve(4297);
const browser = await chromium.launch();
const data = JSON.parse(fs.readFileSync("data/snapshot.json"));
const releases = data.apple.items;
const paths = [
  "",
  "music",
  "gaming",
  "side-quest",
  "store",
  "about",
  "contact",
  "privacy",
  "missing",
  "music/" + releases[0].slug,
  "music/" + releases.sort((a, b) => b.title.length - a.title.length)[0].slug,
  "music/" + data.music.items[0].slug,
  "gaming/" + data.gaming.items[0].slug,
  "music/discography/1",
  "music/" + releases.sort((a, b) => b.tracks.length - a.tracks.length)[0].slug,
];
const failures = new Set();
fs.mkdirSync("reports", { recursive: true });
try {
  for (const width of [1440, 390]) {
    const p = await browser.newPage({ viewport: { width, height: 900 } });
    p.on("requestfailed", (r) => failures.add(r.url() + r.failure().errorText));
    p.on("response", (r) => {
      if (r.status() >= 400 && !r.url().includes("missing"))
        failures.add(r.url() + r.status());
    });
    const cells = [];
    for (const [i, url] of paths.entries()) {
      await p.goto("http://127.0.0.1:4297/" + url + (url ? "/" : ""));
      await p.evaluate(async () => {
        await document.fonts.ready;
        await Promise.all(
          [...document.images].map((i) => {
            i.loading = "eager";
            return i.decode().catch(() => {});
          }),
        );
      });
      await p.evaluate(
        fs.readFileSync("node_modules/axe-core/axe.min.js", "utf8"),
      );
      const violations = await p.evaluate(async () =>
        (
          await window.axe.run({
            runOnly: {
              type: "tag",
              values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"],
            },
          })
        ).violations.map((v) => v.id),
      );
      if (violations.length) {
        console.log(url, violations);
        process.exitCode = 1;
      }
      const bad = await p.evaluate(() => [
        document.body.scrollWidth > innerWidth,
        ...[...document.images]
          .filter((i) => !i.naturalWidth)
          .map((i) => i.src),
      ]);
      if (bad[0] || bad.length > 1) {
        console.log(url, bad.slice(0, 3));
        process.exitCode = 1;
      }
      const buf = await p.screenshot({
        path:
          "reports/" +
          (url.replaceAll("/", "_") || "home") +
          "-" +
          width +
          ".jpg",
        quality: 82,
        fullPage: true,
      });
      const w = width === 390 ? 185 : 300,
        h = width === 390 ? 380 : 260;
      const input = await sharp(buf)
        .resize({ width: w })
        .png()
        .toBuffer({ resolveWithObject: true });
      cells.push({
        input: await sharp(input.data)
          .extract({
            width: w,
            height: Math.min(h, input.info.height),
            left: 0,
            top: 0,
          })
          .png()
          .toBuffer(),
        left: (i % 5) * w,
        top: Math.floor(i / 5) * h,
      });
    }
    await sharp({
      create: {
        width: width === 390 ? 925 : 1500,
        height: width === 390 ? 1140 : 780,
        channels: 3,
        background: "#333",
      },
    })
      .composite(cells)
      .jpeg()
      .toFile("reports/review-" + width + ".jpg");
    console.log(width, Array.from(failures).slice(0, 6));
  }
} finally {
  await browser.close();
  server.close();
}

