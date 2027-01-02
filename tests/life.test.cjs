const fs=require('fs'),vm=require('vm'),assert=require('assert'),P=require(process.cwd()+'/dist/physics.js');
const store=new Map();const els={};const paint=new Proxy({createLinearGradient:()=>({addColorStop(){}}),createRadialGradient:()=>({addColorStop(){}})}, {get:(o,k)=>o[k]||(o[k]=()=>{})});function el(id){return els[id]||(els[id]={style:{},classList:{add(){},remove(){},toggle(){}},getContext:()=>paint,querySelector:()=>({style:{}}),showModal(){this.open=true},close(){this.open=false},setPointerCapture(){},listeners:{},addEventListener(n,f){this.listeners[n]=f}})}const events={};const box={document:{body:el('body'),getElementById:el,addEventListener:(n,f)=>events[n]=f},innerWidth:800,innerHeight:400,devicePixelRatio:1,addEventListener:(n,f)=>events[n]=f,requestAnimationFrame:()=>{},localStorage:{getItem:k=>store.has(k)?store.get(k):null,setItem:(k,v)=>store.set(k,String(v))},btoa,atob,escape,unescape,encodeURIComponent,decodeURIComponent,setTimeout,location:{reload(){}},console,assert,Math,Date,window:{},VehiclePhysics:P,Shore:require(process.cwd()+'/dist/shore.js'),Cologne:require(process.cwd()+'/dist/cologne.js'),Lippe:require(process.cwd()+'/dist/lippe.js'),Lippe3D:require(process.cwd()+'/dist/lippe3d.js'),City3D:globalThis.City3D=require(process.cwd()+'/dist/view3d.js'),CityPeople:require(process.cwd()+'/dist/people3d.js'),RoadRouter:require(process.cwd()+'/dist/routing.js')};vm.createContext(box);vm.runInContext(fs.readFileSync('dist/gpu3d.js','utf8'),box);vm.runInContext('globalThis.CityGPU=globalThis.CityGPU||window.CityGPU',box);vm.runInContext(fs.readFileSync('dist/game.js','utf8'),box);vm.runInContext(fs.readFileSync('dist/features.js','utf8'),box);vm.runInContext(fs.readFileSync('dist/police.js','utf8'),box);vm.runInContext(fs.readFileSync('dist/navigation.js','utf8'),box);vm.runInContext(fs.readFileSync('dist/mobility.js','utf8'),box);vm.runInContext(fs.readFileSync('dist/spectator.js','utf8'),box);vm.runInContext(fs.readFileSync('dist/experience.js','utf8'),box);vm.runInContext(fs.readFileSync('dist/town.js','utf8'),box);vm.runInContext(fs.readFileSync('dist/jobs.js','utf8'),box);vm.runInContext(fs.readFileSync('dist/life.js','utf8'),box);vm.runInContext('initProperties()',box);
const run=code=>vm.runInContext('{'+code+'}',box);
run(`started=true;paused=false;health=100`);
// Parked cars start off the lanes. Checked before traffic gets a chance to nudge them.
run(`
 const parked=cars.filter(c=>c.parked);assert(parked.length>15);
 for(const c of parked){const lane=c.dir==='h'||Math.abs(Math.sin(c.a))<.5?c.y:c.x,off=Math.abs(lane-Math.round(lane/360)*360);assert(off>50&&off<60,'Parked beside the lane')}
 const benches=streetBenches(),resting=people.filter(p=>p.sitting);
 assert(resting.length>12&&resting.every(p=>benches.some(b=>Math.abs(Math.hypot(b.x-p.x,b.y-p.y)-4)<.01)),'Resting people sit on a real bench');
 const p=resting[0],x=p.x;streetLife(p,.1,{x:0,y:0});assert(p.sitting&&!p.walking&&p.x===x,'Stays seated');
 p.fleeUntil=clock+1;streetLife(p,.1,{x:0,y:0});assert(!p.sitting,'Gets up when frightened');
`);
console.log('PASS parked cars and people on benches');

// Helicopter landing, leaving, walking, jumping, returning and taking the stairs.
run(`
 const pads=buildings.map(padOf).filter(Boolean);assert(pads.length>10,'Enough landing pads');
 const p=pads.find(p=>p.w>52&&p.h>52),heli=newCar(p.x+p.w/2,p.y+p.h/2,0,'red');
 heli.vehicleType='helicopter';heli.altitude=p.z+20;cars.push(heli);car=heli;driving=true;
 assert(!vehicleBlocked({...heli,altitude:p.z},heli.x,heli.y),'Standing on the pad is allowed');
 assert(vehicleBlocked({...heli,altitude:p.z-6},heli.x,heli.y),'Inside the roof is not allowed');
 keys.g=true;for(let i=0;i<400;i++)updateAltitude(heli,.01);keys.g=false;
 assert.equal(heli.altitude,p.z,'Descending ends exactly on the pad');
 toggleCar();assert(!driving);assert.equal(player.altitude,p.z);assert(player.roof);
 for(let i=0;i<400;i++){player.x+=footBarrier(player.x+1,player.y)?0:1}
 assert(player.x<=p.x+p.w,'The edge stops walkers');
 const z=player.altitude;assert(jump());let high=z;for(let i=0;i<300;i++){tickJump(.008);high=Math.max(high,player.altitude)}
 assert(high>z+5);assert.equal(player.altitude,z,'A jump lands on the roof again');
 player.x=heli.x;player.y=heli.y+20;toggleCar();assert(driving&&car===heli&&!player.roof,'The helicopter can be entered again');
 toggleCar();assert(player.roof);Life.stairs();assert.equal(player.altitude,0);assert(!player.roof&&!blocked(player.x,player.y,7));
 cars.splice(cars.indexOf(heli),1);
`);
console.log('PASS landing on roofs, walking there and the way back down');

// A killed pedestrian is treated by an ambulance, and nobody is left over.
run(`
 driving=false;interior=null;mission=null;heat=0;player.x=1080;player.y=1290;player.altitude=0;
 const victim=people.find(p=>p.diedAt===undefined&&!p.officer);Object.assign(victim,{x:1146,y:1240,hp:0,downUntil:Infinity,diedAt:clock});
 for(const p of people)if(p!==victim&&p.diedAt!==undefined)p.noHelp=true;
 const count=people.length,before=cars.length;let came=false,helped=false,treated=false;
 for(let i=0;i<20000&&!treated;i++){updateStep(.008);Life.tick(.008);if(helped&&victim.diedAt===undefined)treated=true;health=100;heat=0;if(Life.call)came=true;if(Life.call?.medic)helped=true}
 assert(came,'An ambulance is called');assert(helped,'A medic gets out');assert(treated,'The victim is treated');
 for(let i=0;i<12000&&Life.call;i++){updateStep(.008);Life.tick(.008);health=100;heat=0;for(const p of people)if(p!==victim&&p.diedAt!==undefined)p.noHelp=true}
 assert(!Life.call,'The ambulance leaves');assert(!people.some(p=>p.medic));assert.equal(people.length,count);assert(!cars.some(c=>c.medic));
`);
console.log('PASS ambulance drives to a victim, helps and leaves');

// Nobody is shown at the wheel after getting out.
run(`
 const seat=c=>CityGPU.splitScene({sprites:[{...c,kind:'car'}],x:c.x,y:c.y,yaw:0,detail:1,daylight:1},1).groups[0].rows[4];
 driving=false;interior=null;mission=null;resetPoliceFight();policeRestUntil=0;cops.length=0;heat=2;health=100;Object.assign(player,{x:1080,y:1260,altitude:0});
 for(const q of cars)if(Math.hypot(q.x-1080,q.y-1200)<200)q.x+=420;
 const c=newCar(1080,1150,0,'#eee');cops.push(c);assert(seat({...c,police:true})>=4,'An officer drives the patrol car');
 assert(spawnOfficer(c));const p=c.officer,n=people.length;assert(c.empty&&seat({...c,police:true})<3.5,'Empty once the officer is outside');
 p.y+=60;const own=newCar(1080,1500,0,'red');car=own;driving=true;let steps=0;
 for(let i=0;i<1500&&c.officer;i++){const x=p.x,y=p.y;clock+=.01;updatePolice(.01,own);if(p.x!==x||p.y!==y)steps++}
 assert(steps>20&&!c.officer&&!c.empty&&people.length===n-1,'The officer walks back and gets in');
 policeRestUntil=0;driving=false;assert(spawnOfficer(c));finishPoliceFight('win');clock+=40;updatePolice(.01,player);
 assert(c.empty&&cops.includes(c),'The car of a fallen officer stays empty');updatePolice(.01,{x:3000,y:3000});assert(!cops.includes(c));
 resetPoliceFight();cops.length=0;heat=0;
 const taken=cars.find(c=>c.ai&&!c.medic);Object.assign(player,{x:taken.x,y:taken.y+20,altitude:0});const all=people.length;
 for(const q of cars)if(q!==taken&&distance(q,player)<75)q.x+=300;
 assert(seat(taken)===4);toggleCar();assert(driving&&car===taken&&!taken.ai&&people.length===all);
 assert(people.some(p=>distance(p,taken)<30&&p.fleeUntil>clock),'The former driver stands next to the car');
 car.speed=0;toggleCar();assert(!driving&&seat(taken)===3,'Empty after the player got out');
`);
console.log('PASS cars are empty after people got out, officers walk back to their car');

// Walking: curves instead of corners, soft starts and personal steps.
run(`
 const far={x:-5000,y:-5000},group=people.filter(p=>!p.sitting&&!p.officer&&p.diedAt===undefined&&!(p.downUntil>clock)).slice(0,60),from=group.map(p=>({x:p.x,y:p.y,way:0}));
 endMeeting();nextMeeting=Infinity;
 for(const p of group){p.angryUntil=p.fleeUntil=0;p.hp=100}
 for(let i=0;i<3000;i++){clock+=.01;for(const [k,p] of group.entries()){const a=p.a,x=p.x,y=p.y,v=p.v||0;streetLife(p,.01,far);stepPose(p,x,y,false);
  assert(Math.abs(angle(p.a-a))<=.0661,'Turns in a curve');assert(Math.abs((p.v||0)-v)<2,'No sudden start or stop');assert([p.x,p.y,p.a,p.stepPhase||0].every(Number.isFinite));from[k].way+=Math.hypot(p.x-x,p.y-y)}}
 assert(from.filter(f=>f.way>120).length>group.length*.8,'People still get around: '+from.filter(f=>f.way>120).length);
 const pace=new Set(group.map(p=>City3D.gait({look:p.look},false).pace.toFixed(2)));assert(pace.size>20,'Everybody has an own step');
`);
console.log('PASS people walk in curves with their own steps');

// Rain builds up and dries again.
run(`
 document.getElementById('weatherMode').value='rain';document.getElementById('weatherMode').onchange();
 for(let i=0;i<4000;i++)Life.tick(.01);assert(Life.rain>.99&&Life.wet>.9);
 document.getElementById('weatherMode').value='dry';document.getElementById('weatherMode').onchange();
 for(let i=0;i<1200;i++)Life.tick(.01);assert.equal(Life.rain,0);assert(Life.wet>.5,'Streets stay wet for a while');
 for(let i=0;i<12000;i++)Life.tick(.01);assert.equal(Life.wet,0);
`);
console.log('PASS rain starts, stops and the road dries');

// Save code: complete round trip, damaged codes change nothing, private codes stay out.
store.set('neon-coast-properties','["villa"]');store.set('neon-coast-spectator','geheim');
run(`cash=4321;globalThis.saveCode=Life.exportSave()`);
const code=vm.runInContext('saveCode',box),plain=Buffer.from(code.split('.')[2],'base64').toString();
assert(!plain.includes('geheim')&&!/spectator/.test(plain),'Spectator code is never exported');
const saved=store.get('neon-coast-v1');store.set('neon-coast-v1','{"cash":1}');
assert.throws(()=>run(`Life.importSave(saveCode.slice(0,-4))`));assert.throws(()=>run(`Life.importSave('hallo')`));
assert.equal(store.get('neon-coast-v1'),'{"cash":1}','A damaged code changes nothing');
run(`Life.importSave(' '+saveCode.slice(0,20)+String.fromCharCode(10)+saveCode.slice(20))`);
assert.equal(store.get('neon-coast-v1'),saved);assert.equal(JSON.parse(saved).cash,4321);
assert.equal(store.get('neon-coast-spectator'),'geheim');
console.log('PASS save game can be moved to another browser');

// Every new job can be started and finished.
run(`
 for(const type of ['harbor','island','medic','roof']){
  interior=null;mission=null;driving=false;player.roof=null;Object.assign(player,{x:1080,y:1290,altitude:0});health=100;heat=0;
  const before=cash;chooseJob(type);assert(mission,type+' starts');
  const places=[];
  for(let i=0;i<9000&&mission;i++){
   const t=mission.target;if(type==='roof')assert(Number.isFinite(t.z));
   if(!places.includes(t))places.push(t);
   if(driving)Object.assign(car,{x:t.x,y:t.y,altitude:t.z||0,speed:0});else Object.assign(player,{x:t.x,y:t.y});
   clock+=.02;tickJob(.02,driving?car:player);
  }
  assert(!mission,type+' can be finished');assert(cash>before,type+' pays');assert(places.length>1);
 }
 for(const type of ['harbor','island','medic'])for(const p of activities[type].places)assert(!outsideBlocked(p.x,p.y,10),type+' target is reachable: '+p.name);
`);
console.log('PASS harbour, island, ambulance and roof jobs');

// Fourteen different kinds of rooms, each with a free way in, .
run(`
 const shapes=new Set();for(let i=0;i<14;i++){assert.equal(furnishRoom(i,false),i);shapes.add(JSON.stringify(roomFurniture));interior={index:i,type:i};assert(!blocked(150,215,7),'Entry is free in room '+i);assert(roomBox.height>=38&&roomBox.height<=54&&roomBox.w<=220,'Rooms have real proportions');const guests=seatGuests();assert(guests.length&&guests.every(g=>g.x>roomBox.x&&g.x<roomBox.x+roomBox.w&&g.y>roomBox.y&&g.y<roomBox.y+roomBox.h),'Guests are inside');assert(roomFurniture.every(b=>b.height<=roomBox.height&&b.x>=roomBox.x-1&&b.x+b.w<=roomBox.x+roomBox.w+1&&b.y>=roomBox.y-1&&b.y+b.h<=roomBox.y+roomBox.h+1),'Furniture fits into room '+i);
  // Walk through the whole room: most of it, and the space in front of the counter, can be reached.
  const free=new Set(),todo=[[150,215]];let open=0;while(todo.length){const [x,y]=todo.pop(),k=x+','+y;if(free.has(k)||roomBlocked(x,y,7))continue;free.add(k);for(const [a,b] of [[5,0],[-5,0],[0,5],[0,-5]])todo.push([x+a,y+b])}
  for(let x=0;x<300;x+=5)for(let y=0;y<260;y+=5)if(!roomBlocked(x,y,7))open++;assert(free.size>=open*.7,'Room '+i+' is walkable');interior=null}
 assert.equal(shapes.size,14);
`);
console.log('PASS fourteen rooms');

// Guests can be hit: the others run without leaving the room, and the fallen stay down.
run(`
 paused=false;driving=false;mission=null;ride=null;weaponIndex=0;firstPerson=true;thirdPerson=false;let stuck=0,all=0;
 for(let i=0;i<14;i++){
  furnishRoom(i,false);interior={name:'Test',index:i,type:i,returnX:900,returnY:900,returnAngle:0};interior.guests=seatGuests(i*977);let guests=interior.guests;
  const kinds=guests.filter(g=>g.color!=='#f2f6f5').map(CityPeople.kindOf);assert.equal(new Set(kinds).size,kinds.length,'No twins in room '+i);
  Object.assign(player,{x:150,y:215,altitude:0});heat=0;lookOffset=lookPitch=0;
  // Every guest can be hit from some free spot of the room.
  const spots=[];for(let x=45;x<260;x+=9)for(let y=20;y<250;y+=9)if(!roomBlocked(x,y,7))spots.push({x,y});
  for(let n=0;n<guests.length;n++){let hit=false;for(const s of spots.filter(s=>distance(s,guests[n])<120)){interior.guests=seatGuests(i*977);const t=interior.guests[n];player.x=s.x;player.y=s.y;player.a=Math.atan2(t.y-s.y,t.x-s.x);nextShot=0;heat=0;fireCannon();if(t.hp<100){hit=heat>.5;break}}assert(hit,'Guest '+n+' can be hit in room '+i)}
  interior.guests=guests=seatGuests(i*977);const g=guests[0];player.x=150;player.y=215;scareGuests();
  hitGuest(g,200);assert(g.down&&g.downUntil===Infinity&&!g.sitting&&!roomBlocked(g.x,g.y,3),'Falls onto free floor in room '+i);
  player.x=150;player.y=215;const at=[g.x,g.y];
  for(let k=0;k<60*6;k++){clock+=1/60;tickGuests(1/60);for(const q of guests)assert(!roomBlocked(q.x,q.y,3),'Nobody runs into the furniture of room '+i)}
  assert.deepEqual([g.x,g.y],at);for(const q of guests)if(!q.down){all++;if(distance(q,player)<25)stuck++}
  for(let k=0;k<60*4;k++){clock+=1/60;tickGuests(1/60)}assert(guests.every(q=>q.down||!q.walking),'Calm again');
  leaveRoom();assert.equal(visited.get(roomKey({x:900,y:900})).guests,guests,'The room is remembered');
 }
 assert(stuck<=all*.1,'People get away: '+stuck+'/'+all);heat=0;
`);
console.log('PASS guests can be hit indoors');

// One shop per building: the same sign on every side, and a room that belongs to it.
run(`
 const wanted={MARINA:8,LIDO:9,'OCEAN  CLUB':10,PALMA:1,RIVIERA:11,VISTA:12,'24 / 7':3,CIELO:13,FORMA:5,SALUS:6,TORQUE:7,ATLAS:4},seen=new Set();
 for(const b of buildings){
  const k=City3D.shopOf(b),room=City3D.insideOf(b);
  if(b.bank){assert.equal(k,8);continue}
  if(b.plain||b.villa||b.property){assert.equal(k,-1);continue}
  if(k<0){assert([0,2,4].includes(room.room),'A house without a shop holds a flat or an office');continue}
  seen.add(k);assert.equal(room.room,wanted[City3D.shops[k].sign[0]]);assert.equal(room.name,City3D.shops[k].name);
  assert.equal(City3D.shopOf({...b,height:b.height||95}),k,'Renderer and game agree');
  if(b.sign==='HOTEL'||b.sign==='MOTEL')assert.equal(k,1);if(b.sign==='CAFE')assert.equal(k,3);if(b.sign==='24/7')assert.equal(k,6);
 }
 assert.equal(seen.size,12,'Every shop exists in the city');
 const b=buildings.find(b=>City3D.shopOf(b)===7&&b.x%360===78),was=[started,driving];started=true;driving=false;interior=null;Object.assign(player,{x:b.x-12,y:b.y+b.h/2,a:0,altitude:0});
 assert.equal(nearestDoor().name,'Eisdiele Cielo');useDoor();assert.equal(interior.type,13);assert.equal(interior.shop,7);leaveRoom();[started,driving]=was;
`);
{
 // The drawn signs: collect the picture numbers on all four walls of each building.
 const source=fs.readFileSync('dist/gpu3d.js','utf8');assert(source.includes('const id=trade;')&&!/id=[^;]*side\)/.test(source),'The sign does not depend on the side');
}
console.log('PASS one shop per building');

// Street furniture: never inside a house, never in front of a door, free of posts.
run(`
 const plan=City3D.streetPlan(buildings);assert(plan.filter(s=>s.bench).length>120&&plan.filter(s=>s.bin).length>120,'Benches and bins everywhere');
 for(const s of plan)for(const [name,deep] of [['bench',5.5],['bin',4.5],['box',4],['sign',2]]){
  const t=s[name];if(!t)continue;
  const v=t.side>0?[67.5,67.5+deep]:[-67.5-deep,-67.5],x=s.vertical?[s.x+v[0],s.x+v[1]]:[s.x+t.u,s.x+t.u+t.wide],y=s.vertical?[s.y+t.u,s.y+t.u+t.wide]:[s.y+v[0],s.y+v[1]];
  for(const b of buildings){
   assert(x[1]<=b.x||x[0]>=b.x+b.w||y[1]<=b.y||y[0]>=b.y+b.h,name+' stands inside a building');
   if(b.plain)continue;
   for(const d of [{x:b.x+b.w/2,y:b.y-9},{x:b.x+b.w/2,y:b.y+b.h+9},{x:b.x-9,y:b.y+b.h/2},{x:b.x+b.w+9,y:b.y+b.h/2}])assert(!(d.x>x[0]-9&&d.x<x[1]+9&&d.y>y[0]-9&&d.y<y[1]+9),name+' blocks a door');
  }
  for(const l of lamps)assert(l.x<x[0]-.8||l.x>x[1]+.8||l.y<y[0]-.8||l.y>y[1]+.8,name+' touches a lamp');
 }
 assert(people.filter(p=>p.sitting).every(p=>streetBenches().some(b=>Math.abs(Math.hypot(b.x-p.x,b.y-p.y)-4)<.01)),'Everybody sits on a real bench');
 assert.equal(City3D.kerbHeight(1080,1260),0);assert.equal(City3D.kerbHeight(1151,1260),1);assert(City3D.kerbHeight(1151,1161)<.4,'Lowered kerb at the crossing');
`);
console.log('PASS benches, bins, letter boxes and signs keep houses and doors free');

// The time lock opens by itself, even from the entrance, and never traps anybody.
run(`
 for(const [px,py] of [[150,215],[122,60],[150,66]]){
  mission=interior=null;driving=false;heat=0;cops.length=0;health=100;chooseJob('bank');Object.assign(player,{x:mission.target.x,y:mission.target.y,altitude:0});enterHeist();
  for(const g of interior.guards){g.hp=0;hitGuard(g,1)}
  Object.assign(player,{x:150,y:66});heistAction();for(let r=0;r<2;r++)for(const i of [...mission.code])pressSymbol(i);
  assert.equal(mission.stage,'unlocking');Object.assign(player,{x:px,y:py});
  for(let i=0;i<75;i++){clock+=.1;tickHeist(.1)}assert.equal(mission.stage,'unlocking','Not too early');
  for(let i=0;i<8;i++){clock+=.1;tickHeist(.1)}assert.equal(mission.stage,'open','Opens wherever the player waits');
  assert(!roomBlocked(player.x,player.y,7),'The swinging door traps nobody');
  Object.assign(player,{x:150,y:66});const before=cash;heistAction();assert(mission.stage==='carry'&&cash>before);leaveRoom();endJob('');
 }
`);
console.log('PASS the time lock of the bank always opens');

// The camera sits straight behind the car and returns there after a look around.
run(`
 firstPerson=true;driving=true;interior=null;chaseYaw=null;Object.assign(car,{x:1110,y:1500,a:1.2,speed:80,altitude:0});lookOffset=0;
 chaseCamera(car,960,600);for(let i=0;i<60;i++){car.a+=.03;clock+=1/60;const v=chaseCamera(car,960,600);assert(Math.abs(angle(v.yaw-car.a))<=.0501,'Camera leaves the axis of the car')}
 for(let i=0;i<12;i++){clock+=1/60;chaseCamera(car,960,600)}assert(Math.abs(angle(chaseCamera(car,960,600).yaw-car.a))<.01);
 lookOffset=1;for(let i=0;i<30;i++){clock+=1/60;settleLook(1/60)}assert(lookOffset===1,'A short look to the side stays');
 for(let i=0;i<120;i++){clock+=1/60;settleLook(1/60)}assert(lookOffset===0,'Then the view swings back');driving=false;car.speed=0;
`);
console.log('PASS camera straight behind the car');
