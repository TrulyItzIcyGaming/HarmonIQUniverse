# HarmonIQ Universe

Icy’s static website. Astro 7, TypeScript, custom CSS and a local variable font. There is no production database, payment service or AI dependency. The site includes a working preview and a separate publishing workflow. Neither a hosting account nor a domain is attached to this package.

## Automatic catalog and channel-only visuals

Open [the content inventory](reports/Inventory.md) for the dated list of uploads, tracks, release links and remaining setup. Run `npm run sync` to refresh the public feeds and inventory, or `npm run inventory` to rebuild the list from the snapshot. The workflow includes the list in its health artifact.

[Spotify links](data/spotify-links.json) were matched through Spotify catalog lookups using verified artist ID, release year and exact title. They are public destinations only. New releases appear automatically from the Apple catalog and the inventory flags any missing Spotify destination. To add a verified link, enter its URL against the apple-ID key in this file. For future Spotify discovery, run `npm run spotify` with SPOTIFY_CLIENT_ID and SPOTIFY_CLIENT_SECRET in the shell environment. For unattended checks in a private GitHub repository add the two secrets and set the Actions variable SPOTIFY_REPORT to true. This independent job writes a short-lived spotify-catalog artifact. It cannot publish or overwrite the website. The public build does not need those credentials. See [integration notes](INTEGRATIONS.md) for restrictions.

No generated or stock photography, Apple artwork or Spotify artwork is included. Public pages use only the verified YouTube channel logos and thumbnails from accepted videos. The waveform is a vector brand mark.

## Preview and development

On Windows with Node 24, extract the whole ZIP and run **Preview.cmd**. Open http://127.0.0.1:4178/ and keep that terminal open. This serves the included dist from loopback without installing packages. Remote artwork and players require internet access. Do not open index.html as a file.

For development use Node 24 and npm 11 from the project root. The project was tested on Node 24.21.0.

```sh
npm ci
npm run sync
npm run dev
```

Run sync outside the dev server and restart after refreshing. For the static preview use `npm run check`, `npm run build` and `npm run preview`. The root-relative site needs its own origin. With no SITE_URL or CF_PAGES_URL the build blocks indexing and omits absolute canonicals and the sitemap. This applies to the included preview. Rebuild with the real origin before launch.

## One-time launch checklist

1. Create a GitHub repository with main as its default branch and place this project at its root. Include .github/workflows/universe.yml and package-lock.json. Use Git and the included .gitignore so API data, reports, local credentials, dist and dependencies stay out of history. Do not manually upload the complete ZIP into the repository.
2. Create a Cloudflare Pages **Direct Upload** project with production branch main. Record the actual project name and assigned HTTPS pages.dev origin. Avoid enabling a second Git build on the same project. No custom domain is required. See [Cloudflare’s direct upload instructions](https://developers.cloudflare.com/pages/how-to/use-direct-upload-with-continuous-integration/).
3. Under GitHub Actions variables set **CF_PROJECT** to the project name and **SITE_URL** to the actual HTTPS origin, with no subpath. Under Actions secrets set **CLOUDFLARE_ACCOUNT_ID** and **CLOUDFLARE_API_TOKEN**. Scope the token to Pages edit on the target account. Never put private keys in source, frontend variables or public JSON.
4. Optional **YOUTUBE_API_KEY** enables archived uploads and playlists. Restrict it to YouTube Data API v3 and set it as an Actions secret. A local shell environment variable of the same name works for manual runs. The sync scripts read process environment variables directly. They do not read .env files. Leaving this blank uses the official recent feeds tested here.
5. Review the public copy, artwork and linked profiles. The public email, Instagram profile and both storefronts are configured. Product entries remain optional.
6. Enable Actions and run **HarmonIQ Universe** from the main branch using Run workflow. Confirm the deployment, health artifact, HTTPS, /robots.txt, /sitemap-index.xml, a release, a video, store redirects if configured and a missing URL. Check the next scheduled run. Keep billing limits appropriate to your account. Public repository schedules can pause after 60 days without activity. See [GitHub schedules](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/disable-and-enable-workflows) and [Actions billing](https://docs.github.com/en/actions/concepts/billing-and-usage).

## Maintaining the site

- **data/platforms.json** contains official platform IDs, verified social destinations and YouTube avatar paths. Check these if you rebrand. The three icons are rendered from the official channel images. Keep IDs stable.  The ambient chord uses Web Audio after a click.
- **src/content.ts** contains the channel text, additional links, profile.email, bio, announcements and manually written projects. About is in src/pages/about.astro. A channel link has label and url. Use absolute HTTPS URLs. News needs published, title, text, date in YYYY-MM-DD and optional link. Featured articles and projects use the typed Entry structure with a title, slug, channel, format, summary, published, kind and body paragraphs. Keep editorial material in source control. Files under public are public even if no product references them.
- **data/editorial.json** controls products, featured pins, hidden records, lyrics, extra links and commentary. Do not edit **data/snapshot.json**. It is the replaceable machine cache. The snapshot is included for review but excluded from Git. Use the URL segment after /music/ or /gaming/ as the record key, including apple- or video-. Paste the following shape into editorial.json and replace the draft values when applicable. The example does not publish or price any product.

```json
{
  "featured": {"release":"apple-6846861474"},
  "hidden": [],
  "overrides": {
    "apple-6846861474": {"body":[], "lyrics":{}, "links":[], "accent":"#BCA7D8"}
  },
  "storefronts": {"Official merchandise":"https://trulyharmoniqstore.printful.me/", "Physical music":"https://elasticstage.com/trulyharmoniq"},
  "products": [{
    "published":false, "featured":false, "available":false,
    "slug":"", "title":"", "summary":"", "price":"",
    "image":"", "images":[], "alt":"", "channel":"music",
    "division":"Physical music", "category":"", "collection":"",
    "release":"", "url":""
  }]
}
```

Add one object per product. Image fields are optional. Only exact thumbnail URLs of current synchronized channel videos are rendered. Other images are omitted. Use lowercase hyphenated slugs. Price is the exact public display string including currency. Use channel music, gaming or side-quest. Set division to Official merchandise for Printful Quick Stores or Physical music for elasticStage. Confirm the external URL matches the provider. Set release to an Apple slug to link both pages. Set available to true only when the destination works and published to true when ready. Unavailable published products show no purchase action. No product is written by sync.

A pin can use release, music, gaming or side-quest. The last three select a video within that channel. Remove pins to return to newest-first defaults. Hidden is an array of slugs. Lyrics map track numbers beginning at "1" to creator-controlled text. Body is an array of paragraphs. Each additional verified streaming link belongs in links as an object with label and url. Release relationships use exact IDs. No title-based guesses. The origin of an upload always determines its channel.

## Operations

GitHub Actions runs at minute 17 every six hours UTC, on main pushes and manually. Successful refreshes replace the local JSON by atomic rename. Logs show each source, count, change flag, mode and last successful UTC timestamp. Check reports/health.json and the integration-health artifact. A cached status means the last accepted records were retained. An unavailable status means no eligible cache remains. Check the channel ID, key, quota and source response before rerunning. Each request has a 20-second deadline and up to three attempts with backoff. Apple requests are separated by at least 3.2 seconds.

The workflow compares a content hash, revision and deployment settings against the previous successful deployment. An unchanged schedule skips building and publishing. Manual dispatch reruns validation even when unchanged. Missing hosting variables skip deployment. A failed deploy leaves the success marker untouched so the next run retries. GitHub cache eviction can cause a fresh sync and redundant build. Restore a prior deployment in Cloudflare and revert the offending commit before resuming automatic publication. To change domains update SITE_URL and manually trigger a run.

Review [integration decisions](INTEGRATIONS.md) and [test evidence](QA.md). Run tests sequentially. The review script is a snapshot-specific visual regression helper requiring a populated music and gaming feed. The browser tests and Lighthouse use loopback ports 4178, 4179 and 9427.

```sh
npx playwright install chromium firefox webkit
npm run automation
npm run check
npm run build
npx html-validate "dist/**/*.html"
npm run fixtures
npm test
npm run review
npm run links
npm run lighthouse
npm audit
```

The dependency override for css-what mitigates the SVG parser advisories found in the initial build. Review it when upgrading Astro. The hosting headers live in public/_headers. Port those headers and the custom 404 response if switching hosts. No local or cloud scheduler is registered simply by extracting this package.

## Static video lists

Astro renders the synchronized titles, video links and channel thumbnails at build time. The lists make no player or feed requests. Clicking a thumbnail or title opens the video on YouTube. Details opens the individual page with optional playback. Thumbnail images remain hosted by YouTube. New uploads appear after a successful sync, rebuild and deployment. Run node tests/static-videos.mjs on the bundled snapshot to check the lists without JavaScript.
