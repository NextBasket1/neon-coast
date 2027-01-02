// Suspension, crash damage and particles.
const assert=require('assert'),fs=require('fs');
globalThis.VehiclePhysics=require(process.cwd()+'/dist/physics.js');
const Rig=globalThis.CarRig=require(process.cwd()+'/dist/rig.js'),Fx=require(process.cwd()+'/dist/effects.js');
const make=(o={})=>({x:0,y:0,a:0,speed:0,vehicleType:'car',model:'sedan',hp:100,slideX:0,slideY:0,...o});
const run=(c,t,move=()=>{},ground,steer)=>{for(let i=0;i<t/.008;i++){move(c,.008);Rig.step(c,.008,ground,steer)}return c.rig};
{
 const still=run(make(),2);for(const k of ['h','p','r'])assert(Math.abs(still[k])<.01,'A parked car stands level');
 const gas=run(make(),.4,(c,dt)=>{c.speed+=155*dt});assert(gas.p>.01,'The nose lifts when accelerating');
 const stop=run(make({speed:220}),.4,(c,dt)=>{c.speed-=210*dt});assert(stop.p<-.01,'The nose dives when braking');
 const bend=model=>run(make({speed:190,model}),.8,(c,dt)=>{c.a+=1.8*dt},undefined,1);
 const sedan=bend('sedan'),suv=bend('suv'),sport=bend('sport');
 assert(sedan.r>.02&&suv.r>sedan.r&&sport.r<sedan.r,'The body leans out of the bend, a tall car most');assert(sedan.steer>.1,'Front wheels steer');
 assert(run(make({speed:190}),.8,(c,dt)=>{c.a-=1.8*dt}).r<-.02,'And to the other side');
 const kerb=run(make(),2,()=>{},(x,y)=>y>0?1:0);assert(kerb.w[1]>.9&&kerb.w[3]>.9&&kerb.w[0]<.1&&kerb.r>.03,'Two wheels on the kerb');
 const wild=make({speed:300});for(let i=0;i<4000;i++){Rig.kick(wild,(i*7%11)-5,(i%5-2)*.4,(i%7-3)*.4);wild.a+=.03*Math.sin(i);Rig.step(wild,.008,(x,y)=>Math.sin(i)>0?1:0);for(const k of ['h','p','r'])assert(Number.isFinite(wild.rig[k]))}
 assert(Math.abs(wild.rig.h)<3&&Math.abs(wild.rig.p)<.16&&Math.abs(wild.rig.r)<.2,'Bump stops hold');
 const calm=run(wild,4,c=>{c.speed=0});assert(Math.abs(calm.r)<.01,'The car comes to rest');
 const bike=make({vehicleType:'motorcycle'});Rig.step(bike,.008);assert(!bike.rig,'Only cars have this suspension');
 console.log('PASS suspension leans, dives, climbs kerbs and settles');
}
{
 const dents=(x,y,v=200,a=0)=>{const c=make({a});Rig.hit(c,x,y,v);return c.dents};
 let d=dents(24,-9);assert(d[0]>d[1]&&d[1]>0&&!d[2]&&!d[3],'Front left');
 d=dents(24,9);assert(d[1]>d[0],'Front right');d=dents(-24,0);assert(d[2]>.1&&Math.abs(d[2]-d[3])<1e-9&&!d[0],'Rear');
 d=dents(0,-12);assert(d[4]>.1&&!d[5]&&!d[0],'Left side');d=dents(0,24,200,Math.PI/2);assert(d[0]>.1&&Math.abs(d[0]-d[1])<1e-9,'Turned car, front');
 const c=make();assert.equal(Rig.hit(c,24,0,15),0);assert(!c.dents,'A gentle touch leaves no dent');
 const soft=make(),hard=make();Rig.hit(soft,24,0,60);Rig.hit(hard,24,0,220);assert(hard.dents[0]>soft.dents[0]*2);
 for(let i=0;i<40;i++)Rig.hit(c,24,i%2?9:-9,300);assert(c.dents.every(v=>v>=0&&v<=1)&&Rig.engine(c)>.9);
 assert(Rig.row(c).length===16&&Rig.row(c).every(Number.isFinite)&&Rig.row(make()).slice(0,14).every(v=>v===0));
 assert(Rig.engine(make({hp:20}))>.7,'Bullets hurt the engine, too');c.hp=5;Rig.repair(c);assert(!c.dents&&c.hp===100&&Rig.engine(c)===0);
 console.log('PASS dents appear where the car was hit, add up and can be repaired');
}
{
 Fx.setDetail(1,false);
 Fx.crash(0,0,.7,'#2f6f9f');assert(Fx.list.length>40&&new Set(Fx.list.map(p=>p.kind)).size>=3,'Sparks, splinters and smoke');
 const rows=Fx.rows({x:-60,y:0,yaw:0});assert(rows.length>0&&rows.length%16===0&&rows.every(Number.isFinite));
 for(let i=16;i<rows.length;i+=16)assert(rows[i]<=rows[i-16]+1e-3,'Farthest first');
 assert.equal(Fx.rows({x:-60,y:0,yaw:0,inside:true}).length,0,'The street stays outside');
 for(let i=0;i<300;i++){Fx.tick(.02,()=>1);assert(Fx.list.every(p=>p.kind!==3||p.z>=1),'Splinters stay on the ground')}
 assert.equal(Fx.list.length,0,'Everything fades away');
 for(let i=0;i<3000;i++)Fx.sparks(0,0,5,5);assert(Fx.list.length<=420);Fx.setDetail(.58,true);Fx.list.length=0;for(let i=0;i<900;i++)Fx.smoke(0,0,5,5);assert(Fx.list.length<=90,'Fewer on a phone with low graphics');
 Fx.list.length=0;Fx.setDetail(1,false);const c=make({speed:150});
 const kinds=o=>{Fx.list.length=0;for(let i=0;i<30;i++)Fx.car(c,.05,o);return Fx.list.length};
 assert(!kinds({})&&kinds({brake:true})&&kinds({boost:true})&&kinds({wet:.9})&&kinds({soil:[1,1,1]}),'Each trail has its cause');
 c.hp=0;assert(kinds({})&&Fx.list.some(p=>p.kind===2),'A wreck smokes and burns');Fx.list.length=0;
 assert(!/[^.\w]rand\(/.test(fs.readFileSync('dist/effects.js','utf8')),'Particles never touch the seeded numbers');
 console.log('PASS particles have a cause, a limit and an end');
}
{
 // The same scripts in the running game: a crash must reach both cars.
 const game=fs.readFileSync('dist/game.js','utf8'),gpu=fs.readFileSync('dist/gpu3d.js','utf8');
 assert(/crash\(a,at\.x/.test(game)&&/crash\(b,at\.x/.test(game)&&game.includes('wallCrash(car,nx,ny'));
 const V=require(process.cwd()+'/dist/view3d.js'),mesh=V.carMesh({model:'sedan',color:'#336699'},'high'),wheels=mesh.filter(f=>f.wheel);
 assert(wheels.length>100&&wheels.some(f=>f.axle)&&mesh.filter(f=>f.axle).every(f=>f.wheel),'Wheels hang on the suspension');
 assert(wheels.every(f=>f.pts.every(p=>Math.abs(Math.abs(p[0])-15)<5.2&&Math.abs(p[1])>7)),'And nothing else does');
 assert(gpu.includes('ROW=28')&&gpu.includes('SLOTS=[4,5,6,10,11,12,13]'));
 console.log('PASS crashes reach both cars and wheels move on their own');
}
