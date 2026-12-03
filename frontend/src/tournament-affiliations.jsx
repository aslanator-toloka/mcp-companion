import React from "react";
import { observer } from "mobx-react-lite";
import { Control, number, count } from "./common.jsx";
import { tournaments as t } from "./stores/index.js";

const mean = (value) =>
  value === null || value === undefined ? "—" : number(value);
const percent = (value) =>
  value === null || value === undefined ? "—" : number(value) + "%";
const date = (value) =>
  new Date(value + "T12:00:00").toLocaleDateString("ru-RU", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
const signed = (value) => (value > 0 ? "+" + number(value) : number(value));
const COHORTS = [
  ["", "Все игроки"],
  ["25", "p25 и выше"],
  ["50", "p50 и выше"],
  ["75", "p75 и выше"],
  ["90", "p90 и выше"],
  ["95", "p95 и выше"],
];
const PERCENTILES = ["p25", "p50", "p75", "p90", "p95"];

export const TournamentViewTabs = observer(function TournamentViewTabs() {
  const tabs = [
    ["characters", "Персонажи", "at-view-characters"],
    ["affiliations", "Аффилиации", "at-view-affiliations"],
  ];
  return (
    <div className="at-view-tabs" role="tablist" aria-label="Разрез архива">
      {tabs.map(([value, label, id]) => (
        <button
          key={value}
          id={id}
          type="button"
          role="tab"
          aria-selected={t.view === value}
          className={t.view === value ? "at-view-tab is-active" : "at-view-tab"}
          onClick={() => t.setField("view", value)}
        >
          {label}
        </button>
      ))}
    </div>
  );
});

const FactionTable = observer(function FactionTable() {
  const rows = t.affiliationTableRows;
  return (
    <aside className="at-faction-panel" aria-label="Выбор аффилиации">
      <div className="at-panel-top">
        <h2>
          {"Аффилиации "}
          <span id="at-faction-total">{rows.length}</span>
        </h2>
        <label>
          {"Сортировка "}
          <Control
            as="select"
            id="at-faction-sort"
            aria-label="Сортировка аффилиаций"
            value={t.affiliationTableSort}
            onChange={(e) => t.setField("affiliationTableSort", e.target.value)}
          >
            <option value="points">По общим баллам</option>
            <option value="average">По среднему</option>
            <option value="p90">По p90 игроков</option>
            <option value="winRate">По доле побед</option>
            <option value="results">По выступлениям</option>
            <option value="name">По названию</option>
          </Control>
        </label>
      </div>
      <div className="at-faction-scroll">
        <table className="at-faction-table" id="at-faction-table">
          <thead>
            <tr>
              <th scope="col">{"Аффилиация"}</th>
              <th scope="col">{"Выступ."}</th>
              <th scope="col">{"Побед"}</th>
              <th scope="col">{"Среднее"}</th>
              <th scope="col" title="90-й процентиль силы игроков">
                {"p90"}
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr
                key={row.name}
                data-faction={row.name}
                className={
                  row.name === t.activeAffiliation ? "is-selected" : undefined
                }
              >
                <th scope="row">
                  <button
                    type="button"
                    aria-pressed={row.name === t.activeAffiliation}
                    onClick={() => t.setField("affiliation", row.name)}
                  >
                    {row.name}
                  </button>
                </th>
                <td>{row.results}</td>
                <td>{percent(row.winRate)}</td>
                <td className={row.average < 0 ? "at-negative" : undefined}>
                  {mean(row.average)}
                </td>
                <td>{mean(row.playerPercentiles.p90)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </aside>
  );
});

const Percentiles = observer(function Percentiles({ profile }) {
  return (
    <section className="at-faction-block" aria-labelledby="at-percentile-title">
      <h3 id="at-percentile-title">{"Сила игроков аффилиации"}</h3>
      <p className="at-faction-note">
        {`Распределение сглаженной силы игроков этой аффилиации. Сила игрока — его баллы, поделённые на число выступлений плюс ${t.core.ratingPrior} условных: одно удачное выступление не поднимает игрока наверх, а у игрока с десятью и более выступлениями множитель почти не меняется. Процентили считаются по всем игрокам аффилиации, а не по выбранной группе.`}
      </p>
      <dl className="at-percentile-grid" id="at-faction-percentiles">
        {PERCENTILES.map((key) => (
          <div key={key} data-percentile={key}>
            <dt>{key}</dt>
            <dd
              className={
                profile.playerPercentiles[key] < 0 ? "at-negative" : undefined
              }
            >
              {mean(profile.playerPercentiles[key])}
            </dd>
          </div>
        ))}
      </dl>
      {t.affiliationPercentile ? (
        <p className="at-faction-note" id="at-cohort-note">
          {`Показаны ${count(profile.cohortPlayers, "игрок", "игрока", "игроков")} с силой не ниже ${mean(profile.cohortThreshold)}.`}
        </p>
      ) : null}
    </section>
  );
});

const Leaderships = observer(function Leaderships({ profile }) {
  if (t.leadershipStatus !== "ready")
    return (
      <section
        className="at-faction-block"
        aria-labelledby="at-leadership-title"
      >
        <h3 id="at-leadership-title">{"Лидерства"}</h3>
        <p className="at-faction-note" id="at-leadership-missing">
          {
            "Лидерство выбирается на каждую игру и публикуется только в партиях события, которые ещё не собраны. Пока доступны аффилиации ростера, но не выбранное лидерство."
          }
        </p>
      </section>
    );
  const rows = profile.leaderships;
  return (
    <section className="at-faction-block" aria-labelledby="at-leadership-title">
      <h3 id="at-leadership-title">{"Лидерства"}</h3>
      <p className="at-faction-note">
        {
          "Лидерство выбирается на каждую игру, поэтому счёт ведётся по партиям, а не по выступлениям. Игры без объявленного лидерства собраны отдельной строкой."
        }
      </p>
      <table className="at-leadership-table" id="at-leadership-table">
        <thead>
          <tr>
            <th scope="col">{"Лидерство"}</th>
            <th scope="col">{"Игр"}</th>
            <th scope="col">{"W/L/D"}</th>
            <th scope="col">{"Побед"}</th>
            <th scope="col" title="Средняя разница победных очков за игру">
              {"VP"}
            </th>
            <th scope="col">{"Игроков"}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={(row.leadership || "") + row.faction}
              data-leadership={row.leadership || ""}
            >
              <th scope="row">{row.leadership || "Без лидерства"}</th>
              <td>{row.games}</td>
              <td>{`${row.wins}/${row.losses}/${row.draws}`}</td>
              <td>{percent(row.winRate)}</td>
              <td className={row.vpMargin < 0 ? "at-negative" : undefined}>
                {signed(row.vpMargin)}
              </td>
              <td>{row.players}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
});

const TopPlayers = observer(function TopPlayers({ profile }) {
  return (
    <section
      className="at-faction-block"
      aria-labelledby="at-faction-players-title"
    >
      <h3 id="at-faction-players-title">{"Сильнейшие игроки"}</h3>
      <ol className="at-faction-players" id="at-faction-players">
        {profile.topPlayers.map((player, position) => (
          <li key={player.id} data-player={player.id}>
            <details>
              <summary>
                <span className="at-row-index" aria-hidden="true">
                  {position + 1}
                </span>
                <span className="at-faction-player-name">
                  <strong>{player.name}</strong>
                  <small>
                    {[
                      player.country,
                      count(
                        player.results,
                        "выступление",
                        "выступления",
                        "выступлений",
                      ),
                      `${player.wins}/${player.losses}/${player.draws}`,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </small>
                </span>
                <span
                  className={
                    "at-faction-player-score" +
                    (player.rating < 0 ? " at-negative" : "")
                  }
                  aria-label={`Сглаженная сила ${mean(player.rating)}`}
                >
                  {mean(player.rating)}
                </span>
              </summary>
              <ul className="at-faction-rosters">
                {player.rosters.map((roster) => (
                  <li key={roster.id} data-roster={roster.id}>
                    <div className="at-faction-roster-head">
                      <strong>{roster.event}</strong>
                      <span>{date(roster.date)}</span>
                    </div>
                    <div className="at-faction-roster-result">
                      <span>{`${roster.wins}/${roster.losses}/${roster.draws}`}</span>
                      <span>
                        {roster.place === null
                          ? "место не опубликовано"
                          : `место ${roster.place} из ${roster.fieldSize}`}
                      </span>
                      <span
                        className={
                          roster.performancePoints < 0
                            ? "at-negative"
                            : undefined
                        }
                      >
                        {roster.performancePoints === null
                          ? "без баллов"
                          : `${number(roster.performancePoints)} баллов`}
                      </span>
                      {roster.variantCount > 1 ? (
                        <span>{`вариант ${roster.variant} из ${roster.variantCount}`}</span>
                      ) : null}
                    </div>
                    {roster.characters.length ? (
                      <p className="at-faction-roster-characters">
                        {roster.characters.map((c) => c.name).join(" · ")}
                      </p>
                    ) : (
                      <p className="at-faction-roster-characters">
                        {"Состав не распознан"}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            </details>
          </li>
        ))}
      </ol>
    </section>
  );
});

const FactionDetail = observer(function FactionDetail() {
  const profile = t.affiliationProfile;
  if (!profile)
    return (
      <section className="at-faction-detail" aria-live="polite">
        <p id="at-faction-empty">
          {"Нет выступлений с выбранными странами и фильтрами."}
        </p>
      </section>
    );
  const stats = [
    ["Выступлений", profile.results],
    ["Ростеров", profile.rosters],
    ["Игроков", profile.players],
    ["Событий", profile.events],
    ["W/L/D", `${profile.wins}/${profile.losses}/${profile.draws}`],
    ["Доля побед", percent(profile.winRate)],
    ["Баллы", mean(profile.points)],
    ["Среднее", mean(profile.average)],
  ];
  return (
    <section className="at-faction-detail" aria-labelledby="at-faction-title">
      <div className="at-faction-head">
        <h2 id="at-faction-title">{profile.name}</h2>
        <div className="at-faction-controls">
          <label>
            {"Группа игроков "}
            <Control
              as="select"
              id="at-faction-cohort"
              aria-label="Группа игроков по силе"
              value={t.affiliationPercentile}
              onChange={(e) =>
                t.setField("affiliationPercentile", e.target.value)
              }
            >
              {COHORTS.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Control>
          </label>
          {t.leadershipStatus === "ready" ? (
            <label>
              {"Лидерство "}
              <Control
                as="select"
                id="at-faction-leadership"
                aria-label="Лидерство"
                value={t.affiliationLeadership}
                onChange={(e) =>
                  t.setField("affiliationLeadership", e.target.value)
                }
              >
                <option value="">{"Любое лидерство"}</option>
                {t.leadershipOptions.map((row) => (
                  <option key={row.leadership} value={row.leadership}>
                    {`${row.leadership} (${row.games})`}
                  </option>
                ))}
              </Control>
            </label>
          ) : null}
        </div>
      </div>
      <dl className="at-faction-summary" id="at-faction-summary">
        {stats.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <Percentiles profile={profile} />
      <Leaderships profile={profile} />
      <TopPlayers profile={profile} />
    </section>
  );
});

export const AffiliationWorkspace = observer(function AffiliationWorkspace() {
  return (
    <div className="at-archive-layout at-faction-layout">
      <FactionTable />
      <FactionDetail />
    </div>
  );
});
