import test from "node:test";
import assert from "node:assert/strict";
import { createArtworkLoader } from "../assets/js/images.js";

function success(data) {
  return { ok: true, json: async () => ({ data }) };
}

test("artwork requests are deduplicated and limited to logins and category names", async () => {
  const queries = [];
  const cover = "https://static-cdn.jtvnw.net/cover.png";
  const load = createArtworkLoader(async (url, options) => {
    assert.equal(url, "https://gql.twitch.tv/gql");
    queries.push(JSON.parse(options.body).query);
    return success({
      u0: { displayName: "Example", profileImageURL: "https://example.org/other.png" },
      g1: { slug: "category", boxArtURL: cover },
    });
  });
  const channels = [{ key: "example", minutes: 12345 }];
  const games = [{ key: "category", display: 'A "name"' }];
  const images = await load(channels, games, "EXAMPLE");
  assert.equal(images.channels.example.displayName, "Example");
  assert.equal(images.channels.example.avatar, "");
  assert.equal(images.games.category.boxArt, cover);
  assert.equal(await load(channels, games), undefined);
  assert.equal(queries.length, 1);
  assert.equal(queries[0].match(/user\(login:/g).length, 1);
  assert.ok(queries[0].includes(JSON.stringify(games[0].display)));
  assert.doesNotMatch(queries[0], /12345/);
});

test("a failed artwork batch does not prevent subsequent images from loading", async () => {
  let calls = 0;
  const load = createArtworkLoader(async () => {
    calls++;
    if (calls === 1) throw new Error("Offline");
    return success({ u12: { displayName: "Last" } });
  });
  const channels = Array.from({ length: 13 }, (_, index) => ({ key: "channel" + index }));
  const { channels: results } = await load(channels, []);
  assert.equal(calls, 2);
  assert.deepEqual(Object.keys(results), ["channel12"]);
  assert.equal(results.channel12.displayName, "Last");
});
