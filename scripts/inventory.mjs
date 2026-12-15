import fs from "node:fs";
import links from "../data/spotify-links.json" with { type: "json" };
import config from "../data/platforms.json" with { type: "json" };
const state = JSON.parse(fs.readFileSync("data/snapshot.json"));
const albums = state.apple.items;
const missing = albums.filter((a) => !links[a.slug]);
const output = [
  "# HarmonIQ Universe • Content inventory",
  "",
  "Generated " +
    new Date().toISOString() +
    " from the most recent source snapshots. This report stays outside the public site.",
  "",
  "## Access and gaps",
  "",
  "- " +
    albums.length +
    " releases, " +
    albums.reduce((n, a) => n + a.tracks.length, 0) +
    " track entries, " +
    (albums.length - missing.length) +
    " verified Spotify release links.",
  "- " +
    (missing.length
      ? "Review Spotify destinations for " +
        missing.map((r) => r.title).join(", ")
      : "Every current Apple release has a Spotify destination."),
  "- " +
    (Object.keys(config.youtube).every((c) => state[c]?.mode === "api")
      ? "YouTube Data API used."
      : "Recent YouTube feeds only. Set YOUTUBE_API_KEY for full public upload history and playlists."),
  "- Optional Spotify-only checks use SPOTIFY_CLIENT_ID and SPOTIFY_CLIENT_SECRET. See reports/spotify.json after running npm run spotify.",
  "- Hosting requires SITE_URL, CF_PROJECT, CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN. No secrets belong in this file.",
  "",
];
for (const [key, id] of Object.entries(config.youtube)) {
  const s = state[key];
  output.push(
    "## [" + (s.name || key) + "](https://www.youtube.com/channel/" + id + ")",
    "",
    s.status +
      " · " +
      s.items.length +
      " uploads · " +
      (s.success || "no successful check"),
    "",
  );
  for (const v of s.items)
    output.push("- " + v.date + " · [" + v.title + "](" + v.links[0].url + ")");
  output.push("");
}
output.push(
  "## Releases",
  "",
  state.apple.status + " · " + (state.apple.success || "no successful check"),
  "",
);
for (const a of albums) {
  output.push(
    "### " + a.title,
    "",
    a.date +
      " · " +
      a.format +
      " · [Apple Music](" +
      a.links[0].url +
      ")" +
      (links[a.slug] ? " · [Spotify](" + links[a.slug] + ")" : ""),
    "",
  );
  a.tracks.forEach((t, i) =>
    output.push(
      i + 1 + ". " + t.title + " · " + (t.duration || "") + " · " + t.artist,
    ),
  );
  output.push("");
}
fs.mkdirSync("reports", { recursive: true });
fs.writeFileSync("reports/Inventory.md", output.join("\n"));
