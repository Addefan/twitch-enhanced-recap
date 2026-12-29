// The guide is readable without scripts. Enhance the logo and honor the saved theme.
(() => {
  try {
    if(localStorage.getItem('recap-theme')==='pink') {
      document.documentElement.dataset.theme='pink';
      document.querySelector('meta[name=theme-color]').content='#7105b2';
    }
  } catch {}
  const brand=document.querySelector('.brand');
  const dialog=document.querySelector('dialog');
  function showLicense(event) {
    event.preventDefault();
    document.body.style.setProperty('--scrollbar-width',window.innerWidth-document.documentElement.clientWidth+'px');
    dialog.querySelector('pre').textContent=document.getElementById('license-text').textContent;
    dialog.showModal();
    dialog.scrollTop=0;
  }
  brand.addEventListener('contextmenu',showLicense);
  brand.addEventListener('keydown',e=>{
    if(e.key==='ContextMenu' || (e.shiftKey && e.key==='F10')) showLicense(e);
  });
  dialog.addEventListener('click',e=>{if(e.target===dialog) dialog.close()});
})();
