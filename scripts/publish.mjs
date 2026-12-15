import fs from "node:fs";
import { pathToFileURL } from "node:url";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { content, write } from "./sync.mjs";
export const digest = (state, revision, origin) =>
  createHash("sha256")
    .update(JSON.stringify([content(state), revision, origin]))
    .digest("hex");
export function publish(marker, hash, deploy) {
  deploy();
  write(marker, { hash });
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const { GITHUB_SHA, SITE_URL, CF_PROJECT, GITHUB_OUTPUT } = process.env;
  const state = JSON.parse(fs.readFileSync("data/snapshot.json"));
  const marker = "reports/deployed.json";
  const hash = digest(state, GITHUB_SHA, [SITE_URL, CF_PROJECT]);
  if (process.argv[2] === "deploy") {
    if (
      !/^[a-z0-9-]+$/.test(CF_PROJECT || "") ||
      !SITE_URL?.startsWith("https://")
    )
      throw Error("Configure CF_PROJECT and SITE_URL");
    publish(marker, hash, () =>
      execFileSync(
        "node",
        [
          "node_modules/wrangler/bin/wrangler.js",
          "pages",
          "deploy",
          "dist",
          "--project-name",
          CF_PROJECT,
          "--branch",
          "main",
        ],
        { stdio: "inherit" },
      ),
    );
  } else {
    const changed =
      !fs.existsSync(marker) ||
      JSON.parse(fs.readFileSync(marker)).hash !== hash;
    console.log({ changed });
    if (GITHUB_OUTPUT)
      fs.appendFileSync(GITHUB_OUTPUT, "changed=" + changed + "\n");
  }
}
