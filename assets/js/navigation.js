// Native links remain usable without JS, with modifiers and in new tabs.
window.RecapNavigation = {
  link(event) {
    if(event.defaultPrevented || event.button!==0 || event.ctrlKey || event.metaKey ||
       event.shiftKey || event.altKey) return;
    return event.target.closest('a[data-page],a.lang');
  },
  // Store only the screen and language. Never serialize an archive into history.
  write(page,lang,url,replace=false) {
    const method=replace?'replaceState':'pushState';
    history[method]({page,lang},'',location.protocol==='file:'?null:url);
  },
  metadata({lang,guide,recap}) {
    const pages=window.RECAP_PAGES;
    if(!pages) return;
    const type=guide?'guide':'home';
    const info=pages[lang][type];
    const $=selector=>document.querySelector(selector);
    document.title=info.title;
    $('link[rel=canonical]').href=info.url;
    $('meta[name=description]').content=info.description;
    $('meta[name=robots]').content=recap?'noindex,follow':'index,follow,max-image-preview:large';
    for(const code of ['ru','en','x-default']) {
      $('link[hreflang="'+code+'"]').href=pages[code==='en'?'en':'ru'][type].url;
    }
    for(const [name,value] of Object.entries(info.tags)) {
      const attr=name.startsWith('og:')?'property':'name';
      $(`meta[${attr}="${name}"]`).content=value;
    }
    $('script[type="application/ld+json"]').textContent=JSON.stringify(info.schema);
  }
};
