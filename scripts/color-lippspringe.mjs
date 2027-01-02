// Real colours for Bad Lippspringe from open aerial photos of the state of North
// Rhine-Westphalia (Geobasis NRW, DOP10, dl-de/zero-2-0) and from OpenStreetMap (ODbL).
//   1. blender --background --python scripts/aerial-to-raw.py -- <folder with .jp2> <raw folder> .jp2
//   2. node scripts/color-lippspringe.mjs <openstreetmap.json> <raw folder>
// Writes dist/lippspringe-colors.js (roofs, walls, trees) and dist/town/ground.jpg.
// The photos themselves stay outside the repository. macOS only, because of sips.
import {readFileSync,readdirSync,writeFileSync,mkdirSync,unlinkSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createRequire} from 'node:module';
const [osmFile,rawDir]=process.argv.slice(2);if(!rawDir)throw Error('Usage: color-lippspringe.mjs <osm.json> <raw folder>');
const L=createRequire(import.meta.url)('../dist/lippe.js'),U=1.23,tiles={};
for(const f of readdirSync(rawDir).filter(f=>f.endsWith('.raw')))tiles[f.split('.')[0]]=readFileSync(rawDir+'/'+f);
function utm(lat,lon){
 const a=6378137,f=1/298.257222101,e2=f*(2-f),ep=e2/(1-e2),k=.9996,p=lat*Math.PI/180,l=(lon-9)*Math.PI/180,N=a/Math.sqrt(1-e2*Math.sin(p)**2),T=Math.tan(p)**2,C=ep*Math.cos(p)**2,A=l*Math.cos(p);
 const M=a*((1-e2/4-3*e2**2/64-5*e2**3/256)*p-(3*e2/8+3*e2**2/32+45*e2**3/1024)*Math.sin(2*p)+(15*e2**2/256+45*e2**3/1024)*Math.sin(4*p)-35*e2**3/3072*Math.sin(6*p));
 return [500000+k*N*(A+(1-T+C)*A**3/6),k*(M+N*Math.tan(p)*(A*A/2+(5-T+9*C+4*C*C)*A**4/24))];
}
const [CE,CN]=utm(51.7817,8.8198);
// Red, green, blue and infrared at a place in world units.
function photo(x,y){
 const e=CE+(x-L.C.x)/12.3,n=CN-(y-L.C.y)/12.3,E=Math.floor(e/1000),N=Math.floor(n/1000),t=tiles[E+'_'+N];if(!t)return [120,125,105,140];
 const p=(Math.min(4999,Math.floor((1000-(n-N*1000))*5))*5000+Math.min(4999,Math.floor((e-E*1000)*5)))*4;return [t[p],t[p+1],t[p+2],t[p+3]];
}
const median=l=>{l.sort((a,b)=>a-b);return l[l.length>>1]},lum=c=>.3*c[0]+.59*c[1]+.11*c[2],pack=c=>(Math.round(c[0]/255*31)<<11|Math.round(c[1]/255*63)<<5|Math.round(c[2]/255*31));
const grade=(c,k=1)=>{const l=lum(c);return c.map(v=>Math.max(0,Math.min(255,(l+(v-l)*1.18)*k)))};
// --- roofs: one colour for the slopes of a part, its own colour for every flat roof
const roofs=[],solar=[];
function sample(q){
 const u=q.map(p=>p[0]),v=q.map(p=>p[1]),x0=Math.min(...u),x1=Math.max(...u),y0=Math.min(...v),y1=Math.max(...v),step=Math.max(3.2,Math.sqrt((x1-x0)*(y1-y0))/26),l=[[],[],[]];
 for(let x=x0+2;x<x1;x+=step)for(let y=y0+2;y<y1;y+=step)if(L.inPoly(x,y,q)&&[[6,0],[-6,0],[0,6],[0,-6]].every(([a,b])=>L.inPoly(x+a,y+b,q))){const c=photo(x,y);for(let i=0;i<3;i++)l[i].push(c[i])}
 return l[0].length>3?{c:l.map(median),n:l[0].length*step*step}:null;
}
function slope(q){let x=0,y=0,z=0;for(let i=0;i<q.length;i++){const a=q[i],b=q[(i+1)%q.length];x+=(a[1]-b[1])*(a[2]+b[2]);y+=(a[2]-b[2])*(a[0]+b[0]);z+=(a[0]-b[0])*(a[1]+b[1])}const l=Math.hypot(x,y,z)||1,s=z<0?-1:1;return [x/l*s,y/l*s,z/l*s]}
for(const h of L.houses)for(const p of h.parts){
 const list=p.polys.map(q=>({n:slope(q),s:sample(q)}));
 // The sun stands in the south, so the brightest slope shows the real colour of the tiles.
 let best=null;for(const a of list)if(a.s&&a.n[2]<.985){const sun=a.n[1]*.75-a.n[0]*.1+a.n[2]*.6,score=sun*Math.sqrt(a.s.n);if(!best||score>best.score)best={score,sun,c:a.s.c,q:p.polys[list.indexOf(a)]}}
 // Solar panels: a dark blue block that differs from the tiles around it.
 if(best&&best.sun>.5&&best.q){
  const l=[],q=best.q,u=q.map(p=>p[0]),v=q.map(p=>p[1]);for(let x=Math.min(...u)+6;x<Math.max(...u);x+=6)for(let y=Math.min(...v)+6;y<Math.max(...v);y+=6)if(L.inPoly(x,y,q)){const c=photo(x,y);l.push(c[2]-c[0]>best.c[2]-best.c[0]+16&&c[2]-c[0]>2&&lum(c)<lum(best.c)+12)}
  const share=l.filter(Boolean).length/l.length;if(l.length>30&&share>.12&&share<.7&&!solar.includes(h.id))solar.push(h.id);
 }
 const tile=best?grade(best.c,Math.min(1.1,.84/(.35+.72*Math.max(.25,best.sun)))):null;
 for(const a of list)roofs.push(a.n[2]<.985?tile?pack(tile):0:a.s?pack(grade(a.s.c,.86)):0);
}
// --- walls, where OpenStreetMap knows them
const osm=JSON.parse(readFileSync(osmFile,'utf8')).elements,named={white:'#f1eee6',grey:'#b4b5b1',gray:'#b4b5b1',red:'#a8705c',yellow:'#ecd28a',pink:'#eac0b4',blue:'#9fb9cc',brown:'#80583f',orange:'#dc9a62',black:'#4a4a4a'};
const at=q=>{const [e,n]=utm(q.lat,q.lon);return [L.C.x+(e-CE)*12.3,L.C.y+(CN-n)*12.3]};
const walls=new Array(L.houses.length).fill(0);let known=0;
const hex=s=>[1,3,5].map(i=>parseInt(s.slice(i,i+2),16));
for(const e of osm){
 const t=e.tags||{};if(!t.building||!e.geometry)continue;
 let c=named[t['building:colour']]||(/^#[\da-f]{6}$/i.test(t['building:colour']||'')?t['building:colour']:null);if(!c)c={brick:'#a8705c',concrete:'#bdbbb3',wood:'#8a6a4b',stone:'#b9ac93'}[t['building:material']];if(!c&&t['building:material']!=='plaster')continue;
 const ring=e.geometry.map(at);for(const h of L.houses)if(!walls[h.id]&&Math.abs(h.x-ring[0][0])<900&&Math.abs(h.y-ring[0][1])<900&&L.inPoly(h.x,h.y,ring)){walls[h.id]=c?pack(hex(c)):1;known++}
}
// Seen on site or by comparison, where both sources are silent.
for(const [id,c] of [[2054,'#f1eee6']])if(!walls[id])walls[id]=pack(hex(c));
// --- ground: the photo without houses, one pixel is 70 cm
const S=2048,HALF=720*12.3,px=2*HALF/S,X=i=>L.C.x-HALF+(i+.5)*px,Y=j=>L.C.y-HALF+(j+.5)*px;
const ground=new Float32Array(S*S*3),weight=new Float32Array(S*S),green=new Float32Array(S*S),light=new Float32Array(S*S);
for(let j=0;j<S;j++)for(let i=0;i<S;i++){
 const x=X(i),y=Y(j),k=j*S+i,c=[0,0,0,0];for(const [a,b] of [[-2.2,-2.2],[2.2,-2.2],[-2.2,2.2],[2.2,2.2]]){const q=photo(x+a,y+b);for(let m=0;m<4;m++)c[m]+=q[m]/4}
 green[k]=(c[3]-c[0])/(c[3]+c[0]+1);light[k]=lum(c);weight[k]=L.solid(x,y,9)?0:1;const g=grade(c.slice(0,3));for(let m=0;m<3;m++)ground[k*3+m]=g[m];
}
// Fill the places of the houses from their surroundings, coarse to fine.
(function fill(c,w,n){
 if(n<4)return;const m=n/2,C=new Float32Array(m*m*3),W=new Float32Array(m*m);
 for(let j=0;j<m;j++)for(let i=0;i<m;i++){let s=0;const k=j*m+i;for(const q of [(2*j)*n+2*i,(2*j)*n+2*i+1,(2*j+1)*n+2*i,(2*j+1)*n+2*i+1]){s+=w[q];for(let a=0;a<3;a++)C[k*3+a]+=c[q*3+a]*w[q]}if(s)for(let a=0;a<3;a++)C[k*3+a]/=s;W[k]=Math.min(1,s)}
 fill(C,W,m);for(let j=0;j<n;j++)for(let i=0;i<n;i++){const k=j*n+i;if(w[k]<1)for(let a=0;a<3;a++)c[k*3+a]=c[k*3+a]*w[k]+C[((j>>1)*m+(i>>1))*3+a]*(1-w[k])}
})(ground,weight,S);
mkdirSync('dist/town',{recursive:true});
{const s=S*3,b=Buffer.alloc(54+s*S);b.write('BM');b.writeUInt32LE(b.length,2);b.writeUInt32LE(54,10);b.writeUInt32LE(40,14);b.writeInt32LE(S,18);b.writeInt32LE(-S,22);b.writeUInt16LE(1,26);b.writeUInt16LE(24,28);for(let k=0;k<S*S;k++)for(let a=0;a<3;a++)b[54+k*3+2-a]=Math.round(ground[k*3+a]);
 writeFileSync('dist/town/ground.bmp',b);execFileSync('sips',['-s','format','jpeg','-s','formatOptions','46','dist/town/ground.bmp','--out','dist/town/ground.jpg'],{stdio:'ignore'});unlinkSync('dist/town/ground.bmp')}
// --- trees: crowns are rough at the scale of leaves and twigs, lawns and roads are smooth.
// Early in spring many crowns are also more olive than the grass below them.
// The middle value of many small differences ignores single edges such as kerbs and hedges.
const rough=new Float32Array(S*S),near=new Float32Array(25);
for(let j=6;j<S-6;j++)for(let i=6;i<S-6;i++){
 const k=j*S+i;if(!weight[k]||green[k]<.02)continue;const x=X(i),y=Y(j);let n=0,sum=0;
 for(let b=-2;b<3;b++)for(let a=-2;a<3;a++){const u=x+a*5,v=y+b*5,m=lum(photo(u,v));near[n++]=Math.abs(4*m-lum(photo(u+2.5,v))-lum(photo(u-2.5,v))-lum(photo(u,v+2.5))-lum(photo(u,v-2.5)));sum+=m}
 rough[k]=near.sort()[12]/(sum/n+25);
}
const list=[];for(let j=8;j<S-8;j+=2)for(let i=8;i<S-8;i+=2){let s=0,n=0,g=0;for(let b=-4;b<5;b++)for(let a=-4;a<5;a++){if(a*a+b*b>17)continue;const k=(j+b)*S+i+a;s+=rough[k]>.058||rough[k]>.02&&ground[k*3]>ground[k*3+1]*.87&&green[k]>.1;g+=green[k];n++}if(s/n>.76&&g/n>.07)list.push([s/n+g/n,X(i),Y(j),s/n])}
list.sort((a,b)=>b[0]-a[0]);const trees=[],cells=new Map(),cell=(x,y)=>Math.floor(x/80)*999+Math.floor(y/80);
const known2=L.spots.filter(p=>p.kind===1&&!p.size).map(p=>[p.x,p.y]);const add=(x,y)=>{const c=cell(x,y);if(!cells.has(c))cells.set(c,[]);cells.get(c).push([x,y])};for(const p of known2)add(...p);
for(const [,x,y,f] of list){if(L.solid(x,y,14)||L.roadAt(x,y,4)||L.water(x,y)>0||Math.hypot(x-L.C.x,y-L.C.y)>L.R)continue;let ok=true;for(let a=-1;a<2&&ok;a++)for(let b=-1;b<2&&ok;b++)for(const q of cells.get(cell(x+a*80,y+b*80))||[])if(Math.hypot(q[0]-x,q[1]-y)<94){ok=false;break}if(!ok)continue;add(x,y);trees.push(Math.round((x-L.C.x)/U),Math.round((y-L.C.y)/U),Math.round(f*100))}
const b64=l=>Buffer.from(Uint16Array.from(l).buffer).toString('base64'),b16=l=>Buffer.from(Int16Array.from(l).buffer).toString('base64');
writeFileSync('dist/lippspringe-colors.js','/* Colours of Bad Lippspringe, made by scripts/color-lippspringe.mjs.\n   Roofs and trees: Digitale Orthophotos, Land NRW / Geobasis NRW (dl-de/zero-2-0).\n   Walls: © OpenStreetMap contributors (ODbL 1.0, openstreetmap.org/copyright). */\n(function(root){const colors='+JSON.stringify({roofs:b64(roofs),walls:b64(walls),trees:b16(trees),solar,ground:{x:Math.round(L.C.x-HALF),y:Math.round(L.C.y-HALF),size:Math.round(2*HALF)}})+";if(typeof module!=='undefined'&&module.exports)module.exports=colors;root.LippeColors=colors})(typeof window==='undefined'?globalThis:window);\n");
console.log({roofs:roofs.length,ohne:roofs.filter(r=>!r).length,walls:known,solar:solar.length,trees:trees.length/3,osmTrees:known2.length});
