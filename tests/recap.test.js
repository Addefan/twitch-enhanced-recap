'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const JSZip=require('../assets/vendor/jszip.min.js');
const Papa=require('../assets/vendor/papaparse.min.js');
const parse=require('../assets/js/parse.js');
global.window=global;
global.RecapParse=parse;
require('../assets/js/render.js');

async function archive(files) {
  const zip=new JSZip();
  for(const [name,text] of Object.entries(files)) zip.file('export/site_history/'+name+'.csv',text);
  return parse.parseZip(await zip.generateAsync({type:'uint8array'}),{JSZip,Papa});
}
function screen(raw,tab='viewer',lang='ru') {
  const info=parse.detectWindow(raw);
  const recap=parse.computeRecap(raw,info);
  return RecapView({recap,info,options:{includeVods:true},tab,lang,images:{channels:{},games:{}},index:0,metric:'minutes'});
}

test('counter increments, duplicate samples, resets and separate broadcast-only view',async()=>{
  const data=await archive({
    minute_broadcast:'time,minutes_broadcast,game\n2026-01-02 10:01:00,1,chess\n2026-01-02 10:02:00,2,chess\n2026-01-02 10:02:00,2,chess\n2026-01-02 10:03:00,3,poker\n2026-01-03 12:00:00,1,chess'
  });
  const result=parse.computeRecap(data,parse.detectWindow(data)).broadcaster;
  assert.equal(result.minutes,4);
  assert.equal(result.days,2);
  assert.equal(result.sessions.length,2);
  assert.deepEqual(result.categories.map(g=>g.minutes),[3,1]);
  assert.match(screen(data,'streamer','en').page(),/Streamed categories/);
  assert.equal(parse.computeRecap(data,{start:'2026-02-01',end:'2026-02-28'}).broadcaster,null);
});
test('chat-only ZIP preserves chat-only channels and emote labels without fabricating views',async()=>{
  const data=await archive({chat_messages:'time,channel,body,msg_id,filtered_tags,ip\n2026-07-01 11:00:00,alpha,LUL,1,emotes=425618:0-2,unused'});
  const recap=parse.computeRecap(data,parse.detectWindow(data));
  assert.equal(recap.channelsWatched,0);
  assert.equal(recap.allChannels[0].chats,1);
  assert.equal(recap.topEmotes[0].name,'LUL');
  assert.equal(data.chatMessages[0].ip,undefined);
  assert.equal(recap.available.watch,false);
  assert.match(screen(data).page(),/Любимые чаты/);
});
test('watch-only export handles long names, sorting ties, shares and month leaders',async()=>{
  const data=await archive({
    minute_watched:'day,channel_name,minutes_watched_unadjusted,content_mode,game_name\n2026-03-01,alpha,80,live,Music\n2026-04-02,beta,40,live,Minecraft\n2026-04-08,beta,50,vod,Minecraft\n2026-04-09,alpha,10,live,Music'
  });
  data.metadata.Username='<img src=x onerror=alert(1)>';
  const recap=parse.computeRecap(data,parse.detectWindow(data));
  assert.deepEqual(recap.monthly.map(m=>[m.leader,m.leaderMinutes]),[['alpha',80],['beta',90]]);
  assert.equal(recap.allChannels.length,2);
  assert.equal(recap.topStreamers[0].share,.5);
  const page=screen(data).page();
  assert.ok(page.includes('&lt;img') && !page.includes('<img src=x'));
  assert.ok(!page.includes('data-act="streamer"'));
  assert.match(screen(data,'viewer','en').page(),/Top streamers/);
});
test('non-Twitch ZIP and invalid dates are rejected',async()=>{
  await assert.rejects(archive({other:'abc'}),/Twitch/);
  assert.equal(parse.isDateKey('2026-02-29'),false);
  assert.throws(()=>parse.computeRecap({},{start:'2026-01-02',end:'2026-01-01'}));
});
test('ZIP guide uses Twitch form labels in both languages before import',()=>{
  for (const [lang,steps] of [
    ['ru',['«Загрузить копию ваших персональных данных»','«История просмотров и чата»','«Далее»','«Пользовательск.»','1 ноября','31 октября','«Подтвердить»','«Запросить отчет (1)»','«Загрузить архив»']],
    ['en',['Download a Copy of Your Personal Data','Viewing and Chat History','Next','Custom','November 1','October 31','Confirm','Request Report (1)','Load archive']]
  ]) {
    let guide=RecapView({recap:null,lang}).pop('how');
    assert.doesNotMatch(guide,/Minute Watched|Chat Messages|Page View|Video Play|Minute Broadcast/);
    for (const step of ['https://www.twitch.tv/settings/security',...steps.map(label=>'<b>'+label+'</b>'),'data-act="browse"']) {
      const position=guide.indexOf(step);
      assert.ok(position>=0,`Missing or out of order in ${lang}: ${step}`);
      guide=guide.slice(position+step.length);
    }
  }
});
test('landing page and ZIP dialog reflect the image checkbox in both languages',()=>{
  for (const lang of ['ru','en']) for (const importArt of [true,false]) {
    const view=RecapView({recap:null,lang,importArt});
    for (const html of [view.page(),view.pop('import')]) {
      const input=html.match(/<input[^>]*id="import-art"[^>]*>/);
      assert.ok(input);
      assert.equal(input[0].includes('checked'),importArt);
    }
  }
});
test('project credit stays separate from the viewer name in both languages',async()=>{
  const data=await archive({minute_watched:'day,channel_name,minutes_watched_unadjusted,content_mode,game_name\n2026-03-01,alpha,80,live,Music'});
  data.metadata.Username='sample_viewer';
  for (const lang of ['ru','en']) {
    const view=screen(data,'viewer',lang);
    const page=view.page();
    assert.equal(view.byline,'made by addefan');
    assert.match(page,/<small lang="en">made by addefan<\/small>/);
    assert.match(page,/<h1>sample_viewer<\/h1>/);
    assert.match(page,/github\.com\/Addefan\/twitch-enhanced-recap/);
  }
});
test('single-file builder excludes personal fixtures',()=>{
  const html=require('../tools/build.js');
  assert.match(html,/<title>Twitch Recap<\/title>/);
  assert.match(html,/<link rel="icon" type="image\/svg\+xml" href="data:image\/svg\+xml;base64,/);
  assert.doesNotMatch(html,/\b(?:src|href)="(?:\.\.\/)?assets\//);
  assert.doesNotMatch(html,/window\.RECAP_DEMO\s*=|window\.SHEETS\s*=|window\.personalArt\s*=|window\.personalData\s*=/i);
});

test('Twitch emotes play as native images in both the highlight and the list',async()=>{
  const data=await archive({chat_messages:'time,channel,body,msg_id,filtered_tags\n2024-06-10 02:00:00,alpha,Wave,1,emotes=emotesv2_test:0-3'});
  const info=parse.detectWindow(data), recap=parse.computeRecap(data,info);
  const state={recap,info,options:{includeVods:true},images:{channels:{},games:{}},index:0,metric:'chats'};
  assert.doesNotMatch(RecapView(state).page(),/data-emote=/);
  const view=RecapView({...state,online:true});
  for (const html of [view.page(),view.pop('emotes')]) {
    assert.ok(html.includes('data-emote="'+parse.emoteUrl('emotesv2_test')+'"'));
    assert.doesNotMatch(html,/<canvas data-kind="emotes"/);
  }
  const fallback={hidden:false}, image={dataset:{emote:'test.gif'},hidden:true,previousElementSibling:fallback};
  view.hydrate({querySelectorAll:s=>s==='img[data-emote]'?[image]:[]});
  assert.equal(image.src,'test.gif');
  assert.equal(fallback.hidden,false);
  image.onload();
  assert.equal(image.hidden,false);
  assert.equal(fallback.hidden,true);
});

test('Recap years come from dated events, including single days, with empty years skipped',async()=>{
  const data=await archive({
    minute_watched:'day,channel_name,minutes_watched_unadjusted,content_mode,game_name\n2021-10-31,a,60,live,Music\n2021-11-01,b,120,live,Music\n2025-11-01,c,90,live,Music',
    pageview:'time,game\n2024-02-29 12:00:00,Music',
    chat_messages:'time_utc,channel,body,msg_id\n2025-10-31 13:15:00,b,hello,1',
    minute_broadcast:'time,minutes_broadcast,game\n2026-11-01 10:01:00,1,chess'
  });
  const info=parse.detectWindow(data);
  assert.deepEqual(info.presets.map(p=>p.year),[2027,2026,2025,2024,2022,2021]);
  assert.equal(info.year,2026);
  assert.deepEqual([info.start,info.end],['2025-11-01','2026-10-31']);
  assert.equal(parse.computeRecap(data,info.presets[2]).chatsSent,1);
  assert.equal(parse.computeRecap(data,info.presets[3]).daysVisited,1);
  assert.equal(parse.computeRecap(data,info.presets[4]).minutesWatched,120);
  assert.equal(parse.computeRecap(data,info.presets[5]).minutesWatched,60);
  for (const lang of ['en','ru']) {
    const options={...info.presets[4],includeVods:true};
    const view=RecapView({recap:parse.computeRecap(data,options),info,options,lang});
    assert.equal(view.title,'Recap 2022');
    assert.match(view.pop('settings'),/<option value="2022" selected>Recap 2022/);
    assert.doesNotMatch(view.pop('settings'),/Recap 2023/);
    assert.equal(RecapView({recap:parse.computeRecap(data,{start:info.dataStart,end:info.dataEnd,mode:'preview'}),lang}).title,'Recap 2021–2026');
  }
});
test('a short export enables both sides of the October boundary and defaults to all days',async()=>{
  const data=await archive({chat_messages:'time,channel,body,msg_id\n2023-10-31 23:59:59,b,hi,1\n2023-11-01 00:00:00,b,hello,2'});
  const info=parse.detectWindow(data);
  assert.deepEqual(info.presets.map(p=>p.year),[2024,2023]);
  assert.equal(info.mode,'preview');
  assert.equal(parse.computeRecap(data,info).chatsSent,2);
  assert.equal(parse.computeRecap(data,info.presets[0]).chatsSent,1);
  assert.equal(parse.computeRecap(data,info.presets[1]).chatsSent,1);
  assert.deepEqual(parse.detectWindow({metadata:{StartTime:'2020-01-01',EndTime:'2025-01-05'}}).presets,[]);
});
test('landing page has no fixed year and uses the archive action',()=>{
  const view=RecapView({recap:null,lang:'ru'});
  assert.equal(view.title,'Recap');
  assert.match(view.page(),/Загрузить архив/);
  assert.doesNotMatch(view.page()+view.pop('how'),/20[0-9]{2} год|Recap 20[0-9]{2}|Загрузить ZIP/);
});

test('chat slots use deduplicated messages, cross midnight and never treat dates as midnight',async()=>{
  const data=await archive({
    chat_messages:'time,channel,body,msg_id,filtered_tags\n2024-12-29 22:30:00,alpha,Hi,a,id=a\n2024-12-29 23:00:00,beta,Hi,b,id=copy\n2024-12-29 23:00:00,alpha,Hi,b,id=b\n2024-12-29 23:59:59,alpha,Hi,c,id=c\n2024-12-30 00:01:00,alpha,Hi,d,id=d\n2024-12-30 12:00:00,beta,Hi,e,id=e\n2024-12-30,beta,Hi,f,id=f'
  });
  const result=parse.computeRecap(data,parse.detectWindow(data));
  const clock=result.chatActivity;
  assert.equal(result.chatsSent,6);
  assert.equal(clock.total,5);
  assert.equal(clock.zone,null);
  assert.deepEqual(clock.prime,{hour:22,count:4});
  assert.equal(clock.peak,167);
  assert.deepEqual(clock.cells[167],{count:2,leader:{key:'alpha',value:2}});
  assert.equal(clock.cells[0].count,1);
  assert.deepEqual(clock.record,{day:'2024-12-29',hour:23,count:2});
  const html=screen(data).page();
  assert.equal(html.match(/data-slot="/g).length,168);
  assert.match(html,/22:00–01:00/);
  assert.match(screen(data,'viewer','en').page(),/Chat activity by hour/);
  assert.equal(parse.computeRecap(data,{start:'2024-12-30',end:'2024-12-30'}).chatActivity.total,2);
  assert.equal(parse.computeRecap({chatMessages:[{time:'2024-12-30',body:'Hi',channel:'alpha'}]},{start:'2024-12-30',end:'2024-12-30'}).chatActivity,null);
});
test('UTC hours are localized after filtering by the original export date',()=>{
  const data={chatMessages:[{time:'2024-10-31 16:30:00',time_utc:'2024-10-31T23:30:00Z',channel:'alpha',body:'Hi'}]};
  const r=parse.computeRecap(data,{start:'2024-10-31',end:'2024-10-31'});
  const local=new Date('2024-10-31T23:30:00Z');
  assert.equal(r.chatActivity.zone,Intl.DateTimeFormat().resolvedOptions().timeZone);
  assert.equal(r.chatActivity.record.hour,local.getHours());
  assert.equal(r.chatActivity.peak,((local.getDay()+6)%7)*24+local.getHours());
  assert.equal(r.daily[0].chats,1);
  assert.equal(parse.computeRecap(data,{start:'2024-11-01',end:'2024-11-01'}).chatsSent,0);
});
test('channel streaks ignore duplicates, gaps and chats, and honor the VOD setting',async()=>{
  const data=await archive({
    minute_watched:'day,channel_name,minutes_watched_unadjusted,content_mode,game_name\n2024-03-01,alpha,40,live,Music\n2024-02-28,alpha,50,live,Music\n2024-02-28,alpha,20,live,Music\n2024-02-29,alpha,5,vod,Music\n2024-03-02,beta,500,live,Music',
    chat_messages:'time,channel,body,msg_id\n2024-03-02,alpha,hello,1\n2024-03-02,beta,hi,2'
  });
  const info=parse.detectWindow(data), recap=parse.computeRecap(data,info);
  assert.equal(recap.streakLeader.key,'alpha');
  assert.deepEqual(recap.streakLeader.watchStreak,{days:3,start:'2024-02-28',end:'2024-03-01'});
  assert.equal(recap.longestStreak.days,4);
  assert.equal(parse.computeRecap(data,{...info,includeVods:false}).streakLeader.watchStreak.days,1);
  assert.match(screen(data).detail(recap.streakLeader,false),/50%/);
  assert.doesNotMatch(screen(data).page(),/data-slot=/);
});
