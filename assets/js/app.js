(() => {
  'use strict';
  const $ = sel=>document.querySelector(sel);
  const app=$('#app'), modal=$('#modal'), fileInput=$('#file-input'), loading=$('#loading');
  const params=new URLSearchParams(location.search);
  const web=location.protocol!=='file:' && !!$('link[rel="canonical"]');
  // Old shared links may specify the language in the query. Keep demo and privacy flags.
  if(web && params.has('lang')){
    const requested=params.get('lang');
    params.delete('lang');
    const other=(requested==='en'||requested==='ru') && requested!==document.documentElement.lang;
    const path=other?(requested==='en'?'en/':'../'):'./';
    const url=path+(params.size?'?'+params:'')+location.hash;
    if(other) RecapLanguage.activate(requested,url);
    else history.replaceState(history.state,'',url);
  }
  function preference(key) {
    try {return localStorage.getItem('recap-'+key);} catch {}
  }
  const pageLang=document.documentElement.lang;
  const state={
    web,lang:web?pageLang:(params.get('lang')||preference('language')||pageLang)==='en'?'en':'ru',
    tab:'viewer',recap:null,raw:null,
    theme:preference('theme')==='pink'?'pink':'blue',
    images:{channels:{},games:{}},online:false,importArt:params.get('images')!=='0',bitmaps:new Map(),metric:'minutes'
  };
  let view, prevFocus, panel, detailRank, scroll=0, revision=0, posterURL;
  const requested=new Set();
  const frame=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  function render(focus) {
    document.documentElement.lang=state.lang;
    document.documentElement.dataset.theme=state.theme;
    $('meta[name="theme-color"]').content=state.theme==='pink'?'#7105b2':'#00159d';
    view=RecapView(state);
    if(state.recap || !web) document.title='Twitch '+view.title+(state.demo?view.t(' · Демо',' · Demo'):state.recap?.username?' · '+state.recap.username:'');
    // Keep the decorative stage mounted when switching language, theme or tab.
    const content=focus && app.querySelector('.page-body');
    if(content) content.innerHTML=view.pageBody();
    else app.innerHTML=view.page();
    view.hydrate(content || app);
    $('#drop').textContent=view.t('Отпустите архив здесь','Drop archive here');
    if(focus) app.querySelector(focus)?.focus({preventScroll:true});
  }
  function setLanguage(lang) {
    state.lang=lang;
    try{localStorage.setItem('recap-language',lang);}catch{}
    render('.lang');
  }
  if(web) RecapLanguage.listen(setLanguage);
  function selectPeak() {
    const r=state.recap, items=r.windowDays>31?r.monthly:r.daily;
    state.index=items.reduce((best,p,i)=>p[state.metric]>items[best][state.metric]?i:best,0);
  }
  function update(data,info,options,online,demo=state.demo) {
    const recap=RecapParse.computeRecap(data,options);
    const newFile=data!==state.raw;
    if(newFile || !online) {
      state.images={channels:{},games:{}};
      state.bitmaps.clear();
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
    const token=revision;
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
      if(token!==revision)return;
      Object.assign(state.images.channels,images.channels);
      Object.assign(state.images.games,images.games);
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
    if(modal.open) modal.close();
    panel=null;
    if(posterURL){URL.revokeObjectURL(posterURL);posterURL=null;}
    modal.innerHTML='';
    if(prevFocus?.isConnected) prevFocus.focus({preventScroll:true});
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
      window.makePoster(state,view).then(canvas=>{
        if(!preview.isConnected)return;
        canvas.toBlob(blob=>{
          if(!preview.isConnected)return;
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
      const exitDemo=state.demo;
      start(raw,online);
      // Some browsers restrict changing a local file URL.
      if(exitDemo) try{history.replaceState(null,'',view.homeUrl());}catch{}
      window.scrollTo(0,0);
    }catch{open('error');}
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
      case 'language': {
        const lang=state.lang==='ru'?'en':'ru';
        if(web) RecapLanguage.activate(lang,(lang==='en'?'en/':'../')+location.search+location.hash);
        return setLanguage(lang);
      }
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
      case 'pdf':close();window.print();return;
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
      if(web && !state.recap) $('.lang').href=(state.lang==='ru'?'en/':'../')+(state.importArt?'':'?images=0');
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
  if(params.get('demo')==='1') {
    // The sample profile should never appear as a real viewer in search results.
    if(web) $('meta[name="robots"]').content='noindex,follow';
    start(createRecapSample(),state.importArt,true);
  } else if(window.RECAP_DEMO && !params.has('import')) start(personalData(RECAP_DEMO));
  else render();
})();
