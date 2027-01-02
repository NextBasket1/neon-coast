'use strict';
let firstPerson=true,interior=null,lookOffset=0,lookPitch=0,shotUntil=0,nextShot=0;
const defaultSkin={shirt:'#7bcdb1',skin:'#d7aa82',hair:'#45372e',pants:'#283e55',shoes:'#172a36'};
function validSkin(value){return Object.fromEntries(Object.entries(defaultSkin).map(([k,v])=>[k,typeof value?.[k]==='string'&&/^#[0-9a-f]{6}$/i.test(value[k])?value[k]:v]))}
let playerShoe='sneaker';try{const s=localStorage.getItem('neon-coast-shoe');if(s&&Object.hasOwn(Steps.shoes,s))playerShoe=s}catch{}
let playerSkin={...defaultSkin},cameraFov=74,lookSensitivity=1;
try{playerSkin=validSkin(JSON.parse(localStorage.getItem('neon-coast-skin')));const saved=localStorage.getItem('neon-coast-fov');if(saved!==null&&Number.isFinite(+saved))cameraFov=Math.max(55,Math.min(115,+saved))}catch{}
function cameraProjection(width){return width/(2*Math.tan(cameraFov*Math.PI/360))}

const canvas=document.getElementById('game'),ctx=canvas.getContext('2d',{alpha:false}),map=document.getElementById('map'),mc=map.getContext('2d'),$=id=>document.getElementById(id);
const SIZE=5400,BLOCK=360,ROAD=132,keys={},touch={x:0,y:0,gas:false,brake:false,boost:false,fire:false};let W=innerWidth,H=innerHeight,DPR=1,scale=1,started=false,paused=false,last=0,clock=0,toastUntil=0,heat=0,cash=0,health=100,cam={x:1260,y:1260},driving=true,car,mission=null,missionCount=0,spawnTimer=0,soundOn=false,ac=null,engine=null,gain=null;
const cars=[],buildings=[],trees=[],people=[],cops=[],particles=[],lamps=[],gardens=[];const player={x:1260,y:1260,a:0,altitude:0};
let vehicleId=0,punchUntil=0,nextPunch=0,punchSide=1;
let seed=8129;function rand(){seed=(seed*1664525+1013904223)>>>0;return seed/4294967296}function distance(a,b){return Math.hypot(a.x-b.x,a.y-b.y)}function clamp(v,a,b){return Math.max(a,Math.min(b,v))}function angle(a){return Math.atan2(Math.sin(a),Math.cos(a))}
// Between the curb (66) and the shop awnings (from 70).
const LAMP_X=68;
const colors=['#d8a777','#a4b8c0','#a4bfa9','#d6c3a6','#a8a4c5','#d7aea1'];
for(let row=0;row<10;row++)for(let col=0;col<6;col++){const x=col*BLOCK+ROAD/2,y=row*BLOCK+ROAD/2;
 if(row>=7){const kind=(row+col)%3,house={x:x+23,y:y+23,w:kind===0?105:145,h:kind===2?96:77,z:4,color:['#e4d7bf','#bbcecb','#d2bca8'][kind],style:kind===0?'cottage':kind===1?'modern':'terrace',height:kind===1?52:40,sign:''};buildings.push(house);gardens.push({x:x+8,y:y+8,w:212,h:212,pool:kind!==0?{x:x+42,y:y+138,w:105,h:48}:null});for(const [dx,dy]of [[15,190],[197,35],[193,188]])trees.push({x:x+dx,y:y+dy,r:10});lamps.push({x:col*360+LAMP_X,y:row*360+168,a:Math.PI});continue}
 if(col===4&&row===3){for(let k=0;k<16;k++)trees.push({x:x+15+rand()*190,y:y+15+rand()*190,r:14+rand()*11});continue}
 for(let k=0;k<4;k++){const bx=x+12+(k%2)*114,by=y+12+Math.floor(k/2)*114;buildings.push({x:bx,y:by,w:87+rand()*12,h:85+rand()*14,style:(col>=4&&row>=4?['terrace','brick','office','terrace']:['tower','brick','office','terrace'])[(row+col+k)%4],z:12+rand()*26,color:colors[Math.floor(rand()*colors.length)],sign:rand()>.80?['HOTEL','CAFE','NEON','MOTEL','24/7'][Math.floor(rand()*5)]:''})}
 for(let k=0;k<4;k++){trees.push({x:x+12+k*61,y:y+216,r:10+rand()*7});if(k%2===0)lamps.push({x:col*360+LAMP_X,y:y+50+k*64,a:Math.PI})}
}
// Bay City, the harbour and Neon Island. A separate random sequence keeps every
// block of the original city exactly where it was.
const BRIDGE={y:2160,from:2200,to:3560,half:62},ISLAND={x:3450,y:1650,w:1020,h:1020};
let citySeed=4711;function cityRand(){citySeed=(citySeed*1664525+1013904223)>>>0;return citySeed/4294967296}
const freight=['#b8503c','#2f6f8f','#c99a3b','#4d7f5b','#7a4f6d'];
for(let row=10;row<15;row++)for(let col=0;col<6;col++){
 const x=col*BLOCK+ROAD/2,y=row*BLOCK+ROAD/2;
 lamps.push({x:col*BLOCK+LAMP_X,y:row*BLOCK+168,a:Math.PI});
 if(row===12&&(col===2||col===3)){
  // Bay Park: lawns, a lake and a ring of palms in the middle of the towers.
  gardens.push({x:x+8,y:y+8,w:212,h:212,pool:{x:x+40,y:y+138,w:148,h:60}});
  for(const [dx,dy] of [[16,18],[62,20],[166,20],[212,18],[18,110],[210,110],[70,92],[158,92],[18,212],[212,212]])trees.push({x:x+dx,y:y+dy,r:14});
  continue;
 }
 if(row>=13){
  if(col>=4){
   // Container yard beside the promenade.
   for(let k=0;k<12;k++){
    const high=cityRand()>.45;
    buildings.push({x:x+14+(k%3)*70,y:y+16+Math.floor(k/3)*52,w:60,h:22,z:4,height:high?46:23,color:freight[k*3%5],sign:'',plain:'container'});
   }
   continue;
  }
  for(let k=0;k<2;k++)buildings.push({x:x+12,y:y+12+k*114,w:204,h:86,z:8,style:'brick',height:66,color:['#a9604a','#8d8a7c','#9a6a52'][(row+col+k)%3],sign:k?'':'NEON'});
  trees.push({x:x+20,y:y+216,r:12});
  continue;
 }
 if(row===11&&col===3){
  buildings.push({x:x+24,y:y+24,w:180,h:180,z:36,style:'tower',height:292,color:'#cfd9dc',sign:'NEON'});
  for(const [dx,dy] of [[14,216],[214,216]])trees.push({x:x+dx,y:y+dy,r:12});
  continue;
 }
 for(let k=0;k<4;k++){
  const style=['tower','office','tower','terrace'][(row*2+col+k)%4],n=Math.floor(cityRand()*4);
  buildings.push({x:x+12+(k%2)*114,y:y+12+Math.floor(k/2)*114,w:88+cityRand()*11,h:86+cityRand()*13,style,z:14+cityRand()*24,
   height:style==='tower'?39+(6+n)*23:style==='office'?39+(4+n)*27:107,color:['#c9d4d8','#d8cdbd','#a8bcc6','#e0d6c8','#b9c4b4'][Math.floor(cityRand()*5)],sign:cityRand()>.7?['HOTEL','NEON','24/7'][k%3]:''});
 }
 for(let k=0;k<3;k++)trees.push({x:x+20+k*84,y:y+216,r:12});
}
for(let row=0;row<2;row++)for(let col=0;col<2;col++){
 const x=3600+col*BLOCK+ROAD/2,y=1800+row*BLOCK+ROAD/2;
 const plot=row*2+col; // villa, hotel, cottages, villa
 if(plot===2)for(let k=0;k<4;k++)buildings.push({x:x+12+(k%2)*114,y:y+12+Math.floor(k/2)*114,w:92,h:88,z:8,style:k%2?'cottage':'terrace',height:k%2?40:93,color:['#f0d9b8','#bfe0da','#f3c9b5','#dfe6c8'][k],sign:''});
 else{
  buildings.push(plot===1?{x:x+34,y:y+22,w:160,h:100,z:34,style:'tower',height:223,color:'#e7dccb',sign:'NEON'}:{x:x+24,y:y+22,w:180,h:92,z:12,height:plot?96:68,color:plot?'#dfe6e8':'#f1e4ce',sign:'',villa:true});
  gardens.push({x:x+8,y:y+8,w:212,h:212,pool:{x:x+38,y:y+144,w:152,h:58}});
 }
 for(const [dx,dy] of [[14,132],[214,132],[16,216],[212,216]])trees.push({x:x+dx,y:y+dy,r:13});
}
for(const x of [3600,3960,4320])for(const y of [1800,2160])lamps.push({x:x+LAMP_X,y:y+168,a:Math.PI});
buildings.push({x:4412,y:1690,w:30,h:30,z:10,height:128,color:'#f4efe6',sign:'',plain:'lighthouse'});
// The cathedral quarter beside the river, laid out in shore.js.
buildings.push(...Shore.buildings.map(b=>({...b})));
lamps.push(...Shore.lights.map(l=>({...l})));
// Different floor counts break up the street wall. Keep the ground footprint
// for door locations, street routing, and the multiplayer line-of-sight test.
for(const b of buildings){
 if(b.height)continue;
 const band=Math.floor(b.x/360),row=Math.floor(b.y/360);
 const n=(Math.floor(b.z*19)+band+row*2)%3;
 const floors=({tower:3+n,office:3+n,brick:1+n,terrace:1+n})[b.style]||2;
 b.height=b.style==='tower'?39+floors*23:39+floors*27+(b.style==='terrace'?14:0);
}
function onRoad(x,y){return x%BLOCK<ROAD/2||x%BLOCK>BLOCK-ROAD/2||y%BLOCK<ROAD/2||y%BLOCK>BLOCK-ROAD/2||x>2170}
// Ground for wheels and feet: both islands up to their shore and the bridge deck.
const EDGE=92;
function offLand(x,y,r=0){
 if(x>BRIDGE.from&&x<BRIDGE.to&&Math.abs(y-BRIDGE.y)<=BRIDGE.half-r)return false;
 if(x>=-EDGE&&x<=2237&&y>=-EDGE&&y<=SIZE+EDGE)return false;
 return Shore.sea(x,y)>-7-r;
}
// Collision checks only look at the houses of the same 180 unit cell.
const CELL=180,REACH=40,noBuildings=[];let cityVersion=0,buildingCells=new Map(),cellCount=-1,cellFirst=null,cellLast=null;
function buildingsKey(){nearBuildings(0,0);return cityVersion}
function nearBuildings(x,y){
 if(cellCount!==buildings.length||cellFirst!==buildings[0]||cellLast!==buildings[buildings.length-1]){
  buildingCells=new Map();cityVersion++;cellCount=buildings.length;cellFirst=buildings[0];cellLast=buildings[buildings.length-1];
  for(const b of buildings)for(let u=Math.floor((b.x-REACH)/CELL);u<=Math.floor((b.x+b.w+REACH)/CELL);u++)for(let v=Math.floor((b.y-REACH)/CELL);v<=Math.floor((b.y+b.h+REACH)/CELL);v++){
   const key=u*1000+v;if(!buildingCells.has(key))buildingCells.set(key,[]);buildingCells.get(key).push(b);
  }
 }
 return buildingCells.get(Math.floor(x/CELL)*1000+Math.floor(y/CELL))||noBuildings;
}
function insideBuilding(x,y,r){for(const b of r>REACH?buildings:nearBuildings(x,y))if(x>b.x-r&&x<b.x+b.w+r&&y>b.y-r&&y<b.y+b.h+r)return true;return false}
function blocked(x,y,r=8){if(interior)return roomBlocked(x,y,r);return offLand(x,y)||insideBuilding(x,y,r)}
function newCar(x,y,a,color,ai=false){return{x,y,a,id:vehicleId++,speed:0,vehicleType:"car",model:"sedan",altitude:0,cruise:65,slideX:0,slideY:0,omega:0,laneAngle:a,hitUntil:0,color,ai,dir:Math.abs(Math.cos(a))>.5?'h':'v',hp:100,turn:0}}
car=newCar(1080,1260,-Math.PI/2,'#a6f5c5');cars.push(car);player.x=car.x;player.y=car.y;
for(let i=0;i<58;i++){let horizontal=rand()>.5,line=Math.floor(rand()*(horizontal?15:7))*BLOCK,positive=rand()>.5;let c=horizontal?newCar(rand()*2150,line+(positive?30:-30),positive?0:Math.PI,['#e7be68','#c1ccdf','#d67d72','#b9d1c5','#e7e1d6','#7672b0'][i%6],true):newCar(line+(positive?-30:30),rand()*SIZE,positive?Math.PI/2:-Math.PI/2,['#7b9ba9','#e7e1d6','#d67d72','#c4bb9b'][i%4],true);if(c.x>30&&c.x<2130&&c.y>30&&c.y<SIZE-30){c.model=["sedan","sport","compact","suv","compact","sport","sedan","suv"][i%8];c.color=c.model==="sport"?["#e5bf32","#ed7336","#84bd3e","#a183cc"][Math.floor(i/4)%4]:c.model==="suv"?["#52656b","#b0a493","#d7d4ca"][i%3]:c.color;c.cruise=c.speed=42+rand()*42;if(!blocked(c.x,c.y,Math.ceil(VehiclePhysics.spec(c).halfWidth))&&!cars.some(b=>VehiclePhysics.contact(c,b)))cars.push(c)}}
for(let i=0;i<110;i++){let p={shy:i%3===0,pace:11+i%10,x:rand()*2100,y:rand()*SIZE,a:rand()*Math.PI*2,color:['#e6b46f','#d4e4dc','#9f9fcd','#e5a89d','#5f9ea8','#f2efe6','#c8595a','#47566b'][i%8],t:rand()*5,hp:100,downUntil:0,angryUntil:0,hitUntil:0,nextHit:0};if(!blocked(p.x,p.y,5))people.push(p)}
people.push({x:1147,y:1260,a:Math.PI,color:'#dca674',t:4,hp:100,downUntil:0,angryUntil:0,hitUntil:0,nextHit:0});
// A few pairs on the pavement, including one just ahead of the spawn.
for(const [x,y] of [[1146,1188],[668,820],[1492,1540],[1852,460],[308,1890],[2108,1120]]){
 if(!blocked(x,y,8)&&!blocked(x,y+30,8))for(const side of [0,1]){
  people.push({x,y:y+30*side,a:side?-Math.PI/2:Math.PI/2,color:side?'#75c6bc':'#ffb484',shy:!!side,t:3,hp:100,downUntil:0,angryUntil:0,hitUntil:0,nextHit:0});
 }
}
// Bridge traffic commutes between the city and Neon Island. Residents stroll there too.
for(let i=0;i<12;i++){
 const along=i<7,positive=i%2===0,c=along?newCar(2300+i*290,BRIDGE.y+(positive?30:-30),positive?0:Math.PI,['#e7be68','#c1ccdf','#d67d72','#b9d1c5'][i%4],true):
  newCar(3600+(i%3)*BLOCK+(positive?-30:30),1900+(i-7)*110,positive?Math.PI/2:-Math.PI/2,['#7b9ba9','#e7e1d6','#c4bb9b'][i%3],true);
 c.model=['sedan','suv','compact','sport'][i%4];if(c.model==='sport')c.color='#ed7336';
 c.cruise=c.speed=44+cityRand()*34;
 if(!blocked(c.x,c.y,14)&&!cars.some(b=>VehiclePhysics.contact(c,b)))cars.push(c);
}
for(let i=0;i<22;i++){
 const p={shy:i%3===0,pace:11+i%8,x:ISLAND.x+30+cityRand()*(ISLAND.w-60),y:ISLAND.y+30+cityRand()*(ISLAND.h-60),a:cityRand()*Math.PI*2,color:['#f2efe6','#5f9ea8','#e5a89d','#e6b46f','#9f9fcd','#c8595a'][i%6],t:cityRand()*5,hp:100,downUntil:0,angryUntil:0,hitUntil:0,nextHit:0};
 if(!blocked(p.x,p.y,8)&&!gardens.some(({pool:q})=>q&&p.x>q.x&&p.x<q.x+q.w&&p.y>q.y&&p.y<q.y+q.h))people.push(p);
}
// Visitors on the squares, in the lanes and on the promenade of the cathedral quarter.
for(let i=0,n=0;i<90&&n<30;i++){
 const r=k=>{const v=Math.sin(i*12.9898+k*78.233)*43758.5453;return v-Math.floor(v)},x=2244+r(1)*560,y=1290+r(2)*1720;
 if(blocked(x,y,8)||Shore.sea(x,y)>-26||Math.abs(y-BRIDGE.y)<70)continue;n++;
 people.push({shy:i%3===0,pace:11+i%8,x,y,a:r(3)*Math.PI*2,color:['#3f4b57','#8c3a33','#d4e4dc','#5f9ea8','#c9a24e','#47566b'][i%6],t:r(4)*5,hp:100,downUntil:0,angryUntil:0,hitUntil:0,nextHit:0});
}
people.forEach((p,i)=>{p.look=i;p.bag=i%5===2});
// Benches along the pavements, at the same places where they are drawn.
function streetBenches(){
 City3D.streetPosts?.([...lamps,...trees]);
 return (City3D.streetPlan?.(buildings)||[]).filter(s=>s.bench).map(({x,y,vertical,bench:{u,side}})=>{
  const v=side*70+.6*(side>0?1:-1),turn=side<0?1:-1;
  return {x:vertical?x+v:x+u+8.5,y:vertical?y+u+8.5:y+v,a:vertical?(turn>0?0:Math.PI):turn*Math.PI/2};
 });
}
// Some residents rest on a bench, alone or next to each other.
function seatResidents(){
 const benches=streetBenches(),resting=people.slice(0,110).filter((p,i)=>i%5===4);let n=0;if(!benches.length)return;
 for(const p of resting){
  const b=benches[(n*37+5)%benches.length],side=n%3===2?-1:1;n++;
  Object.assign(p,{x:b.x-Math.sin(b.a)*4*side,y:b.y+Math.cos(b.a)*4*side,a:b.a,sitting:true,walking:false,phone:n%2?'look':null,bag:false});
 }
}
// Small parked cars and motorcycles along the kerb. Everybody can take them.
for(let i=0;i<30;i++){
 const vertical=i%2===0,line=(1+Math.floor(cityRand()*(vertical?5:13)))*BLOCK,block=Math.floor(cityRand()*(vertical?14:5)),side=cityRand()>.5?1:-1,along=block*BLOCK+148+cityRand()*64;
 const c=vertical?newCar(line+side*55,along,side>0?-Math.PI/2:Math.PI/2,'#dd7764'):newCar(along,line+side*55,side>0?0:Math.PI,'#dd7764');
 c.parked=true;if(i%4===3){c.vehicleType='motorcycle';c.color=['#8c2f33','#2f4858','#c99a3b'][i%3]}else{c.model='compact';c.color=['#dd7764','#8fa9b5','#e9e4d6','#4d6f5f','#c9a24a','#3d4b5a'][i%6]}
 if(!blocked(c.x,c.y,13)&&Math.hypot(c.x-1080,c.y-1260)>150&&!cars.some(b=>!b.ai&&VehiclePhysics.contact(c,b)))cars.push(c);
}

function toast(t){$('toast').textContent=t;$('toast').classList.add('show');toastUntil=clock+3.4}
function save(){try{localStorage.setItem('neon-coast-v1',JSON.stringify({cash,missionCount}))}catch{}}
try{const s=JSON.parse(localStorage.getItem('neon-coast-v1'));if(s){cash=Math.max(0,+s.cash||0);missionCount=Math.max(0,+s.missionCount||0)}}catch{}
function resize(){W=innerWidth;H=innerHeight;DPR=Math.min(devicePixelRatio||1,2);canvas.width=W*DPR;canvas.height=H*DPR;scale=clamp(Math.min(W,H)/360,1.08,1.65)}addEventListener('resize',resize);resize();
// Two pitched combustion components and a band of road noise follow the
// existing sound switch. Schedule once per frame, outside the physics loop.
let motorFilter,roadNoise,exhaust,gear=0,nextShift=0;
function startAudio(){
 if(!soundOn)return;
 try{
  ac=ac||new(window.AudioContext||window.webkitAudioContext)();ac.resume();
  if(engine)return;
  gain=ac.createGain();gain.gain.value=0;gain.connect(ac.destination);
  motorFilter=ac.createBiquadFilter();motorFilter.type='lowpass';motorFilter.Q.value=.7;motorFilter.connect(gain);
  engine=ac.createOscillator();engine.type='triangle';engine.connect(motorFilter);
  exhaust=ac.createOscillator();exhaust.type='sawtooth';
  const pipe=ac.createGain();pipe.gain.value=.29;exhaust.connect(pipe);pipe.connect(motorFilter);
  const buffer=ac.createBuffer(1,ac.sampleRate*2,ac.sampleRate),samples=buffer.getChannelData(0);
  for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1;
  const noise=ac.createBufferSource(),band=ac.createBiquadFilter();
  noise.buffer=buffer;noise.loop=true;band.type='lowpass';band.frequency.value=1650;
  roadNoise=ac.createGain();roadNoise.gain.value=0;noise.connect(band);band.connect(roadNoise);roadNoise.connect(gain);
  engine.start();exhaust.start();noise.start();
 }catch{soundOn=false}
}
function roadSound(){
 if(!gain||!ac)return;
 const t=ac.currentTime;
 if(!driving||paused||!soundOn||!engine){gain.gain.setTargetAtTime(0,t,.045);return}
 const speed=Math.abs(car.speed),type=car.vehicleType,throttle=touch.gas||touch.y<-.2||keys.w||keys.ArrowUp;
 const rolling=type==='bicycle'||type==='skateboard',rotor=type==='helicopter';
 const ratios=[1,.72,.52,.385,.30,.24],limits=[57,93,136,188,244];
 if(clock>=nextShift){
  const next=gear<5&&speed>limits[gear]?gear+1:gear>0&&speed<limits[gear-1]*.76?gear-1:gear;
  if(next!==gear){gear=next;nextShift=clock+.24}
 }
 const frequency=rotor?33+speed*.04:(31+speed*ratios[gear]*1.42+(throttle?9:0))*(type==='motorcycle'?1.76:car.model==='sport'?1.26:car.model==='suv'?.83:1);
 const revs=rolling?0:frequency;
 engine.frequency.setTargetAtTime(revs,t,.068);exhaust.frequency.setTargetAtTime(revs*2.013,t,.076);
 motorFilter.frequency.setTargetAtTime(146+revs*1.6+(throttle?160:0),t,.095);
 roadNoise.gain.setTargetAtTime(rotor?.48:Math.min(1.42,speed*.0047+Math.hypot(car.slideX||0,car.slideY||0)*.011),t,.082);
 gain.gain.setTargetAtTime(rolling&&speed<.5?0:clock<nextShift?.017:throttle?.052:.029,t,.05);
}
function beep(freq=520){if(!soundOn||!ac)return;let o=ac.createOscillator(),g=ac.createGain();o.connect(g);g.connect(ac.destination);o.frequency.value=freq;g.gain.setValueAtTime(.08,ac.currentTime);g.gain.exponentialRampToValueAtTime(.001,ac.currentTime+.2);o.start();o.stop(ac.currentTime+.21)}
function burst(x,y,c,n=12){for(let i=0;i<n;i++)particles.push({x,y,vx:(rand()-.5)*140,vy:(rand()-.5)*140,t:.6+rand()*.5,c});if(typeof Effects!=='undefined')Effects.burst(x,y,(player.altitude||0)+20,c,n)}
// Dents, flying parts and a jolt in the springs. (dx,dy) is the way the parts fly.
function crash(c,x,y,speed,dx=0,dy=0){
 if(typeof CarRig==='undefined')return;
 const k=CarRig.hit(c,x,y,speed);if(!k)return;
 if(c===car&&driving)shakeUntil=Math.max(shakeUntil,clock+.15+k*.6);
 if(Math.hypot(c.x-player.x,c.y-player.y)<700||Math.hypot(c.x-car.x,c.y-car.y)<700)Effects.crash(x,y,k,c.color,dx,dy);
}
// Into a wall: the corners that are stuck take the blow.
function wallCrash(c,x,y,speed){
 const s=VehiclePhysics.spec(c),e=speed<0?-1:1,fx=Math.cos(c.a),fy=Math.sin(c.a),l=s.halfLength*e,w=s.halfWidth,stuck=[-w,w].filter(v=>vehiclePointBlocked(c,x+fx*l-fy*v,y+fy*l+fx*v));
 const v=stuck.length===1?stuck[0]*.8:0;crash(c,c.x+fx*l-fy*v,c.y+fy*l+fx*v,speed*1.15,-fx*speed*.35,-fy*speed*.35);
}
let shakeUntil=0;
const stops=[{x:720,y:740,name:'Old Town'},{x:1800,y:1100,name:'Stadtgarten'},{x:2160,y:1815,name:'Rheinufer'},{x:360,y:2170,name:'West Market'},{x:1440,y:380,name:'Neon Plaza'},{x:1080,y:1800,name:'Southside'},{x:1440,y:4050,name:'Bay City'},{x:3960,y:2160,name:'Neon Island'},{x:720,y:4860,name:'Hafen'}];
function nextMission(){if(mission){toast('Erst den aktuellen Auftrag abschließen.');return}const index=missionCount%stops.length;mission={phase:'pickup',target:stops[index],dest:stops[(index+2)%stops.length],timer:110,limit:110,reward:500+missionCount*100};toast('Neuer Auftrag: Paket abholen. Folge dem gelben Marker.');beep()}
function footPositionFree(x,y,except=null){if(blocked(x,y,8))return false;for(const list of [cars,cops])for(const c of list){if(c===except||(c.altitude||0)>10||Math.abs(c.x-x)>65||Math.abs(c.y-y)>65)continue;const fx=Math.cos(c.a),fy=Math.sin(c.a),dx=x-c.x,dy=y-c.y,s=VehiclePhysics.spec(c);if(Math.abs(dx*fx+dy*fy)<s.halfLength+8&&Math.abs(-dx*fy+dy*fx)<s.halfWidth+8)return false}return true}
function exitVehiclePosition(c){const s=VehiclePhysics.spec(c);for(const [angle,radius]of [[Math.PI/2,s.halfWidth+21],[-Math.PI/2,s.halfWidth+21],[Math.PI,s.halfLength+21],[0,s.halfLength+21]]){const x=c.x+Math.cos(c.a+angle)*radius,y=c.y+Math.sin(c.a+angle)*radius;if(footPositionFree(x,y))return{x,y}}return null}
// Whoever sat at the wheel gets out on the far side. A walker from a distant part of
// town takes the part, so the number of people stays the same.
function driverLeaves(c){
 const p=people.find(q=>!q.officer&&!q.medic&&!q.sitting&&q.diedAt===undefined&&!(q.downUntil>clock)&&!conversation?.pair.includes(q)&&distance(q,c)>800);if(!p)return;
 const s=-Math.sin(c.a)*(player.x-c.x)+Math.cos(c.a)*(player.y-c.y)>0?-1:1;
 for(const k of [s,-s]){const x=c.x-Math.sin(c.a)*24*k,y=c.y+Math.cos(c.a)*24*k;if(blocked(x,y,7))continue;
  Object.assign(p,{x,y,a:c.a+k*Math.PI/2,goalA:c.a+k*Math.PI/2,v:20,phone:null,restUntil:0,fleeUntil:clock+3.5,t:4,speechUntil:0});speak(p,['Hey, mein Auto!','Hilfe, mein Wagen!','Das ist meins!'],true);return}
}
function toggleCar(){if(swimming()){toast('Schwimm zuerst ans Ufer.');return}if(interior){toast('Erst das Gebäude verlassen.');return}if(driving){if(Math.abs(car.speed)>25){toast('Bitte erst anhalten, um auszusteigen.');return}if((car.altitude||0)>2){if(typeof Life!=='undefined'&&Life.stepOut()){updateHUD();return}toast('Bitte zuerst auf freier Fläche landen.');return}const exit=exitVehiclePosition(car);if(!exit){toast('Hier ist kein Platz zum Aussteigen.');return}car.speed=0;player.x=exit.x;player.y=exit.y;player.a=car.a;car.ai=false;car.empty=true;driving=false;toast('Zu Fuß · Feuer per Button oder F. Waffe wechseln oben rechts.')}else{const near=cars.filter(c=>distance(c,player)<70&&Math.abs((c.altitude||0)-player.altitude)<14).sort((a,b)=>distance(a,player)-distance(b,player))[0];if(!near){toast('Geh näher an ein Fahrzeug oder öffne Fahrzeuge.');return}ride=null;player.altitude=jumpVelocity=0;player.roof=null;car=near;if(car.ai)driverLeaves(car);car.ai=car.parked=false;car.speed=0;driving=true;toast(VehiclePhysics.spec(car).name+' bereit. Los geht’s.')}lookOffset=lookPitch=0;chaseYaw=null;thirdPerson=false;touch.fire=false;firePointer=null;$('fight').style.filter='';updateHUD()}

function updateHUD(){document.body.classList.toggle('free-roam',!mission&&!interior&&!policeDuel&&!onlineKnocked);$('money').textContent='$ '+Math.floor(cash).toLocaleString('de-DE');$('wanted').textContent='★'.repeat(Math.ceil(heat))+'☆'.repeat(5-Math.ceil(heat));$('health').style.width=health+'%';$('kmh').textContent=driving?Math.round(Math.abs(car.speed)*.72):'—';$('enter').textContent=driving?'Aussteigen':'Einsteigen';document.body.classList.toggle('on-foot',!driving);$('fight').disabled=driving;$('fight').textContent='FEUER';$('mission').textContent=mission?'Auftrag aktiv':'Jobs & Raub';if(mission?.type)jobHud();else if(mission){$('missionLabel').textContent=mission.phase==='pickup'?'KURIER · ABHOLEN':'KURIER · LIEFERN';$('missionTitle').textContent=mission.target.name;$('missionDetail').textContent=mission.phase==='pickup'?'Fahr in den gelben Kreis und halte an.':'Bring das Paket zum Ziel. Halte im Kreis an.';$('missionProgress').textContent=Math.ceil(mission.timer)+' s · $ '+mission.reward}else{$('missionLabel').textContent='FREIE FAHRT';$('missionTitle').textContent='Die Stadt gehört dir.';$('missionDetail').textContent='Erkunde die Küste oder starte einen Auftrag.';$('missionProgress').textContent=''}updateExperienceHUD();heistHUD();
 const deep=swimming();
 document.body.classList.toggle('swimming',deep);
 if(deep){
  $('fight').disabled=$('weapon').disabled=$('vehiclePicker').disabled=$('building').disabled=true;
  if(!mission){
   $('missionLabel').textContent=Shore.sea(player.x,player.y)>0?'MEER':'POOL';
   $('missionTitle').textContent=player.paddling?'Schwimmen':'Im Wasser';
   $('missionDetail').textContent='Bewege dich zum Ufer, um auszusteigen.';
  }
 }
}
function vehicleBlocked(c,x,y,a=c.a){const fx=Math.cos(a),fy=Math.sin(a),s=VehiclePhysics.spec(c),l=s.halfLength,w=s.halfWidth;for(const [u,v]of [[0,0],[-l,-w],[-l,w],[l,-w],[l,w]])if(vehiclePointBlocked(c,x+fx*u-fy*v,y+fy*u+fx*v))return true;return false}
function moveSlide(c,dt){c.slideX*=Math.exp(-5*dt);c.slideY*=Math.exp(-5*dt);const x=c.x+c.slideX*dt,y=c.y+c.slideY*dt;if(!vehicleBlocked(c,x,y)){c.x=x;c.y=y}else{c.slideX*=-.2;c.slideY*=-.2}}
function moveVehicle(c,dt){const x=c.x+Math.cos(c.a)*c.speed*dt,y=c.y+Math.sin(c.a)*c.speed*dt;if(!vehicleBlocked(c,x,y)){c.x=x;c.y=y}else{if(Math.abs(c.speed)>35)wallCrash(c,x,y,c.speed);c.speed*=-.15;if(cops.includes(c)&&!vehicleBlocked(c,c.x,c.y,c.a+Math.PI/2))c.a+=Math.PI/2}moveSlide(c,dt)}
function wrapTraffic(c,bodies){let x=c.x,y=c.y;if(c.dir==='h'){
 // The street at y 2160 continues over the bridge to the far end of the island.
 const end=Math.abs(y-BRIDGE.y)<45?4320:2160;
 if(x<45&&Math.cos(c.a)<0)x=end-40;
 if(x>end&&Math.cos(c.a)>0)x=45;
}else{
 const isle=x>3300,top=isle?1775:45,bottom=isle?2545:SIZE-45;
 if(y<top&&Math.sin(c.a)<0)y=bottom;
 if(y>bottom&&Math.sin(c.a)>0)y=top;
}if(x===c.x&&y===c.y)return;const candidate={...c,x,y};if(!vehicleBlocked(c,x,y)&&!bodies.some(b=>b!==c&&VehiclePhysics.contact(candidate,b))){c.x=x;c.y=y;if(typeof CarRig!=='undefined')CarRig.repair(c)}else c.speed=0}
function resolveVehicles(bodies){
 for(let iteration=0;iteration<5;iteration++){let touched=false;for(let i=0;i<bodies.length;i++)for(let j=i+1;j<bodies.length;j++){
  const a=bodies[i],b=bodies[j],n=VehiclePhysics.contact(a,b);if(!n)continue;touched=true;
  const correction=n.depth+.04,ma=VehiclePhysics.mass(a),mb=VehiclePhysics.mass(b);
  const shiftA=correction*mb/(ma+mb),shiftB=correction-shiftA;
  const at=VehiclePhysics.contactPoint(a,b,n),va=VehiclePhysics.velocity(a),vb=VehiclePhysics.velocity(b);
  const oldSpeed=driving?Math.abs(car.speed):0,impact=VehiclePhysics.impulse(a,b,n);
  let ax=a.x-n.nx*shiftA,ay=a.y-n.ny*shiftA,bx=b.x+n.nx*shiftB,by=b.y+n.ny*shiftB;
  const afree=!vehicleBlocked(a,ax,ay),bfree=!vehicleBlocked(b,bx,by);
  if(afree&&bfree){a.x=ax;a.y=ay;b.x=bx;b.y=by}else if(afree&&!vehicleBlocked(a,a.x-n.nx*correction,a.y-n.ny*correction)){a.x-=n.nx*correction;a.y-=n.ny*correction}else if(bfree&&!vehicleBlocked(b,b.x+n.nx*correction,b.y+n.ny*correction)){b.x+=n.nx*correction;b.y+=n.ny*correction}
  if(impact>25&&clock>Math.max(a.hitUntil,b.hitUntil)){a.hitUntil=b.hitUntil=clock+.3;{const vx=(va.x+vb.x)*.4,vy=(va.y+vb.y)*.4;crash(a,at.x,at.y,impact*2*mb/(ma+mb),vx,vy);crash(b,at.x,at.y,impact*2*ma/(ma+mb),vx,vy)}burst((a.x+b.x)/2,(a.y+b.y)/2,'#ffd392',Math.min(18,Math.ceil(impact/9)));if(driving&&(a===car||b===car)){health-=Math.min(22,impact*.055);if(oldSpeed>45)heat=clamp(heat+.3,0,5);beep(90)}}
 }
 if(!touched)break;
 }
}
function pushPersonOut(p,vehicles){for(const c of vehicles){if(p===player&&clearsBody(c))continue;if(distance(p,c)>Math.hypot(VehiclePhysics.spec(c).halfLength+8,VehiclePhysics.spec(c).halfWidth+8))continue;if((c.altitude||0)>10)continue;const fx=Math.cos(c.a),fy=Math.sin(c.a),dx=p.x-c.x,dy=p.y-c.y,u=dx*fx+dy*fy,v=-dx*fy+dy*fx,spec=VehiclePhysics.spec(c),l=spec.halfLength+8,w=spec.halfWidth+8;let x=u,y=v;if(Math.abs(u)>=l||Math.abs(v)>=w)continue;if(l-Math.abs(u)<w-Math.abs(v))x=(u<0?-1:1)*l;else y=(v<0?-1:1)*w;const nx=c.x+x*fx-y*fy,ny=c.y+x*fy+y*fx;if(!blocked(nx,ny,7)){p.x=nx;p.y=ny}}}
// Nobody gets up again after a deadly hit. The body stays where it fell. Once the
// player has moved on, a new passer-by appears somewhere else instead.
function fallDead(p){
 if(!(p.downUntil>clock))p.downAt=clock;
 p.downUntil=Infinity;p.diedAt=clock;p.angryUntil=p.fleeUntil=p.speechUntil=0;p.walking=false;
}
function fallAmount(p){
 if(p.downUntil>clock)return clamp((clock-(p.downAt??-9))/.55,0,1);
 return p.downUntil>0?clamp(1-(clock-p.downUntil)/.7,0,1):0;
}
function replaceDead(p,target){
 const age=clock-p.diedAt,d=distance(p,target);
 if(!p.rescued&&(age<20||d<(age<150?420:0)))return;
 for(let n=0;n<12;n++){
  const x=40+rand()*2080,y=40+rand()*(SIZE-80);
  if(blocked(x,y,8)||waterDepth(x,y)||Math.hypot(x-target.x,y-target.y)<600)continue;
  Object.assign(p,{x,y,a:rand()*Math.PI*2,hp:100,sitting:false,phone:null,downUntil:0,downAt:undefined,diedAt:undefined,rescued:false,noHelp:false,hitUntil:0,nextHit:0,altitude:0,knockX:0,knockY:0,knockV:0,t:3});
  if(Number.isFinite(p.look))p.look+=people.length+1;
  return;
 }
}
function punch(){
 if(driving||swimming()||clock<nextPunch)return;nextPunch=clock+.46;punchUntil=clock+.22;punchSide=-punchSide;
 const nearby=people.filter(p=>p.downUntil<=clock&&distance(p,player)<55).sort((a,b)=>distance(a,player)-distance(b,player));
 if(!nearby.length){beep(160);return}
 const p=nearby[0];player.a=Math.atan2(p.y-player.y,p.x-player.x);p.hp-=34;p.hitUntil=clock+.25;p.angryUntil=clock+12;upset(p);p.nextHit=Math.max(p.nextHit,clock+.65);
 const nx=p.x+Math.cos(player.a)*12,ny=p.y+Math.sin(player.a)*12;if(!blocked(nx,ny,7)){p.x=nx;p.y=ny}burst(p.x,p.y,'#ffe0ab',7);heat=clamp(heat+.28,0,5);beep(130);
 if(p.hp<=0){fallDead(p);toast('Gegner außer Gefecht. Die Polizei ist aufmerksam.')}else toast('Treffer! Abstand halten oder erneut schlagen.');
}

// Height above land remains a jump/vehicle coordinate. Immersion is derived
// from position so remote swimmers use the same waterline without a new protocol.
const SEA_LIMIT=Shore.WORLD.right,moorings=Shore.moorings();
let wetLastFrame=false;
const swimmingHint='Du schwimmst. Mit dem Stick oder WASD zurück ans Ufer.';
function waterDepth(x,y){
 const shore=Shore.sea(x,y);
 if(shore>0)return x>BRIDGE.from&&x<=BRIDGE.to&&Math.abs(y-BRIDGE.y)<=66?0:clamp(shore/37,0,1);
 if(x<ISLAND.x&&(y<910||y<2520&&(x<1900||x>2052)))return 0;
 for(const estates of [properties,gardens])for(const g of estates){
  const q=g.pool;if(!q)continue;
  const edge=Math.min(x-q.x,q.x+q.w-x,y-q.y,q.y+q.h-y);
  if(edge>0)return Math.min(1,edge/10);
 }
 return 0;
}
function waterLevel(p){
 if(p.driving||p.kind==='car'||p===player&&(interior||driving||ride||onlineKnocked))return 0;
 return p.altitude>0?0:waterDepth(p.x,p.y);
}
function swimming(){return waterLevel(player)>=.8}
function personInWater(p){
 const depth=waterLevel(p);
 if(!depth)return p;
 return {...p,depth,swimming:depth>=.8,heldWeapon:depth>=.8?null:p.heldWeapon};
}
function footBarrier(x,y,r=7){
 const roof=player.roof;if(roof)return x<roof.x+r||x>roof.x+roof.w-r||y<roof.y+r||y>roof.y+roof.h-r;
 if(interior)return blocked(x,y,r);
 if(insideBuilding(x,y,r))return true;
 const shore=Shore.sea(x,y);
 if(shore<-r-4)return false;
 const world=Shore.WORLD;if(x>SEA_LIMIT||x<world.left||y<world.top||y>world.bottom)return true;
 if(x>BRIDGE.from&&x<BRIDGE.to&&Math.abs(y-BRIDGE.y)<66-r)return false;
 if(shore>-20&&x>2700&&x<3500&&Math.abs(Math.abs(y-BRIDGE.y)-66)<r)return true;
 // The stone quay has a railing. Beaches lead into the water.
 if(Shore.sand(x,y)<3&&Math.abs(shore)<r+3)return true;
 return moorings.some(m=>((x-m.x)/(12+r))**2+((y-m.y)/(34+r))**2<1);
}
function waterStep(){
 const deep=swimming();
 if(deep!==wetLastFrame){
  wetLastFrame=deep;
  if(deep){
   touch.fire=false;firePointer=null;$('fight').style.filter='';
   toast(swimmingHint);
  }else if($('toast').textContent===swimmingHint){
   $('toast').classList.remove('show');$('toast').textContent='';toastUntil=0;
  }
 }
}
let jumpVelocity=0,ride=null,previousHeight=0;
function jump(){
 if(!started||paused||driving||onlineKnocked||waterLevel(player)>.24||(!ride&&player.altitude>(player.roof?.z||0)))return false;
 ride=null;jumpVelocity=66;player.altitude+=.01;return true
}
function tickJump(dt){
 previousHeight=player.altitude;
 if(driving||onlineKnocked||interior&&ride){ride=null;player.roof=null;player.altitude=jumpVelocity=0;return}
 const floor=player.roof?.z||0;
 if(!ride&&player.altitude>floor){
  player.altitude=Math.max(floor,player.altitude+jumpVelocity*dt);jumpVelocity-=150*dt;
  if(player.altitude===floor)jumpVelocity=0;
 }
}
// Coordinates in the same forward/right frame as the vehicle mesh.
function deck(c){
 if((c.vehicleType&&c.vehicleType!=='car')||c.altitude>1)return 0;
 const s=VehiclePhysics.spec(c),dx=player.x-c.x,dy=player.y-c.y,co=Math.cos(c.a),si=Math.sin(c.a);
 const u=(dx*co+dy*si)/s.sx,v=Math.abs(dy*co-dx*si)/s.sy;
 if(Math.abs(u)>24||v>12)return 0;
 const [rear,front,top,hood]=({sport:[-5.5,1.5,16.1,10.6],suv:[-20,4,22.4,14.2],compact:[-17.5,3,23.4,14]})[c.model]||[-9.5,1,19.7,12.7];
 const slope=clamp(Math.max(rear-u,u-front,0)/10,0,1);
 return (top+(hood-top)*slope)*s.sz
}
function carryRider(){
 if(!ride)return;
 const {c,x,y,a}=ride,dx=player.x-x,dy=player.y-y,turn=c.a-a;
 const nx=c.x+dx*Math.cos(turn)-dy*Math.sin(turn),ny=c.y+dx*Math.sin(turn)+dy*Math.cos(turn);
 if(Math.hypot(nx-player.x,ny-player.y)>12||blocked(nx,ny,7)){ride=null;return}
 player.x=nx;player.y=ny;
}
function footSpeed(base){
 const level=waterLevel(player);
 if(level>=.8)return base*(.48+.075*Math.cos(clock*5.2));
 if(level>0)return base*(1-.59*level);
 if(ride)return base*.55;
 return base;
}
function landOnCars(bodies){
 carryRider();
 let floor=0,support=null;
 for(const c of bodies){
  if(Math.abs(c.x-player.x)>34||Math.abs(c.y-player.y)>34)continue;
  const h=deck(c);
  if(h>floor&&(ride?.c===c||previousHeight>=h&&player.altitude<=h)){floor=h;support=c}
 }
 if(support&&(ride?.c===support||jumpVelocity<=0&&player.altitude<=floor)){
  player.altitude=floor;jumpVelocity=0;ride={c:support,x:support.x,y:support.y,a:support.a};
 }else ride=null;
}
function clearsBody(c){
 if(ride?.c===c)return true;
 if((c.vehicleType&&c.vehicleType!=='car')||player.altitude<=0)return false;
 const h=deck(c);
 return h?player.altitude>=h:player.altitude>5;
}
let nextStreetTalk=0;
function speak(p,lines,urgent=false){
 if(p.officer||p.speechUntil>clock&&(!urgent||p.urgent))return;
 p.speech=lines[Math.floor(rand()*lines.length)];p.urgent=urgent;p.speechUntil=clock+2.6;
}
function upset(p){
 if(conversation?.pair.includes(p))endMeeting();
 speak(p,['Ey, du Pfeife!','Geht’s noch?!','Du hast wohl ’nen Knall!','Was soll der Mist?','Such dir ein Hobby!'],true);
 p.restUntil=0;
 if(p.shy){p.fleeUntil=clock+4;p.angryUntil=0}
 for(const q of people)if(q!==p&&!q.officer&&q.downUntil<=clock&&distance(p,q)<95){
  q.fleeUntil=clock+3;q.restUntil=0;
  if(rand()<.4)speak(q,['Ich bin weg!','Lasst den Quatsch!','Hilfe!']);
 }
}
const streetScripts=[
 ['Kommst du mit zum Strand?','Nur wenn du das Eis zahlst.','Okay. Aber nur eine Kugel!'],
 ['Hast du mein Fahrrad gesehen?','Das da am Laternenpfahl?','Ach ja. Danke!'],
 ['Wo bleibt denn der Bus?','Der ist gerade weg.','Dann laufen wir eben.'],
 ['Riechst du auch Pizza?','Ja. Die ist in meinem Rucksack.','Und du sagst nichts?!'],
 ['War das eben dein Auto?','Meins hat noch beide Spiegel.'],
 ['Heute schon im Meer gewesen?','Ja. Mit Handy in der Tasche.','Autsch.'],
 ['Was machst du nachher?','Nichts.','Cool, ich mach mit.'],
 ['Hörst du die Musik?','Das ist mein Klingelton.','Dann geh doch ran!']
];
let conversation=null,nextMeeting=0,lastScript=-1;
function availableToTalk(p){
 return !p.officer&&!p.sitting&&p.hp>0&&!(p.downUntil>clock||p.fleeUntil>clock||p.angryUntil>clock||p.hitUntil>clock);
}
function endMeeting(){
 if(!conversation)return;
 for(const p of conversation.pair){
  if(!p.urgent)p.speechUntil=0;
  p.talkAgain=clock+22;p.t=0;
 }
 conversation=null;nextMeeting=clock+3;nextStreetTalk=clock+1;
}
function meetings(target){
 if(conversation){
  const [a,b]=conversation.pair;
  if(!availableToTalk(a)||!availableToTalk(b)||distance(a,b)>76||distance(a,target)>245){endMeeting();return}
 }else{
  if(clock<nextMeeting)return;
  nextMeeting=clock+.65;
  const near=people.filter(p=>availableToTalk(p)&&!(p.talkAgain>clock||p.speechUntil>clock)&&distance(p,target)<170)
   .sort((a,b)=>distance(a,target)-distance(b,target));
  for(const a of near){
   const b=near.find(q=>q!==a&&distance(a,q)>=18&&distance(a,q)<=65&&[.25,.5,.75].every(f=>!blocked(a.x+(q.x-a.x)*f,a.y+(q.y-a.y)*f,3)));
   if(!b)continue;
   lastScript=(lastScript+1+Math.floor(rand()*(streetScripts.length-1)))%streetScripts.length;
   conversation={pair:[a,b],lines:streetScripts[lastScript],turn:0,at:clock};
   break;
  }
 }
 if(!conversation||clock<conversation.at)return;
 const c=conversation;
 if(c.turn===c.lines.length){endMeeting();return}
 const speaker=c.pair[c.turn%2];
 speak(speaker,[c.lines[c.turn++]]);
 c.at=clock+2.8;
}
function streetLife(p,dt,target){
 const d=distance(p,target);
 p.t-=dt;
 if(p.sitting){
  const near=driving&&d<60&&Math.abs(car.speed)>43&&VehiclePhysics.inPath(car,p);
  if(!near&&!(p.fleeUntil>clock)&&!(p.angryUntil>clock)&&!p.downUntil){
   p.walking=false;if(p.t<=0){p.t=6+rand()*12;p.phone=rand()<.5?'look':null}
   return;
  }
  p.sitting=false;p.phone=null;
 }
 if(p.fleeUntil>clock||p.angryUntil>clock)p.phone=null;
 if(driving&&d<84&&Math.abs(car.speed)>43&&VehiclePhysics.inPath(car,p)){
  if(!(p.fleeUntil>clock))speak(p,['Augen auf!','Führerschein im Lotto gewonnen?','Brems doch!'],true);
  p.fleeUntil=clock+1.6;
 }
 if(conversation?.pair.includes(p)){
  if(!availableToTalk(p))endMeeting();
  else{
   const partner=conversation.pair[conversation.pair[0]===p?1:0];
   p.a??=0;p.goalA=p.a=p.a+clamp(angle(Math.atan2(partner.y-p.y,partner.x-p.x)-p.a),-4*dt,4*dt);p.walking=false;p.v=p.turn=0;return;
  }
 }
 const scared=p.fleeUntil>clock,angry=!scared&&p.angryUntil>clock&&!driving&&d<200;
 let goal=p.goalA??p.a;
 if((scared||angry)&&!(p.dodgeUntil>clock))goal=Math.atan2(target.y-p.y,target.x-p.x)+(scared?Math.PI:0);
 else if(p.t<=0){
  p.t=3+rand()*6;goal=p.a+rand()*2.2-1.1;
  if(p.phone==='look')p.phone=null;
  if(rand()<.3){p.restUntil=clock+1+rand()*1.5;if(rand()<.5){p.phone=rand()<.6?'look':'call';p.restUntil+=2+rand()*3;p.t+=3}else p.phone=null}
 }
 if(!conversation&&!scared&&!angry&&d<125&&clock>nextStreetTalk&&!(p.speechUntil>clock)){
  nextStreetTalk=clock+5+rand()*4;
  p.restUntil=clock+1.4;goal=Math.atan2(target.y-p.y,target.x-p.x);
  speak(p,ride?['Ist das ein Parkplatz?','Cooler Trick!']:['Moin!','Ab zum Strand!','Wo bleibt der Bus?','Lust auf Pizza?','Ganz schön was los.','Schon wieder Stau!']);
 }
 const top=scared?68:angry?55:p.pace||14,resting=!scared&&!angry&&p.restUntil>clock;
 // Look a few steps ahead and steer around walls in a curve instead of bouncing off.
 const free=(a,r)=>footPositionFree(p.x+Math.cos(a)*r,p.y+Math.sin(a)*r),around=r=>{const k=p.sideways||=rand()<.5?-1:1;for(const turn of [.45,-.45,.9,-.9,1.4,-1.4,2,-2,2.6,-2.6,Math.PI])if(free(p.a+turn*k,r))return p.a+turn*k;return null};
 if(!resting&&clock>=(p.checkAt||0)){
  p.checkAt=clock+.1+rand()*.06;const reach=6+top*.55;
  if(!free(goal,reach)||!free(p.a,reach*.7)){const way=around(reach)??around(5);if(way!==null){goal=way;p.dodgeUntil=clock+.7;p.t=Math.max(p.t,1.5)}}
 }
 p.goalA=goal;
 const want=angle(goal-p.a),rate=scared||angry?6.5:resting?2.6:2.1,step=clamp(want*4.5,-rate,rate);
 p.a+=step*dt;p.turn=(p.turn||0)+(step-(p.turn||0))*(1-Math.exp(-7*dt));
 // Ease into a walk, slow down in tight bends and come to rest softly.
 const aim=resting?0:top*clamp(1.2-Math.abs(want)*.5,.25,1);p.v=(p.v||0)+(aim-(p.v||0))*(1-Math.exp(-(aim>(p.v||0)?3.2:5.5)*dt));
 const x=p.x+Math.cos(p.a)*p.v*dt,y=p.y+Math.sin(p.a)*p.v*dt;
 if(p.v>.05&&footPositionFree(x,y)){p.x=x;p.y=y}
 else if(p.v>.05){p.v*=Math.exp(-9*dt);if(!(p.dodgeUntil>clock)){const way=around(4);if(way!==null){p.goalA=way;p.dodgeUntil=clock+.6}}}
 p.gait=clamp(p.v/top,Math.min(.3,Math.abs(p.turn)*.16),1);
 p.walking=p.v>.9||Math.abs(p.turn)>.5;
 // Turning on the spot takes small steps, too.
 if(p.v<4)p.stepPhase=((p.stepPhase||0)+Math.abs(p.turn)*2.2*dt)%(Math.PI*2);
 if(angry&&d<25&&player.altitude<10&&clock>p.nextHit){health-=6;p.nextHit=clock+1;p.punchUntil=clock+.18;burst(player.x,player.y,'#ffe0ab',4)}
}
function drawSpeech(view){
 if(!started||interior)return;
 const labels=[],proj=cameraProjection(W);
 ctx.save();ctx.setTransform(DPR,0,0,DPR,0,0);ctx.font='bold 14px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';
 for(const p of people.filter(p=>p.speechUntil>clock).sort((a,b)=>Number(b.urgent)-Number(a.urgent))){
  let x=W/2+(p.x-cam.x)*scale,y=H/2+(p.y-cam.y)*scale-26;
  if(view){
   const dx=p.x-view.x,dy=p.y-view.y,co=Math.cos(view.yaw),si=Math.sin(view.yaw),z=dx*co+dy*si;
   if(z<9||z>270)continue;
   x=W/2+(dy*co-dx*si)*proj/z;
   y=H*(.44+view.pitch)+(view.eye-(p.altitude||0)-(p.downUntil>clock?11:29))*proj/z-6;
   if(buildings.some(b=>{const h=City3D.rayBox(view.x,view.y,dx,dy,b);return h&&h.d<1}))continue;
  }
  if(x<0||x>W||y<0||y>H)continue;
  const w=Math.min(W-16,ctx.measureText(p.speech).width+24),cx=clamp(x,w/2+6,W-w/2-6);
  y=Math.max(48,y);
  if(labels.some(l=>Math.abs(l.x-cx)<(l.w+w)/2+5&&Math.abs(l.y-y)<44))continue;
  labels.push({x:cx,y,w});ctx.globalAlpha=Math.min(1,(p.speechUntil-clock)*4);
  ctx.fillStyle=p.urgent?'#ffdab2':'#f3fff9';
  ctx.beginPath();ctx.roundRect(cx-w/2,y-39,w,31,12);ctx.fill();
  const tip=clamp(x,cx-w/2+16,cx+w/2-16);
  ctx.beginPath();ctx.moveTo(tip-7,y-10);ctx.lineTo(tip,y);ctx.lineTo(tip+6,y-10);ctx.fill();
  ctx.fillStyle='#132b32';ctx.fillText(p.speech,cx,y-23,w-14);
  if(labels.length>=2)break;
 }
 ctx.restore();
}
function vehiclePersonImpact(c,p){
 if((c.altitude||0)>8||(p.altitude||0)>8||Math.abs(c.speed)<17)return false;
 const dx=p.x-c.x,dy=p.y-c.y,fx=Math.cos(c.a),fy=Math.sin(c.a),spec=VehiclePhysics.spec(c);
 if(Math.abs(dx*fx+dy*fy)>spec.halfLength+7||Math.abs(-dx*fy+dy*fx)>spec.halfWidth+7)return false;
 return true
}
function hitPedestrian(c,p){
 if(p.downUntil>clock||!vehiclePersonImpact(c,p))return false;
 const speed=Math.abs(c.speed),dir=c.a+(c.speed<0?Math.PI:0);
 if(conversation?.pair.includes(p))endMeeting();
 speak(p,['Aua!','Du Verkehrsrowdy!','Pass doch auf!'],true);p.hp=Math.max(0,p.hp-Math.min(100,speed*.9));p.downAt=clock;p.downUntil=clock+1.6;p.hitUntil=clock+.3;p.angryUntil=0;if(p.hp<=0)fallDead(p);
 p.a=dir;p.knockX=Math.cos(dir)*Math.min(220,35+speed*.8);p.knockY=Math.sin(dir)*Math.min(220,35+speed*.8);p.knockV=Math.min(68,18+speed*.3);p.altitude=.01;
 c.speed*=.86;if(c===car&&driving)heat=clamp(heat+.4,0,5);burst(p.x,p.y,'#e1cbb0',6);return true
}
function tickPedestrianImpact(p,dt){if(!p.altitude&&!p.knockX&&!p.knockY)return;
 const x=p.x+(p.knockX||0)*dt,y=p.y+(p.knockY||0)*dt;
 if(!blocked(x,y,7)){p.x=x;p.y=y}else{p.knockX=p.knockY=0}
 p.knockX=(p.knockX||0)*Math.exp(-5*dt);p.knockY=(p.knockY||0)*Math.exp(-5*dt);
 p.altitude=Math.max(0,(p.altitude||0)+(p.knockV||0)*dt);p.knockV=(p.knockV||0)-160*dt;
 if(!p.altitude){p.knockV=0;if(Math.hypot(p.knockX,p.knockY)<2)p.knockX=p.knockY=0}
}
$('menuToggle').onclick=()=>{const b=$('menuToggle'),open=b.textContent==='Menü öffnen';$('actions').classList.toggle('menu-collapsed',!open);b.textContent=open?'Menü schließen':'Menü öffnen';if(b.setAttribute)b.setAttribute('aria-expanded',String(open))};
$('actions').addEventListener('click',e=>{
 const id=e.target.id;
 if(!id||id==='menuToggle'||id==='weapon'||e.target.disabled)return;
 if($('menuToggle').textContent==='Menü schließen')$('menuToggle').onclick();
});

const jumpButton=$('jump');
// A second finger on the screen may not produce a click.
jumpButton.onpointerdown=e=>{
 if(e.button!==0)return;
 e.preventDefault();
 jumpButton.setPointerCapture(e.pointerId);
 jump();
};
jumpButton.onclick=e=>{if(e.detail===0)jump()};
function update(dt){
 if(typeof Spectator!=='undefined'&&Spectator.active){
  tickPeers();Spectator.update(dt,()=>{const n=Math.max(1,Math.ceil(dt/.008));for(let i=0;i<n;i++)updateStep(dt/n)});trails(dt);updateHUD();return;
 }
 tickPeers();tickNavigation();const steps=Math.max(1,Math.ceil(dt/.008));for(let i=0;i<steps&&!paused;i++)updateStep(dt/steps);trails(dt);waterStep();if(started&&!paused&&!driving&&!onlineKnocked&&!swimming()&&(keys.f||touch.fire))fireCannon();if(typeof Life!=='undefined')Life.tick(dt);updateHUD();if(typeof Life!=='undefined')Life.hud()}
// Smoke, dust, spray and flames of the vehicles nearby, once per frame.
const SAND=[.79,.7,.52],LAWN=[.47,.43,.28];
function trails(dt){
 if(typeof Effects==='undefined'||paused)return;
 Effects.setDetail(typeof graphicsDetail==='number'?graphicsDetail:1,!!window.matchMedia?.('(pointer: coarse)').matches);Effects.setRoom(!!interior);Effects.tick(dt,interior?undefined:City3D.kerbHeight);
 if(interior)return;
 const wet=typeof Life!=='undefined'?Life.wet:0,gas=keys.ArrowUp||keys.w||touch.gas,brake=keys.ArrowDown||keys.s||touch.brake,eye=typeof Spectator!=='undefined'&&Spectator.active?Spectator.view():driving?car:player;
 for(const list of [cars,cops])for(const c of list){
  if(Math.abs(c.x-eye.x)>430||Math.abs(c.y-eye.y)>430||c.vehicleType&&!['car','motorcycle'].includes(c.vehicleType))continue;
  const own=c===car&&driving;
  Effects.car(c,dt,{brake:own&&brake&&c.speed>0,boost:own&&gas&&(keys[' ']||touch.boost),wet,soil:softGround(c.x,c.y)?Shore.ground(c.x,c.y)==='sand'?SAND:LAWN:null});
 }
}
// Accumulate stride by distance so a slow walk and a sprint share planted feet.
function stepPose(p,x,y,running){
 const dx=p.x-x,dy=p.y-y,d=Math.hypot(dx,dy);
 if(d<.00001||d>6)return;
 const yaw=p.a+(p===player?lookOffset:0),c=Math.cos(yaw),s=Math.sin(yaw);
 p.stepForward=(dx*c+dy*s)/d;p.stepSide=(dy*c-dx*s)/d;
 // One full cycle covers the ground both feet push back while they are planted.
 const g=City3D.gait(p,running);
 p.stepPhase=((p.stepPhase||0)+d*Math.PI*g.duty/(.72*City3D.PERSON*g.pace))%(Math.PI*2);
}
function updateStep(dt){clock+=dt;if(typeof settleLook==='function')settleLook(dt);tickJump(dt);if(lobby&&onlineKnocked){if(mission?.type)endJob('Auftrag gescheitert.');car.speed=0;return}if(interior){updateRoom(dt);return}if(clock>toastUntil)$('toast').classList.remove('show');const target=driving?car:player;const left=keys.ArrowLeft||keys.a,right=keys.ArrowRight||keys.d,up=keys.ArrowUp||keys.w,down=keys.ArrowDown||keys.s;let gas=(up||touch.gas)?1:0,brake=(down||touch.brake)?1:0,steer=(right?1:0)-(left?1:0)+touch.x;
 if(driving){if(!up&&touch.gas)gas=Number(touch.gas);if(!down&&touch.brake)brake=Number(touch.brake);if(Math.abs(touch.y)>.2&&!touch.gas&&!touch.brake){gas=touch.y<0?Math.abs(touch.y):0;brake=touch.y>0?touch.y:0}const spec=VehiclePhysics.spec(car);updateAltitude(car,dt);let boost=(keys[' ']||touch.boost)&&gas;car.speed+=(gas*spec.accel*(boost?1.65:1)-brake*(spec.accel+55))*dt;car.speed*=Math.exp(-(gas||brake?.30:1.5)*dt);car.speed=clamp(car.speed,-spec.reverse,boost?spec.boost:spec.max);const previousAngle=car.a;car.a+=clamp(steer,-1,1)*spec.turn*dt*(car.vehicleType==='helicopter'?1:clamp(car.speed/65,-1,1));if(vehicleBlocked(car,car.x,car.y))car.a=previousAngle;if(!firstPerson)lookOffset=angle(lookOffset+previousAngle-car.a);const nx=car.x+Math.cos(car.a)*car.speed*dt,ny=car.y+Math.sin(car.a)*car.speed*dt;if(!vehicleBlocked(car,nx,ny)){car.x=nx;car.y=ny}else if(car.vehicleType==='helicopter'&&car.altitude>3&&!offLand(nx,ny)){
 // Clear the roof instead of bouncing off an invisible wall in the air.
 car.speed*=Math.exp(-3.5*dt);const higher=car.altitude+58*dt;if(higher<=CEILING&&!vehicleBlocked({...car,altitude:higher},car.x,car.y))car.altitude=higher;
 }else{if(Math.abs(car.speed)>35){health-=Math.abs(car.speed)*.035;heat=clamp(heat+.18,0,5);burst(car.x,car.y,'#ffd58b');beep(90);wallCrash(car,nx,ny,car.speed)}car.speed*=-.28}
 if(boost&&['car','motorcycle'].includes(car.vehicleType)&&rand()>.5)burst(car.x-Math.cos(car.a)*24,car.y-Math.sin(car.a)*24,'#92ddff',2);
 }else{const px=player.x,py=player.y;let dx=(right?1:0)-(left?1:0)+touch.x,dy=(down?1:0)-(up?1:0)+touch.y;
 if(firstPerson){moveFirstPerson(dt);dx=dy=0}
 const n=Math.hypot(dx,dy);if(n>.1){dx/=Math.max(1,n);dy/=Math.max(1,n);if(!footBarrier(player.x+dx*footSpeed(90)*dt,player.y,7))player.x+=dx*footSpeed(90)*dt;if(!footBarrier(player.x,player.y+dy*footSpeed(90)*dt,7))player.y+=dy*footSpeed(90)*dt}player.paddling=Math.hypot(player.x-px,player.y-py)>.0001;if(player.paddling)player.strokeYaw=Math.atan2(player.y-py,player.x-px);stepPose(player,px,py,true);car.speed*=Math.exp(-2*dt)}
 const bodies=[...cars,...cops];
 for(const body of bodies){
  if(typeof CarRig!=='undefined'&&Math.abs(body.x-target.x)<620&&Math.abs(body.y-target.y)<620)CarRig.step(body,dt,City3D.kerbHeight,body===car&&driving?clamp(steer,-1,1):null);
  if(!body.vehicleType||body.vehicleType==='car'){
   const acceleration=(body.speed-(body.lastRoadSpeed??body.speed))/dt;
   body.lastRoadSpeed=body.speed;
   const load=body===car&&driving&&brake&&body.speed>0?-1:clamp(acceleration/185,-1,1);
   body.pitchLoad=(body.pitchLoad||0)+(load-(body.pitchLoad||0))*(1-Math.exp(-dt*9));
   const radius=4.8*VehiclePhysics.spec(body).sz;
   body.wheelAngle=((body.wheelAngle||0)-(body.speed||0)*dt/radius)%(Math.PI*2);
  }
  if(body.omega)VehiclePhysics.rotateAfterImpact(body,dt,vehicleBlocked);
  if(body.ai&&Number.isFinite(body.laneAngle)&&Math.abs(body.omega||0)<.45){
   const yaw=body.a+clamp(angle(body.laneAngle-body.a),-dt*1.35,dt*1.35);
   if(yaw!==body.a&&!vehicleBlocked(body,body.x,body.y,yaw))body.a=yaw;
  }
 }
 const walkers=driving?people:[...people,player];
 const targets=new Map(cars.filter(c=>c.ai).map(c=>[c,Math.min(VehiclePhysics.safeSpeed(c,bodies),VehiclePhysics.signalSpeed(c,clock),VehiclePhysics.walkerSpeed(c,walkers,clock))]));
 for(const c of cars){
  if(c===car&&driving)continue;
  if(c.ai){const desired=targets.get(c);c.speed+=(desired-c.speed)*(1-Math.exp(-(desired<c.speed?9:1.6)*dt));moveVehicle(c,dt);wrapTraffic(c,bodies)}
  else if(Math.abs(c.speed)>.1||Math.hypot(c.slideX,c.slideY)>.1){c.speed*=Math.exp(-2.5*dt);moveVehicle(c,dt)}
 }
 // Collision impulses also give a parked car or a side impact visible momentum.
 if(driving)moveSlide(car,dt);
 meetings(target);
 for(const p of people){
  tickPedestrianImpact(p,dt);if(p.diedAt!==undefined&&!p.officer){replaceDead(p,target);continue}if(p.officer||p.medic||p.downUntil>clock)continue;
  // Only vehicles in reach can touch a pedestrian.
  const close=[];for(const c of bodies)if(Math.abs(c.x-p.x)<90&&Math.abs(c.y-p.y)<90)close.push(c);
  for(const c of close)if(hitPedestrian(c,p))break;if(p.downUntil>clock)continue;
  if(close.length)pushPersonOut(p,close);if(p.downUntil&&p.downUntil>clock-.7)continue;
  const oldX=p.x,oldY=p.y;streetLife(p,dt,target);stepPose(p,oldX,oldY,p.angryUntil>clock||p.fleeUntil>clock);
 }
 heat=Math.max(0,heat-dt*.032);spawnTimer-=dt;if(heat>.7&&spawnTimer<0&&cops.filter(c=>!c.abandoned).length<Math.ceil(heat)){const patrol=createPatrol(target);if(patrol)cops.push(patrol);spawnTimer=5}
 updatePolice(dt,target);
 resolveVehicles([...cars,...cops]);
 if(!driving){landOnCars(bodies);for(const c of bodies)if(c.ai&&vehiclePersonImpact(c,player)&&clock>=(player.impactUntil||0)){health-=Math.min(60,Math.abs(c.speed)*.45);player.impactUntil=clock+1.5;break}pushPersonOut(player,bodies)}else if(pvpEnabled&&lobby){const target=remotePlayers.find(p=>p.pvp&&!p.driving&&!p.down&&!p.protected&&vehiclePersonImpact(car,p));if(target&&clock>=(car.ramUntil||0)){car.ramUntil=clock+1.2;onlineAction("ram",{target:target.id,speed:car.speed})}}

 if(mission?.type)tickJob(dt,target);else if(mission){mission.timer-=dt;if(mission.timer<=0){toast('Zeit abgelaufen. Versuch einen neuen Auftrag.');mission=null}else if((!driving||(car.altitude||0)<8)&&distance(target,mission.target)<60&&(!driving||Math.abs(car.speed)<65)){if(mission.phase==='pickup'){mission.phase='deliver';mission.target=mission.dest;toast('Paket an Bord! Jetzt zum nächsten Marker.');beep(700)}else{cash+=mission.reward;missionCount++;toast('Auftrag geschafft! + $ '+mission.reward);burst(target.x,target.y,'#a6f5c5',35);mission=null;if(!lobby)health=Math.min(100,health+20);save();beep(1000)}}}
 if(health<=0&&!lobby){if(policeDuel)finishPoliceFight('loss');resetPoliceFight(true);health=100;heat=0;cops.length=0;cash=Math.max(0,cash-200);car.altitude=0;car.x=1080;car.y=1260;car.a=-Math.PI/2;car.omega=car.slideX=car.slideY=car.speed=0;if(typeof CarRig!=='undefined')CarRig.repair(car);driving=true;mission=null;toast('Zurück in der Werkstatt. Reparatur: $ 200');save()}
 for(let i=particles.length-1;i>=0;i--){const p=particles[i];p.t-=dt;p.x+=p.vx*dt;p.y+=p.vy*dt;if(p.t<=0)particles.splice(i,1)}
 cam.x+=(target.x-cam.x)*(1-Math.exp(-5*dt));cam.y+=(target.y-cam.y)*(1-Math.exp(-5*dt));
}
function visible(x,y,p=200){return Math.abs(x-cam.x)<W/scale/2+p&&Math.abs(y-cam.y)<H/scale/2+p}
function roundRect(x,y,w,h,r,fill){ctx.fillStyle=fill;ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fill()}
function drawCar(c,police=false){if(c.vehicleType&&c.vehicleType!=='car'){drawSmallVehicle(c);return}ctx.save();ctx.translate(c.x,c.y);ctx.rotate(c.a);const shape=VehiclePhysics.models[c.model]||VehiclePhysics.models.sedan;ctx.scale(shape.sx,shape.sy);ctx.fillStyle='#06121d60';ctx.fillRect(-21,-10,49,26);ctx.fillStyle='#13202a';ctx.fillRect(-16,-15,10,5);ctx.fillRect(10,-15,10,5);ctx.fillRect(-16,10,10,5);ctx.fillRect(10,10,10,5);if(c.model==='sport'){ctx.fillStyle=c.color;ctx.beginPath();for(const [i,p] of [[-24,-10],[-18,-12],[10,-12],[24,-8],[24,8],[10,12],[-18,12],[-24,10]].entries()){if(i===0)ctx.moveTo(...p);else ctx.lineTo(...p)}ctx.closePath();ctx.fill()}else roundRect(-24,-12,48,24,c.model==='suv'?2:5,c.color);const cabin=c.model==='sport'?[-13,-8,27,16]:c.model==='suv'?[-21,-10,34,20]:c.model==='compact'?[-22,-10,34,20]:[-16,-10,29,20];roundRect(...cabin,2,'#213d4a');ctx.fillStyle=c.color;if(c.model==='sport'){ctx.fillRect(-5,-7,8,14);ctx.fillStyle='#24383e';ctx.fillRect(-21,-14,2.5,28)}else if(c.model==='suv'){ctx.fillRect(-18,-9,22,18);ctx.fillStyle='#34484e';ctx.fillRect(-18,-8,22,1);ctx.fillRect(-18,7,22,1)}else if(c.model==='compact')ctx.fillRect(-17,-8,20,16);else ctx.fillRect(-8,-8,12,16);ctx.fillStyle='#dbf4e4';ctx.fillRect(20,-9,4,5);ctx.fillRect(20,4,4,5);ctx.fillStyle='#e77568';ctx.fillRect(-24,-9,3,5);ctx.fillRect(-24,4,3,5);ctx.strokeStyle='#142a3544';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(15,-9);ctx.lineTo(15,9);ctx.stroke();if(police){ctx.fillStyle='#17334b';ctx.fillRect(-3,-12,10,24);ctx.fillStyle=Math.sin(clock*15)>0?'#77caff':'#f77c8b';ctx.fillRect(0,-9,5,18)}ctx.restore()}
function drawPerson(p,main=false){const skin=main?playerSkin:p.appearance;ctx.save();ctx.translate(p.x,p.y);ctx.rotate(main&&swimming()&&p.paddling?p.strokeYaw:p.a);
 if(!interior&&waterLevel(p)>=.8){
  const phase=clock*5.2,sweep=Math.cos(phase),spread=6+4*Math.sin(phase);
  ctx.strokeStyle='#c7f7ffae';ctx.lineWidth=1.1;
  for(let i=0;i<2;i++){ctx.beginPath();ctx.ellipse(-4-i*5,0,10+i*5+Math.sin(phase),8+i*4,.0,.35,Math.PI*2-.35);ctx.stroke()}
  ctx.strokeStyle=skin?.skin||'#d8b398';ctx.lineWidth=2.4;ctx.lineCap='round';
  for(const k of [-1,1]){ctx.beginPath();ctx.moveTo(-2,k*3);ctx.lineTo(1+3*sweep,k*8);ctx.lineTo(4+6*sweep,k*spread);ctx.stroke()}
  ctx.fillStyle=skin?.shirt||p.color;ctx.beginPath();ctx.ellipse(-1,0,3.8,5.3,0,0,Math.PI*2);ctx.fill();
  ctx.fillStyle=skin?.hair||'#543e2a';ctx.beginPath();ctx.arc(2,0,2.7,0,Math.PI*2);ctx.fill();ctx.restore();return;
 }
 if(p.down||p.downUntil>clock){ctx.scale(1.7,.65);ctx.globalAlpha=.8}if(p.altitude)ctx.scale(1+p.altitude*.015,1+p.altitude*.015);ctx.fillStyle='#08192550';ctx.beginPath();ctx.ellipse(3,3,10,7,0,0,Math.PI*2);ctx.fill();if(skin){ctx.fillStyle=skin.pants;ctx.fillRect(-10,-6,9,5);ctx.fillRect(-10,1,9,5);ctx.fillStyle=skin.shoes;ctx.fillRect(-13,-6,4,5);ctx.fillRect(-13,1,4,5)}ctx.fillStyle=skin?.shirt||p.color;ctx.beginPath();ctx.ellipse(0,0,7,10,0,0,Math.PI*2);ctx.fill();ctx.fillStyle=skin?.skin||'#e9bf9f';ctx.beginPath();ctx.arc(3,0,5,0,Math.PI*2);ctx.fill();if(skin){ctx.fillStyle=skin.hair;ctx.beginPath();ctx.arc(2,0,4.7,Math.PI*.35,Math.PI*1.65);ctx.closePath();ctx.fill()}if((main&&punchUntil>clock)||(!main&&p.punchUntil>clock)){ctx.fillStyle=skin?.skin||'#ecc9aa';ctx.beginPath();ctx.arc(17,-7,5,0,Math.PI*2);ctx.arc(10,9,4,0,Math.PI*2);ctx.fill();ctx.strokeStyle='#ffe0a080';ctx.lineWidth=3;ctx.beginPath();ctx.arc(0,0,27,-.8,.7);ctx.stroke()}if(!main&&p.angryUntil>clock&&p.downUntil<=clock){ctx.fillStyle='#17313d';ctx.fillRect(-15,-21,30,4);ctx.fillStyle='#f6aa82';ctx.fillRect(-15,-21,30*Math.max(0,p.hp)/100,4)}if(main){ctx.strokeStyle='#fff9';ctx.lineWidth=1.5;ctx.beginPath();ctx.arc(0,0,13,0,Math.PI*2);ctx.stroke()}ctx.restore()}
// Arrow points along the actual gaze/weapon yaw, not the walking vector.
function drawLookArrow(p,zoom=scale){
 if(!started||firstPerson)return false;
 const yaw=p.a+lookOffset,spec=driving?VehiclePhysics.spec(p):null;
 const gap=driving?(p.vehicleType==='helicopter'?66:Math.hypot(spec.halfLength,spec.halfWidth)+4):16+Math.min(10,(p.altitude||0)*.24);
 const unit=1/zoom,tip=gap+28*unit,neck=gap+14*unit,half=10*unit,shaft=3.5*unit;
 ctx.save();ctx.translate(p.x,p.y);ctx.rotate(yaw);ctx.beginPath();
 ctx.moveTo(tip,0);ctx.lineTo(neck,-half);ctx.lineTo(neck,-shaft);ctx.lineTo(gap,-shaft);
 ctx.lineTo(gap,shaft);ctx.lineTo(neck,shaft);ctx.lineTo(neck,half);ctx.closePath();
 ctx.lineJoin='round';ctx.strokeStyle='#071c28';ctx.lineWidth=5*unit;ctx.stroke();
 ctx.fillStyle='#78ffef';ctx.fill();ctx.strokeStyle='#e7ffff';ctx.lineWidth=1.5*unit;ctx.stroke();ctx.restore();
 return true;
}
// Keep the marker above the speech bubbles and every world label.
function drawOutdoorLookArrow(){if(!started||firstPerson)return;ctx.save();ctx.setTransform(DPR,0,0,DPR,0,0);ctx.translate(W/2,H/2);ctx.scale(scale,scale);ctx.translate(-cam.x,-cam.y);drawLookArrow(driving?car:player,scale);ctx.restore()}
// Bridge and island in the same coordinates as the 3D scene.
function overheadIsland(){
 ctx.fillStyle='#b1b8ad';ctx.fillRect(2215,BRIDGE.y-66,1330,132);for(const q of [3600,3960,4320])ctx.fillRect(q-75,1725,150,870);for(const q of [1800,2160,2520])ctx.fillRect(3525,q-75,870,150);
 ctx.fillStyle='#35434c';ctx.fillRect(2215,BRIDGE.y-50,1330,100);for(const q of [3600,3960,4320])ctx.fillRect(q-66,1734,132,852);for(const q of [1800,2160,2520])ctx.fillRect(3534,q-66,852,132);
 ctx.strokeStyle='#d6d2b8';ctx.lineWidth=2;ctx.setLineDash([16,22]);ctx.beginPath();
 for(const q of [3600,3960,4320]){ctx.moveTo(q,1734);ctx.lineTo(q,2586)}for(const q of [1800,2160,2520]){ctx.moveTo(q===2160?2226:3534,q);ctx.lineTo(4386,q)}
 ctx.stroke();ctx.setLineDash([]);
 ctx.fillStyle='#4f7d6c';for(const k of [-1,1])ctx.fillRect(2832,BRIDGE.y+k*65-2,606,4);
}
function world(){ctx.setTransform(DPR,0,0,DPR,0,0);ctx.fillStyle='#326d79';ctx.fillRect(0,0,W,H);ctx.save();ctx.translate(W/2,H/2);ctx.scale(scale,scale);ctx.translate(-cam.x,-cam.y);Shore.paintMap(ctx,1,0,0,'#6b9270','#e0c49a','#b3ada0');
 overheadIsland();for(let n=0;n<16;n++){ctx.fillStyle='#b1b8ad';if(n<7)ctx.fillRect(n*BLOCK-ROAD/2-9,-75,ROAD+18,SIZE+150);ctx.fillRect(-75,n*BLOCK-ROAD/2-9,2300,ROAD+18);ctx.fillStyle='#35434c';if(n<7)ctx.fillRect(n*BLOCK-ROAD/2,0,ROAD,SIZE);ctx.fillRect(0,n*BLOCK-ROAD/2,2215,ROAD)}
 ctx.lineWidth=2;ctx.strokeStyle='#d9c99d8c';ctx.setLineDash([16,22]);for(let n=0;n<15;n++){ctx.beginPath();if(n<7){ctx.moveTo(n*BLOCK,0);ctx.lineTo(n*BLOCK,SIZE)}ctx.moveTo(0,n*BLOCK);ctx.lineTo(2215,n*BLOCK);ctx.stroke()}ctx.setLineDash([]);
 ctx.fillStyle='#d5d9ca';for(let row=0;row<15;row++)for(let col=0;col<7;col++){let x=col*BLOCK,y=row*BLOCK;if(!visible(x,y))continue;for(let i=-3;i<=3;i++){ctx.fillRect(x-ROAD/2-15,y+i*9,13,5);ctx.fillRect(x+ROAD/2+2,y+i*9,13,5);ctx.fillRect(x+i*9,y-ROAD/2-15,5,13);ctx.fillRect(x+i*9,y+ROAD/2+2,5,13)}}
 // Palm park and its paths.
 ctx.fillStyle='#688e64';ctx.fillRect(1506,1146,228,228);ctx.strokeStyle='#c1ba98';ctx.lineWidth=13;ctx.beginPath();ctx.moveTo(1488,1260);ctx.lineTo(1752,1260);ctx.moveTo(1620,1128);ctx.lineTo(1620,1392);ctx.stroke();
 drawEstateGround(ctx);for(const g of gardens){ctx.fillStyle='#6f9a61';ctx.fillRect(g.x,g.y,g.w,g.h);if(g.pool){ctx.fillStyle='#d7d4be';ctx.fillRect(g.pool.x-5,g.pool.y-5,g.pool.w+10,g.pool.h+10);ctx.fillStyle='#48b1c2';ctx.fillRect(g.pool.x,g.pool.y,g.pool.w,g.pool.h)}}for(const b of buildings){if(!visible(b.x,b.y))continue;ctx.fillStyle='#102d3540';ctx.beginPath();ctx.moveTo(b.x,b.y);ctx.lineTo(b.x+b.w,b.y);ctx.lineTo(b.x+b.w+b.z*.9,b.y+b.h+b.z*.8);ctx.lineTo(b.x+b.z*.9,b.y+b.h+b.z*.8);ctx.closePath();ctx.fill();ctx.fillStyle='#6c797b';ctx.fillRect(b.x,b.y+b.z*.45,b.w,b.h);ctx.fillStyle=b.color;ctx.fillRect(b.x-3,b.y-3,b.w,b.h);ctx.strokeStyle='#fff3';ctx.lineWidth=3;ctx.strokeRect(b.x+3,b.y+3,b.w-12,b.h-12);ctx.fillStyle='#73868a';ctx.fillRect(b.x+12,b.y+15,20,17);ctx.fillStyle='#dce2d2';ctx.fillRect(b.x+14,b.y+14,16,12);ctx.fillStyle='#667b7c';ctx.fillRect(b.x+b.w-28,b.y+b.h-23,13,11);if(b.sign){ctx.fillStyle='#18323f';ctx.fillRect(b.x+8,b.y+b.h-19,b.w-20,14);ctx.fillStyle=b.sign==='NEON'?'#ffc9bc':'#f3e5bb';ctx.font='bold 9px Arial';ctx.textAlign='center';ctx.fillText(b.sign,b.x+b.w/2-2,b.y+b.h-9)}}
 for(const t of [...trees,...greens]){
  if(!visible(t.x,t.y))continue;
  const x=t.x+(t.leanX||0),y=t.y+(t.leanY||0),r=t.r*(t.crown||1);
  ctx.fillStyle='#12343140';ctx.beginPath();ctx.ellipse(x+5,y+6,r+3,r,0,0,Math.PI*2);ctx.fill();
  ctx.strokeStyle='#806d50';ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(t.x,t.y);ctx.lineTo(x,y);ctx.stroke();
  ctx.fillStyle='#315e50';ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();
  ctx.fillStyle='#568368';ctx.beginPath();ctx.arc(x-2,y-2,r*.73,0,Math.PI*2);ctx.fill()
 }
 drawEstateMarkers(ctx);drawRouteTopDown();
 if(mission){let p=mission.target;ctx.fillStyle='#ffd16a28';ctx.strokeStyle='#ffdc87';ctx.lineWidth=3;ctx.beginPath();ctx.arc(p.x,p.y,45+Math.sin(clock*4)*4,0,Math.PI*2);ctx.fill();ctx.stroke();ctx.fillStyle='#ffe2a1';ctx.font='bold 24px Arial';ctx.textAlign='center';ctx.fillText(mission.phase==='pickup'?'↓':'✓',p.x,p.y+9)}
 for(const p of people)if(visible(p.x,p.y,30))drawPerson(p);for(const c of cars)if(visible(c.x,c.y,70))drawCar(c);for(const c of cops)if(visible(c.x,c.y))drawCar(c,true);for(const p of remotePlayers){if(!visible(p.x,p.y))continue;if(p.driving)drawCar(p);else drawPerson(p);ctx.fillStyle=p.color;ctx.font='bold 11px Arial';ctx.textAlign='center';ctx.fillText(p.name,p.x,p.y-25)}if(!driving)drawPerson(player,true);for(const p of particles){ctx.globalAlpha=Math.min(1,p.t*2);ctx.fillStyle=p.c;ctx.fillRect(p.x,p.y,3,3)}ctx.globalAlpha=1;
 // Street labels.
 ctx.fillStyle='#e1ece37a';ctx.font='bold 13px Arial';ctx.textAlign='left';for(const [x,y,t]of [[1100,1430,'PALM AVENUE'],[1820,710,'OCEAN DRIVE'],[380,2150,'WEST MARKET']])if(visible(x,y))ctx.fillText(t,x,y);
 ctx.restore();
 if(mission){let dx=(mission.target.x-cam.x)*scale,dy=(mission.target.y-cam.y)*scale;if(Math.abs(dx)>W*.4||Math.abs(dy)>H*.38){let a=Math.atan2(dy,dx),r=Math.min((W*.40)/Math.max(.001,Math.abs(Math.cos(a))),(H*.35)/Math.max(.001,Math.abs(Math.sin(a))));ctx.save();ctx.translate(W/2+Math.cos(a)*r,H/2+Math.sin(a)*r);ctx.rotate(a);ctx.fillStyle='#ffdc87';ctx.beginPath();ctx.moveTo(14,0);ctx.lineTo(-8,-9);ctx.lineTo(-8,9);ctx.closePath();ctx.fill();ctx.restore()}}
 drawMap();}
function drawMap(){Coast.radar()}
let frameDelta=.016,lastScenePaint=0;
function frame(t){
 frameDelta=Math.min(.5,(t-last)/1000||.016);const dt=Math.min(.035,frameDelta);last=t;
 const began=typeof performance!=='undefined'?performance.now():0;
 if(typeof Pad!=='undefined')Pad.poll(dt,t);if(typeof Mouse!=='undefined')Mouse.poll(t);
 if(!started){
  if(!lastScenePaint||t-lastScenePaint>(Coast.reduced?500:60)){Coast.title(t);lastScenePaint=t}
 }else{
  if(!paused)update(dt);
  roadSound();if(typeof Life!=='undefined')Life.sound();
  if(!paused||t-lastScenePaint>200){
   const lighting=Coast.light();
   if(firstPerson||typeof Spectator!=='undefined'&&Spectator.active)renderFirstPerson(lighting);
   else if(interior)renderRoomMap();
   else {world();Coast.overheadLight(lighting);drawSpeech(null);drawOutdoorLookArrow()}
   lastScenePaint=t
  }
  if(typeof performance!=='undefined')graphicsTick(performance.now()-began,frameDelta,t)
 }
 requestAnimationFrame(frame)
}

function resumeGame(){paused=false;keysClear();if($('pauseDialog').open)$('pauseDialog').close()}
function pause(){if(!started)return;paused=true;keysClear();if(!$('pauseDialog').open)$('pauseDialog').showModal();if(typeof refreshSkinEditor==='function')refreshSkinEditor();if(gain)gain.gain.value=0}function keysClear(){for(let k in keys)keys[k]=false;touch.x=touch.y=0;touch.gas=touch.brake=touch.boost=touch.fire=false;$('fight').style.filter='';firePointer=null;touch.rise=touch.descend=false;stickId=null;if(typeof stopLooking==='function')stopLooking();$('stick').querySelector('i').style.transform='none'}
let firePointer=null;
const fireButton=$('fight');
fireButton.onpointerdown=e=>{if(!started||paused||driving||onlineKnocked||firePointer!==null)return;e.preventDefault();firePointer=e.pointerId;fireButton.setPointerCapture(e.pointerId);touch.fire=true;fireButton.style.filter='brightness(1.3)';fireCannon()};
function releaseFire(e){if(e.pointerId!==firePointer)return;firePointer=null;touch.fire=false;fireButton.style.filter=''}
fireButton.onpointerup=fireButton.onpointercancel=releaseFire;
fireButton.addEventListener('lostpointercapture',releaseFire);
fireButton.onclick=e=>{if(e?.detail===0&&started&&!paused&&!driving)fireCannon()};
$('play').onclick=()=>{document.body.classList.remove('at-title');started=true;$('overlay').style.display='none';cam.x=car.x;cam.y=car.y;updateHUD()};$('pause').onclick=pause;$('resume').onclick=resumeGame;$('pauseDialog').addEventListener('cancel',e=>{e.preventDefault();resumeGame()});$('sound').onclick=()=>{soundOn=!soundOn;startAudio();$('sound').textContent=soundOn?'Ton ausschalten':'Ton einschalten';if(!soundOn&&gain)gain.gain.value=0};$('reset').onclick=()=>{resetPoliceFight();if(interior)leaveRoom();lookOffset=0;car.altitude=0;car.omega=car.slideX=car.slideY=0;lookPitch=0;car.x=1080;car.y=1260;car.speed=0;car.a=-Math.PI/2;driving=true;heat=0;if(!lobby)health=100;cops.length=0;mission=null;paused=false;$('pauseDialog').close();toast('Zurück am Start. Dein Geld bleibt erhalten.')};$('enter').onclick=()=>{if(started&&!paused)toggleCar()};$('mission').onclick=()=>{if(started&&!paused)showJobs()};
addEventListener('keydown',e=>{if($('helpDialog').open||['INPUT','TEXTAREA','SELECT'].includes(e.target?.tagName)||$('propertyDialog').open||$('lobbyDialog').open||$('vehicleDialog').open||$('mapDialog').open||$('pauseDialog').open)return;let k=e.key.length===1?e.key.toLowerCase():e.key;if(typeof Mouse!=='undefined'&&started&&!paused&&!e.repeat){if(k==='b'){Mouse.toggle();return}if(k==='Tab'&&Mouse.toggleFree()){e.preventDefault();return}}if(typeof Spectator!=='undefined'&&Spectator.active){if(k==='Escape')Spectator.stop();else{if([' ','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(k))e.preventDefault();keys[k]=true}return}if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' '].includes(k))e.preventDefault();if(!e.repeat&&started&&!paused){if(k==='h')$('property').onclick();if(k==='l')$('online').onclick();if(k==='e')toggleCar();if(k==='f')fireCannon();if(k===' '&&!driving)jump();if(k==='q')cycleWeapon();if(k==='r')useDoor();if(k==='v')toggleView();if(k==='m')showJobs();if(k==='p'||k==='Escape'){e.preventDefault();pause()}}keys[k]=true});addEventListener('keyup',e=>keys[e.key.length===1?e.key.toLowerCase():e.key]=false);addEventListener('blur',()=>{keysClear();if(started&&!paused)pause()});document.addEventListener('visibilitychange',()=>{if(document.hidden&&started&&!paused)pause()});
function hold(id,property){const b=$(id);b.onpointerdown=e=>{e.preventDefault();b.setPointerCapture(e.pointerId);touch[property]=true;b.style.filter='brightness(1.3)'};const release=()=>{touch[property]=false;b.style.filter=''};b.onpointerup=b.onpointercancel=release;b.addEventListener('lostpointercapture',release)}hold('gas','gas');hold('brake','brake');hold('boost','boost');let stickId=null;const stick=$('stick');function stickMove(e){if(e.pointerId!==stickId)return;let r=stick.getBoundingClientRect(),x=e.clientX-r.left-r.width/2,y=e.clientY-r.top-r.height/2,n=Math.hypot(x,y),m=Math.max(24,(r.width-stick.querySelector('i').offsetWidth)/2-4);if(n>m){x*=m/n;y*=m/n}touch.x=x/m;touch.y=y/m;stick.querySelector('i').style.transform=`translate(${x}px,${y}px)`}stick.onpointerdown=e=>{e.preventDefault();if(stickId!==null)return;stickId=e.pointerId;stick.setPointerCapture(e.pointerId);stickMove(e)};stick.onpointermove=stickMove;function releaseStick(e){if(e.pointerId!==stickId)return;stickId=null;touch.x=touch.y=0;stick.querySelector('i').style.transform='none'}stick.onpointerup=stick.onpointercancel=releaseStick;stick.addEventListener('lostpointercapture',releaseStick);

// Some mobile browsers still start native selection during multi-touch.
function guardGameGesture(e){
 const target=e.target?.closest?e.target:e.target?.parentElement;
 if(target?.closest('input, textarea, select, [contenteditable="true"], #lobbyCode'))return;
 if(e.type==='wheel'&&!e.ctrlKey&&!e.metaKey)return;
 if(e.type==='touchmove'&&e.touches.length<2)return;
 if(e.cancelable)e.preventDefault();
}
for(const type of ['selectstart','contextmenu','dragstart','gesturestart','gesturechange','dblclick','wheel','touchmove']){
 document.addEventListener(type,guardGameGesture,{capture:true,passive:false});
}
