import { emoteUrl } from "../parse.js";
import { escapeHtml, external, icon, prop } from "./markup.js";

const offlineCovers = ["controller", "dice", "glasses", "crown", "keyboard"];

// Offline exports only contain the name. Prefer Twitch's canonical slug when available.
function categorySlug(key) {
  return key
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .replace(/['’]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-|-$/g, "");
}

function loadBitmap(src) {
  return new Promise((resolve) => {
    const image = new Image();
    if (src.startsWith("https:")) image.crossOrigin = "anonymous";
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = src;
  });
}

export function createMedia(state, t) {
  const { recap, bitmaps } = state;
  const local =
    !state.demo && recap && recap.username.toLowerCase() === globalThis.personalArt?.account
      ? globalThis.personalArt
      : null;
  const names = state.demo ? state.raw.names : local?.names;

  function channel(key) {
    const fallback = names && Object.hasOwn(names, key) ? names[key] : key;
    return state.images.channels[key]?.displayName || fallback;
  }

  function channelLink(key, arrow = false, display = channel(key)) {
    const name = escapeHtml(display);
    if (!/^[a-z0-9_]+$/i.test(key)) return name;
    const hint = t("Открыть канал на Twitch", "Open channel on Twitch");
    return (
      `<a class="twitch-link" href="https://www.twitch.tv/${key}" ${external} title="${hint}">` +
      name +
      (arrow ? icon("external") : "") +
      "</a>"
    );
  }

  function gameLink(key, name, content, className = "") {
    if (!key) return content;
    const slug = state.images.games[key]?.slug || categorySlug(key);
    const path = slug ? "category/" + encodeURIComponent(slug) : "game/" + encodeURIComponent(name);
    const hint = t("Открыть категорию на Twitch", "Open category on Twitch");
    return `<a class="twitch-link ${className}" href="https://www.twitch.tv/directory/${path}"
      ${external} title="${hint}">${content}</a>`;
  }

  function detailButton({ rank, key }) {
    const hint = t("Статистика канала", "Channel stats for");
    return `<button type="button" class="open-channel" data-channel="${rank}"
      aria-label="${hint} ${escapeHtml(channel(key))}"></button>`;
  }

  function picture(kind, key) {
    if (state.demo && kind === "channels" && key === recap.username.toLowerCase()) {
      return { src: globalThis.ART.crown };
    }

    const entry = local?.[kind]?.[key];
    if (Array.isArray(entry)) {
      const [sheet, ...crop] = entry;
      return { src: globalThis.SHEETS[sheet], crop };
    }

    let src;
    if (kind === "channels") src = state.images.channels[key]?.avatar;
    else if (kind === "games") src = state.images.games[key]?.boxArt;
    else if (state.online) src = emoteUrl(key);
    return src && /^https:\/\/static-cdn\.jtvnw\.net\//.test(src) ? { src } : null;
  }

  function visual(kind, key, name, index = 0) {
    const image = picture(kind, key);
    // Keep animated emotes as native images. Canvas is for crops and snapshots.
    if (kind === "emotes" && image && !image.crop) {
      return `<span class="picture emotes" aria-hidden="true">
        ${prop("heart", "emote-fallback")}<img hidden alt="" data-emote="${escapeHtml(image.src)}">
      </span>`;
    }
    if (!image && kind === "games") {
      const tile = prop(offlineCovers[index], "tile");
      return `<span class="picture games offline" aria-hidden="true">${tile}</span>`;
    }

    const hue = [...key].reduce((hash, char) => (hash * 31 + char.codePointAt(0)) % 360, 257);
    const isLulCrop = kind === "emotes" && key === "425618" && image?.crop;
    const fallback = kind === "channels" ? name.slice(0, 2).toUpperCase() : name;
    const canvas = image
      ? `<canvas data-kind="${kind}" data-key="${escapeHtml(key)}"></canvas>`
      : "";
    return `<span class="picture ${kind}" ${isLulCrop ? "data-lul" : ""}
      style="--h:${hue}" aria-hidden="true"><span>${escapeHtml(fallback)}</span>${canvas}</span>`;
  }

  function bitmap(src) {
    if (!bitmaps.has(src)) bitmaps.set(src, loadBitmap(src));
    return bitmaps.get(src);
  }

  async function draw(context, kind, key, x, y, width, height) {
    const source = picture(kind, key);
    if (!source) return false;
    const image = await bitmap(source.src);
    if (!image) return false;

    const crop = source.crop || [0, 0, image.naturalWidth, image.naturalHeight];
    if (kind === "emotes") {
      // Match object-fit: contain, including non-square legacy Twitch emotes.
      const scale = Math.min(width / crop[2], height / crop[3]);
      const w = crop[2] * scale;
      const h = crop[3] * scale;
      context.drawImage(image, ...crop, x + (width - w) / 2, y + (height - h) / 2, w, h);
    } else {
      context.drawImage(image, ...crop, x, y, width, height);
    }
    return true;
  }

  function hydrate(root) {
    for (const image of root.querySelectorAll("img[data-art]")) {
      image.src = globalThis.ART[image.dataset.art];
    }
    for (const image of root.querySelectorAll("img[data-emote]")) {
      image.onload = () => {
        image.previousElementSibling.hidden = true;
        image.hidden = false;
      };
      image.src = image.dataset.emote;
    }
    root.querySelectorAll("canvas[data-kind]").forEach(async (canvas) => {
      const { kind, key } = canvas.dataset;
      canvas.width = 300;
      canvas.height = kind === "games" ? 400 : 300;
      const drawn = await draw(
        canvas.getContext("2d"),
        kind,
        key,
        0,
        0,
        canvas.width,
        canvas.height,
      );
      if (drawn) canvas.previousElementSibling.hidden = true;
      else if (canvas.closest(".detail") && kind === "games") canvas.parentElement.hidden = true;
    });
  }

  return { channel, channelLink, gameLink, detailButton, picture, visual, bitmap, draw, hydrate };
}
