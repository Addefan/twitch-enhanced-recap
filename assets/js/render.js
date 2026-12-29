// UI text, formatting and markup. Archive strings are always escaped before use.
window.RecapView = function (state) {
  const r = state.recap, en = state.lang === 'en', stream = state.tab === 'streamer';
  const t = (ru,eng) => en ? eng : ru;
  const esc = value => String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const locale = t('ru-RU','en-US');
  const num = n=>new Intl.NumberFormat(locale,{useGrouping:'always',maximumFractionDigits:1}).format(n);
  const day = (s,year=true) => new Date(s+'T00:00:00Z').toLocaleDateString(locale,{day:'numeric',month:'short',year:year?'numeric':undefined,timeZone:'UTC'}).replace(' г.','').replace('.','').replace('нояб','ноя').replace('сент','сен').replace('февр','фев');
  const month = (s,short=false)=>new Date(s+'-01T00:00:00Z').toLocaleDateString(locale,{month:short?'short':'long',timeZone:'UTC'}).replace('.','').replace(/^./,c=>c.toUpperCase());
  const duration = m => {
    const n=Math.round(m), h=Math.floor(n/60), min=n%60;
    return (h?num(h)+t(' ч','h'):'')+(h&&min?' ':'')+(min||!h?min+t(' мин','m'):'');
  };
  const chatUnit = n => en ? (n===1?'message':'messages') : ['сообщений','сообщение','сообщения'][n%100>=11 && n%100<=14?0:n%10===1?1:n%10>=2 && n%10<=4?2:0];
  const chats = n => num(n)+' '+chatUnit(n);
  const timeLabel = t('Часы просмотра','Hours watched'), msgLabel=t('Сообщения в чате','Chats sent');
  const dates = r ? day(r.window.start)+' – '+day(r.window.end) : '';
  const firstYear=r?.window.start.slice(0,4), lastYear=r?.window.end.slice(0,4);
  const title=!r?'Recap':'Recap '+(r.window.mode==='official'||firstYear===lastYear?lastYear:firstYear+'–'+lastYear);
  const labels = stream ? [t('Время в эфире','Time live'),t('Дни в эфире','Days live'),t('Трансляции','Streams')] : [timeLabel,t('Дни на Twitch','Days visited'),msgLabel];
  const values = !r?[]:stream ? [duration(r.broadcaster.minutes),num(r.broadcaster.days),num(r.broadcaster.sessions.length)] :
    [r.available.watch?num(Math.round(r.hoursWatched)):'—',num(r.daysVisited),r.available.chat?num(r.chatsSent):'—'];
  const paths = {
    play:'<path d="M6 4v16l13-8Z" fill="currentColor"/>',
    external:'<path d="M5 19 19 5M6 5h13v13"/>',
    eye:'<path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
    live:'<circle cx="12" cy="12" r="2" fill="currentColor"/><path d="M7.8 7.8a6 6 0 0 0 0 8.4m8.4 0a6 6 0 0 0 0-8.4M5 5a10 10 0 0 0 0 14m14 0a10 10 0 0 0 0-14"/>',
    upload:'<path d="M12 16V3m-5 5 5-5 5 5M3 15v4a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-4"/>',
    print:'<path d="M6 9V3h12v6M6 17H3V9h18v8h-3M6 14h12v7H6zM17.5 11.5h.5"/>',
    download:'<path d="M12 3v12m-5-5 5 5 5-5M3 16v3a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-3"/>',
    calendar:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7.5 3v4m9-4v4M3 10h18m-13 5h1m4 0h1"/>',
    down:'<path d="m6 9 6 6 6-6"/>', next:'<path d="m9 6 6 6-6 6"/>', close:'<path d="m5 5 14 14m0-14L5 19"/>',
    clock:'<circle cx="12" cy="12" r="9"/><path d="M12 6.7V12l3.5 2"/>',
    chat:'<path d="M5 3.5h14A2.5 2.5 0 0 1 21.5 6v10A2.5 2.5 0 0 1 19 18.5h-7L7 22v-3.5H5A2.5 2.5 0 0 1 2.5 16V6A2.5 2.5 0 0 1 5 3.5Z"/><path d="M8 9h8m-8 4h5"/>',
    search:'<circle cx="10.5" cy="10.5" r="7.5"/><path d="m16 16 5 5"/>',
    back:'<path d="M4 12h16M4 12l7 7M4 12l7-7"/>',
    lock:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 1 1 8 0v3m-4 4v3"/>'
  };
  const icon = key=>`<svg aria-hidden="true" class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${paths[key]}</svg>`;
  const prop = (key,cl=key)=>`<img draggable="false" alt="" class="prop ${cl}" data-art="${key}">`;
  const star = (cl='')=>`<svg class="shine ${cl}" aria-hidden="true" viewBox="0 0 100 100"><path d="M50 0Q52 47 100 50Q53 53 50 100Q47 53 0 50Q47 47 50 0Z" fill="white"/></svg>`;
  const local = !state.demo && r && r.username.toLowerCase()===window.personalArt?.account ? window.personalArt : null;
  const names = state.demo ? state.raw.names : local?.names;
  function channel(key) { return state.images.channels[key]?.displayName || (names && Object.hasOwn(names,key) ? names[key] : key); }
  const external='target="_blank" rel="noopener noreferrer"';
  function channelLink(key,arrow=false,display=channel(key)) {
    const name=esc(display);
    if(!/^[a-z0-9_]+$/i.test(key)) return name;
    return `<a class="twitch-link" href="https://www.twitch.tv/${key}" ${external} title="${t('Открыть канал на Twitch','Open channel on Twitch')}">${name}${arrow?icon('external'):''}</a>`;
  }
  function gameLink(key,name,content,cls='') {
    if(!key) return content;
    // Prefer Twitch's canonical slug. Offline exports only contain the name.
    const slug=state.images.games[key]?.slug || key.normalize('NFKD').replace(/\p{M}/gu,'')
      .replace(/['’]/g,'').replace(/[^\p{L}\p{N}]+/gu,'-').replace(/^-|-$/g,'');
    const path=slug?'category/'+encodeURIComponent(slug):'game/'+encodeURIComponent(name);
    return `<a class="twitch-link ${cls}" href="https://www.twitch.tv/directory/${path}" ${external} title="${t('Открыть категорию на Twitch','Open category on Twitch')}">${content}</a>`;
  }
  function detailButton(s) {
    return `<button type="button" class="open-channel" data-channel="${s.rank}" aria-label="${t('Статистика канала','Channel stats for')} ${esc(channel(s.key))}"></button>`;
  }
  function picture(kind,key) {
    if(state.demo && kind==='channels' && key===r.username.toLowerCase()) return {src:ART.crown};
    const entry = local?.[kind]?.[key];
    if (Array.isArray(entry)) return {src:window.SHEETS[entry[0]], crop:entry.slice(1)};
    const src = kind==='channels' ? state.images.channels[key]?.avatar : kind==='games' ? state.images.games[key]?.boxArt :
      state.online ? RecapParse.emoteUrl(key) : '';
    return src && /^https:\/\/static-cdn\.jtvnw\.net\//.test(src) ? {src}:null;
  }
  function visual(kind,key,name,index=0) {
    const img = picture(kind,key);
    // Let the browser play Twitch's native animation. Only snapshots and
    // cropped sprite sheets belong on a canvas.
    if(kind==='emotes' && img && !img.crop) {
      return `<span class="picture emotes" aria-hidden="true">${prop('heart','emote-fallback')}<img hidden alt="" data-emote="${esc(img.src)}"></span>`;
    }
    if (!img && kind==='games') {
      const item=['controller','dice','glasses','crown','keyboard'][index];
      return '<span class="picture games offline" aria-hidden="true">'+prop(item,'tile')+'</span>';
    }
    const color = [...key].reduce((h,c)=>(h*31+c.codePointAt(0))%360,257);
    return `<span class="picture ${kind}" ${kind==="emotes"&&key==="425618"&&img?.crop?"data-lul":""} style="--h:${color}" aria-hidden="true"><span>${esc(kind==='channels'?name.slice(0,2).toUpperCase():name)}</span>${img?`<canvas data-kind="${kind}" data-key="${esc(key)}"></canvas>`:''}</span>`;
  }
  // Draw subrectangles from the supplied share cards, or a full public CDN image.
  const cache=state.bitmaps;
  function bitmap(src) {
    if (!cache.has(src)) cache.set(src,new Promise(resolve=>{
      const im=new Image();
      if(src.startsWith('https:')) im.crossOrigin='anonymous';
      im.onload=()=>resolve(im); im.onerror=()=>resolve(null); im.src=src;
    }));
    return cache.get(src);
  }
  async function draw(ctx,kind,key,x,y,width,height) {
    const pic=picture(kind,key);
    if (!pic) return false;
    const im=await bitmap(pic.src);
    if(!im) return false;
    const source=pic.crop||[0,0,im.naturalWidth,im.naturalHeight];
    if(kind==='emotes') {
      // Match object-fit: contain in the browser, including legacy Twitch emotes.
      const scale=Math.min(width/source[2],height/source[3]);
      const w=source[2]*scale, h=source[3]*scale;
      ctx.drawImage(im,...source,x+(width-w)/2,y+(height-h)/2,w,h);
    } else ctx.drawImage(im,...source,x,y,width,height);
    return true;
  }
  function hydrate(root) {
    root.querySelectorAll('img[data-art]').forEach(im=>im.src=ART[im.dataset.art]);
    root.querySelectorAll('img[data-emote]').forEach(im=>{
      im.onload=()=>{
        im.previousElementSibling.hidden=true;
        im.hidden=false;
      };
      im.src=im.dataset.emote;
    });
    root.querySelectorAll('canvas[data-kind]').forEach(async canvas=>{
      const {kind,key}=canvas.dataset;
      canvas.width=300; canvas.height=kind==='games'?400:300;
      if(await draw(canvas.getContext('2d'),kind,key,0,0,300,canvas.height)) canvas.previousElementSibling.hidden=true;
      else if(canvas.closest('.detail') && kind==='games') canvas.parentElement.hidden=true;
    });
  }
  const uploader=t('Загрузить архив','Load archive'), save=t('Скачать итоги','Download recap');
  function homeUrl(demo=false) {
    const query=new URLSearchParams();
    if(!state.web) query.set('lang',state.lang);
    if(!state.importArt) query.set('images','0');
    if(window.RECAP_DEMO) query.set('import','1');
    if(demo) query.set('demo','1');
    return (state.guide?'../':state.web?'./':'')+(query.size?'?'+query:'');
  }
  const demoUrl=()=>homeUrl(true);
  const guideUrl=()=>'guide/'+(state.importArt?'':'?images=0');
  function languageUrl(search=state.importArt?'':'?images=0') {
    const path=state.guide?(en?'../../guide/':'../en/guide/'):(en?'../':'en/');
    return path+search;
  }
  const demoLink=()=>`<a class="choose demo-link" data-page="demo" href="${esc(demoUrl())}">${icon('play')}${t('Посмотреть демо','View demo')}</a>`;
  const author='addefan', byline='made by '+author;
  const source=window.RECAP_SOURCE || 'https://github.com/Addefan/twitch-enhanced-recap';
  const repository=source.replace(/\/tree\/[a-f0-9]{40}$/i,'');
  const sourceLabel=t('Исходный код на GitHub','Source code on GitHub');
  const authorLink=url=>`<a class="author" href="${esc(url)}" ${external} title="${sourceLabel}" aria-label="${author} · ${sourceLabel}">${author}</a>`;
  const credit=`<small>${t('Неофициальный проект от','Unofficial fan project by')} ${authorLink(repository)} · #TwitchRecap</small>`;
  function languageSwitch(href) {
    const label=en?'Переключить на русский':'Switch to English';
    const names=`<span lang="ru" ${en?'':'aria-current="true"'}>RU</span><span lang="en" ${en?'aria-current="true"':''}>EN</span>`;
    const attrs=`class="segment lang" aria-label="${label}" title="${label}"`;
    return href ? `<a ${attrs} hreflang="${en?'ru':'en'}" href="${esc(href)}">${names}</a>`
      : `<button ${attrs} data-act="language">${names}</button>`;
  }
  function brand(href) {
    const home=t('На главную','Home');
    const hint=t('Правая кнопка мыши или Shift+F10 открывает лицензию','Right-click or press Shift+F10 for the license');
    return `<a class="brand" href="${esc(href)}" aria-keyshortcuts="Shift+F10" data-page="home" title="${home}. ${hint}" aria-label="Twitch ${title} · ${home}"><img data-art="twitch" alt="Twitch"><span>${title}<small lang="en">${byline}</small></span></a>`;
  }
  function header() {
    const dual=r?.broadcaster && (r.available.chat || r.available.watch);
    return `<header>
      ${brand(homeUrl())}
      ${dual?`<nav class="tabs segment" aria-label="${t('Роль','Role')}">
        <button data-act="viewer" aria-pressed="${!stream}">${icon('eye')}${t('Зритель','Viewer')}</button>
        <button data-act="streamer" aria-pressed="${stream}">${icon('live')}${t('Стример','Streamer')}</button>
      </nav>`:''}
      <div class="actions">
        <button class="theme" data-act="theme" role="switch" aria-checked="${state.theme==='pink'}" aria-label="${t('Розовая тема','Pink theme')}" title="${state.theme==='pink'?t('Включить сине-зелёную тему','Switch to blue and green'):t('Включить розовую тему','Switch to pink')}"></button>
        ${languageSwitch(state.web && !r ? languageUrl() : '')}
        ${r?`<button class="white upload" data-act="import" aria-label="${uploader}">${icon('upload')}<span>${uploader}</span></button>
        <button class="circle" data-act="save" aria-label="${save}" title="${save}">${icon('download')}</button>`:''}
      </div>
    </header>`;
  }
  function art() {
    return `<div class="stage" aria-hidden="true">${prop('dice')}${prop('controller')}
      ${['a','b','c','d','e','f','g','h'].map(c=>star(c)).join('')}</div>`;
  }
  const label = (v,ic='')=>`<h2 class="label">${ic?icon(ic):''}${v}</h2>`;
  function metricValue(value,index) {
    if(stream && index===0) {
      const digits=value.replace(/\D/g,'').length;
      const markup=value.replace(/( ?[a-zа-я]+)/gi,'<span>$1</span>');
      return `<strong class="airtime" style="--digits:${digits}">${markup}</strong>`;
    }
    return `<strong style="--length:${Math.max(value.length,5)}">${value}</strong>`;
  }
  function intro() {
    return `<div class="profile" style="--chars:${Math.max(7,[...r.username].length)}">
      <div class="avatar">${visual('channels',r.username.toLowerCase(),r.username||'TV')}${star('big')}${star('little')}</div>
      <h1>${stream && r.username && !state.demo ? channelLink(r.username.toLowerCase(),false,r.username) : esc(r.username || (stream?t('Стример','Streamer'):t('Зритель','Viewer')))}</h1>
      <button class="period" data-act="settings" title="${t('Изменить период','Change dates')}">${icon('calendar')}${dates}${icon('down')}</button>
      ${r.isPreview || !state.options.includeVods ? `<small>${[r.isPreview?t('Период экспорта','Export period'):'',!state.options.includeVods?t('Только прямые эфиры','Live only'):''].filter(Boolean).join(' · ')}</small>`:''}
    </div>
    <div class="metrics">${values.map((v,i)=>`<section class="paper metric">${label(labels[i],['clock','calendar',stream?'live':'chat'][i])}${metricValue(v,i)}</section>`).join('')}</div>`;
  }
  const favorites = t('Любимые стримеры','Top streamers');
  const catLabel = t('Любимые категории','Top categories'), emoteLabel=t('Любимый смайлик','Top emote');
  function channels() {
    const top=r.topStreamers.length?r.topStreamers.slice(0,5):[...r.allChannels].sort((a,b)=>b.chats-a.chats).slice(0,5);
    if(!top.length) return '';
    return `<section class="paper favorites">${prop('glasses')}
      ${label(r.topStreamers.length?favorites:t('Любимые чаты','Top chats'))}
      ${state.demo?`<p class="demo-hint">${t('Нажмите на аватарку, чтобы посмотреть статистику канала.','Select an avatar to see channel stats.')}</p>`:''}
      <div class="top" style="--count:${top.length}">
      ${top.map((s,i)=>`<div class="streamer">${detailButton(s)}
        <span class="face">${visual('channels',s.key,channel(s.key))}<b>${i+1}</b></span>
        <span class="info"><strong>${channelLink(s.key)}</strong>
        <span class="amount">${icon('clock')}${r.available.watch?duration(s.minutes):'—'}</span>
        <span class="amount">${icon('chat')}${r.available.chat?chats(s.chats):'—'}</span></span>
      </div>`).join('')}</div>
      <button class="more" data-act="all">${t('Все каналы','All channels')} (${num(r.allChannels.length)}) ${icon('next')}</button>
    </section>`;
  }
  const emoteName = e=>e.name||t('Смайлик','Emote')+' #'+(e.id.startsWith('emotesv2_')?e.id.slice(9,15):e.id);
  function categories() {
    const e = r.topEmotes[0];
    return `<div class="interests">
      ${r.topCategories.length?`<section class="paper categories">${label(catLabel)}
      <div class="covers">${r.topCategories.map((g,i)=>gameLink(g.key,g.display,`${visual('games',g.key,g.display,i)}
      <strong>${esc(g.display)}</strong><span>${duration(g.minutes)} · ${num(100*g.share)}%</span>`)).join('')}</div></section>`:''}
      ${e?`<section class="paper favorite-emote">${label(emoteLabel)}
      ${picture('emotes',e.id)?visual('emotes',e.id,emoteName(e)):prop('heart')}
      <strong>${esc(emoteName(e))} × ${num(e.count)}</strong>
      <button class="more" data-act="emotes">${t('Топ смайликов','Top emotes')} ${icon('next')}</button></section>`:''}
    </div>`;
  }
  function rhythm() {
    const series = r.windowDays>31 ? r.monthly : r.daily;
    const selected = series[state.index];
    const max = Math.max(1,...series.map(p=>p[state.metric]));
    const barLabel = p=>p.key ? month(p.key)+' '+p.key.slice(0,4):day(p.date);
    const details = p=>[r.available.watch && duration(p.minutes),r.available.chat && chats(p.chats)].filter(Boolean).join(' · ');
    const point = p=>barLabel(p)+' · '+details(p);
    return `<section class="paper rhythm">
      ${label(r.windowDays>31?t('По месяцам','Month by month'):t('По дням','Day by day'))}
      <div class="segment switch" ${r.available.watch && r.available.chat ? '' : 'hidden'}>
        <button data-act="minutes" aria-pressed="${state.metric==='minutes'}">${t('Просмотры','Watch time')}</button>
        <button data-act="chats" aria-pressed="${state.metric==='chats'}">${t('Чат','Chat')}</button>
      </div>
      <div class="plot"><div class="bars">
        ${series.map((p,i)=>`<button data-point="${i}" aria-label="${point(p)}" aria-pressed="${state.index===i}">
          <span style="--bar:${100*p[state.metric]/max}%"></span>
          <small>${p.key?month(p.key,true)+(series.length>12?' '+p.key.slice(2,4):''):p.date.slice(-2)}</small></button>`).join('')}
      </div></div>
      <div class="month" aria-live="polite"><strong>${barLabel(selected)}</strong> ${details(selected)}
      ${selected.leader ? `<div>${t('Больше всего смотрели','Most watched')} <b>${channelLink(selected.leader)}</b> · ${duration(selected.leaderMinutes)}</div>`:''}</div>
    </section>`;
  }
  const weekdays=t(['Пн','Вт','Ср','Чт','Пт','Сб','Вс'],['Mon','Tue','Wed','Thu','Fri','Sat','Sun']);
  const clock=h=>String(h%24).padStart(2,'0')+':00';
  const hourRange=h=>clock(h)+'–'+clock(h+1);
  const activity=r?.chatActivity;
  const zone=activity?.zone
    ? new Intl.DateTimeFormat(locale,{timeZone:activity.zone,timeZoneName:'shortGeneric'}).formatToParts().find(p=>p.type==='timeZoneName')?.value||activity.zone
    : t('Время из архива','Export time');
  const slotLabel=i=>weekdays[Math.floor(i/24)]+', '+hourRange(i%24)+' · '+chats(activity.cells[i].count);
  function slotDetails(i) {
    const {leader}=activity.cells[i];
    return `<strong>${slotLabel(i)}</strong><small>${leader.key?
      t('Больше всего у','Most sent in')+' <b>'+channelLink(leader.key)+'</b> · '+num(leader.value):'&nbsp;'}</small>`;
  }
  function chatClock() {
    if(!activity) return '';
    const {cells,prime,peak,total}=activity;
    const selected=state.slot??peak;
    const max=cells[peak].count;
    const title=t('Чат по часам','Chat activity by hour');
    const legend=[0,1,2,3,4,5,6].map(i=>`<i class="shade-${i}"></i>`).join('');
    const days=weekdays.map((name,i)=>`<span style="--x:1;--y:${i+2}">${name}</span>`).join('');
    const hours=Array.from({length:24},(_,i)=>`<span class="hour" style="--x:${i+2};--y:1">${String(i).padStart(2,'0')}</span>`).join('');
    const slots=cells.map((cell,i)=>{
      const shade=cell.count?Math.ceil(6*Math.sqrt(cell.count/max)):0;
      return `<button class="shade-${shade}" data-slot="${i}" style="--x:${i%24+2};--y:${Math.floor(i/24)+2}"
        aria-label="${slotLabel(i)}" aria-pressed="${i===selected}" tabindex="${i===selected?0:-1}"></button>`;
    }).join('');
    return `<section class="paper chat-clock">
      ${label(title)}
      <div class="clock-layout">
        <div class="prime-time">
          <span>${t('Самые активные три часа','Busiest three hours')}</span>
          <strong>${clock(prime.hour)}–${clock(prime.hour+3)}</strong>
          <div>${chats(prime.count)} · ${num(100*prime.count/total)}%</div>
          <small>${esc(zone)}${total!==r.chatsSent?' · '+t('С отметкой времени','Timestamped')+' '+num(total)+' / '+num(r.chatsSent):''}</small>
        </div>
        <div class="clock-chart">
          <div class="heatmap" role="group" aria-label="${title}">${days}${hours}${slots}</div>
          <div class="clock-base">
            <div class="slot-details" aria-live="polite">${slotDetails(selected)}</div>
            <div class="scale" aria-hidden="true">${t('Меньше','Less')}${legend}${t('Больше','More')}</div>
          </div>
        </div>
      </div>
    </section>`;
  }
  function records() {
    const st = r.longestStreak;
    const leader=r.streakLeader, streak=leader?.watchStreak;
    const record=activity?.record;
    const chat = r.daily.reduce((a,b)=>a.chats>b.chats?a:b);
    const facts = [
      [t('Дней подряд на Twitch','Longest streak in days'),num(st.days),day(st.start,false)+' – '+day(st.end,false)],
      r.minutesWatched && [t('В среднем за активный день','Per active day'),duration(r.avgMinutesPerActiveDay),t('Суммарно по всем каналам','Across all channels')],
      chat.chats && [t('Больше всего сообщений за день','Most chats in one day'),num(chat.chats),day(chat.date)],
      r.topChatChannel && [t('Самый активный чат','Most active chat'),channelLink(r.topChatChannel.key),chats(r.topChatChannel.chats)],
      r.minutesWatched && [t('Рекорд по времени за день','Most hours in one day'),duration(r.busiestDay.minutes),day(r.busiestDay.date)+'<br>'+t('с учётом параллельных просмотров','includes simultaneous streams')],
      r.channelsWatched && [t('Просмотрено каналов','Channels watched'),num(r.channelsWatched),t('Категорий','Categories')+' · '+num(r.categoriesWatched)],
      record && [t('Рекорд сообщений за час','Most messages in one hour'),num(record.count),day(record.day)+'<br><time datetime="'+clock(record.hour)+'">'+hourRange(record.hour)+'</time>'],
      streak && [t('Дней подряд на одном канале','Longest channel streak in days'),num(streak.days),channelLink(leader.key)+' · '+day(streak.start,false)+(streak.days>1?' – '+day(streak.end,false):'')]
    ].filter(Boolean);
    return `<section class="paper records">${prop('keyboard')}${label(t('Личные рекорды','Personal highlights'))}
    <div class="facts">${facts.map(([k,v,d])=>`<div><span>${k}</span><strong>${v}</strong><small>${d}</small></div>`).join('')}</div></section>`;
  }
  function broadcast() {
    const b=r.broadcaster, best=b.sessions.reduce((x,y)=>x.minutes>y.minutes?x:y);
    return `<section class="paper broadcasts">${prop('live')}${label(t('Категории в эфире','Streamed categories'))}
      <div class="ranklist">${b.categories.map(g=>`<div><span>${gameLink(g.key,g.display,esc(g.display||t('Без категории','Uncategorized')))}</span><b>${duration(g.minutes)}</b><div style="width:${100*g.minutes/b.minutes}%"></div></div>`).join('')}</div>
      </section><section class="paper"><div class="facts"><div>${t('Самый длинный эфир','Longest stream')}<strong>${duration(best.minutes)}</strong>${day(best.day)}</div>
      <div>${t('Средняя длительность','Average length')}<strong>${duration(b.minutes/b.sessions.length)}</strong></div></div></section>`;
  }
  function footer() {
    return `<footer>
      <div><button class="white" data-act="save">${icon('download')}${save}</button>
      <button class="outline" data-act="settings">${t('Настройки','Settings')}</button>
      ${state.demo?`<button class="outline" data-act="import">${icon('upload')}${t('Загрузить свой архив','Load your archive')}</button>`:''}</div>
      <div><button data-act="method">${t('Как считали','How we counted')}</button>
      <button data-act="how">${t('Где взять архив','How to export')}</button></div>
      ${credit}
    </footer>`;
  }
  function guide() {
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
    return `${header()}
      <main>
        <h1>${title}</h1>
        <p>${t('Twitch Enhanced Recap показывает часы просмотра и сообщения по каждому каналу. Пока ждёте архив,','Twitch Enhanced Recap shows watch time and chat messages for each channel. While you wait for your export,')} <a data-page="demo" href="${esc(demoUrl())}">${t('посмотрите демо','try the demo')}</a>.</p>
        <section id="archive" class="paper"><h2>${t('Как скачать архив Twitch','How to download your Twitch archive')}</h2>
          ${exportSteps()}<a class="primary" data-page="home" href="${esc(homeUrl())}">${app}</a>
        </section>
        <section class="paper"><h2>${t('Вопросы и ответы','Frequently asked questions')}</h2>
          ${questions.map(([id,q,a])=>`<article id="${id}"><h3><a href="#${id}">${q}</a></h3><p>${a}</p></article>`).join('\n')}
        </section>
      </main>
      <footer><a class="white" data-page="home" href="${esc(homeUrl())}">${app}</a>${credit}</footer>`;
  }
  function landing() {
    return `<main class="landing"><h1>${t('Ваш год на Twitch','Your year on Twitch')}</h1>
      <p>${t('Узнайте, сколько часов вы смотрели каждого стримера и сколько сообщений отправили в его чат.','See how many hours you watched each Twitch streamer and how many messages you sent in their chat.')}</p>
      ${fileBox()}
      <div class="help-links"><button class="guide" data-act="how">${t('Где взять архив?','How do I get my archive?')}</button>
      ${state.web?`<a class="guide" data-page="guide" href="${esc(guideUrl())}">${t('Вопросы и ответы','Guide &amp; FAQ')}</a>`:''}</div>
      ${credit}
    </main>`;
  }
  function fileBox() {
    return `<div class="filebox">
      <div class="entry-actions">
        <button class="choose" data-act="browse">${icon('upload')}${uploader}</button>
        ${!r?demoLink():''}
      </div>
      <span>${t('или перетащите архив в окно','or drag your archive here')}</span>
      <label class="opt-in"><input type="checkbox" id="import-art" ${state.importArt?'checked':''}><span>${t('Загрузить изображения с Twitch','Load images from Twitch')}<small>${t('Twitch получит логины, категории и ID смайликов.','Twitch will receive logins, categories and emote IDs.')}</small></span></label>
      <small>${icon('lock')}${t('Архив остаётся в этом браузере','Your archive stays in this browser')}</small>
    </div>`;
  }
  function pageBody() {
    if(!r) return header()+landing();
    const stats=stream?broadcast():r.daysVisited?channels()+categories()+rhythm()+chatClock()+records():
      `<section class="paper blank">${t('За этот период нет активности.','No activity in this period.')} <button class="more" data-act="settings">${t('Выбрать даты','Change dates')}</button></section>`;
    return `${header()}<main class="content">${intro()}${stats}</main>${footer()}`;
  }
  const sceneClass='scene '+(!r?'welcome':state.demo?'demo':'');
  function page() {
    if(state.guide) return `<div class="scene welcome manual">${guide()}</div>`;
    return `<div class="${sceneClass}">${art()}<div class="page-body">${pageBody()}</div></div>`;
  }
  function frame(title,body) {
    return `<div class="dialog-header"><h2 id="modal-title">${title}</h2><button class="dismiss" data-act="close" aria-label="${t('Закрыть','Close')}">${icon('close')}</button></div>${body}`;
  }
  function detailArt(s) {
    const cover=s.topGame && picture('games',s.topGameKey)?visual('games',s.topGameKey,s.topGame):'';
    const category=s.topGame?gameLink(s.topGameKey,s.topGame,`<span class="game-info">
      <small>${t('Любимая категория','Top category')}</small>
      <b>${esc(s.topGame)}${icon('external')}</b>
      <span>${duration(s.topGameMinutes)} · ${num(100*s.topGameMinutes/s.minutes)}%</span>
      </span>${cover}`,'top-game'):'';
    return visual('channels',s.key,channel(s.key))+category;
  }
  function detail(s,back) {
    const stats=[
      [timeLabel,r.available.watch?duration(s.minutes):'—'],[msgLabel,r.available.chat?num(s.chats):'—'],
      [t('Дни просмотра','Days watched'),r.available.watch?num(s.days):'—'],
      [t('Дни в чате','Days in chat'),r.available.chat?num(s.chatDays):'—']
    ];
    if(s.minutes) stats.push([t('Прямые эфиры','Live'),duration(s.liveMinutes)],[t('Записи','VODs'),duration(s.vodMinutes)],
      [t('Доля просмотров','Watch time share'),num(s.share*100)+'%'],[t('Первый просмотр за период','First watch in period'),day(s.first)]);
    if(s.days) stats.push([t('Дней просмотра подряд','Longest watch streak in days'),num(s.watchStreak.days)]);
    if(r.chatsSent) stats.push([t('Доля всех сообщений','Share of all messages'),num(100*s.chats/r.chatsSent)+'%']);
    return frame(channelLink(s.key,true),`<div class="detail">${detailArt(s)}</div>
      <dl>${stats.map(([a,b])=>`<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl>
      ${back?`<button data-act="back" class="more">${icon('back')}${t('Все каналы','All channels')}</button>`:''}`);
  }
  function directory() {
    return frame(t('Все каналы','All channels'),`<div class="tools">
      <label>${icon('search')}<input type="search" id="search" autofocus value="${esc(state.query)}" placeholder="${t('Найти канал','Find a channel')}" aria-label="${t('Найти канал','Find a channel')}"></label>
      <select id="sort" aria-label="${t('Сортировка','Sort by')}">
      ${[['minutes',t('По времени','Watch time')],['chats',t('По сообщениям','Messages')],['days',t('По дням','Days watched')]].map(([k,v])=>`<option value="${k}" ${state.sort===k?'selected':''}>${v}</option>`).join('')}</select></div>
      <div class="channel-list"><div class="list-head"><span>#</span><span>${t('Канал','Channel')}</span><span>${t('Время','Time')}</span><span><span class="messages-long">${t('Сообщения','Messages')}</span><span class="messages-short">${t('Чат','Chats')}</span></span><span>${t('Дни','Days')}</span></div>
      <div id="rows"></div></div>`);
  }
  function rows() {
    const query=state.query.trim().toLowerCase();
    const sorted=[...r.allChannels].sort((a,b)=>b[state.sort]-a[state.sort]||a.rank-b.rank);
    const list=sorted.map((s,i)=>s.key.includes(query)||channel(s.key).toLowerCase().includes(query)?
      `<div class="channel-row"><span>${i+1}</span><b>${channelLink(s.key)}</b><span>${r.available.watch?duration(s.minutes):'—'}</span><span>${r.available.chat?num(s.chats):'—'}</span><span>${r.available.watch?s.days:'—'}</span>${detailButton(s)}</div>`:'').join('');
    return list||`<p>${t('Канал не найден','No matches')}</p>`;
  }
  function settings() {
    const o=state.options, w=state.info;
    const current=o.mode==='official'?o.end.slice(0,4):o.mode;
    const choices=w.presets.map(p=>[String(p.year),'Recap '+p.year]);
    choices.push(['preview',t('Весь архив','Full export')],['custom',t('Свои даты','Custom dates')]);
    return frame(t('Настройки итогов','Recap settings'),`<form id="settings">
      <label>${t('Период','Date range')}<select id="window-mode">
      ${choices.map(([k,v])=>`<option value="${k}" ${current===k?'selected':''}>${v}</option>`).join('')}
      </select></label>
      <div class="date-row"><label>${t('С','From')}<input id="start-date" type="date" required value="${o.start}"></label>
      <label>${t('По','Through')}<input id="end-date" type="date" required value="${o.end}"></label></div>
      <small>${state.demo?t('Демо охватывает период с ','Sample data runs from '):t('В архиве есть события с ','Your archive includes events from ')}${day(w.dataStart)} ${t('по','to')} ${day(w.dataEnd)}.</small>
      ${r.available.watch?`<label class="check"><input id="include-vods" type="checkbox" ${o.includeVods?'checked':''}>${t('Учитывать записи трансляций','Include archived broadcasts')}</label>`:''}
      <label class="check"><input id="load-images" type="checkbox" ${state.online?'checked':''}>${t('Загрузить изображения с Twitch','Get images from Twitch')}</label>
      <small>${t('Для аватаров, обложек и смайликов браузер передаст Twitch логины, названия категорий и ID смайликов.','For avatars, covers and emotes, your browser will send Twitch the logins, category names and emote IDs.')}</small>
      <p role="alert" id="invalid"></p><button class="primary" type="submit">${t('Применить','Apply')}</button>
      </form>`);
  }
  function exportSteps() {
    const control=name=>`<b>${en?name:'«'+name+'»'}</b>`;
    return `<ol>
        <li>${t('Откройте','Open')} <a href="https://www.twitch.tv/settings/security" target="_blank" rel="noopener noreferrer">${t('настройки безопасности Twitch','Security and Privacy on Twitch')}</a> ${t('и выберите','and select')} ${control(t('Загрузить копию ваших персональных данных','Download a Copy of Your Personal Data'))}.</li>
        <li>${t('Отметьте только','Check only')} ${control(t('История просмотров и чата','Viewing and Chat History'))} ${t('и нажмите','and click')} ${control(t('Далее','Next'))}. ${t('Просмотры записей уже входят в этот пункт.','This includes VOD viewing activity.')}</li>
        <li>${t('Выберите','Choose')} ${control(t('Пользовательск.','Custom'))}. ${t('Для итогов за год укажите период с','For an annual recap, select')} <b>${t('1 ноября','November 1')}</b> ${t('предыдущего года по','of the previous year through')} <b>${t('31 октября','October 31')}</b> ${t('выбранного года. Можно включить сразу несколько лет.','of the recap year. One export can cover several years.')}</li>
        <li>${t('Нажмите','Click')} ${control(t('Подтвердить','Confirm'))}, ${t('затем','then')} ${control(t('Запросить отчет (1)','Request Report (1)'))}.</li>
        <li>${t('Скачайте ZIP по ссылке из письма Twitch. Нажмите','Download the ZIP from the Twitch email. Click')} ${control(uploader)} ${t('и выберите файл без распаковки.','and select the ZIP without unzipping it.')}</li></ol>`;
  }
  function pop(type) {
    const how=t('Где взять архив','How to export');
    switch(type) {
      case 'license': return frame(t('Лицензия AGPLv3','AGPLv3 license'),`
        <p>© 2026 ${authorLink(source)}</p>
        <p>${t('Вы можете изменять и распространять программу на условиях GNU AGPL версии 3. Программа предоставляется без гарантий.','You may modify and redistribute this program under GNU AGPL version 3. It comes without warranty.')}</p>
        <pre lang="en" tabindex="0" aria-label="GNU Affero General Public License"></pre>`);
      case 'import': return frame(t('Открыть архив Twitch','Open your Twitch export'),fileBox()+`<button data-act="how" class="guide">${how}</button>`);
      case 'how': return frame(how,`${exportSteps()}
        <div class="entry-actions"><button class="primary" data-act="browse">${uploader}</button>${!r?demoLink():''}</div>`);
      case 'method':return frame(t('Как считали','How we counted'),`<p>${dates}</p>
        ${activity?`<p>${t('Для графика чата и рекорда за час используем местное время из <code>time_utc</code>, если оно доступно. Иначе показываем часы из архива. Суммируем сообщения по дням недели и часам. Самые активные три часа могут пересекать полночь.','The chat chart and hourly record use local time converted from <code>time_utc</code> when available, otherwise the time in the export. We add up messages by weekday and hour. The busiest three hours can cross midnight.')}</p>`:''}
        <p>${t('Границы включены. Берём даты из столбцов <code>day</code> и <code>time</code> без перевода в другой часовой пояс. Для годовых итогов считаем с 1 ноября по 31 октября.','Both dates count. We use the <code>day</code> and <code>time</code> columns as exported, without converting time zones. The annual view covers November 1 through October 31.')}</p>
        <p>${t('Суммируем минуты прямых эфиров и, если отмечено в настройках, их записей. Одновременные просмотры складываются. Вверху округляем до целых часов.','We sum minutes of live streams and optional archived broadcasts. Simultaneous streams count separately. The headline rounds to whole hours.')}</p>
        <p>${t('Считаем непустые сообщения один раз по <code>msg_id</code>. При дублях берём канал, где <code>id</code> в тегах совпадает с <code>msg_id</code>. День засчитывается за просмотр, чат или открытие страницы. Прочерк означает, что в архиве нет нужного файла.','Each nonempty message counts once per <code>msg_id</code>. For duplicates we prefer the channel where the tag <code>id</code> matches <code>msg_id</code>. Watching, chatting or opening a page counts as a visit. A dash means that file is missing.')}</p>
        ${r.broadcaster?`<p>${t('Длительность эфира оцениваем по приросту счётчика <code>minutes_broadcast</code>. Сброс счётчика или длинный перерыв считаем началом нового эфира.','We estimate time live from increments in <code>minutes_broadcast</code>. Counter resets and long gaps mark new streams.')}</p>`:''}`);
      case 'emotes':return frame(t('Топ смайликов','Top emotes'),`<div class="emote-list">${r.topEmotes.map(e=>`<div>${picture('emotes',e.id)?visual('emotes',e.id,emoteName(e)):''}${esc(emoteName(e))}<b>× ${num(e.count)}</b></div>`).join('')}</div>`);
      case 'save':return frame(save,`<div id="preview">${t('Готовим карточку…','Drawing your card…')}</div><div class="save-actions"><a class="primary" id="download" aria-disabled="true">${icon('download')} PNG</a><button class="more" data-act="pdf">${icon('print')}${t('Печать','Print')}</button></div>`);
      case 'error':return frame(t('Не удалось открыть архив','Couldn’t open archive'),`<p>${t('Выберите архив Twitch с файлом minute_watched.csv, chat_messages.csv или minute_broadcast.csv. Проверьте, что в нём есть записи с датами.','Choose a Twitch ZIP containing dated records in minute_watched.csv, chat_messages.csv or minute_broadcast.csv.')}</p><button class="primary" data-act="browse">${uploader}</button>`);
      case 'all':return directory();
      case 'settings':return settings();
    }
  }
  return {page,pageBody,sceneClass,hydrate,detail,detailArt,rows,pop,rhythm,slotDetails,bitmap,draw,t,channel,day,duration,num,chats,labels,values,dates,favorites,catLabel,emoteLabel,emoteName,byline,title,homeUrl,demoUrl,guideUrl,languageUrl};
};
