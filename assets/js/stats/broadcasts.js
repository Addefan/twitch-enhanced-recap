import { increment, normalizeKey, numberOrZero } from "./counts.js";
import { datePart, isDateKey, parseKey } from "./dates.js";

function broadcastSamples(rows) {
  return rows
    .map((row) => {
      const time = row.time || row.time_utc || "";
      return {
        day: datePart(time),
        timestamp: Date.parse(time.replace(" ", "T").replace(/Z?$/, "Z")),
        minutes: numberOrZero(row.minutes_broadcast),
        game: normalizeKey(row.game || row.game_name),
      };
    })
    .filter(
      (sample) => isDateKey(sample.day) && Number.isFinite(sample.timestamp) && sample.minutes > 0,
    )
    .sort((a, b) => a.timestamp - b.timestamp);
}

// A counter decrease or a gap too wide for the increment starts a new session.
function startsSession(sample, previous) {
  if (!previous || sample.minutes < previous.minutes) return true;
  const gap = (sample.timestamp - previous.timestamp) / 60_000;
  return gap > Math.max(5, sample.minutes - previous.minutes + 3);
}

export function summarizeBroadcasts(rows, start, end, gameDisplay) {
  const startTime = parseKey(start).getTime();
  const days = new Set();
  const games = new Map();
  const sessions = [];
  let previous;
  let session;
  let total = 0;

  // Include earlier samples while interpreting cumulative counters so a stream
  // already in progress contributes only the minutes inside the requested dates.
  for (const sample of broadcastSamples(rows)) {
    if (sample.timestamp === previous?.timestamp && previous.minutes === sample.minutes) continue;
    const reset = startsSession(sample, previous);
    const delta = reset ? sample.minutes : sample.minutes - previous.minutes;
    if (reset) session = null;
    previous = sample;
    if (sample.day < start || sample.day > end || !delta) continue;

    const minutes = Math.min(delta, (sample.timestamp - startTime) / 60_000 + 1);
    if (!session) {
      session = { day: sample.day, minutes: 0 };
      sessions.push(session);
    }
    days.add(sample.day);
    total += minutes;
    session.minutes += minutes;
    increment(games, sample.game, minutes);
  }

  if (!total) return null;
  const categories = Array.from(games, ([key, minutes]) => ({
    key,
    display: key ? gameDisplay(key) : "",
    minutes,
  })).sort((a, b) => b.minutes - a.minutes);
  return { minutes: total, days: days.size, sessions, categories };
}
