/* global document, window, DataTransfer, DragEvent, CanvasRenderingContext2D, HTMLCanvasElement */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test, { after, before } from "node:test";
import { chromium } from "playwright-core";
import JSZip from "../../assets/vendor/jszip.min.js";
import { build } from "../../tools/build.js";

const origin = "https://recap.test";
const site = fs.mkdtempSync(path.join(os.tmpdir(), "recap-browser-"));
let browser;

before(async () => {
  build(site, true);
  const chrome = process.env.CHROME_PATH;
  browser = await chromium.launch({
    ...(chrome ? { executablePath: chrome } : { channel: "chrome" }),
    chromiumSandbox: !process.env.CI,
  });
});

after(async () => {
  await browser?.close();
  fs.rmSync(site, { recursive: true, force: true });
});

async function open(t, url, { gql, cdn } = {}) {
  const page = await browser.newPage({ reducedMotion: "reduce", timezoneId: "UTC" });
  page.setDefaultTimeout(10_000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  t.after(async () => {
    await page.close();
    assert.deepEqual(errors, []);
  });
  // Serve local files and stub all third-party requests.
  await page.route("**/*", (route) => {
    const { origin: host, pathname } = new URL(route.request().url());
    if (host === origin) {
      const file = pathname.endsWith("/") ? pathname + "index.html" : pathname;
      return route.fulfill({ path: path.join(site, file) });
    }
    if (host === "https://gql.twitch.tv" && gql) return gql(route);
    if (host === "https://static-cdn.jtvnw.net" && cdn) return cdn(route);
    return route.abort();
  });
  await page.goto(origin + url);
  return page;
}

async function chatArchive() {
  const zip = new JSZip();
  zip.file("metadata.json", JSON.stringify({ Username: "mock_owner" }));
  zip.file("chat_messages.csv", "time,channel,body\n2026-01-03 14:32:00,mock_chat,hello");
  return zip.generateAsync({ type: "nodebuffer" });
}

async function drop(page, buffer) {
  await page.evaluate((bytes) => {
    const dataTransfer = new DataTransfer();
    dataTransfer.items.add(new File([new Uint8Array(bytes)], "chat.zip"));
    window.dispatchEvent(new DragEvent("drop", { dataTransfer }));
  }, Array.from(buffer));
}

async function setPeriod(page, start, end) {
  await page.locator(".period").click();
  await page.locator("#window-mode").selectOption(start ? "custom" : "preview");
  if (start) {
    await page.locator("#start-date").fill(start);
    await page.locator("#end-date").fill(end);
  }
  await page.locator("#settings button[type=submit]").click();
  await page.locator("#settings").waitFor({ state: "detached" });
}

// Check the labels of the actual canvas sent to the PNG encoder, without doing OCR.
async function recordPosters(page) {
  await page.evaluate(() => {
    const fillText = CanvasRenderingContext2D.prototype.fillText;
    const toBlob = HTMLCanvasElement.prototype.toBlob;
    CanvasRenderingContext2D.prototype.fillText = function (text, ...args) {
      (this.canvas.labels ??= []).push(text);
      fillText.call(this, text, ...args);
    };
    HTMLCanvasElement.prototype.toBlob = function (...args) {
      window.poster = this.labels;
      toBlob.apply(this, args);
    };
  });
}

async function preview(page) {
  await page.locator("header [data-act=save]").click();
  await page.locator("#download[href]").waitFor();
  return page.evaluate(() => window.poster);
}

test("a drop on the guide or demo waits for the image choice and respects cancellation", async (t) => {
  const requests = [];
  const page = await open(t, "/en/guide/", {
    gql(route) {
      requests.push(route.request().postData());
      return route.abort();
    },
  });
  const zip = await chatArchive();
  await drop(page, zip);
  assert.ok(await page.locator("#confirm-art").isChecked());
  await page.keyboard.press("Escape");
  assert.ok(await page.locator(".manual").isVisible());
  assert.equal(requests.length, 0);

  await page.goto(origin + "/en/?demo=1&images=0");
  await drop(page, zip);
  assert.equal(await page.locator("#confirm-art").isChecked(), false);
  await page.keyboard.press("Escape");
  await page.goto(origin + "/en/guide/");
  await drop(page, zip);
  await page.locator("#confirm-art").uncheck();
  await page.locator("#confirm-import").click();
  await page.locator(".profile h1").waitFor();
  assert.equal(await page.locator(".profile h1").textContent(), "mock_owner");
  assert.equal(page.url(), origin + "/en/?images=0");
  assert.equal(requests.length, 0);

  await drop(page, zip);
  assert.equal(await page.locator("#confirm-art").isChecked(), false);
  await page.locator("#confirm-art").check();
  const sent = page.waitForRequest("https://gql.twitch.tv/gql");
  await page.locator("#confirm-import").click();
  assert.match((await sent).postData(), /mock_chat/);
  assert.equal(page.url(), origin + "/en/");
});

test("keyboard input cannot open an old preview during import and recovers after failure", async (t) => {
  const page = await open(t, "/?demo=1&images=0");
  await page.evaluate(() => {
    const read = File.prototype.arrayBuffer;
    File.prototype.arrayBuffer = async function () {
      await new Promise((resolve) => {
        window.resumeRead = resolve;
      });
      File.prototype.arrayBuffer = read;
      return read.call(this);
    };
  });
  await drop(page, await chatArchive());
  await page.locator("#confirm-import").click();
  await page.waitForFunction(() => window.resumeRead !== undefined);
  assert.ok(await page.locator("#app").evaluate((app) => app.inert));
  await page.locator("header [data-act=save]").evaluate((button) => button.focus());
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  assert.equal(await page.locator("#app :focus, dialog[open]").count(), 0);
  await page.evaluate(() => window.resumeRead());
  await page.locator(".profile h1:focus").waitFor();
  assert.equal(await page.locator("#download").count(), 0);
  assert.equal(await page.locator(".profile h1").textContent(), "mock_owner");

  await page.locator("header [data-act=import]").click();
  await drop(page, Buffer.from("invalid"));
  await page.locator("dialog[data-panel=error]").waitFor();
  await page.keyboard.press("Escape");
  assert.equal(await page.locator("#app[inert]").count(), 0);
  await page.locator("header [data-act=save]").click();
  await page.locator("#download[href]").waitFor();
});

test("late artwork preserves the focused bar and scroll position", async (t) => {
  const gate = Promise.withResolvers();
  const page = await open(t, "/en/?demo=1&images=0", {
    async gql(route) {
      await gate.promise;
      return route.fulfill({ json: { data: { u0: { displayName: "LoadedName" } } } });
    },
  });
  await page.setViewportSize({ width: 400, height: 800 });
  await page.locator(".period").click();
  await page.locator("#window-mode").selectOption("preview");
  await page.locator("#load-images").check();
  await page.locator("#settings button[type=submit]").click();
  const last = page.locator(".bars button").last();
  await last.click();
  const scroll = () => page.locator(".plot").evaluate((node) => node.scrollLeft);
  const left = await scroll();
  assert.ok(left > 0);
  gate.resolve();
  await page.locator(".favorites").getByText("LoadedName").first().waitFor();
  assert.ok(await last.evaluate((node) => node === document.activeElement));
  assert.equal(await scroll(), left);
});

test("chat-only PNG uses the same ranking and refreshes when artwork arrives", async (t) => {
  const gate = Promise.withResolvers();
  const queries = [];
  const page = await open(t, "/en/", {
    async gql(route) {
      queries.push(route.request().postDataJSON().query);
      await gate.promise;
      const u1 = {
        displayName: "LoadedChat",
        profileImageURL: "https://static-cdn.jtvnw.net/test.png",
      };
      return route.fulfill({ json: { data: { u1 } } });
    },
    cdn: (route) =>
      route.fulfill({
        path: path.join(site, "media/crown.png"),
        headers: { "Access-Control-Allow-Origin": origin },
      }),
  });
  await recordPosters(page);
  await drop(page, await chatArchive());
  await page.locator(".favorites").getByText("Top chats").waitFor();
  const labels = await preview(page);
  assert.ok(labels.includes("Top chats"));
  assert.match(queries.join(" "), /user\(login: "mock_chat"\)/);
  const previous = await page.locator("#download").getAttribute("href");
  gate.resolve();
  await page.waitForFunction((old) => {
    const link = document.querySelector("#download[href]");
    return link && link.href !== old;
  }, previous);
  assert.ok(await page.evaluate(() => window.poster.includes("LoadedChat")));
  await page.locator(".favorites .picture > span[hidden]").waitFor({ state: "attached" });
  const canDecode = (url) =>
    page.evaluate(async (src) => {
      const image = new window.Image();
      image.src = src;
      return image.decode().then(
        () => true,
        () => false,
      );
    }, url);
  assert.ok(await canDecode(await page.locator("#download").getAttribute("href")));
  assert.equal(await canDecode(previous), false);
  await page.keyboard.press("Escape");
  assert.ok(await page.locator("header [data-act=save]:focus").count());
});

test("a stalled avatar cannot block the PNG download indefinitely", async (t) => {
  const pending = Promise.withResolvers();
  const page = await open(t, "/en/", {
    gql(route) {
      const u1 = {
        displayName: "SlowChat",
        profileImageURL: "https://static-cdn.jtvnw.net/slow.png",
      };
      return route.fulfill({ json: { data: { u1 } } });
    },
    cdn: () => pending.promise,
  });
  t.after(() => pending.resolve());
  await recordPosters(page);
  const started = page.waitForRequest("https://static-cdn.jtvnw.net/slow.png");
  await drop(page, await chatArchive());
  await started;
  const labels = await preview(page);
  assert.ok(labels.includes("SlowChat"));
  assert.ok(labels.includes("SL"));
});

test("empty periods export one explanation without duplicate streaks", async (t) => {
  const page = await open(t, "/en/?demo=1&images=0");
  await recordPosters(page);
  await setPeriod(page, "2020-01-01", "2020-01-02");
  const labels = await preview(page);
  assert.equal(labels.filter((label) => label === "No activity in this period.").length, 1);
  assert.ok(!labels.includes("Longest streak in days"));
});

test("the mobile badge keeps a single year on one line and a year range together", async (t) => {
  const page = await open(t, "/?demo=1&images=0");
  await page.locator(".period").waitFor();
  await page.evaluate(() => document.fonts.ready);
  for (const fullArchive of [false, true]) {
    if (fullArchive) await setPeriod(page);
    for (const width of [360, 390, 412, 430]) {
      await page.setViewportSize({ width, height: 844 });
      const { lines, gap, space } = await page.locator("header").evaluate((header) => {
        const logo = header.querySelector(".brand img").getBoundingClientRect();
        const badge = header.querySelector(".brand span");
        const box = badge.getBoundingClientRect();
        const actions = header.querySelector(".actions").getBoundingClientRect();
        const text = document.createRange();
        text.selectNodeContents(badge);
        const lines = [...text.getClientRects()].filter((line) => line.width).length;
        return { lines, gap: box.left - logo.right, space: actions.left - box.right };
      });
      assert.equal(lines, fullArchive ? 2 : 1, `badge lines at ${width}px`);
      assert.ok(gap >= 8 && space >= 8, `badge spacing at ${width}px`);
    }
  }
});

test("A4 PDF contains every chart label for the whole demo and a 31-day period", async (t) => {
  const page = await open(t, "/en/?demo=1&images=0");
  for (const count of [36, 31]) {
    if (count === 36) await setPeriod(page);
    else await setPeriod(page, "2026-01-01", "2026-01-31");
    const labels = await page.locator(".bars small").allTextContents();
    assert.equal(labels.length, count);
    const input = await page.pdf({ format: "A4", printBackground: true });
    const text = execFileSync("pdftotext", ["-layout", "-", "-"], { input, encoding: "utf8" });
    assert.ok(text.replace(/\s+/gu, " ").includes(labels.join(" ")), labels.join(" "));
  }
});
