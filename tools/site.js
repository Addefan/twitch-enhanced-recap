// Canonical URLs are for public documents only. No imported data or demo parameters.
const primaryRepo='Addefan/twitch-enhanced-recap';
const repo=process.env.GITHUB_REPOSITORY || primaryRepo;
const root=new URL(process.env.SITE_URL || (repo===primaryRepo
  ? 'https://twitch.addefan.ru/'
  : 'https://'+repo.replace('/','.github.io/')+'/'));
if(root.protocol!=='https:' || root.search || root.hash || root.username || root.password) throw Error('Invalid public site URL');
if(!root.pathname.endsWith('/')) root.pathname+='/';

const indexKey='9fdc8752bc4545aa8cceb0d0514b8205'; // Public IndexNow proof of site ownership.
const languages=['ru','en'];
const urls=(lang,guide=false)=>new URL((lang==='en'?'en/':'')+(guide?'guide/':''),root).href;
const pages=languages.flatMap(lang=>[urls(lang),urls(lang,true)]);
const escape=s=>s.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;');

function pageInfo(lang,guide) {
  const en=lang==='en', url=urls(lang,guide);
  const title=guide
    ? (en?'How to get your Twitch data and read your recap':'Как скачать архив Twitch и посмотреть статистику по каналам')
    : (en?'Twitch Enhanced Recap — Watch time and chat stats by channel':'Twitch Enhanced Recap — часы просмотра и сообщения по каналам');
  const description=guide
    ? (en?'Request your Twitch archive, choose a date range and see how live streams, VODs, chat messages and watch streaks count toward your recap.'
      :'Как запросить историю просмотров и чата на Twitch, выбрать год и проверить, как записи трансляций влияют на часы просмотра и серии по дням.')
    : (en?'See how long you watched each Twitch streamer and how many messages you sent in their chat. Try the demo or open your Twitch export in your browser.'
      :'Сколько часов вы смотрели каждого стримера на Twitch и сколько сообщений написали в чат? Откройте архив в браузере или попробуйте демо без архива.');
  const image=new URL('recap-'+lang+'.png',root).href;
  const alt=en?'Twitch Enhanced Recap with a blue die and a game controller':'Twitch Enhanced Recap, синий многогранник и геймпад';
  const app={
    '@type':'WebApplication','@id':root.href+'#app',name:'Twitch Enhanced Recap',
    url:urls(lang),inLanguage:languages,applicationCategory:'UtilitiesApplication',
    operatingSystem:'Any',browserRequirements:'JavaScript',isAccessibleForFree:true,
    author:{'@type':'Person',name:'addefan',url:'https://github.com/Addefan'},
    offers:{'@type':'Offer',price:0,priceCurrency:'USD'}
  };
  const doc=guide?{'@type':'WebPage',name:title,inLanguage:lang,url,about:app}:app;
  const schema={'@context':'https://schema.org',...doc,description,image};
  const tags={
    'og:type':'website','og:site_name':'Twitch Enhanced Recap','og:url':url,
    'og:title':title,'og:description':description,'og:locale':en?'en_US':'ru_RU',
    'og:locale:alternate':en?'ru_RU':'en_US','og:image':image,'og:image:alt':alt,
    'og:image:type':'image/png','og:image:width':'1200','og:image:height':'630',
    'twitter:card':'summary_large_image','twitter:title':title,'twitter:description':description,
    'twitter:image':image,'twitter:image:alt':alt
  };
  return {title,description,url,tags,schema};
}

function metadata(lang,guide) {
  const {title,description,url,tags,schema}=pageInfo(lang,guide);
  return [
    `<title>${escape(title)}</title>`,
    `<meta name="description" content="${escape(description)}">`,
    '<meta name="robots" content="index,follow,max-image-preview:large">',
    `<link rel="canonical" href="${escape(url)}">`,
    ...[...languages,'x-default'].map(code=>`<link rel="alternate" hreflang="${code}" href="${escape(urls(code,guide))}">`),
    ...Object.entries(tags).map(([name,value])=>`<meta ${name.startsWith('og:')?'property':'name'}="${name}" content="${escape(value)}">`),
    `<script type="application/ld+json">${JSON.stringify(schema).replaceAll('<','\\u003c')}</script>`
  ].join('\n  ');
}

function searchFiles() {
  const files={
    'robots.txt':`User-agent: *\nAllow: /\n\nSitemap: ${root.href}sitemap.xml\n`,
    'sitemap.xml':`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${pages.map(url=>'  <url><loc>'+escape(url)+'</loc></url>').join('\n')}
</urlset>\n`
  };
  if(repo===primaryRepo && root.href==='https://twitch.addefan.ru/') files[indexKey+'.txt']=indexKey;
  return files;
}
module.exports={metadata,pageInfo,searchFiles,root,indexKey,pages,languages};
