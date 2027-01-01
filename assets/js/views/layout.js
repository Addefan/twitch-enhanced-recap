import { escapeHtml, external, icon } from "./markup.js";
import { privacyControls } from "./privacy.js";

const author = "addefan";
const byline = `made by ${author}`;
const repositoryUrl = "https://github.com/Addefan/twitch-enhanced-recap";

export function createLayout(state, t, title, analytics) {
  const { recap } = state;
  const source = state.source || globalThis.RECAP_SOURCE || repositoryUrl;
  const repository = source.replace(/\/tree\/[a-f0-9]{40}$/i, "");
  const uploader = t("Загрузить архив", "Load archive");
  const save = t("Скачать итоги", "Download recap");

  function homeUrl(demo = false, importArt = state.importArt) {
    const query = new URLSearchParams();
    if (!state.web) query.set("lang", state.lang);
    if (!importArt) query.set("images", "0");
    if (globalThis.RECAP_DEMO) query.set("import", "1");
    if (demo) query.set("demo", "1");

    const directory = state.guide ? "../" : state.web ? "./" : "";
    return directory + (query.size ? "?" + query : "");
  }

  const demoUrl = () => homeUrl(true);
  const guideUrl = () => "guide/" + (state.importArt ? "" : "?images=0");

  function languageUrl(search = state.importArt ? "" : "?images=0") {
    const toRussian = state.lang === "en";
    if (state.guide) return (toRussian ? "../../guide/" : "../en/guide/") + search;
    return (toRussian ? "../" : "en/") + search;
  }

  function authorLink(url) {
    const description = t("Исходный код на GitHub", "Source code on GitHub");
    return (
      `<a class="author" href="${escapeHtml(url)}" ${external} ` +
      `title="${description}" aria-label="${author} · ${description}">${author}</a>`
    );
  }

  const attribution = t("Неофициальный проект от", "Unofficial fan project by");
  const privacy = analytics && privacyControls(t, analytics);
  const settings = privacy ? `<span class="privacy-access">${privacy.link}</span>` : "";
  const credit = `<small>${attribution} ${authorLink(repository)} · #TwitchRecap${settings}</small>`;

  function languageSwitch() {
    const hint = t("Switch to English", "Переключить на русский");
    const attrs = `class="segment lang" aria-label="${hint}" title="${hint}"`;
    const names = ["ru", "en"]
      .map((lang) => {
        const current = lang === state.lang ? 'aria-current="true"' : "";
        return `<span lang="${lang}" ${current}>${lang.toUpperCase()}</span>`;
      })
      .join("");

    if (state.web && !recap) {
      const other = t("en", "ru");
      const href = escapeHtml(languageUrl());
      return `<a ${attrs} hreflang="${other}" href="${href}">${names}</a>`;
    }
    return `<button ${attrs} data-act="language">${names}</button>`;
  }

  function brand() {
    const home = t("На главную", "Home");
    const hint = t(
      "Правая кнопка мыши или Shift+F10 открывает лицензию",
      "Right-click or press Shift+F10 for the license",
    );
    return `<a class="brand" href="${escapeHtml(homeUrl())}" aria-keyshortcuts="Shift+F10"
      data-page="home" title="${home}. ${hint}" aria-label="Twitch ${title} · ${home}">
      <img data-art="twitch" alt="Twitch"><span>${title}<small lang="en">${byline}</small></span>
    </a>`;
  }

  function roleTabs() {
    if (!recap?.broadcaster || !recap.available.viewer) return "";
    const streamer = state.tab === "streamer";
    return `<nav class="tabs segment" aria-label="${t("Роль", "Role")}">
      <button data-act="viewer" aria-pressed="${!streamer}">${icon("eye")}${t("Зритель", "Viewer")}</button>
      <button data-act="streamer" aria-pressed="${streamer}">${icon("live")}${t("Стример", "Streamer")}</button>
    </nav>`;
  }

  function header() {
    const pink = state.theme === "pink";
    const hint = pink
      ? t("Включить сине-зелёную тему", "Switch to blue and green")
      : t("Включить розовую тему", "Switch to pink");
    const actions = recap
      ? `
      <button class="white upload" data-act="import" aria-label="${uploader}">
        ${icon("upload")}<span>${uploader}</span>
      </button>
      <button class="circle" data-act="save" aria-label="${save}" title="${save}">
        ${icon("download")}
      </button>`
      : "";

    return `<header>
      ${brand()}
      ${roleTabs()}
      <div class="actions">
        <button class="theme" data-act="theme" role="switch" aria-checked="${pink}"
          aria-label="${t("Розовая тема", "Pink theme")}" title="${hint}"></button>
        ${languageSwitch()}
        ${actions}
      </div>
    </header>`;
  }

  function footer() {
    const upload = state.demo
      ? `<button class="outline" data-act="import">
      ${icon("upload")}${t("Загрузить свой архив", "Load your archive")}
    </button>`
      : "";

    return `<footer>
      <div>
        <button class="white" data-act="save">${icon("download")}${save}</button>
        <button class="outline" data-act="settings">${t("Настройки", "Settings")}</button>
        ${upload}
      </div>
      <div>
        <button data-act="method">${t("Как считали", "How we counted")}</button>
        <button data-act="how">${t("Где взять архив", "How to export")}</button>
      </div>
      ${credit}
      ${privacy?.notice || ""}
    </footer>`;
  }

  function demoLink() {
    if (recap) return "";
    return `<a class="choose demo-link" data-page="demo" href="${escapeHtml(demoUrl())}">
      ${icon("play")}${t("Посмотреть демо", "View demo")}
    </a>`;
  }

  function imageOption(id) {
    const disclosure = t(
      "Twitch получит логины, категории и ID смайликов.",
      "Twitch will receive logins, categories and emote IDs.",
    );
    return `<label class="opt-in">
      <input type="checkbox" id="${id}" ${state.importArt ? "checked" : ""}>
      <span>${t("Загрузить изображения с Twitch", "Load images from Twitch")}<small>${disclosure}</small></span>
    </label>`;
  }

  function fileBox() {
    const privacy = t("Архив остаётся в этом браузере", "Your archive stays in this browser");
    return `<div class="filebox">
      <div class="entry-actions">
        <button class="choose" data-act="browse">${icon("upload")}${uploader}</button>
        ${demoLink()}
      </div>
      <span>${t("или перетащите архив в окно", "or drag your archive here")}</span>
      ${imageOption("import-art")}
      <small>${icon("lock")}${privacy}</small>
    </div>`;
  }

  function landing() {
    const intro = t(
      "Узнайте, сколько часов вы смотрели каждого стримера и сколько сообщений отправили в его чат.",
      "See how many hours you watched each Twitch streamer and how many messages you sent in their chat.",
    );
    const guide = state.web
      ? `<a class="guide" data-page="guide" href="${escapeHtml(guideUrl())}">
      ${t("Вопросы и ответы", "Guide &amp; FAQ")}
    </a>`
      : "";

    return `<main class="landing">
      ${privacy?.notice || ""}
      <h1>${t("Ваш год на Twitch", "Your year on Twitch")}</h1>
      <p>${intro}</p>
      ${fileBox()}
      <div class="help-links">
        <button class="guide" data-act="how">${t("Где взять архив?", "How do I get my archive?")}</button>
        ${guide}
      </div>
      ${credit}
    </main>`;
  }

  return {
    homeUrl,
    demoUrl,
    guideUrl,
    languageUrl,
    byline,
    credit,
    privacy,
    sourceLink: authorLink(source),
    uploader,
    save,
    header,
    footer,
    landing,
    imageOption,
    fileBox,
    demoLink,
  };
}
