import { createChartViews } from "./views/charts.js";
import { createDialogViews } from "./views/dialogs.js";
import { createFormatters, createSummary } from "./views/format.js";
import { guide } from "./views/guide.js";
import { createLayout } from "./views/layout.js";
import { stage } from "./views/markup.js";
import { createMedia } from "./views/media.js";
import { broadcast, channels, interests, profile, records } from "./views/recap.js";

// Used both at build time for the public HTML and in the browser after navigation.
export function createView(state, analytics) {
  const { recap } = state;
  const format = createFormatters(state.lang);
  const { t } = format;
  const summary = createSummary(state, format);
  const layout = createLayout(state, t, summary.title, analytics);
  const media = createMedia(state, t);
  const charts = createChartViews(state, format, media);
  const dialogs = createDialogViews(state, format, media, summary, layout);
  const sceneClass = "scene " + (!recap ? "welcome" : state.demo ? "demo" : "");

  function statistics() {
    if (state.tab === "streamer") return broadcast(recap, format, media);
    if (!recap.daysVisited) {
      return `<section class="paper blank">
        ${t("За этот период нет активности.", "No activity in this period.")}
        <button class="more" data-act="settings">${t("Выбрать даты", "Change dates")}</button>
      </section>`;
    }
    return [
      channels(state, format, media, summary),
      interests(state, format, media, summary),
      charts.rhythm(),
      charts.chatClock(),
      records(recap, format, media),
    ].join("");
  }

  function pageBody() {
    if (!recap) return layout.header() + layout.landing();
    const intro = profile(state, format, media, summary);
    return `${layout.header()}<main class="content">${intro}${statistics()}</main>${layout.footer()}`;
  }

  function page() {
    if (state.guide) return `<div class="scene welcome manual">${guide(t, layout)}</div>`;
    return `<div class="${sceneClass}">${stage()}<div class="page-body">${pageBody()}</div></div>`;
  }

  return {
    page,
    pageBody,
    sceneClass,
    ...dialogs,
    ...summary,
    ...format,
    rhythm: charts.rhythm,
    pointDetails: charts.pointDetails,
    slotDetails: charts.slotDetails,
    hydrate: media.hydrate,
    channel: media.channel,
    bitmap: media.bitmap,
    draw: media.draw,
    byline: layout.byline,
    homeUrl: layout.homeUrl,
    demoUrl: layout.demoUrl,
    guideUrl: layout.guideUrl,
    languageUrl: layout.languageUrl,
  };
}
