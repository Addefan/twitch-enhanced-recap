import { createCanvas } from "./ui/canvas.js";

async function drawHeader(card, view, { theme, recap }, { logo, die, pad }) {
  const { context, color, text, star, avatar } = card;
  const pink = theme === "pink";
  const gradient = context.createRadialGradient(800, 930, 40, 800, 930, 1065);
  const stops = pink
    ? [
        [0, "#ff4328"],
        [0.32, "#fc2547"],
        [0.7, "#fc14cd"],
        [1, "#8107ac"],
      ]
    : [
        [0, "#00159d"],
        [0.32, "#2064ff"],
        [0.66, "#006347"],
        [1, "#00159d"],
      ];
  for (const [offset, fill] of stops) gradient.addColorStop(offset, fill);
  context.fillStyle = gradient;
  context.fillRect(0, 0, 1600, 2000);
  const logoX = 52;
  const logoWidth = 222;
  const gap = 37;
  const titleWidth = 262;
  const titleX = logoX + logoWidth + gap + titleWidth / 2;
  context.drawImage(logo, logoX, 48, logoWidth, 75);
  text(view.title, titleX, 64, 44, 610, "white", titleWidth);
  text(view.byline, titleX, 109, 32, 520, color("tint"), titleWidth);
  context.drawImage(die, -338, 144, 750, 750);
  context.save();
  context.translate(1820, -160);
  context.scale(-1, 1);
  context.drawImage(pad, 0, 0, 780, 780);
  context.restore();
  star(651, 167, 46, 0.31);
  star(605, 213, 22, 0.24);
  star(1312, 429, 52, -0.26);
  star(1376, 492, 28, -0.18);
  await avatar(recap.username.toLowerCase(), 800, 236, 266);
  text(recap.username || "Twitch", 800, 441, 86, 640, "white", 850);
  text(view.dates, 800, 517, 32, 520, "white");
}

function drawTotals({ rect, pill, airtime, text, ink }, { labels, values }, broadcaster) {
  for (let i = 0; i < 3; i++) {
    const x = 281 + 519 * i;
    rect(x - 244, 597, 488, 304, 26);
    pill(labels[i], x, 660, 29, 456);
    if (broadcaster && i === 0) airtime(values[i], x, 794);
    else text(values[i], x, 794, 134, 560, ink, 423);
  }
}

function drawBroadcast(card, { t, duration }, broadcaster, live) {
  const { rect, text, pill, ink, color, context } = card;
  rect(37, 938, 1526, 895, 26);
  pill(t("Категории в эфире", "Streamed categories"), 800, 1022);
  context.drawImage(live, 1300, 810, 360, 360);
  const categories = broadcaster.categories.slice(0, 6);
  categories.forEach((game, i) => {
    const y = 1143 + 110 * i;
    text(game.display || t("Без категории", "Uncategorized"), 530, y, 42, 625, ink, 820);
    text(duration(game.minutes), 1280, y, 40, 550, ink, 380);
    rect(121, y + 36, 1358, 12, 6, "#dfd0fc");
    rect(121, y + 36, (1358 * game.minutes) / broadcaster.minutes, 12, 6, color("chart"));
  });
}

async function drawChannels(card, view, recap, glasses) {
  const { rect, text, pill, avatar, context, ink, accent } = card;
  const { topChannels: top, t, num, duration, chats, channel } = view;
  const singlePanel = !top.length && !recap.topEmotes.length && !recap.topCategories.length;
  rect(37, 938, 1526, singlePanel ? 914 : 446, 26);
  if (!recap.daysVisited) {
    text(view.emptyPeriod, 800, 1395, 58, 600, ink, 1420);
    return;
  }
  pill(
    top.length ? view.favorites : t("Дней подряд на Twitch", "Longest streak in days"),
    800,
    singlePanel ? 1260 : 1002,
    30,
  );
  context.drawImage(glasses, 1294, 738, 442, 442);
  if (!top.length) text(num(recap.longestStreak.days), 800, singlePanel ? 1450 : 1195, 100);
  for (const [i, streamer] of top.entries()) {
    const x = 800 + (i - (top.length - 1) / 2) * 298;
    await avatar(streamer.key, x, 1140, 155);
    rect(x + 34, 1171, 47, 47, 24, accent);
    text(i + 1, x + 57, 1196, 27, 680);
    text(channel(streamer.key), x, 1254, 36, 680, ink, 280);
    text(recap.available.watch ? duration(streamer.minutes) : "—", x, 1299, 29);
    text(recap.available.chat ? chats(streamer.chats) : "—", x, 1340, 27, 520, ink, 276);
  }
}

function drawCategoryName({ text, ink }, name, x) {
  const lines = [""];
  for (const word of name.split(" ")) {
    if (lines.at(-1) && lines.at(-1).length + word.length > 13) lines.push("");
    lines[lines.length - 1] = (lines.at(-1) + " " + word).trim();
  }
  const visible = lines.slice(0, 5);
  visible.forEach((line, index) => {
    const y = 1668 + (index - (visible.length - 1) / 2) * 32;
    text(line, x, y, 25, 640, ink, 176);
  });
}

async function drawInterests(card, view, recap, checkCancelled) {
  const { rect, pill, context, text, ink } = card;
  const { t, num, draw, bitmap, duration } = view;
  const games = recap.topCategories;
  const emote = recap.topEmotes[0];
  const mainWidth = emote && games.length ? 1166 : 1526;
  if (games.length) {
    rect(37, 1420, mainWidth, 432, 26);
    pill(view.catLabel, 37 + mainWidth / 2, 1484);
    for (const [i, game] of games.entries()) {
      const x = 37 + mainWidth / 2 + (i - (games.length - 1) / 2) * 224;
      context.save();
      rect(x - 99, 1539, 198, 264, 16, "#d7c6ff");
      context.clip();
      if (!(await draw(context, "games", game.key, x - 99, 1539, 198, 264))) {
        drawCategoryName(card, game.display, x);
      }
      checkCancelled();
      context.restore();
      pill(duration(game.minutes), x, 1803, 23, 194);
    }
  }
  if (emote) {
    const x = games.length ? 1401 : 800;
    rect(games.length ? 1239 : 37, 1420, games.length ? 324 : 1526, 432, 26);
    pill(view.emoteLabel, x, 1484, 27, 299);
    const drawn = await draw(context, "emotes", emote.id, x - 90, 1558, 180, 180);
    checkCancelled();
    if (!drawn) context.drawImage(await bitmap(globalThis.ART.heart), x - 100, 1548, 200, 200);
    text(
      view.emoteName(emote) + " × " + num(emote.count),
      x,
      1799,
      35,
      630,
      ink,
      games.length ? 290 : 1200,
    );
  }
  if (!emote && !games.length && view.topChannels.length) {
    rect(37, 1420, 1526, 432, 26);
    pill(t("Дней подряд на Twitch", "Longest streak in days"), 800, 1484);
    text(num(recap.longestStreak.days), 800, 1660, 120);
  }
}

function drawFooter({ text }, { t }, broadcaster) {
  text(
    broadcaster ? t("Стример", "Streamer") : t("Зритель", "Viewer"),
    160,
    1925,
    40,
    560,
    "white",
  );
  text("#TwitchRecap", 1398, 1925, 42, 570, "white");
}

// Standalone 4:5 share card. Render from the same formatted values as the screen.
export async function makePoster(state, view, cancelled = () => false) {
  function checkCancelled() {
    if (cancelled()) throw new Error("Poster cancelled");
  }
  const { recap } = state;
  const broadcaster = state.tab === "streamer" ? recap.broadcaster : null;
  const card = createCanvas(view, checkCancelled);
  const names = ["twitch", "dice", "controller", broadcaster ? "live" : "glasses"];
  const [logo, die, pad, decoration] = await Promise.all(
    names.map((name) => view.bitmap(globalThis.ART[name])),
  );
  checkCancelled();
  await document.fonts.ready;
  checkCancelled();

  await drawHeader(card, view, state, { logo, die, pad });
  drawTotals(card, view, broadcaster);
  if (broadcaster) {
    drawBroadcast(card, view, broadcaster, decoration);
  } else {
    await drawChannels(card, view, recap, decoration);
    await drawInterests(card, view, recap, checkCancelled);
  }
  drawFooter(card, view, broadcaster);
  return card.canvas;
}
