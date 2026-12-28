'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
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
    ['ru',['«Загрузить копию ваших персональных данных»','«История просмотров и чата»','«Далее»','«Пользовательск.»','1 ноября 2025','31 октября 2026','«Подтвердить»','«Запросить отчет (1)»','«Загрузить ZIP»']],
    ['en',['Download a Copy of Your Personal Data','Viewing and Chat History','Next','Custom','November 1, 2025','October 31, 2026','Confirm','Request Report (1)','Load ZIP']]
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
  const html=fs.readFileSync(path.join(__dirname,'../Twitch-Recap.html'),'utf8');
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
