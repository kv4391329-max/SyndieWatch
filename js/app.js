'use strict';
const $=s=>document.querySelector(s),v=$('#v'),stage=$('#stage'),ui=$('#ui'),au=$('#au');
const I={play:'<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>',pause:'<svg viewBox="0 0 24 24"><path d="M7 5h4v14H7zM13 5h4v14h-4z"/></svg>',mic:'<svg viewBox="0 0 24 24"><path d="M12 15a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.9V22h2v-3.1A7 7 0 0 0 19 12z"/></svg>',off:'<svg viewBox="0 0 24 24"><path d="M19 11h-2a5 5 0 0 1-.6 2.4l1.5 1.5A7 7 0 0 0 19 11zM3.3 2 2 3.3l6.9 6.9V12a3 3 0 0 0 4.4 2.6l1.5 1.5a5 5 0 0 1-8.8-3.1H5a7 7 0 0 0 6 6.9V22h2v-3.1c.9-.1 1.7-.4 2.4-.8l5.3 5.3 1.3-1.3zM15 6a3 3 0 0 0-5.9-.8L15 11.1z"/></svg>',fs:'<svg viewBox="0 0 24 24"><path d="M5 5h5v2H7v3H5zm9 0h5v5h-2V7h-3zM5 14h2v3h3v2H5zm12 0h2v5h-5v-2h3z"/></svg>'};
const AL='23456789abcdefghjkmnpqrstuvwxyz',PRE='syndiewatch-';
const rnd=()=>Array.from(crypto.getRandomValues(new Uint8Array(8)),b=>AL[b%AL.length]).join('');
const fmt=s=>{s=Math.max(0,s|0);const h=s/3600|0,m=(s%3600)/60|0,c=s%60;return(h?h+':'+String(m).padStart(2,'0'):m)+':'+String(c).padStart(2,'0')};
const note=t=>{$('#note').innerHTML=t||''};
const show=id=>document.querySelectorAll('.view').forEach(e=>e.classList.toggle('on',e.id===id));
const status=(ok,t)=>{$('#dot').classList.toggle('ok',ok);$('#stt').textContent=t};
let ac,gain,tt,key='',peer,conn,host=false,mic,ign=false,mine=null,theirs=null,beat,hideT,wl,drag=false,room='';
$('#pp').innerHTML=I.play;$('#mic').innerHTML=I.mic;$('#fs').innerHTML=I.fs;

async function getStream(){
  try{mic=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}});return mic}
  catch{note('Микрофон недоступен. Вы слышите собеседника, он вас нет.');
    return ac.createMediaStreamDestination().stream}
}
async function enter(code,isHost){
  host=isHost;room=code;$('#err').textContent='';ac=ac||new AudioContext();ac.resume();if(!gain){gain=ac.createGain();gain.gain.value=+$('#vv').value;gain.connect(ac.destination)}
  const stream=await getStream();
  peer=new Peer(isHost?PRE+code:undefined,{config:{iceServers:[{urls:'stun:stun.l.google.com:19302'},{urls:'stun:stun1.l.google.com:19302'}]}});
  peer.on('error',e=>{
    if(e.type==='unavailable-id'&&isHost)return enter(rnd(),true);
    if(!isHost){show('home');$('#err').textContent=e.type==='peer-unavailable'?'Комната не найдена. Проверьте код.':'Нет связи с сервером. Попробуйте ещё раз.'}
    else status(false,'Ошибка связи')});
  peer.on('call',c=>{if(host&&au.srcObject)return c.close();c.answer(stream);c.on('stream',s=>setVoice(s))});
  peer.on('disconnected',()=>{try{peer.reconnect()}catch{}});
  peer.on('open',()=>{
    show('room');history.replaceState(null,'','?r='+code);
    if(isHost)peer.on('connection',c=>{if(conn&&conn.open)return c.close();link(c)});
    else{link(peer.connect(PRE+code,{reliable:true,serialization:'json'}));
      peer.call(PRE+code,stream).on('stream',s=>setVoice(s))}
  });
}
function setVoice(s){au.srcObject=s;au.muted=true;ac.createMediaStreamSource(s).connect(gain)}
function link(c){
  conn=c;
  c.on('open',()=>{status(true,'Вы вместе');if(mine)send({t:'file',...mine});if(host){clearInterval(beat);beat=setInterval(()=>send({t:'sync',time:v.currentTime,p:v.paused}),3000)}});
  c.on('data',onMsg);
  c.on('close',()=>{status(false,'Собеседник вышел');clearInterval(beat);au.srcObject=null;v.playbackRate=1});
}
const send=m=>{if(conn&&conn.open)conn.send(m)};
const apply=f=>{ign=true;f();setTimeout(()=>{ign=false},600)};
function onMsg(m){
  if(!m||typeof m.t!=='string')return;
  if(m.t==='play')toast('Собеседник: пуск');if(m.t==='pause')toast('Собеседник: пауза');if(m.t==='seek')toast('Собеседник перемотал: '+fmt(m.time));if(m.t==='url'&&typeof m.u==='string'&&m.u.length<2000)invite(m.u);
  if(m.t==='file'&&Number.isFinite(m.dur)){theirs=m;check()}
  if(!v.src||!Number.isFinite(m.time??0))return;
  if(m.t==='play')apply(()=>{if(Math.abs(v.currentTime-m.time)>.4)v.currentTime=m.time;v.playbackRate=1;v.play().catch(()=>note('Нажмите «Пуск», браузер не дал запустить сам.'))});
  if(m.t==='pause')apply(()=>{v.pause();v.currentTime=m.time});
  if(m.t==='seek')apply(()=>{v.currentTime=m.time});
  if(m.t==='sync'&&!host){
    const d=m.time-v.currentTime;
    if(m.p!==v.paused)apply(()=>m.p?v.pause():v.play().catch(()=>{}));
    if(m.p||Math.abs(d)>1.5){if(Math.abs(d)>.4)apply(()=>{v.currentTime=m.time});v.playbackRate=1}
    else v.playbackRate=Math.abs(d)>.25?(d>0?1.06:.94):1;
  }
}
function check(){
  if(!mine||!theirs)return;
  note(Math.abs(mine.dur-theirs.dur)<2?'':'Файлы разной длины: <b>'+fmt(mine.dur)+'</b> и <b>'+fmt(theirs.dur)+'</b>. Тайминги могут не совпасть.');
}
/* player */
$('#choose').onclick=()=>$('#file').click();
$('#file').onchange=e=>{
  const f=e.target.files[0];if(!f)return;
  if(v.src)URL.revokeObjectURL(v.src);
  v.src=URL.createObjectURL(f);$('#pick').classList.add('off');
  v.onloadedmetadata=()=>{mine={name:f.name.slice(0,120),size:f.size,dur:v.duration};send({t:'file',...mine});check();showUi();resume(f)};
  v.onerror=()=>{$('#pick').classList.remove('off');note('Этот формат не открывается в браузере. Лучше MP4 (H.264).')};
};
const tog=()=>{if(!v.src)return;v.paused?v.play():v.pause()};
const skip=d=>{if(!v.src)return;v.currentTime=Math.min(Math.max(0,v.currentTime+d),v.duration||1e9);const el=$(d<0?'#fl':'#fr');el.textContent=(d<0?'−':'+')+Math.abs(d)+' c';el.classList.remove('go');void el.offsetWidth;el.classList.add('go')};
function hideUi(){clearTimeout(hideT);ui.classList.remove('show');if(inFs())stage.classList.add('hide')}
function showUi(){
  ui.classList.add('show');stage.classList.remove('hide');clearTimeout(hideT);
  if(!v.paused&&!drag)hideT=setTimeout(()=>{ui.classList.remove('show');if(inFs())stage.classList.add('hide')},3000);
}
const inFs=()=>document.fullscreenElement===stage||document.webkitFullscreenElement===stage||stage.classList.contains('pfs');
function fs(){
  if(inFs()){(document.exitFullscreen||document.webkitExitFullscreen||(()=>{})).call(document);stage.classList.remove('pfs');screen.orientation?.unlock?.();return}
  const r=stage.requestFullscreen||stage.webkitRequestFullscreen;
  if(r){r.call(stage).then?.(()=>screen.orientation?.lock?.('landscape').catch(()=>{}))}else stage.classList.add('pfs');
}
v.onplay=async()=>{$('#pp').innerHTML=I.pause;if(!ign)send({t:'play',time:v.currentTime});showUi();try{wl=await navigator.wakeLock?.request('screen')}catch{}};
v.onpause=()=>{save();$('#pp').innerHTML=I.play;if(!ign)send({t:'pause',time:v.currentTime});showUi();wl?.release?.().catch(()=>{})};
v.onseeked=()=>{if(!ign)send({t:'seek',time:v.currentTime})};
let raf=0;
v.ontimeupdate=()=>{if(raf||!ui.classList.contains('show'))return;raf=requestAnimationFrame(()=>{raf=0;if(!drag)$('#seek').value=v.duration?v.currentTime/v.duration*1000:0;$('#tm').textContent=fmt(v.currentTime)+' / '+fmt(v.duration||0)})};
const sk=$('#seek');
sk.oninput=()=>{drag=true;if(v.duration)$('#tm').textContent=fmt(sk.value/1000*v.duration)+' / '+fmt(v.duration)};
sk.onchange=()=>{if(v.duration)v.currentTime=sk.value/1000*v.duration;drag=false;showUi()};
$('#pp').onclick=tog;$('#fs').onclick=fs;
$('#vol').oninput=e=>{v.volume=e.target.value};
$('#mic').onclick=()=>{if(!mic)return;const t=mic.getAudioTracks()[0];t.enabled=!t.enabled;$('#mic').innerHTML=t.enabled?I.mic:I.off;$('#mic').classList.toggle('off',!t.enabled)};
/* gestures: двойной тап слева/справа ±10 c, по центру полный экран; одиночный тап показывает панель */
let last=0,tapT;
stage.addEventListener('pointerup',e=>{
  if(e.target.closest('.ui,.pick,.inv'))return;
  const r=stage.getBoundingClientRect(),x=(e.clientX-r.left)/r.width,n=Date.now();
  if(n-last<300){clearTimeout(tapT);last=0;x<.33?skip(-10):x>.67?skip(10):fs();showUi()}
  else{last=n;tapT=setTimeout(()=>{if(e.pointerType==='mouse'){tog()}else{ui.classList.contains('show')&&!v.paused?ui.classList.remove('show'):showUi()}},300)}
});
stage.addEventListener('pointermove',e=>{if(e.pointerType!=='mouse')return;const r=stage.getBoundingClientRect();if(inFs()&&(e.clientX<=2||e.clientX>=r.right-3||e.clientY<=2))return hideUi();showUi()});
stage.addEventListener('pointerleave',e=>{if(e.pointerType==='mouse'&&!v.paused)hideUi()});
document.addEventListener('mouseleave',()=>{if(!v.paused)hideUi()});
ui.addEventListener('pointerenter',()=>{clearTimeout(hideT)});
ui.addEventListener('pointerleave',showUi);
addEventListener('keydown',e=>{
  if(e.target.tagName==='INPUT'&&e.target.type==='text')return;
  if(e.code==='Space'){e.preventDefault();tog()}
  else if(e.code==='ArrowRight')skip(10);else if(e.code==='ArrowLeft')skip(-10);
  else if(e.code==='KeyF')fs();else if(e.code==='KeyM')$('#mic').click();showUi();
});
document.addEventListener('fullscreenchange',showUi);
function toast(t){const e=$('#toast');e.textContent=t;e.classList.add('on');clearTimeout(tt);tt=setTimeout(()=>e.classList.remove('on'),2200)}
function save(){try{if(key&&v.currentTime>10)localStorage.setItem(key,v.currentTime|0)}catch{}}
function resume(f){key='sw:'+f.name.slice(0,120)+f.size;try{const t=+localStorage.getItem(key);if(t>10&&t<v.duration-30){apply(()=>{v.currentTime=t});toast('Продолжаем с '+fmt(t))}}catch{}}
$('#vv').oninput=e=>{gain.gain.value=+e.target.value};
$('#cc').onclick=()=>{const t=v.textTracks[0];if(t){t.mode=t.mode==='showing'?'hidden':'showing';toast(t.mode==='showing'?'Субтитры включены':'Субтитры выключены')}else $('#sub').click()};
$('#sub').onchange=async e=>{const f=e.target.files[0];if(!f)return;const b=await f.arrayBuffer();let t;try{t=new TextDecoder('utf-8',{fatal:true}).decode(b)}catch{t=new TextDecoder('windows-1251').decode(b)}
  if(!/^\uFEFF?WEBVTT/.test(t))t='WEBVTT\n\n'+t.replace(/\r/g,'').replace(/(\d\d:\d\d:\d\d),(\d{3})/g,'$1.$2');
  v.querySelectorAll('track').forEach(x=>x.remove());const k=document.createElement('track');k.kind='subtitles';k.default=true;k.src=URL.createObjectURL(new Blob([t],{type:'text/vtt'}));v.append(k);k.track.mode='showing';toast('Субтитры включены');e.target.value=''};
let hls;
function loadUrl(u,fromPeer){
  let x;try{x=new URL(u)}catch{return toast('Некорректная ссылка')}
  if(x.protocol!=='https:')return toast('Нужна ссылка, которая начинается с https://');
  if(/youtu\.?be|vimeo\.com/i.test(x.hostname))return toast('Нужна прямая ссылка на видеофайл, а не страница сайта');
  if(v.src.startsWith('blob:'))URL.revokeObjectURL(v.src);
  if(hls){hls.destroy();hls=null}
  $('#pick').classList.add('off');$('#inv').classList.remove('on');
  v.onloadedmetadata=()=>{mine={name:x.hostname,size:0,dur:v.duration};send({t:'file',...mine});check();showUi();resume({name:x.pathname.slice(-100),size:0})};
  v.onerror=()=>{mine=null;$('#pick').classList.remove('off');toast('Не открылось. Нужна прямая ссылка на видео (.mp4, .webm, .m3u8)')};
  if(/\.m3u8$/i.test(x.pathname)&&!v.canPlayType('application/vnd.apple.mpegurl')){
    const go=()=>{hls=new Hls();hls.loadSource(u);hls.attachMedia(v);hls.on(Hls.Events.ERROR,(_,d)=>{if(d.fatal)v.onerror()})};
    if(window.Hls)go();else{const s=document.createElement('script');s.src='js/hls.light.min.js';s.onload=go;document.head.append(s)}
  }else v.src=u;
  if(!fromPeer)send({t:'url',u});
}
function invite(u){let x;try{x=new URL(u)}catch{return}if(x.protocol!=='https:')return;$('#invt').textContent='Собеседник предлагает видео: '+x.hostname;$('#inv').classList.add('on');$('#invb').onclick=()=>loadUrl(u,true)}
$('#go').onclick=()=>loadUrl($('#url').value.trim());
$('#url').onkeydown=e=>{if(e.key==='Enter')$('#go').click()};
$('#src').onclick=()=>{if(mine)$('#pick').classList.toggle('off')};
/* комнаты */
$('#copy').onclick=async e=>{const u=location.origin+location.pathname+'?r='+room;try{await navigator.clipboard.writeText(u);e.target.textContent='Ссылка скопирована'}catch{note(u)}setTimeout(()=>{e.target.textContent='Скопировать ссылку'},1800)};
$('#create').onclick=()=>enter(rnd(),true);
$('#join').onclick=()=>{const c=$('#code').value.trim().toLowerCase().replace(/[^a-z0-9]/g,'');if(c.length<6){$('#err').textContent='Введите код комнаты.';return}enter(c,false)};
$('#code').onkeydown=e=>{if(e.key==='Enter')$('#join').click()};
const q=new URLSearchParams(location.search).get('r');if(q)$('#code').value=q.replace(/[^a-z0-9]/gi,'').slice(0,8);
addEventListener('pagehide',()=>{save();try{peer?.destroy()}catch{}});
if('serviceWorker'in navigator)addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(()=>{}));
