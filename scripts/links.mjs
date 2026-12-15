import fs from "node:fs";
import path from "node:path";
const urls = new Set(),
  failures = [],
  local = [];
for (const file of fs
  .readdirSync("dist", { recursive: true })
  .filter((f) => f.endsWith(".html"))) {
  const html = fs.readFileSync(path.join("dist", file), "utf8");
  for (const [, href] of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
    if (href.startsWith("/")) {
      const target = href.split("#")[0];
      if (
        !fs.existsSync(
          "dist" + target + (target.endsWith("/") ? "index.html" : ""),
        )
      )
        local.push([file, href]);
    } else if (
      href.startsWith("https://") &&
      !href.startsWith(process.env.SITE_URL || "never") &&
      !href.includes("youtube-nocookie.com/embed/") &&
      !href.includes("open.spotify.com/embed/")
    )
      urls.add(href.replaceAll("&amp;", "&"));
  }
}
const queue = [...urls];
async function check() {
  while (queue.length) {
    const url = queue.pop();
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(12000) });
      await r.body?.cancel();
      if (!r.ok) failures.push({ url, status: r.status });
    } catch {
      failures.push({ url, status: "network" });
    }
    await new Promise((r) => setTimeout(r, 500));
  }
}
await Promise.all([check(), check()]);
fs.mkdirSync("reports", { recursive: true });
fs.writeFileSync(
  "reports/links.json",
  JSON.stringify({ checked: urls.size, local, failures }, null, 2),
);
console.log(
  "External URLs checked",
  urls.size,
  "unconfirmed",
  failures.length,
  "local failures",
  local.length,
);
if (failures.length)
  console.warn(
    "::warning::Review reports/links.json for unavailable or blocked destinations",
  );
if (local.length) process.exitCode = 1;
