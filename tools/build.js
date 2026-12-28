// Bundle the portable page with an explicit list of assets.
// Inline images also keep canvases exportable when opening directly via file://.
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = file=>fs.readFileSync(path.join(root,file),'utf8');
const uri = (file,type='image/png')=>'data:'+type+';base64,'+fs.readFileSync(path.join(root,file)).toString('base64');
const script = src=>'<script>\n'+src.replace(/<\/script/gi,'<\\/script')+'\n</script>';
const local = file=>script(read('assets/'+file+'.js'));
const css = read('assets/fonts/font.css') + read('assets/css/style.css').replace(
  /\.\.\/fonts\/([\w-]+.woff2)/g,(_,name)=>uri('assets/fonts/'+name,'font/woff2'));
const template = read('tools/page.html')
  .replace('<!-- license -->',()=>read('LICENSE'))
  .replace('../assets/art/favicon-32.png',uri('assets/art/favicon-32.png'))
  .replace('../assets/art/favicon-16.png',uri('assets/art/favicon-16.png'))
  .replace('<!-- styles -->',()=>'<style>'+css+'</style>');
const props = Object.fromEntries(['twitch','controller','dice','glasses','heart','crown','keyboard','live'].map(name=>[name,uri('assets/art/'+name+'.png')]));
const sources = [local('vendor/jszip.min'),local('vendor/papaparse.min'),local('js/parse'),local('js/images'),
  local('js/sample'),script('window.ART='+JSON.stringify(props)+';')];
// Link each Pages build to its own sources, including when built in a fork.
const {GITHUB_REPOSITORY:repo='',GITHUB_SHA:sha=''}=process.env;
if (/^[\w-]+\/[\w.-]+$/.test(repo) && /^[a-f0-9]{40}$/.test(sha)) {
  sources.push(script(`window.RECAP_SOURCE="https://github.com/${repo}/tree/${sha}";`));
}
sources.push(local('js/render'),local('js/poster'),local('js/app'));
const html = template.replace('<!-- scripts -->',()=>sources.join('\n'))+
 '\n<!-- Instrument Sans license\n'+read('assets/fonts/OFL.txt')+'\n-->';

if (require.main === module) {
  fs.mkdirSync(path.join(root,'dist'),{recursive:true});
  fs.writeFileSync(path.join(root,'dist/index.html'),html);
  console.log('dist/index.html', Math.round(Buffer.byteLength(html)/1024)+' KiB');
}
module.exports=html;
