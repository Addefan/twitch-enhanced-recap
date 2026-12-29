// The guide is readable without scripts. Enhance the logo and honor the saved theme.
(() => {
  try {
    if(localStorage.getItem('recap-theme')==='pink') {
      document.documentElement.dataset.theme='pink';
      document.querySelector('meta[name=theme-color]').content='#7105b2';
    }
  } catch {}
  const logo=document.querySelector('.brand img').src;
  const dialog=document.querySelector('dialog');
  if(location.protocol!=='file:') RecapLanguage.listen((lang,info)=>{
    const template=document.createElement('template');
    template.innerHTML=info.body;
    template.content.querySelector('.brand img').src=logo;
    document.querySelector('.manual').replaceWith(template.content.querySelector('.manual'));
    dialog.replaceChildren(...template.content.querySelector('dialog').childNodes);
    document.querySelector('.lang').focus({preventScroll:true});
  });
  function showLicense(event) {
    if(!event.target.closest('.brand')) return;
    event.preventDefault();
    document.body.style.setProperty('--scrollbar-width',window.innerWidth-document.documentElement.clientWidth+'px');
    dialog.querySelector('pre').textContent=document.getElementById('license-text').textContent;
    dialog.showModal();
    dialog.scrollTop=0;
  }
  document.addEventListener('contextmenu',showLicense);
  document.addEventListener('keydown',e=>{
    if(e.key==='ContextMenu' || (e.shiftKey && e.key==='F10')) showLicense(e);
  });
  dialog.addEventListener('click',e=>{if(e.target===dialog) dialog.close()});
})();
