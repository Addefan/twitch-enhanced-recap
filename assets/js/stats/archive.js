// Only keep columns used by the calculator. In particular discard addresses, device
// identifiers, searches and referrer URLs before processing the next CSV.
const columns = {
  minute_watched: [
    "day",
    "minutes_watched_unadjusted",
    "channel_name",
    "game_name",
    "content_mode",
    "platform",
  ],
  chat_messages: ["time", "time_utc", "channel", "body", "body_full", "msg_id", "filtered_tags"],
  pageview: ["time", "time_utc", "game"],
  video_play: ["game"],
  minute_broadcast: ["time", "time_utc", "game", "game_name", "minutes_broadcast"],
};

function stripBom(text) {
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

async function readMetadata(file) {
  if (!file) return {};
  try {
    return JSON.parse(stripBom(await file.async("string"))) || {};
  } catch {
    // Older exports can be read without metadata.
    return {};
  }
}

function parseCsv(text, name, Papa) {
  const { data = [], errors = [] } = Papa.parse(stripBom(text), {
    header: true,
    skipEmptyLines: "greedy",
    dynamicTyping: false,
  });

  // A few stray quotes are recoverable in otherwise valid exports.
  if (errors.filter((error) => error.type === "Quotes").length > 40) {
    throw new Error(`Could not parse ${name}.csv — the file looks malformed.`);
  }

  return data.map((row) => {
    const kept = {};
    for (const key of columns[name]) kept[key] = row[key];
    return kept;
  });
}

/** Read the relevant parts of a Twitch data export entirely in memory. */
export async function parseZip(buffer, deps, onProgress) {
  const { JSZip, Papa } = deps ?? {};
  if (!JSZip || !Papa) throw new Error("Parser dependencies are missing.");

  const report = (step, pct) => onProgress?.({ step, pct });
  report("Unpacking your archive…", 4);

  const zip = await JSZip.loadAsync(buffer);
  const entries = Object.values(zip.files).filter((entry) => !entry.dir);
  const files = {};
  for (const name of Object.keys(columns)) {
    files[name] = entries.find((entry) => entry.name.toLowerCase().endsWith(`${name}.csv`));
  }
  if (!files.minute_watched && !files.chat_messages && !files.minute_broadcast) {
    throw new Error(
      "This zip does not look like a Twitch data export. " +
        "Expected minute_watched.csv, chat_messages.csv or minute_broadcast.csv.",
    );
  }

  async function read(name, step, unpackPercent, parsePercent) {
    report(step, unpackPercent);
    if (!files[name]) return [];
    const text = await files[name].async("string");
    report(step, parsePercent);
    return parseCsv(text, name, Papa);
  }

  const metadataFile = entries.find((entry) => /(^|\/)metadata\.json$/i.test(entry.name));
  const result = {
    metadata: await readMetadata(metadataFile),
    minuteWatched: await read("minute_watched", "Reading watch time…", 12, 24),
    chatMessages: await read("chat_messages", "Counting chat messages…", 34, 58),
    pageview: await read("pageview", "Reading browsing history…", 64, 72),
    videoPlay: await read("video_play", "Reading player events…", 76, 84),
    minuteBroadcast: await read("minute_broadcast", "Reading broadcasts…", 86, 88),
    files: Object.fromEntries(Object.keys(files).map((name) => [name, Boolean(files[name])])),
  };
  report("Crunching the numbers…", 90);
  return result;
}
