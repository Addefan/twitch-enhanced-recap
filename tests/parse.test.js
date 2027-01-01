import test from "node:test";
import assert from "node:assert/strict";
import * as RecapParse from "../assets/js/parse.js";

/* ------------------------------------------------------------------ *
 * Pure helpers
 * ------------------------------------------------------------------ */

test("date helpers round-trip across month and year boundaries", () => {
  assert.equal(RecapParse.addDays("2026-10-31", 1), "2026-11-01");
  assert.equal(RecapParse.addDays("2025-12-31", 1), "2026-01-01");
  assert.equal(RecapParse.addDays("2024-02-28", 1), "2024-02-29");
  assert.equal(RecapParse.diffDays("2025-11-01", "2026-10-31"), 364);
  assert.equal(RecapParse.isDateKey("2026-10-14"), true);
  assert.equal(RecapParse.isDateKey("2026-1-4"), false);
  assert.equal(RecapParse.dateKey(new Date("2026-10-14T21:00:00Z")), "2026-10-14");
});

test("officialWindowFor returns Nov 1 -> Oct 31", () => {
  const w = RecapParse.officialWindowFor(2026);
  assert.deepEqual(
    { start: w.start, end: w.end, year: w.year },
    { start: "2025-11-01", end: "2026-10-31", year: 2026 },
  );
  assert.equal(RecapParse.diffDays(w.start, w.end) + 1, 365);
});

test("extractEmoteIds counts every emote range in a tag", () => {
  // Twitch format: emotes=<id>:<start>-<end>,<start>-<end>/<id>:<start>-<end>
  const ids = RecapParse.extractEmoteIds("emotes=425618:0-5,9-14/555555584:7-8/1:0-0");
  assert.deepEqual(ids, ["425618", "425618", "555555584", "1"]);
  assert.deepEqual(RecapParse.extractEmoteIds(""), []);
  assert.deepEqual(
    RecapParse.extractEmoteIds("first-msg=0;emotes=25:0-4;reply-parent-msg-id=abc"),
    ["25"],
  );
});

test("emoteUrl builds the v2 CDN url", () => {
  assert.equal(
    RecapParse.emoteUrl("425618"),
    "https://static-cdn.jtvnw.net/emoticons/v2/425618/default/dark/3.0",
  );
});

test("titleCaseGame keeps already-cased names and title-cases lowercase ones", () => {
  assert.equal(RecapParse.titleCaseGame("Just Chatting"), "Just Chatting");
  assert.equal(RecapParse.titleCaseGame("just chatting"), "Just Chatting");
});

test("rows without message IDs count independently and keep their original order", () => {
  const day = "2026-01-01";
  const anonymous = { time: day, body_full: "Hi", msg_id: " " };
  const identified = { time: day, msg_id: "1", body: "Hi" };
  const rows = [anonymous, identified, anonymous, { time: day, body: " " }, identified];
  assert.deepEqual(RecapParse.prepareChatRows(rows, day, day), [anonymous, identified, anonymous]);
});

test("official counting rules: live/archive watch modes and unique message IDs", () => {
  const raw = {
    metadata: { Username: "tester" },
    minuteWatched: [
      {
        day: "2026-10-01",
        channel_name: "alpha",
        game_name: "just chatting",
        minutes_watched_unadjusted: 60,
        content_mode: "live stream",
      },
      {
        day: "2026-10-01",
        channel_name: "alpha",
        game_name: "just chatting",
        minutes_watched_unadjusted: 5,
        content_mode: "vod archive",
      },
      {
        day: "2026-10-01",
        channel_name: "alpha",
        game_name: "just chatting",
        minutes_watched_unadjusted: 7,
        content_mode: "vod highlight",
      },
      {
        day: "2026-10-01",
        channel_name: "alpha",
        game_name: "just chatting",
        minutes_watched_unadjusted: 9,
        content_mode: "vod unknown",
      },
      {
        day: "2026-10-02",
        channel_name: "alpha",
        game_name: "just chatting",
        minutes_watched_unadjusted: 11,
        content_mode: "vod upload",
      },
      {
        day: "2026-10-01",
        channel_name: "beta",
        game_name: "geoguessr",
        minutes_watched_unadjusted: 10,
        content_mode: "live stream",
      },
    ],
    chatMessages: [
      // m1: the copy listed first is under the wrong channel and has another id
      // in filtered_tags. The row whose tag id matches msg_id is the original.
      {
        time: "2026-10-01 10:00:00",
        channel: "beta",
        msg_id: "m1",
        body: "hi",
        filtered_tags: "id=wrong-copy;emotes=555555584:0-1",
      },
      {
        time: "2026-10-01 10:00:00",
        channel: "alpha",
        msg_id: "m1",
        body: "hi",
        filtered_tags: "id=m1;emotes=425618:0-1",
      },
      // m2: canonical row is under beta, duplicate under alpha.
      {
        time: "2026-10-01 10:01:00",
        channel: "beta",
        msg_id: "m2",
        body: "yo",
        filtered_tags: "id=m2;emotes=555555584:0-1",
      },
      {
        time: "2026-10-01 10:01:00",
        channel: "alpha",
        msg_id: "m2",
        body: "yo",
        filtered_tags: "id=wrong-copy-2;emotes=425618:0-1",
      },
      // Valid message with a second emote use.
      {
        time: "2026-10-01 10:02:00",
        channel: "beta",
        msg_id: "m3",
        body: "hey",
        filtered_tags: "id=m3;emotes=555555584:0-1",
      },
      // Blank ID / blank body artefacts are ignored.
      { time: "2026-10-01 10:03:00", channel: "alpha", msg_id: "", body: "", filtered_tags: "" },
      {
        time: "2026-10-01 10:04:00",
        channel: "alpha",
        msg_id: "m4",
        body: "   ",
        filtered_tags: "",
      },
      // Outside the recap window.
      {
        time: "2026-11-05 10:00:00",
        channel: "alpha",
        msg_id: "m5",
        body: "out",
        filtered_tags: "id=m5",
      },
    ],
    pageview: [],
    videoPlay: [],
    minuteBroadcast: [],
  };
  const recap = RecapParse.computeRecap(raw, {
    start: "2026-10-01",
    end: "2026-10-31",
    includeVods: true,
    mode: "custom",
  });

  assert.equal(recap.minutesWatched, 75); // 60 + 5 + 10; highlight/unknown/upload ignored
  assert.equal(recap.liveMinutes, 70);
  assert.equal(recap.vodMinutes, 5);
  assert.equal(recap.chatsSent, 3);
  assert.equal(recap.emoteMessages, 3);
  assert.deepEqual(
    recap.topStreamers.map((s) => [s.login, s.minutes, s.chats]),
    [
      ["alpha", 65, 1],
      ["beta", 10, 2],
    ],
  );
  assert.deepEqual([recap.topChatChannel.key, recap.topChatChannel.chats], ["beta", 2]);
  assert.deepEqual(
    recap.topEmotes.map((e) => [e.id, e.count]),
    [
      ["555555584", 2],
      ["425618", 1],
    ],
  );

  const liveOnly = RecapParse.computeRecap(raw, {
    start: "2026-10-01",
    end: "2026-10-31",
    includeVods: false,
    mode: "custom",
  });
  assert.equal(liveOnly.minutesWatched, 70);
  assert.equal(liveOnly.vodMinutes, 0);
  assert.equal(liveOnly.chatsSent, 3);
});

test("detectWindow uses the official window when the export spans a year", () => {
  const fake = {
    metadata: {},
    minuteWatched: [
      { day: "2025-10-20", userId: "", channel: "a", game: "", minutes: 10 },
      { day: "2025-11-02", userId: "", channel: "a", game: "", minutes: 10 },
      { day: "2026-10-30", userId: "", channel: "a", game: "", minutes: 10 },
      { day: "2026-11-05", userId: "", channel: "a", game: "", minutes: 10 },
    ],
    chatMessages: [],
    pageview: [],
    videoPlay: [],
    minuteBroadcast: [],
  };
  const info = RecapParse.detectWindow(fake);
  assert.equal(info.mode, "official");
  assert.equal(info.start, "2025-11-01");
  assert.equal(info.end, "2026-10-31");
  assert.equal(info.year, 2026);
  assert.equal(info.isFullYear, true);
});

test("full-year export: official window, 365-day coverage and monthly buckets", () => {
  // Synthetic Nov 1 -> Oct 31 export with two skipped days (363 visited).
  const minuteWatched = [];
  const chatMessages = [];
  let totalMinutes = 0;
  let totalChats = 0;
  const start = "2025-11-01";
  for (let i = 0; i < 365; i++) {
    const day = RecapParse.addDays(start, i);
    if (i === 40 || i === 250) continue; // two missed days
    const minutes = 120 + (i % 7) * 15;
    totalMinutes += minutes;
    minuteWatched.push({
      day,
      userId: "1",
      channel_name: i % 2 ? "alpha" : "beta",
      game_name: i % 3 ? "just chatting" : "until dawn",
      minutes_watched_unadjusted: minutes,
      content_mode: i % 10 === 0 ? "VOD" : "LIVE",
    });
    const chats = 100 + (i % 5) * 10;
    totalChats += chats;
    for (let c = 0; c < chats; c++) {
      const msgId = "m-" + i + "-" + c;
      chatMessages.push({
        time: day + " 12:00:00",
        channel: i % 2 ? "alpha" : "beta",
        msg_id: msgId,
        body: "hello",
        filtered_tags: "id=" + msgId + (c % 20 === 0 ? ";emotes=425618:0-4" : ""),
      });
    }
  }
  const raw = {
    metadata: {
      Username: "tester",
      StartTime: "2025-11-01T00:00:00Z",
      EndTime: "2026-10-31T23:59:59Z",
    },
    minuteWatched,
    chatMessages,
    pageview: [],
    videoPlay: [],
    minuteBroadcast: [],
  };

  const info = RecapParse.detectWindow(raw);
  assert.equal(info.mode, "official");
  assert.equal(info.start, "2025-11-01");
  assert.equal(info.end, "2026-10-31");
  assert.equal(info.year, 2026);
  assert.equal(info.isFullYear, true);
  assert.equal(info.dataSpan, 365);

  const recap = RecapParse.computeRecap(raw, {
    start: info.start,
    end: info.end,
    includeVods: true,
    mode: info.mode,
  });

  assert.equal(recap.isPreview, false);
  assert.equal(recap.recapYear, 2026);
  assert.equal(recap.windowDays, 365);
  assert.equal(recap.daysVisited, 363);
  assert.equal(recap.minutesWatched, totalMinutes);
  assert.equal(recap.chatsSent, totalChats);
  assert.equal(recap.daily.length, 365);
  assert.equal(recap.monthly.length, 12);
  assert.equal(
    recap.monthly.reduce((sum, m) => sum + m.minutes, 0),
    totalMinutes,
  );
  assert.equal(
    recap.monthly.reduce((sum, m) => sum + m.chats, 0),
    totalChats,
  );
  assert.equal(recap.topStreamers.length, 2);
  assert.deepEqual(
    recap.topStreamers.map((s) => s.chats).reduce((a, b) => a + b, 0),
    totalChats,
  );
  // Missed days are indices 40 and 250: the longest run is days 41..249 = 209 days.
  assert.equal(recap.longestStreak.days, 209);

  // Excluding VODs removes the VOD minutes and keeps chats.
  const liveOnly = RecapParse.computeRecap(raw, {
    start: info.start,
    end: info.end,
    includeVods: false,
    mode: info.mode,
  });
  assert.equal(liveOnly.vodMinutes, 0);
  assert.ok(liveOnly.minutesWatched < recap.minutesWatched);
  assert.equal(liveOnly.chatsSent, recap.chatsSent);
});
