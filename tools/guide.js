// The same export steps appear in the app dialog and in the public guide.
module.exports=function guide(view,logo,source) {
  const {t}=view;
  const en=t(false,true);
  const title=t('Как посмотреть статистику Twitch','How to see your Twitch stats');
  const app=t('Открыть итоги','Open your recap');
  const questions=[
    ['channels',t('Сколько часов я смотрел каждого стримера?','How many hours did I watch each streamer?'),
     t('Откройте «Все каналы» и найдите стримера по нику. В карточке канала видно, сколько времени вы смотрели прямые эфиры и записи и сколько сообщений отправили. Нажмите на аватарку, чтобы открыть карточку.',
       'Open All channels and search for a streamer by name. Select their avatar to see your live and recorded watch time separately, along with the number of messages you sent in their chat.')],
    ['years',t('Можно ли посмотреть итоги прошлых лет?','Can I see a recap for a previous year?'),
     t('Да, если в архиве есть активность за этот период. Нажмите на даты под ником и выберите год. Например, для итогов 2025 года нужны данные с 1 ноября 2024 года по 31 октября 2025 года. Для календарного года выберите свой период с 1 января по 31 декабря.',
       'Yes, if your archive includes activity for that period. Click the dates below your name and choose a year. For example, the 2025 recap covers November 1, 2024 through October 31, 2025. For a calendar year, choose a custom range from January 1 through December 31.')],
    ['days',t('Почему дней просмотра больше, чем дней в чате?','Why do my days watched and days in chat differ?'),
     t('День просмотра засчитывается, если вы смотрели эфир или запись. День в чате засчитывается, если вы отправили сообщение. Даже минута записи в выходной стримера продлевает серию просмотров. Чтобы увидеть только прямые эфиры, снимите галочку «Учитывать записи трансляций» в настройках.',
       'A day counts as watched if you watched a live stream or a recording. A chat day counts when you sent a message. Even one minute of a recording on a streamer’s day off extends your watch streak. Turn off “Include archived broadcasts” in Settings to count only live streams.')],
    ['hours',t('Откуда больше 24 часов просмотра за день?','How can I have more than 24 hours in a day?'),
     t('Время суммируется по каналам. Если вы час смотрели два стрима одновременно, в итогах будет два часа просмотра.',
       'Watch time adds up across channels. If you watched two streams at the same time for one hour, your recap counts two hours.')],
    ['privacy',t('Кто видит мой архив Twitch?','Who can see my Twitch archive?'),
     t('Браузер обрабатывает ZIP на вашем устройстве. Архив и текст сообщений остаются у вас. По умолчанию браузер запрашивает у Twitch аватарки, обложки и смайлики, передавая логины, названия категорий и ID смайликов. Чтобы пропустить эти запросы, снимите галочку «Загрузить изображения с Twitch» перед открытием архива.',
       'Your browser reads the ZIP on your device. Your archive and message text stay there. By default, the browser sends Twitch logins, category names and emote IDs to load artwork. Uncheck “Load images from Twitch” before opening your archive to skip these requests.')],
    ['streamer',t('Где посмотреть статистику своих эфиров?','Where can I see my own streaming stats?'),
     t('Если в архиве есть данные о ваших трансляциях за выбранный период, появится вкладка «Стример». В ней можно посмотреть время в эфире, категории и длительность самого длинного стрима.',
       'The Streamer tab appears if your archive has broadcast data for the selected period. It shows your time live, streamed categories and longest stream.')]
  ];
  return `<div class="scene welcome manual">
    <header>
      ${view.brand('../',logo)}
      ${view.languageSwitch(en?'../../guide/':'../en/guide/')}
    </header>
    <main>
      <h1>${title}</h1>
      <p>${t('Twitch Enhanced Recap показывает часы просмотра и сообщения по каждому каналу. Пока ждёте архив,','Twitch Enhanced Recap shows watch time and chat messages for each channel. While you wait for your export,')} <a href="../?demo=1">${t('посмотрите демо','try the demo')}</a>.</p>
      <section id="archive" class="paper"><h2>${t('Как скачать архив Twitch','How to download your Twitch archive')}</h2>
        ${view.exportSteps()}<a class="primary" href="../">${app}</a>
      </section>
      <section class="paper"><h2>${t('Вопросы и ответы','Frequently asked questions')}</h2>
        ${questions.map(([id,q,a])=>`<article id="${id}"><h3><a href="#${id}">${q}</a></h3><p>${a}</p></article>`).join('\n')}
      </section>
    </main>
    <footer><a class="white" href="../">${app}</a>${view.credit}</footer>
  </div>
  <dialog aria-labelledby="modal-title" data-panel="license"><form method="dialog">${view.pop('license')}</form></dialog>`;
};
