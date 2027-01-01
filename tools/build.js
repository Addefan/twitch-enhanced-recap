// The same four pages work as static HTML and as navigable views in the browser.
import fs from "node:fs";
import path from "node:path";
import { buildSync } from "esbuild";

import { createView } from "../assets/js/render.js";
import { isMain } from "./cli.js";
import { languages, metadata, pageInfo, primarySite, searchFiles } from "./site.js";

const root = path.resolve(import.meta.dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file));
const image = (file) => "data:image/png;base64," + read(file).toString("base64");
const artwork = ["twitch", "controller", "dice", "glasses", "heart", "crown", "keyboard", "live"];
const { GITHUB_REPOSITORY: repo = "", GITHUB_SHA: sha = "" } = process.env;
const version = /^[a-f0-9]{40}$/.test(sha) ? "?v=" + sha.slice(0, 12) : "";
const source =
  version && /^[\w-]+\/[\w.-]+$/.test(repo)
    ? `https://github.com/${repo}/tree/${sha}`
    : "https://github.com/Addefan/twitch-enhanced-recap";

const template = read("tools/page.html")
  .toString()
  .replace(/\.\.\/(assets\/art\/favicon-\d+\.png)/g, (_, file) => image(file));
const fontLicense = read("assets/fonts/OFL.txt");
const license = read("LICENSE").toString();
const pages = Object.fromEntries(
  languages.map((lang) => [lang, { home: pageInfo(lang, false), guide: pageInfo(lang, true) }]),
);

const bundles = new Map();

function compileAssets(hosted) {
  const counter = hosted && primarySite ? 116648986 : null;
  if (bundles.has(counter)) return bundles.get(counter);
  const { outputFiles } = buildSync({
    absWorkingDir: root,
    entryPoints: { app: "assets/js/app.js", site: "assets/css/style.css" },
    bundle: true,
    outdir: "media",
    write: false,
    charset: "utf8",
    target: "es2022",
    define: { "import.meta.metrika": JSON.stringify(counter) },
    loader: { ".woff2": "dataurl" },
    minify: true,
    legalComments: "inline",
  });
  const assets = Object.fromEntries(
    outputFiles.map((file) => [path.basename(file.path), file.text]),
  );
  bundles.set(counter, assets);
  return assets;
}

// A local file cannot load ES modules from disk. Both builds use the same bundled script.
function browserScript(hosted) {
  const art = hosted
    ? `Object.fromEntries(${JSON.stringify(artwork)}.map(name =>
        [name, new URL(name + ".png", document.currentScript.src).href]))`
    : JSON.stringify(
        Object.fromEntries(artwork.map((name) => [name, image(`assets/art/${name}.png`)])),
      );
  return [
    `globalThis.ART = ${art};`,
    `globalThis.RECAP_SOURCE = ${JSON.stringify(source)};`,
    `globalThis.RECAP_PAGES = ${JSON.stringify(pages)};`,
    compileAssets(hosted)["app.js"],
  ].join("\n");
}

function contentPolicy(hosted) {
  const local = hosted ? "'self' " : "";
  const analytics = hosted && primarySite;
  const tag = analytics ? " https://mc.yandex.ru/metrika/tag.js" : "";
  const reports = analytics ? " https://mc.yandex.ru https://mc.yandex.com" : "";
  return [
    "default-src 'none'",
    hosted ? "script-src 'self'" + tag : "script-src 'unsafe-inline'",
    "font-src data:",
    "style-src " + local + "'unsafe-inline'",
    "img-src " + local + "data: blob: https://static-cdn.jtvnw.net" + reports,
    "connect-src https://gql.twitch.tv" + reports,
  ].join("; ");
}

function pageAssets(base, hosted) {
  if (hosted) {
    return {
      styles: `<link rel="stylesheet" href="${base}site.css${version}">`,
      scripts: `<script src="${base}app.js${version}"></script>`,
    };
  }
  const script = browserScript(false).replace(/<\/script/gi, "<\\/script");
  return {
    styles: `<style>${compileAssets(false)["site.css"]}</style>`,
    scripts: `<script>\n${script}\n</script>`,
  };
}

export function page(lang, guide = false, hosted = false) {
  const view = createView({ lang, guide, web: true, importArt: true, source });
  const base = (guide ? "../" : "") + (lang === "en" ? "../" : "") + "media/";
  const { styles, scripts } = pageAssets(base, hosted);
  const fallback = view.t(
    "Чтобы открыть архив, включите JavaScript.",
    "Enable JavaScript to open an archive.",
  );
  const landing = view
    .page()
    .replace(/data-art="(\w+)"/g, (attr, name) => {
      if (!hosted && name !== "twitch") return attr;
      const src = hosted ? base + name + ".png" : image(`assets/art/${name}.png`);
      return `${attr} src="${src}"`;
    })
    .replace(
      '<div class="filebox">',
      `<noscript><p>${fallback}</p></noscript><div class="filebox">`,
    );

  // Replacement functions keep dollar signs in scripts and embedded assets literal.
  const html = template
    .replace("{{policy}}", contentPolicy(hosted))
    .replace("{{lang}}", lang)
    .replace("<!-- metadata -->", () => metadata(lang, guide))
    .replace("<!-- styles -->", () => styles)
    .replace("<!-- license -->", () => license)
    .replace("<!-- scripts -->", () => scripts)
    .replace("<!-- landing -->", () => landing);
  return `${html}\n<!-- Instrument Sans license\n${fontLicense}\n-->\n`;
}

export function build(dest, hosted = false) {
  function write(name, data) {
    const file = path.join(dest, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, data);
  }

  if (hosted) {
    write("media/site.css", compileAssets(true)["site.css"]);
    write("media/app.js", browserScript(true));
    for (const name of artwork) write(`media/${name}.png`, read(`assets/art/${name}.png`));
  }
  for (const lang of languages) {
    const dir = lang === "en" ? "en/" : "";
    write(dir + "index.html", page(lang, false, hosted));
    write(dir + "guide/index.html", page(lang, true, hosted));
    write(`recap-${lang}.png`, read(`assets/social/recap-${lang}.png`));
  }
  for (const [name, content] of Object.entries(searchFiles())) write(name, content);
}

if (isMain(import.meta)) {
  build(path.join(root, "dist"), process.argv.includes("--pages"));
}
