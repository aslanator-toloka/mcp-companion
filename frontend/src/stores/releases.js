import { makeAutoObservable, observableRef } from "mobx";
import {
  affiliationsOf,
  byYear,
  modelTimeline,
  releaseTimeline,
  todayISO,
} from "../releases.js";
export class ReleaseStore {
  /** data/releases.json: every model and box with its release date. */
  data = null;
  error = "";
  affiliation = "";
  query = "";
  view = "boxes";
  constructor() {
    makeAutoObservable(this, { data: observableRef }, { autoBind: true });
  }
  load(data) {
    this.data = data;
  }
  fail(message) {
    this.error = message;
  }
  setField(name, value) {
    this[name] = value;
  }
  reset() {
    this.affiliation = "";
    this.query = "";
  }
  get today() {
    return todayISO();
  }
  get affiliations() {
    return affiliationsOf(this.data);
  }
  get scope() {
    return {
      affiliation: this.affiliation,
      query: this.query,
      today: this.today,
    };
  }
  get timeline() {
    return releaseTimeline(this.data, this.scope);
  }
  get years() {
    return byYear(this.timeline.released);
  }
  get models() {
    return modelTimeline(this.data, this.scope);
  }
  get upcomingModels() {
    return this.models.filter((m) => m.upcoming);
  }
  get counts() {
    const all = this.data?.characters.length || 0;
    return {
      all,
      shown: this.models.length,
      boxes: this.data?.boxes.length || 0,
    };
  }
  applyRoute(params) {
    this.affiliation = params.get("release-affiliation") || "";
    this.query = params.get("release-q") || "";
    this.view = params.get("release-view") === "models" ? "models" : "boxes";
  }
}
