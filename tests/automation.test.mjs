import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { sync, write } from "../scripts/sync.mjs";
import { request, apple, youtube, mergeReleases } from "../scripts/sources.mjs";
import { digest, publish } from "../scripts/publish.mjs";
import config from "../data/platforms.json" with { type: "json" };
const now = "2026-12-01T00:00:00Z",
  id = config.youtube.music;
const xml = (titles) =>
  "<feed><title>Fixture</title><yt:channelId>" +
  id +
  "</yt:channelId>" +
  titles
    .map(
      ([video, title]) =>
        "<entry><yt:channelId>" +
        id +
        "</yt:channelId><yt:videoId>" +
        video +
        "</yt:videoId><title>" +
        title +
        "</title><published>" +
        now +
        "</published></entry>",
    )
    .join("") +
  "</feed>";
const A = "12345678901",
  B = "12345678902";
const run = (old, rows) =>
  sync(
    old,
    { music: () => youtube("music", null, async () => xml(rows)) },
    now,
  );
test("No key uses Atom, new upload, duplicate and corrected title", async () => {
  const before = await run({}, [[A, "one"]]);
  const after = await run(before, [
    [B, "two"],
    [B, "two"],
    [A, "corrected"],
  ]);
  assert.equal(after.music.mode, "atom");
  assert.deepEqual(
    after.music.items.map((v) => v.title),
    ["two", "corrected"],
  );
  assert.notEqual(digest(before), digest(after));
});
test("Apple new release with repeated result, track and future release", async () => {
  const row = {
    wrapperType: "collection",
    artistId: +config.apple,
    collectionId: 1,
    collectionName: "Title - EP",
    collectionViewUrl: "https://music.apple.com/us/album/1",
    artistName: "Fixture",
    releaseDate: "2020-01-01",
    trackCount: 1,
  };
  const song = {
    collectionId: 1,
    kind: "song",
    trackId: 10,
    trackName: "Song",
    trackTimeMillis: 62000,
  };
  const result = await apple(async (url) =>
    JSON.stringify({
      results: url.includes("entity=album")
        ? [row, row, { ...row, collectionId: 2, releaseDate: "2999-01-01" }]
        : [song, song],
    }),
  );
  assert.equal(result.items.length, 1);
  assert.equal(result.items[0].format, "EP");
  assert.equal(result.items[0].tracks[0].duration, "1:02");
});
test("Two platforms, same UPC, distinct links", () => {
  const rows = mergeReleases(
    ["one", "two"].map((slug) => ({
      slug,
      upc: "123456789012",
      links: [{ url: "https://example.invalid/" + slug }],
    })),
  );
  assert.equal(rows.length, 1);
  assert.equal(rows[0].links.length, 2);
});
test("Malformed feed, outage, stale expiration and independent source", async () => {
  const old = await run({}, [[A, "one"]]);
  const next = await sync(
    old,
    {
      music: () => youtube("music", null, async () => "<bad>"),
      gaming: async () => ({ items: [] }),
    },
    now,
  );
  assert.equal(next.music.status, "cached");
  assert.equal(next.gaming.status, "ok");
  const expired = await sync(
    old,
    {
      music: async () => {
        throw Error("offline");
      },
    },
    "2027-01-01",
  );
  assert.equal(expired.music.status, "unavailable");
  assert.equal(expired.music.items.length, 0);
  await assert.rejects(apple(async () => "{"));
});
test("Retry 429 then success, bound attempts on 503", async () => {
  let n = 0;
  const noWait = async () => {};
  assert.equal(
    await request(
      "https://example.invalid",
      async () =>
        ++n === 1 ? new Response("", { status: 429 }) : new Response("ok"),
      noWait,
    ),
    "ok",
  );
  n = 0;
  await assert.rejects(
    request(
      "https://example.invalid",
      async () => {
        n++;
        return new Response("", { status: 503 });
      },
      noWait,
    ),
  );
  assert.equal(n, 3);
});
test("Unchanged records ignore clock, preserve editorial content", async () => {
  const original = fs.readFileSync("data/editorial.json", "utf8");
  const prev = await run({}, [[A, "one"]]);
  const next = await sync(
    prev,
    { music: async () => ({ items: prev.music.items }) },
    "2026-12-02",
  );
  assert.equal(digest(prev), digest(next));
  assert.notEqual(digest(prev, "a"), digest(prev, "b"));
  assert.equal(original, fs.readFileSync("data/editorial.json", "utf8"));
});
test("Interrupt and failed deployment preserve old marker and permit retry", () => {
  const dir = fs.mkdtempSync(".fixture-"),
    marker = dir + "/marker";
  try {
    write(marker, { hash: "old" });
    assert.throws(() =>
      write(marker, {}, () => {
        throw Error("interrupted");
      }),
    );
    assert.throws(() =>
      publish(marker, "new", () => {
        throw Error("deploy failed");
      }),
    );
    assert.equal(JSON.parse(fs.readFileSync(marker)).hash, "old");
    publish(marker, "new", () => {});
    assert.equal(JSON.parse(fs.readFileSync(marker)).hash, "new");
  } finally {
    fs.rmSync(dir, { recursive: true });
  }
});
test("API paginates 201 videos, reads playlists and live state", async () => {
  const response = await youtube("music", "fixture", async (url) => {
    const u = new URL(url),
      n = Number(u.searchParams.get("pageToken") || 0);
    let items = [],
      nextPageToken;
    switch (u.pathname.split("/").pop()) {
      case "channels":
        items = [
          {
            id,
            snippet: { title: "Fixture" },
            contentDetails: { relatedPlaylists: { uploads: "uploads" } },
          },
        ];
        break;
      case "playlists":
        items = [{ id: "test", snippet: { title: "Test list" } }];
        break;
      case "playlistItems":
        items = Array.from({ length: n === 4 ? 1 : 50 }, (_, j) => ({
          contentDetails: { videoId: String(10000000000 + n * 50 + j) },
        }));
        if (n < 4) nextPageToken = String(n + 1);
        break;
      case "videos":
        items = u.searchParams
          .get("id")
          .split(",")
          .map((videoId) => ({
            id: videoId,
            status: { privacyStatus: "public" },
            snippet: {
              channelId: id,
              title: "Test",
              publishedAt: now,
              liveBroadcastContent: "live",
            },
            contentDetails: { duration: "PT1M" },
          }));
        break;
    }
    return JSON.stringify({ items, nextPageToken });
  });
  assert.equal(response.items.length, 201);
  assert.ok(response.items[0].live);
  assert.equal(response.playlists.length, 1);
});
