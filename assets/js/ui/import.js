import JSZip from "../../vendor/jszip.min.js";
import Papa from "../../vendor/papaparse.min.js";
import { parseZip } from "../parse.js";
import { measureScrollbar } from "./dialogs.js";

function nextPaint() {
  return new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
}

function progressMessage(t, percent) {
  if (percent < 12) return t("Открываем архив…", "Opening archive…");
  if (percent < 34) return t("Считаем минуты…", "Counting minutes…");
  if (percent < 64) return t("Считаем сообщения…", "Counting messages…");
  return t("Собираем итоги…", "Building your recap…");
}

export function bindImport({ app, current, dialogs, openArchive, analytics, focusHeading }) {
  const input = document.querySelector("#file-input");
  const loading = document.querySelector("#loading");
  const drop = document.querySelector("#drop");
  const step = loading.querySelector("#loading-step");
  const progress = loading.querySelector("progress");

  async function load(file, online) {
    const { view, revision } = current();
    dialogs.close();
    measureScrollbar();
    app.inert = true;
    loading.hidden = false;

    function report({ pct }) {
      step.textContent = progressMessage(view.t, pct);
      progress.value = pct;
    }

    report({ pct: 0 });
    try {
      await nextPaint();
      const raw = await parseZip(await file.arrayBuffer(), { JSZip, Papa }, report);
      await nextPaint();
      // Ignore a late read when the user has already navigated away.
      if (revision !== current().revision) return;
      dialogs.close();
      openArchive(raw, online);
      analytics?.goal("archive_loaded");
      window.scrollTo(0, 0);
    } catch {
      if (revision === current().revision) {
        analytics?.goal("archive_error");
        dialogs.open("error");
      }
      return;
    } finally {
      loading.hidden = true;
      app.inert = false;
    }
    focusHeading();
  }

  function choose(file) {
    if (!file || !loading.hidden) return;
    const surface = document.querySelector("dialog[open]") || app;
    const option = surface.querySelector("#import-art");
    if (option) return load(file, option.checked);

    // A drop can start anywhere, including the guide, where no image choice is visible.
    dialogs.close();
    dialogs.open("confirm-import");
    const confirm = document.querySelector("#confirm-import");
    const images = document.querySelector("#confirm-art");
    confirm.addEventListener("click", () => load(file, images.checked), { once: true });
  }

  input.addEventListener("change", () => {
    choose(input.files[0]);
    input.value = "";
  });
  window.addEventListener("dragover", (event) => {
    if (!event.dataTransfer.types.includes("Files")) return;
    event.preventDefault();
    drop.hidden = false;
  });
  window.addEventListener("dragleave", (event) => {
    if (!event.relatedTarget) drop.hidden = true;
  });
  window.addEventListener("drop", (event) => {
    event.preventDefault();
    drop.hidden = true;
    choose(event.dataTransfer.files[0]);
  });
  return () => input.click();
}
