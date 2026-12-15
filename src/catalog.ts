import {
  channels,
  entries,
  announcements,
  type Entry,
  type Link,
} from "./content";
import { existsSync, readFileSync } from "node:fs";
export function safe(url: string) {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && !u.username && !u.password;
  } catch {
    return false;
  }
}
export const valid = (l: Link) => l.label.trim() && safe(l.url);
const dated = (s: string) =>
  /^\d{4}-\d\d-\d\d$/.test(s) &&
  Number.isFinite(Date.parse(s)) &&
  new Date(s).toISOString().startsWith(s);
export const news = announcements
  .filter(
    (n) => n.published && dated(n.date) && n.title.trim() && n.text.trim(),
  )
  .sort((a, b) => b.date.localeCompare(a.date));
export const path = (e: Entry) =>
  (e.kind === "product" ? "store" : e.channel) + "/" + e.slug;
import spotifyLinks from "../data/spotify-links.json";
import manual from "../data/editorial.json";
type Source = { items: Entry[]; success?: string; playlists?: Link[] };
const file = process.env.HARMONIQ_TEST_SNAPSHOT || "data/snapshot.json";
export const snapshot: Record<string, Source> = existsSync(file)
  ? JSON.parse(readFileSync(file, "utf8"))
  : {};
const overrides: Record<
  string,
  {
    links?: Link[];
    body?: string[];
    lyrics?: Record<string, string>;
    accent?: string;
  }
> = manual.overrides;
const pins: Record<string, string> = manual.featured;
const approvedImages = new Set<string>();
const imported = Object.entries(snapshot).flatMap(([key, v]) => {
  if (
    !v.success ||
    Date.now() - Date.parse(v.success) > (key === "apple" ? 30 : 27) * 86400000
  )
    return [];
  return v.items.map((e) => {
    if (
      e.kind === "video" &&
      key === e.channel &&
      e.youtube &&
      /^[\w-]{11}$/.test(e.youtube)
    )
      approvedImages.add(
        "https://i.ytimg.com/vi/" + e.youtube + "/hqdefault.jpg",
      );
    const extra = overrides[e.slug] || {};
    const spotifyUrl = (spotifyLinks as Record<string, string>)[e.slug];
    const artist = channels.find((c) => c.id === e.channel)!.name;
    const release = e.kind === "release";
    if (release)
      e.tracks.forEach((t, i) => (t.lyrics = extra.lyrics?.[String(i + 1)]));
    return {
      ...e,
      published: true,
      body: extra.body,
      accent: extra.accent,
      links: [
        ...(spotifyUrl ? [{ label: "Spotify", url: spotifyUrl }] : []),
        ...(e.links || []),
        ...(extra.links || []),
      ].filter(valid),
      image: release ? undefined : e.image,
      alt: release ? undefined : e.title + " on YouTube",
      summary: release
        ? artist +
          " · " +
          e.tracks.length +
          (e.tracks.length === 1 ? " track" : " tracks")
        : artist + " on YouTube · " + e.date,
    };
  });
});
export const catalog: Entry[] = [...entries, ...imported]
  .map((e) => ({
    ...e,
    image: e.image && approvedImages.has(e.image) ? e.image : undefined,
    ...(e.kind === "product"
      ? { images: e.images?.filter((x) => approvedImages.has(x)) }
      : {}),
  }))
  .filter((e) => {
    if (
      !e.published ||
      (manual.hidden as string[]).includes(e.slug) ||
      (e.kind !== "product" && !e.format?.trim()) ||
      !channels.some((c) => c.id === e.channel) ||
      !(
        /^[a-z0-9]+(-[a-z0-9]+)*$/.test(e.slug) ||
        (e.kind === "video" && /^video-[\w-]{11}$/.test(e.slug))
      ) ||
      !e.title?.trim() ||
      !e.summary?.trim() ||
      (e.date && !dated(e.date))
    )
      return false;
    if (e.kind === "release")
      return (
        e.channel === "music" &&
        dated(e.date) &&
        e.tracks?.length &&
        e.tracks.every((t) => t.title.trim())
      );
    if (e.kind === "product")
      return (
        e.price?.trim() &&
        ["Physical music", "Official merchandise"].includes(e.division) &&
        (e.available === false || safe(e.url))
      );
    return e.kind === "video"
      ? yt(e) || e.links?.some(valid)
      : e.body?.some((p) => p.trim()) || yt(e) || e.links?.some(valid);
  })
  .sort((a, b) =>
    (b.publishedAt || b.date || "").localeCompare(
      a.publishedAt || a.date || "",
    ),
  );
if (new Set(catalog.map(path)).size !== catalog.length)
  throw Error("Duplicate catalog path");
export function yt(e: Entry) {
  return e.embeddable !== false && e.youtube && /^[\w-]{11}$/.test(e.youtube)
    ? "https://www.youtube-nocookie.com/embed/" + e.youtube
    : "";
}
export function music(e: Entry) {
  return e.spotify && /^(album|track)\/[A-Za-z0-9]{22}$/.test(e.spotify)
    ? "https://open.spotify.com/embed/" + e.spotify
    : "";
}
export const href = (e: Entry) => "/" + path(e) + "/";
export const label = (e: Entry) =>
  e.kind === "product" ? e.collection || e.category || e.division : e.format;
for (const group of ["release", "music", "gaming", "side-quest"]) {
  const options = catalog.filter((e) =>
    group === "release"
      ? e.kind === "release"
      : e.kind === "video" && e.channel === group,
  );
  const chosen =
    options.find((e) => e.slug === pins[group]) ||
    options.find((e) => e.featured) ||
    options[0];
  if (chosen) for (const item of options) item.featured = item === chosen;
}
