// Only intercept ordinary clicks. The links still work without JS and in new tabs.
const RecapLanguage = {
  listen(render) {
    document.addEventListener('click',event=>{
      if(event.defaultPrevented || event.button!==0 || event.ctrlKey || event.metaKey ||
         event.shiftKey || event.altKey) return;
      const link=event.target.closest('a.lang');
      if(!link) return;
      const url=new URL(link.href);
      url.hash=location.hash;
      event.preventDefault();
      const lang=link.hreflang;
      this.activate(lang,url);
      render(lang,recapPages[lang]);
    });
  },
  activate(lang,url) {
    const info=recapPages[lang];
    history.replaceState(history.state,'',url);
    document.documentElement.lang=lang;
    document.title=info.title;
    document.querySelector('link[rel=canonical]').href=info.url;
    document.querySelector('meta[name=description]').content=info.description;
    for(const [name,value] of Object.entries(info.tags)) {
      const attr=name.startsWith('og:')?'property':'name';
      document.querySelector(`meta[${attr}="${name}"]`).content=value;
    }
    document.querySelector('script[type="application/ld+json"]').textContent=JSON.stringify(info.schema);
  }
};
