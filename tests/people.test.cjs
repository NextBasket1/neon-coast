// The photographed people: files, bones, hands, colours and who looks like whom.
const fs=require('fs'),assert=require('assert'),dir=process.cwd()+'/dist/';
globalThis.City3D=require(dir+'view3d.js');const P=require(dir+'people3d.js'),info=JSON.parse(fs.readFileSync(dir+'people/people.json'));
assert.deepStrictEqual(Object.keys(info).sort(),[...P.NAMES].sort());
let bytes=0;for(const n of P.NAMES){const k=info[n],size=fs.statSync(dir+'people/'+n+'.bin').size;
 assert.strictEqual(size,k.verts*24+k.counts.reduce((a,b)=>a+b)*6,n+': points and triangles are complete');assert(k.verts<65536);
 const bin=fs.readFileSync(dir+'people/'+n+'.bin');for(let i=0;i<k.verts;i++){let w=0;for(let j=0;j<4;j++){assert(bin[i*24+16+j]<26,'Known bone');w+=bin[i*24+20+j]}assert.strictEqual(w,255,'Weights add up')}
 for(const f of ['koerper','kopf'])for(const t of ['','-klein'])assert(fs.existsSync(dir+'people/'+n+'-'+f+t+'.webp'));assert(fs.existsSync(dir+'people/'+n+'-maske.webp'));if(k.hairs)assert(fs.existsSync(dir+'people/'+n+'-haar.webp'));P.prepare(k)}
for(const f of fs.readdirSync(dir+'people'))bytes+=fs.statSync(dir+'people/'+f).size;assert(bytes<12e6,'Small enough for phones');assert(/MIT License/i.test(fs.readFileSync(dir+'people/LICENSE.txt','utf8')));
const gpu=fs.readFileSync(dir+'gpu3d.js','utf8'),[,hair,masks]=/photoLayers=\{hair:(\d+),masks:(\d+)\}/.exec(gpu).map(Number);
assert.strictEqual(hair,P.NAMES.length*2);assert.strictEqual(masks,hair+Math.ceil(P.NAMES.length/4));assert.strictEqual(P.WIDTH,26*3+6);assert(gpu.includes('ivec2(78+part,row)'));
console.log('PASS model files, bone weights, licence and photo layers');

const heldBy=(p,n='mann6',time=3)=>{const k=info[n],r=P.pose(k,{x:0,y:0,look:5,...p},time,0,n.startsWith('frau'));for(let i=0;i<26*12;i++)assert(Number.isFinite(P.rows[i]),'Finite bones '+JSON.stringify(p));return r};
const poses=[{},{walking:true},{walking:true,running:true},{walking:true,own:true,stepForward:.2,stepSide:1},{sitting:true},{sitting:true,phone:'call'},{phone:'look'},{speechUntil:99},{officer:true,heldWeapon:{name:'Pistole'},firing:true},{heldWeapon:{name:'Kanone'}},{punching:true,punchT:.5},{jumping:true},{down:true,fall:0},{down:true,fall:1},{swimming:true,paddling:true},{swimming:true},{bag:true,walking:true},{hit:true},{depth:.5}];
for(const n of P.NAMES)for(const p of poses)for(const t of [0,1.3,7.9])heldBy(p,n,t);
for(let s=0;s<6.28;s+=.2){const q=heldBy({walking:true,stepPhase:s}).bones,low=Math.min(q[12][2],q[20][2]);assert(low>5&&low<16,'One foot carries the weight: '+low)}
const still=heldBy({}).bones;assert(still[5][2]>150&&Math.abs(still[12][1]-still[20][1])>12);
const lying=heldBy({down:true,fall:1}).bones;if(process.env.SHOW)console.log(lying.map(v=>v[2].toFixed(0)).join(' '));assert(lying.every(v=>v[2]>2&&v[2]<60),'Somebody lying touches the ground with the whole body');
const seat=heldBy({sitting:true}).bones;assert(seat[10][2]<62&&seat[11][0]>30,'Thighs rest on the seat');
const crawl=heldBy({swimming:true,paddling:true}).bones;assert(crawl.every(v=>v[2]<75)&&crawl[5][0]>crawl[0][0]+40,'Swimming head first');
console.log('PASS nineteen poses of seventeen people');

const dist=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
for(const name of ['Pistole','Kanone','Schnellfeuer','Streublaster','Präzisionsblaster']){const {props,bones}=heldBy({heldWeapon:{name}});assert.strictEqual(props[0].type,'gun');assert(dist(props[0].at,bones[17])<15,'Right hand on the grip');assert(bones[9][0]>props[0].at[0]-14,'Left hand supports the weapon')}
assert.strictEqual(heldBy({phone:'call'}).props[0].type,'phone');const call=heldBy({phone:'call'});assert(dist(call.bones[17],call.bones[5])<30,'Phone at the ear');
for(const vehicleType of ['bicycle','motorcycle'])for(let x=0;x<30;x+=3){const r=P.rider({vehicleType,x,y:0,a:0},0),q=heldBy(r).bones;for(const s of [-1,1]){assert(dist(q[s<0?9:17],r.ride.hand(s))<4,'Hands on the bars of the '+vehicleType+' '+dist(q[s<0?9:17],r.ride.hand(s)));assert(dist(q[s<0?12:20],r.ride.foot(s))<4,'Feet on the pedals of the '+vehicleType)}}
assert(City3D.propMesh([{type:'gun',name:'Pistole',at:[1,1,20],firing:true},{type:'phone',at:[1,1,20]},{type:'bag',at:[1,1,10],tone:1},{type:'helmet',motor:true,at:[0,0,30]},{type:'helmet',at:[0,0,30]}],true).every(f=>f.pts.flat().every(Number.isFinite)));
console.log('PASS hands reach weapons, phones, handlebars and pedals');

const seen=new Set();for(let look=1;look<300;look++){const a=P.kindOf({look});assert.strictEqual(a,P.kindOf({look,walking:true}));assert.strictEqual(a.startsWith('frau'),City3D.outfit(look).woman);seen.add(a)}
assert.strictEqual(seen.size,14,'Everybody appears in the city');assert.strictEqual(P.kindOf({officer:true}),'polizist');assert.strictEqual(P.kindOf({medic:true,appearance:{}}),'sanitaeter');
const skin={shirt:'#ff0000',skin:'#d7aa82',hair:'#45372e',pants:'#283e55',shoes:'#172a36'};P.setKinds(info);
const list=[...Array.from({length:150},(_,i)=>({kind:'person',x:40+i%12,y:i%9,look:i+1,walking:true})),{kind:'car',vehicleType:'bicycle',remote:true,x:60,y:0,appearance:skin},{kind:'car',x:70,y:0,ai:true},{kind:'person',own:true,x:30,y:0,appearance:skin,heldWeapon:{name:'Pistole'}}];
const got=P.collect(list,{x:0,y:0,yaw:0,time:1,inside:true});assert.strictEqual(got.count,112);assert(got.groups.mann6.length>=12);assert.strictEqual(got.groups.mann6[0],30,'The player is never left out');
assert(got.rest.some(p=>p.props?.[0].type==='gun'));assert(got.rest.some(p=>p.kind==='car'&&!p.vehicleType));
const own=P.rows.slice(26*12,26*12+4);assert(own[0]>own[1]*5&&own[3]===1,'Shirt takes the colour from the skin editor');
const ride=P.collect([list[150]],{x:0,y:0,yaw:0,time:1,inside:true});assert(ride.rest.find(p=>p.kind==='car').noRider);assert(ride.rest.some(p=>p.props?.[0].type==='helmet'));
assert(City3D.transportMesh({vehicleType:'bicycle',remote:true,noRider:true,x:0,y:0},0,true).length<City3D.transportMesh({vehicleType:'bicycle',remote:true,x:0,y:0},0,true).length,'Only one rider on a bicycle');
console.log('PASS models per person, player colours, crowd limit and riders');
