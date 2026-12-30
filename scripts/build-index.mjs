import fs from "node:fs";
import path from "node:path";

const root = process.env.DATA_REPO_DIR || process.cwd();
const shards = "abcdefghijklmnopqrstuvwxyz".split("").concat(["0-9"]);
const searchBuckets = Object.fromEntries(shards.map((s) => [s, []]));
const genreBuckets = {};
const featured = [];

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

function addEntry(item, genres = []) {
  if (!String(item.poster || "").trim()) return;
  const shard = getShard(item.slug);
  const entry = {
    t: item.title,
    s: item.slug,
    p: item.poster || "",
    y: item.type,
    st: normStatus(item.status) || (item.type === "movie" ? "Movie" : "")
  };
  if (item.year) entry.yr = Number(item.year) || String(item.year);
  if (item.seasons) entry.sc = Number(item.seasons) || 0;
  if (item.episodes) entry.ec = Number(item.episodes) || 0;
  searchBuckets[shard].push(entry);
  for (const g of genres) {
    const key = g.toLowerCase().replace(/[^a-z0-9-]+/g, "-");
    genreBuckets[key] ??= [];
    genreBuckets[key].push({ ...entry });
  }
  if (featured.length < 24) {
    featured.push({ ...entry });
  }
}

for (const file of walk(path.join(root, "anime"))) {
  if (path.basename(file) !== "m.json") continue;
  const meta = JSON.parse(fs.readFileSync(file, "utf8"));
  const seasons = Array.isArray(meta.seasons) ? meta.seasons : [];
  const episodes = seasons.reduce((n, s) => n + (Number(s && s.totalEpisodes) || 0), 0);
  addEntry({ slug: meta.id, title: meta.title, poster: meta.poster, type: "tv", status: meta.status || statusFromSeasons(meta.seasons), year: meta.year, seasons: seasons.length, episodes }, meta.genres);
}

for (const file of walk(path.join(root, "movies"))) {
  if (!file.endsWith(".json")) continue;
  const movie = JSON.parse(fs.readFileSync(file, "utf8"));
  const slug = path.basename(file, ".json");
  addEntry({ slug, title: movie.title, poster: movie.poster, type: "movie", status: movie.status || "Movie", year: movie.year }, movie.genres);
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
console.log("Indexes rebuilt.");
