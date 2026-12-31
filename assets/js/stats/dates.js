// Keep export dates in UTC calendar arithmetic, independent of the browser's time zone.
const validDates = new Set();
const FULL_YEAR_MIN_SPAN = 300;

function pad2(number) {
  return String(number).padStart(2, "0");
}

export function dateKey(date) {
  return `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())}`;
}

export function parseKey(key) {
  const [year, month, day] = String(key).split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

export function addDays(key, count) {
  const date = parseKey(key);
  date.setUTCDate(date.getUTCDate() + count);
  return dateKey(date);
}

export function diffDays(start, end) {
  return Math.round((parseKey(end) - parseKey(start)) / 86_400_000);
}

export function isDateKey(key) {
  if (validDates.has(key)) return true;
  if (typeof key !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(key)) return false;
  if (dateKey(parseKey(key)) !== key) return false;

  // Many events share a date. Validate each distinct calendar date once.
  if (validDates.size < 10_000) validDates.add(key);
  return true;
}

export function datePart(value) {
  return typeof value === "string" ? value.slice(0, 10) : "";
}

export function eventDay(row) {
  return datePart(row.time) || datePart(row.time_utc);
}

export function inWindow(day, start, end) {
  return isDateKey(day) && day >= start && day <= end;
}

export function longestRun(days) {
  let best = { days: 0, start: "", end: "" };
  let start;
  let previous;
  let length = 0;
  for (const day of [...days].sort()) {
    if (!previous || diffDays(previous, day) !== 1) {
      start = day;
      length = 0;
    }
    length++;
    if (length > best.days) best = { days: length, start, end: day };
    previous = day;
  }
  return best;
}

export function officialWindowFor(year) {
  return { start: `${year - 1}-11-01`, end: `${year}-10-31`, year, mode: "official" };
}

export function detectRange(data) {
  let start = "";
  let end = "";
  const years = new Set();

  function record(day) {
    if (!isDateKey(day)) return;
    // The first event on November 1 belongs to the following Recap.
    years.add(Number(day.slice(0, 4)) + (day.slice(5, 7) >= "11" ? 1 : 0));
    if (!start || day < start) start = day;
    if (day > end) end = day;
  }

  for (const row of data.minuteWatched || []) record(row.day);
  for (const rows of [data.chatMessages, data.pageview, data.minuteBroadcast]) {
    for (const row of rows || []) record(eventDay(row));
  }

  // Metadata alone cannot establish that the user was active in any particular year.
  if (!start) {
    const metaStart = datePart(data.metadata?.StartTime);
    const metaEnd = datePart(data.metadata?.EndTime);
    if (isDateKey(metaStart) && isDateKey(metaEnd)) {
      start = metaStart;
      end = metaEnd;
    }
  }

  return {
    start,
    end,
    span: start && end ? diffDays(start, end) + 1 : 0,
    years: [...years].sort((a, b) => b - a),
  };
}

function overlapDays(range, period) {
  const start = range.start > period.start ? range.start : period.start;
  const end = range.end < period.end ? range.end : period.end;
  return start > end ? 0 : diffDays(start, end) + 1;
}

// Prefer the latest equally covered year, even when an older one has a leap day.
export function detectWindow(data) {
  const range = detectRange(data);
  const presets = range.years.map(officialWindowFor);
  let official = null;
  let bestCoverage = 0;
  for (const period of presets) {
    period.overlap = overlapDays(range, period);
    const coverage = period.overlap / (diffDays(period.start, period.end) + 1);
    if (coverage > bestCoverage) {
      official = period;
      bestCoverage = coverage;
    }
  }

  const isFullYear = range.span >= FULL_YEAR_MIN_SPAN && bestCoverage > 0;
  const chosen = isFullYear
    ? official
    : {
        start: range.start,
        end: range.end,
        year: range.end ? parseKey(range.end).getUTCFullYear() : new Date().getUTCFullYear(),
        mode: "preview",
      };

  return {
    start: chosen.start,
    end: chosen.end,
    year: chosen.year,
    mode: chosen.mode,
    official,
    presets,
    dataStart: range.start,
    dataEnd: range.end,
    dataSpan: range.span,
    isFullYear,
  };
}
