// Standalone 4:5 share card. Render from the same formatted values as the screen.
window.makePoster = async function (state, view, cancelled=()=>false) {
  const {t,bitmap,draw,labels,values,channel,duration,chats,num} = view;
  const checkCancelled=()=>{if(cancelled()) throw new Error('Poster cancelled');};
  const r=state.recap, broadcaster=state.tab==='streamer'?r.broadcaster:null;
  const styles=getComputedStyle(document.documentElement);
  const color=key=>styles.getPropertyValue('--'+key).trim();
  const paper=color('paper'), ink=color('ink'), accent=color('accent');
  const pink=state.theme==='pink';
  const canvas=document.createElement('canvas');
  canvas.width=1600; canvas.height=2000;
  const c=canvas.getContext('2d');
  const [logo,die,pad,glasses,live]=await Promise.all(['twitch','dice','controller','glasses','live'].map(x=>bitmap(ART[x])));
  checkCancelled();
  await document.fonts.ready;
  checkCancelled();
  c.textAlign='center'; c.textBaseline='middle';
  function rect(x,y,w,h,rad,color=paper) {
    c.fillStyle=color;c.beginPath();c.roundRect(x,y,w,h,rad);c.fill();
  }
  function font(size,weight) {
    c.font=`${weight} ${size}px "Instrument Sans", Inter, Arial, sans-serif`;
    c.letterSpacing=(-.025*size)+'px';
  }
  function text(str,x,y,size,weight=550,color=ink,max=1450){
    font(size,weight);
    const width=c.measureText(str).width;
    if(width>max) font(size*max/width,weight);
    c.fillStyle=color;c.fillText(str,x,y);
  }
  function airtime(value,x,y) {
    // Keep digits and smaller units on one baseline in either language.
    const parts=value.split(/( ?[a-zа-я]+)/gi);
    c.save();
    c.textAlign='left'; c.textBaseline='alphabetic';
    const widths=parts.map((part,i)=>{font(i%2?75:134,560);return c.measureText(part).width;});
    const width=widths.reduce((sum,w)=>sum+w,0);
    const scale=Math.min(1,423/width);
    font(134,560);
    c.translate(x,y);
    c.scale(scale,scale);
    const baseline=c.measureText('8').actualBoundingBoxAscent/2;
    let left=-width/2;
    c.fillStyle=ink;
    parts.forEach((part,i)=>{
      font(i%2?75:134,560);
      c.fillText(part,left,baseline);
      left+=widths[i];
    });
    c.restore();
  }
  function pill(str,x,y,size=28,max=480) {
    font(size,550);
    const w=Math.min(max,c.measureText(str).width+44);
    rect(x-w/2,y-29,w,58,29,accent);text(str,x,y+1,size,550,ink,w-30);
  }
  function star(x,y,s,angle=0) {
    c.save();c.translate(x,y);c.rotate(angle);c.beginPath();c.moveTo(0,-s);
    for(let i=0;i<4;i++){c.quadraticCurveTo(s*.035,-s*.035,s,0);c.rotate(Math.PI/2);}
    c.shadowColor='#dbf4ff';c.shadowBlur=22;c.fillStyle='#fff';c.fill();c.restore();
  }
  async function avatar(key,x,y,size){
    checkCancelled();
    c.save();c.beginPath();c.arc(x,y,size/2,0,Math.PI*2);c.clip();
    rect(x-size/2,y-size/2,size,size,0,'#7424cf');
    if(!await draw(c,'channels',key,x-size/2,y-size/2,size,size)){
      checkCancelled();
      text(channel(key).slice(0,2).toUpperCase(),x,y,size*.38,640,'white');
    }
    c.restore();
  }
  const bg=c.createRadialGradient(800,930,40,800,930,1065);
  const stops=pink?[[0,'#ff4328'],[.32,'#fc2547'],[.7,'#fc14cd'],[1,'#8107ac']]:
    [[0,'#00159d'],[.32,'#2064ff'],[.66,'#006347'],[1,'#00159d']];
  for(const [offset,fill] of stops) bg.addColorStop(offset,fill);
  c.fillStyle=bg;c.fillRect(0,0,1600,2000);
  c.drawImage(logo,52,48,222,75);
  text(view.title,423,64,44,610,'white',262);
  text(view.byline,423,109,32,520,color('tint'));
  c.drawImage(die,-338,144,750,750);
  c.save();c.translate(1820,-160);c.scale(-1,1);c.drawImage(pad,0,0,780,780);c.restore();
  star(651,167,46,.31);star(605,213,22,.24);star(1312,429,52,-.26);star(1376,492,28,-.18);
  await avatar(r.username.toLowerCase(),800,236,266);
  text(r.username||'Twitch',800,441,86,640,'white',850);
  text(view.dates,800,517,32,520,'white');
  for(let i=0;i<3;i++){
    const x=281+519*i;
    rect(x-244,597,488,304,26);
    pill(labels[i],x,660,29,456);
    if(broadcaster && i===0) airtime(values[i],x,794);
    else text(values[i],x,794,134,560,ink,423);
  }
  if(broadcaster) {
    rect(37,938,1526,895,26);
    pill(t('Категории в эфире','Streamed categories'),800,1022);
    c.drawImage(live,1300,810,360,360);
    const categories=broadcaster.categories.slice(0,6);
    categories.forEach((g,i)=>{
      const y=1143+110*i;
      text(g.display||t('Без категории','Uncategorized'),530,y,42,625,ink,820);
      text(duration(g.minutes),1280,y,40,550,ink,380);
      rect(121,y+36,1358,12,6,'#dfd0fc');
      rect(121,y+36,1358*g.minutes/broadcaster.minutes,12,6,color('chart'));
    });
  } else {
    const top=r.topStreamers.length?r.topStreamers.slice(0,5):[...r.allChannels].sort((a,b)=>b.chats-a.chats).slice(0,5);
    rect(37,938,1526,446,26);
    pill(top.length?view.favorites:t('Дней подряд на Twitch','Longest streak in days'),800,1002,30);
    c.drawImage(glasses,1294,738,442,442);
    if(!top.length)text(num(r.longestStreak.days),800,1195,100);
    for (const [i,s] of top.entries()){
      const x=800+(i-(top.length-1)/2)*298;
      await avatar(s.key,x,1140,155);
      rect(x+34,1171,47,47,24,accent);
      text(i+1,x+57,1196,27,680);
      text(channel(s.key),x,1254,36,680,ink,280);
      text(r.available.watch?duration(s.minutes):'—',x,1299,29);
      text(r.available.chat?chats(s.chats):'—',x,1340,27,520,ink,276);
    }
    const games = r.topCategories, emote=r.topEmotes[0];
    const mainWidth=emote&&games.length?1166:1526;
    if(games.length) {
      rect(37,1420,mainWidth,432,26);pill(view.catLabel,37+mainWidth/2,1484);
      for(const [i,g] of games.entries()) {
        const x=37+mainWidth/2+(i-(games.length-1)/2)*224;
        c.save();rect(x-99,1539,198,264,16,'#d7c6ff');c.clip();
        if(!await draw(c,'games',g.key,x-99,1539,198,264)){
          const words=g.display.split(' '), lines=[''];
          for(const word of words){
            if(lines.at(-1).length+word.length>13 && lines.at(-1)) lines.push('');
            lines[lines.length-1]=(lines.at(-1)+' '+word).trim();
          }
          lines.slice(0,5).forEach((line,j)=>text(line,x,1668+(j-(Math.min(5,lines.length)-1)/2)*32,25,640,ink,176));
        }
        c.restore();pill(duration(g.minutes),x,1803,23,194);
      }
    }
    if(emote){
      const x=games.length?1401:800;
      rect(games.length?1239:37,1420,games.length?324:1526,432,26);
      pill(view.emoteLabel,x,1484,27,299);
      const drawn=await draw(c,'emotes',emote.id,x-90,1558,180,180);
      checkCancelled();
      if(!drawn)c.drawImage(await bitmap(ART.heart),x-100,1548,200,200);
      text(view.emoteName(emote)+' × '+num(emote.count),x,1799,35,630,ink,games.length?290:1200);
    }
    if(!emote&&!games.length) {
      rect(37,1420,1526,432,26);
      pill(t('Дней подряд на Twitch','Longest streak in days'),800,1484);
      text(num(r.longestStreak.days),800,1660,120);
    }
  }
  text(broadcaster?t('Стример','Streamer'):t('Зритель','Viewer'),160,1925,40,560,'white');
  text('#TwitchRecap',1398,1925,42,570,'white');
  return canvas;
};
