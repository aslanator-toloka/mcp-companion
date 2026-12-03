const test = require("node:test"),
  assert = require("node:assert/strict"),
  fs = require("node:fs"),
  vm = require("node:vm");
const core = require("../tournaments/core.js");

// Points are supplied directly so the expectations below are arithmetic on
// known numbers rather than a restatement of the scoring formula.
const roster = ({
  eventId,
  playerId,
  points,
  wins = 3,
  losses = 1,
  draws = 0,
  affiliations = ["Avengers"],
  variant = 1,
  variantCount = 1,
  date = "2026-10-01",
}) => ({
  id: `${eventId}-${playerId}-${variant}`,
  eventId,
  playerId,
  variant,
  variantCount,
  player: "Player " + playerId,
  event: "Event " + eventId,
  date,
  location: "Somewhere",
  characterIds: ["hero"],
  affiliations,
  wins,
  losses,
  draws,
  performancePoints: points,
  pointsShare: points / variantCount,
  provisional: false,
});
const fixture = (rosters) => ({
  meta: {},
  characters: [{ id: "hero", name: "Hero", inventoryIds: ["hero"], count: 0 }],
  players: [],
  rosters,
});
const indexOf = (data) => core.createIndex(data);

test("percentiles interpolate and tolerate empty or single samples", () => {
  assert.deepEqual(core.percentileSummary([]), {
    p25: null,
    p50: null,
    p75: null,
    p90: null,
    p95: null,
  });
  assert.equal(core.percentileSummary([7]).p50, 7);
  const summary = core.percentileSummary([0, 10, 20, 30, 40]);
  assert.equal(summary.p25, 10);
  assert.equal(summary.p50, 20);
  assert.equal(summary.p90, 36);
  // Non-numeric entries must not shift the distribution.
  assert.deepEqual(
    core.percentileSummary([0, 10, 20, 30, 40, null, NaN, undefined]),
    summary,
  );
});

test("a performance is counted once however many roster variants it has", () => {
  const data = fixture([
    roster({
      eventId: 1,
      playerId: 1,
      points: 100,
      variant: 1,
      variantCount: 2,
    }),
    roster({
      eventId: 1,
      playerId: 1,
      points: 100,
      variant: 2,
      variantCount: 2,
    }),
    roster({ eventId: 2, playerId: 2, points: 50 }),
  ]);
  assert.equal(core.performanceRows(data.rosters).length, 2);
  // Three roster rows but two appearances, so 3+3 wins rather than 9.
  assert.deepEqual(core.record(data.rosters), { wins: 6, losses: 2, draws: 0 });
  const profile = core.affiliationProfile(data, indexOf(data), "Avengers");
  assert.equal(profile.rosters, 3);
  assert.equal(profile.results, 2);
  assert.equal(profile.games, 8);
});

test("player strength shrinks towards an even record by the rating prior", () => {
  const data = fixture([
    roster({ eventId: 1, playerId: 1, points: 400 }),
    ...[1, 2, 3, 4].map((n) =>
      roster({ eventId: 10 + n, playerId: 2, points: 200 }),
    ),
  ]);
  const ratings = core.playerRatings(indexOf(data), data.rosters);
  const single = ratings.find((p) => p.id === "1");
  const sustained = ratings.find((p) => p.id === "2");
  assert.equal(single.raw, 400);
  assert.equal(single.rating, 400 / (1 + core.ratingPrior));
  assert.equal(sustained.raw, 200);
  assert.equal(sustained.rating, 800 / (4 + core.ratingPrior));
  // Four steady results outrank one better-looking single result.
  assert(sustained.rating > single.rating);
  assert.equal(ratings[0].id, "2");
});

test("the prior barely rescales players who already have ten appearances", () => {
  const data = fixture(
    Array.from({ length: 10 }, (_, n) =>
      roster({ eventId: n + 1, playerId: 1, points: 100 }),
    ),
  );
  const [player] = core.playerRatings(indexOf(data), data.rosters);
  assert.equal(player.results, 10);
  assert(player.rating / player.raw > 0.75);
});

test("a percentile cohort keeps only the strongest players and rescopes every stat", () => {
  const rosters = [
    roster({ eventId: 1, playerId: 1, points: 500, wins: 5, losses: 0 }),
    roster({ eventId: 2, playerId: 2, points: 300, wins: 4, losses: 1 }),
    roster({ eventId: 3, playerId: 3, points: 100, wins: 3, losses: 2 }),
    roster({ eventId: 4, playerId: 4, points: -100, wins: 1, losses: 4 }),
  ];
  const data = fixture(rosters);
  const index = indexOf(data);
  const all = core.affiliationProfile(data, index, "Avengers");
  assert.equal(all.players, 4);
  assert.equal(all.wins, 13);
  const best = core.affiliationProfile(data, index, "Avengers", {
    minPercentile: 0.75,
  });
  assert.equal(best.players, 1);
  assert.equal(best.results, 1);
  assert.equal(best.wins, 5);
  assert.equal(best.losses, 0);
  assert.equal(best.winRate, 100);
  // The distribution itself is reported over every player, not the cohort,
  // so the threshold stays meaningful after filtering.
  assert.equal(best.cohortPlayers, 1);
  assert.deepEqual(best.playerPercentiles, all.playerPercentiles);
});

test("a roster counts under each affiliation it is tagged with", () => {
  const data = fixture([
    roster({
      eventId: 1,
      playerId: 1,
      points: 100,
      affiliations: ["Avengers", "Defenders"],
    }),
  ]);
  const table = core.affiliationTable(data, indexOf(data));
  assert.deepEqual(
    table.map((r) => [r.name, r.results]),
    [
      ["Avengers", 1],
      ["Defenders", 1],
    ],
  );
  assert.equal(table[0].share, 100);
});

test("leadership rows aggregate per-game records and attribute them to a faction", () => {
  const data = fixture([
    roster({ eventId: 1, playerId: 1, points: 100 }),
    roster({ eventId: 2, playerId: 1, points: 100 }),
  ]);
  const usage = new Map([
    [
      "1:1",
      [
        {
          leadership: "Steve Rogers",
          faction: "Avengers",
          games: 3,
          wins: 2,
          losses: 1,
          draws: 0,
          vpFor: 50,
          vpAgainst: 40,
        },
      ],
    ],
    [
      "2:1",
      [
        {
          leadership: "Steve Rogers",
          faction: "Avengers",
          games: 1,
          wins: 1,
          losses: 0,
          draws: 0,
          vpFor: 20,
          vpAgainst: 10,
        },
        {
          leadership: null,
          faction: "Avengers",
          games: 1,
          wins: 0,
          losses: 1,
          draws: 0,
          vpFor: 5,
          vpAgainst: 18,
        },
      ],
    ],
  ]);
  const profile = core.affiliationProfile(data, indexOf(data), "Avengers", {
    leadershipUsage: usage,
  });
  const steve = profile.leaderships.find(
    (l) => l.leadership === "Steve Rogers",
  );
  assert.equal(steve.games, 4);
  assert.equal(steve.wins, 3);
  assert.equal(steve.players, 1);
  assert.equal(steve.events, 2);
  assert.equal(steve.winRate, 75);
  assert.equal(steve.vpMargin, (70 - 50) / 4);
  // A game played without a declared leadership is kept, not dropped.
  const undeclared = profile.leaderships.find((l) => l.leadership === null);
  assert.equal(undeclared.games, 1);
  assert.equal(undeclared.losses, 1);
});

test("games played as another affiliation of a shared roster are not counted", () => {
  const data = fixture([
    roster({
      eventId: 1,
      playerId: 1,
      points: 100,
      affiliations: ["Midnight Sons", "Defenders"],
    }),
  ]);
  const usage = new Map([
    [
      "1:1",
      [
        { leadership: "Blade", faction: "Midnight Sons", games: 3, wins: 3, losses: 0, draws: 0, vpFor: 60, vpAgainst: 30 },
        { leadership: "Daredevil", faction: "Defenders", games: 1, wins: 0, losses: 1, draws: 0, vpFor: 5, vpAgainst: 20 },
      ],
    ],
  ]);
  const index = core.createIndex(data);
  const sons = core.affiliationProfile(data, index, "Midnight Sons", {
    leadershipUsage: usage,
  });
  assert.deepEqual(
    sons.leaderships.map((l) => [l.leadership, l.games, l.wins]),
    [["Blade", 3, 3]],
  );
  const defenders = core.affiliationProfile(data, index, "Defenders", {
    leadershipUsage: usage,
  });
  assert.deepEqual(
    defenders.leaderships.map((l) => [l.leadership, l.games, l.losses]),
    [["Daredevil", 1, 1]],
  );
  // The same leadership filter must not match through the other faction.
  const filtered = core.affiliationProfile(data, index, "Midnight Sons", {
    leadershipUsage: usage,
    leadership: "Daredevil",
  });
  assert.equal(filtered.results, 0);
});

test("filtering by leadership keeps only the performances that used it", () => {
  const data = fixture([
    roster({ eventId: 1, playerId: 1, points: 100, wins: 4, losses: 0 }),
    roster({ eventId: 2, playerId: 2, points: 20, wins: 2, losses: 2 }),
  ]);
  const usage = new Map([
    [
      "1:1",
      [
        {
          leadership: "Steve Rogers",
          faction: "Avengers",
          games: 4,
          wins: 4,
          losses: 0,
          draws: 0,
        },
      ],
    ],
    [
      "2:2",
      [
        {
          leadership: "Sam Wilson",
          faction: "Avengers",
          games: 4,
          wins: 2,
          losses: 2,
          draws: 0,
        },
      ],
    ],
  ]);
  const profile = core.affiliationProfile(data, indexOf(data), "Avengers", {
    leadershipUsage: usage,
    leadership: "Steve Rogers",
  });
  assert.equal(profile.results, 1);
  assert.equal(profile.players, 1);
  assert.equal(profile.wins, 4);
  assert.equal(profile.topPlayers[0].id, "1");
});

test("top players carry the rosters they used, newest first", () => {
  const data = fixture([
    roster({ eventId: 1, playerId: 1, points: 100, date: "2026-09-01" }),
    roster({ eventId: 2, playerId: 1, points: 100, date: "2026-10-05" }),
  ]);
  const profile = core.affiliationProfile(data, indexOf(data), "Avengers");
  const [top] = profile.topPlayers;
  assert.equal(top.rosters.length, 2);
  assert.deepEqual(
    top.rosters.map((r) => r.date),
    ["2026-10-05", "2026-09-01"],
  );
});

test("the published archive produces a consistent affiliation table", () => {
  const ctx = { window: {} };
  vm.runInNewContext(fs.readFileSync("tournaments/data.js", "utf8"), ctx);
  const data = JSON.parse(JSON.stringify(ctx.window.ROSTER_ATLAS));
  const index = core.createIndex(data);
  const table = core.affiliationTable(data, index, { sort: "points" });
  assert.equal(
    table.length,
    new Set(data.rosters.flatMap((r) => r.affiliations)).size,
  );
  for (const row of table) {
    assert(row.results > 0 && row.rosters >= row.results);
    assert(row.winRate >= 0 && row.winRate <= 100);
    assert.equal(row.games, row.wins + row.losses + row.draws);
    assert(row.playerPercentiles.p95 >= row.playerPercentiles.p50);
  }
  // Every performance is attributed to at least one affiliation row, and the
  // shares cannot be compared to 100 because rosters carry several tags.
  const tagged = core
    .performanceRows(data.rosters)
    .filter((r) => r.affiliations.length).length;
  assert(table.reduce((n, r) => n + r.results, 0) >= tagged);
  assert.equal(
    table.sort((a, b) => b.points - a.points)[0].name,
    table[0].name,
  );
});
