# Twitch Enhanced Recap

[Open your recap](https://twitch.addefan.ru/en/) · [Guide & FAQ](https://twitch.addefan.ru/en/guide/) · [На русском](README.ru.md)

See how much time you spent watching each streamer and how many messages you sent in their chat. One Twitch export can cover several years. Switch between English and Russian, then save a card as a PNG or print the report to PDF.

Waiting for Twitch to send your archive? [Try the interactive demo](https://twitch.addefan.ru/en/?demo=1). Explore viewer and streamer recaps for 2024–2026, open a channel’s stats, change the dates or download a sample card. The channel names are real. All activity is fictional. Loading your archive replaces the demo.

## Get your Twitch archive

1. Open [Security and Privacy on Twitch](https://www.twitch.tv/settings/security) and choose **Download a Copy of Your Personal Data**.
2. Select **Viewing and Chat History** and click **Next**. This includes live streams and recordings you watched. **VOD History** tracks changes to recordings on your own channel.
3. Choose **Custom**. Each recap runs from **November 1 of the previous year through October 31 of the selected year**, inclusive. You can request several years at once.
4. Click **Confirm**, then **Request Report (1)**. Download the ZIP from the link in the Twitch email.
5. Open [Twitch Enhanced Recap](https://twitch.addefan.ru/en/) and click **Load archive** or drop the ZIP onto the page. Leave it zipped.

## Explore your recap

Click the logo to go home. Use your browser’s **Back** button to return to the last recap you opened. The tab keeps it in memory until you reload the page, close the tab or open another archive.

- Use the two color swatches in the header to switch between blue and green (the default) and pink. The choice applies to both tabs and to PNG and PDF exports.
- Click the dates below your name to pick a recap year, the full export or a custom range. A year appears if it has at least one dated event. For partial years, only the activity in your archive counts.
- Click a streamer's avatar or stats to see live and recorded viewing time, days watched, days in chat, your longest viewing streak and the channel’s share of your messages. The top category shows how much of your time on that channel you spent watching it. **All channels** includes channels where you only chatted.
- Click a streamer’s name or a category cover or title to open it on Twitch in a new tab.
- In **Chat activity by hour**, select a weekday and hour to see how many messages you sent and which channel received the most. You can also use the arrow keys. The summary shows your busiest three consecutive hours across the whole period.
- Select a bar to see the leading channel, watch time and messages for that month. Ranges of up to 31 days show daily totals.
- Open **Top emotes** to see how often you used each Twitch emote. Animated emotes play on the page. PNG and PDF exports show still images.
- The **Streamer** tab appears when the selected period includes your own broadcast data. If the watch and chat files are both missing, the streamer recap opens automatically. A dash means the archive lacks a required file.

## Privacy

The page reads the archive in your browser. The ZIP and message text stay on your device. **Load images from Twitch** is on by default. To fetch avatars, covers and emotes, the browser sends Twitch logins, category names and emote IDs. Uncheck the option before importing to skip those requests. If you drop a ZIP on a page without this checkbox, you can choose whether to load images before the import starts.

Yandex Metrica starts by default when you open `twitch.addefan.ru`, including the FAQ. It uses cookies and collects device, browser and traffic information, including the referring domain. The local HTML file and forks run without this counter.

The site sends pageview events only for the home page, FAQ and demo. Personal recaps generate no pageviews. The code sends a fixed set of goal IDs. Metrica can also report its own automatic form event when the settings form is submitted. That event contains the public form path, never archive values. Session replay and link tracking are disabled. Disable automatic goals in the counter settings if you want to keep the reports limited to the listed IDs.

To turn off analytics, open **Privacy** in the footer. Your browser remembers this choice, theme and language when storage is available. The website URL sets the language.

## How totals are calculated

- Archives spanning 300 days or more open on the year with the greatest coverage. Ties favor the most recent year. Shorter archives open on the full export.
- Watch time adds up positive minutes from live streams and archived broadcasts. You can exclude recordings in settings. Simultaneous streams can add up to more than 24 hours per day.
- Each nonempty message counts once per `msg_id`. If copies appear in multiple chats, the row whose tag ID matches the message ID takes priority. Each nonempty row without an ID counts separately, even if other rows have IDs.
- A visit is a day with a view, a chat message or a page open. Dates come directly from the export without conversion to the browser’s time zone.
- The chat chart and hourly record use the column with more valid timestamps. Ties favor `time_utc`. The browser converts `time_utc` to local time and uses `time` as recorded. The selected date range stays the same. The hourly record counts one clock hour on one date. The three-hour total combines all dates and can cross midnight.
- A channel streak counts consecutive days with watch time on the same channel. Multiple views on one day count once.
- Streaming time is estimated from increases in `minutes_broadcast`. For streams crossing midnight, each day gets its share of the elapsed minutes. Missing samples and reconnects can affect the estimate.

## Build and test

Use Node.js 22.12 or later. npm installs the build and code quality tools. The repository includes JSZip and Papa Parse.

```sh
npm ci
npm run check
npm run build
```

Open `dist/index.html` in your browser. Keep personal archives and generated cards outside the repository. The build stops if it finds unexpected files in `dist/`.

Run `npm run test:browser` with Google Chrome and Poppler’s `pdftotext` installed. Set `CHROME_PATH` to use a different Chrome or Chromium executable. Tests generate sample archives locally and intercept external requests.

For hosting, `npm run build:pages` shares scripts, styles and artwork across the Russian and English pages. The build generates the landing pages, guides, search metadata, `robots.txt` and `sitemap.xml`. Set `SITE_URL` to your public HTTPS base URL if you host a copy on a custom domain. Only the original repository and domain receive the Google, Yandex, Bing and IndexNow verification files.

Pull requests to `main` run the checks and build the site. Pushes to `main` also deploy only `dist/` to GitHub Pages. After deployment, the original repository submits the four public URLs to IndexNow. Demo links and personal recaps are excluded.

### Yandex Metrica goals

In the production counter, add a [Conversion goal](https://yandex.ru/support/metrica/en/general/goal-js-event) for each event you want to measure. Match the ID exactly. The site already calls `reachGoal`.

- Demo and export instructions — `demo_open`, `export_guide`
- Archive imports — `archive_loaded`, `archive_error`
- Recap tabs — `viewer_tab`, `streamer_tab`
- Preferences — `theme_change`, `language_change`
- Saving a card — `png_download` records a click on the **PNG** link once the image is ready. `print_open` records opening **Print**. Neither confirms a saved file.

### Working on the code

- `assets/js/app.js` connects navigation and session state to the event handlers in `ui/`.
- `assets/js/stats/` reads the archive and calculates statistics. Both the demo and imported archives use this code.
- `assets/js/views/` renders the pages and dialogs. `assets/js/poster.js` draws the PNG card.
- `assets/css/style.css` lists the stylesheets in cascade order. Responsive rules live with each component. Print rules live in `print.css`.
- `tools/build.js` bundles the JavaScript and CSS with esbuild and renders the public pages before JavaScript runs.

Run `npm run format` to apply Prettier. `npm run check` checks formatting, runs ESLint and runs the Node.js tests.

## License

The original project code and documentation are licensed under the [GNU Affero General Public License, version 3 only](LICENSE) (`AGPL-3.0-only`). Commercial use and private modifications are allowed.

If you distribute a modified version, keep the copyright and license notices, identify your changes and their dates, and provide the corresponding source under AGPLv3. If users interact with your modified version over a network, prominently offer them the corresponding source for that version free of charge.

Click the author’s name in the footer to open the project repository on GitHub. The Twitch Recap logo takes you home. To read the license, right-click the logo or focus it and press Shift+F10. In the license dialog, the author’s name links to the source for the deployed build.

This unofficial project uses the visual style of [Twitch Recap 2025](https://www.twitch.tv/annual-recap/2025), artwork from Twitch and the Instrument Sans and Inter typefaces.
Third-party assets and libraries retain their own terms.
