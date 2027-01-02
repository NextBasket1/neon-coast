// Turns public map data of Bad Lippspringe into dist/lippspringe-data.js.
//   node scripts/build-lippspringe.mjs <openstreetmap.json> <folder with LoD2 .gml files>
// Streets, water, parks: © OpenStreetMap contributors, ODbL 1.0. Houses: LoD2 of the state
// of North Rhine-Westphalia (Geobasis NRW). The raw files stay outside the repository.
// No house numbers, no names of people or firms: only public places and street names.
import {readFileSync,readdirSync,writeFileSync} from 'node:fs';
const [osmFile,gmlDir]=process.argv.slice(2);if(!gmlDir)throw Error('Usage: build-lippspringe.mjs <osm.json> <lod2 folder>');
const CENTRE=[51.7817,8.8198],RADIUS=700;
function utm(lat,lon){
 const a=6378137,f=1/298.257222101,e2=f*(2-f),ep=e2/(1-e2),k=.9996,p=lat*Math.PI/180,l=(lon-9)*Math.PI/180,N=a/Math.sqrt(1-e2*Math.sin(p)**2),T=Math.tan(p)**2,C=ep*Math.cos(p)**2,A=l*Math.cos(p);
 const M=a*((1-e2/4-3*e2**2/64-5*e2**3/256)*p-(3*e2/8+3*e2**2/32+45*e2**3/1024)*Math.sin(2*p)+(15*e2**2/256+45*e2**3/1024)*Math.sin(4*p)-35*e2**3/3072*Math.sin(6*p));
 return [500000+k*N*(A+(1-T+C)*A**3/6),k*(M+N*Math.tan(p)*(A*A/2+(5-T+9*C+4*C*C)*A**4/24))];
}
const [CE,CN]=utm(...CENTRE);
// Local decimetres, x to the east, y to the south, as on the map in the game.
const local=(e,n)=>[Math.round((e-CE)*10),Math.round((CN-n)*10)],at=q=>local(...utm(q.lat,q.lon));
const R=RADIUS*10,inside=([x,y],r=R)=>x*x+y*y<=r*r;
const osm=JSON.parse(readFileSync(osmFile,'utf8')).elements;
// Cut a line at the edge of the circle.
function clip(line){
 const out=[];let run=[];
 const cross=(a,b)=>{let lo=0,hi=1;const ia=inside(a);for(let i=0;i<24;i++){const m=(lo+hi)/2;if(inside([a[0]+(b[0]-a[0])*m,a[1]+(b[1]-a[1])*m])===ia)lo=m;else hi=m}return [Math.round(a[0]+(b[0]-a[0])*lo),Math.round(a[1]+(b[1]-a[1])*lo)]};
 line.forEach((p,i)=>{
  if(inside(p)){if(!run.length&&i)run.push(cross(line[i-1],p));run.push(p)}
  else if(run.length){run.push(cross(line[i-1],p));out.push(run);run=[]}
 });
 if(run.length)out.push(run);return out.filter(l=>l.length>1);
}
function thin(line,keep=()=>false,tol=2.5){
 const mark=new Uint8Array(line.length);mark[0]=mark[line.length-1]=1;
 const split=(a,b)=>{let best=tol,n=-1;const dx=line[b][0]-line[a][0],dy=line[b][1]-line[a][1],l=Math.hypot(dx,dy);for(let i=a+1;i<b;i++){const u=line[i][0]-line[a][0],v=line[i][1]-line[a][1],d=l?Math.abs(u*dy-v*dx)/l:Math.hypot(u,v);if(keep(line[i])||d>best){best=keep(line[i])?Infinity:d;n=i}}if(n>0){mark[n]=1;split(a,n);split(n,b)}};
 split(0,line.length-1);return line.filter((_,i)=>mark[i]);
}
const WIDE={primary:80,secondary:75,tertiary:70,unclassified:62,residential:58,living_street:54,pedestrian:50,service:36,track:28,cycleway:22,footway:20,path:17,steps:22};
const DRIVE=['primary','secondary','tertiary','unclassified','residential','living_street'],kinds=Object.keys(WIDE);
const names=[''],nameId=n=>{n=n||'';let i=names.indexOf(n);if(i<0)i=names.push(n)-1;return i};
const ways=osm.filter(e=>e.type==='way'&&WIDE[e.tags?.highway]&&e.tags.area!=='yes'&&e.tags.tunnel!=='yes'&&!(+e.tags.layer<0)&&e.tags.indoor!=='yes'&&e.tags.access!=='no');
const uses=new Map();for(const w of ways)w.nodes.forEach((n,i)=>uses.set(n,(uses.get(n)||0)+(i===0||i===w.nodes.length-1?1:1)));
const joint=new Set();for(const w of ways)w.nodes.forEach((n,i)=>{if(uses.get(n)>1)joint.add(at(w.geometry[i]).join())});
const roads=[];
for(const w of ways){
 const t=w.tags,kind=kinds.indexOf(t.highway);let wide=Math.round((+t.width||0)*10)||WIDE[t.highway];if(t.service==='driveway')wide=Math.min(wide,30);if(t.service==='parking_aisle')wide=50;
 if(DRIVE.includes(t.highway))wide=Math.max(50,Math.min(95,wide*1.08|0));
 const surface=/sett|cobble|paving|stone/.test(t.surface||'')?1:/gravel|compacted|ground|dirt|unpaved|grass|earth|fine|wood/.test(t.surface||'')?2:/asphalt|concrete/.test(t.surface||'')?0:['footway','pedestrian','living_street','steps'].includes(t.highway)?1:t.highway==='path'||t.highway==='track'?2:0;
 for(const line of clip(w.geometry.map(at)))roads.push([kind,wide,surface,DRIVE.includes(t.highway)?nameId(t.name):t.highway==='pedestrian'?nameId(t.name):0,thin(line,p=>joint.has(p.join())).flat()]);
}
// Closed areas. Relations contribute their outer rings.
const areas=[],rings=e=>e.type==='way'?[e.geometry.map(at)]:(e.members||[]).filter(m=>m.role==='outer'&&m.geometry).map(m=>m.geometry.map(at));
const closed=r=>r.length>3&&r[0][0]===r.at(-1)[0]&&r[0][1]===r.at(-1)[1];
const areaKind=t=>t.natural==='water'||t.leisure==='swimming_pool'||t.amenity==='fountain'&&!t['fountain:x']?1:t.leisure==='park'||t.leisure==='garden'?2:t.amenity==='parking'&&t.parking!=='underground'&&t.parking!=='multi-storey'&&!t.building||t['area:highway']?3:t['highway']==='pedestrian'||t.place==='square'||t.highway&&t.area==='yes'?4:t.landuse==='forest'||t.natural==='wood'||t.natural==='scrub'||t.natural==='shrubbery'?5:t.leisure==='pitch'?6:t.leisure==='playground'||t.natural==='sand'?7:t.landuse==='flowerbed'?8:0;
for(const e of osm){
 const k=e.tags&&e.type!=='node'?areaKind(e.tags):0;if(!k)continue;
 for(let ring of rings(e)){if(!closed(ring))continue;ring=thin(ring.slice(0,-1),undefined,2);if(ring.length<3)continue;
  // Parks and woods may reach beyond the circle, everything else is cut to it.
  if(!ring.some(p=>inside(p)))continue;ring=ring.map(p=>{const l=Math.hypot(...p);return l>R?[Math.round(p[0]*R/l),Math.round(p[1]*R/l)]:p});
  areas.push([k,nameId([2,4].includes(k)?e.tags.name:''),ring.flat()]);
 }
}
const streams=[];for(const e of osm)if(e.type==='way'&&/stream|river|drain/.test(e.tags?.waterway||'')&&e.tags.tunnel===undefined)for(const l of clip(e.geometry.map(at)))streams.push([e.tags.waterway==='river'?42:e.tags.waterway==='stream'?24:14,nameId(e.tags.name),thin(l).flat()]);
const lines=[];for(const e of osm){const b=e.tags?.barrier,k=b==='hedge'?1:/wall/.test(b||'')?2:b==='fence'?3:0;if(k&&e.type==='way')for(const l of clip(e.geometry.map(at)))lines.push([k,thin(l).flat()])}
const points=[];
const put=(k,p)=>{if(inside(p))points.push([k,...p])};
for(const e of osm)if(e.type==='node'&&e.tags){const t=e.tags,k=t.natural==='tree'?1:t.amenity==='bench'?2:t.highway==='street_lamp'?3:t.highway==='bus_stop'?4:t.amenity==='fountain'?5:t.amenity==='waste_basket'?6:t.amenity==='post_box'?7:/memorial|wayside/.test(t.historic||'')?8:0;if(k)put(k,at(e))}
for(const e of osm)if(e.type==='way'&&e.tags?.natural==='tree_row'){const l=e.geometry.map(at);for(let i=1;i<l.length;i++){const d=Math.hypot(l[i][0]-l[i-1][0],l[i][1]-l[i-1][1]);for(let u=0;u<d;u+=90)put(1,[Math.round(l[i-1][0]+(l[i][0]-l[i-1][0])*u/d),Math.round(l[i-1][1]+(l[i][1]-l[i-1][1])*u/d)])}}
// --- houses
const within=(x,y,p)=>{let c=false;for(let i=0,j=p.length-1;i<p.length;j=i++){const [a,b]=p[i],[u,v]=p[j];if(b>y!==v>y&&x<(u-a)*(y-b)/(v-b)+a)c=!c}return c};
const outline=osm.filter(e=>e.type==='way'&&e.tags?.building&&e.geometry).map(e=>({t:e.tags,p:e.geometry.map(at)})).map(o=>({...o,x0:Math.min(...o.p.map(q=>q[0])),x1:Math.max(...o.p.map(q=>q[0])),y0:Math.min(...o.p.map(q=>q[1])),y1:Math.max(...o.p.map(q=>q[1]))}));
const trades={bakery:1,cafe:1,ice_cream:1,restaurant:2,fast_food:2,pub:2,bar:2,biergarten:2,hairdresser:3,beauty:3,massage:3,tattoo:3,supermarket:4,convenience:4,butcher:4,kiosk:4,variety_store:4,greengrocer:4,beverages:4,chemist:5,pharmacy:5,medical_supply:5,optician:6,hearing_aids:6,clothes:7,shoes:7,tailor:7,boutique:7,fabric:7,florist:8,jewelry:9,bank:10,books:11,stationery:11,gift:11,toys:11,bicycle:12,car_repair:12,car:12,hotel:13,fitness_centre:14};
const shopNodes=osm.filter(e=>e.tags&&(trades[e.tags.shop]||trades[e.tags.amenity]||trades[e.tags.tourism]||trades[e.tags.leisure])).map(e=>({trade:trades[e.tags.shop]||trades[e.tags.amenity]||trades[e.tags.tourism]||trades[e.tags.leisure],p:e.type==='node'?at(e):e.geometry?e.geometry.map(at).reduce((a,q,i,l)=>[a[0]+q[0]/l.length,a[1]+q[1]/l.length],[0,0]):null})).filter(s=>s.p);
// Only public places keep their names.
const PUBLIC=/^(Rathaus|Kongresshaus|Burg Lippspringe|Kaiser-Karls-Trinkhalle|Prinzenpalais|Martinus im Park|Sankt Martin Kirche|Evangelische Kirche|Sankt Marien$|Teutoburger-Wald-Klinik|Cecilien-Klinik|Karl-Hansen-Klinik|Lippe-Institut|Therapiezentrum|Dreifach-Sporthalle)/;
const houses=[];let skipped=0,verts=0;const fnCount={};
for(const file of readdirSync(gmlDir).filter(f=>f.endsWith('.gml')).sort()){
 const text=readFileSync(gmlDir+'/'+file,'utf8');
 for(const chunk of text.split('<bldg:Building gml:id=').slice(1)){
  const fn=chunk.match(/<bldg:function>([\d_]+)/)?.[1]||'',pieces=chunk.includes('<bldg:BuildingPart ')?chunk.split('<bldg:BuildingPart ').slice(1):[chunk],parts=[];
  for(const piece of pieces){
   let low=Infinity;const roofs=[],read=s=>{const v=s.trim().split(/\s+/).map(Number),out=[];for(let i=0;i+2<v.length;i+=3)out.push([v[i],v[i+1],v[i+2]]);return out};
   for(const s of piece.split('<bldg:boundedBy>').slice(1)){
    const roof=s.includes('<bldg:RoofSurface'),ground=s.includes('<bldg:GroundSurface');if(!roof&&!ground)continue;
    for(const poly of s.split('<gml:Polygon').slice(1)){const m=poly.match(/<gml:exterior>[\s\S]*?<gml:posList[^>]*>([^<]+)/);if(!m)continue;const q=read(m[1]);if(ground)for(const p of q)low=Math.min(low,p[2]);else roofs.push(q.slice(0,-1))}
   }
   if(!roofs.length||!Number.isFinite(low))continue;
   parts.push(roofs.map(r=>r.map(([e,n,z])=>[...local(e,n),Math.round((z-low)*10)]).filter((p,i,l)=>{const q=l[(i+l.length-1)%l.length];return p[0]!==q[0]||p[1]!==q[1]||p[2]!==q[2]})).filter(r=>r.length>2));
  }
  const all=parts.flat(2);if(!all.length)continue;
  const cx=all.reduce((n,p)=>n+p[0],0)/all.length,cy=all.reduce((n,p)=>n+p[1],0)/all.length;
  if(all.some(p=>!inside([p[0],p[1]],R+40)))continue;
  const area=parts.flat().reduce((n,r)=>n+Math.abs(r.reduce((m,p,i)=>{const q=r[(i+1)%r.length];return m+p[0]*q[1]-q[0]*p[1]},0))/200,0),top=Math.max(...all.map(p=>p[2]));
  if(area<7||top<15){skipped++;continue}
  fnCount[fn]=(fnCount[fn]||0)+1;
  const hit=(x,y)=>parts.some(r=>r.some(q=>within(x,y,q))),o=outline.find(o=>cx>o.x0&&cx<o.x1&&cy>o.y0&&cy<o.y1&&within(cx,cy,o.p))||outline.find(o=>{const mx=(o.x0+o.x1)/2,my=(o.y0+o.y1)/2;return within(mx,my,o.p)&&hit(mx,my)}),t=o?.t||{};
  let trade=0;for(const s of shopNodes)if(Math.abs(s.p[0]-cx)<900&&Math.abs(s.p[1]-cy)<900&&hit(...s.p)){trade=s.trade;break}
  // 0 house, 1 garage or shed, 2 open roof, 3 church, 4 large building, 5 ruin of the castle
  const kind=/^51009/.test(fn)||t.building==='roof'||t.building==='carport'?2:/_304[0-9]$/.test(fn)||t.building==='church'?3:t.historic==='castle'?5:/_24[67]|_2463|_131[0-9]$/.test(fn)||/garage|shed/.test(t.building||'')||area<32&&top<45?1:area>420||/hospital|school|public|civic|retail|supermarket|commercial|hotel/.test(t.building||'')?4:0;
  const name=PUBLIC.test(t.name||'')?nameId(t.name.replace('Sankt ','St. ')):0;
  houses.push({kind,trade,name,parts,cx,cy});for(const r of parts.flat())verts+=r.length;
 }
}
houses.sort((a,b)=>Math.floor(a.cy/500)-Math.floor(b.cy/500)||a.cx-b.cx);
const nums=[];for(const h of houses){const ox=Math.round(h.cx),oy=Math.round(h.cy);nums.push(ox,oy,h.kind|h.trade<<3|h.name<<8,h.parts.length);for(const p of h.parts){nums.push(p.length);for(const r of p){nums.push(r.length);for(const [x,y,z] of r)nums.push(x-ox,y-oy,z)}}}
const packed=Buffer.from(Int16Array.from(nums).buffer).toString('base64');
const data={radius:RADIUS,kinds,names,roads,areas,streams,lines,points:points.flat(),houses:houses.length,packed};
writeFileSync('dist/lippspringe-data.js','/* Bad Lippspringe, made by scripts/build-lippspringe.mjs.\n   Streets, water and parks © OpenStreetMap contributors (ODbL 1.0, openstreetmap.org/copyright).\n   Houses: 3D-Gebäudemodelle LoD2, Land NRW / Geobasis NRW. */\n(function(root){const data='+JSON.stringify(data)+";if(typeof module!=='undefined'&&module.exports)module.exports=data;root.LippeData=data})(typeof window==='undefined'?globalThis:window);\n");
console.log({houses:houses.length,skipped,verts,roads:roads.length,areas:areas.length,streams:streams.length,lines:lines.length,points:points.length/1,names:names.length,packedKB:packed.length>>10});
console.log(fnCount,houses.reduce((n,h)=>(n['k'+h.kind]=(n['k'+h.kind]||0)+1,n),{}),houses.filter(h=>h.trade).length,'Läden',houses.filter(h=>h.name).map(h=>names[h.name]+' '+Math.round(h.cx)+','+Math.round(h.cy)).join(' | '));
