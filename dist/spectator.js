/* Free camera for checking updates. It is only an extra view: the own character
   waits safely in place and is hidden from friends until the camera is closed.
   The repository contains a hash, never the code. Code in a browser can always be
   changed by its user, so nothing secret or valuable may depend on this check. */
const Spectator=(()=>{
 const HASH='1d5c86f9b3d0ee808c8a002ebd9341b3eda25c29084a6251ccae7b3595f711f1';
 const KEY='neon-coast-spectator';
 const places=[['Werkstatt',1080,1420,70,-1.57],['Bay City',1080,3480,120,1.57],['Hafen',1440,4560,110,.9],['Brücke',3040,1900,90,2.4],['Marktplatz',12380,5700,60,-.9],['Kurpark',14450,5050,70,.6],['Über dem Ort',9300,2500,420,.78],['Dom',2160,2250,60,.45],['Hauptbahnhof',2470,2130,40,-1.57],['Rheinufer',2800,2960,60,-1.75]];
 let on=false,cam3=null,kept=null,follow=null,taps=[],wait=0;
 async function check(text){
  const sum=await hash(text);if(!sum)return false;
  // A personal code replaces the built-in one in this browser.
  return sum===(own()||HASH);
 }
 // Kept twice: a cookie also survives another port of the same computer. The mark
 // ties it to the built-in code, so a new built-in code resets a forgotten one.
 const MARK=HASH.slice(0,8)+'.';
 function own(){
  let saved='';try{saved=localStorage.getItem(KEY)||''}catch{}
  if(!saved)try{saved=(document.cookie||'').split('; ').find(c=>c.startsWith(KEY+'='))?.slice(KEY.length+1)||''}catch{}
  // Codes saved by version 48 had no mark.
  if(/^[a-f0-9]{64}$/.test(saved))return saved;
  return saved.startsWith(MARK)?saved.slice(MARK.length):'';
 }
 const clean=text=>String(text).toUpperCase().replace(/[^A-Z0-9ÄÖÜ]/g,'');
 async function hash(text){
  if(!globalThis.crypto?.subtle)return '';
  const sum=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(clean(text)));
  return [...new Uint8Array(sum)].map(b=>b.toString(16).padStart(2,'0')).join('');
 }
 // Only possible from inside the mode, and only the hash is stored.
 async function change(text){
  if(!on)return 'Öffne zuerst den Spectator-Modus.';
  if(clean(text).length<8)return 'Nimm mindestens 8 Buchstaben oder Zahlen.';
  const sum=await hash(text);if(!sum)return 'Das geht in diesem Browser nicht.';
  try{document.cookie=KEY+'='+MARK+sum+'; max-age=34560000; path=/; SameSite=Strict'}catch{}
  try{localStorage.setItem(KEY,MARK+sum)}catch{}
  if(own()!==sum)return 'Der Browser konnte den Code nicht speichern.';
  return '';
 }
 function start(){
  if(on||!started||interior||onlineKnocked){if(interior)toast('Geh zuerst aus dem Gebäude.');return false}
  if(policeDuel||ride){toast('Gerade nicht möglich.');return false}
  const p=driving?car:player;
  kept={x:player.x,y:player.y,a:player.a,cx:car.x,cy:car.y,ca:car.a,alt:car.altitude||0,health,cash,lookOffset,lookPitch};
  cam3={x:p.x-Math.cos(p.a)*90,y:p.y-Math.sin(p.a)*90,z:60+(p.altitude||0),yaw:p.a,pitch:-.08};
  follow=null;on=true;keysClear();car.speed=car.slideX=car.slideY=car.omega=0;
  document.body.classList.add('spectating');label();return true;
 }
 function stop(){
  if(!on)return;protect();on=false;lookOffset=kept.lookOffset;lookPitch=kept.lookPitch;
  kept=follow=null;keysClear();document.body.classList.remove('spectating');
  cam.x=player.x;cam.y=player.y;toast('Zurück bei deiner Figur.');updateHUD();
 }
 // The world keeps running, but nothing may move or hurt the waiting player.
 function protect(){
  Object.assign(player,{x:kept.x,y:kept.y,a:kept.a});
  Object.assign(car,{x:kept.cx,y:kept.cy,a:kept.ca,altitude:kept.alt,speed:0,slideX:0,slideY:0,omega:0});
  health=kept.health;cash=kept.cash;heat=0;cops.length=0;
 }
 function look(turn,tilt){if(!on)return;cam3.yaw=angle(cam3.yaw+turn);cam3.pitch=clamp(cam3.pitch+tilt,-.75,.6)}
 function friends(){return remotePlayers.filter(p=>!p.down)}
 function next(){
  const list=friends(),i=list.findIndex(p=>p.id===follow);
  follow=list[i+1]?.id??null;
  if(!list.length)toast('Gerade ist kein Mitspieler sichtbar.');
  label();
 }
 function label(){
  const p=friends().find(q=>q.id===follow);
  $('spectatorFollow').textContent=p?'Folgt '+p.name:'Mitspieler folgen';
 }
 function tick(dt,input){
  const friend=follow&&friends().find(p=>p.id===follow);
  if(follow&&!friend){follow=null;label()}
  const side=clamp((input.d||input.ArrowRight?1:0)-(input.a||input.ArrowLeft?1:0)+input.x,-1,1);
  const ahead=clamp((input.w||input.ArrowUp?1:0)-(input.s||input.ArrowDown?1:0)-input.y,-1,1);
  const lift=(input[' ']||input.t||input.rise?1:0)-(input.c||input.g||input.descend?1:0);
  if(friend){
   if(Math.abs(side)>.1||Math.abs(ahead)>.1){follow=null;label()}
   else{
    const ease=1-Math.exp(-5*dt),back=friend.driving?120:75;
    cam3.x+=(friend.x-Math.cos(cam3.yaw)*back-cam3.x)*ease;cam3.y+=(friend.y-Math.sin(cam3.yaw)*back-cam3.y)*ease;
    cam3.z+=(38+(friend.altitude||0)-cam3.z)*ease;
   }
  }else{
   const pace=(input.Shift||input.boost?900:330)*dt*(.6+cam3.z/220),c=Math.cos(cam3.yaw),s=Math.sin(cam3.yaw);
   cam3.x+=(c*ahead-s*side)*pace;cam3.y+=(s*ahead+c*side)*pace;
  }
  cam3.z=clamp(cam3.z+lift*150*dt,5,620);cam3.x=clamp(cam3.x,Shore.WORLD.left,Shore.WORLD.right);cam3.y=clamp(cam3.y,Shore.WORLD.top,Shore.WORLD.bottom);
 }
 // Runs the ordinary world with released controls, then moves the camera.
 function update(dt,world){
  const input={...keys,...touch};
  const job=mission,saved={...touch};
  for(const k in keys)keys[k]=false;
  Object.assign(touch,{x:0,y:0,gas:false,brake:false,boost:false,fire:false,rise:false,descend:false});
  mission=null;
  try{world()}finally{
   mission=job;Object.assign(touch,saved);for(const k in input)if(k in keys)keys[k]=input[k];
  }
  protect();tick(dt,input);
 }
 function view(){return {x:cam3.x,y:cam3.y,yaw:cam3.yaw,eye:cam3.z,pitch:cam3.pitch,chase:true,back:0}}
 // Hidden entrance: tap the version number in the pause menu five times.
 function tap(){
  const now=Date.now();taps=taps.filter(t=>now-t<3000);taps.push(now);
  if(taps.length<5)return;taps=[];
  $('spectatorError').textContent='';$('spectatorCode').value='';
  $('spectatorDialog').showModal();$('spectatorCode').focus();
 }
 function init(){
  $('pauseVersion').addEventListener('click',tap);
  $('spectatorClose').onclick=()=>$('spectatorDialog').close();
  $('spectatorDialog').addEventListener('keydown',e=>e.stopPropagation());
  $('spectatorForm').addEventListener('submit',async e=>{
   e.preventDefault();if(Date.now()<wait)return;
   wait=Date.now()+1500;
   if(await check($('spectatorCode').value)){$('spectatorDialog').close();resumeGame();start();return}
   $('spectatorCode').value='';$('spectatorError').textContent='Der Code stimmt nicht.';
  });
  const box=$('spectatorNewDialog'),shut=()=>{box.close();paused=false;keysClear()};
  $('spectatorChange').onclick=()=>{$('spectatorNew').value='';$('spectatorNewError').textContent='';openPanel('spectatorNewDialog')};
  $('spectatorNewClose').onclick=shut;
  box.addEventListener('cancel',e=>{e.preventDefault();shut()});box.addEventListener('keydown',e=>e.stopPropagation());
  $('spectatorNewForm').addEventListener('submit',async e=>{
   e.preventDefault();const error=await change($('spectatorNew').value);
   $('spectatorNewError').textContent=error;if(!error){shut();toast('Neuer Code gespeichert.')}
  });
  $('spectatorExit').onclick=stop;$('spectatorFollow').onclick=next;
  for(const [name,x,y,z,yaw] of places){
   const b=document.createElement('button');b.textContent=name;
   b.onclick=()=>{follow=null;cam3={x,y,z,yaw,pitch:-.08};label()};
   $('spectatorPlaces').append(b);
  }
  hold('spectatorUp','rise');hold('spectatorDown','descend');
 }
 return {get active(){return on},start,stop,look,next,update,view,init,check,change,tap,get camera(){return cam3}};
})();
