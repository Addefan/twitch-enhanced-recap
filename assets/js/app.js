(() => {
  'use strict';
  const $ = sel=>document.querySelector(sel);
  const app=$('#app'), modal=$('#modal'), fileInput=$('#file-input'), loading=$('#loading');
  const params=new URLSearchParams(location.search);
  const web=location.protocol!=='file:' && !!$('link[rel="canonical"]');
  function preference(key) {
    try {return localStorage.getItem('recap-'+key);} catch {}
  }
  const nav=RecapNavigation;
  let state={theme:preference('theme')==='pink'?'pink':'blue',importArt:params.get('images')!=='0'};
  let archive, demoState;
  let view, prevFocus, panel, detailRank, scroll=0, revision=0, posterURL, posterJob=0;
  const requested=new Set();
  const frame=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  function render(focus) {
    document.documentElement.lang=state.lang;
    document.documentElement.dataset.theme=state.theme;
    $('meta[name="theme-color"]').content=state.theme==='pink'?'#7105b2':'#00159d';
    const content=view && !state.guide && app.querySelector('.page-body');
    view=RecapView(state);
    if(!focus || focus==='.lang') nav.metadata(state);
    if(state.recap || !window.RECAP_PAGES) document.title='Twitch '+view.title+(state.demo?view.t(' · Демо',' · Demo'):state.recap?.username?' · '+state.recap.username:'');
    // Keep the animated artwork running across recap and home transitions.
    if(content) {
      content.parentElement.className=view.sceneClass;
      content.innerHTML=view.pageBody();
    } else app.innerHTML=view.page();
    view.hydrate(content || app);
    $('#drop').textContent=view.t('Отпустите архив здесь','Drop archive here');
    if(focus) app.querySelector(focus)?.focus({preventScroll:true});
  }
  // The last imported recap and the demo live only in this tab, including on Back.
  function visit(page,lang) {
    close();
    ++revision;
    requested.clear();
    const resumeArchive=archive && page===archive.page;
    const saved=resumeArchive?archive:page==='demo'?demoState:null;
    // Going back must never opt an imported archive into external image requests.
    const importArt=state.importArt && (!resumeArchive || archive.online);
    if(!resumeArchive && page.startsWith('archive-')) page='home';
    state=Object.assign(saved || {},{web,page,lang,theme:state.theme,importArt,guide:page==='guide'});
    if(page==='demo' && !state.recap) {
      demoState=state;
      start(createRecapSample(),importArt,true);
    } else if(state.recap && state.online!==importArt) {
      update(state.raw,state.info,state.options,importArt);
    } else render();
  }
  function navigate(link) {
    const page=link.dataset.page;
    if(page!==state.page) {
      nav.write(page,state.lang,link.href);
      visit(page,state.lang);
      const heading=app.querySelector('h1');
      heading.tabIndex=-1;
      heading.focus({preventScroll:true});
    }
    window.scrollTo(0,0);
  }
  function setLanguage() {
    const lang=state.lang==='ru'?'en':'ru';
    const url=view.languageUrl(state.recap?location.search:undefined);
    nav.write(state.page,lang,web?url+location.hash:location.href,true);
    state.lang=lang;
    try{localStorage.setItem('recap-language',lang);}catch{}
    render('.lang');
  }
  window.addEventListener('popstate',event=>{
    // Native section links in the guide create history entries without state.
    if(!event.state?.page) return nav.write(state.page,state.lang,location.href,true);
    const {page,lang}=event.state;
    if(page!==state.page || lang!==state.lang) visit(page,lang);
  });
  function selectPeak() {
    const r=state.recap, items=r.windowDays>31?r.monthly:r.daily;
    state.index=items.reduce((best,p,i)=>p[state.metric]>items[best][state.metric]?i:best,0);
  }
  function update(data,info,options,online,demo=state.demo) {
    const recap=RecapParse.computeRecap(data,options);
    const newFile=data!==state.raw;
    if(newFile && !demo) {
      const page='archive-'+Date.now();
      nav.write(page,state.lang,view.homeUrl(),!!state.recap);
      state=archive={web,page,theme:state.theme,lang:state.lang,importArt:online};
    }
    if(newFile || !online) {
      state.images={channels:{},games:{}};
      state.bitmaps=new Map();
    }
    Object.assign(state,{raw:data,info,options,recap,online,demo,slot:recap.chatActivity?.peak,metric:recap.minutesWatched?'minutes':'chats'});
    if(newFile || !recap.broadcaster) state.tab='viewer';
    if(recap.broadcaster && !recap.daysVisited) state.tab='streamer';
    selectPeak();
    render();
    ++revision;
    requested.clear();
    if(!online) return;
    const games=[...recap.topCategories,...(recap.broadcaster?.categories.slice(0,10)||[])];
    loadArt(recap.topStreamers,games,true);
  }
  function loadArt(channels,games,initial=false) {
    const store=state.images;
    const user=initial && !state.demo?state.recap.username:'';
    function missing(type,key) {
      if(!key || requested.has(type+key)) return false;
      requested.add(type+key);
      return true;
    }
    channels=channels.filter(s=>missing('u:',s.key)).map(s=>({key:s.key,login:s.key}));
    games=games.filter(g=>missing('g:',g.key)).map(g=>({key:g.key,name:g.display}));
    if(!channels.length && !games.length && !user) return;
    RecapImages.fetchAll({user,channels,games,cache:false,retries:1}).then(images=>{
      Object.assign(store.channels,images.channels);
      Object.assign(store.games,images.games);
      if(store!==state.images) return;
      if(initial) render();
      if(panel==='detail') {
        const s=state.recap.allChannels[detailRank-1];
        if(!images.channels[s.key] && !images.games[s.topGameKey]) return;
        const detail=$('.detail'), focused=detail.contains(document.activeElement);
        const name=$('#modal-title a');
        if(name) name.firstChild.textContent=view.channel(s.key);
        detail.innerHTML=view.detailArt(s);
        view.hydrate(detail);
        if(focused) detail.querySelector('a')?.focus({preventScroll:true});
      }
    });
  }
  function start(data,online=false,demo=false) {
    const info=RecapParse.detectWindow(data);
    if(!info.dataStart || !info.official) throw Error('Empty export');
    update(data,info,{start:info.start,end:info.end,includeVods:true,mode:info.mode},online,demo);
  }
  function close() {
    ++posterJob;
    if(modal.open) modal.close();
    panel=null;
    if(posterURL){URL.revokeObjectURL(posterURL);posterURL=null;}
    modal.innerHTML='';
    if(prevFocus?.isConnected) prevFocus.focus({preventScroll:true});
    prevFocus=null;
  }
  function list() {
    $('#rows').innerHTML=view.rows();
    $('.channel-list').scrollTop=scroll;
  }
  function dates() {
    const mode=$('#window-mode').value;
    const w=state.info;
    const bounds=mode==='preview'?{start:w.dataStart,end:w.dataEnd}:w.presets.find(p=>String(p.year)===mode);
    for(const k of ['start','end']){
      const el=$('#'+k+'-date');
      el.disabled=mode!=='custom';
      if(bounds) el.value=bounds[k];
    }
  }
  function measureScrollbar() {
    const width=window.innerWidth-document.documentElement.clientWidth;
    document.body.style.setProperty('--scrollbar-width',Math.max(0,width)+'px');
  }
  function open(type,rank) {
    if(!modal.open) {
      prevFocus=document.activeElement;
      // An error dialog can take over the existing loading overlay's scroll lock.
      if(loading.hidden) measureScrollbar();
    }
    const back=panel==='all';
    if(back) scroll=$('.channel-list').scrollTop;
    panel=type;
    modal.dataset.panel=type;
    const channel=rank && state.recap.allChannels[rank-1];
    detailRank=rank;
    modal.innerHTML=channel ? view.detail(channel,back):view.pop(type);
    view.hydrate(modal);
    if(type==='license') modal.querySelector('pre').textContent=$('#license-text').textContent;
    if(channel && state.online) loadArt([channel],[{key:channel.topGameKey,display:channel.topGame}]);
    if(type==='settings') dates();
    if(type==='all') list();
    if(!modal.open) modal.showModal();
    modal.scrollTop=0;
    (modal.querySelector('[autofocus]')||modal.querySelector('.dismiss')).focus({preventScroll:true});
    if(type==='save'){
      const preview=$('#preview');
      const job=++posterJob;
      window.makePoster(state,view,()=>job!==posterJob).then(canvas=>{
        if(job!==posterJob || !preview.isConnected)return;
        canvas.toBlob(blob=>{
          if(job!==posterJob || !preview.isConnected)return;
          if(!blob){preview.textContent=view.t('Выберите PDF','Choose PDF');return;}
          posterURL=URL.createObjectURL(blob);
          const img=new Image();
          img.src=posterURL;
          img.alt=view.t('Карточка итогов','Recap card');
          preview.replaceChildren(img);
          const link=$('#download');
          link.href=posterURL;
          link.download=(state.demo?'Twitch-Demo-':'Twitch-')+view.title.replace(' ','-').replace('–','-')+'-'+state.tab+'-'+state.lang+'.png';
          link.removeAttribute('aria-disabled');
        },'image/png');
      }).catch(()=>preview.textContent=view.t('Не удалось создать PNG. Нажмите «Печать», чтобы сохранить PDF.','PNG unavailable. Choose Print to save a PDF.'));
    }
  }
  async function load(file) {
    if(!file || !loading.hidden)return;
    const online=$('#import-art')?.checked ?? state.importArt;
    const token=revision;
    close();
    measureScrollbar();
    loading.hidden=false;
    const t=view.t;
    function progress({pct}) {
      $('#loading-step').textContent=pct<12?t('Открываем архив…','Opening archive…'):pct<34?t('Считаем минуты…','Counting minutes…'):
        pct<64?t('Считаем сообщения…','Counting messages…'):t('Собираем итоги…','Building your recap…');
      $('progress').value=pct;
    }
    progress({pct:0});
    try{
      await frame();
      const raw=await RecapParse.parseZip(await file.arrayBuffer(),{JSZip,Papa},progress);
      await frame();
      if(token!==revision) return;
      start(raw,online);
      window.scrollTo(0,0);
    }catch{if(token===revision) open('error');}
    finally{loading.hidden=true;fileInput.value='';}
  }
  function point(index) {
    state.index=index;
    const region=$('.rhythm');
    const template=document.createElement('template');
    template.innerHTML=view.rhythm();
    region.querySelector('.month').innerHTML=template.content.querySelector('.month').innerHTML;
    region.querySelectorAll('[data-point]').forEach((el,i)=>el.setAttribute('aria-pressed',String(i===index)));
  }
  function showSlot(index) {
    $('.slot-details').innerHTML=view.slotDetails(index);
  }
  function selectSlot(button) {
    const previous=$('.heatmap [aria-pressed=true]');
    previous.tabIndex=-1;
    previous.setAttribute('aria-pressed','false');
    button.tabIndex=0;
    button.setAttribute('aria-pressed','true');
    state.slot=Number(button.dataset.slot);
    showSlot(state.slot);
  }
  app.addEventListener('pointerover',e=>{
    if(e.pointerType==='mouse' && e.target.dataset.slot!=null) showSlot(+e.target.dataset.slot);
  });
  app.addEventListener('pointerout',e=>{
    if(e.target.closest('.heatmap') && !e.relatedTarget?.closest?.('.heatmap')) showSlot(state.slot);
  });
  app.addEventListener('keydown',e=>{
    if(e.target.dataset.slot==null) return;
    const vertical=matchMedia('screen and (max-width:620px)').matches;
    const dx=vertical?24:1, dy=vertical?1:24;
    const step={ArrowLeft:-dx,ArrowRight:dx,ArrowDown:dy,ArrowUp:-dy}[e.key];
    if(!step) return;
    e.preventDefault();
    const index=+e.target.dataset.slot, next=index+step;
    if(next<0||next>=168||Math.abs(step)===1&&Math.floor(index/24)!==Math.floor(next/24)) return;
    const target=$('[data-slot="'+next+'"]');
    selectSlot(target);
    target.focus();
  });
  function showLicense(e) {
    if(!e.target.closest('.brand')) return;
    e.preventDefault();
    open('license');
  }
  app.addEventListener('contextmenu',showLicense);
  app.addEventListener('keydown',e=>{
    if(e.key==='ContextMenu' || (e.shiftKey && e.key==='F10')) showLicense(e);
  });
  document.addEventListener('click',e=>{
    if(e.target===modal) {
      const b=modal.getBoundingClientRect();
      if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom) close();
      return;
    }
    const link=nav.link(e);
    if(link) {
      e.preventDefault();
      return link.hreflang?setLanguage():navigate(link);
    }
    const el=e.target.closest('button');
    if(!el)return;
    if(el.dataset.channel)return open('detail',Number(el.dataset.channel));
    if(el.dataset.slot!=null)return selectSlot(el);
    if(el.dataset.point!=null)return point(+el.dataset.point);
    const action=el.dataset.act;
    if(!action)return;
    switch(action) {
      case 'theme':
        state.theme=state.theme==='blue'?'pink':'blue';
        try{localStorage.setItem('recap-theme',state.theme);}catch{}
        return render('[data-act="theme"]');
      case 'language':return setLanguage();
      case 'viewer':case 'streamer':
        state.tab=action;
        return render('[data-act="'+action+'"]');
      case 'minutes':case 'chats':
        state.metric=action;
        selectPeak();
        $('.rhythm').outerHTML=view.rhythm();
        $('[data-act="'+action+'"]').focus({preventScroll:true});
        return;
      case 'all':
        state.query='';state.sort=state.recap.minutesWatched?'minutes':'chats';scroll=0;
        return open('all');
      case 'back':return open('all');
      case 'close':return close();
      case 'browse':return fileInput.click();
      case 'pdf':
        ++posterJob;
        close();
        requestAnimationFrame(()=>window.print());
        return;
      default:return open(action);
    }
  });
  modal.addEventListener('cancel',e=>{e.preventDefault();close();});
  modal.addEventListener('input',e=>{
    if(e.target.id==='search'){state.query=e.target.value;scroll=0;list();}
  });
  modal.addEventListener('change',e=>{
    if(e.target.id==='window-mode')dates();
    if(e.target.id==='sort'){state.sort=e.target.value;scroll=0;list();}
  });
  modal.addEventListener('submit',e=>{
    e.preventDefault();
    const selected=$('#window-mode').value;
    const mode=state.info.presets.some(p=>String(p.year)===selected)?'official':selected;
    const options={mode,start:$('#start-date').value,end:$('#end-date').value,includeVods:$('#include-vods')?.checked??true};
    if(options.start>options.end||RecapParse.diffDays(options.start,options.end)>36525){
      $('#invalid').textContent=view.t('Проверьте начало и конец периода.','Check the start and end dates.');return;
    }
    const online=$('#load-images').checked;
    state.importArt=online;
    close();update(state.raw,state.info,options,online);window.scrollTo(0,0);
  });
  document.addEventListener('change',e=>{
    if(e.target.id==='import-art') {
      state.importArt=e.target.checked;
      if(!state.recap) $('.demo-link').href=view.demoUrl();
      if(web && !state.recap) {
        $('.lang').href=view.languageUrl();
        $('a.guide').href=view.guideUrl();
      }
      $('.brand').href=view.homeUrl();
    }
  });
  fileInput.addEventListener('change',()=>load(fileInput.files[0]));
  window.addEventListener('dragover',e=>{
    if(e.dataTransfer.types.includes('Files')){e.preventDefault();$('#drop').hidden=false;}
  });
  window.addEventListener('dragleave',e=>{if(!e.relatedTarget)$('#drop').hidden=true;});
  window.addEventListener('drop',e=>{
    e.preventDefault();$('#drop').hidden=true;load(e.dataTransfer.files[0]);
  });
  const pageLang=document.documentElement.lang;
  const requestedLang=params.get('lang') || (!web && preference('language'));
  const lang=['ru','en'].includes(requestedLang)?requestedLang:pageLang;
  const page=$('.manual')?'guide':params.get('demo')==='1'?'demo':'home';
  let url=location.href;
  // Normalize old shared links without making another request.
  if(web && params.has('lang')){
    params.delete('lang');
    const other=RecapView({lang:pageLang,guide:page==='guide'}).languageUrl('');
    url=(lang===pageLang?'./':other)+(params.size?'?'+params:'')+location.hash;
  }
  nav.write(page,lang,url,true);
  visit(page,lang);
  if(window.RECAP_DEMO && page==='home' && !params.has('import')) start(personalData(RECAP_DEMO));
})();
