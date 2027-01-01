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
 // Sweep a softened cross section along interpolated body stations. The shallow
 // flares above each axle catch reflections independently from the doors.
 function coachwork(out,sections,color,high){
  const stations=[],sub=high?8:3,steps=high?8:3;
  for(let i=0;i<sections.length-1;i++){
   const a=sections[i],b=sections[i+1],prev=sections[Math.max(i-1,0)],next=sections[Math.min(i+2,sections.length-1)];
   for(let j=0;j<sub;j++){
    const t=j/sub,dt=b[0]-a[0];
    stations.push(a.map((x,k)=>{
     if(!k)return x+t*dt;
     const m=(b[k]-prev[k])/(b[0]-prev[0])*dt,n=(next[k]-a[k])/(next[0]-a[0])*dt;
     return x+(b[k]-x)*t*t*(3-2*t)+m*t*(1-t)**2-n*t*t*(1-t);
    }));
   }
  }
  stations.push(sections.at(-1));
  const rings=stations.map(([x,w,low,top])=>{
   const flare=Math.exp(-((Math.abs(x)-15)**2)/24);
   const h=(top-low)/2,mid=low+h;
   const pts=[],signed=u=>Math.sign(u)*Math.abs(u)**.44;
   for(let j=0;j<4*steps;j++){
    const a=2*Math.PI*j/(4*steps),side=signed(Math.cos(a)),up=signed(Math.sin(a));
    const y=side*(w+flare*.38),z=mid+up*h+Math.max(0,up)*flare*side*side*.8;
    pts.push([x,y,z]);
   }
   return pts;
  });
  const count=rings[0].length;
  const normals=rings.map((row,i)=>row.map((p,j)=>{
   const a=row[(j+count-1)%count],b=row[(j+1)%count];
   const u=rings[Math.max(i-1,0)][j],v=rings[Math.min(i+1,rings.length-1)][j];
   const dy=b[1]-a[1],dz=b[2]-a[2];
   return unit([dy*(v[2]-u[2])-dz*(v[1]-u[1]),dz*(v[0]-u[0]),-dy*(v[0]-u[0])]);
  }));
  face(out,rings[0].slice().reverse(),color,.88);face(out,rings.at(-1),color,1);
  for(let i=1;i<rings.length;i++)for(let j=0;j<count;j++){
   const k=(j+1)%count;
   face(out,[rings[i-1][j],rings[i-1][k],rings[i][k],rings[i][j]],color,.96+.12*normals[i][j][2],
    [normals[i-1][j],normals[i-1][k],normals[i][k],normals[i][j]]);
  }
 }
 // The windscreen and roof are one curved surface. Every edge uses the same bow,
 // so the glass meets the roof without gaps. The rear stays flat for its heater.
 function glasshouse(out,base,top,color,detail){
  const n=detail?8:2,bow=u=>1.35*(1-u*u),mix=(a,b,t)=>a+(b-a)*t;
  const front=(u,v)=>[mix(base[2][0],top[2][0],v)+bow(u)*(1-v*.35),u*mix(base[2][1],top[2][1],v),mix(base[2][2],top[2][2],v)];
  const slope=unit([top[2][2]-base[2][2],0,base[2][0]-top[2][0]]),bend=u=>unit([slope[0],u*.34,slope[2]]);
  for(let i=0;i<n;i++){
   const a=-1+2*i/n,b=-1+2*(i+1)/n;
   face(out,[front(a,0),front(b,0),front(b,1),front(a,1)],'#31556a',1.15,[bend(a),bend(b),bend(b),bend(a)]);
   if(detail){
    face(out,[front(a,.94),front(b,.94),front(b,1),front(a,1)].map(([x,y,z])=>[x+.07,y,z+.07]),'#203441');
    face(out,[front(a,0),front(b,0),front(b,.05),front(a,.05)].map(([x,y,z])=>[x+.07,y,z+.07]),'#203441');
   }
  }
  const roof=(u,v)=>{
   const w=mix(top[0][1],top[3][1],v)*-1,x=mix(top[0][0],top[3][0]+bow(u)*.65,v);
   return [x,u*w,mix(top[0][2],top[3][2],v)+(detail?.62:0)*(1-u*u)*4*v*(1-v)];
  };
  const up=(u,v)=>unit([(v-.5)*.16,u*.2,1]),m=detail?5:1;
  for(let j=0;j<m;j++)for(let i=0;i<n;i++){
   const a=-1+2*i/n,b=-1+2*(i+1)/n,c=j/m,d=(j+1)/m;
   face(out,[roof(a,c),roof(b,c),roof(b,d),roof(a,d)],color,1.16,[up(a,c),up(b,c),up(b,d),up(a,d)]);
  }
  face(out,[base[0],base[1],top[1],top[0]],'#31556a',.9);
  for(const [i,j,side] of [[1,2,1],[3,0,-1]]){
   const at=(u,v,out=0)=>[0,1,2].map(k=>mix(mix(base[i][k],base[j][k],u),mix(top[i][k],top[j][k],u),v)+(k===1?side*out:0));
   face(out,[at(0,0),at(1,0),at(1,1),at(0,1)],'#31556a',.82);
   if(!detail)continue;
   // Painted frame around the side glass.
   for(const [u,U,v,V,c] of [[0,1,0,.07,'#25353c'],[0,1,.91,1,color]])face(out,[at(u,v,.05),at(U,v,.05),at(U,V,.05),at(u,V,.05)],c,.94);
   for(const s of [-1,1]){const u=i===1?0:1,f=i===1?1:-1;face(out,[at(u,0,.06),at(u+f*.07,0,.06),at(u+f*.07,1,.06),at(u,1,.06)],color,.96);break}
   face(out,i===1?[at(.94,0,.06),at(1,0,.06),at(1,1,.06),at(.94,1,.06)]:[at(0,0,.06),at(.06,0,.06),at(.06,1,.06),at(0,1,.06)],color,.96);
  }
 }
 // A rolled fender lip covers the upper tyre and throws the wheel well into shade.
 function wheelArches(out,color,high,model){
  const n=high?18:9,lo=model==='suv'?5.75:5.6,hi=lo+(model==='suv'?1.5:1.05),edge=model==='suv'?'#25353c':color;
  for(const x of [-15,15])for(const side of [-1,1]){
   const point=(r,a,y)=>[x+Math.cos(a)*r,side*y,Math.max(4.1,5.3+Math.sin(a)*r)];
   for(let j=0;j<n;j++){
    const a=-.1+(Math.PI+.2)*j/n,b=-.1+(Math.PI+.2)*(j+1)/n;
    const radial=t=>[Math.cos(t),0,Math.sin(t)],flat=[0,side,0];
    face(out,[point(lo,a,13.15),point(lo,b,13.15),point(hi,b,12.85),point(hi,a,12.85)],edge,1.02,[flat,flat,flat,flat]);
    face(out,[point(hi,a,12.85),point(hi,b,12.85),point(hi+.35,b,11.4),point(hi+.35,a,11.4)],edge,1.08,[radial(a),radial(b),radial(b),radial(a)]);
    // The fender closes over the tyre, so a low bonnet never shows the wheel well.
    for(const [r,y,R,Y] of [[hi+.35,11.4,hi+.3,9.4],[hi+.3,9.4,hi-1.5,7.4]])face(out,[point(r,a,y),point(r,b,y),point(R,b,Y),point(R,a,Y)],color,1.04,[radial(a),radial(b),radial(b),radial(a)]);
    face(out,[point(lo,a,13.15),point(lo,b,13.15),point(lo,b,9.2),point(lo,a,9.2)],'#111a20',.7);
   }
  }
 }
 // Separate grille, intakes, bumper and daytime lights for each model.
 function frontEnd(out,model,color){
  const plate=(x,y,z,w,h,c,l=1)=>face(out,[[x,y-w/2,z],[x,y+w/2,z],[x,y+w/2,z+h],[x,y-w/2,z+h]],c,l);
  if(model==='suv'){
   plate(24.3,0,6.6,20.6,7.1,'#1b2529');
   for(let j=0;j<4;j++)boxMesh(out,24.36,0,7.5+j*1.45,.2,8.4,.42,'#8a9b9d');
   boxMesh(out,24.2,0,4.2,1.7,20.5,2.3,'#25353c');boxMesh(out,24.6,0,4.1,1.4,9,.9,'#98aeb4');
   for(const side of [-1,1]){plate(25.1,side*8,5,2.3,.8,'#fff3ce');boxMesh(out,24.5,side*6.5,12.9,.3,6.2,.42,'#cadce1')}
   boxMesh(out,14,0,15.35,12,7.5,.5,color);
  }else if(model==='sport'){
   for(const side of [-1,1])plate(24.55,side*6.6,4.5,4.4,1.25,'#13232d');
   plate(24.56,0,4.45,7.2,1.15,'#13232d');
   for(const side of [-1,1])face(out,[[12,side*2.2,9.75],[19,side*3.2,8.35],[19,side*4.3,8.3],[12,side*4,9.65]],'#172c38',.8);
  }else{
   const z=model==='compact'?5.1:4.9,w=model==='compact'?10.5:9.2;
   plate(24.42,0,z,w,model==='compact'?1.5:3.4,'#13232d');
   if(model==='sedan')for(let j=0;j<5;j++)plate(24.5,0,z+.35+j*.6,w-.8,.16,'#9aaeb5');
   boxMesh(out,23.9,0,4,1.5,18.4,.7,'#202e39');
   for(const side of [-1,1]){plate(24.44,side*7.4,4.95,3,.95,'#13232d');boxMesh(out,24.45,side*6.5,model==='compact'?6.9:9.35,.2,5.2,.32,'#cadce1')}
  }
  // Wipers rest on the curved lower edge of the glass.
  for(const y of [-4,2.6]){const z=({sport:10.2,suv:16.6,compact:14.7})[model]||13.6,x=({sport:13.2,suv:12.6,compact:12.1})[model]||12.9;bodyPart(out,[x+.5,y,z],[x-.1,y+5.2,z+.8],[.11,.11],[.08,.08],'#172c38',false)}
 }
 function carMesh(p,detail){
  const color=p.color||'#a6f5c5',key=color+':'+!!p.police+':'+!!p.taxi+':'+detail+':'+(p.model||'sedan');
  if(carMeshes.has(key))return carMeshes.get(key);
  const model=p.model||'sedan',out=[],profiles={
   sedan:{sections:[[-24,9.7,5.5,10.7],[-20,12,4.2,14.2],[-8,12.2,4.2,14.2],[11,12,4.2,12.8],[21,11.4,4.5,10.8],[24,9.6,6,9.7]],base:[[-16,-10.7,14],[-16,10.7,14],[13,10.5,12.6],[13,-10.5,12.6]],top:[[-8,-7.7,23],[-8,7.7,23],[4,7.7,23],[4,-7.7,23]]},
   sport:{sections:[[-24,10.7,4.1,10.6],[-20,12,3.8,12.4],[-8,12.2,3.7,11.8],[5,11.8,3.7,10.5],[20,10.5,4,7.8],[24,8.5,4.7,6.6]],base:[[-13,-9.6,11.8],[-13,9.6,11.8],[14,8.8,9],[14,-8.8,9]],top:[[-5,-6.8,20],[-5,6.8,20],[3,6.8,20],[3,-6.8,20]]},
   suv:{sections:[[-24,10.8,5.5,15.2],[-20,12,4.2,16.2],[-8,12.2,4.2,16.2],[11,12,4.2,15.8],[21,11.4,4.5,14.8],[24,10.5,6,13.2]],base:[[-21,-10.7,16],[-21,10.7,16],[13,10.5,15.2],[13,-10.5,15.2]],top:[[-18,-9.2,26],[-18,9.2,26],[4,8.7,26],[4,-8.7,26]]},
   compact:{sections:[[-24,9.7,5.5,13.7],[-20,12,4.2,15.2],[-8,12.2,4.2,15.2],[11,12,4.2,13.8],[21,11.4,4.5,11.8],[24,9.6,6,10.7]],base:[[-22,-10.7,15],[-22,10.7,15],[12,10.5,13.6],[12,-10.5,13.6]],top:[[-17,-8,25],[-17,8,25],[3,7.7,25],[3,-7.7,25]]}
  },profile=profiles[model]||profiles.sedan,sections=profile.sections;
  const ring=s=>{const [x,w,z,t]=s;return [[x,-w*.82,z],[x,w*.82,z],[x,w,z+1],[x,w,t-1.6],[x,w*.82,t],[x,-w*.82,t],[x,-w,t-1.6],[x,-w,z+1]]};
  if(detail)coachwork(out,sections,color,detail==='high');
  else{
  const rings=sections.map(ring);
  face(out,rings[0],color,.83);face(out,rings.at(-1),color,1);
  for(let i=0;i<rings.length-1;i++)for(let j=0;j<8;j++)face(out,[rings[i][j],rings[i][(j+1)%8],rings[i+1][(j+1)%8],rings[i+1][j]],color,[.5,.65,.90,1.03,1.12,1.02,.76,.58][j]);
  }
  // Gently sloped glasshouse: rear window, windshield, side windows, roof.
  const base=profile.base,top=profile.top;
  glasshouse(out,base,top,color,detail);
  if(detail)wheelArches(out,color,detail==='high',model);
  // Pillars and mirrors follow each model's actual cabin, rather than a resized sedan.
  for(const [i,j] of [[1,2],[3,0]]){
   const mix=(a,b,t)=>a.map((v,k)=>v+(b[k]-v)*t),offset=v=>[v[0],v[1]+Math.sign(v[1])*.05,v[2]+.03];
   for(const t of [0,.5,.96])face(out,[offset(mix(base[i],base[j],t)),offset(mix(base[i],base[j],Math.min(1,t+.045))),offset(mix(top[i],top[j],Math.min(1,t+.045))),offset(mix(top[i],top[j],t))],t===.5?'#182d36':color,.9);
  }
  for(const sign of [-1,1]){boxMesh(out,model==='sport'?-1:0,sign*12.23,model==='suv'?12:9.5,4,.34,.7,'#25353c');boxMesh(out,10,sign*12.1,model==='sport'?10:model==='suv'?16:13.3,3.8,2.4,1.5,color)}
  if(detail){
   // Flush highlights and dark sill lines distinguish painted metal from glass.
   for(const sign of [-1,1]){
    face(out,[[-17,sign*12.23,11.8],[10,sign*12.04,10.7],[10,sign*12.04,11.2],[-17,sign*12.23,12.4]],color,1.22);
    face(out,[[-11,sign*12.24,5.2],[11,sign*12.04,5.2],[11,sign*12.04,6.1],[-11,sign*12.24,6.1]],color,.52);
   }
   if(model==='sedan')face(out,[[-15.1,-9.8,15],[-15.1,9.8,15],[-13.8,9.3,16.3],[-13.8,-9.3,16.3]],'#7599a5',1.04);
  }
  // Tires have sidewalls, rims and circular tread, not flat black rectangles.
  for(const x of [-15,15])for(const side of [-1,1]){
   const n=detail==='high'?52:detail?22:6,outer=side*12.9,inner=side*8.9,r=5.25,z=5.3;
   const rim=(radius,y)=>Array.from({length:n},(_,i)=>{const a=i*Math.PI*2/n;return[x+Math.cos(a)*radius,y,z+Math.sin(a)*radius]});
   if(detail){
    const layers=[[r-.64,outer],[r-.25,outer-side*.15],[r-.05,outer-side*.42],[r,outer-side*.76],
                  [r,inner+side*.56],[r-.34,inner]];
    const rings=layers.map(([rr,y])=>rim(rr,y));
    face(out,rings[0],'#131d24',.86);
    for(let j=1;j<rings.length;j++){
     const a=rings[j-1],b=rings[j],tilt=[0,1.2,.7,.25,0,-.55][j];
     const ns=a.map((pt,i)=>[Math.cos(2*Math.PI*i/n)*Math.cos(tilt),side*Math.sin(tilt),Math.sin(2*Math.PI*i/n)*Math.cos(tilt)]);
     for(let i=0;i<n;i++){
      const k=(i+1)%n;face(out,[a[i],a[k],b[k],b[i]],'#131d24',.88,[ns[i],ns[k],ns[k],ns[i]]);
     }
    }
   }else{
    const a=rim(r,outer),b=rim(r,inner);face(out,a,'#131d24',.86);
    for(let i=0;i<n;i++)face(out,[a[i],a[(i+1)%n],b[(i+1)%n],b[i]],'#131d24',.75+Math.max(0,Math.sin(i*Math.PI*2/n))*.45);
   }
   // Brushed rim lip, deep hub and swept spokes in front of the brake disc.
   const dish=model==='sport'?3.92:model==='suv'?3.05:3.52;
   face(out,rim(dish,outer+side*.045),'#adbdc5',1.05);
   face(out,rim(dish-.37,outer+side*.09),'#293847',.92);
   if(detail){
    if(detail==='high'){
     face(out,rim(dish-.68,outer+side*.105),'#71828a');
     face(out,rim(dish-1.05,outer+side*.116),'#414f59');
     for(let j=0;j<16;j++){
      const a=j*Math.PI/8,xx=x+Math.cos(a)*(dish-.86),zz=z+Math.sin(a)*(dish-.86);
      face(out,Array.from({length:6},(_,k)=>[xx+.098*Math.cos(k*Math.PI/3),outer+side*.125,zz+.098*Math.sin(k*Math.PI/3)]),'#162536');
     }
     boxMesh(out,x+1.79,outer+side*.132,z-1.02,.72,.045,2.1,'#d94c37');
    }
    const spokeCount=model==='suv'?6:5;
    for(let j=0;j<spokeCount;j++){
     const phase=j*2*Math.PI/spokeCount,at=(r,a)=>[x+Math.cos(phase+a)*r,outer+side*.17,z+Math.sin(phase+a)*r];
     face(out,[at(.60,-.4),at(dish-.18,-.21),at(dish-.15,.05),at(1.34,.28),at(.68,.35)],'#9aaeb5',1.08);
     out.at(-1).axle=x;
    }
    face(out,rim(1.06,outer+side*.20),'#162536',.9);
    face(out,rim(.68,outer+side*.24),'#cadce1',1.05);
   }else face(out,rim(1.52,outer+side*.14),'#a5bac1',1.05);
  }
  if(detail){
   // Door seams follow the body surface; separate lamps and a recessed grille.
   for(const side of [-1,1]){
    const y=side*12.23;
    face(out,[[-7,y,5.5],[-6.75,y,5.5],[-6.75,y,12.4],[-7,y,12.4]],'#37484c',.75);
    face(out,[[8,side*12.07,5.4],[8.25,side*12.07,5.4],[8.25,side*12.07,11.8],[8,side*12.07,11.8]],'#37484c',.75);
    face(out,[[-6.8,y,5.5],[8,y,5.5],[8,y,5.8],[-6.8,y,5.8]],'#37484c',.75);
    if(model!=='compact'){
     boxMesh(out,-24.25,side*6.5,model==='suv'?11.8:8.1,.2,6.2,2.2,'#432d3b');
     boxMesh(out,24.22,side*6.5,model==='suv'?10.25:model==='sport'?5.4:7.3,.2,6,model==='sport'?1.5:2.5,'#334352');
    }
   }
   for(let j=-2;j<=2;j++)boxMesh(out,24.28,j*1.1,model==='suv'?8.1:6.1,.15,.25,1.3,'#9aaeb5');
   frontEnd(out,model,color);
  }
  // Model-specific front/rear light signatures and bumper shapes.
  for(const side of [-1,1]){
   const y=side*6.5,z=model==='sport'?6:model==='suv'?10.5:7.5;
   if(model==='sport'){
    face(out,[[24.48,side*3.4,z+.9],[24.48,side*8.2,z+1.5],[24.48,side*7.3,z-.1],[24.48,side*4.8,z-.7]],'#fff3ce',1.1);
    boxMesh(out,-24.5,side*7.2,8.7,.2,6.2,.65,'#ef4e62');
    face(out,[[-24.62,side*5,8.9],[-24.62,side*8.5,9.3],[-24.62,side*9.5,8],[-24.62,side*6.5,8.3]],'#ef4e62',1.1);
   }else if(model==='suv'){
    boxMesh(out,24.5,y,10.5,.2,6,2.1,'#fff3ce');boxMesh(out,-24.5,side*9,8,.2,1.5,6,'#ef4e62');boxMesh(out,-24.5,side*7,12.3,.2,4,1,'#ef4e62');
   }else if(model==='compact'){
    const n=detail?12:7,light=(x,y,z,r,c)=>face(out,Array.from({length:n},(_,i)=>[x,y+Math.cos(i*Math.PI*2/n)*r,z+Math.sin(i*Math.PI*2/n)*r]),c,1.05);
    light(24.5,y,9,2.2,'#fff3ce');light(-24.5,y,10,2.1,'#ef4e62');
   }else{boxMesh(out,24.5,y,7.5,.16,5.5,1.7,'#fff3ce');boxMesh(out,-24.5,y,8.35,.2,5.3,1.65,'#ef4e62')}
  }
  boxMesh(out,24.1,0,model==='suv'?8:5.8,.22,model==='sport'?14:8,1.6,'#13232d');
  // Distinct tail silhouettes. The rear face is the closest surface in chase view.
  const plateZ=model==='suv'?9.4:model==='compact'?8.4:6.9;
  const rear=(x,y,z,w,h,col,brightness=1)=>face(out,[[x,y-w/2,z],[x,y+w/2,z],[x,y+w/2,z+h],[x,y-w/2,z+h]],col,brightness);
  boxMesh(out,-24.15,0,plateZ-1.42,.55,7.4,2.95,'#22353f');
  rear(-24.47,0,plateZ-1,6.35,2,'#fff1c8');
  boxMesh(out,-23.85,0,model==='suv'?4.4:4.7,1.4,18.3,1.23,'#202e39');
  if(detail){
   // Border follows the slope of the rear glass for every cabin profile.
   const glass=(u,v)=>{
    const x=base[0][0]+v*(top[0][0]-base[0][0]),w=base[1][1]+v*(top[1][1]-base[1][1]);
    return [x-.11,u*w,base[0][2]+v*(top[0][2]-base[0][2])+.06];
   };
   const strip=(left,right,lo,hi,c)=>face(out,[glass(left,lo),glass(right,lo),glass(right,hi),glass(left,hi)],c);
   strip(-1,-.89,0,1,color);strip(.89,1,0,1,color);
   strip(-.89,.89,.92,1,'#203441');strip(-.89,.89,0,.1,'#203441');
   for(let j=1;j<=6;j++)strip(-.86,.86,.1+j*.104,.108+j*.104,'#333738');
   strip(-.3,.3,.85,.91,'#ef4e62');
   if(model==='sedan'){
    // Rolled trunk edge, recessed lower apron and a small enamel badge.
    boxMesh(out,-23.48,0,10.81,1.58,18.3,.34,color);
    rear(-24.301,0,10.24,17.92,.17,'#283039');
    rear(-24.37,0,5.08,17.42,.23,color,.73);
    for(const side of [-1,1]){
     rear(-24.63,side*8.01,7.88,3.98,.20,'#641b29');
     rear(-24.66,side*7.97,8.05,3.7,.17,'#ffb2b5');
     rear(-24.59,side*7.64,5.35,2.1,.24,'#972a43');
    }
    const crest=(x,r,c)=>face(out,Array.from({length:16},(_,i)=>[x,Math.cos(i*Math.PI/8)*r*1.48,9.54+Math.sin(i*Math.PI/8)*r]),c);
    crest(-24.68,.64,'#cadce1');crest(-24.71,.47,'#152633');
    rear(-24.73,0,9.48,.93,.15,'#cadce1');
   }
   if(model==='suv'||model==='compact'){
    face(out,[glass(-.48,.15),glass(.38,.28),glass(.38,.32),glass(-.48,.20)],'#182833');
    boxMesh(out,top[0][0]-1,0,top[0][2]-.42,3.8,top[1][1]*2+.5,.66,color);
   }
   if(model==='sedan'){
    // Recessed panoramic roof.
    face(out,[[-6,-6.2,23.08],[-6,6.2,23.08],[2.5,6.2,23.08],[2.5,-6.2,23.08]],'#203441');
    face(out,[[-5.6,-5.7,23.14],[-5.6,5.7,23.14],[2.1,5.7,23.14],[2.1,-5.7,23.14]],'#31556a');
   }
   rear(-24.52,-2.62,plateZ-.91,.71,1.8,'#487399');
   for(let k=0;k<6;k++)rear(-24.55,-1.7+k*.76,plateZ-.48,k%3===0?.44:.26,.96,'#344654');
   const seam=model==='suv'?12.4:model==='compact'?11.7:9.12;
   rear(-24.44,0,seam,model==='compact'?8.8:9,.48,model==='sport'?'#ef4e62':'#9aaeb5');
   for(const side of [-1,1]){
    if(model==='sedan'||model==='suv'){
     rear(-24.63,side*6.05,seam-.62,3.26,.4,'#ffb2b5');
     rear(-24.65,side*8.46,seam-.45,.66,1.03,'#ffb2b5');
    }
    if(model==='compact'){
     const lens=r=>Array.from({length:10},(_,i)=>[-24.62,side*6.5+r*Math.cos(i*.2*Math.PI),10+r*Math.sin(i*.2*Math.PI)]);
     face(out,lens(1.12),'#972a43');
     rear(-24.7,side*6.5,9.78,1.5,.4,'#ffb2b5');
    }
    const pipe=side*(model==='sport'?6.62:7.4);
    rear(-24.72,pipe,4.36,2.8,1.35,'#9aaeb5');
    rear(-24.77,pipe,4.56,2.3,.91,'#0e1a26');
   }
  }
  if(model==='sport'){
   for(const side of [-1,1]){
    face(out,[[-10,side*12.35,5],[-5,side*12.35,10.6],[1,side*12.15,9.8],[-1,side*12.15,5.2]],'#182c34',.8);
    boxMesh(out,-23.5,side*7,5.5,1.8,2,1.3,'#8a9b9d');
   }
   boxMesh(out,-18,0,12.3,7,17,.4,'#1c3038');for(let x=-21;x<-14;x+=1.4)boxMesh(out,x,0,12.75,.45,16,.20,'#667579');
   boxMesh(out,22,0,4.2,4,21,.7,'#20343b');
  }
  if(p.taxi){boxMesh(out,-2,0,23,9,7,3,'#f8e6ab');for(const side of [-1,1])for(let n=0;n<10;n++)boxMesh(out,-18+n*4,side*12.2,10,3.8,.4,2,n%2?'#f7d96c':'#24303a');for(const side of [-1,1])boxMesh(out,-2,side*3.6,23.5,6,.2,1.3,'#283840')}
  if(p.police){boxMesh(out,-1,0,23,3,14,1,'#243b4c');boxMesh(out,-1,-4,24,2.4,5,1.4,'#56bbfa');boxMesh(out,-1,4,24,2.4,5,1.4,'#f4516e')}
  if(model==='sport'){boxMesh(out,-21,0,15,3.5,25,1,'#263944');for(const y of [-8,8])boxMesh(out,-21,y,11.5,1,1,3.5,'#263944')}
  if(model==='suv'){for(const y of [-7.8,7.8])boxMesh(out,-7,y,26.2,24,1,1,'#34484e');boxMesh(out,-24.6,0,14,.5,20,1,'#273b42')}
  const shape={sport:[1.06,1.03,.82],suv:[1.1,1.08,1.24],compact:[.83,.9,.95]}[p.model];if(shape)for(const f of out){f.pts=f.pts.map(v=>v.map((q,i)=>q*shape[i]));if(f.normals)f.normals=f.normals.map(v=>unit(v.map((q,i)=>q/shape[i])))}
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
   const {sx,sz}=({suv:{sx:1.1,sz:1.24},sport:{sx:1.06,sz:.82},compact:{sx:.83,sz:.95}})[p.model]||{sx:1,sz:1};
   const phase=p.wheelAngle??-((p.x||0)*Math.cos(p.a||0)+(p.y||0)*Math.sin(p.a||0))/(5.25*sz);
   const co=Math.cos(phase),si=Math.sin(phase);
   return mesh.map(f=>f.axle?{...f,pts:f.pts.map(([x,y,z])=>{
    const dx=x/sx-f.axle,dz=z/sz-5.3;
    return [(f.axle+dx*co-dz*si)*sx,y,(5.3+dx*si+dz*co)*sz];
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
   if(!pts.every(pt=>pt.every(Number.isFinite)))continue;faces.push({pts,d,color:tint(f.color,f.light,Math.min(.62,d/1700))})}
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
