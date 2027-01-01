import { createDirectory } from "./directory.js";
import { calculationNotes, exportSteps } from "./guide.js";
import { escapeHtml, icon } from "./markup.js";

function settings({ options, info, demo, recap, online }, { t, day }) {
  const selected = options.mode === "official" ? options.end.slice(0, 4) : options.mode;
  const choices = [
    ...info.presets.map(({ year }) => [String(year), "Recap " + year]),
    ["preview", t("Весь архив", "Full export")],
    ["custom", t("Свои даты", "Custom dates")],
  ];
  const ranges = choices.map(
    ([key, text]) =>
      `<option value="${key}" ${selected === key ? "selected" : ""}>${text}</option>`,
  );
  const caption = demo
    ? t("Демо охватывает период с", "Sample data runs from")
    : t("В архиве есть события с", "Your archive includes events from");
  const dates = `${caption} ${day(info.dataStart)} ${t("по", "to")} ${day(info.dataEnd)}.`;
  const vodOption = recap.available.watch
    ? `<label class="check">
    <input id="include-vods" type="checkbox" ${options.includeVods ? "checked" : ""}>
    ${t("Учитывать записи трансляций", "Include archived broadcasts")}
  </label>`
    : "";
  const notice = t(
    "Для аватаров, обложек и смайликов браузер передаст Twitch логины, названия категорий и ID смайликов.",
    "For avatars, covers and emotes, your browser will send Twitch the logins, category names and emote IDs.",
  );

  return `<form id="settings" class="ym-disable-submit">
    <label>${t("Период", "Date range")}<select id="window-mode">${ranges.join("")}</select></label>
    <div class="date-row">
      <label>${t("С", "From")}<input id="start-date" type="date" required value="${options.start}"></label>
      <label>${t("По", "Through")}<input id="end-date" type="date" required value="${options.end}"></label>
    </div>
    <small>${dates}</small>
    ${vodOption}
    <label class="check">
      <input id="load-images" type="checkbox" ${online ? "checked" : ""}>
      ${t("Загрузить изображения с Twitch", "Get images from Twitch")}
    </label>
    <small>${notice}</small>
    <p role="alert" id="invalid"></p>
    <button class="primary ym-disable-submit" type="submit">${t("Применить", "Apply")}</button>
  </form>`;
}

function emotes(recap, { emoteName, num }, { picture, visual }) {
  const items = recap.topEmotes.map((emote) => {
    const name = emoteName(emote);
    const image = picture("emotes", emote.id) ? visual("emotes", emote.id, name) : "";
    return `<div>${image}${escapeHtml(name)}<b>× ${num(emote.count)}</b></div>`;
  });
  return `<div class="emote-list">${items.join("")}</div>`;
}

function saveActions(t) {
  return `<div id="preview">${t("Готовим карточку…", "Drawing your card…")}</div>
    <div class="save-actions">
      <a class="primary" id="download" aria-disabled="true">${icon("download")} PNG</a>
      <button class="more" data-act="pdf">${icon("print")}${t("Печать", "Print")}</button>
    </div>`;
}

export function createDialogViews(state, format, media, summary, layout) {
  const { t } = format;
  const { uploader, sourceLink, demoLink, fileBox, save } = layout;
  const browse = `<button class="primary" data-act="browse">${uploader}</button>`;

  function frame(title, body) {
    return `<div class="dialog-header">
      <h2 id="modal-title">${title}</h2>
      <button class="dismiss" data-act="close" aria-label="${t("Закрыть", "Close")}">${icon("close")}</button>
    </div>${body}`;
  }

  const { directory, rows, detail, detailArt } = createDirectory(
    state,
    format,
    media,
    summary,
    frame,
  );

  function pop(type) {
    const how = t("Где взять архив", "How to export");
    switch (type) {
      case "privacy":
        return frame(layout.privacy.title, layout.privacy.settings());
      case "license": {
        const description = t(
          "Вы можете изменять и распространять программу на условиях GNU AGPL версии 3. " +
            "Программа предоставляется без гарантий.",
          "You may modify and redistribute this program under GNU AGPL version 3. It comes without warranty.",
        );
        return frame(
          t("Лицензия AGPLv3", "AGPLv3 license"),
          `<p>© 2026 ${sourceLink}</p>
          <p>${description}</p>
          <pre lang="en" tabindex="0" aria-label="GNU Affero General Public License"></pre>`,
        );
      }
      case "confirm-import":
        return frame(
          t("Открыть архив Twitch", "Open your Twitch export"),
          layout.imageOption("confirm-art") +
            `<button class="primary" id="confirm-import">${uploader}</button>`,
        );
      case "import":
        return frame(
          t("Открыть архив Twitch", "Open your Twitch export"),
          fileBox() + `<button data-act="how" class="guide">${how}</button>`,
        );
      case "how":
        return frame(
          how,
          `${exportSteps(t, uploader)}
          <div class="entry-actions">${browse}${demoLink()}</div>`,
        );
      case "method":
        return frame(
          t("Как считали", "How we counted"),
          calculationNotes(state.recap, t, summary.dates),
        );
      case "emotes":
        return frame(t("Топ смайликов", "Top emotes"), emotes(state.recap, format, media));
      case "save":
        return frame(save, saveActions(t));
      case "error": {
        const message = t(
          "Выберите архив Twitch с файлом minute_watched.csv, chat_messages.csv или minute_broadcast.csv. " +
            "Проверьте, что в нём есть записи с датами.",
          "Choose a Twitch ZIP containing dated records in minute_watched.csv, " +
            "chat_messages.csv or minute_broadcast.csv.",
        );
        return frame(
          t("Не удалось открыть архив", "Couldn’t open archive"),
          `<p>${message}</p>${browse}`,
        );
      }
      case "all":
        return directory();
      case "settings":
        return frame(t("Настройки итогов", "Recap settings"), settings(state, format));
    }
  }

  return { rows, detail, detailArt, pop };
}
