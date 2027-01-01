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
   cabin:{rb:-22,rt:-17.5,ft:3,fb:12.5,roof:23.4,wt:8.5},windows:[[[.07,.12],[.44,.12],[.44,.84],[.11,.84]],[[.48,.12],[.95,.12],[.93,.84],[.48,.84]]],doors:[8.8,-4.6]}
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
 function carDetails(out,S,color,detail,model,p){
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
  if(model!=='sport')for(let i=1;i<=(high?6:0);i++)patch(out,(u,v)=>S.glassPoint(false,u,v,.06),spread(-.82,.82,4),[.12+i*.1,.13+i*.1],'#333f45',()=>[-1,0,0]);
  else for(let i=0;i<4;i++)patch(out,(u,v)=>S.glassPoint(false,u,v,.3),spread(-.78,.78,4),[.16+i*.19,.27+i*.19],'#1a242a',()=>[-.5,0,1]);
  patch(out,(u,v)=>S.glassPoint(false,u,v,.12),[-.22,.22],[.87,.915],red,()=>[-1,0,0]);
  if(model==='suv'||model==='compact')bodyPart(out,S.glassPoint(false,-.05,.05,.25),S.glassPoint(false,.5,.16,.25),[.14,.14],[.08,.08],'#10191e',false);
  const crest=(e,z)=>{disc(e,0,z,.62,metal,.08);disc(e,0,z,.42,'#152633',.13)};
  crest(1,({sedan:9.05,sport:6.6,suv:12,compact:9.2})[model]);crest(-1,({sedan:10.6,sport:10.4,suv:12.3,compact:12.2})[model]);
  if(model!=='sport')bar(-1,-3.6,3.6,plate+2.15,.35,model==='suv'?'#232c30':metal,.12);
  if(model==='sedan'||model==='compact')for(const s of model==='sedan'?[-1,1]:[1]){disc(-1,s*6.4,S.lo+.7,.62,metal,.2);disc(-1,s*6.4,S.lo+.7,.42,'#0e1418',.26)}
 }
 function wheels(out,detail,model){
  const high=detail==='high',z=WHEEL,r=WHEEL,n=high?40:detail?16:8,dish=({sport:3.6,suv:3.05,compact:3.05})[model]||3.3;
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
 }
 const carShape={sport:[1.06,1.03,1.06],suv:[1.1,1.08,1.1],compact:[.83,.9,.83]};
 function carMesh(p,detail){
  const color=p.color||'#a6f5c5',key=color+':'+!!p.police+':'+!!p.taxi+':'+detail+':'+(p.model||'sedan');
  if(carMeshes.has(key))return carMeshes.get(key);
  const model=bodies[p.model]?p.model:'sedan',out=[],S=carSurface(model),roof=S.body.cabin.roof;
  coachwork(out,S,color,detail);greenhouse(out,S,color,detail);
  // The canvas fallback sorts whole faces by distance. Parts lying on the sheet
  // metal carry a small bias in drawing order, so they stay in front of it.
  const skin=out.length;carDetails(out,S,color,detail,model,p);wheels(out,detail,model);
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
 function bodyPart(out,from,to,r1,r2,color,detail=true){
  // Connect two circular cross sections along the actual limb axis.
  const dx=to[0]-from[0],dy=to[1]-from[1],dz=to[2]-from[2],len=Math.hypot(dx,dy,dz)||1;
  let ux=dz/len,uy=0,uz=-dx/len;let ul=Math.hypot(ux,uz);if(ul<.001){ux=1;uz=0;ul=1}ux/=ul;uz/=ul;
  const vx=dy/len*uz-dz/len*uy,vy=dz/len*ux-dx/len*uz,vz=dx/len*uy-dy/len*ux;
  const n=detail?12:4,ring=(p,r)=>Array.from({length:n},(_,i)=>{const a=(i+.5)*Math.PI*2/n,c=Math.cos(a)*r[0],s=Math.sin(a)*r[1];return[p[0]+ux*c+vx*s,p[1]+uy*c+vy*s,p[2]+uz*c+vz*s]});
  const a=ring(from,r1),b=ring(to,r2);face(out,a,color,.80);face(out,b,color,1.08);
  const na=a.map(p=>unit(p.map((v,i)=>(v-from[i])))),nb=b.map(p=>unit(p.map((v,i)=>(v-to[i]))));
  for(let i=0;i<n;i++){const j=(i+1)%n;face(out,[a[i],a[j],b[j],b[i]],color,.92,[na[i],na[j],nb[j],nb[i]])}
 }
 const spherePatches=new Map();
 function ellipsoid(out,center,radii,color,detail=true,minLatitude=-Math.PI/2){
  const n=detail?12:7,rows=detail?6:4,key=n+':'+rows+':'+minLatitude;
  if(!spherePatches.has(key)){const patches=[];for(let j=0;j<rows;j++){const a=minLatitude+(Math.PI/2-minLatitude)*j/rows,b=minLatitude+(Math.PI/2-minLatitude)*(j+1)/rows;for(let i=0;i<n;i++){const u=i*Math.PI*2/n,v=(i+1)*Math.PI*2/n;patches.push([[Math.cos(u)*Math.cos(a),Math.sin(u)*Math.cos(a),Math.sin(a)],[Math.cos(v)*Math.cos(a),Math.sin(v)*Math.cos(a),Math.sin(a)],[Math.cos(v)*Math.cos(b),Math.sin(v)*Math.cos(b),Math.sin(b)],[Math.cos(u)*Math.cos(b),Math.sin(u)*Math.cos(b),Math.sin(b)]])}}spherePatches.set(key,patches)}
  for(const pts of spherePatches.get(key))face(out,pts.map(p=>p.map((v,i)=>center[i]+v*radii[i])),color,.94,pts.map(p=>unit(p.map((v,i)=>v/radii[i]))));
 }
 const headMeshes=new Map();
 function headMesh(skin,hair,detail,style){
  const key=skin+hair+detail+style;
  if(headMeshes.has(key))return headMeshes.get(key);
  if(headMeshes.size>100)headMeshes.clear();
  const head=[],n=detail?20:7;
  // Oval sections from the chin through jaw, cheekbones and crown.
  function ring(x,z,rx,ry,tilt=0,part=0){
   return Array.from({length:n},(_,i)=>{
    const a=2*Math.PI*i/n,c=Math.cos(a),s=Math.sin(a);
    return [x+rx*c,ry*s,z+tilt*c+part*s];
   });
  }
  function shell(rows,color){
   for(let j=1;j<rows.length;j++)for(let i=0;i<n;i++){
    const k=(i+1)%n,a=rows[j-1],b=rows[j],pts=[a[i],a[k],b[k],b[i]];
    face(head,pts,color,1,pts.map(([x,y,z])=>unit([x,y*1.18,(z-30.8)*.63])));
   }
   face(head,rows[0],color,.82);face(head,rows[rows.length-1],color,1.08);
  }
  shell([ring(.73,27.7,1.32,1.23,-.25),ring(.24,28.7,2.1,1.84),ring(0,30.4,2.54,2.18),ring(-.12,32,2.48,2.16),ring(-.18,33.15,1.97,1.88)],skin);
  const height=[.22,.58,.08,.42,.3,.12,.34][style];
  shell([ring(-.13,30.75,2.65,2.26,1.72,style===1?.46:0),ring(-.22,32.45,2.63,2.34,.4),ring(-.22,33.68+height,2.04,1.92,.1),ring(-.25,34.06+height,1.09,1.08)],hair);
  if(detail){
   for(const side of [-1,1]){
    ellipsoid(head,[-.28,side*2.15,30.1],[.48,.3,.76],skin,false);
    face(head,[[2.48,side*.47,30.62],[2.46,side*.66,30.86],[2.36,side*.98,30.93],[2.1,side*1.37,30.68],[2.34,side*1.02,30.42],[2.46,side*.68,30.44]],'#f3eee6');
    bodyPart(head,[2.46,side*.5,30.71],[2.09,side*1.34,30.76],[.04,.05],[.055,.065],hair,false);
    face(head,Array.from({length:10},(_,i)=>[2.475-.03*Math.cos(i*Math.PI/5),side*.9+.2*Math.cos(i*Math.PI/5),30.67+.22*Math.sin(i*Math.PI/5)]),'#3a2a20');face(head,[[2.5,side*.84,30.72],[2.5,side*.93,30.72],[2.5,side*.93,30.81],[2.5,side*.84,30.81]],'#ffffff');
    bodyPart(head,[2.46,0,28.98],[2.2,side*.68,29.1],[.1,.13],[.045,.05],'#a5614f',false);
    if(style===2)bodyPart(head,[1.95,side*1.45,29.45],[1.55,side*.58,27.56],[.28,.32],[.56,.52],hair,false);
    if(style===1)ellipsoid(head,[-1.28,side*1.62,30.75],[1.37,.91,2.4],hair,false);
    bodyPart(head,[2.45,side*.48,31.22],[2.05,side*1.46,31.13],[.1,.12],[.08,.09],hair,false);
   }
   bodyPart(head,[2.43,0,30.85],[2.8,0,29.74],[.13,.14],[.32,.37],skin,false);
   if(style===2)ellipsoid(head,[1.42,0,27.86],[.8,1.29,.68],hair,false);
   if(style===4||style===6){
    // Shoulder-length hair or a ponytail, kept behind the face.
    ellipsoid(head,[-1.05,0,31.2],[1.95,2.42,2.7],hair,true);
    if(style===4){for(const side of [-1,1])bodyPart(head,[-.7,side*1.95,31.4],[-.85,side*2.05,26.6],[1.15,.62],[.78,.42],hair,false);bodyPart(head,[-1.7,0,31],[-1.95,0,25.9],[1.1,1.9],[.55,1.7],hair,false)}
    else{ellipsoid(head,[-2.75,0,32.2],[.8,.8,.8],hair,false);bodyPart(head,[-2.9,0,32.2],[-3.5,0,27.3],[.78,.82],[.3,.34],hair,false)}
   }
   if(style===5){
    const cap=['#9b3038','#2c4a6d','#e6e2d6'][(hair.charCodeAt(1)+skin.charCodeAt(3))%3];
    ellipsoid(head,[-.2,0,32.2],[2.94,2.68,2.3],cap,true,-.02);
    bodyPart(head,[1.6,0,32.45],[4.5,0,32.05],[.17,2],[.1,1.45],cap,true);
   }
   if(style===0)ellipsoid(head,[1.15,-.48,33.27],[1.62,1.85,1.04],hair,false);
   if(style===3)ellipsoid(head,[-2.65,0,32.7],[1.14,1.32,1.23],hair,false);
  }
  headMeshes.set(key,head);return head;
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
 function stepTarget(p,side,t,pace,airborne){
  const forward=p.stepForward??1,lateral=p.stepSide||0;
  const phase=((t/(2*Math.PI)+(side===1?0:.5))%1+1)%1;
  // The supporting foot moves back with the ground. The other foot swings
  // forward along a smooth arc with zero vertical speed at contact.
  const u=Math.max(0,phase*2-1),swing=u*u*(3-2*u);
  const travel=airborne?side*2.7:pace*(phase<.5?1-phase*4:2*swing-1);
  const up=airborne?(side===1?4.1:1.55):Math.sin(Math.PI*u)**2*pace*.54;
  return [travel*forward,side*1.98+travel*lateral*.36,2+up];
 }
 // Breaststroke in the same forward/right/up basis as the walking rig.
 // At rest the hips drop under the shoulders and the hands scull on the surface.
 function swimmerMesh(p,time,detail,shirt,skin,hair,pants,variant,moving){
  const out=[],t=time*(moving?5.2:2.5),stroke=Math.cos(t),sweep=Math.sin(t);
  const rise=(moving?.54:.27)*sweep,neck=[.6,0,1.22+rise],hip=[moving?-8:-2,0,moving?-2.8:-8];
  bodyPart(out,hip,[-1.2,0,rise-.2],[1.84,2.52],[2,3.54],shirt,detail);
  bodyPart(out,[-1.2,0,rise-.2],neck,[2,3.54],[1.16,1.46],shirt,detail);
  bodyPart(out,neck,[1.3,0,rise+2.7],[1.12,1.23],[.98,1.05],skin,detail);
  for(const f of headMesh(skin,hair,detail,p.appearance?0:variant)){
   out.push({...f,pts:f.pts.map(([x,y,z])=>[1.45+x*.72,y*.72,3.73+rise+(z-31)*.72])});
  }
  for(const k of [-1,1]){
   const shoulder=[-1.1,k*2.99,.53+rise];
   const reach=moving?[4.4+3.45*stroke,k*(4.42-2.65*stroke+2.9*sweep),-.09+.55*stroke+.4*sweep]:
     [1.4+1.6*stroke,k*(8.1+1.15*sweep),-.29+.52*sweep];
   const {joint,tip}=solveLimb(shoulder,reach,[-.6,k,-.32],4.22,4.14);
   bodyPart(out,shoulder,joint,[1.26,1.15],[.94,.96],shirt,detail);
   bodyPart(out,joint,tip,[.95,.9],[.62,.55],skin,detail);
   ellipsoid(out,tip,[1.14,.72,.44],skin,false);
   const leg=[hip[0],k*1.35,hip[2]],kick=.5+.5*Math.cos(t-1.35);
   const foot=moving?[-16.1+4*kick,k*(1.46+kick*2.85),-3.1-1.6*kick]:[-3+1.2*k*stroke,k*2.6,-15.5];
   const knee=solveLimb(leg,foot,[1,k,-1],4.6,4.4);
   bodyPart(out,leg,knee.joint,[1.37,1.26],[1,.93],pants,false);
   bodyPart(out,knee.joint,knee.tip,[1,.92],[.7,.73],pants,false);
  }
  return out;
 }
 // One continuous, smoothly shaded surface from a list of oval cross sections.
 function loft(out,rows,color,n){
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
 function personMesh(p,time,detail){
  const gun=p.heldWeapon&&!p.heldWeapon.melee&&!p.down?p.heldWeapon:null;
  const kick=p.firing?1.1:0;
  const out=[],shirt=p.officer?'#30465c':p.appearance?.shirt||p.color||'#6cb0aa';const variant=Array.from(p.color||'default').reduce((n,c)=>n+c.charCodeAt(0),0)%4,fit=Number.isFinite(p.look)&&!p.appearance&&!p.officer?outfit(p.look):null,pants=p.appearance?.pants||fit?.pants||['#283e55','#494943','#3e4850','#2f343d'][variant],skin=p.appearance?.skin||fit?.skin||['#d7aa82','#b58061','#e2bfa2','#875f48'][variant],hair=p.appearance?.hair||fit?.hair||['#45372e','#282a2b','#665042','#302c2a'][variant],woman=!!fit?.woman,coat=fit?.jacket||shirt;
  const moving=typeof p.walking==='boolean'?p.walking:!p.down&&!p.remote;
  if(p.swimming&&!p.down)return swimmerMesh(p,time,detail,shirt,skin,hair,pants,variant,p.paddling??moving);
  const x0=p.x||0,y0=p.y||0,run=p.own||p.angry||p.fleeUntil>time;
  const t=p.stepPhase??(time*(run?10.7:6.25)+(x0+y0)*.016),pace=moving?(run?4.7:3.1):0;
  const build=fit?fit.build:p.appearance||p.officer?1:[.89,1.08,1.04,.93][variant];
  const shoulders=3.75*build;
  const stride=moving?Math.cos(t):0;
  const breath=p.down?0:Math.sin(time*2.35+x0*.18)*.14;
  const airborne=(p.jumping??((p.altitude||0)>1))&&!p.down&&!p.officer;
  const gesture=!moving&&!gun&&!p.down&&p.speechUntil>time;
  const nod=gesture?Math.sin(7*time)*.11:0;
  const look=gun||p.down||p.officer?0:(gesture?.12:moving?.06:.23)*Math.sin(time*1.65+y0*.31);
  const c=Math.cos(look),sn=Math.sin(look);
  const waist=woman?.84:1,hips=woman?1.06:1;
  // Hips, belly, ribcage, sloping shoulders and collar form a single body.
  loft(out,[[11.6,0,1.5,2.35*build*hips],[12.4,0,2.15,3.1*build*hips],[13.6,0,2.32,3.3*build*hips],[14.3,0,2.28,3.18*build*hips]],pants,detail?16:6);
  loft(out,[[13.7,0,2.42,3.38*build*hips],[14.8,0,2.36,3.22*build*hips*(woman?.97:1)],[16.8,.04,2.16*waist**.5,3.02*build*waist],[19.2,.14,2.46,3.36*build*(woman?.93:1)],
   [21.2,woman?.36:.2,woman?2.86:2.7,3.68*build],[22.9,.1,2.52,3.86*build],[24.1,-.04,2.12,3.42*build],[24.95,-.1,1.66,2.42*build],[25.7,-.08,1.28,1.5]],coat,detail?16:6);
  loft(out,[[13.3,0,2.56,3.52*build*hips],[14.05,0,2.54,3.5*build*hips]],'#343a3d',detail?16:6);
  bodyPart(out,[-.12,0,25.1],[-.02,0,28.7],[1.14,1.22],[1.02,1.06],skin,detail);
  if(fit?.skirt)loft(out,[[7.4,.35,4.3,4.3],[10.4,.2,3.5,3.95],[12.6,.05,2.8,3.7*build*hips],[14.1,0,2.6,3.56*build*hips]],fit.jacket?pants:shirt,detail?16:6);
  if(fit?.jacket&&detail){
   // Open jacket: the shirt shows between the lapels.
   const bust=woman?.36:0,line=[[14.1,2.62],[16.8,2.34],[19.2,2.74],[21.2,3.02+bust],[22.9,2.76],[24.3,2.3]];
   for(let j=1;j<line.length;j++){
    const [z,x]=line[j-1],[Z,X]=line[j];
    face(out,[[x,-1,z],[x,1,z],[X,1,Z],[X,-1,Z]],shirt,1.02);
    for(const side of [-1,1])face(out,[[x+.05,side*.9,z],[x-.12,side*(1.5+(j>2?.5:0)),z],[X-.12,side*(j>1?2:1.5),Z],[X+.05,side*.9,Z]],coat,.76);
   }
  }
  const portrait=headMesh(skin,hair,detail,fit?fit.style:p.appearance||p.officer?0:variant);
  for(const f of portrait)out.push({...f});
  if(p.officer){
   bodyPart(out,[-.2,0,32.96],[-.48,0,35.35],[3.17,3.04],[2.84,2.88],'#263f59',detail);
   bodyPart(out,[2.1,0,32.88],[2.1,0,33.23],[2.78,2.73],[2.75,2.72],'#142835',detail);
   boxMesh(out,2.55,0,33.49,.42,1.14,1.23,'#e1c88c');
   boxMesh(out,2.5,-2,23,.4,1.3,1.6,'#e1c88c');
  }
  if(detail){
   if(!p.officer&&!p.appearance&&(fit?noise(p.look,5.5)>.76:variant===2)){
    for(const side of [-1,1]){
     face(out,[[2.71,side*.18,31.12],[2.08,side*1.93,31.04],[2.17,side*1.77,30.23],[2.57,side*.65,30.08],[2.71,side*.23,30.47]],'#152938');
     face(out,[[2.73,side*.23,31.12],[2.11,side*1.88,31.04],[2.24,side*1.58,30.87],[2.73,side*.23,30.98]],'#73b9cd');
    }
    boxMesh(out,2.63,0,30.82,.16,.58,.22,'#171f26');
   }
   if(look||nod)for(const f of out){
    if(f.pts[0][2]<27)continue;
    f.pts=f.pts.map(([x,y,z])=>[x*c-y*sn,x*sn+y*c,z+nod*x]);
    if(f.normals)f.normals=f.normals.map(([x,y,z])=>[x*c-y*sn,x*sn+y*c,z]);
   }
   // The front zip, cuffs and contrasting yoke give a readable silhouette from behind.
   const trim=p.officer?'#162c40':variant%2?'#263645':'#f0e2c6';
   if(p.officer||!fit&&variant===1||p.own){
    for(const side of [-1,1]){
     face(out,[[-2.68,side*.04,22.64],[-1.88,side*3.23,23.61],[-1.84,side*3.22,23.05],[-2.74,side*.04,22.08]],trim);
     face(out,[[-2.43,side*.06,15.2],[-1.61,side*2.65,15.3],[-1.72,side*2.65,14.57],[-2.46,side*.06,14.44]],trim);
    }
    bodyPart(out,[2.58,0,14.27],[2.94,0,22],[.082,.13],[.095,.13],trim,false);
   }
   if(!p.own&&!p.appearance&&!p.officer&&(fit?noise(p.look,6.6)>.78:variant===3)){
    boxMesh(out,-2.8,0,15.85,3.28,5.55,7.44,'#704632');
    boxMesh(out,-4.43,0,16.75,.65,4.52,3.25,'#b07548');
    boxMesh(out,-4.78,0,19.5,.1,4.25,.25,'#edc399');
    for(const side of [-1,1])bodyPart(out,[2.31,side*2.22,18.75],[1.44,side*2.78,24.83],[.4,.51],[.38,.55],'#704632',false);
   }
   bodyPart(out,[-.08,0,25.2],[-.05,0,25.95],[1.5,1.82],[1.3,1.42],coat,true);
   boxMesh(out,2.46,0,13.26,.24,1.18,.64,'#acb5ae');
   if(p.officer)boxMesh(out,2.85,-2,21.5,.12,1.6,1.8,'#d2ba77');
  }
  for(const side of [-1,1]){
   const hip=[0,side*1.71,13.8];
   const leg=solveLimb(hip,stepTarget(p,side,t,pace,airborne),[1,side*.09,0],6.65,6.12);
   const {joint:knee,tip:ankle}=leg,q=ankle[0],lift=ankle[2]-2;
   const bare=fit&&(fit.shorts||fit.skirt),slim=woman?.9:1,shin=bare?skin:pants;
   bodyPart(out,hip,knee,[1.86*slim,1.72*slim],[1.3*slim,1.24*slim],fit?.skirt?skin:pants,detail);
   if(detail)ellipsoid(out,knee,[1.3*slim,1.24*slim,1.3*slim],shin,false);
   if(detail&&!bare){const calf=knee.map((v,i)=>v+(ankle[i]-v)*.36);bodyPart(out,knee,calf,[1.28*slim,1.22*slim],[1.26*slim,1.18*slim],shin,true);bodyPart(out,calf,ankle,[1.26*slim,1.18*slim],[1.02,.98],shin,true)}
   else bodyPart(out,knee,ankle,[1.24*slim,1.17*slim],[bare?.72:1.02,bare?.7:.98],shin,detail);
   const shoe=p.appearance?.shoes||fit?.shoes||'#172a36';
   bodyPart(out,[q+.87,ankle[1],.12+lift],[q+.87,ankle[1],.61+lift],[2.31,1.41],[2.3,1.41],detail?'#d8d2ba':'#303939',detail);
   bodyPart(out,[q+.83,ankle[1],.56+lift],[q+.25,ankle[1],2.08+lift],[2.19,1.37],[1.42,1.15],shoe,detail);
   const shoulder=[gun?(side<0?1.65:.2):-stride*side*.5,side*(shoulders+.02),22.95+breath],sleeve=coat;
   let goal=[-q*.9+1.3,side*(shoulders+.82),14.45+Math.abs(q)*.35];
   if(gun)goal=[(side>0?9:gun.size<.8?9.6:11.5)-kick,side>0?2.45:1.42,side>0?21.7:22.3];
   else if(p.punching)goal=[10,side*4,24];
   else if(gesture&&side===1)goal=[5.5+Math.sin(time*5),4.6,23.4+Math.sin(time*6)*1.1];
   else if(airborne)goal=[2.5-side*3,side*9.5,20.5+side*2];
   else if(moving&&run)goal=[3.5-q*.72,side*(shoulders+1.04),18-q*.52];
   const arm=solveLimb(shoulder,goal,gun?[0,side*.6,-1]:[-1,side*.36,-.58],gun?5.95:5.38,gun?5.85:5.14);
   const {joint:elbow,tip:hand}=arm;
   const arms=(woman?.84:1)*(build>1?1.04:1);
   if(detail)ellipsoid(out,shoulder,[1.46*arms,1.34*arms,1.42*arms],sleeve,true);
   bodyPart(out,shoulder,elbow,[1.42*arms,1.36*arms],[1.08*arms,1.1*arms],sleeve,detail);
   if(detail)ellipsoid(out,elbow,[1.05*arms,1.05*arms,1.05*arms],fit?.jacket?sleeve:skin,false);
   bodyPart(out,elbow,hand,[1.04*arms,1.06*arms],[.68*arms,.76*arms],fit?.jacket?sleeve:skin,detail);
   if(detail){
    ellipsoid(out,[hand[0],hand[1],hand[2]-.32],[.88,.64,1.26],skin,false);
    ellipsoid(out,[hand[0]+.65,hand[1]-side*.36,hand[2]],[.44,.38,.72],skin,false);
    if(!p.officer&&(p.own||!fit&&variant===1)){
     const wrist=hand.map((v,i)=>v+(elbow[i]-v)*.19);
     bodyPart(out,elbow,wrist,[1.16,1.18],[.94,.96],shirt,detail);
     bodyPart(out,wrist,hand.map((v,i)=>v+(elbow[i]-v)*.1),[1,1.02],[.96,.98],'#303d4b',false);
    }
    const cuff=elbow.map((v,i)=>v+(hand[i]-v)*.18);
    bodyPart(out,elbow,cuff,[1.18,1.2],[1.14,1.17],p.officer?'#263958':sleeve,false);
    bodyPart(out,[q-1,ankle[1],.54+lift],[q+2.55,ankle[1],.54+lift],[1.07,.33],[1.02,.32],shoe,false);
    if(p.officer){
     boxMesh(out,2.62,side*1.73,19.65,.55,2.35,2.5,'#182c41');
     boxMesh(out,2.69,side*1.73,21.82,.54,2.37,.36,'#d7bd77');
    }else if(!fit?.jacket&&variant%2===0){
     bodyPart(out,[2.48,side*1.36,24.28],[2.96,side*.08,22.72],[.17,.23],[.12,.13],'#eee5d3',false);
    }
   }
  }
  if(p.punching&&!gun)for(const side of [-1,1])for(let n=0;n<4;n++)ellipsoid(out,[10.4,side*4+(n-1.5)*.4,24.3],[.75,.28,.52],skin,false);
  if(gun){
   const grip=9-kick,y=2.45,z=24.2,len=gun.size<.8?6:gun.size*14;
   boxMesh(out,grip,y,z-4,2,1.7,4,'#222f3a');
   boxMesh(out,grip+len*.33,y,z-1,len*.72,2.6,2.5,gun.color);
   boxMesh(out,grip+len*.82,y,z-.32,len*.4,1.55,1.35,'#25323c');
   boxMesh(out,grip+len,y,z-.65,1.3,2,2,'#acbbc1');
   if(gun.name==='Kanone')boxMesh(out,grip+len*.5,y,z,len*.8,4.7,4.4,'#3b5860');
   if(gun.name==='Streublaster'){boxMesh(out,grip+len*.7,y-1.1,z,8,1.3,1.3,'#27343c');boxMesh(out,grip+len*.7,y+1.1,z,8,1.3,1.3,'#27343c');boxMesh(out,grip+len*.4,y,z-1,5,3.8,2.4,'#92613d');}
   if(gun.name==='Schnellfeuer')boxMesh(out,grip+4,y,z-5,2.4,2,7,'#253940');
   if(gun.name==='Präzisionsblaster'){boxMesh(out,grip+5,y,z+2,8,2.7,2.8,'#29404c');boxMesh(out,grip+len+4,y,z,8,1.4,1.4,'#263540');}
   if(len>8){
    boxMesh(out,grip-3,y,z-1,6,2.3,2.1,'#34414a');
    boxMesh(out,grip+5,y,z-2.1,4,2.2,1.4,'#233342');
    boxMesh(out,grip+2,y,z+1.5,gun.name==='Präzisionsblaster'?6:2,1.6,1.6,'#16242e');
   }
   if(p.firing)ellipsoid(out,[grip+len+2,y,z+.4],[2.5,1.6,1.6],'#ffcf65',false);
  }
  // Apply stance, fabric movement and the game scale in one pass. Cached head
  // vertices are never modified in place.
  const size=.72*(fit?.size||1);
  const forward=(moving&&run?1.1:0)+(gun?.43:.02);
  const bounce=moving?.25*Math.cos(2*t):0;
  for(const f of out){
   f.pts=f.pts.map(([x,y,z])=>{
    if(p.down)return [(z-16)*size,y*size,Math.max(.15,5-x)*size];
    const upper=Math.min(1,Math.max(0,(z-12)/12));
    return [(x+upper*(forward+(gun?0:.42-y*stride*.08)))*size,(y+upper*stride*.44)*size,(z+upper*(breath+bounce))*size-(p.depth||0)*22.75];
   });
   if(p.down&&f.normals)f.normals=f.normals.map(([x,y,z])=>[z,y,-x]);
  }
  return out;
 }
 function lampMesh(p){const out=[];boxMesh(out,0,0,0,3.5,3.5,1.2,'#525e61');bodyPart(out,[0,0,1],[0,0,40],[.8,.8],[.45,.45],'#677b80',true);bodyPart(out,[0,0,40],[2,0,44],[.45,.45],[.4,.4],'#677b80',true);bodyPart(out,[2,0,44],[8,0,45],[.4,.4],[.4,.4],'#677b80',true);boxMesh(out,9,0,44,7,3,1.3,'#344a51');boxMesh(out,9,0,43.8,5.8,2.4,.2,'#ffefba');return out}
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
   ellipsoid(out,[-2,0,14],[19,11,9],color,detail);ellipsoid(out,[10,0,15.5],[10,9.3,7],'#386b80',detail);bodyPart(out,[-15,0,13],[-43,0,15],[3,3],[1,1],color,detail);boxMesh(out,-43,0,13,4,3,12,color);boxMesh(out,-42,0,14,10,19,2,color);
   for(const side of [-1,1]){boxMesh(out,0,side*14,1,39,2,2,'#344e5b');bodyPart(out,[-10,side*8,9],[-10,side*14,2],[1,1],[1,1],'#607987',false);bodyPart(out,[10,side*8,9],[10,side*14,2],[1,1],[1,1],'#607987',false)}
   boxMesh(out,-2,0,22,3,3,7,'#465b66');const rotor=[];boxMesh(rotor,0,0,29,99,2.4,1,'#263f4c');boxMesh(rotor,0,0,29,2.4,99,1,'#395562');const a=time*((p.altitude||0)>1?24:5);for(const f of rotor){f.pts=f.pts.map(([x,y,z])=>[x*Math.cos(a)-y*Math.sin(a)-2,x*Math.sin(a)+y*Math.cos(a),z]);out.push(f)}
   return out;
  }
  if(type==='skateboard'){
   boxMesh(out,0,0,3.8,29,10,1.8,color);boxMesh(out,0,0,5.6,26,8,.35,'#344753');for(const x of [-10,10])for(const side of [-1,1])boxMesh(out,x,side*5,1.2,4,3,2.5,'#edd7a6');
  }else{
   const motor=type==='motorcycle',length=motor?16:14,r=motor?7.5:8;wheel(-length,r,motor?5:2);wheel(length,r,motor?5:2);
   const tubing=(a,b,c=color)=>bodyPart(out,a,b,[motor?1.8:.8,motor?1.8:.8],[motor?1.8:.8,motor?1.8:.8],c,false);
   tubing([-length,0,r],[-4,0,20]);tubing([-4,0,20],[4,0,r]);tubing([4,0,r],[-length,0,r]);tubing([-4,0,20],[11,0,20]);tubing([11,0,20],[4,0,r]);tubing([11,0,20],[length,0,r],'#a2b9bc');
   boxMesh(out,-4,0,20,9,6,2,'#293b45');boxMesh(out,12,0,21,3,15,2,'#3b535d');if(motor){boxMesh(out,2,0,13,15,11,9,color);boxMesh(out,14,0,19,5,7,5,'#e6e1ba');boxMesh(out,-14,0,17,7,9,2,color);boxMesh(out,1,5,6,19,2,2,'#98aeb4')}
  }
  if(type==='skateboard')for(const f of out)f.pts=f.pts.map(v=>v.map(q=>q*.72));
  if(p.own||p.occupied||p.remote){if(type==='skateboard'){const rider=personMesh({x:p.x,y:p.y,color:'#8ec6b3',appearance:p.appearance,walking:false},time,detail);for(const f of rider){f.pts=f.pts.map(([x,y,z])=>[x,y,z+4.32]);out.push(f)}}else{
   const shirt=p.appearance?.shirt||'#8ec6b3',pants=p.appearance?.pants||'#314c61',skin=p.appearance?.skin||'#d7aa82';bodyPart(out,[-4,0,22],[1,0,34],[3.3,4],[3.0,5],shirt,detail);ellipsoid(out,[3,0,38.5],[2.8,2.9,3.8],skin,detail);ellipsoid(out,[3,0,38.5],[3,3.1,4],type==='motorcycle'?'#294251':p.appearance?.hair||'#927754',detail,.2);
   for(const side of [-1,1]){bodyPart(out,[-4,side*3,22],[5,side*5,14],[1.8,1.9],[1.5,1.6],pants,false);bodyPart(out,[5,side*5,14],[1,side*5,6],[1.5,1.6],[1,1.1],pants,false);bodyPart(out,[0,side*5,32],[8,side*6,27],[1.5,1.5],[1.1,1.1],shirt,false);bodyPart(out,[8,side*6,27],[12,side*6,23],[1.1,1.1],[.8,.8],skin,false)}
  }}
  if(type!=='skateboard')for(const f of out)f.pts=f.pts.map(v=>v.map(q=>q*.72));
  return out;
 }

 function clipNear(poly,near=4){
  const out=[];for(let i=0;i<poly.length;i++){const a=poly[i],b=poly[(i+1)%poly.length],aIn=a[0]>=near,bIn=b[0]>=near;if(aIn)out.push(a);if(aIn!==bIn){const t=(near-a[0])/(b[0]-a[0]);out.push([near,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t])}}return out;
 }
 function projectedMesh(p,s,W,horizon,proj,eye,depth){
  const a=p.a||0,ca=Math.cos(a),sa=Math.sin(a),cy=Math.cos(s.yaw),sy=Math.sin(s.yaw),detail=depth<(170+100*(s.detail??1))||p.own,mesh=p.kind==='lamp'?lampMesh(p):p.kind==='car'?transportMesh(p,s.time,detail):personMesh(p,s.time,detail);
  const faces=[];
  for(const f of mesh){const transformed=f.pts.map(([x,y,z])=>{const wx=p.x+x*ca-y*sa-s.x,wy=p.y+x*sa+y*ca-s.y;return[wx*cy+wy*sy,-wx*sy+wy*cy,z+(p.altitude||0)-eye]});const q=clipNear(transformed);if(q.length<3)continue;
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
   ground(2320,-140,3200,5680,'#228e9f');ground(3420,1620,1080,1080,'#ddc9a0');ground(3495,1695,930,930,'#70946c');for(const q of [3600,3960,4320])ground(q-66,1734,132,852,'#424d56');for(const q of [1800,2160,2520])ground(3534,q-66,852,132,'#424d56');ground(2215,2094,1330,132,'#c7c9bf');ground(2215,2110,1330,100,'#424d56');
   for(let j=0;j<20;j++)ground(2320+j*1.8,0,1.8,5400,j<5?'#86ded2':'#44b8b7');
   ground(0,0,2220,5400,'#70946c');for(const g of s.gardens||[]){ground(g.x,g.y,g.w,g.h,'#699456');ground(g.x+g.w/2-5,g.y,10,125,'#c7bfaa')}ground(2220,0,100,5400,'#ddc9a0');for(const q of s.pools||[]){ground(q.x-8,q.y-8,q.w+16,q.h+16,'#e2dfce');ground(q.x,q.y,q.w,q.h,'#3bafc3');ground(q.x+4,q.y+4,q.w-8,2,'#9bdfde');}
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
 // First-person hands use a palm, folded fingers, thumb and wrist rather than a single box.
 function drawHeld(ctx,W,H,s){
  const size=Math.min(W*.20,H*.40,210),skin=s.appearance?.skin||'#d7aa82',shirt=s.appearance?.shirt||'#4b6b66';
  function hand(x,y,scale,side,closed=true){
   ctx.save();ctx.translate(x,y);ctx.scale(scale*side,scale);ctx.rotate(-.13);
   const shade=ctx.createLinearGradient(-24,0,35,0);shade.addColorStop(0,'#614639');shade.addColorStop(.24,skin);shade.addColorStop(.72,skin);shade.addColorStop(1,'#87604b');
   ctx.fillStyle=shade;ctx.beginPath();ctx.moveTo(-14,110);ctx.lineTo(-18,50);ctx.bezierCurveTo(-31,34,-30,3,-20,-7);ctx.bezierCurveTo(-11,-17,20,-16,28,-1);ctx.bezierCurveTo(35,12,31,34,21,48);ctx.lineTo(22,110);ctx.closePath();ctx.fill();
   ctx.strokeStyle='#65493988';ctx.lineWidth=1.2;
   for(let i=0;i<4;i++){const x=-22+i*12;ctx.fillStyle=shade;ctx.beginPath();ctx.roundRect(x,-10+Math.abs(i-1.5)*2,12,closed?28:38,6);ctx.fill();ctx.beginPath();ctx.moveTo(x+2,9);ctx.quadraticCurveTo(x+6,12,x+10,9);ctx.stroke()}
   ctx.fillStyle=shade;ctx.beginPath();ctx.ellipse(20,25,11,21,-.55,0,Math.PI*2);ctx.fill();ctx.beginPath();ctx.moveTo(15,21);ctx.quadraticCurveTo(8,33,1,29);ctx.stroke();
   ctx.fillStyle=shirt;ctx.beginPath();ctx.moveTo(-19,76);ctx.lineTo(24,73);ctx.lineTo(34,130);ctx.lineTo(-26,130);ctx.closePath();ctx.fill();ctx.strokeStyle='#ffffff22';ctx.beginPath();ctx.moveTo(-17,79);ctx.lineTo(22,76);ctx.stroke();ctx.restore();
  }
  if(s.swimming){
   const moving=s.water?.moving,t=s.time*(moving?5.2:2.5),lift=Math.sin(t);
   const reach=moving?.5+.5*Math.cos(t):.12+.05*lift;
   for(const side of [-1,1]){
    const x=W*(.5+side*(.29-.205*reach+.093*lift)),y=H*(.963-.23*reach+.045*lift);
    ctx.save();ctx.translate(x,y);ctx.rotate(-side*(.48+.38*reach));
    hand(0,0,size*(1.1-.24*reach)/163,side,false);ctx.restore();
    ctx.save();ctx.strokeStyle='#defcfaab';ctx.lineWidth=1.5;
    ctx.beginPath();ctx.ellipse(x,y+size*.095,size*.176,size*.041,0,.1,3.08);ctx.stroke();ctx.restore();
   }
   return;
  }
  if(s.fighting){const phase=s.punching?Math.sin(Math.min(1,s.punchProgress??.5)*Math.PI):0,bob=Math.sin(s.time*2)*2;hand(W*.32,H*.83+bob,size/150,-1);hand(W*.68-phase*W*.05,H*.83-phase*H*.19-bob,size/150*(1+phase*.18),1);return}
  const name=s.weapon?.name||'Kanone',kick=s.flash?size*.075:0,x=W*.60,y=H*.93+kick;
  hand(x+size*.12,y+size*.13,size/170,1,false);
  ctx.save();ctx.translate(x,y);ctx.scale(size/160,size/160);ctx.rotate(s.flash?-.025:0);
  const metal=ctx.createLinearGradient(-36,0,36,0);metal.addColorStop(0,'#17222a');metal.addColorStop(.3,'#71818a');metal.addColorStop(.5,'#b0bfc3');metal.addColorStop(.63,'#485c67');metal.addColorStop(1,'#17242e');
  function part(x,y,w,h,c=metal,r=3){ctx.fillStyle=c;ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fill()}
  function barrel(x,y,w,h){part(x,y,w,h);part(x+2,y,w-4,5,'#0c1820',1)}
  part(-5,-28,20,77,'#25323b',5);
  if(name==='Pistole'){
   part(-15,-79,32,63);part(-12,-79,26,8,'#111a22');part(-13,-69,28,5,'#c7d0d0',1);part(-9,-87,5,9,'#222e38',1);part(9,-87,5,9,'#222e38',1);part(-10,-32,23,12,'#27353e');
  }else if(name==='Kanone'){
   part(-35,-92,70,89,'#3b5860',11);barrel(-24,-142,48,98);part(-28,-148,56,17,'#7e9197',5);part(-20,-146,40,9,'#0b171d',4);for(let n=0;n<3;n++)part(-33,-56+n*13,66,5,'#152c36',1);part(-3,-155,6,10,'#86d8bc',1);
  }else if(name==='Schnellfeuer'){
   part(-20,-107,43,91,'#334d52');barrel(-10,-151,20,66);part(-8,-20,22,57,'#22353b');for(let n=0;n<5;n++)part(-17,-98+n*10,8,4,'#101f28',1);part(24,-67,8,11,'#899da3');part(-2,-157,5,12,'#b2d8be',1);
  }else if(name==='Streublaster'){
   barrel(-20,-154,19,110);barrel(2,-154,19,110);part(-27,-62,55,49,'#92613d',6);for(let n=0;n<4;n++)part(-26,-55+n*9,53,2,'#48382e',1);part(-14,-18,30,51,'#684a36',5);part(-3,-163,6,9,'#e1bd73',1);
  }else{
   part(-21,-98,43,94,'#47565c');barrel(-8,-173,16,92);part(-33,-122,66,30,'#263944',12);part(-22,-119,44,22,'#476b80',10);part(-14,-116,28,14,'#10232d',7);part(-13,-33,28,48,'#493f39');part(24,-64,12,9,'#a8b8ba');
  }
  if(s.flash){ctx.fillStyle='#ffe0a2';ctx.beginPath();ctx.moveTo(-5,-167);ctx.lineTo(-25,-196);ctx.lineTo(-5,-181);ctx.lineTo(5,-211);ctx.lineTo(12,-183);ctx.lineTo(30,-192);ctx.lineTo(9,-163);ctx.closePath();ctx.fill()}
  ctx.restore();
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
  if(!root.CityGPU||!root.CityGPU.draw(ctx,W,H,dpr,s)){
  if(typeof document!=='undefined'&&document.documentElement)document.documentElement.dataset.renderer='canvas';
  if(s.inside){ctx.fillStyle='#415562';ctx.fillRect(0,0,W,H)}else sky(ctx,W,H,horizon,proj,s);
  const fx=Math.cos(yaw),fy=Math.sin(yaw);const {z,step,cols,wallTops}=renderScene(ctx,W,H,s,horizon,proj,eye);
  const sprites=s.sprites.map(p=>{const dx=p.x-s.x,dy=p.y-s.y;return{p,depth:dx*fx+dy*fy,side:-dx*fy+dy*fx}}).filter(o=>o.depth>4&&o.depth<1100).sort((a,b)=>b.depth-a.depth);
  for(const o of sprites){const p=o.p,d=o.depth,k=proj/d,sx=W/2+o.side*k,ground=horizon+eye*k;
   const mesh=p.kind==='car'||p.kind==='person'||p.kind==='lamp',radius=p.kind==='car'?(p.vehicleType==='helicopter'?65:30):p.kind==='person'?(p.down?19:10):p.kind==='palm'?26*(p.crown||1)+Math.hypot(p.leanX||0,p.leanY||0):p.kind==='estate'?19:9;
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
    ctx.quadraticCurveTo(bend*.35,-24.5,bend,-49);ctx.stroke();ctx.translate(bend,-49);ctx.scale(p.crown||1,1);ctx.translate(-2,49);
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
  if(s.chase){/* external camera: no dashboard */}else if(s.driving){ctx.fillStyle='#101e2a';ctx.beginPath();ctx.moveTo(0,H);ctx.lineTo(W*.10,H*.85);ctx.quadraticCurveTo(W*.5,H*.77,W*.9,H*.85);ctx.lineTo(W,H);ctx.closePath();ctx.fill();ctx.strokeStyle='#657777';ctx.lineWidth=7;ctx.beginPath();ctx.arc(W*.39,H*1.03,H*.18,Math.PI,Math.PI*2);ctx.stroke();ctx.fillStyle='#93c5b5';ctx.font='14px monospace';ctx.textAlign='center';ctx.fillText(Math.round(Math.abs(s.speed)*.72)+' km/h',W*.58,H*.90)}else drawHeld(ctx,W,H,s);

 }
 const api={solveLimb,stepTarget,sky,lampMesh,drawHeld,rayBox,render,projectedMesh,carMesh,personMesh,transportMesh,clipNear,clipSceneNear};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.City3D=api;
})(typeof window==='undefined'?globalThis:window);
