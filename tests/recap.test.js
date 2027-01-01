import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import JSZip from "../assets/vendor/jszip.min.js";
import Papa from "../assets/vendor/papaparse.min.js";
import * as parse from "../assets/js/parse.js";
import { createView } from "../assets/js/render.js";
import { page } from "../tools/build.js";

async function archive(files) {
  const zip = new JSZip();
  for (const [name, text] of Object.entries(files)) {
    zip.file("export/site_history/" + name + ".csv", text);
  }
  return parse.parseZip(await zip.generateAsync({ type: "uint8array" }), { JSZip, Papa });
}

function screen(raw, tab = "viewer", lang = "ru", source) {
  const info = parse.detectWindow(raw);
  const recap = parse.computeRecap(raw, info);
  return createView({
    recap,
    info,
    source,
    options: { includeVods: true },
    tab,
    lang,
    images: { channels: {}, games: {} },
    index: 0,
    metric: "minutes",
  });
}

test("counter increments, duplicate samples, resets and separate broadcast-only view", async () => {
  const data = await archive({
    minute_broadcast: [
      "time,minutes_broadcast,game",
      "2026-01-02 10:01:00,1,chess",
      "2026-01-02 10:02:00,2,chess",
      "2026-01-02 10:02:00,2,chess",
      "2026-01-02 10:03:00,3,poker",
      "2026-01-03 12:00:00,1,chess",
    ].join("\n"),
  });
  const result = parse.computeRecap(data, parse.detectWindow(data)).broadcaster;
  assert.equal(result.minutes, 4);
  assert.equal(result.days, 2);
  assert.equal(result.sessions.length, 2);
  assert.deepEqual(
    result.categories.map((g) => g.minutes),
    [3, 1],
  );
  assert.match(screen(data, "streamer", "en").page(), /Streamed categories/);
  assert.equal(
    parse.computeRecap(data, { start: "2026-02-01", end: "2026-02-28" }).broadcaster,
    null,
  );
});

test("broadcast timestamps with explicit offsets keep the calendar dates in the export", async () => {
  for (const suffix of ["Z", "+00:00", "+0000", "+05:30", "-0800"]) {
    const data = await archive({
      minute_broadcast: [
        "time_utc,minutes_broadcast,game",
        `2026-01-03T00:09:00${suffix},10,chess`,
        `2026-01-03T23:59:00${suffix},10,music`,
      ].join("\n"),
    });
    const { broadcaster } = parse.computeRecap(data, { start: "2026-01-03", end: "2026-01-03" });
    assert.equal(broadcaster.minutes, 20, suffix);
    assert.deepEqual(broadcaster.sessions, [
      { day: "2026-01-03", minutes: 10 },
      { day: "2026-01-03", minutes: 10 },
    ]);
  }
});

test("a broadcast across midnight keeps its minutes and categories in both daily totals", async () => {
  const data = await archive({
    minute_broadcast: [
      "time,minutes_broadcast,game",
      "2026-01-01 23:58:00,58,chess",
      "2026-01-02 00:01:00,61,music",
    ].join("\n"),
  });
  const start = "2026-01-01";
  const end = "2026-01-02";
  const first = parse.computeRecap(data, { start, end: start }).broadcaster;
  const second = parse.computeRecap(data, { start: end, end }).broadcaster;
  const both = parse.computeRecap(data, { start, end }).broadcaster;
  assert.equal(both.minutes, 61);
  assert.equal(first.minutes + second.minutes, both.minutes);
  assert.deepEqual(
    first.categories.map((row) => row.minutes),
    [58, 1],
  );
  assert.deepEqual(second.sessions, [{ day: end, minutes: 2 }]);
  assert.deepEqual(both.sessions, [{ day: start, minutes: 61 }]);
  assert.equal(both.days, 2);
});

test("one cumulative sample can cover days before its export date", () => {
  const data = {
    minuteBroadcast: [{ time: "2026-01-02T00:00:30+03:00", minutes_broadcast: 5 }],
  };
  const start = "2026-01-01";
  const end = "2026-01-02";
  const first = parse.computeRecap(data, { start, end: start }).broadcaster;
  const both = parse.computeRecap(data, { start, end }).broadcaster;
  assert.deepEqual(first.sessions, [{ day: start, minutes: 4 }]);
  assert.equal(first.days, 1);
  assert.equal(both.minutes, 5);
  assert.equal(both.days, 2);
});

test("extending the range keeps messages without IDs alongside deduplicated messages", async () => {
  const data = await archive({
    chat_messages: [
      "time,channel,body,msg_id,filtered_tags",
      "2026-01-01 12:00:00,alpha,LUL,,emotes=425618:0-2",
      "2026-01-02 12:00:00,copy,Hi,m1,id=copy",
      "2026-01-02 12:00:00,beta,Hi,m1,id=m1",
    ].join("\n"),
  });
  const start = "2026-01-01";
  const end = "2026-01-02";
  assert.equal(parse.computeRecap(data, { start, end: start }).chatsSent, 1);
  assert.equal(parse.computeRecap(data, { start: end, end }).chatsSent, 1);
  const all = parse.computeRecap(data, { start, end });
  assert.equal(all.chatsSent, 2);
  assert.equal(all.daysVisited, 2);
  assert.equal(all.longestStreak.days, 2);
  assert.equal(all.topEmotes[0].count, 1);
  assert.deepEqual(
    all.allChannels.map((channel) => channel.key),
    ["alpha", "beta"],
  );
});

test("a message without a channel counts as a visit without creating a channel", async () => {
  const data = await archive({
    chat_messages: "time,channel,body,filtered_tags\n2026-01-01 12:00:00,,LUL,emotes=425618:0-2",
  });
  const recap = parse.computeRecap(data, parse.detectWindow(data));
  assert.equal(recap.chatsSent, 1);
  assert.equal(recap.daysVisited, 1);
  assert.equal(recap.allChannels.length, 0);
  assert.equal(recap.emoteMessages, 1);
  assert.doesNotMatch(screen(data, "viewer", "en").page(), /No activity in this period/);
});

test("a macOS sidecar cannot mask an exact case-insensitive CSV filename", async () => {
  const data = await archive({
    "__MACOSX/._chat_messages": "sidecar",
    CHAT_MESSAGES: "time,channel,body\n2026-01-01 12:00:00,alpha,Hi",
  });
  assert.equal(data.chatMessages.length, 1);
  assert.equal(data.chatMessages[0].channel, "alpha");
  await assert.rejects(archive({ "._chat_messages": "sidecar" }), /Twitch/);
});

test("chat-only ZIP preserves chat-only channels and emote labels without fabricating views", async () => {
  const data = await archive({
    chat_messages: [
      "time,channel,body,msg_id,filtered_tags,ip",
      "2026-07-01 11:00:00,alpha,LUL,1,emotes=425618:0-2,unused",
    ].join("\n"),
  });
  const recap = parse.computeRecap(data, parse.detectWindow(data));
  assert.equal(recap.channelsWatched, 0);
  assert.equal(recap.allChannels[0].chats, 1);
  assert.equal(recap.topEmotes[0].name, "LUL");
  assert.equal(data.chatMessages[0].ip, undefined);
  assert.equal(recap.available.watch, false);
  assert.match(screen(data).page(), /Любимые чаты/);
});

test("watch-only export handles long names, sorting ties, shares and month leaders", async () => {
  const data = await archive({
    minute_watched: [
      "day,channel_name,minutes_watched_unadjusted,content_mode,game_name",
      "2026-03-01,alpha,80,live,Music",
      "2026-04-02,beta,40,live,Minecraft",
      "2026-04-08,beta,50,vod,Minecraft",
      "2026-04-09,alpha,10,live,Music",
    ].join("\n"),
  });
  data.metadata.Username = "<img src=x onerror=alert(1)>";
  const recap = parse.computeRecap(data, parse.detectWindow(data));
  assert.deepEqual(
    recap.monthly.map((m) => [m.leader, m.leaderMinutes]),
    [
      ["alpha", 80],
      ["beta", 90],
    ],
  );
  assert.equal(recap.allChannels.length, 2);
  assert.equal(recap.topStreamers[0].share, 0.5);
  const page = screen(data).page();
  assert.ok(page.includes("&lt;img") && !page.includes("<img src=x"));
  assert.ok(!page.includes('data-act="streamer"'));
  assert.match(screen(data, "viewer", "en").page(), /Top streamers/);
});

test("non-Twitch ZIP and invalid dates are rejected", async () => {
  await assert.rejects(archive({ other: "abc" }), /Twitch/);
  assert.equal(parse.isDateKey("2026-02-29"), false);
  assert.throws(() => parse.computeRecap({}, { start: "2026-01-02", end: "2026-01-01" }));
});

test("ZIP guide uses Twitch form labels in both languages before import", () => {
  for (const [lang, steps] of [
    [
      "ru",
      [
        "«Загрузить копию ваших персональных данных»",
        "«История просмотров и чата»",
        "«Далее»",
        "«Пользовательск.»",
        "1 ноября",
        "31 октября",
        "«Подтвердить»",
        "«Запросить отчет (1)»",
        "«Загрузить архив»",
      ],
    ],
    [
      "en",
      [
        "Download a Copy of Your Personal Data",
        "Viewing and Chat History",
        "Next",
        "Custom",
        "November 1",
        "October 31",
        "Confirm",
        "Request Report (1)",
        "Load archive",
      ],
    ],
  ]) {
    let guide = createView({ recap: null, lang }).pop("how");
    assert.doesNotMatch(
      guide,
      /Minute Watched|Chat Messages|Page View|Video Play|Minute Broadcast/,
    );
    for (const step of [
      "https://www.twitch.tv/settings/security",
      ...steps.map((label) => "<b>" + label + "</b>"),
      'data-act="browse"',
    ]) {
      const position = guide.indexOf(step);
      assert.ok(position >= 0, `Missing or out of order in ${lang}: ${step}`);
      guide = guide.slice(position + step.length);
    }
  }
});

test("landing page and ZIP dialog reflect the image checkbox in both languages", () => {
  for (const lang of ["ru", "en"]) {
    for (const importArt of [true, false]) {
      const view = createView({ recap: null, lang, importArt });
      for (const html of [view.page(), view.pop("import")]) {
        const input = html.match(/<input[^>]*id="import-art"[^>]*>/);
        assert.ok(input);
        assert.equal(input[0].includes("checked"), importArt);
      }
    }
  }
});

test("project credit stays separate from the viewer name in both languages", async () => {
  const data = await archive({
    minute_watched: [
      "day,channel_name,minutes_watched_unadjusted,content_mode,game_name",
      "2026-03-01,alpha,80,live,Music",
    ].join("\n"),
  });
  data.metadata.Username = "sample_viewer";
  for (const lang of ["ru", "en"]) {
    const view = screen(data, "viewer", lang);
    const page = view.page();
    assert.equal(view.byline, "made by addefan");
    assert.match(page, /<small lang="en">made by addefan<\/small>/);
    assert.match(page, /<h1>sample_viewer<\/h1>/);
    assert.match(page, /github\.com\/Addefan\/twitch-enhanced-recap/);
  }
});

test("AGPLv3 and the build source are accessible in both languages before and after import", async () => {
  const raw = await archive({
    minute_watched: [
      "day,channel_name,minutes_watched_unadjusted,content_mode,game_name",
      "2026-03-01,alpha,80,live,Music",
    ].join("\n"),
  });
  const repository = "https://github.com/example/recap";
  const url = repository + "/tree/" + "a".repeat(40);
  for (const lang of ["ru", "en"]) {
    for (const view of [
      createView({ recap: null, lang, source: url }),
      screen(raw, "viewer", lang, url),
    ]) {
      const page = view.page();
      const credit = page.match(/<small>([^<]*<a class="author".*?)<\/small>/)[1];
      const prefix = lang === "ru" ? "Неофициальный проект от" : "Unofficial fan project by";
      assert.equal(credit.replace(/<[^>]+>/g, ""), prefix + " addefan · #TwitchRecap");
      assert.ok(credit.includes('href="' + repository + '"'));
      assert.ok(view.pop("license").includes('href="' + url + '"'));
      assert.match(page, /<a class="brand" href="[^"]+" aria-keyshortcuts="Shift\+F10"/);
      assert.match(view.pop("license"), /© 2026 <a [^>]+>addefan<\/a>/);
      assert.match(view.pop("license"), lang === "ru" ? /без гарантий/ : /without warranty/);
    }
  }
});

test("single-file builder embeds the AGPLv3 text and excludes personal fixtures", () => {
  const html = page("ru");
  const license = fs.readFileSync(new URL("../LICENSE", import.meta.url), "utf8");
  assert.match(license, /GNU AFFERO GENERAL PUBLIC LICENSE\s+Version 3, 19 November 2007/);
  assert.ok(html.includes('id="license-text">' + license + "</script>"));
  assert.match(html, /SPDX-License-Identifier: AGPL-3\.0-only/);
  assert.match(html, /<title>Twitch Enhanced Recap .*<\/title>/);
  for (const size of [16, 32, 180]) {
    const png = fs.readFileSync(
      new URL(`../assets/art/favicon-${size}.png`, import.meta.url),
      "base64",
    );
    const rel = size === 180 ? "apple-touch-icon" : "icon";
    const type = size === 180 ? "" : ' type="image/png"';
    assert.ok(
      html.includes(
        `<link rel="${rel}"${type} sizes="${size}x${size}" href="data:image/png;base64,${png}">`,
      ),
    );
  }
  assert.doesNotMatch(html, /\b(?:src|href)="(?:\.\.\/)?assets\//);
  assert.doesNotMatch(
    html,
    /(?:globalThis|window)\.(RECAP_DEMO|SHEETS|personalArt|personalData)\s*=/i,
  );
});

test("both themes work independently of language and role, including before import", async () => {
  const data = await archive({
    minute_broadcast: ["time,minutes_broadcast,game", "2025-01-03 14:00:00,507,Music"].join("\n"),
    minute_watched: [
      "day,channel_name,minutes_watched_unadjusted,content_mode,game_name",
      "2025-01-03,alpha,50,live,Music",
    ].join("\n"),
  });
  const info = parse.detectWindow(data);
  const recap = parse.computeRecap(data, info);
  for (const lang of ["ru", "en"]) {
    for (const theme of [undefined, "blue", "pink"]) {
      for (const tab of ["viewer", "streamer", null]) {
        const state = {
          recap: tab ? recap : null,
          info,
          options: { includeVods: true },
          images: { channels: {}, games: {} },
          index: 0,
          metric: "minutes",
          lang,
          tab,
          theme,
        };
        const view = createView(state);
        const html = view.page();
        assert.ok(html.includes('role="switch" aria-checked="' + (theme === "pink") + '"'));
        if (tab === "streamer") {
          assert.equal(view.values[0], lang === "ru" ? "8 ч 27 мин" : "8h 27m");
          assert.ok(html.includes('class="airtime" style="--digits:3"'));
          assert.match(html, /directory\/category\/music/);
        }
      }
    }
  }
});

test("channel and category links stay separate from detail buttons and show the channel total", async () => {
  const data = await archive({
    minute_watched: [
      "day,channel_name,minutes_watched_unadjusted,content_mode,game_name",
      "2025-01-01,alpha,120,live,Just Chatting",
      "2025-01-02,alpha,30,vod,Just Chatting",
      "2025-01-03,alpha,50,live,Chess",
      "2025-01-03,beta,5,live,Just Chatting",
    ].join("\n"),
    chat_messages: ["time,channel,body,msg_id", "2025-01-03 10:00:00,gamma,test,1"].join("\n"),
  });
  const info = parse.detectWindow(data);
  const recap = parse.computeRecap(data, info);
  const a = recap.allChannels[0];
  assert.equal(a.topGameMinutes, 150);
  assert.equal(
    parse.computeRecap(data, { ...info, includeVods: false }).allChannels[0].topGameMinutes,
    120,
  );
  const state = {
    recap,
    info,
    options: { includeVods: true },
    images: { channels: { alpha: { displayName: "Alpha" } }, games: {} },
    index: 0,
    metric: "minutes",
    sort: "days",
    query: "",
  };
  const view = createView(state);
  for (const html of [view.rows(), view.detail(a, true), view.page()]) {
    assert.match(
      html,
      /href="https:\/\/www\.twitch\.tv\/alpha" target="_blank" rel="noopener noreferrer"[^>]*>Alpha/,
    );
    assert.doesNotMatch(html, /<button[^>]*data-channel[^>]*>[^<]*<a/);
  }
  assert.match(view.page(), /directory\/category\/just-chatting/);
  assert.match(view.detail(a, true), /2 ч 30 мин · 75%/);
  assert.doesNotMatch(
    view.detail(recap.allChannels[2], true),
    /class="game-info"|directory\/category|NaN/,
  );
  state.images.games["just chatting"] = {
    slug: "canonical-slug",
    boxArt: "https://static-cdn.jtvnw.net/example.png",
  };
  const detail = view.detail(a, false);
  assert.match(detail, /directory\/category\/canonical-slug/);
  assert.match(detail, /canvas data-kind="games" data-key="just chatting"/);
  assert.doesNotMatch(view.detail({ ...a, key: 'bad" onclick="alert(1)' }, false), / onclick="/);
});

test("exported emotes fit the full image and center it without stretching", async () => {
  const bitmaps = new Map();
  const view = createView({ recap: null, online: true, bitmaps });
  for (const [id, w, h] of [
    ["25", 75, 84],
    ["41", 57, 81],
    ["wide", 112, 56],
    ["425618", 112, 112],
  ]) {
    const image = { naturalWidth: w, naturalHeight: h };
    bitmaps.set(parse.emoteUrl(id), Promise.resolve(image));
    let args;
    const ctx = {
      drawImage(...values) {
        args = values;
      },
    };
    assert.ok(await view.draw(ctx, "emotes", id, 10, 20, 180, 180));
    assert.deepEqual(args.slice(0, 5), [image, 0, 0, w, h]);
    const [x, y, width, height] = args.slice(5);
    assert.equal(Math.max(width, height), 180);
    assert.ok(Math.abs(width / height - w / h) < 1e-9);
    assert.equal(x + width / 2, 100);
    assert.equal(y + height / 2, 110);
  }
});

test("Twitch emotes play as native images in both the highlight and the list", async () => {
  const data = await archive({
    chat_messages: [
      "time,channel,body,msg_id,filtered_tags",
      "2024-06-10 02:00:00,alpha,Wave,1,emotes=emotesv2_test:0-3",
    ].join("\n"),
  });
  const info = parse.detectWindow(data);
  const recap = parse.computeRecap(data, info);
  const state = {
    recap,
    info,
    options: { includeVods: true },
    images: { channels: {}, games: {} },
    index: 0,
    metric: "chats",
  };
  assert.doesNotMatch(createView(state).page(), /data-emote=/);
  const view = createView({ ...state, online: true });
  for (const html of [view.page(), view.pop("emotes")]) {
    assert.ok(html.includes('data-emote="' + parse.emoteUrl("emotesv2_test") + '"'));
    assert.doesNotMatch(html, /<canvas data-kind="emotes"/);
  }
  const fallback = { hidden: false };
  const image = { dataset: { emote: "test.gif" }, hidden: true, previousElementSibling: fallback };
  view.hydrate({ querySelectorAll: (s) => (s === "img[data-emote]" ? [image] : []) });
  assert.equal(image.src, "test.gif");
  assert.equal(fallback.hidden, false);
  image.onload();
  assert.equal(image.hidden, false);
  assert.equal(fallback.hidden, true);
});

test("Recap years come from dated events, including single days, with empty years skipped", async () => {
  const data = await archive({
    minute_watched: [
      "day,channel_name,minutes_watched_unadjusted,content_mode,game_name",
      "2021-10-31,a,60,live,Music",
      "2021-11-01,b,120,live,Music",
      "2025-11-01,c,90,live,Music",
    ].join("\n"),
    pageview: ["time,game", "2024-02-29 12:00:00,Music"].join("\n"),
    chat_messages: ["time_utc,channel,body,msg_id", "2025-10-31 13:15:00,b,hello,1"].join("\n"),
    minute_broadcast: ["time,minutes_broadcast,game", "2026-11-01 10:01:00,1,chess"].join("\n"),
  });
  const info = parse.detectWindow(data);
  assert.deepEqual(
    info.presets.map((p) => p.year),
    [2027, 2026, 2025, 2024, 2022, 2021],
  );
  assert.equal(info.year, 2026);
  assert.deepEqual([info.start, info.end], ["2025-11-01", "2026-10-31"]);
  assert.equal(parse.computeRecap(data, info.presets[2]).chatsSent, 1);
  assert.equal(parse.computeRecap(data, info.presets[3]).daysVisited, 1);
  assert.equal(parse.computeRecap(data, info.presets[4]).minutesWatched, 120);
  assert.equal(parse.computeRecap(data, info.presets[5]).minutesWatched, 60);
  for (const lang of ["en", "ru"]) {
    const options = { ...info.presets[4], includeVods: true };
    const view = createView({ recap: parse.computeRecap(data, options), info, options, lang });
    assert.equal(view.title, "Recap 2022");
    assert.match(view.pop("settings"), /<option value="2022" selected>Recap 2022/);
    assert.doesNotMatch(view.pop("settings"), /Recap 2023/);
    assert.equal(
      createView({
        recap: parse.computeRecap(data, {
          start: info.dataStart,
          end: info.dataEnd,
          mode: "preview",
        }),
        lang,
      }).title,
      "Recap 2021–2026",
    );
  }
});

test("a short export enables both sides of the October boundary and defaults to all days", async () => {
  const data = await archive({
    chat_messages: [
      "time,channel,body,msg_id",
      "2023-10-31 23:59:59,b,hi,1",
      "2023-11-01 00:00:00,b,hello,2",
    ].join("\n"),
  });
  const info = parse.detectWindow(data);
  assert.deepEqual(
    info.presets.map((p) => p.year),
    [2024, 2023],
  );
  assert.equal(info.mode, "preview");
  assert.equal(parse.computeRecap(data, info).chatsSent, 2);
  assert.equal(parse.computeRecap(data, info.presets[0]).chatsSent, 1);
  assert.equal(parse.computeRecap(data, info.presets[1]).chatsSent, 1);
  assert.deepEqual(
    parse.detectWindow({ metadata: { StartTime: "2020-01-01", EndTime: "2025-01-05" } }).presets,
    [],
  );
});

test("landing page has no fixed year and uses the archive action", () => {
  const view = createView({ recap: null, lang: "ru" });
  assert.equal(view.title, "Recap");
  assert.match(view.page(), /Загрузить архив/);
  assert.doesNotMatch(
    view.page() + view.pop("how"),
    /20[0-9]{2} год|Recap 20[0-9]{2}|Загрузить ZIP/,
  );
});

test("chat slots use deduplicated messages, cross midnight and never treat dates as midnight", async () => {
  const data = await archive({
    chat_messages: [
      "time,channel,body,msg_id,filtered_tags",
      "2024-12-29 22:30:00,alpha,Hi,a,id=a",
      "2024-12-29 23:00:00,beta,Hi,b,id=copy",
      "2024-12-29 23:00:00,alpha,Hi,b,id=b",
      "2024-12-29 23:59:59,alpha,Hi,c,id=c",
      "2024-12-30 00:01:00,alpha,Hi,d,id=d",
      "2024-12-30 12:00:00,beta,Hi,e,id=e",
      "2024-12-30,beta,Hi,f,id=f",
    ].join("\n"),
  });
  const result = parse.computeRecap(data, parse.detectWindow(data));
  const clock = result.chatActivity;
  assert.equal(result.chatsSent, 6);
  assert.equal(clock.total, 5);
  assert.equal(clock.zone, null);
  assert.deepEqual(clock.prime, { hour: 22, count: 4 });
  assert.equal(clock.peak, 167);
  assert.deepEqual(clock.cells[167], { count: 2, leader: { key: "alpha", value: 2 } });
  assert.equal(clock.cells[0].count, 1);
  assert.deepEqual(clock.record, { day: "2024-12-29", hour: 23, count: 2 });
  const html = screen(data).page();
  assert.equal(html.match(/data-slot="/g).length, 168);
  assert.match(html, /22:00–01:00/);
  assert.match(screen(data, "viewer", "en").page(), /Chat activity by hour/);
  assert.equal(
    parse.computeRecap(data, { start: "2024-12-30", end: "2024-12-30" }).chatActivity.total,
    2,
  );
  assert.equal(
    parse.computeRecap(
      { chatMessages: [{ time: "2024-12-30", body: "Hi", channel: "alpha" }] },
      { start: "2024-12-30", end: "2024-12-30" },
    ).chatActivity,
    null,
  );
});

test("a partially populated UTC column falls back to one consistent export clock", async () => {
  const data = await archive({
    chat_messages: [
      "time,time_utc,channel,body",
      "2026-01-01 10:10:00,2026-01-01T22:10:00Z,alpha,Hi",
      "2026-01-01 10:20:00,,alpha,Hello",
    ].join("\n"),
  });
  const recap = parse.computeRecap(data, parse.detectWindow(data));
  assert.equal(recap.chatsSent, 2);
  assert.equal(recap.chatActivity.total, 2);
  assert.equal(recap.chatActivity.zone, null);
  assert.deepEqual(recap.chatActivity.record, { day: "2026-01-01", hour: 10, count: 2 });
  assert.equal(recap.chatActivity.prime.count, 2);
  assert.match(screen(data, "viewer", "en").page(), /Export time/);
});

test("the clock ignores invalid dates and breaks coverage ties in favor of UTC", () => {
  const data = {
    chatMessages: [
      { time: "2026-01-01 10:10:00", time_utc: "2026-01-01T22:10:00Z" },
      { time: "2026-01-01 10:20:00", time_utc: "2026-02-29T22:20:00Z" },
      { time: "2026-01-02", time_utc: "2026-01-02T22:30:00Z" },
    ],
  };
  const first = parse.computeRecap(data, { start: "2026-01-01", end: "2026-01-01" });
  assert.equal(first.chatActivity.zone, null);
  assert.equal(first.chatActivity.total, 2);
  const all = parse.computeRecap(data, parse.detectWindow(data));
  assert.equal(all.chatActivity.zone, Intl.DateTimeFormat().resolvedOptions().timeZone);
  assert.equal(all.chatsSent, 3);
  assert.equal(all.chatActivity.total, 2);
});

test("UTC hours are localized after filtering by the original export date", () => {
  const data = {
    chatMessages: [
      {
        time: "2024-10-31 16:30:00",
        time_utc: "2024-10-31T23:30:00Z",
        channel: "alpha",
        body: "Hi",
      },
    ],
  };
  const r = parse.computeRecap(data, { start: "2024-10-31", end: "2024-10-31" });
  const local = new Date("2024-10-31T23:30:00Z");
  assert.equal(r.chatActivity.zone, Intl.DateTimeFormat().resolvedOptions().timeZone);
  assert.equal(r.chatActivity.record.hour, local.getHours());
  assert.equal(r.chatActivity.peak, ((local.getDay() + 6) % 7) * 24 + local.getHours());
  assert.equal(r.daily[0].chats, 1);
  assert.equal(parse.computeRecap(data, { start: "2024-11-01", end: "2024-11-01" }).chatsSent, 0);
});

test("channel streaks ignore duplicates, gaps and chats, and honor the VOD setting", async () => {
  const data = await archive({
    minute_watched: [
      "day,channel_name,minutes_watched_unadjusted,content_mode,game_name",
      "2024-03-01,alpha,40,live,Music",
      "2024-02-28,alpha,50,live,Music",
      "2024-02-28,alpha,20,live,Music",
      "2024-02-29,alpha,5,vod,Music",
      "2024-03-02,beta,500,live,Music",
    ].join("\n"),
    chat_messages: [
      "time,channel,body,msg_id",
      "2024-03-02,alpha,hello,1",
      "2024-03-02,beta,hi,2",
    ].join("\n"),
  });
  const info = parse.detectWindow(data);
  const recap = parse.computeRecap(data, info);
  assert.equal(recap.streakLeader.key, "alpha");
  assert.deepEqual(recap.streakLeader.watchStreak, {
    days: 3,
    start: "2024-02-28",
    end: "2024-03-01",
  });
  assert.equal(recap.longestStreak.days, 4);
  assert.equal(
    parse.computeRecap(data, { ...info, includeVods: false }).streakLeader.watchStreak.days,
    1,
  );
  assert.match(screen(data).detail(recap.streakLeader, false), /50%/);
  assert.doesNotMatch(screen(data).page(), /data-slot=/);
});
