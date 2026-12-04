// Builds data/releases.json: when every model was released and in which box,
// including boxes that are announced but not out yet.
//
// Release dates also live in data/catalog.json and data/box-sets.json, but
// those only describe what has shipped: the catalog deliberately excludes
// unreleased models, because character roles and their provenance must stay in
// step with it. This file is the release timeline alone, carries no gameplay
// data, and is rebuilt from the same upstream as the rest of the catalogue.
//
//   node scripts/refresh-releases.mjs [--out data/releases.json]
//
// Nothing here decides what counts as upcoming: the file stores dates, and the
// screen compares them with the current day, so it cannot go stale on a shelf.
import { writeFileSync, readFileSync, existsSync, renameSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const BASE = "https://www.jarvis-protocol.com";
const AGENT = "mcp-companion-release-refresh/1.0";

const argument = (name, fallback) => {
  const index = process.argv.indexOf(name);
  return index === -1 ? fallback : process.argv[index + 1];
};

async function api(endpoint, cookie) {
  let last;
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const response = await fetch(`${BASE}/api/${endpoint}`, {
        headers: {
          "User-Agent": AGENT,
          "X-Locale": "en",
          Referer: `${BASE}/characters`,
          "Content-Type": "application/json",
          ...(cookie ? { Cookie: cookie } : {}),
        },
      });
      if (!response.ok) throw new Error(`${endpoint}: HTTP ${response.status}`);
      return await response.json();
    } catch (error) {
      last = error;
      await new Promise((r) => setTimeout(r, 2000 * (attempt + 1)));
    }
  }
  throw last;
}

// The API answers only once the session cookie from a page view is held.
async function session() {
  const response = await fetch(`${BASE}/characters`, {
    headers: { "User-Agent": AGENT },
  });
  const cookies = response.headers.getSetCookie?.() || [];
  await response.text();
  return cookies.map((c) => c.split(";")[0]).join("; ");
}

const date = (value) => (typeof value === "string" && value ? value : null);
// The catalogue uses "?" as a placeholder alter ego for models whose civilian
// identity has not been published yet; rendering it would read as a real name.
const text = (value) => {
  const trimmed = typeof value === "string" ? value.trim() : "";
  return trimmed && !/^[?\s-]+$/.test(trimmed) ? trimmed : null;
};

function build(boxRows, characterRows) {
  // Alternate sculpts repeat a model that already has its own entry, so they
  // would double every release they appear in.
  const characters = characterRows
    .filter((c) => !c.isAlternateSculpt)
    .map((c) => ({
      slug: c.slug,
      name: c.name,
      alterEgo: text(c.alterEgo),
      threat: c.threatLevel ?? null,
      affiliations: [
        ...new Set((c.affiliations || []).map((a) => a.name).filter(Boolean)),
      ],
      releaseDate: date(c.releaseDate),
      approximateDate: date(c.approximateDate),
      boxes: [...new Set(c.boxSets || [])],
    }))
    .sort(
      (a, b) =>
        String(b.releaseDate || "").localeCompare(
          String(a.releaseDate || ""),
        ) || a.name.localeCompare(b.name),
    );

  const inBox = new Map();
  for (const character of characters)
    for (const code of character.boxes) {
      if (!inBox.has(code)) inBox.set(code, []);
      inBox.get(code).push(character.slug);
    }

  const boxes = boxRows
    .map((b) => ({
      code: b.code,
      name: b.name,
      type: b.type || null,
      releaseDate: date(b.releaseDate),
      approximateDate: date(b.approximateDate),
      shop: typeof b.shop === "string" ? b.shop : null,
      characters: (inBox.get(b.code) || []).sort(),
    }))
    .sort(
      (a, b) =>
        String(b.releaseDate || "").localeCompare(
          String(a.releaseDate || ""),
        ) || a.name.localeCompare(b.name),
    );

  return { boxes, characters };
}

function write(target, value) {
  const temporary = target + ".tmp";
  writeFileSync(temporary, JSON.stringify(value, null, 1) + "\n");
  renameSync(temporary, target);
}

async function main() {
  const out = resolve(ROOT, argument("--out", "data/releases.json"));
  const cookie = await session();
  const [boxRows, characterRows] = await Promise.all([
    api("box_sets", cookie),
    api("characters", cookie),
  ]);
  const { boxes, characters } = build(boxRows, characterRows);

  const previous = existsSync(out)
    ? JSON.parse(readFileSync(out, "utf8"))
    : null;
  if (previous) {
    // A refresh adds and corrects; a model or box disappearing means the
    // source changed shape, and silently dropping it would rewrite history.
    const gone = [
      ...previous.characters
        .filter((c) => !characters.some((x) => x.slug === c.slug))
        .map((c) => `character ${c.slug}`),
      ...previous.boxes
        .filter((b) => !boxes.some((x) => x.code === b.code))
        .map((b) => `box ${b.code}`),
    ];
    if (gone.length)
      throw new Error(
        `refusing to drop ${gone.length} entries: ${gone.slice(0, 5).join(", ")}`,
      );
  }

  write(out, {
    source: `${BASE}/api/`,
    fetchedAt: new Date().toISOString(),
    boxes,
    characters,
  });

  const today = new Date().toISOString().slice(0, 10);
  const upcomingBoxes = boxes.filter(
    (b) => b.releaseDate && b.releaseDate > today,
  );
  const upcomingModels = characters.filter(
    (c) => c.releaseDate && c.releaseDate > today,
  );
  const undated = characters.filter((c) => !c.releaseDate).length;
  console.log(
    `${characters.length} models and ${boxes.length} boxes; ` +
      `${upcomingModels.length} models and ${upcomingBoxes.length} boxes still to come` +
      (undated ? `; ${undated} models without a date` : ""),
  );
  for (const box of [...upcomingBoxes].reverse())
    console.log(
      `  ${box.releaseDate}  ${box.code}  ${box.name}` +
        (box.characters.length
          ? ` (${box.characters.length})`
          : " (contents not announced)"),
    );
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
