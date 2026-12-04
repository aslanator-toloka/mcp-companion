const { test, expect } = require("@playwright/test"),
  express = require("express"),
  http = require("node:http"),
  path = require("node:path"),
  fs = require("node:fs");
const data = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, "../../data/releases.json"), "utf8"),
);
// Affiliation names come from the catalogue and differ from the tournament
// archive's ("Uncanny X-Men", not "X-Men"), so the test takes one from the data.
const counts = new Map();
for (const character of data.characters)
  for (const name of character.affiliations)
    counts.set(name, (counts.get(name) || 0) + 1);
const [POPULAR] = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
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
const open = async (page, hash = "#screen=releases") => {
  await page.goto(origin + hash);
  await expect(page.locator("#releases-screen")).toBeVisible();
  await expect(page.locator("#rel-count")).not.toBeEmpty();
};

test("the left navigation opens the releases screen", async ({ page }) => {
  await page.goto(origin);
  // The nav button holds its index and label as separate nodes.
  const link = page.locator('nav [data-action="releases"]');
  await expect(link).toBeVisible();
  await link.click();
  await expect(page.locator("#releases-screen")).toBeVisible();
  await expect(page).toHaveURL(/screen=releases/);
  await expect(page.locator("#releases-screen h1")).toHaveText("Релизы");
});

test("upcoming boxes lead, with a countdown and their announced models", async ({
  page,
}) => {
  await open(page);
  const today = new Date().toISOString().slice(0, 10);
  const expected = data.boxes.filter(
    (b) => b.releaseDate && b.releaseDate > today,
  );
  const cards = page.locator("#rel-upcoming .rel-box");
  await expect(cards).toHaveCount(expected.length);
  if (!expected.length) return;
  // Soonest first.
  const soonest = expected.sort((a, b) =>
    a.releaseDate.localeCompare(b.releaseDate),
  )[0];
  await expect(cards.first()).toContainText(soonest.name);
  await expect(cards.first().locator(".rel-countdown")).toContainText("через");
});

test("every released year is listed, newest first", async ({ page }) => {
  await open(page);
  const years = await page
    .locator(".rel-year")
    .evaluateAll((nodes) => nodes.map((n) => n.dataset.year));
  expect(years.length).toBeGreaterThan(1);
  expect(years).toEqual([...years].sort((a, b) => b.localeCompare(a)));
});

test("filtering by affiliation narrows models and drops empty boxes", async ({
  page,
}) => {
  await open(page);
  const before = await page.locator(".rel-box").count();
  await page.locator("#rel-affiliation").selectOption(POPULAR);
  await expect(page.locator("#rel-count")).toContainText("из");
  const after = await page.locator(".rel-box").count();
  expect(after).toBeLessThan(before);
  expect(after).toBeGreaterThan(0);
  // Every box still shown must contain at least one X-Men model.
  const names = await page
    .locator(".rel-box .rel-affiliations")
    .allTextContents();
  expect(names.length).toBeGreaterThan(0);
  for (const text of names) expect(text).toContain(POPULAR);
  await page.locator("#rel-reset").click();
  await expect(page.locator(".rel-box")).toHaveCount(before);
});

test("the filter survives a reload through the address bar", async ({
  page,
}) => {
  await open(page);
  await page.locator("#rel-affiliation").selectOption("Avengers");
  await page.locator("#rel-search").fill("iron");
  await expect(page).toHaveURL(/release-affiliation=Avengers/);
  await page.reload();
  await expect(page.locator("#rel-affiliation")).toHaveValue("Avengers");
  await expect(page.locator("#rel-search")).toHaveValue("iron");
});

test("the model list says when each model came out and in which package", async ({
  page,
}) => {
  await open(page);
  await page.locator("#rel-view").selectOption("models");
  const rows = page.locator("#rel-model-table tbody tr");
  await expect(rows.first()).toBeVisible();
  // Newest first, so an unreleased model leads and is marked.
  const today = new Date().toISOString().slice(0, 10);
  if (data.characters.some((c) => c.releaseDate && c.releaseDate > today)) {
    await expect(rows.first()).toHaveClass(/is-upcoming/);
    await expect(rows.first().locator(".rel-soon")).toBeVisible();
  }
  // The model name is the row header; the cells are affiliations, package, date.
  const cells = await rows.first().locator("td").allTextContents();
  expect(cells).toHaveLength(3);
  expect(cells[1]).not.toBe("");
  expect(cells[2]).toMatch(/\d{4}|—/);
});

test("a search with no matches explains itself instead of showing nothing", async ({
  page,
}) => {
  await open(page);
  await page.locator("#rel-search").fill("zzzznotamodel");
  await expect(page.locator("#rel-no-results")).toBeVisible();
});

test("the screen fits a phone without horizontal scroll", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
});
