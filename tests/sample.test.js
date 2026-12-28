'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
global.window=global;
global.RecapParse=require('../assets/js/parse.js');
global.ART={crown:'data:image/png;base64,'};
require('../assets/js/sample.js');
require('../assets/js/render.js');

const sample=createRecapSample();
const info=RecapParse.detectWindow(sample);

test('all three demo years cover both roles and feature different channels',()=>{
  assert.deepEqual(info.presets.map(p=>p.year),[2026,2025,2024]);
  const leaders=new Set();
  for(const period of info.presets) {
    const r=RecapParse.computeRecap(sample,period);
    assert.equal(r.windowDays,period.overlap);
    leaders.add(r.topStreamers[0].key);
    assert.notEqual(r.topStreamers[0].key,r.topChatChannel.key);
    assert.ok(r.allChannels.length>20);
    for(const channel of r.topStreamers.slice(0,5)) {
      assert.ok(channel.liveMinutes && channel.vodMinutes && channel.chats && channel.topGame);
    }
    assert.equal(r.topCategories.length,5);
    assert.equal(r.monthly.length,12);
    assert.equal(r.chatActivity.cells.length,168);
    assert.equal(r.chatActivity.total,r.chatsSent);
    assert.ok(r.topEmotes.length>1);
    assert.ok(r.broadcaster.sessions.length>r.broadcaster.days);
    assert.equal(r.broadcaster.categories.length,6);
  }
  assert.equal(leaders.size,3);
});

test('custom dates and VOD settings recalculate the same fictional activity',()=>{
  const year=RecapParse.computeRecap(sample,info);
  const live=RecapParse.computeRecap(createRecapSample(),{...info,includeVods:false});
  assert.equal(live.minutesWatched,year.minutesWatched-year.vodMinutes);
  assert.equal(live.chatsSent,year.chatsSent);
  assert.equal(live.broadcaster.minutes,year.broadcaster.minutes);
  const week=RecapParse.computeRecap(sample,{start:'2025-02-01',end:'2025-02-07'});
  assert.equal(week.daily.length,7);
  assert.ok(week.minutesWatched>0 && week.minutesWatched<year.minutesWatched);
});

test('demo entry respects image preferences and both roles identify the sample',()=>{
  const recap=RecapParse.computeRecap(sample,info);
  for(const lang of ['ru','en']) {
    const form={recap:null,lang,importArt:true};
    const landing=RecapView(form);
    assert.doesNotMatch(landing.page(),/images=0/);
    form.importArt=false;
    for(const html of [landing.page(),landing.pop('how')]) {
      assert.ok(html.includes('?lang='+lang+'&amp;images=0&amp;demo=1'));
      assert.ok(html.includes(lang==='ru'?'Посмотреть демо':'View demo'));
    }
    for(const tab of ['viewer','streamer']) {
      const state={lang,tab,recap,raw:sample,options:{includeVods:true},info,demo:true,
        images:{channels:{},games:{}},index:0,metric:'minutes',slot:recap.chatActivity.peak};
      const view=RecapView(state);
      const page=view.page();
      assert.ok(page.includes(lang==='ru'?'Данные вымышлены':'Fictional data'));
      assert.match(page,/<h1>justinfan12345<\/h1>/);
      assert.doesNotMatch(page,/twitch\.tv\/justinfan12345|data-emote=/i);
      assert.match(page,/data-act="import"/);
      assert.match(page,/data-act="save"/);
      assert.doesNotMatch(view.pop('import'),/demo-link/);
      assert.doesNotMatch(RecapView({...state,demo:false}).page(),/demo-note|demo-hint/);
    }
  }
});
