import { initialState, state as combatState } from "../combat/profile.js";
import { runInAction } from "mobx";
import { encodeFilters, decodeFilters } from "../catalog-filters.js";
const bool = (v) => v === "1",
  one = (v, values, fallback) => (values.includes(v) ? v : fallback);
const positive = (v, fallback, max = 10000) =>
  Number.isInteger(Number(v)) && Number(v) > 0 && Number(v) <= max
    ? Number(v)
    : fallback;
const pickerFields = {
  query: "query",
  affiliation: "affiliation",
  owned: "owned",
  type: "type",
  available: "available",
  challenger: "challenger",
  sort: "sort",
  statsAffiliation: "stats-affiliation",
  statsCharacter: "stats-character",
  relatedTo: "character",
  relatedOnly: "related",
};
const overlayKeys = [
  "preview",
  "remove-side",
  "mission",
  "card",
  "form",
  "face",
  "box",
  "game",
  "game-side",
  "condition",
  "reference",
  "data",
  "membership",
  "dialog",
  "panel",
  "fighter",
  "preview-form",
  "preview-face",
  "pick",
  "connect",
  "roster-dialog",
  "group-edit",
  "code-roster",
  "code-format",
  "map-dialog",
];
const rosterDialog = (rosters) =>
  rosters.dialog?.type === "leave" && rosters.dialog.codeImport
    ? rosters.dialog.codeImport
    : rosters.dialog;
export function closingOverlay(from, to) {
  const a = new URLSearchParams(from.slice(1)),
    b = new URLSearchParams(to.slice(1));
  if (
    a.get("screen") !== b.get("screen") ||
    a.get("roster") !== b.get("roster") ||
    a.get("match") !== b.get("match")
  )
    return false;
  let removed = false;
  for (const key of new Set([...a.keys(), ...b.keys()])) {
    if (JSON.stringify(a.getAll(key)) === JSON.stringify(b.getAll(key)))
      continue;
    if ((overlayKeys.includes(key) || key.startsWith("pick-")) && !b.has(key)) {
      removed = true;
      continue;
    }
    return false;
  }
  return removed;
}
export function createRoutes(s) {
  const {
    ui,
    catalog,
    purchases,
    rosters,
    tournaments: t,
    cardViews: cards,
    battle: b,
    peer,
    map,
  } = s;
  function read() {
    const p = new URLSearchParams(),
      put = (key, value, fallback = "") => {
        if (
          value !== fallback &&
          value !== null &&
          value !== undefined &&
          value !== false
        )
          p.set(key, value === true ? "1" : String(value));
      };
    const screen =
      ui.screen === "catalog" && catalog.onlyOwned ? "mine" : ui.screen;
    put("screen", screen);
    if (ui.screen === "catalog") {
      put("q", catalog.query);
      put("affiliation", catalog.affiliation);
      put("threat", catalog.threat);
      put("filters", encodeFilters(catalog.filters));
    }
    if (ui.screen === "purchases") {
      put("tab", purchases.tab, "wishlist");
      put("q", purchases.query);
    }
    if (ui.screen === "releases") {
      put("release-affiliation", s.releases.affiliation);
      put("release-q", s.releases.query);
      put("release-view", s.releases.view, "boxes");
    }
    if (ui.screen === "album") {
      put("page", s.album.page, 1);
      put("q", s.album.query);
    }
    if (ui.screen === "rosters") {
      put("q", rosters.filters.query);
      put("affiliation", rosters.filters.affiliation);
      put("group", rosters.filters.group);
      put("owned", rosters.filters.owned);
      if (rosters.draft) {
        put(
          "roster",
          (rosters.records.some((r) => r.id === rosters.draft.id)
            ? ""
            : "new:") + rosters.draft.id,
        );
        put("tab", rosters.tab, "characters");
        if (rosters.squads.open) {
          const options = rosters.squadOptions;
          put("squads", true);
          put("squad-min", options.min, 5);
          put("squad-from", options.from, 15);
          put("squad-to", options.to, 20);
          put("squad-threat", options.threat, 17);
          put("squad-limit", options.limit, 30);
          for (const slug of options.required) p.append("squad-required", slug);
          for (const slug of options.excluded) p.append("squad-excluded", slug);
        }
        if (rosters.picker) {
          put("pick", rosters.picker.kind);
          for (const [field, key] of Object.entries(pickerFields))
            put(
              "pick-" + key,
              rosters.picker[field],
              field === "sort"
                ? rosters.picker.kind === "characters"
                  ? "name"
                  : "popularity"
                : field === "challenger"
                  ? rosters.picker.kind === "crises"
                  : "",
            );
          if (rosters.picker.kind === "crises" && !rosters.picker.challenger)
            p.set("pick-challenger", "0");
        }
      }
      const dialog = rosterDialog(rosters);
      if (
        dialog &&
        [
          "groups",
          "group",
          "delete",
          "delete-group",
          "code-import",
          "code-export",
        ].includes(dialog.type)
      ) {
        put("roster-dialog", dialog.type);
        if (dialog.type === "code-export") {
          put("code-roster", dialog.id);
          put("code-format", dialog.format, "mct");
        } else if (dialog.type !== "code-import") put("group-edit", dialog.id);
      }
    }
    if (ui.screen === "tournaments") {
      if (t.purchaseBox) {
        put("purchase-box", t.purchaseBox);
        put("purchase-view", t.purchaseMode, "unlocked");
        put("purchase-extra", t.purchaseExtra);
      }
      if (t.collectionMode) put("collection", "ready");
      else if (!t.playerMode) put("character", t.selected);
      put("player", t.selectedPlayer);
      for (const aff of t.selectedAffiliations) p.append("affiliation", aff);
      put("q", t.characterQuery);
      put("sort", t.characterSort, "points");
      put("only-used", t.onlyUsed);
      put("result-query", t.resultQuery);
      put("result-sort", t.resultSort, "recent");
      put("limit", t.limit, 20);
      put("player-query", t.playerQuery);
      put("player-sort", t.playerSort, "points");
      put("player-affiliation", t.playerAffiliation);
      put("country", t.playerCountry);
      put("event-country", t.eventCountry);
      put("roster-country", t.rosterCountry);
      put("player-limit", t.playerLimit, 60);
      put("affiliation-sort", t.affiliationSort, "points");
      put("view", t.view, "characters");
      if (t.view === "affiliations") {
        put("faction", t.affiliation);
        put("faction-cohort", t.affiliationPercentile);
        put("faction-leadership", t.affiliationLeadership);
        put("faction-sort", t.affiliationTableSort, "points");
      }
      put("dialog", t.dialog);
    }
    if (ui.screen === "battle" && b.current && b.view !== "home") {
      put("match", b.matchId);
      put("side", b.team, "mine");
      if (b.view === "map") {
        put("view", "map");
        put("point", map.selected);
        put("measure", map.distanceMode, "objects");
        put("unit", map.unit, "in");
        put("method", map.mode, "bases");
        put("zoom", map.zoom, 1);
        if (!map.lines) p.set("lines", "0");
        if (map.renaming) put("map-dialog", "rename");
      }
      if (b.dialog) {
        put("panel", b.dialog.type);
        put("fighter", b.dialog.id);
        if (b.dialog.type === "fighter" && !b.dialog.followActual) {
          put("preview-form", b.dialog.form, 0);
          put("preview-face", b.dialog.side, "front");
          p.set("preview", "1");
        }
        if (b.dialog.type === "remove") put("remove-side", b.dialog.side);
      }
      if (b.picker) {
        put("pick", b.picker.kind);
        put("pick-side", b.picker.side);
        put("mission", b.picker.mission);
        put("pick-query", b.picker.query);
        put("pick-affiliation", b.picker.affiliation);
        put("pick-owned", b.picker.owned);
        put("pick-available", b.picker.available);
      }
    } else if (ui.screen === "battle" && b.dialog?.type === "choose-roster")
      put("panel", "choose-roster");
    if (catalog.selected) {
      put("card", catalog.selected);
      put("form", catalog.selectedForm, 0);
      put("face", catalog.selectedSide, "front");
      if (ui.membership) put("membership", true);
    }
    put("box", purchases.selected);
    if (cards.game) {
      put("game", cards.game.kind + ":" + cards.game.card.slug);
      put("game-side", cards.game.side, "front");
    }
    if (ui.screen === "calculator" && cards.calculator) {
      const c = cards.calculator;
      put("calculator", c.source);
      put("opponent", c.opponent);
      put("combat-range", c.distance, 2);
      if (
        JSON.stringify(c.first) !==
        JSON.stringify(combatState(initialState(c.source)))
      )
        put("combat-a", JSON.stringify(c.first));
      if (
        JSON.stringify(c.second) !==
        JSON.stringify(combatState(initialState(c.opponent)))
      )
        put("combat-b", JSON.stringify(c.second));
    }
    put("condition", cards.condition);
    put("reference", cards.reference);
    if (ui.dataDialog) put("data", true);
    if (peer.dialog && peer.dialog !== "loading")
      put("connect", peer.dialog === "choose" ? peer.form.mode : peer.dialog);
    return "#" + p.toString();
  }
  function context() {
    return {
      draft:
        ui.screen === "rosters" && rosters.draft
          ? JSON.parse(
              JSON.stringify({
                value: rosters.draft,
                base: rosters.base,
                wasSaved: rosters.wasSaved,
              }),
            )
          : null,
      groupName: rosters.dialog?.type === "group" ? rosters.dialog.name : null,
      rosterCodeInput:
        rosterDialog(rosters)?.type === "code-import"
          ? rosterDialog(rosters).text
          : null,
    };
  }
  function editorId(hash) {
    const p = new URLSearchParams(hash.slice(1));
    // A valid legacy calculator link navigates away even if its old screen says rosters.
    if (catalog.byId.has(p.get("calculator"))) return null;
    return p.get("screen") === "rosters"
      ? p.get("roster")?.replace(/^new:/, "")
      : null;
  }
  function needsGuard(hash) {
    return rosters.dirty && editorId(hash) !== rosters.draft?.id;
  }
  function apply(hash, entry) {
    const p = new URLSearchParams(hash.slice(1));
    let loaded;
    runInAction(() => {
      const requested = p.get("screen"),
        legacyCalculator =
          requested !== "calculator" && catalog.byId.has(p.get("calculator")),
        screen = legacyCalculator
          ? "calculator"
          : one(
              requested,
              [
                "catalog",
                "mine",
                "rosters",
                "tournaments",
                "battle",
                "game",
                "purchases",
                "album",
                "releases",
                "calculator",
              ],
              "tournaments",
            ),
        oldDraft = rosters.draft;
      ui.activate(screen === "mine" ? "catalog" : screen, screen === "mine");
      const preserve = screen === "rosters" && oldDraft?.id === editorId(hash);
      if (!preserve) rosters.reset();
      t.closeDialog();
      rosters.closePicker();
      rosters.closeDialog();
      b.closePicker();
      b.closeDialog();
      map.setField("renaming", false);
      cards.closeGame();
      cards.closeCondition();
      cards.closeReference();
      purchases.select(null);
      peer.close();
      ui.setMembership(false);
      ui.closeData();
      if (screen === "catalog" || screen === "mine") {
        catalog.reset(screen === "mine");
        catalog.setFilter("query", p.get("q") || "");
        catalog.setFilter("affiliation", p.get("affiliation") || "");
        catalog.setFilter("threat", p.get("threat") || "");
        catalog.replaceFilters(decodeFilters(p.get("filters")));
      }
      if (screen === "purchases") {
        purchases.setTab(
          one(p.get("tab"), ["all", "purchased", "wishlist"], "wishlist"),
        );
        purchases.setQuery(p.get("q") || "");
      }
      if (screen === "releases") s.releases.applyRoute(p);
      if (screen === "album") {
        s.album.setPage(p.get("page"));
        s.album.setQuery(p.get("q") || "");
      }
      if (screen === "rosters") {
        for (const [field, key] of Object.entries({
          query: "q",
          affiliation: "affiliation",
          group: "group",
          owned: "owned",
        }))
          rosters.setFilter(
            field,
            field === "owned" ? bool(p.get(key)) : p.get(key) || "",
          );
        if (p.has("roster")) {
          const id = p.get("roster").replace(/^new:/, ""),
            saved = rosters.records.find((r) => r.id === id),
            snapshot = entry?.context?.draft;
          if (!preserve) {
            if (snapshot?.value.id === id) {
              rosters.setDraft(
                snapshot.value,
                snapshot.wasSaved,
                snapshot.base,
              );
              rosters.externalChanged();
            } else if (saved) rosters.setDraft(saved, true);
            else if (p.get("roster").startsWith("new:"))
              rosters.setDraft({ id, name: "", characters: [] });
            else ui.notify("Ростер больше не существует.");
          }
          if (rosters.draft) {
            const excluded = [...new Set(p.getAll("squad-excluded"))].filter(
              (slug) => rosters.draft.characters.includes(slug),
            );
            rosters.squads = {
              open: bool(p.get("squads")),
              min: positive(p.get("squad-min"), 5, 10),
              from: positive(p.get("squad-from"), 15, 99),
              to: positive(p.get("squad-to"), 20, 99),
              threat: positive(p.get("squad-threat"), 17, 99),
              limit: positive(p.get("squad-limit"), 30, 1024),
              required: [...new Set(p.getAll("squad-required"))].filter(
                (slug) =>
                  rosters.draft.characters.includes(slug) &&
                  !excluded.includes(slug),
              ),
              excluded,
            };
            rosters.setTab(
              one(
                p.get("tab"),
                ["characters", "tactics", "crises"],
                "characters",
              ),
            );
            if (["characters", "tactics", "crises"].includes(p.get("pick"))) {
              rosters.openPicker(p.get("pick"));
              for (const [field, key] of Object.entries(pickerFields)) {
                const value = p.get("pick-" + key);
                if (value !== null)
                  rosters.setPicker(
                    field,
                    [
                      "owned",
                      "available",
                      "challenger",
                      "relatedOnly",
                    ].includes(field)
                      ? bool(value)
                      : value,
                  );
              }
            }
          }
        }
        const dialog = p.get("roster-dialog"),
          id = p.get("group-edit");
        if (dialog === "code-import") {
          rosters.showCodeImport();
          if (entry?.context?.rosterCodeInput)
            rosters.setCodeInput(entry.context.rosterCodeInput);
        } else if (dialog === "code-export")
          rosters.showCode(
            p.get("code-roster") || undefined,
            one(p.get("code-format"), ["mct", "companion"], "mct"),
          );
        else if (dialog === "groups") rosters.showGroups();
        else if (dialog === "group") {
          rosters.groupForm(id || undefined);
          if (entry?.context?.groupName)
            rosters.editGroupName(entry.context.groupName);
        } else if (dialog === "delete") rosters.remove(id);
        else if (dialog === "delete-group") rosters.removeGroup(id);
      }
      if (screen === "tournaments") {
        t.applyRoute(p);
        t.clearAffiliations();
        for (const a of p.getAll("affiliation"))
          if (t.affiliationNames.includes(a)) t.toggleAffiliation(a, true);
        for (const [field, key, fallback] of [
          ["characterQuery", "q", ""],
          ["characterSort", "sort", "points"],
          ["resultQuery", "result-query", ""],
          ["resultSort", "result-sort", "recent"],
          ["playerQuery", "player-query", ""],
          ["playerSort", "player-sort", "points"],
          ["playerAffiliation", "player-affiliation", ""],
          ["playerCountry", "country", ""],
          ["eventCountry", "event-country", ""],
          ["rosterCountry", "roster-country", ""],
          ["affiliationSort", "affiliation-sort", "points"],
        ])
          t.setField(field, p.get(key) || fallback);
        t.setField("onlyUsed", bool(p.get("only-used")));
        t.setField("limit", positive(p.get("limit"), 20));
        t.setField("playerLimit", positive(p.get("player-limit"), 60));
        t.openDialog(one(p.get("dialog"), ["player", "affiliation"], null));
      }
      if (screen === "battle") {
        const id = p.get("match");
        if (id) {
          if (b.network?.isPeer?.(id) && peer.room?.id !== id) {
            try {
              b.network.openSaved(id);
            } catch (e) {
              ui.notify(e.message);
            }
          }
          if (b.matches.has(id) || peer.room?.id === id) {
            b.setLocation("matchId", id);
            b.setLocation(
              "team",
              one(p.get("side"), ["mine", "opponent"], "mine"),
            );
            b.setLocation(
              "view",
              p.get("view") === "map"
                ? "map"
                : b.current?.status === "preparing"
                  ? "setup"
                  : "play",
            );
            if (b.view === "map") {
              map.setField("matchId", id);
              map.setField("selected", p.get("point") || "");
              map.setField(
                "distanceMode",
                one(p.get("measure"), ["objects", "boundaries"], "objects"),
              );
              map.setField("unit", one(p.get("unit"), ["in", "cm"], "in"));
              map.setField(
                "mode",
                one(p.get("method"), ["bases", "centers"], "bases"),
              );
              map.setField(
                "zoom",
                [1, 1.5, 2, 2.5, 3].includes(Number(p.get("zoom")))
                  ? Number(p.get("zoom"))
                  : 1,
              );
              map.setField("lines", p.get("lines") !== "0");
              if (p.get("map-dialog") === "rename") map.rename();
              map.updateCoordinates();
            }
            const panel = p.get("panel"),
              fighter = p.get("fighter");
            if (panel === "fighter" && b.fighter(fighter)) {
              b.fighterCard(fighter);
              if (p.get("preview") === "1")
                b.preview(
                  p.get("preview-form") === "1" ? 1 : 0,
                  one(p.get("preview-face"), ["front", "back"], "front"),
                );
            } else if (
              ["conditions", "objectives", "remove"].includes(panel) &&
              b.fighter(fighter)
            ) {
              b.openDialog(panel, fighter);
              if (panel === "remove")
                b.dialog.side = one(
                  p.get("remove-side"),
                  ["mine", "opponent"],
                  "mine",
                );
            } else if (
              ["missions", "log", "power", "round", "finish"].includes(panel)
            )
              b.openDialog(panel);
            if (["characters", "tactics", "crises"].includes(p.get("pick"))) {
              b.openPicker(
                one(p.get("pick-side"), ["mine", "opponent"], b.ownSide),
                p.get("pick"),
                one(p.get("mission"), ["secure", "extract"], null),
              );
              for (const [field, key] of Object.entries({
                query: "pick-query",
                affiliation: "pick-affiliation",
                owned: "pick-owned",
                available: "pick-available",
              }))
                b.setPicker(
                  field,
                  ["owned", "available"].includes(field)
                    ? bool(p.get(key))
                    : p.get(key) || "",
                );
            }
          } else {
            b.setLocation("matchId", null);
            b.setLocation("view", "home");
            ui.notify("Партия больше не существует.");
          }
        } else {
          b.setLocation("matchId", null);
          b.setLocation("view", "home");
          if (p.get("panel") === "choose-roster") b.openDialog("choose-roster");
        }
      }
      const slug = screen === "calculator" ? null : p.get("card");
      if (slug && catalog.byId.has(slug)) {
        loaded = catalog.open(slug, false);
        catalog.selectFace("form", p.get("form") === "1" ? 1 : 0);
        catalog.selectFace(
          "side",
          one(p.get("face"), ["front", "back"], "front"),
        );
        ui.setMembership(bool(p.get("membership")));
      } else catalog.close();
      const box = p.get("box");
      if (
        screen !== "calculator" &&
        box &&
        (purchases.byCode.has(box) ||
          s.library.wishlist.has(box) ||
          s.library.bought.has(box))
      )
        purchases.select(box);
      const game = p.get("game");
      if (game && screen !== "calculator") {
        const split = game.indexOf(":"),
          kind = game.slice(0, split),
          id = game.slice(split + 1);
        if (["tactics", "crises"].includes(kind)) {
          const match = b.current,
            card =
              kind === "tactics"
                ? [
                    ...(match?.mine.tactics || []),
                    ...(match?.opponent.tactics || []),
                  ].find((t) => t.slug === id)?.card
                : [match?.secure, match?.extract].find((c) => c?.slug === id);
          const found = card || rosters.card(kind, id);
          if (found) {
            cards.showGame(found, kind);
            cards.gameSide(one(p.get("game-side"), ["front", "back"], "front"));
          }
        }
      }
      const calculatorSource = p.get("calculator");
      if (screen === "calculator") {
        cards.showCalculator(
          catalog.byId.has(calculatorSource) ? calculatorSource : "",
        );
        const opponent = p.get("opponent");
        if (catalog.byId.has(opponent))
          cards.setCalculator("opponent", opponent);
        cards.setCalculator("distance", p.get("combat-range") || 2);
        for (const [key, field] of [
          ["combat-a", "first"],
          ["combat-b", "second"],
        ]) {
          try {
            if (p.has(key)) cards.setCalculator(field, JSON.parse(p.get(key)));
          } catch {}
        }
      }
      if (p.has("condition")) cards.showCondition(p.get("condition"));
      if (p.has("reference")) cards.showReference(p.get("reference"));
      if (bool(p.get("data"))) ui.setDataDialog("main");
      const connect = p.get("connect");
      if (["create", "join"].includes(connect))
        peer.protocol?.showChoose(connect);
      else if (connect === "offer" && peer.offerText) peer.show("offer");
      else if (connect === "answer" && peer.answerText) peer.show("answer");
    });
    return loaded;
  }
  return {
    read,
    apply,
    context,
    needsGuard,
    guard: (next) => rosters.requestLeave(next),
    prompt: () => !!rosters.dialog,
    closing: closingOverlay,
  };
}
