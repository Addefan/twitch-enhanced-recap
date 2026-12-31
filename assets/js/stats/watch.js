import { increment, normalizeKey, numberOrZero } from "./counts.js";
import { inWindow } from "./dates.js";

const platformLabels = {
  web: "Web",
  android: "Android",
  ios: "iOS",
  "android tv": "Android TV",
  "fire tv": "Fire TV",
  "apple tv": "Apple TV",
  "samsung tv": "Samsung TV",
  "lg tv": "LG TV",
  playstation: "PlayStation",
  xbox: "Xbox",
  switch: "Switch",
  chromecast: "Chromecast",
  unknown: "Unknown",
};

const smallWords = new Set(
  "a an and as at but by for from in into nor of on onto or over per the to up via vs with".split(
    " ",
  ),
);

export function titleCaseGame(value) {
  const title = String(value ?? "").trim();
  if (!title) return "Unknown category";
  return title
    .split(/\s+/)
    .map((word, index) => {
      const lower = word.toLowerCase();
      if (index && smallWords.has(lower)) return lower;
      // Preserve acronyms and CamelCase.
      if (/[A-Z]/.test(word.slice(1))) return word;
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join(" ");
}

export function gameNames(pageviews, plays, watchRows) {
  const names = new Map();

  function remember(name) {
    const key = normalizeKey(name);
    if (!key || names.has(key)) return;
    const label = String(name).trim();
    if (/[A-Z]/.test(label)) names.set(key, label);
  }

  // Page and player events often retain the original casing that watch rows lose.
  for (const row of pageviews) remember(row.game);
  for (const row of plays) remember(row.game);
  for (const row of watchRows) remember(row.game);

  return (key) => names.get(key) || titleCaseGame(key);
}

// Older exports use short names. Clips, highlights and uploads are excluded.
function watchMode(value) {
  const mode = normalizeKey(value);
  if (mode === "live stream" || mode === "live") return "live";
  if (mode === "vod archive" || mode === "vod") return "vod";
}

export function prepareWatchRows(rows, start, end, includeVods) {
  const selected = [];
  for (const row of rows) {
    if (!inWindow(row.day, start, end)) continue;
    const minutes = numberOrZero(row.minutes_watched_unadjusted);
    if (minutes <= 0) continue;
    const mode = watchMode(row.content_mode);
    if (!mode || (mode === "vod" && !includeVods)) continue;

    selected.push({
      day: row.day,
      channelKey: normalizeKey(row.channel_name),
      channel: row.channel_name,
      minutes,
      mode,
      game: row.game_name,
      gameKey: normalizeKey(row.game_name),
      platform: normalizeKey(row.platform) || "unknown",
    });
  }
  return selected;
}

export function summarizeWatching(watchRows, gameDisplay) {
  const categoryMinutes = new Map();
  const platformMinutes = new Map();
  let minutesWatched = 0;
  let liveMinutes = 0;
  let vodMinutes = 0;

  for (const { minutes, mode, gameKey, platform } of watchRows) {
    minutesWatched += minutes;
    if (mode === "vod") vodMinutes += minutes;
    else liveMinutes += minutes;
    if (gameKey) increment(categoryMinutes, gameKey, minutes);
    increment(platformMinutes, platform, minutes);
  }

  const platforms = Array.from(platformMinutes, ([key, minutes]) => ({
    key,
    label: platformLabels[key] || titleCaseGame(key),
    minutes,
    share: minutes / minutesWatched,
  })).sort((a, b) => b.minutes - a.minutes);

  const topCategories = Array.from(categoryMinutes, ([key, minutes]) => ({
    key,
    display: gameDisplay(key),
    minutes,
    hours: minutes / 60,
    share: minutes / minutesWatched,
  }))
    .sort((a, b) => b.minutes - a.minutes || a.key.localeCompare(b.key))
    .slice(0, 5);

  return {
    minutesWatched,
    hoursWatched: minutesWatched / 60,
    liveMinutes,
    vodMinutes,
    categoriesWatched: categoryMinutes.size,
    topCategories,
    platforms,
  };
}
