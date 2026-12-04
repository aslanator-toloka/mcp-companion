// Pure release-timeline helpers. The screen only renders what these return, so
// the grouping and the upcoming/released split can be tested without a browser.

/** Today as the catalogue writes dates, in the viewer's own timezone. */
export const todayISO = (now = new Date()) =>
  `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(
    now.getDate(),
  ).padStart(2, "0")}`;

export const affiliationsOf = (data) =>
  [...new Set((data?.characters || []).flatMap((c) => c.affiliations))].sort(
    (a, b) => a.localeCompare(b),
  );

const normalize = (value) =>
  String(value || "")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

const matches = (character, affiliation, query) =>
  (!affiliation ||
    (affiliation === "__none__"
      ? !character.affiliations.length
      : character.affiliations.includes(affiliation))) &&
  (!query ||
    normalize(
      [character.name, character.alterEgo, ...character.affiliations].join(" "),
    ).includes(normalize(query)));

/**
 * Releases grouped by box, newest first, split into what is still to come and
 * what has shipped. A box is kept when any of its models match, and then only
 * those models are listed, so filtering by affiliation never shows a box with
 * nothing in it.
 *
 * A box with no models at all — a card or terrain pack, or one whose contents
 * are not announced yet — is kept only when no filter is applied, since there
 * is nothing in it that could match one.
 */
export function releaseTimeline(
  data,
  { affiliation = "", query = "", today = todayISO() } = {},
) {
  if (!data) return { upcoming: [], released: [], models: 0 };
  const bySlug = new Map(data.characters.map((c) => [c.slug, c]));
  const filtering = Boolean(affiliation || query);
  const groups = [];
  let models = 0;
  for (const box of data.boxes) {
    const kept = box.characters
      .map((slug) => bySlug.get(slug))
      .filter((c) => c && matches(c, affiliation, query))
      .sort(
        (a, b) =>
          (b.threat ?? -1) - (a.threat ?? -1) || a.name.localeCompare(b.name),
      );
    if (filtering && !kept.length) continue;
    models += kept.length;
    groups.push({ ...box, models: kept, total: box.characters.length });
  }
  // Undated boxes cannot be placed on a timeline; they sort to the end.
  const order = (a, b) =>
    String(b.releaseDate || "").localeCompare(String(a.releaseDate || "")) ||
    a.name.localeCompare(b.name);
  return {
    upcoming: groups
      .filter((g) => g.releaseDate && g.releaseDate > today)
      .sort((a, b) => order(b, a)),
    released: groups
      .filter((g) => !g.releaseDate || g.releaseDate <= today)
      .sort(order),
    models,
  };
}

/** Released boxes grouped by year, for the timeline's headings. */
export function byYear(groups) {
  const years = new Map();
  for (const group of groups) {
    const year = group.releaseDate ? group.releaseDate.slice(0, 4) : "—";
    if (!years.has(year)) years.set(year, []);
    years.get(year).push(group);
  }
  return [...years.entries()].map(([year, boxes]) => ({
    year,
    boxes,
    models: boxes.reduce((n, b) => n + b.models.length, 0),
  }));
}

/** Every model that matches, newest first: the answer to "when did X come out". */
export function modelTimeline(
  data,
  { affiliation = "", query = "", today = todayISO() } = {},
) {
  if (!data) return [];
  const boxes = new Map(data.boxes.map((b) => [b.code, b]));
  return data.characters
    .filter((c) => matches(c, affiliation, query))
    .map((c) => ({
      ...c,
      upcoming: Boolean(c.releaseDate && c.releaseDate > today),
      packages: c.boxes.map((code) => boxes.get(code)).filter(Boolean),
    }));
}
