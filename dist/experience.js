const roomWalls=[{x:0,y:0,w:300,h:10,color:'#a6bcb9',height:85},{x:0,y:250,w:300,h:10,color:'#8aa2a6',height:85,exit:true},{x:0,y:0,w:10,h:260,color:'#a6bcb9',height:85},{x:290,y:0,w:10,h:260,color:'#8aa2a6',height:85}];
const roomFurniture=[];
const roomNames=['Wohnzimmer','Café','Wohnung','Mini-Markt','Büro','Fitnessstudio','Arztpraxis','Werkstatt'];
function furnishRoom(index,luxury=false){
 roomFurniture.splice(0);const type=luxury?0:index%8;
 function block(x,y,w,h,z0,height,color){roomFurniture.push({x,y,w,h,z0:z0*.6,height:height*.6,color,furniture:true})}
 function table(x,y,w=54,h=32,color='#a77c51'){block(x,y,w,h,18,21,color);for(const dx of [3,w-7])for(const dy of [3,h-7])block(x+dx,y+dy,4,4,0,18,'#5d655e')}
 function chair(x,y,color='#647e8a'){block(x,y,20,20,10,14,color);block(x,y,20,4,14,30,color);for(const dx of [2,15])for(const dy of [2,15])block(x+dx,y+dy,3,3,0,10,'#4e5e5f')}
 function shelf(x,y,w=70){block(x,y,w,23,0,4,'#765c45');block(x,y,4,23,0,57,'#ad8b61');block(x+w-4,y,4,23,0,57,'#ad8b61');for(const z of [4,21,38]){block(x,y,w,23,z,z+2,'#b49770');for(let n=0;n<Math.floor(w/11)-1;n++)block(x+7+n*10,y+6,7,12,z+2,z+14,['#698c91','#b78470','#c9bc8e','#7c8a9e'][n%4])}block(x,y,w,23,55,57,'#b49770')}
 function plant(x,y){block(x,y,13,13,0,14,'#bb9173');block(x+4,y+4,5,5,14,29,'#6d8761');block(x-5,y-3,23,19,29,38,'#5b936e');block(x,y-7,17,25,38,45,'#78a17a')}
 // A usable desk/counter in each layout, separate top and legs.
 table(30,35,80,35,type===1?'#c9b188':'#a47c56');
 if(type===0){
  block(198,46,57,79,0,12,'#586e85');block(242,46,13,79,0,37,'#607c93');block(198,46,57,10,12,27,'#7292a3');block(198,115,57,10,12,27,'#7292a3');for(let y of [59,88])block(201,y,38,25,12,17,'#88a4b1');
  table(122,100,44,55,'#c7ab82');block(136,113,15,20,21,23,'#d7dfd8');
  block(21,117,21,64,0,18,'#a18c73');block(29,139,7,18,18,27,'#495f64');block(29,126,5,48,27,54,'#233c47');block(34,129,1,42,30,51,'#629cab');
  shelf(174,19,77);chair(54,85);plant(260,188);plant(28,220);
 }else if(type===1){
  block(27,30,87,10,21,34,'#c1a17f');block(37,34,13,12,34,48,'#526169');block(40,39,7,7,48,53,'#bcc6b9');
  table(181,67,48,38,'#d1b281');chair(184,40,'#ac8163');chair(187,112,'#ac8163');table(177,161,49,32,'#d1b281');chair(232,166,'#769492');chair(149,166,'#769492');
  block(193,79,5,5,21,27,'#e4e6d9');block(210,81,5,5,21,27,'#e4e6d9');shelf(172,15,80);plant(262,219);plant(27,207);
 }else if(type===2){
  block(183,32,79,109,0,10,'#9b7955');block(180,29,85,8,0,37,'#a68b6a');block(185,36,75,100,10,18,'#ece3cc');block(185,66,75,70,18,21,'#789b9a');block(192,39,25,20,18,23,'#f1efe4');block(225,39,25,20,18,23,'#f1efe4');
  block(111,38,25,29,0,22,'#bb9971');block(119,46,8,9,22,25,'#eee4c6');chair(52,85);shelf(22,137,68);plant(259,216);
 }else if(type===4){
  // Office: two desks with screens, shelf, meeting table.
  for(const x of [176,226]){table(x,38,44,26,'#c9b48f');block(x+12,42,20,4,22,40,'#20303a');block(x+13,46,18,1,24,38,'#7fc4cf');chair(x+12,70,'#3f5563')}
  table(112,104,58,40,'#d9cbb0');chair(120,82,'#8a5b46');chair(146,82,'#8a5b46');chair(120,148,'#8a5b46');shelf(22,150,72);plant(262,214);plant(25,222);
 }else if(type===5){
  // Gym: treadmills, weight bench, rack, mats.
  for(const x of [172,210,248]){block(x,34,24,52,0,8,'#2c363c');block(x+2,38,20,46,8,9,'#4b565c');block(x+2,34,3,4,8,56,'#98a5aa');block(x+19,34,3,4,8,56,'#98a5aa');block(x+4,33,16,3,48,62,'#23424e')}
  block(34,120,18,54,12,20,'#a4373b');block(30,128,26,4,0,12,'#3b464b');block(30,160,26,4,0,12,'#3b464b');block(18,122,50,3,42,45,'#a9b4b8');for(const x of [16,62])block(x,116,6,15,35,52,'#23292d');
  block(22,196,66,16,0,6,'#3b464b');for(let n=0;n<6;n++)block(25+n*10,199,7,10,6,13,['#c8595a','#2f6f8f','#d1a54a'][n%3]);block(200,150,70,40,0,2,'#3f7d86');
 }else if(type===6){
  // Surgery: couch, desk with screen, cabinet and scale.
  block(212,40,34,84,16,26,'#dfe7e6');block(212,40,34,18,26,32,'#f6f7f2');for(const y of [44,114])block(216,y,26,4,0,16,'#9aa7a9');
  block(184,44,16,16,0,26,'#c8d2d0');block(262,150,20,54,0,58,'#e6ebe8');block(261,176,1,2,26,34,'#7f8c8e');
  block(54,40,20,4,22,38,'#22333d');block(55,44,18,1,24,36,'#8fd0d6');chair(60,76,'#4f8f95');for(const y of [140,166,192])chair(20,y,'#4f8f95');plant(262,216);
 }else if(type===7){
  // Workshop: tool bench, tyre stacks, lift with engine block, lockers.
  block(174,28,98,24,30,35,'#8a6a48');for(const x of [178,262])block(x,32,6,16,0,30,'#4d5960');block(190,32,14,10,35,45,'#c24b35');block(226,34,18,8,35,40,'#55646b');
  for(const [x,y] of [[30,128],[30,158]])for(let n=0;n<3;n++)block(x,y,24,24,n*10,n*10+9,'#23282b');
  block(196,120,54,40,0,10,'#d1a54a');block(206,126,34,28,10,34,'#6d797e');block(214,130,18,18,34,42,'#98a5aa');for(let n=0;n<3;n++)block(24+n*18,200,17,18,0,62,['#3f6f82','#476f5f','#3f6f82'][n]);
 }else{
  block(32,26,74,16,21,35,'#c5ad84');block(81,40,18,18,21,29,'#536775');block(88,42,12,4,29,41,'#243e4b');
  shelf(178,25,82);shelf(203,109,59);shelf(30,137,75);plant(263,213);
 }
 if(luxury){block(252,140,20,45,0,40,'#d7c6a9');block(254,145,16,35,40,43,'#f1e2c7');block(74,12,77,3,28,58,'#b89563');block(79,15,67,2,33,53,'#79a3ad');table(176,164,50,24,'#dfccb0')}
 return type;
}
function furnishings(){return roomFurniture}
furnishRoom(0);

function roomBlocked(x,y,r){if(x<12+r||x>288-r||y<12+r||y>248-r)return true;return furnishings().some(b=>x>b.x-r&&x<b.x+b.w+r&&y>b.y-r&&y<b.y+b.h+r)}
function moveFirstPerson(dt){
 const turn=((keys.ArrowRight?1:0)-(keys.ArrowLeft?1:0));player.a+=turn*2.1*dt*lookSensitivity;
 let strafe=(keys.d?1:0)-(keys.a?1:0)+touch.x,forward=(keys.w||keys.ArrowUp?1:0)-(keys.s||keys.ArrowDown?1:0)-touch.y,n=Math.max(1,Math.hypot(strafe,forward));strafe/=n;forward/=n;
 const pace=interior?84:footSpeed(84);const dx=(Math.cos(player.a)*forward-Math.sin(player.a)*strafe)*pace*dt,dy=(Math.sin(player.a)*forward+Math.cos(player.a)*strafe)*pace*dt;
 if(!footBarrier(player.x+dx,player.y,7))player.x+=dx;if(!footBarrier(player.x,player.y+dy,7))player.y+=dy;
}
function nearestDoor(){if(player.roof)return null;let nearest=null;for(let i=0;i<buildings.length;i++){const b=buildings[i];if(b.plain||Math.abs(b.x+b.w/2-player.x)>b.w/2+90||Math.abs(b.y+b.h/2-player.y)>b.h/2+90)continue;for(const d of b.bank?[bankSite.entry]:[{x:b.x+b.w/2,y:b.y-12},{x:b.x+b.w/2,y:b.y+b.h+12},{x:b.x-12,y:b.y+b.h/2},{x:b.x+b.w+12,y:b.y+b.h/2}]){const dist=distance(player,d);if(dist<72&&(!nearest||dist<nearest.distance)&&!blocked(d.x,d.y,7))nearest={...d,distance:dist,index:i,name:b.bank?bankSite.name:propertyForBuilding(b)?.name||roomNames[i%8]}}}return nearest}
function useDoor(){if(!started||paused||swimming())return;if(player.roof&&!driving&&typeof Life!=='undefined'){Life.stairs();updateHUD();return}if(interior?.heist){heistAction();return}if(heistOutside()&&!driving&&distance(player,mission.target)<30){enterHeist();return}if(interior){leaveRoom();return}if(!driving&&tryWalkInBank())return;if(driving){toast('Bitte anhalten und aussteigen.');return}const door=nearestDoor();if(!door){toast('Geh zu einer grün markierten Gebäudetür.');return}const estate=propertyForBuilding(buildings[door.index]);if(estate&&!ownedProperties.includes(estate.id)){toast('Diese Immobilie ist zu verkaufen. Öffne Immobilien zum Kaufen.');return}if(policeDuel)finishPoliceFight('escape');thirdPerson=false;chaseYaw=null;interior={name:door.name,estate:estate?.id,index:door.index,returnX:door.x,returnY:door.y,returnAngle:player.a};interior.type=furnishRoom(door.index,!!estate?.pool);player.x=150;player.y=215;player.a=-Math.PI/2;lookOffset=0;lookPitch=0;keysClear();toast('Drinnen: '+interior.name+'. Über „Gebäude verlassen“ kommst du zurück.');updateHUD()}
function leaveRoom(){if(!interior)return;const saved=interior;interior=null;player.x=saved.returnX;player.y=saved.returnY;player.a=saved.returnAngle;lookOffset=0;lookPitch=0;keysClear();cam.x=player.x;cam.y=player.y;toast('Zurück auf der Straße.');updateHUD()}
function updateRoom(dt){if(clock>toastUntil)$('toast').classList.remove('show');if(firstPerson)moveFirstPerson(dt);else{let dx=(keys.d||keys.ArrowRight?1:0)-(keys.a||keys.ArrowLeft?1:0)+touch.x,dy=(keys.s||keys.ArrowDown?1:0)-(keys.w||keys.ArrowUp?1:0)+touch.y,n=Math.max(1,Math.hypot(dx,dy));if(!blocked(player.x+dx/n*84*dt,player.y,7))player.x+=dx/n*84*dt;if(!blocked(player.x,player.y+dy/n*84*dt,7))player.y+=dy/n*84*dt}if(interior.heist){if(mission&&!mission.paid)mission.timer-=dt;tickHeist(dt);return}if(mission){mission.timer-=dt;if(mission.timer<=0){mission=null;toast('Auftragszeit abgelaufen.')}}}
let thirdPerson=false;
function toggleView(){chaseYaw=null;
 if(driving||interior){firstPerson=!firstPerson;thirdPerson=false}
 else if(firstPerson&&!thirdPerson){thirdPerson=true}
 else if(firstPerson){firstPerson=false;thirdPerson=false}
 else{firstPerson=true;thirdPerson=false}
 stopLooking();lookPitch=0;updateHUD();
 toast(!firstPerson?'Draufsicht: zum Umsehen Maus bewegen oder aufs Spielfeld tippen/wischen.':driving?'Verfolgerkamera.':thirdPerson?'Kamera hinter deiner Figur.':'Ich-Perspektive: wischen zum Umsehen.')
}
function updateExperienceHUD(){updateMobilityHUD();document.body.classList.toggle('first-person',firstPerson);document.body.classList.toggle('chase-view',firstPerson&&(driving||thirdPerson));document.body.classList.toggle('indoors',!!interior);$('fight').textContent=weapons[weaponIndex].melee?'SCHLAGEN':'FEUER';$('weapon').disabled=driving;$('weapon').textContent='Waffe: '+weapons[weaponIndex].name+' ↻';$('view').textContent=firstPerson?(driving||thirdPerson||interior?'Ansicht von oben':'Figur-Kamera'):driving?'Verfolgerkamera':'Ich-Perspektive';const door=!driving&&!interior?nearestDoor():null;$('building').disabled=driving||(!interior&&!door);$('building').textContent=interior?'Gebäude verlassen':door?(propertyForBuilding(buildings[door.index])&&!ownedProperties.includes(buildings[door.index].property)?'Zum Verkauf': 'Betreten: '+door.name):'Tür suchen';if(interior){$('missionLabel').textContent='INNENRAUM';$('missionTitle').textContent=interior.name;$('missionDetail').textContent='Erkunde den Raum. R oder „Gebäude verlassen“ führt zurück.';$('map').style.opacity='.2'}else $('map').style.opacity='1';updatePoliceHUD();updateCombatHUD()}
const weapons=[
 {name:'Kanone',damage:55,vehicle:30,delay:.55,range:800,spread:0,color:'#5e737a',size:1},
 {name:'Pistole',damage:35,vehicle:18,delay:.32,range:480,spread:0,color:'#a0a9b5',size:.72},
 {name:'Schnellfeuer',damage:22,vehicle:14,delay:.14,range:650,spread:.025,color:'#73ada9',size:1.04},
 {name:'Streublaster',damage:32,vehicle:18,delay:.85,range:260,spread:.15,pellets:3,color:'#bb9670',size:1.12},
 {name:'Präzisionsblaster',damage:85,vehicle:52,delay:1.05,range:1200,spread:0,color:'#9e8bc9',size:1.2},
 {name:'Fäuste',damage:25,vehicle:5,delay:.45,range:58,spread:0,color:'#98785f',size:.1,melee:true}
];let weaponIndex=0;
function cycleWeapon(){if(swimming()||driving||!started||paused)return;weaponIndex=(weaponIndex+1)%weapons.length;updateExperienceHUD();toast('Ausgerüstet: '+weapons[weaponIndex].name)}
$('weapon').onclick=cycleWeapon;
function fireCannon(){
 if(onlineKnocked||swimming())return;if(driving||clock<nextShot)return;const weapon=weapons[weaponIndex];nextShot=clock+weapon.delay;shotUntil=clock+.12;if(weapon.melee){punchUntil=clock+.22;punchSide=-punchSide}const boxes=interior?[...roomWalls,...furnishings()]:buildings;
 const aimView=firstPerson&&thirdPerson&&!weapon.melee?chaseCamera(player,W,H):null;
 const pellets=weapon.pellets||1;for(let i=0;i<pellets;i++){const yaw=player.a+lookOffset+(pellets>1?(i/(pellets-1)-.5)*weapon.spread:weapon.spread? (rand()-.5)*weapon.spread:0),dx=Math.cos(yaw),dy=Math.sin(yaw);let wallDistance=weapon.range;
 for(const b of boxes){if(interior&&((b.height||95)<22||(b.z0||0)>22))continue;const h=City3D.rayBox(player.x,player.y,dx,dy,b);if(h)wallDistance=Math.min(wallDistance,h.d);
 if(aimView){const edge=City3D.rayBox(aimView.x,aimView.y,dx,dy,b);if(edge)wallDistance=Math.min(wallDistance,Math.max(0,edge.d-aimView.back))}}
 let hit=null;const targets=interior?(interior.guards||[]).filter(g=>!g.down).map(p=>({p,kind:'guard',radius:10})):[...remotePlayers.filter(p=>pvpEnabled&&p.pvp&&!p.driving&&p.health>0&&!p.protected).map(p=>({p,kind:'remote',radius:weapon.melee?26:18})),...people.filter(p=>p.downUntil<=clock).map(p=>({p,kind:'person',radius:13})),...cars.filter(p=>p!==ride?.c).map(p=>({p,kind:'car',radius:25})),...cops.map(p=>({p,kind:'car',radius:25}))];
 for(const t of targets){const rx=t.p.x-player.x,ry=t.p.y-player.y,along=rx*dx+ry*dy,across=Math.abs(-rx*dy+ry*dx-(aimView?.shoulder||0));
 const aimHeight=aimView?aimView.eye+aimView.pitch*H*(aimView.back+along)/cameraProjection(W)-(t.p.altitude||0):22+(firstPerson?lookPitch*H/(cameraProjection(W))*along:0);if(along>3&&along<wallDistance&&across<t.radius&&aimHeight>=0&&aimHeight<=(t.kind==='person'||t.kind==='remote'?27:32)&&(!hit||along<hit.distance))hit={...t,distance:along}}
 if(hit){if(hit.kind==='guard'){hitGuard(hit.p,weapon.damage)}else if(hit.kind==='remote'){onlineAttack(hit.p,weaponIndex);burst(hit.p.x,hit.p.y,'#ffe0a6',7)}else if(hit.kind==='person'){const p=hit.p;p.hp-=weapon.damage;p.hitUntil=clock+.2;p.angryUntil=clock+12;upset(p);p.nextHit=Math.max(p.nextHit,clock+.7);if(p.hp<=0)fallDead(p);if(policeDuel?.officer===p&&p.hp<=0)finishPoliceFight('win');heat=clamp(heat+.65,0,5)}else{hit.p.hp-=weapon.vehicle;hit.p.hitUntil=clock+.3;hit.p.speed*=.3;if(hit.p.hp<=0){hit.p.ai=false;hit.p.speed=0}heat=clamp(heat+.45,0,5)}burst(hit.p.x,hit.p.y,'#ffe0a6',14)}else if(!interior){burst(player.x+dx*wallDistance-dy*(aimView?.shoulder||0),player.y+dy*wallDistance+dx*(aimView?.shoulder||0),'#c7c7b1',5);heat=clamp(heat+.06,0,5)}}beep(70+weaponIndex*25);
}
let chaseYaw=null;
function chaseCamera(p,width,height){
 const targetYaw=p.a+lookOffset;if(chaseYaw===null)chaseYaw=targetYaw;
 if(!driving)chaseYaw=targetYaw;
 else chaseYaw+=angle(targetYaw-chaseYaw)*.22;
 const yaw=chaseYaw,proj=cameraProjection(width),eye=driving?44:42,desired=clamp(eye*proj/(height*.42),driving?72:62,driving?150:120);
 const co=Math.cos(yaw),si=Math.sin(yaw);
 // Sweep a small camera probe, not another full-size car, behind the subject.
 let dist=desired;
 for(let d=3;d<=desired;d+=3){
  const x=p.x-co*d,y=p.y-si*d;
  if(driving?vehiclePointBlocked(p,x,y):footBarrier(x,y,3)){dist=Math.max(2,d-3);break}
 }
 let shoulder=0;
 if(!driving){
  const maxOffset=16*(1-Math.min(1,waterLevel(p)/.8));
  for(let offset=1;offset<=maxOffset;offset++){
   if(footBarrier(p.x-co*dist-si*offset,p.y-si*dist+co*offset,3))break;
   shoulder=offset;
  }
 }
 const cameraEye=driving?Math.max(36,Math.min(eye,dist*height*.42/proj)):Math.min(36,24+dist*.12);
 const pitch=driving?clamp(-.10+lookPitch*.55,-.26,.15):clamp((17-cameraEye)*proj/((dist+125)*height)+lookPitch,-.38,.35);
 return {x:p.x-co*dist-si*shoulder,y:p.y-si*dist+co*shoulder,yaw,eye:cameraEye+(p.altitude||0),pitch,chase:true,back:dist,shoulder}

}
// Lamps and palms never move. Build their render list once instead of every frame.
let fixedList=null,fixedKey='';
function fixedScenery(){
 const key=lamps.length+':'+trees.length;
 if(key!==fixedKey||!fixedList){fixedKey=key;fixedList=[...lamps.map(n=>({...n,kind:'lamp'})),...trees.map(t=>({...t,kind:'palm'}))]}
 return fixedList;
}
let renderBuildingCache=null,renderBuildingSources=[];
function sceneryBuildings(){if(!renderBuildingCache||renderBuildingSources.length!==buildings.length||renderBuildingSources.some((b,i)=>b!==buildings[i])){renderBuildingSources=buildings.slice();renderBuildingCache=buildings.map(b=>({...b,height:b.height||70+Math.round(b.z/12)*18}))}return renderBuildingCache}
function renderFirstPerson(lighting={}){
 const watching=typeof Spectator!=='undefined'&&Spectator.active;
 const p=driving?car:player,follow=watching||driving||thirdPerson,view=watching?Spectator.view():follow?chaseCamera(p,W,H):{x:p.x,y:p.y,yaw:p.a+lookOffset,eye:22+(p.altitude||0),pitch:lookPitch};
 const level=watching?0:waterLevel(player),deep=level>=.8;
 if(!follow)chaseYaw=null;
 if(level>0){
  if(follow){
   view.eye=Math.max(9,view.eye-10*level);
   view.pitch=clamp((3-view.eye)*cameraProjection(W)/(H*Math.max(view.back,30))+lookPitch,-.35,.2);
  }else{
   view.eye=22-18.2*Math.min(1,level/.8)+(deep?.42*Math.sin(clock*(player.paddling?5.2:2.5)):0);
   if(deep)view.pitch=clamp(lookPitch-.045,-.38,.35);
  }
 }
 // Nothing further away than this is ever drawn.
 const inView=q=>Math.abs(q.x-view.x)<1150&&Math.abs(q.y-view.y)<1150;
 const sprites=interior?[...(interior.guests||[]),...(interior.guards||[])].map(g=>({...g,fall:fallAmount(g),hit:g.hitUntil>clock,punching:g.punchUntil>clock,firing:!!g.heldWeapon&&g.punchUntil>clock})):[...cars.filter(inView).map(c=>({...c,kind:'car',own:driving&&c===car,appearance:driving&&c===car?playerSkin:null,hit:c.hitUntil>clock})),...cops.filter(inView).map(c=>({...c,kind:'car',police:true,hit:c.hitUntil>clock})),...people.filter(inView).map(n=>({...n,kind:'person',firing:n.firingUntil>clock,down:n.downUntil>clock-.7&&n.downUntil>0,fall:fallAmount(n),hit:n.hitUntil>clock,angry:n.angryUntil>clock,punching:n.punchUntil>clock,punchT:1-(n.punchUntil-clock)/.18,punchSide:Math.floor((n.nextHit||0)*3)%2?1:-1})),...fixedScenery(),...remotePlayers,...((thirdPerson||watching)&&!driving?[{...player,jumping:!ride&&player.altitude>1,a:deep&&player.paddling?player.strokeYaw:watching?player.a:view.yaw,kind:"person",own:true,heldWeapon:weapons[weaponIndex],firing:clock<shotUntil,color:playerSkin.shirt,appearance:playerSkin,punching:punchUntil>clock,punchT:1-(punchUntil-clock)/.22,punchSide,walking:Math.abs(touch.x)+Math.abs(touch.y)>.12||!!(keys.w||keys.a||keys.s||keys.d||keys.ArrowUp||keys.ArrowDown||keys.ArrowLeft||keys.ArrowRight)}]:[]),...properties.map(p=>({x:p.x+p.w/2,y:p.y+p.h+15,kind:'estate',name:p.name,owned:ownedProperties.includes(p.id)}))];
 const swimmers=interior?sprites:sprites.filter(p=>p.kind!=='estate'||!level||Math.hypot(p.x-view.x,p.y-view.y)>65).map(p=>p.kind==='person'?personInWater(p):p);
 City3D.render(ctx,W,H,DPR,{...view,...lighting,swimming:deep,water:level?{x:p.x,y:p.y,dir:p.strokeYaw??p.a,moving:p.paddling,level}:null,fov:cameraFov,appearance:playerSkin,weapon:weapons[weaponIndex],boxes:interior?[...roomWalls,...furnishings()]:sceneryBuildings(),detail:typeof graphicsDetail==='number'?graphicsDetail:1,gardens,pools:[...properties.filter(p=>p.pool).map(p=>p.pool),...gardens.filter(g=>g.pool).map(g=>g.pool)],routePoints:navigation?.points||[],fighting:!driving&&weapons[weaponIndex].melee,punchSide,stepPhase:player.stepPhase,walking:!driving&&!interior&&player.paddling||!!(keys.w||keys.a||keys.s||keys.d)||Math.abs(touch.x)+Math.abs(touch.y)>.12,punching:clock<punchUntil,punchProgress:1-Math.max(0,punchUntil-clock)/.22,sprites:swimmers,inside:!!interior,room:interior?.heist&&mission&&activities[mission.type]?.vault?'bank':interior&&!interior.heist?'r'+interior.type:'',rain:typeof Life!=='undefined'?Life.rain:0,wet:typeof Life!=='undefined'?Life.wet:0,driving:driving&&!watching,speed:watching?0:car.speed,time:clock,flash:clock<shotUntil});if(interior?.heist)drawRaidHint(view);if(!interior){if(typeof Life!=='undefined')Life.drawRain(view);drawMap();if(!watching){drawPropertyRoute(view);drawJobMarker(view)}drawSpeech(view)}
}
function renderRoomMap(){ctx.setTransform(DPR,0,0,DPR,0,0);ctx.fillStyle='#192e39';ctx.fillRect(0,0,W,H);const s=Math.min(W/370,H/320);ctx.save();ctx.translate(W/2-150*s,H/2-130*s);ctx.scale(s,s);ctx.fillStyle='#64726f';ctx.fillRect(0,0,300,260);for(const b of [...roomWalls,...furnishings()]){ctx.fillStyle=b.color;ctx.fillRect(b.x,b.y,b.w,b.h)}if(interior.heist){for(const g of interior.guards)drawPerson(g);ctx.fillStyle='#ffeaac';ctx.font='bold 11px Arial';ctx.textAlign='center';ctx.fillText(mission.type==='bank'?'TRESOR':'KASSE',150,69);ctx.fillText('AUSGANG',150,240)}drawPerson(player,true);drawLookArrow(player,s);ctx.restore()}
let lookId=null,lookX=0,lookY=0;
// Convert a screen point to a bearing from the avatar as actually rendered,
// including the scroll lag of the outdoors camera and the separate room map.
function aimTopDown(x,y){
 if(!started||paused||firstPerson||onlineKnocked)return false;
 const p=driving?car:player,zoom=interior?Math.min(W/370,H/320):scale;
 const px=interior?W/2+(p.x-150)*zoom:W/2+(p.x-cam.x)*zoom;
 const py=interior?H/2+(p.y-130)*zoom:H/2+(p.y-cam.y)*zoom;
 const dx=x-px,dy=y-py;if(Math.hypot(dx,dy)<8)return false;
 const yaw=Math.atan2(dy,dx);if(driving)lookOffset=angle(yaw-p.a);else{player.a=yaw;lookOffset=0}
 return true;
}
canvas.addEventListener('pointerdown',e=>{
 if(!started||paused||lookId!==null||document.pointerLockElement)return;
 lookId=e.pointerId;lookX=e.clientX;lookY=e.clientY;canvas.setPointerCapture(e.pointerId);
 if(!firstPerson&&!Spectator.active)aimTopDown(e.clientX,e.clientY)
});
canvas.addEventListener('pointermove',e=>{
 if(paused||!started)return;
 if(!firstPerson&&!Spectator.active){
  // Free mouse aim on desktop, one captured aiming finger on touch.
  if((e.pointerType==='mouse'&&lookId===null)||e.pointerId===lookId)aimTopDown(e.clientX,e.clientY);
  return
 }
 if(e.pointerId!==lookId)return;
 const delta=(e.clientX-lookX)*.006*lookSensitivity,vertical=(lookY-e.clientY)/Math.max(H,1)*.52*lookSensitivity;lookX=e.clientX;lookY=e.clientY;turnView(delta,vertical)
});
function turnView(delta,vertical){
 if(Spectator.active){Spectator.look(delta,vertical);return}
 lookPitch=clamp(lookPitch+vertical,-.34,.42);
 if(driving)lookOffset=clamp(lookOffset+delta,-Math.PI,Math.PI);else player.a+=delta;
}
function stopLooking(){lookId=null}
function releaseLook(e){if(e.pointerId===lookId)lookId=null}
canvas.addEventListener('pointerup',releaseLook);canvas.addEventListener('pointercancel',releaseLook);canvas.addEventListener('lostpointercapture',releaseLook);
$('view').onclick=toggleView;$('building').onclick=useDoor;
