import { hourRange } from "./format.js";
import { escapeHtml, label } from "./markup.js";

function zoneName(timeZone, locale) {
  const format = new Intl.DateTimeFormat(locale, { timeZone, timeZoneName: "shortGeneric" });
  return format.formatToParts().find((part) => part.type === "timeZoneName")?.value || timeZone;
}

export function createChartViews(state, format, { channelLink }) {
  const { t, month, day, duration, chats, num, locale } = format;
  const { recap } = state;
  const monthly = recap?.windowDays > 31;
  const series = monthly ? recap.monthly : recap?.daily;
  const activity = recap?.chatActivity;
  const weekdays = t(
    ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"],
    ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
  );

  function barLabel(point) {
    return monthly ? month(point.key) + " " + point.key.slice(0, 4) : day(point.date);
  }

  function tick(point) {
    if (!monthly) return point.date.slice(-2);
    const year = series.length > 12 ? " " + point.key.slice(2, 4) : "";
    return month(point.key, true) + year;
  }

  function totals(point) {
    const values = [];
    if (recap.available.watch) values.push(duration(point.minutes));
    if (recap.available.chat) values.push(chats(point.chats));
    return values.join(" · ");
  }

  function pointDetails(index) {
    const point = series[index];
    const summary = `<strong>${barLabel(point)}</strong> ${totals(point)}`;
    if (!point.leader) return summary;
    const caption = t("Больше всего смотрели", "Most watched");
    const link = channelLink(point.leader);
    return `${summary}<div>${caption} <b>${link}</b> · ${duration(point.leaderMinutes)}</div>`;
  }

  function rhythm() {
    const { metric, index } = state;
    const max = Math.max(1, ...series.map((point) => point[metric]));
    const printColumns = monthly ? Math.min(12, series.length) : series.length;
    const title = monthly ? t("По месяцам", "Month by month") : t("По дням", "Day by day");
    const toggle = recap.available.watch && recap.available.chat;
    const bars = series.map((point, position) => {
      const description = barLabel(point) + " · " + totals(point);
      return `<button data-point="${position}" aria-label="${description}" aria-pressed="${index === position}">
        <span style="--bar:${(100 * point[metric]) / max}%"></span>
        <small>${tick(point)}</small>
      </button>`;
    });

    return `<section class="paper rhythm">
      ${label(title)}
      <div class="segment switch" ${toggle ? "" : "hidden"}>
        <button data-act="minutes" aria-pressed="${metric === "minutes"}">${t("Просмотры", "Watch time")}</button>
        <button data-act="chats" aria-pressed="${metric === "chats"}">${t("Чат", "Chat")}</button>
      </div>
      <div class="plot"><div class="bars" style="--print-columns:${printColumns}">${bars.join("")}</div></div>
      <div class="month" aria-live="polite">${pointDetails(index)}</div>
    </section>`;
  }

  function slotLabel(index) {
    const weekday = weekdays[Math.floor(index / 24)];
    return `${weekday}, ${hourRange(index % 24)} · ${chats(activity.cells[index].count)}`;
  }

  function slotDetails(index) {
    const { leader } = activity.cells[index];
    const caption = t("Больше всего у", "Most sent in");
    const top = leader.key
      ? `${caption} <b>${channelLink(leader.key)}</b> · ${num(leader.value)}`
      : "&nbsp;";
    return `<strong>${slotLabel(index)}</strong><small>${top}</small>`;
  }

  function heatmap(selected) {
    const { cells, peak } = activity;
    const max = cells[peak].count;
    const days = weekdays.map((name, i) => `<span style="--x:1;--y:${i + 2}">${name}</span>`);
    const hours = Array.from(
      { length: 24 },
      (_, i) =>
        `<span class="hour" style="--x:${i + 2};--y:1">${String(i).padStart(2, "0")}</span>`,
    );
    const slots = cells.map(({ count }, i) => {
      const shade = Math.ceil(6 * Math.sqrt(count / max));
      const position = `--x:${(i % 24) + 2};--y:${Math.floor(i / 24) + 2}`;
      return `<button class="shade-${shade}" data-slot="${i}" style="${position}"
        aria-label="${slotLabel(i)}" aria-pressed="${i === selected}" tabindex="${i === selected ? 0 : -1}"></button>`;
    });
    return [...days, ...hours, ...slots].join("");
  }

  function timeSource() {
    const { zone, total } = activity;
    const name = zone ? escapeHtml(zoneName(zone, locale)) : t("Время из архива", "Export time");
    if (total === recap.chatsSent) return name;
    const caption = t("С отметкой времени", "Timestamped");
    return `${name} · ${caption} ${num(total)} / ${num(recap.chatsSent)}`;
  }

  function chatClock() {
    if (!activity) return "";
    const { prime, peak, total } = activity;
    const selected = state.slot ?? peak;
    const title = t("Чат по часам", "Chat activity by hour");
    const legend = Array.from({ length: 7 }, (_, i) => `<i class="shade-${i}"></i>`).join("");
    return `<section class="paper chat-clock">
      ${label(title)}
      <div class="clock-layout">
        <div class="prime-time">
          <span>${t("Самые активные три часа", "Busiest three hours")}</span>
          <strong>${hourRange(prime.hour, 3)}</strong>
          <div>${chats(prime.count)} · ${num((100 * prime.count) / total)}%</div>
          <small>${timeSource()}</small>
        </div>
        <div class="clock-chart">
          <div class="heatmap" role="group" aria-label="${title}">${heatmap(selected)}</div>
          <div class="clock-base">
            <div class="slot-details" aria-live="polite">${slotDetails(selected)}</div>
            <div class="scale" aria-hidden="true">${t("Меньше", "Less")}${legend}${t("Больше", "More")}</div>
          </div>
        </div>
      </div>
    </section>`;
  }

  return { rhythm, pointDetails, chatClock, slotDetails };
}
