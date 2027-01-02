const fs=require('fs'),vm=require('vm'),assert=require('assert'),P=require(process.cwd()+'/dist/physics.js');
// Geometry detects side, front and rotated intersections without phantom corner collisions.
const rect=(x,y,a=0,speed=0)=>({x,y,a,speed,cruise:70,id:x,hitUntil:0,slideX:0,slideY:0});
assert(P.contact(rect(0,0),rect(35,0)));assert(!P.contact(rect(0,0),rect(49,0)));assert(!P.contact(rect(0,0),rect(0,25)));assert(P.contact(rect(0,0),rect(25,0,Math.PI/2)));
let a=rect(0,0,0,120),b=rect(40,0,Math.PI,70),n=P.contact(a,b);const impact=P.impulse(a,b,n);assert(impact>180);let av=P.velocity(a),bv=P.velocity(b);assert((bv.x-av.x)*n.nx+(bv.y-av.y)*n.ny>=0,'Impact separates velocities');assert(P.safeSpeed(rect(0,0),[rect(0,0),rect(60,0)])<15,'Brake behind parked car');
const els={};const paint=new Proxy({createLinearGradient:()=>({addColorStop(){}}),createRadialGradient:()=>({addColorStop(){}})}, {get:(o,k)=>o[k]||(o[k]=()=>{})});function el(id){return els[id]||(els[id]={style:{},classList:{add(){},remove(){},toggle(){}},getContext:()=>paint,querySelector:()=>({style:{}}),showModal(){this.open=true},close(){this.open=false},setPointerCapture(){},listeners:{},addEventListener(n,f){this.listeners[n]=f}})}const events={};const box={document:{body:el('body'),getElementById:el,addEventListener:(n,f)=>events[n]=f},innerWidth:800,innerHeight:400,devicePixelRatio:1,addEventListener:(n,f)=>events[n]=f,requestAnimationFrame:()=>{},localStorage:{getItem:()=>null,setItem(){}},console,assert,Math,window:{},VehiclePhysics:P,Shore:require(process.cwd()+'/dist/shore.js'),Cologne:require(process.cwd()+'/dist/cologne.js'),Lippe:require(process.cwd()+'/dist/lippe.js'),Lippe3D:require(process.cwd()+'/dist/lippe3d.js'),City3D:globalThis.City3D=require(process.cwd()+'/dist/view3d.js'),CityPeople:require(process.cwd()+'/dist/people3d.js'),RoadRouter:require(process.cwd()+'/dist/routing.js')};vm.createContext(box);vm.runInContext(fs.readFileSync('dist/game.js','utf8'),box);vm.runInContext(fs.readFileSync('dist/features.js','utf8'),box);vm.runInContext(fs.readFileSync('dist/police.js','utf8'),box);vm.runInContext(fs.readFileSync('dist/navigation.js','utf8'),box);vm.runInContext(fs.readFileSync('dist/mobility.js','utf8'),box);vm.runInContext(fs.readFileSync('dist/spectator.js','utf8'),box);vm.runInContext(fs.readFileSync('dist/experience.js','utf8'),box);vm.runInContext(fs.readFileSync('dist/town.js','utf8'),box);vm.runInContext(fs.readFileSync('dist/jobs.js','utf8'),box);vm.runInContext('initProperties()',box);
// Run against the complete world before any test changes the buildings.
{
 const {trees,buildings,lamps}=vm.runInContext('({trees,buildings,lamps})',box);
 const old=b=>b.x<2200&&b.y<3600;
 const ground=vm.runInContext('softGround',box);
 assert(trees.length>130,'Enough palms: '+trees.length);assert(trees.every(t=>ground(t.x,t.y)),'Every palm grows out of lawn or sand');
 for(const t of trees){const u=t.x%360,v=t.y%360;assert(t.x>2237&&t.x<3523||t.x<-80||t.y<-80||t.y>5480||u>80&&u<280&&v>80&&v<280,'No palm stands on a street or pavement')}
 assert.equal(buildings.filter(old).length,173,'Do not remove buildings to make room for palms');
 const renderer={Shore:require(process.cwd()+'/dist/shore.js'),Cologne:require(process.cwd()+'/dist/cologne.js')};vm.createContext(renderer);vm.runInContext(fs.readFileSync('dist/gpu3d.js','utf8'),renderer);
 renderer.City3D=box.City3D;
 const gap=(x,y,b)=>Math.hypot(Math.max(b.x-x,0,x-b.x-b.w),Math.max(b.y-y,0,y-b.y-b.h));
 for(const t of trees){
  const {x,y,leanX:lx,leanY:ly,crown}=t;
  for(const time of [0,2.4]){
   const data=renderer.CityGPU.dynamicScene({x:0,y:0,yaw:0,time,sprites:[{...t,kind:'palm'}]},true);
   assert(data.length>0);
   for(let i=0;i<data.length;i+=10){
    const u=data[i+2]/box.City3D.palmHeight(t),bend=u*(.7+.3*u);
    const trunk=Math.hypot(data[i]-x-lx*bend,data[i+1]-y-ly*bend);
    const frond=Math.hypot(data[i]-x-lx,data[i+1]-y-ly);
    assert((data[i+2]<2.5&&trunk<4.5)||(u<=1&&trunk<2.6)||frond<=32*crown,'Rendered palm must stay inside the checked dimensions');
   }
  }
  assert(crown>0&&crown<=1);
  assert(!lamps.some(l=>Math.hypot(l.x-x,l.y-y)<14),'Keep the trunk clear of lamp posts');
  for(const b of buildings){
   assert(gap(x+lx,y+ly,b)>=11+32*crown-1e-6,'Reserve room for blowing leaves, shop awnings and roof edges');
   assert(box.City3D.palmHeight(t)>=70&&box.City3D.palmHeight(t)<=106,'Palms are as tall as real ones');
   for(let z=0;z<=70;z++){
    const u=z/70,offset=u*(.7+.3*u);
    assert(gap(x+lx*offset,y+ly*offset,b)>(z<30?3:13),'Trunk outside walls and clear of projecting canopies');
   }
  }
 }
 {
  // Compare the drawn lamps with the drawn buildings, including projecting awnings.
  const bounds=pts=>[0,1,2].map(k=>[Math.min(...pts.map(p=>p[k])),Math.max(...pts.map(p=>p[k]))]);
  const solid=[];
  for(const b of vm.runInContext('sceneryBuildings()',box)){
   const d=renderer.CityGPU.house(b);
   for(let i=0;i<d.length;i+=30)solid.push(bounds([0,10,20].map(k=>[d[i+k],d[i+k+1],d[i+k+2]])));
  }
  assert.equal(lamps.filter(l=>l.x<2300&&l.y<3600).length,100,'Keep every street lamp');
  const quarter=l=>l.x>2300&&l.x<3000;assert(lamps.filter(quarter).length>=18,'The old town is lit');assert.equal(lamps.filter(l=>!quarter(l)).length,130,'Bay City and harbour are lit too');
  for(const l of lamps){
   assert(quarter(l)||l.x%360-1.75>=66,'Lamp base stays on the pavement');
   const ca=Math.cos(l.a),sa=Math.sin(l.a),near=solid.filter(([x,y])=>x[0]<l.x+15&&x[1]>l.x-15&&y[0]<l.y+15&&y[1]>l.y-15);
   for(const f of box.City3D.lampMesh(l)){
    const part=bounds(f.pts.map(([x,y,z])=>[l.x+x*ca-y*sa,l.y+x*sa+y*ca,z]));
    assert(!near.some(s=>s.every((r,k)=>r[0]<part[k][1]&&r[1]>part[k][0])),'Street lamp must not intersect a building or awning');
   }
  }
  console.log('PASS: all street lamps clear of buildings and awnings');
 }
 console.log('PASS: every palm outside all buildings, old city unchanged, including whole crowns, roof overhangs and shop awnings');
}
{
 const gpu={Shore:require(process.cwd()+'/dist/shore.js'),Cologne:require(process.cwd()+'/dist/cologne.js')};vm.createContext(gpu);vm.runInContext(fs.readFileSync('dist/gpu3d.js','utf8'),gpu);
 const buildings=vm.runInContext('sceneryBuildings()',box);
 const outlines=new Set();
 for(const b of buildings){
  const tiers=gpu.CityGPU.buildingTiers(b),first=tiers[0];
  assert(first.x===b.x&&first.y===b.y&&first.w===b.w&&first.h===b.h);
  for(const t of tiers){
   assert(t.w>0&&t.h>0&&t.top>t.z&&t.top<=b.height);
   assert(t.x>=b.x&&t.y>=b.y&&t.x+t.w<=b.x+b.w+.001&&t.y+t.h<=b.y+b.h+.001);
  }
  if(b.style==='tower')assert(tiers.at(-1).w<first.w&&tiers.at(-1).chamfer>0);
  if(b.villa)assert(tiers[1].w<first.w);
  outlines.add(tiers.map(t=>[t.top,t.chamfer].join('/')).join('-'));
 }
 assert(outlines.size>=9);
 console.log('PASS: upper floors have distinct setbacks and profiles while every ground footprint is preserved');
}
vm.runInContext(`
 {
  const pools=[...properties,...gardens].filter(b=>b.pool).map(b=>b.pool);
  assert(pools.length>=10);
  for(const q of pools){
   assert(waterDepth(q.x+q.w/2,q.y+q.h/2)===1);
   assert(waterDepth(q.x+2,q.y+q.h/2)===.2);
   assert(waterDepth(q.x-1,q.y+q.h/2)===0);
   assert(vehiclePointBlocked(car,q.x+q.w/2,q.y+q.h/2));
  }
  // East beach: flat sand, shallow water, then deep water.
  let edge=2260;while(Shore.sea(edge,3700)<0)edge++;
  assert(edge>2300&&waterDepth(edge-3,3700)===0&&waterDepth(edge+20,3700)>.3&&waterDepth(edge+36,3700)>=.8&&waterDepth(edge+50,3700)===1);
  assert(!footBarrier(edge+10,3700)&&vehiclePointBlocked(car,edge+10,3700)&&footBarrier(SEA_LIMIT+1,3700));
  // The quay in the old town has a railing.
  let quay=2760;while(Shore.sea(quay,2500)<0)quay++;assert(footBarrier(quay,2500)&&!footBarrier(quay-20,2500)&&!vehiclePointBlocked(car,quay-20,2500)&&vehiclePointBlocked(car,quay+5,2500));
  assert(footBarrier(moorings[0].x,moorings[0].y));
  console.log('PASS: sea, pool edges, dry ground, moored boats and vehicle boundaries match the water');
 }
`,box);
assert(vm.runInContext('new Set(cars.filter(c=>c.ai).map(c=>c.model)).size',box)===4,'Traffic contains every car silhouette');vm.runInContext(`
$('play').onclick();assert(scale>=1.08&&ROAD===132);const initial={x:car.x,y:car.y};keys.w=true;for(let i=0;i<60;i++)update(1/60);keysClear();assert(distance(initial,car)>30);car.speed=0;toggleCar();assert(!driving);toggleCar();assert(driving);
// Head-on test across multiple frame steps, player and NPC must never exchange sides.
cars.splice(0);cops.splice(0);car=newCar(1070,1260,-Math.PI/2,'green');const other=newCar(1070,1160,Math.PI/2,'red',true);other.speed=90;other.cruise=90;cars.push(car,other);car.speed=250;keys.w=true;let impacts=0;for(let i=0;i<180;i++){update(1/60);assert(car.y>other.y,'Vehicles must not pass through each other head-on');let n=VehiclePhysics.contact(car,other);assert(!n||n.depth<.15,'Solid bodies cannot remain overlapped');if(car.hitUntil>clock)impacts++}keysClear();assert(impacts>0);
// Two NPCs must also collide, independent of player distance.
cars.splice(0);let t1=newCar(360,900,-Math.PI/2,'blue',true),t2=newCar(360,800,Math.PI/2,'white',true);t1.speed=t2.speed=80;cars.push(t1,t2);for(let i=0;i<120;i++){update(1/60);assert(t1.y>t2.y,'NPCs do not drive through each other')}
// Walking combat, cooldown, knockdown and retaliation.
driving=false;player.x=1080;player.y=1260;player.a=0;people.splice(0);const npc={x:1108,y:1260,a:Math.PI,color:'red',t:3,hp:100,downUntil:0,angryUntil:0,hitUntil:0,nextHit:0};people.push(npc);punch();assert(npc.hp===66);punch();assert(npc.hp===66,'Attack cooldown');assert(npc.angryUntil>clock);for(let hit=0;hit<2;hit++){clock+=.5;npc.x=player.x+26;npc.y=player.y;punch()}assert(npc.downUntil>clock&&npc.hp<=0,'Knockdown');clock+=7;npc.hp=65;npc.downUntil=0;npc.diedAt=undefined;npc.x=player.x+20;npc.y=player.y;npc.angryUntil=clock+5;npc.nextHit=0;let before=health;update(.01);assert(health<before,'Attacked NPC can hit back');
// Existing mission loop must still work.
cars.splice(0);cops.splice(0);people.splice(0);car=newCar(1080,1260,0,'green');cars.push(car);driving=true;nextMission();car.x=mission.target.x;car.y=mission.target.y;update(.01);assert(mission.phase==='deliver');const reward=mission.reward;car.x=mission.target.x;car.y=mission.target.y;update(.01);assert(!mission&&cash>=reward);health=-1;update(.01);assert(health===100);pause();assert(paused);$('resume').onclick();assert(!paused);
console.log('PASS: geometry, momentum, braking, player/NPC and NPC/NPC solid collisions, zoom, combat cooldown/knockdown/retaliation, delivery, recovery, pause');`,box);
vm.runInContext(`
// First-person shooting: near target takes damage, walls shield a target behind them.
cops.splice(0);people.splice(0);driving=false;interior=null;player.x=1080;player.y=1260;player.a=-Math.PI/2;lookOffset=0;clock+=2;nextShot=0;
const targetNPC={x:1080,y:1200,a:0,color:'#ffaa88',t:3,hp:100,downUntil:0,angryUntil:0,hitUntil:0,nextHit:0};people.push(targetNPC);fireCannon();assert(targetNPC.hp===45,'Cannon hit');fireCannon();assert(targetNPC.hp===45,'Weapon cooldown');clock+=1;
buildings.push({x:1070,y:1220,w:20,h:10,color:'#aabbcc'});fireCannon();assert(targetNPC.hp===45,'Wall blocks shot');buildings.pop();clock+=1;fireCannon();assert(targetNPC.downUntil>clock,'Second hit knocks NPC down');
// Door enters an isolated room and returns to the same outdoor doorway.
player.x=1114;player.y=1260;player.a=0;const entrance=nearestDoor();assert(entrance);useDoor();assert(interior&&player.x===150&&player.y===215);assert(blocked(45,50,7),'Furniture is solid');assert(blocked(5,100,7),'Room boundary is solid');assert(!blocked(150,200,7));keys.w=true;for(let i=0;i<240;i++)update(1/60);keysClear();assert(player.y>=19,'Cannot walk through room wall');useDoor();assert(!interior&&player.x===entrance.x&&player.y===entrance.y,'Door returns outside');
toggleView();assert(firstPerson&&thirdPerson);toggleView();assert(!firstPerson);toggleView();assert(firstPerson&&!thirdPerson);console.log('PASS: first-person ray shooting, wall occlusion, weapon cooldown, interior collisions, enter/exit, view switch');
`,box);
const ray=box.City3D.rayBox(0,0,1,0,{x:20,y:-10,w:10,h:20});assert(ray&&ray.d===20);assert(!box.City3D.rayBox(0,20,1,0,{x:20,y:-10,w:10,h:20}));

vm.runInContext(`
 // Swipe horizontally and vertically, and respect pointer identity and limits.
 started=true;paused=false;firstPerson=true;driving=false;player.a=0;lookPitch=0;
 const down=canvas.listeners.pointerdown,move=canvas.listeners.pointermove,up=canvas.listeners.pointerup;
 down({pointerId:1,clientX:420,clientY:200});
 move({pointerId:1,clientX:470,clientY:100});
 assert(player.a>0&&lookPitch>0,'Up/right swipe changes both camera axes');
 const pitchBefore=lookPitch;move({pointerId:8,clientX:470,clientY:390});assert(lookPitch===pitchBefore,'Another finger must not control the camera');
 move({pointerId:1,clientX:470,clientY:500});assert(lookPitch<0,'Downward swipe looks down');
 up({pointerId:1});const after=lookPitch;move({pointerId:1,clientX:470,clientY:100});assert(lookPitch===after,'Release stops looking');
 // Money reward is 25x the previous amount and can only be collected once.
 cars.splice(0);cops.splice(0);people.splice(0);driving=true;car=newCar(1080,1260,0,'#a6f5c5');cars.push(car);
 const oldCash=cash;update(.01);assert(cash===oldCash);
 // Five selectable weapons, distinct stats and cycling; driving locks selection.
 assert(weapons.length===6&&new Set(weapons.map(w=>w.delay)).size===6);
 weaponIndex=0;cycleWeapon();assert(weaponIndex===0);driving=false;cycleWeapon();assert(weapons[weaponIndex].name==='Pistole');
 player.x=1080;player.y=1260;player.a=0;lookOffset=lookPitch=0;clock+=2;nextShot=0;
 const dummy={x:1120,y:1260,a:0,hp:100,downUntil:0,angryUntil:0,nextHit:0};people.push(dummy);fireCannon();assert(dummy.hp===65,'Selected pistol uses its own damage');
 for(let i=0;i<5;i++)cycleWeapon();assert(weaponIndex===0,'Selector wraps');
 console.log('PASS: two-axis touch look, independent pointer, no cash pickups, weapon switching and distinct damage');
`,box);

vm.runInContext(`
 // Estate ownership has a real balance check and doesn't charge twice.
 cash=1000;assert(!buyProperty('ocean'));cash=65000;assert(buyProperty('ocean'));assert(cash===15000);assert(ownedProperties.includes('ocean'));assert(!buyProperty('ocean')&&cash===15000);
 assert(properties.filter(p=>p.pool).length===2);assert(buildings.some(b=>b.property==='ocean'&&b.villa&&b.w>=180));
 // The chase camera follows behind at an elevated height; camera remains out of walls.
 driving=true;lookOffset=lookPitch=0;chaseYaw=null;car.x=1080;car.y=1260;car.a=-Math.PI/2;
 const chase=chaseCamera(car,800,400);assert(chase.chase&&chase.eye>0&&chase.y>car.y);assert(!blocked(chase.x,chase.y,3));assert(chase.yaw===car.a);
 console.log('PASS: property pricing, ownership, villas, elevated follow camera');
`,box);

const graphics=box.City3D;
const view={x:0,y:0,yaw:0,time:.2};
const vehicle={kind:'car',x:100,y:0,a:0,color:'#79d9af'};
const rear=graphics.projectedMesh(vehicle,view,800,125,528,45,100);
const side=graphics.projectedMesh({...vehicle,a:Math.PI/2},view,800,125,528,45,100);
const width=faces=>{const x=faces.flatMap(f=>f.pts.map(p=>p[0]));return Math.max(...x)-Math.min(...x)};
assert(rear.length>50&&side.length>50,'Cars have modeled faces');
assert(width(side)>width(rear)*1.3,'Car rotates in space rather than showing a static sprite');
assert(rear.every(f=>f.pts.every(p=>p.every(Number.isFinite))));
const person={kind:'person',x:100,y:0,a:0,color:'#79d9af',walking:true};
assert.notDeepEqual(graphics.personMesh(person,0,true),graphics.personMesh(person,.25,true),'Walking animation changes mesh geometry');
assert(graphics.projectedMesh({...vehicle,x:7},view,800,125,528,45,7).every(f=>f.pts.every(p=>p.every(Number.isFinite))),'Near-plane clipping avoids infinite projection');
const tall=faces=>{const z=faces.flatMap(f=>f.pts.map(p=>p[2]));return Math.max(...z)-Math.min(...z)},metre=12.3,human=tall(graphics.personMesh({x:0,y:0,color:'#79d9af',walking:false},0,true))*graphics.PERSON/metre;
assert(human>1.6&&human<1.95,'People are as tall as real people: '+human);
const sized=(type,low,high)=>{const h=tall(graphics.transportMesh({kind:'car',vehicleType:type,x:0,y:0,color:'#8c2f33'},0,true))/metre;assert(h>low&&h<high,type+' height '+h)};
sized('helicopter',2.9,3.9);sized('motorcycle',1,1.5);sized('bicycle',.95,1.35);
console.log('PASS: oriented 3D car mesh, animated person mesh and near-plane clipping');

// The smooth floor clips geometry crossing the eye plane without infinities.
const clipped=graphics.clipSceneNear([{depth:-8,side:-3,z:0},{depth:12,side:-3,z:0},{depth:12,side:3,z:0},{depth:-8,side:3,z:0}]);
assert(clipped.length===4&&clipped.every(v=>v.depth>=3&&Object.values(v).every(Number.isFinite)));
vm.runInContext(`
 const layouts=[];interior={index:0};
 for(let i=0;i<4;i++){furnishRoom(i);layouts.push(JSON.stringify(roomFurniture));assert(roomFurniture.length>=15,'Detailed multipart furniture');assert(roomFurniture.every(b=>b.height>b.z0&&b.w>0&&b.h>0),'Valid solid furniture');assert(!roomBlocked(150,215,7),'Spawn and exit stay clear');}
 assert(new Set(layouts).size===4,'Distinct room layouts');furnishRoom(0,true);assert(roomFurniture.length>20,'Furnished villa');interior=null;
 console.log('PASS: smooth near-plane floor clipping, four distinct furnished layouts, villa furniture, clear room spawn');
`,box);

// Each vehicle has its own bounds and renderable model.
assert(!P.contact({...rect(0,0),vehicleType:'skateboard'},{...rect(32,0),vehicleType:'skateboard'}));
assert(!P.contact({...rect(0,0),altitude:80},rect(0,0)),'Flying vehicle does not hit ground traffic');
for(const type of ['skateboard','bicycle','motorcycle','helicopter']){
 const p={kind:'car',vehicleType:type,x:120,y:0,a:.3,color:'#80b9ae',own:true,altitude:type==='helicopter'?40:0};
 const mesh=graphics.transportMesh(p,.5,true);assert(mesh.length>20&&mesh.every(f=>f.pts.every(p=>p.every(Number.isFinite))),type+' has a finite 3D model');
 assert(graphics.projectedMesh(p,{x:0,y:0,yaw:0,time:.5},800,150,528,45,120).length>20);
}
vm.runInContext(`
 cars.splice(0);cops.splice(0);people.splice(0);interior=null;driving=false;paused=false;started=true;player.x=1080;player.y=1260;player.a=-Math.PI/2;
 assert(chooseVehicle('skateboard'));assert(driving&&car.vehicleType==='skateboard');keys.w=true;for(let i=0;i<120;i++)update(1/60);keysClear();assert(car.speed>10&&car.speed<=VehiclePhysics.spec(car).max);car.speed=0;
 assert(chooseVehicle('bicycle'));car.speed=0;assert(chooseVehicle('motorcycle'));car.speed=0;assert(chooseVehicle('helicopter'));
 touch.rise=true;for(let i=0;i<240;i++)update(1/60);keysClear();assert(car.altitude>130&&car.altitude<=180,'Helicopter climbs');const aircraft=car;toggleCar();assert(driving&&car===aircraft,'Cannot exit in midair');
 const wall=buildings.find(b=>!b.villa);assert(!vehicleBlocked({...car,altitude:180},wall.x+wall.w/2,wall.y+wall.h/2),'Fly above rooftops');assert(vehicleBlocked({...car,altitude:0},wall.x+wall.w/2,wall.y+wall.h/2),'No landing inside a house');
 const landedSpot={x:car.x,y:car.y};touch.descend=true;for(let i=0;i<400;i++)update(1/60);keysClear();assert(car.altitude===0,'Land on street');toggleCar();assert(!driving,'Exit after landing');assert(VehiclePhysics.specs.bicycle.max<VehiclePhysics.specs.motorcycle.max);
 assert(stateForLobby().altitude===0);chooseVehicle('helicopter');car.altitude=120;assert(stateForLobby().vehicleType==='helicopter'&&stateForLobby().altitude===120,'Vehicle and altitude sync');
 console.log('PASS: new vehicle dimensions/models, distinct speeds, selection, helicopter climb/roof clearance/landing, airborne exit guard, lobby payload');
`,box);

const Router=require(process.cwd()+'/dist/routing.js');
const street=Router.route({x:1080,y:1260},{x:1800,y:900});assert(street&&Math.abs(street.length-1080)<.01);for(let i=1;i<street.points.length;i++){const a=street.points[i-1],b=street.points[i];assert(a.x===b.x||a.y===b.y,'Route follows street axes')}
assert(!Router.route({x:500,y:500},{x:1000,y:1000},()=>true),'Impossible route fails honestly');
vm.runInContext(`
 // A real city route must not cross a building, including endpoint connectors.
 cars.splice(0);cops.splice(0);people.splice(0);navigation=null;mission=null;interior=null;driving=false;paused=false;started=true;player.x=1080;player.y=1260;
 assert(planRoute({x:1800,y:900},'Testziel'));assert(navigation.points.length>=3);for(let i=1;i<navigation.points.length;i++)assert(RoadRouter.clear(navigation.points[i-1],navigation.points[i],outsideBlocked));
 const house=buildings.find(b=>!b.property),door=destination(house.x+house.w/2,house.y+house.h/2);assert(door&&!outsideBlocked(door.x,door.y,8),'House target becomes a reachable doorway');
 // Teleport moves only self, to a checked outdoor location, and rejects absent peers.
 lobby={room:'ABC123',token:'test'};lobbyPeers=[{id:'friend1',name:'Maxim',x:1800,y:1260,a:0}];const oldSync=syncLobby;syncLobby=()=>{};assert(teleportToFriend('friend1'));assert(distance(player,lobbyPeers[0])<211&&!blocked(player.x,player.y,8));assert(!teleportToFriend('missing'));syncLobby=oldSync;lobby=null;lobbyPeers=[];
 // Police stops before the player, sends exactly one officer, and never rams to start a duel.
 resetPoliceFight();policeRestUntil=0;navigation=null;player.x=1080;player.y=1260;player.a=-Math.PI/2;driving=false;heat=2;health=100;
 const patrol=newCar(1080,1090,Math.PI/2,'#eeeeee');patrol.speed=80;cops.push(patrol);for(let i=0;i<240;i++){clock+=1/60;updatePolice(1/60,player);assert(distance(patrol,player)>130,'Police car keeps its stopping gap')}
 assert(policeDuel&&people.filter(p=>p.officer).length===1);assert(policeDuel.state==='active');assert(health<100,'Officer can punch after approaching');assert(patrol.speed===0);
 const officer=policeDuel.officer;officer.x=player.x;officer.y=player.y-28;weaponIndex=5;player.a=-Math.PI/2;lookOffset=lookPitch=0;for(let i=0;i<4;i++){clock+=.5;fireCannon()}assert(!policeDuel&&officer.hp<=0,'Win duel in melee');assert(!duelResult&&$('duelBanner').hidden);
 // Visibility test: a building shields the player from an officer challenge.
 resetPoliceFight();cops.splice(0);people.splice(0);policeRestUntil=0;heat=2;const hiddenPatrol=newCar(1080,1100,Math.PI/2,'#eee');cops.push(hiddenPatrol);buildings.push({x:1070,y:1170,w:20,h:30,z:20});updatePolice(.01,player);assert(!policeDuel);buildings.pop();resetPoliceFight();cops.splice(0);people.splice(0);
 console.log('PASS: street routes and wall-safe connectors, house endpoints, friend teleport guards, stopping police, one officer, melee win and line-of-sight');
`,box);

vm.runInContext(`
 // Escape must leave a visible pause dialog and its native cancel must resume.
 started=true;paused=false;for(const id of ['propertyDialog','lobbyDialog','mapDialog','vehicleDialog','pauseDialog'])$(id).open=false;
`,box);
let prevented=false;events.keydown({key:'Escape',target:{tagName:'BODY'},repeat:false,preventDefault(){prevented=true}});assert(prevented&&els.pauseDialog.open);vm.runInContext('assert(paused)',box);els.pauseDialog.listeners.cancel({preventDefault(){}});vm.runInContext('assert(!paused)',box);
vm.runInContext(`
 // Never exit directly into another car, even when the nearest side is occupied.
 cars.splice(0);cops.splice(0);interior=null;car=newCar(1080,1260,0,'#a6f5c5');cars.push(car);driving=true;const neighbor=newCar(1080,1293,0,'#eeddcc');cars.push(neighbor);let exit=exitVehiclePosition(car);assert(exit&&exit.y<1260&&footPositionFree(exit.x,exit.y));
 cars.push(newCar(1080,1227,0,'#aabbcc'),newCar(1035,1260,0,'#aabbcc'),newCar(1125,1260,0,'#aabbcc'));assert(!exitVehiclePosition(car));toggleCar();assert(driving,'Blocked exits leave player inside');
 const walker={x:car.x,y:car.y};pushPersonOut(walker,[car]);assert(footPositionFree(walker.x,walker.y,neighbor),'Pedestrian is pushed outside vehicle');
 console.log('PASS: Escape pause/resume, safe alternate exits, blocked exits, pedestrian vehicle separation');
`,box);

box.document.documentElement={dataset:{}};
vm.runInContext(fs.readFileSync('dist/steps.js','utf8'),box);
vm.runInContext(fs.readFileSync('dist/graphics.js','utf8'),box);
vm.runInContext(`
 started=true;paused=false;graphicsMode='auto';graphicsSamples=0;lastQualityChange=0;graphicsDetail=1;renderAverage=0;
 for(let i=1;i<=200;i++)graphicsTick(35,.035,i*40);
 assert(graphicsDetail<1&&graphicsDetail>=.58,'Auto reduces distant detail under sustained render load');
 const beforeSamples=graphicsSamples;paused=true;graphicsTick(300,.3,10000);assert(graphicsSamples===beforeSamples,'Pause does not distort quality measurement');
 paused=false;graphicsMode='high';graphicsTick(35,.035,11000);assert(graphicsDetail===1,'Manual high detail is respected');
 graphicsMode='smooth';graphicsTick(5,.016,12000);assert(graphicsDetail===.58,'Manual smooth mode is respected');
 assert(document.documentElement.dataset.renderMs,'Performance status reaches DOM');
 console.log('PASS: adaptive graphics load control, paused sampling guard, manual quality preferences and performance status');
`,box);

// GPU scene data stays finite and retains the same collision-world dimensions.
const gpuBox={Shore:require(process.cwd()+'/dist/shore.js'),Cologne:require(process.cwd()+'/dist/cologne.js'),City3D:graphics,console};vm.createContext(gpuBox);vm.runInContext(fs.readFileSync('dist/gpu3d.js','utf8'),gpuBox);
const gpuState={inside:false,x:1080,y:1260,yaw:-Math.PI/2,time:1,detail:1,boxes:[{x:70,y:70,w:120,h:150,height:95,color:'#b7c7c9'}],pools:[],sprites:[{kind:'car',x:1080,y:1210,a:0,color:'#91b5a0',own:true},{kind:'palm',x:1150,y:1200}],routePoints:[{x:1080,y:1260},{x:1080,y:900}]};
for(const data of [gpuBox.CityGPU.staticScene(gpuState),gpuBox.CityGPU.dynamicScene(gpuState),gpuBox.CityGPU.staticScene({...gpuState,inside:true})]){assert(data.length>100&&data.length%30===0);assert(data.every(Number.isFinite),'Finite GPU triangles');for(let i=6;i<data.length;i+=10)assert(Number.isInteger(data[i])&&((data[i]>=0&&data[i]<=7)||(data[i]>=10&&data[i]<=17)),'Known surface material');}
console.log('PASS: GPU outdoor/indoor geometry, dynamic vehicle/palm/route buffers and finite material attributes');

gpuBox.document={createElement(){return {getContext(){return null}}}};assert(gpuBox.CityGPU.draw({},1280,720,1,gpuState)===false,'Unsupported GPU cleanly requests Canvas fallback');console.log('PASS: unsupported WebGL requests compatible renderer without throwing');

// Model detail is bounded, distant models are cheaper, and fallen actors cannot mutate cached heads.
for(const type of ['car','helicopter','motorcycle','bicycle','skateboard']){
 const p={kind:'car',vehicleType:type,x:1080,y:1200,color:'#91b5a0',own:true};
 const near=graphics.transportMesh(p,1,true),far=graphics.transportMesh(p,1,false);assert(near.length>far.length&&near.length<2900);for(const f of near)for(const v of f.pts)assert(v.every(Number.isFinite));
}
const actor={x:100,y:100,color:'#a2b3c4',walking:false};const headBefore=JSON.stringify(graphics.personMesh(actor,1,true));graphics.personMesh({...actor,down:true},1,true);assert(JSON.stringify(graphics.personMesh(actor,1,true))===headBefore,'Fallen pose does not mutate cached meshes');assert(graphics.personMesh(actor,1,true).length>graphics.personMesh(actor,1,false).length);
console.log('PASS: detailed vehicle/actor meshes remain finite and bounded, cheaper distance models, cached heads survive knockdown');

for(const fallen of [false,true])for(const f of graphics.personMesh({...actor,down:fallen},1,true))if(f.normals){assert(f.normals.length===f.pts.length);for(const n of f.normals)assert(Math.abs(Math.hypot(...n)-1)<1e-6,'Smooth normals stay normalized through pose transforms');}
const actorGPU=gpuBox.CityGPU.dynamicScene({...gpuState,sprites:[{...actor,kind:'person',x:1080,y:1200}]});let smoothVertices=0;for(let i=7;i<actorGPU.length;i+=10){const n=Math.hypot(actorGPU[i],actorGPU[i+1],actorGPU[i+2]);assert(n<.001||Math.abs(n-1)<1e-5);if(n>.9)smoothVertices++}assert(smoothVertices>50,'GPU receives smooth per-vertex normals');
const html=fs.readFileSync('dist/index.html','utf8');assert(html.includes('id="play" disabled'));assert(html.includes('bundle.js?v=63'));new vm.Script(fs.readFileSync('dist/bundle.js','utf8'));
console.log('PASS: smooth normals/knockdown orientation, GPU normal attributes, compiled bundle and guarded startup');

assert(P.models.sport.max>P.models.sedan.max&&P.models.compact.turn>P.models.suv.turn);assert(!P.contact({...rect(0,0),vehicleType:'car',model:'compact'},{...rect(41,0),vehicleType:'car',model:'compact'}));assert(P.contact({...rect(0,0),model:'suv'},{...rect(52,0),model:'suv'}));
vm.runInContext(`
 lobby=null;onlineKnocked=false;started=true;paused=false;health=40;previousHealth=40;clock+=30;localLastHurt=clock-10;healUntil=0;healPlayer();assert(health===100);health=50;healPlayer();assert(health===50,'Offline heal cooldown');clock+=16;localLastHurt=clock;healPlayer();assert(health===50,'Wait after injury');
 car.speed=0;interior=null;driving=true;assert(chooseVehicle('car','sport'));assert(car.model==='sport'&&VehiclePhysics.spec(car).max===295);car.speed=0;assert(chooseVehicle('car','suv'));assert(car.model==='suv');
 lobby={room:'ABC123',token:'test'};onlineKnocked=true;health=0;const still=player.x;keys.w=true;update(.02);keysClear();assert(health===0&&player.x===still,'Online knockout waits for server respawn');lobby=null;onlineKnocked=false;health=100;
`,box);
console.log('PASS: distinct car profiles/collision sizes, car model selection, local healing rules and online knockout guard');

const heights=Object.entries(P.models).map(([model,shape])=>Math.max(...graphics.carMesh({model,color:'#91b5bd'},false).flatMap(f=>f.pts.map(p=>p[2]/shape.sz))));assert(new Set(heights.map(v=>v.toFixed(2))).size===4,'Cars have genuinely different roof profiles, not only scaling');console.log('PASS: traffic model diversity and distinct unscaled cabin silhouettes');
// Wheels stay round in every model, bodies keep real proportions and nothing leaves the collision box by much.
for(const [model,shape] of Object.entries(P.models)){
 assert.equal(shape.sx,shape.sz,'Uniform scale keeps wheels round: '+model);
 const points=graphics.carMesh({model,color:'#91b5bd'},'high').flatMap(f=>f.pts),max=i=>Math.max(...points.map(p=>Math.abs(p[i])));
 assert(points.every(p=>p.every(Number.isFinite))&&Math.min(...points.map(p=>p[2]))>-.01);
 assert(max(0)<shape.halfLength+1.5&&max(0)>shape.halfLength-1.5,'Length '+model);assert(max(1)<shape.halfWidth+2.6,'Width '+model);
 assert(max(2)<max(0)*1.08,'Cars are low and long: '+model);
}
console.log('PASS: round wheels and realistic car proportions');
vm.runInContext(`
 cars.splice(0);cops.splice(0);car=newCar(1080,1260,-Math.PI/2,'#91b5bd');cars.push(car);driving=true;interior=null;const former=car;assert(chooseVehicle('car','sport'));assert(car.x===former.x&&car.y===former.y);assert(!cars.includes(former),'Safe model swap removes the old camera-blocking vehicle');
`,box);
console.log('PASS: parked car model swap keeps the camera view clear');

const adultHeight=Math.max(...graphics.personMesh({...actor,officer:true},0,true).flatMap(f=>f.pts.map(v=>v[2])));assert(adultHeight<28&&adultHeight>23,'Adults including police hats fit through 30-unit doors');assert(adultHeight<Math.max(...graphics.carMesh({model:'sedan',color:'#91b5bd'},true).flatMap(f=>f.pts.map(v=>v[0])))*2,'Adult is substantially shorter than car length');console.log('PASS: adult/door/car world proportions');

// Independently held movement/fire inputs work with keyboard and touch, and stop on release.
vm.runInContext(`
 started=true;paused=false;driving=false;interior=null;firstPerson=true;thirdPerson=false;onlineKnocked=false;policeDuel=null;
 cars.splice(0);cops.splice(0);people.splice(0);heat=0;player.x=1080;player.y=1260;player.a=-Math.PI/2;lookPitch=lookOffset=0;
 keysClear();weaponIndex=2;nextShot=0;keys.w=keys.f=true;
 const startY=player.y;update(.035);const firstFire=nextShot;
 for(let i=0;i<18;i++)update(.035);
 assert(player.y<startY-20&&nextShot>firstFire,'Keyboard moves and fires repeatedly');
 keysClear();const lastFire=nextShot;update(.035);assert(lastFire===nextShot);
 touch.y=-.7;nextShot=0;const touchY=player.y;
 $('fight').onpointerdown({pointerId:22,preventDefault(){}});
 $('jump').onpointerdown({pointerId:23,button:0,preventDefault(){}});
 assert(player.altitude>0&&touch.fire&&touch.y===-.7,'Jump starts on contact with stick and fire held');
 const firstTouchFire=nextShot;for(let i=0;i<12;i++)update(.035);
 assert(player.altitude>0&&player.y<touchY-10&&nextShot>firstTouchFire,'Touch stick stays active while fire is held');
 $('fight').onpointerup({pointerId:23});assert(touch.fire,'Unrelated finger does not cancel fire');
 $('fight').onpointerup({pointerId:22});assert(!touch.fire&&touch.y===-.7,'Fire release preserves movement');
 keysClear();assert(!touch.fire&&touch.y===0);
 setCameraFov(55);const narrow=cameraProjection(800);setCameraFov(115);assert(cameraProjection(800)<narrow,'Wider FOV uses shorter focal length');
 setCameraFov(999);assert(cameraFov===115);$('fovReset').onclick();assert(cameraFov===74);
 playerSkin=validSkin({shirt:'#ff0000',skin:'#aabbcc',hair:'bad',pants:'#123456',shoes:'#654321'});
 assert(playerSkin.hair===defaultSkin.hair&&playerSkin.shirt==='#ff0000');
 const custom=City3D.personMesh({x:0,y:0,walking:false,appearance:playerSkin},0,true);
 for(const key of ['shirt','skin','pants','shoes'])assert(custom.some(f=>f.color===playerSkin[key]),'Character mesh applies '+key);
 $('skinReset').onclick();assert(playerSkin.shirt===defaultSkin.shirt);
 $('shoeKind').value='boots';$('shoeKind').onchange();assert(playerShoe==='boots');$('shoeKind').value='toString';$('shoeKind').onchange();assert(playerShoe==='boots','Only known shoes');
 console.log('PASS: independent keyboard/touch movement + held fire, pointer release, FOV projection and custom character mesh');
`,box);

vm.runInContext(`
 started=true;paused=false;driving=false;interior=null;onlineKnocked=false;player.altitude=0;keysClear();
 assert(jump());assert(!jump());for(let i=0;i<30;i++)tickJump(.01);assert(player.altitude>10);for(let i=0;i<100;i++)tickJump(.01);assert(player.altitude===0);
 driving=true;assert(!jump());car=newCar(1080,1260,0,'blue');car.speed=160;const pedestrian={x:1108,y:1260,hp:100,downUntil:0,altitude:0};
 assert(hitPedestrian(car,pedestrian));assert(pedestrian.downUntil>clock&&pedestrian.hp===0);const initialX=pedestrian.x;for(let i=0;i<20;i++)tickPedestrianImpact(pedestrian,.01);assert(pedestrian.x>initialX&&pedestrian.altitude>0);
 const oldSpeed=car.speed;assert(!hitPedestrian(car,pedestrian));assert(car.speed===oldSpeed);car.altitude=25;assert(!vehiclePersonImpact(car,{x:1080,y:1260}));
 console.log('PASS: jump physics, landing, pedestrian impact, knockback, collision cooldown and airborne vehicle protection');
`,box);
vm.runInContext(`
 started=true;paused=driving=onlineKnocked=false;interior=null;keysClear();cars.length=cops.length=0;
 for(const model of ['sedan','sport','compact','suv']){
  const testCar=newCar(1080,1260,0,'blue');testCar.model=model;cars.splice(0,cars.length,testCar);
  ride=null;Object.assign(player,{x:1080,y:1227,altitude:0,a:Math.PI/2});
  assert(jump());keys.w=true;let peak=0;
  for(let i=0;i<200;i++){tickJump(.005);peak=Math.max(peak,player.altitude);if(i<80)moveFirstPerson(.005);landOnCars(cars);pushPersonOut(player,cars);assert(!ride,'No boost onto '+model)}
  keys.w=false;assert(peak>14&&peak<15&&player.altitude===0);
  // Landing from a higher starting point still works.
  Object.assign(player,{x:1080,y:1260,altitude:36});jumpVelocity=0;
  for(let i=0;i<150;i++){tickJump(.005);landOnCars(cars)}
  assert(ride?.c===testCar&&player.altitude===deck(testCar));
  const oldX=player.x;testCar.x+=.6;landOnCars(cars);assert(Math.abs(player.x-oldX-.6)<.001);
  player.x+=12;landOnCars(cars);assert(ride&&player.altitude===deck(testCar),'Walk over windshield');
  assert(jump());assert(!jump());player.x+=45;
  for(let i=0;i<350;i++){tickJump(.005);landOnCars(cars)}
  assert(!ride&&player.altitude===0);
 }
 const civilian={x:1080,y:1260,shy:true,angryUntil:clock+12};upset(civilian);
 assert(civilian.speech&&civilian.speechUntil>clock&&civilian.fleeUntil>clock&&!civilian.angryUntil);
 console.log('PASS: original jump height, no roof boost, all four roofs, moving support, slopes, second jump, landing and civilian speech/fleeing');
`,box);
vm.runInContext(`
 endMeeting();nextMeeting=0;people.length=0;driving=false;
 const one={x:1132,y:1188,hp:100,t:0,downUntil:0},two={...one,y:1218};
 people.push(one,two);const observer={x:1080,y:1188};
 meetings(observer);assert(conversation&&one.speechUntil>clock&&!two.speech);
 // They turn towards each other smoothly, never in one jump.
 for(let i=0;i<120;i++)for(const p of [one,two]){const a=p.a||0;streetLife(p,.01,observer);assert(Math.abs(angle(p.a-a))<.05,'No sudden turn')}
 assert(!one.walking&&!two.walking&&Math.abs(angle(one.a-Math.PI/2))<1e-6&&Math.abs(angle(two.a+Math.PI/2))<1e-6);
 clock+=2.81;meetings(observer);assert(two.speech===conversation.lines[1]&&one.speechUntil<clock);
 upset(two);assert(!conversation&&two.urgent);meetings(observer);assert(!conversation);
 clock+=30;meetings(observer);assert(conversation);
 for(let i=0;i<3;i++){clock+=2.81;meetings(observer)}
 assert(!conversation&&one.talkAgain>clock);
 console.log('PASS: alternating speech, facing, interruption and natural end');
`,box);

// Version 32: the new direction arrow must be visible only in overhead views
// and use the exact same bearing as the weapon while movement is independent.
vm.runInContext(`{
 started=true;paused=false;driving=false;interior=null;onlineKnocked=false;firstPerson=false;thirdPerson=false;
 keysClear();resetPoliceFight();policeDuel=null;cars.length=cops.length=people.length=0;navigation=null;heat=0;clock+=10;
 Object.assign(player,{x:1080,y:1260,a:0,altitude:0});jumpVelocity=0;ride=null;cam.x=player.x;cam.y=player.y;lookOffset=0;
 canvas.listeners.pointermove({pointerType:'mouse',pointerId:91,clientX:W/2+100,clientY:H/2});
 assert(Math.abs(player.a)<1e-8,'Mouse aims east');
 keys.w=keys.f=true;weaponIndex=2;nextShot=0;
 const aimBefore=player.a,startY=player.y;
 for(let i=0;i<20;i++)update(.035);
 assert(player.y<startY-35&&Math.abs(player.a-aimBefore)<1e-8&&nextShot>clock,'Move north and keep aiming/firing east');
 keysClear();
 const screenX=W/2+(player.x-cam.x)*scale,screenY=H/2+(player.y-cam.y)*scale;
 canvas.listeners.pointerdown({pointerId:19,pointerType:'touch',clientX:screenX,clientY:screenY+90});
 assert(Math.abs(player.a-Math.PI/2)<1e-8,'Touch aim changes direction');
 canvas.listeners.pointermove({pointerId:20,pointerType:'touch',clientX:screenX-100,clientY:screenY});
 assert(Math.abs(player.a-Math.PI/2)<1e-8,'Other fingers do not change aim');
 canvas.listeners.pointermove({pointerId:19,pointerType:'touch',clientX:screenX-100,clientY:screenY});
 assert(Math.abs(Math.abs(player.a)-Math.PI)<1e-8,'Drag rotates in real time');
 canvas.listeners.pointerup({pointerId:19});
 touch.y=.55;const prior=player.a;update(.035);assert(player.a===prior,'Touch stick does not rotate aim');keysClear();
 const oldRotate=ctx.rotate,oldFill=ctx.fill;
 let rotation=null,arrowFill=null;ctx.rotate=a=>rotation=a;ctx.fill=()=>arrowFill=ctx.fillStyle;
 assert(drawLookArrow(player)&&rotation===player.a&&arrowFill==='#78ffef','Visible arrow uses actual gaze');
 rotation=null;toggleView();assert(firstPerson&&!thirdPerson&&!drawLookArrow(player)&&rotation===null,'Hidden in ego view');
 toggleView();assert(firstPerson&&thirdPerson&&!drawLookArrow(player),'Hidden in chase view');
 toggleView();assert(!firstPerson&&drawLookArrow(player),'Visible again in overhead view');
 ctx.rotate=oldRotate;ctx.fill=oldFill;
 // A shot hits a target in the gaze direction even as the player walks sideways.
 Object.assign(player,{x:1080,y:1260,a:0,altitude:0});const target={x:1130,y:1260,hp:100,downUntil:0,angryUntil:0,nextHit:0,t:9};
 people.push(target);keys.w=true;keys.f=true;weaponIndex=0;nextShot=0;update(.02);assert(target.hp===45,'Shot uses arrow yaw, not movement');keysClear();
 // Interior projection aims at the room avatar, not the outdoor scrolling camera.
 interior={index:0};furnishRoom(0);Object.assign(player,{x:150,y:215,a:0});
 const rs=Math.min(W/370,H/320);assert(aimTopDown(W/2-90,H/2+85*rs));
 assert(Math.abs(Math.abs(player.a)-Math.PI)<1e-8&&drawLookArrow(player,rs));const oldAim=player.a;keys.d=true;updateRoom(.02);assert(player.a===oldAim);keysClear();interior=null;
 // Directly verify WebGL and 2D use all five synchronized appearance colors.
 const customSkin={shirt:'#aa0000',skin:'#bb0000',hair:'#cc0000',pants:'#dd0000',shoes:'#ee0000'};
 playerSkin=customSkin;assert(stateForLobby().appearance.hair===customSkin.hair);
 applyPeers({room:'TEST32',count:2,peers:[{id:'one',name:'Friend',x:1100,y:1260,a:0,appearance:customSkin}]});
 const remote=remotePlayers[0];assert(remote.appearance.shoes===customSkin.shoes);
 const colors2D=[],origFill=ctx.fill,origRect=ctx.fillRect;
 ctx.fill=()=>colors2D.push(ctx.fillStyle);ctx.fillRect=()=>colors2D.push(ctx.fillStyle);
 drawPerson(remote);for(const value of Object.values(customSkin))assert(colors2D.includes(value),'Remote overhead skin '+value);
 const model=City3D.personMesh(remote,0,true);for(const value of Object.values(customSkin))assert(model.some(f=>f.color===value));
 ctx.fill=origFill;ctx.fillRect=origRect;remotePlayers=[];lobbyPeers=[];
 // Menu stays independent of enter, jump and fire controls.
 const calls=[];const originalToggle=$('actions').classList.toggle; $('actions').classList.toggle=(...args)=>calls.push(args);
 $('menuToggle').textContent='Menü öffnen';$('menuToggle').onclick();assert($('menuToggle').textContent==='Menü schließen');
 $('menuToggle').onclick();assert($('menuToggle').textContent==='Menü öffnen'&&calls[1][1]===true);$('actions').classList.toggle=originalToggle;
 console.log('PASS: independently aimed mouse/touch arrow, simultaneous movement/fire, correct ray direction, camera gates, indoor arrow, five remote skin colors and menu toggle');
}
`,box);
assert(html.includes('id="gameVersion">v63</small>'));
const actionsHtml=html.slice(html.indexOf('id="actions"'),html.indexOf('id="routeStatus"'));
for(const id of ['enter','fight','jump'])assert(!actionsHtml.includes('id="'+id+'"'),'Primary control outside collapsible menu: '+id);
vm.runInContext(`
 for(const type of ['selectstart','contextmenu','dragstart','gesturestart','gesturechange','dblclick','wheel','touchmove']){
  let prevented=false;
  const event={type,cancelable:true,target:{closest:()=>null},ctrlKey:true,touches:[{},{}],preventDefault(){prevented=true}};
  guardGameGesture(event);assert(prevented,type);
  prevented=false;guardGameGesture({...event,target:{closest:()=>true}});assert(!prevented,'Preserve input editing');
  if(type==='wheel'||type==='touchmove'){guardGameGesture({...event,ctrlKey:false,touches:[{}]});assert(!prevented,'Preserve normal scrolling and controls')}
 }
 console.log('PASS: selection, native menus and zoom guarded, editing and single-touch preserved');
`,box);
vm.runInContext(`
{
 started=firstPerson=thirdPerson=true;driving=paused=onlineKnocked=false;interior=policeDuel=null;
 cars.length=cops.length=people.length=0;remotePlayers=[];lookOffset=lookPitch=0;
 Object.assign(player,{x:1080,y:1260,a:-Math.PI/2,altitude:0});chaseYaw=1;
 const view=chaseCamera(player,W,H);assert(view.yaw===player.a&&view.shoulder>0);
 const victim={x:view.x,y:player.y-125,hp:100,downUntil:0,nextHit:0};
 people.push(victim);weaponIndex=0;nextShot=0;fireCannon();assert(victim.hp===45,'Shoulder camera hits reticle target');
 const base=City3D.personMesh(player,0,true),models=[];
 for(const w of weapons){
  const mesh=City3D.personMesh({...player,heldWeapon:w,firing:true},0,true);
  const shape=mesh.length;assert(w.melee?shape===base.length:shape>base.length+60&&mesh.some(f=>f.mat===7)&&!models.includes(shape),'Every weapon has its own model');models.push(shape);
 }
 const lane=newCar(1100,30,0,'blue',true);wrapTraffic(lane,[lane]);assert(lane.y===30);
 const vertical=newCar(30,1100,Math.PI/2,'red',true);wrapTraffic(vertical,[vertical]);assert(vertical.x===30);
 console.log('PASS: shoulder aiming, weapon meshes, unarmed pose, traffic lane continuity');
}
`,box);
vm.runInContext(`
{
 started=true;paused=driving=thirdPerson=false;firstPerson=true;
 function sensTrial(percent){
  setSensitivity(percent);player.a=lookPitch=0;stopLooking();
  canvas.listeners.pointerdown({pointerId:41,clientX:140,clientY:120});
  canvas.listeners.pointermove({pointerId:41,clientX:160,clientY:100});
  canvas.listeners.pointerup({pointerId:41});return [player.a,lookPitch];
 }
 const low=sensTrial(50),high=sensTrial(200);
 assert(low[0]>0&&low[1]>0&&high.every((v,i)=>Math.abs(v-low[i]*4)<.00001));
 setSensitivity(999);assert(lookSensitivity===2.5);
 $('sensReset').onclick();assert(lookSensitivity===1);
 console.log('PASS: horizontal and vertical sensitivity, limits and reset');
}
`,box);
vm.runInContext(`
{
 mission=navigation=interior=null;missionRouteKey='';started=true;paused=onlineKnocked=false;health=100;
 car=newCar(1080,1260,0,'blue');player.altitude=0;
 for(const type of ['taxi','clean','shop','fuel','jewels','warehouse','bank']){
  const before=cash;driving=true;chooseJob(type);assert(navigation&&navigation.source==='mission',type+' GPS');
  const a=activities[type];
  for(const stop of a.stars?[mission.route[0]]:mission.route){
   assert(!blocked(stop.x,stop.y,8),'Reachable '+stop.name);
   const p=driving?car:player;p.x=stop.x;p.y=stop.y;
   tickJob(.01,p);
   if(a.stars&&mission&&mission.phase===0){
    assert(!paused);driving=false;player.x=p.x;player.y=p.y;tickJob(.01,player);
    assert(!paused&&!mission.code);useDoor();assert(interior.heist&&mission.stage==='guards');
    const guards=interior.guards;assert(guards.length===(a.guards||1));
    firstPerson=true;weaponIndex=0;lookOffset=lookPitch=0;
    for(const g of guards){player.a=Math.atan2(g.y-player.y,g.x-player.x);for(let n=0;n<3;n++){clock+=1;nextShot=0;fireCannon()}assert(g.down)}
    assert(mission.stage==='locked');player.x=150;player.y=75;heistAction();
    assert(paused&&mission.code&&cash===before);
    for(const i of [...mission.code])pressSymbol(i);
    if(type==='bank'){assert(mission.round===2&&paused);for(const i of [...mission.code])pressSymbol(i);assert(mission.stage==='unlocking');clock+=8.1;tickHeist(.01)}
    assert(mission.stage==='open'&&cash===before);heistAction();assert(mission.stage==='carry'&&cash===before+a.reward);
    player.y=220;heistAction();assert(!interior);
    assert(!paused&&!mission&&heat>=a.stars&&cash===before+a.reward);
   }else if(type==='clean'){assert(mission.hold>0);tickJob(1,p)}
  }
  assert(!mission&&cash===before+a.reward,type+' payout');
 }
 const before=cash;chooseJob('bank');Object.assign(player,{x:mission.target.x,y:mission.target.y});enterHeist();for(const g of interior.guards)hitGuard(g,500);player.y=70;beginPuzzle(mission);
 for(let i=0;i<3;i++)pressSymbol((mission.code[0]+1)%4);
 assert(!mission&&cash===before&&!paused);
 chooseJob('taxi');tickJob(150,player);assert(!mission&&before===cash);
 chooseJob('shop');showJobs();$('jobCancel').onclick();assert(!mission&&!paused&&before===cash);
 console.log('PASS: jobs, accessible destinations, GPS, heist puzzle, pursuit, payouts, failures and cancellation');
}
`,box);
vm.runInContext(`
{
 const wallet=cash;started=true;paused=driving=onlineKnocked=false;health=100;
 chooseJob('shop');Object.assign(player,{x:mission.target.x,y:mission.target.y,altitude:0});useDoor();
 assert(interior.heist&&!roomBlocked(150,215,7));heistHUD();assert(!$('raidAction').hidden);
 tickHeist(.01);assert(interior.guards[0].walking);
 heistAction();assert(!mission&&!interior&&cash===wallet);
 chooseJob('bank');Object.assign(player,{x:mission.target.x,y:mission.target.y});useDoor();
 mission.timer=.001;updateRoom(.01);assert(!mission&&!interior&&cash===wallet);
 console.log('PASS: interior entry, guards, abort, timeout, no premature payout');
}
`,box);
assert(!fs.readFileSync('dist/bundle.js','utf8').includes('pickups.push('));

vm.runInContext(`{
mission=interior=null;driving=paused=onlineKnocked=false;started=true;firstPerson=true;thirdPerson=false;health=100;people.length=cops.length=cars.length=0;player.x=1080;player.y=1260;player.a=-Math.PI/2;lookOffset=lookPitch=0;policeRestUntil=0;const patrol=newCar(1080,1150,0,'#eee');cops.push(patrol);spawnOfficer(patrol);const officer=policeDuel.officer;officer.x=1080;officer.y=1200;weaponIndex=1;updateExperienceHUD();assert(!$('weapon').disabled,'Police fight allows weapon selection');nextShot=0;fireCannon();assert(officer.hp===65,'Selected pistol damages police, not forced melee');const hp=officer.hp;fireCannon();assert(officer.hp===hp,'Police gun cooldown');clock+=1;buildings.push({x:1070,y:1220,w:20,h:10});fireCannon();assert(officer.hp===hp,'Police are shielded by walls');buildings.pop();for(let i=0;i<2;i++){clock+=1;fireCannon()}assert(!policeDuel&&!duelResult&&$('duelBanner').hidden);
mission=interior=null;resetPoliceFight();cops.length=0;chooseJob('bank');Object.assign(player,{x:mission.target.x,y:mission.target.y,altitude:0});enterHeist();const hpBefore=health;tickHeist(2.1);clock+=3;tickHeist(.01);assert(health<hpBefore,'Bank guards attack at range');for(const g of interior.guards)hitGuard(g,500);Object.assign(player,{x:150,y:75});beginPuzzle(mission);pressSymbol(mission.code[0]);assert($('vaultCode').textContent.includes('?'),'Bank sequence hidden once entry starts');const time=mission.timer;pressSymbol((mission.code[mission.entered]+1)%4);assert(mission.timer===time-12,'Mistake has time penalty');$('vaultCancel').onclick();assert(!mission&&!interior&&!paused);console.log('PASS: selected police weapons, cooldown, cover, victory; ranged bank guards, memory and time penalties');
}`,box);

const heldSignatures=[];for(const name of ['Kanone','Pistole','Schnellfeuer','Streublaster','Präzisionsblaster','Fäuste']){const calls=[];const drawCtx=new Proxy({}, {get:(o,k)=>k==='createLinearGradient'?()=>({addColorStop(){}}):(...args)=>{assert(args.filter(v=>typeof v==='number').every(Number.isFinite),'Finite hand/weapon coordinates');calls.push([k,...args])},set:()=>true});graphics.drawHeld(drawCtx,844,390,{weapon:{name},fighting:name==='Fäuste',punching:true,punchProgress:.5,time:1,appearance:{skin:'#d7aa82',shirt:'#7bcdb1'}});heldSignatures.push(JSON.stringify(calls))}assert(new Set(heldSignatures).size===6,'Every held weapon and fists has a distinct silhouette');console.log('PASS: six distinct first-person silhouettes and finite animated hand geometry');

vm.runInContext(`{
mission=interior=null;people.length=cops.length=cars.length=0;resetPoliceFight();policeRestUntil=0;started=true;paused=driving=onlineKnocked=false;player.x=1080;player.y=1260;player.a=.3;lookOffset=.2;lookPitch=.1;const c=newCar(1080,1150,0,'#eee');cops.push(c);const beforeToast=$('toast').textContent;spawnOfficer(c);assert(player.a===.3&&lookOffset===.2&&lookPitch===.1,'Police must not snap camera or aim');assert($('toast').textContent===beforeToast,'No police challenge notification');updatePoliceHUD();assert($('duelBanner').hidden&&!paused,'No duel banner or modal');weaponIndex=1;cycleWeapon();assert(weaponIndex===2,'Weapons remain freely selectable');const cop=policeDuel.officer;cop.x=player.x;cop.y=player.y+28;cop.nextHit=0;const hp=health;clock+=1;updatePolice(.01,player);clock+=.7;updatePolice(.01,player);assert(health<hp,'Officer attacks normally');chooseJob('shop');assert(mission&&paused===false);Object.assign(player,{x:mission.target.x,y:mission.target.y,altitude:0});enterHeist();assert(interior?.heist,'Police does not block other activities');endJob('test');resetPoliceFight();console.log('PASS: ordinary police aggression, no banners/camera takeover, free weapon changes and heist access');
}`,box);

vm.runInContext(`{
mission=interior=null;driving=paused=onlineKnocked=false;started=true;health=100;resetPoliceFight();cops.length=cars.length=0;player.altitude=0;
assert(SIZE===5400&&buildings.some(b=>b.y>3000)&&gardens.length>=12&&gardens.some(g=>g.pool),'Larger city includes gardens and pools');assert(RoadRouter.YS.at(-1)>3500);const south=RoadRouter.route({x:1080,y:1260},{x:1080,y:3240},outsideBlocked);assert(south&&south.points.at(-1).y===3240,'GPS reaches southern district');
Object.assign(player,{...bankSite.entry,a:-Math.PI/2});const before=cash;useDoor();assert(interior?.heist&&mission.type==='bank','Bank can be entered without selecting a job');for(const g of interior.guards)hitGuard(g,999);mission.stage='open';Object.assign(player,counterPos);heistAction();assert(cash===before+activities.bank.reward&&mission.paid,'Cash paid immediately');heistAction();assert(cash===before+activities.bank.reward,'Loot cannot be paid twice');mission.timer=.01;clock+=2;updateRoom(.1);assert(interior&&mission.paid,'Paid loot does not expire');Object.assign(player,exitPos);heistAction();assert(!mission&&!interior&&cash===before+activities.bank.reward,'No escape zone required');
Object.assign(player,{x:1080,y:1260});car=newCar(1080,1260,0,'blue');cars.push(car);driving=true;chooseJob('taxi');assert(car.taxi&&car.color==='#efbb35'&&driving&&mission.type==='taxi','Taxi job supplies a taxi');endJob('test');
cops.length=0;resetPoliceFight();policeRestUntil=0;driving=false;Object.assign(player,{x:1080,y:1260});const patrol=newCar(1080,1160,0,'white');cops.push(patrol);spawnOfficer(patrol);const cop=policeDuel.officer;assert(cop.heldWeapon===weapons[1],'Officer visibly carries pistol');cop.x=1080;cop.y=1160;const hp=health;clock+=2;updatePolice(.01,player);clock+=.7;updatePolice(.01,player);assert(health<hp&&cop.firingUntil>clock,'Police shoots from range');finishPoliceFight('escape');policeRestUntil=0;patrol.officer=null;patrol.x=1080;patrol.y=1160;patrol.a=.7;heat=2;const heading=patrol.a;player.a+=1;updatePolice(.01,player);assert(patrol.a===heading,'Stopped patrol does not rotate to face player');resetPoliceFight();console.log('PASS: expanded GPS, garden district, walk-in bank, instant single loot payment, taxi vehicle, ranged police and stationary heading');
}`,box);

vm.runInContext(`
{
 mission=navigation=interior=null;missionRouteKey='';started=true;paused=onlineKnocked=false;health=100;
 const wallet=cash;raceRecord=0;
 car=newCar(1080,1260,-Math.PI/2,'#18a975');driving=true;cars.length=0;cars.push(car);
 chooseJob('race');assert(mission&&mission.type==='race'&&navigation?.source==='mission');
 const gates=mission.route;
 tickJob(12,car);assert(mission.timer===75,'Approach time is not scored');
 car.vehicleType='helicopter';Object.assign(car,{x:gates[0].x,y:gates[0].y});tickJob(.01,car);assert(mission.phase===0);
 car.vehicleType='motorcycle';tickJob(.01,car);assert(mission.phase===1);
 for(let i=1;i<gates.length;i++){
  const t=gates[i];assert(!outsideBlocked(t.x,t.y,8),'Gate on open road');
  Object.assign(car,{x:t.x,y:t.y});tickJob(4,car);
 }
 assert(mission===null&&cash===wallet+1600&&raceRecord===24,'Complete course once');
 chooseJob('race');for(const t of gates){Object.assign(car,{x:t.x,y:t.y});tickJob(5,car)}
 assert(!mission&&raceRecord===24&&cash===wallet+3200,'A slower run preserves the record');
 chooseJob('race');Object.assign(car,{x:gates[0].x,y:gates[0].y});tickJob(.01,car);tickJob(76,car);
 assert(!mission&&cash===wallet+3200,'No payout after timeout');
 chooseJob('race');tickJob(.01,car);driving=false;tickJob(.01,player);assert(!mission&&cash===wallet+3200);
 console.log('PASS: coast race gates, eligible vehicles, timing, record, payout, timeout and exit');
}
`,box);
{
 const testPaintButtons=[];
 box.document.createElement=()=>({style:{},setAttribute(name,value){this[name]=value}});
 el('paintRow').append=b=>testPaintButtons.push(b);
 el('paintRow').querySelectorAll=()=>testPaintButtons;
 el('vehicleOptions').querySelectorAll=()=>[];
 box.testPaintButtons=testPaintButtons;
 vm.runInContext(fs.readFileSync('dist/coast.js','utf8'),box);
 vm.runInContext(`
 {
  const before=clock;
  $('lightMode').value='sunset';assert(Coast.light().dusk>.99&&$('cityClock').textContent==='18:00');
  $('lightMode').value='night';assert(Coast.light().daylight===0&&$('cityClock').textContent==='22:00');
  $('lightMode').value='day';assert(Coast.light().daylight===1);
  $('lightMode').value='auto';
  for(let i=0;i<24;i++){clock=i*38;const env=Coast.light();assert(env.dusk>=0&&env.dusk<=1&&env.daylight>=0&&env.daylight<=1)}
  clock=before;driving=true;car.vehicleType='car';car.model='sport';car.taxi=car.police=false;
  testPaintButtons[1].onclick();assert(Coast.paint==='#32e1be'&&car.color===Coast.paint);
  testPaintButtons[0].onclick();assert(!Coast.paint&&car.color==='#e5bf32');
  Coast.radar();drawFullMap();
  for(const [w,h] of [[844,390],[390,844],[1280,720]]){
   W=w;H=h;Coast.title(1620);
   City3D.sky(ctx,w,h,h*.4,w*.7,{time:3,yaw:-1.6,daylight:0,dusk:0});
  }
  assert(clock===before,'Title scene must not advance simulation');
  assert(destination(1080,3300).y===3300);
  console.log('PASS: day cycle, clock, garage paint and reset, title and sky in Canvas, radar and southern map');
 }
 `,box);
}

{
 const distance=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i])),root=[0,0,0];
 for(const target of [[4,2,6],[0,0,0],[120,0,0]]){
  const {joint,tip}=graphics.solveLimb(root,target,[1,0,0],5,4);
  assert(Math.abs(distance(root,joint)-5)<1e-6&&Math.abs(distance(joint,tip)-4)<1e-6);
  if(target[0]===4)assert(distance(target,tip)<1e-6);
 }
 const foot=t=>graphics.stepTarget({},1,t,4,false);
 assert(foot(0)[0]===4&&foot(Math.PI)[0]===-4&&foot(Math.PI/2)[2]===2);
 assert(foot(1.5*Math.PI)[2]>2);
 for(const side of [-1,1])assert(graphics.stepTarget({stepSide:1,stepForward:0},side,0,4,false)[1]*side>0);
 console.log('PASS: IK preserves bone lengths even for unreachable targets and feet alternate stance and swing');
}
{
 const a={...rect(0,0,0,105),model:'suv'},b={...rect(40,8),model:'compact'};
 function totals(){
  let px=0,py=0,L=0,E=0;
  for(const c of [a,b]){
   const v=P.velocity(c),m=P.mass(c),w=c.omega||0,I=P.inertia(c);
   px+=m*v.x;py+=m*v.y;L+=m*(c.x*v.y-c.y*v.x)+I*w;E+=(m*(v.x*v.x+v.y*v.y)+I*w*w)/2;
  }
  return {px,py,L,E};
 }
 const before=totals();assert(P.impulse(a,b,P.contact(a,b))>0);const after=totals();
 for(const k of ['px','py','L'])assert(Math.abs(before[k]-after[k])<1e-6,k);
 assert(after.E<before.E&&Math.abs(a.omega)>.01);
 const yaw=a.a;P.rotateAfterImpact(a,.008,()=>true);assert(a.a===yaw&&a.omega===0);
 const c=rect(0,0,0,100),d=rect(42,0);P.impulse(c,d,P.contact(c,d));
 assert(Math.abs(c.omega)+Math.abs(d.omega)<1e-6);
 console.log('PASS: off-centre impact transfers angular momentum, dissipates energy and respects walls');
}
{
 const car={kind:'car',model:'sport',x:82,y:0,a:0,color:'#334456',wheelAngle:.43};
 const {groups}=gpuBox.CityGPU.splitScene({...gpuState,x:0,y:0,yaw:0,sprites:[car,{...car,x:110,y:32,color:'#ddeeff',wheelAngle:1.9},{kind:'lamp',x:140,y:40},{kind:'palm',x:164,y:45}]});
 const g=groups.find(g=>g.kind==='car');
 assert(groups.length===3&&g.rows.length===56&&g.lod==='high');
 assert(g.rows[7]!==g.rows[35]&&g.rows[8]!==g.rows[36]);
 const high=gpuBox.CityGPU.modelData(g),low=gpuBox.CityGPU.modelData({...g,lod:false});
 assert(high.length>low.length*2&&high.every(Number.isFinite)&&low.every(Number.isFinite));
 const materials=new Set();for(let i=6;i<high.length;i+=10)materials.add(high[i]);
 for(const index of [4,5,8,9])assert(materials.has(index));
 console.log('PASS: shared high-detail geometry retains individual wheel angles and paint, glass and metal materials');
}
{
 const v={...rect(390,190,Math.PI/2,52),dir:'v'},h={...rect(190,390,0,52),dir:'h'};
 assert(P.signalSpeed(v,3)===Infinity&&Number.isFinite(P.signalSpeed(h,3)));
 assert(P.signalSpeed(h,13)===Infinity&&Number.isFinite(P.signalSpeed(v,13)));
 assert(P.signalSpeed({...v,y:246},14)===0);
 assert(P.signalSpeed({...v,y:300},14)===Infinity,'Clear intersection once past stop line');
 assert(P.signalSpeed({...v,y:474,a:-Math.PI/2},14)===0);
 assert(P.signalSpeed({...v,x:2190},14)===Infinity,'No light on the promenade');
 for(let i=0;i<380;i++){
  const desired=Math.min(65,P.signalSpeed(v,12+i*.01));
  v.speed+=(desired-v.speed)*(1-Math.exp(-.09));v.y+=v.speed*.01;
 }
 assert(Math.abs(v.y-246)<1&&Math.abs(v.speed)<1);
 assert(P.walkerSpeed(h,[{x:220,y:391}],1)===0);
 assert(P.walkerSpeed(h,[{x:224,y:413},{x:160,y:390}],1)===Infinity);
 console.log('PASS: traffic stops before crossings, respects both axes and yields to walkers in its own lane');
}
{
 const api=gpuBox.CityGPU,tex=api.surfacePixels(),city=api.districtPixels(gpuState.boxes);
 assert(tex.length===256*256*4&&tex[51]===255&&tex[80]!==tex[88]);
 assert(city[(25*512+25)*4+3]===95&&city[3]===0);
 for(const a of [-1.25,0,1.25]){
  const dir=api.solar({sunYaw:a,sunElevation:.27});
  assert(Math.abs(Math.hypot(...dir)-1)<1e-6&&Math.abs(Math.atan2(dir[1],dir[0])-a)<1e-5);
 }
 const mesh=api.staticScene({...gpuState,boxes:[{x:78,y:78,w:96,h:90,height:124,style:'tower'}]});
 assert(mesh.some((v,i)=>i%10===6&&v===10)&&mesh.some((v,i)=>i%10===6&&v===11));
 assert(mesh.every(Number.isFinite));
 console.log('PASS: sunlight tracks azimuth, reflection grid contains actual roofs, shop and signal geometry present');
}
{
 const car=rect(1080,1260,-Math.PI/2,104);
 assert(P.inPath(car,{x:1086,y:1200}));
 assert(!P.inPath(car,{x:1146,y:1200}));
 assert(!P.inPath(car,{x:1086,y:1288}));
 assert(P.inPath({...car,speed:-52},{x:1086,y:1288}));
 console.log('PASS: pedestrian warnings account for travel direction, reversing and pavement clearance');
}

vm.runInContext(`
 {
  started=firstPerson=true;interior=ride=mission=lobby=null;onlineKnocked=driving=paused=false;health=100;
  people.length=cars.length=cops.length=0;heat=0;keysClear();
  let edge=2260;while(Shore.sea(edge,3710)<0)edge++;Object.assign(player,{x:edge-60,y:3710,a:0,altitude:0});jumpVelocity=0;
  keys.w=true;for(let i=0;i<120;i++)update(.016);keys.w=false;
  assert(swimming()&&player.x>edge+30&&player.paddling&&footSpeed(84)<50);
  const x=player.x;update(.016);assert(!player.paddling&&player.x===x&&!jump());
  const shot=nextShot;fireCannon();assert(nextShot===shot);
  assert(personInWater({kind:'person',remote:true,x,y:3710}).swimming);
  assert(!personInWater({kind:'person',remote:true,x,y:3710,altitude:12}).swimming);
  assert(personInWater({kind:'person',x,y:3710,heldWeapon:weapons[0]}).heldWeapon===null);
  keys.s=true;for(let i=0;i<158;i++)update(.016);keys.s=false;
  assert(!swimming()&&player.x<edge&&footSpeed(84)===84&&jump());
  player.altitude=jumpVelocity=0;firstPerson=false;
  Object.assign(player,{x:1966,y:910});touch.y=1;
  for(let i=0;i<46;i++)update(.016);
  assert(swimming());touch.y=-1;for(let i=0;i<50;i++)update(.016);
  touch.y=0;assert(!swimming());
  console.log('PASS: enter and leave water via first-person keys and overhead stick, tread water, restore jumping and recognize peers');
 }
`,box);
{
 const swimmer={kind:'person',depth:1,swimming:true,appearance:{shirt:'#aa6644',skin:'#e6ab8e',hair:'#554433'}};
 for(const moving of [true,false]){
  const mesh=t=>graphics.personMesh({...swimmer,paddling:moving},t,true).flatMap(f=>f.pts);
  const a=mesh(0),b=mesh(.45);
  assert(a.every(p=>p.every(Number.isFinite))&&a.some(p=>p[2]<-2)&&a.some(p=>p[2]>5));
  assert(Math.max(...a.map(p=>p[2]))<9);
  assert(a.some((p,i)=>Math.abs(p[0]-b[i][0])>1));
 }
 console.log('PASS: swimming and treading rigs animate with head above water and legs submerged');
}

// Friends move smoothly although snapshots are late, uneven and only arrive twice a second.
vm.runInContext(`{
 const savedClock=peerNow;let real=0,seed=7;peerNow=()=>real+50;const random=()=>(seed=(seed*16807)%2147483647)/2147483647;
 lobby={room:'MOVE01',token:'t'};remotePlayers=[];resetPeerTracks();
 const path=t=>({x:600+190*t,y:1260,a:0}),events=[];let sent=0;
 for(let t=0;t<14;t+=.5){const age=random()*.5,delay=.03+random()*.12;events.push({at:t+delay,time:t*1000,age:age*1000,p:path(Math.max(0,t-age))})}
 let previous=null,worst=0,lag=0,count=0;
 for(real=0;real<13.4;real+=1/60){
  while(events.length&&events[0].at<=real){const e=events.shift();applyPeers({room:'MOVE01',count:2,time:e.time,peers:[{id:'car1',name:'F',driving:1,vehicleType:'car',model:'sport',altitude:0,health:100,age:e.age,...e.p}]})}
  tickPeers();const p=remotePlayers[0];
  if(real>3&&previous!==null){const step=(p.x-previous)*60;assert(step>=0,'A friend never slides backwards');worst=Math.max(worst,Math.abs(step-190));lag+=path(real).x-p.x;count++}
  previous=p?.x??null;
 }
 assert(worst<60,'Even speed between snapshots, worst deviation '+worst.toFixed(0));
 assert(lag/count<190*.75,'Shown close to the live position, '+(lag/count).toFixed(0));
 assert(remotePlayers[0].speed>100&&remotePlayers[0].wheelAngle!==0,'Wheels of a friend roll');
 // Short way across the angle seam, respawn without sliding, and a calm stop.
 const send=(time,x,y,a,extra={})=>{real=time;applyPeers({room:'MOVE01',count:2,time:time*1000,peers:[{id:'two',name:'G',driving:0,altitude:0,health:100,age:0,x,y,a,...extra}]})};
 send(20,100,100,3.1);send(20.5,100,100,-3.1);real=20.8;tickPeers();assert(Math.abs(Math.cos(remotePlayers[0].a)+1)<.01,'Turns the short way round');
 send(21,2000,1500,0);assert(remotePlayers[0].x===2000&&remotePlayers[0].y===1500,'Respawn jumps directly');
 send(21.5,2045,1500,0);send(22,2045,1500,0);send(22.5,2045,1500,0);real=24;tickPeers();assert(Math.abs(remotePlayers[0].x-2045)<.5&&!remotePlayers[0].walking,'Stops where the friend stands');
 send(24.5,2045,1500,0,{inside:1});assert(remotePlayers.length===0&&peerTracks.size===0);
 peerNow=savedClock;lobby=null;lobbyPeers=[];resetPeerTracks();
 console.log('PASS: smooth friends under jitter, shortest turn, direct respawn, settled stop and rolling wheels');
}`,box);
// Collisions change movement, never the paint.
{
 for(const type of ['car','helicopter','motorcycle']){const p={kind:'car',vehicleType:type,x:0,y:0,color:'#3e77c9'};assert.deepEqual(graphics.transportMesh({...p,hit:true},1,true).map(f=>f.color),graphics.transportMesh(p,1,true).map(f=>f.color),'Crash keeps the paint: '+type)}
 const s={...gpuState,sprites:[{kind:'car',x:1080,y:1210,a:0,color:'#3e77c9',own:true}]},hit={...s,sprites:[{...s.sprites[0],hit:true}]};
 assert.deepEqual(gpuBox.CityGPU.splitScene(hit).groups[0].rows,gpuBox.CityGPU.splitScene(s).groups[0].rows);
 console.log('PASS: crashes keep the original colours on every vehicle');
}
