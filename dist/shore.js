/* The outline of both islands and the plan of the cathedral quarter. Physics, drawing,
   maps and sounds all ask this file, so land ends at the same place everywhere. */
(function(root){
 // Control points, clockwise: x, y and the width of the beach. Nought is a stone quay.
 const TOWN={x:12500,y:5536,r:8610};
 function town(){
  const out=[],n=52,turn=Math.atan2(2160-TOWN.y,3436-TOWN.x);
  for(let i=0;i<n;i++){
   const a=turn+i*Math.PI*2/n,near=Math.max(0,1-Math.min(i,n-i)/2.2),bay=430+190*Math.sin(a*5+1.3)+120*Math.sin(a*9+.4)+70*Math.sin(a*14),r=TOWN.r+bay*(1-near)+1062*near;
   out.push([TOWN.x+Math.cos(a)*r,TOWN.y+Math.sin(a)*r,i?Math.round(54+34*Math.sin(a*7+2)+16*Math.sin(a*3)):26]);
  }
  return out;
 }
 const COASTS=[
  // The main island: bays and headlands around the street grid, the river bank in the east.
  [[-260,-240,46],[120,-420,70],[560,-330,90],[900,-180,58],[1300,-260,40],[1720,-470,64],[2080,-400,84],[2380,-220,92],[2475,90,96],[2420,400,104],[2385,680,92],[2450,900,60],[2590,1080,34],
   [2712,1230,0],[2806,1400,0],[2838,1700,0],[2836,2000,0],[2832,2160,0],[2836,2400,0],[2822,2700,0],[2766,2950,0],[2650,3130,0],
   [2450,3270,52],[2345,3470,78],[2376,3760,104],[2482,4030,112],[2440,4330,80],[2352,4560,36],[2338,4760,0],[2352,5080,0],[2340,5400,0],[2225,5630,30],
   [1900,5770,74],[1500,5690,88],[1100,5610,62],[760,5720,54],[380,5860,80],[0,5770,76],[-280,5540,58],[-420,5200,84],[-330,4850,70],[-196,4500,48],[-240,4100,52],[-430,3780,76],[-560,3400,96],[-470,3020,80],[-250,2740,54],[-180,2420,42],[-280,2080,50],[-460,1800,72],[-500,1440,88],[-360,1120,70],[-196,860,50],[-220,560,48],[-360,250,66],[-400,-40,60]],
  // Bad Lippspringe: the town is a disc of 700 m, the shore swings around it.
  town()
 ];
 const GRID={x:-1024,y:-4608,cell:32,w:744,h:632};
 const mix=(a,b,t)=>a+(b-a)*t;
 // A smooth closed curve through the points, about 30 units between two samples.
 function smooth(points){
  const out=[],n=points.length,at=i=>points[(i+n)%n];
  for(let i=0;i<n;i++){
   const [a,b,c,d]=[at(i-1),at(i),at(i+1),at(i+2)],steps=Math.max(3,Math.round(Math.hypot(c[0]-b[0],c[1]-b[1])/30));
   for(let k=0;k<steps;k++){
    const t=k/steps,f=j=>.5*(2*b[j]+(c[j]-a[j])*t+(2*a[j]-5*b[j]+4*c[j]-d[j])*t*t+(3*b[j]-a[j]-3*c[j]+d[j])*t*t*t);
    const x=f(0),y=f(1),sand=b[2]&&c[2]?mix(b[2],c[2],t):b[2]||c[2]?Math.max(0,mix(b[2],c[2],t)-18):0;
    // Small irregularities, but never on masonry.
    const rough=sand?Math.sin(x*.031+y*.017)*7+Math.sin(x*.011-y*.043)*6:0,l=Math.hypot(c[0]-b[0],c[1]-b[1]);
    out.push({x:x+(c[1]-b[1])/l*rough,y:y-(c[0]-b[0])/l*rough,sand,quay:!b[2]&&!c[2]});
   }
  }
  return out;
 }
 const outlines=COASTS.map(smooth);
 // Distance to the nearest shore on a grid: positive in the water, negative on land.
 let table=null;
 function build(){
  const {w,h,cell}=GRID,data=new Float32Array(w*h*2),segments=[],B=8,reach=B*cell*.7072;
  outlines.forEach(line=>line.forEach((a,i)=>{const b=line[(i+1)%line.length];segments.push([a.x,a.y,b.x-a.x,b.y-a.y,1/((b.x-a.x)**2+(b.y-a.y)**2),a.sand,b.sand])}));
  // Large blocks first, then blocks of 8 x 8 points: each keeps only the few pieces of
  // shore that can be nearest to it.
  const length=new Float64Array(segments.length);
  let low=0;
  const close=(list,X,Y,reach)=>{
   low=Infinity;
   for(let k=0;k<list.length;k++){const s=list[k],u=X-s[0],v=Y-s[1];let t=(u*s[2]+v*s[3])*s[4];t=t<0?0:t>1?1:t;const p=u-t*s[2],q=v-t*s[3],d=p*p+q*q;length[k]=d;if(d<low)low=d}
   const limit=(Math.sqrt(low)+reach*2)**2;return list.filter((s,k)=>length[k]<=limit);
  };
  const A=B*8;
  for(let JJ=0;JJ<h;JJ+=A)for(let II=0;II<w;II+=A){
   // Far out at sea and deep inland the rough distance will do.
   const some=close(segments,GRID.x+(II+(A-1)/2)*cell,GRID.y+(JJ+(A-1)/2)*cell,A*cell*.7072);
   for(let J=JJ;J<Math.min(h,JJ+A);J+=B)for(let I=II;I<Math.min(w,II+A);I+=B){
    const near=close(some,GRID.x+(I+(B-1)/2)*cell,GRID.y+(J+(B-1)/2)*cell,reach),rough=low>1440000?Math.sqrt(low):0;
    for(let j=J;j<Math.min(h,J+B);j++)for(let i=I;i<Math.min(w,I+B);i++){
     if(rough){data[2*(j*w+i)]=rough;data[2*(j*w+i)+1]=50;continue}
     const x=GRID.x+i*cell,y=GRID.y+j*cell;let best=Infinity,sand=0;
     for(let k=0;k<near.length;k++){const s=near[k],u=x-s[0],v=y-s[1];let t=(u*s[2]+v*s[3])*s[4];t=t<0?0:t>1?1:t;const p=u-t*s[2],q=v-t*s[3],d=p*p+q*q;if(d<best){best=d;sand=s[5]+(s[6]-s[5])*t}}
     data[2*(j*w+i)]=Math.sqrt(best);data[2*(j*w+i)+1]=sand;
    }
   }
  }
  for(let j=0;j<h;j++){
   const y=GRID.y+j*cell,cross=[];
   for(const [x0,y0,dx,dy] of segments)if((y0>y)!==(y0+dy>y))cross.push(x0+dx*(y-y0)/dy);
   cross.sort((a,b)=>a-b);let n=0;
   for(let i=0;i<w;i++){const x=GRID.x+i*cell;while(n<cross.length&&cross[n]<x)n++;if(n%2)data[2*(j*w+i)]*=-1}
  }
  return data;
 }
 const field=()=>table||(table=build());
 function read(x,y,k){
  const t=field(),{w,h,cell}=GRID,u=Math.max(0,Math.min(w-1.001,(x-GRID.x)/cell)),v=Math.max(0,Math.min(h-1.001,(y-GRID.y)/cell)),i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j,n=2*(j*w+i)+k;
  return (t[n]*(1-a)+t[n+2]*a)*(1-b)+(t[n+2*w]*(1-a)+t[n+2*w+2]*a)*b;
 }
 const sea=(x,y)=>read(x,y,0),sand=(x,y)=>read(x,y,1);
 const QUARTER={x:2237,y:1250,h:1850};
 const quarter=(x,y)=>x>QUARTER.x&&x<3000&&y>QUARTER.y&&y<QUARTER.y+QUARTER.h;
 // What lies underfoot away from the streets.
 function ground(x,y){
  const d=sea(x,y);if(d>0)return 'water';
  if(quarter(x,y))return 'stone';
  return d>-sand(x,y)?'sand':'grass';
 }
 // Polygons where f is negative. Full cells of one row are joined to long strips.
 function mesh(f,emit,area=GRID,step=GRID.cell){
  const cols=Math.round((area.w-1)*GRID.cell/step),rows=Math.round((area.h-1)*GRID.cell/step);
  let low=Array.from({length:cols+1},(_,i)=>f(area.x+i*step,area.y));
  for(let j=0;j<rows;j++){
   const y=area.y+j*step,Y=y+step,high=Array.from({length:cols+1},(_,i)=>f(area.x+i*step,Y));let run=-1;
   const close=i=>{if(run>=0){emit([[area.x+run*step,y],[area.x+i*step,y],[area.x+i*step,Y],[area.x+run*step,Y]]);run=-1}};
   for(let i=0;i<cols;i++){
    const x=area.x+i*step,X=x+step,p=[[x,y,low[i]],[X,y,low[i+1]],[X,Y,high[i+1]],[x,Y,high[i]]],n=p.filter(q=>q[2]<0).length;
    if(n===4){if(run<0)run=i;continue}
    close(i);if(!n)continue;
    const out=[];for(let k=0;k<4;k++){const a=p[k],b=p[(k+1)%4];if(a[2]<0)out.push([a[0],a[1]]);if((a[2]<0)!==(b[2]<0)){const t=a[2]/(a[2]-b[2]);out.push([mix(a[0],b[0],t),mix(a[1],b[1],t)])}}
    if(out.length>2)emit(out);
   }
   close(cols);low=high;
  }
 }
 // Nearest dry spot for a place in the water.
 function ashore(x,y,gap=16){
  for(let i=0;i<30;i++){
   const d=sea(x,y);if(d<=-gap)break;
   const u=sea(x+8,y)-sea(x-8,y),v=sea(x,y+8)-sea(x,y-8),l=Math.hypot(u,v)||1;x-=u/l*(d+gap+1);y-=v/l*(d+gap+1);
  }
  return {x,y};
 }
 // Sailing boats lie off the eastern beaches, clear of the bridge and the harbour wall.
 let boats=null;
 function moorings(){
  if(boats)return boats;boats=[];
  for(let i=0;i<14;i++){
   const y=60+i*378,x=2420+(i*327)%312;if(Math.abs(y-2160)<260)continue;
   let q=x;while(sea(q,y)<105&&q<3300)q+=12;if(sea(q,y)>=105)boats.push({x:q,y});
  }
  return boats;
 }
 // The cathedral quarter between the riverside road and the river, as in Cologne: the
 // station north of the bridge road, the cathedral south of it, then the old town.
 const DOM={x:2372,y:2385,tower:390},HALL={x:2350,y:1740,w:240,h:280,rise:112,spring:20},TRACKS=[0,1,2,3,4,5].map(i=>2380+i*36);
 const paint=['#efe9dc','#d9c7a3','#b4553d','#f3efe6','#c9c3b6','#e2d3b4','#c26a4a','#dcdcd6','#e9dfc8','#a9a79f'];
 const buildings=[];
 const row=(side,from,to,fixed,depth,seed)=>{
  // Narrow old houses wall to wall. Nobody has the same width, height or gable.
  let at=from,i=seed;
  while(to-at>34){
   const r=Math.abs(Math.sin(i*12.9898+seed*4.1)*43758.5453)%1,q=Math.abs(Math.sin(i*78.233+seed)*12543.123)%1;
   let w=40+Math.floor(r*4)*6;if(to-at-w<38)w=to-at;
   const along=side==='w'||side==='e',floors=2+Math.floor(q*2.99),h=39+floors*25;
   buildings.push({...(along?{x:fixed,y:at,w:depth,h:w-.5}:{x:at,y:fixed,w:w-.5,h:depth}),z:12,height:h+30,eave:h,style:'altstadt',front:side,gable:r>.42&&w<60?1:0,first:at===from,last:at+w>=to,color:paint[(i*3+seed)%10],sign:i%3?'CAFE':''});
   if(buildings.at(-1).sign)buildings.at(-1).sign=['ALTSTADT','MARKT','RHEIN'][i%3];
   at+=w;i++;
  }
 };
 row('w',1292,1660,2250,66,1);row('w',1700,2062,2250,66,12);
 row('w',2556,2748,2250,66,23);row('w',2784,3010,2250,66,31);
 row('n',2350,2608,2560,66,43);row('s',2350,2604,2870,66,57);
 row('e',2552,2714,2664,66,64);row('e',2744,2900,2664,66,77);
 const plain=(kind,x,y,w,h,height,color,extra={})=>buildings.push({x,y,w,h,z:10,height,color,sign:'',plain:kind,...extra});
 plain('dom',DOM.x,DOM.y-68,362,136,DOM.tower,'#574f48');
 plain('part',DOM.x+163,DOM.y-96,54,28,150,'#574f48');plain('part',DOM.x+163,DOM.y+68,54,28,150,'#574f48');
 plain('hall',HALL.x,HALL.y,8,HALL.h,30,'#8f9ba0');plain('part',HALL.x+HALL.w-8,HALL.y,8,HALL.h,30,'#8f9ba0');
 plain('entrance',HALL.x+2,2022,84,42,34,'#e6e3da');plain('entrance',HALL.x+154,2022,84,42,34,'#e6e3da');
 plain('train',TRACKS[0]-11,1420,22,330,42,'#c3261f',{kind:0});plain('train',TRACKS[2]-11,1640,22,300,42,'#f1f1ee',{kind:1});plain('train',TRACKS[5]-11,1560,22,330,42,'#c3261f',{kind:0});
 plain('musical',2634,1470,120,150,74,'#2346b4');
 plain('tv',2396,1066,30,30,520,'#b9b5aa');
 plain('martin',2400,2706,160,84,236,'#b6a78f');
 // Round lime trees in square beds along the river, on the squares and in the lanes.
 const beds=[],lights=[];
 for(let y=1440;y<2990;y+=60)if(Math.abs(y-2160)>90){const x=Math.min(2782,2836-52);if(sea(x,y)<-30&&!(y>1455&&y<1635))beds.push({x,y})}
 for(const [x,y] of [[2290,2268],[2290,2500],[2340,2268],[2420,2520],[2480,2520],[2540,2520],[2600,2510],[2372,2664],[2590,2760],[2590,2700],[2372,2760],[2372,2830],[2300,2664+380]])beds.push({x,y});
 for(let y=1500;y<2900;y+=120)if(Math.abs(y-2160)>90&&sea(2806,y)<-10)lights.push({x:2806,y,a:0});
 for(let y=1320;y<3000;y+=120)if(Math.abs(y-2160)>90)lights.push({x:2340,y:y,a:Math.PI});
 // Parasols and palms stand on the sand, each pair a little way from the waterline.
 let shades=null;
 function umbrellas(){
  if(shades)return shades;shades=[];
  outlines.forEach((line,n)=>{let last=null;line.forEach((p,i)=>{
   if(p.sand<46||last&&Math.hypot(p.x-last.x,p.y-last.y)<(n?330:112))return;
   const a=line[(i+line.length-1)%line.length],b=line[(i+1)%line.length],l=Math.hypot(b.x-a.x,b.y-a.y)||1,nx=-(b.y-a.y)/l,ny=(b.x-a.x)/l;last=p;
   shades.push({x:p.x+nx*p.sand*.52,y:p.y+ny*p.sand*.52,back:{x:p.x+nx*p.sand*.86+(b.x-a.x)/l*40,y:p.y+ny*p.sand*.86+(b.y-a.y)/l*40},island:n===1,i:shades.length});
  })});
  return shades;
 }
 // Groups of trees in the green belt between the last street and the beach.
 const wood=[];
 {
  const r=(a,b)=>{const n=Math.sin(a*12.9898+b*78.233)*43758.5453;return n-Math.floor(n)};
  for(let x=-520;x<2640;x+=74)for(let y=-420;y<5860;y+=74){
   const u=x+r(x,y)*52,v=y+r(y,x)*52;
   if(u>-104&&u<2262&&v>-104&&v<5504||quarter(u,v+16)||quarter(u,v-16)||r(x*3,y*7)>.46+.3*Math.sin(u*.006+v*.009))continue;
   if(sea(u,v)>-sand(u,v)-16||Math.hypot(u-2411,v-1081)<46)continue;
   wood.push({x:u,y:v});
  }
 }
 // Footpaths of the quarter for the route planner. All of them run along one axis.
 const PATHS=[[2331,2160,2331,1272],[2612,2160,2612,1272],[2331,1272,2612,1272],[2790,2160,2790,1440],[2331,2160,2331,2980],[2331,2530,2637,2530],[2637,2530,2790,2530],[2790,2160,2790,2530],[2637,2530,2637,2960],[2331,2666,2637,2666],[2331,2836,2637,2836],[2331,2960,2637,2960]];
 // Lower edge of the station roof over one point, so helicopters stay above it.
 function canopy(x,y){
  if(x<HALL.x-4||x>HALL.x+HALL.w+4||y<HALL.y-4||y>HALL.y+HALL.h+4)return 0;
  const u=(x-HALL.x-HALL.w/2)/(HALL.w/2+4);return HALL.spring+HALL.rise*Math.sqrt(Math.max(0,1-u*u))+6;
 }
 // Draws both islands on a flat map. k scales world units.
 function paintMap(c,k,ox=0,oy=0,land='#466762',beach='#c5ab7d',stone='#8b9088'){
  const trace=line=>{c.beginPath();line.forEach((p,i)=>i?c.lineTo(ox+p.x*k,oy+p.y*k):c.moveTo(ox+p.x*k,oy+p.y*k));c.closePath()};
  for(const line of outlines){c.fillStyle=beach;trace(line);c.fill()}
  for(const line of inland()){c.fillStyle=land;trace(line);c.fill()}
  c.fillStyle=stone;trace(outlines[0].filter(p=>p.quay&&p.y<3100).map(p=>({x:p.x-5,y:p.y})).concat([{x:2237,y:3090},{x:2237,y:1250}]));c.fill();
 }
 let green=null;
 const inland=()=>green||(green=outlines.map(line=>line.map((p,i)=>{const a=line[(i+line.length-2)%line.length],b=line[(i+2)%line.length],l=Math.hypot(b.x-a.x,b.y-a.y)||1;return {x:p.x-(b.y-a.y)/l*p.sand,y:p.y+(b.x-a.x)/l*p.sand}})));
 const api={COASTS,GRID,outlines,field,sea,sand,ground,quarter,QUARTER,mesh,ashore,moorings,canopy,paintMap,umbrellas,inland,buildings,beds,lights,wood,PATHS,DOM,HALL,TRACKS,TOWN,WORLD:{left:-900,top:-4400,right:22500,bottom:15400}};
 if(typeof module!=='undefined'&&module.exports)module.exports=api;root.Shore=api;
})(typeof window==='undefined'?globalThis:window);
