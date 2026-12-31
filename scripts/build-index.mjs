import fs from "node:fs";
import path from "node:path";

const root = process.env.DATA_REPO_DIR || process.cwd();
const shards = "abcdefghijklmnopqrstuvwxyz".split("").concat(["0-9"]);
const searchBuckets = Object.fromEntries(shards.map((s) => [s, []]));
const genreBuckets = {};
const featured = [];
const allEntries = [];

function getShard(slug) {
  const ch = (slug || "")[0]?.toLowerCase() || "";
  return /^[a-z]$/.test(ch) ? ch : "0-9";
}

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

function normStatus(v) {
  const s = String(v || "").toLowerCase().trim();
  if (s === "ongoing" || s === "airing") return "Ongoing";
  if (s === "completed" || s === "complete" || s === "ended" || s === "finished") return "Completed";
  return "";
}

function statusFromSeasons(seasons) {
  if (!Array.isArray(seasons) || !seasons.length) return "";
  let hasCompleted = false;
  for (const season of seasons) {
    const st = String(season && season.status || "").toLowerCase();
    if (st === "ongoing" || st === "airing") return "Ongoing";
    if (st === "completed" || st === "complete" || st === "ended" || st === "finished") hasCompleted = true;
  }
  return hasCompleted ? "Completed" : "";
}

function loadVersionMap() {
  const p = path.join(root, "config/version.json");
  if (!fs.existsSync(p)) return {};
  try { return JSON.parse(fs.readFileSync(p, "utf8")); } catch { return {}; }
}

function tsFor(item, versionMap) {
  const shard = getShard(item.slug);
  const folder = item.type === "movie" ? "movies" : "anime";
  const key = `${folder}/${shard}/${item.slug}`;
  const v = Number(versionMap[key]);
  return Number.isFinite(v) && v > 0 ? v : 0;
}

function addEntry(item, genres = [], versionMap = {}) {
  if (!String(item.poster || "").trim()) return;
  const shard = getShard(item.slug);
  const entry = {
    t: item.title,
    s: item.slug,
    p: item.poster || "",
    y: item.type,
    k: item.kind || (item.type === "movie" ? "movie" : "tv"),
    st: normStatus(item.status) || (item.type === "movie" ? "Movie" : "")
  };
  if (item.backdrop) entry.bd = item.backdrop;
  if (item.year) entry.yr = Number(item.year) || String(item.year);
  if (item.seasons) entry.sc = Number(item.seasons) || 0;
  if (item.episodes) entry.ec = Number(item.episodes) || 0;
  searchBuckets[shard].push(entry);
  allEntries.push({ ...entry, _ts: tsFor(item, versionMap) });
  for (const g of genres) {
    const key = g.toLowerCase().replace(/[^a-z0-9-]+/g, "-");
    genreBuckets[key] ??= [];
    genreBuckets[key].push({ ...entry });
  }
  if (featured.length < 24) {
    featured.push({ ...entry });
  }
}

const versionMap = loadVersionMap();

for (const file of walk(path.join(root, "anime"))) {
  if (path.basename(file) !== "m.json") continue;
  const meta = JSON.parse(fs.readFileSync(file, "utf8"));
  const seasons = Array.isArray(meta.seasons) ? meta.seasons : [];
  const episodes = seasons.reduce((n, s) => n + (Number(s && s.totalEpisodes) || 0), 0);
  const kind = meta.type === "anime" ? "anime" : "tv";
  addEntry({ slug: meta.id, title: meta.title, poster: meta.poster, backdrop: meta.backdrop, type: "tv", kind, status: meta.status || statusFromSeasons(meta.seasons), year: meta.year, seasons: seasons.length, episodes }, meta.genres, versionMap);
}

for (const file of walk(path.join(root, "movies"))) {
  if (!file.endsWith(".json")) continue;
  const movie = JSON.parse(fs.readFileSync(file, "utf8"));
  const slug = path.basename(file, ".json");
  addEntry({ slug, title: movie.title, poster: movie.poster, backdrop: movie.backdrop, type: "movie", kind: "movie", status: movie.status || "Movie", year: movie.year }, movie.genres, versionMap);
}

fs.mkdirSync(path.join(root, "index/search"), { recursive: true });
fs.mkdirSync(path.join(root, "index/genres"), { recursive: true });
for (const f of fs.readdirSync(path.join(root, "index/genres"))) {
  if (f.endsWith(".json")) fs.unlinkSync(path.join(root, "index/genres", f));
}

for (const shard of shards) {
  fs.writeFileSync(
    path.join(root, "index/search", `${shard}.min.json`),
    JSON.stringify(searchBuckets[shard])
  );
}
for (const [genre, items] of Object.entries(genreBuckets)) {
  fs.writeFileSync(path.join(root, "index/genres", `${genre}.min.json`), JSON.stringify(items));
}
fs.writeFileSync(path.join(root, "index/featured.json"), JSON.stringify(featured));

const byLatest = allEntries.slice().sort((a, b) => (b._ts - a._ts) || a.t.localeCompare(b.t));
const strip = ({ _ts, ...rest }) => rest;
const writeSection = (name, items) => fs.writeFileSync(path.join(root, "index", name), JSON.stringify(items.slice(0, 24).map(strip)));

writeSection("latest.json", byLatest);
writeSection("ongoing.json", allEntries.filter((it) => it.st === "Ongoing").sort((a, b) => (b._ts - a._ts) || a.t.localeCompare(b.t)));
writeSection("anime.json", allEntries.filter((it) => it.k === "anime").sort((a, b) => (b._ts - a._ts) || a.t.localeCompare(b.t)));
writeSection("movie.json", allEntries.filter((it) => it.k === "movie").sort((a, b) => (b._ts - a._ts) || a.t.localeCompare(b.t)));
writeSection("tv.json", allEntries.filter((it) => it.k === "tv").sort((a, b) => (b._ts - a._ts) || a.t.localeCompare(b.t)));

const trendingPath = path.join(root, "index/trending.json");
if (fs.existsSync(trendingPath)) {
  try {
    const existing = JSON.parse(fs.readFileSync(trendingPath, "utf8"));
    if (!Array.isArray(existing) || existing.length === 0) {
      // keep existing empty only if intentional; do not overwrite with generated data
    }
  } catch {
    // invalid existing file: leave untouched
  }
} else {
  // no trending source in build-index; leave absent
}

console.log("Indexes rebuilt.");
