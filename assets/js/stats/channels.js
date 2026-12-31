import { increment, normalizeKey, topEntry } from "./counts.js";
import { eventDay, longestRun } from "./dates.js";

function collectChannels(watchRows, messages) {
  const channels = new Map();
  function getChannel(key, display) {
    if (!channels.has(key)) {
      channels.set(key, {
        key,
        display: display || key,
        minutes: 0,
        liveMinutes: 0,
        vodMinutes: 0,
        chats: 0,
        days: new Set(),
        chatDays: new Set(),
        games: new Map(),
        first: "",
        last: "",
      });
    }
    return channels.get(key);
  }

  for (const row of watchRows) {
    if (!row.channelKey) continue;
    const channel = getChannel(row.channelKey, row.channel);
    channel.minutes += row.minutes;
    channel.days.add(row.day);
    if (!channel.first || row.day < channel.first) channel.first = row.day;
    if (row.day > channel.last) channel.last = row.day;
    if (row.mode === "vod") channel.vodMinutes += row.minutes;
    else channel.liveMinutes += row.minutes;
    if (row.gameKey) increment(channel.games, row.gameKey, row.minutes);
  }

  for (const message of messages) {
    const key = normalizeKey(message.channel);
    if (!key) continue;
    const channel = getChannel(key, message.channel);
    channel.chats++;
    channel.chatDays.add(eventDay(message));
  }

  return [...channels.values()];
}

function channelSummary(channel, rank, totalMinutes, gameDisplay) {
  const game = topEntry(channel.games);
  return {
    rank,
    key: channel.key,
    login: channel.key,
    display: channel.display,
    minutes: channel.minutes,
    hours: channel.minutes / 60,
    liveMinutes: channel.liveMinutes,
    vodMinutes: channel.vodMinutes,
    chats: channel.chats,
    days: channel.days.size,
    watchStreak: longestRun(channel.days),
    chatDays: channel.chatDays.size,
    first: channel.first,
    last: channel.last,
    share: totalMinutes ? channel.minutes / totalMinutes : 0,
    topGame: game.key ? gameDisplay(game.key) : "",
    topGameKey: game.key,
    topGameMinutes: game.value,
  };
}

function mostActiveChat(channels) {
  const [best] = channels
    .filter((channel) => channel.chats)
    .sort((a, b) => b.chats - a.chats || b.minutes - a.minutes);
  return best ? { key: best.key, display: best.display, chats: best.chats } : null;
}

export function summarizeChannels(watchRows, messages, totalMinutes, gameDisplay) {
  const channels = collectChannels(watchRows, messages);
  const watched = channels
    .filter((channel) => channel.minutes > 0)
    .sort((a, b) => b.minutes - a.minutes || b.chats - a.chats || a.key.localeCompare(b.key));

  // Chat-only channels stay searchable in insertion order, after all watched channels.
  const chatOnly = channels.filter((channel) => !channel.minutes);
  const allChannels = watched
    .concat(chatOnly)
    .map((channel, index) => channelSummary(channel, index + 1, totalMinutes, gameDisplay));

  let streakLeader = null;
  for (const channel of allChannels) {
    if (channel.watchStreak.days > (streakLeader?.watchStreak.days ?? 0)) streakLeader = channel;
  }

  return {
    channelsWatched: watched.length,
    topStreamers: allChannels.slice(0, Math.min(10, watched.length)),
    allChannels,
    topChatChannel: mostActiveChat(channels),
    streakLeader,
  };
}
