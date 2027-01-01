import { makePoster } from "../poster.js";

function filename(state, view) {
  const prefix = state.demo ? "Twitch-Demo" : "Twitch";
  const title = view.title.replace(" ", "-").replace("–", "-");
  return `${prefix}-${title}-${state.tab}-${state.lang}.png`;
}

// Closing the dialog cancels work on outstanding images and releases the generated file.
export function startPreview(modal, state, view) {
  const preview = modal.querySelector("#preview");
  const download = modal.querySelector("#download");
  preview.textContent = view.t("Готовим карточку…", "Drawing your card…");
  download.removeAttribute("href");
  download.removeAttribute("download");
  download.setAttribute("aria-disabled", "true");
  let closed = false;
  let url;
  const cancelled = () => closed || !preview.isConnected;

  async function generate() {
    const canvas = await makePoster(state, view, cancelled);
    if (cancelled()) return;
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
    if (cancelled()) return;
    if (!blob) {
      preview.textContent = view.t("Выберите PDF", "Choose PDF");
      return;
    }
    url = URL.createObjectURL(blob);
    const image = new Image();
    image.src = url;
    image.alt = view.t("Карточка итогов", "Recap card");
    preview.replaceChildren(image);
    download.href = url;
    download.download = filename(state, view);
    download.removeAttribute("aria-disabled");
  }

  generate().catch(() => {
    if (!cancelled()) {
      preview.textContent = view.t(
        "Не удалось создать PNG. Нажмите «Печать», чтобы сохранить PDF.",
        "PNG unavailable. Choose Print to save a PDF.",
      );
    }
  });

  return () => {
    closed = true;
    if (url) URL.revokeObjectURL(url);
  };
}
