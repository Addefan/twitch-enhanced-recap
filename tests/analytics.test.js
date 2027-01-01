import test from "node:test";
import assert from "node:assert/strict";

import { createAnalytics } from "../assets/js/analytics.js";
import { createView } from "../assets/js/render.js";

const origin = "https://twitch.addefan.ru";
const id = 116648986;

function browser() {
  const scripts = [];
  const win = {
    location: new URL(origin + "/?token=private#private"),
    document: {
      title: "Twitch Recap · private",
      referrer: "https://example.com/private/?name=private",
      createElement: (tag) => ({ tag, remove() {} }),
      head: { append: (script) => scripts.push(script) },
    },
  };
  return { win, scripts };
}

test("only fixed goals and public SPA routes reach the counter", () => {
  const { win, scripts } = browser();
  const analytics = createAnalytics(win, id);
  analytics.page("home", "ru");
  analytics.page("guide", "en");
  analytics.page("demo", "en");
  analytics.page("archive-private", "ru");
  analytics.goal("archive_loaded");
  analytics.goal("private");

  assert.equal(scripts.length, 1);
  assert.equal(scripts[0].src, "https://mc.yandex.ru/metrika/tag.js?id=" + id);
  const calls = win.ym.a.map((args) => Array.from(args));
  assert.doesNotMatch(JSON.stringify(calls), /private/);
  const [counter, method, config] = calls.shift();
  assert.equal(counter, id);
  assert.equal(method, "init");
  assert.equal(config.defer, true);
  assert.equal(config.disableYtm, true);
  for (const key of ["sendTitle", "webvisor", "clickmap", "trackLinks", "trackHash"]) {
    assert.equal(config[key], false);
  }
  assert.deepEqual(calls, [
    [id, "hit", origin + "/", { referer: "https://example.com/" }],
    [id, "hit", origin + "/en/guide/", { referer: origin + "/" }],
    [id, "hit", origin + "/en/?demo=1", { referer: origin + "/en/guide/" }],
    [id, "reachGoal", "archive_loaded"],
  ]);
});

test("off-site copies and saved opt-outs never load the tag", () => {
  const { win, scripts } = browser();
  const analytics = createAnalytics(win, id, "off");
  analytics.page("home", "ru");
  analytics.goal("theme_change");
  assert.equal(analytics.enabled, false);
  for (const url of ["https://twitch.addefan.ru.example.org/", "file:///index.html"]) {
    win.location = new URL(url);
    assert.equal(createAnalytics(win, id), null);
  }
  assert.equal(scripts.length, 0);
});

test("a failed tag retries only on explicit opt-in and drops previous commands", () => {
  const { win, scripts } = browser();
  const analytics = createAnalytics(win, id);
  analytics.page("home", "ru");
  analytics.goal("theme_change");
  assert.equal(scripts.length, 1);
  const pending = win.ym.a;
  scripts[0].onerror();
  analytics.page("guide", "ru");
  analytics.goal("language_change");
  analytics.configure("off", "guide", "ru");
  analytics.page("demo", "en");
  assert.equal(pending.length, 0);
  assert.equal(scripts.length, 1);

  analytics.configure("on", "home", "en");
  analytics.configure("on", "home", "en");
  assert.equal(scripts.length, 2);
  assert.deepEqual(
    win.ym.a.map((args) => args[1]),
    ["init", "hit"],
  );
  assert.equal(win.ym.a[1][2], origin + "/en/");
  scripts[1].onerror();
  analytics.page("guide", "en");
  assert.equal(scripts.length, 2);
});

test("opting out clears pending commands and stops a live counter without losing the queue", () => {
  const { win, scripts } = browser();
  const analytics = createAnalytics(win, id);
  analytics.page("home", "ru");
  analytics.configure("on", "home", "ru");
  assert.equal(
    win.ym.a.length,
    2,
    "re-enabling an active counter should not duplicate the first hit",
  );
  analytics.configure("off", "home", "ru");
  assert.equal(win.ym.a.length, 0);
  // The loaded tag replaces push on the original queue to process calls as they arrive.
  const methods = [];
  win.ym.a.push = (args) => methods.push(args[1]);
  scripts[0].onload();
  analytics.configure("on", "home", "ru");
  analytics.configure("off", "home", "ru");
  analytics.page("demo", "ru");
  analytics.goal("demo_open");
  analytics.configure("on", "guide", "en");
  analytics.goal("export_guide");
  assert.equal(scripts.length, 1);
  assert.deepEqual(methods, ["init", "hit", "destruct", "init", "hit", "reachGoal"]);
});

test("privacy settings default to enabled and respect saved choices without a banner", () => {
  for (const lang of ["ru", "en"]) {
    for (const guide of [true, false]) {
      const state = { web: true, lang, guide };
      assert.doesNotMatch(createView(state).page(), /analytics-notice|privacy-link/);
      for (const preference of [null, "off", "on"]) {
        const { win } = browser();
        const view = createView(state, createAnalytics(win, id, preference));
        const page = view.page();
        assert.doesNotMatch(page, /analytics-notice|dismiss-notice/);
        assert.match(page, /data-act="privacy"/);
        const settings = view.pop("privacy");
        assert.match(settings, /id="analytics"/);
        assert.equal(/id="analytics" checked/.test(settings), preference !== "off");
      }
    }
  }
});
