import { escapeHtml, icon } from "./markup.js";

export function createDirectory(state, format, media, summary, frame) {
  const { t, duration, day, num } = format;
  const { channel, channelLink, gameLink, picture, visual, detailButton } = media;
  const { recap } = state;

  function detailArt(streamer) {
    const { key, topGame, topGameKey, topGameMinutes, minutes } = streamer;
    const avatar = visual("channels", key, channel(key));
    if (!topGame) return avatar;
    const cover = picture("games", topGameKey) ? visual("games", topGameKey, topGame) : "";
    const caption = `<span class="game-info">
      <small>${t("Любимая категория", "Top category")}</small>
      <b>${escapeHtml(topGame)}${icon("external")}</b>
      <span>${duration(topGameMinutes)} · ${num((100 * topGameMinutes) / minutes)}%</span>
    </span>${cover}`;
    return avatar + gameLink(topGameKey, topGame, caption, "top-game");
  }

  function detail(streamer, back) {
    const { watch, chat } = recap.available;
    const stats = [
      [summary.timeLabel, watch ? duration(streamer.minutes) : "—"],
      [summary.msgLabel, chat ? num(streamer.chats) : "—"],
      [t("Дни просмотра", "Days watched"), watch ? num(streamer.days) : "—"],
      [t("Дни в чате", "Days in chat"), chat ? num(streamer.chatDays) : "—"],
    ];
    if (streamer.minutes) {
      stats.push(
        [t("Прямые эфиры", "Live"), duration(streamer.liveMinutes)],
        [t("Записи", "VODs"), duration(streamer.vodMinutes)],
        [t("Доля просмотров", "Watch time share"), num(streamer.share * 100) + "%"],
        [t("Первый просмотр за период", "First watch in period"), day(streamer.first)],
      );
    }
    if (streamer.days) {
      const streakLabel = t("Дней просмотра подряд", "Longest watch streak in days");
      stats.push([streakLabel, num(streamer.watchStreak.days)]);
    }
    if (recap.chatsSent) {
      const share = num((100 * streamer.chats) / recap.chatsSent) + "%";
      stats.push([t("Доля всех сообщений", "Share of all messages"), share]);
    }
    const items = stats.map(([name, value]) => `<div><dt>${name}</dt><dd>${value}</dd></div>`);
    const link = back
      ? `<button data-act="back" class="more">${icon("back")}${t("Все каналы", "All channels")}</button>`
      : "";
    return frame(
      channelLink(streamer.key, true),
      `<div class="detail">${detailArt(streamer)}</div>
      <dl>${items.join("")}</dl>${link}`,
    );
  }

  function directory() {
    const search = t("Найти канал", "Find a channel");
    const choices = [
      ["minutes", t("По времени", "Watch time")],
      ["chats", t("По сообщениям", "Messages")],
      ["days", t("По дням", "Days watched")],
    ];
    const options = choices.map(
      ([key, text]) =>
        `<option value="${key}" ${state.sort === key ? "selected" : ""}>${text}</option>`,
    );
    return frame(
      t("Все каналы", "All channels"),
      `<div class="tools">
      <label>${icon("search")}<input type="search" id="search" autofocus
        value="${escapeHtml(state.query)}" placeholder="${search}" aria-label="${search}"></label>
      <select id="sort" aria-label="${t("Сортировка", "Sort by")}">${options.join("")}</select>
    </div>
    <div class="channel-list">
      <div class="list-head">
        <span>#</span><span>${t("Канал", "Channel")}</span><span>${t("Время", "Time")}</span>
        <span>
          <span class="messages-long">${t("Сообщения", "Messages")}</span>
          <span class="messages-short">${t("Чат", "Chats")}</span>
        </span>
        <span>${t("Дни", "Days")}</span>
      </div>
      <div id="rows"></div>
    </div>`,
    );
  }

  function rows() {
    const { watch, chat } = recap.available;
    const query = state.query.trim().toLowerCase();
    const sorted = [...recap.allChannels].sort(
      (a, b) => b[state.sort] - a[state.sort] || a.rank - b.rank,
    );
    // Filter after ranking so the original position is still visible during search.
    const list = sorted.map((streamer, index) => {
      const { key, minutes, chats, days } = streamer;
      if (!key.includes(query) && !channel(key).toLowerCase().includes(query)) return "";
      return `<div class="channel-row">
        <span>${index + 1}</span><b>${channelLink(key)}</b>
        <span>${watch ? duration(minutes) : "—"}</span>
        <span>${chat ? num(chats) : "—"}</span>
        <span>${watch ? days : "—"}</span>
        ${detailButton(streamer)}
      </div>`;
    });
    return list.join("") || `<p>${t("Канал не найден", "No matches")}</p>`;
  }

  return { directory, rows, detail, detailArt };
}
