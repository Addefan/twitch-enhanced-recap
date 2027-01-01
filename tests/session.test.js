import test from "node:test";
import assert from "node:assert/strict";
import { createView } from "../assets/js/render.js";
import { createSession } from "../assets/js/session.js";
import { adjacentSlot } from "../assets/js/ui/charts.js";

function freshSession() {
  const session = createSession({ web: true, theme: "blue", importArt: true });
  session.visit("home", "ru");
  return session;
}

const archive = {
  metadata: { Username: "example" },
  chatMessages: [{ time: "2025-11-01 10:15:00", channel: "sample", body: "GG" }],
};

test("history cannot opt a private archive into fetching artwork", () => {
  const session = freshSession();
  session.openArchive(archive, false);
  const { page, recap } = session.state;
  session.visit("home", "ru");
  session.state.importArt = true;
  session.state.theme = "pink";
  session.visit(page, "en");
  assert.equal(session.state.recap, recap);
  assert.equal(session.state.lang, "en");
  assert.equal(session.state.theme, "pink");
  assert.equal(session.state.online, false);
  assert.equal(session.state.importArt, false);
});

test("a failed import leaves the last recap intact and a successful one replaces it", () => {
  const session = freshSession();
  session.openArchive(archive, false);
  const previous = session.state;
  assert.throws(() => session.openArchive({}, true), /Empty export/);
  assert.equal(session.state, previous);
  session.openArchive(archive, true);
  const latest = session.state.page;
  session.visit(previous.page, "en");
  assert.equal(session.state.page, "home");
  assert.equal(session.state.raw, undefined);
  session.visit(latest, "en");
  assert.equal(session.state.raw, archive);
});

test("turning off artwork drops both the lookup results and the bitmap cache", () => {
  const session = freshSession();
  session.openArchive(archive, true);
  const { state } = session;
  state.images.channels.example = { avatar: "avatar.png" };
  state.bitmaps.set("avatar.png", {});
  session.applySettings(state.options, false);
  assert.equal(state.metric, "chats");
  assert.equal(state.online, false);
  assert.equal(state.images.channels.example, undefined);
  assert.equal(state.bitmaps.size, 0);
});

test("a broadcast-only archive opens in the streamer tab", () => {
  const session = freshSession();
  session.openArchive(
    { minuteBroadcast: [{ time: "2025-04-04 12:00:00", minutes_broadcast: 18 }] },
    false,
  );
  assert.equal(session.state.tab, "streamer");
  assert.equal(session.state.recap.broadcaster.minutes, 18);
});

test("page views cannot hide the streamer tab when the viewer files are missing", () => {
  const session = freshSession();
  session.visit("home", "en");
  session.openArchive(
    {
      files: {
        minute_watched: false,
        chat_messages: false,
        minute_broadcast: true,
        pageview: true,
      },
      pageview: [{ time: "2026-01-03 14:02:00" }],
      minuteBroadcast: [{ time: "2026-01-03 14:01:00", minutes_broadcast: 10 }],
    },
    false,
  );
  const { state } = session;
  assert.equal(state.recap.broadcaster.minutes, 10);
  assert.equal(state.recap.daysVisited, 1);
  assert.equal(state.tab, "streamer");
  const page = createView(state).page();
  assert.match(page, /Streamed categories/);
  assert.doesNotMatch(page, /data-act="viewer"/);
  session.applySettings({ start: "2026-01-04", end: "2026-01-04" }, false);
  assert.equal(state.tab, "viewer");
  session.applySettings({ start: "2026-01-03", end: "2026-01-03" }, false);
  assert.equal(state.tab, "streamer");
});

test("heatmap keyboard navigation follows the axes without wrapping at midnight", () => {
  assert.equal(adjacentSlot(23, "ArrowRight", false), 23);
  assert.equal(adjacentSlot(23, "ArrowDown", false), 47);
  assert.equal(adjacentSlot(23, "ArrowRight", true), 47);
  assert.equal(adjacentSlot(23, "ArrowDown", true), 23);
  assert.equal(adjacentSlot(0, "ArrowLeft", true), 0);
  assert.equal(adjacentSlot(167, "ArrowDown", false), 167);
  assert.equal(adjacentSlot(11, "Tab", false), undefined);
});
