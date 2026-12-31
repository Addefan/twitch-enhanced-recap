// Notify participating search engines only after Pages publishes the public key.
import { setTimeout as wait } from "node:timers/promises";
import { isMain } from "./cli.js";
import { root, indexKey, pages, searchFiles } from "./site.js";

export default async function notify(request = fetch) {
  const name = indexKey + ".txt";
  if (!searchFiles()[name]) throw Error("IndexNow is only configured for the original site");
  const keyLocation = new URL(name, root).href;
  for (let i = 0; i < 6; i++) {
    const key = await request(keyLocation, { signal: AbortSignal.timeout(10000) });
    if (key.ok && (await key.text()).trim() === indexKey) break;
    if (i === 5) throw Error("Could not verify the deployed IndexNow key");
    await wait(5000);
  }
  const response = await request("https://api.indexnow.org/indexnow", {
    method: "POST",
    signal: AbortSignal.timeout(15000),
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify({ host: root.hostname, key: indexKey, keyLocation, urlList: pages }),
  });
  if (![200, 202].includes(response.status)) {
    throw Error("IndexNow returned HTTP " + response.status);
  }
  return response.status;
}

if (isMain(import.meta)) {
  notify()
    .then((status) => {
      console.log("IndexNow received", pages.length, "URLs. HTTP", status);
    })
    .catch((error) => {
      console.error("::warning::" + error.message);
      process.exitCode = 1;
    });
}
