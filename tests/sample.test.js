import test from "node:test";
import assert from "node:assert/strict";
import * as RecapParse from "../assets/js/parse.js";
import { createRecapSample } from "../assets/js/sample.js";
import { createView } from "../assets/js/render.js";

globalThis.ART = { crown: "data:image/png;base64," };

const sample = createRecapSample();
const info = RecapParse.detectWindow(sample);

test("all three demo years cover both roles and feature different channels", () => {
  assert.deepEqual(
    info.presets.map((p) => p.year),
    [2026, 2025, 2024],
  );
  const leaders = new Set();
  for (const period of info.presets) {
    const r = RecapParse.computeRecap(sample, period);
    assert.equal(r.windowDays, period.overlap);
    leaders.add(r.topStreamers[0].key);
    assert.notEqual(r.topStreamers[0].key, r.topChatChannel.key);
    assert.ok(r.allChannels.length > 20);
    for (const channel of r.topStreamers.slice(0, 5)) {
      assert.ok(channel.liveMinutes && channel.vodMinutes && channel.chats && channel.topGame);
    }
    assert.equal(r.topCategories.length, 5);
    assert.equal(r.monthly.length, 12);
    assert.equal(r.chatActivity.cells.length, 168);
    assert.equal(r.chatActivity.total, r.chatsSent);
    assert.ok(r.topEmotes.length > 1);
    assert.ok(r.broadcaster.sessions.length > r.broadcaster.days);
    assert.equal(r.broadcaster.categories.length, 6);
  }
  assert.equal(leaders.size, 3);
});

test("custom dates and VOD settings recalculate the same fictional activity", () => {
  const year = RecapParse.computeRecap(sample, info);
  const live = RecapParse.computeRecap(createRecapSample(), { ...info, includeVods: false });
  assert.equal(live.minutesWatched, year.minutesWatched - year.vodMinutes);
  assert.equal(live.chatsSent, year.chatsSent);
  assert.equal(live.broadcaster.minutes, year.broadcaster.minutes);
  const week = RecapParse.computeRecap(sample, { start: "2025-02-01", end: "2025-02-07" });
  assert.equal(week.daily.length, 7);
  assert.ok(week.minutesWatched > 0 && week.minutesWatched < year.minutesWatched);
});

test("demo entry respects image preferences and both roles identify the sample", () => {
  const recap = RecapParse.computeRecap(sample, info);
  for (const lang of ["ru", "en"]) {
    const form = { recap: null, lang, importArt: true };
    const landing = createView(form);
    assert.doesNotMatch(landing.page(), /images=0/);
    form.importArt = false;
    for (const html of [landing.page(), landing.pop("how")]) {
      assert.ok(html.includes("?lang=" + lang + "&amp;images=0&amp;demo=1"));
      assert.ok(html.includes(lang === "ru" ? "Посмотреть демо" : "View demo"));
    }
    for (const tab of ["viewer", "streamer"]) {
      const state = {
        lang,
        tab,
        recap,
        importArt: true,
        raw: sample,
        options: { includeVods: true },
        info,
        demo: true,
        images: { channels: {}, games: {} },
        index: 0,
        metric: "minutes",
        slot: recap.chatActivity.peak,
      };
      const view = createView(state);
      const page = view.page();
      assert.doesNotMatch(
        page,
        /demo-note|Выйти из демо|Exit demo|Данные вымышлены|Fictional data/,
      );
      assert.match(page, /<a class="brand" href="\?lang=(ru|en)" /);
      assert.equal((page.match(/data-act="language"/g) || []).length, 1);
      const save = view.pop("save");
      assert.ok(save.includes('<a class="primary" id="download"'));
      assert.ok(save.includes('<button class="more" data-act="pdf"><svg'));
      assert.ok(save.includes(lang === "ru" ? "Печать" : "Print"));
      assert.doesNotMatch(save, /PDF/);
      for (const field of ["time_utc", "day", "time", "id", "msg_id", "minutes_broadcast"]) {
        assert.ok(view.pop("method").includes("<code>" + field + "</code>"), field);
      }
      assert.match(page, /<h1>justinfan12345<\/h1>/);
      assert.doesNotMatch(page, /twitch\.tv\/justinfan12345|data-emote=/i);
      assert.match(page, /data-act="import"/);
      assert.match(page, /data-act="save"/);
      assert.doesNotMatch(view.pop("import"), /demo-link/);
      assert.doesNotMatch(createView({ ...state, demo: false }).page(), /demo-note|demo-hint/);
    }
  }
});
