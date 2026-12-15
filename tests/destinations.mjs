import { chromium, firefox, webkit } from "playwright";
import { serve } from "./server.mjs";
import fs from "node:fs";
import assert from "node:assert/strict";
import settings from "../data/editorial.json" with { type: "json" };
import platforms from "../data/platforms.json" with { type: "json" };
const instagram = platforms.socials.find((l) => l.label === "Instagram").url;
const server = serve(4296);
fs.mkdirSync("reports", { recursive: true });
try {
  for (const engine of [chromium, firefox, webkit]) {
    const browser = await engine.launch();
    try {
      const p = await browser.newPage();
      for (const width of engine === chromium
        ? [320, 360, 390, 768, 1024, 1440, 1920]
        : [390, 1440]) {
        await p.setViewportSize({ width, height: 900 });
        for (const name of ["store", "contact"]) {
          await p.goto("http://127.0.0.1:4296/" + name + "/");
          await p.evaluate(() => document.fonts.ready);
          assert.ok(
            await p.evaluate(
              () => document.documentElement.scrollWidth <= innerWidth,
            ),
          );
          assert.equal(
            await p
              .locator('footer a[href*="instagram.com"]')
              .getAttribute("href"),
            instagram,
          );
          if (name === "contact") {
            assert.equal(
              await p
                .locator('main a[href*="instagram.com"]')
                .getAttribute("href"),
              instagram,
            );
            const email = await p
              .locator('main a[href^="mailto:"]')
              .evaluateAll((a) => a.map((l) => l.href));
            assert.equal(email.length, 6);
            assert.ok(email.every((x) => x.split("?")[0] === email[0]));
            assert.equal(
              email[0],
              "mailto:" +
                (
                  await p.locator('main a[href^="mailto:"]').first().innerText()
                ).trim(),
            );
            assert.equal(new Set(email).size, 6);
          } else
            for (const url of Object.values(settings.storefronts))
              assert.ok(
                await p.locator('main a[href="' + url + '"]').isVisible(),
              );
          if (engine === chromium) {
            await p.screenshot({
              path: "reports/" + name + "-" + width + ".jpg",
              fullPage: true,
              quality: 85,
            });
            if ([390, 1440].includes(width)) {
              await p.evaluate(
                fs.readFileSync("node_modules/axe-core/axe.min.js", "utf8"),
              );
              assert.deepEqual(
                await p.evaluate(async () =>
                  (
                    await axe.run({
                      runOnly: {
                        type: "tag",
                        values: [
                          "wcag2a",
                          "wcag2aa",
                          "wcag21a",
                          "wcag21aa",
                          "wcag22aa",
                        ],
                      },
                    })
                  ).violations.map((v) => v.id),
                ),
                [],
              );
            }
          }
        }
      }
      console.log(engine.name(), "passed");
    } finally {
      await browser.close();
    }
  }
} finally {
  server.close();
}
for (const url of [...Object.values(settings.storefronts), instagram]) {
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(10000) });
    console.log(
      url,
      r.status,
      r.url,
      (await r.text()).match(/<title[^>]*>(.*?)<\/title>/i)?.[1]?.slice(0, 80),
    );
  } catch {
    console.log("Could not confirm", url);
  }
}
