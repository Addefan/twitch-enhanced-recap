const endpoint = "https://gql.twitch.tv/gql";
const batchSize = 12;

function cdnUrl(url) {
  return typeof url === "string" && url.startsWith("https://static-cdn.jtvnw.net/") ? url : "";
}

function field({ alias, name, type }) {
  // Keep data from the archive inside a quoted GraphQL string.
  const value = JSON.stringify(name);
  if (type === "user") {
    return `${alias}: user(login: ${value}) { login displayName profileImageURL(width: 300) }`;
  }
  return `${alias}: game(name: ${value}) { name displayName slug boxArtURL(width: 285, height: 380) }`;
}

async function requestBatch(items, send, active) {
  const controller = new AbortController();
  active.add(controller);
  const timer = setTimeout(() => controller.abort(), 9000);
  try {
    const query = `query RecapArtwork {\n${items.map(field).join("\n")}\n}`;
    const response = await send(endpoint, {
      method: "POST",
      headers: {
        "Client-ID": "kimne78kx3ncx6brgo4mv6wki5h1ko",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ query }),
      signal: controller.signal,
    });
    if (response.ok) return (await response.json()).data;
  } catch {
    // Network failures are local to this batch. The recap keeps its placeholders.
  } finally {
    clearTimeout(timer);
    active.delete(controller);
  }
}

function addImage(images, { type, key, name }, node) {
  if (type === "user") {
    images.channels[key] = {
      login: node.login?.trim().toLowerCase() || key,
      displayName: node.displayName || key,
      avatar: cdnUrl(node.profileImageURL),
    };
  } else {
    images.games[key] = {
      displayName: node.displayName || node.name || name,
      slug: node.slug || "",
      boxArt: cdnUrl(node.boxArtURL),
    };
  }
}

// Deduplicate requests only within the current recap. Nothing is written to storage.
export function createArtworkLoader(send = globalThis.fetch) {
  const requested = new Set();
  const active = new Set();
  let cancelled = false;

  function cancel() {
    cancelled = true;
    for (const controller of active) controller.abort();
  }

  async function load(channels, games, user = "") {
    if (cancelled) return;
    const pending = [];
    function queue(type, rawKey, display) {
      const key = rawKey?.trim().toLowerCase();
      const id = type + ":" + key;
      if (!key || requested.has(id)) return;
      requested.add(id);
      pending.push({ type, key, name: display || key, alias: type[0] + pending.length });
    }
    queue("user", user);
    for (const channel of channels) queue("user", channel.key);
    for (const game of games) queue("game", game.key, game.display);
    if (!pending.length) return;

    const images = { channels: Object.create(null), games: Object.create(null) };
    for (let index = 0; index < pending.length; index += batchSize) {
      const batch = pending.slice(index, index + batchSize);
      const data = await requestBatch(batch, send, active);
      // An aborted request must not start another batch or publish partial results.
      if (cancelled) return;
      for (const item of batch) {
        const node = data?.[item.alias];
        if (node) addImage(images, item, node);
      }
    }
    return images;
  }

  return { load, cancel };
}
