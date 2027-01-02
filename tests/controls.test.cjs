const fs=require('fs'),vm=require('vm'),assert=require('assert'),P=require(process.cwd()+'/dist/physics.js');
const els={};const paint=new Proxy({createLinearGradient:()=>({addColorStop(){}}),createRadialGradient:()=>({addColorStop(){}})}, {get:(o,k)=>o[k]||(o[k]=()=>{})});function el(id){return els[id]||(els[id]={style:{},classList:{add(){},remove(){},toggle(){}},getContext:()=>paint,querySelector:()=>({style:{}}),showModal(){this.open=true},close(){this.open=false},setPointerCapture(){},listeners:{},addEventListener(n,f){this.listeners[n]=f}})}const events={};const box={document:{body:el('body'),getElementById:el,addEventListener:(n,f)=>events[n]=f},innerWidth:800,innerHeight:400,devicePixelRatio:1,addEventListener:(n,f)=>events[n]=f,requestAnimationFrame:()=>{},localStorage:{getItem:()=>null,setItem(){}},console,assert,Math,Date,Uint8Array,window:{},VehiclePhysics:P,Shore:require(process.cwd()+'/dist/shore.js'),Cologne:require(process.cwd()+'/dist/cologne.js'),Lippe:require(process.cwd()+'/dist/lippe.js'),Lippe3D:require(process.cwd()+'/dist/lippe3d.js'),City3D:require(process.cwd()+'/dist/view3d.js'),RoadRouter:require(process.cwd()+'/dist/routing.js')};vm.createContext(box);vm.runInContext(fs.readFileSync('dist/game.js','utf8'),box);vm.runInContext(fs.readFileSync('dist/features.js','utf8'),box);vm.runInContext(fs.readFileSync('dist/police.js','utf8'),box);vm.runInContext(fs.readFileSync('dist/navigation.js','utf8'),box);vm.runInContext(fs.readFileSync('dist/mobility.js','utf8'),box);vm.runInContext(fs.readFileSync('dist/spectator.js','utf8'),box);vm.runInContext(fs.readFileSync('dist/experience.js','utf8'),box);vm.runInContext(fs.readFileSync('dist/town.js','utf8'),box);vm.runInContext(fs.readFileSync('dist/jobs.js','utf8'),box);vm.runInContext('initProperties()',box);
// Spectator: closed without the code, free camera, untouched player, hidden from friends.
vm.runInContext(fs.readFileSync('dist/gamepad.js','utf8'),box);
(async()=>{
 const source=fs.readFileSync('dist/spectator.js','utf8');
 assert(/const HASH='[0-9a-f]{64}'/.test(source),'Only a hash is published');
 box.crypto=require('crypto').webcrypto;box.TextEncoder=TextEncoder;
 for(const guess of ['','1234','ENNO','spectator'])assert.equal(await vm.runInContext(`Spectator.check(${JSON.stringify(guess)})`,box),false);
 vm.runInContext(`
  $('play').onclick();paused=false;cars.length=people.length=cops.length=0;car=newCar(1080,1260,0,'green');cars.push(car);driving=false;
  player.x=1000;player.y=1260;player.a=0;health=80;cash=500;heat=2;mission={phase:'pickup',target:stops[0],dest:stops[1],timer:50,limit:110,reward:500};
  assert(Spectator.start()&&stateForLobby().inside===true,'Friends do not see the waiting player');
  const from={...Spectator.camera};keys.w=true;
  const wild=newCar(940,1260,0,'red',true);wild.speed=wild.cruise=90;cars.push(wild);
  for(let i=0;i<120;i++)update(1/60);
  assert(distance(from,Spectator.camera)>150,'Camera flies');
  assert(player.x===1000&&player.y===1260&&health===80&&cash===500&&mission.timer===50&&keys.w,'Player, money and job wait unchanged');
  const high=Spectator.camera.z;keys.w=false;keys[' ']=true;update(.1);assert(Spectator.camera.z>high);
  remotePlayers=[{id:'f',name:'Freund',x:1500,y:1500,a:0,kind:'person',remote:true}];keys[' ']=false;Spectator.next();
  for(let i=0;i<240;i++)update(1/60);assert(distance(Spectator.camera,remotePlayers[0])<100,'Camera follows a friend');
  Spectator.stop();assert(!Spectator.active&&!stateForLobby().inside&&player.x===1000&&!keys.w);
  remotePlayers=[];mission=null;cars.length=1;heat=0;
 `,box);
 console.log('PASS: spectator code, free camera, protected player, following and return');

 // A personal code can only be set from inside and then replaces the built-in one.
 const store={};box.localStorage.getItem=k=>store[k]??null;box.localStorage.setItem=(k,v)=>{store[k]=v};
 const code=text=>vm.runInContext(`Spectator.check('${text}')`,box),set=text=>vm.runInContext(`Spectator.change('${text}')`,box);
 assert(await set('Mein-Code-99'),'Not without the mode');assert.equal(await code('Mein-Code-99'),false);
 vm.runInContext('Spectator.start()',box);assert(await set('kurz'));assert.equal(await set('Mein-Code-99'),'');vm.runInContext('Spectator.stop()',box);
 assert.equal(await code('mein code 99'),true);assert.equal(await code('Mein-Code-98'),false);
 assert(Object.values(store).every(v=>!/mein/i.test(v)),'Only the hash is stored');
 const kept={...store},key='neon-coast-spectator';store[key]='00000000.'+kept[key].split('.')[1];assert.equal(await code('Mein-Code-99'),false,'A new built-in code resets a forgotten one');
 store[key]=kept[key].split('.')[1];assert.equal(await code('Mein-Code-99'),true,'Codes saved by version 48 stay valid');store[key]=kept[key];
 console.log('PASS: personal spectator code');

 // Controller: detection, analogue driving, buttons once per press and clean release.
 const pad={id:'Test Pad',connected:true,axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0}))};
 box.pad=pad;box.navigator={getGamepads:()=>[null,pad]};box.document.querySelectorAll=()=>[];
 const press=(i,on,value=on?1:0)=>{pad.buttons[i]={pressed:on,value}};
 const run=(code)=>vm.runInContext(code,box);
 run(`driving=true;firstPerson=true;car.x=1080;car.y=1260;car.a=-Math.PI/2;car.speed=0;Pad.poll(.016,1)`);
 assert(run('Pad.connected'));
 press(7,true,.5);pad.axes[0]=.6;run('Pad.poll(.016,20)');
 assert(run('touch.gas===.5&&touch.x>.4&&touch.x<.7'),'Trigger and stick are analogue');
 run('for(let i=0;i<20;i++)update(1/60)');const half=run('car.speed');
 run(`car.x=1080;car.y=1260;car.a=-Math.PI/2;car.speed=0`);pad.axes[0]=0;press(7,true,1);run('Pad.poll(.016,40);for(let i=0;i<20;i++)update(1/60)');
 assert(run('car.speed')>half*1.5,'Half a trigger accelerates less');
 press(7,false);run('Pad.poll(.016,60)');assert(run('touch.gas===false&&touch.x===0'),'Everything is released');
 run('touch.gas=true;Pad.poll(.016,80)');assert(run('touch.gas===true'),'An idle controller leaves the touch buttons alone');run('touch.gas=false;car.speed=0');
 press(3,true);run('Pad.poll(.016,100);Pad.poll(.016,120)');assert(run('!driving'),'Y leaves the car once');press(3,false);run('Pad.poll(.016,140)');
 const aim=run('player.a');pad.axes[2]=1;run('Pad.poll(.1,160)');assert(run('player.a')>aim,'Right stick looks around');pad.axes[2]=.08;
 const still=run('player.a');run('Pad.poll(.1,180)');assert.equal(run('player.a'),still,'Stick drift is ignored');
 press(0,true);run('Pad.poll(.016,200);update(1/60)');assert(run('player.altitude>0'),'A jumps');press(0,false);
 box.navigator.getGamepads=()=>[];run('Pad.poll(.016,220)');assert(run('!Pad.connected'));
 console.log('PASS: controller detection, analogue input, single presses, dead zone and disconnect');
 // Captured mouse: looks without a button, fires on foot, lets go for menus.
 const on={},doc=box.document;let held=null,open=null;
 doc.documentElement={requestFullscreen:async()=>{doc.fullscreenElement=doc.documentElement}};doc.addEventListener=(n,f)=>on[n]=f;doc.querySelector=()=>open;
 doc.exitFullscreen=async()=>{doc.fullscreenElement=null;on.fullscreenchange()};doc.exitPointerLock=()=>{doc.pointerLockElement=null;on.pointerlockchange()};
 box.matchMedia=()=>({matches:true});
 vm.runInContext(fs.readFileSync('dist/mouse.js','utf8'),box);
 run('canvas').requestPointerLock=()=>{doc.pointerLockElement=run('canvas');on.pointerlockchange()};
 run('Mouse.init();paused=driving=false;firstPerson=true;touch.fire=false');await run('Mouse.toggle()');
 assert(run('Mouse.locked'),'Full screen captures the mouse');
 const yaw=run('player.a');on.mousemove({movementX:50,movementY:0});assert(run('player.a')>yaw);
 on.mousedown({button:0});assert(run('touch.fire'));on.mouseup({button:0});assert(!run('touch.fire'));
 on.mousedown({button:0});open={};run('Mouse.poll(1)');assert(!run('Mouse.locked||touch.fire'),'A menu gets the pointer and stops firing');
 open=null;run('Mouse.poll(5000)');assert(run('Mouse.locked'),'Captured again after the menu');
 run('Mouse.toggleFree();Mouse.poll(9000)');assert(!run('Mouse.locked'),'Tab keeps the mouse free');
 await run('Mouse.toggle()');assert(!doc.fullscreenElement);
 console.log('PASS: full screen, captured mouse, firing and menus');
})().catch(e=>{console.error(e);process.exit(1)});
