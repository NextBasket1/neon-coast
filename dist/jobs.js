// Each activity uses the existing mission marker, GPS and local wallet.
const activities={
 taxi:{name:'Taxi',reward:850,seconds:145,steps:['Fahrgast abholen','Fahrgast absetzen'],places:[1,3]},
 clean:{name:'Stadtreinigung',reward:1100,seconds:175,steps:['Sammeln · 1/3','Sammeln · 2/3','Sammeln · 3/3'],places:[0,4,1]},
 shop:{name:'Laden',reward:1450,seconds:125,stars:2,steps:['Kiosk betreten','Beute nehmen'],places:[{x:1140,y:1200,name:'Küstenkiosk'},5]},
 bank:{name:'Bank',reward:6200,seconds:300,stars:4,vault:true,guards:3,guardHP:110,steps:['Bank betreten','Beute nehmen'],places:[{...bankSite.entry,name:bankSite.name},3]}
};
activities.fuel={name:'Tankstelle',reward:1800,seconds:150,stars:2,guards:1,guardHP:80,steps:['Tankstelle betreten','Beute nehmen'],places:[{x:360,y:2170,name:'West Fuel'},0]};
activities.jewels={name:'Juwelier',reward:3800,seconds:185,stars:3,vault:true,guards:2,guardHP:90,steps:['Juwelier betreten','Beute nehmen'],places:[{x:1440,y:380,name:'Aurora Schmuck'},2]};
activities.warehouse={name:'Lagerhaus',reward:2700,seconds:180,stars:3,guards:2,guardHP:90,steps:['Lagerhaus betreten','Beute nehmen'],places:[{x:1080,y:1800,name:'Southside Depot'},4]};
activities.harbor={name:'Hafenschicht',reward:1500,seconds:230,steps:['Container prüfen · 1/3','Container prüfen · 2/3','Container prüfen · 3/3'],places:[{x:720,y:4740,name:'Kai West'},{x:1440,y:5040,name:'Kranplatz'},{x:360,y:5040,name:'Lagerhalle'}]};
activities.island={name:'Kurpost',reward:3400,seconds:420,steps:['Post abholen','Rathaus beliefern','Kongresshaus beliefern'],places:[{x:1800,y:2160,name:'Postamt'},{...Town.spotOf('Rathaus'),name:'Rathaus Bad Lippspringe'},{...Town.spotOf('Kongresshaus'),name:'Kongresshaus'}]};
activities.medic={name:'Krankentransport',reward:1700,seconds:170,steps:['Patient abholen','Zur Klinik fahren'],places:[{x:720,y:1620,name:'Patient'},{x:1440,y:2520,name:'Klinik Southside'}]};
activities.roof={name:'Dachkurier',reward:2600,seconds:300,fly:true,steps:['Auf Dach 1 landen','Auf Dach 2 landen'],places:[]};
function roofPlaces(){
 const all=buildings.map(padOf).filter(Boolean).map(p=>({x:p.x+p.w/2,y:p.y+p.h/2,z:p.z,name:'Dach mit H'})),from=driving?car:player;
 const near=all.filter(p=>distance(p,from)>250).sort((a,b)=>distance(a,from)-distance(b,from))[0];if(!near)return null;
 const next=all.filter(p=>p!==near&&distance(p,near)>300).sort((a,b)=>distance(a,near)-distance(b,near))[0];return next?[near,next]:null;
}
// The start is just north of the garage. Each gate spans the two lanes of its road.
activities.race={name:'Küstenrennen',reward:1600,seconds:75,steps:['Zum Start'],places:[
 {x:1080,y:1140,acrossX:true,name:'Start',after:'Jetzt rechts'},
 {x:1440,y:1080,name:'Tor 1',after:'Geradeaus'},
 {x:2100,y:1080,name:'Tor 2',after:'Jetzt rechts'},
 {x:2160,y:1440,acrossX:true,name:'Tor 3',after:'Geradeaus'},
 {x:2160,y:2100,acrossX:true,name:'Tor 4',after:'Jetzt rechts'},
 {x:1800,y:2160,name:'Tor 5',after:'Geradeaus ins Ziel'},
 {x:1080,y:2160,name:'Ziel'}
]};
const raceRecordKey='neon-coast-race-coast-1';
let raceRecord=0;
try{
 const saved=Number(localStorage.getItem(raceRecordKey));
 if(saved>0&&saved<=activities.race.seconds)raceRecord=saved;
}catch{}
function raceTime(seconds){return seconds.toFixed(2).replace('.',',')+' s'}
function canRace(){return driving&&(car.vehicleType==='car'||car.vehicleType==='motorcycle')}
function raceHud(m){
 const ready=canRace(),total=m.route.length-1;
 $('missionLabel').textContent=m.phase?'KÜSTENRENNEN · '+m.phase+'/'+total:'KÜSTENRENNEN';
 $('missionTitle').textContent=!ready?'Auto oder Motorrad wählen':!m.phase?'Zum Starttor':m.phase===total?'Durchs Ziel!':'Zum nächsten Tor';
 $('missionDetail').textContent=m.phase?(raceRecord?'Bestzeit '+raceTime(raceRecord):'Fahr durch die leuchtenden Tore.'):'Die Zeit läuft ab dem Starttor.';
 $('missionProgress').textContent=(m.phase?m.timer.toFixed(1).replace('.',','):m.limit)+' s · $ 1.600';
}
function tickRace(m,dt){
 if(health<=0||onlineKnocked){endJob('Rennen abgebrochen.');return}
 if(m.phase){
  if(!canRace()||m.racer!==car){endJob('Rennen beendet. Bleib bis zum Ziel im selben Fahrzeug.');return}
  m.timer-=dt;
  if(m.timer<=0){endJob('Zeit abgelaufen. Versuch es noch einmal!');return}
 }
 if(!canRace()||car.altitude>3)return;
 const t=m.target,dx=Math.abs(car.x-t.x),dy=Math.abs(car.y-t.y);
 if((t.acrossX?dx:dy)>56||(t.acrossX?dy:dx)>14)return;
 if(m.phase<m.route.length-1){
  m.racer=car;m.target=m.route[++m.phase];
  toast((m.phase===1?'Los! ':t.name+' geschafft! ')+t.after+'.');beep(540+m.phase*65);
  return;
 }
 const result=m.limit-m.timer,record=!raceRecord||result<raceRecord;
 if(record){
  raceRecord=result;
  try{localStorage.setItem(raceRecordKey,String(result))}catch{}
 }
 cash+=m.reward;save();
 endJob((record?'Bestzeit! ':'Ziel! ')+raceTime(result)+' · + $ 1.600');
 burst(car.x,car.y,'#ffde88',36);beep(1050);
}
// Project the actual gate plane so that its posts match the checkpoint bounds.
function raceGate(view,gate,finish){
 const dx=gate.x-view.x,dy=gate.y-view.y;
 if(Math.hypot(dx,dy)>480||buildings.some(b=>{const hit=City3D.rayBox(view.x,view.y,dx,dy,b);return hit&&hit.d<1})||Lippe.ray(view.x,view.y,dx,dy,1)<1)return;
 const c=Math.cos(view.yaw),s=Math.sin(view.yaw),proj=cameraProjection(W),horizon=H*(.44+view.pitch);
 function point(side,h){
  const x=dx+(gate.acrossX?side:0),y=dy+(gate.acrossX?0:side),z=x*c+y*s;
  if(z<=8)return null;
  return [W/2+(y*c-x*s)*proj/z,horizon+(view.eye-h)*proj/z];
 }
 function panel(u,v,low,high,color){
  const q=[point(u,low),point(v,low),point(v,high),point(u,high)];
  if(q.some(p=>!p))return;
  ctx.fillStyle=color;ctx.beginPath();ctx.moveTo(...q[0]);for(let i=1;i<4;i++)ctx.lineTo(...q[i]);ctx.closePath();ctx.fill();
 }
 const accent=finish?'#ffcd72':'#7df6e3';
 for(const side of [-56,56]){
  panel(side-2,side+2,0,57,'#0c273be8');
  panel(side-1,side+1,2,55,accent);
 }
 panel(-56,56,48,57,'#0d2539ec');panel(-56,56,47,48,accent);
 for(let i=0;i<24;i++)for(let row=0;row<2;row++)if((i+row)%2===0)panel(-54+i*4.5,-49.5+i*4.5,48+row*4.5,52.5+row*4.5,finish?'#fff9ed':accent);
}
const jobTypes=['courier',...Object.keys(activities)];
const symbols=['◆','●','▲','★'];
function jobRoute(){
 missionRouteKey='';
 if(navigation)clearRoute();
 missionRouteKey='';
 tickNavigation();
}
function chooseJob(type){
 if(mission||interior||!started||onlineKnocked)return;
 if(type==='courier')nextMission();
 else{
  const a=activities[type];if(!a)return;if((type==='taxi'||type==='medic')&&!prepareTaxi(type))return;
  const places=a.fly?roofPlaces():a.places;if(!places){toast('Gerade ist kein Landeplatz frei.');return}if(a.fly&&car.vehicleType!=='helicopter'&&!chooseVehicle('helicopter')){toast('Dafür brauchst du Platz für einen Hubschrauber.');return}
  const route=places.map(place=>typeof place==='number'?stops[place]:place);
  mission={type,route,phase:0,target:route[0],timer:a.seconds,limit:a.seconds,reward:a.reward};
  toast(a.name+' · '+a.steps[0]);beep();
 }
 if($('jobPanel').open)closePanel('jobPanel');
 jobRoute();updateHUD();
}
function showJobs(){
 if(interior||paused||!started)return;
 $('jobList').hidden=!!mission;$('jobActive').hidden=!mission;
 $('raceBest').textContent=raceRecord?'Bestzeit '+raceTime(raceRecord):'Die Zeit läuft ab dem Starttor.';
 $('jobCourier').textContent='$ '+(500+missionCount*100).toLocaleString('de-DE');
 if(mission){
  const m=mission,a=activities[m.type];
  const help=m.type==='race'?(m.phase?'Im selben Fahrzeug durch alle Tore fahren.':'Fahre mit Auto oder Motorrad zum Starttor.'):a?.stars?'Am Ziel aussteigen und den Eingang benutzen.':m.type==='taxi'||m.type==='medic'?'An beiden Markern im Auto halten.':a?.fly?'Mit dem Hubschrauber auf dem Dach mit H landen.':m.type==='clean'?'Pro Markierung eine Sekunde stehen bleiben.':'Im gelben Kreis anhalten.';
  $('jobSummary').textContent=(a?.name||'Kurier')+' · '+m.target.name+' · $ '+m.reward.toLocaleString('de-DE')+' · '+help;
 }
 openPanel('jobPanel');
}
function endJob(message){
 if(interior?.heist)leaveRoom();
 if(navigation?.source==='mission')clearRoute();
 mission=null;missionRouteKey='';toast(message);
}
function jobHud(){
 const m=mission,a=activities[m.type];
 if(m.type==='race'){raceHud(m);return}
 $('missionLabel').textContent=a.name.toUpperCase()+' · '+a.steps[m.phase];
 $('missionTitle').textContent=m.target.name;
 $('missionDetail').textContent=a.stars?(m.phase?(m.type==='bank'?'Polizei abschütteln, dann 5 s in der Fluchtzone bleiben.':'Erreiche die Fluchtzone.'):'Steig am Ziel aus und geh zum Marker.'):(a.fly?'Über dem H sinken, bis du stehst.':m.type==='taxi'||m.type==='medic'?'Mit dem Auto anhalten.':'Am Marker stehen bleiben.');
 $('missionProgress').textContent=(m.hold?(m.type==='bank'?'Verstecken '+Math.min(100,Math.floor(m.hold/5*100)):'Sammeln '+Math.floor(m.hold*100))+' % · ':'')+Math.ceil(m.timer)+' s · $ '+m.reward;
}
function beginPuzzle(m){
 if(!interior?.heist||m.stage!=='locked'||distance(player,counterPos)>32)return;
 m.round=m.round||1;m.code=Array.from({length:activities[m.type].vault?6:3},()=>Math.floor(rand()*4));m.entered=0;m.errors=m.errors||0;
 $('vaultTitle').textContent=activities[m.type].vault?'Tresorcode'+(m.type==='bank'?' · Stufe '+m.round+'/2':''):'Kassencode';
 $('vaultHint').textContent=m.type==='bank'?'Merke dir die Folge! Nach dem ersten Zeichen wird sie verdeckt. Fehler kosten 12 Sekunden.':'Tippe die Zeichen von links nach rechts an.';
 $('vaultCode').textContent=m.code.map(i=>symbols[i]).join(' ');
 openPanel('vaultPanel');
}
function pressSymbol(i){
 const m=mission;if(!m?.code||!$('vaultPanel').open)return;
 if(m.code[m.entered]!==i){
  m.entered=0;m.errors++;if(m.type==='bank')m.timer=Math.max(0,m.timer-12);
  $('vaultHint').textContent='Noch einmal! Fehlversuche '+m.errors+' / 3';
  if(m.timer<=0||m.errors>=3){closePanel('vaultPanel');heat=Math.max(heat,2);endJob('Alarm! Überfall gescheitert.');return}
 }else m.entered++;
 $('vaultCode').textContent=m.code.map((v,j)=>j<m.entered?'✓':m.type==='bank'&&m.entered?'?':symbols[v]).join(' ');
 if(m.entered!==m.code.length)return;
 closePanel('vaultPanel');delete m.code;
 if(m.type==='bank'&&m.round<2){m.round++;beginPuzzle(m);return}
 if(m.type==='bank'){m.stage='unlocking';m.unlockAt=clock+8;m.tick=8;beep(520);toast('Zeitschloss läuft: 8 Sekunden. Der Tresor öffnet sich von allein.');return}
 m.stage='open';buildHeistRoom();toast('Geöffnet! Jetzt Geld nehmen.');beep(700);
}
function tickJob(dt,target){
 const m=mission,a=activities[m.type];
 if(m.type==='race'){tickRace(m,dt);return}
 if(m.code)return;
 m.timer-=dt;
 if(m.timer<=0||health<=0||onlineKnocked){endJob('Auftrag gescheitert.');return}
 const near=distance(target,m.target)<(a.stars&&!m.phase?29:a.fly?30:48);
 const stopped=!driving||Math.abs(car.speed)<12;
 if(!near||(a.fly?!driving||Math.abs((car.altitude||0)-m.target.z)>3:driving&&car.altitude>3)){m.hold=0;return}
 if(a.stars&&!m.phase){
  if(!driving&&distance(player,m.target)<29&&!m.hinted){m.hinted=true;toast('Zum Betreten die Taste unten oder R drücken.');}
  return;
 }
 if(!a.stars&&!stopped){m.hold=0;return}
 if((m.type==='taxi'||m.type==='medic')&&(!driving||car.vehicleType!=='car'))return;
 if(m.type==='clean'){m.hold=(m.hold||0)+dt;if(m.hold<1)return;m.hold=0}
 if(m.phase+1<m.route.length){
  m.target=m.route[++m.phase];beep(680);toast(m.type==='taxi'?'Fahrgast an Bord!':m.type==='medic'?'Patient an Bord! Jetzt zur Klinik.':'Eingesammelt! Weiter zum nächsten Stopp.');return
 }
 cash+=m.reward;save();endJob(a.name+' geschafft! + $ '+m.reward);burst(target.x,target.y,'#a6f5c5',35);beep(1000);
}
for(const type of jobTypes)$('job-'+type).onclick=()=>chooseJob(type);
for(let i=0;i<4;i++)$('symbol'+i).onclick=()=>pressSymbol(i);
$('jobClose').onclick=()=>closePanel('jobPanel');
$('jobCancel').onclick=()=>{closePanel('jobPanel');endJob('Auftrag abgebrochen.');updateHUD()};
$('jobGPS').onclick=()=>{closePanel('jobPanel');if(mission)jobRoute()};
$('vaultCancel').onclick=()=>{closePanel('vaultPanel');endJob('Überfall abgebrochen.')};
for(const [panel,button] of [['jobPanel','jobClose'],['vaultPanel','vaultCancel']]){
 $(panel).addEventListener('cancel',e=>{e.preventDefault();$(button).onclick()});
 $(panel).addEventListener('keydown',e=>e.stopPropagation());
}
function drawJobMarker(view){
 if(!mission?.type)return;
 const t=mission.target,dx=t.x-view.x,dy=t.y-view.y;
 const delta=angle(Math.atan2(dy,dx)-view.yaw),d=Math.round(distance(driving?car:player,t));
 const x=clamp(W/2+delta*W*.34,W*.28,W*.72),y=H*.17;
 const label=(delta<-.35?'‹ ':delta>.35?'› ':'')+t.name+' · '+d+' m';
 ctx.save();ctx.setTransform(DPR,0,0,DPR,0,0);ctx.font='bold 13px system-ui';ctx.textAlign='center';
 if(mission.type==='race')raceGate(view,t,mission.phase===mission.route.length-1);
 const width=ctx.measureText(label).width+22;
 ctx.fillStyle='#102633ec';ctx.beginPath();ctx.roundRect(x-width/2,y,width,28,12);ctx.fill();
 ctx.fillStyle='#ffda89';ctx.fillText(label,x,y+19);
 if(Math.abs(delta)<.7&&d<180){
  const px=W/2+Math.tan(delta)*cameraProjection(W);
  const py=clamp(H*(.44+view.pitch)+(view.eye-18)*cameraProjection(W)/Math.max(1,dx*Math.cos(view.yaw)+dy*Math.sin(view.yaw)),y+52,H*.82);
  ctx.beginPath();ctx.moveTo(px-9,py-12);ctx.lineTo(px+9,py-12);ctx.lineTo(px,py);ctx.fill();
 }
 ctx.restore();
}

const counterPos={x:150,y:64},exitPos={x:150,y:228};
function heistOutside(){
 return mission&&!mission.phase&&activities[mission.type]?.stars&&!interior;
}
function enterHeist(){
 if(!heistOutside()||driving||distance(player,mission.target)>30||player.altitude>1)return;
 const bank=mission.type==='bank',a=activities[mission.type];
 interior={heist:true,name:mission.target.name,returnX:player.x,returnY:player.y,returnAngle:player.a,
  guards:(a.guards===3?[92,150,208]:a.guards===2?[122,178]:[150]).map(x=>({x,y:123,a:Math.PI/2,kind:'person',officer:true,color:'#30465c',heldWeapon:bank?weapons[1]:null,hp:a.guardHP||65,attackAt:clock+2,walking:false}))};
 if(bank)interior.guests=[[62,182,4],[238,178,9],[74,222,13]].map(([x,y,look])=>({x,y,look,a:-Math.PI/2+(x<150?.5:-.5),kind:'person',color:['#c8595a','#5f9ea8','#e6b46f'][look%3],walking:false,speechUntil:0,hp:100,downUntil:0,hitUntil:0}));
 mission.stage='guards';thirdPerson=false;lookOffset=lookPitch=0;chaseYaw=null;
 Object.assign(player,{x:150,y:215,a:-Math.PI/2});keysClear();buildHeistRoom();
 toast('Sicherheit! Wachen mit FEUER außer Gefecht setzen.');
}
function buildHeistRoom(){
 const bank=activities[mission.type].vault,opened=mission.stage==='open'||mission.stage==='carry';
 roomFurniture.length=0;setRoomSize({...fullRoom,height:bank?85:46});
 function add(x,y,w,h,z0,height,color){roomFurniture.push({x,y,w,h,z0,height,color,furniture:true})}
 for(const side of [22,230]){
  if(bank){
   add(side,196,48,13,0,8,'#7c5236');add(side,side<100?193:193,48,3,8,18,'#7c5236');
   add(side,44,48,28,0,17,'#384b5c');add(side-2,42,52,32,17,19,'#dab479');
   add(side+8,49,22,4,19,32,'#172933');add(side+10,53,18,1,22,30,'#69c6c1');
   add(side+11,159,21,21,0,54,'#abb7bf');
  }else{
   for(const y of [65,142]){
    add(side,y,46,22,0,3,'#45495a');
    for(let row=0;row<3;row++){
     const z=3+row*10;add(side,y,46,22,z,z+1,'#be915e');
     for(let j=0;j<5;j++)add(side+2+j*9,y+10,6,9,z+1,z+8,['#e98650','#76b9af','#f1cd74','#bc5c68'][(j+row)%4]);
    }
   }
  }
 }
 if(bank){
  add(110,12,80,22,0,55,'#263845');
  for(const x of [110,183])add(x,33,7,10,0,55,'#91a7b3');
  add(117,33,66,10,47,55,'#91a7b3');add(117,33,66,10,0,10,'#91a7b3');
  add(117,33,66,10,10,12,'#bb9a60');
  if(!opened){
   add(118,34,64,10,12,47,'#586e80');add(137,44,26,2,18,40,'#273b50');
   for(let j=0;j<3;j++)for(let k=0;k<3;k++)add(142+j*6,46,4,1,21+k*6,24+k*6,'#ffe395');
  }else add(111,44,6,53,10,47,'#586e80');
 }else{
  add(98,18,104,28,0,15,'#965936');add(96,17,108,30,15,17,'#e6be8b');
  add(132,22,36,22,17,22,'#273b49');add(138,24,24,6,22,34,'#222d38');
  add(140,30,20,1,25,32,'#8de6bd');add(134,opened?43:36,32,opened?13:9,17,19,'#142733');
 }
 if(mission.stage==='open')for(let j=0;j<3;j++){
  const z=bank?12:19,x=bank?124+18*j:136+10*j,y=bank?36:45;
  add(x,y,bank?15:8,9,z,z+5,'#67c387');add(x+3,y,2,9,z+5,z+5.4,'#ffe9ac');
 }
 add(126,247,48,3,0,39,'#24665c');add(148,246,4,1,13,22,'#ffde87');
}
function hitGuard(g,damage){
 g.hp=Math.max(0,g.hp-damage);g.hitUntil=clock+.16;g.down=!g.hp;
 if(g.down)fallDead(g)
 if(!interior.guards.some(q=>q.hp>0)){mission.stage='locked';toast('Geh nach vorne und gib den Code ein.')}
}
function tickHeist(dt){
 if(!mission||health<=0||onlineKnocked||(!mission.paid&&mission.timer<=0)){
  if($('vaultPanel').open)closePanel('vaultPanel');
  endJob('Überfall gescheitert.');return
 }
 if(mission.stage==='unlocking'){
  // The time lock runs on its own, wherever the player stands in the bank.
  const left=Math.ceil(mission.unlockAt-clock);
  if(left>0&&left<mission.tick){mission.tick=left;beep(left<4?760:520)}
  if(clock>=mission.unlockAt){
   mission.stage='open';buildHeistRoom();beep(1000);toast('Tresor offen! Beute nehmen.');
   // The heavy door swings into the room. Nobody gets caught behind it.
   for(let d=2;d<60&&roomBlocked(player.x,player.y,7);d+=2){
    const free=[[1,0],[1,1],[0,1],[-1,1],[-1,0]].map(([x,y])=>({x:player.x+x*d,y:player.y+y*d})).find(q=>!roomBlocked(q.x,q.y,7));
    if(free)Object.assign(player,free);
   }
  }
 }
 if(mission.paid)return;
 for(const g of interior.guards){
  if(g.down)continue;
  const d=distance(g,player);g.a=Math.atan2(player.y-g.y,player.x-g.x);
  const x=g.x+Math.cos(g.a)*dt*18,y=g.y+Math.sin(g.a)*dt*18;
  g.walking=d>25&&!roomBlocked(x,y,7)&&!interior.guards.some(q=>q!==g&&!q.down&&distance(q,{x,y})<15);
  if(g.walking){g.x=x;g.y=y}
  const ranged=mission.type==='bank',clear=d>1&&![...roomWalls,...roomFurniture].some(b=>b.height>18&&(b.z0||0)<23&&(()=>{const hit=City3D.rayBox(g.x,g.y,(player.x-g.x)/d,(player.y-g.y)/d,b);return hit&&hit.d<d-8})());
  if(d<(ranged?180:31)&&clear&&clock>g.attackAt){g.attackAt=clock+(ranged?1.8:1.4);g.punchUntil=clock+.28;health=Math.max(0,health-(ranged?8:6));burst(player.x,player.y,'#ffe0ab',3);beep(95)}
 }
}
function heistAction(){
 if(!interior?.heist||!mission||paused||onlineKnocked)return;
 if(distance(player,exitPos)<28){
  const paid=mission.paid;leaveRoom();endJob(paid?'Beute gesichert. Die Polizei sucht dich!':'Überfall abgebrochen.');return;
 }
 if(distance(player,counterPos)>32)return;
 if(mission.stage==='locked')beginPuzzle(mission);
 else if(mission.stage==='open'){
  if(!mission.paid){cash+=mission.reward;mission.paid=true;save()}mission.stage='carry';heat=Math.max(heat,activities[mission.type].stars);spawnTimer=0;buildHeistRoom();beep(900);toast('Beute erhalten! + $ '+mission.reward+' · Geh zum Ausgang.');
 }
}
function heistHUD(){
 const button=$('raidAction');button.hidden=true;
 if(heistOutside()&&!driving&&distance(player,mission.target)<30){
  button.hidden=false;button.textContent=mission.target.name+' betreten';$('building').textContent=button.textContent;
 }
 if(!interior?.heist||!mission)return;
 const m=mission,atExit=distance(player,exitPos)<28,near=distance(player,counterPos)<=32;
 const label=activities[m.type].vault?'Tresor':'Kasse';
 const guards=interior.guards.filter(g=>g.hp>0).length;
 $('missionLabel').textContent=interior.name;
 $('missionTitle').textContent=guards?'Wachen: '+guards:m.stage==='carry'?'Zur grünen Tür':m.stage==='open'?'Geld nehmen':m.stage==='unlocking'?'Zeitschloss · '+Math.max(0,Math.ceil(m.unlockAt-clock))+' s':label+' öffnen';
 $('missionProgress').textContent=m.paid?'Beute gesichert · $ '+m.reward:Math.ceil(m.timer)+' s · $ '+m.reward;
 $('missionDetail').textContent=guards?'Zielen und FEUER drücken.':m.stage==='carry'?'Zurück zum Eingang.':m.stage==='unlocking'?'Warte kurz. Der Tresor öffnet sich von allein.':m.stage==='open'?'Geh zum offenen Tresor und drück „Geld nehmen“.':'Geh zur Mitte der Rückwand.';
 $('building').textContent=atExit?'Ausgang':'Zum Ausgang gehen';
 if(atExit){button.hidden=false;button.textContent=m.stage==='carry'?'Mit Beute raus':'Überfall abbrechen'}
 if(near&&['locked','open'].includes(m.stage)){button.hidden=false;button.textContent=m.stage==='locked'?label+' öffnen':'Geld nehmen'}
}
$('raidAction').onclick=()=>{if(!paused&&started)if(player.roof&&!driving)useDoor();else interior?.heist?heistAction():enterHeist()};
function drawRaidHint(view){
 if(!interior?.heist||!mission)return;
 const point=mission.stage==='carry'?exitPos:mission.stage==='guards'?interior.guards.find(g=>!g.down):counterPos;
 if(!point)return;
 const diff=angle(Math.atan2(point.y-view.y,point.x-view.x)-view.yaw);
 const label=point===exitPos?'Ausgang':point===counterPos?(activities[mission.type].vault?'Tresor':'Kasse'):'Wache';
 const x=clamp(W/2+diff*W*.31,W*.3,W*.7);
 ctx.save();ctx.setTransform(DPR,0,0,DPR,0,0);ctx.fillStyle='#102633ec';ctx.fillRect(x-61,H*.2,122,26);
 ctx.fillStyle='#ffe39c';ctx.font='bold 13px system-ui';ctx.textAlign='center';
 ctx.fillText((diff<-.4?'‹ ':diff>.4?'› ':'')+label+' · '+Math.round(distance(player,point))+' m',x,H*.2+18);ctx.restore();
}

function prepareTaxi(type='taxi'){
 if(driving&&(Math.abs(car.speed)>25||(car.altitude||0)>2)){toast('Für den Taxi-Job bitte zuerst anhalten und landen.');return false}
 if(!chooseVehicle('car',type==='medic'?'suv':'sedan'))return false;if(type==='medic'){car.medic=true;car.color='#f2efe6';return true}car.taxi=true;car.color='#efbb35';return true;
}
function tryWalkInBank(){
 if(distance(player,bankSite.entry)>72)return false;if(distance(player,bankSite.entry)>30){toast('Geh näher an den Bankeingang.');return true}
 if(mission&&mission.type!=='bank'){toast('Beende zuerst deinen aktuellen Auftrag.');return true}
 if(!mission){chooseJob('bank');if(!mission)return true}
 enterHeist();return true;
}
