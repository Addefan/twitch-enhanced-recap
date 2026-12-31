import { increment, normalizeKey } from "./counts.js";
import { eventDay, inWindow } from "./dates.js";

function tagValue(tags, key) {
  if (!tags) return "";
  const prefix = `${key}=`;
  const tag = String(tags)
    .split(";")
    .find((part) => part.startsWith(prefix));
  return tag?.slice(prefix.length) || "";
}

function messageId(row) {
  return String(row.msg_id ?? "").trim();
}

function hasMessage(row) {
  // Some exports omit both body columns. In that case the row itself counts.
  if (row.body == null && row.body_full == null) return true;
  return Boolean(String(row.body ?? "").trim() || String(row.body_full ?? "").trim());
}

export function prepareChatRows(rows, start, end) {
  const messages = (rows || []).filter((row) => inWindow(eventDay(row), start, end));
  if (!messages.some(messageId)) return messages.filter(hasMessage);

  const unique = new Map();
  for (const row of messages) {
    const id = messageId(row);
    if (!id || !hasMessage(row)) continue;

    // Shared chats can duplicate a message on multiple channels. The original
    // message has a matching ID in its IRC tags. Inspect tags only on a duplicate.
    const first = unique.get(id);
    if (
      !first ||
      (tagValue(first.filtered_tags, "id") !== id && tagValue(row.filtered_tags, "id") === id)
    ) {
      unique.set(id, row);
    }
  }
  return [...unique.values()];
}

export function emoteUrl(id) {
  return `https://static-cdn.jtvnw.net/emoticons/v2/${id}/default/dark/3.0`;
}

// Twitch lists one comma-separated range for each occurrence of an emote.
export function extractEmoteIds(tags) {
  const positions = tagValue(tags, "emotes");
  if (!positions) return [];

  const ids = [];
  for (const tag of positions.split("/")) {
    const [id, ...ranges] = tag.split(":");
    if (!/^[A-Za-z0-9_]+$/.test(id)) continue;
    const count = ranges.join(":").split(",").length;
    for (let index = 0; index < count; index++) ids.push(id);
  }
  return ids;
}

function rememberEmoteNames(names, row) {
  for (const tag of tagValue(row.filtered_tags, "emotes").split("/")) {
    const match = /^([a-zA-Z0-9_]+):(\d+)-(\d+)/.exec(tag);
    if (!match) continue;
    const [, id, start, end] = match;
    if (names.has(id)) continue;

    // Offsets are Unicode code points and the end index is inclusive.
    const name = Array.from(row.body)
      .slice(Number(start), Number(end) + 1)
      .join("");
    if (/^(?:[a-zA-Z0-9_:+-]{2,40}|<3|[:;]-?[()])$/.test(name)) names.set(id, name);
  }
}

export function summarizeEmotes(messages, fallbackNames) {
  const counts = new Map();
  const names = new Map();
  let emoteMessages = 0;

  for (const row of messages) {
    if (!normalizeKey(row.channel)) continue;
    const ids = extractEmoteIds(row.filtered_tags);
    if (!ids.length) continue;
    if (row.body) rememberEmoteNames(names, row);
    emoteMessages++;
    for (const id of ids) increment(counts, id);
  }

  const topEmotes = Array.from(counts, ([id, count]) => ({
    id,
    name: names.get(id) || fallbackNames?.[id] || "",
    count,
    url: emoteUrl(id),
  }))
    .sort((a, b) => b.count - a.count || a.id.localeCompare(b.id))
    .slice(0, 10);
  return { emoteMessages, topEmotes };
}
