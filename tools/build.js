// The portable build is self-contained. Pages shares scripts and media across languages.
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const site=require('./site');
const guide=require('./guide');
const root=path.join(__dirname,'..');
const read=file=>fs.readFileSync(path.join(root,file),'utf8');
const uri=(file,type='image/png')=>'data:'+type+';base64,'+fs.readFileSync(path.join(root,file)).toString('base64');
const script=src=>'<script>\n'+src.replace(/<\/script/gi,'<\\/script')+'\n</script>';
const {GITHUB_REPOSITORY:repo='',GITHUB_SHA:sha=''}=process.env;
const source=/^[\w-]+\/[\w.-]+$/.test(repo) && /^[a-f0-9]{40}$/.test(sha)
  ? `https://github.com/${repo}/tree/${sha}` : 'https://github.com/Addefan/twitch-enhanced-recap';
const window={RECAP_SOURCE:source};
vm.runInNewContext(read('assets/js/render.js'),{window,URLSearchParams});
const template=read('tools/page.html')
  .replace('../assets/art/favicon-32.png',uri('assets/art/favicon-32.png'))
  .replace('../assets/art/favicon-16.png',uri('assets/art/favicon-16.png'));
const css=read('assets/fonts/font.css')+read('assets/css/style.css').replace(
  /\.\.\/fonts\/([\w-]+.woff2)/g,(_,name)=>uri('assets/fonts/'+name,'font/woff2'));
const license='\n<!-- Instrument Sans license\n'+read('assets/fonts/OFL.txt')+'\n-->';
const art=['twitch','controller','dice','glasses','heart','crown','keyboard','live'];
const scripts=['vendor/jszip.min','vendor/papaparse.min','js/parse','js/images','js/sample',
  'js/render','js/poster','js/app'].map(file=>read('assets/'+file+'.js'));

// Keep the static HTML and in-page translations in sync without fetching another page.
function languageScript(manual=false) {
  const pages=Object.fromEntries(site.languages.map(lang=>{
    const info=site.pageInfo(lang,manual);
    if(manual) info.body=guide(window.RecapView({lang,web:true}),'',source);
    return [lang,info];
  }));
  return 'const recapPages='+JSON.stringify(pages)+';\n'+read('assets/js/language.js');
}
const guideScript=languageScript(true)+'\n;\n'+read('assets/js/guide.js');

function bundle(hosted) {
  const props=hosted
    ? `Object.fromEntries(${JSON.stringify(art)}.map(name=>[name,new URL(name+'.png',document.currentScript.src).href]))`
    : JSON.stringify(Object.fromEntries(art.map(name=>[name,uri('assets/art/'+name+'.png')])));
  const sources=[`window.ART=${props};\nwindow.RECAP_SOURCE=${JSON.stringify(source)};`,languageScript(),...scripts];
  return hosted?sources.join('\n;\n'):sources.map(script).join('\n');
}

function page(lang,manual=false,hosted=false) {
  const view=window.RecapView({lang,web:true,importArt:true});
  const base=(manual?'../':'')+(lang==='en'?'../':'')+'media/';
  const version=/^[a-f0-9]{40}$/.test(sha)?'?v='+sha.slice(0,12):'';
  const picture=name=>hosted?base+name+'.png':uri('assets/art/'+name+'.png');
  const styles=hosted?`<link rel="stylesheet" href="${base}site.css${version}">`:
    '<style>'+css+(manual?read('tools/guide.css'):'')+'</style>';
  let html=template.replace('{{lang}}',lang)
    .replace('<!-- metadata -->',()=>site.metadata(lang,manual))
    .replace('<!-- styles -->',()=>styles);
  if(hosted) html=html.replace("img-src data:","img-src 'self' data:")
    .replace("script-src 'unsafe-inline';","script-src 'self';")
    .replace("style-src 'unsafe-inline'","style-src 'self' 'unsafe-inline'");
  const js=hosted?`<script src="${base}${manual?'guide':'app'}.js${version}"></script>`:
    manual?script(guideScript):bundle(false);
  html=html.replace('<!-- license -->',()=>read('LICENSE')).replace('<!-- scripts -->',()=>js);
  if(manual) return html.replace(/<!-- content -->[\s\S]*?<!-- end content -->/,
    ()=>guide(view,picture('twitch'),source)+'\n  ')+license;

  const fallback=view.t('Чтобы открыть архив, включите JavaScript.','Enable JavaScript to open an archive.');
  const landing=view.page().replace(/data-art="(\w+)"/g,(attr,name)=>
    hosted || name==='twitch'?attr+' src="'+picture(name)+'"':attr)
    .replace('<div class="filebox">','<noscript><p>'+fallback+'</p></noscript><div class="filebox">');
  return html.replace('<!-- landing -->',()=>landing)+license;
}

function build(dest,hosted=false) {
  function write(name,data) {
    const file=path.join(dest,name);
    fs.mkdirSync(path.dirname(file),{recursive:true});
    fs.writeFileSync(file,data);
  }
  if(hosted) {
    write('media/site.css',css+read('tools/guide.css'));
    write('media/app.js',bundle(true));
    write('media/guide.js',guideScript);
    for(const name of art) write('media/'+name+'.png',fs.readFileSync(path.join(root,'assets/art',name+'.png')));
  }
  for(const lang of site.languages) {
    const dir=lang==='en'?'en/':'';
    write(dir+'index.html',page(lang,false,hosted));
    write(dir+'guide/index.html',page(lang,true,hosted));
    write('recap-'+lang+'.png',fs.readFileSync(path.join(root,'assets/social/recap-'+lang+'.png')));
  }
  for(const [name,content] of Object.entries(site.searchFiles())) write(name,content);
}
if(require.main===module) build(path.join(root,'dist'),process.argv.includes('--pages'));
module.exports={page,build};
