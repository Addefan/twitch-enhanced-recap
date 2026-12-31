import { clock, hourRange } from "./format.js";
import { escapeHtml, icon, label, prop, star } from "./markup.js";

function metricValue(value, airtime) {
  if (!airtime) return `<strong style="--length:${Math.max(value.length, 5)}">${value}</strong>`;
  const digits = value.replace(/\D/g, "").length;
  const markup = value.replace(/( ?[a-zа-я]+)/gi, "<span>$1</span>");
  return `<strong class="airtime" style="--digits:${digits}">${markup}</strong>`;
}

export function profile(state, { t }, { channelLink, visual }, summary) {
  const { recap, options } = state;
  const { username } = recap;
  const streamer = state.tab === "streamer";
  const login = username.toLowerCase();
  const role = streamer ? t("Стример", "Streamer") : t("Зритель", "Viewer");
  const name =
    streamer && username && !state.demo
      ? channelLink(login, false, username)
      : escapeHtml(username || role);
  const notes = [];
  if (recap.isPreview) notes.push(t("Период экспорта", "Export period"));
  if (!options.includeVods) notes.push(t("Только прямые эфиры", "Live only"));
  const icons = ["clock", "calendar", streamer ? "live" : "chat"];
  const metrics = summary.values.map(
    (value, i) => `<section class="paper metric">
    ${label(summary.labels[i], icons[i])}
    ${metricValue(value, streamer && i === 0)}
  </section>`,
  );

  return `<div class="profile" style="--chars:${Math.max(7, [...username].length)}">
    <div class="avatar">${visual("channels", login, username || "TV")}${star("big")}${star("little")}</div>
    <h1>${name}</h1>
    <button class="period" data-act="settings" title="${t("Изменить период", "Change dates")}">
      ${icon("calendar")}${summary.dates}${icon("down")}
    </button>
    ${notes.length ? `<small>${notes.join(" · ")}</small>` : ""}
  </div>
  <div class="metrics">${metrics.join("")}</div>`;
}

export function channels({ recap, demo }, format, media, { favorites, topChannels: top }) {
  const { t, num, duration, chats } = format;
  const { detailButton, channel, channelLink, visual } = media;
  const { topStreamers, allChannels, available } = recap;
  if (!top.length) return "";
  const title = topStreamers.length ? favorites : t("Любимые чаты", "Top chats");
  const hint = t(
    "Нажмите на аватарку, чтобы посмотреть статистику канала.",
    "Select an avatar to see channel stats.",
  );
  const cards = top.map((streamer, index) => {
    const { key, minutes, chats: count } = streamer;
    return `<div class="streamer">
      ${detailButton(streamer)}
      <span class="face">${visual("channels", key, channel(key))}<b>${index + 1}</b></span>
      <span class="info">
        <strong>${channelLink(key)}</strong>
        <span class="amount">${icon("clock")}${available.watch ? duration(minutes) : "—"}</span>
        <span class="amount">${icon("chat")}${available.chat ? chats(count) : "—"}</span>
      </span>
    </div>`;
  });

  return `<section class="paper favorites">
    ${prop("glasses")}
    ${label(title)}
    ${demo ? `<p class="demo-hint">${hint}</p>` : ""}
    <div class="top" style="--count:${top.length}">${cards.join("")}</div>
    <button class="more" data-act="all">
      ${t("Все каналы", "All channels")} (${num(allChannels.length)}) ${icon("next")}
    </button>
  </section>`;
}

export function interests({ recap }, format, media, { catLabel, emoteLabel }) {
  const { t, num, duration, emoteName } = format;
  const { picture, visual, gameLink } = media;
  const covers = recap.topCategories.map(({ key, display, minutes, share }, index) => {
    const content = `${visual("games", key, display, index)}
      <strong>${escapeHtml(display)}</strong><span>${duration(minutes)} · ${num(100 * share)}%</span>`;
    return gameLink(key, display, content);
  });
  const categories = covers.length
    ? `<section class="paper categories">
    ${label(catLabel)}
    <div class="covers">${covers.join("")}</div>
  </section>`
    : "";

  const emote = recap.topEmotes[0];
  let favorite = "";
  if (emote) {
    const name = emoteName(emote);
    const image = picture("emotes", emote.id) ? visual("emotes", emote.id, name) : prop("heart");
    favorite = `<section class="paper favorite-emote">
      ${label(emoteLabel)}
      ${image}
      <strong>${escapeHtml(name)} × ${num(emote.count)}</strong>
      <button class="more" data-act="emotes">${t("Топ смайликов", "Top emotes")} ${icon("next")}</button>
    </section>`;
  }
  return `<div class="interests">${categories}${favorite}</div>`;
}

export function records(recap, { t, num, day, duration, chats }, { channelLink }) {
  const { longestStreak, busiestDay, topChatChannel, streakLeader } = recap;
  const streak = streakLeader?.watchStreak;
  const record = recap.chatActivity?.record;
  const chat = recap.daily.reduce((a, b) => (a.chats > b.chats ? a : b));
  const facts = [
    [
      t("Дней подряд на Twitch", "Longest streak in days"),
      num(longestStreak.days),
      day(longestStreak.start, false) + " – " + day(longestStreak.end, false),
    ],
    recap.minutesWatched && [
      t("В среднем за активный день", "Per active day"),
      duration(recap.avgMinutesPerActiveDay),
      t("Суммарно по всем каналам", "Across all channels"),
    ],
    chat.chats && [
      t("Больше всего сообщений за день", "Most chats in one day"),
      num(chat.chats),
      day(chat.date),
    ],
    topChatChannel && [
      t("Самый активный чат", "Most active chat"),
      channelLink(topChatChannel.key),
      chats(topChatChannel.chats),
    ],
    recap.minutesWatched && [
      t("Рекорд по времени за день", "Most hours in one day"),
      duration(busiestDay.minutes),
      day(busiestDay.date) +
        "<br>" +
        t("с учётом параллельных просмотров", "includes simultaneous streams"),
    ],
    recap.channelsWatched && [
      t("Просмотрено каналов", "Channels watched"),
      num(recap.channelsWatched),
      t("Категорий", "Categories") + " · " + num(recap.categoriesWatched),
    ],
    record && [
      t("Рекорд сообщений за час", "Most messages in one hour"),
      num(record.count),
      day(record.day) +
        `<br><time datetime="${clock(record.hour)}">${hourRange(record.hour)}</time>`,
    ],
    streak && [
      t("Дней подряд на одном канале", "Longest channel streak in days"),
      num(streak.days),
      channelLink(streakLeader.key) +
        " · " +
        day(streak.start, false) +
        (streak.days > 1 ? " – " + day(streak.end, false) : ""),
    ],
  ].filter(Boolean);
  const items = facts.map(
    ([key, value, detail]) =>
      `<div><span>${key}</span><strong>${value}</strong><small>${detail}</small></div>`,
  );
  return `<section class="paper records">
    ${prop("keyboard")}${label(t("Личные рекорды", "Personal highlights"))}
    <div class="facts">${items.join("")}</div>
  </section>`;
}

export function broadcast({ broadcaster }, { t, day, duration }, { gameLink }) {
  const { sessions, categories, minutes } = broadcaster;
  const best = sessions.reduce((a, b) => (a.minutes > b.minutes ? a : b));
  const rows = categories.map((game) => {
    const name = escapeHtml(game.display || t("Без категории", "Uncategorized"));
    return `<div>
      <span>${gameLink(game.key, game.display, name)}</span>
      <b>${duration(game.minutes)}</b>
      <div style="width:${(100 * game.minutes) / minutes}%"></div>
    </div>`;
  });
  return `<section class="paper broadcasts">
    ${prop("live")}${label(t("Категории в эфире", "Streamed categories"))}
    <div class="ranklist">${rows.join("")}</div>
  </section>
  <section class="paper">
    <div class="facts">
      <div>${t("Самый длинный эфир", "Longest stream")}<strong>${duration(best.minutes)}</strong>${day(best.day)}</div>
      <div>${t("Средняя длительность", "Average length")}<strong>${duration(minutes / sessions.length)}</strong></div>
    </div>
  </section>`;
}
