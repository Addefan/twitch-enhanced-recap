# Twitch Enhanced Recap 2026

made by [addefan](https://github.com/Addefan)

[Скачать Twitch-Recap.html](https://github.com/Addefan/twitch-enhanced-recap/raw/refs/heads/main/Twitch-Recap.html) · [English](#english)

Сколько часов вы провели у каждого стримера и сколько сообщений написали в его чате? Откройте скачанный HTML в браузере и выберите ZIP с историей Twitch. Вход в Twitch для просмотра итогов не нужен. Интерфейс и карточки для публикации доступны на русском и английском.

## Как получить свои итоги

1. В [настройках безопасности Twitch](https://www.twitch.tv/settings/security) выберите «Загрузить копию ваших персональных данных». Откроется форма «Простой доступ к вашим данным».
2. Отметьте только **«История просмотров и чата»** и нажмите «Далее». Этот пункт включает просмотры прямых эфиров и записей. «История VOD» относится к изменениям записей на вашем канале.
3. Выберите **«Пользовательск.»** и укажите в календаре даты с **1 ноября 2025** по **31 октября 2026** включительно. Если уже запросили архив с запасом, он тоже подойдёт.
4. Нажмите **«Подтвердить»**, затем **«Запросить отчет (1)»**.
5. Скачайте ZIP по ссылке из письма Twitch. Откройте [Twitch-Recap.html](Twitch-Recap.html) и перетащите архив в окно или нажмите «Выбрать ZIP». Распаковывать архив не нужно.
6. Нажмите на даты под ником, чтобы выбрать другой период или исключить записи трансляций. Кнопка со стрелкой вниз открывает карточку. Нажмите **PNG** для скачивания или **Печать / PDF** для печати страницы.

[Инструкция Twitch по экспорту данных](https://help.twitch.tv/s/article/requesting-your-data-from-twitch?language=en_US)

При импорте ZIP загрузка аватаров, обложек и смайликов включена по умолчанию. Браузер передаёт Twitch логины, названия категорий и ID смайликов. Для работы без сетевых запросов снимите галочку **«Загрузить изображения с Twitch»** перед выбором архива. Сам ZIP и тексты чата остаются на устройстве. Если изображение недоступно, появятся инициалы или иллюстрация. После перезагрузки страницы сохраняется только язык.

## Что можно посмотреть

- Нажмите на стримера, чтобы увидеть разбивку на эфиры и записи, процент от общего времени, дни просмотра, дни в чате и любимую категорию.
- В разделе «Все каналы» найдите канал по нику. Сортировка работает по времени, числу сообщений и дням просмотра. В список также входят каналы, где у вас есть сообщения без учтённых просмотров.
- Выберите столбец на графике и посмотрите лидера месяца, длительность просмотров и число сообщений. Для короткого периода до 31 дня показываем отдельные дни.
- Вкладка «Стример» появляется при наличии данных об эфирах за выбранный период. При экспорте только трансляций откроется сразу страница стримера.
- Тире вместо числа означает, что соответствующего файла не было в ZIP.

## Период и подсчёт

Годовой режим использует **1 ноября – 31 октября**. Если события охватывают 300 дней и более, приложение выбирает год с наибольшим пересечением. Для короткого архива оно показывает весь доступный период. В настройках можно выбрать собственные даты. Дни за пределами выгрузки не добавляют активности.

### Методика

- Суммируем положительные значения `minutes_watched_unadjusted` за прямые эфиры и архивные записи. Хайлайты, загрузки и неопределённые режимы исключаем. При одновременном просмотре нескольких каналов сумма может превышать 24 часа за сутки.
- Используем `day` для просмотров и дату из `time` для прочих событий. Если `time` отсутствует, используем `time_utc`. Не пересчитываем даты под часовой пояс компьютера.
- Отбрасываем пустые сообщения. Если есть `msg_id`, считаем каждое сообщение один раз. При нескольких копиях предпочитаем канал, где `id` из `filtered_tags` совпадает с `msg_id`. В старых выгрузках без идентификаторов считаем непустые строки.
- Дни посещения считаем по объединению просмотров, сообщений и открытий страниц. Для смайликов учитываем все позиции из тега `emotes`. Поддерживаются смайлики Twitch, отмеченные в экспорте.
- Длительность эфира оцениваем по приросту накопительного счётчика `minutes_broadcast`. Сброс счётчика или разрыв между записями, который не объясняется приростом счётчика, может означать новый эфир. При пропусках или переподключениях возможна погрешность.
- Проценты у категорий показывают долю вашего времени просмотра. Место среди всех зрителей Twitch и пиковый онлайн из этих файлов определить нельзя.

## Сборка и тесты

В проекте используется Node.js 22. Зависимости для чтения ZIP и CSV уже находятся в `assets/vendor`. Для обычного просмотра сборка не требуется.

```sh
node tools/build.js
node --test tests/*.test.js
```

Скрипт собирает `Twitch-Recap.html` из шаблона `tools/page.html` и файлов в `assets/`. Тесты используют вымышленные данные. Храните личные архивы и карточки с итогами вне репозитория.

Оформление основано на [Twitch Recap 2025](https://www.twitch.tv/annual-recap/2025) и [Twitch Recap 2024](https://www.twitch.tv/annual-recap/2024). Логотип и декоративные 3D-объекты взяты из публичных материалов Twitch, включая [DieBlue](https://static-cdn.jtvnw.net/twilight-static-assets/DieBlue.png) и [Controller](https://static-cdn.jtvnw.net/c3-vg/recap/common/3D/opt/Controller.png). Использованы Instrument Sans, Inter, JSZip и Papa Parse. Неофициальный фанатский проект.

## English

[Download Twitch-Recap.html](https://github.com/Addefan/twitch-enhanced-recap/raw/refs/heads/main/Twitch-Recap.html) and open it in your browser. This unofficial recap shows hours watched and messages sent for each channel. You can switch between Russian and English and export your recap as a PNG or PDF.

1. Open [Security and Privacy on Twitch](https://www.twitch.tv/settings/security) and select **Download a Copy of Your Personal Data** to open **Your Data at Your Fingertips**.
2. Check only **Viewing and Chat History** and click **Next**. This includes live streams and VODs you watched. **VOD History** tracks changes to recordings on your own channel.
3. Choose **Custom** and use the calendar to select **November 1, 2025** through **October 31, 2026**. An export that includes extra days also works.
4. Click **Confirm**, then **Request Report (1)**.
5. Download the ZIP from the Twitch email. Open [Twitch-Recap.html](Twitch-Recap.html), choose **EN** and drop the ZIP into the page without extracting it.

**Load images from Twitch** is checked by default. Your browser sends logins, category names and emote IDs to Twitch to load artwork. Uncheck it before importing the ZIP to work offline. The ZIP and chat messages stay on your device.

Click a channel for its breakdown. Use **All channels** to search and sort, or select the dates below your name to change the range. Download the current view as a PNG or use Print / PDF.
