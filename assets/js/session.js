import { computeRecap, detectWindow } from "./parse.js";
import { createRecapSample } from "./sample.js";

export function peakIndex(recap, metric) {
  const series = recap.windowDays > 31 ? recap.monthly : recap.daily;
  return series.reduce(
    (best, point, index) => (point[metric] > series[best][metric] ? index : best),
    0,
  );
}

function calculate(state, options, online) {
  const recap = computeRecap(state.raw, options);
  const metric = recap.minutesWatched ? "minutes" : "chats";
  if (!state.images || !online) {
    state.images = { channels: Object.create(null), games: Object.create(null) };
    state.bitmaps = new Map();
  }
  if (!recap.broadcaster) state.tab = "viewer";
  else if (!recap.available.viewer || !recap.daysVisited) state.tab = "streamer";

  Object.assign(state, {
    options,
    recap,
    online,
    metric,
    index: peakIndex(recap, metric),
    slot: recap.chatActivity?.peak,
  });
}

function initialize(state, raw) {
  const info = detectWindow(raw);
  if (!info.dataStart || !info.official) throw new Error("Empty export");
  Object.assign(state, { raw, info, tab: "viewer" });
  const { start, end, mode } = info;
  calculate(state, { start, end, mode, includeVods: true }, state.importArt);
}

// Only the most recent archive and the demo can be restored via Back.
export function createSession({ web, theme, importArt }) {
  let state = { web, theme, importArt };
  let archive;
  let archiveId = Date.now();
  let demo;

  function visit(page, lang) {
    const resumeArchive = archive && page === archive.page;
    if (!resumeArchive && page.startsWith("archive-")) page = "home";
    const saved = resumeArchive ? archive : page === "demo" ? demo : null;
    // Going back must never opt a private archive into external image requests.
    const online = state.importArt && (!resumeArchive || archive.online);
    state = Object.assign(saved ?? {}, {
      page,
      web,
      lang,
      theme: state.theme,
      importArt: online,
      guide: page === "guide",
    });
    if (page === "demo" && !saved) {
      state.demo = true;
      initialize(state, createRecapSample());
      demo = state;
      return true;
    }
    if (saved && state.online !== online) {
      calculate(state, state.options, online);
      return true;
    }
    return false;
  }

  function openArchive(raw, online) {
    const next = {
      web,
      page: "archive-" + ++archiveId,
      lang: state.lang,
      theme: state.theme,
      importArt: online,
    };
    // Finish parsing before replacing the current screen or its history entry.
    initialize(next, raw);
    archive = next;
    state = next;
  }

  function applySettings(options, online) {
    calculate(state, options, online);
    state.importArt = online;
  }

  return {
    get state() {
      return state;
    },
    visit,
    openArchive,
    applySettings,
  };
}
