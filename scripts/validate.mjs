import fs from "node:fs";
import path from "node:path";

const root = process.env.DATA_REPO_DIR || process.cwd();
const errors = [];

function readJson(filePath) {
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch (err) {
    errors.push(`Invalid JSON in ${filePath}: ${err.message}`);
    return null;
  }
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

const site = readJson(path.join(root, "config/site.json"));
if (site && (!site.servers || !site.defaultServer)) {
  errors.push("config/site.json missing servers or defaultServer");
}
readJson(path.join(root, "config/version.json"));

for (const file of walk(path.join(root, "anime"))) {
  if (!file.endsWith(".json")) continue;
  const data = readJson(file);
  if (!data) continue;
  if (path.basename(file) === "m.json") {
    if (!data.id || !Array.isArray(data.seasons)) {
      errors.push(`Invalid anime manifest: ${file}`);
      continue;
    }
    const showDir = path.dirname(file);
    for (const season of data.seasons) {
      for (const batch of season.batches || []) {
        const batchPath = path.join(showDir, season.dir || season.id, batch.file);
        if (!fs.existsSync(batchPath)) {
          errors.push(`Missing batch file ${batchPath} referenced by ${file}`);
        }
      }
    }
  }
}

for (const file of walk(path.join(root, "movies"))) {
  if (!file.endsWith(".json")) continue;
  const data = readJson(file);
  if (data && !data.title) {
    errors.push(`Invalid movie payload (missing title): ${file}`);
  }
}

if (errors.length > 0) {
  console.error(errors.join("\n"));
  process.exit(1);
}
console.log("Validation passed.");
