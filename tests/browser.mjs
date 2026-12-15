import { chromium, firefox, webkit } from "playwright";
import { serve } from "./server.mjs";
import fs from "node:fs";
import assert from "node:assert/strict";
const server = serve(),
  base = "http://127.0.0.1:4178";
const errors = [];
fs.mkdirSync("reports", { recursive: true });
try {
  for (const engine of process.env.CI_SMOKE
    ? [chromium]
    : [chromium, firefox, webkit]) {
    const b = await engine.launch();
    try {
      for (const width of !process.env.CI_SMOKE && engine === chromium
        ? [390, 1440, 360, 768, 1024, 1920, 320, 850, 960, 2560]
        : [390, 1440]) {
        const p = await b.newPage({
          reducedMotion: "reduce",
          viewport: { width, height: width < 700 ? 844 : 960 },
        });
        p.setDefaultTimeout(20000);
        p.on("pageerror", (e) => errors.push(e.message));
        p.on("console", (m) => {
          if (m.type() === "error" && !m.text().includes("404"))
            errors.push(m.text());
        });
        p.on("requestfailed", (r) => {
          const msg = r.failure()?.errorText;
          if (msg?.includes("ABORTED") && r.resourceType() === "image")
            console.log("Cancelled", p.url(), r.url());
          else errors.push(r.url() + msg);
        });
        const pages = [
          "",
          "music",
          "gaming",
          "side-quest",
          "store",
          "about",
          "contact",
          "privacy",
          "missing",
        ];

        const loaded = async () =>
          p.evaluate(() =>
            Promise.all(
              [...document.images].map((i) => {
                if (!i.complete) i.loading = "eager";
                return i.decode();
              }),
            ),
          );
        for (const page of pages) {
          const url = base + "/" + (page ? page + "/" : "");
          const r = await p.goto(url);
          assert.equal(r.status(), page === "missing" ? 404 : 200);
          await p.evaluate(() => document.fonts.ready);
          await loaded();
          for (const link of await p
            .locator("a")
            .evaluateAll((as) => as.map((a) => a.href))) {
            const u = new URL(link);
            if (u.origin === base) {
              if (u.hash && base + u.pathname === url) continue;
              assert.ok(
                fs.existsSync("dist" + u.pathname + "index.html"),
                link,
              );
            } else assert.ok(["mailto:", "https:"].includes(u.protocol));
          }
          const checks = await p.evaluate(() => [
            document.documentElement.scrollWidth <= innerWidth,
            Array.from(document.images).every((i) => i.naturalWidth > 0),
            [...document.fonts].some((f) => f.status === "loaded"),
            document.querySelectorAll("h1").length === 1,
            ...Array.from(document.links)
              .filter((a) => a.origin === location.origin && a.hash)
              .map((a) => !!document.getElementById(a.hash.slice(1))),
          ]);
          if (checks.includes(false)) errors.push([page, width, checks]);
          if (
            engine === chromium &&
            [390, 1440, 360, 768, 1024, 1920].includes(width)
          ) {
            await p.screenshot({
              path: "reports/" + (page || "home") + "-" + width + ".jpg",
              quality: 85,
              fullPage: true,
            });
            if (width === 1440 || width === 390) {
              await p.evaluate(
                fs.readFileSync("node_modules/axe-core/axe.min.js", "utf8"),
              );
              const issues = await p.evaluate(async () =>
                (
                  await window.axe.run({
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
                ).violations.map((v) => [v.id, v.nodes.map((n) => n.target)]),
              );
              if (issues.length) errors.push([page, width, issues]);
            }
          }
          if ([390, 1440].includes(width)) {
            await p.reload();
            await loaded();
            if (width === 390) {
              await p.click("#menu");
              await p.keyboard.press("Escape");
              assert.equal(await p.locator("nav").isVisible(), false);
              await p.click("#menu");
            }
            const link = p.locator("nav a").nth((pages.indexOf(page) + 1) % 7);
            const dest = await link.getAttribute("href");
            await link.click();
            await p.waitForURL(base + dest);
            await p.waitForLoadState("load");
            await loaded();
            await p.goBack();
            await loaded();
            assert.equal(p.url(), url);
            await p.goForward();
            await loaded();
            assert.equal(p.url(), base + dest);
          }
        }
        console.log(engine.name(), width, "checked", errors.length);
        if (width !== 1440) {
          await p.close();
          continue;
        }
        await p.goto(base);
        await loaded();
        if (engine === webkit) await p.locator(".skip").focus();
        else await p.keyboard.press("Tab");
        assert.equal(
          await p.evaluate(() => document.activeElement.className),
          "skip",
        );
        await p.keyboard.press("Enter");
        await p.waitForURL(base + "/#main");
        if (await p.evaluate(() => !!window.AudioContext)) {
          await p.locator("#sound").click();
          await p.waitForSelector("[aria-pressed=true]");
          await p.locator("#sound").click();
          await p.waitForSelector("[aria-pressed=false]");
        } else {
          assert.ok(await p.locator("#sound").isHidden());
          console.log(engine.name(), "No Web Audio, hidden control verified");
        }
        await p.click(".hero a");
        assert.equal(p.url(), base + "/#channels");
        await p.close();
      }
    } finally {
      await b.close();
    }
  }
} finally {
  server.close();
  console.log(JSON.stringify(errors));
  assert.equal(errors.length, 0);
}
