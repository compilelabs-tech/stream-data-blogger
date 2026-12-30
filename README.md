# stream-data-blogger

Sharded static JSON data repository for the Blogger anime, TV show, and movie streaming/index platform.

## Directory Layout
- `config/site.json` — CDN base, default server, and embed server prefixes
- `config/version.json` — Per-entity version keys for cache busting
- `anime/<shard>/<slug>/` — Metadata (`m.json`) and episode batches (`s1/01.json`, ...)
- `movies/<shard>/<slug>.json` — Movie payloads
- `index/` — Generated sharded search (`a.min.json`..`z.min.json`, `0-9.min.json`), genre indexes, and `featured.json`
- `scripts/validate.mjs` — Schema and batch-reference validator
- `scripts/build-index.mjs` — Index generator

## Homepage Use
Blogger theme can load all `index/search/*.min.json` shards and render homepage poster+title cards directly (no Blogger post required; items without poster URL skipped). Card opens player route: `/?slug=<slug>&type=tv|movie&title=<title>`.

## Setup & Push to GitHub
1. Create a **new GitHub repository** named `stream-data-blogger` (public, so jsDelivr can serve it).
2. Initialize and push this folder:
   ```bash
   git init -b main
   git add .
   git commit -m "chore: initial stream-data-blogger dataset"
   git remote add origin https://github.com/<YOUR_GITHUB_USERNAME>/stream-data-blogger.git
   git push -u origin main
   ```
3. Verify jsDelivr URL:
   `https://cdn.jsdelivr.net/gh/<YOUR_GITHUB_USERNAME>/stream-data-blogger@main/config/site.json`
