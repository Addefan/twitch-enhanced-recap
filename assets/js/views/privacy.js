import { icon } from "./markup.js";

export function privacyControls(t, analytics) {
  const title = t("Конфиденциальность", "Privacy");
  const link = `<button class="privacy-link" data-act="privacy">${title}</button>`;
  const notice = analytics.showNotice
    ? `<aside class="analytics-notice" aria-label="${title}">
        <span>${t(
          "Яндекс Метрика использует cookie для подсчёта визитов.",
          "Yandex Metrica uses cookies to count visits.",
        )}
          <button class="privacy-link" data-act="privacy">${t("Настроить", "Settings")}</button>
        </span>
        <button class="dismiss" data-act="dismiss-notice" aria-label="${t("Закрыть", "Dismiss")}">
          ${icon("close")}
        </button>
      </aside>`
    : "";

  function settings() {
    const data = t(
      "Яндекс Метрика использует cookie, чтобы отличать новые визиты от повторных. " +
        "Она получает сведения о браузере и устройстве, домен источника перехода, просмотры " +
        "публичных страниц и события, например открытие демо, обработку архива и экспорт PNG.",
      "Yandex Metrica uses cookies to recognize returning visitors. It receives browser and device " +
        "information, the referring domain, public page views and events such as opening the demo, " +
        "processing an archive or exporting a PNG.",
    );
    const archive = t(
      "Сайт не передаёт Метрике ваш ник, содержимое архива и личную статистику. Вебвизор выключен.",
      "The site keeps your username, archive contents and personal stats out of Metrica. " +
        "Session Replay is off.",
    );
    return `<p>${data}</p><p>${archive}</p>
      <label class="opt-in">
        <input type="checkbox" id="analytics" ${analytics.enabled ? "checked" : ""}>
        <span>${t("Разрешить Яндекс Метрику", "Allow Yandex Metrica")}
          <small>${t(
            "Браузер запомнит выбор, если разрешено хранение данных.",
            "Your browser remembers this choice if storage is allowed.",
          )}</small>
        </span>
      </label>`;
  }

  return { title, notice, link, settings };
}
