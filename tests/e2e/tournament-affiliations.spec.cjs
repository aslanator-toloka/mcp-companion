const { test, expect } = require("@playwright/test"),
  express = require("express"),
  http = require("node:http"),
  path = require("node:path"),
  fs = require("node:fs"),
  vm = require("node:vm");
const core = require("../../tournaments/core.js"),
  ctx = { window: {} };
vm.runInNewContext(
  fs.readFileSync(path.resolve(__dirname, "../../tournaments/data.js"), "utf8"),
  ctx,
);
const archive = JSON.parse(JSON.stringify(ctx.window.ROSTER_ATLAS));
let server, origin;
test.beforeAll(async () => {
  if (process.env.MCP_REACT_TEST_ORIGIN) {
    origin = process.env.MCP_REACT_TEST_ORIGIN;
    return;
  }
  const app = express();
  app.use("/mcp-companion", express.static(path.resolve(__dirname, "../..")));
  server = http.createServer(app);
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  origin = `http://127.0.0.1:${server.address().port}/mcp-companion/`;
});
test.afterAll(async () => {
  if (server) {
    server.closeAllConnections();
    await new Promise((r) => server.close(r));
  }
});
const openAffiliations = async (page, hash = "#screen=tournaments") => {
  await page.goto(origin + hash);
  await page.locator("#at-view-affiliations").click();
  await expect(
    page.locator("#at-faction-table tbody tr").first(),
  ).toBeVisible();
};
// Values render in Russian: thin spaces for thousands, a comma decimal
// separator and a trailing percent sign.
const decimal = (text) =>
  Number(text.replace(/[^\d,.-]/g, "").replace(",", "."));

test("the archive opens on characters and the tab switches the workspace", async ({
  page,
}) => {
  await page.goto(origin + "#screen=tournaments");
  await expect(page.locator("#at-view-characters")).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(page.locator(".at-character-panel")).toBeVisible();
  await expect(page.locator("#at-faction-table")).toHaveCount(0);
  await page.locator("#at-view-affiliations").click();
  await expect(page.locator("#at-faction-table")).toBeVisible();
  // The character workspace is replaced, not stacked underneath.
  await expect(page.locator(".at-character-panel")).toHaveCount(0);
  await page.locator("#at-view-characters").click();
  await expect(page.locator(".at-character-panel")).toBeVisible();
});

test("the affiliation tab survives a reload through the address bar", async ({
  page,
}) => {
  await openAffiliations(page);
  await page
    .locator('#at-faction-table [data-faction="Avengers"] button')
    .click();
  await expect(page.locator("#at-faction-title")).toHaveText("Avengers");
  await page.locator("#at-faction-cohort").selectOption("90");
  await expect(page).toHaveURL(/view=affiliations/);
  await page.reload();
  await expect(page.locator("#at-faction-title")).toHaveText("Avengers");
  await expect(page.locator("#at-faction-cohort")).toHaveValue("90");
});

test("every faction is listed and the table agrees with the scoring core", async ({
  page,
}) => {
  await openAffiliations(page);
  const index = core.createIndex(archive);
  const expected = core.affiliationTable(archive, index, { sort: "points" });
  await expect(page.locator("#at-faction-table tbody tr")).toHaveCount(
    expected.length,
  );
  const names = await page
    .locator("#at-faction-table tbody tr th[scope='row'] button")
    .allTextContents();
  expect(names).toEqual(expected.map((row) => row.name));
  const first = expected[0];
  const cells = await page
    .locator("#at-faction-table tbody tr")
    .first()
    .locator("td")
    .allTextContents();
  expect(Number(cells[0])).toBe(first.results);
  expect(decimal(cells[1])).toBeCloseTo(Number(first.winRate.toFixed(1)), 1);
});

test("sorting reorders the factions", async ({ page }) => {
  await openAffiliations(page);
  const byPoints = await page
    .locator("#at-faction-table tbody tr th[scope='row'] button")
    .allTextContents();
  await page.locator("#at-faction-sort").selectOption("name");
  const byName = await page
    .locator("#at-faction-table tbody tr th[scope='row'] button")
    .allTextContents();
  expect(byName).toEqual([...byName].sort((a, b) => a.localeCompare(b)));
  expect(byName).not.toEqual(byPoints);
});

test("a percentile cohort narrows the faction to its strongest players", async ({
  page,
}) => {
  await openAffiliations(page);
  await page
    .locator('#at-faction-table [data-faction="Avengers"] button')
    .click();
  const read = async () => ({
    results: Number(
      await page
        .locator("#at-faction-summary > div")
        .first()
        .locator("dd")
        .textContent(),
    ),
    players: Number(
      await page
        .locator("#at-faction-summary > div")
        .nth(2)
        .locator("dd")
        .textContent(),
    ),
  });
  const all = await read();
  await page.locator("#at-faction-cohort").selectOption("90");
  await expect(page.locator("#at-cohort-note")).toBeVisible();
  const best = await read();
  expect(best.players).toBeLessThan(all.players);
  expect(best.results).toBeLessThan(all.results);
  // The distribution is reported over every player, so it must not move.
  const percentiles = await page
    .locator("#at-faction-percentiles dd")
    .allTextContents();
  await page.locator("#at-faction-cohort").selectOption("");
  await expect(page.locator("#at-cohort-note")).toHaveCount(0);
  expect(
    await page.locator("#at-faction-percentiles dd").allTextContents(),
  ).toEqual(percentiles);
});

test("top players list their rosters with the result of each", async ({
  page,
}) => {
  await openAffiliations(page);
  const players = page.locator("#at-faction-players > li");
  await expect(players).toHaveCount(10);
  const first = players.first();
  await expect(first.locator(".at-faction-rosters")).toBeHidden();
  await first.locator("summary").click();
  const rosters = first.locator(".at-faction-rosters > li");
  await expect(rosters.first()).toBeVisible();
  const roster = rosters.first();
  await expect(
    roster.locator(".at-faction-roster-head strong"),
  ).not.toBeEmpty();
  // Each roster shows its own result, not just the player's total.
  await expect(
    roster.locator(".at-faction-roster-result span").first(),
  ).toHaveText(/\d+\/\d+\/\d+/);
  await expect(roster.locator(".at-faction-roster-characters")).not.toBeEmpty();
});

test("the country filter scopes the affiliation tab", async ({ page }) => {
  await openAffiliations(page);
  const before = await page.locator("#at-faction-table tbody tr").count();
  const results = Number(
    await page
      .locator("#at-faction-summary > div")
      .first()
      .locator("dd")
      .textContent(),
  );
  await page.locator("#at-event-country").selectOption("russia");
  await expect
    .poll(async () =>
      Number(
        await page
          .locator("#at-faction-summary > div")
          .first()
          .locator("dd")
          .textContent(),
      ),
    )
    .toBeLessThan(results);
  expect(
    await page.locator("#at-faction-table tbody tr").count(),
  ).toBeLessThanOrEqual(before);
});

test("the affiliation workspace fits a tablet without horizontal page scroll", async ({
  page,
}) => {
  await page.setViewportSize({ width: 820, height: 1180 });
  await openAffiliations(page);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(820);
  // The faction table may scroll inside its own panel, but must not clip.
  const fits = await page.evaluate(() => {
    const table = document.querySelector("#at-faction-table");
    const box = document.querySelector(".at-faction-scroll");
    return table.scrollWidth <= box.scrollWidth;
  });
  expect(fits).toBe(true);
});

test("leadership is reported as uncollected until the games data ships", async ({
  page,
}) => {
  await openAffiliations(page);
  const missing = page.locator("#at-leadership-missing");
  const table = page.locator("#at-leadership-table");
  // Either state is valid; they must not both render, and the control must
  // only appear when there is data behind it.
  const hasTable = (await table.count()) > 0;
  expect(await missing.count()).toBe(hasTable ? 0 : 1);
  // The leadership filter only exists when there is data behind it.
  await expect(page.locator("#at-faction-leadership")).toHaveCount(
    hasTable ? 1 : 0,
  );
});
