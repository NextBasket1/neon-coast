/* Life in Bad Lippspringe: cars that follow the real streets, people on the pavements,
   front doors and the patrol cars' starting points. Only busy while the player is near. */
const Town=(()=>{
 const L=Lippe,fleet=[],folk=[],CARS=28,FOLK=44;
 let awake=false,seed=90210,nextCheck=0,doorAt='',doorList=[];
 const rnd=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
 const other=(e,n)=>e.a===n?e.b:e.a;
 const lane=e=>Math.min(21,e.r.half*.5);
 // The next street at a junction: mostly straight on, back only at a dead end.
 function choose(node,from,guest=false){
  const N=L.nodes[node],F=L.nodes[other(from,node)],a=Math.atan2(N.y-F.y,N.x-F.x),list=N.out.filter(e=>e!==from&&e.r.drive&&(guest||!e.r.link));
  if(!list.length)return from;
  const score=list.map(e=>{const T=L.nodes[other(e,node)],turn=Math.abs(angle(Math.atan2(T.y-N.y,T.x-N.x)-a));return turn>2.7?.02:(1.15-turn*.25)*(e.r.half>34?1.4:1)});
  let pick=rnd()*score.reduce((x,y)=>x+y,0);for(let i=0;i<list.length;i++)if((pick-=score[i])<=0)return list[i];return list[0];
 }
 // Two points per street piece, on the right-hand lane and clear of the corners.
 function points(e,to){
  const A=L.nodes[other(e,to)],B=L.nodes[to],ux=(B.x-A.x)/e.l,uy=(B.y-A.y)/e.l,o=lane(e),cut=Math.min(e.l*.35,26),at=u=>({x:A.x+ux*u-uy*o,y:A.y+uy*u+ux*o});
  return e.l<30?[at(e.l/2)]:[at(cut),at(e.l-cut)];
 }
 // Between two streets the lane is a curve, so nobody turns on the spot.
 function extend(g){
  while(g.path.length<8){
   const to=g.to,from=g.e,N=L.nodes[to],A=L.nodes[other(from,to)],e=choose(to,from,g.guest),B=L.nodes[other(e,to)],ux=(N.x-A.x)/from.l,uy=(N.y-A.y)/from.l,vx=(B.x-N.x)/e.l,vy=(B.y-N.y)/e.l,turn=Math.abs(angle(Math.atan2(vy,vx)-Math.atan2(uy,ux))),next=points(e,other(e,to)),p=g.path.at(-1),q=next[0];
   if(p&&turn>.3&&turn<2.6){
    // Where the two lanes meet.
    const cross=ux*vy-uy*vx,t=((q.x-p.x)*vy-(q.y-p.y)*vx)/cross,c=t>0&&t<90?{x:p.x+ux*t,y:p.y+uy*t}:{x:(p.x+q.x)/2,y:(p.y+q.y)/2};
    for(const s of [.25,.5,.75])g.path.push({x:(1-s)*(1-s)*p.x+2*s*(1-s)*c.x+s*s*q.x,y:(1-s)*(1-s)*p.y+2*s*(1-s)*c.y+s*s*q.y});
   }
   g.e=e;g.to=other(e,to);g.path.push(...next);
  }
 }
 function start(c,e,to,share,guest=false){
  const g={e,to,path:[],stuck:0,guest},A=L.nodes[other(e,to)],B=L.nodes[to],ux=(B.x-A.x)/e.l,uy=(B.y-A.y)/e.l,o=lane(e);
  c.x=A.x+ux*e.l*share-uy*o;c.y=A.y+uy*e.l*share+ux*o;c.a=Math.atan2(uy,ux);g.path.push({x:A.x+ux*e.l-uy*o-ux*Math.min(20,e.l*.2),y:A.y+uy*e.l+ux*o-uy*Math.min(20,e.l*.2)});extend(g);
  c.town=g;c.laneAngle=NaN;c.dir='t';c.ai=true;c.omega=c.slideX=c.slideY=0;c.speed=c.cruise*.7;
 }
 // A street point near the player, but not right in front of the camera.
 function spot(p,min,max){for(let i=0;i<60;i++){const q=L.streetPoint(rnd()),d=q&&Math.hypot(q.x-p.x,q.y-p.y);if(q&&d>min&&d<max)return q}return null}
 function place(c,p,min,max){
  const q=spot(p,min,max);if(!q||q.e.r.link)return false;const old={x:c.x,y:c.y,a:c.a,town:c.town};start(c,q.e,rnd()<.5?q.e.a:q.e.b,.15+.7*rnd());
  if(vehicleBlocked(c,c.x,c.y)||[...cars,...cops].some(b=>b!==c&&Math.abs(b.x-c.x)<90&&Math.abs(b.y-c.y)<90)){Object.assign(c,old);return false}
  c.hp=100;c.empty=false;if(typeof CarRig!=='undefined')CarRig.repair(c);return true;
 }
 // Cars from the bridge take the country road. Towards the city they go back to the grid.
 function enter(c){const e=L.nodes[L.gate].out.filter(e=>e.r.drive).sort((a,b)=>L.nodes[other(b,L.gate)].x-L.nodes[other(a,L.gate)].x)[0],keep={x:c.x,y:c.y,a:c.a,speed:c.speed};start(c,e,other(e,L.gate),.1,true);Object.assign(c,keep)}
 // Cars from the city belong to the bridge. Far from the player they return to it.
 function home(c){for(let x=3440;x>2300;x-=70)if(![...cars,...cops].some(b=>b!==c&&Math.abs(b.x-x)<62&&Math.abs(b.y-BRIDGE.y+30)<30)){leave(c);c.x=x;c.speed=c.cruise;c.slideX=c.slideY=c.omega=0;return}leave(c);c.x=2300}
 function leave(c){c.town=null;c.dir='h';c.laneAngle=Math.PI;c.y=BRIDGE.y-30;c.a=Math.PI}
 // Speed wanted by the road ahead, and the wheel turned towards the lane.
 function drive(c,dt){
  const g=c.town;let p=g.path[0];
  while(g.path.length>1){const q=g.path[1],d=Math.hypot(p.x-c.x,p.y-c.y),behind=(p.x-c.x)*(q.x-p.x)+(p.y-c.y)*(q.y-p.y)<0;if(d<13||behind&&d<70){g.path.shift();p=g.path[0]}else break}
  if(c.x<3560&&Math.cos(c.a)<-.8&&Math.abs(c.y-BRIDGE.y)<60){leave(c);return c.cruise}
  extend(g);
  const q=g.path[1],d=Math.hypot(p.x-c.x,p.y-c.y),ahead=clamp(1-d/42,0,1)*.5,tx=p.x+(q.x-p.x)*ahead,ty=p.y+(q.y-p.y)*ahead,turn=angle(Math.atan2(ty-c.y,tx-c.x)-c.a),bend=Math.abs(angle(Math.atan2(q.y-p.y,q.x-p.x)-c.a));
  const rate=clamp(turn*3.2,-1.7,1.7)*clamp(Math.abs(c.speed)/22,0,1),a=c.a+rate*dt;if(!vehicleBlocked(c,c.x,c.y,a))c.a=a;
  return Math.max(16,Math.min(c.cruise,c.cruise*(1.12-Math.abs(turn)*.75),d<90?c.cruise*(1.1-bend*.55):Infinity));
 }
 // Everybody gets a face of their own: the figures of the nearest ten people are out.
 const SHIRTS=['#f2efe6','#5f9ea8','#e5a89d','#e6b46f','#9f9fcd','#c8595a','#47566b','#8c3a33','#3f4b57','#7d9a6b','#c9a24e'];let faces=0;
 function newFace(p){
  const near=folk.filter(q=>q!==p&&q.look!==undefined&&people.includes(q)).sort((a,b)=>Math.hypot(a.x-p.x,a.y-p.y)-Math.hypot(b.x-p.x,b.y-p.y)).slice(0,10);
  faces++;p.look=CityPeople.lookFor(500+faces*37,new Set(near.map(CityPeople.kindOf)));p.color=SHIRTS[faces*7%11];p.bag=faces%5===2;
 }
 function newFolk(p,to){
  for(let i=0;i<30;i++){
   const q=spot(to,i?260:420,1150);if(!q)return false;const side=rnd()<.5?-1:1,o=q.e.r.half+12,x=q.x-Math.sin(q.a)*o*side,y=q.y+Math.cos(q.a)*o*side;
   if(blocked(x,y,8)||waterDepth(x,y)>0)continue;
   Object.assign(p,{x,y,a:q.a,goalA:q.a,hp:100,downUntil:0,downAt:undefined,diedAt:undefined,rescued:false,noHelp:false,angryUntil:0,fleeUntil:0,hitUntil:0,nextHit:0,altitude:0,knockX:0,knockY:0,knockV:0,t:3,v:0,phone:null,restUntil:0,walk:{e:q.e,to:rnd()<.5?q.e.a:q.e.b,side}});newFace(p);return true;
  }
  return false;
 }
 // Direction along the pavement; at the corner somebody goes on into another street.
 function way(p){
  const w=p.walk;if(!w)return null;let A=L.nodes[other(w.e,w.to)],B=L.nodes[w.to];
  let ux=(B.x-A.x)/w.e.l,uy=(B.y-A.y)/w.e.l,u=(p.x-A.x)*ux+(p.y-A.y)*uy;
  if(u>w.e.l-10){const list=B.out.filter(e=>e!==w.e&&(e.r.kind<8||e.r.kind===10)&&e.free),e=list.length?list[Math.floor(rnd()*list.length)]:w.e;w.to=other(e,w.to);w.e=e;A=L.nodes[other(e,w.to)];B=L.nodes[w.to];ux=(B.x-A.x)/e.l;uy=(B.y-A.y)/e.l;u=(p.x-A.x)*ux+(p.y-A.y)*uy}
  const o=(w.e.r.drive?w.e.r.half+12:Math.min(8,w.e.r.half*.5))*w.side,f=Math.min(w.e.l,Math.max(0,u)+46);
  return Math.atan2(A.y+uy*f+ux*o-p.y,A.x+ux*f-uy*o-p.x);
 }
 function wake(p){
  awake=true;const colors=['#c1ccdf','#8d9aa5','#2f3a45','#d9d6cc','#a33b32','#3f5f86','#6d7a5c','#e7e1d6'];
  while(fleet.length<CARS){const i=fleet.length,c=newCar(0,0,0,colors[i%8],true);c.model=['compact','sedan','suv','compact','sedan','sport'][i%6];c.cruise=44+rnd()*26;fleet.push(c)}
  while(folk.length<FOLK){const i=folk.length;folk.push({shy:i%3===0,pace:11+i%8,x:0,y:0,a:0,t:3,hp:100})}
  for(const c of fleet)if(!cars.includes(c)){for(let i=0;i<12;i++)if(place(c,p,160,1700)){cars.push(c);break}}
  for(const q of folk)if(!people.includes(q)&&newFolk(q,p))people.push(q);
 }
 function sleep(){
  awake=false;for(const c of cars)if(c.town?.guest&&c.ai&&c!==car)home(c);
  for(const c of fleet)if(c!==car){const i=cars.indexOf(c);if(i>=0)cars.splice(i,1)}
  for(const p of folk){if(typeof conversation!=='undefined'&&conversation?.pair.includes(p))endMeeting();const i=people.indexOf(p);if(i>=0)people.splice(i,1)}
 }
 function tick(dt,p){
  // The bridge feeds the town even when nobody watches: such cars simply turn round.
  if(!awake&&p.x<2700)return;
  if(awake&&p.x<2300){sleep();return}
  if(clock<nextCheck&&awake)return;nextCheck=clock+.5;
  const base=p.x<5200?{x:5200,y:2400}:p;if(!awake||fleet.length<CARS||fleet.some(c=>!cars.includes(c)))wake(base);
  for(const c of cars)if(c.town?.guest&&c.ai&&c!==car){c.town.stuck=Math.abs(c.speed)<4?c.town.stuck+.5:0;const d=Math.hypot(c.x-p.x,c.y-p.y);if(d>1900||c.town.stuck>12&&d>300)home(c)}
  for(let i=fleet.length-1;i>=0;i--)if(fleet[i]===car||fleet[i].town===undefined)fleet.splice(i,1);
  for(const c of fleet){
   if(!c.ai||!c.town){if(Math.hypot(c.x-p.x,c.y-p.y)>1200&&c.hp<=0){place(c,base,700,1700)}continue}
   c.town.stuck=Math.abs(c.speed)<4?c.town.stuck+.5:0;const d=Math.hypot(c.x-p.x,c.y-p.y);
   if(d>2000||c.town.stuck>(d>500?6:25)&&d>140)for(let i=0;i<5;i++)if(place(c,base,750,1700))break;
  }
  for(const q of folk)if(people.includes(q)&&Math.hypot(q.x-p.x,q.y-p.y)>1400)newFolk(q,base);
 }
 // The nearest front door of a town house, with the same fields as the doors in the city.
 function door(p){
  const key=Math.round(p.x/6)+':'+Math.round(p.y/6);if(key!==doorAt){doorAt=key;doorList=L.doorsNear(p.x,p.y)}
  let best=null;for(const d of doorList){const n=distance(d,p);if(n<46&&(!best||n<best.distance))best={x:d.x,y:d.y,distance:n,index:-1,town:d.house}}
  if(best)best.name=inside(best.town).name;return best;
 }
 const model=h=>({town:h,x:h.x0,y:h.y0,w:h.x1-h.x0,h:h.y1-h.y0,height:h.top});
 // What is behind the door: the shop on the sign, a public building or a home.
 function inside(h){
  const k=City3D.shopOf({town:h});if(k>=0)return {room:City3D.shops[k].room,name:h.name||City3D.shops[k].name};
  if(h.name)return {room:/Klinik|Institut/.test(h.name)?6:/halle/i.test(h.name)?5:4,name:h.name};
  return h.kind===4?{room:4,name:'Büro'}:h.id%2?{room:0,name:'Wohnzimmer'}:{room:2,name:'Wohnung'};
 }
 function patrol(target,flip){
  for(let i=0;i<240;i++){const q=L.streetPoint((i*.618+clock*.013+(flip?.5:0))%1+0),d=Math.hypot(q.x-target.x,q.y-target.y);if(d<330||d>900)continue;const c=newCar(q.x-Math.sin(q.a)*lane(q.e),q.y+Math.cos(q.a)*lane(q.e),q.a,'#e2edf0');if(!vehicleBlocked(c,c.x,c.y)&&![...cars,...cops].some(b=>VehiclePhysics.contact(c,b)))return c}
  // Few streets lie near the edge of town, so look along those close by.
  for(const q of L.nearEdges(target.x,target.y,900,e=>e.r.drive)){if(q.d<250)for(const n of [q.e.a,q.e.b]){const N=L.nodes[n];if(Math.hypot(N.x-target.x,N.y-target.y)<260)continue;const c=newCar(N.x,N.y,Math.atan2(target.y-N.y,target.x-N.x),'#e2edf0');if(!vehicleBlocked(c,c.x,c.y)&&![...cars,...cops].some(b=>VehiclePhysics.contact(c,b)))return c}}
  return null;
 }
 const spotOf=name=>{const h=L.marks.find(h=>h.name.includes(name)&&L.door(h)),d=h&&L.door(h);return d?{x:d.x+d.nx*6,y:d.y+d.ny*6,name:h.name}:null};
 return {tick,drive,enter,way,door,inside,model,patrol,spotOf,newFolk,fleet,folk,sleep,get awake(){return awake}};
})();
