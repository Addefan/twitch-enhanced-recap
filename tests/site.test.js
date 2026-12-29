'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const vm=require('node:vm');
const {build,page}=require('../tools/build');
const {root,indexKey,pages,searchFiles,pageInfo}=require('../tools/site');
const notify=require('../tools/indexnow');

test('both languages expose readable pages, reciprocal links and matching metadata before JavaScript',()=>{
  const titles=new Set();
  for(const lang of ['ru','en']) for(const guide of [false,true]) {
    const html=page(lang,guide,true);
    const dir=guide?'guide/':'';
    const expected=new URL((lang==='en'?'en/':'')+dir,root);
    assert.ok(html.includes('<html lang="'+lang+'">'));
    assert.ok(html.includes('<link rel="canonical" href="'+expected.href+'">'));
    for(const [code,prefix] of [['ru',''],['en','en/'],['x-default','']]) {
      assert.ok(html.includes('hreflang="'+code+'" href="'+root.href+prefix+dir+'"'));
    }
    const schema=JSON.parse(html.match(/<script type="application\/ld\+json">(.+?)<\/script>/)[1]);
    assert.equal(schema.url,expected.href);
    assert.equal(schema['@type'],guide?'WebPage':'WebApplication');
    assert.equal(schema.description,html.match(/<meta name="description" content="([^"]+)"/)[1]);
    assert.ok(html.includes('property="og:url" content="'+schema.url+'"'));
    assert.ok(html.includes('property="og:image" content="'+schema.image+'"'));
    assert.ok(html.includes('name="twitter:card" content="summary_large_image"'));
    titles.add(html.match(/<title>(.+?)<\/title>/)[1]);
    assert.equal(html.match(/<h1>/g).length,1);
    const langLink=html.match(/<a class="segment lang" [^>]*href="([^"]+)"/)[1];
    assert.equal(new URL(langLink,expected).href,root.href+(lang==='ru'?'en/':'')+dir);
    if(guide) {
      assert.equal(html.match(/<li>/g).length,5);
      assert.ok(html.includes(lang==='ru'?'История просмотров и чата':'Viewing and Chat History'));
      assert.ok(html.includes('id="privacy"'));
      assert.equal(new URL('../',expected).href,schema.about.url);
    } else {
      assert.ok(html.includes(lang==='ru'?'сколько часов':'how many hours'));
      assert.ok(html.includes('href="guide/"'));
      assert.ok(html.includes('href="./?demo=1"'));
    }
  }
  assert.equal(titles.size,4);
});

test('ordinary language clicks update the current history entry and metadata, modified clicks stay native',()=>{
  const script=fs.readFileSync(path.join(__dirname,'../assets/js/language.js'),'utf8');
  for(const manual of [false,true]) {
    const recapPages={ru:pageInfo('ru',manual),en:pageInfo('en',manual)};
    const nodes={}, replacements=[], renders=[];
    let click;
    const document={
      documentElement:{lang:'ru'},
      querySelector:selector=>nodes[selector]??={},
      addEventListener(type,fn){if(type==='click') click=fn;}
    };
    const history={replaceState(state,title,url){replacements.push(url.href);}};
    const location={hash:manual?'#privacy':''};
    vm.runInNewContext(script+'\nRecapLanguage.listen(lang=>renders.push(lang));',
      {URL,document,history,location,recapPages,renders});
    const href=recapPages.en.url+(manual?'':'?images=0');
    const target={closest:selector=>selector==='a.lang'?{href,hreflang:'en'}:null};
    for(const modifier of [{ctrlKey:true},{metaKey:true},{shiftKey:true},{altKey:true},{button:1}]) {
      click({target,button:0,...modifier,preventDefault:()=>assert.fail('native click intercepted')});
    }
    let prevented=false;
    click({target,button:0,preventDefault(){prevented=true;}});
    assert.ok(prevented);
    assert.deepEqual(replacements,[href+location.hash]);
    assert.deepEqual(renders,['en']);
    assert.equal(document.documentElement.lang,'en');
    assert.equal(document.title,recapPages.en.title);
    assert.equal(nodes['link[rel=canonical]'].href,recapPages.en.url);
    assert.equal(nodes['meta[property="og:locale"]'].content,'en_US');
    assert.deepEqual(JSON.parse(nodes['script[type="application/ld+json"]'].textContent),recapPages.en.schema);
  }
});

test('hosted build has complete local assets, query-free sitemap and no private files',t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'recap-site-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  build(dir,true);
  const read=name=>fs.readFileSync(path.join(dir,name),'utf8');
  assert.match(read('robots.txt'),/^User-agent: \*\nAllow: \/\n/);
  assert.ok(read('robots.txt').includes('Sitemap: '+root.href+'sitemap.xml'));
  const listed=[...read('sitemap.xml').matchAll(/<loc>(.*?)<\/loc>/g)].map(m=>m[1]);
  assert.deepEqual(listed,pages);
  assert.equal(listed.length,4);
  for(const url of listed){
    assert.doesNotMatch(url,/[?#]/);
    const file=url.slice(root.href.length)+'index.html';
    const html=read(file);
    for(const [,ref] of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
      const resolved=new URL(ref,url);
      if(resolved.origin!==root.origin) continue;
      assert.ok(resolved.href.startsWith(root.href));
      assert.ok(fs.existsSync(path.join(dir,resolved.pathname.slice(root.pathname.length))),ref);
    }
    assert.doesNotMatch(html,/justinfan12345|window\.RECAP_DEMO|<script src="https?:/);
  }
  assert.doesNotMatch(read('media/app.js'),/window\.(RECAP_DEMO|SHEETS|personalArt|personalData)\s*=/);
  for(const name of fs.readdirSync(dir,{recursive:true})) {
    assert.doesNotMatch(name,/\.zip$|\.csv$|profile|demo-data|personal/i);
  }
  for(const lang of ['en','ru']){
    const png=fs.readFileSync(path.join(dir,'recap-'+lang+'.png'));
    assert.equal(png.readUInt32BE(16),1200);
    assert.equal(png.readUInt32BE(20),630);
  }
});

test('IndexNow checks site ownership before submitting exactly the sitemap URLs',async()=>{
  if(!searchFiles()[indexKey+'.txt']) {
    await assert.rejects(notify(()=>assert.fail('unexpected request for a fork')),/original site/);
    return;
  }
  const keyLocation=root.href+indexKey+'.txt';
  let calls=0;
  const status=await notify(async(url,options)=>{
    if(!calls++){
      assert.equal(url,keyLocation);
      return new Response(searchFiles()[indexKey+'.txt']);
    }
    assert.equal(url,'https://api.indexnow.org/indexnow');
    assert.equal(options.method,'POST');
    assert.deepEqual(JSON.parse(options.body),{host:root.hostname,key:indexKey,keyLocation,urlList:pages});
    return new Response(null,{status:202});
  });
  assert.equal(status,202);
  assert.equal(calls,2);
});
