/* Bad Lippspringe as the second island: the real streets, houses and water within 700 m
   around the Marktplatz at true size. The data come from lippspringe-data.js. Everything
   here works in world units (12.3 units are one metre). */
(function(root){
 const DATA=root.LippeData||(typeof require==='function'?require('./lippspringe-data.js'):null);
 // Real colours of roofs and walls and the places of the trees, see scripts/color-lippspringe.mjs.
 const COLORS=root.LippeColors||(()=>{try{return require('./lippspringe-colors.js')}catch{return null}})();
 const unpack=(s,A)=>{if(!s)return [];const raw=typeof atob==='function'?atob(s):Buffer.from(s,'base64').toString('binary'),b=new Uint8Array(raw.length);for(let i=0;i<raw.length;i++)b[i]=raw.charCodeAt(i);return new A(b.buffer)};
 const tone=n=>n>1?[(n>>11)/31,(n>>5&63)/63,(n&31)/31]:null;
 const U=1.23,C={x:12500,y:5536},R=DATA.radius*12.3,CELL=180;
 const X=v=>C.x+v*U,Y=v=>C.y+v*U,hash=(a,b=0)=>{const n=Math.sin(a*12.9898+b*78.233)*43758.5453;return n-Math.floor(n)};
 const path=flat=>{const out=[];for(let i=0;i<flat.length;i+=2)out.push([X(flat[i]),Y(flat[i+1])]);return out};
 const inPoly=(x,y,p)=>{let c=false;for(let i=0,j=p.length-1;i<p.length;j=i++){const a=p[i],b=p[j];if(a[1]>y!==b[1]>y&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])c=!c}return c};
 const toLine=(x,y,a,b)=>{const u=b[0]-a[0],v=b[1]-a[1];let t=((x-a[0])*u+(y-a[1])*v)/(u*u+v*v||1);t=t<0?0:t>1?1:t;return {d:Math.hypot(x-a[0]-u*t,y-a[1]-v*t),t,x:a[0]+u*t,y:a[1]+v*t}};
 // Things sorted into squares of 180 units, so every question only looks nearby.
 function index(){
  const cells=new Map();
  return {cells,add(x0,y0,x1,y1,item){for(let i=Math.floor(x0/CELL);i<=Math.floor(x1/CELL);i++)for(let j=Math.floor(y0/CELL);j<=Math.floor(y1/CELL);j++){const k=i*4096+j;let l=cells.get(k);if(!l)cells.set(k,l=[]);l.push(item)}},
   at(x,y){return cells.get(Math.floor(x/CELL)*4096+Math.floor(y/CELL))||none}};
 }
 const none=[],inTown=(x,y)=>x>3500&&(x-C.x)**2+(y-C.y)**2<(R+1200)**2;
 // The bridge ends at x 3534. A country road joins it to Auguste-Viktoria-Allee.
 const GATE=[3600,2160],KINDS=DATA.kinds,DRIVE=6;
 const roads=DATA.roads.map(([kind,wide,surface,name,line])=>({kind,half:wide*U/2,surface,name:DATA.names[name],pts:path(line),drive:kind<DRIVE}));
 {
  const end=path([-6433,-2760])[0];
  roads.push({kind:3,half:41,surface:0,name:'Auguste-Viktoria-Allee',pts:[[3480,2160],GATE,[3900,2166],[4180,2148],[4400,2122],end],drive:true,link:true});
 }
 const areas=DATA.areas.map(([kind,name,line])=>({kind,name:DATA.names[name],pts:path(line)}));
 const streams=DATA.streams.map(([wide,name,line])=>({half:wide*U/2,name:DATA.names[name],pts:path(line)}));
 const fences=DATA.lines.map(([kind,line])=>({kind,pts:path(line)}));
 const spots=[];for(let i=0;i<DATA.points.length;i+=3)spots.push({kind:DATA.points[i],x:X(DATA.points[i+1]),y:Y(DATA.points[i+2])});
 {const t=unpack(COLORS?.trees,Int16Array);for(let i=0;i<t.length;i+=3)spots.push({kind:1,x:X(t[i]),y:Y(t[i+1]),size:t[i+2]/100})}
 // --- houses
 const houses=[],parts=index(),roofTones=unpack(COLORS?.roofs,Uint16Array),wallTones=unpack(COLORS?.walls,Uint16Array);let roofAt=0;
 {
  const raw=typeof atob==='function'?atob(DATA.packed):Buffer.from(DATA.packed,'base64').toString('binary'),bytes=new Uint8Array(raw.length);for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
  const n=new Int16Array(bytes.buffer);let i=0;
  while(i<n.length){
   const ox=n[i++],oy=n[i++],flags=n[i++]&65535,count=n[i++],h={id:houses.length,x:X(ox),y:Y(oy),kind:flags&7,trade:flags>>3&31,name:DATA.names[flags>>8],wall:tone(wallTones[houses.length]),solar:COLORS?.solar?COLORS.solar.includes(houses.length):undefined,parts:[],x0:1e9,y0:1e9,x1:-1e9,y1:-1e9,top:0};
   for(let a=0;a<count;a++){
    const p={house:h,polys:[],edges:[],x0:1e9,y0:1e9,x1:-1e9,y1:-1e9,top:0};
    for(let b=n[i++];b>0;b--){const poly=[];for(let c=n[i++];c>0;c--){const v=[X(ox+n[i++]),Y(oy+n[i++]),n[i++]*U];poly.push(v);p.x0=Math.min(p.x0,v[0]);p.x1=Math.max(p.x1,v[0]);p.y0=Math.min(p.y0,v[1]);p.y1=Math.max(p.y1,v[1]);p.top=Math.max(p.top,v[2])}poly.color=tone(roofTones[roofAt++]);p.polys.push(poly)}
    // Edges that two roof surfaces share at the same height are ridges. All others are walls.
    const key=(v,w)=>[v,w].map(q=>Math.round(q[0]*2)+','+Math.round(q[1]*2)+','+Math.round(q[2]/2)).join(),seen=new Set();
    for(const q of p.polys)q.forEach((v,k)=>seen.add(key(v,q[(k+1)%q.length])));
    for(const q of p.polys)q.forEach((v,k)=>{const w=q[(k+1)%q.length];if(!seen.has(key(w,v))&&Math.hypot(v[0]-w[0],v[1]-w[1])>1)p.edges.push([v,w,q])});
    h.parts.push(p);parts.add(p.x0-20,p.y0-20,p.x1+20,p.y1+20,p);
    h.x0=Math.min(h.x0,p.x0);h.y0=Math.min(h.y0,p.y0);h.x1=Math.max(h.x1,p.x1);h.y1=Math.max(h.y1,p.y1);h.top=Math.max(h.top,p.top);
   }
   houses.push(h);
  }
 }
 const inPart=(p,x,y)=>x>=p.x0&&x<=p.x1&&y>=p.y0&&y<=p.y1&&p.polys.some(q=>inPoly(x,y,q));
 // Passages: where a street or path leads through a house, that part stands open.
 for(const r of roads)for(let i=1;i<r.pts.length;i++){
  const [a,b]=[r.pts[i-1],r.pts[i]],l=Math.hypot(b[0]-a[0],b[1]-a[1]),n=Math.ceil(l/12);
  for(let k=0;k<=n;k++){const x=a[0]+(b[0]-a[0])*k/n,y=a[1]+(b[1]-a[1])*k/n;for(const p of parts.at(x,y))if(!p.open&&p.house.kind!==2&&inPart(p,x,y)){p.hits=(p.hits||0)+1;if(r.drive||p.hits>2&&p.house.kind!==3)p.open=true}}
 }
 // Height of a roof surface above one point.
 function level(q,x,y){
  let nx=0,ny=0,nz=0;for(let i=0;i<q.length;i++){const a=q[i],b=q[(i+1)%q.length];nx+=(a[1]-b[1])*(a[2]+b[2]);ny+=(a[2]-b[2])*(a[0]+b[0]);nz+=(a[0]-b[0])*(a[1]+b[1])}
  return Math.abs(nz)<1e-6?q[0][2]:q[0][2]-(nx*(x-q[0][0])+ny*(y-q[0][1]))/nz;
 }
 function roof(x,y,skip=null){let top=0;for(const p of parts.at(x,y))if(p!==skip&&x>=p.x0&&x<=p.x1&&y>=p.y0&&y<=p.y1)for(const q of p.polys)if(inPoly(x,y,q))top=Math.max(top,level(q,x,y));return top}
 function solid(x,y,r=0){
  if(!inTown(x,y))return false;
  for(const p of r>19?around(x,y,r):parts.at(x,y)){
   if(p.open||p.house.kind===2||x<p.x0-r||x>p.x1+r||y<p.y0-r||y>p.y1+r)continue;
   if(inPart(p,x,y))return true;
   if(r>0)for(const e of p.edges)if(toLine(x,y,e[0],e[1]).d<r)return true;
  }
  return false;
 }
 function around(x,y,r){const set=new Set();for(let u=Math.floor((x-r)/CELL);u<=Math.floor((x+r)/CELL);u++)for(let v=Math.floor((y-r)/CELL);v<=Math.floor((y+r)/CELL);v++)for(const p of parts.cells.get(u*4096+v)||none)set.add(p);return set}
 // First wall along a line, in multiples of (dx,dy). Infinity if the view is free.
 function ray(x,y,dx,dy,max=1){
  const l=Math.hypot(dx,dy)*max;if(!(l>0)||!inTown(x,y)&&!inTown(x+dx*max,y+dy*max))return Infinity;
  let best=Infinity,last=null;const n=Math.ceil(l/60),done=new Set();
  for(let k=0;k<=n;k++){
   const t=max*k/n,list=parts.at(x+dx*t,y+dy*t);if(list===last)continue;last=list;
   for(const p of list){
    if(done.has(p)||p.open||p.house.kind===2)continue;done.add(p);
    for(const [a,b] of p.edges){const u=b[0]-a[0],v=b[1]-a[1],d=dx*v-dy*u;if(Math.abs(d)<1e-9)continue;const s=((a[0]-x)*v-(a[1]-y)*u)/d,w=((a[0]-x)*dy-(a[1]-y)*dx)/d;if(s>0&&s<=max&&w>=0&&w<=1&&s<best)best=s}
   }
   if(best<t-60/l*max)break;
  }
  return best;
 }
 // --- ground
 const ways=index(),wet=index(),land=index();
 roads.forEach(r=>{for(let i=1;i<r.pts.length;i++){const a=r.pts[i-1],b=r.pts[i],m=r.half+30;ways.add(Math.min(a[0],b[0])-m,Math.min(a[1],b[1])-m,Math.max(a[0],b[0])+m,Math.max(a[1],b[1])+m,{r,a,b})}});
 streams.forEach(r=>{for(let i=1;i<r.pts.length;i++){const a=r.pts[i-1],b=r.pts[i],m=r.half+6;wet.add(Math.min(a[0],b[0])-m,Math.min(a[1],b[1])-m,Math.max(a[0],b[0])+m,Math.max(a[1],b[1])+m,{r,a,b})}});
 for(const a of areas){const u=a.pts.map(p=>p[0]),v=a.pts.map(p=>p[1]);Object.assign(a,{x0:Math.min(...u),x1:Math.max(...u),y0:Math.min(...v),y1:Math.max(...v)});(a.kind===1?wet:land).add(a.x0,a.y0,a.x1,a.y1,a)}
 // The street or path under one point, asphalt before paving.
 function roadAt(x,y,more=0){let best=null;for(const s of ways.at(x,y)){if(best&&best.r.drive&&!s.r.drive)continue;const q=toLine(x,y,s.a,s.b);if(q.d<=s.r.half+more&&(!best||!best.r.drive&&s.r.drive||q.d<best.d))best={r:s.r,d:q.d}}return best}
 // 0 on dry land, .45 in a brook, 1 in the middle of a pond.
 function water(x,y){
  let depth=0;const list=wet.at(x,y);if(!list.length)return 0;
  for(const s of list){
   if(s.r){const d=toLine(x,y,s.a,s.b).d;if(d<s.r.half)depth=Math.max(depth,.45*Math.min(1,(s.r.half-d)/6))}
   else if(inPoly(x,y,s.pts)){let d=99;for(let i=0;i<s.pts.length;i++)d=Math.min(d,toLine(x,y,s.pts[i],s.pts[(i+1)%s.pts.length]).d);depth=Math.max(depth,Math.min(1,d/14))}
  }
  return depth&&roadAt(x,y)?0:depth;
 }
 const hasPavement=r=>r.drive&&r.kind<5&&!r.link;
 function ground(x,y){
  const r=roadAt(x,y);if(r)return r.r.surface===1?'stone':r.r.surface===2?'sand':r.r.drive||r.r.kind===7?'road':'stone';
  for(const a of land.at(x,y))if(inPoly(x,y,a.pts)){if(a.kind===3)return 'road';if(a.kind===4)return 'stone';if(a.kind===7)return 'sand'}
  for(const s of ways.at(x,y))if(hasPavement(s.r)&&toLine(x,y,s.a,s.b).d<s.r.half+22)return 'stone';
  return water(x,y)>0?'water':'grass';
 }
 // --- street graph. Nodes are all corners of the lines; streets for cars carry drive:true.
 const nodes=[],ids=new Map(),node=p=>{const k=Math.round(p[0])+':'+Math.round(p[1]);let i=ids.get(k);if(i===undefined){i=nodes.length;ids.set(k,i);nodes.push({x:p[0],y:p[1],out:[]})}return i},edges=[];
 for(const r of roads)for(let i=1;i<r.pts.length;i++){
  const a=node(r.pts[i-1]),b=node(r.pts[i]);if(a===b)continue;const A=nodes[a],B=nodes[b],l=Math.hypot(B.x-A.x,B.y-A.y);
  let free=true;if(!r.drive){const n=Math.ceil(l/12);for(let k=0;k<=n&&free;k++)free=!solid(A.x+(B.x-A.x)*k/n,A.y+(B.y-A.y)*k/n,6)}
  const e={a,b,l,r,free};edges.push(e);A.out.push(e);B.out.push(e);
 }
 // The largest connected net of streets, where traffic can go everywhere.
 const gate=ids.get(GATE[0]+':'+GATE[1]),net=new Set([gate]);{const todo=[gate];while(todo.length)for(const e of nodes[todo.pop()].out)if(e.r.drive){const o=nodes[e.a]===undefined?0:net.has(e.a)?e.b:e.a;if(!net.has(o)){net.add(o);todo.push(o)}}}
 const streets=edges.filter(e=>e.r.drive&&net.has(e.a)),total=streets.reduce((n,e)=>n+e.l,0),edgeCells=index();
 for(const e of edges){const a=nodes[e.a],b=nodes[e.b];edgeCells.add(Math.min(a.x,b.x),Math.min(a.y,b.y),Math.max(a.x,b.x),Math.max(a.y,b.y),e)}
 function nearEdges(x,y,range=400,test=()=>true){
  const out=[],done=new Set(),i=Math.floor(x/CELL),j=Math.floor(y/CELL),n=Math.ceil(range/CELL);
  for(let u=i-n;u<=i+n;u++)for(let v=j-n;v<=j+n;v++)for(const e of edgeCells.cells.get(u*4096+v)||none){if(done.has(e))continue;done.add(e);if(!test(e))continue;const q=toLine(x,y,[nodes[e.a].x,nodes[e.a].y],[nodes[e.b].x,nodes[e.b].y]);if(q.d<=range)out.push({e,...q})}
  return out.sort((a,b)=>a.d-b.d);
 }
 // A point on a street, a given share of the whole net along.
 function streetPoint(share){let at=share*total;for(const e of streets){if(at<=e.l){const a=nodes[e.a],b=nodes[e.b],t=at/e.l;return {e,t,x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,a:Math.atan2(b.y-a.y,b.x-a.x)}}at-=e.l}return null}
 // Name of the place for the display at the top.
 const marks=houses.filter(h=>h.name);
 function place(x,y){
  if(!inTown(x,y))return null;
  const h=marks.find(h=>x>h.x0-60&&x<h.x1+60&&y>h.y0-60&&y<h.y1+60);if(h)return h.name;
  for(const a of land.at(x,y))if(a.name&&inPoly(x,y,a.pts))return a.name;
  const q=nearEdges(x,y,330,e=>!!e.r.name)[0];return q?q.e.r.name:'Bad Lippspringe';
 }
 // --- front doors: the wall towards the nearest street, with room to stand in front of it.
 function door(h){
  if(h.door!==undefined)return h.door;h.door=null;if(![0,3,4].includes(h.kind))return null;
  const list=[];for(const p of h.parts)if(!p.open)for(const [a,b,q] of p.edges){const l=Math.hypot(b[0]-a[0],b[1]-a[1]);if(l<26||Math.min(a[2],b[2])<26)continue;const mx=(a[0]+b[0])/2,my=(a[1]+b[1])/2;let nx=(b[1]-a[1])/l,ny=-(b[0]-a[0])/l;if(inPoly(mx+nx*2,my+ny*2,q)){nx=-nx;ny=-ny}list.push({x:mx+nx*13,y:my+ny*13,wx:mx,wy:my,nx,ny,l})}
  let best=Infinity;const roadsNear=nearEdges(h.x,h.y,700,e=>e.r.kind!==11).slice(0,14);
  for(const d of list){if(solid(d.x,d.y,8)||water(d.x,d.y)>0)continue;let far=900;for(const q of roadsNear){const A=nodes[q.e.a],B=nodes[q.e.b],s=toLine(d.x,d.y,[A.x,A.y],[B.x,B.y]);far=Math.min(far,s.d+(q.e.r.drive||q.e.r.kind===6?0:60)+((s.x-d.x)*d.nx+(s.y-d.y)*d.ny<0?140:0))}
   far-=Math.min(40,d.l*.3);if(far<best){best=far;h.door=d}}
  return h.door;
 }
 // The house as the rest of the game knows houses: a box with a style, for rooms and names.
 const ROOM=[-1,0,1,2,3,4,5,6,7,8,9,10,11,12,13];
 const doorIndex=index();let doorsReady=false;
 function doorsNear(x,y){
  if(!inTown(x,y))return none;
  if(!doorsReady){doorsReady=true;for(const h of houses)if([0,3,4].includes(h.kind))doorIndex.add(h.x0-40,h.y0-40,h.x1+40,h.y1+40,h)}
  const out=[];for(const h of doorIndex.at(x,y)){const d=door(h);if(d&&Math.hypot(d.x-x,d.y-y)<72)out.push({...d,house:h})}return out;
 }
 // --- street name signs: one post at every corner where two named streets meet
 const streetNames=[...new Set(roads.filter(r=>r.name&&(r.drive||r.kind===6)).map(r=>r.name))],posts=[];
 {
  for(let n=0;n<nodes.length;n++){const N=nodes[n];
   const list=N.out.filter(e=>e.r.name&&!e.r.link).map(e=>{const B=nodes[e.a===n?e.b:e.a];return {e,name:e.r.name,a:Math.atan2(B.y-N.y,B.x-N.x)}}).sort((p,q)=>p.a-q.a);
   if(new Set(list.map(q=>q.name)).size<2)continue;
   const corners=list.map((p,i)=>{const q=list[(i+1)%list.length],gap=(q.a-p.a+Math.PI*2)%(Math.PI*2)||Math.PI*2;return {p,q,gap}}).filter(c=>c.p.name!==c.q.name&&c.gap>.5&&c.gap<5).sort((a,b)=>Math.abs(a.gap-1.57)-Math.abs(b.gap-1.57));
   for(const {p,q,gap} of corners){
    const d=Math.min(130,(Math.max(p.e.r.half,q.e.r.half)+14)/Math.max(.3,Math.sin(Math.min(gap,Math.PI)/2))),x=N.x+Math.cos(p.a+gap/2)*d,y=N.y+Math.sin(p.a+gap/2)*d;
    if(solid(x,y,5)||roadAt(x,y,3)||water(x,y)>0||Math.hypot(x-C.x,y-C.y)>R||posts.some(o=>Math.hypot(o.x-x,o.y-y)<170&&o.plates.every(t=>[p.name,q.name].includes(t.name))))continue;
    posts.push({x,y,plates:[p,q].map(t=>({name:t.name,row:streetNames.indexOf(t.name),a:t.a}))});break;
   }
  }
 }
 // --- plants, lamps and benches, one square of 600 units at a time
 const SQUARE=600,squares=new Map();
 const free=(x,y,r)=>!solid(x,y,Math.min(19,r))&&!roadAt(x,y,r)&&water(x,y)===0&&Shore().sea(x,y)<-40;
 const Shore=()=>root.Shore||(typeof require==='function'?require('./shore.js'):null);
 function scenery(i,j){
  const k=i*4096+j;if(squares.has(k))return squares.get(k);
  const x0=i*SQUARE,y0=j*SQUARE,trees=[],lamps=[],things=[];squares.set(k,{trees,lamps,things,x:x0+300,y:y0+300});
  if(!inTown(x0+300,y0+300))return squares.get(k);
  const inside=p=>p.x>=x0&&p.x<x0+SQUARE&&p.y>=y0&&p.y<y0+SQUARE,plant=(x,y,s)=>{if(trees.every(t=>(t.x-x)**2+(t.y-y)**2>46*46))trees.push({kind:'tree',leaf:true,x,y,r:24,a:hash(x,y)*6.28,crown:s})};
  for(const p of spots)if(inside(p)){if(p.kind===1){if(!solid(p.x,p.y,6)&&!roadAt(p.x,p.y,-4)?.r.drive)plant(p.x,p.y,p.size?.62+.55*hash(p.x,p.y):.85+.35*hash(p.x,p.y))}else if(p.kind===3)lamps.push({kind:'lamp',x:p.x,y:p.y,a:0});else if(!solid(p.x,p.y,5))things.push(p)}
  // Woods stand close, parks have single trees, gardens one here and there.
  for(let u=x0+30;u<x0+SQUARE;u+=60)for(let v=y0+30;v<y0+SQUARE;v+=60){
   const a=hash(u,v),b=hash(v,u),x=u+(a-.5)*54,y=v+(b-.5)*54,list=land.at(x,y).filter(q=>inPoly(x,y,q.pts)),kind=list.some(q=>q.kind===5)?5:list.some(q=>[3,4,6,7].includes(q.kind))?0:list.some(q=>q.kind===2)?2:1,c=hash(u*3.1,v*1.7),out=Math.hypot(x-C.x,y-C.y)>R;
   if(COLORS&&!out)continue;
   if(!kind||c>(kind===5?.62:kind===2?.085+.09*Math.sin(x*.004+y*.006):out?.12:.055)||!free(x,y,kind===1?19:14))continue;
   if(!out&&kind===1&&solid(x,y,18))continue;plant(x,y,(kind===1?.55:.85)+.4*b);
  }
  // A lamp every 27 metres, on alternating sides of the street.
  for(const e of edges)if(e.r.drive||e.r.kind===6){
   const A=nodes[e.a],B=nodes[e.b];if(Math.max(A.x,B.x)<x0-90||Math.min(A.x,B.x)>x0+SQUARE+90||Math.max(A.y,B.y)<y0-90||Math.min(A.y,B.y)>y0+SQUARE+90)continue;
   const n=Math.floor(e.l/330+.55);for(let q=0;q<n;q++){const t=(q+.5)/n,s=(Math.round(A.x+A.y)+q)%2?1:-1,ux=(B.x-A.x)/e.l,uy=(B.y-A.y)/e.l,d=e.r.half+9,p={x:A.x+ux*e.l*t-uy*d*s,y:A.y+uy*e.l*t+ux*d*s};if(inside(p)&&!solid(p.x,p.y,6)&&!roadAt(p.x,p.y,3)&&lamps.every(l=>Math.hypot(l.x-p.x,l.y-p.y)>120))lamps.push({kind:'lamp',...p,a:Math.atan2(-ux*s,uy*s)})}
  }
  for(let n=trees.length-1;n>=0;n--)if(lamps.some(l=>Math.hypot(l.x-trees[n].x,l.y-trees[n].y)<26)||posts.some(l=>Math.hypot(l.x-trees[n].x,l.y-trees[n].y)<40))trees.splice(n,1);
  return squares.get(k);
 }
 let sceneryKey='',sceneryList=none;
 // Everything that is drawn as a model around one point.
 function sprites(x,y){
  if(!inTown(x,y)&&x<2600)return none;
  const i=Math.floor(x/SQUARE),j=Math.floor(y/SQUARE),k=i+':'+j;if(k===sceneryKey)return sceneryList;sceneryKey=k;sceneryList=[];
  for(let u=i-3;u<=i+3;u++)for(let v=j-3;v<=j+3;v++){const s=scenery(u,v);sceneryList.push(...s.trees,...s.lamps)}
  return sceneryList;
 }
 function lampsNear(x,y,n=12){const out=[],i=Math.floor(x/SQUARE),j=Math.floor(y/SQUARE);if(x<3300)return out;for(let u=i-1;u<=i+1;u++)for(let v=j-1;v<=j+1;v++)for(const l of scenery(u,v).lamps){const d=(l.x-x)**2+(l.y-y)**2;if(d<700*700)out.push([d,l])}return out.sort((a,b)=>a[0]-b[0]).slice(0,n).map(q=>q[1])}
 // --- plan for the maps and the view from above
 function paint(c,k,x0,y0,x1,y1,tone={}){
  const t={road:'#35434c',path:'#b9ab8c',park:'#5d8c5d',water:'#3a9ab0',house:'#8b9a98',plaza:'#a59c88',mark:'#e6c67c',...tone},near=(a,m=0)=>a.x1>x0-m&&a.x0<x1+m&&a.y1>y0-m&&a.y0<y1+m;
  const trace=(p,close)=>{p.forEach((q,i)=>i?c.lineTo(q[0]*k,q[1]*k):c.moveTo(q[0]*k,q[1]*k));if(close)c.closePath()};
  for(const [kinds,color] of [[[2,5,6],t.park],[[3],t.road],[[4,7],t.plaza],[[1],t.water]]){c.fillStyle=color;c.beginPath();for(const a of areas)if(kinds.includes(a.kind)&&near(a))trace(a.pts,true);c.fill()}
  c.lineCap=c.lineJoin='round';
  for(const s of streams){c.strokeStyle=t.water;c.lineWidth=Math.max(.8,s.half*2*k);c.beginPath();trace(s.pts);c.stroke()}
  const groups=new Map();for(const r of roads){if(!r.box){const u=r.pts.map(p=>p[0]),v=r.pts.map(p=>p[1]);r.box={x0:Math.min(...u),x1:Math.max(...u),y0:Math.min(...v),y1:Math.max(...v)}}if(!near(r.box,60)||r.kind>7&&k<.06)continue;const g=(r.kind<8?'b':'a')+Math.round(r.half/5);if(!groups.has(g))groups.set(g,[]);groups.get(g).push(r)}
  for(const g of [...groups.keys()].sort()){const list=groups.get(g);c.strokeStyle=g[0]==='a'?t.path:t.road;c.lineWidth=Math.max(g[0]==='a'?.5:.9,list[0].half*2*k);c.beginPath();for(const r of list)trace(r.pts);c.stroke()}
  // From close above every roof surface has its own colour and light.
  if(k>.5){for(const h of houses)if(near(h,20))for(const p of h.parts)for(const q of p.polys){let u=0,v=0;q.forEach((a,i)=>{const b=q[(i+1)%q.length];u+=(a[1]-b[1])*(a[2]+b[2]);v+=(a[2]-b[2])*(a[0]+b[0])});const l=Math.hypot(u,v),level=l<1?0:(u+v)/l/1.42,base=q.color?q.color.map(n=>n*255):l<1||h.kind===1?[138,136,130]:[[150,74,58],[165,84,64],[92,93,97],[104,96,88],[134,66,56]][Math.floor(hash(h.id,2)*5)];c.fillStyle='rgb('+base.map(n=>Math.round(n*(1+.16*level))).join()+')';c.beginPath();trace(q,true);c.fill();c.strokeStyle='#0002';c.lineWidth=1;c.stroke()}return}
  for(const [named,color] of [[false,t.house],[true,t.mark]]){c.fillStyle=color;c.beginPath();for(const h of houses)if(!!h.name===named&&near(h)&&(k>.06||h.kind!==1&&h.kind!==2))for(const p of h.parts)for(const q of p.polys)trace(q,true);c.fill()}
 }
 const api={C,R,U,GATE,KINDS,GROUND:COLORS?.ground||null,CELL,SQUARE,roads,areas,streams,fences,spots,houses,nodes,edges,streets,gate,parts,inTown,inPoly,toLine,level,roof,solid,ray,around,roadAt,water,ground,hasPavement,nearEdges,streetPoint,place,door,doorsNear,scenery,sprites,lampsNear,paint,hash,marks,streetNames,posts,names:DATA.names};
 if(typeof module!=='undefined'&&module.exports)module.exports=api;root.Lippe=api;
})(typeof window==='undefined'?globalThis:window);
