import { chatActivity, summarizeActivity } from "./activity.js";
import { summarizeBroadcasts } from "./broadcasts.js";
import { summarizeChannels } from "./channels.js";
import { prepareChatRows, summarizeEmotes } from "./chat.js";
import { detectRange, diffDays, eventDay, inWindow, isDateKey, parseKey } from "./dates.js";
import { gameNames, prepareWatchRows, summarizeWatching } from "./watch.js";

/**
 * Compute a recap from an export or a sample using inclusive calendar dates.
 * Keep filtered rows local so changing options never mutates the original export.
 *
 * @param {object} data Result of parseZip() or createRecapSample().
 * @param {{start:string, end:string, includeVods?:boolean, mode?:string}} options
 */
export function computeRecap(data, options) {
  const { start, end, includeVods, mode } = options ?? {};
  if (!isDateKey(start) || !isDateKey(end) || start > end || diffDays(start, end) > 36_525) {
    throw new Error("Invalid recap window.");
  }
  const windowDays = diffDays(start, end) + 1;
  const watchRows = prepareWatchRows(data.minuteWatched || [], start, end, includeVods !== false);
  const messages = prepareChatRows(data.chatMessages, start, end);
  const pageviews = (data.pageview || []).filter((row) => inWindow(eventDay(row), start, end));

  const gameDisplay = gameNames(pageviews, data.videoPlay || [], watchRows);
  const watching = summarizeWatching(watchRows, gameDisplay);
  const activity = summarizeActivity(start, windowDays, watchRows, messages, pageviews);
  const { daysVisited } = activity;
  const metadata = data.metadata || {};
  const watch = !data.files || Boolean(data.files.minute_watched);
  const chat = !data.files || Boolean(data.files.chat_messages);

  return {
    username: String(metadata.Username || ""),
    userId: metadata.UserID || "",
    exportStart: metadata.StartTime || "",
    exportEnd: metadata.EndTime || "",
    dataCategories: metadata.DataCategories || [],
    available: { watch, chat, viewer: watch || chat },
    window: { start, end, days: windowDays, mode: mode || "custom" },
    dataRange: detectRange(data),
    isPreview: mode === "preview",
    recapYear: parseKey(end).getUTCFullYear(),
    windowDays,
    coverage: daysVisited / windowDays,
    avgMinutesPerActiveDay: daysVisited ? watching.minutesWatched / daysVisited : 0,
    chatsSent: messages.length,
    ...watching,
    ...activity,
    ...summarizeChannels(watchRows, messages, watching.minutesWatched, gameDisplay),
    ...summarizeEmotes(messages, data.emoteNames),
    chatActivity: chatActivity(messages),
    broadcaster: summarizeBroadcasts(data.minuteBroadcast || [], start, end, gameDisplay),
  };
}
