/* Shared pure geometry: oriented 48×24 vehicle bodies, not proximity-only hits. */
(function(root){
 const specs={car:{name:'Auto',halfLength:24,halfWidth:12,accel:155,max:235,reverse:75,turn:2.5,boost:360},skateboard:{name:'Skateboard',halfLength:8,halfWidth:4,accel:42,max:43,reverse:13,turn:3.3,boost:53},bicycle:{name:'Fahrrad',halfLength:14,halfWidth:5.5,accel:62,max:65,reverse:12,turn:2.9,boost:83},motorcycle:{name:'Motorrad',halfLength:16,halfWidth:6.5,accel:205,max:290,reverse:35,turn:2.6,boost:335},helicopter:{name:'Helikopter',halfLength:50,halfWidth:19,accel:100,max:185,reverse:65,turn:1.55,boost:200}};
 const models={sedan:{name:'Auron · Executive',halfLength:24,halfWidth:12,accel:155,max:235,reverse:75,turn:2.5,boost:360,sx:1,sy:1,sz:1},sport:{name:'Veloce · GT',halfLength:25.5,halfWidth:12.4,accel:200,max:295,reverse:65,turn:2.65,boost:380,sx:1.06,sy:1.03,sz:1.06},suv:{name:'Nord · Trail',halfLength:26.4,halfWidth:13,accel:130,max:205,reverse:65,turn:2.05,boost:270,sx:1.1,sy:1.08,sz:1.1},compact:{name:'Riva · City',halfLength:20,halfWidth:10.8,accel:145,max:185,reverse:65,turn:2.95,boost:245,sx:.83,sy:.9,sz:.83}};
 function spec(c){return (!c?.vehicleType||c.vehicleType==='car')?(models[c?.model]||models.sedan):(specs[c.vehicleType]||specs.car)}
 function contact(a,b){
  if(Math.abs((a.altitude||0)-(b.altitude||0))>14)return null;const as=spec(a),bs=spec(b),reach=Math.hypot(as.halfLength,as.halfWidth)+Math.hypot(bs.halfLength,bs.halfWidth);const dx=b.x-a.x,dy=b.y-a.y;if(Math.abs(dx)>reach||Math.abs(dy)>reach)return null;
  const ax={x:Math.cos(a.a),y:Math.sin(a.a)},ay={x:-ax.y,y:ax.x},bx={x:Math.cos(b.a),y:Math.sin(b.a)},by={x:-bx.y,y:bx.x};
  let depth=Infinity,nx=0,ny=0;
  for(const n of [ax,ay,bx,by]){const ra=as.halfLength*Math.abs(n.x*ax.x+n.y*ax.y)+as.halfWidth*Math.abs(n.x*ay.x+n.y*ay.y),rb=bs.halfLength*Math.abs(n.x*bx.x+n.y*bx.y)+bs.halfWidth*Math.abs(n.x*by.x+n.y*by.y),projection=dx*n.x+dy*n.y,overlap=ra+rb-Math.abs(projection);if(overlap<=0)return null;if(overlap<depth){depth=overlap;const sign=projection<0?-1:1;nx=n.x*sign;ny=n.y*sign}}
  return {depth,nx,ny};
 }
 function velocity(c){return{x:Math.cos(c.a)*c.speed+(c.slideX||0),y:Math.sin(c.a)*c.speed+(c.slideY||0)}}
 function setVelocity(c,v){const x=Math.cos(c.a),y=Math.sin(c.a);c.speed=v.x*x+v.y*y;c.slideX=v.x-c.speed*x;c.slideY=v.y-c.speed*y}
 // Collision manifold for two oriented rectangles in the street plane. Clip the
 // incident edge to the reference face and use the centre of the contact patch.
 function contactPoint(a,b,n){
  const tx=-n.ny,ty=n.nx;
  function support(c,sign){
   const s=spec(c),x=Math.cos(c.a),y=Math.sin(c.a);
   const dotX=x*n.nx+y*n.ny,dotY=-y*n.nx+x*n.ny;
   const nearEdge=Math.abs(dotX)>Math.abs(dotY);
   const ax=nearEdge?x:-y,ay=nearEdge?y:x;
   const ext=nearEdge?s.halfLength:s.halfWidth,span=nearEdge?s.halfWidth:s.halfLength;
   const scale=sign*Math.sign(nearEdge?dotX:dotY)*ext;
   const px=c.x+ax*scale,py=c.y+ay*scale;
   const center=px*tx+py*ty,depth=px*n.nx+py*n.ny;
   const slope=(-ay*n.nx+ax*n.ny)/(-ay*tx+ax*ty);
   const half=span*Math.abs(-ay*tx+ax*ty);
   return {center,depth,slope,half};
  }
  const u=support(a,1),v=support(b,-1);
  let lo=Math.max(u.center-u.half,v.center-v.half),hi=Math.min(u.center+u.half,v.center+v.half);
  const delta=u.slope-v.slope;
  if(Math.abs(delta)>1e-6){
   const cut=(v.depth-u.depth+u.center*u.slope-v.center*v.slope)/delta;
   if(delta>0)lo=Math.max(lo,cut);else hi=Math.min(hi,cut);
  }
  const tangent=lo<=hi?(lo+hi)/2:Math.abs(u.slope)>Math.abs(v.slope)?u.center-Math.sign(u.slope)*u.half:v.center+Math.sign(v.slope)*v.half;
  const normal=(u.depth+v.depth+(tangent-u.center)*u.slope+(tangent-v.center)*v.slope)/2;
  return {x:n.nx*normal+tx*tangent,y:n.ny*normal+ty*tangent};
 }
 function mass(c){
  return ({bicycle:105,skateboard:85,motorcycle:310,helicopter:2450})[c.vehicleType]||
         ({compact:1020,sedan:1490,sport:1340,suv:2200})[c.model]||1490;
 }
 function inertia(c){const s=spec(c);return mass(c)*(s.halfLength**2+s.halfWidth**2)/3}
 function impulse(a,b,n,restitution=.16){
  const point=contactPoint(a,b,n),av=velocity(a),bv=velocity(b);
  const invA=1/mass(a),invB=1/mass(b),ia=1/inertia(a),ib=1/inertia(b);
  const ax=point.x-a.x,ay=point.y-a.y,bx=point.x-b.x,by=point.y-b.y;
  let wa=a.omega||0,wb=b.omega||0;
  function solve(x,y,bounce,limit){
   const ra=ax*y-ay*x,rb=bx*y-by*x;
   const speed=(av.x-bv.x)*x+(av.y-bv.y)*y+wa*ra-wb*rb;
   if(limit===Infinity&&speed<=0)return [0,0];
   const k=invA+invB+ra*ra*ia+rb*rb*ib;
   const j=Math.max(-limit,Math.min(limit,speed*(1+bounce)/k));
   av.x-=j*x*invA;av.y-=j*y*invA;bv.x+=j*x*invB;bv.y+=j*y*invB;
   wa-=j*ra*ia;wb+=j*rb*ib;
   return [speed,j];
  }
  const [closing,j]=solve(n.nx,n.ny,restitution,Infinity);
  if(!j)return 0;
  solve(-n.ny,n.nx,0,j*.32);
  setVelocity(a,av);setVelocity(b,bv);a.omega=wa;b.omega=wb;
  return closing;
 }
 function rotateAfterImpact(c,dt,blocked){
  if(Math.abs(c.omega||0)<.003){c.omega=0;return}
  const v=velocity(c),rate=Math.max(-5,Math.min(5,c.omega));
  const next=c.a+rate*dt;
  if(blocked(c,c.x,c.y,next)){c.omega=0;return}
  c.a=next;c.omega=rate*Math.exp(-4.3*dt);
  // Rotation changes the local forward axis, not the world-space momentum.
  setVelocity(c,v);
 }
 // Intersection priority and following gaps are computed before any traffic moves.
 function safeSpeed(c,vehicles){let target=c.cruise||65;const fx=Math.cos(c.a),fy=Math.sin(c.a);for(const b of vehicles){if(c===b||Math.abs((c.altitude||0)-(b.altitude||0))>14)continue;const dx=b.x-c.x,dy=b.y-c.y,forward=dx*fx+dy*fy,lateral=Math.abs(-dx*fy+dy*fx);if(forward<=0||forward>125||lateral>37||c.town&&lateral>25&&Math.cos(b.a-c.a)<-.5||b.parked&&lateral>20&&Math.abs(b.speed)<1)continue;const other=Math.cos(b.a-c.a),gap=forward-52;let limit=Math.max(0,gap*1.1);if(other>.7)limit+=Math.max(0,b.speed)*.5;else if(Math.abs(other)<.7&&c.id<b.id&&forward>65)continue;target=Math.min(target,limit)}return target}
 // Stop the front bumper just short of the painted stop line. A car already
 // through the line clears the crossing when the light changes.
 function signalSpeed(c,seconds){
  const horizontal=c.dir==='h',u=horizontal?c.x:c.y,v=horizontal?c.y:c.x;
  const dir=Math.sign(horizontal?Math.cos(c.a):Math.sin(c.a));
  const across=Math.round(v/360),next=dir>0?Math.ceil(u/360):Math.floor(u/360);
  const x=horizontal?next:across,y=horizontal?across:next;
  if(!dir||x<1||x>5||y<1||y>7&&y<10||y>13||Math.abs(v-across*360)>64)return Infinity;
  const phase=(seconds+(horizontal?10:0))%20;
  const gap=(next*360-u)*dir-90-spec(c).halfLength;
  if(phase<7.8||gap< -1||(phase<9.2&&gap<c.speed*c.speed/360))return Infinity;
  return Math.max(0,Math.min(gap*3.1,Math.sqrt(Math.max(0,2*68*gap))));
 }
 function walkerSpeed(c,walkers,seconds){
  const fx=Math.cos(c.a),fy=Math.sin(c.a),body=spec(c);
  let speed=Infinity;
  for(const p of walkers){
   const dx=p.x-c.x,dy=p.y-c.y;
   if(Math.abs(dx)>134||Math.abs(dy)>134||p.downUntil>seconds||(p.altitude||0)>20)continue;
   const along=dx*fx+dy*fy;
   if(along<0||along>132||Math.abs(dx*fy-dy*fx)>body.halfWidth+6)continue;
   speed=Math.min(speed,Math.max(0,(along-body.halfLength-12)*1.6));
  }
  return speed;
 }
 function inPath(c,p){
  if((c.altitude||0)>20)return false;
  const dx=p.x-c.x,dy=p.y-c.y,fx=Math.cos(c.a),fy=Math.sin(c.a);
  return (dx*fx+dy*fy)*Math.sign(c.speed)>0&&Math.abs(dy*fx-dx*fy)<spec(c).halfWidth+11;
 }
 const api={inPath,walkerSpeed,signalSpeed,spec,specs,models,contact,velocity,setVelocity,impulse,mass,inertia,contactPoint,rotateAfterImpact,safeSpeed};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.VehiclePhysics=api;
})(typeof window==='undefined'?globalThis:window);
