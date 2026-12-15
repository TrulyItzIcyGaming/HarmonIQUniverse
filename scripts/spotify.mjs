import fs from "node:fs";
import { pathToFileURL } from "node:url";
import cfg from "../data/platforms.json" with { type: "json" };
const ID = /^[A-Za-z0-9]{22}$/;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export async function spotifyReport(
  env = process.env,
  fetcher = fetch,
  wait = sleep,
) {
  const { SPOTIFY_CLIENT_ID: id, SPOTIFY_CLIENT_SECRET: secret } = env;
  if (!id || !secret)
    return {
      status: "not configured",
      required: ["SPOTIFY_CLIENT_ID", "SPOTIFY_CLIENT_SECRET"],
    };
  async function json(url, options) {
    for (let i = 0; i < 3; i++) {
      let r;
      try {
        r = await fetcher(url, {
          ...options,
          redirect: "error",
          signal: AbortSignal.timeout(18000),
        });
      } catch {
        if (i === 2) throw Error("Spotify unavailable");
        await wait(1000 * 2 ** i);
        continue;
      }
      if (r.ok) return r.json();
      if ((r.status !== 429 && r.status < 500) || i === 2)
        throw Error("Spotify HTTP " + r.status);
      const delay = Math.max(2 ** i, Number(r.headers.get("retry-after")) || 0);
      if (delay > 60) throw Error("Spotify rate limited until next check");
      await wait(delay * 1000);
    }
  }
  const token = await json("https://accounts.spotify.com/api/token", {
    method: "POST",
    headers: {
      Authorization:
        "Basic " + Buffer.from(id + ":" + secret).toString("base64"),
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: "grant_type=client_credentials",
  });
  if (!token?.access_token) throw Error("Spotify token unavailable");
  async function pages(path) {
    let offset = 0;
    const rows = [];
    for (let page = 0; page < 200; page++) {
      const data = await json(
        "https://api.spotify.com/v1/" +
          path +
          "&market=US&limit=10&offset=" +
          offset,
        { headers: { Authorization: "Bearer " + token.access_token } },
      );
      if (!Array.isArray(data.items) || (data.items.length === 0 && data.next))
        throw Error("Malformed Spotify page");
      rows.push(...data.items);
      if (!data.next) return rows;
      offset += data.items.length;
      await wait(300);
    }
    throw Error("Spotify pagination limit");
  }
  const albums = await pages(
    "artists/" + cfg.spotify + "/albums?include_groups=album,single",
  );
  const releases = [];
  for (const a of new Map(albums.map((a) => [a.id, a])).values()) {
    if (
      !ID.test(a.id) ||
      !a.name ||
      !a.artists?.some((artist) => artist.id === cfg.spotify) ||
      !/^\d{4}-\d\d-\d\d$/.test(a.release_date) ||
      a.release_date > new Date().toISOString().slice(0, 10)
    )
      continue;
    await wait(300);
    const tracks = await pages("albums/" + a.id + "/tracks?");
    if (
      !tracks.length ||
      tracks.length !== a.total_tracks ||
      tracks.some((t) => !ID.test(t.id) || !t.name)
    )
      throw Error("Incomplete Spotify tracklist");
    releases.push({
      title: a.name,
      date: a.release_date,
      type: a.album_type,
      url: "https://open.spotify.com/album/" + a.id,
      tracks: tracks.map((t) => ({
        title: t.name,
        number: t.track_number,
        disc: t.disc_number,
        durationMs: t.duration_ms,
        credits: t.artists?.map((c) => c.name),
        url: "https://open.spotify.com/track/" + t.id,
      })),
    });
  }
  if (!releases.length) throw Error("No verified releases");
  return {
    status: "ok",
    checked: new Date().toISOString(),
    artist: "https://open.spotify.com/artist/" + cfg.spotify,
    releases: releases.sort((a, b) => b.date.localeCompare(a.date)),
  };
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const report = await spotifyReport();
  fs.mkdirSync("reports", { recursive: true });
  fs.writeFileSync("reports/spotify.tmp", JSON.stringify(report, null, 2));
  fs.renameSync("reports/spotify.tmp", "reports/spotify.json");
  console.log("Spotify catalog", report.status, report.releases?.length ?? "");
}
