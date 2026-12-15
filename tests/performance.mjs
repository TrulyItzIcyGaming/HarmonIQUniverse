import { serve } from "./server.mjs";
import { chromium } from "playwright";
import lighthouse from "lighthouse";
import fs from "node:fs";
const server = serve();
const browser = await chromium.launch({
  args: ["--remote-debugging-port=9427"],
});
try {
  const { lhr } = await lighthouse("http://127.0.0.1:4178/", {
    port: 9427,
    onlyCategories: ["performance", "accessibility", "seo", "best-practices"],
    logLevel: "error",
  });
  const report = {
    scores: Object.fromEntries(
      Object.entries(lhr.categories).map(([k, v]) => [
        k,
        Math.round(v.score * 100),
      ]),
    ),
    findings: Object.values(lhr.audits)
      .filter(
        (a) =>
          a.score !== null &&
          a.score < 0.9 &&
          a.scoreDisplayMode !== "informative",
      )
      .map((a) => [a.id, a.displayValue]),
    metrics: lhr.audits.metrics.details.items[0],
  };
  console.log(report.scores, report.findings);
  fs.mkdirSync("reports", { recursive: true });
  fs.writeFileSync("reports/lighthouse.json", JSON.stringify(report, null, 2));
} finally {
  await browser.close();
  server.close();
}
