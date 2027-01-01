import { increment, normalizeKey, numberOrZero } from "./counts.js";
import { dateKey, datePart, isDateKey, parseKey } from "./dates.js";

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const zone = /(?:Z|[+-]\d{2}:?\d{2})$/i;

function broadcastSamples(rows) {
  return rows
    .map((row) => {
      const time = String(row.time || row.time_utc || "")
        .trim()
        .replace(" ", "T");
      // Sort and detect gaps by instant, but clip against the calendar as written.
      const timestamp = Date.parse(zone.test(time) ? time : time + "Z");
      const clock = Date.parse(time.replace(zone, "") + "Z");
      return {
        day: datePart(time),
        timestamp,
        // The sampled minute itself belongs to the cumulative count.
        end: (Math.floor(clock / MINUTE) + 1) * MINUTE,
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
  const gap = (sample.timestamp - previous.timestamp) / MINUTE;
  return gap > Math.max(5, sample.minutes - previous.minutes + 3);
}

export function summarizeBroadcasts(rows, start, end, gameDisplay) {
  const startTime = parseKey(start).getTime();
  const endTime = parseKey(end).getTime() + DAY;
  const days = new Set();
  const games = new Map();
  const sessions = [];
  let previous;
  let session;
  let total = 0;

  // A sample after the selected dates can still describe minutes before midnight.
  for (const sample of broadcastSamples(rows)) {
    if (sample.timestamp === previous?.timestamp && previous.minutes === sample.minutes) continue;
    const reset = startsSession(sample, previous);
    const delta = reset ? sample.minutes : sample.minutes - previous.minutes;
    if (reset) session = null;
    previous = sample;

    const from = Math.max(startTime, sample.end - delta * MINUTE);
    const until = Math.min(endTime, sample.end);
    if (from >= until) continue;
    const minutes = (until - from) / MINUTE;
    if (!session) {
      session = { day: dateKey(new Date(from)), minutes: 0 };
      sessions.push(session);
    }
    for (let day = Math.floor(from / DAY); day < until / DAY; day++) days.add(day);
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
