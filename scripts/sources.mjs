import config from "../data/platforms.json" with { type: "json" };
import { XMLParser, XMLValidator } from "fast-xml-parser";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const required = (x) => {
  if (!x) throw Error("Invalid source response");
  return x;
};
const day = () => new Date().toISOString().slice(0, 10);
const clean = (s) => required(typeof s === "string" && s.trim()).slice(0, 500);
const duration = (n) =>
  Math.floor(n / 60) + ":" + String(Math.floor(n % 60)).padStart(2, "0");
let nextApple = 0;
export async function request(url, fetcher = fetch, wait = sleep) {
  for (let attempt = 0; attempt < 3; attempt++) {
    if (new URL(url).hostname === "itunes.apple.com") {
      await wait(Math.max(0, nextApple - Date.now()));
      nextApple = Date.now() + 3200;
    }
    try {
      const r = await fetcher(url, { signal: AbortSignal.timeout(20000) });
      if (r.ok) return await r.text();
      if (r.status === 429 || r.status >= 500) {
        if (attempt === 2) throw Error("HTTP " + r.status);
        await wait(
          Math.max(
            1500 * 2 ** attempt,
            Math.min(60000, Number(r.headers.get("retry-after")) * 1000 || 0),
          ),
        );
        continue;
      }
      throw Error("HTTP " + r.status);
    } catch (e) {
      if (e.message.startsWith("HTTP ") || attempt === 2)
        throw Error(
          e.message.startsWith("HTTP ")
            ? e.message
            : "Network timeout or failure",
        );
      await wait(1000 * 2 ** attempt);
    }
  }
}
export async function apple(get = request) {
  const lookup = async (ids, entity) => {
    const { results } = JSON.parse(
      await get(
        "https://itunes.apple.com/lookup?id=" +
          ids +
          "&entity=" +
          entity +
          "&limit=200&country=us",
      ),
    );
    required(Array.isArray(results));
    return results;
  };
  const rows = await lookup(config.apple, "album");
  const albums = new Map();
  for (const a of rows) {
    if (a.wrapperType !== "collection" || String(a.artistId) !== config.apple)
      continue;
    required(
      Number.isSafeInteger(a.collectionId) &&
        a.trackCount > 0 &&
        a.trackCount <= 200 &&
        Number.isFinite(Date.parse(a.releaseDate)),
    );
    if (a.releaseDate.slice(0, 10) <= day()) albums.set(a.collectionId, a);
  }
  required(albums.size);
  const items = [];
  for (let i = 0; i < albums.size; i += 5) {
    const ids = [...albums.keys()].slice(i, i + 5);
    const songs = await lookup(ids.join(","), "song");
    for (const id of ids) {
      const a = albums.get(id);
      const tracks = [
        ...new Map(
          songs
            .filter((s) => s.collectionId === id && s.kind === "song")
            .map((s) => [required(s.trackId), s]),
        ).values(),
      ]
        .sort(
          (x, y) =>
            x.discNumber - y.discNumber || x.trackNumber - y.trackNumber,
        )
        .map((s) => ({
          title: clean(s.trackName),
          artist: s.artistName,
          duration: s.trackTimeMillis
            ? duration(s.trackTimeMillis / 1000)
            : undefined,
          isrc: s.isrc,
          id: s.trackId,
        }));
      if (tracks.length !== a.trackCount)
        throw Error(
          "Track count mismatch " +
            id +
            " " +
            tracks.length +
            "/" +
            a.trackCount,
        );
      const title = clean(a.collectionName);
      const url = new URL(a.collectionViewUrl);
      required(
        url.host === "music.apple.com" &&
          url.protocol === "https:" &&
          url.pathname.endsWith("/" + id),
      );
      items.push({
        id,
        kind: "release",
        channel: "music",
        slug: "apple-" + id,
        title: title.replace(/ - (Single|EP)$/, ""),
        format: title.endsWith(" - EP")
          ? "EP"
          : title.endsWith(" - Single")
            ? "Single"
            : "Album",
        date: a.releaseDate.slice(0, 10),
        artist: clean(a.artistName),
        upc: a.upc,
        tracks,
        artwork: /^https:\/\/is\d+-ssl\.mzstatic\.com\//.test(a.artworkUrl100)
          ? a.artworkUrl100
          : undefined,
        links: [{ label: "Apple Music", url: url.origin + url.pathname }],
      });
    }
  }
  return {
    items: mergeReleases(items).sort(
      (a, b) => b.date.localeCompare(a.date) || a.id - b.id,
    ),
  };
}
function video(channel, id, title, date, extra = {}) {
  required(/^[\w-]{11}$/.test(id) && Number.isFinite(Date.parse(date)));
  return {
    channel,
    kind: "video",
    format: "YouTube",
    slug: "video-" + id,
    youtube: id,
    title: clean(title),
    publishedAt: date,
    date: date.slice(0, 10),
    image: "https://i.ytimg.com/vi/" + id + "/hqdefault.jpg",
    links: [{ label: "YouTube", url: "https://www.youtube.com/watch?v=" + id }],
    ...extra,
  };
}
export function mergeReleases(records) {
  const results = new Map();
  for (const r of records) {
    const key = r.upc ? "upc:" + r.upc : r.slug;
    const found = results.get(key);
    if (found)
      found.links = [
        ...new Map(
          [...found.links, ...r.links].map((l) => [l.url, l]),
        ).values(),
      ];
    else results.set(key, { ...r });
  }
  return [...results.values()];
}
const unique = (items) =>
  [...new Map(items.map((i) => [i.slug, i])).values()].sort((a, b) =>
    b.publishedAt.localeCompare(a.publishedAt),
  );
export async function feed(channel, get = request) {
  const id = config.youtube[channel];
  const xml = await get(
    "https://www.youtube.com/feeds/videos.xml?channel_id=" + id,
  );
  required(!xml.includes("<!DOCTYPE") && XMLValidator.validate(xml) === true);
  const { feed: f } = new XMLParser({
    ignoreAttributes: false,
    parseTagValue: false,
    isArray: (n) => n === "entry",
  }).parse(xml);
  required(f && [id, id.slice(2)].includes(f["yt:channelId"]));
  const items = (f.entry || []).map((e) => {
    required(e["yt:channelId"] === id);
    return video(channel, e["yt:videoId"], e.title, e.published);
  });
  return { name: clean(f.title), items: unique(items), mode: "atom" };
}
export async function youtube(channel, key, get = request) {
  if (!key) return feed(channel, get);
  const id = config.youtube[channel];
  const call = async (resource, args) => {
    const data = JSON.parse(
      await get(
        "https://www.googleapis.com/youtube/v3/" +
          resource +
          "?" +
          new URLSearchParams({ ...args, key }),
      ),
    );
    required(Array.isArray(data.items));
    return data;
  };
  const pages = async (resource, args) => {
    const result = [];
    let pageToken = "";
    const seen = new Set();
    do {
      required(!seen.has(pageToken) && seen.size < 300);
      seen.add(pageToken);
      const page = await call(resource, { ...args, maxResults: 50, pageToken });
      result.push(...page.items);
      pageToken = page.nextPageToken;
    } while (pageToken);
    return result;
  };
  const [c] = (await call("channels", { part: "snippet,contentDetails", id }))
    .items;
  required(c?.id === id);
  const uploads = await pages("playlistItems", {
    part: "contentDetails",
    playlistId: c.contentDetails.relatedPlaylists.uploads,
  });
  const playlists = (
    await pages("playlists", { part: "snippet", channelId: id })
  )
    .filter((p) => /^[\w-]+$/.test(p.id))
    .map((p) => ({
      label: clean(p.snippet.title),
      url: "https://www.youtube.com/playlist?list=" + p.id,
    }));
  const items = [];
  for (let i = 0; i < uploads.length; i += 50) {
    const batch = uploads.slice(i, i + 50).map((p) => p.contentDetails.videoId);
    const { items: videos } = await call("videos", {
      part: "snippet,contentDetails,status,statistics,liveStreamingDetails",
      id: batch.join(","),
    });
    for (const v of videos) {
      if (
        v.status.privacyStatus !== "public" ||
        v.snippet.channelId !== id ||
        v.snippet.liveBroadcastContent === "upcoming"
      )
        continue;
      items.push(
        video(channel, v.id, v.snippet.title, v.snippet.publishedAt, {
          duration: v.contentDetails.duration,
          views: v.statistics?.viewCount,
          live: v.snippet.liveBroadcastContent === "live",
          embeddable: v.status.embeddable,
        }),
      );
    }
  }
  return {
    mode: "api",
    name: clean(c.snippet.title),
    items: unique(items),
    playlists,
  };
}
