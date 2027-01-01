import { increment, normalizeKey, topEntry } from "./counts.js";
import { addDays, eventDay, isDateKey, longestRun, parseKey } from "./dates.js";

function summarizeMonths(daily, watchRows) {
  const byMonth = new Map();
  for (const { date, minutes, chats } of daily) {
    const key = date.slice(0, 7);
    if (!byMonth.has(key)) byMonth.set(key, { key, minutes: 0, chats: 0 });
    const month = byMonth.get(key);
    month.minutes += minutes;
    month.chats += chats;
  }

  const channels = new Map();
  for (const row of watchRows) {
    const key = row.day.slice(0, 7);
    if (!channels.has(key)) channels.set(key, new Map());
    if (row.channelKey) increment(channels.get(key), row.channelKey, row.minutes);
  }
  for (const [key, counts] of channels) {
    const month = byMonth.get(key);
    const leader = topEntry(counts);
    month.leader = leader.key;
    month.leaderMinutes = leader.value;
  }
  return [...byMonth.values()];
}

function mondayFirst(date) {
  return (date.getUTCDay() + 6) % 7;
}

function busiestDay(daily) {
  let best = null;
  for (const day of daily) {
    if (
      !best ||
      day.minutes > best.minutes ||
      (day.minutes === best.minutes && day.chats > best.chats)
    ) {
      best = day;
    }
  }
  return best;
}

export function summarizeActivity(start, windowDays, watchRows, messages, pageviews) {
  const byDay = new Map();
  for (let index = 0; index < windowDays; index++) {
    const date = addDays(start, index);
    byDay.set(date, { date, minutes: 0, chats: 0 });
  }

  const visited = new Set(pageviews.map(eventDay));
  for (const { day, minutes } of watchRows) {
    visited.add(day);
    byDay.get(day).minutes += minutes;
  }

  const weekdayChats = Array(7).fill(0);
  for (const message of messages) {
    const day = eventDay(message);
    visited.add(day);
    byDay.get(day).chats++;
    weekdayChats[mondayFirst(parseKey(day))]++;
  }

  const daily = [...byDay.values()];
  return {
    daily,
    monthly: summarizeMonths(daily, watchRows),
    weekdayChats,
    busiestDay: busiestDay(daily),
    daysVisited: visited.size,
    longestStreak: longestRun(visited),
  };
}

// Only the chat clock uses local time. The calendar and streaks use original export dates.
const timestamp =
  /^(\d{4}-\d{2}-\d{2})[ T]([01]\d|2[0-3]):([0-5]\d)(?::[0-5]\d(?:\.\d+)?)?(?:Z|[+]00:?00)?$/;

function timestampParts(value) {
  const match = timestamp.exec(value);
  return match && isDateKey(match[1]) ? match : null;
}

// Use one clock throughout the chart. Prefer UTC when both columns cover as many messages.
function preferUtc(messages) {
  let utc = 0;
  let recorded = 0;
  for (const row of messages) {
    if (timestampParts(row.time_utc)) utc++;
    if (timestampParts(row.time)) recorded++;
  }
  return utc >= recorded;
}

function clockTime(row, local) {
  const match = timestampParts(local ? row.time_utc : row.time);
  if (!match) return null;
  const [, date, hour, minute] = match;
  const utc = Date.parse(`${date}T${hour}:${minute}:00Z`);
  const offset = local ? new Date(utc).getTimezoneOffset() : 0;
  const clock = new Date(utc - offset * 60_000);

  return {
    weekday: mondayFirst(clock),
    hour: clock.getUTCHours(),
    // Keep repeated clock hours separate when daylight saving time ends.
    bucket: `${clock.toISOString().slice(0, 13)}/${offset}`,
  };
}

// Compare the same three clock hours across all dates, including midnight.
function busiestThreeHours(hours) {
  let best = { hour: 0, count: 0 };
  for (let hour = 0; hour < 24; hour++) {
    const count = hours[hour] + hours[(hour + 1) % 24] + hours[(hour + 2) % 24];
    if (count > best.count) best = { hour, count };
  }
  return best;
}

export function chatActivity(messages) {
  const local = preferUtc(messages);
  const slots = Array.from({ length: 7 * 24 }, () => ({ count: 0, channels: new Map() }));
  const hours = Array(24).fill(0);
  const buckets = new Map();
  let total = 0;

  for (const row of messages) {
    const time = clockTime(row, local);
    if (!time) continue;
    const slot = slots[time.weekday * 24 + time.hour];
    slot.count++;
    const channel = normalizeKey(row.channel);
    if (channel) increment(slot.channels, channel);
    hours[time.hour]++;
    total++;
    increment(buckets, time.bucket);
  }

  if (!total) return null;
  const best = topEntry(buckets);
  const cells = slots.map(({ count, channels }) => ({ count, leader: topEntry(channels) }));
  const peak = cells.reduce((index, cell, i) => (cell.count > cells[index].count ? i : index), 0);
  return {
    total,
    cells,
    peak,
    prime: busiestThreeHours(hours),
    zone: local ? Intl.DateTimeFormat().resolvedOptions().timeZone : null,
    record: { day: best.key.slice(0, 10), hour: Number(best.key.slice(11, 13)), count: best.value },
  };
}
