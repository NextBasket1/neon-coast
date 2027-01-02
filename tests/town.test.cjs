const fs=require('fs'),vm=require('vm'),assert=require('assert'),P=require(process.cwd()+'/dist/physics.js');
const els={};const paint=new Proxy({createLinearGradient:()=>({addColorStop(){}}),createRadialGradient:()=>({addColorStop(){}})}, {get:(o,k)=>o[k]||(o[k]=()=>{})});function el(id){return els[id]||(els[id]={style:{},classList:{add(){},remove(){},toggle(){}},getContext:()=>paint,querySelector:()=>({style:{}}),showModal(){this.open=true},close(){this.open=false},setPointerCapture(){},listeners:{},addEventListener(n,f){this.listeners[n]=f}})}const events={};const box={document:{body:el('body'),getElementById:el,addEventListener:(n,f)=>events[n]=f},innerWidth:800,innerHeight:400,devicePixelRatio:1,addEventListener:(n,f)=>events[n]=f,requestAnimationFrame:()=>{},localStorage:{getItem:()=>null,setItem(){}},console,assert,Math,Date,window:{},VehiclePhysics:P,Shore:require(process.cwd()+'/dist/shore.js'),Cologne:require(process.cwd()+'/dist/cologne.js'),Lippe:require(process.cwd()+'/dist/lippe.js'),Lippe3D:require(process.cwd()+'/dist/lippe3d.js'),City3D:globalThis.City3D=require(process.cwd()+'/dist/view3d.js'),CityPeople:require(process.cwd()+'/dist/people3d.js'),RoadRouter:require(process.cwd()+'/dist/routing.js')};vm.createContext(box);vm.runInContext(fs.readFileSync('dist/game.js','utf8'),box);vm.runInContext(fs.readFileSync('dist/features.js','utf8'),box);vm.runInContext(fs.readFileSync('dist/police.js','utf8'),box);vm.runInContext(fs.readFileSync('dist/navigation.js','utf8'),box);vm.runInContext(fs.readFileSync('dist/mobility.js','utf8'),box);vm.runInContext(fs.readFileSync('dist/spectator.js','utf8'),box);vm.runInContext(fs.readFileSync('dist/experience.js','utf8'),box);vm.runInContext(fs.readFileSync('dist/town.js','utf8'),box);vm.runInContext(fs.readFileSync('dist/jobs.js','utf8'),box);vm.runInContext('initProperties()',box);
// Bad Lippspringe: real streets and houses, solid walls, doors, shops, traffic and people.
{
 const L=require(process.cwd()+'/dist/lippe.js'),L3=require(process.cwd()+'/dist/lippe3d.js'),S=require(process.cwd()+'/dist/shore.js');
 assert(L.houses.length>2400&&L.roads.length>1000,'The whole centre is there');
 const far=Math.max(...L.nodes.filter(n=>n.out.every(e=>!e.r.link)).map(n=>Math.hypot(n.x-L.C.x,n.y-L.C.y)));assert(Math.abs(far/12.3-700)<8,'The radius is 700 m: '+far/12.3);
 for(const h of L.houses)for(const p of h.parts)for(const q of p.polys)for(const v of q)assert(S.sea(v[0],v[1])<-100,'Every house stands on dry land');
 for(const r of L.roads)for(const [x,y] of r.pts)assert(S.sea(x,y)<-10,'Every street stays on the island');
 assert(!L.names.some(n=>/\d|GmbH|Praxis|Dr\.|Inh\./.test(n)),'No house numbers and no private names');
 const names=L.marks.map(h=>h.name);for(const n of ['Rathaus Bad Lippspringe','Burg Lippspringe','St. Martin Kirche','Kongresshaus'])assert(names.includes(n),n);
 // The grid of walls answers like a search through all of them.
 const all=L.houses.flatMap(h=>h.parts).filter(p=>!p.open&&p.house.kind!==2);
 for(let i=0;i<1500;i++){const x=4500+(i*7919)%15500,y=-2500+(i*104729)%16000;assert.equal(L.solid(x,y,0),all.some(p=>x>=p.x0&&x<=p.x1&&y>=p.y0&&y<=p.y1&&p.polys.some(q=>L.inPoly(x,y,q))),'Solid at '+x+','+y)}
 // A house wall stops views and shots, the open market place does not.
 const h=L.marks.find(h=>h.name.startsWith('Rathaus')),d=L.door(h);assert(L.ray(d.x,d.y,-d.nx*40,-d.ny*40)<1&&L.ray(d.x,d.y,d.nx*10,d.ny*10)===Infinity,'Walls stop shots');
 const open=L.streets.filter(e=>{const a=L.nodes[e.a],b=L.nodes[e.b];for(let u=0;u<=1;u+=.1)if(L.solid(a.x+(b.x-a.x)*u,a.y+(b.y-a.y)*u,10))return false;return true}).length;assert.equal(open,L.streets.length,'Houses keep clear of every street');
 // Every surface and every house can be drawn.
 let count=0;const face=(o,p,c,m=0,l=1,n=null)=>{for(const q of [...p,...(n||[])])assert(q.length>=3&&q.every(Number.isFinite),'Finite corner');count++},kit={face,box(){},pipe(){}},o={length:0};
 for(const _ of L3.surfaces(o,kit,()=>{}));for(const key of L3.squares.keys())for(const _ of L3.square(o,kit,...key.split(':').map(Number)));assert(count>150000);
 assert.equal(L3.triangles([[0,0],[10,0],[10,10],[5,2],[0,10]]).length,3,'Concave shapes are split');
 vm.runInContext(`{
  $('play').onclick();paused=false;driving=false;interior=null;heat=0;cops.length=0;mission=null;const go=(x,y)=>{player.x=x;player.y=y;player.altitude=0;health=100};
  go(12470,5560);assert(!blocked(player.x,player.y,8));update(1/60);
  const town=()=>cars.filter(c=>c.town),walkers=()=>people.filter(p=>p.walk);
  assert(town().length>20&&walkers().length>25,'The town wakes up: '+town().length+'/'+walkers().length);
  // Nobody has a twin nearby.
  const faces=new Set(walkers().map(CityPeople.kindOf));assert(faces.size>=12,'Many figures in town: '+faces.size);assert.equal(new Set(walkers().map(p=>p.look)).size,walkers().length);
  const twins=walkers().filter(p=>walkers().some(q=>q!==p&&distance(p,q)<150&&CityPeople.kindOf(p)===CityPeople.kindOf(q))).length;assert(twins<=walkers().length*.15,'Hardly any twins side by side: '+twins);
  const from=new Map(town().map(c=>[c,[c.x,c.y]]));let off=0,seen=0,wet=0;
  for(let i=0;i<60*30;i++){health=100;heat=0;if(i%30===0)for(const c of town())if(distance(c,player)<1900){seen++;const r=Lippe.roadAt(c.x,c.y,6);if(!r||!r.r.drive)off++}update(1/60)}
  assert(off/seen<.03,'Cars keep to the streets: '+off+'/'+seen);
  for(const c of town())assert(!vehiclePointBlocked(c,c.x,c.y),'No car in a house');
  const moving=town().filter(c=>Math.abs(c.speed)>5).length;assert(moving>town().length*.7,'Traffic flows: '+moving+'/'+town().length);
  for(const p of walkers())assert(!insideBuilding(p.x,p.y,3),'People stay outside');
  const near=walkers().filter(p=>{const q=Lippe.nearEdges(p.x,p.y,120)[0];return q}).length;assert(near>walkers().length*.8,'People follow the streets');
  // Shops: the sign outside, the name on the button and the room inside belong together.
  let shops=0;for(const h of Lippe.houses.filter(h=>h.trade)){const d=Lippe.door(h);if(!d)continue;go(d.x,d.y);const found=nearestDoor();assert(found,'A door is found');if(found.town!==h)continue;shops++;const k=City3D.shopOf(Town.model(h));assert.equal(Town.inside(h).room,City3D.shops[k].room)}
  assert(shops>60,'Shops are open: '+shops);
  const bakery=Lippe.houses.find(h=>h.trade===1&&Lippe.door(h)),d=Lippe.door(bakery);go(d.x,d.y);useDoor();assert(interior,'The bakery can be entered');leaveRoom();assert(!interior&&distance(player,d)<5&&!blocked(player.x,player.y,7));
  // Police come by street and the helicopter stays above the roofs.
  go(12470,5560);const patrol=createPatrol(player);assert(patrol&&Lippe.roadAt(patrol.x,patrol.y)?.r.drive,'A patrol car starts on a street');
  const church=Lippe.marks.find(h=>h.name.startsWith('St. Martin'));let high=0,at=null;for(let x=church.x0;x<church.x1;x+=6)for(let y=church.y0;y<church.y1;y+=6){const r=Lippe.roof(x,y);if(r>high){high=r;at=[x,y]}}
  assert(high>200&&vehiclePointBlocked({altitude:high-20},...at)&&!vehiclePointBlocked({altitude:high+30},...at),'Towers are solid up to their top');
  assert(waterDepth(14230,6800)>=0&&[0,1].includes(Math.ceil(waterDepth(12500,5536))),'Water has a depth');
  const pond=Lippe.areas.filter(a=>a.kind===1).sort((a,b)=>(b.x1-b.x0)*(b.y1-b.y0)-(a.x1-a.x0)*(a.y1-a.y0))[0];let deep=0;for(let x=pond.x0;x<pond.x1;x+=8)for(let y=pond.y0;y<pond.y1;y+=8)deep=Math.max(deep,waterDepth(x,y));assert(deep>.9,'One can swim in the pond');
  const t=Date.now();let found=0;for(const h of Lippe.marks){const d=Lippe.door(h);if(d&&RoadRouter.route({x:1080,y:1260},d,outsideBlocked,buildingsKey()))found++}assert(found>=10,'GPS reaches the landmarks: '+found);assert((Date.now()-t)/found<60);
  go(1080,1260);update(1/60);assert(!town().length&&!walkers().length,'The town rests when nobody is there');
 }`,box);
 // Colours, trees and ground come from the aerial photo, names stand on posts beside the street.
 const roofs=L.houses.flatMap(h=>h.parts.flatMap(p=>p.polys));assert(roofs.filter(q=>q.color).length>roofs.length*.9,'Nearly every roof has its real colour');
 assert(roofs.every(q=>!q.color||q.color.every(n=>n>=0&&n<=1)));assert(L.houses.filter(h=>h.wall).length>380,'Known walls keep their colour');
 const trees=L.spots.filter(p=>p.size);assert(trees.length>3000);for(const p of trees)assert(Math.hypot(p.x-L.C.x,p.y-L.C.y)<=L.R+5&&!L.solid(p.x,p.y,6)&&!L.roadAt(p.x,p.y,0)?.r.drive,'Trees stand free');
 const jpg=fs.readFileSync('dist/town/ground.jpg');assert(jpg[0]===255&&jpg[1]===216&&jpg.length>3e5&&jpg.length<1.5e6&&L.GROUND.size>17000);
 assert(L.streetNames.length*48<=4096&&L.posts.length>80,'Every street name fits on the sign texture');
 for(const p of L.posts){assert(!L.solid(p.x,p.y,4)&&!L.roadAt(p.x,p.y,0),'Posts stand beside the street');assert.equal(p.plates.length,2);for(const t of p.plates){assert.equal(L.streetNames[t.row],t.name);assert(L.nearEdges(p.x,p.y,240).some(q=>q.e.r.name===t.name),t.name)}}
 assert(!JSON.stringify(require(process.cwd()+'/dist/lippspringe-colors.js')).match(/stra(ß|ss)e/i),'No address in the colour data');
 console.log('PASS: Bad Lippspringe with real streets, houses, shops, traffic, police and GPS');
}
