const test = require("node:test"),
  assert = require("node:assert/strict"),
  fs = require("node:fs");
let releases;
test.before(async () => {
  releases = await import("../frontend/src/releases.js");
});
const data = {
  boxes: [
    {
      code: "B1",
      name: "Старый набор",
      type: "character_pack",
      releaseDate: "2024-05-01",
      characters: ["a", "b"],
    },
    {
      code: "B2",
      name: "Новый набор",
      type: "character_pack",
      releaseDate: "2026-11-13",
      characters: ["c"],
    },
    {
      code: "B3",
      name: "Будущий набор",
      type: "character_pack",
      releaseDate: "2027-01-29",
      characters: ["d"],
    },
    {
      code: "B4",
      name: "Анонс без состава",
      type: "character_pack",
      releaseDate: "2027-02-05",
      characters: [],
    },
    {
      code: "B5",
      name: "Карты",
      type: "card_pack",
      releaseDate: "2025-01-01",
      characters: [],
    },
  ],
  characters: [
    {
      slug: "a",
      name: "Alpha",
      alterEgo: "A",
      threat: 4,
      affiliations: ["Avengers"],
      releaseDate: "2024-05-01",
      boxes: ["B1"],
    },
    {
      slug: "b",
      name: "Beta",
      alterEgo: null,
      threat: 2,
      affiliations: [],
      releaseDate: "2024-05-01",
      boxes: ["B1"],
    },
    {
      slug: "c",
      name: "Gamma",
      alterEgo: "G",
      threat: 5,
      affiliations: ["X-Men"],
      releaseDate: "2026-11-13",
      boxes: ["B2"],
    },
    {
      slug: "d",
      name: "Delta",
      alterEgo: null,
      threat: null,
      affiliations: ["Young Avengers"],
      releaseDate: "2027-01-29",
      boxes: ["B3"],
    },
  ],
};
const TODAY = "2026-12-04";

test("upcoming is decided by date, not by a stored flag", () => {
  const { upcoming, released } = releases.releaseTimeline(data, {
    today: TODAY,
  });
  assert.deepEqual(
    upcoming.map((b) => b.code),
    ["B3", "B4"],
  );
  // Soonest first, so the next release leads.
  assert.equal(upcoming[0].releaseDate, "2027-01-29");
  assert.deepEqual(
    released.map((b) => b.code),
    ["B2", "B5", "B1"],
  );
  // A date that has arrived moves a box across without touching the data.
  const later = releases.releaseTimeline(data, { today: "2027-01-30" });
  assert.deepEqual(
    later.upcoming.map((b) => b.code),
    ["B4"],
  );
  assert(later.released.some((b) => b.code === "B3"));
});

test("filtering by affiliation keeps only matching models and their boxes", () => {
  const { upcoming, released, models } = releases.releaseTimeline(data, {
    affiliation: "Avengers",
    today: TODAY,
  });
  assert.equal(models, 1);
  assert.deepEqual(
    released.map((b) => b.code),
    ["B1"],
  );
  assert.deepEqual(
    released[0].models.map((m) => m.slug),
    ["a"],
  );
  // Beta shares the box but not the affiliation, and the box says so.
  assert.equal(released[0].total, 2);
  assert.equal(upcoming.length, 0);
});

test("a box with no models is dropped only while a filter is applied", () => {
  const all = releases.releaseTimeline(data, { today: TODAY });
  assert(all.released.some((b) => b.code === "B5"));
  assert(all.upcoming.some((b) => b.code === "B4"));
  const filtered = releases.releaseTimeline(data, {
    affiliation: "X-Men",
    today: TODAY,
  });
  assert.deepEqual(
    filtered.released.map((b) => b.code),
    ["B2"],
  );
  assert.equal(filtered.upcoming.length, 0);
});

test("models without an affiliation are reachable on their own", () => {
  const { released } = releases.releaseTimeline(data, {
    affiliation: "__none__",
    today: TODAY,
  });
  assert.deepEqual(
    released.flatMap((b) => b.models.map((m) => m.slug)),
    ["b"],
  );
});

test("search matches name, alter ego and affiliation", () => {
  const byName = releases.modelTimeline(data, { query: "gamm", today: TODAY });
  assert.deepEqual(
    byName.map((m) => m.slug),
    ["c"],
  );
  const byAlterEgo = releases.modelTimeline(data, { query: "G", today: TODAY });
  assert(byAlterEgo.some((m) => m.slug === "c"));
  const byAffiliation = releases.modelTimeline(data, {
    query: "young avengers",
    today: TODAY,
  });
  assert.deepEqual(
    byAffiliation.map((m) => m.slug),
    ["d"],
  );
});

test("each model carries the package it came in and whether it is out", () => {
  const rows = releases.modelTimeline(data, { today: TODAY });
  const delta = rows.find((m) => m.slug === "d");
  assert.equal(delta.upcoming, true);
  assert.deepEqual(
    delta.packages.map((p) => p.code),
    ["B3"],
  );
  const alpha = rows.find((m) => m.slug === "a");
  assert.equal(alpha.upcoming, false);
  assert.equal(alpha.packages[0].name, "Старый набор");
});

test("released boxes group by year, newest year first", () => {
  const { released } = releases.releaseTimeline(data, { today: TODAY });
  const years = releases.byYear(released);
  assert.deepEqual(
    years.map((y) => y.year),
    ["2026", "2025", "2024"],
  );
  assert.equal(years.find((y) => y.year === "2024").models, 2);
});

test("the published release data is complete and self-consistent", () => {
  const file = JSON.parse(fs.readFileSync("data/releases.json", "utf8"));
  assert(file.boxes.length > 150 && file.characters.length > 200);
  const codes = new Set(file.boxes.map((b) => b.code));
  for (const character of file.characters) {
    assert(character.slug && character.name, "every model is named");
    assert(Array.isArray(character.affiliations));
    // A placeholder alter ego would be rendered as a real identity.
    assert(!/^[?\s-]+$/.test(character.alterEgo || "x"));
    for (const code of character.boxes)
      assert(
        codes.has(code),
        `${character.slug} points at unknown box ${code}`,
      );
  }
  // The catalogue of shipped models must agree with the release timeline.
  const catalog = JSON.parse(fs.readFileSync("data/catalog.json", "utf8"));
  const today = releases.todayISO();
  const shipped = file.characters.filter(
    (c) => c.releaseDate && c.releaseDate <= today,
  );
  assert.equal(shipped.length, catalog.characters.length);
  const bySlug = new Map(catalog.characters.map((c) => [c.slug, c]));
  for (const character of shipped) {
    const known = bySlug.get(character.slug);
    assert(known, `${character.slug} is released but absent from the catalog`);
    assert.equal(character.releaseDate, known.releaseDate);
  }
});
