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
 if(!buildings.some(b=>b.bank)){for(let i=buildings.length-1;i>=0;i--)if(buildings[i].x>=1506&&buildings[i].x<1734&&buildings[i].y>=426&&buildings[i].y<654)buildings.splice(i,1);buildings.push({...bankSite,bank:true,style:'bank',sign:'NEON BANK',height:65,z:12,color:'#d8d3c4'});for(let i=trees.length-1;i>=0;i--)if(trees[i].x>1506&&trees[i].x<1734&&trees[i].y>608&&trees[i].y<675)trees.splice(i,1)}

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
 trees.splice(0,trees.length,...placed);
}
// Plan after the bank and villas have replaced their blocks. The trunk, projecting
// awnings and whole moving crown have separate footprints. Never change the city RNG.
function placePalms(seeds){
 const planted=[],pools=[...properties,...gardens].map(g=>g.pool).filter(Boolean);
 const gap=(x,y,b)=>Math.hypot(Math.max(b.x-x,0,x-b.x-b.w),Math.max(b.y-y,0,y-b.y-b.h));
 for(const seed of seeds){
  const u=Math.floor(seed.x/BLOCK)*BLOCK,v=Math.floor(seed.y/BLOCK)*BLOCK;
  const near=buildings.filter(b=>gap(u+180,v+180,b)<230);
  const clearance=(x,y)=>near.reduce((d,b)=>Math.min(d,gap(x,y,b)),100);
  let best=null,score=Infinity;
  function candidate(x,y,dx,dy){
   const cost=Math.hypot(x-seed.x,y-seed.y);
   if(cost>=score||clearance(x,y)<7.8||pools.some(b=>gap(x,y,b)<12))return;
   if(lamps.some(l=>Math.hypot(l.x-x,l.y-y)<14)||planted.some(t=>Math.hypot(t.x-x,t.y-y)<32))return;
   // At canopy height the trunk must already have cleared even the shop awnings.
   if(clearance(x+dx*.5,y+dy*.5)<14)return;
   const space=clearance(x+dx,y+dy);
   // Leaves reach 30.4 units plus wind. Reserve 11 more for projecting façades.
   const crown=Math.min(1,(space-11)/32);
   if(crown<.46)return;
   best={...seed,x,y,leanX:dx,leanY:dy,crown};score=cost;
  }
  candidate(seed.x,seed.y,0,0);
  if(!best){
   // The curb is at 66, the nearest storefront at 78. Keep roots on the pavement.
   for(const a of [96,153,206,264]){
    candidate(u+a,v+290,0,19);candidate(u+290,v+a,19,0);
    candidate(u+a,v+70,0,-19);candidate(u+70,v+a,-19,0);
   }
  }
  if(best)planted.push(best);
 }
 return planted;
}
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
function stateForLobby(){const p=interior?{x:interior.returnX,y:interior.returnY,a:player.a}:driving?car:player;return{x:p.x,y:p.y,a:p.a,driving,inside:!!interior,vehicleType:driving?car.vehicleType||'car':'car',altitude:driving?car.altitude||0:player.altitude||0,appearance:playerSkin,model:driving?car.model||'sedan':'sedan',pvp:pvpEnabled}}
async function lobbyRequest(action,extra={}){const res=await fetch('/api/lobby',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,...stateForLobby(),...extra})});const data=await res.json();if(!res.ok)throw Error(data.error||'Verbindung fehlgeschlagen');return data}
function applyPeers(data,sentHealth=health){if(data.self){const damageDuringRequest=Math.max(0,sentHealth-health);health=Math.max(0,data.self.health-damageDuringRequest);onlineBaseline=data.self.health;healUntil=clock+data.self.healWait/1000;const wasKO=onlineKnocked;onlineKnocked=data.self.knocked;if((data.respawned||onlineKnocked)&&interior?.heist){if($('vaultPanel').open)closePanel('vaultPanel');endJob('Überfall gescheitert.')}if(data.respawned){player.x=data.self.x;player.y=data.self.y;player.a=-Math.PI/2;driving=false;interior=null;lookOffset=lookPitch=0;chaseYaw=null;toast('Wieder da! 5 Sekunden Schutz.')}else if(onlineKnocked&&!wasKO){keysClear();car.speed=0;toast('K. o. – du erscheinst gleich wieder.')}previousHealth=health}lobbyPeers=data.peers;const old=new Map(remotePlayers.map(p=>[p.id,p]));remotePlayers=data.peers.filter(p=>!p.inside).map(p=>{const prev=old.get(p.id);return {...p,tx:p.x,ty:p.y,x:prev?.x??p.x,y:prev?.y??p.y,kind:p.driving?'car':'person',appearance:validSkin(p.appearance),remote:true}});$('online').textContent='Online '+data.count+'/8';$('lobbyStatus').textContent='Lobby '+data.room+' · '+data.count+' von 8 Spielern';$('lobbyCode').textContent=data.room;if($('mapDialog').open){refreshMapFriends();drawFullMap()}}
function onlineUI(){if(typeof commSession==="function")commSession();const active=!!lobby;$('lobbyStart').hidden=active;$('lobbyActive').hidden=!active;$('online').textContent=active?'Online':'Multiplayer';if(active){$('lobbyCode').textContent=lobby.room}else $('lobbyStatus').textContent='Erstelle eine Lobby oder gib den Code deiner Freunde ein.'}
async function connectLobby(action){if(networkBusy)return;networkBusy=true;$('lobbyStatus').textContent='Verbinde…';try{const data=await lobbyRequest(action,{room:$('joinCode').value.trim().toUpperCase(),name:$('playerName').value});lobby={room:data.room,token:data.token};onlineUI();applyPeers(data)}catch(e){$('lobbyStatus').textContent=e.message}finally{networkBusy=false}}
$('online').onclick=()=>{if(!started||paused)return;onlineUI();openPanel('lobbyDialog')};
$('lobbyClose').onclick=()=>closePanel('lobbyDialog');
$('lobbyDialog').addEventListener('cancel',e=>{e.preventDefault();closePanel('lobbyDialog')});
$('createLobby').onclick=()=>connectLobby('create');$('joinLobby').onclick=()=>connectLobby('join');
$('copyLobby').onclick=async()=>{if(lobby){try{await navigator.clipboard.writeText(lobby.room);$('lobbyStatus').textContent='Code kopiert!'}catch{$('lobbyStatus').textContent='Lobbycode: '+lobby.room}}};
$('leaveLobby').onclick=async()=>{const old=lobby;lobby=null;onlineKnocked=false;health=Math.max(1,health);remotePlayers=[];lobbyPeers=[];onlineUI();if(old)try{await lobbyRequest('leave',old)}catch{}};
async function onlineAction(action,extra={}){if(!lobby||networkBusy)return;networkBusy=true;const session=lobby,sentHealth=health,injury=onlineKnocked?0:Math.max(0,onlineBaseline-health);onlineBaseline=health;try{const data=await lobbyRequest(action,{...session,injury,...(action==='sync'&&typeof commPayload==='function'?commPayload():{}),...extra});if(lobby===session){applyPeers(data,sentHealth);if(action==='sync'&&typeof commReceive==='function')commReceive(data);if(data.hit)toast('Treffer!');if(action==='heal')toast('Wieder volle Lebenspunkte.')}}catch(e){if(lobby===session){$('lobbyStatus').textContent=e.message;if(action!=='sync')toast(e.message);if(e.message.includes('abgelaufen')){lobby=null;onlineKnocked=false;remotePlayers=[];lobbyPeers=[];onlineUI()}}}finally{networkBusy=false}}
async function syncLobby(){return onlineAction('sync')}
if(typeof setInterval==='function')setInterval(syncLobby,500);
function onlineAttack(target,weapon){if(!pvpEnabled||onlineKnocked||!lobby)return;return onlineAction('attack',{target:target.id,weapon,aim:player.a+lookOffset})}
function healPlayer(){if(!started||onlineKnocked||health>=100)return;if(lobby){onlineAction('heal');return}if(clock<healUntil||clock-localLastHurt<7){toast('Erst 7 Sekunden ohne Schaden warten.');return}health=100;previousHealth=health;healUntil=clock+15;toast('Wieder volle Lebenspunkte.');updateHUD()}
function updateCombatHUD(){if(health<previousHealth)localLastHurt=clock;previousHealth=health;const wait=Math.ceil(Math.max(0,healUntil-clock,lobby?0:7-(clock-localLastHurt)));$('heal').textContent=onlineKnocked?'K. o.':wait?'Heilen · '+wait+' s':'Heilen';$('heal').disabled=health>=100||wait>0||onlineKnocked;if($('health').parentElement)$('health').parentElement.title=Math.ceil(health)+' / 100 Leben';if(onlineKnocked)$('fight').disabled=true}
$('heal').onclick=healPlayer;$('pvpToggle').onchange=()=>{pvpEnabled=$('pvpToggle').checked;syncLobby()};
function tickPeers(dt){for(const p of remotePlayers){const f=1-Math.exp(-7*dt);p.x+=(p.tx-p.x)*f;p.y+=(p.ty-p.y)*f}}
function drawEstateGround(ctx){for(const p of properties){if(!p.pool)continue;const q=p.pool;ctx.fillStyle='#c9d4ce';ctx.fillRect(q.x-9,q.y-9,q.w+18,q.h+18);ctx.fillStyle='#37b8c5';ctx.fillRect(q.x,q.y,q.w,q.h);ctx.strokeStyle='#b9f4f3';ctx.lineWidth=2;for(let i=10;i<q.h;i+=14){ctx.beginPath();ctx.moveTo(q.x+4,q.y+i);ctx.lineTo(q.x+q.w-4,q.y+i);ctx.stroke()}}}
function drawEstateMarkers(ctx){for(const p of properties){const x=p.x+p.w/2,y=p.y+p.h+14;if(!visible(x,y))continue;ctx.fillStyle=ownedProperties.includes(p.id)?'#62dfa6':'#fbd48b';ctx.beginPath();ctx.arc(x,y,9,0,Math.PI*2);ctx.fill();ctx.fillStyle='#20303a';ctx.font='bold 11px Arial';ctx.textAlign='center';ctx.fillText('H',x,y+4)}}
function drawExtraMap(mc,k){for(const p of properties){mc.fillStyle=ownedProperties.includes(p.id)?'#62dfa6':'#fbd48b';mc.fillRect((p.x+p.w/2)*k-2,(p.y+p.h/2)*k-2,4,4)}if(propertyTarget){mc.strokeStyle='#ffe1a0';mc.lineWidth=2;mc.beginPath();mc.arc((propertyTarget.x+propertyTarget.w/2)*k,(propertyTarget.y+propertyTarget.h/2)*k,6,0,Math.PI*2);mc.stroke()}for(const p of remotePlayers){mc.fillStyle=p.color;mc.beginPath();mc.arc(p.x*k,p.y*k,3.2,0,Math.PI*2);mc.fill()}}

function drawPropertyRoute(view){
 if(!propertyTarget)return;const x=propertyTarget.x+propertyTarget.w/2,y=propertyTarget.y+propertyTarget.h+15,dx=x-view.x,dy=y-view.y;
 const dist=Math.hypot(dx,dy),delta=angle(Math.atan2(dy,dx)-view.yaw);const px=clamp(W/2+delta*W*.27,W*.25,W*.75),py=H*.12;
 ctx.save();ctx.fillStyle='#192e39dc';ctx.beginPath();ctx.roundRect(px-52,py,104,29,8);ctx.fill();ctx.fillStyle='#ffe0a6';ctx.font='bold 11px Arial';ctx.textAlign='center';ctx.fillText(propertyTarget.name,px,py+11);ctx.fillText((delta<-.35?'‹ ':delta>.35?'› ':'')+Math.round(dist)+' m',px,py+23);ctx.restore();
}
