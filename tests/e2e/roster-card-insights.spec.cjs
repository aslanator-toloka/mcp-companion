"use strict";
const { test, expect } = require("@playwright/test");
const http = require("node:http"),
  path = require("node:path"),
  express = require("express");
let server, origin;
test.beforeAll(async () => {
  if (process.env.MCP_CARD_TEST_ORIGIN) {
    origin = process.env.MCP_CARD_TEST_ORIGIN;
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
test("character cards open with the character cohort, contextual scores and selectable tactics; crises have the same statistics", async ({
  browser,
}) => {
  const context = await browser.newContext({
      viewport: { width: 820, height: 1180 },
    }),
    page = await context.newPage(),
    errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  try {
    await page.addInitScript(() =>
      localStorage.setItem(
        "mcp-companion-catalog-v1",
        localStorage.getItem("mcp-companion-catalog-v1") ||
          JSON.stringify({
            version: 1,
            owned: ["hulk"],
            groups: [],
            rosters: [
              {
                id: "card-insights-roster",
                name: "Card insights test",
                characters: ["hulk"],
                tactics: [],
                crises: [],
                groups: [],
                affiliation: "Avengers",
              },
            ],
          }),
      ),
    );
    await page.goto(origin);
    await expect(page.locator('nav [data-action="rosters"]')).toBeEnabled();
    await page.locator('nav [data-action="rosters"]').click();
    await page.locator('#rosters-screen [data-rs="edit"]').first().click();
    await page
      .getByRole("button", { name: "Добавить карты Hulk", exact: true })
      .click();
    await expect(page.locator("#roster-picker-character")).toHaveValue("hulk");
    await expect(page.locator("#roster-picker-related")).toBeChecked();
    await expect(page.locator("#roster-picker-stats-character")).toHaveValue(
      "hulk",
    );
    const gamma = page.locator(
      '.picker-result[data-card-slug="gamma-launch-ca10"]',
    );
    await expect(gamma).toBeVisible();
    expect(
      await page.locator('.picker-result[data-card-slug="fall-back"]').count(),
    ).toBe(0);
    await expect(gamma.locator(".picker-card-stats")).toContainText(
      "популярность",
    );
    const allPoints = await gamma.getAttribute("data-points");
    await page
      .locator("#roster-picker-stats-affiliation")
      .selectOption("Avengers");
    await expect(gamma).not.toHaveAttribute("data-points", allPoints);
    await page
      .locator("#roster-picker-stats-character")
      .selectOption("iron-man");
    await expect(page.locator("#roster-picker-stats-character")).toHaveValue(
      "iron-man",
    );
    await page.locator("#roster-picker-stats-character").selectOption("hulk");
    await page.locator("#roster-picker-related").uncheck();
    // Owned tactics show their pocket number from the tactics album.
    await expect(
      page.locator(".picker-result [data-album-number]").first(),
    ).toHaveText(/^№ \d+/);
    if (process.env.PICKER_SHOT)
      await page
        .locator("#roster-picker-dialog")
        .screenshot({ path: process.env.PICKER_SHOT });
    await expect(
      page.locator('.picker-result[data-card-slug="fall-back"]'),
    ).toBeAttached();
    await expect(
      page.locator(
        '.picker-result[data-card-slug="ultimate-sacrifice"] .picker-card-owners',
      ),
    ).toHaveText("Персонаж: Angel");
    await expect(gamma.locator(".picker-card-owners")).toHaveText(
      "Персонаж: Hulk",
    );
    expect(
      await page
        .locator(
          '.picker-result[data-card-slug="fall-back"] .picker-card-owners',
        )
        .count(),
    ).toBe(0);
    await expect(page.locator("#roster-picker-character")).toHaveValue("");
    await page
      .getByRole("combobox", { name: "Персонаж карты", exact: true })
      .selectOption("angel");
    await expect(page.locator("#roster-picker-related")).toBeChecked();
    await expect(
      page.locator('.picker-result[data-card-slug="ultimate-sacrifice"]'),
    ).toBeAttached();
    await expect(gamma).toHaveCount(0);
    await expect(
      page.locator('.picker-result[data-card-slug="fall-back"]'),
    ).toHaveCount(0);
    expect(
      await page
        .locator(".picker-card-owners")
        .evaluateAll((rows) =>
          rows.every((r) => r.textContent.includes("Angel")),
        ),
    ).toBe(true);
    await expect(page.locator("#roster-picker-stats-character")).toHaveValue(
      "hulk",
    );
    await page.locator("#roster-picker-character").selectOption("");
    await expect(gamma).toBeAttached();
    await expect(
      page.locator('.picker-result[data-card-slug="fall-back"]'),
    ).toBeAttached();
    const shares = await page
      .locator(".picker-result[data-popularity]")
      .evaluateAll((rows) => rows.map((r) => Number(r.dataset.popularity)));
    expect(
      shares.every((x, i) => x >= 0 && x <= 100 && (!i || shares[i - 1] >= x)),
    ).toBe(true);
    await page.locator("#roster-picker-sort").selectOption("points");
    const points = await page
      .locator(".picker-result[data-points]")
      .evaluateAll((rows) => rows.map((r) => Number(r.dataset.points)));
    expect(points.every((x, i) => !i || points[i - 1] >= x)).toBe(true);
    await page.locator("#roster-picker-sort").selectOption("average");
    const averages = await page
      .locator(".picker-result .picker-card-stats")
      .evaluateAll((rows) =>
        rows.map((r) =>
          Number(
            r.lastElementChild.textContent
              .replace("ср.", "")
              .replace(/\s/g, "")
              .replace(",", "."),
          ),
        ),
      );
    expect(averages.every((x, i) => !i || averages[i - 1] >= x)).toBe(true);
    await page.locator("#roster-picker-sort").selectOption("popularity");
    await gamma.locator('input[type="checkbox"]').check();
    await expect(gamma.locator("input")).toBeChecked();
    await page.screenshot({
      path: path.resolve(
        __dirname,
        "../../previews/roster-card-popularity-tablet.png",
      ),
      fullPage: false,
    });
    await page.setViewportSize({ width: 390, height: 844 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    const done = page.getByRole("button", { name: "Готово", exact: true });
    await expect(done).toBeVisible();
    await done.click();
    await expect(
      page.getByRole("button", { name: "Добавить карты Hulk", exact: true }),
    ).toBeVisible();
    await page.locator('[data-rs="tab"][data-tab="tactics"]').click();
    await expect(page.locator(".selected-items")).toContainText("Gamma Launch");
    await page.locator('[data-rs="tab"][data-tab="crises"]').click();
    await page.locator('[data-rs="pick"]').first().click();
    await expect(page.locator("#roster-picker-character")).toHaveCount(0);
    await expect(page.locator("#roster-picker-stats-character")).toHaveValue(
      "",
    );
    await expect(page.locator(".picker-card-stats").first()).toBeVisible();
    const challenger = page.getByRole("checkbox", {
      name: "Только Challenger",
      exact: true,
    });
    await expect(challenger).toBeChecked();
    const crisisData = await page.evaluate(
      async () => await (await fetch("data/roster-cards.json")).json(),
    );
    const legalIds = new Set(
      crisisData.crises
        .filter((c) => c.challengerStatus === "legal")
        .map((c) => c.slug),
    );
    const shown = await page
      .locator(".picker-result")
      .evaluateAll((rows) => rows.map((r) => r.dataset.cardSlug));
    expect(shown.length).toBe(24);
    expect(shown.every((id) => legalIds.has(id))).toBe(true);
    const crisisShares = await page
      .locator(".picker-result")
      .evaluateAll((rows) => rows.map((r) => Number(r.dataset.popularity)));
    expect(crisisShares.every((x, i) => !i || crisisShares[i - 1] >= x)).toBe(
      true,
    );
    const outside = page.locator(
      '.picker-result[data-card-slug="cosmic-invasion-black-order-descends-on-earth-ca09"]',
    );
    await expect(outside).toHaveCount(0);
    await challenger.uncheck();
    await expect(outside).toBeAttached();
    await expect(outside).toContainText("Вне Challenger");
    await outside.locator('input[type="checkbox"]').check();
    await challenger.check();
    await expect(outside).toHaveCount(0);
    await page.locator("#roster-picker-available").check();
    await expect(challenger).toBeChecked();
    await expect(page.locator(".picker-result")).toHaveCount(24);
    await page.locator("#roster-picker-type").selectOption("Secure");
    expect(
      await page.locator(".picker-result .card-symbol").allTextContents(),
    ).toEqual(Array(12).fill("S"));
    await page.locator("#roster-picker-type").selectOption("Extraction");
    expect(
      await page.locator(".picker-result .card-symbol").allTextContents(),
    ).toEqual(Array(12).fill("E"));
    await page.locator("#roster-picker-type").selectOption("");
    const alien = page.locator(
      '.picker-result[data-card-slug="alien-ship-crashes-in-downtown-ca09"]',
    );
    const allCrisisPoints = await alien.getAttribute("data-points");
    await page.locator("#roster-picker-sort").selectOption("name");
    await expect(page.locator("#roster-picker-sort")).toHaveValue("name");
    await page
      .locator("#roster-picker-stats-affiliation")
      .selectOption("Web Warriors");
    await page
      .locator("#roster-picker-stats-character")
      .selectOption("ultimate-spider-man");
    await expect(alien).not.toHaveAttribute("data-points", allCrisisPoints);
    await expect(alien.locator(".picker-card-stats")).toContainText(
      "популярность",
    );
    await alien.locator('input[type="checkbox"]').check();
    await page.locator("#roster-picker-sort").selectOption("points");
    const crisisPoints = await page
      .locator(".picker-result")
      .evaluateAll((rows) => rows.map((r) => Number(r.dataset.points)));
    expect(crisisPoints.every((x, i) => !i || crisisPoints[i - 1] >= x)).toBe(
      true,
    );
    await page.locator("#roster-picker-sort").selectOption("average");
    const crisisAverages = await page
      .locator(".picker-result .picker-card-stats")
      .evaluateAll((rows) =>
        rows.map((r) =>
          Number(
            r.lastElementChild.textContent
              .replace("ср.", "")
              .replace(/\s/g, "")
              .replace(",", "."),
          ),
        ),
      );
    expect(
      crisisAverages.every((x, i) => !i || crisisAverages[i - 1] >= x),
    ).toBe(true);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({
      path: path.resolve(
        __dirname,
        "../../previews/roster-card-popularity-phone.png",
      ),
      fullPage: false,
    });
    await done.click();
    await page.locator('[data-rs="save"]').click();
    await page.reload();
    await expect(page.locator('nav [data-action="rosters"]')).toBeEnabled();
    expect(
      await page.evaluate(
        () =>
          JSON.parse(localStorage.getItem("mcp-companion-catalog-v1"))
            .rosters[0].tactics,
      ),
    ).toContain("gamma-launch-ca10");
    const savedCrises = await page.evaluate(
      () =>
        JSON.parse(localStorage.getItem("mcp-companion-catalog-v1")).rosters[0]
          .crises,
    );
    expect(savedCrises).toContain("alien-ship-crashes-in-downtown-ca09");
    expect(savedCrises).toContain(
      "cosmic-invasion-black-order-descends-on-earth-ca09",
    );
    await page.locator('nav [data-action="rosters"]').click();
    await page.locator('#rosters-screen [data-rs="edit"]').first().click();
    await page.locator('[data-rs="tab"][data-tab="crises"]').click();
    await page.locator('[data-rs="pick"]').first().click();
    await expect(challenger).toBeChecked();
    await expect(alien.locator('input[type="checkbox"]')).toBeChecked();
    await expect(outside).toHaveCount(0);
    expect(errors).toEqual([]);
  } finally {
    await context.close();
  }
});
