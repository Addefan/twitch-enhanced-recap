import { diffDays } from "../parse.js";
import { startPreview } from "./export.js";

export function measureScrollbar() {
  const width = window.innerWidth - document.documentElement.clientWidth;
  document.body.style.setProperty("--scrollbar-width", Math.max(0, width) + "px");
}

export function createDialogs({ modal, current, loadArt, applySettings }) {
  const find = (selector) => modal.querySelector(selector);
  let previousFocus;
  let channelRank;
  let listScroll = 0;
  let cancelPreview;

  function close() {
    cancelPreview?.();
    cancelPreview = null;
    if (modal.open) modal.close();
    modal.replaceChildren();
    delete modal.dataset.panel;
    if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true });
    previousFocus = null;
  }

  function showList() {
    find("#rows").innerHTML = current().view.rows();
    find(".channel-list").scrollTop = listScroll;
  }

  function updateDates() {
    const { info } = current().state;
    const mode = find("#window-mode").value;
    const bounds =
      mode === "preview"
        ? { start: info.dataStart, end: info.dataEnd }
        : info.presets.find((preset) => String(preset.year) === mode);
    for (const key of ["start", "end"]) {
      const field = find("#" + key + "-date");
      field.disabled = mode !== "custom";
      if (bounds) field.value = bounds[key];
    }
  }

  function open(type, rank) {
    const { state, view } = current();
    if (!modal.open) {
      previousFocus = document.activeElement;
      // An error dialog can take over the loading overlay's scroll lock.
      if (document.querySelector("#loading").hidden) measureScrollbar();
    }
    const back = modal.dataset.panel === "all";
    if (back) listScroll = find(".channel-list").scrollTop;
    modal.dataset.panel = type;
    channelRank = rank;
    const channel = rank && state.recap.allChannels[rank - 1];
    modal.innerHTML = channel ? view.detail(channel, back) : view.pop(type);
    view.hydrate(modal);

    if (type === "license") {
      find("pre").textContent = document.querySelector("#license-text").textContent;
    }
    if (type === "settings") updateDates();
    if (type === "all") showList();
    if (channel && state.online) {
      loadArt([channel], [{ key: channel.topGameKey, display: channel.topGame }]);
    }

    if (!modal.open) modal.showModal();
    modal.scrollTop = 0;
    (find("[autofocus]") || find(".dismiss")).focus({ preventScroll: true });
    if (type === "save") cancelPreview = startPreview(modal, state, view);
  }

  function openDirectory() {
    const { state } = current();
    state.query = "";
    state.sort = state.recap.minutesWatched ? "minutes" : "chats";
    listScroll = 0;
    open("all");
  }

  function refreshArtwork(images) {
    if (!modal.open) return;
    const { state, view } = current();
    if (modal.dataset.panel === "all") return view.refreshArtwork(modal, images);
    if (modal.dataset.panel === "save") {
      cancelPreview?.();
      cancelPreview = startPreview(modal, state, view);
      return;
    }
    if (modal.dataset.panel !== "detail") return;
    const channel = state.recap.allChannels[channelRank - 1];
    if (!images.channels[channel.key] && !images.games[channel.topGameKey]) return;
    const detail = find(".detail");
    const focused = detail.contains(document.activeElement);
    const name = find("#modal-title a");
    if (name) name.firstChild.textContent = view.channel(channel.key);
    detail.innerHTML = view.detailArt(channel);
    view.hydrate(detail);
    if (focused) detail.querySelector("a")?.focus({ preventScroll: true });
  }

  modal.addEventListener("cancel", (event) => {
    event.preventDefault();
    close();
  });

  modal.addEventListener("click", (event) => {
    if (event.target !== modal) return;
    const { left, top, right, bottom } = modal.getBoundingClientRect();
    const { clientX, clientY } = event;
    if (clientX < left || clientX > right || clientY < top || clientY > bottom) close();
  });

  modal.addEventListener("input", ({ target }) => {
    if (target.id !== "search") return;
    current().state.query = target.value;
    listScroll = 0;
    showList();
  });

  modal.addEventListener("change", ({ target }) => {
    if (target.id === "window-mode") updateDates();
    if (target.id !== "sort") return;
    current().state.sort = target.value;
    listScroll = 0;
    showList();
  });

  modal.addEventListener("submit", (event) => {
    event.preventDefault();
    const { state, view } = current();
    const selected = find("#window-mode").value;
    const official = state.info.presets.some((preset) => String(preset.year) === selected);
    const options = {
      mode: official ? "official" : selected,
      start: find("#start-date").value,
      end: find("#end-date").value,
      includeVods: find("#include-vods")?.checked ?? true,
    };
    if (options.start > options.end || diffDays(options.start, options.end) > 36525) {
      find("#invalid").textContent = view.t(
        "Проверьте начало и конец периода.",
        "Check the start and end dates.",
      );
      return;
    }
    const online = find("#load-images").checked;
    close();
    applySettings(options, online);
    window.scrollTo(0, 0);
  });

  return { open, close, openDirectory, refreshArtwork };
}
