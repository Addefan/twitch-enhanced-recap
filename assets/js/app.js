import { createAnalytics } from "./analytics.js";
import { createArtworkLoader } from "./images.js";
import { createNavigation, preference, savePreference } from "./navigation.js";
import { createView } from "./render.js";
import { createSession } from "./session.js";
import { bindCharts } from "./ui/charts.js";
import { createDialogs } from "./ui/dialogs.js";
import { bindImport } from "./ui/import.js";

const app = document.querySelector("#app");
const modal = document.querySelector("#modal");
const params = new URLSearchParams(location.search);
const web = location.protocol !== "file:" && !!document.querySelector("link[rel=canonical]");
const nav = createNavigation(window);
const analytics = import.meta.metrika
  ? createAnalytics(window, import.meta.metrika, preference("analytics"))
  : null;
const session = createSession({
  web,
  theme: preference("theme") === "pink" ? "pink" : "blue",
  importArt: params.get("images") !== "0",
});

let view;
let revision = 0;
let artwork;
const current = () => ({ state: session.state, view, revision });
const dialogs = createDialogs({ modal, current, loadArt, applySettings });
const charts = bindCharts(app, current);
const browse = bindImport({ app, current, dialogs, openArchive, analytics, focusHeading });

function render(focus) {
  const { state } = session;
  document.documentElement.lang = state.lang;
  document.documentElement.dataset.theme = state.theme;
  document.querySelector('meta[name="theme-color"]').content =
    state.theme === "pink" ? "#7105b2" : "#00159d";
  const content = view && !state.guide && app.querySelector(".page-body");
  view = createView(state, analytics);
  if (!focus || focus === ".lang") nav.metadata(state);
  if (state.recap || !globalThis.RECAP_PAGES) {
    const name = state.demo ? view.t("Демо", "Demo") : state.recap?.username;
    document.title = "Twitch " + view.title + (name ? " · " + name : "");
  }

  // Keep the animated artwork running across recap and home transitions.
  if (content) {
    content.parentElement.className = view.sceneClass;
    content.innerHTML = view.pageBody();
  } else {
    app.innerHTML = view.page();
  }
  view.hydrate(content || app);
  document.querySelector("#drop").textContent = view.t(
    "Отпустите архив здесь",
    "Drop archive here",
  );
  if (focus) app.querySelector(focus)?.focus({ preventScroll: true });
}

async function loadArt(channels, games, initial = false) {
  const { state } = session;
  if (!state.online) return;
  const loader = artwork;
  if (initial) state.artPending = true;
  const user = initial && !state.demo ? state.recap.username : "";
  const images = await loader.load(channels, games, user);
  if (loader !== artwork) return;
  if (initial) state.artPending = false;
  if (!images) return;
  if (!Object.keys(images.channels).length && !Object.keys(images.games).length) return;
  Object.assign(state.images.channels, images.channels);
  Object.assign(state.images.games, images.games);
  view.refreshArtwork(app, images);
  dialogs.refreshArtwork(images);
}

function showPage(refresh) {
  revision++;
  artwork?.cancel();
  artwork = createArtworkLoader();
  render();
  // Back can restore a recap whose initial requests were cancelled on navigation.
  const { online, recap, artPending } = session.state;
  if (!online || (!refresh && !artPending)) return;
  const streamed = recap.broadcaster?.categories.slice(0, 10) ?? [];
  loadArt(view.topChannels, [...recap.topCategories, ...streamed], true);
}

function openArchive(raw, online) {
  const previous = session.state;
  session.openArchive(raw, online);
  nav.write(session.state.page, previous.lang, view.homeUrl(false, online), !!previous.recap);
  showPage(true);
}

function applySettings(options, online) {
  session.applySettings(options, online);
  showPage(true);
}

function visit(page, lang) {
  dialogs.close();
  const refresh = session.visit(page, lang);
  showPage(refresh);
  analytics?.page(session.state.page, lang);
  if (session.state.demo) analytics?.goal("demo_open");
}

function focusHeading() {
  const heading = app.querySelector("h1");
  heading.tabIndex = -1;
  heading.focus({ preventScroll: true });
}

function navigate(link) {
  const { state } = session;
  const { page } = link.dataset;
  if (page !== state.page) {
    nav.write(page, state.lang, link.href);
    visit(page, state.lang);
    focusHeading();
  }
  window.scrollTo(0, 0);
}

function setLanguage() {
  const { state } = session;
  const lang = state.lang === "ru" ? "en" : "ru";
  const url = view.languageUrl(state.recap ? location.search : undefined);
  nav.write(state.page, lang, web ? url + location.hash : location.href, true);
  state.lang = lang;
  savePreference("language", lang);
  render(".lang");
  analytics?.page(state.page, lang);
  analytics?.goal("language_change");
}

window.addEventListener("popstate", (event) => {
  const { state } = session;
  // Native section links in the guide create history entries without state.
  if (!event.state?.page) return nav.write(state.page, state.lang, location.href, true);
  const { page, lang } = event.state;
  if (page !== state.page || lang !== state.lang) visit(page, lang);
});

function showLicense(event) {
  if (!event.target.closest(".brand")) return;
  event.preventDefault();
  dialogs.open("license");
}

app.addEventListener("contextmenu", showLicense);
app.addEventListener("keydown", (event) => {
  if (event.key === "ContextMenu" || (event.shiftKey && event.key === "F10")) showLicense(event);
});

function handleAction(action) {
  const { state } = session;
  switch (action) {
    case "dismiss-notice":
      return setAnalytics("on");
    case "theme":
      state.theme = state.theme === "blue" ? "pink" : "blue";
      savePreference("theme", state.theme);
      analytics?.goal("theme_change");
      return render('[data-act="theme"]');
    case "language":
      return setLanguage();
    case "viewer":
    case "streamer":
      if (state.tab !== action) {
        analytics?.goal(action === "viewer" ? "viewer_tab" : "streamer_tab");
      }
      state.tab = action;
      return render(`[data-act="${action}"]`);
    case "minutes":
    case "chats":
      return charts.selectMetric(action);
    case "all":
      return dialogs.openDirectory();
    case "back":
      return dialogs.open("all");
    case "close":
      return dialogs.close();
    case "browse":
      return browse();
    case "pdf":
      dialogs.close();
      analytics?.goal("print_open");
      return requestAnimationFrame(() => window.print());
    case "how":
      analytics?.goal("export_guide");
      return dialogs.open("how");
    default:
      return dialogs.open(action);
  }
}

document.addEventListener("click", (event) => {
  const link = nav.link(event);
  if (link) {
    event.preventDefault();
    return link.hreflang ? setLanguage() : navigate(link);
  }
  if (event.target.closest("#download[href]") && !event.defaultPrevented) {
    analytics?.goal("png_download");
  }
  const button = event.target.closest("button");
  if (!button) return;
  const { channel, slot, point, act } = button.dataset;
  if (channel) return dialogs.open("detail", Number(channel));
  if (slot != null) return charts.selectSlot(button);
  if (point != null) return charts.selectPoint(Number(point));
  if (act) handleAction(act);
});

function setAnalytics(value, persist = true) {
  if (!analytics) return;
  const { page, lang } = session.state;
  analytics.configure(value, page, lang);
  if (persist) savePreference("analytics", value);
  document.querySelector(".analytics-notice")?.remove();
  const toggle = modal.querySelector("#analytics");
  if (toggle) toggle.checked = analytics.enabled;
}

window.addEventListener("storage", (event) => {
  if (event.key === "recap-analytics" && event.newValue) setAnalytics(event.newValue, false);
});

document.addEventListener("change", ({ target }) => {
  if (target.id === "analytics") return setAnalytics(target.checked ? "on" : "off");
  if (target.id !== "import-art") return;
  const { state } = session;
  state.importArt = target.checked;
  if (!state.recap) app.querySelector(".demo-link").href = view.demoUrl();
  if (web && !state.recap) {
    app.querySelector(".lang").href = view.languageUrl();
    app.querySelector("a.guide").href = view.guideUrl();
  }
  app.querySelector(".brand").href = view.homeUrl();
});

function start() {
  const pageLang = document.documentElement.lang;
  const requestedLang = params.get("lang") || (!web && preference("language"));
  const lang = ["ru", "en"].includes(requestedLang) ? requestedLang : pageLang;
  const page = app.querySelector(".manual")
    ? "guide"
    : params.get("demo") === "1"
      ? "demo"
      : "home";
  let url = location.href;
  // Normalize old shared links without making another request.
  if (web && params.has("lang")) {
    params.delete("lang");
    const other = createView({ lang: pageLang, guide: page === "guide" }).languageUrl("");
    url = (lang === pageLang ? "./" : other) + (params.size ? "?" + params : "") + location.hash;
  }
  nav.write(page, lang, url, true);
  visit(page, lang);
  if (globalThis.RECAP_DEMO && page === "home" && !params.has("import")) {
    openArchive(globalThis.personalData(globalThis.RECAP_DEMO), false);
  }
}

start();
