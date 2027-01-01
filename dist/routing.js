/* Street graph with checked, walkable connectors at either end. */
(function(root){const XS=[42,360,720,1080,1440,1800,2160],YS=[42,360,720,1080,1440,1800,2160,2520,2880,3240,3600,3960,4320,4680,5040,5358],IX=[3600,3960,4320],IY=[1800,2160,2520],END=YS.at(-1);const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
function clear(a,b,blocked){const n=Math.max(1,Math.ceil(dist(a,b)/7));for(let i=0;i<=n;i++)if(blocked(a.x+(b.x-a.x)*i/n,a.y+(b.y-a.y)*i/n,8))return false;return true}
// The street grid only changes when houses do. Callers pass a key for the current
// houses, then the checked grid is kept between routes.
let gridKey=null,grid=null;
function route(start,end,blocked=()=>false,key=null){const cached=key!==null&&key===gridKey,nodes=cached?grid.nodes.slice():[],edges=cached?grid.edges.map(e=>e.slice()):[];function add(p){nodes.push({x:p.x,y:p.y});edges.push([]);return nodes.length-1}function link(a,b){const w=dist(nodes[a],nodes[b]);edges[a].push([b,w]);edges[b].push([a,w])}
if(!cached){for(const y of YS)for(const x of XS)add({x,y});for(let r=0;r<YS.length;r++)for(let c=0;c<XS.length;c++){const i=r*XS.length+c;if(c+1<XS.length&&clear(nodes[i],nodes[i+1],blocked))link(i,i+1);if(r+1<YS.length&&clear(nodes[i],nodes[i+XS.length],blocked))link(i,i+XS.length)}
// Neon Island has its own grid. The bridge joins it to the promenade.
const isle=IY.map(y=>IX.map(x=>add({x,y})));for(let r=0;r<3;r++)for(let c=0;c<3;c++){if(c<2)link(isle[r][c],isle[r][c+1]);if(r<2)link(isle[r][c],isle[r+1][c])}
const quay=YS.indexOf(2160)*XS.length+XS.length-1;if(clear(nodes[quay],nodes[isle[1][0]],blocked))link(quay,isle[1][0]);
if(key!==null){gridKey=key;grid={nodes:nodes.slice(),edges:edges.map(e=>e.slice())}}}const fixed=nodes.length;
const anchors=[];function attach(p){const point=add(p),candidates=(p.x<2280?[...XS.map(x=>({x,y:Math.max(42,Math.min(END,p.y))})),...YS.map(y=>({x:Math.max(42,Math.min(2160,p.x)),y}))]:p.x<3540?[{x:p.x,y:2160},{x:3600,y:Math.max(1800,Math.min(2520,p.y))}]:[...IX.map(x=>({x,y:Math.max(1800,Math.min(2520,p.y))})),...IY.map(y=>({x:Math.max(3600,Math.min(4320,p.x)),y}))]).sort((a,b)=>dist(p,a)-dist(p,b));let count=0;for(const a of candidates){if(!clear(p,a,blocked))continue;const ai=add(a);anchors.push(ai);link(point,ai);
 // Junctions on one street are already joined, so the nearest one per direction is enough.
 const near=[-1,-1,-1,-1];for(let i=0;i<fixed;i++){const dx=nodes[i].x-a.x,dy=nodes[i].y-a.y;if(Math.abs(dx)>=.01&&Math.abs(dy)>=.01)continue;const side=Math.abs(dx)<.01?(dy<0?0:1):(dx<0?2:3);if(near[side]<0||dist(nodes[i],a)<dist(nodes[near[side]],a))near[side]=i}
 for(const i of near)if(i>=0&&clear(nodes[i],a,blocked))link(i,ai);if(++count>=3)break}return count?point:-1}
const from=attach(start),to=attach(end);if(from<0||to<0)return null;for(let i=0;i<anchors.length;i++)for(let j=i+1;j<anchors.length;j++){const a=nodes[anchors[i]],b=nodes[anchors[j]];if((Math.abs(a.x-b.x)<.01||Math.abs(a.y-b.y)<.01)&&clear(a,b,blocked))link(anchors[i],anchors[j])}
const costs=nodes.map(()=>Infinity),prev=nodes.map(()=>-1),done=new Set();costs[from]=0;while(done.size<nodes.length){let u=-1;for(let i=0;i<nodes.length;i++)if(!done.has(i)&&(u<0||costs[i]<costs[u]))u=i;if(u<0||!Number.isFinite(costs[u]))break;if(u===to)break;done.add(u);for(const [v,w]of edges[u])if(costs[u]+w<costs[v]){costs[v]=costs[u]+w;prev[v]=u}}
if(!Number.isFinite(costs[to]))return null;const path=[];for(let n=to;n>=0;n=prev[n]){path.push(nodes[n]);if(n===from)break}path.reverse();const simple=[];for(const p of path){if(simple.length&&dist(simple.at(-1),p)<.1)continue;while(simple.length>1){const a=simple.at(-2),b=simple.at(-1),cross=(b.x-a.x)*(p.y-b.y)-(b.y-a.y)*(p.x-b.x);if(Math.abs(cross)>.01)break;simple.pop()}simple.push(p)}return {points:simple,length:costs[to]}}
const api={route,clear,XS,YS,IX,IY};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.RoadRouter=api})(typeof window==='undefined'?globalThis:window);
