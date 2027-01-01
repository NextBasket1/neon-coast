const fs=require('fs'),vm=require('vm'),assert=require('assert'),P=require(process.cwd()+'/dist/physics.js');
const els={};const paint=new Proxy({createLinearGradient:()=>({addColorStop(){}}),createRadialGradient:()=>({addColorStop(){}})}, {get:(o,k)=>o[k]||(o[k]=()=>{})});function el(id){return els[id]||(els[id]={style:{},classList:{add(){},remove(){},toggle(){}},getContext:()=>paint,querySelector:()=>({style:{}}),showModal(){this.open=true},close(){this.open=false},setPointerCapture(){},listeners:{},addEventListener(n,f){this.listeners[n]=f}})}const events={};const box={document:{body:el('body'),getElementById:el,addEventListener:(n,f)=>events[n]=f},innerWidth:800,innerHeight:400,devicePixelRatio:1,addEventListener:(n,f)=>events[n]=f,requestAnimationFrame:()=>{},localStorage:{getItem:()=>null,setItem(){}},console,assert,Math,Date,window:{},VehiclePhysics:P,City3D:require(process.cwd()+'/dist/view3d.js'),RoadRouter:require(process.cwd()+'/dist/routing.js')};vm.createContext(box);vm.runInContext(fs.readFileSync('dist/game.js','utf8'),box);vm.runInContext(fs.readFileSync('dist/features.js','utf8'),box);vm.runInContext(fs.readFileSync('dist/police.js','utf8'),box);vm.runInContext(fs.readFileSync('dist/navigation.js','utf8'),box);vm.runInContext(fs.readFileSync('dist/mobility.js','utf8'),box);vm.runInContext(fs.readFileSync('dist/spectator.js','utf8'),box);vm.runInContext(fs.readFileSync('dist/experience.js','utf8'),box);vm.runInContext(fs.readFileSync('dist/jobs.js','utf8'),box);vm.runInContext('initProperties()',box);
// The larger world: bridge, island and the southern districts are really usable.
{
 const same=vm.runInContext('({SIZE,BRIDGE,ISLAND})',box),gpu={};
 vm.createContext(gpu);vm.runInContext(fs.readFileSync('dist/gpu3d.js','utf8'),gpu);
 const drawn=gpu.CityGPU.MAP;
 assert.equal(drawn.size,same.SIZE);
 assert.equal(JSON.stringify(drawn.island),JSON.stringify(same.ISLAND),'Drawn island matches the solid ground');
 for(const k of ['y','from','to'])assert.equal(drawn.bridge[k],same.BRIDGE[k],'Drawn bridge matches the solid deck');
 vm.runInContext(`{
  const c=newCar(1080,1260,0,'red');
  for(let x=2200;x<=3600;x+=10)for(const d of [-40,0,40])assert(!vehiclePointBlocked(c,x,2160+d),'The bridge can be crossed at '+x);
  assert(vehiclePointBlocked(c,2800,2260)&&vehiclePointBlocked(c,2800,2060),'No driving on the sea');
  for(const [x,y] of [[3600,1800],[3960,2160],[4320,2520],[1080,4320],[360,5040],[2160,3960]])assert(!vehiclePointBlocked(c,x,y));
  const route=RoadRouter.route({x:1080,y:1260},{x:3960,y:2520},outsideBlocked).points;
  assert(route&&route.length>2,'GPS finds the island');
  let crossed=false;for(let i=1;i<route.length;i++)if(Math.min(route[i-1].x,route[i].x)<2400&&Math.max(route[i-1].x,route[i].x)>3300)crossed=Math.abs(route[i].y-2160)<8;
  assert(crossed,'GPS leads over the bridge');
  assert(RoadRouter.route({x:1080,y:1260},{x:720,y:4860},outsideBlocked).points.length>2,'GPS finds the harbour');
  const began=Date.now();for(let i=0;i<40;i++)RoadRouter.route({x:1080+i,y:1260},{x:720,y:4860},outsideBlocked,buildingsKey());console.log('Route: '+((Date.now()-began)/40).toFixed(2)+' ms');
  assert(JSON.stringify(RoadRouter.route({x:1080,y:1260},{x:3960,y:2520},outsideBlocked,buildingsKey()))===JSON.stringify(RoadRouter.route({x:1080,y:1260},{x:3960,y:2520},outsideBlocked)),'The kept grid finds the same way');
  const overlap=(a,b)=>a.x<b.x+b.w&&a.x+a.w>b.x&&a.y<b.y+b.h&&a.y+a.h>b.y,town=buildings.filter(b=>b.y>3600||b.x>3400);
  assert(town.length>80);
  for(let i=0;i<town.length;i++)for(let j=i+1;j<town.length;j++)assert(!overlap(town[i],town[j]),'New houses do not intersect');
  for(const b of town)for(let u=0;u<=1;u+=.25)for(const y of [b.y,b.y+b.h])assert(!onRoad(b.x+b.w*u,y)||b.x>3400,'Roads stay free');
  for(let i=0;i<4000;i++){const x=(i*7919)%5400,y=(i*104729)%5400;if(x<4480)assert(insideBuilding(x,y,8)===buildings.some(b=>x>b.x-8&&x<b.x+b.w+8&&y>b.y-8&&y<b.y+b.h+8),'Cell lookup equals the full search')}
 }`,box);
 vm.runInContext(`{
  $('play').onclick();paused=false;
  const over=()=>cars.filter(c=>c.ai&&c.x>2300).length,town=people.filter(p=>p.x>3400);
  assert(over()>=8&&town.length>=10,'The new island is inhabited');
  for(let i=0;i<60*40;i++)update(1/60);
  assert(over()>=3,'Traffic still uses the bridge');
  for(const c of cars)if(c.ai&&c.x>2300)assert(!vehiclePointBlocked(c,c.x,c.y),'Nobody drives in the sea');
  for(const p of town)assert(p.x>3300&&!insideBuilding(p.x,p.y,3),'Residents stay on the island');
  const stuck=cars.filter(c=>c.ai&&c.x>2300&&Math.abs(c.speed)<1).length;assert(stuck<=over()/2,'Traffic keeps moving: '+stuck+'/'+over());
 }`,box);
 console.log('PASS: bridge, island, harbour, GPS and fast building lookup');
}
// The city ends at the sea wall, towers can be flown over and the dead stay down.
{
 vm.runInContext(`{
  const c=newCar(1080,1260,0,'red');
  for(let n=0;n<16;n++)for(const d of [-40,0,40])assert(!vehiclePointBlocked(c,-60,n*360+d),'The outermost street is open up to the wall');
  for(const [x,y] of [[-100,1260],[1080,-100],[1080,SIZE+100]])assert(vehiclePointBlocked(c,x,y)&&footBarrier(x,y),'Nobody leaves the city through the wall');
  const tower=buildings.reduce((a,b)=>b.height>a.height?b:a),x=tower.x+tower.w/2,y=tower.y+tower.h/2;
  const heli={...newCar(x,y,0,'red'),vehicleType:'helicopter'};
  assert(roofAt(tower,x,y)>0&&roofAt(tower,x,y)+4<CEILING,'The tallest roof is below the flight ceiling');
  assert(!vehiclePointBlocked({...heli,altitude:CEILING},x,y),'Helicopters cross the tallest tower');
  assert(vehiclePointBlocked({...heli,altitude:20},x,y),'Towers stay solid below the roof');
  const p=people.find(p=>!p.remote&&p.x<2200);player.x=p.x+60;player.y=p.y;p.hp=0;fallDead(p);assert(fallAmount(p)<1,'Falling takes a moment');
  for(let i=0;i<60*10;i++)update(1/60);
  assert(p.diedAt!==undefined&&fallAmount(p)===1,'The dead stay on the ground');
 }`,box);
 console.log('PASS: sea wall, flight over towers and staying down');
}
