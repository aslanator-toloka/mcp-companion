import React from "react";
import { observer } from "mobx-react-lite";
import { Control, count } from "./common.jsx";
import { releases as r } from "./stores/index.js";

const BOX_TYPES = {
  character_pack: "Набор персонажей",
  affiliation_pack: "Набор аффилиации",
  starter_pack: "Стартовый набор",
  card_pack: "Набор карт",
  character_and_crisis_card_pack: "Персонажи и кризисы",
  terrain_pack: "Набор местности",
  terrain_and_ultimate_encounter: "Местность и столкновение",
  ultimate_encounter: "Ultimate Encounter",
  scenario_pack: "Набор сценариев",
  mcp_alliances: "Alliances",
  rival_panels: "Rival panels",
  other: "Прочее",
};

const longDate = (value) =>
  value
    ? new Date(value + "T12:00:00").toLocaleDateString("ru-RU", {
        day: "2-digit",
        month: "long",
        year: "numeric",
      })
    : "дата не объявлена";

const shortDate = (value) =>
  value
    ? new Date(value + "T12:00:00").toLocaleDateString("ru-RU", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      })
    : "—";

const daysUntil = (value, today) =>
  Math.round(
    (new Date(value + "T12:00:00") - new Date(today + "T12:00:00")) / 86400000,
  );

const Model = React.memo(function Model({ model }) {
  return (
    <li className="rel-model" data-model={model.slug}>
      <span className="rel-model-name">
        <strong>{model.name}</strong>
        {model.alterEgo && model.alterEgo !== model.name ? (
          <small>{model.alterEgo}</small>
        ) : null}
      </span>
      <span className="rel-model-meta">
        {model.threat === null ? null : (
          <span className="rel-threat" title="Угроза">
            {model.threat}
          </span>
        )}
        <span className="rel-affiliations">
          {model.affiliations.length
            ? model.affiliations.join(" · ")
            : "Без аффилиации"}
        </span>
      </span>
    </li>
  );
});

const BoxCard = observer(function BoxCard({ box, upcoming }) {
  return (
    <article
      className={upcoming ? "rel-box is-upcoming" : "rel-box"}
      data-box={box.code}
    >
      <header className="rel-box-head">
        <div>
          <h3>{box.name}</h3>
          <p className="rel-box-meta">
            {[
              box.code,
              BOX_TYPES[box.type] || box.type || "Набор",
              longDate(box.releaseDate),
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
        {upcoming && box.releaseDate ? (
          <span className="rel-countdown">
            {`через ${count(daysUntil(box.releaseDate, r.today), "день", "дня", "дней")}`}
          </span>
        ) : null}
      </header>
      {box.models.length ? (
        <ul className="rel-models">
          {box.models.map((model) => (
            <Model key={model.slug} model={model} />
          ))}
        </ul>
      ) : (
        <p className="rel-empty">
          {box.total
            ? "Модели этого набора не попали в фильтр"
            : "Состав ещё не объявлен"}
        </p>
      )}
      {box.models.length && box.total > box.models.length ? (
        <p className="rel-empty">{`ещё ${box.total - box.models.length} вне фильтра`}</p>
      ) : null}
    </article>
  );
});

const Filters = observer(function Filters() {
  const { shown, all, boxes } = r.counts;
  return (
    <div className="rel-filters">
      <label className="rel-search">
        {"Поиск "}
        <Control
          id="rel-search"
          type="search"
          placeholder="Имя или alter ego…"
          autoComplete="off"
          aria-label="Поиск модели"
          value={r.query}
          onChange={(e) => r.setField("query", e.target.value)}
        />
      </label>
      <label>
        {"Аффилиация "}
        <Control
          as="select"
          id="rel-affiliation"
          aria-label="Фильтр по аффилиации"
          value={r.affiliation}
          onChange={(e) => r.setField("affiliation", e.target.value)}
        >
          <option value="">{`Все аффилиации (${all})`}</option>
          <option value="__none__">{"Без аффилиации"}</option>
          {r.affiliations.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </Control>
      </label>
      <label>
        {"Показать "}
        <Control
          as="select"
          id="rel-view"
          aria-label="Вид списка"
          value={r.view}
          onChange={(e) => r.setField("view", e.target.value)}
        >
          <option value="boxes">{"По наборам"}</option>
          <option value="models">{"Списком моделей"}</option>
        </Control>
      </label>
      <p className="rel-count" id="rel-count" role="status">
        {shown === all
          ? `${count(all, "модель", "модели", "моделей")} в ${count(boxes, "наборе", "наборах", "наборах")}`
          : `${count(shown, "модель", "модели", "моделей")} из ${all}`}
      </p>
      {r.affiliation || r.query ? (
        <button type="button" id="rel-reset" onClick={() => r.reset()}>
          {"Сбросить"}
        </button>
      ) : null}
    </div>
  );
});

const Upcoming = observer(function Upcoming() {
  const { upcoming } = r.timeline;
  if (!upcoming.length) return null;
  return (
    <section className="rel-section" aria-labelledby="rel-upcoming-title">
      <h2 id="rel-upcoming-title">
        {"Скоро "}
        <span id="rel-upcoming-count">{upcoming.length}</span>
      </h2>
      <p className="rel-note">
        {
          "Наборы с объявленной датой выхода. Состав берётся из каталога: пока он не объявлен, набор показан без моделей."
        }
      </p>
      <div className="rel-grid" id="rel-upcoming">
        {upcoming.map((box) => (
          <BoxCard key={box.code} box={box} upcoming />
        ))}
      </div>
    </section>
  );
});

const Released = observer(function Released() {
  const years = r.years;
  if (!years.length)
    return (
      <p className="rel-empty" id="rel-no-results">
        {"Ничего не найдено. Измени фильтр или поиск."}
      </p>
    );
  return (
    <section className="rel-section" aria-labelledby="rel-released-title">
      <h2 id="rel-released-title">{"Вышедшие наборы"}</h2>
      <div id="rel-released">
        {years.map(({ year, boxes, models }) => (
          <section key={year} className="rel-year" data-year={year}>
            <h3>
              {year}
              <small>
                {`${count(boxes.length, "набор", "набора", "наборов")} · ${count(models, "модель", "модели", "моделей")}`}
              </small>
            </h3>
            <div className="rel-grid">
              {boxes.map((box) => (
                <BoxCard key={box.code} box={box} />
              ))}
            </div>
          </section>
        ))}
      </div>
    </section>
  );
});

const ModelList = observer(function ModelList() {
  const models = r.models;
  if (!models.length)
    return (
      <p className="rel-empty" id="rel-no-results">
        {"Ничего не найдено. Измени фильтр или поиск."}
      </p>
    );
  return (
    <section className="rel-section" aria-labelledby="rel-models-title">
      <h2 id="rel-models-title">{"Модели по дате выхода"}</h2>
      <table className="rel-table" id="rel-model-table">
        <thead>
          <tr>
            <th scope="col">{"Модель"}</th>
            <th scope="col">{"Аффилиации"}</th>
            <th scope="col">{"Набор"}</th>
            <th scope="col">{"Дата"}</th>
          </tr>
        </thead>
        <tbody>
          {models.map((model) => (
            <tr
              key={model.slug}
              data-model={model.slug}
              className={model.upcoming ? "is-upcoming" : undefined}
            >
              <th scope="row">
                <strong>{model.name}</strong>
                {model.threat === null ? null : (
                  <span className="rel-threat" title="Угроза">
                    {model.threat}
                  </span>
                )}
              </th>
              <td>{model.affiliations.join(" · ") || "—"}</td>
              <td>
                {model.packages.length
                  ? model.packages
                      .map((p) => `${p.name} (${p.code})`)
                      .join(" · ")
                  : "—"}
              </td>
              <td>
                {shortDate(model.releaseDate)}
                {model.upcoming ? (
                  <span className="rel-soon">{"скоро"}</span>
                ) : null}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
});

export const ReleasesWorkspace = observer(function ReleasesWorkspace() {
  if (r.error)
    return (
      <p className="rel-empty" id="rel-error">
        {`Не удалось загрузить релизы: ${r.error}`}
      </p>
    );
  if (!r.data)
    return (
      <p className="rel-empty" id="rel-loading">
        {"Загружаем релизы…"}
      </p>
    );
  return (
    <div className="rel-workspace">
      <header className="rel-head">
        <p className="at-eyebrow">{"КАТАЛОГ"}</p>
        <h1>{"Релизы"}</h1>
        <p>
          {"Когда вышла каждая модель, в каком наборе и что выходит дальше."}
        </p>
      </header>
      <Filters />
      <Upcoming />
      {r.view === "models" ? <ModelList /> : <Released />}
    </div>
  );
});
