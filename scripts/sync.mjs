import fs from "node:fs";
import { pathToFileURL } from "node:url";
import { apple, youtube } from "./sources.mjs";
import cfg from "../data/platforms.json" with { type: "json" };
export function write(file, data, rename = fs.renameSync) {
  const tmp = file + "." + process.pid + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2) + "\n");
  rename(tmp, file);
}
export async function sync(
  previous,
  providers,
  now = new Date().toISOString(),
) {
  const next = {};
  for (const [name, load] of Object.entries(providers)) {
    const old = previous[name];
    try {
      const value = await load();
      if (
        !Array.isArray(value.items) ||
        (!value.items.length && old?.items?.length)
      )
        throw Error("Unexpected empty response");
      next[name] = { ...value, success: now, status: "ok" };
    } catch (error) {
      const expires = name === "apple" ? 30 : 27;
      const keep =
        old && Date.parse(now) - Date.parse(old.success) < expires * 86400000;
      next[name] = {
        ...(keep ? old : { items: [] }),
        status: keep ? "cached" : "unavailable",
        error: (error.message.startsWith("HTTP ") ||
        error.message.startsWith("Track count mismatch")
          ? error.message
          : "Source unavailable or malformed"
        )
          .replaceAll(process.env.YOUTUBE_API_KEY || "___", "[hidden]")
          .slice(0, 150),
      };
    }
  }
  return next;
}
export const content = (state) =>
  Object.fromEntries(
    Object.entries(state).map(([name, { items, playlists }]) => [
      name,
      { items, playlists },
    ]),
  );
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const file = "data/snapshot.json";
  const prev = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file)) : {};
  const sources = { apple };
  for (const name of Object.keys(cfg.youtube))
    sources[name] = async () => {
      try {
        return await youtube(name, process.env.YOUTUBE_API_KEY);
      } catch (error) {
        if (
          !process.env.YOUTUBE_API_KEY ||
          (prev[name]?.success &&
            Date.now() - Date.parse(prev[name].success) < 26 * 86400000)
        )
          throw error;
        console.warn("::warning::API unavailable, trying Atom for " + name);
        return youtube(name, null);
      }
    };
  const result = await sync(prev, sources);
  const report = Object.fromEntries(
    Object.entries(result).map(([key, v]) => [
      key,
      {
        status: v.status,
        mode: v.mode,
        lastSuccess: v.success,
        count: v.items.length,
        error: v.error,
        changed:
          JSON.stringify(content({ key: v })) !==
          JSON.stringify(content({ key: prev[key] || {} })),
      },
    ]),
  );
  write(file, result);
  fs.mkdirSync("reports", { recursive: true });
  write("reports/health.json", report);
  console.table(report);
  for (const [key, r] of Object.entries(report))
    if (r.status !== "ok")
      console.warn("::warning::" + key + " " + r.status + " — " + r.error);
  if (
    process.env.GITHUB_ACTIONS &&
    Object.values(report).every((r) => r.status === "unavailable")
  )
    throw Error(
      "No valid data for a source. Retry the initial synchronization.",
    );
}
