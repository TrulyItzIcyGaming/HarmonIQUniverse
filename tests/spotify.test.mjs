import test from "node:test";
import assert from "node:assert/strict";
import { spotifyReport } from "../scripts/spotify.mjs";
import cfg from "../data/platforms.json" with { type: "json" };
const env = { SPOTIFY_CLIENT_ID: "test", SPOTIFY_CLIENT_SECRET: "test" };
test("Missing Spotify credentials skip cleanly", async () =>
  assert.equal((await spotifyReport({})).status, "not configured"));
test("Spotify filters by ID and date, deduplicates and pages tracks", async () => {
  const a = {
    id: "A".repeat(22),
    name: "Example",
    release_date: "2025-01-01",
    artists: [{ id: cfg.spotify }],
    total_tracks: 2,
  };
  let tries = 0;
  const r = await spotifyReport(
    env,
    async (url, options) => {
      if (url.includes("/token"))
        return Response.json({ access_token: "test" });
      assert.equal(options.headers.Authorization, "Bearer test");
      if (++tries === 1) return new Response("", { status: 429 });
      if (url.includes("/artists/"))
        return Response.json({
          items: [
            a,
            a,
            { ...a, id: "B".repeat(22), artists: [] },
            { ...a, id: "C".repeat(22), release_date: "2999-01-01" },
          ],
        });
      const start = new URL(url).searchParams.get("offset") === "0";
      return Response.json({
        items: [{ id: (start ? "X" : "Y").repeat(22), name: "Track" }],
        next: start ? "next" : null,
      });
    },
    async () => {},
  );
  assert.equal(r.releases.length, 1);
  assert.equal(r.releases[0].tracks.length, 2);
  assert.ok(!JSON.stringify(r).includes("test"));
});
test("Spotify denies invalid credentials without exposing secret", async () =>
  await assert.rejects(
    spotifyReport(env, async () => new Response("", { status: 401 })),
    /Spotify HTTP 401/,
  ));
