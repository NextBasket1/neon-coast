/* Immobilien und gemeinsames Online-Fahren. Der persönliche Fortschritt bleibt lokal. */
const properties=[
 {id:'loft',name:'Downtown Loft',price:7500,kind:'Apartment',desc:'Stadtwohnung mit Lounge',x:798,y:438,w:90,h:90},
 {id:'town',name:'Palm Townhouse',price:15000,kind:'Stadthaus',desc:'Eigenes Haus am Palmenviertel',x:1518,y:798,w:90,h:90},
 {id:'ocean',name:'Ocean Crown',price:50000,kind:'Luxusvilla',desc:'Panoramafenster, Pool und große Lounge',x:1884,y:806,w:180,h:92,pool:{x:1900,y:920,w:145,h:65}},
 {id:'sky',name:'Skyline Estate',price:100000,kind:'Mega-Villa',desc:'Zwei Etagen, Infinity-Pool und private Auffahrt',x:1884,y:1522,w:192,h:100,pool:{x:1900,y:1640,w:152,h:68}}
];
let pvpEnabled=false,onlineKnocked=false,onlineBaseline=100,healUntil=0,localLastHurt=-100,previousHealth=100;
let ownedProperties=[],propertyTarget=null,remotePlayers=[],lobbyPeers=[],lobby=null,networkBusy=false;
try{ownedProperties=JSON.parse(localStorage.getItem('neon-coast-properties')||'[]');if(!Array.isArray(ownedProperties))ownedProperties=[]}catch{}
const dollars=n=>'$ '+Math.floor(n).toLocaleString('de-DE');
const bankSite={x:1518,y:438,w:180,h:170,entry:{x:1608,y:620},name:'Neon Bank'};
function initProperties(){
 if(!buildings.some(b=>b.bank)){for(let i=buildings.length-1;i>=0;i--)if(buildings[i].x>=1506&&buildings[i].x<1734&&buildings[i].y>=426&&buildings[i].y<654)buildings.splice(i,1);buildings.push({...bankSite,bank:true,style:'bank',sign:'NEON BANK',height:65,z:12,color:'#efd9ae'});for(let i=trees.length-1;i>=0;i--)if(trees[i].x>1506&&trees[i].x<1734&&trees[i].y>608&&trees[i].y<675)trees.splice(i,1)}

 for(const p of properties){
  if(p.pool){
   const minX=Math.floor(p.x/BLOCK)*BLOCK+ROAD/2,minY=Math.floor(p.y/BLOCK)*BLOCK+ROAD/2;
   for(let i=buildings.length-1;i>=0;i--)if(buildings[i].x>=minX&&buildings[i].x<minX+228&&buildings[i].y>=minY&&buildings[i].y<minY+228)buildings.splice(i,1);
   buildings.push({x:p.x,y:p.y,w:p.w,h:p.h,z:p.id==='sky'?39:12,height:p.id==='sky'?96:68,color:p.id==='sky'?'#d4d8db':'#f1e4ce',sign:p.name,property:p.id,villa:true});
  }else{
   const b=buildings.reduce((a,b)=>distance(b,p)<distance(a,p)?b:a,buildings[0]);b.property=p.id;b.sign=p.name;p.x=b.x;p.y=b.y;p.w=b.w;p.h=b.h;
  }
 }
 const placed=placePalms(trees);
 trees.splice(0,trees.length,...placed);if(typeof seatResidents==='function')seatResidents();
}
// Plan after the bank and villas have replaced their blocks. Palms root in lawn or
// sand only, never in the pavement. Never change the city RNG.
function softGround(x,y){
 if(!(x>-80&&x<2240&&y>-80&&y<5480||x>3520&&x<4400&&y>1720&&y<2600))return Shore.sea(x,y)<-12&&Shore.ground(x,y)!=='stone'; // beach and green belt
 const u=((x%BLOCK)+BLOCK)%BLOCK,v=((y%BLOCK)+BLOCK)%BLOCK,city=x>0&&y>0&&x<2160&&y<5400,isle=x>3600&&x<4320&&y>1800&&y<2520;
 return (city||isle)&&u>=86&&u<=274&&v>=86&&v<=274;
}
function placePalms(seeds,beach=true){
 const planted=[],pools=[...properties,...gardens].map(g=>g.pool).filter(Boolean);
 const gap=(x,y,b)=>Math.hypot(Math.max(b.x-x,0,x-b.x-b.w),Math.max(b.y-y,0,y-b.y-b.h));
 const path=(x,y)=>gardens.some(g=>x>g.x&&x<g.x+g.w&&y>g.y&&y<g.y+127&&Math.abs(x-g.x-g.w/2)<10);
 for(const seed of seeds){
  const u=Math.floor(seed.x/BLOCK)*BLOCK,v=Math.floor(seed.y/BLOCK)*BLOCK;
  const near=buildings.filter(b=>gap(u+180,v+180,b)<230);
  const clearance=(x,y)=>near.reduce((d,b)=>Math.min(d,gap(x,y,b)),100);
  let best=null,score=Infinity;
  function candidate(x,y,dx=0,dy=0){
   const cost=Math.hypot(x-seed.x,y-seed.y)+Math.hypot(dx,dy)*.5;
   if(cost>=score||!softGround(x,y)||clearance(x,y)<7.8||path(x,y)||pools.some(b=>gap(x,y,b)<12))return;
   if(lamps.some(l=>Math.hypot(l.x-x,l.y-y)<14)||planted.some(t=>Math.hypot(t.x-x,t.y-y)<30))return;
   // At canopy height the trunk must already have cleared even the shop awnings.
   if(clearance(x+dx*.5,y+dy*.5)<14)return;
   // Leaves reach 30.4 units plus wind. Reserve 11 more for projecting façades.
   const crown=Math.min(1,(clearance(x+dx,y+dy)-11)/32);
   if(crown<.46)return;
   best={...seed,x,y,leanX:dx,leanY:dy,crown};score=cost;
  }
  candidate(seed.x,seed.y);
  for(let a=88;a<=272;a+=8)for(let b=88;b<=272;b+=8){
   candidate(u+a,v+b);
   for(const [dx,dy] of [[12,0],[-12,0],[0,12],[0,-12]])candidate(u+a,v+b,dx,dy);
  }
  if(best)planted.push(best);
 }
 // A loose row along the whole beach, always between two parasols.
 if(beach)for(const {back:{x,y},i} of Shore.umbrellas()){
  const n=Math.sin(i*12.9)*43758.5,r=n-Math.floor(n);
  if(r<.2||x<2200&&y<3600||!softGround(x,y)||lamps.some(l=>Math.hypot(l.x-x,l.y-y)<14))continue;
  planted.push({x,y,r:13,leanX:(r-.3)*13,leanY:(r-.5)*14,crown:.82+.18*r});
 }
 // Lime trees in the streets of the main island, palms in villa gardens and on the sand.
 for(const t of planted)t.leaf=t.x<2200&&!gardens.some(g=>g.y>2520&&g.y<3600&&t.x>g.x&&t.x<g.x+g.w&&t.y>g.y&&t.y<g.y+g.h);
 return planted;
}
// Trees that do not depend on any house: the quarter by the river and the green belt.
const greens=[...Shore.beds,...Shore.wood].map(({x,y},i)=>({x,y,r:24,leaf:true,a:i*2.4,crown:.8+.2*Math.abs(Math.sin(i*7.3))}));
function buyProperty(id){const p=properties.find(p=>p.id===id);if(!p||ownedProperties.includes(id))return false;if(cash<p.price){toast('Du brauchst noch '+dollars(p.price-cash)+'.');return false}cash-=p.price;ownedProperties.push(id);try{localStorage.setItem('neon-coast-properties',JSON.stringify(ownedProperties))}catch{}save();toast(p.name+' gehört jetzt dir!');updateHUD();return true}
function propertyForBuilding(b){return properties.find(p=>p.id===b?.property)}
function openPanel(id){paused=true;keysClear();$(id).showModal()}
function closePanel(id){$(id).close();paused=false;keysClear()}
function propertyList(){
 $('propertyBalance').textContent='Guthaben: '+dollars(cash);
 const root=$('propertyList');root.replaceChildren();
 for(const p of properties){const article=document.createElement('article');article.className='estate '+(p.pool?'villa':'house');const h=document.createElement('div');h.innerHTML='<small>'+p.kind+'</small><h3>'+p.name+'</h3><p>'+p.desc+'</p><strong>'+ (ownedProperties.includes(p.id)?'In deinem Besitz':dollars(p.price))+'</strong>';article.append(h);
 const actions=document.createElement('div');actions.className='estateActions';const route=document.createElement('button');route.textContent='Route';route.onclick=()=>{propertyTarget=p;planRoute({x:p.x+p.w/2,y:p.y+p.h+15},p.name,'property');closePanel('propertyDialog');toast('Goldener Hausmarker: '+p.name)};actions.append(route);
 if(!ownedProperties.includes(p.id)){const buy=document.createElement('button');buy.textContent='Kaufen';buy.disabled=cash<p.price;buy.onclick=()=>{buyProperty(p.id);propertyList()};actions.append(buy)}article.append(actions);root.append(article)}
}
$('property').onclick=()=>{if(!started||paused)return;propertyList();openPanel('propertyDialog')};
$('propertyClose').onclick=()=>closePanel('propertyDialog');
$('propertyDialog').addEventListener('cancel',e=>{e.preventDefault();closePanel('propertyDialog')});
function stateForLobby(){const p=interior?{x:interior.returnX,y:interior.returnY,a:player.a}:driving?car:player;return{x:p.x,y:p.y,a:p.a,driving,inside:!!interior||typeof Spectator!=='undefined'&&Spectator.active,vehicleType:driving?car.vehicleType||'car':'car',altitude:driving?car.altitude||0:player.altitude||0,appearance:playerSkin,model:driving?car.model||'sedan':'sedan',pvp:pvpEnabled}}
const directLobby=typeof DirectLobby!=='undefined'&&DirectLobby.enabled;
async function lobbyRequest(action,extra={}){if(directLobby)return DirectLobby.request({action,...stateForLobby(),...extra});const res=await fetch('/api/lobby',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,...stateForLobby(),...extra})});const data=await res.json().catch(()=>null);if(!data)throw Error('Der Online-Server antwortet nicht. Allein spielen geht ganz normal.');if(!res.ok)throw Error(data.error||'Verbindung fehlgeschlagen');return data}
/* Smooth multiplayer movement. Snapshots arrive about twice a second, so friends
   are drawn slightly in the past, between two known positions. Late updates are
   bridged with a short prediction; corrections fade out instead of jumping. */
const peerTracks=new Map();let peerClockOffset=null;
let peerNow=()=>(typeof performance!=='undefined'?performance.now():Date.now())/1000;
function resetPeerTracks(){peerTracks.clear();peerClockOffset=null}
function peerSample(track,t){
 const s=track.snaps,last=s[s.length-1];
 if(t<=s[0].t||s.length<2){const q=t<=s[0].t?s[0]:last;return{x:q.x,y:q.y,a:q.a,altitude:q.altitude,vx:0,vy:0}}
 let i=s.length-1;while(i>1&&s[i-1].t>t)i--;
 const from=s[i-1],to=s[i],gap=to.t-from.t,turn=angle(to.a-from.a),vx=(to.x-from.x)/gap,vy=(to.y-from.y)/gap;
 if(t<=to.t){const k=(t-from.t)/gap;return{x:from.x+(to.x-from.x)*k,y:from.y+(to.y-from.y)*k,a:from.a+turn*k,altitude:from.altitude+(to.altitude-from.altitude)*k,vx,vy}}
 if(track.still)return{x:to.x,y:to.y,a:to.a,altitude:to.altitude,vx:0,vy:0};
 // Predict normally for 0.6 s, then let the movement run out on a lost connection.
 const late=t-to.t,e=late<=.6?late:.6+.2*(1-Math.exp((.6-late)/.2)),fade=late<=.6?1:Math.exp((.6-late)/.2);
 const w=track.driving?clamp(turn/gap,-2.5,2.5):0,bend=w*gap/2,c=Math.cos(bend),n=Math.sin(bend),ex=vx*c-vy*n,ey=vx*n+vy*c;
 const along=Math.abs(w)<.01?e:Math.sin(w*e)/w,side=Math.abs(w)<.01?0:(1-Math.cos(w*e))/w,cw=Math.cos(w*e),sw=Math.sin(w*e);
 return{x:to.x+ex*along-ey*side,y:to.y+ex*side+ey*along,a:to.a+w*e,altitude:to.altitude,vx:(ex*cw-ey*sw)*fade,vy:(ex*sw+ey*cw)*fade};
}
function trackPeers(data){
 const now=peerNow();
 if(Number.isFinite(data.time)){
  // The fastest response gives the best clock estimate; slow ones only nudge it.
  const offset=now-data.time/1000;
  peerClockOffset=peerClockOffset===null||offset<peerClockOffset||offset-peerClockOffset>5?offset:peerClockOffset+(offset-peerClockOffset)*.02;
 }
 const seen=new Set();
 for(const p of data.peers){
  if(p.inside)continue;
  seen.add(p.id);
  const t=Number.isFinite(data.time)&&Number.isFinite(p.age)?(data.time-p.age)/1000+peerClockOffset:now;
  const snap={t,x:p.x,y:p.y,a:p.a||0,altitude:p.altitude||0};
  let track=peerTracks.get(p.id);const last=track?.snaps.at(-1);
  // A respawn, teleport or long silence starts a new path instead of sliding across town.
  if(!track||t-last.t>3||Math.hypot(snap.x-last.x,snap.y-last.y)>200+420*Math.max(0,t-last.t)){
   track={snaps:[snap],delay:.4,wanted:.4,ex:0,ey:0,ea:0,ez:0,tick:now,wheel:0};peerTracks.set(p.id,track);
  }else if(t-last.t>.03){
   const before=peerSample(track,now-track.delay),gap=t-last.t;
   track.snaps.push(snap);if(track.snaps.length>6)track.snaps.shift();
   track.wanted+=(clamp(gap*.9+(directLobby?.05:0),directLobby?.2:.35,.8)-track.wanted)*.2;
   track.driving=!!p.driving;track.still=!!p.down;
   const after=peerSample(track,now-track.delay);
   track.ex+=before.x-after.x;track.ey+=before.y-after.y;track.ea=angle(track.ea+before.a-after.a);track.ez+=before.altitude-after.altitude;
  }
  track.driving=!!p.driving;track.still=!!p.down;
 }
 for(const id of peerTracks.keys())if(!seen.has(id))peerTracks.delete(id);
}
function placePeer(p,now=peerNow()){
 const track=peerTracks.get(p.id);if(!track)return;
 const dt=Math.max(0,now-track.tick),fade=Math.exp(-6*dt);
 // Adapt the delay gradually: at most eight percent faster or slower than real time.
 track.delay+=clamp(track.wanted-track.delay,-.08*dt,.08*dt);
 const q=peerSample(track,now-track.delay);track.tick=now;
 track.ex*=fade;track.ey*=fade;track.ea*=fade;track.ez*=fade;
 p.x=q.x+track.ex;p.y=q.y+track.ey;p.a=q.a+track.ea;p.altitude=Math.max(0,q.altitude+track.ez);
 if(p.driving){
  p.speed=q.vx*Math.cos(p.a)+q.vy*Math.sin(p.a);
  track.wheel=(track.wheel-p.speed*Math.min(dt,.1)/5.25)%(Math.PI*2);p.wheelAngle=track.wheel;
  if(typeof CarRig!=='undefined'){p.rig=track.rig;const n=Math.ceil(Math.min(dt,.1)/.008);for(let i=0;i<n;i++)CarRig.step(p,Math.min(dt,.1)/n,City3D.kerbHeight);track.rig=p.rig}
 }else p.walking=!p.down&&Math.hypot(q.vx,q.vy)>6;
}
function applyPeers(data,sentHealth=health){if(data.self){const damageDuringRequest=Math.max(0,sentHealth-health);health=Math.max(0,data.self.health-damageDuringRequest);onlineBaseline=data.self.health;healUntil=clock+data.self.healWait/1000;const wasKO=onlineKnocked;onlineKnocked=data.self.knocked;if((data.respawned||onlineKnocked)&&interior?.heist){if($('vaultPanel').open)closePanel('vaultPanel');endJob('Überfall gescheitert.')}if(data.respawned){player.x=data.self.x;player.y=data.self.y;player.a=-Math.PI/2;driving=false;interior=null;lookOffset=lookPitch=0;chaseYaw=null;toast('Wieder da! 5 Sekunden Schutz.')}else if(onlineKnocked&&!wasKO){keysClear();car.speed=0;toast('K. o. – du erscheinst gleich wieder.')}previousHealth=health}lobbyPeers=data.peers;trackPeers(data);remotePlayers=data.peers.filter(p=>!p.inside).map(p=>{const peer={...p,kind:p.driving?'car':'person',appearance:validSkin(p.appearance),remote:true};placePeer(peer);return peer});$('online').textContent='Online '+data.count+'/8';$('lobbyStatus').textContent='Lobby '+data.room+' · '+data.count+' von 8 Spielern';$('lobbyCode').textContent=data.room;if($('mapDialog').open){refreshMapFriends();drawFullMap()}}
if(directLobby)$('directNotice').hidden=false;
function onlineUI(){if(typeof commSession==="function")commSession();const active=!!lobby;$('lobbyStart').hidden=active;$('lobbyActive').hidden=!active;$('online').textContent=active?'Online':'Multiplayer';if(active){$('lobbyCode').textContent=lobby.room}else $('lobbyStatus').textContent='Erstelle eine Lobby oder gib den Code deiner Freunde ein.'}
async function connectLobby(action){if(networkBusy)return;networkBusy=true;$('lobbyStatus').textContent='Verbinde…';try{const data=await lobbyRequest(action,{room:$('joinCode').value.trim().toUpperCase(),name:$('playerName').value});lobby={room:data.room,token:data.token};resetPeerTracks();onlineUI();applyPeers(data)}catch(e){$('lobbyStatus').textContent=e.message}finally{networkBusy=false}}
$('online').onclick=()=>{if(!started||paused)return;onlineUI();openPanel('lobbyDialog')};
$('lobbyClose').onclick=()=>closePanel('lobbyDialog');
$('lobbyDialog').addEventListener('cancel',e=>{e.preventDefault();closePanel('lobbyDialog')});
$('createLobby').onclick=()=>connectLobby('create');$('joinLobby').onclick=()=>connectLobby('join');
$('copyLobby').onclick=async()=>{if(lobby){try{await navigator.clipboard.writeText(lobby.room);$('lobbyStatus').textContent='Code kopiert!'}catch{$('lobbyStatus').textContent='Lobbycode: '+lobby.room}}};
$('leaveLobby').onclick=async()=>{const old=lobby;lobby=null;queuedActions.length=0;resetPeerTracks();onlineKnocked=false;health=Math.max(1,health);remotePlayers=[];lobbyPeers=[];onlineUI();if(old)try{await lobbyRequest('leave',old)}catch{}};
// A shot or heal pressed during a running sync used to be lost. Send it right after.
const queuedActions=[];
async function onlineAction(action,extra={}){if(!lobby)return;if(networkBusy){if(action!=='sync'&&queuedActions.length<2)queuedActions.push([action,extra]);return}networkBusy=true;const session=lobby,sentHealth=health,injury=onlineKnocked?0:Math.max(0,onlineBaseline-health);onlineBaseline=health;try{const data=await lobbyRequest(action,{...session,injury,...(action==='sync'&&typeof commPayload==='function'?commPayload():{}),...extra});if(lobby===session){applyPeers(data,sentHealth);if(action==='sync'&&typeof commReceive==='function')commReceive(data);if(data.hit)toast('Treffer!');if(action==='heal')toast('Wieder volle Lebenspunkte.')}}catch(e){if(lobby===session){$('lobbyStatus').textContent=e.message;if(action!=='sync'||e.message.includes('abgelaufen'))toast(e.message);if(e.message.includes('abgelaufen')){lobby=null;onlineKnocked=false;remotePlayers=[];lobbyPeers=[];onlineUI()}}}finally{networkBusy=false;const next=queuedActions.shift();if(next){if(lobby===session)onlineAction(...next);else queuedActions.length=0}}}
async function syncLobby(){return onlineAction('sync')}
if(typeof setInterval==='function')setInterval(syncLobby,directLobby?180:500);
function onlineAttack(target,weapon){if(!pvpEnabled||onlineKnocked||!lobby)return;return onlineAction('attack',{target:target.id,weapon,aim:player.a+lookOffset})}
function healPlayer(){if(!started||onlineKnocked||health>=100)return;if(lobby){onlineAction('heal');return}if(clock<healUntil||clock-localLastHurt<7){toast('Erst 7 Sekunden ohne Schaden warten.');return}health=100;previousHealth=health;healUntil=clock+15;toast('Wieder volle Lebenspunkte.');updateHUD()}
function updateCombatHUD(){if(health<previousHealth)localLastHurt=clock;previousHealth=health;const wait=Math.ceil(Math.max(0,healUntil-clock,lobby?0:7-(clock-localLastHurt)));$('heal').textContent=onlineKnocked?'K. o.':wait?'Heilen · '+wait+' s':'Heilen';$('heal').disabled=health>=100||wait>0||onlineKnocked;if($('health').parentElement)$('health').parentElement.title=Math.ceil(health)+' / 100 Leben';if(onlineKnocked)$('fight').disabled=true}
$('heal').onclick=healPlayer;$('pvpToggle').onchange=()=>{pvpEnabled=$('pvpToggle').checked;syncLobby()};
function tickPeers(){const now=peerNow();for(const p of remotePlayers)placePeer(p,now)}
function drawEstateGround(ctx){for(const p of properties){if(!p.pool)continue;const q=p.pool;ctx.fillStyle='#c9d4ce';ctx.fillRect(q.x-9,q.y-9,q.w+18,q.h+18);ctx.fillStyle='#37b8c5';ctx.fillRect(q.x,q.y,q.w,q.h);ctx.strokeStyle='#b9f4f3';ctx.lineWidth=2;for(let i=10;i<q.h;i+=14){ctx.beginPath();ctx.moveTo(q.x+4,q.y+i);ctx.lineTo(q.x+q.w-4,q.y+i);ctx.stroke()}}}
function drawEstateMarkers(ctx){for(const p of properties){const x=p.x+p.w/2,y=p.y+p.h+14;if(!visible(x,y))continue;ctx.fillStyle=ownedProperties.includes(p.id)?'#62dfa6':'#fbd48b';ctx.beginPath();ctx.arc(x,y,9,0,Math.PI*2);ctx.fill();ctx.fillStyle='#20303a';ctx.font='bold 11px Arial';ctx.textAlign='center';ctx.fillText('H',x,y+4)}}
function drawExtraMap(mc,k){for(const p of properties){mc.fillStyle=ownedProperties.includes(p.id)?'#62dfa6':'#fbd48b';mc.fillRect((p.x+p.w/2)*k-2,(p.y+p.h/2)*k-2,4,4)}if(propertyTarget){mc.strokeStyle='#ffe1a0';mc.lineWidth=2;mc.beginPath();mc.arc((propertyTarget.x+propertyTarget.w/2)*k,(propertyTarget.y+propertyTarget.h/2)*k,6,0,Math.PI*2);mc.stroke()}for(const p of remotePlayers){mc.fillStyle=p.color;mc.beginPath();mc.arc(p.x*k,p.y*k,3.2,0,Math.PI*2);mc.fill()}}

function drawPropertyRoute(view){
 if(!propertyTarget)return;const x=propertyTarget.x+propertyTarget.w/2,y=propertyTarget.y+propertyTarget.h+15,dx=x-view.x,dy=y-view.y;
 const dist=Math.hypot(dx,dy),delta=angle(Math.atan2(dy,dx)-view.yaw);const px=clamp(W/2+delta*W*.27,W*.25,W*.75),py=H*.12;
 ctx.save();ctx.fillStyle='#192e39dc';ctx.beginPath();ctx.roundRect(px-52,py,104,29,8);ctx.fill();ctx.fillStyle='#ffe0a6';ctx.font='bold 11px Arial';ctx.textAlign='center';ctx.fillText(propertyTarget.name,px,py+11);ctx.fillText((delta<-.35?'‹ ':delta>.35?'› ':'')+Math.round(dist)+' m',px,py+23);ctx.restore();
}
