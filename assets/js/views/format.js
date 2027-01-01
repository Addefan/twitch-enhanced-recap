export function createFormatters(language) {
  const t = (ru, en) => (language === "en" ? en : ru);
  const locale = t("ru-RU", "en-US");
  const num = new Intl.NumberFormat(locale, {
    useGrouping: "always",
    maximumFractionDigits: 1,
  }).format;
  const plurals = new Intl.PluralRules(locale);
  const messages = t(
    { one: "сообщение", few: "сообщения", many: "сообщений", other: "сообщений" },
    { one: "message", other: "messages" },
  );

  function chats(count) {
    return `${num(count)} ${messages[plurals.select(count)]}`;
  }

  function duration(minutes) {
    const total = Math.round(minutes);
    const hours = Math.floor(total / 60);
    const remainder = total % 60;
    const parts = [];
    if (hours) parts.push(num(hours) + t(" ч", "h"));
    if (remainder || !hours) parts.push(remainder + t(" мин", "m"));
    return parts.join(" ");
  }

  // The export already uses calendar dates. Keep them unchanged across time zones.
  function day(date, includeYear = true) {
    return new Date(date + "T00:00:00Z")
      .toLocaleDateString(locale, {
        day: "numeric",
        month: "short",
        year: includeYear ? "numeric" : undefined,
        timeZone: "UTC",
      })
      .replace(" г.", "")
      .replace(".", "")
      .replace("нояб", "ноя")
      .replace("сент", "сен")
      .replace("февр", "фев");
  }

  function month(key, short = false) {
    return new Date(key + "-01T00:00:00Z")
      .toLocaleDateString(locale, { month: short ? "short" : "long", timeZone: "UTC" })
      .replace(".", "")
      .replace(/^./, (letter) => letter.toUpperCase());
  }

  function emoteName({ name, id }) {
    const shortId = id.startsWith("emotesv2_") ? id.slice(9, 15) : id;
    return name || t("Смайлик", "Emote") + " #" + shortId;
  }

  return { t, locale, num, day, month, duration, chats, emoteName };
}

export function clock(hour) {
  return String(hour % 24).padStart(2, "0") + ":00";
}

export function hourRange(hour, length = 1) {
  return `${clock(hour)}–${clock(hour + length)}`;
}

function recapTitle(period) {
  if (!period) return "Recap";
  const firstYear = period.start.slice(0, 4);
  const lastYear = period.end.slice(0, 4);
  if (period.mode === "official" || firstYear === lastYear) return `Recap ${lastYear}`;
  return `Recap ${firstYear}–${lastYear}`;
}

function favoriteChannels(recap) {
  if (!recap) return [];
  const { topStreamers, allChannels } = recap;
  const ranked = topStreamers.length
    ? topStreamers
    : [...allChannels].sort((a, b) => b.chats - a.chats);
  return ranked.slice(0, 5);
}

// Shared by the recap header and the downloadable card.
export function createSummary({ recap, tab }, { t, day, num, duration }) {
  const timeLabel = t("Часы просмотра", "Hours watched");
  const msgLabel = t("Сообщения в чате", "Chats sent");
  const streamer = tab === "streamer";
  const labels = streamer
    ? [t("Время в эфире", "Time live"), t("Дни в эфире", "Days live"), t("Трансляции", "Streams")]
    : [timeLabel, t("Дни на Twitch", "Days visited"), msgLabel];

  function totals() {
    if (!recap) return [];
    if (streamer) {
      const { minutes, days, sessions } = recap.broadcaster;
      return [duration(minutes), num(days), num(sessions.length)];
    }
    return [
      recap.available.watch ? num(Math.round(recap.hoursWatched)) : "—",
      num(recap.daysVisited),
      recap.available.chat ? num(recap.chatsSent) : "—",
    ];
  }

  return {
    title: recapTitle(recap?.window),
    dates: recap ? `${day(recap.window.start)} – ${day(recap.window.end)}` : "",
    timeLabel,
    msgLabel,
    labels,
    values: totals(),
    topChannels: favoriteChannels(recap),
    favorites: recap?.topStreamers.length
      ? t("Любимые стримеры", "Top streamers")
      : t("Любимые чаты", "Top chats"),
    emptyPeriod: t("За этот период нет активности.", "No activity in this period."),
    catLabel: t("Любимые категории", "Top categories"),
    emoteLabel: t("Любимый смайлик", "Top emote"),
  };
}
