/* Street graph with checked, walkable connectors at either end. */
(function(root){const XS=[42,360,720,1080,1440,1800,2160],YS=[42,360,720,1080,1440,1800,2160,2520,2880,3240,3600,3960,4320,4680,5040,5358],END=YS.at(-1),PATHS=(root.Shore||(typeof require==='function'?require('./shore.js'):{PATHS:[]})).PATHS;const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
function clear(a,b,blocked){const n=Math.max(1,Math.ceil(dist(a,b)/7));for(let i=0;i<=n;i++)if(blocked(a.x+(b.x-a.x)*i/n,a.y+(b.y-a.y)*i/n,8))return false;return true}
// The street grid only changes when houses do. Callers pass a key for the current
// houses, then the checked grid is kept between routes.
let gridKey=null,grid=null;
// Bad Lippspringe has curved streets with their own graph, see lippe.js. Footpaths count
// three times their length, so the way for cars stays on the streets where it can.
const Town=root.Lippe||(typeof require==='function'?require('./lippe.js'):null),BORDER=3560;
function townRoute(start,end,blocked){
 const {nodes,gate,edges,nearEdges}=Town,from=new Map(),to=new Map(),pass=e=>e.free,cost=e=>e.r.drive?1:3;
 const attach=(p,map)=>{
  if(p===null){map.set(gate,{d:0,via:[]});return true}
  let n=0;for(const q of nearEdges(p.x,p.y,700,pass)){
   if(!clear(p,q,blocked))continue;const A=nodes[q.e.a],B=nodes[q.e.b],own=q.d*1.5,via={x:q.x,y:q.y};
   for(const [i,l] of [[q.e.a,dist(via,A)],[q.e.b,dist(via,B)]]){const d=own+l*cost(q.e);if(!map.has(i)||map.get(i).d>d)map.set(i,{d,via:[p,via],e:q.e})}
   if(++n>=4)break;
  }
  return n>0;
 };
 if(!attach(start,from)||!attach(end,to))return null;
 let direct=null;
 if(start&&end){if(dist(start,end)<260&&clear(start,end,blocked))direct={points:[start,end],cost:dist(start,end)};
  // Both on the same piece of street: no need to visit a corner.
  for(const a of from.values())for(const b of to.values())if(a.e===b.e){const c=dist(...[a.via[0],a.via[1]])*1.5+dist(a.via[1],b.via[1])*cost(a.e)+dist(b.via[0],b.via[1])*1.5;if(!direct||c<direct.cost)direct={points:[a.via[0],a.via[1],b.via[1],b.via[0]],cost:c}}}
 const costs=new Float64Array(nodes.length).fill(Infinity),prev=new Int32Array(nodes.length).fill(-1),heap=[];
 const push=(i,c)=>{let k=heap.length;heap.push([c,i]);while(k){const p=k-1>>1;if(heap[p][0]<=heap[k][0])break;[heap[p],heap[k]]=[heap[k],heap[p]];k=p}};
 const pop=()=>{const top=heap[0],last=heap.pop();if(heap.length){heap[0]=last;let k=0;for(;;){let m=k;for(const c of [2*k+1,2*k+2])if(c<heap.length&&heap[c][0]<heap[m][0])m=c;if(m===k)break;[heap[m],heap[k]]=[heap[k],heap[m]];k=m}}return top};
 for(const [i,a] of from){costs[i]=a.d;push(i,a.d)}
 let best=direct?direct.cost:Infinity,last=-1;
 while(heap.length){const [c,i]=pop();if(c>=best)break;if(c>costs[i])continue;const t=to.get(i);if(t&&c+t.d<best){best=c+t.d;last=i}for(const e of nodes[i].out){if(!e.free)continue;const o=e.a===i?e.b:e.a,n=c+e.l*cost(e);if(n<costs[o]){costs[o]=n;prev[o]=i;push(o,n)}}}
 let points;
 if(last<0){if(!direct)return null;points=direct.points}
 else{const mid=[];let i=last;for(;;){mid.push(nodes[i]);if(prev[i]<0)break;i=prev[i]}mid.reverse();points=[...from.get(i).via,...mid,...to.get(last).via.slice().reverse()]}
 const out=[];for(const p of points)if(!out.length||dist(out.at(-1),p)>.1)out.push({x:p.x,y:p.y});
 return {points:out,length:out.reduce((n,p,i)=>i?n+dist(p,out[i-1]):0,0)};
}
function route(start,end,blocked=()=>false,key=null){
 const a=start.x>BORDER,b=end.x>BORDER;if(!Town||!a&&!b)return cityRoute(start,end,blocked,key);
 if(a&&b)return townRoute(start,end,blocked);
 const edge={x:BORDER-20,y:2160},city=a?cityRoute(edge,end,blocked,key):cityRoute(start,edge,blocked,key),town=a?townRoute(start,null,blocked):townRoute(null,end,blocked);if(!city||!town)return null;
 const points=a?[...town.points,...city.points]:[...city.points,...town.points];return {points,length:city.length+town.length+dist(edge,Town.nodes[Town.gate])};
}
function cityRoute(start,end,blocked=()=>false,key=null){const cached=key!==null&&key===gridKey,nodes=cached?grid.nodes.slice():[],edges=cached?grid.edges.map(e=>e.slice()):[];function add(p){nodes.push({x:p.x,y:p.y});edges.push([]);return nodes.length-1}function link(a,b){const w=dist(nodes[a],nodes[b]);edges[a].push([b,w]);edges[b].push([a,w])}
if(!cached){for(const y of YS)for(const x of XS)add({x,y});for(let r=0;r<YS.length;r++)for(let c=0;c<XS.length;c++){const i=r*XS.length+c;if(c+1<XS.length&&clear(nodes[i],nodes[i+1],blocked))link(i,i+1);if(r+1<YS.length&&clear(nodes[i],nodes[i+XS.length],blocked))link(i,i+XS.length)}
// The far end of the bridge, where the country road to Bad Lippspringe begins.
const far=add({x:BORDER,y:2160});
// The road to the bridge, with the footpaths of the cathedral quarter branching off.
const quay=YS.indexOf(2160)*XS.length+XS.length-1,ways=new Map(),spot=(x,y)=>{const k=x+':'+y;if(!ways.has(k))ways.set(k,add({x,y}));return ways.get(k)};
let last=quay;for(const x of [2331,2612,2790]){const n=spot(x,2160);if(clear(nodes[last],nodes[n],blocked))link(last,n);last=n}if(clear(nodes[last],nodes[far],blocked))link(last,far);
for(const [x,y,X,Y] of PATHS){
 // Every crossing with another path becomes a node.
 const cuts=[[x,y],[X,Y]];for(const [a,b,A,B] of PATHS){const px=x===X?x:a===A?a:null,py=y===Y?y:b===B?b:null;if(px===null||py===null||(x===X)===(a===A))continue;if(px>=Math.min(x,X)&&px<=Math.max(x,X)&&py>=Math.min(y,Y)&&py<=Math.max(y,Y)&&px>=Math.min(a,A)&&px<=Math.max(a,A)&&py>=Math.min(b,B)&&py<=Math.max(b,B))cuts.push([px,py])}
 cuts.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);for(let i=1;i<cuts.length;i++){const a=spot(...cuts[i-1]),b=spot(...cuts[i]);if(a!==b&&clear(nodes[a],nodes[b],blocked))link(a,b)}
}
if(key!==null){gridKey=key;grid={nodes:nodes.slice(),edges:edges.map(e=>e.slice())}}}const fixed=nodes.length;
const anchors=[];function attach(p){const point=add(p),along=p.x>2200&&p.x<3000?PATHS.map(([x,y,X,Y])=>({x:Math.max(Math.min(x,X),Math.min(Math.max(x,X),p.x)),y:Math.max(Math.min(y,Y),Math.min(Math.max(y,Y),p.y))})):[],candidates=(p.x<2280?[...XS.map(x=>({x,y:Math.max(42,Math.min(END,p.y))})),...YS.map(y=>({x:Math.max(42,Math.min(2160,p.x)),y})),...along]:[{x:p.x,y:2160},...along]).sort((a,b)=>dist(p,a)-dist(p,b));let count=0;for(const a of candidates){if(!clear(p,a,blocked))continue;const ai=add(a);anchors.push(ai);link(point,ai);
 // Junctions on one street are already joined, so the nearest one per direction is enough.
 const near=[-1,-1,-1,-1];for(let i=0;i<fixed;i++){const dx=nodes[i].x-a.x,dy=nodes[i].y-a.y;if(Math.abs(dx)>=.01&&Math.abs(dy)>=.01)continue;const side=Math.abs(dx)<.01?(dy<0?0:1):(dx<0?2:3);if(near[side]<0||dist(nodes[i],a)<dist(nodes[near[side]],a))near[side]=i}
 for(const i of near)if(i>=0&&clear(nodes[i],a,blocked))link(i,ai);if(++count>=3)break}return count?point:-1}
const from=attach(start),to=attach(end);if(from<0||to<0)return null;for(let i=0;i<anchors.length;i++)for(let j=i+1;j<anchors.length;j++){const a=nodes[anchors[i]],b=nodes[anchors[j]];if((Math.abs(a.x-b.x)<.01||Math.abs(a.y-b.y)<.01)&&clear(a,b,blocked))link(anchors[i],anchors[j])}
const costs=nodes.map(()=>Infinity),prev=nodes.map(()=>-1),done=new Set();costs[from]=0;while(done.size<nodes.length){let u=-1;for(let i=0;i<nodes.length;i++)if(!done.has(i)&&(u<0||costs[i]<costs[u]))u=i;if(u<0||!Number.isFinite(costs[u]))break;if(u===to)break;done.add(u);for(const [v,w]of edges[u])if(costs[u]+w<costs[v]){costs[v]=costs[u]+w;prev[v]=u}}
if(!Number.isFinite(costs[to]))return null;const path=[];for(let n=to;n>=0;n=prev[n]){path.push(nodes[n]);if(n===from)break}path.reverse();const simple=[];for(const p of path){if(simple.length&&dist(simple.at(-1),p)<.1)continue;while(simple.length>1){const a=simple.at(-2),b=simple.at(-1),cross=(b.x-a.x)*(p.y-b.y)-(b.y-a.y)*(p.x-b.x);if(Math.abs(cross)>.01)break;simple.pop()}simple.push(p)}return {points:simple,length:costs[to]}}
const api={PATHS,route,clear,XS,YS};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.RoadRouter=api})(typeof window==='undefined'?globalThis:window);
