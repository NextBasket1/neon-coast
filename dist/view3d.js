/* Lightweight perspective renderer. Runs locally on Canvas, no GPU/assets/downloads. */
(function(root){
 function rayBox(ox,oy,dx,dy,b){let near=-Infinity,far=Infinity,face=0;for(let axis=0;axis<2;axis++){const o=axis?oy:ox,d=axis?dy:dx,lo=axis?b.y:b.x,hi=lo+(axis?b.h:b.w);if(Math.abs(d)<1e-8){if(o<lo||o>hi)return null;continue}let n=(lo-o)/d,f=(hi-o)/d;if(n>f)[n,f]=[f,n];if(n>near){near=n;face=axis}far=Math.min(far,f);if(far<near)return null}if(far<.1)return null;return {d:Math.max(.1,near),face}}
 const rgbCache=new Map();
 function rgb(hex){let c=rgbCache.get(hex);if(!c){c=[parseInt(hex.slice(1,3),16),parseInt(hex.slice(3,5),16),parseInt(hex.slice(5,7),16)];if(rgbCache.size>256)rgbCache.clear();rgbCache.set(hex,c)}return c}
 function noise(x,y){const n=Math.sin(x*127.1+y*311.7)*43758.5453;return n-Math.floor(n)}
 function shade(c,light,fog){const r=rgb(c);return 'rgb('+r.map((v,i)=>Math.round(v*light*(1-fog)+[128,164,176][i]*fog)).join(',')+')'}
 // Oriented low-poly meshes, in local coordinates (forward, right, altitude).
 const carMeshes=new Map();
 function tint(hex,light,fog=0){if(!/^#[\da-f]{6}$/i.test(hex))hex='#a6b5b8';return shade(hex,light,fog)}
 function face(out,pts,color,light=1,normals=null){out.push({pts,color,light,normals})}
 function unit(v){const l=Math.hypot(...v)||1;return v.map(n=>n/l)}
 function boxMesh(out,x,y,z,l,w,h,col){
  const a=x-l/2,b=x+l/2,c=y-w/2,d=y+w/2,e=z,f=z+h;
  face(out,[[a,c,e],[b,c,e],[b,d,e],[a,d,e]],col,.50);
  face(out,[[a,c,f],[a,d,f],[b,d,f],[b,c,f]],col,1.10);
  face(out,[[a,c,e],[a,c,f],[b,c,f],[b,c,e]],col,.73);
  face(out,[[a,d,e],[b,d,e],[b,d,f],[a,d,f]],col,.93);
  face(out,[[a,c,e],[a,d,e],[a,d,f],[a,c,f]],col,.82);
  face(out,[[b,c,e],[b,c,f],[b,d,f],[b,d,e]],col,.98);
 }
 // Car bodies. Every part is sampled from one surface per model, so lamps, seams
 // and windows follow the sheet metal. Stations: x, half width, shoulder, centre.
 const WHEEL=4.8,ARCH=5.45,END=21.6;
 const bodies={
  sedan:{lo:3.3,bulge:1.7,nose:.9,keys:[[-21.6,10.9,11.7,12.3],[-16,12,12.5,13],[-7,12.1,12.5,13],[8,12.1,12.1,12.9],[15,12,11.5,12.4],[21.6,10.8,9.1,10]],
   cabin:{rb:-18,rt:-9.5,ft:1,fb:11,roof:19.7,wt:8.1},windows:[[[.13,.1],[.5,.1],[.5,.84],[.16,.84]],[[.54,.1],[.95,.1],[.93,.84],[.54,.84]]],doors:[8.8,-1.2,-8.9]},
  sport:{lo:2.9,bulge:1.9,nose:1.1,keys:[[-21.6,11.2,11.2,11.5],[-15,12.3,11.7,11.6],[-6,12,10.6,11.2],[7,11.8,10.1,10.7],[14.5,12.1,10.9,10.1],[21.6,10.6,7.3,7.8]],
   cabin:{rb:-17,rt:-5.5,ft:1.5,fb:12.5,roof:16.1,wt:7.3},windows:[[[.3,.12],[.95,.12],[.92,.82],[.36,.82]]],doors:[8.6,-5.4]},
  suv:{lo:4.1,bulge:1.1,nose:.6,keys:[[-21.6,11.4,13.6,14],[-16,12.1,14.1,14.5],[-7,12.2,14,14.5],[8,12.2,13.8,14.4],[15,12.1,13.5,14.1],[21.6,11.3,12.2,12.9]],
   cabin:{rb:-22.3,rt:-20,ft:4,fb:11.5,roof:22.4,wt:9.4},windows:[[[.05,.12],[.3,.12],[.3,.84],[.07,.84]],[[.335,.12],[.645,.12],[.645,.84],[.335,.84]],[[.68,.12],[.95,.12],[.94,.84],[.68,.84]]],doors:[8.8,-.6,-9]},
  compact:{lo:3.6,bulge:2.1,nose:.9,keys:[[-21.6,10.9,13.8,14.2],[-15,12,14.3,14.8],[-6,12.1,14,14.7],[8,12.1,13.4,14.3],[15,12,12.7,13.7],[21.6,10.5,10.3,11.3]],
   cabin:{rb:-22,rt:-17.5,ft:3,fb:12.5,roof:23.4,wt:8.5},windows:[[[.07,.12],[.44,.12],[.44,.84],[.11,.84]],[[.48,.12],[.95,.12],[.93,.84],[.48,.84]]],doors:[8.8,-4.6]},
  // High-roofed van with a short bonnet, the base of the ambulance.
  van:{lo:3.6,bulge:1.1,nose:.5,keys:[[-21.6,11.6,14.6,15],[-16,12,14.8,15.1],[-7,12.1,14.8,15.1],[8,12.1,14.5,15.1],[15,12,13.4,14.6],[21.6,11.1,11.3,12.6]],
   cabin:{rb:-22.5,rt:-21.6,ft:5.2,fb:14.6,roof:31,wt:10.5},windows:[[[.7,.08],[.93,.08],[.93,.52],[.72,.52]]],doors:[10.6,1.2]}
 };
 const blend=(a,b,t)=>a+(b-a)*t,unitRange=v=>Math.max(0,Math.min(1,v));
 function stationAt(keys,x){
  let i=0;while(i<keys.length-2&&x>keys[i+1][0])i++;
  const a=keys[i],b=keys[i+1],p=keys[Math.max(0,i-1)],q=keys[Math.min(keys.length-1,i+2)],d=b[0]-a[0],t=unitRange((x-a[0])/d);
  return [1,2,3].map(k=>{
   const m=(b[k]-p[k])/(b[0]-p[0])*d,n=(q[k]-a[k])/(q[0]-a[0])*d;
   return a[k]+(b[k]-a[k])*t*t*(3-2*t)+m*t*(1-t)**2-n*t*t*(1-t);
  });
 }
 function carSurface(model){
  const body=bodies[model],{lo,keys,bulge,nose,cabin}=body;
  // Half width at a height: tucked sill, hollow door, rounded shoulder, wheel lips.
  function side(x,z){
   const [w,zs]=stationAt(keys,x),t=unitRange((z-lo)/(zs-lo)),r=Math.hypot(Math.abs(x)-15,z-WHEEL);
   const door=Math.exp(-((x/8.5)**4)),hollow=.42*door*Math.exp(-(((t-.42)/.17)**2));
   return w-.95*Math.max(0,1-t/.3)**2-1.45*Math.max(0,(t-.76)/.24)**2-hollow+.5*Math.exp(-(((r-ARCH-.35)/1)**2));
  }
  const crown=(x,u)=>{const [,zs,zc]=stationAt(keys,x);return zs+(zc-zs)*(1-Math.abs(u)**2.6)};
  // Bonnet and boot run forward into the rounded bumper corners.
  const stretch=(x,u)=>x+Math.sign(x)*bulge*(1-Math.min(1,Math.abs(u))**4)*unitRange((Math.abs(x)-14)/(END-14))**2;
  const sidePoint=(s,x,z,out=0)=>[x,s*(side(x,z)+out),z];
  const topPoint=(x,u,out=0)=>[stretch(x,u),u*side(x,stationAt(keys,x)[1]),crown(x,u)+out];
  function endPoint(e,y,z,out=0){
   const x=END*e,top=crown(x,0),v=unitRange((z-lo)/(top-lo)),u=Math.max(-1,Math.min(1,y/side(x,Math.min(z,stationAt(keys,x)[1]))));
   const p=.42,roll=1-Math.abs((v-p)/(v<p?p:1-p))**2.4;
   return [e*(END+(bulge+nose*roll)*(1-u**4)+out),y,z];
  }
  const middle=(cabin.rt+cabin.ft)/2,half=(cabin.ft-cabin.rt)/2;
  const roofHeight=x=>cabin.roof-.75*((x-middle)/half)**2;
  const waist=x=>side(x,stationAt(keys,x)[1])-1;
  const flank=(x,v)=>blend(waist(x),cabin.wt,v)+1.3*v*(1-v);
  const roofPoint=(u,t,out=0)=>{const x=blend(cabin.rt,cabin.ft,t);return [x+(1-u*u)*blend(-.45,.75,t),u*cabin.wt,roofHeight(x)-.45*u*u-.85*Math.abs(u)**6+out]};
  const sill=(x,y)=>crown(x,y/side(x,stationAt(keys,x)[1]))-.12;
  function glassPoint(front,u,v,out=0){
   const a=front?cabin.fb:cabin.rb,b=front?cabin.ft:cabin.rt,arc=(1-u*u)*(front?blend(1.7,.75,v):blend(-.9,-.45,v)),x=a+arc*0,y=u*flank(a,v);
   const z=blend(sill(x+(1-u*u)*(front?1.7:-.9),y),roofPoint(u,front?1:0)[2],v),s=front?1:-1;
   return [blend(a,b,v)+arc+s*out*.6,y,z+out*.8];
  }
  function windowPoint(s,u,v,out=0){
   const x0=blend(cabin.rb,cabin.fb,u),x=blend(x0,blend(cabin.rt,cabin.ft,u),v),y=flank(x0,v);
   return [x,s*(y+out),blend(sill(x0,waist(x0)),roofHeight(blend(cabin.rt,cabin.ft,u))-1.3,v)];
  }
  return {body,lo,side,crown,sidePoint,topPoint,endPoint,roofPoint,roofHeight,glassPoint,windowPoint,shoulder:x=>stationAt(keys,x)[1]};
 }
 // Grid over any of the surfaces above, with normals measured on the surface.
 function patch(out,at,us,vs,color,outward,bright=1){
  const normal=(u,v)=>{
   const e=.02,a=at(u-e,v),b=at(u+e,v),c=at(u,v-e),d=at(u,v+e),p=b.map((n,i)=>n-a[i]),q=d.map((n,i)=>n-c[i]);
   const n=unit([p[1]*q[2]-p[2]*q[1],p[2]*q[0]-p[0]*q[2],p[0]*q[1]-p[1]*q[0]]),o=outward(at(u,v));
   return n[0]*o[0]+n[1]*o[1]+n[2]*o[2]<0?n.map(k=>-k):n;
  };
  const points=us.map(u=>vs.map(v=>at(u,v))),normals=us.map(u=>vs.map(v=>normal(u,v)));
  for(let i=1;i<us.length;i++)for(let j=1;j<vs.length;j++){
   const n=normals[i][j];
   face(out,[points[i-1][j-1],points[i][j-1],points[i][j],points[i-1][j]],color,bright*(.8+.3*n[2]+.06*n[1]),[normals[i-1][j-1],normals[i][j-1],n,normals[i-1][j]]);
  }
 }
 const spread=(a,b,n)=>Array.from({length:n+1},(_,i)=>blend(a,b,i/n));
 function coachwork(out,S,color,detail){
  const high=detail==='high',{lo}=S,arch=high?14:detail?6:4;
  const strips=[],run=(a,b,n,hole)=>{for(let i=0;i<n;i++)strips.push([blend(a,b,i/n),blend(a,b,(i+1)/n),hole])};
  const wheel=c=>{for(let i=0;i<arch;i++)strips.push([c-ARCH*Math.cos(Math.PI*i/arch),c-ARCH*Math.cos(Math.PI*(i+1)/arch),c])};
  const few=high?3:1;
  run(-END,-15-ARCH,few,0);wheel(-15);run(-15+ARCH,15-ARCH,high?10:detail?4:2,0);wheel(15);run(15+ARCH,END,few,0);
  const rows=high?[0,.1,.22,.34,.46,.58,.7,.8,.88,.94,1]:detail?[0,.3,.7,.88,1]:[0,.5,1];
  const across=high?[-1,-.9,-.72,-.5,-.25,0,.25,.5,.72,.9,1]:detail?[-1,-.75,0,.75,1]:[-1,0,1];
  for(const [a,b,hole] of strips){
   const low=x=>hole?Math.max(lo,WHEEL+Math.sqrt(Math.max(0,ARCH**2-(x-hole)**2))):lo;
   for(const s of [-1,1]){
    patch(out,(x,t)=>S.sidePoint(s,x,blend(low(Math.max(a,Math.min(b,x))),S.shoulder(x),t)),[a,b],rows,color,()=>[0,s,0]);
    if(hole){
     // Dark liner behind the opening, no separate fender bolted on top.
     const p=S.sidePoint(s,a,low(a)),q=S.sidePoint(s,b,low(b));
     const under=(x,z)=>Math.min(z,S.crown(x,.6)-.5);
     face(out,[p,q,[q[0],s*9.6,under(b,q[2])],[p[0],s*9.6,under(a,p[2])]],'#10171b',.6);face(out,[[p[0],s*9.6,under(a,p[2])],[q[0],s*9.6,under(b,q[2])],[q[0],s*7,under(b,q[2])],[p[0],s*7,under(a,p[2])]],'#10171b',.5);
    }
   }
   patch(out,(x,u)=>S.topPoint(x,u),[a,b],across,color,()=>[0,0,1]);
  }
  const ends=high?[-1,-.94,-.84,-.68,-.45,-.15,.15,.45,.68,.84,.94,1]:detail?[-1,-.88,-.6,.6,.88,1]:[-1,-.7,.7,1];
  for(const e of [-1,1]){
   const x=END*e,at=(u,v)=>{const top=S.crown(x,u),z=blend(lo,top,v),w=S.side(x,Math.min(z,S.shoulder(x)));return S.endPoint(e,u*w,z)};
   patch(out,at,ends,high?[0,.12,.28,.42,.58,.74,.88,1]:detail?[0,.4,.8,1]:[0,.45,1],color,()=>[e,0,0]);
  }
  face(out,[[-END,-9,lo+.1],[END,-9,lo+.1],[END,9,lo+.1],[-END,9,lo+.1]],'#151c20',.5);
  for(const x of [-15,15])for(const s of [-1,1]){const a=S.crown(x-5.4,.6)-.6,b=S.crown(x+5.4,.6)-.6;face(out,[[x-5.4,s*7,lo],[x+5.4,s*7,lo],[x+5.4,s*7,b],[x-5.4,s*7,a]],'#10171b',.5)};
 }
 function greenhouse(out,S,color,detail){
  const high=detail==='high',n=high?8:detail?4:2,us=spread(-1,1,n),vs=high?[0,.25,.5,.75,1]:detail?[0,.5,1]:[0,1],glass='#31556a',trim='#1a262d';
  patch(out,(u,t)=>S.roofPoint(u,t),high?[-1,-.93,-.82,-.6,-.3,0,.3,.6,.82,.93,1]:detail?[-1,-.88,-.5,0,.5,.88,1]:[-1,0,1],spread(0,1,high?6:detail?3:1),color,()=>[0,0,1]);
  for(const front of [true,false]){
   const o=[front?.7:-.7,0,.7],at=d=>(u,v)=>S.glassPoint(front,u,v,d);
   patch(out,at(0),us,vs,glass,()=>o,1.1);
   if(!detail)continue;
   const from=out.length;
   for(const s of [-1,1])patch(out,at(.1),[s*.9,s],vs,color,()=>o);
   for(const s of [-1,1])patch(out,at(.07),[s*.875,s*.91],vs,trim,()=>o);
   for(const [a,b] of [[0,.07],[.93,1]])patch(out,at(.07),us.map(u=>u*.9),[a,b],trim,()=>o);
   for(let i=from;i<out.length;i++)out[i].over=1.5;
  }
  for(const s of [-1,1]){
   const o=()=>[0,s,0],at=d=>(u,v)=>S.windowPoint(s,u,v,d);
   patch(out,at(0),spread(0,1,high?6:2),vs,color,o);
   const from=out.length,all=S.body.windows,quad=(w,d)=>(a,b)=>{const u=blend(blend(w[0][0],w[1][0],a),blend(w[3][0],w[2][0],a),b),v=blend(w[0][1],w[2][1],b);return S.windowPoint(s,u,v,d)};
   const first=all[0],last=all.at(-1),grow=.018,frame=[[first[0][0]-grow,first[0][1]-.05],[last[1][0]+grow,last[1][1]-.05],[last[2][0]+grow,last[2][1]+.04],[first[3][0]-grow,first[3][1]+.04]];
   patch(out,quad(frame,detail?.07:.16),spread(0,1,high?5:detail?2:1),vs,trim,o);
   for(const w of all)patch(out,quad(w,detail?.13:.24),spread(0,1,high?3:1),vs,glass,o,.95);
   for(let i=from;i<out.length;i++)out[i].over=1.2+(i-from)/(out.length-from);
  }
 }
 // Ambulance: one smooth body from the windscreen to the rear doors, with rounded
 // roof edges, frosted windows, a red band, star of life and low beacons.
 function medicBody(out,S,color,detail){
  const high=detail==='high',n=high?8:detail?4:2,glass='#31556a',trim='#1a262d',red='#c9302c',frost='#c9d6da',over=(from,k)=>{for(let i=from;i<out.length;i++)out[i].over=k+(i-from)/(out.length-from)*.3};
  const edge=q=>high?[-1,-.97,-.9,-.78,-.55,-.25,0,.25,.55,.78,.9,.97,1]:detail?[-1,-.9,-.6,0,.6,.9,1]:[-1,0,1];
  patch(out,(u,t)=>S.roofPoint(u,t),edge(),spread(0,1,high?8:detail?3:1),color,()=>[0,0,1]);
  const front=d=>(u,v)=>S.glassPoint(true,u,v,d),back=d=>(u,v)=>S.glassPoint(false,u,v,d),F=()=>[.7,0,.7],B=()=>[-1,0,0];
  patch(out,front(0),spread(-1,1,n),spread(0,1,high?8:detail?4:2),color,F);patch(out,back(0),spread(-1,1,n),spread(0,1,high?6:2),color,B);
  let from=out.length;
  patch(out,front(.07),spread(-.95,.95,n),spread(.015,.6,high?5:2),trim,F);patch(out,front(.13),spread(-.9,.9,n),spread(.05,.57,high?5:2),glass,F,1.1);
  // Rear doors: two frosted windows, the gap between the leaves, hinges and handle.
  for(const s of [-1,1]){patch(out,back(.1),spread(s*.1,s*.82,2),spread(.16,.6,2),trim,B);patch(out,back(.16),spread(s*.14,s*.78,2),spread(.19,.57,2),frost,B);
   if(detail){for(const v of [.1,.68])patch(out,back(.2),[s*.9,s*.98],[v,v+.05],'#8a9b9d',B);patch(out,back(.15),[s*.02,s*.98],[.66,.74],red,B)}}
  if(detail){patch(out,back(.15),[-.006,.006],spread(-.0,.97,3),trim,B);patch(out,back(.22),[.03,.07],[.08,.15],'#8a9b9d',B)}
  for(const s of [-1,1]){
   const o=()=>[0,s,0],at=d=>(u,v)=>S.windowPoint(s,u,v,d),q=spread(0,1,high?10:detail?4:2);
   patch(out,at(0),q,spread(0,1,high?8:detail?4:2),color,o);
   const first=out.length,w=S.body.windows[0],pane=(w,d)=>(a,b)=>S.windowPoint(s,blend(blend(w[0][0],w[1][0],a),blend(w[3][0],w[2][0],a),b),blend(w[0][1],w[2][1],b),d);
   patch(out,pane([[w[0][0]-.015,.05],[w[1][0]+.02,.05],[w[2][0]+.02,.56],[w[3][0]-.015,.56]],.07),[0,.5,1],[0,.5,1],trim,o);patch(out,pane(w,.14),[0,.5,1],[0,.5,1],glass,o);
   patch(out,pane([[.28,.14],[.58,.14],[.58,.5],[.28,.5]],.07),[0,1],[0,1],trim,o);patch(out,pane([[.29,.16],[.57,.16],[.57,.48],[.29,.48]],.13),[0,1],[0,1],frost,o);
   if(detail){
    // Red band that sweeps up behind the front wheel, and a thin line along the roof.
    patch(out,(u,v)=>S.windowPoint(s,u,.6+.13*v-.06*Math.max(0,u-.6)/.4,.12),spread(.01,.95,high?12:5),[0,1],red,o);
    patch(out,(x,t)=>S.sidePoint(s,x,blend(10.2,12.6,t),.13),spread(-21,13.6,high?16:7),[0,.5,1],red,o);
    patch(out,(x,t)=>S.sidePoint(s,x,blend(9.5,9.9,t),.13),spread(-21,13.6,high?16:7),[0,1],'#e8b52c',o);
    for(const u of [.265,.6,.685])patch(out,at(.14),[u,u+.003],spread(.0,.57,3),trim,o);
    const stroke=(a,b,w,c)=>{const d=[b[0]-a[0],b[1]-a[1]],l=Math.hypot(...d)||1,x=-d[1]/l*w,z=d[0]/l*w,f=([u,v])=>S.windowPoint(s,.5+s*u/35.5,v/16.4,.2);face(out,[[a[0]+x,a[1]+z],[b[0]+x,b[1]+z],[b[0]-x,b[1]-z],[a[0]-x,a[1]-z]].map(f),c,1,Array.from({length:4},()=>[0,s,0]))};
    // Lettering reads from left to right on both flanks.
    const glyph={R:[[0,0,0,3],[0,3,1.5,2.7],[1.5,2.7,1.5,1.7],[1.5,1.7,0,1.5],[.5,1.5,1.6,0]],E:[[0,0,0,3],[0,3,1.5,3],[0,1.5,1.2,1.5],[0,0,1.5,0]],T:[[.8,0,.8,3],[0,3,1.6,3]],U:[[0,3,0,.5],[0,.5,.4,0],[.4,0,1.2,0],[1.2,0,1.6,.5],[1.6,.5,1.6,3]],N:[[0,0,0,3],[0,3,1.5,0],[1.5,0,1.5,3]],G:[[1.6,2.6,1.1,3],[1.1,3,.3,3],[.3,3,0,2.4],[0,2.4,0,.6],[0,.6,.4,0],[.4,0,1.6,0],[1.6,0,1.6,1.4],[1.6,1.4,.9,1.4]]};
    if(high){let u=-8.2-s*4;for(const c of 'RETTUNG'){for(const [a,b,d,e] of glyph[c])stroke([u+a*.95,12.35+b*.72],[u+d*.95,12.35+e*.72],.2,'#b5241f');u+=2.35}}
    for(let k=0;k<3;k++){const a=k*Math.PI/3+Math.PI/2,m=[-13.3*s,5.4];stroke([m[0]-2.1*Math.cos(a),m[1]-2.1*Math.sin(a)],[m[0]+2.1*Math.cos(a),m[1]+2.1*Math.sin(a)],.52,'#2f6f9f')}
    if(high)stroke([-13.3*s,4],[-13.3*s,6.8],.14,'#f4f4ee');
    over(first,1.3);
   }
  }
  over(from,1.2);
  // Beacons: streamlined lenses on dark feet, front and rear.
  const top=S.body.cabin.roof;
  for(const s of [-1,1]){
   for(const [x,y,l,w] of [[1.2,5.6,1.5,2.9],[-19.3,7.2,1.2,1.6]]){const z=S.roofPoint(s*y/10.5,(x+21.6)/26.8)[2];ellipsoid(out,[x,s*y,z+.1],[l*1.25,w*1.15,.45],trim,detail?12:6);ellipsoid(out,[x,s*y,z+.55],[l,w,1],'#56bbfa',detail?high?16:10:6)}
  }
  if(detail){const z=top-.1;bodyPart(out,[-9,0,z-.3],[-9,0,z+.5],[2.2,2.2],[1.8,1.8],'#d4d8d4',12);bodyPart(out,[-3,3,z-.4],[-3.6,3,z+3.4],[.12,.12],[.06,.06],trim,5)}
 }
 function carDetails(out,S,color,detail,model,p){
  const van=model==='van';if(van)model='suv';
  const high=detail==='high',lift=high?0:detail?.12:.25,dark='#151f25';
  // Quadrilateral on the bumper, from inner to outer edge: [y, z] corners.
  const panel=(e,c,col,d=.1,light=1)=>patch(out,(a,b)=>{const y=blend(blend(c[0][0],c[1][0],a),blend(c[3][0],c[2][0],a),b),z=blend(blend(c[0][1],c[1][1],a),blend(c[3][1],c[2][1],a),b);return S.endPoint(e,y,z,d+lift)},spread(0,1,Math.abs(c[1][0]-c[0][0])>12?(high?16:detail?8:3):high?4:detail?2:1),spread(0,1,high&&Math.abs(c[3][1]-c[0][1])>1?3:1),col,()=>[e,0,0],light);
  const bar=(e,y0,y1,z,h,col,d)=>panel(e,[[y0,z],[y1,z],[y1,z+h],[y0,z+h]],col,d);
  const disc=(e,y,z,r,col,d)=>face(out,Array.from({length:high?18:8},(_,i,a=i*Math.PI/(high?9:4))=>{const q=S.endPoint(e,y+Math.cos(a)*r,z+Math.sin(a)*r,0);return [S.endPoint(e,y,z,0)[0]*.35+q[0]*.65+e*(d+.25+lift),q[1],q[2]]}),col,1.05);
  const white='#fff3ce',red='#ef4e62',glass='#31556a',metal='#8a9b9d';
  for(const s of [-1,1]){
   if(model==='sedan'){
    panel(1,[[s*5.1,7],[s*10.3,7.5],[s*10.1,8.8],[s*5.3,8.5]],glass,.1);
    panel(1,[[s*5.5,8],[s*10,8.35],[s*9.9,8.7],[s*5.5,8.38]],white,.16);
    for(const y of [6.5,8.3])bar(1,s*(y-.5),s*(y+.5),7.25+(y-6.5)*.09,.6,white,.16);
    panel(1,[[s*6.8,3.9],[s*9.8,4.2],[s*9.3,5.5],[s*7.4,5.1]],dark);
    panel(-1,[[s*4.6,8.6],[s*10.6,8.5],[s*10.5,10.5],[s*4.6,10.1]],'#641b29');
    panel(-1,[[s*4.9,9.5],[s*10.4,9.7],[s*10.4,10.2],[s*4.9,9.85]],red,.16);
    panel(-1,[[s*9.2,8.75],[s*10.5,8.75],[s*10.4,9.5],[s*9.3,9.5]],red,.16);
   }else if(model==='sport'){
    panel(1,[[s*5,5.7],[s*10,6.1],[s*9.7,7.1],[s*6.2,6.3]],glass);
    panel(1,[[s*5.4,5.85],[s*9.7,6.2],[s*9.7,6.45],[s*6,6.1]],white,.16);
    panel(1,[[s*4.8,3.2],[s*9.4,3.5],[s*9.2,5],[s*6,4.7]],dark);
    panel(-1,[[s*3.6,8.9],[s*10.7,8.7],[s*10.6,10],[s*3.6,9.8]],dark);
    panel(-1,[[s*3.9,9.2],[s*10.5,9.15],[s*10.5,9.6],[s*3.9,9.5]],red,.16);
    for(const y of [2.4,4])disc(-1,s*y,4.5,.75,metal,.12),disc(-1,s*y,4.5,.52,'#0e1418',.18);
   }else if(model==='suv'){
    panel(1,[[s*6,9],[s*10.6,9],[s*10.5,11.4],[s*6,11.4]],glass);
    for(const [a,b,z,h] of [[6.3,10.3,10.9,.35],[6.3,10.3,9.2,.3]])bar(1,s*a,s*b,z,h,white,.16);
    disc(1,s*8.2,10.2,.62,white,.1);
    bar(1,s*6.6,s*9.2,5.6,.8,white,.34);
    panel(-1,[[s*9,7.8],[s*11,7.8],[s*10.8,12.8],[s*9,12.8]],'#641b29');
    panel(-1,[[s*9.3,8.3],[s*9.8,8.3],[s*9.8,12.4],[s*9.3,12.4]],red,.16);
    for(const z of [8.3,11.95])bar(-1,s*9.3,s*10.7,z,.5,red,.16);
   }else{
    disc(1,s*7.6,9,1.75,metal,.05);disc(1,s*7.6,9,1.5,glass,.1);disc(1,s*7.6,9.1,.85,white,.16);
    panel(1,[[s*6.6,4.4],[s*9.4,4.7],[s*9,5.8],[s*7,5.5]],dark);
    panel(-1,[[s*8.3,8.4],[s*10.6,8.5],[s*10.4,11.9],[s*8.5,11.9]],'#641b29');
    panel(-1,[[s*8.7,10.6],[s*10.3,10.6],[s*10.2,11.5],[s*8.8,11.5]],red,.16);bar(-1,s*8.7,s*10.2,9,.6,red,.16);
   }
  }
  // Grilles, lower intakes and bumpers.
  const mesh=(w,z0,z1,n)=>{panel(1,[[-w,z0],[w,z0],[w*.94,z1],[-w*.94,z1]],dark,.1);if(detail)for(let i=1;i<=n;i++)bar(1,-w*.93,w*.93,blend(z0,z1,i/(n+1))-.08,.16,metal,.16)};
  if(model==='sedan'){mesh(4.3,5.7,8.4,5);panel(1,[[-5.8,3.7],[5.8,3.7],[5.2,4.9],[-5.2,4.9]],dark)}
  if(model==='sport')panel(1,[[-4,3.2],[4,3.2],[3.4,4.5],[-3.4,4.5]],dark);
  if(model==='suv'){mesh(5.5,8.2,11.4,3);for(const e of [-1,1])panel(e,[[-11.2,4.1],[11.2,4.1],[11.2,6.9],[-11.2,6.9]],'#232c30',.26);bar(1,-4.6,4.6,4.5,.9,metal,.34)}
  if(model==='compact')mesh(5,4.4,6,2);
  if(model!=='suv')panel(-1,[[-8.6,S.lo],[8.6,S.lo],[7.4,S.lo+1.5],[-7.4,S.lo+1.5]],'#1c2529',.14);
  const plate=({sedan:6.5,sport:6.5,suv:9,compact:7})[model];
  for(const e of model==='suv'||!detail?[-1]:[-1,1]){
   const z=e<0?plate:model==='compact'?6.5:4.6,w=3.1,x=S.endPoint(e,0,z+.8,.22+lift)[0],at=(a,b,c,d,o=0)=>[[x+e*o,a,c],[x+e*o,b,c],[x+e*o,b,d],[x+e*o,a,d]];
   face(out,at(-w-.2,w+.2,z-.15,z+1.75),'#1b2529');face(out,at(-w,w,z,z+1.6,.05),'#d9d6c6');
   if(high){face(out,at(-w,-w+.6,z,z+1.6,.09),'#487399');for(let k=0;k<6;k++)face(out,at(-1.8+k*.74,-1.8+k*.74+(k%3?.3:.44),z+.4,z+1.25,.09),'#344654')}
  }
  // Mirrors on a short arm, just behind the windscreen pillar.
  const c=S.body.cabin,mx=c.fb-3.2,mz=S.shoulder(mx)+1.5,my=S.side(mx,S.shoulder(mx));
  for(const s of [-1,1]){
   bodyPart(out,[mx,s*(my-1.2),mz-.9],[mx,s*(my+.5),mz-.2],[.35,.5],[.3,.4],dark,false);
   ellipsoid(out,[mx,s*(my+1.1),mz],[.72,1.5,.92],color,true);
   if(detail)face(out,Array.from({length:10},(_,i,a=i*Math.PI/5)=>[mx-.74,s*(my+1.1)+Math.cos(a)*1.15,mz+Math.sin(a)*.68]),'#7599a5');
  }
  if(!detail)return;
  // Shut lines and handles lie on the door skin.
  const line=(at,a,b,n)=>{if(!high)n=Math.ceil(n/3);for(let i=0;i<n;i++)face(out,[...at(blend(a,b,i/n)),...at(blend(a,b,(i+1)/n)).reverse()],'#1a2226',.7)};
  for(const s of [-1,1]){
   for(const x of S.body.doors){const from=Math.abs(x)>8.5?WHEEL+2.6:S.lo+1.5;line(z=>[S.sidePoint(s,x-.09,z,.14),S.sidePoint(s,x+.09,z,.14)],from,S.shoulder(x)-.1,8)}
   line(x=>[S.sidePoint(s,x,S.lo+1.5,.14),S.sidePoint(s,x,S.lo+1.66,.14)],Math.max(-8.9,S.body.doors.at(-1)),8.8,8);
   for(const x of S.body.doors.slice(1)){const z=S.shoulder(x)-2.3,y=S.side(x+2,z);boxMesh(out,x+2.1,s*(y+.12),z,2.5,.34,.42,model==='suv'?'#232c30':color)}
   line(x=>[S.topPoint(x,s*.84,.1),S.topPoint(x,s*.855,.1)],c.fb+1,END,8);
   if(model==='sedan')line(x=>[S.topPoint(x,s*.84,.1),S.topPoint(x,s*.855,.1)],-END,c.rb-1,3);
   // Black sill, plus wide cladding on the off-roader.
   const h=model==='suv'?2.3:.75;
   patch(out,(x,t)=>S.sidePoint(s,x,blend(S.lo,S.lo+h,t),.16),spread(-15+ARCH+.1,15-ARCH-.1,high?10:4),spread(0,1,high?4:1),'#20282c',()=>[0,s,0]);
   if(model==='suv')for(const x of [-15,15])patch(out,(a,r)=>S.sidePoint(s,x+Math.cos(a)*r,Math.max(S.lo,WHEEL+Math.sin(a)*r),.2),spread(-.1,Math.PI+.1,high?28:8),spread(ARCH,ARCH+1.25,high?4:1),'#232c30',()=>[0,s,0]);
   // Small amber reflector and fuel flap break up the long flanks.
   const rz=S.lo+2.6;if(high)face(out,[[20.9,rz],[21.5,rz],[21.5,rz+.4],[20.9,rz+.4]].map(([x,z])=>S.sidePoint(s,x,z,.07)),'#b8722c');
  }
  line(u=>[S.topPoint(END-.9,u*.84,.1),S.topPoint(END-1.05,u*.84,.1)],-1,1,10);
  for(const y of [-4.6,1.6]){const a=S.glassPoint(true,y/10.5,.05,.25),b=S.glassPoint(true,(y+5)/10.5,.13,.25);bodyPart(out,a,b,[.11,.11],[.07,.07],'#10191e',false)}
  // Rear window: heater wires, high brake light, wiper on hatchbacks.
  if(van);else if(model!=='sport')for(let i=1;i<=(high?6:0);i++)patch(out,(u,v)=>S.glassPoint(false,u,v,.06),spread(-.82,.82,4),[.12+i*.1,.13+i*.1],'#333f45',()=>[-1,0,0]);
  else for(let i=0;i<4;i++)patch(out,(u,v)=>S.glassPoint(false,u,v,.3),spread(-.78,.78,4),[.16+i*.19,.27+i*.19],'#1a242a',()=>[-.5,0,1]);
  patch(out,(u,v)=>S.glassPoint(false,u,v,.12),[-.22,.22],van?[.955,.985]:[.87,.915],red,()=>[-1,0,0]);
  if(!van&&model==='suv'||model==='compact')bodyPart(out,S.glassPoint(false,-.05,.05,.25),S.glassPoint(false,.5,.16,.25),[.14,.14],[.08,.08],'#10191e',false);
  const crest=(e,z)=>{disc(e,0,z,.62,metal,.08);disc(e,0,z,.42,'#152633',.13)};
  crest(1,({sedan:9.05,sport:6.6,suv:12,compact:9.2})[model]);crest(-1,({sedan:10.6,sport:10.4,suv:12.3,compact:12.2})[model]);
  if(model!=='sport')bar(-1,-3.6,3.6,plate+2.15,.35,model==='suv'?'#232c30':metal,.12);
  if(model==='sedan'||model==='compact')for(const s of model==='sedan'?[-1,1]:[1]){disc(-1,s*6.4,S.lo+.7,.62,metal,.2);disc(-1,s*6.4,S.lo+.7,.42,'#0e1418',.26)}
 }
 function wheels(out,detail,model){
  const first=out.length,high=detail==='high',z=WHEEL,r=WHEEL,n=high?40:detail?16:8,dish=({sport:3.6,suv:3.05,compact:3.05})[model]||3.3;
  for(const x of [-15,15])for(const s of [-1,1]){
   const outer=s*12.05,inner=s*8.1,ring=(q,y)=>Array.from({length:n},(_,i)=>{const a=i*Math.PI*2/n;return [x+Math.cos(a)*q,y,z+Math.sin(a)*q]});
   const rows=high?[[dish,outer-s*.1,1.2],[dish+.45,outer,1.1],[r-.3,outer-s*.1,.75],[r-.05,outer-s*.45,.3],[r,outer-s*.9,0],[r,inner,0]]:[[dish,outer,1],[r,outer-s*.3,.5],[r,inner,0]];
   const rings=rows.map(([q,y])=>ring(q,y));
   for(let j=1;j<rows.length;j++)for(let i=0;i<n;i++){
    const k=(i+1)%n,N=(row,m)=>{const a=m*Math.PI*2/n,t=rows[row][2];return unit([Math.cos(a)*Math.cos(t),s*Math.sin(t),Math.sin(a)*Math.cos(t)])};
    face(out,[rings[j-1][i],rings[j-1][k],rings[j][k],rings[j][i]],'#181c1e',.9,[N(j-1,i),N(j-1,k),N(j,k),N(j,i)]);
   }
   if(!detail){face(out,ring(dish,outer+s*.05),'#71828a',.9);continue}
   // Rim: bright lip, dark barrel, brake disc and caliper, spokes in front.
   face(out,ring(dish+.05,outer-s*.05),'#71828a',.95);face(out,ring(dish-.3,outer),'#14191c',.8);
   face(out,ring(dish-.95,outer+s*.03),'#414a4e',.9);
   if(high)boxMesh(out,x+(x>0?-1.75:1.75),outer+s*.05,z-.95,.75,.06,1.9,model==='sport'?'#b5362a':'#4b555a');
   const count=({sport:10,suv:6,compact:7})[model]||5,wide=({sport:.1,suv:.2,compact:.15})[model]||.22;
   for(let j=0;j<count;j++){
    const a=j*2*Math.PI/count,at=(q,d)=>[x+Math.cos(a+d)*q,outer+s*.12,z+Math.sin(a+d)*q];
    face(out,[at(.55,-.5),at(dish-.12,-wide),at(dish-.12,wide),at(.55,.5)],'#71828a',1);out.at(-1).axle=x;
   }
   face(out,ring(.82,outer+s*.16),'#71828a',.95);face(out,ring(.45,outer+s*.2),'#22292d',.9);
  }
  // Everything here hangs on the suspension and not on the body.
  for(let i=first;i<out.length;i++)out[i].wheel=true;
 }
 const carShape={van:[1.12,1.02,1.1],sport:[1.06,1.03,1.06],suv:[1.1,1.08,1.1],compact:[.83,.9,.83]};
 function carMesh(p,detail){
  const color=p.color||'#a6f5c5',key=color+':'+!!p.medic+':'+!!p.police+':'+!!p.taxi+':'+detail+':'+(p.model||'sedan');
  if(carMeshes.has(key))return carMeshes.get(key);
  const model=p.medic?'van':bodies[p.model]?p.model:'sedan',out=[],S=carSurface(model),roof=S.body.cabin.roof;
  coachwork(out,S,color,detail);if(p.medic)medicBody(out,S,color,detail);else greenhouse(out,S,color,detail);
  // The canvas fallback sorts whole faces by distance. Parts lying on the sheet
  // metal carry a small bias in drawing order, so they stay in front of it.
  const skin=out.length;carDetails(out,S,color,detail,model,p);wheels(out,detail,model==='van'?'suv':model);
  for(let i=skin;i<out.length;i++)out[i].over=2.2+(i-skin)/(out.length-skin)*.6;
  if(model==='sport'){
   // Low wing, side intake and a dark splitter.
   boxMesh(out,-20.6,0,13.6,2.9,20.5,.4,'#1a242a');
   for(const s of [-1,1]){boxMesh(out,-20.6,s*10.3,12.7,3.4,.35,1.7,'#1a242a');boxMesh(out,-20.4,s*6.4,11.2,1.1,.5,2.5,'#1a242a');
    if(detail)patch(out,(a,b)=>S.sidePoint(s,blend(blend(-8.4,-7.9,b),blend(-6,-7,b),a),blend(4.8,8.4,b),.22),[0,.5,1],[0,.25,.5,.75,1],'#121a1e',()=>[0,s,0])}
   boxMesh(out,20.6,0,2.5,5,19,.45,'#1a242a');
  }
  if(model==='suv')for(const s of [-1,1]){
   for(let i=0;i<4;i++){const a=S.roofPoint(s*.86,.08+i*.2,.75),b=S.roofPoint(s*.86,.28+i*.2,.75);bodyPart(out,a,b,[.3,.3],[.3,.3],'#232c30',false)}
   for(const t of [.08,.88]){const a=S.roofPoint(s*.86,t);boxMesh(out,a[0],a[1],a[2]-.1,1.1,.5,.9,'#232c30')}
  }
  if(p.taxi){
   boxMesh(out,-3,0,roof-.1,3,7.5,2.4,'#f8e6ab');for(const s of [-1,1])boxMesh(out,-3+s*1.55,0,roof+.6,.1,5,1,'#283840');
   for(const s of [-1,1])for(let n=0;n<10;n++){const x=-8.6+n*1.72,z=S.shoulder(x)-3.9;face(out,[[x,z],[x+1.6,z],[x+1.6,z+1.1],[x,z+1.1]].map(([a,b])=>S.sidePoint(s,a,b,.12)),n%2?'#f7d96c':'#24303a')}
  }
  if(p.police){boxMesh(out,-3,0,roof-.1,2.6,12.5,.7,'#243b4c');boxMesh(out,-3,-3.4,roof+.6,2.2,4.8,1.1,'#56bbfa');boxMesh(out,-3,3.4,roof+.6,2.2,4.8,1.1,'#f4516e')}
  const shape=carShape[model];if(shape)for(const f of out){f.pts=f.pts.map(v=>v.map((q,i)=>q*shape[i]));if(f.normals)f.normals=f.normals.map(v=>unit(v.map((q,i)=>q/shape[i])))}
  if(carMeshes.size>90)carMeshes.clear();
  carMeshes.set(key,out);return out;
 }
 // Round parts: 12 sides close up, 8 on figures a few steps away. Small details
 // give their own number. Only the figure builders change this setting.
 let fine=true;
 const sides=(detail,low)=>typeof detail==='number'?(fine?detail:Math.max(4,detail-2)):detail?(fine?12:8):low;
 function bodyPart(out,from,to,r1,r2,color,detail=true){
  // Connect two circular cross sections along the actual limb axis.
  const dx=to[0]-from[0],dy=to[1]-from[1],dz=to[2]-from[2],len=Math.hypot(dx,dy,dz)||1;
  let ux=dz/len,uy=0,uz=-dx/len;let ul=Math.hypot(ux,uz);if(ul<.001){ux=1;uz=0;ul=1}ux/=ul;uz/=ul;
  const vx=dy/len*uz-dz/len*uy,vy=dz/len*ux-dx/len*uz,vz=dx/len*uy-dy/len*ux;
  const n=sides(detail,4),ring=(p,r)=>Array.from({length:n},(_,i)=>{const a=(i+.5)*Math.PI*2/n,c=Math.cos(a)*r[0],s=Math.sin(a)*r[1];return[p[0]+ux*c+vx*s,p[1]+uy*c+vy*s,p[2]+uz*c+vz*s]});
  const a=ring(from,r1),b=ring(to,r2);face(out,a,color,.80);face(out,b,color,1.08);
  const na=a.map(p=>unit(p.map((v,i)=>(v-from[i])))),nb=b.map(p=>unit(p.map((v,i)=>(v-to[i]))));
  for(let i=0;i<n;i++){const j=(i+1)%n;face(out,[a[i],a[j],b[j],b[i]],color,.92,[na[i],na[j],nb[j],nb[i]])}
 }
 const spherePatches=new Map();
 // One continuous skin along a bent path: no balls or seams at shoulder, elbow or knee.
 // Each corner also keeps its place on the limb (rest), so cloth and pores stick to it.
 function tube(out,path,radii,color,n,caps=3){
  if(fine&&n>7&&path.length>2){
   const P=[],R=[],at=(list,i)=>list[Math.max(0,Math.min(list.length-1,i))],curve=(a,b,c,d,t)=>b.map((v,k)=>v+.5*t*((c[k]-a[k])+t*(2*a[k]-5*v+4*c[k]-d[k]+t*(3*(v-c[k])+d[k]-a[k]))));
   for(let i=0;i<path.length-1;i++)for(const t of [0,.5]){P.push(curve(at(path,i-1),path[i],path[i+1],at(path,i+2),t));R.push(curve(at(radii,i-1),radii[i],radii[i+1],at(radii,i+2),t))}
   P.push(path.at(-1));R.push(radii.at(-1));path=P;radii=R;
  }
  const m=path.length,dir=path.map((q,i)=>{const a=path[Math.max(0,i-1)],b=path[Math.min(m-1,i+1)],u=i?unit(q.map((v,k)=>v-a[k])):null,w=i<m-1?unit(b.map((v,k)=>v-q[k])):null;return unit([0,1,2].map(k=>(u?u[k]:0)+(w?w[k]:0)))});
  let u=Math.abs(dir[0][0])<.92?[1,0,0]:[0,0,-Math.sign(dir[0][0])],L=0;const rings=[],normals=[],rest=[];
  for(let i=0;i<m;i++){
   const t=dir[i],d=u[0]*t[0]+u[1]*t[1]+u[2]*t[2];u=unit(u.map((v,k)=>v-t[k]*d));
   const v=[t[1]*u[2]-t[2]*u[1],t[2]*u[0]-t[0]*u[2],t[0]*u[1]-t[1]*u[0]],[a,b]=radii[i];
   if(i)L+=Math.hypot(...path[i].map((q,k)=>q-path[i-1][k]));
   const A=radii[Math.max(0,i-1)],B=radii[Math.min(m-1,i+1)],span=Math.hypot(...path[Math.min(m-1,i+1)].map((q,k)=>q-path[Math.max(0,i-1)][k]))||1,slope=-(B[0]+B[1]-A[0]-A[1])/2/span;
   const row=[],nor=[],own=[];
   for(let k=0;k<n;k++){const w=(k+.5)*2*Math.PI/n,c=Math.cos(w),q=Math.sin(w),c2=c/a,q2=q/b,l=Math.hypot(c2,q2);row.push(path[i].map((z,j)=>z+u[j]*c*a+v[j]*q*b));nor.push(unit([0,1,2].map(j=>(u[j]*c2+v[j]*q2)/l+t[j]*slope)));own.push([c*a,q*b,L])}
   rings.push(row);normals.push(nor);rest.push(own);
  }
  if(caps&1){face(out,rings[0],color,.85);out.at(-1).rest=rest[0]}
  if(caps&2){face(out,rings[m-1],color,1);out.at(-1).rest=rest[m-1]}
  for(let i=1;i<m;i++)for(let k=0;k<n;k++){const j=(k+1)%n;face(out,[rings[i-1][k],rings[i-1][j],rings[i][j],rings[i][k]],color,.95,[normals[i-1][k],normals[i-1][j],normals[i][j],normals[i][k]]);out.at(-1).rest=[rest[i-1][k],rest[i-1][j],rest[i][j],rest[i][k]]}
 }
 // Shoe: stitched upper over a pale sole that bends up at the toe.
 const shoes=new Map();
 function shoeShape(color,pale){
  const key=color+pale+fine;if(shoes.has(key))return shoes.get(key);if(shoes.size>90)shoes.clear();
  const o=[],rows=[[-1.5,.5,1.35],[-1.36,.82,2.1],[-.7,.98,2.42],[.1,1,2.36],[.75,1.05,1.98],[1.5,1.16,1.52],[2.3,1.15,1.24],[2.9,.88,1.02],[3.22,.42,.78]],n=fine?10:6,up=x=>.05*Math.max(0,x-1.7)**2;
  const ring=([x,w,h])=>Array.from({length:n+1},(_,i)=>{const a=Math.PI*i/n,c=Math.cos(a),q=Math.sin(a);return [x,w*Math.sign(c)*Math.abs(c)**.72,.5+up(x)+(h-.5)*q**.82]});
  const R=rows.map(ring),nor=(j,i)=>{const a=R[Math.max(0,j-1)][i],b=R[Math.min(R.length-1,j+1)][i],c=R[j][Math.max(0,i-1)],d=R[j][Math.min(n,i+1)],u=b.map((v,k)=>v-a[k]),w=d.map((v,k)=>v-c[k]),m=unit([u[1]*w[2]-u[2]*w[1],u[2]*w[0]-u[0]*w[2],u[0]*w[1]-u[1]*w[0]]);return m[1]*R[j][i][1]+m[2]*(R[j][i][2]-.5)<0?m.map(v=>-v):m};
  for(let j=1;j<R.length;j++)for(let i=0;i<n;i++)face(o,[R[j-1][i],R[j][i],R[j][i+1],R[j-1][i+1]],color,1,[nor(j-1,i),nor(j,i),nor(j,i+1),nor(j-1,i+1)]);
  face(o,R[0],color);face(o,R.at(-1),color);
  const sole=rows.map(([x,w])=>[x*1.03,w*1.07+.03]),edge=[...sole.map(([x,w])=>[x,w]),...sole.slice().reverse().map(([x,w])=>[x,-w])];
  for(let i=0;i<edge.length;i++){const a=edge[i],b=edge[(i+1)%edge.length],q=unit([b[1]-a[1],a[0]-b[0],0]).map(v=>-v),f=([x,y],z)=>[x,y,z+up(x)];face(o,[f(a,.06),f(b,.06),f(b,.58),f(a,.58)],pale,1,[q,q,q,q])}
  for(let j=1;j<rows.length;j++){const a=sole[j-1],b=sole[j];face(o,[[a[0],a[1],.58+up(a[0])],[b[0],b[1],.58+up(b[0])],[b[0],-b[1],.58+up(b[0])],[a[0],-a[1],.58+up(a[0])]],pale,.9)}
  if(fine){const top=x=>{let j=1;while(j<rows.length-1&&rows[j][0]<x)j++;const a=rows[j-1],b=rows[j],t=(x-a[0])/(b[0]-a[0]);return a[2]+(b[2]-a[2])*t+up(x)+.05};for(let i=0;i<4;i++){const x=.45+i*.38;tube(o,[[x,-.52,top(x)-.14],[x+.05,0,top(x)+.03],[x,.52,top(x)-.14]],[[.075,.075],[.075,.075],[.075,.075]],pale,4,0)}}
  for(const f of o)f.rest=f.pts;
  shoes.set(key,o);return o;
 }
 function ellipsoid(out,center,radii,color,detail=true,minLatitude=-Math.PI/2){
  const n=sides(detail,7),rows=Math.max(4,Math.round(n/2)),key=n+':'+rows+':'+minLatitude;
  if(!spherePatches.has(key)){const patches=[];for(let j=0;j<rows;j++){const a=minLatitude+(Math.PI/2-minLatitude)*j/rows,b=minLatitude+(Math.PI/2-minLatitude)*(j+1)/rows;for(let i=0;i<n;i++){const u=i*Math.PI*2/n,v=(i+1)*Math.PI*2/n;patches.push([[Math.cos(u)*Math.cos(a),Math.sin(u)*Math.cos(a),Math.sin(a)],[Math.cos(v)*Math.cos(a),Math.sin(v)*Math.cos(a),Math.sin(a)],[Math.cos(v)*Math.cos(b),Math.sin(v)*Math.cos(b),Math.sin(b)],[Math.cos(u)*Math.cos(b),Math.sin(u)*Math.cos(b),Math.sin(b)]])}}spherePatches.set(key,patches)}
  for(const pts of spherePatches.get(key))face(out,pts.map(p=>p.map((v,i)=>center[i]+v*radii[i])),color,.94,pts.map(p=>unit(p.map((v,i)=>v/radii[i]))));
 }
 // The face is one continuous sculpted surface: brow, sockets, nose, cheekbones, lips
 // and chin are hollows and swellings of the same skin. Colours blend from corner to
 // corner, so lips, stubble and warm cheeks have no hard edges.
 const PROFILE=[[27.2,.98,.5,.5],[27.42,.9,.96,.84],[27.72,.78,1.38,1.14],[28.5,.45,2,1.63],[29.5,.14,2.36,2.02],[30.5,0,2.5,2.14],[31.7,-.1,2.5,2.16],[32.7,-.18,2.16,1.98],[33.5,-.2,1.3,1.28]];
 const FACE_ROWS={near:[27.2,27.4,27.66,27.95,28.2,28.4,28.56,28.67,28.77,28.87,28.96,29.06,29.18,29.31,29.44,29.58,29.73,29.9,30.1,30.3,30.48,30.66,30.84,31.02,31.2,31.42,31.75,32.2,32.8,33.5],mid:[27.2,27.5,28,28.45,28.75,28.88,29.05,29.35,29.7,30.1,30.65,31.15,31.7,32.5,33.5]};
 const bell=(v,m,w)=>Math.exp(-(((v-m)/w)**2));
 function sculptFace(out,skin,hair,seed,woman,bald,near,bearded=false){
  // A trimmed full beard: along the jaw, over the chin and as a moustache.
  const whiskers=(y,z)=>{const Y=Math.abs(y),line=28.72+1.5*clampLength((Y-.95)/1.05,0,1)**1.6,low=clampLength((line-z)/.3,0,1),lipGap=1-bell(y,0,.5)*bell(z,28.84,.17),upper=bell(z,29.2,.15)*clampLength((1.02-Y)/.25,0,1);return Math.max(low*lipGap,upper)};
  const rows=near?FACE_ROWS.near:FACE_ROWS.mid,n=near?36:16,own=k=>noise(seed+.7,k)-.5;
  const wideNose=1+own(1.3)*.5,longNose=own(2.9)*.16,jaw=(woman?-.1:.07)+own(4.1)*.14,brow=(woman?.07:.17)+own(5.3)*.06,cheek=.12+own(6.7)*.1,full=(woman?1.25:.9)+own(7.9)*.35,chin=(woman?.1:.2)+own(8.5)*.12;
  const base=z=>{let i=0;while(i<PROFILE.length-2&&z>PROFILE[i+1][0])i++;const a=PROFILE[i],b=PROFILE[i+1],p=PROFILE[Math.max(0,i-1)],q=PROFILE[Math.min(PROFILE.length-1,i+2)],d=b[0]-a[0],t=(z-a[0])/d;
   return [1,2,3].map(k=>{const m=(b[k]-p[k])/(b[0]-p[0])*d,w=(q[k]-a[k])/(q[0]-a[0])*d;return a[k]+(b[k]-a[k])*t*t*(3-2*t)+m*t*(1-t)**2-w*t*t*(1-t)})};
  function push(y,z){
   const Y=Math.abs(y),tip=29.72-longNose;
   let d=brow*bell(z,31.16,.27)*Math.exp(-(((Y-.75)/.85)**4))-.25*bell(Y,.9,.44)*bell(z,30.66,.34)+cheek*bell(Y,1.35,.5)*bell(z,29.95,.5)-.1*bell(Y,1.15,.4)*bell(z,29,.5);
   // Nose: a narrow bridge that widens into tip and nostrils, cut off below.
   const down=clampLength((31.05-z)/(31.05-tip),0,1),below=z<tip?Math.exp(-(((tip-z)/.2)**2)):1;
   d+=(.1+.6*down**1.25)*below*bell(y,0,(.2+.17*down)*wideNose)*(z<31.3?1:Math.exp(-(((z-31.3)/.25)**2)))+.2*bell(Y,.36*wideNose,.15)*bell(z,tip-.06,.17);
   d-=.05*bell(y,0,.1)*bell(z,29.24,.13);
   const mouth=Math.exp(-((Y/.62)**4));d+=mouth*full*(.13*bell(z,29.02,.11)+.17*bell(z,28.73,.13)*bell(y,0,.62))-.1*mouth*bell(z,28.88,.05)-.07*bell(z,28.45,.14)*bell(y,0,.6);
   return d+chin*bell(y,0,.62)*bell(z,27.85,.32)+(bearded?.13*whiskers(y,z):0);
  }
  const grid=rows.map(z=>{const [xc,rx,ry]=base(z),wide=ry*(1+jaw*bell(z,28.4,.75));return Array.from({length:n},(_,i)=>{const t=2*i/n-1,a=Math.PI*(near?.3*t+.7*t**3:.5*t+.5*t**3),c=Math.cos(a),q=Math.sin(a),y=wide*Math.sign(q)*Math.abs(q)**.94,f=c>0?Math.min(1,c*2.2):0;return [xc+rx*c+push(y,z)*f,y+Math.sign(y)*.04*bell(z,30.1,.6)*(1-f),z]})});
  const normal=grid.map((row,j)=>row.map((v,i)=>{const a=row[(i+n-1)%n],b=row[(i+1)%n],c=grid[Math.max(0,j-1)][i],d=grid[Math.min(rows.length-1,j+1)][i],u=b.map((q,k)=>q-a[k]),w=d.map((q,k)=>q-c[k]),m=unit([u[1]*w[2]-u[2]*w[1],u[2]*w[0]-u[0]*w[2],u[0]*w[1]-u[1]*w[0]]);return m[0]*v[0]+m[1]*v[1]+m[2]*(v[2]-30.4)<0?m.map(q=>-q):m}));
  const S=rgb(skin).map(v=>v/255),H=rgb(hair).map(v=>v/255),red=rgb(blendHex(skin,'#a33f38',.5)).map(v=>v/255),lip=rgb(blendHex(skin,woman?'#a83d44':'#9c5148',woman?.6:.42)).map(v=>v/255),shadeTone=rgb(blendHex(skin,'#4a2a2c',.35)).map(v=>v/255);
  const mix=(a,b,t)=>a.map((v,k)=>v+(b[k]-v)*t);
  const paint=(v,i)=>{
   const [x,y,z]=v,Y=Math.abs(y),front=x>.2?Math.min(1,(x-.2)*.8):0;let c=S;
   c=mix(c,red,front*(.22*bell(Y,1.3,.55)*bell(z,29.75,.5)+.2*bell(y,0,.35)*bell(z,29.7,.25)));
   c=mix(c,shadeTone,front*(.42*bell(Y,.88,.42)*bell(z,30.5,.24)+.22*bell(z,30.95,.12)*bell(Y,.9,.4)));
   // Soft shadow under nose and lip, beside the nostrils and along the laugh lines.
   c=mix(c,shadeTone,front*Math.min(.6,.36*bell(z,28.4,.13)*bell(y,0,.5)+.3*bell(z,29.38,.1)*bell(y,0,.45)+.24*bell(Y,.5,.12)*bell(z,29.75,.35)+.2*bell(Y,.62+.9*(29.6-z)*.35,.09)*bell(z,29.2,.3)+.2*bell(Y,1.75,.35)*bell(z,29,.7)));
   if(!woman){const beard=front*clampLength((29.5-z)/.5,0,1)*(1-.8*bell(y,0,.5)*bell(z,28.88,.2));c=mix(c,H,beard*(.1+.14*(noise(seed,9.1)))*(.8+.4*noise(i*3.1,z)))}
   if(bearded)c=mix(c,H,(x>-.7?1:0)*whiskers(y,z)*(.8+.16*noise(i*2.3,z*5)));
   const h=.23*(1-Math.min(1,(Y/.68)**2)),w=h>.01?clampLength(1.35-Math.abs(z-28.88)/h,0,1):0;c=mix(c,lip,front*Math.min(1,w*1.3));
   if(Y<.6)c=mix(c,[.2,.07,.07],front*.75*bell(z,28.87,.045)*(1-(Y/.6)**4));
   const k=.97+.06*noise(i*1.7,z*3.3);return c.map(q=>Math.min(1,q*k));
  };
  const cols=grid.map(row=>row.map(paint));
  for(let j=1;j<rows.length;j++)for(let i=0;i<n;i++){
   const k=(i+1)%n;if(!bald&&grid[j][i][0]<-.5&&rows[j]>30.3)continue;
   face(out,[grid[j-1][i],grid[j-1][k],grid[j][k],grid[j][i]],skin,1,[normal[j-1][i],normal[j-1][k],normal[j][k],normal[j][i]]);const f=out.at(-1);f.mat=13;f.cols=[cols[j-1][i],cols[j-1][k],cols[j][k],cols[j][i]];
  }
  face(out,grid[0],skin,.8);
  return {surface:(y,z)=>{const [xc,rx,ry]=base(z);return xc+rx*Math.sqrt(Math.max(0,1-(y/ry)**2))+push(y,z)}};
 }
 // An eyeball behind two lids. The opening between them is almond shaped.
 function eyeOf(out,x,side,skin,hair,iris,near,woman,closed=false){
  const R=.43,cy=side*.9,cz=30.66,at=(az,lat,r)=>[x+r*Math.cos(lat)*Math.cos(az),cy+r*Math.cos(lat)*Math.sin(az),cz+r*Math.sin(lat)],out1=(az,lat)=>[Math.cos(lat)*Math.cos(az),Math.cos(lat)*Math.sin(az),Math.sin(lat)];
  const n=near?10:4,A=1.12,top=a=>closed?-.25*Math.cos(a/A*1.45)**.9+.02:.235*Math.cos(a/A*1.45)**.75+.035*side*a,low=a=>-.25*Math.cos(a/A*1.45)**.9;
  const strip=(f,g,r,color,light,mat,lift=0)=>{for(let i=0;i<n;i++){const a=-A+2*A*i/n,b=-A+2*A*(i+1)/n;face(out,[at(a,f(a),r),at(b,f(b),r),at(b,g(b),r+lift),at(a,g(a),r+lift)],color,light,[out1(a,f(a)),out1(b,f(b)),out1(b,g(b)),out1(a,g(a))]);if(mat)out.at(-1).mat=mat}};
  const white=strip(low,top,R,'#e9e4dc',1,13),disc=(r,d,c,m=near?14:7,u=0,v=0)=>{face(out,Array.from({length:m},(_,i)=>{const a=i*2*Math.PI/m,p=[x+R-.006+d,cy+u+r*Math.cos(a),cz+v+Math.max(-.1,Math.min(.1,r*Math.sin(a)))];return p}),c,1.05,Array.from({length:m},()=>[1,0,0]));out.at(-1).mat=13};
  if(!closed){disc(.205,.006,blendHex(iris,'#15110f',.45));disc(.175,.01,iris);disc(.085,.014,'#0d0b0a');if(near)disc(.032,.03,'#ffffff',6,-.06,.06)}
  const lid=blendHex(skin,'#6b3a34',.12);
  strip(top,a=>Math.max(top(a)+.2,.98),R+.035,lid,1,13,.05);strip(a=>Math.min(low(a)-.15,-.85),low,R+.05,lid,.98,13,-.02);
  // Lash line on the upper lid, a fainter one below.
  strip(top,a=>top(a)+(woman?.13:.08)*Math.cos(a/A*1.3),R+.055,blendHex(hair,'#140f0d',.75),.9,13);if(near)strip(a=>low(a)-.035,low,R+.06,blendHex(skin,'#3a2320',.5),.95,13);
  return white;
 }
 const headMeshes=new Map();
 function headMesh(skin,hair,detail,style,shades=false,person=0,closed=false){
  const key=skin+hair+detail+style+shades+fine+person+closed,woman=style===3||style===4||style===6;
  if(headMeshes.has(key))return headMeshes.get(key);
  if(headMeshes.size>140)headMeshes.clear();
  const head=[],n=detail?fine?30:14:7;
  // Oval sections from the chin through jaw, cheekbones, temples and crown.
  function ring(x,z,rx,ry,tilt=0,part=0,rough=0){
   return Array.from({length:n},(_,i)=>{
    const a=2*Math.PI*i/n,c=Math.cos(a),s=Math.sin(a);
    return [x+rx*c,ry*s,z+tilt*c+part*s+rough*(noise(i*3.1,style+2)-.5)];
   });
  }
  function shell(rows,color,strands=0){
   for(let j=1;j<rows.length;j++)for(let i=0;i<n;i++){
    const k=(i+1)%n,a=rows[j-1],b=rows[j],pts=[a[i],a[k],b[k],b[i]];
    face(head,pts,color,1,pts.map(([x,y,z])=>unit([x+.1,y*1.18,(z-30.6)*.72])));
    // Strands: neighbouring locks differ slightly all the way to the crown.
    if(strands)head.at(-1).tone=1-strands*.3+.6*strands*noise(i*7.3+.2,style+1);
   }
   face(head,rows[0],color,.82);face(head,rows[rows.length-1],color,1.02,rows[rows.length-1].map(()=>[0,0,1]));
  }
  const skull=detail?sculptFace(head,skin,hair,person+style*3.7,woman,false,fine,style===2):null;
  if(!detail)shell([ring(.73,27.7,1.32,1.23,-.25),ring(.24,28.7,2.1,1.84),ring(0,30.4,2.54,2.18),ring(-.12,32,2.48,2.16),ring(-.18,33.15,1.97,1.88)],skin);
  const height=[.14,.3,.02,.26,.2,0,.2][style];
  // Under a cap only the hair below the sweatband exists, so nothing pokes through.
  if(style===5)shell([ring(-.13,30.7,2.56,2.2,1.5,0,.12),ring(-.2,31.6,2.52,2.22,.5),ring(-.25,32.3,2.2,2.02,0)],hair,.1);
  else if(detail)shell([ring(-.13,30.75,2.64,2.25,1.72,style===1?.46:0,.3),ring(-.18,31.7,2.7,2.34,1.05,0,.1),ring(-.22,32.65+height*.3,2.58,2.3,.5),ring(-.24,33.5+height*.7,2.06,1.94,.2),ring(-.25,34+height,1.3,1.26,.05),ring(-.25,34.22+height,.5,.5)],hair,.16);
  else shell([ring(-.13,30.75,2.65,2.26,1.72),ring(-.22,32.45,2.63,2.34,.4),ring(-.22,33.68+height,1.9,1.8,.1),ring(-.25,34.1+height,.8,.8)],hair);
  // Loose strands break up the hairline over the forehead and temples.
  if(detail&&fine&&style!==5)for(let i=0;i<26;i++){
   const a=-1.3+2.6*i/25,w=.06+.04*noise(i,style+4),drop=(style===1?.5:.2)+.5*noise(i*2.7,style+9)*(.5+noise(i*.9,style)),at=(b,z,o)=>[-.13+(2.68+o)*Math.cos(b),(2.3+o)*Math.sin(b),30.75+1.72*Math.cos(b)+z],lean=.1*(noise(i,7.3)-.5);
   face(head,[at(a-w,.3,0),at(a+w,.3,0),at(a+w*.5+lean,-drop*.6,.02),at(a+lean*1.6,-drop,-.03),at(a-w*.6+lean,-drop*.6,.02)],hair,1,Array.from({length:5},()=>unit([2.6*Math.cos(a),2.7*Math.sin(a),1.3])));
   head.at(-1).tone=.92+.16*noise(i*5.1,style+3);
  }
  const brow=blendHex(hair,skin,.18);
  if(detail){
   for(const side of [-1,1]){
    // Ear: rim, hollow and lobe.
    const ear=Array.from({length:9},(_,i)=>{const a=-2.05+i*.55,r=i>6?.86:1;return [-.3+.4*Math.cos(a)*r,side*(2.17+.15*Math.sin(Math.min(1,i/7)*Math.PI)),30.28+.66*Math.sin(a)*r]});
    ellipsoid(head,[-.27,side*2.13,30.2],[.36,.16,.6],blendHex(skin,'#7a3a30',.2),8);
    for(let i=1;i<9;i++){bodyPart(head,ear[i-1],ear[i],[.1,.11],[.1,.11],skin,fine?6:4);if(fine)ellipsoid(head,ear[i],[.1,.1,.1],skin,6)}
    ellipsoid(head,[-.12,side*2.17,29.68],[.18,.12,.2],skin,6);
    if(!shades)eyeOf(head,skull.surface(side*.9,30.66)-(fine?.27:.3),side,skin,hair,['#4a3222','#3a2a20','#54737f','#5d6a45'][Math.floor(noise(hair.charCodeAt(3)+person,skin.charCodeAt(5))*4)],fine,woman,closed);
    // Brows grow from short hairs along the ridge.
    const ridge=t=>{const y=side*(.4+1.08*t),z=31.2+.2*Math.sin(Math.min(1,t*1.35)*Math.PI*.62)-.1*t;return [skull.surface(y,z)+.035,y,z]},hairs=fine?9:3;
    for(let i=0;i<hairs;i++){const t=i/hairs,a=ridge(t),b=ridge(t+1.25/hairs),w=(woman?.055:.085)*(1-.55*t);face(head,[[a[0],a[1],a[2]-w],[b[0],b[1],b[2]-w*.7],[b[0]-.02,b[1],b[2]+w*.8],[a[0]-.02,a[1],a[2]+w]],brow,.9+.2*noise(i,style),Array.from({length:4},()=>unit([1,side*.35,.2])));head.at(-1).mat=14}
    if(fine)ellipsoid(head,[skull.surface(side*.2,29.6)-.07,side*.19,29.5],[.12,.1,.07],blendHex(skin,'#2a1210',.75),5);
    if(style===1)ellipsoid(head,[-1.28,side*1.56,30.75],[1.4,.92,2.3],hair,10);
   }
   if(style===2&&!skull)ellipsoid(head,[1.5,0,27.72],[.74,1.2,.6],hair,10);
   if(style===4||style===6){
    // Shoulder-length hair or a ponytail, kept behind the face.
    ellipsoid(head,[-1.05,0,31.2],[1.95,2.42,2.6],hair,10);
    if(style===4){
     // Hair falls in one sheet of soft waves from the temples around the back.
     const m=fine?30:12,levels=fine?[32.4,31.4,30.3,29.2,28.1,27,26,25.1]:[32.4,30.3,28.1,25.3],from=1.16,at=(j,i)=>{const a=from+(2*Math.PI-2*from)*i/m,z=levels[j],t=(32.4-z)/7.3,wave=.11*Math.sin(z*1.9+i*.9)*t,r=1+.05*Math.sin(Math.PI*t)-.12*t*t,edge=1-.1*t*Math.abs(Math.cos((a-Math.PI)*.5))**8;
      return [-.2+(2.74*r+wave)*Math.cos(a)*edge,(2.42*r+wave)*Math.sin(a),z-(j===levels.length-1?.9*noise(i*2.3,person+4):0)+.35*Math.max(0,Math.cos(a))*(1-t)]};
     for(let j=1;j<levels.length;j++)for(let i=0;i<m;i++){const q=[at(j-1,i),at(j-1,i+1),at(j,i+1),at(j,i)];face(head,q,hair,1,q.map(([x,y])=>unit([x+.2,y*1.15,.28-.06*j])));head.at(-1).tone=.86+.26*noise(i*3.7,style+2)}
    }
    else{ellipsoid(head,[-2.7,0,32.1],[.62,.62,.62],hair,10);tube(head,[[-2.5,0,32.2],[-3.25,0,31.6],[-3.6,0,30.2],[-3.55,.1,28.6],[-3.25,.05,27]],[[.45,.45],[.6,.62],[.74,.78],[.6,.64],[.08,.12]],hair,10)}
   }
   if(style===5){
    const cap=['#9b3038','#2c4a6d','#d9d4c6'][(hair.charCodeAt(1)+skin.charCodeAt(3))%3];
    // Six stitched panels, a thin band and a curved peak with an underside.
    const m=fine?24:12,H=[31.6,32.1,32.8,33.5,34,34.3],wide=q=>Math.sqrt(Math.max(0,1-((q-31.7)/2.68)**2)),at=(j,i)=>{const a=i*2*Math.PI/m,k=(j===5?.28:wide(H[j]))*(1-.012*(i%(m/6)===0));return [-.2+2.78*k*Math.cos(a)+(j<2?.05*Math.cos(a):0),2.45*k*Math.sin(a),H[j]+(j<1?.12*Math.cos(a):0)]},no=(j,i)=>{const a=i*2*Math.PI/m,u=(H[j]-31.7)/2.68;return unit([Math.cos(a),Math.sin(a),1.1*u/Math.max(.15,wide(H[j]))])};
    for(let j=1;j<6;j++)for(let i=0;i<m;i++){face(head,[at(j-1,i),at(j-1,i+1),at(j,i+1),at(j,i)],j===1?blendHex(cap,'#101418',.16):cap,1,[no(j-1,i),no(j-1,i+1),no(j,i+1),no(j,i)]);head.at(-1).mat=15}
    face(head,Array.from({length:m},(_,i)=>at(5,i)),cap);head.at(-1).mat=15;
    const peak=(t,r)=>{const y=1.95*t,x=2.3*Math.sqrt(1-(y/2.55)**2)-.1;return [x+r*1.95*Math.sqrt(Math.max(0,1-t**4*.82)),y*(1-.08*r),31.78-.34*t*t-.16*r]};
    for(let i=0;i<8;i++)for(let r=0;r<2;r++){const a=-1+i/4,b=a+.25,q=r/2,w=q+.5;for(const d of [0,-.09]){face(head,[[a,q],[a,w],[b,w],[b,q]].map(([t,u])=>{const v=peak(t,u);return [v[0],v[1],v[2]+d]}),d?blendHex(cap,'#101418',.4):cap,d?.7:1,Array.from({length:4},()=>unit([.12,(a+.12)*.35,d?-1:1])));head.at(-1).mat=15}}
    ellipsoid(head,[-.2,0,34.32],[.2,.2,.1],cap,false);
   }
   if(style!==5){
    // Layered locks follow the growth from the crown, so the outline is never smooth.
    const flowing=style===4||style===6||style===3,count=fine?flowing?120:160:34,rz=2.78+height,point=(a,b,d)=>[-.2+(2.74+d)*Math.sin(b)*Math.cos(a),(2.38+d)*Math.sin(b)*Math.sin(a),31.55+(rz+d)*Math.cos(b)];
    for(let i=0;i<count;i++){
     const h=k=>noise(i*1.37+style*11+person,k),u=(i+.5)/count,front=.5+.5*Math.cos(i*2.399963),limit=1.72-.44*front**2,a=i*2.399963+.3*h(2.2),b=.1+(limit-.1)*u**.62,long=(flowing?.55:.34)+.25*h(4.1),turn=(style===0?-.5*front:.16)*(h(5.3)+.3),w=(.13+.1*h(6.6))*(flowing?1.1:1)*(fine?1:1.9),lift=(style===1?.2:style===2?.05:.11)*(.4+h(7.9));
     const q=t=>[a+turn*t,Math.min(limit+.1,b+long*t),.03+lift*Math.sin(Math.PI*Math.min(1,t*1.25))*(1-.25*t)],strip=[[0,.35],[.35,1],[.7,.75],[1,.06]].map(([t,k])=>{const [m,n,d]=q(t),e=w*k/Math.max(.35,Math.sin(n));return [point(m-e,n,d),point(m+e,n,d)]});
     for(let k=1;k<4;k++){const pts=[strip[k-1][0],strip[k-1][1],strip[k][1],strip[k][0]];face(head,pts,hair,1,pts.map(([x,y,z],c)=>unit([x+.1+(c===1||c===2?-.18:.18)*Math.sin(a),y*1.18+(c===1||c===2?.18:-.18)*Math.cos(a),(z-30.6)*.72])));head.at(-1).tone=.92+.18*h(9.4)}
    }
   }
   if(style===3){ellipsoid(head,[-2.3,0,33.2],[1.1,1.2,1.1],hair,10)}
  }
  // People are about six and a half heads tall, so the head is set smaller on the neck.
  for(const f of head){f.rest=f.pts;f.pts=f.pts.map(headSize)}
  headMeshes.set(key,head);return head;
 }
 function headSize([x,y,z]){return [x*.8,y*.8,26.75+(z-27.2)*.82]}
 // Heel strike, flat foot and push-off: negative values lift the heel.
 function footPitch(phase){
  if(phase<.1)return .34*(1-phase/.1);
  if(phase<.3)return 0;
  if(phase<.5)return -.62*((phase-.3)/.2)**1.6;
  const u=(phase-.5)*2;return u<.45?-.62*(1-u/.45)-.1*Math.sin(Math.PI*u/.45):.34*((u-.45)/.55)**1.3;
 }
 function blendHex(a,b,t){
  const p=rgb(a),q=rgb(b);return '#'+p.map((v,i)=>Math.round(v+(q[i]-v)*t).toString(16).padStart(2,'0')).join('');
 }
 // Hands are modelled once (fingers forward, back of the hand up) and then placed.
 const handShapes=new Map();
 function handShape(mode,side,skin,detail){
  const key=mode+side+skin+detail+fine;if(handShapes.has(key))return handShapes.get(key);
  if(handShapes.size>120)handShapes.clear();
  const o=[];
  if(!detail||!fine){ellipsoid(o,[.75,0,0],mode==='fist'?[.95,.74,.66]:[1.25,.66,.4],skin,5);if(detail)bodyPart(o,[.3,-side*.5,-.1],[1.1,-side*.8,-.3],[.24,.24],[.18,.18],skin,4);handShapes.set(key,o);return o}
  const open=mode==='open',flat=mode==='flat';
  bodyPart(o,[-.15,0,0],[.5,0,.02],[.4,.5],[.42,.66],skin,8);
  bodyPart(o,[.5,0,.02],[1.3,0,.06],[.42,.66],[.32,.74],skin,8);
  for(let n=0;n<4;n++){
   const y=side*(-.55+n*.365),long=[.92,1.06,1,.78][n],r=n===3?.15:.175;
   const path=open?[[1.22,y,.06],[1.22+long*.52,y*1.02,-.04],[1.16+long,y,-.3]]:
    flat?[[1.22,y,.06],[1.24+long*.6,y*1.1,.04],[1.22+long*1.1,y*1.12,-.04]]:
    [[1.16,y,.12],[1.66,y,-.02],[1.62,y,-.5],[1.02,y,-.62]];
   tube(o,path,path.map((_,k)=>{const q=r*(k===0?1.12:k===path.length-1?.84:1);return [q,q]}),skin,8);
   if(open||flat){const [a,b]=path.slice(-2),d=unit(b.map((v,i)=>v-a[i]));face(o,[[-.02,-.1],[-.02,.1],[.17,.08],[.17,-.08]].map(([u,w])=>[b[0]+d[0]*u,b[1]+w,b[2]+d[2]*u+r*.9]),blendHex(skin,'#f6d9cc',.45),1,Array.from({length:4},()=>[0,0,1]));o.at(-1).mat=13}
   if(!open&&!flat)ellipsoid(o,path[0],[.24,.2,.22],skin,5);
   else ellipsoid(o,path.at(-1),[r,r,r],skin,5);
  }
  const t=-side;
  if(open||flat){bodyPart(o,[.25,t*.5,-.08],[.85,t*.92,-.22],[.25,.26],[.2,.2],skin,8);bodyPart(o,[.85,t*.92,-.22],[1.35,t*.98,-.34],[.2,.2],[.14,.14],skin,5)}
  else{bodyPart(o,[.3,t*.5,-.16],[.95,t*.72,-.5],[.27,.27],[.22,.22],skin,8);bodyPart(o,[.95,t*.72,-.5],[1.5,t*.26,-.72],[.22,.22],[.17,.17],skin,8)}
  handShapes.set(key,o);return o;
 }
 // Put a finished part at a point, pointing along one direction.
 function attach(out,shape,at,forward,up,scale=1){
  const f=unit(forward),d=f[0]*up[0]+f[1]*up[1]+f[2]*up[2];
  const w=unit(up.map((v,i)=>v-f[i]*d)),r=[w[1]*f[2]-w[2]*f[1],w[2]*f[0]-w[0]*f[2],w[0]*f[1]-w[1]*f[0]];
  const turn=([x,y,z],s)=>[0,1,2].map(i=>(f[i]*x+r[i]*y+w[i]*z)*s);
  for(const q of shape)out.push({...q,pts:q.pts.map(p=>turn(p,scale).map((v,i)=>v+at[i])),normals:q.normals?q.normals.map(v=>turn(v,1)):null});
 }
 // Weapons in the same basis, origin at the top of the grip where the hand closes.
 const steel='#3b4249',black='#1f2429',edge='#727c84',polymer='#2b3036',walnut='#6f4526';
 function slabX(o,profile,half,color,mat=5,bevel=.12){
  // A flat side profile with softened edges: [x,z] corners, counter-clockwise.
  const cx=profile.reduce((s,p)=>s+p[0],0)/profile.length,cz=profile.reduce((s,p)=>s+p[1],0)/profile.length;
  const small=profile.map(([x,z])=>{const d=Math.hypot(x-cx,z-cz)||1,k=Math.min(bevel,d*.4)/d;return [x+(cx-x)*k,z+(cz-z)*k]});
  const add=(pts,light)=>{face(o,pts,color,light);o.at(-1).mat=mat};
  for(const s of [-1,1]){
   add(small.map(([x,z])=>[x,s*half,z]),.98);
   for(let i=0;i<profile.length;i++){const j=(i+1)%profile.length,a=profile[i],b=profile[j],c=small[j],d=small[i];
    add([[a[0],s*(half-bevel*.8),a[1]],[b[0],s*(half-bevel*.8),b[1]],[c[0],s*half,c[1]],[d[0],s*half,d[1]]],1.12)}
  }
  for(let i=0;i<profile.length;i++){const j=(i+1)%profile.length,a=profile[i],b=profile[j],h=half-bevel*.8;add([[a[0],-h,a[1]],[b[0],-h,b[1]],[b[0],h,b[1]],[a[0],h,a[1]]],1)}
 }
 const gunShapes=new Map();
 // muzzle: barrel end, fore: where the second hand holds, rest: grip position in
 // front of the shooter, both in the units of the walking figure.
 const gunSpecs={
  Pistole:{muzzle:[3.1,.62],fore:[.05,-.5],rest:[9.7,1.15,23.7],small:true},
  Kanone:{muzzle:[10.2,1.15],fore:[4.5,-.35],rest:[6.5,2.25,22.5]},
  Schnellfeuer:{muzzle:[10.9,.72],fore:[4.7,.1],rest:[6.3,2.15,22.7]},
  Streublaster:{muzzle:[12.4,.72],fore:[5,-.15],rest:[6.1,2.15,22.7]},
  'Präzisionsblaster':{muzzle:[15.6,.72],fore:[4.8,-.15],rest:[6.1,2.15,22.7]}
 };
 function gunShape(name,detail){
  const key=name+detail;if(gunShapes.has(key))return gunShapes.get(key);
  const o=[];
  const tube=(a,b,r,R=r,color=steel,mat=5)=>{const n=o.length;bodyPart(o,a,b,[r,r],[R,R],color,true);for(let i=n;i<o.length;i++)o[i].mat=mat};
  const block=(x,X,z,Z,half,color=steel,mat=5,bevel=.1)=>slabX(o,[[x,z],[X,z],[X,Z],[x,Z]],half,color,mat,bevel);
  const grip=(color=polymer,mat=15)=>slabX(o,[[-.62,.05],[-1.25,-2.35],[-.2,-2.5],[.42,.05]],.38,color,mat,.16);
  const guard=()=>{block(.3,.42,-.95,-.05,.09,black);block(.3,1.62,-1.02,-.9,.1,black);block(1.55,1.67,-1,.02,.09,black);slabX(o,[[.82,-.72],[1,-.72],[.92,0],[.72,0]],.07,edge,5,.03)};
  const sights=(x,X,z)=>{block(x,x+.22,z,z+.26,.07,black);block(X,X+.24,z,z+.24,.22,black)};
  if(name==='Pistole'){
   block(-.85,3,.34,.98,.36,'#4a5259',5,.13);block(-.5,2.85,-.02,.36,.33,polymer,15);
   if(detail)for(let i=0;i<5;i++)for(const s of [-1,1])block(-.72+i*.17,-.66+i*.17,.44,.9,.372,black,5,.01);
   block(.75,1.55,.72,.99,.345,'#14171a');tube([2.9,0,.66],[3.1,0,.66],.2,.2,'#14171a');
   slabX(o,[[-.55,0],[-1.12,-2.1],[-.02,-2.2],[.5,0]],.35,polymer,15,.14);block(-1.2,.08,-2.36,-2.14,.38,black);
   guard();sights(2.6,-.75,.98);
  }else if(name==='Kanone'){
   // A stout revolving launcher: wide barrel, drum, top rail and shoulder stock.
   tube([3.2,0,1.15],[9.9,0,1.15],.86,.86,'#4d5a52');tube([9.6,0,1.15],[10.2,0,1.15],1,1,black);tube([10.2,0,1.15],[10.22,0,1.15],.72,.72,'#0b0d0f');
   tube([.5,0,.95],[3.1,0,.95],1.42,1.42,'#43504a');
   if(detail)for(let i=0;i<6;i++){const a=i*Math.PI/3;tube([.46,Math.cos(a)*.86,.95+Math.sin(a)*.86],[3.15,Math.cos(a)*.86,.95+Math.sin(a)*.86],.37,.37,i%2?edge:black)}
   block(-1.3,.5,-.1,1.9,.62,'#3c4741');block(-1.2,7.4,2.28,2.52,.28,black);block(-.9,-.7,1.8,2.3,.2,black);block(6.9,7.2,1.9,2.3,.2,black);
   tube([-1.2,0,1],[-4.1,0,.9],.3,.3,steel);slabX(o,[[-5,-.95],[-4.3,-1.05],[-4,1.45],[-4.8,1.5]],.46,black,15);
   grip();guard();slabX(o,[[4,.35],[4.1,-1.5],[4.95,-1.5],[5,.35]],.36,polymer,15);
   block(1,2.6,2.5,3.2,.3,black);tube([2.58,0,2.9],[2.63,0,2.9],.24,.24,'#8a3b33',7);
  }else if(name==='Schnellfeuer'){
   block(-1.5,3.4,.15,1.25,.42,'#3a4147');block(-1.3,3.2,-.3,.2,.38,polymer,15);
   slabX(o,[[3.4,.12],[7.5,.25],[7.5,1.12],[3.4,1.25]],.48,polymer,15);
   if(detail)for(let i=0;i<5;i++)for(const s of [-1,1])block(3.8+i*.72,4.2+i*.72,.52,.86,.492,'#0f1215',0,.02);
   tube([7.4,0,.72],[10,0,.72],.2,.2,black);tube([9.9,0,.72],[10.9,0,.72],.31,.31,steel);
   slabX(o,[[1.35,-.25],[1.75,-2],[2.65,-1.85],[2.4,-.25]],.3,black);slabX(o,[[1.75,-1.95],[2.35,-3.3],[3.2,-2.95],[2.65,-1.85]],.3,black);
   block(-1.4,7.2,1.24,1.42,.2,black);tube([-1.4,0,.75],[-3.1,0,.72],.28,.28,black);
   slabX(o,[[-5,-.9],[-4.5,-1],[-2.5,.15],[-2.5,1.15],[-5,1.15]],.36,polymer,15);
   grip();guard();
   block(-.2,1.5,1.42,1.66,.26,black);tube([-.1,0,2.02],[1.45,0,2.02],.44,.44,black);tube([1.45,0,2.02],[1.48,0,2.02],.36,.36,'#7b3a34',5);tube([-.13,0,2.02],[-.1,0,2.02],.36,.36,'#31556a',5);
  }else if(name==='Streublaster'){
   block(-1.5,2.7,-.05,1.25,.44,'#474d52',5,.16);block(.5,1.7,.45,.95,.452,'#17191c');
   tube([2.6,0,.82],[12.4,0,.82],.3,.3,'#363c42');tube([12.38,0,.82],[12.41,0,.82],.22,.22,'#0b0d0f');tube([2.6,0,.18],[10.4,0,.18],.27,.27,'#30353a');block(10,10.5,0,1,.16,steel);
   slabX(o,[[3.5,-.42],[6.7,-.42],[6.9,.6],[3.3,.6]],.52,walnut,16,.2);
   if(detail)for(let i=0;i<6;i++)block(3.8+i*.46,3.94+i*.46,-.36,.5,.535,'#4c2e18',16,.02);
   slabX(o,[[-5.2,-1.75],[-4.9,-1.85],[-.9,-.5],[-.6,1.1],[-1.5,1.05],[-5.1,.6]],.38,walnut,16,.18);block(-5.45,-5.1,-1.8,.62,.4,black,15);
   slabX(o,[[-1.3,.2],[-1.75,-1.6],[-.95,-1.75],[.1,0]],.34,walnut,16,.16);guard();tube([11.9,0,1.12],[11.9,0,1.3],.07,.07,'#d8b45c');
  }else{
   block(-1.4,3.2,.2,1.2,.4,'#40474d',5,.16);tube([3.1,0,.72],[14.4,0,.72],.3,.24,'#343a40');tube([14.3,0,.72],[15.6,0,.72],.38,.38,steel);
   slabX(o,[[-1.4,-.5],[7.2,-.3],[7.5,.5],[-1.4,.5]],.46,'#4b5240',15,.18);
   slabX(o,[[-5.4,-1.6],[-4.4,-1.7],[-1.1,-.5],[-1.1,.62],[-5.4,.9]],.4,'#4b5240',15,.18);block(-4.7,-2.4,.85,1.2,.3,'#3d4335',15);block(-5.65,-5.35,-1.65,.95,.4,black,15);
   slabX(o,[[-.62,0],[-1.15,-2.1],[-.15,-2.25],[.42,0]],.36,'#4b5240',15,.16);guard();block(1.5,2.9,-1.35,-.3,.3,black);
   block(-.6,-.35,1.2,1.75,.2,black);block(2.3,2.55,1.2,1.75,.2,black);tube([-1.6,0,2.08],[3.4,0,2.08],.34,.34,black);tube([3.3,0,2.08],[4.7,0,2.08],.34,.56,black);tube([-2.3,0,2.08],[-1.5,0,2.08],.5,.42,black);
   tube([4.7,0,2.08],[4.72,0,2.08],.5,.5,'#386b80',5);tube([-2.33,0,2.08],[-2.3,0,2.08],.42,.42,'#31556a',5);tube([.9,0,2.3],[.9,0,2.72],.2,.2,edge);
   tube([.4,.4,.8],[.4,1.1,.5],.1,.1,edge);ellipsoid(o,[.4,1.2,.45],[.2,.2,.2],edge,false);o.slice(-28).forEach(f=>f.mat=5);
   for(const s of [-1,1])tube([6.8,s*.3,.1],[10.6,s*.42,-.12],.1,.1,black);
  }
  gunShapes.set(key,o);return o;
 }
 function muzzleFlash(out,at,size=1){
  for(let i=0;i<7;i++){const a=i*Math.PI*2/7+.3,r=size*(.8+noise(i,3)*.9);face(out,[at,[at[0]+size*.9,at[1]+Math.cos(a-.25)*r*.45,at[2]+Math.sin(a-.25)*r*.45],[at[0]+size*(1.1+noise(i,7)),at[1]+Math.cos(a)*r,at[2]+Math.sin(a)*r],[at[0]+size*.9,at[1]+Math.cos(a+.25)*r*.45,at[2]+Math.sin(a+.25)*r*.45]],'#ffd27a',1.2);out.at(-1).mat=7}
  face(out,[at,[at[0]+size*2.9,at[1]-size*.3,at[2]],[at[0]+size*3.5,at[1],at[2]+.05],[at[0]+size*2.9,at[1]+size*.3,at[2]]],'#fff1c4',1.2);out.at(-1).mat=7;
 }
 // Two-link inverse kinematics. Project the bend guide perpendicular to the
 // target, then intersect the spheres around the root and the reachable tip.
 function solveLimb(root,target,pole,upper,lower){
  const delta=target.map((x,i)=>x-root[i]),d=Math.hypot(...delta);
  const axis=d>1e-7?delta.map(v=>v/d):[0,0,-1];
  const reach=clampLength(d,Math.abs(upper-lower)+.0001,upper+lower-.0001);
  function perpendicular(v){
   const dot=v.reduce((r,x,i)=>r+x*axis[i],0);
   return v.map((x,i)=>x-dot*axis[i]);
  }
  let bend=perpendicular(pole);
  if(Math.hypot(...bend)<.00001)bend=perpendicular(Math.abs(axis[0])<.9?[1,0,0]:[0,1,0]);
  bend=unit(bend);
  const near=(upper*upper-lower*lower+reach*reach)/(2*reach);
  const height=Math.sqrt(Math.max(0,upper*upper-near*near));
  return {joint:root.map((v,i)=>v+axis[i]*near+bend[i]*height),tip:root.map((v,i)=>v+axis[i]*reach)};
 }
 function clampLength(value,min,max){return Math.max(min,Math.min(max,value))}
 // Length of a step and how long a foot stays planted. Everybody walks differently.
 function gait(p,run){
  if(run)return {pace:7,duty:.34};
  const own=Number.isFinite(p.look)?.88+.26*noise(p.look,16.3):1;
  return {pace:4.5*own*(.12+.88*(p.gait??1)),duty:.58};
 }
 // Time on the ground fills the first half of the cycle, the swing the second.
 function gaitPhase(t,side,duty=.5){const q=((t/(2*Math.PI)+(side===1?0:.5))%1+1)%1;return q<duty?q/duty*.5:.5+(q-duty)/(1-duty)*.5}
 function stepTarget(p,side,t,pace,airborne){
  const forward=p.stepForward??1,lateral=p.stepSide||0;
  const phase=gaitPhase(t,side,p.duty);
  // The supporting foot moves back with the ground. The other foot swings
  // forward along a smooth arc with zero vertical speed at contact.
  const u=Math.max(0,phase*2-1),swing=u*u*(3-2*u);
  const travel=airborne?side*2.7:pace*(phase<.5?1-phase*4:2*swing-1);
  const up=airborne?(side===1?4.1:1.55):Math.sin(Math.PI*u)**2*pace*(p.rise??.54);
  return [travel*forward,side*(p.width??1.98)+travel*lateral*.36,2+up];
 }
 // Front crawl while moving, otherwise upright and treading water. Built in the
 // same units as the walking figure, z=0 is the surface.
 function swimmerMesh(p,time,detail,shirt,skin,hair,pants,variant,moving){
  const out=[],t=time*(moving?5.2:2.5),roll=moving?.3*Math.sin(t):0,rise=(moving?.3:.35)*Math.sin(moving?2*t:t);
  const lean=([x,y,z])=>[x,y*Math.cos(roll)-z*Math.sin(roll),z*Math.cos(roll)+y*Math.sin(roll)+rise];
  const spine=moving?[[-9.6,0,-1.7],[-5.6,0,-.9],[-1.5,0,-.1],[1,0,.5],[2.2,0,1.6]]:[[-1.5,0,-12.6],[-1.1,0,-8.8],[-.5,0,-4.2],[-.2,0,-1.9],[0,0,1]];
  const size=[[2,3.05],[1.95,2.75],[2.35,3.6],[1.5,2.3],[1.05,1.1]];
  for(let i=1;i<4;i++)bodyPart(out,lean(spine[i-1]),lean(spine[i]),size[i-1],size[i],shirt,detail);
  bodyPart(out,lean(spine[3]),lean(spine[4]),[1.25,1.35],size[4],skin,detail);
  const nod=moving?.42:0,cn=Math.cos(nod),sn=Math.sin(nod),at=moving?[2.6,0,1.7]:[0,0,.5];
  const turn=moving?.5*Math.max(0,Math.sin(t)):.18*Math.sin(t*.4),ct=Math.cos(turn),st=Math.sin(turn);
  const tip=([x,y,z],o=1)=>{const X=x*ct-y*st,Y=x*st+y*ct,Z=z-25.9*o;return [X*cn+Z*sn+at[0]*o,Y+at[1]*o,Z*cn-X*sn+(at[2]+rise)*o]};
  for(const f of headMesh(skin,hair,detail,p.appearance?0:variant))out.push({...f,pts:f.pts.map(v=>tip(v)),normals:f.normals?.map(v=>tip(v,0))});
  for(const k of [-1,1]){
   const shoulder=lean(moving?[-.2,k*3.3,.1]:[-.3,k*3.5,-2.3]);
   let reach,pole;
   if(moving){
    // One arm glides over the water while the other one pulls beneath it.
    const a=-t+(k>0?0:Math.PI),c=Math.cos(a),s=Math.sin(a);
    reach=[shoulder[0]+(c>0?9.4:7.6)*c,k*(3.1+(s>0?1.9*s:.9*s)),s>0?4.3*s:6.6*s];
    pole=s>0?[-.25,k*.8,1.2]:[-.2,k*.9,-.25];
   }else{reach=[3.6+1.7*Math.cos(t),k*(7.4+1.5*Math.sin(t)),-.8+.5*Math.sin(t*2)];pole=[-.7,k*.5,-1]}
   const {joint,tip:hand}=solveLimb(shoulder,reach,pole,5.3,5.1);
   ellipsoid(out,shoulder,[1.4,1.35,1.4],shirt,detail);
   bodyPart(out,shoulder,joint.map((v,i)=>shoulder[i]+(v-shoulder[i])*.6),[1.36,1.3],[1.2,1.2],shirt,detail);
   bodyPart(out,shoulder,joint,[1.14,1.1],[.94,.96],skin,detail);ellipsoid(out,joint,[.95,.95,.95],skin,false);
   bodyPart(out,joint,hand,[.95,.96],[.52,.6],skin,detail);
   attach(out,handShape('flat',k,skin,detail),hand,hand.map((v,i)=>v-joint[i]+(i===0&&moving?1.2:0)),[.1,k*.25,1]);
   const hip=lean([spine[0][0],k*1.5,spine[0][2]]);
   const beat=moving?Math.sin(3*t+(k>0?0:Math.PI)):0;
   const foot=moving?[hip[0]-12,k*(1.35+.15*beat),-2.2+1.7*beat]:[hip[0]+2.4*Math.cos(t+(k>0?0:2.4)),k*(2.5+1.1*Math.sin(t+(k>0?0:2.4))),-23.2];
   const leg=solveLimb(hip,foot,moving?[0,k*.1,-1]:[1,k*.5,0],6.6,6.1);
   bodyPart(out,hip,leg.joint,[1.75,1.66],[1.25,1.2],pants,detail);ellipsoid(out,leg.joint,[1.22,1.2,1.22],pants,false);
   bodyPart(out,leg.joint,leg.tip,[1.18,1.12],[.72,.7],skin,detail);
   const toe=moving?[leg.tip[0]-2.1,leg.tip[1],leg.tip[2]-.5]:[leg.tip[0]+1.9,leg.tip[1],leg.tip[2]-1];
   bodyPart(out,leg.tip,toe,[.62,.66],[.36,.72],skin,detail);
  }
  for(const f of out)f.pts=f.pts.map(v=>v.map(q=>q*.72));
  out.skin=skin;out.hair=hair;return out;
 }
 // One continuous, smoothly shaded surface from a list of oval cross sections.
 function loft(out,rows,color,n){
  // Close up, the sections follow a smooth curve instead of straight facets.
  if(n>16&&rows.length>3){
   const more=[];for(let i=1;i<rows.length;i++){const a=rows[i-1],b=rows[i],p=rows[Math.max(0,i-2)],q=rows[Math.min(rows.length-1,i+1)];for(let k=0;k<3;k++){const t=k/3;more.push(a.map((v,c)=>c?v+.5*t*((b[c]-p[c])+t*(2*p[c]-5*v+4*b[c]-q[c]+t*(3*(v-b[c])+q[c]-p[c]))):v+(b[c]-v)*t))}}
   more.push(rows.at(-1));rows=more;
  }
  const ring=([z,x,rx,ry])=>Array.from({length:n},(_,i)=>{
   const a=2*Math.PI*i/n,c=Math.cos(a),s=Math.sin(a);
   return [x+Math.sign(c)*Math.abs(c)**.86*rx,Math.sign(s)*Math.abs(s)**.86*ry,z];
  });
  const rings=rows.map(ring),normals=rings.map((row,j)=>row.map((v,i)=>{
   const a=rows[Math.max(0,j-1)],b=rows[Math.min(rows.length-1,j+1)],t=2*Math.PI*i/n,c=Math.cos(t),s=Math.sin(t);
   const rise=b[0]-a[0]||1,lean=-((b[2]-a[2])*c*c+(b[3]-a[3])*s*s)/rise;
   return unit([c/rows[j][2],s/rows[j][3],lean/Math.min(rows[j][2],rows[j][3])]);
  }));
  face(out,rings[0].slice().reverse(),color,.8);face(out,rings.at(-1),color,1.06);
  for(let j=1;j<rings.length;j++)for(let i=0;i<n;i++){
   const k=(i+1)%n;
   face(out,[rings[j-1][i],rings[j-1][k],rings[j][k],rings[j][i]],color,.95,[normals[j-1][i],normals[j-1][k],normals[j][k],normals[j][i]]);
  }
 }
 // Passers-by combine skin, hair, build and clothes independently. The player and
 // friends keep exactly the colours from the skin editor.
 const wardrobe={
  skin:['#d7aa82','#b58061','#e2bfa2','#875f48','#f0cdb0','#6b4632'],
  hair:['#45372e','#282a2b','#665042','#302c2a','#b98d52','#7c3f2a','#8d8b88'],
  pants:['#283e55','#494943','#3e4850','#2f343d','#6a7f95','#8a7a61','#5b3f4b'],
  jacket:['#2f4858','#5a4632','#3d3d46','#6d3b36','#40604e'],
  shoes:['#172a36','#e6e2d6','#6b4a35','#8c2f33']
 };
 function outfit(look){
  const pick=(list,k)=>list[Math.floor(noise(look+1.37,k)*list.length)%list.length];
  const woman=noise(look,3.1)>.5;
  return {woman,skin:pick(wardrobe.skin,1.1),hair:pick(wardrobe.hair,5.7),pants:pick(wardrobe.pants,9.3),shoes:pick(wardrobe.shoes,2.9),
   style:woman?[4,4,3,6][Math.floor(noise(look,7.7)*4)]:[0,1,5,2,0,5][Math.floor(noise(look,7.7)*6)],
   size:.95+noise(look,4.4)*.08-(woman?.02:0),build:woman?.86+noise(look,6.2)*.1:.95+noise(look,6.2)*.16,
   jacket:noise(look,8.8)>.66?pick(wardrobe.jacket,3.3):null,shorts:noise(look,1.9)>.68,skirt:woman&&noise(look,2.3)>.62};
 }
 // 'mid' keeps every garment and face but uses fewer sides and simple hands.
 const PERSON=.92,HELI=1.262;
 function personMesh(p,time,detail){
  fine=detail!=='mid';try{return figure(p,time,!!detail)}finally{fine=true}
 }
 function figure(p,time,detail){
  const gun=p.heldWeapon&&!p.heldWeapon.melee&&!p.down?p.heldWeapon:null;
  const kick=p.firing?.8:0;
  const out=[],shirt=p.officer?'#30465c':p.appearance?.shirt||p.color||'#6cb0aa';const variant=Array.from(p.color||'default').reduce((n,c)=>n+c.charCodeAt(0),0)%4,fit=Number.isFinite(p.look)&&!p.appearance&&!p.officer?outfit(p.look):null,pants=p.appearance?.pants||fit?.pants||['#283e55','#494943','#3e4850','#2f343d'][variant],skin=p.appearance?.skin||fit?.skin||['#d7aa82','#b58061','#e2bfa2','#875f48'][variant],hair=p.appearance?.hair||fit?.hair||['#45372e','#282a2b','#665042','#302c2a'][variant],woman=!!fit?.woman,coat=fit?.jacket||shirt;
  const ride=!p.down&&p.riding,sits=!!ride||!p.down&&!!p.sitting,moving=!sits&&(typeof p.walking==='boolean'?p.walking:!p.down&&!p.remote);
  if(p.swimming&&!p.down)return swimmerMesh(p,time,detail,shirt,skin,hair,pants,variant,p.paddling??moving);
  const x0=p.x||0,y0=p.y||0,run=p.own||p.angry||p.running||p.fleeUntil>time;
  const t=p.stepPhase??(time*(run?12:5.6)+(x0+y0)*.016),way=gait(p,run),pace=moving?way.pace:0,trait=k=>fit?noise(p.look,k):.5;
  const build=fit?fit.build:p.appearance||p.officer?1:[.89,1.08,1.04,.93][variant];
  const shoulders=3.75*build;
  const stride=moving?Math.cos(t):0;
  const breath=p.down?0:Math.sin(time*2.35+x0*.18)*.14;
  const phone=!p.down&&!gun&&!ride?p.phone:null,unit2=.72*PERSON,skate=!p.down&&p.skating,raise=skate?1.7+.5*Math.sin(time*2.1)*skate.pace:sits&&!ride?4.6:0;
  // A point given on the vehicle, in the coordinates of the unscaled figure.
  const onBike=([x,y,z])=>{const Z=(z-ride.seat[1])/unit2+12.9;return [(x-ride.seat[0])/unit2-.42,y/unit2,Z<15.18?Z/1.1:Z-1.38]},tilt=ride?[Math.cos(ride.lean),Math.sin(ride.lean)]:null,bend=([x,y,z])=>[x*tilt[0]+(z-13.8)*tilt[1],y,13.8-x*tilt[1]+(z-13.8)*tilt[0]];
  const airborne=!sits&&(p.jumping??((p.altitude||0)>1))&&!p.down&&!p.officer;
  const gesture=!moving&&!gun&&!p.down&&p.speechUntil>time;
  const nod=ride?ride.lean*.8:phone==='look'?-.34:gesture?Math.sin(7*time)*.11:0;
  // The pelvis sinks while both feet are down and rises over the standing leg.
  const stepping=moving&&!airborne&&!p.down,turn=moving&&!p.down?clampLength(p.turn||0,-3,3):0;
  const sink=!stepping?0:run?-.75+.45*Math.cos(2*t-5.15):-Math.max(0,11.8-Math.sqrt(Math.max(1,150-pace*pace*.9)))*(.5+.5*Math.cos(2*t));
  const shift=!stepping||gun?0:Math.sin(t)*(run?.16:(woman?.5:.36)*(.6+.8*trait(17.7)))*Math.min(1,pace/4),swing=.65+.7*trait(18.1);
  const look=skate?-1.02:gun||p.down||p.officer?0:clampLength(turn*.24,-.5,.5)+(gesture?.12:moving?.06:.23)*Math.sin(time*1.65+y0*.31);
  const c=Math.cos(look),sn=Math.sin(look);
  const waist=woman?.84:1,hips=woman?1.06:1,round=detail?fine?26:14:6,loose=!p.officer&&!sits&&!p.skating&&!fit?.skirt&&(!fit||noise(p.look,15.7)>.35);
  // Cloth gives way to the thighs of somebody walking or running.
  const hem=stepping?pace*.1:0,flare=stepping?pace*(run?.36:.15):0;
  // Hips, belly, ribcage, sloping shoulders and collar form a single body.
  loft(out,[[11.6,0,1.5,2.35*build*hips],[12.4,0,2.15,3.1*build*hips],[13.6,0,2.32,3.3*build*hips],[14.3,0,2.28,3.18*build*hips]],pants,detail?16:6);
  loft(out,[...(loose?[[12.35,0,2.62+hem,3.56*build*hips+hem*.3],[13,0,2.6+hem*.7,3.55*build*hips+hem*.2]]:[]),[13.7,0,loose?2.56:2.42,(loose?3.5:3.38)*build*hips],[14.8,0,loose?2.48:2.36,(loose?3.36:3.22)*build*hips*(woman?.97:1)],[16.8,.04,2.16*waist**.5,3.02*build*waist],[19.2,.14,2.46,3.36*build*(woman?.93:1)],
   [21.2,woman?.36:.2,woman?2.86:2.7,3.68*build],[22.9,.1,2.52,3.86*build],[24.1,-.04,2.12,3.42*build],[24.9,-.1,1.68,2.42*build],[25.42,-.08,1.36,1.66]],coat,round);
  if(!loose)loft(out,[[13.3,0,2.56,3.52*build*hips],[14.05,0,2.54,3.5*build*hips]],'#343a3d',detail?16:6);
  // Neck with the two muscles that run down to the collar bone.
  loft(out,[[24.5,-.1,1.32,1.62],[25.3,-.1,1.12,1.26],[26.2,-.06,.98,1.04],[27.1,0,.94,.98],[27.9,.02,.96,1]],skin,detail?fine?18:10:5);
  if(fit?.skirt)loft(out,[[7.4+flare*.3,.35+flare*.3,4.3+flare*.8,4.3],[10.4,.2+flare*.3,3.5+flare*.7,3.95],[12.6,.05+flare*.08,2.8+flare*.22,3.7*build*hips],[14.1,0,2.6,3.56*build*hips]],fit.jacket?pants:shirt,detail?16:6);
  if(fit?.jacket&&detail){
   // Open jacket: the shirt shows between the lapels.
   const bust=woman?.36:0,line=[[14.1,2.62],[16.8,2.34],[19.2,2.74],[21.2,3.02+bust],[22.9,2.76],[24.3,2.3]];
   const gapAt=[.34,.46,.62,.82,1.02,1.22];
   for(let j=1;j<line.length;j++){
    const [z,x]=line[j-1],[Z,X]=line[j],g=gapAt[j-1],G=gapAt[j],n=[.97,0,.1],N=()=>[1,0,0];
    face(out,[[x,-g,z],[x,g,z],[X,G,Z],[X,-G,Z]],shirt,1,[N(),N(),N(),N()]);
    for(const side of [-1,1]){const w=j>3?.62:.16,W=j>2?.62:.16,m=unit([1,side*.35,.05]);face(out,[[x+.13,side*g,z],[x+.05-w*.12,side*(g+w),z],[X+.05-W*.12,side*(G+W),Z],[X+.13,side*G,Z]],blendHex(coat,'#0c1116',.14),1,[m,m,m,m]);}
   }
  }
  const shades=detail&&!p.officer&&!p.appearance&&(fit?noise(p.look,5.5)>.76:variant===2);
  const beat=(time+noise(x0*.01+(p.look||0),3.7)*9)%(3.1+noise(p.look||1,2.2)*2.4),closed=detail&&fine&&!shades&&!p.down&&beat<.14;
  const portrait=headMesh(skin,hair,detail,fit?fit.style:p.appearance||p.officer?0:variant,shades,fit?Math.floor(noise(p.look,21.3)*9):p.officer?3:0,closed);
  for(const f of portrait)out.push({...f});
  const worn=out.length;
  if(p.officer){
   bodyPart(out,[-.2,0,32.96],[-.48,0,35.35],[3.17,3.04],[2.84,2.88],'#263f59',detail);
   bodyPart(out,[2.1,0,32.88],[2.1,0,33.23],[2.78,2.73],[2.75,2.72],'#142835',detail);
   boxMesh(out,2.55,0,33.49,.42,1.14,1.23,'#e1c88c');
   boxMesh(out,2.5,-2,23,.4,1.3,1.6,'#e1c88c');
  }
  if(detail){
   if(shades){
    for(const side of [-1,1]){
     face(out,[[2.71,side*.18,31.12],[2.08,side*1.93,31.04],[2.17,side*1.77,30.23],[2.57,side*.65,30.08],[2.71,side*.23,30.47]],'#152938');
     face(out,[[2.73,side*.23,31.12],[2.11,side*1.88,31.04],[2.24,side*1.58,30.87],[2.73,side*.23,30.98]],'#73b9cd');
    }
    boxMesh(out,2.63,0,30.82,.16,.58,.22,'#171f26');
   }
   for(let i=worn;i<out.length;i++)out[i].pts=out[i].pts.map(headSize);
   if(fine&&!shades&&!p.down){
    if(p.speechUntil>time){const open=.1+.2*Math.abs(Math.sin(time*9.3)*Math.sin(time*4.1+1));face(out,Array.from({length:8},(_,i)=>headSize([2.74-.14*Math.abs(Math.cos(i*Math.PI/4)),.4*Math.cos(i*Math.PI/4),28.88+open*Math.sin(i*Math.PI/4)])),'#4a1c1c')}
   }
   // Every face has its own width, length and depth.
   const wide=fit?.93+noise(p.look,12.1)*.13:1,tall=fit?.96+noise(p.look,13.3)*.09:1,deep=fit?.96+noise(p.look,14.9)*.08:1;
   for(const f of out){
    if(f.pts[0][2]<27)continue;
    if(fit)f.pts=f.pts.map(([x,y,z])=>[x*deep,y*wide,27.2+(z-27.2)*tall]);
    if(!look&&!nod)continue;
    f.pts=f.pts.map(([x,y,z])=>[x*c-y*sn,x*sn+y*c,z+nod*x]);
    if(f.normals)f.normals=f.normals.map(([x,y,z])=>[x*c-y*sn,x*sn+y*c,z]);
   }
   const trim=p.officer?'#162c40':variant%2?'#263645':'#f0e2c6';
   if(p.officer||!fit&&variant===1||p.own){
    bodyPart(out,[2.58,0,14.27],[2.94,0,22],[.082,.13],[.095,.13],trim,false);
   }
   if(!p.own&&!p.appearance&&!p.officer&&(fit?noise(p.look,6.6)>.78:variant===3)){
    boxMesh(out,-2.8,0,15.85,3.28,5.55,7.44,'#704632');
    boxMesh(out,-4.43,0,16.75,.65,4.52,3.25,'#b07548');
    boxMesh(out,-4.78,0,19.5,.1,4.25,.25,'#edc399');
    for(const side of [-1,1])bodyPart(out,[2.31,side*2.22,18.75],[1.44,side*2.78,24.83],[.4,.51],[.38,.55],'#704632',false);
   }
   if(p.officer||fit?.jacket)loft(out,[[25.2,-.08,1.5,1.84],[25.6,-.07,1.42,1.6],[26,-.06,1.28,1.4]],coat,16);
   else for(let i=0;i<14;i++){const at=a=>[-.06+1.38*Math.cos(a),1.68*Math.sin(a),25.42-.16*Math.cos(a)],a=i*Math.PI/7;bodyPart(out,at(a),at(a+Math.PI/7),[.13,.13],[.13,.13],blendHex(coat,'#1b2026',.12),5)}
   if(!loose)boxMesh(out,2.46,0,13.26,.24,1.18,.64,'#acb5ae');
   if(p.officer)boxMesh(out,2.85,-2,21.5,.12,1.6,1.8,'#d2ba77');
  }
  if(!detail)for(let i=worn;i<out.length;i++)out[i].pts=out[i].pts.map(headSize);
  if(ride){
   // Helmet, then the whole upper body leans towards the handlebar.
   const from=out.length,shell=ride.motor?'#c9ccc8':'#d8dedb';
   if(ride.motor){ellipsoid(out,[-.15,0,29.8],[3.1,2.7,3.35],shell,detail);ellipsoid(out,[.55,0,29.85],[2.72,2.36,1.15],'#1c2930',detail)}
   else{ellipsoid(out,[-.1,0,30.25],[2.9,2.5,2.45],shell,detail,.1);for(const k of [-.75,0,.75])bodyPart(out,[1.5,k,32.35],[-1.7,k,32.35],[.16,.16],[.16,.16],'#2f7f86',4)}
   for(let i=from;i<out.length;i++){const f=out[i];f.pts=f.pts.map(([x,y,z])=>[x,y,z+nod*x])}
   for(const f of out){f.pts=f.pts.map(bend);if(f.normals)f.normals=f.normals.map(([x,y,z])=>[x*tilt[0]+z*tilt[1],y,z*tilt[0]-x*tilt[1]])}
  }
  const spec=gun&&(gunSpecs[gun.name]||gunSpecs.Pistole),rest=spec&&[spec.rest[0]+(spec.small?0:.9)-kick,spec.rest[1],spec.rest[2]];
  const fists=!gun&&!p.down&&(p.punching||p.own&&p.heldWeapon?.melee&&!moving),blow=p.punching?Math.sin(Math.PI*clampLength(p.punchT??.5,0,1)):0,lead=p.punchSide||1;
  const long=!!fit?.jacket||p.officer||!fit||noise(p.look,7.1)>.66;
  for(const side of [-1,1]){
   const hip=[0,side*1.71+shift,13.8+sink],limb=out.length;
   const foot=ride?onBike(ride.foot(side)):skate?[.2,side*4.1,2+raise]:sits?[5.7,side*(woman?1.3:2.1),2+raise]:p.down?(side>0?[2.2,side*2.5,3.4]:[-.4,side*3,2.2]):stepTarget({stepForward:p.stepForward,stepSide:p.stepSide,duty:way.duty,rise:run?.78:.33,width:run?1.35:1.25+.7*trait(19.3)},side,t,pace,airborne);
   const walk=moving&&!airborne&&!p.down&&!gun,pitch=walk?footPitch(gaitPhase(t,side,way.duty))*(run?1.15:Math.min(1,pace/3.4)):0;
   if(walk){foot[2]+=pitch<0?3*Math.sin(-pitch):.9*Math.sin(pitch);foot[0]+=pitch<0?.5*-pitch:0}
   const still=!skate&&!sits&&!moving&&!airborne&&!p.down&&!gun,leg=solveLimb(hip,foot,[1,side*(p.down?.8:sits?.12:.09),sits?.4:0],still?6.22:walk&&!run?6.36:6.65,still?5.72:walk&&!run?5.9:6.12);
   const {joint:knee,tip:ankle}=leg,q=ankle[0],lift=ankle[2]-2;
   const bare=fit&&(fit.shorts||fit.skirt),slim=woman?.9:1,shin=bare?skin:pants;
   const between=(u,v,t,back=0)=>[u[0]+(v[0]-u[0])*t-back,u[1]+(v[1]-u[1])*t,u[2]+(v[2]-u[2])*t];
   if(!detail){bodyPart(out,hip,knee,[1.86*slim,1.72*slim],[1.3*slim,1.24*slim],fit?.skirt?skin:pants,false);bodyPart(out,knee,ankle,[1.24*slim,1.17*slim],[bare?.72:1.02,bare?.7:.98],shin,false)}
   else{
    const m=fine?14:8,w=slim,top=[hip[0],hip[1]*.94,hip[2]+.5];
    // Thigh, knee and calf are one surface; trousers break softly over the shoe.
    if(bare)tube(out,[top,between(hip,knee,.45),between(hip,knee,.86),knee,between(knee,ankle,.14),between(knee,ankle,.36,.13),between(knee,ankle,.68,.05),between(knee,ankle,.9),ankle],[[1.72*w,1.6*w],[1.58*w,1.46*w],[1.2*w,1.14*w],[1.13*w,1.07*w],[1.06*w,1.02*w],[1.2*w,1.1*w],[.84*w,.8*w],[.63,.6],[.66,.62]],skin,m);
    else tube(out,[top,between(hip,knee,.4),between(hip,knee,.84),knee,between(knee,ankle,.16),between(knee,ankle,.42,.07),between(knee,ankle,.76),between(knee,ankle,.93),between(ankle,knee,-.03)],[[1.9*w,1.74*w],[1.76*w,1.62*w],[1.38*w,1.32*w],[1.31*w,1.26*w],[1.26*w,1.22*w],[1.27*w,1.2*w],[1.1*w,1.06*w],[1.13*w,1.08*w],[1.22*w,1.14*w]],pants,m);
    if(bare&&!fit.skirt)tube(out,[top,between(hip,knee,.4),between(hip,knee,.72),between(hip,knee,.93)],[[1.92*w,1.76*w],[1.84*w,1.68*w],[1.66*w,1.58*w],[1.62*w,1.56*w]],pants,m);
   }
   const sole=out.length,shoe=p.appearance?.shoes||fit?.shoes||'#172a36';
   if(detail)for(const f of shoeShape(shoe,'#dcd7c6'))out.push({...f,pts:f.pts.map(([x,y,z])=>[x+q,y+ankle[1],z+lift])});
   else{bodyPart(out,[q+.87,ankle[1],.12+lift],[q+.87,ankle[1],.61+lift],[2.31,1.2],[2.3,1.2],'#303939',false);bodyPart(out,[q+.83,ankle[1],.56+lift],[q+.25,ankle[1],2.08+lift],[2.19,1.17],[1.3,1.02],shoe,false)}
   if(pitch){const s=Math.sin(pitch),c=Math.cos(pitch);for(let i=sole;i<out.length;i++){const f=out[i];f.pts=f.pts.map(([x,y,z])=>[q+(x-q)*c-(z-ankle[2])*s,y,ankle[2]+(x-q)*s+(z-ankle[2])*c]);if(f.normals)f.normals=f.normals.map(([x,y,z])=>[x*c-z*s,y,x*s+z*c])}}
   for(let i=limb;i<out.length;i++)out[i].leg=true;
   // Arms follow the opposite leg a moment later; each person swings them differently.
   const armX=moving?-side*Math.cos(t-.32)*pace*(run?.62:.74*swing*(side>0?1:.82+.3*trait(20.9))):0,pocket=fit&&!run&&!p.bag&&side===(trait(21.7)>.5?1:-1)&&trait(18.8)>.8;
   const shoulder=(ride?bend:v=>v)([gun?(side<0?1.3:.1):fists?(side===lead?1.1*blow:.2):-Math.cos(t-.2)*(moving?1:0)*side*(run?.75:.5*swing),side*(shoulders-.42),22.72+breath]),sleeve=coat;
   const arms=(woman?.84:1)*(build>1?1.04:1);
   let goal=pocket?[1.3,side*shoulders*.84,14.1]:[armX+.75,side*(shoulders+.72-.12*Math.max(0,armX)),13.1+Math.abs(armX)*.16+Math.max(0,armX)*.34],pole=[-1,side*.36,-.58],mode='open',heading=null,back=[.15,side,.1];
   if(ride){goal=onBike(ride.hand(side));pole=[-.3,side*.8,-.7];mode='fist';heading=[1,-side*.25,-.1];back=[0,side*.3,1]}
   else if(skate){goal=[1.6+.5*side,side*(shoulders+4.3),17.4+1.6*side+Math.sin(time*2.3+side)*.8];pole=[-.6,side*.5,-.8];back=[0,side*.3,1]}
   else if(phone&&side===1){
    if(phone==='call'){goal=[1.1,3.1,29.2];pole=[.5,1,-.8];heading=[-.25,-.35,1];back=[0,1,.2]}else{goal=[4.9,1.3,22.3];pole=[-.2,.7,-1];heading=[.55,-.4,.75];back=[.7,.3,-.6]}mode='fist';
   }else if(sits&&!p.speechUntil){goal=[4.3,side*2.3,15.6];pole=[-.6,side*.8,-.4];back=[0,0,1];heading=[1,-side*.2,-.15]}
   else if(gun){
    pole=[0,side*(side>0?.75:.35),-1];
    if(side>0){goal=[rest[0]-1.62,rest[1]+.42,rest[2]-1.02];heading=[1,-.06,.02];back=[0,1,.15]}
    else{goal=[rest[0]+spec.fore[0]-(spec.small?1.3:.95),rest[1]+(spec.small?-.5:-.1),rest[2]+spec.fore[1]-(spec.small?.75:.72)];heading=spec.small?[1,.28,-.1]:[.9,.35,.12];back=spec.small?[0,-1,-.2]:[0,-.45,-1]}
    mode='fist';
   }else if(fists){
    goal=side===lead?[4.7+6.1*blow,side*(2.5-1.5*blow),23.2+1*blow]:[4.5,side*2,24.4];
    pole=[-.1,side*.6,-1];mode='fist';heading=[1,-side*.1,.12];back=[0,side*(.7-.5*blow),1];
   }else if(p.down)goal=side>0?[1.8,side*(shoulders+3.6),27]:[-.5,side*(shoulders+4.2),15.5];
   else if(gesture&&side===1){goal=[5.5+Math.sin(time*5),4.6,22.4+Math.sin(time*6)*1.1];back=[-.4,.3,1]}
   else if(airborne)goal=[2.5-side*3,side*9.5,20.5+side*2];
   else if(moving&&run){goal=[2.7+armX*.95,side*(shoulders+.35-.1*armX),17.9+armX*.5];mode='fist'}
   const arm=solveLimb(shoulder,goal,pole,gun?5.95:5.3,gun?5.85:5.1);
   const {joint:elbow,tip:hand}=arm;
   if(detail){
    // The sleeve starts inside the collar, rolls over the shoulder and runs to the cuff.
    const m=fine?14:8,w=arms,start=[shoulder[0]-.05,shoulder[1]-side*1.75*arms,shoulder[2]+.55],cap=[shoulder[0],shoulder[1]-side*.45,shoulder[2]+.34],up=t=>shoulder.map((v,i)=>v+(elbow[i]-v)*t),low=t=>elbow.map((v,i)=>v+(hand[i]-v)*t);
    if(long){
     tube(out,[start,cap,up(.16),up(.5),up(.86),elbow,low(.14),low(.36),low(.7),low(.9)],[[1.25*w,.95*w],[1.48*w,1.2*w],[1.5*w,1.36*w],[1.3*w,1.24*w],[1.14*w,1.12*w],[1.11*w,1.1*w],[1.1*w,1.09*w],[1.06*w,1.05*w],[.84*w,.86*w],[.8*w,.84*w]],sleeve,m);
     tube(out,[low(.87),low(.905)],[[.86*w,.9*w],[.84*w,.88*w]],blendHex(sleeve,'#1b2430',p.own?.45:.16),m);
     tube(out,[low(.85),low(.94),hand],[[.56*w,.6*w],[.5*w,.57*w],[.46*w,.56*w]],skin,fine?10:6);
    }else{
     tube(out,[start,cap,up(.16),up(.42),up(.66)],[[1.25*w,.95*w],[1.5*w,1.22*w],[1.54*w,1.4*w],[1.46*w,1.4*w],[1.5*w,1.44*w]],sleeve,m);
     tube(out,[up(.3),up(.55),up(.88),elbow,low(.12),low(.3),low(.62),low(.88),hand],[[1.16*w,1.1*w],[1.16*w,1.06*w],[.95*w,.94*w],[.92*w,.92*w],[.96*w,.97*w],[1*w,.98*w],[.74*w,.78*w],[.5*w,.6*w],[.46*w,.56*w]],skin,m);
    }
   }else{bodyPart(out,shoulder,elbow,[1.44*arms,1.36*arms],[1.1*arms,1.12*arms],sleeve,false);bodyPart(out,elbow,hand,[1.04*arms,1.06*arms],[.58*arms,.66*arms],long?sleeve:skin,false)}
   attach(out,handShape(mode,side,skin,detail),hand,heading||hand.map((v,i)=>v-elbow[i]),back,woman?.9:1);
   if(phone&&side===1){const q=phone==='call'?[hand[0]-.1,hand[1]-.85,hand[2]+.9]:[hand[0]+.9,hand[1]-.3,hand[2]+.9];boxMesh(out,q[0],q[1],q[2]-1.1,phone==='call'?1.05:.28,phone==='call'?.28:1.2,2.3,'#1c2226');if(phone!=='call')boxMesh(out,q[0]-.16,q[1],q[2]-.95,.06,1.02,2,'#9fdcea')}
   if(p.bag&&side===-1&&!sits&&!p.down){const c=['#c8594f','#e6dcc2','#3f7d86','#c99a3b'][(p.look||0)%4],[x,y,z]=hand;const first=out.length;loft(out,[[z-7.2,x+.1,1.7,.8],[z-6.9,x+.1,1.85,.9],[z-2.4,x+.1,1.9,.95]],c,detail?12:6);for(let i=first;i<out.length;i++)out[i].pts=out[i].pts.map(([a,b,d])=>[a,b+y,d]);for(const k of [-1,1])bodyPart(out,[x+k*1.1,y,z-2.5],[x+k*.25,y,z-.1],[.1,.1],[.1,.1],c,4);}
   if(detail&&!ride){
    if(!long&&noise(p.look,3.9)>.6&&side<0)bodyPart(out,elbow.map((v,i)=>v+(hand[i]-v)*.84),elbow.map((v,i)=>v+(hand[i]-v)*.93),[.66*arms,.72*arms],[.62*arms,.68*arms],'#2a2d31',true);
    if(p.officer){
     boxMesh(out,2.5,side*1.6,19.75,.42,1.9,1.9,'#22374d');
     boxMesh(out,2.56,side*1.6,21.35,.42,1.95,.42,'#1a2c40');ellipsoid(out,[2.8,side*1.6,21.5],[.08,.13,.13],'#d7bd77',false);
    }else if(!fit?.jacket&&!woman&&variant%2===0){
     // A folded collar on both sides of a short button placket.
     face(out,[[2.02,side*.08,25.05],[1.05,side*1.5,25.75],[1.5,side*1.72,24.95],[2.36,side*.95,24.1],[2.44,side*.1,24.35]],blendHex(coat,'#ffffff',.16),1.05);
     if(side>0)for(let n=0;n<3;n++)ellipsoid(out,[2.5+n*.1,0,23.9-n*1.1],[.1,.14,.14],'#e8e3d6',false);
    }
   }
  }
  if(gun){
   attach(out,gunShape(gun.name in gunSpecs?gun.name:'Pistole',detail),rest,[1,-.012,0],[0,0,1]);
   if(p.firing)muzzleFlash(out,[rest[0]+spec.muzzle[0]+.1,rest[1],rest[2]+spec.muzzle[1]],spec.small?1.3:1.9);
  }
  // Apply stance, fabric movement and the game scale in one pass. Cached head
  // vertices are never modified in place.
  const size=.72*(fit?.size||1);
  const forward=(moving&&run?1.5:moving?.35*trait(22.3):(trait(22.3)-.5)*.25)+(gun?.43:.02),lean=turn*(run?.34:.16);
  // A body tips over from the feet, slowly at first and then faster.
  const fall=p.fall??1,fallS=Math.sin(fall*fall*Math.PI/2),fallC=Math.cos(fall*fall*Math.PI/2);
  for(const f of out){
   f.rest??=f.pts;
   f.pts=f.pts.map(([x,y,z])=>{
    // Longer legs below the same upper body.
    z=(z<13.8?z*1.1:z+1.38)-raise*1.1+(f.leg?0:sink*1.1);
    if(p.down)return [(x*fallC+z*fallS-16*fall)*size,y*size,Math.max(.15,z*fallC-x*fallS+4.2*fall)*size];
    const upper=Math.min(1,Math.max(0,(z-12)/12));
    return [(x+upper*(forward+(gun?0:.42-y*stride*(run?.11:.09))))*size,(y+(f.leg?0:shift)+upper*lean)*size,(z+upper*breath)*size-(p.depth||0)*22.75];
   });
   if(p.down&&f.normals)f.normals=f.normals.map(([x,y,z])=>[x*fallC+z*fallS,y,z*fallC-x*fallS]);
  }
  out.skin=skin;out.hair=hair;return out;
 }
 // Things people hold, placed where the photographed figures have their hands.
 function propMesh(list,near){
  const out=[];for(const q of list){
   const [x,y,z]=q.at;
   if(q.type==='gun'){const spec=gunSpecs[q.name]||gunSpecs.Pistole;attach(out,gunShape(q.name in gunSpecs?q.name:'Pistole',near),q.at,[1,-.012,0],[0,0,1]);if(q.firing)muzzleFlash(out,[x+spec.muzzle[0]+.1,y,z+spec.muzzle[1]],spec.small?1.3:1.9)}
   else if(q.type==='phone'){boxMesh(out,x,y,z-1.1,q.call?1.05:.28,q.call?.28:1.2,2.3,'#1c2226');if(!q.call)boxMesh(out,x-.16,y,z-.95,.06,1.02,2,'#9fdcea')}
   else if(q.type==='bag'){const c=['#c8594f','#e6dcc2','#3f7d86','#c99a3b'][q.tone],first=out.length;loft(out,[[z-7.2,x+.1,1.7,.8],[z-6.9,x+.1,1.85,.9],[z-2.4,x+.1,1.9,.95]],c,12);for(let i=first;i<out.length;i++)out[i].pts=out[i].pts.map(([a,b,d])=>[a,b+y,d]);for(const k of [-1,1])bodyPart(out,[x+k*1.1,y,z-2.5],[x+k*.25,y,z-.1],[.1,.1],[.1,.1],c,4)}
   else if(q.type==='helmet'){
    if(q.motor){ellipsoid(out,[x,y,z],[2.75,2.3,2.75],'#c9ccc8',true);ellipsoid(out,[x+.45,y,z+.05],[2.6,2.22,1.05],'#1c2930',true)}
    else{ellipsoid(out,[x-.2,y,z+.75],[2.6,2.1,1.75],'#d8dedb',true,.1);for(const k of [-.7,0,.7])bodyPart(out,[x+1.1,y+k,z+2.3],[x-1.5,y+k,z+2.3],[.16,.16],[.16,.16],'#2f7f86',4)}
   }
  }
  for(const f of out)f.pts=f.pts.map(v=>v.map(c=>c*.72));out.skin=out.hair=null;return out;
 }
 // Cast-iron promenade lamp: stepped foot, tapered post with collars, swan neck
 // and a bell shaped hood with a flat light panel.
 // Palms grow between six and nine metres tall, each to its own height.
 // Where bins, benches, letter boxes and signs stand. Nothing is placed inside a
 // house, in front of a door, on a palm bed or around a lamp post.
 let planFor=null,planFirst=null,planCount=0,planPosts=[];
 function streetPosts(list){planFor=null;planPosts=list}
 function streetPlan(boxes){
  if(planFor&&planCount===boxes.length&&planFirst===(boxes[0]?.x+':'+boxes[0]?.y+':'+boxes.at(-1)?.x))return planFor;
  const plan=[],houses=boxes.filter(b=>!b.furniture);
  for(let row=0;row<15;row++)for(let col=1;col<6;col++)for(const vertical of [false,true]){
   if(!vertical&&!row)continue;
   const x=col*360,y=row*360,k=Math.abs(Math.sin(x*.0131+y*.0177+(vertical?2:0))*43758.5)%1,taken=[];
   const near=houses.filter(b=>vertical?b.x<x+100&&b.x+b.w>x-100&&b.y<y+320&&b.y+b.h>y+40:b.y<y+100&&b.y+b.h>y-100&&b.x<x+320&&b.x+b.w>x+40);
   const fits=(side,u,wide,deep)=>{
    if(taken.some(t=>t.side===side&&u<t.u+t.wide+4&&u+wide>t.u-4))return false;
    if(planPosts.some(p=>{const along=vertical?p.y-y:p.x-x,across=(vertical?p.x-x:p.y-y)*side;return across>60&&across<83&&along>u-5.5&&along<u+wide+5.5}))return false;
    const a=side>0?67.5:-67.5-deep,b=side>0?67.5+deep:-67.5;
    for(const h of near){
     const from=(vertical?h.y:h.x)-(vertical?y:x),to=from+(vertical?h.h:h.w),lo=(vertical?h.x:h.y)-(vertical?x:y),hi=lo+(vertical?h.w:h.h);
     if(u<to+1&&u+wide>from-1&&a<hi+1.5&&b>lo-1.5)return false;
     // The way to the door in the middle of each front stays clear.
     const gap=side>0?lo-67:-67-hi,door=h.bank?30:17;
     if(!h.plain&&gap>-5&&gap<26&&u<(from+to)/2+door&&u+wide>(from+to)/2-door)return false;
    }
    return true;
   };
   const put=(wide,deep,spots,first)=>{
    for(const side of [first,-first])for(const u of spots)if(fits(side,u,wide,deep)){const t={side,u,wide};taken.push(t);return t}
    return null;
   };
   const s=k>.5?1:-1;
   plan.push({x,y,vertical,k,bench:put(17,5.5,[204,90,150,262,180,98],-s),bin:put(4,4.5,[182,186,96,270,150,224],s),box:k<.67?put(4.6,4,[272,92,190,150],s):null,sign:put(1,2,[178,164,196,262,100],k>.4?1:-1)});
  }
  planFor=plan;planCount=boxes.length;planFirst=boxes[0]?.x+':'+boxes[0]?.y+':'+boxes.at(-1)?.x;return plan;
 }
 // Pavements lie a hand's width above the road, with lowered kerbs at the crossings.
 function kerbHeight(x,y){
  if(!(x>-79&&x<2240&&y>-79&&y<5479))return 0;
  const a=Math.abs(((x+180)%360+360)%360-180),b=Math.abs(((y+180)%360+360)%360-180),far=Math.max(a,b);
  let m=Math.min(a,b);if(far<76)m=m>66?76-Math.hypot(76-a,76-b):m;
  if(m<=66||m>=79)return 0;
  const edge=m<67?m-66:m>74.5?(79-m)/4.5:1,low=far>76&&far<87?.72*Math.min(1,Math.min(far-76,87-far)/2):0;
  return edge*(1-low);
 }
 function palmHeight(p){const n=Math.sin((p.x||0)*12.9898+(p.y||0)*78.233)*43758.5453;return 70+36*(n-Math.floor(n))}
 // Street lamps, about six metres tall. Two designs alternate along the coast:
 // a curved arm with a bell shade and a promenade post with two glass globes.
 function lampMesh(p){
  const out=[],iron='#2b3836',trim='#4b5b55',brass='#a88a4e',glow='#ffefba',twin=Math.abs(Math.floor((p.x||0)/90)+Math.floor((p.y||0)/90))%3===1;
  const post=(a,b,ra,rb,c=iron,n=12)=>bodyPart(out,a,b,[ra,ra],[rb,rb],c,n);
  // Anchor plate with bolts, fluted foot and service door.
  post([0,0,0],[0,0,.7],2.05,2.05,'#6f7672',10);
  for(let i=0;i<4;i++){const a=i*Math.PI/2+.78;post([1.62*Math.cos(a),1.62*Math.sin(a),.7],[1.62*Math.cos(a),1.62*Math.sin(a),1.1],.2,.2,trim,6)}
  post([0,0,.7],[0,0,2],1.6,1.3);post([0,0,2],[0,0,8.6],1.16,1);post([0,0,8.6],[0,0,9.4],1.3,1.24,trim);post([0,0,9.4],[0,0,11.2],1.1,.72);
  boxMesh(out,1.02,0,5.2,.3,.95,2.6,trim);
  for(let i=0;i<8;i++){const a=i*Math.PI/4+.39,c=Math.cos(a),q=Math.sin(a);post([1.13*c,1.13*q,2.1],[.98*c,.98*q,8.5],.13,.11,trim,4)}
  if(twin){
   const H=54;post([0,0,11.2],[0,0,H],.62,.46);
   for(const [z,r] of [[22,.72],[38,.66],[H-5,.8]])post([0,0,z],[0,0,z+.8],r,r,trim);
   post([0,0,H],[0,0,H+2.4],.5,.14,brass);ellipsoid(out,[0,0,H+2.7],[.5,.5,.6],brass,true);
   for(const k of [-1,1]){
    const arm=[[0,0,H-4.4],[0,k*2.3,H-5.4],[0,k*4.7,H-4.6],[0,k*5.5,H-2.6]];
    for(let i=1;i<arm.length;i++){post(arm[i-1],arm[i],.34,.3,iron,8);ellipsoid(out,arm[i],[.33,.33,.33],iron,false)}
    post([0,k*5.5,H-2.6],[0,k*5.5,H-1.5],.5,1.05,trim);
    ellipsoid(out,[0,k*5.5,H+.7],[2.05,2.05,2.25],glow,true);post([0,k*5.5,H+2.7],[0,k*5.5,H+3.7],.95,.2,trim);
   }
   // Banner with a coloured stripe.
   post([0,0,H-10],[0,4.9,H-10],.15,.15,trim,5);post([0,0,H-21],[0,4.9,H-21],.15,.15,trim,5);
   const c=['#c8594f','#2f7f86','#d09a3c'][Math.abs(Math.floor((p.y||0)/90))%3];
   for(const x of [-.06,.06]){face(out,[[x,.9,H-20.8],[x,4.7,H-20.8],[x,4.7,H-10.2],[x,.9,H-10.2]],c);face(out,[[x*1.7,.9,H-18.6],[x*1.7,4.7,H-18.6],[x*1.7,4.7,H-17],[x*1.7,.9,H-17]],'#f1e7cf')}
  }else{
   const H=62;post([0,0,11.2],[0,0,H],.7,.44);
   for(const [z,r] of [[24,.8],[42,.7],[H-.6,.66]])post([0,0,z],[0,0,z+.8],r,r,trim);
   const neck=[[0,0,H],[.3,0,H+5.2],[1.7,0,H+9.4],[4.5,0,H+11.9],[7.9,0,H+12.2],[10.4,0,H+10.8]];
   for(let i=1;i<neck.length;i++){post(neck[i-1],neck[i],.45-i*.02,.43-i*.02,iron,8);ellipsoid(out,neck[i],[.43,.43,.43],iron,false)}
   for(let i=0;i<7;i++){const a=.35+i*.45,at=q=>[2.35-1.95*Math.cos(q),0,H+3.4+2.3*Math.sin(q)];post(at(a),at(a+.46),.17,.17,trim,5)}
   post([10.9,0,H+11],[10.9,0,H+9.6],.55,.95,trim);post([10.9,0,H+9.6],[10.9,0,H+7.5],1.05,2.75,iron,14);post([10.9,0,H+7.5],[10.9,0,H+7.1],2.82,2.82,trim,14);
   ellipsoid(out,[10.9,0,H+7.2],[2.15,2.15,1.25],glow,true);
  }
  return out;
 }
 // Motorcycle and bicycle in real proportions, with the same figure as rider.
 // Where somebody sits, holds on and puts their feet on a bicycle or motorcycle.
 function ridePlan(p){
  const motor=p.vehicleType==='motorcycle',turn=-((p.x||0)*Math.cos(p.a||0)+(p.y||0)*Math.sin(p.a||0))/(motor?3.85:4.2)*.42;
  return {seat:motor?[-2.8,10.5]:[-3,11.9],hand:q=>motor?[4.3,q*3.2,13]:[3.5,q*2.5,13.5],foot:q=>motor?[.1,q*2.5,4.7]:[-1+2*Math.cos(turn+(q>0?0:Math.PI)),q*1.5,4.9+2*Math.sin(turn+(q>0?0:Math.PI))]};
 }
 function twoWheeler(out,p,motor,time,detail,color){
  const R=motor?3.85:4.2,X=motor?8.9:6.5,w=motor?.95:.3,n=detail?motor?22:26:8,dark='#1d2428',steel='#98aeb4',roll=-((p.x||0)*Math.cos(p.a||0)+(p.y||0)*Math.sin(p.a||0))/R;
  const tube=(a,b,r=.27,c=color)=>bodyPart(out,a,b,[r,r],[r,r],c,detail?8:4);
  for(const x of [-X,X]){
   const at=(a,r,y)=>[x+r*Math.cos(a),y,R+r*Math.sin(a)],wide=motor&&x<0?1.25*w:w,rim=R-(motor?1.05:.5);
   for(let i=0;i<n;i++){
    const a=i*2*Math.PI/n,b=a+2*Math.PI/n,na=[Math.cos(a),0,Math.sin(a)],nb=[Math.cos(b),0,Math.sin(b)];
    face(out,[at(a,R,-wide*.55),at(b,R,-wide*.55),at(b,R,wide*.55),at(a,R,wide*.55)],'#20262a',.85,[na,nb,nb,na]);
    for(const q of [-1,1]){
     face(out,[at(a,R,q*wide*.55),at(b,R,q*wide*.55),at(b,R-.45,q*wide),at(a,R-.45,q*wide)],'#242b2f',.9);
     face(out,[at(a,R-.45,q*wide),at(b,R-.45,q*wide),at(b,rim,q*wide*.9),at(a,rim,q*wide*.9)],'#2b3236',.95);
     if(detail)face(out,[at(a,rim,q*wide*.85),at(b,rim,q*wide*.85),at(b,rim-.4,q*wide*.6),at(a,rim-.4,q*wide*.6)],steel,1.1);
    }
    if(detail)face(out,[at(a,rim-.4,-wide*.6),at(b,rim-.4,-wide*.6),at(b,rim-.4,wide*.6),at(a,rim-.4,wide*.6)],steel,.8);
   }
   if(motor){for(let i=0;i<5;i++){const a=roll+i*Math.PI*.4;tube([x,0,R],at(a,rim-.3,0),.33,'#4b555a')}
    if(detail)for(const q of [-1,1]){const disc=Array.from({length:12},(_,i)=>at(i*Math.PI/6,1.75,q*.62));face(out,disc,steel,1.05)}}
   else if(detail)for(let i=0;i<14;i++){const a=roll+i*Math.PI/7,q=i%2?.35:-.35;face(out,[[x+.06,q,R],[x-.06,q,R],at(a-.012,rim-.3,0),at(a+.012,rim-.3,0)],'#b8c2c4')}
   bodyPart(out,[x,-.75,R],[x,.75,R],[.42,.42],[.42,.42],dark,detail?8:5);
  }
  if(motor){
   const bar=[4.7,12.5];
   for(const q of [-1,1]){tube([X,q*1.05,R],[5.7,q*1.05,11.1],.34,steel);tube([-X,q*1.2,R],[-1.8,q*1.05,4.6],.42,dark);tube([bar[0]+.5,q*.8,bar[1]-.2],[bar[0]-.5,q*3.6,bar[1]],.2,dark);tube([bar[0]-.35,q*2.6,bar[1]],[bar[0]-.55,q*3.9,bar[1]+.02],.34,'#15191c');
    tube([bar[0]+.3,q*2,bar[1]],[bar[0]+.9,q*3,bar[1]+2],.1,dark);ellipsoid(out,[bar[0]+.9,q*3.3,bar[1]+2.4],[.22,.85,.55],dark,false);
    tube([.4,q*1.3,3.8],[.4,q*2.6,3.8],.24,dark);
    bodyPart(out,[2.2,q*1.5,4.3],[-3.5,q*1.75,3.9],[.45,.45],[.5,.5],steel,8);bodyPart(out,[-3.5,q*1.75,3.9],[-8.6,q*1.9,5.2],[.72,.72],[.85,.85],'#8d989c',detail?10:5);
   }
   tube([5.4,0,11.3],[-2.6,0,9.1],.5);tube([5.2,0,10.3],[2.6,0,3.6],.42,dark);tube([2.6,0,3.3],[-2.2,0,3.7],.45,dark);tube([-2.6,0,9],[-2.2,0,3.9],.4,dark);
   // Engine with cooling fins.
   boxMesh(out,.5,0,2.9,4.6,2.7,2.6,'#565f63');for(const [x,t] of [[1.9,.35],[-.7,-.35]])for(let i=0;i<(detail?5:2);i++)boxMesh(out,x+t*i*.5,0,5.5+i*.62,2.3,2.5,.36,i%2?'#3c4549':'#7d888c');
   ellipsoid(out,[-.2,1.45,4.2],[1.2,.35,1.2],steel,detail);ellipsoid(out,[1,-1.45,4.2],[1,.35,1],steel,detail);
   // Tank, seat, tail and mudguards.
   ellipsoid(out,[1.6,0,10.3],[3.3,1.75,1.75],color,detail);ellipsoid(out,[-3,0,9.7],[3.1,1.6,.75],'#2a2320',detail);ellipsoid(out,[-6.3,0,10.2],[2.6,1.3,.8],'#2a2320',detail);
   for(const [x,from,to] of [[-X,.5,2.5],[X,.9,2.5]])for(let i=0;i<6;i++){const a=from+(to-from)*i/6,b=from+(to-from)*(i+1)/6,r=R+.55,f=(u,y)=>[x+r*Math.cos(u),y,R+r*Math.sin(u)];face(out,[f(a,-1.25),f(b,-1.25),f(b,1.25),f(a,1.25)],color,1)}
   bodyPart(out,[6,0,11],[7.1,0,10.9],[1.1,1.1],[1.35,1.35],'#30383c',detail?12:6);bodyPart(out,[7.1,0,10.9],[7.25,0,10.9],[1.2,1.2],[1.15,1.15],'#fff3ce',detail?12:6);
   boxMesh(out,-9.1,0,9.3,.5,1.5,.9,'#ef4e62');boxMesh(out,-9.6,0,7.2,.15,2.2,1.5,'#e6e3d8');ellipsoid(out,[5.2,0,12.6],[.5,.7,.5],dark,false);
  }else{
   const B=[-.4,0,3.6],S=[-2.5,0,10.4],H=[4.3,0,11.2],h=[4.8,0,9.4],turn=roll*.42,pedal=q=>[B[0]+2*Math.cos(turn+(q>0?0:Math.PI)),q*1.35,B[2]+2*Math.sin(turn+(q>0?0:Math.PI))];
   tube(B,S,.3);tube([S[0]+.2,0,9.9],[H[0]+.1,0,10.6],.28);tube(B,h,.34);tube(H,h,.36);tube(S,[-2.9,0,11.5],.19,steel);
   for(const q of [-1,1]){tube([-X,q*.5,R],B,.17);tube([-X,q*.5,R],[S[0]+.1,q*.25,9.8],.15);tube(h,[5.2,q*.5,8.8],.22);tube([5.2,q*.5,8.8],[X,q*.5,R],.18);
    tube([4,0,12.9],[3.9,q*2.9,13.1],.17,dark);tube([3.95,q*2,13.05],[3.3,q*2.95,13.05],.27,'#15191c');
    const f=pedal(q);tube([B[0],q*.65,B[2]],[f[0],q*.75,f[2]],.14,steel);boxMesh(out,f[0],q*1.45,f[2]-.14,1.1,1,.28,dark)}
   tube(H,[4,0,13],.2,steel);ellipsoid(out,[-3.1,0,11.7],[1.5,.85,.38],dark,detail);
   const ring=(c,r,y)=>face(out,Array.from({length:14},(_,i)=>[c[0]+r*Math.cos(i*Math.PI/7),y,c[2]+r*Math.sin(i*Math.PI/7)]),steel,.95);if(detail){ring(B,1.15,.62);ring([-X,0,R],.55,.55);for(const q of [-1,1])tube([B[0],.6,B[2]+q*1.1],[-X,.6,R+q*.5],.06,dark)}
   bodyPart(out,[4.7,0,11.8],[5.3,0,11.8],[.3,.3],[.5,.5],dark,detail?10:5);bodyPart(out,[5.3,0,11.8],[5.4,0,11.8],[.46,.46],[.44,.44],'#fff3ce',detail?10:5);
   bodyPart(out,[-3,0,10.3],[-3.35,0,10.3],[.36,.36],[.3,.3],'#ef4e62',detail?8:5);
   if(detail){
    // Brake levers and cables, mudguards, bottle and a bell.
    for(const q of [-1,1]){tube([4.05,q*1.9,13],[4.75,q*2.7,12.6],.09,steel);tube([4.2,q*1.3,13],[4.5,q*.3,11.4],.05,'#15191c')}
    for(const x of [-X,X])for(let i=0;i<7;i++){const a=(x<0?.35:.75)+i*.3,b=a+.3,r=R+.42,f=(u,y)=>[x+r*Math.cos(u),y,R+r*Math.sin(u)],m=u=>[Math.cos(u),0,Math.sin(u)];face(out,[f(a,-.5),f(b,-.5),f(b,.5),f(a,.5)],'#2b3236',1,[m(a),m(b),m(b),m(a)])}
    bodyPart(out,[1.2,0,6],[2.6,0,8],[.5,.5],[.5,.5],'#d9e4e4',8);bodyPart(out,[2.6,0,8],[2.95,0,8.5],[.34,.34],[.3,.3],dark,8);ellipsoid(out,[3.95,-.9,13.3],[.28,.28,.25],steel,6);
   }
  }
  if(!p.own&&!p.occupied&&!p.remote)return;
  if(p.noRider)return;
  const rider=personMesh({x:p.x,y:p.y,a:p.a,color:'#8ec6b3',appearance:p.appearance,walking:false,riding:{motor,lean:motor?.28:.46,...ridePlan(p,time)}},time,detail&&'mid'),{seat}=ridePlan(p,time);
  for(const f of rider){f.mat??=f.color===rider.skin?13:f.color===rider.hair?14:15;f.pts=f.pts.map(([x,y,z])=>[x*PERSON+seat[0],y*PERSON,z*PERSON+seat[1]-8.55]);out.push(f)}
 }
 // One metre is about 12.3 units. People are 1.80 m tall, cars four metres long.
 function transportMesh(p,time,detail){
  const type=p.vehicleType;if(!type||type==='car'){
   const mesh=carMesh(p,detail);
   if(!detail||(!p.wheelAngle&&Math.abs(p.speed||0)<.5))return mesh;
   // Animate only the spoke faces. Wheels roll with displacement, never while parked.
   const [sx,,sz]=carShape[p.model]||[1,1,1];
   const phase=p.wheelAngle??-((p.x||0)*Math.cos(p.a||0)+(p.y||0)*Math.sin(p.a||0))/(WHEEL*sz);
   const co=Math.cos(phase),si=Math.sin(phase);
   return mesh.map(f=>f.axle?{...f,pts:f.pts.map(([x,y,z])=>{
    const dx=x/sx-f.axle,dz=z/sz-WHEEL;
    return [(f.axle+dx*co-dz*si)*sx,y,(WHEEL+dx*si+dz*co)*sz];
   })}:f);
  }
  const out=[],color=p.color||'#7caca8';
  function wheel(x,r,width=2){const n=detail?12:7;for(const side of [-1,1]){const y=side*width/2,ring=Array.from({length:n},(_,i)=>[x+Math.cos(i*Math.PI*2/n)*r,y,r+Math.sin(i*Math.PI*2/n)*r]);face(out,ring,'#172a36',.85);const hub=Array.from({length:n},(_,i)=>[x+Math.cos(i*Math.PI*2/n)*r*.60,y+side*.03,r+Math.sin(i*Math.PI*2/n)*r*.60]);face(out,hub,'#a5bac1',1)}for(let i=0;i<n;i++){const a=i*Math.PI*2/n,b=(i+1)*Math.PI*2/n;face(out,[[x+Math.cos(a)*r,-width/2,r+Math.sin(a)*r],[x+Math.cos(b)*r,-width/2,r+Math.sin(b)*r],[x+Math.cos(b)*r,width/2,r+Math.sin(b)*r],[x+Math.cos(a)*r,width/2,r+Math.sin(a)*r]],'#21313a',.8)}}
  if(type==='helicopter'){
   // Light helicopter: rounded cabin with large panes, slim tail boom, fin, tail
   // rotor, skids on curved struts and a main rotor with four drooping blades.
   const n=detail?20:8,dark='#22303a',steel='#98aeb4',glass='#386b80',trim=blendHex(/^#[\da-f]{6}$/i.test(color)?color:'#7caca8','#10202c',.55);
   const rows=[[21.5,11.6,.6,.7],[20.4,11.7,3.4,3.3],[17.6,12.4,6.2,5.9],[13.4,13.7,8.3,8.2],[8,14.7,9.5,9.7],[2,15,9.8,10.1],[-4,15,9.4,9.8],[-9,15.5,8,8.2],[-14,16.4,5.3,5.6],[-18,17,3.2,3.4]];
   const P=([x,zc,ry,rz],i)=>{const a=(i+.5)*Math.PI*2/n,c=Math.cos(a),s=Math.sin(a),e=.84;return [x,Math.sign(c)*Math.abs(c)**e*ry,zc+Math.sign(s)*Math.abs(s)**e*rz]};
   const N=(j,i)=>{const r=rows[j],a=(i+.5)*Math.PI*2/n,u=rows[Math.max(0,j-1)],v=rows[Math.min(rows.length-1,j+1)];return unit([(v[2]+v[3]-u[2]-u[3])/2/Math.max(.1,u[0]-v[0]),Math.cos(a)/r[2]*6,Math.sin(a)/r[3]*6])};
   for(let j=1;j<rows.length;j++)for(let i=0;i<n;i++){
    const k=(i+1)%n,up=Math.sin((i+1)*Math.PI*2/n),top=Math.abs(up)>.93,pane=j<=4&&(up>-.34||j<3&&up>-.8)&&!(top&&j===4)||j===6&&up>-.1&&up<.9||j===5&&up>-.1&&up<.9;
    face(out,[P(rows[j-1],i),P(rows[j-1],k),P(rows[j],k),P(rows[j],i)],pane?glass:up<-.5?trim:color,.95,[N(j-1,i),N(j-1,k),N(j,k),N(j,i)]);
   }
   if(detail){
    // Window frames, door seams, handles and a stripe along the cabin.
    const line=(from,to,r=.22,c=dark)=>bodyPart(out,from,to,[r,r],[r,r],c,4);
    for(const at of [3,5,6])for(let i=0;i<n;i++){const up=Math.sin((i+1)*Math.PI*2/n);if(up>-.3&&up<.95)line(P(rows[at],i),P(rows[at],(i+1)%n))}
    for(let j=1;j<5;j++)line(P(rows[j-1],n/4),P(rows[j],n/4));
    for(const s of [-1,1]){
     for(let j=1;j<7;j++){const a=rows[j-1],b=rows[j];line([a[0],s*(a[2]*.97+.1),a[1]-a[3]*.3],[b[0],s*(b[2]*.97+.1),b[1]-b[3]*.3],.2)}
     boxMesh(out,-6.2,s*9.5,11,1.6,.5,.4,steel);
     bodyPart(out,[-7,s*4.6,23.4],[-15,s*3.2,21],[1.9,1.5],[1.1,1.1],dark,8);
    }
    boxMesh(out,20.4,0,8.6,.8,1.8,.9,'#fff3ce');
   }
   bodyPart(out,[-1,0,23],[-12,0,20.4],[3.4,2.8],[2,2.2],trim,detail?12:5);
   bodyPart(out,[-16,0,16.9],[-46,0,19.5],[2.9,2.7],[1,.95],color,detail?14:6);bodyPart(out,[-30,0,18],[-31.5,0,18.2],[2,1.9],[1.94,1.84],'#e8e3d4',detail?14:6);
   const blade=(pts,y,w,c)=>{const q=pts.map(([x,z])=>[x,y-w,z]),r=pts.map(([x,z])=>[x,y+w,z]);face(out,q,c);face(out,r,c);for(let i=0;i<pts.length;i++){const k=(i+1)%pts.length;face(out,[q[i],q[k],r[k],r[i]],c,.9)}};
   blade([[-41,20],[-47.5,31],[-51.5,31],[-48.5,19.5],[-50.5,12],[-47.5,12]],0,.45,color);
   boxMesh(out,-38,0,18.6,4.6,18,.5,color);for(const s of [-1,1])blade([[-35.6,16.6],[-35.8,22.6],[-39.8,23.2],[-40.3,16.2]],s*9,.25,trim);
   boxMesh(out,-50.6,0,31.2,1,.9,.9,'#ef4e62');
   const spin=time*((p.altitude||0)>1?24:5);
   for(let i=0;i<(detail?2:1);i++){const a=spin*1.9+i*Math.PI/2,c=Math.cos(a),s=Math.sin(a),at=(u,v)=>[-48+u*c-v*s,1.4,20+u*s+v*c];face(out,[at(-7,-.5),at(7,-.5),at(7,.5),at(-7,.5)],dark)}
   bodyPart(out,[-48,0,20],[-48,1.7,20],[.8,.8],[.6,.6],steel,6);
   for(const s of [-1,1]){
    const skid=[[22,4.6],[20,2.4],[16.5,1.1],[-17,1.1]];for(let i=1;i<skid.length;i++)bodyPart(out,[skid[i-1][0],s*12.6,skid[i-1][1]],[skid[i][0],s*12.6,skid[i][1]],[.85,.85],[.85,.85],dark,detail?8:4);
    for(const x of [9,-8]){const arch=[[3,6.3],[8,6],[11.2,4.4],[12.6,1.4]];for(let i=1;i<arch.length;i++)bodyPart(out,[x,s*arch[i-1][0],arch[i-1][1]],[x,s*arch[i][0],arch[i][1]],[.75,.75],[.7,.7],dark,detail?8:4)}
    boxMesh(out,0,s*11.2,3.4,9,2,.4,steel);
   }
   bodyPart(out,[-2,0,24],[-2,0,30.2],[1.2,1.2],[.7,.7],steel,detail?10:5);bodyPart(out,[-2,0,29.4],[-2,0,31],[2.1,2.1],[1.5,1.5],dark,detail?10:5);
   const droop=(p.altitude||0)>1?1.4:-1.5;
   for(let i=0;i<(detail?4:2);i++){
    const a=spin+i*Math.PI/(detail?2:1),c=Math.cos(a),s=Math.sin(a),at=(u,v,z)=>[-2+u*c-v*s,u*s+v*c,30.4+z];
    bodyPart(out,at(1,0,0),at(7,0,0),[.5,.5],[.4,.4],steel,4);
    for(const [u,w] of [[6,28],[28,49]])face(out,[at(u,-1,droop*(u/49)**2),at(w,-1,droop*(w/49)**2),at(w,1.3,.2+droop*(w/49)**2),at(u,1.3,.2+droop*(u/49)**2)],u>20&&detail?'#33454f':dark);
    if(detail)face(out,[at(46,-1.05,droop+.1),at(49.2,-1.05,droop+.1),at(49.2,1.35,droop+.3),at(46,1.35,droop+.3)],'#e6c24a');
   }
   // Real proportions: 3.3 m high, 10.5 m long, mast slightly ahead of the middle.
   for(const f of out)f.pts=f.pts.map(([x,y,z])=>[x*HELI+12,y*HELI,z*HELI]);
   return out;
  }
  if(type==='skateboard'){
   // Deck of pressed maple: rounded nose and tail bend upwards, the middle is hollow.
   const N=detail?18:8,wide=x=>{const q=Math.max(0,Math.abs(x)-10.2)/5.2;return 4.7*Math.sqrt(Math.max(.02,1-q*q))},lift=x=>4.9+.2*Math.max(0,Math.abs(x)-9)**1.55,xs=Array.from({length:N+1},(_,i)=>-15.3*Math.cos(i*Math.PI/N));
   for(let i=1;i<=N;i++){
    const a=xs[i-1],b=xs[i],slope=x=>{const d=(lift(x+.1)-lift(x-.1))/.2;return unit([-d,0,1])};
    for(let k=0;k<4;k++){const u=-1+k/2,w=u+.5,at=(x,q,d)=>[x,q*wide(x),lift(x)+.55*q*q+d],up=(x,q)=>unit([slope(x)[0],-q*.24,1]);
     face(out,[at(a,u,.9),at(b,u,.9),at(b,w,.9),at(a,w,.9)],'#23292c',.95,[up(a,u),up(b,u),up(b,w),up(a,w)]);
     face(out,[at(a,u,0),at(b,u,0),at(b,w,0),at(a,w,0)],color,.9,[up(a,u),up(b,u),up(b,w),up(a,w)].map(v=>v.map(q=>-q)))}
    for(const q of [-1,1])for(const [d,e,c] of [[0,.3,'#c79a5e'],[.3,.6,'#8f5f36'],[.6,.9,'#d6ae74']])face(out,[[a,q*wide(a),lift(a)+.55+d],[b,q*wide(b),lift(b)+.55+d],[b,q*wide(b),lift(b)+.55+e],[a,q*wide(a),lift(a)+.55+e]],c,1,[[0,q,0],[0,q,0],[0,q,0],[0,q,0]]);
   }
   for(const x of [-8.6,8.6]){
    const q=Math.sign(x);
    if(detail){boxMesh(out,x,0,4.35,4.2,2.7,.5,'#2a3033');bodyPart(out,[x+q*.6,0,4.4],[x-q*.2,0,2.6],[1.2,1.1],[.8,.8],'#98aeb4',8);ellipsoid(out,[x+q*.3,0,3.5],[1,1,.55],'#c8594f',8);for(const u of [-1.5,1.5])for(const v of [-1,1])ellipsoid(out,[x+u,v*.9,lift(x)+.98],[.22,.22,.12],'#98aeb4',5)}
    bodyPart(out,[x,-5.6,2.1],[x,5.6,2.1],[.42,.42],[.42,.42],'#98aeb4',detail?6:4);bodyPart(out,[x,-3,2.2],[x,3,2.2],[.75,.8],[.75,.8],'#98aeb4',detail?8:4);
    for(const s of [-1,1]){const y=s*4.9;bodyPart(out,[x,y-1.25,2.1],[x,y-.8,2.1],[1.75,1.75],[2.1,2.1],'#efe3c2',detail?14:8);bodyPart(out,[x,y-.8,2.1],[x,y+.8,2.1],[2.1,2.1],[2.1,2.1],'#efe3c2',detail?14:8);bodyPart(out,[x,y+.8,2.1],[x,y+1.25,2.1],[2.1,2.1],[1.75,1.75],'#efe3c2',detail?14:8);if(detail)for(const e of [-1,1])bodyPart(out,[x,y+e*1.2,2.1],[x,y+e*1.3,2.1],[.8,.8],[.75,.75],'#5d676b',8)}
   }
  }else twoWheeler(out,p,type==='motorcycle',time,detail,color);
  if(type==='skateboard')for(const f of out)f.pts=f.pts.map(v=>v.map(q=>q*.44));
  if((p.own||p.occupied||p.remote)&&!p.noRider&&type==='skateboard'){
   // The rider stands sideways on bent knees, arms out, and leans into the turn.
   const turn=1.22,c=Math.cos(turn),q=Math.sin(turn),lean=clampLength((p.omega||0)*.13,-.24,.24),rider=personMesh({x:p.x,y:p.y,color:'#8ec6b3',appearance:p.appearance,walking:false,skating:{pace:Math.min(1,Math.abs(p.speed||0)/40)}},time,detail&&'mid');
   for(const f of rider){
    f.mat??=f.color===rider.skin?13:f.color===rider.hair?14:15;
    f.pts=f.pts.map(([x,y,z])=>{x*=PERSON;y*=PERSON;z*=PERSON;return [x*c-y*q,x*q+y*c-lean*z,z+2.35]});if(f.normals)f.normals=f.normals.map(([x,y,z])=>[x*c-y*q,x*q+y*c,z]);out.push(f);
   }
  }
  return out;
 }

 function clipNear(poly,near=4){
  const out=[];for(let i=0;i<poly.length;i++){const a=poly[i],b=poly[(i+1)%poly.length],aIn=a[0]>=near,bIn=b[0]>=near;if(aIn)out.push(a);if(aIn!==bIn){const t=(near-a[0])/(b[0]-a[0]);out.push([near,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t])}}return out;
 }
 function projectedMesh(p,s,W,horizon,proj,eye,depth){
  const a=p.a||0,ca=Math.cos(a),sa=Math.sin(a),cy=Math.cos(s.yaw),sy=Math.sin(s.yaw),detail=depth<(170+100*(s.detail??1))||p.own,mesh=p.kind==='lamp'?lampMesh(p):p.kind==='car'?transportMesh(p,s.time,detail):personMesh(p,s.time,detail);
  const faces=[],size=p.kind==='person'?PERSON:1;
  for(const f of mesh){const transformed=f.pts.map(([x,y,z])=>{x*=size;y*=size;z*=size;const wx=p.x+x*ca-y*sa-s.x,wy=p.y+x*sa+y*ca-s.y;return[wx*cy+wy*sy,-wx*sy+wy*cy,z+(p.altitude||0)-eye]});const q=clipNear(transformed);if(q.length<3)continue;
   const d=q.reduce((n,v)=>n+v[0],0)/q.length,pts=q.map(v=>[W/2+v[1]*proj/v[0],horizon-v[2]*proj/v[0]]);
   if(!pts.every(pt=>pt.every(Number.isFinite)))continue;faces.push({pts,d:d-(f.over||0),color:tint(f.color,f.light,Math.min(.62,d/1700))})}
  return faces.sort((a,b)=>b.d-a.d);
 }
 function drawMesh(ctx,p,s,W,horizon,proj,eye,depth){const faces=projectedMesh(p,s,W,horizon,proj,eye,depth);
  for(const f of faces){ctx.fillStyle=f.color;ctx.beginPath();ctx.moveTo(...f.pts[0]);for(let i=1;i<f.pts.length;i++)ctx.lineTo(...f.pts[i]);ctx.closePath();ctx.fill();ctx.strokeStyle=f.color;ctx.lineWidth=.45;ctx.stroke()}
  return faces.length;
 }
 function clipSceneNear(points,near=3){const out=[];for(let i=0;i<points.length;i++){const a=points[i],b=points[(i+1)%points.length],ain=a.depth>=near,bin=b.depth>=near;if(ain)out.push(a);if(ain!==bin){const t=(near-a.depth)/(b.depth-a.depth);out.push({depth:near,side:a.side+(b.side-a.side)*t,z:a.z+(b.z-a.z)*t})}}return out}
 function renderScene(ctx,W,H,s,horizon,proj,eye){
  const fx=Math.cos(s.yaw),fy=Math.sin(s.yaw),rx=-fy,ry=fx;
  function polygon(vertices,color,stroke=null){const raw=vertices.map(v=>{const x=v[0]-s.x,y=v[1]-s.y;return{depth:x*fx+y*fy,side:x*rx+y*ry,z:v[2]||0}}),points=raw.every(p=>p.depth>=3)?raw:clipSceneNear(raw);if(points.length<3)return;const projected=points.map(p=>[W/2+p.side/p.depth*proj,horizon+(eye-p.z)/p.depth*proj]);if(projected.every(p=>p[0]<-2)||projected.every(p=>p[0]>W+2)||projected.every(p=>p[1]<-2)||projected.every(p=>p[1]>H+2))return;ctx.beginPath();for(let i=0;i<points.length;i++){const [x,y]=projected[i];if(i===0)ctx.moveTo(x,y);else ctx.lineTo(x,y)}ctx.closePath();ctx.fillStyle=color;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=.8;ctx.stroke()}}
  function ground(x,y,w,h,color,z=0){polygon([[x,y,z],[x+w,y,z],[x+w,y+h,z],[x,y+h,z]],color)}
  ctx.fillStyle=s.inside?'#b09b7e':'#55939c';ctx.fillRect(0,horizon,W,H-horizon);
  if(s.inside){for(let y=10;y<250;y+=18)ground(10,y,280,18,Math.floor(y/18)%2?'#b8a188':'#bfa98e');for(let x=10;x<290;x+=50)for(let y=10;y<250;y+=18)ground(x,y,1,18,'#ab957c');ground(104,104,96,88,'#315a65');ground(109,109,86,78,'#527d82');}
  else{
   {const S=root.Shore;S.outlines.forEach((line,i)=>{const near=line.filter((p,k)=>k%3===0).map(p=>[p.x,p.y,0]);polygon(near,'#ddc9a0');polygon(S.inland()[i].filter((p,k)=>k%3===0).map(p=>[p.x,p.y,0]),'#70946c')});ground(2237,1250,560,1840,'#b9b3a6')}if(s.x>2400&&root.Lippe)for(const {e} of root.Lippe.nearEdges(s.x,s.y,600)){const a=root.Lippe.nodes[e.a],b=root.Lippe.nodes[e.b],u=-(b.y-a.y)/e.l*e.r.half,v=(b.x-a.x)/e.l*e.r.half;polygon([[a.x+u,a.y+v,0],[b.x+u,b.y+v,0],[b.x-u,b.y-v,0],[a.x-u,a.y-v,0]],e.r.drive?'#424d56':'#a89d88')}ground(2215,2094,1330,132,'#c7c9bf');ground(2215,2110,1330,100,'#424d56');
   for(const g of s.gardens||[]){ground(g.x,g.y,g.w,g.h,'#699456');ground(g.x+g.w/2-5,g.y,10,125,'#c7bfaa')}for(const q of s.pools||[]){ground(q.x-8,q.y-8,q.w+16,q.h+16,'#e2dfce');ground(q.x,q.y,q.w,q.h,'#3bafc3');ground(q.x+4,q.y+4,q.w-8,2,'#9bdfde');}
   for(let n=0;n<16;n++){if(n<7)ground(n*360-77,0,154,5400,'#c7c9bf');ground(0,n*360-77,2215,154,'#c7c9bf')}
   for(let n=0;n<16;n++){if(n<7)ground(n*360-66,0,132,5400,'#424d56');ground(0,n*360-66,2215,132,'#424d56')}
   for(let n=0;n<15;n++){const q=n*360;if(n<7)ground(q-68,0,2,5400,'#e1e2d4');if(n<7)ground(q+66,0,2,5400,'#9baba6');ground(0,q-68,2215,2,'#e1e2d4');ground(0,q+66,2215,2,'#9baba6')}
   // Nearby world-anchored material patches. No per-frame randomness or image downloads.
   const materialRange=160+140*(s.detail??1),grid=28;
   for(let y=Math.max(0,Math.floor((s.y-materialRange)/grid)*grid);y<Math.min(5400,s.y+materialRange);y+=grid)for(let x=Math.max(0,Math.floor((s.x-materialRange)/grid)*grid);x<Math.min(2210,s.x+materialRange);x+=grid){
    const dx=x-s.x,dy=y-s.y;if(dx*fx+dy*fy< -grid||Math.hypot(dx,dy)>materialRange)continue;
    const roadDist=v=>Math.abs(v-Math.round(v/360)*360),ax=roadDist(x+14),ay=roadDist(y+14),n=noise(x,y);
    if(Math.min(ax,ay)<49){ground(x+3,y+3,18+n*5,12+n*8,n>.5?'#ffffff02':'#101d2904');if(n>.86)ground(x+7,y+6,1,13,'#17232d20')}
    else if((ax>69&&ax<75)||(ay>69&&ay<75)){ground(x,y,grid,.65,'#59676a40');ground(x,y,.65,grid,'#59676a40')}
   }
   // Stable world-space lane markings: vector geometry, no low-resolution floor texture.
   const startX=Math.max(0,Math.floor((s.x-850)/40)*40),endX=Math.min(2220,s.x+850),startY=Math.max(0,Math.floor((s.y-850)/40)*40),endY=Math.min(5400,s.y+850);
   for(let n=0;n<15;n++){const line=n*360;if(n<7&&Math.abs(line-s.x)<900)for(let y=startY;y<endY;y+=40){const m=((y%360)+360)%360;if(m>75&&m<285)ground(line-1.2,y,2.4,18,'#e5d7a4')}if(Math.abs(line-s.y)<900)for(let x=startX;x<endX;x+=40){const m=((x%360)+360)%360;if(m>75&&m<285)ground(x,line-1.2,18,2.4,'#e5d7a4')}}
   for(let row=0;row<15;row++)for(let col=0;col<7;col++){const x=col*360,y=row*360;if(Math.hypot(x-s.x,y-s.y)>850)continue;for(let k=-3;k<=3;k++){ground(x-85,y+k*10,13,5,'#eceade');ground(x+72,y+k*10,13,5,'#eceade');ground(x+k*10,y-85,5,13,'#eceade');ground(x+k*10,y+72,5,13,'#eceade')}}
   const route=s.routePoints||[];for(let i=1;i<route.length;i++){const a=route[i-1],b=route[i],len=Math.hypot(b.x-a.x,b.y-a.y);if(len<.1)continue;const nx=-(b.y-a.y)/len*3,ny=(b.x-a.x)/len*3;polygon([[a.x+nx,a.y+ny,0],[b.x+nx,b.y+ny,0],[b.x-nx,b.y-ny,0],[a.x-nx,a.y-ny,0]],'#68d5e9');}if(route.length){const end=route.at(-1);ground(end.x-7,end.y-7,14,14,'#ffe0a6')}
   for(const b of s.boxes)if(!b.furniture&&Math.hypot(b.x-s.x,b.y-s.y)<900){ground(b.x-11,b.y+12,b.w+8,b.h+6,'#233d4b14');ground(b.x-7,b.y+8,b.w+3,b.h+3,'#233d4b25')};
  }
  const detail=s.detail??1,nearDetail=180+detail*100,farDetail=420+detail*240;const boxes=s.boxes.filter(b=>{const dx=b.x+b.w/2-s.x,dy=b.y+b.h/2-s.y,d=dx*fx+dy*fy,side=dx*rx+dy*ry,r=Math.hypot(b.w,b.h)/2;return d+r>3&&Math.abs(side)<Math.max(3,d)*W/(2*proj)+r*2&&Math.hypot(dx,dy)<1150}),faces=[];
  function addFace(b,v,kind,light){let depth=0;for(const p of v)depth+=(p[0]-s.x)*fx+(p[1]-s.y)*fy;depth/=4;if(depth< -100)return;faces.push({b,v,kind,light,depth})}
  for(const b of boxes){const x=b.x,y=b.y,w=b.w,h=b.h,z=b.z0||0,top=b.height||95;
   if(s.x<x)addFace(b,[[x,y,z],[x,y+h,z],[x,y+h,top],[x,y,top]],'x',.76);
   if(s.x>x+w)addFace(b,[[x+w,y+h,z],[x+w,y,z],[x+w,y,top],[x+w,y+h,top]],'x',.89);
   if(s.y<y)addFace(b,[[x+w,y,z],[x,y,z],[x,y,top],[x+w,y,top]],'y',.95);
   if(s.y>y+h)addFace(b,[[x,y+h,z],[x+w,y+h,z],[x+w,y+h,top],[x,y+h,top]],'y',1.06);
   if(eye>top)addFace(b,[[x,y,top],[x+w,y,top],[x+w,y+h,top],[x,y+h,top]],'roof',1.16);
  }
  faces.sort((a,b)=>b.depth-a.depth);
  for(const face of faces){const b=face.b,height=b.height||95,fog=Math.min(.76,Math.max(0,face.depth)/1500),close=face.depth<nearDetail,mid=face.depth<farDetail;polygon(face.v,shade(b.color||'#b7c7c9',face.light,fog));
   if(face.kind==='roof'){polygon(face.v,shade(b.color||'#b7c7c9',1.12,fog),b.furniture?null:'#ffffff26');continue}
   // Map a facade strip to the visible vertical face.
   function panel(u,v,ww,hh,color,outline=null){const a=face.v[0],end=face.v[1],length=Math.hypot(end[0]-a[0],end[1]-a[1]),ux=(end[0]-a[0])/length,uy=(end[1]-a[1])/length,x=a[0]+u*ux,y=a[1]+u*uy;polygon([[x,y,v],[x+ux*ww,y+uy*ww,v],[x+ux*ww,y+uy*ww,v+hh],[x,y,v+hh]],color,outline)}
   const width=face.kind==='x'?b.h:b.w;
   if(b.furniture)continue;
   if(s.inside){panel(0,0,width,3,'#5e6f69');panel(0,height-4,width,3,'#d9dfcf');if(b.exit){panel(width/2-13,0,26,38,'#567b6f','#b9cebb');panel(width/2-8,20,16,10,'#b4eed1');}else if(width>200){panel(width/2-36,31,72,34,'#eee9d9');panel(width/2-32,34,64,28,'#87b6c0');panel(width/2-1,34,2,28,'#d7e5df');panel(width/2-32,47,64,2,'#d7e5df');panel(width/2-42,28,5,39,'#759395');panel(width/2+37,28,5,39,'#759395');}continue}
   const variant=Math.floor(noise(b.x,b.y)*4);
   if(mid){
    // Stone base, floor courses and recessed corner strips give walls actual scale.
    panel(0,5,width,2,shade('#53616a',face.light,fog));
    panel(0,7,2,height-12,shade('#788b92',face.light,fog));
    panel(width-2,7,2,height-12,shade('#788b92',face.light,fog));
    for(let z=36;z<height-5;z+=26)panel(0,z,width,1.3,shade(variant%2?'#b4b1a6':'#8c9ca2',face.light,fog));
    if(close)for(let u=3;u<width-3;u+=20)panel(u,7,.6,27,shade('#809093',face.light,fog));
   }
   panel(0,0,width,5,shade('#7d8f8e',face.light,fog));panel(0,height-4,width,4,shade('#f0e9d8',face.light,fog));
   // Recessed door and a small projecting-looking lintel.
   panel(width/2-12,0,24,32,'#d4d7cc');panel(width/2-10,0,20,30,shade('#3f626a',face.light,fog));panel(width/2-7,13,14,13,'#8dc1c0');if(close)panel(width/2+6,10,1.5,2,'#f3d9a1');panel(width/2-15,32,30,3,'#a6f5c5');
   for(let u=7;u+16<width;u+=28)for(let z=40;z+17<height-5;z+=26){if(mid)panel(u-1,z-1,18,20,shade('#eee9dd',face.light,fog));const lit=noise(b.x+u,b.y+z)>.78,glass=lit?'#b3a78a':variant===0?'#344c5c':variant===1?'#597888':'#466b7b';panel(u,z,16,18,shade(glass,face.light,fog));if(close){polygon([[face.v[0][0]+(face.v[1][0]-face.v[0][0])*(u+1)/width,face.v[0][1]+(face.v[1][1]-face.v[0][1])*(u+1)/width,z+17],[face.v[0][0]+(face.v[1][0]-face.v[0][0])*(u+14)/width,face.v[0][1]+(face.v[1][1]-face.v[0][1])*(u+14)/width,z+17],[face.v[0][0]+(face.v[1][0]-face.v[0][0])*(u+1)/width,face.v[0][1]+(face.v[1][1]-face.v[0][1])*(u+1)/width,z+7]],shade('#a5c4d2',face.light,fog));}if(mid){panel(u,z+12,16,2,shade('#b5d3d5',face.light,fog));panel(u+7,z,1.5,18,shade('#c1d5d3',face.light,fog))}if(close){panel(u+1,z+15,6,2,'#dfede2');panel(u+1,z+2,14,1,'#36596a');panel(u-2,z-3,20,2,shade('#c7d0c8',face.light,fog))}}
  }
  const step=3,cols=Math.ceil(W/step),z=new Float32Array(cols),wallTops=new Float32Array(cols);z.fill(2000);wallTops.fill(H);
  for(let i=0;i<cols;i++){const side=(i*step+step/2-W/2)/proj,dx=fx+rx*side,dy=fy+ry*side;for(const b of boxes){if(b.furniture)continue;const hit=rayBox(s.x,s.y,dx,dy,b);if(hit&&hit.d<z[i]){z[i]=hit.d;wallTops[i]=horizon+(eye-(b.height||95))/hit.d*proj}}}
  return {z,step,cols,wallTops};
 }
 // What the player sees of their own arms and weapon. The same parts as on the
 // walking figure, placed a few units in front of the eye, in world coordinates.
 function viewModel(s,W,H){
  const list=[],skin=s.appearance?.skin||'#d7aa82',shirt=s.appearance?.shirt||'#4b6b66',cuff=blendHex(shirt,'#1b2430',.45);
  const proj=s.fov?W/(2*Math.tan(s.fov*Math.PI/360)):W*.66,narrow=s.swimming||s.fighting?Math.min(1,W/(2*proj)/.62,W/H*1.15):1,tilt=(.44+(s.pitch||0)-.5)*H/proj;
  const K=.42,half=H/(2*proj),t=s.time||0,ph=s.stepPhase||0,go=s.walking?1:0;
  const sway=Math.sin(t*1.7)*.035+go*Math.sin(ph)*.11,lift=Math.cos(t*2.1)*.03-go*Math.abs(Math.cos(ph))*.13;
  const arm=(elbow,wrist,mode,side,heading,back)=>{
   const at=k=>elbow.map((v,i)=>v+(wrist[i]-v)*k);
   bodyPart(list,elbow,at(.86),[1.42,1.4],[.84,.9],shirt,true);bodyPart(list,at(.78),at(.88),[.96,1.02],[.94,1],cuff,true);
   bodyPart(list,at(.84),wrist,[.58,.62],[.5,.56],skin,true);attach(list,handShape(mode,side,skin,true),wrist,heading,back);
  };
  let origin=[4.6,0,0],turn=0,nod=0;
  if(s.swimming){
   const moving=s.water?.moving,a=t*(moving?5.2:2.5);
   for(const side of [-1,1]){
    // Arms reach ahead together, part and come back below the chest.
    const reach=moving?.5+.5*Math.cos(a):.2+.08*Math.sin(a),wide=moving?.5+.5*Math.sin(a):.8;
    const wrist=[4+7.4*reach,side*(1+4.6*wide*(1-reach*.45)),-5.1+1.5*reach+.3*Math.sin(a)];
    arm([-4,side*5.4,-7.4],wrist,'flat',side,[1,side*(.7*wide-.25),-.05],[0,side*.35*wide,1]);
   }
   origin=[4,0,0];
  }else if(s.fighting){
   const blow=s.punching?Math.sin(Math.PI*Math.min(1,s.punchProgress??.5)):0,lead=s.punchSide||1;
   for(const side of [-1,1]){
    const hit=side===lead?blow:0;
    arm([-6.5+2.5*hit,side*(6.2-1.6*hit),-7.2+1.2*hit],[1.5+6.6*hit,side*(3.5-2.9*hit),-1.9+1.5*hit],'fist',side,[1,-side*(.22-.1*hit),.25-.2*hit],[0,side*(.55-.45*hit),1]);
   }
   origin=[4.9,0,-Math.min(half*4.9*.34,1.2)];
  }else{
   const name=s.weapon?.name in gunSpecs?s.weapon.name:'Kanone',spec=gunSpecs[name],kick=s.flash?1:0;
   attach(list,gunShape(name,true),[0,0,0],[1,0,0],[0,0,1]);
   arm([-6.6,2.6,-5.4],[-1.62,.42,-1.02],'fist',1,[1,-.06,.02],[0,1,.15]);
   const fx=spec.fore[0]-(spec.small?1.3:.95),fz=spec.fore[1]-(spec.small?.75:.72);
   arm([fx-7.4,-5.4,-5.6],[fx,spec.small?-.5:-.1,fz],'fist',-1,spec.small?[1,.28,-.1]:[.9,.35,.12],spec.small?[0,-1,-.2]:[0,-.45,-1]);
   if(s.flash)muzzleFlash(list,[spec.muzzle[0]+.1,0,spec.muzzle[1]],spec.small?1.3:1.8);
   origin=[(spec.small?6.1:4.9)-.45*kick,1.18,-Math.min(half*4.9*.66,1.95)];turn=-.075;nod=.055+.05*kick;if(name==='Kanone'){origin[2]-=.42;origin[1]+=.25}
  }
  const co=Math.cos(s.yaw),si=Math.sin(s.yaw),ct=Math.cos(turn),st=Math.sin(turn),cn=Math.cos(nod),sn=Math.sin(nod),eye=s.eye??22;
  const view=([x,y,z])=>{const X=x*cn-z*sn,Z=z*cn+x*sn;return [X*ct-y*st,X*st+y*ct,Z]};
  for(const f of list){
   f.near=0;
   f.pts=f.pts.map(v=>{const q=view(v),d=Math.max(1.05,origin[0]+q[0]*K),side=origin[1]+sway+q[1]*K*narrow;f.near+=d;return [s.x+co*d-si*side,s.y+si*d+co*side,eye+d*tilt+origin[2]+lift+q[2]*K]});
   f.near/=f.pts.length;
   if(f.normals)f.normals=f.normals.map(v=>{const q=view(v);return [co*q[0]-si*q[1],si*q[0]+co*q[1],q[2]]});
  }
  list.skin=skin;return list;
 }
 function drawHeld(ctx,W,H,s){
  s={yaw:0,x:0,y:0,...s};
  const proj=s.fov?W/(2*Math.tan(s.fov*Math.PI/360)):W*.66,horizon=H*(.44+(s.pitch||0)),eye=s.eye??22,co=Math.cos(s.yaw),si=Math.sin(s.yaw);
  for(const f of viewModel(s,W,H).sort((a,b)=>b.near-a.near)){
   const pts=f.pts.map(([x,y,z])=>{const u=x-s.x,v=y-s.y,d=u*co+v*si;return [W/2+(v*co-u*si)*proj/d,horizon-(z-eye)*proj/d]});
   const n=f.normals?f.normals[0]:null,color=tint(f.color,n?.82+.24*n[2]:f.light*.95);
   ctx.fillStyle=ctx.strokeStyle=color;ctx.lineWidth=.6;ctx.beginPath();ctx.moveTo(...pts[0]);for(let i=1;i<pts.length;i++)ctx.lineTo(...pts[i]);ctx.closePath();ctx.fill();ctx.stroke();
  }
 }

 // A continuous sky in world bearings, shared by the GPU and Canvas renderers.
 function sky(ctx,W,H,horizon,proj,s){
  const day=s.daylight??1,dusk=s.dusk??0,t=s.time||0;
  function color(n,d,g){
   return 'rgb('+n.map((c,i)=>Math.round((c+(d[i]-c)*day)*(1-dusk)+g[i]*dusk)).join(',')+')';
  }
  const h=Math.max(2,horizon+2),g=ctx.createLinearGradient(0,0,0,h);
  g.addColorStop(0,color([10,14,42],[34,127,190],[81,75,151]));
  g.addColorStop(.43,color([21,34,72],[79,179,222],[219,111,137]));
  g.addColorStop(.8,color([48,60,101],[151,223,236],[255,166,97]));
  g.addColorStop(1,color([83,80,127],[255,241,207],[255,224,142]));
  ctx.save();
  // Fill the gap below the sky when distant ground is past the far clipping plane.
  ctx.fillStyle=color([28,47,80],[164,193,201],[202,146,137]);ctx.fillRect(0,0,W,H);
  ctx.fillStyle=g;ctx.fillRect(0,0,W,h);ctx.beginPath();ctx.rect(0,0,W,h);ctx.clip();
  const project=a=>{const delta=a-s.yaw;return Math.cos(delta)>.08?W*.5+Math.tan(delta)*proj:-W*2};
  if(day<.44){
   ctx.globalAlpha=Math.max(0,1-day*2.3)*(1-dusk);ctx.fillStyle='#ffece0';
   for(let i=0;i<320;i++){
    const x=project(i*2.39996),y=horizon-noise(i,14)*H*.82;
    if(x>0&&x<W)ctx.fillRect(x,y,i%7?1:1.75,i%7?1:1.75);
   }
   ctx.globalAlpha=1;
  }
  const moon=day<.15&&dusk<.35,sunX=project(s.sunYaw??-.88);
  const sunY=horizon-H*(moon?.25:.14+.19*day-.075*dusk);
  const rad=Math.max(5,Math.min(W,H)*(s.intro?.103:moon?.029:.034+dusk*.022));
  if(sunX>-H*.6&&sunX<W+H*.6){
   const halo=ctx.createRadialGradient(sunX,sunY,rad*.5,sunX,sunY,rad*5);
   halo.addColorStop(0,moon?'#b6dafe6b':'#ffebaed9');halo.addColorStop(.4,moon?'#8aa5ff1c':'#ffb67850');halo.addColorStop(1,'#ffb88300');
   ctx.fillStyle=halo;ctx.fillRect(0,0,W,h);ctx.fillStyle=moon?'#dfedff':'#fff4be';ctx.beginPath();ctx.arc(sunX,sunY,rad,0,Math.PI*2);ctx.fill();
  }
  // Wispy, layered clouds; no randomly changing pixels when the camera turns.
  for(let i=0;i<32;i++){
   const x=project(i*2.39996+t*.0015),y=horizon-(.07+noise(4,i)*.41)*H,r=(.038+.13*noise(i,9))*W;
   if(x< -r*2||x>W+r*2)continue;
   ctx.fillStyle=color([93,105,159],[255,252,238],[255,212,159]);ctx.globalAlpha=.12+.22*noise(i,8);
   ctx.beginPath();ctx.moveTo(x-r,y);
   ctx.bezierCurveTo(x-r*.55,y-H*.021,x-r*.28,y-H*.007,x,y-H*.034);
   ctx.bezierCurveTo(x+r*.16,y-H*.047,x+r*.23,y-H*.01,x+r,y-H*.006);
   ctx.quadraticCurveTo(x+r*.22,y+H*.002,x-r,y);ctx.fill();
  }
  ctx.globalAlpha=1;
  for(let j=0;j<2;j++){
   ctx.beginPath();ctx.moveTo(0,h);
   for(let x=0;x<W+9;x+=8){
    const a=s.yaw+Math.atan((x-W/2)/proj);
    const y=horizon-H*(.044+.022*Math.sin(a*7+j)+.013*Math.sin(a*21+4*j)+.007*Math.cos(a*66)+.004*Math.sin(a*139))*(j?.61:1);
    ctx.lineTo(x,y);
   }
   ctx.lineTo(W,h);ctx.closePath();ctx.fillStyle=j?color([22,32,63],[103,158,180],[115,90,132]):color([36,47,83],[141,183,199],[185,110,125]);ctx.fill();
  }
  // Three distant clusters stay fixed to world bearings when turning.
  for(const bearing of [-1.6,-2.8,1.8]){
   ctx.fillStyle=color([22,32,58],[127,166,182],[133,98,133]);
   for(let j=0;j<28;j++){
    const x=project(bearing+(j-14)*.017),w=proj*(.009+.013*noise(j,6));
    if(x< -w||x>W)continue;
    const bh=proj*(.01+.095*noise(j,bearing)*(1-Math.abs(j-14)/20));
    ctx.fillRect(x,h-bh,w,bh+1);
    if(j%5===1)ctx.fillRect(x+w*.18,h-bh-w*.4,w*.62,w*.5);
    if(day<.42){
     ctx.fillStyle='#ffdc8c91';
     for(let k=1;k<7;k++)if(noise(k,j)>.6)ctx.fillRect(x+w*.27,h-bh*k/8,Math.max(1,w*.26),1);
     ctx.fillStyle=color([22,32,58],[127,166,182],[133,98,133]);
    }
   }
  }
  ctx.restore();
 }
 function render(ctx,W,H,dpr,s){
  ctx.setTransform(dpr,0,0,dpr,0,0);const horizon=H*(.44+(s.pitch||0)),proj=s.fov?W/(2*Math.tan(s.fov*Math.PI/360)):W*.66,eye=s.eye??22,yaw=s.yaw;
  const drawn=!!root.CityGPU&&root.CityGPU.draw(ctx,W,H,dpr,s);
  if(!drawn){
  if(typeof document!=='undefined'&&document.documentElement)document.documentElement.dataset.renderer='canvas';
  if(s.inside){ctx.fillStyle='#415562';ctx.fillRect(0,0,W,H)}else sky(ctx,W,H,horizon,proj,s);
  const fx=Math.cos(yaw),fy=Math.sin(yaw);const {z,step,cols,wallTops}=renderScene(ctx,W,H,s,horizon,proj,eye);
  const sprites=s.sprites.map(p=>{const dx=p.x-s.x,dy=p.y-s.y;return{p,depth:dx*fx+dy*fy,side:-dx*fy+dy*fx}}).filter(o=>o.depth>4&&o.depth<1100).sort((a,b)=>b.depth-a.depth);
  for(const o of sprites){const p=o.p,d=o.depth,k=proj/d,sx=W/2+o.side*k,ground=horizon+eye*k;
   const mesh=p.kind==='car'||p.kind==='person'||p.kind==='lamp',radius=p.kind==='car'?(p.vehicleType==='helicopter'?100:30):p.kind==='person'?(p.down?19:10):p.kind==='palm'?26*(p.crown||1)+Math.hypot(p.leanX||0,p.leanY||0):p.kind==='estate'?19:9;
   const w=Math.min(W*2,2*radius*proj/Math.max(4,d-radius)),h=(p.kind==='car'?24:35)*k;
   if(sx+w<0||sx-w>W||w<2)continue;ctx.save();ctx.beginPath();
   let visibleColumns=0;for(let i=Math.max(0,Math.floor((sx-w/2)/step));i<Math.min(cols,Math.ceil((sx+w/2)/step));i++)if(d-Math.min(radius,5)<z[i]+2){ctx.rect(i*step,0,step+1,H);visibleColumns++}else if((p.altitude||0)>10&&wallTops[i]>0){ctx.rect(i*step,0,step+1,Math.min(H,wallTops[i]));visibleColumns++}if(!visibleColumns){ctx.restore();continue}ctx.clip();
   if(mesh){
    // Ground-contact shadow projected at the object's true location.
    ctx.save();ctx.translate(sx,ground);ctx.scale(k,k);ctx.fillStyle='#13252d18';ctx.beginPath();ctx.ellipse(0,0,p.kind==='car'?23:7,p.kind==='car'?10:3.5,0,0,Math.PI*2);ctx.fill();ctx.fillStyle='#13252d35';ctx.beginPath();ctx.ellipse(0,0,p.kind==='car'?18:5,p.kind==='car'?7:2.7,0,0,Math.PI*2);ctx.fill();ctx.restore();
    if(p.depth){
     ctx.save();ctx.beginPath();ctx.rect(0,0,W,ground);ctx.clip();
     drawMesh(ctx,p,s,W,horizon,proj,eye,d);ctx.restore();
     ctx.strokeStyle='#c2fbf4aa';ctx.beginPath();ctx.ellipse(sx,ground,k*(8+Math.sin(4*s.time)),k*1.6,0,0,Math.PI*2);ctx.stroke();
    }else drawMesh(ctx,p,s,W,horizon,proj,eye,d);
    if(p.remote||p.angry){ctx.save();ctx.translate(sx,ground);ctx.scale(k,k);
     if(p.remote){ctx.font='bold 6px Arial';ctx.textAlign='center';ctx.fillStyle='#132630dd';ctx.fillRect(-21,-33,42,8);ctx.fillStyle='#fff4d9';ctx.fillText(p.name,0,-27.2,40)}
     if(p.angry){ctx.fillStyle='#182a31';ctx.fillRect(-8,-31,16,2);ctx.fillStyle='#ffb18e';ctx.fillRect(-8,-31,16*Math.max(0,p.hp)/100,2)}ctx.restore()}
    ctx.restore();continue;
   }
   ctx.translate(sx,ground);ctx.scale(k,k);
   if(p.kind==='palm'){
    const bend=-(p.leanX||0)*fy+(p.leanY||0)*fx;
    ctx.strokeStyle='#7d6044';ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(0,0);
    const H=palmHeight(p);ctx.quadraticCurveTo(bend*.35,-H/2,bend,-H);ctx.stroke();ctx.translate(bend,-H);ctx.scale(p.crown||1,1);ctx.translate(-2,49);
    for(let j=0;j<7;j++){const a=j*Math.PI*2/7,dx=Math.cos(a)*23,dy=Math.sin(a)*8;ctx.fillStyle=j%2?'#427f59':'#60a96a';ctx.beginPath();ctx.moveTo(2,-48);ctx.quadraticCurveTo(dx*.8,-59+dy,dx,-40+dy);ctx.quadraticCurveTo(dx*.5,-45+dy,2,-48);ctx.fill()}}
   else if(p.kind==='estate'){ctx.fillStyle=p.owned?'#71e6a8':'#ffe0a6';ctx.fillRect(-6,-18,12,12);ctx.fillStyle='#172c32';ctx.font='bold 9px Arial';ctx.textAlign='center';ctx.fillText('H',0,-9)}
   else if(p.kind==='tree'){ctx.strokeStyle='#77654d';ctx.lineWidth=5;ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(0,-29);ctx.lineTo(-7,-39);ctx.moveTo(0,-24);ctx.lineTo(8,-38);ctx.stroke();for(const [x,y,r,c] of [[0,-37,19,'#365e48'],[-11,-40,13,'#477552'],[10,-43,14,'#5d875a'],[-3,-51,14,'#6c935e'],[-9,-53,7,'#829f69']]){ctx.fillStyle=c;ctx.beginPath();ctx.ellipse(x,y,r,r*.86,0,0,Math.PI*2);ctx.fill()}}else if(p.kind==='lamp'){ctx.fillStyle='#657f86';ctx.fillRect(-1.5,-50,3,50);ctx.fillRect(-2,-53,15,3);ctx.fillStyle='#eef1d9';ctx.fillRect(6,-51,9,4)}else if(p.kind==='pickup'){ctx.fillStyle='#b8ffc8';ctx.fillRect(-7,-16,14,14);ctx.fillStyle='#173e2c';ctx.font='bold 11px Arial';ctx.textAlign='center';ctx.fillText('$',0,-5)}
   ctx.restore();
  }
  if(!s.inside&&((s.daylight??1)<1||s.dusk)){
   ctx.save();ctx.globalAlpha=(1-(s.daylight??1))*.49;ctx.fillStyle='#0c1650';ctx.fillRect(0,0,W,H);
   ctx.globalAlpha=(s.dusk||0)*.18;ctx.fillStyle='#ff8844';ctx.fillRect(0,0,W,H);ctx.restore();
  }
  }
  if(s.chase){/* external camera: no dashboard */}else if(s.driving){ctx.fillStyle='#101e2a';ctx.beginPath();ctx.moveTo(0,H);ctx.lineTo(W*.10,H*.85);ctx.quadraticCurveTo(W*.5,H*.77,W*.9,H*.85);ctx.lineTo(W,H);ctx.closePath();ctx.fill();ctx.strokeStyle='#657777';ctx.lineWidth=7;ctx.beginPath();ctx.arc(W*.39,H*1.03,H*.18,Math.PI,Math.PI*2);ctx.stroke();ctx.fillStyle='#93c5b5';ctx.font='14px monospace';ctx.textAlign='center';ctx.fillText(Math.round(Math.abs(s.speed)*.72)+' km/h',W*.58,H*.90)}else if(!drawn)drawHeld(ctx,W,H,s);

 }
 // One figure on its own, for the skin editor. False when there is no 3D graphics.
 function portrait(ctx,w,h,p){
  return !!root.CityGPU&&root.CityGPU.draw(ctx,w,h,2,{x:0,y:0,yaw:0,eye:12.2,pitch:.06,fov:25,time:0,inside:true,portrait:true,chase:true,driving:false,speed:0,daylight:1,dusk:0,detail:1,boxes:[],gardens:[],pools:[],routePoints:[],sprites:[{...p,altitude:0}]});
 }
 // One business per building. Its signs outside and its room inside both come from
 // here, so they always belong together. room is the number used by furnishRoom.
 const shops=[
  {sign:['MARINA','COASTAL   KITCHEN','#10424d','#ffe3ad'],name:'Restaurant Marina',room:8},
  {sign:['LIDO','HOTEL   &   SUITES','#852b36','#ffdeb1'],name:'Hotel Lido',room:9},
  {sign:['OCEAN  CLUB','SOUTH   BEACH','#233853','#98eced'],name:'Ocean Club',room:10},
  {sign:['PALMA','COFFEE   ROASTERS','#1b483d','#fff3d4'],name:'Café Palma',room:1},
  {sign:['RIVIERA','RECORDS   &   BOOKS','#e6b45e','#37242a'],name:'Riviera Bücher & Platten',room:11},
  {sign:['VISTA','OPTICAL','#f5ebd7','#1b3544'],name:'Optiker Vista',room:12},
  {sign:['24 / 7','CORNER   MARKET','#ab412e','#fff6c1'],name:'24/7 Markt',room:3},
  {sign:['CIELO','GELATERIA','#226373','#fff6d8'],name:'Eisdiele Cielo',room:13},
  {sign:['NEON  BANK','ANNO   1926','#d9d1c0','#4a3b22'],name:'Neon Bank',room:4},
  {sign:['FORMA','FITNESS   CLUB','#20282c','#8fe3c4'],name:'Forma Fitness',room:5},
  {sign:['SALUS','MEDICAL   PRACTICE','#eef5f2','#1f6f6d'],name:'Arztpraxis Salus',room:6},
  {sign:['TORQUE','AUTO   SERVICE','#23313a','#f2b33d'],name:'Werkstatt Torque',room:7},
  {sign:['ATLAS','ARCHITECTS','#3b4a52','#f3efe4'],name:'Büro Atlas',room:4},
  // Names on landmarks without a room of their own.
  {sign:['HAUPTBAHNHOF','KÖLN   HBF','#1f3a70','#ffffff'],name:'Hauptbahnhof',room:4},
  {sign:['MUSICAL DOME','KÖLN   AM   RHEIN','#14245a','#ffe9a6'],name:'Musical Dome',room:10},
  // Bad Lippspringe, in the order of the trades in lippspringe-data.js. All names are made up.
  {sign:['BÄCKEREI','BROT   &   KAFFEE','#7a4a26','#ffeecb'],name:'Bäckerei',room:1},
  {sign:['GASTHAUS','KÜCHE   AM   KURPARK','#27493a','#ffe6ae'],name:'Gasthaus',room:8},
  {sign:['FRISEUR','HAAR   &   BART','#23272c','#f0c9b4'],name:'Friseur',room:12},
  {sign:['MARKT','LEBENSMITTEL','#b5382c','#fff3cf'],name:'Lebensmittelmarkt',room:3},
  {sign:['APOTHEKE','GESUNDHEIT','#f6f4ee','#c1272d'],name:'Apotheke',room:6},
  {sign:['OPTIK','BRILLEN   &   LINSEN','#eef3f4','#1d4b63'],name:'Optiker',room:12},
  {sign:['MODE','KLEIDUNG','#3a3244','#f3dfe9'],name:'Modegeschäft',room:11},
  {sign:['BLUMEN','STRÄUSSE   &   PFLANZEN','#34663c','#fbe6ef'],name:'Blumenladen',room:3},
  {sign:['JUWELIER','UHREN   &   SCHMUCK','#161a22','#e9cf8d'],name:'Juwelier',room:12},
  {sign:['BANK','IM   KURORT','#20496b','#f3f6f8'],name:'Bank',room:4},
  {sign:['BÜCHER','LESEN   &   SCHENKEN','#e5c069','#3a2a1c'],name:'Buchladen',room:11},
  {sign:['ZWEIRAD','WERKSTATT','#2a3b45','#f4b942'],name:'Zweirad-Werkstatt',room:7},
  {sign:['KURHOTEL','ZIMMER   FREI','#6d2530','#ffe2b8'],name:'Kurhotel',room:9},
  {sign:['FITNESS','TRAINING','#1f262b','#9fe7c9'],name:'Fitnessstudio',room:5},
  {sign:['RATHAUS','BAD   LIPPSPRINGE','#efe9db','#2a3c33'],name:'Rathaus',room:4},
  {sign:['KONGRESSHAUS','BAD   LIPPSPRINGE','#1f3c4c','#e8f1f2'],name:'Kongresshaus',room:10},
  {sign:['PRINZENPALAIS','IM   KURPARK','#efe3c4','#4b3424'],name:'Prinzenpalais',room:9}
 ];
 // What suits the kind of house: no garage below a tower, no hotel in an office.
 const trades={tower:[1,2,3,6,0,10,12],office:[12,5,9,10,3,6,4],brick:[11,4,2,7,9,6,3],terrace:[7,3,4,0,5,6,1],altstadt:[3,7,4,5,0,6,1]},called={HOTEL:1,MOTEL:1,CAFE:3,'24/7':6};
 // The number of the shop in a building, or -1 for homes and everything without one.
 function shopOf(b){
  if(b.town)return root.Lippe3D?root.Lippe3D.signOf(b.town):-1;
  if(b.bank)return 8;
  if(b.plain||b.villa||b.property||!trades[b.style]||(b.height||95)<65||b.x%360!==78&&b.y%360!==78&&!b.sign)return -1;
  return called[b.sign]??trades[b.style][(Math.imul(Math.round(b.x)*31+Math.round(b.y)*17,2654435761)>>>12)%7];
 }
 // Room and name behind the door of a building.
 function insideOf(b){
  const k=shopOf(b);if(k>=0)return {room:shops[k].room,name:shops[k].name};
  if(b.style==='office')return {room:4,name:'Büro'};
  return b.villa||b.style==='cottage'||b.style==='modern'||Math.round(b.x+b.y)%2?{room:0,name:'Wohnzimmer'}:{room:2,name:'Wohnung'};
 }
 const api={shops,shopOf,insideOf,portrait,gunSpecs,ridePlan,propMesh,defaultLook:{shirt:'#8ec6b3',skin:'#d7aa82',hair:'#45372e',pants:'#283e55',shoes:'#172a36'},solveLimb,stepTarget,gait,gaitPhase,footPitch,outfit,noise,sky,lampMesh,palmHeight,streetPlan,streetPosts,kerbHeight,PERSON,drawHeld,viewModel,rayBox,render,projectedMesh,carMesh,personMesh,transportMesh,clipNear,clipSceneNear};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.City3D=api;
})(typeof window==='undefined'?globalThis:window);
