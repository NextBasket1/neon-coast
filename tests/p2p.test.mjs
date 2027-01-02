// The lobby of the static page: same answers as the worker, and a complete
// connection over a simulated broker. No real network is used.
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import worker from '../dist/server/index.js';
const source=readFileSync('dist/p2p.js','utf8')+';globalThis.direct=DirectLobby';
const load=extra=>{const box={crypto,setTimeout,clearTimeout,setInterval,clearInterval,JSON,Date,...extra};vm.createContext(box);vm.runInContext(source,box);return box.direct};
const walls=JSON.parse(readFileSync('dist/server/index.js','utf8').match(/^const COMBAT_WALLS=(\[.*?\]);/)[1]);

// Both servers answer the same script at the same simulated time.
let now=1e12;const realNow=Date.now;Date.now=()=>now;
const sqlite=new DatabaseSync(':memory:');for(const name of ['0000_lobbies.sql','0001_vehicle_types.sql','0002_flight_altitude.sql','0003_combat_models.sql','0004_player_appearance.sql','0005_chat.sql'])sqlite.exec(readFileSync('drizzle/'+name,'utf8'));
const env={DB:{prepare(sql){const s=sqlite.prepare(sql);return{bind:(...p)=>({first:async()=>s.get(...p),run:async()=>({meta:{changes:Number(s.run(...p).changes)}}),all:async()=>({results:s.all(...p)})})}}}};
const online=async data=>{const r=await worker.fetch(new Request('https://test.site/api/lobby',{method:'POST',body:JSON.stringify(data)}),env);return{status:r.status,data:await r.json()}};
const room=load().createRoom('ABC234',()=>walls,()=>now),direct=async data=>JSON.parse(JSON.stringify(room.request(data)));
async function play(send,code){
 const log=[],ids=new Map();
 const say=async(who,action,extra={})=>{
  const r=await send({action,room:who?.room??code,token:who?.token,...extra}),d=r.data;
  // Tokens and colours are random in both.
  const clean=JSON.parse(JSON.stringify(d),(k,v)=>k==='token'||k==='room'||k==='color'?undefined:k==='id'&&typeof v==='string'||k==='sender'&&v.length===8?ids.get(v)||'?':v);
  clean.peers?.sort((a,b)=>a.name<b.name?-1:1);clean.peers?.forEach(p=>{for(const k of Object.keys(p))if(p[k]===null)delete p[k]});
  log.push([action,r.status,clean]);return d;
 };
 const enter=async(who,action,name,extra)=>{const d=await say(who,action,{name,...extra});if(d.token)ids.set(d.token.slice(0,8),name);return d};
 const a=await enter(null,'create','Anna!<b>',{x:1080,y:1260,a:-Math.PI/2,pvp:true,model:'sport',appearance:{shirt:'#ff0000',hair:'bad'}});
 const b=await enter(a,'join','Ben',{x:1080,y:1220,a:Math.PI/2,driving:false});
 const A={x:1080,y:1260,a:-Math.PI/2,pvp:true},B={x:1080,y:1220,a:Math.PI/2,pvp:true},hitB={...A,target:b.token.slice(0,8),weapon:5,aim:-Math.PI/2};
 await say(a,'attack',hitB);await say(b,'sync',B);await say(a,'attack',hitB);now+=3100;
 await say(a,'attack',hitB);await say(a,'attack',hitB);await say(b,'heal',B);now+=500;
 await say(a,'attack',{...hitB,aim:Math.PI/2});await say(a,'attack',{...hitB,y:1400});await say(a,'attack',{...hitB,weapon:99});await say(a,'attack',{...hitB,target:'nope'});
 await say(b,'sync',{...B,x:180,y:100});await say(a,'attack',{...hitB,x:72,y:100,aim:0,weapon:0});
 await say(b,'sync',{...B,driving:true});await say(a,'attack',hitB);await say(b,'sync',{...B,inside:true});await say(a,'attack',hitB);await say(b,'sync',B);
 for(let i=0;i<3;i++){await say(a,'attack',hitB);now+=600}
 await say(b,'sync',B);now+=3000;await say(b,'sync',B);await say(a,'attack',hitB);now+=5100;
 const ram={...A,y:1244,driving:true,target:b.token.slice(0,8),speed:90};
 await say(b,'sync',{...B,altitude:12});await say(a,'ram',ram);await say(b,'sync',B);await say(a,'ram',{...ram,x:980});await say(a,'ram',ram);await say(a,'ram',ram);
 await say(a,'sync',{...A,injury:30,vehicleType:'helicopter',altitude:900,x:1e9,y:'x'});now+=7100;await say(a,'heal',A);await say(a,'heal',A);
 const va='11111111-1111-4111-8111-111111111111',vb='22222222-2222-4222-8222-222222222222',call={voice:va,target:vb,type:'offer',sdp:'v=0\r\n'};
 await say(a,'chat',{text:'  Hallo   du '});await say(a,'chat',{text:'x'});await say(b,'chat',{text:''});await say(b,'chat',{text:'y'.repeat(201)});
 await say(a,'signal',call);await say(a,'sync',{...A,voice:va,cursor:0});await say(a,'signal',call);await say(b,'sync',{...B,voice:vb,cursor:0});await say(b,'sync',{...B,voice:va,cursor:0});
 await say(a,'signal',call);await say(a,'signal',call);await say(a,'signal',{...call,sdp:'bad'});await say(b,'sync',{...B,cursor:1});await say(a,'sync',{...A,cursor:0});
 await say(a,'dance');await say({room:a.room,token:'bad'},'sync');await say({room:a.room,token:va},'chat',{text:'x'});
 for(let i=0;i<7;i++)await enter(a,'join','Gast '+i,{x:100,y:100});
 await say(b,'leave');await say(b,'sync',B);now+=31000;await say(a,'sync',A);
 return log;
}
const begin=now,first=await play(online,undefined);now=begin;const second=await play(direct,'ABC234');Date.now=realNow;
assert.equal(first.length,second.length);
first.forEach((entry,i)=>assert.deepEqual(second[i],entry,'Step '+i+' '+entry[0]));
assert(first.filter(e=>e[2].hit).length>=5&&first.some(e=>e[2].respawned)&&first.some(e=>e[1]===409)&&first.some(e=>e[2].events?.length));
console.log('PASS: '+first.length+' lobby requests are answered like the worker does');

// Two browsers, a broker and a data channel, all simulated.
const online2=new Map(),tick=f=>setTimeout(f,0);let brokerUp=true;
class Socket{
 constructor(url){this.readyState=0;this.id=new URL(url).searchParams.get('id');tick(()=>{
  if(!brokerUp){this.readyState=3;this.onclose?.();return}
  if(online2.has(this.id)){this.readyState=1;this.onmessage({data:'{"type":"ID-TAKEN"}'});return}
  this.readyState=1;online2.set(this.id,this);this.onmessage({data:'{"type":"OPEN"}'})})}
 send(text){const m=JSON.parse(text);if(m.type==='HEARTBEAT')return;const to=online2.get(m.dst);tick(()=>to?to.onmessage({data:JSON.stringify({...m,src:this.id})}):this.onmessage({data:JSON.stringify({type:'EXPIRE',src:m.dst})}))}
 close(){if(this.readyState===3)return;this.readyState=3;if(online2.get(this.id)===this)online2.delete(this.id);tick(()=>this.onclose?.())}
}
const peers=new Map();let serial=0,blockedNet=false;
class Peer{
 constructor(){this.key='v=0 '+ ++serial;peers.set(this.key,this);this.iceGatheringState='complete';this.connectionState='new'}
 createDataChannel(){return this.channel=this.end()}
 end(){const pc=this,c={readyState:'connecting',send(data){const o=c.other;tick(()=>o.readyState==='open'&&o.onmessage?.({data}))},close(){if(c.readyState==='closed')return;c.readyState='closed';const o=c.other;tick(()=>{c.onclose?.();o?.close()})}};return c}
 async createOffer(){return{type:'offer',sdp:this.key}}async createAnswer(){return{type:'answer',sdp:this.key}}
 async setLocalDescription(d){this.localDescription=d}
 async setRemoteDescription(d){
  if(d.type==='offer'){this.partner=peers.get(d.sdp);return}
  const host=peers.get(d.sdp);if(blockedNet){tick(()=>{this.connectionState='failed';this.onconnectionstatechange?.()});return}
  const far=host.channel=host.end();far.other=this.channel;this.channel.other=far;host.ondatachannel({channel:far});
  tick(()=>{far.readyState=this.channel.readyState='open';this.channel.onopen()});
 }
 close(){this.connectionState='closed';this.channel?.close()}
}
const browser=()=>{const d=load({WebSocket:Socket,RTCPeerConnection:Peer,buildings:[]});Object.assign(d.config,{retry:20,connect:400,reply:300});return d};
const one=browser(),two=browser(),three=browser();
assert.equal(one.enabled,false,'Pages with a worker keep using it');
await assert.rejects(two.request({action:'join',room:'ZZZZZZ',name:'x'}),/nicht gefunden/);
await assert.rejects(two.request({action:'join',room:'kurz',name:'x'}),/Ungültiger Lobbycode/);
const made=await one.request({action:'create',name:'Anna',x:100,y:200});
assert.match(made.room,/^[A-Z2-9]{6}$/);assert(one.hosting);
const joined=await two.request({action:'join',room:made.room.toLowerCase(),name:'Ben',x:300,y:400});
assert.equal(joined.count,2);assert.equal(joined.peers[0].name,'Anna');assert(!JSON.stringify(joined.peers).includes(made.token),'Sessions stay secret');
const me={room:joined.room,token:joined.token},hostMe={room:made.room,token:made.token};
await two.request({action:'sync',...me,x:333,y:444});
assert.equal((await one.request({action:'sync',...hostMe,x:1,y:2})).peers[0].x,333);
await two.request({action:'chat',...me,text:'Hallo'});
assert.equal((await one.request({action:'sync',...hostMe,cursor:0})).events[0].body,'Hallo');
await assert.rejects(two.request({action:'chat',...me,text:''}),/1 bis 200/);
console.log('PASS: direct lobby connects, shares positions and chat, keeps sessions secret');

// A lost connection is set up again with the same session.
[...peers.values()].filter(p=>p.channel?.readyState==='open').forEach(p=>p.close());await new Promise(r=>setTimeout(r,20));
assert.equal((await two.request({action:'sync',...me,x:350,y:444})).count,2);
assert.equal((await one.request({action:'sync',...hostMe})).peers[0].x,350);
blockedNet=true;await assert.rejects(three.request({action:'join',room:made.room,name:'C'}),/direkte Verbindung/);blockedNet=false;
await two.request({action:'leave',...me});assert.equal((await one.request({action:'sync',...hostMe})).count,1);
const again=await two.request({action:'join',room:made.room,name:'Ben'});
await one.request({action:'leave',...hostMe});await new Promise(r=>setTimeout(r,20));
await assert.rejects(two.request({action:'sync',room:again.room,token:again.token}),/abgelaufen/);
await assert.rejects(two.request({action:'sync',room:again.room,token:again.token}),/abgelaufen/);
brokerUp=false;await assert.rejects(three.request({action:'create',name:'C'}),/Vermittlungsdienst/);
console.log('PASS: direct lobby reconnects, leaves, ends with its host and explains failures');
process.exit(0);
