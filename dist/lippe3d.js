/* Bad Lippspringe in 3D: streets, squares and brooks once, the houses in squares that are
   built when somebody comes near. Same corners and shader as the rest of the city. */
(function(root){
 const L=root.Lippe||(typeof require==='function'?require('./lippe.js'):null),SIZE=600,FAR=root.matchMedia?.('(pointer: coarse)').matches?2000:3000,hash=L.hash;
 const WALL=['#f3f0e8','#f4f1e8','#efeadd','#f1eee6','#f4f2ec','#ebe4d3','#eee9dc','#f0e3c4','#a8705c','#e9dccb','#dfe2dc','#ecdcae'],TILE=['#8d4434','#a04d38','#7a3a30','#4a4a4c','#55504d','#3f4347','#93503a','#6b4a3e'];
 const up=[0,0,1];
 // Ear clipping for squares, ponds and roofs that are not convex.
 function triangles(p){
  const n=p.length;if(n<3)return [];if(n===3)return [[0,1,2]];
  let area=0;for(let i=0;i<n;i++){const a=p[i],b=p[(i+1)%n];area+=a[0]*b[1]-b[0]*a[1]}
  const id=[...Array(n).keys()];if(area<0)id.reverse();const out=[],cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);let guard=n*n;
  while(id.length>3&&guard-->0){
   let cut=false;
   for(let i=0;i<id.length;i++){
    const a=id[(i+id.length-1)%id.length],b=id[i],c=id[(i+1)%id.length],A=p[a],B=p[b],C=p[c];if(cross(A,B,C)<=1e-7)continue;
    if(id.some(k=>k!==a&&k!==b&&k!==c&&cross(A,B,p[k])>=0&&cross(B,C,p[k])>=0&&cross(C,A,p[k])>=0))continue;
    out.push([a,b,c]);id.splice(i,1);cut=true;break;
   }
   if(!cut)id.splice(0,1);
  }
  if(id.length===3)out.push(id.slice());return out;
 }
 const flat=(o,k,p,c,m,z)=>{for(const t of triangles(p))k.face(o,t.map(i=>[p[i][0],p[i][1],z]),c,m,1,[up,up,up])};
 // A strip along a line. Inner corners are mitred, both ends get a round cap.
 function strip(o,k,p,half,c,m,z,caps=true){
  const n=p.length,side=[];
  for(let i=0;i<n;i++){
   const a=p[Math.max(0,i-1)],b=p[i],d=p[Math.min(n-1,i+1)],u=Math.hypot(b[0]-a[0],b[1]-a[1])||1,v=Math.hypot(d[0]-b[0],d[1]-b[1])||1;
   let nx=i?-(b[1]-a[1])/u:0,ny=i?(b[0]-a[0])/u:0,mx=i<n-1?-(d[1]-b[1])/v:0,my=i<n-1?(d[0]-b[0])/v:0;if(!i){nx=mx;ny=my}if(i===n-1){mx=nx;my=ny}
   let x=nx+mx,y=ny+my,l=x*x+y*y;if(l<.4){x=nx;y=ny;l=1;side.push([x*half,y*half])}else side.push([x*2/l*half,y*2/l*half]);
  }
  for(let i=1;i<n;i++){const a=p[i-1],b=p[i],s=side[i-1],t=side[i];k.face(o,[[a[0]+s[0],a[1]+s[1],z],[b[0]+t[0],b[1]+t[1],z],[b[0]-t[0],b[1]-t[1],z],[a[0]-s[0],a[1]-s[1],z]],c,m,1,[up,up,up,up])}
  if(caps)for(const q of [p[0],p[n-1]]){const ring=[];for(let i=0;i<9;i++)ring.push([q[0]+half*Math.cos(i*Math.PI/4.5),q[1]+half*Math.sin(i*Math.PI/4.5),z]);k.face(o,ring,c,m,1,ring.map(()=>up))}
 }
 // Streets, squares, water and markings. yields now and then, so no frame has to wait.
 function* surfaces(o,k,mark){
  let n=0;const one=function*(x,y,r,draw){const s=o.length/10;draw();mark(s,x,y,r);if(++n%12===0)yield};
  const mid=p=>{const u=p.map(q=>q[0]),v=p.map(q=>q[1]),x=(Math.min(...u)+Math.max(...u))/2,y=(Math.min(...v)+Math.max(...v))/2;return [x,y,Math.max(...p.map(q=>Math.hypot(q[0]-x,q[1]-y)))+30]};
  const look={1:['#2c5a55',4,.05],3:['#56585a',20,.03],4:['#c9bda6',2,.04],6:null,7:null,8:['#7d5a3c',0,.04]};
  for(const a of L.areas)if(look[a.kind])yield* one(...mid(a.pts),()=>{const [c,m,z]=look[a.kind];flat(o,k,a.pts,c,m,z);
   if(a.kind===8)for(let u=a.x0;u<a.x1;u+=5)for(let v=a.y0;v<a.y1;v+=5){const x=u+hash(u,v)*4,y=v+hash(v,u)*4;if(L.inPoly(x,y,a.pts)){const h=3+3*hash(x,y),c=['#d8455a','#f2c14e','#f4f0e4','#8f6bb8'][Math.floor(hash(y,x)*4)];k.face(o,[[x-1.4,y,0],[x+1.4,y,0],[x,y,h]],'#4f7d3a',6);k.face(o,[[x-1.3,y-1.3,h],[x+1.3,y-1.3,h],[x+1.3,y+1.3,h],[x-1.3,y+1.3,h]],c,0)}}});
  for(const s of L.streams)yield* one(...mid(s.pts),()=>{strip(o,k,s.pts,s.half+3,'#7c7a6c',3,.02);strip(o,k,s.pts,s.half,'#2c5a55',4,.05)});
  for(const r of L.roads)if(L.hasPavement(r)||r.link)yield* one(...mid(r.pts),()=>{strip(o,k,r.pts,r.half+(r.link?9:22),'#bfbbae',2,.08);strip(o,k,r.pts,r.half+1.6,'#d4d1c6',3,.1)});
  for(const r of L.roads)yield* one(...mid(r.pts),()=>{const main=r.drive||r.kind===7;strip(o,k,r.pts,r.half,r.surface===1?'#a59c8c':r.surface===2?'#a08f70':main?'#5a5b5c':r.kind===6?'#c2b499':'#8f8b80',r.surface===1||r.kind===6&&r.surface!==2?2:20,r.drive?.155:main?.135:.12)});
  // Broken centre line on the wider streets, clear of every junction.
  const busy=L.nodes.filter(q=>q.out.filter(e=>e.r.drive).length>2),grid=new Map();for(const q of busy){const key=Math.floor(q.x/120)+':'+Math.floor(q.y/120);if(!grid.has(key))grid.set(key,[]);grid.get(key).push(q)}
  const crossing=(x,y)=>{const i=Math.floor(x/120),j=Math.floor(y/120);for(let u=i-1;u<=i+1;u++)for(let v=j-1;v<=j+1;v++)for(const q of grid.get(u+':'+v)||[])if(Math.hypot(q.x-x,q.y-y)<62)return true;return false};
  for(const r of L.roads)if(r.drive&&r.half>36&&r.surface===0)yield* one(...mid(r.pts),()=>{
   let at=0;for(let i=1;i<r.pts.length;i++){const a=r.pts[i-1],b=r.pts[i],l=Math.hypot(b[0]-a[0],b[1]-a[1]),ux=(b[0]-a[0])/l,uy=(b[1]-a[1])/l;
    for(let u=Math.ceil(at/56)*56-at;u<l;u+=56){const v=Math.min(l,u+24),x=a[0]+ux*(u+v)/2,y=a[1]+uy*(u+v)/2;if(!crossing(x,y))strip(o,k,[[a[0]+ux*u,a[1]+uy*u],[a[0]+ux*v,a[1]+uy*v]],.9,'#e9e6da',0,.19,false)}at+=l}
  });
 }
 const bounds=p=>[Math.min(...p.map(q=>q[0])),Math.min(...p.map(q=>q[1])),Math.max(...p.map(q=>q[0])),Math.max(...p.map(q=>q[1]))];
 function normal(q){let x=0,y=0,z=0;for(let i=0;i<q.length;i++){const a=q[i],b=q[(i+1)%q.length];x+=(a[1]-b[1])*(a[2]+b[2]);y+=(a[2]-b[2])*(a[0]+b[0]);z+=(a[0]-b[0])*(a[1]+b[1])}const l=Math.hypot(x,y,z)||1,s=z<0?-1:1;return [x/l*s,y/l*s,z/l*s]}
 // The row of the sign texture. 15 signs belong to the main island, see City3D.shops.
 const signOf=h=>h.trade?14+h.trade:({'Rathaus Bad Lippspringe':29,Kongresshaus:30,Prinzenpalais:31})[h.name]??-1;
 function house(o,k,h){
  const r=i=>hash(h.id*3.7+i,h.id*.31),old=h.kind===5,church=h.kind===3,big=h.kind===4,shed=h.kind===1;
  const wall=church||old?'#b9a98d':h.wall&&!shed?h.wall:shed?['#d8d2c4','#c9bfae','#b7aa98'][Math.floor(r(1)*3)]:WALL[Math.floor(r(1)*WALL.length)],tile=church?'#4b4f54':TILE[Math.floor(r(2)*TILE.length)],door=L.door(h),sign=signOf(h);
  let garage=null,terrace=null;
  for(const p of h.parts){
   const open=p.open||h.kind===2;let largest=null,size=0;
   for(const q of p.polys){
    const n=normal(q),[x0,y0,x1,y1]=bounds(q),a=(x1-x0)*(y1-y0);if(a>size&&n[2]<.985){size=a;largest={q,n}}
    for(const t of triangles(q))k.face(o,t.map(i=>q[i]),old?'#9d917b':q.color||(n[2]>.99?'#77756e':tile),old?3:22,q.color?1:.9+.2*r(5),[n,n,n]);
   }
   if(open){
    const base=p.open?34:0;
    for(const [a,b] of p.edges){k.face(o,[[a[0],a[1],Math.max(0,a[2]-(base?Math.max(4,a[2]-base):4))],[b[0],b[1],Math.max(0,b[2]-(base?Math.max(4,b[2]-base):4))],b,a],base?wall:'#8b8f8c',base?3:5);if(!p.open)k.box(o,a[0]-1,a[1]-1,2,2,0,a[2],'#8a8f90',5)}
    continue;
   }
   for(const [a,b,q] of p.edges){
    const l=Math.hypot(b[0]-a[0],b[1]-a[1]);let nx=(b[1]-a[1])/l,ny=-(b[0]-a[0])/l;const mx=(a[0]+b[0])/2,my=(a[1]+b[1])/2;if(L.inPoly(mx+nx*.8,my+ny*.8,q)){nx=-nx;ny=-ny}
    const low=Math.min(a[2],b[2]),next=Math.min(...[.2,.5,.8].map(t=>L.roof(a[0]+(b[0]-a[0])*t+nx*3,a[1]+(b[1]-a[1])*t+ny*3,p)));
    if(next>=Math.max(a[2],b[2])-3)continue;
    const plain=shed||church||old||l<17||low<22||next>18,tall=big||low>70?38:34,floors=Math.max(1,Math.round(low/tall)),fh=low/floors,cells=Math.max(1,Math.round(l/(big?30:27))),shop=h.trade&&door&&L.toLine(door.wx,door.wy,a,b).d<2;
    const size2=shop?fh+200:fh,N=u=>[nx*size2,ny*size2,plain?-1:u];
    k.face(o,[[a[0],a[1],0],[b[0],b[1],0],[b[0],b[1],low],[a[0],a[1],low]],wall,church||old?3:21,1,church||old?[N(0),N(0),N(0),N(0)].map(()=>[nx,ny,0]):[N(0),N(cells),N(cells),N(0)]);
    if(Math.abs(a[2]-b[2])>.5)k.face(o,a[2]>b[2]?[[a[0],a[1],low],[b[0],b[1],low],a]:[[a[0],a[1],low],[b[0],b[1],low],b],wall,church||old?3:21,1,church||old?[[nx,ny,0],[nx,ny,0],[nx,ny,0]]:[[nx*fh,ny*fh,-1],[nx*fh,ny*fh,-1],[nx*fh,ny*fh,-1]]);
    // The castle is a ruin: broken crowns of the walls and small, dark openings.
    if(old){for(let u=0,i=0;u<l;u+=9,i++){const s=hash(a[0]+u,a[1]+i),w=Math.min(9,l-u),H=s*15;if(H>3){const c=(t,d)=>[a[0]+(b[0]-a[0])/l*t-nx*d,a[1]+(b[1]-a[1])/l*t-ny*d],P=[c(u,-.1),c(u+w,-.1),c(u+w,7),c(u,7)];for(let m=0;m<4;m++){const q=P[m],v=P[(m+1)%4];k.face(o,[[...q,low-1],[...v,low-1],[...v,low+H],[...q,low+H]],'#a2927a',3)}k.face(o,P.map(q=>[...q,low+H]),'#8f8069',3)}}
     for(let u=30,i=0;u<l-20;u+=52,i++)for(const z of [34,92])if(z<low-26&&hash(u+a[0],z)>.35){const c=t=>[a[0]+(b[0]-a[0])/l*t+nx*.3,a[1]+(b[1]-a[1])/l*t+ny*.3];k.face(o,[[...c(u-4),z],[...c(u+4),z],[...c(u+4),z+13],[...c(u),z+18],[...c(u-4),z+13]],'#15171a',0)}}
    const at=(u,d,z)=>[a[0]+(b[0]-a[0])/l*u+nx*d,a[1]+(b[1]-a[1])/l*u+ny*d,z],pane=(u,v,z,Z,d,c,m)=>k.face(o,[at(u,d,z),at(v,d,z),at(v,d,Z),at(u,d,Z)],c,m,1,[[nx,ny,0],[nx,ny,0],[nx,ny,0],[nx,ny,0]]);
    if(church&&low>55&&l>34){const n=Math.floor(l/42)||1,w=l/n;for(let i=0;i<n;i++){const u=w*(i+.5),z=low*.72;pane(u-7.4,u+7.4,low*.2-1,z,.15,'#d8cdb6',3);pane(u-5.8,u+5.8,low*.2,z,.3,'#1e2c38',5);k.face(o,[at(u-5.8,.3,z),at(u+5.8,.3,z),at(u,.3,z+11)],'#1e2c38',5)}}
    // Roofs stand out a little, with a gutter along the eaves.
    if(!old&&next<low-4){
     const n=normal(q);
     if(n[2]<.985){const d=Math.abs(a[2]-b[2])<1?5.5:3.4,A=[a[0]+nx*d,a[1]+ny*d],B=[b[0]+nx*d,b[1]+ny*d],za=Math.max(a[2]-9,Math.min(a[2]+2,L.level(q,...A))),zb=Math.max(b[2]-9,Math.min(b[2]+2,L.level(q,...B)));k.face(o,[a,b,[...B,zb],[...A,za]],q.color||tile,22,.95,[n,n,n,n]);k.face(o,[[...A,za],[...B,zb],[...B,zb-1.8],[...A,za-1.8]],d>5?'#7d8385':'#ded8ca',d>5?5:3);
     }else if(!shed)k.face(o,[[a[0]+nx*.6,a[1]+ny*.6,a[2]-3.5],[b[0]+nx*.6,b[1]+ny*.6,b[2]-3.5],[b[0]+nx*.6,b[1]+ny*.6,b[2]+1.6],[a[0]+nx*.6,a[1]+ny*.6,a[2]+1.6]],'#c9c5b8',5);
    }
    // A pair of windows below the gable.
    if(!plain&&Math.abs(a[2]-b[2])>26&&l>20){const high=a[2]>b[2],e=8.5,u=high?e:l-e;const z=low+5;if(Math.abs(a[2]-b[2])*(1-(e+6)/l)>24){pane(u-5.6,u+5.6,z-1,z+16,.15,'#eeeae0',3);pane(u-4.6,u+4.6,z,z+15,.3,'#31424d',5)}}
    // Rain pipes at the corners, and a wide glass door towards the garden in the south.
    if(!old&&!church&&!shed&&l>40&&next<low-4&&Math.abs(a[2]-b[2])<1){const u=2.2;k.box(o,at(u,.9,0)[0]-.45,at(u,.9,0)[1]-.45,.9,.9,0,low-2,'#8a9092',5)}
    if(h.kind===0&&!h.trade&&!plain&&ny>.35&&l>46&&next<5&&!(door&&L.toLine(door.wx,door.wy,a,b).d<2)&&(!terrace||l>terrace.l))terrace={l,pane,cell:l/cells,n:cells};
    if(shed&&l>22&&l<62&&low>20&&next<5&&(!garage||l<garage.l))garage={l,pane};
   }
   if(largest&&!church&&!old&&!shed){
    const {q,n}=largest,c=[0,1,2].map(i=>q.reduce((s,v)=>s+v[i],0)/q.length),f=Math.hypot(n[0],n[1]),t=[-n[1]/f,n[0]/f,0],s=[-n[0]/f*n[2],-n[1]/f*n[2],f];
    const pos=(u,v,w)=>[0,1,2].map(i=>c[i]+t[i]*u+s[i]*v+n[i]*w),inside=(u,v)=>{const x=pos(u,v,0);return L.inPoly(x[0],x[1],q)},tileQuad=(u,v,a,b,w,col,m)=>k.face(o,[pos(u-a,v-b,w),pos(u+a,v-b,w),pos(u+a,v+b,w),pos(u-a,v+b,w)],col,m,1,[n,n,n,n]),fits=(u,v,a,b)=>[[-a,-b],[a,-b],[a,b],[-a,b]].every(([x,y])=>inside(u+x,v+y));
    if((h.solar??r(7)>.72)&&n[1]>.1&&fits(0,0,26,15)){for(let i=-2;i<3;i++)for(const j of [-1,1])tileQuad(i*10.4,j*7.6,4.9,7.2,1,'#1b2740',5)}
    else if(r(8)>.35)for(const u of big?[-40,0,40]:[-22,22])if(fits(u,0,8,10)){tileQuad(u,0,5.6,7.6,.7,'#4a4f52',5);tileQuad(u,0,4.6,6.6,1.1,'#5d7c8c',5)}
    if(r(9)>.25){let v=0;while(v<80&&inside(0,v+4))v+=4;const x=pos((r(10)-.5)*18,Math.max(0,v-5),0);if(L.inPoly(x[0],x[1],q))k.box(o,x[0]-3.2,x[1]-3.2,6.4,6.4,x[2]-9,x[2]+13,r(11)>.5?'#8f5a48':'#9b968c',3)}
   }
  }
  if(terrace){const m=terrace.cell*(Math.floor(terrace.n/2)+.5),p=terrace.pane;p(m-13,m+13,0,26.5,.4,'#eeebe2',3);for(const s of [-1,1])p(m+Math.min(s*.6,s*12),m+Math.max(s*.6,s*12),1.4,25.4,.55,'#27343c',5);p(m+1.2,m+1.7,11,14,.7,'#c9ccca',5)}
  if(garage){const m=garage.l/2,w=Math.min(15,m-3);garage.pane(m-w,m+w,0,19,.35,['#e9e7df','#7b6a55','#8d9497'][Math.floor(r(12)*3)],5);for(const z of [5,9.5,14])garage.pane(m-w,m+w,z,z+.5,.45,'#6e7476',5)}
  if(door){
   const tx=-door.ny,ty=door.nx,at=(u,d,z)=>[door.wx+tx*u+door.nx*d,door.wy+ty*u+door.ny*d,z],n=[door.nx,door.ny,0],quad=(u,v,z,Z,d,c,m=0,nn=[n,n,n,n])=>k.face(o,[at(u,d,z),at(v,d,z),at(v,d,Z),at(u,d,Z)],c,m,1,nn);
   const block=(u,v,d,D,z,Z,c,m=3)=>{quad(u,v,z,Z,D,c,m);for(const w of [u,v])k.face(o,[at(w,d,z),at(w,D,z),at(w,D,Z),at(w,d,Z)],c,m);for(const w of [z,Z])k.face(o,[at(u,d,w),at(v,d,w),at(v,D,w),at(u,D,w)],c,m)};
   const wide=h.trade||big||church?11:7;
   block(-wide-1.6,wide+1.6,0,.8,0,28.5,'#eeeae0');quad(-wide,wide,0,27,1,h.trade||big?'#2b3b44':church?'#5a3d28':['#5b4030','#2f4a44','#7b2f2a','#e7e4da','#39485a'][Math.floor(r(13)*5)],h.trade||big?5:16);
   if(!h.trade&&!church)quad(-3.4,3.4,15,23,1.15,'#9fb4bd',5);quad(wide-2,wide-1.2,11,13.6,1.3,'#d9c48f',5);block(-wide-3,wide+3,0,7,0,1.3,'#a8a297');
   if(!h.trade&&!church&&r(14)>.4)block(-wide-5,wide+5,0,12,30,31.2,r(15)>.5?'#6f7a7c':'#87563f',5);
   if(sign>=0){const w=Math.min(36,Math.max(16,door.l/2-2)),z=31,tall=w/4;block(-w-.7,w+.7,0,1.2,z-.7,z+tall+.7,'#2c3236',5);const t=(u,v)=>[u,(sign+v)/32,0],flip=1;quad(-w,w,z,z+tall,1.4,'#ffffff',10,flip?[t(1,1),t(0,1),t(0,0),t(1,0)]:0);
    if(h.trade){const c=['#b5483a','#2f6b62','#d9a441','#41597a','#7a4a6b'][Math.floor(r(16)*5)];for(let i=0;i<8;i++){const u=-w+i*w/4,v=u+w/4;k.face(o,[at(u,.6,30),at(v,.6,30),at(v,13,25.5),at(u,13,25.5)],i%2?c:'#f2ede0',0)}}}
   // Cafes put tables outside.
   if((h.trade===1||h.trade===2)&&door.l>40)for(const u of [-30,30]){const q=at(u,20,0);if(!L.solid(q[0],q[1],9)&&!L.roadAt(q[0],q[1],3)?.r.drive){k.box(o,q[0]-4,q[1]-4,8,8,8.6,9.3,'#8d6039',16);k.box(o,q[0]-.5,q[1]-.5,1,1,0,26,'#d9d6cc',5);const ring=i=>[q[0]+15*Math.cos(i*Math.PI/4),q[1]+15*Math.sin(i*Math.PI/4),24];for(let i=0;i<8;i++)k.face(o,[[q[0],q[1],29],ring(i),ring(i+1)],i%2?'#f2ede0':'#c4543f',0)}}
  }
 }
 function thing(o,k,p){
  const {x,y,kind}=p;
  if(kind===2){for(let i=0;i<3;i++)k.box(o,x-10,y-2+i*2,20,1.5,4.6,5.2,'#8d6039',16);for(let i=0;i<2;i++)k.box(o,x-10,y+3.6,20,.5,6.6+i*2.2,8.2+i*2.2,'#8d6039',16);for(const u of [-8,7])k.box(o,x+u,y-2,1,6,0,4.6,'#2b3538',5)}
  else if(kind===4){k.box(o,x-.5,y-.5,1,1,0,31,'#8c9294',5);k.box(o,x-4,y-.3,8,.6,24,31,'#1f6b45',5);k.face(o,[[x-2.6,y-.5,26],[x+2.6,y-.5,26],[x+2.6,y-.5,29.4],[x-2.6,y-.5,29.4]],'#f2c230',7)}
  else if(kind===5){const ring=(r,z)=>Array.from({length:14},(_,i)=>[x+r*Math.cos(i*Math.PI/7),y+r*Math.sin(i*Math.PI/7),z]),a=ring(15,0),b=ring(15,6),c=ring(12.5,6),d=ring(12.5,4.6);for(let i=0;i<14;i++){const j=(i+1)%14;k.face(o,[a[i],a[j],b[j],b[i]],'#a79f8d',3);k.face(o,[b[i],b[j],c[j],c[i]],'#b9b1a0',3);k.face(o,[c[i],c[j],d[j],d[i]],'#8b8474',3)}k.face(o,d,'#5b93a0',5);k.pipe(o,[[x,y,0],[x,y,13],[x,y,15]],[2.6,1.7,3.6],'#a79f8d',3,8);for(let i=0;i<7;i++){const t=i*.9;k.pipe(o,[[x,y,15],[x+3*Math.cos(t),y+3*Math.sin(t),19],[x+7*Math.cos(t),y+7*Math.sin(t),14],[x+9*Math.cos(t),y+9*Math.sin(t),5]],[.3,.35,.35,.4],'#d6eaf0',5,4)}}
  else if(kind===6)k.box(o,x-2,y-2,4,4,0,10,'#4b5a55',5);
  else if(kind===7){k.box(o,x-3,y-2,6,4,0,3,'#3a3f41',5);k.box(o,x-4,y-2.6,8,5.2,3,15,'#f0c419',5)}
  else if(kind===8){k.box(o,x-7,y-7,14,14,0,4,'#a49b89',3);k.box(o,x-4,y-4,8,8,4,22,'#b5ab97',3);k.box(o,x-5,y-5,10,10,22,24,'#a49b89',3)}
 }
 // Blue name plates, readable from both sides. The names are in the right half of the sign texture.
 function post(o,k,p){
  k.pipe(o,[[p.x,p.y,0],[p.x,p.y,39.5]],[.55,.5],'#9aa1a3',5,8);
  p.plates.forEach((t,i)=>{
   const w=Math.min(482,t.name.length*16+34),W=w/48*4.3,co=Math.cos(t.a),si=Math.sin(t.a),z=i?30:34.9,at=(u,d,h)=>[p.x+co*u-si*d,p.y+si*u+co*d,z+h],v0=t.row*48/4096,v1=(t.row*48+46)/4096,u1=1.004+w/512,uv=(u,v)=>[u,v,0];
   k.face(o,[at(-.6,-.16,-.2),at(W+.2,-.16,-.2),at(W+.2,-.16,4.5),at(-.6,-.16,4.5)],'#d9dddd',5);k.face(o,[at(-.6,.16,-.2),at(W+.2,.16,-.2),at(W+.2,.16,4.5),at(-.6,.16,4.5)],'#d9dddd',5);
   k.face(o,[at(0,.3,0),at(W,.3,0),at(W,.3,4.3),at(0,.3,4.3)],'#ffffff',10,1,[uv(1.004,v1),uv(u1,v1),uv(u1,v0),uv(1.004,v0)]);
   k.face(o,[at(0,-.3,0),at(W,-.3,0),at(W,-.3,4.3),at(0,-.3,4.3)],'#ffffff',10,1,[uv(u1,v1),uv(1.004,v1),uv(1.004,v0),uv(u1,v0)]);
  });
 }
 function lines(o,k,i,j){
  for(const f of L.fences)for(let n=1;n<f.pts.length;n++){
   const a=f.pts[n-1],b=f.pts[n];if(Math.floor((a[0]+b[0])/2/SIZE)!==i||Math.floor((a[1]+b[1])/2/SIZE)!==j)continue;
   const l=Math.hypot(b[0]-a[0],b[1]-a[1])||1,w=f.kind===1?4:f.kind===2?1.8:.35,H=f.kind===1?15:f.kind===2?12:12,nx=-(b[1]-a[1])/l*w,ny=(b[0]-a[0])/l*w,c=f.kind===1?'#4f7a3c':f.kind===2?'#a69d8c':'#6a7274',m=f.kind===1?6:f.kind===2?3:5;
   const q=(p,s,z)=>[p[0]+nx*s,p[1]+ny*s,z];
   if(f.kind===3){for(const z of [5,11])k.face(o,[q(a,1,z),q(b,1,z),q(b,1,z+.8),q(a,1,z+.8)],c,m);for(let u=0;u<l;u+=14)k.box(o,a[0]+(b[0]-a[0])/l*u-.4,a[1]+(b[1]-a[1])/l*u-.4,.8,.8,0,H,c,m);continue}
   for(const s of [-1,1])k.face(o,[q(a,s,0),q(b,s,0),q(b,s,H),q(a,s,H)],c,m);k.face(o,[q(a,-1,H),q(b,-1,H),q(b,1,H),q(a,1,H)],c,m);
  }
 }
 const squares=new Map();for(const h of L.houses){const key=Math.floor((h.x0+h.x1)/2/SIZE)+':'+Math.floor((h.y0+h.y1)/2/SIZE);if(!squares.has(key))squares.set(key,[]);squares.get(key).push(h)}
 function* square(o,k,i,j){for(const h of squares.get(i+':'+j)||[]){house(o,k,h);yield}for(const p of L.scenery(i,j).things)thing(o,k,p);for(const p of L.posts)if(Math.floor(p.x/SIZE)===i&&Math.floor(p.y/SIZE)===j)post(o,k,p);yield;lines(o,k,i,j)}
 // --- what is in graphics memory. Each job works a few milliseconds per frame.
 let ground=null,job=null,live=new Map();
 const now=()=>typeof performance==='undefined'?Date.now():performance.now();
 function start(kind,kit,grow){
  const o=grow(),ranges=[],mark=(s,x,y,r)=>ranges.push({start:s,end:o.length/10,x,y,r});
  return {...kind,o,ranges,steps:kind.ground?surfaces(o,kit,mark):square(o,kit,kind.i,kind.j)};
 }
 function tick(s,gl,kit,tools){
  if(s.x<1100||s.inside)return;
  const wanted=[];
  if(!ground)wanted.push({ground:true,d:-1});
  const i0=Math.floor(s.x/SIZE),j0=Math.floor(s.y/SIZE),n=Math.ceil(FAR/SIZE);
  if(s.x>2200)for(let i=i0-n;i<=i0+n;i++)for(let j=j0-n;j<=j0+n;j++){const key=i+':'+j,x=(i+.5)*SIZE,y=(j+.5)*SIZE,d=Math.hypot(x-s.x,y-s.y);if(d>FAR+420||live.has(key)||!L.inTown(x,y))continue;wanted.push({key,i,j,d:d-((x-s.x)*Math.cos(s.yaw)+(y-s.y)*Math.sin(s.yaw)>0?400:0)})}
  for(const [key,c] of live)if(Math.hypot(c.x-s.x,c.y-s.y)>FAR+1100){if(c.buffer)gl.deleteBuffer(c.buffer);live.delete(key)}
  if(!job&&!wanted.length)return;
  // Right after an arrival everything close is built at once, later only a little per frame.
  const near=wanted.length&&Math.min(...wanted.map(w=>w.d))<500,end=now()+(near?24:kit.coarse?3:4.5);
  do{
   if(!job){if(!wanted.length)break;wanted.sort((a,b)=>a.d-b.d);job=start(wanted.shift(),kit,tools.growing)}
   if(job.steps.next().done){
    const count=job.o.length/10;let buffer=null;
    if(count){buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,tools.compact(job.o.data.subarray(0,job.o.length)),gl.STATIC_DRAW)}
    if(job.ground)ground={buffer,count,ranges:job.ranges};else live.set(job.key,{buffer,count,x:(job.i+.5)*SIZE,y:(job.j+.5)*SIZE});
    job=null;
   }
  }while(now()<end);
 }
 function draw(s,gl,bind,shadow,reach){
  if(s.inside||s.x<1100)return;
  const co=Math.cos(s.yaw),si=Math.sin(s.yaw),tan=Math.tan((s.fov||74)*Math.PI/360);
  const hidden=(x,y,r)=>{const dx=x-s.x,dy=y-s.y,d=dx*co+dy*si;return shadow?dx*dx+dy*dy>(reach+r)**2:d+r<0||d-r>FAR||Math.abs(dy*co-dx*si)>d*tan+r*(1+tan)};
  if(ground&&!shadow){
   bind(ground.buffer);let from=-1,to=-1;
   for(const c of ground.ranges){if(hidden(c.x,c.y,c.r))continue;if(c.start!==to){if(from>=0)gl.drawArrays(gl.TRIANGLES,from,to-from);from=c.start}to=c.end}
   if(from>=0)gl.drawArrays(gl.TRIANGLES,from,to-from);
  }
  for(const c of live.values())if(c.count&&!hidden(c.x,c.y,560)){bind(c.buffer);gl.drawArrays(gl.TRIANGLES,0,c.count)}
 }
 const api={surfaces,square,triangles,tick,draw,signOf,squares,ready:()=>!!ground&&!job,reset(){ground=job=null;live=new Map()}};
 if(typeof module!=='undefined'&&module.exports)module.exports=api;root.Lippe3D=api;
})(typeof window==='undefined'?globalThis:window);
