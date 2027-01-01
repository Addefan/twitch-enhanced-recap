import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { build, page } from "../tools/build.js";
import { isMain } from "../tools/cli.js";
import { root, indexKey, pages, searchFiles, pageInfo, primarySite } from "../tools/site.js";
import notify from "../tools/indexnow.js";
import { createNavigation } from "../assets/js/navigation.js";

test("CLI tools resolve symlinked entry points on Node versions without import.meta.main", (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "recap-cli-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const tools = path.resolve(import.meta.dirname, "../tools");
  const link = path.join(dir, "alias");
  fs.symlinkSync(tools, link, "junction");
  const meta = { filename: path.join(tools, "build.js") };
  assert.equal(isMain(meta, path.join(link, "build.js")), true);
  assert.equal(isMain(meta, path.join(link, "indexnow.js")), false);
});

test("both languages expose readable pages, reciprocal links and matching metadata before JavaScript", () => {
  const titles = new Set();
  for (const lang of ["ru", "en"]) {
    for (const guide of [false, true]) {
      const html = page(lang, guide, true);
      const dir = guide ? "guide/" : "";
      const expected = new URL((lang === "en" ? "en/" : "") + dir, root);
      assert.ok(html.includes('<html lang="' + lang + '">'));
      assert.ok(html.includes('<link rel="canonical" href="' + expected.href + '">'));
      for (const [code, prefix] of [
        ["ru", ""],
        ["en", "en/"],
        ["x-default", ""],
      ]) {
        assert.ok(html.includes('hreflang="' + code + '" href="' + root.href + prefix + dir + '"'));
      }
      const schema = JSON.parse(
        html.match(/<script type="application\/ld\+json">(.+?)<\/script>/)[1],
      );
      assert.equal(schema.url, expected.href);
      assert.equal(schema["@type"], guide ? "WebPage" : "WebApplication");
      assert.equal(schema.description, html.match(/<meta name="description" content="([^"]+)"/)[1]);
      assert.ok(html.includes('property="og:url" content="' + schema.url + '"'));
      assert.ok(html.includes('property="og:image" content="' + schema.image + '"'));
      assert.ok(html.includes('name="twitter:card" content="summary_large_image"'));
      titles.add(html.match(/<title>(.+?)<\/title>/)[1]);
      assert.equal(html.match(/<h1>/g).length, 1);
      assert.equal(html.match(/data-act="theme" role="switch"/g)?.length, 1);
      const langLink = html.match(/<a class="segment lang" [^>]*href="([^"]+)"/)[1];
      assert.equal(
        new URL(langLink, expected).href,
        root.href + (lang === "ru" ? "en/" : "") + dir,
      );
      if (guide) {
        assert.equal(html.match(/<li>/g).length, 5);
        assert.ok(
          html.includes(lang === "ru" ? "История просмотров и чата" : "Viewing and Chat History"),
        );
        assert.ok(html.includes('id="privacy"'));
        assert.equal(new URL("../", expected).href, schema.about.url);
      } else {
        assert.ok(html.includes(lang === "ru" ? "сколько часов" : "how many hours"));
        assert.ok(html.includes('href="guide/"'));
        assert.ok(html.includes('href="./?demo=1"'));
      }
    }
  }
  assert.equal(titles.size, 4);
});

function navigation() {
  const nodes = {};
  const visits = [];
  const document = { querySelector: (key) => (nodes[key] ??= {}) };
  const history = {
    pushState(state, title, url) {
      visits.push({ state, url });
    },
    replaceState(state, title, url) {
      visits[visits.length - 1] = { state, url };
    },
  };
  const window = {
    RECAP_PAGES: Object.fromEntries(
      ["ru", "en"].map((lang) => [
        lang,
        { home: pageInfo(lang, false), guide: pageInfo(lang, true) },
      ]),
    ),
  };
  const nav = createNavigation({ ...window, document, history, location: root });
  return { nav, nodes, visits, document };
}

test("internal links stay native for modified clicks, history contains only a screen and language", () => {
  const { nav, visits } = navigation();
  const link = { dataset: { page: "guide" } };
  const target = { closest: (selector) => (selector.includes("a[data-page]") ? link : null) };
  assert.equal(nav.link({ target, button: 0 }), link);
  for (const modifier of [
    { ctrlKey: true },
    { metaKey: true },
    { shiftKey: true },
    { altKey: true },
    { button: 1 },
    { defaultPrevented: true },
  ]) {
    assert.equal(nav.link({ target, button: 0, ...modifier }), undefined);
  }
  nav.write("home", "ru", "/");
  nav.write("guide", "ru", "/guide/");
  nav.write("guide", "en", "/en/guide/", true);
  nav.write("demo", "en", "/en/?demo=1");
  nav.write("archive-3", "en", "/en/", true);
  assert.deepEqual(JSON.parse(JSON.stringify(visits)), [
    { state: { page: "home", lang: "ru" }, url: "/" },
    { state: { page: "guide", lang: "en" }, url: "/en/guide/" },
    { state: { page: "archive-3", lang: "en" }, url: "/en/" },
  ]);
});

test("returning home restores indexing, canonical URLs and language links after a guide or recap", () => {
  const { nav, document, nodes } = navigation();
  for (const [lang, guide, recap] of [
    ["ru", false, null],
    ["en", true, null],
    ["en", false, { username: "private" }],
    ["ru", false, null],
  ]) {
    nav.metadata({ lang, guide, recap });
    const info = pageInfo(lang, guide);
    assert.equal(document.title, info.title);
    assert.equal(nodes["link[rel=canonical]"].href, info.url);
    assert.equal(
      nodes["meta[name=robots]"].content,
      recap ? "noindex,follow" : "index,follow,max-image-preview:large",
    );
    assert.equal(nodes['meta[property="og:locale"]'].content, info.tags["og:locale"]);
    for (const code of ["ru", "en", "x-default"]) {
      assert.equal(
        nodes['link[hreflang="' + code + '"]'].href,
        pageInfo(code === "en" ? "en" : "ru", guide).url,
      );
    }
    assert.deepEqual(
      JSON.parse(nodes['script[type="application/ld+json"]'].textContent),
      info.schema,
    );
  }
});

test("hosted build has complete local assets, query-free sitemap and no private files", (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "recap-site-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  build(dir, true);
  const read = (name) => fs.readFileSync(path.join(dir, name), "utf8");
  assert.equal(read("media/app.js").includes("116648986"), primarySite);
  assert.equal(read("media/app.js").includes("mc.yandex.ru"), primarySite);
  assert.match(read("robots.txt"), /^User-agent: \*\nAllow: \/\n/);
  assert.ok(read("robots.txt").includes("Sitemap: " + root.href + "sitemap.xml"));
  if (primarySite) {
    assert.equal(
      read("google0ab8fe0200bd9d89.html"),
      "google-site-verification: google0ab8fe0200bd9d89.html\n",
    );
    assert.match(read("yandex_d27cc2e0a023254b.html"), /Verification: d27cc2e0a023254b/);
    assert.match(read("BingSiteAuth.xml"), /D485543A7F4EDAB192B2C2F6E025456F/);
    assert.equal(read(indexKey + ".txt"), indexKey);
  }
  assert.ok(read("llms.txt").includes("https://github.com/Addefan/twitch-enhanced-recap"));
  const listed = [...read("sitemap.xml").matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]);
  assert.deepEqual(listed, pages);
  assert.equal(listed.length, 4);
  for (const url of listed) {
    assert.doesNotMatch(url, /[?#]/);
    const file = url.slice(root.href.length) + "index.html";
    const html = read(file);
    assert.equal(html.includes("https://mc.yandex.ru/metrika/tag.js"), primarySite);
    assert.equal(html.includes("https://mc.yandex.com"), primarySite);
    assert.doesNotMatch(html, /script-src [^;]*'unsafe-inline'/);
    assert.match(html, /<script src="[^"]*media\/app\.js/);
    for (const dest of ["home", "demo", ...(file.includes("guide/") ? [] : ["guide"])]) {
      assert.ok(html.includes('data-page="' + dest + '"'));
    }
    for (const [, ref] of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
      const resolved = new URL(ref, url);
      if (resolved.origin !== root.origin) continue;
      assert.ok(resolved.href.startsWith(root.href));
      assert.ok(fs.existsSync(path.join(dir, resolved.pathname.slice(root.pathname.length))), ref);
    }
    assert.doesNotMatch(html, /justinfan12345|window\.RECAP_DEMO|<script src="https?:/);
  }
  assert.doesNotMatch(
    read("media/app.js"),
    /(?:globalThis|window)\.(RECAP_DEMO|SHEETS|personalArt|personalData)\s*=/,
  );
  for (const name of fs.readdirSync(dir, { recursive: true })) {
    assert.doesNotMatch(name, /\.zip$|\.csv$|profile|demo-data|personal/i);
  }
  for (const lang of ["en", "ru"]) {
    const png = fs.readFileSync(path.join(dir, "recap-" + lang + ".png"));
    assert.equal(png.readUInt32BE(16), 1200);
    assert.equal(png.readUInt32BE(20), 630);
  }
});

test("a fork rebuild excludes all verification files and previous output", (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "recap-fork-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const dest = path.join(dir, "dist");
  function generate(repo, url) {
    execFileSync(
      process.execPath,
      [
        "--input-type=module",
        "-e",
        'import { build } from "./tools/build.js"; build(process.argv[1], true);',
        dest,
      ],
      {
        cwd: path.resolve(import.meta.dirname, ".."),
        env: { ...process.env, GITHUB_REPOSITORY: repo, SITE_URL: url },
        stdio: "inherit",
      },
    );
  }
  const proofs = () =>
    fs
      .readdirSync(dest)
      .filter((name) =>
        /^(?:google.*\.html|yandex_.*\.html|BingSiteAuth\.xml|[a-f0-9]{32}\.txt)$/.test(name),
      );
  generate("Addefan/twitch-enhanced-recap", "https://twitch.addefan.ru/");
  assert.equal(proofs().length, 4);
  generate("someone/fork", "https://example.org/");
  assert.deepEqual(proofs(), []);
  assert.match(fs.readFileSync(path.join(dest, "robots.txt"), "utf8"), /https:\/\/example\.org\//);
  build(dest);
  assert.equal(fs.existsSync(path.join(dest, "media/app.js")), false);
});

test("rebuilds stop before modifying unexpected files or following symlinks", (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "recap-rebuild-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const dest = path.join(dir, "dist");
  build(dest, true);
  const unrelated = path.join(dest, "unrelated.txt");
  fs.writeFileSync(unrelated, "preserve");
  assert.throws(() => build(dest), /unrelated\.txt/);
  assert.equal(fs.readFileSync(unrelated, "utf8"), "preserve");
  assert.ok(fs.existsSync(path.join(dest, "media/app.js")));

  fs.renameSync(unrelated, path.join(dir, "unrelated.txt"));
  const script = path.join(dest, "media/app.js");
  fs.writeFileSync(script, "other app");
  assert.throws(() => build(dest), /Unrecognized media files/);
  assert.equal(fs.readFileSync(script, "utf8"), "other app");

  const link = path.join(dir, "link");
  fs.symlinkSync(dest, link, "junction");
  assert.throws(() => build(link), /Expected a build directory/);
});

test("standalone HTML excludes the Metrica script, counter ID and permissions", () => {
  for (const lang of ["ru", "en"]) {
    for (const guide of [false, true]) {
      assert.doesNotMatch(page(lang, guide), /116648986|mc\.yandex\.|metrika\/tag\.js/);
    }
  }
});

test("IndexNow checks site ownership before submitting exactly the sitemap URLs", async () => {
  if (!searchFiles()[indexKey + ".txt"]) {
    await assert.rejects(
      notify(() => assert.fail("unexpected request for a fork")),
      /original site/,
    );
    return;
  }
  const keyLocation = root.href + indexKey + ".txt";
  let calls = 0;
  const status = await notify(async (url, options) => {
    if (!calls++) {
      assert.equal(url, keyLocation);
      return new Response(searchFiles()[indexKey + ".txt"]);
    }
    assert.equal(url, "https://api.indexnow.org/indexnow");
    assert.equal(options.method, "POST");
    assert.deepEqual(JSON.parse(options.body), {
      host: root.hostname,
      key: indexKey,
      keyLocation,
      urlList: pages,
    });
    return new Response(null, { status: 202 });
  });
  assert.equal(status, 202);
  assert.equal(calls, 2);
});
