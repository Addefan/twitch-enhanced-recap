import { peakIndex } from "../session.js";

const HOURS = 24;
const DAYS = 7;

export function adjacentSlot(index, key, vertical) {
  const horizontalStep = vertical ? HOURS : 1;
  const verticalStep = vertical ? 1 : HOURS;
  const step = {
    ArrowLeft: -horizontalStep,
    ArrowRight: horizontalStep,
    ArrowDown: verticalStep,
    ArrowUp: -verticalStep,
  }[key];
  if (!step) return;
  const next = index + step;
  if (next < 0 || next >= HOURS * DAYS) return index;
  if (Math.abs(step) === 1 && Math.floor(index / HOURS) !== Math.floor(next / HOURS)) return index;
  return next;
}

export function bindCharts(app, current) {
  function selectMetric(metric) {
    const { state, view } = current();
    state.metric = metric;
    state.index = peakIndex(state.recap, metric);
    app.querySelector(".rhythm").outerHTML = view.rhythm();
    app.querySelector(`[data-act="${metric}"]`).focus({ preventScroll: true });
  }

  function selectPoint(index) {
    const { state, view } = current();
    state.index = index;
    const region = app.querySelector(".rhythm");
    region.querySelector(".month").innerHTML = view.pointDetails(index);
    for (const button of region.querySelectorAll("[data-point]")) {
      button.setAttribute("aria-pressed", String(Number(button.dataset.point) === index));
    }
  }

  function showSlot(index) {
    app.querySelector(".slot-details").innerHTML = current().view.slotDetails(index);
  }

  function selectSlot(button) {
    const previous = app.querySelector(".heatmap [aria-pressed=true]");
    previous.tabIndex = -1;
    previous.setAttribute("aria-pressed", "false");
    button.tabIndex = 0;
    button.setAttribute("aria-pressed", "true");
    const { state } = current();
    state.slot = Number(button.dataset.slot);
    showSlot(state.slot);
  }

  app.addEventListener("pointerover", (event) => {
    const { slot } = event.target.dataset;
    if (event.pointerType === "mouse" && slot != null) showSlot(Number(slot));
  });

  app.addEventListener("pointerout", (event) => {
    if (event.target.closest(".heatmap") && !event.relatedTarget?.closest?.(".heatmap")) {
      showSlot(current().state.slot);
    }
  });

  app.addEventListener("keydown", (event) => {
    if (event.target.dataset.slot == null) return;
    const vertical = matchMedia("screen and (max-width:620px)").matches;
    const index = Number(event.target.dataset.slot);
    const next = adjacentSlot(index, event.key, vertical);
    if (next == null) return;
    event.preventDefault();
    if (next === index) return;
    const target = app.querySelector(`[data-slot="${next}"]`);
    selectSlot(target);
    target.focus();
  });

  return { selectMetric, selectPoint, selectSlot };
}
