import { escapeHtml, external } from "./markup.js";

function frequentlyAsked(t, privacy) {
  const questions = [
    [
      "channels",
      t("Сколько часов я смотрел каждого стримера?", "How many hours did I watch each streamer?"),
      t(
        "Откройте «Все каналы» и найдите стримера по нику. В карточке канала видно, сколько " +
          "времени вы смотрели прямые эфиры и записи и сколько сообщений отправили. Нажмите на " +
          "аватарку, чтобы открыть карточку.",
        "Open All channels and search for a streamer by name. Select their avatar to see your " +
          "live and recorded watch time separately, along with the number of messages you sent in " +
          "their chat.",
      ),
    ],
    [
      "years",
      t("Можно ли посмотреть итоги прошлых лет?", "Can I see a recap for a previous year?"),
      t(
        "Да, если в архиве есть активность за этот период. Нажмите на даты под ником и выберите " +
          "год. Например, для итогов 2025 года нужны данные с 1 ноября 2024 года по 31 октября " +
          "2025 года. Для календарного года выберите свой период с 1 января по 31 декабря.",
        "Yes, if your archive includes activity for that period. Click the dates below your " +
          "name and choose a year. For example, the 2025 recap covers November 1, 2024 through " +
          "October 31, 2025. For a calendar year, choose a custom range from January 1 through " +
          "December 31.",
      ),
    ],
    [
      "days",
      t(
        "Почему дней просмотра больше, чем дней в чате?",
        "Why do my days watched and days in chat differ?",
      ),
      t(
        "День просмотра засчитывается, если вы смотрели эфир или запись. День в чате " +
          "засчитывается, если вы отправили сообщение. Даже минута записи в выходной стримера " +
          "продлевает серию просмотров. Чтобы увидеть только прямые эфиры, снимите галочку " +
          "«Учитывать записи трансляций» в настройках.",
        "A day counts as watched if you watched a live stream or a recording. A chat day counts " +
          "when you sent a message. Even one minute of a recording on a streamer’s day off " +
          "extends your watch streak. Turn off “Include archived broadcasts” in Settings to count " +
          "only live streams.",
      ),
    ],
    [
      "hours",
      t("Откуда больше 24 часов просмотра за день?", "How can I have more than 24 hours in a day?"),
      t(
        "Время суммируется по каналам. Если вы час смотрели два стрима одновременно, в итогах " +
          "будет два часа просмотра.",
        "Watch time adds up across channels. If you watched two streams at the same time for " +
          "one hour, your recap counts two hours.",
      ),
    ],
    [
      "privacy",
      t("Кто видит мой архив Twitch?", "Who can see my Twitch archive?"),
      t(
        "Браузер обрабатывает ZIP на вашем устройстве. Архив и текст сообщений остаются у вас. " +
          "По умолчанию браузер запрашивает у Twitch аватарки, обложки и смайлики, передавая " +
          "логины, названия категорий и ID смайликов. Чтобы пропустить эти запросы, снимите " +
          "галочку «Загрузить изображения с Twitch» перед открытием архива.",
        "Your browser reads the ZIP on your device. Your archive and message text stay there. " +
          "By default, the browser sends Twitch logins, category names and emote IDs to load " +
          "artwork. Uncheck “Load images from Twitch” before opening your archive to skip these " +
          "requests.",
      ),
    ],
    [
      "streamer",
      t("Где посмотреть статистику своих эфиров?", "Where can I see my own streaming stats?"),
      t(
        "Если за выбранный период есть данные о ваших эфирах, откройте вкладку «Стример». " +
          "Там вы увидите время в эфире, категории и самый длинный стрим. Если в архиве нет " +
          "файлов просмотров и чата, итоги стримера откроются сразу.",
        "If you streamed during the selected period, open the Streamer tab to see your time live, " +
          "categories and longest stream. If your export has broadcast data but no watch or " +
          "chat files, the streamer recap opens automatically.",
      ),
    ],
  ];
  return questions
    .map(
      ([id, title, answer]) => `<article id="${id}">
    <h3><a href="#${id}">${title}</a></h3>
    <p>${answer}${id === "privacy" && privacy ? " " + privacy.link : ""}</p>
  </article>`,
    )
    .join("\n");
}

// The guide and archive dialog must use the same labels as Twitch's export form.
export function exportSteps(t, uploader) {
  const control = (name) => `<b>${t("«" + name + "»", name)}</b>`;
  const settings = t("настройки безопасности Twitch", "Security and Privacy on Twitch");
  const download = t(
    "Загрузить копию ваших персональных данных",
    "Download a Copy of Your Personal Data",
  );
  const security = `<a href="https://www.twitch.tv/settings/security" ${external}>${settings}</a>`;
  const history = t("История просмотров и чата", "Viewing and Chat History");
  const request = t("Запросить отчет (1)", "Request Report (1)");
  const steps = [
    [t("Откройте", "Open"), security, t("и выберите", "and select"), control(download) + "."],
    [
      t("Отметьте только", "Check only"),
      control(history),
      t("и нажмите", "and click"),
      control(t("Далее", "Next")) + ".",
      t("Просмотры записей уже входят в этот пункт.", "This includes VOD viewing activity."),
    ],
    [
      t("Выберите", "Choose"),
      control(t("Пользовательск.", "Custom")) + ".",
      t("Для итогов за год укажите период с", "For an annual recap, select"),
      `<b>${t("1 ноября", "November 1")}</b>`,
      t("предыдущего года по", "of the previous year through"),
      `<b>${t("31 октября", "October 31")}</b>`,
      t(
        "выбранного года. Можно включить сразу несколько лет.",
        "of the recap year. One export can cover several years.",
      ),
    ],
    [
      t("Нажмите", "Click"),
      control(t("Подтвердить", "Confirm")) + ",",
      t("затем", "then"),
      control(request) + ".",
    ],
    [
      t(
        "Скачайте ZIP по ссылке из письма Twitch. Нажмите",
        "Download the ZIP from the Twitch email. Click",
      ),
      control(uploader),
      t("и выберите файл без распаковки.", "and select the ZIP without unzipping it."),
    ],
  ];
  return `<ol>${steps.map((parts) => `<li>${parts.join(" ")}</li>`).join("\n")}</ol>`;
}

export function guide(t, layout) {
  const { header, uploader, homeUrl, demoUrl, credit } = layout;
  const app = t("Открыть итоги", "Open your recap");
  const home = escapeHtml(homeUrl());
  const demo = escapeHtml(demoUrl());
  const intro = t(
    "Twitch Enhanced Recap показывает часы просмотра и сообщения по каждому каналу. Пока ждёте архив,",
    "Twitch Enhanced Recap shows watch time and chat messages for each channel. While you wait for your export,",
  );
  const tryDemo = t("посмотрите демо", "try the demo");
  return `${header()}
    <main>
      <h1>${t("Как посмотреть статистику Twitch", "How to see your Twitch stats")}</h1>
      <p>${intro} <a data-page="demo" href="${demo}">${tryDemo}</a>.</p>
      <section id="archive" class="paper">
        <h2>${t("Как скачать архив Twitch", "How to download your Twitch archive")}</h2>
        ${exportSteps(t, uploader)}
        <a class="primary" data-page="home" href="${home}">${app}</a>
      </section>
      <section class="paper">
        <h2>${t("Вопросы и ответы", "Frequently asked questions")}</h2>
        ${frequentlyAsked(t, layout.privacy)}
      </section>
    </main>
    <footer>
      <a class="white" data-page="home" href="${home}">${app}</a>
      ${credit}
      ${layout.privacy?.notice || ""}
    </footer>`;
}

export function calculationNotes(recap, t, dates) {
  const paragraphs = [
    dates,
    recap.chatActivity &&
      t(
        "Для графика чата и рекорда за час берём столбец с большим числом отметок времени. " +
          "При равенстве выбираем <code>time_utc</code>. Его переводим в ваш часовой пояс, " +
          "а <code>time</code> используем как есть. Самые активные три часа могут пересекать полночь.",
        "The chat chart and hourly record use the column with more valid timestamps. Ties " +
          "favor <code>time_utc</code>, converted to your local time. We use <code>time</code> " +
          "as recorded. The busiest three hours can cross midnight.",
      ),
    t(
      "Границы включены. Берём даты из столбцов <code>day</code> и <code>time</code> без " +
        "перевода в другой часовой пояс. Для годовых итогов считаем с 1 ноября по 31 октября.",
      "Both dates count. We use the <code>day</code> and <code>time</code> columns as " +
        "exported, without converting time zones. The annual view covers November 1 through " +
        "October 31.",
    ),
    t(
      "Суммируем минуты прямых эфиров и, если отмечено в настройках, их записей. " +
        "Одновременные просмотры складываются. Вверху округляем до целых часов.",
      "We sum minutes of live streams and optional archived broadcasts. Simultaneous streams " +
        "count separately. The headline rounds to whole hours.",
    ),
    t(
      "Считаем непустые сообщения один раз по <code>msg_id</code>, а без ID — по одному за " +
        "каждую строку. При дублях берём канал, " +
        "где <code>id</code> в тегах совпадает с <code>msg_id</code>. День засчитывается за " +
        "просмотр, чат или открытие страницы. Прочерк означает, что в архиве нет нужного файла.",
      "Each nonempty message counts once per <code>msg_id</code>. We count each nonempty " +
        "row without an ID separately. For duplicates we prefer " +
        "the channel where the tag <code>id</code> matches <code>msg_id</code>. Watching, " +
        "chatting or opening a page counts as a visit. A dash means that file is missing.",
    ),
    recap.broadcaster &&
      t(
        "Длительность эфира оцениваем по приросту счётчика <code>minutes_broadcast</code>. " +
          "Сброс счётчика или длинный перерыв считаем началом нового эфира.",
        "We estimate time live from increments in <code>minutes_broadcast</code>. Counter " +
          "resets and long gaps mark new streams.",
      ),
  ];
  return paragraphs
    .filter(Boolean)
    .map((text) => `<p>${text}</p>`)
    .join("\n");
}
