/* Multiplayer without a game server, used only by the static page.
   Whoever creates the lobby runs it in their own browser; the others connect to
   that browser directly. The rules are the same as in worker.mjs. A public
   PeerJS broker only introduces the browsers to each other. */
const DirectLobby=(()=>{
 const config={
  broker:'wss://0.peerjs.com/peerjs?key=peerjs',
  ice:[{urls:'stun:stun.cloudflare.com:3478'}],
  gather:2500,connect:15000,reply:6000,retry:2000,beat:5000
 };
 const enabled=typeof document!=='undefined'&&document.documentElement?.dataset?.online==='direct';
 const LIMIT=24576,PREFIX='neoncoast-',GONE='Lobby abgelaufen. Wer sie erstellt hat, ist nicht mehr da.';
 const letters='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
 const newCode=()=>Array.from(crypto.getRandomValues(new Uint8Array(6)),n=>letters[n%32]).join('');
 const uuid=()=>{
  if(crypto.randomUUID)return crypto.randomUUID();
  const h=Array.from(crypto.getRandomValues(new Uint8Array(16)),(n,i)=>(i===6?n&15|64:i===8?n&63|128:n).toString(16).padStart(2,'0')).join('');
  return [h.slice(0,8),h.slice(8,12),h.slice(12,16),h.slice(16,20),h.slice(20)].join('-');
 };

 // ---- The room: same answers as the worker, kept in memory ----
 const validToken=s=>typeof s==='string'&&/^[0-9a-f-]{36}$/.test(s);
 const num=(n,min,max,fallback)=>typeof n==='number'&&Number.isFinite(n)?Math.max(min,Math.min(max,n)):fallback;
 const palette=['#54d9ff','#eb83b1','#f5bd61','#b393ff','#8be0ae','#ff8968','#aed3ff','#e1e580'];
 const arms=[{damage:35,range:800,delay:550},{damage:22,range:480,delay:320},{damage:12,range:650,delay:170},{damage:30,range:260,delay:850},{damage:55,range:1200,delay:1050},{damage:25,range:58,delay:450}];
 const plain={shirt:'#7bcdb1',skin:'#d7aa82',hair:'#45372e',pants:'#283e55',shoes:'#172a36'};
 const looks=p=>Object.fromEntries(Object.entries(plain).map(([k,v])=>[k,typeof p?.[k]==='string'&&/^#[0-9a-f]{6}$/i.test(p[k])?p[k]:v]));
 const place=p=>({x:num(p.x,-900,22500,1080),y:num(p.y,-4400,15400,1260),a:num(p.a,-10000,10000,0),driving:p.driving?1:0,inside:p.inside?1:0,vehicle_type:['car','skateboard','bicycle','motorcycle','helicopter'].includes(p.vehicleType)?p.vehicleType:'car',altitude:num(p.altitude,0,600,0)});
 const shapes={car:[24,12,380],skateboard:[8,4,53],bicycle:[14,5.5,83],motorcycle:[16,6.5,335],helicopter:[50,19,200]},models={sedan:[24,12,360],sport:[25.5,12.4,380],suv:[26.4,13,270],compact:[20,10.8,245]};
 function createRoom(room,walls=()=>[],time=Date.now){
  let players=[],events=[],lastEvent=0;
  const bad=(error,status=400)=>({status,data:{error}});
  function wallBetween(a,b){
   const dx=b.x-a.x,dy=b.y-a.y;
   if(typeof Lippe!=='undefined'&&Lippe.ray(a.x,a.y,dx,dy,1)<1)return true;
   for(const w of walls()){
    let lo=0,hi=1;
    for(const [o,d,l,h] of [[a.x,dx,w.x,w.x+w.w],[a.y,dy,w.y,w.y+w.h]]){
     if(Math.abs(d)<1e-8){if(o<l||o>h){lo=2;break}}
     else{let n=(l-o)/d,f=(h-o)/d;if(n>f)[n,f]=[f,n];lo=Math.max(lo,n);hi=Math.min(hi,f)}
    }
    if(lo<=hi&&hi>0&&lo<1)return true;
   }
   return false;
  }
  function hurt(other,damage,now){
   if(other.health<=damage)other.respawn_at=now+3000;
   other.health=Math.max(0,other.health-damage);other.last_damage=now;return true;
  }
  function request(p){
   if(!p||typeof p!=='object')return bad('Ungültige Anfrage');
   const now=time(),live=q=>q.updated>now-30000,active=()=>players.filter(live);
   let me,respawned=false,hit=false;
   const model=['sedan','sport','suv','compact'].includes(p.model)?p.model:'sedan';
   if(typeof p.room!=='string'||p.room.toUpperCase()!==room)return bad(p.action==='join'?'Lobby voll oder nicht gefunden':GONE,p.action==='join'?409:410);
   if(p.action==='create'||p.action==='join'){
    if(active().length>=8||p.action==='join'&&!active().length)return bad('Lobby voll oder nicht gefunden',409);
    const name=String(p.name||'Spieler').trim().replace(/[^\p{L}\p{N} _-]/gu,'').slice(0,18)||'Spieler';
    me={token:uuid(),name,...place(p),color:palette.find(c=>!active().some(q=>q.color===c))||palette[0],updated:now,pvp:p.pvp?1:0,model,health:100,invulnerable_until:now+3000,respawn_at:0,attacking_until:0,last_attack:0,last_heal:0,last_damage:0,appearance:null,voice:''};
    players.push(me);
   }else{
    if(!validToken(p.token))return bad('Ungültige Sitzung');
    me=players.find(q=>q.token===p.token);
    if(p.action==='leave'){players=players.filter(q=>q!==me);return{status:200,data:{ok:true}}}
    const chat=p.action==='chat';
    if(chat||p.action==='signal'){
     if(!me||!live(me))return bad('Sitzung abgelaufen',410);
     const body=chat?String(p.text||'').replace(/\s+/g,' ').trim():JSON.stringify({type:p.type,sdp:p.sdp});
     if(chat&&(!body||body.length>200))return bad('Bitte 1 bis 200 Zeichen eingeben.');
     if(!chat){
      if(!me.voice||me.voice!==p.voice||!validToken(p.target)||p.target===me.voice||!['offer','answer'].includes(p.type)||typeof p.sdp!=='string'||!p.sdp.startsWith('v=0')||p.sdp.length>16000)return bad('Sprachverbindung ungültig');
      if(!active().some(q=>q.voice===p.target))return bad('Teilnehmer offline',409);
     }
     const sender=chat?me.token.slice(0,8):me.voice,target=chat?'':p.target;
     if(events.some(e=>e.sender===sender&&e.target===target&&e.created>now-(chat?700:400)))return bad('Bitte kurz warten.',429);
     events.push({id:++lastEvent,sender,name:me.name,color:me.color,target,body,created:now});
     if(events.length>400)events.splice(0,events.length-400);
     return{status:200,data:{ok:true}};
    }
    if(!['sync','attack','heal','ram'].includes(p.action))return bad('Unbekannte Aktion');
    if(!me||!live(me))return bad('Lobby abgelaufen. Bitte erneut beitreten.',410);
    if(me.health<=0&&me.respawn_at<=now){Object.assign(me,{health:100,x:1080,y:1260,driving:0,inside:0,altitude:0,respawn_at:0,invulnerable_until:now+5000});respawned=true}
    else if(me.health>0){
     const injury=num(p.injury,0,100,0);Object.assign(me,place(p),{model,pvp:p.pvp?1:0});
     if(injury>0)hurt(me,injury,now);
    }
    me.updated=now;
    if(p.action==='heal'){
     if(me.health<=0||me.health>=100||now-me.last_heal<15000||now-me.last_damage<7000)return bad('Heilung: 7 Sekunden ohne Treffer und 15 Sekunden Abstand nötig.',409);
     me.health=100;me.last_heal=now;
    }
    if(p.action==='ram'||p.action==='attack'){
     const ram=p.action==='ram',weapon=arms[Number.isInteger(p.weapon)?p.weapon:-1];
     if(!ram&&!weapon||typeof p.target!=='string'||!/^[0-9a-f]{8}$/.test(p.target))return bad(ram?'Ungültiges Ziel':'Ungültiger Angriff');
     const other=active().find(q=>q!==me&&q.token.startsWith(p.target));
     if(other&&me.pvp&&other.pvp&&me.health>0&&other.health>0&&!other.driving&&!me.inside&&!other.inside&&me.invulnerable_until<=now&&other.invulnerable_until<=now){
      const dx=other.x-me.x,dy=other.y-me.y;
      if(ram&&me.driving&&me.altitude<=8&&other.altitude<=8){
       const [l,w,max]=me.vehicle_type==='car'?models[me.model]:shapes[me.vehicle_type];
       const speed=Math.abs(num(p.speed,-max,max,0)),fx=Math.cos(me.a),fy=Math.sin(me.a);
       if(speed>=17&&Math.abs(dx*fx+dy*fy)<=l+11&&Math.abs(-dx*fy+dy*fx)<=w+11&&me.last_attack<=now-1200&&!wallBetween(me,other)){me.last_attack=now;hit=hurt(other,Math.min(100,Math.round(speed*.7)),now)}
      }
      if(!ram&&!me.driving){
       const d=Math.hypot(dx,dy),aim=num(p.aim,-10000,10000,me.a),turn=Math.atan2(dy,dx)-aim,off=Math.abs(Math.atan2(Math.sin(turn),Math.cos(turn)));
       if(d<=weapon.range&&off<Math.atan2(p.weapon===5?26:18,Math.max(1,d))&&me.last_attack<=now-weapon.delay&&!wallBetween(me,other)){me.last_attack=now;me.attacking_until=now+260;hit=hurt(other,weapon.damage,now)}
      }
     }
    }
    if(p.action==='sync'&&typeof p.voice==='string'&&(!p.voice||validToken(p.voice))&&(!p.voice||!players.some(q=>q!==me&&q.voice===p.voice)))me.voice=p.voice;
   }
   if(p.appearance&&typeof p.appearance==='object')me.appearance=looks(p.appearance);
   players=players.filter(q=>q.updated>=now-300000);events=events.filter(e=>e.created>=now-300000);
   const shown=active(),peers=shown.filter(q=>q!==me).sort((a,b)=>b.updated-a.updated).map(({token,vehicle_type,updated,last_attack,...q})=>({...q,age:Math.max(0,now-updated),vehicleType:vehicle_type,appearance:looks(q.appearance),hit:now-q.last_damage<600,id:token.slice(0,8),punching:q.attacking_until>now,down:q.health<=0,protected:q.invulnerable_until>now}));
   let news=[];
   if(p.action==='sync'&&Number.isSafeInteger(p.cursor))news=events.filter(e=>e.id>p.cursor&&(e.target===''?e.created>now-300000:e.target===me.voice&&e.created>now-20000)).slice(-40).map(({created,...e})=>e);
   return{status:200,data:{time:now,events:news,voice:me.voice,room,token:me.token,peers,count:shown.length,hit,respawned,self:{health:me.health,x:me.x,y:me.y,driving:me.driving,knocked:me.health<=0,healWait:Math.max(0,15000-(now-me.last_heal),7000-(now-me.last_damage))}}};
  }
  return{room,request};
 }

 // ---- The broker passes the two connection descriptions along ----
 const wait=ms=>new Promise(done=>setTimeout(done,ms));
 function openBroker(id,receive){
  const token=uuid().slice(0,12);let socket=null,beat=null,closed=false,delay=config.retry,first=null;
  const ready=new Promise((ok,fail)=>{first={ok,fail}});
  function connect(){
   if(closed)return;let opened=false;
   const mine=socket=new WebSocket(config.broker+'&id='+encodeURIComponent(id)+'&token='+token+'&version=1.5.4');
   mine.onmessage=e=>{
    let m;try{m=JSON.parse(e.data)}catch{return}
    if(m.type==='OPEN'){
     opened=true;delay=config.retry;first.ok();clearInterval(beat);
     beat=setInterval(()=>{if(mine.readyState===1)mine.send('{"type":"HEARTBEAT"}')},config.beat);
    }else if(m.type==='ID-TAKEN'){first.fail(Error('taken'));close()}
    else if(m.type==='ERROR')mine.close();
    else receive(m);
   };
   mine.onclose=()=>{
    clearInterval(beat);if(closed)return;
    if(!opened)first.fail(Error('Der Vermittlungsdienst ist gerade nicht erreichbar. Bitte später noch einmal versuchen.'));
    setTimeout(connect,delay);delay=Math.min(30000,delay*2);
   };
   mine.onerror=()=>{};
  }
  function close(){closed=true;clearInterval(beat);socket?.close()}
  connect();
  const late=setTimeout(()=>first.fail(Error('Der Vermittlungsdienst antwortet nicht. Bitte prüfe deine Internetverbindung.')),config.connect);
  ready.then(()=>clearTimeout(late),()=>{clearTimeout(late);close()});
  return{ready,close,send:(type,dst,payload)=>{if(socket?.readyState===1)socket.send(JSON.stringify({type,dst,payload}))}};
 }
 // Wait until all addresses are known, so that one message each way is enough.
 async function described(pc){
  const until=Date.now()+config.gather;
  while(pc.iceGatheringState!=='complete'&&Date.now()<until)await wait(50);
  return{type:pc.localDescription.type,sdp:pc.localDescription.sdp};
 }
 // Message format of the PeerJS broker.
 const wrap=(sdp,connectionId,extra={})=>({sdp,type:'data',connectionId,...extra});
 const validDescription=(d,type)=>d&&d.type===type&&typeof d.sdp==='string'&&d.sdp.startsWith('v=0')&&d.sdp.length<16000;

 // ---- Host ----
 let host=null,guest=null;
 async function openRoom(){
  for(let i=0;i<5;i++){
   const code=newCode(),links=new Set(),asked=new Map(),room=createRoom(code,()=>typeof buildings==='undefined'?[]:buildings);let broker;
   async function admit(m){
    const now=Date.now();for(const [id,t] of asked)if(now-t>60000)asked.delete(id);
    if(m.type!=='OFFER'||typeof m.src!=='string'||!validDescription(m.payload?.sdp,'offer')||links.size>=14||asked.size>=40||asked.has(m.src))return;
    asked.set(m.src,now);
    const pc=new RTCPeerConnection({iceServers:config.ice});links.add(pc);
    const drop=()=>{links.delete(pc);pc.close()},unused=setTimeout(drop,config.connect+5000);
    pc.onconnectionstatechange=()=>{if(['failed','closed'].includes(pc.connectionState))drop()};
    pc.ondatachannel=({channel})=>{
     let budget=40,last=Date.now();clearTimeout(unused);channel.onclose=drop;
     channel.onmessage=({data})=>{
      const t=Date.now();budget=Math.min(40,budget+(t-last)*.03);last=t;
      if(typeof data!=='string'||data.length>LIMIT||budget<1)return;budget--;
      let q;try{q=JSON.parse(data)}catch{return}
      if(!Number.isSafeInteger(q?.n)||q.body?.action==='create')return;
      const answer=room.request(q.body);
      if(channel.readyState==='open')channel.send(JSON.stringify({n:q.n,...answer}));
     };
    };
    try{await pc.setRemoteDescription(m.payload.sdp);await pc.setLocalDescription(await pc.createAnswer());broker.send('ANSWER',m.src,wrap(await described(pc),String(m.payload.connectionId).slice(0,60)))}catch{drop()}
   }
   broker=openBroker(PREFIX+code,admit);
   try{await broker.ready}catch(e){if(e.message==='taken')continue;throw e}
   return{room,close(){broker.close();for(const pc of links)pc.close();links.clear()}};
  }
  throw Error('Bitte erneut versuchen');
 }

 // ---- Guest ----
 async function callHost(code){
  let pc,broker,answer;const answered=new Promise((ok,fail)=>{answer={ok,fail}});answered.catch(()=>{});
  broker=openBroker(PREFIX+'g-'+uuid(),m=>{
   if(m.type==='ANSWER'&&validDescription(m.payload?.sdp,'answer'))answer.ok(m.payload.sdp);
   else if(m.type==='EXPIRE'||m.type==='LEAVE')answer.fail(Object.assign(Error('Lobby voll oder nicht gefunden'),{missing:true}));
  });
  const late=setTimeout(()=>answer.fail(Error('Die Lobby antwortet nicht. Bitte noch einmal versuchen.')),config.connect);
  try{
   await broker.ready;
   pc=new RTCPeerConnection({iceServers:config.ice});
   const channel=pc.createDataChannel('lobby'),open=new Promise(ok=>{channel.onopen=ok});
   await pc.setLocalDescription(await pc.createOffer());
   const connection='dc_'+uuid().replace(/-/g,'').slice(0,20);
   broker.send('OFFER',PREFIX+code,wrap(await described(pc),connection,{metadata:null,label:connection,reliable:true,serialization:'raw'}));
   await pc.setRemoteDescription(await answered);
   const failed=new Promise(ok=>{pc.onconnectionstatechange=()=>{if(pc.connectionState==='failed')ok('failed')}});
   if(await Promise.race([open,failed,wait(config.connect).then(()=>'failed')])==='failed')throw Error('Eure Netze lassen keine direkte Verbindung zu. Probiert es im gleichen WLAN oder mit einem anderen Netz.');
   const pending=new Map();let n=0,missed=0;
   const link={code,open:true,close(){link.open=false;pc.close();for(const q of pending.values())q.fail(Error('Verbindung unterbrochen. Neuer Versuch …'));pending.clear()},
    request(body){
     return new Promise((ok,fail)=>{
      const id=++n,timer=setTimeout(()=>{pending.delete(id);if(++missed>1)link.close();fail(Error('Die Verbindung hakt gerade …'))},config.reply);
      pending.set(id,{ok:r=>{clearTimeout(timer);ok(r)},fail:e=>{clearTimeout(timer);fail(e)}});
      channel.send(JSON.stringify({n:id,body}));
     });
    }};
   channel.onmessage=({data})=>{let r;try{r=JSON.parse(data)}catch{return}missed=0;const q=pending.get(r.n);if(q){pending.delete(r.n);q.ok(r)}};
   channel.onclose=()=>link.close();pc.onconnectionstatechange=()=>{if(['failed','closed'].includes(pc.connectionState)&&link.open)link.close()};
   return link;
  }catch(e){pc?.close();throw e}finally{clearTimeout(late);broker.close()}
 }
 function shut(){host?.close();host=null;guest?.close();guest=null}

 // Same contract as the fetch call to the worker: data, or an Error to show.
 let calling=null;
 async function request(body){
  if(typeof RTCPeerConnection==='undefined'||typeof WebSocket==='undefined')throw Error('Dieser Browser kann keine direkten Verbindungen aufbauen.');
  const {action}=body,code=String(body.room||'').toUpperCase();let answer;
  if(action==='create'){shut();host=await openRoom();body.room=host.room.room}
  else if(action==='join'){
   if(!/^[A-Z0-9]{6}$/.test(code))throw Error('Ungültiger Lobbycode');
   shut();guest=await callHost(code);
  }else if(!host&&!guest)throw Error(GONE);
  // A phone that slept for a moment calls the lobby again with its old session.
  if(!host&&!guest.open){
   if(action==='leave'){shut();return{ok:true}}
   try{const again=await(calling||=callHost(guest.code).finally(()=>{calling=null}));if(!guest){again.close();throw Error(GONE)}guest=again}
   catch(e){if(!e.missing)throw e;shut();throw Error(GONE)}
  }
  body=JSON.parse(JSON.stringify(body));
  answer=host?host.room.request(body):await guest.request(body);
  if(action==='leave')shut();
  if(answer.status!==200){if(action==='create'||action==='join'||answer.status===410)shut();throw Error(answer.data?.error||'Verbindung fehlgeschlagen')}
  return JSON.parse(JSON.stringify(answer.data));
 }
 if(enabled&&typeof addEventListener==='function')addEventListener('pagehide',e=>{if(!e.persisted)shut()});
 return{enabled,config,request,createRoom,get hosting(){return!!host}};
})();
