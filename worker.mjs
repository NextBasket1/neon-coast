const json=(value,status=200)=>new Response(JSON.stringify(value),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
const validRoom=s=>typeof s==='string'&&/^[A-Z0-9]{6}$/.test(s);
const validToken=s=>typeof s==='string'&&/^[0-9a-f-]{36}$/.test(s);
const num=(n,min,max,fallback)=>typeof n==='number'&&Number.isFinite(n)?Math.max(min,Math.min(max,n)):fallback;
const palette=['#54d9ff','#eb83b1','#f5bd61','#b393ff','#8be0ae','#ff8968','#aed3ff','#e1e580'];
const combatWeapons=[{damage:35,range:800,delay:550},{damage:22,range:480,delay:320},{damage:12,range:650,delay:170},{damage:30,range:260,delay:850},{damage:55,range:1200,delay:1050},{damage:25,range:58,delay:450}];
const defaultAppearance={shirt:'#7bcdb1',skin:'#d7aa82',hair:'#45372e',pants:'#283e55',shoes:'#172a36'};
function appearance(p){return Object.fromEntries(Object.entries(defaultAppearance).map(([k,v])=>[k,typeof p?.[k]==='string'&&/^#[0-9a-f]{6}$/i.test(p[k])?p[k]:v]))}
function savedAppearance(raw){try{return appearance(JSON.parse(raw))}catch{return appearance(null)}}
function position(p){return [num(p.x,-100,5500,1080),num(p.y,-100,5500,1260),num(p.a,-10000,10000,0),p.driving?1:0,p.inside?1:0,['car','skateboard','bicycle','motorcycle','helicopter'].includes(p.vehicleType)?p.vehicleType:'car',num(p.altitude,0,p.driving?340:72,0)]}
function wallBetween(a,b){const dx=b.x-a.x,dy=b.y-a.y;for(const w of COMBAT_WALLS){let lo=0,hi=1;for(const [o,d,l,h] of [[a.x,dx,w.x,w.x+w.w],[a.y,dy,w.y,w.y+w.h]]){if(Math.abs(d)<1e-8){if(o<l||o>h){lo=2;break}}else{let n=(l-o)/d,f=(h-o)/d;if(n>f)[n,f]=[f,n];lo=Math.max(lo,n);hi=Math.min(hi,f)}}if(lo<=hi&&hi>0&&lo<1)return true}return false}
async function lobby(request,env){
 if(request.method!=='POST')return json({error:'Nur POST erlaubt'},405);if(!env.DB)return json({error:'Multiplayer-Datenbank nicht verfügbar'},503);
 const raw=await request.text();if(raw.length>24576)return json({error:'Anfrage zu groß'},413);let p;try{p=JSON.parse(raw)}catch{return json({error:'Ungültige Anfrage'},400)}if(!p||typeof p!=='object')return json({error:'Ungültige Anfrage'},400);
 const db=env.DB,now=Date.now(),cut=now-30000;let room=typeof p.room==='string'?p.room.toUpperCase():'',token=p.token,respawned=false,hit=false;
 const model=['sedan','sport','suv','compact'].includes(p.model)?p.model:'sedan';
 if(p.action==='create'||p.action==='join'){
  if(p.action==='create'){for(let i=0;i<5;i++){room=crypto.randomUUID().replace(/-/g,'').slice(0,6).toUpperCase();const found=await db.prepare('SELECT 1 FROM lobby_players WHERE room=? AND updated>? LIMIT 1').bind(room,cut).first();if(!found)break;if(i===4)return json({error:'Bitte erneut versuchen'},503)}}
  if(!validRoom(room))return json({error:'Ungültiger Lobbycode'},400);const name=String(p.name||'Spieler').trim().replace(/[^\p{L}\p{N} _-]/gu,'').slice(0,18)||'Spieler';token=crypto.randomUUID();const color=palette[crypto.getRandomValues(new Uint8Array(1))[0]%palette.length];
  const result=await db.prepare('INSERT INTO lobby_players (room,token,name,x,y,a,driving,inside,vehicle_type,altitude,color,updated,pvp,model,invulnerable_until) SELECT ?,?,?,?,?,?,?,?,?,?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM lobby_players WHERE room=? AND updated>?) < 8 AND (?=1 OR EXISTS(SELECT 1 FROM lobby_players WHERE room=? AND updated>?))').bind(room,token,name,...position(p),color,now,p.pvp?1:0,model,now+3000,room,cut,p.action==='create'?1:0,room,cut).run();if(!result.meta.changes)return json({error:'Lobby voll oder nicht gefunden'},409);
 }else{
  if(!validRoom(room)||!validToken(token))return json({error:'Ungültige Sitzung'},400);if(p.action==='leave'){await db.prepare('DELETE FROM lobby_players WHERE room=? AND token=?').bind(room,token).run();return json({ok:true})}
  if(p.action==='chat'||p.action==='signal'){
   const me=await db.prepare('SELECT name,color,voice FROM lobby_players WHERE room=? AND token=? AND updated>?').bind(room,token,cut).first();
   if(!me)return json({error:'Sitzung abgelaufen'},410);
   const chat=p.action==='chat', body=chat?String(p.text||'').replace(/\s+/g,' ').trim():JSON.stringify({type:p.type,sdp:p.sdp});
   if(chat&&(!body||body.length>200))return json({error:'Bitte 1 bis 200 Zeichen eingeben.'},400);
   if(!chat){
    if(!me.voice||me.voice!==p.voice||!validToken(p.target)||p.target===me.voice||!['offer','answer'].includes(p.type)||typeof p.sdp!=='string'||!p.sdp.startsWith('v=0')||p.sdp.length>16000)return json({error:'Sprachverbindung ungültig'},400);
    if(!await db.prepare('SELECT 1 FROM lobby_players WHERE room=? AND voice=? AND updated>?').bind(room,p.target,cut).first())return json({error:'Teilnehmer offline'},409);
   }
   const sender=chat?token.slice(0,8):me.voice,target=chat?'':p.target;
   const result=await db.prepare('INSERT INTO lobby_events(room,sender,name,color,target,body,created) SELECT ?,?,?,?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM lobby_events WHERE room=? AND sender=? AND target=? AND created>?)').bind(room,sender,me.name,me.color,target,body,now,room,sender,target,now-(chat?700:400)).run();
   return result.meta.changes?json({ok:true}):json({error:'Bitte kurz warten.'},429);
  }
  if(!['sync','attack','heal','ram'].includes(p.action))return json({error:'Unbekannte Aktion'},400);
  let self=await db.prepare('SELECT * FROM lobby_players WHERE room=? AND token=? AND updated>?').bind(room,token,cut).first();if(!self)return json({error:'Lobby abgelaufen. Bitte erneut beitreten.'},410);
  if(self.health<=0&&self.respawn_at<=now){await db.prepare('UPDATE lobby_players SET health=100,x=1080,y=1260,driving=0,inside=0,altitude=0,respawn_at=0,invulnerable_until=?,updated=? WHERE room=? AND token=?').bind(now+5000,now,room,token).run();respawned=true}
  if(!respawned&&self.health>0){const injury=num(p.injury,0,100,0);await db.prepare('UPDATE lobby_players SET x=?,y=?,a=?,driving=?,inside=?,vehicle_type=?,altitude=?,updated=?,model=?,pvp=?,health=MAX(0,health-?),last_damage=CASE WHEN ?>0 THEN ? ELSE last_damage END,respawn_at=CASE WHEN health-?<=0 THEN ? ELSE respawn_at END WHERE room=? AND token=?').bind(...position(p),now,model,p.pvp?1:0,injury,injury,now,injury,now+3000,room,token).run()}else await db.prepare('UPDATE lobby_players SET updated=? WHERE room=? AND token=?').bind(now,room,token).run();
  self=await db.prepare('SELECT * FROM lobby_players WHERE room=? AND token=?').bind(room,token).first();
  if(p.action==='heal'){if(self.health<=0||self.health>=100||now-self.last_heal<15000||now-self.last_damage<7000)return json({error:'Heilung: 7 Sekunden ohne Treffer und 15 Sekunden Abstand nötig.'},409);await db.prepare('UPDATE lobby_players SET health=100,last_heal=? WHERE room=? AND token=? AND health>0 AND last_damage<=?').bind(now,room,token,now-7000).run()}
  if(p.action==='ram'){
   if(typeof p.target!=='string'||!/^[0-9a-f]{8}$/.test(p.target))return json({error:'Ungültiges Ziel'},400);
   const other=await db.prepare('SELECT * FROM lobby_players WHERE room=? AND substr(token,1,8)=? AND token<>? AND updated>? LIMIT 1').bind(room,p.target,token,cut).first();
   if(other&&self.pvp&&other.pvp&&self.health>0&&other.health>0&&self.driving&&!other.driving&&!self.inside&&!other.inside&&self.altitude<=8&&other.altitude<=8&&self.invulnerable_until<=now&&other.invulnerable_until<=now){
    const shapes={car:[24,12,380],skateboard:[15,6,53],bicycle:[20,7,83],motorcycle:[23,8,335],helicopter:[34,15,200]},models={sedan:[24,12,360],sport:[25.5,12.4,380],suv:[26.4,13,270],compact:[20,10.8,245]},[l,w,max]=self.vehicle_type==='car'?(models[self.model]||models.sedan):(shapes[self.vehicle_type]||shapes.car);
    const speed=Math.abs(num(p.speed,-max,max,0)),dx=other.x-self.x,dy=other.y-self.y,fx=Math.cos(self.a),fy=Math.sin(self.a);
    if(speed>=17&&Math.abs(dx*fx+dy*fy)<=l+11&&Math.abs(-dx*fy+dy*fx)<=w+11&&!wallBetween(self,other)){
     const cooldown=await db.prepare('UPDATE lobby_players SET last_attack=? WHERE room=? AND token=? AND last_attack<=?').bind(now,room,token,now-1200).run();
     if(cooldown.meta.changes){const damage=Math.min(100,Math.round(speed*.7));const result=await db.prepare('UPDATE lobby_players SET health=MAX(0,health-?),last_damage=?,respawn_at=CASE WHEN health<=? THEN ? ELSE respawn_at END WHERE room=? AND token=? AND health>0 AND pvp=1 AND driving=0 AND inside=0 AND invulnerable_until<=?').bind(damage,now,damage,now+3000,room,other.token,now).run();hit=!!result.meta.changes}
    }
   }
  }
  if(p.action==='attack'){
   const weapon=combatWeapons[Number.isInteger(p.weapon)?p.weapon:-1];if(!weapon||typeof p.target!=='string'||!/^[0-9a-f]{8}$/.test(p.target))return json({error:'Ungültiger Angriff'},400);
   const other=await db.prepare('SELECT * FROM lobby_players WHERE room=? AND substr(token,1,8)=? AND token<>? AND updated>? LIMIT 1').bind(room,p.target,token,cut).first();
   if(other&&self.pvp&&other.pvp&&self.health>0&&other.health>0&&!self.driving&&!other.driving&&!self.inside&&!other.inside&&self.invulnerable_until<=now&&other.invulnerable_until<=now){const dx=other.x-self.x,dy=other.y-self.y,d=Math.hypot(dx,dy),aim=num(p.aim,-10000,10000,self.a),angle=Math.abs(Math.atan2(Math.sin(Math.atan2(dy,dx)-aim),Math.cos(Math.atan2(dy,dx)-aim)));if(d<=weapon.range&&angle<Math.atan2(p.weapon===5?26:18,Math.max(1,d))&&!wallBetween(self,other)){
    const cooldown=await db.prepare('UPDATE lobby_players SET last_attack=?,attacking_until=? WHERE room=? AND token=? AND last_attack<=?').bind(now,now+260,room,token,now-weapon.delay).run();if(cooldown.meta.changes){const result=await db.prepare('UPDATE lobby_players SET health=MAX(0,health-?),last_damage=?,respawn_at=CASE WHEN health<=? THEN ? ELSE respawn_at END WHERE room=? AND token=? AND health>0 AND pvp=1 AND driving=0 AND inside=0 AND invulnerable_until<=?').bind(weapon.damage,now,weapon.damage,now+3000,room,other.token,now).run();hit=!!result.meta.changes}
   }}
  }
 }
 if(p.action==='sync'&&typeof p.voice==='string'&&(!p.voice||validToken(p.voice))){
  await db.prepare('UPDATE lobby_players SET voice=? WHERE room=? AND token=? AND voice<>? AND NOT EXISTS (SELECT 1 FROM lobby_players WHERE room=? AND voice=? AND voice<>?)').bind(p.voice,room,token,p.voice,room,p.voice,'').run();
 }
 if(p.appearance&&typeof p.appearance==='object')await db.prepare('UPDATE lobby_players SET appearance=? WHERE room=? AND token=?').bind(JSON.stringify(appearance(p.appearance)),room,token).run();
 await db.prepare('DELETE FROM lobby_players WHERE updated<?').bind(now-300000).run();const rows=await db.prepare('SELECT token,name,x,y,a,driving,inside,vehicle_type,altitude,color,health,pvp,model,respawn_at,invulnerable_until,attacking_until,last_heal,last_damage,appearance,voice,updated FROM lobby_players WHERE room=? AND updated>? ORDER BY updated DESC LIMIT 8').bind(room,cut).all();
 const self=rows.results.find(r=>r.token===token),peers=rows.results.filter(r=>r.token!==token).map(({token,vehicle_type,updated,...r})=>({...r,age:Math.max(0,now-updated),vehicleType:vehicle_type,appearance:savedAppearance(r.appearance),hit:now-r.last_damage<600,id:token.slice(0,8),punching:r.attacking_until>now,down:r.health<=0,protected:r.invulnerable_until>now}));
 let events=[];
 if(p.action==='create'||p.action==='join')await db.prepare('DELETE FROM lobby_events WHERE created<? OR (room=? AND ?=1)').bind(now-300000,room,p.action==='create'?1:0).run();
 if(self&&p.action==='sync'&&Number.isSafeInteger(p.cursor)){
  events=(await db.prepare('SELECT id,sender,name,color,target,body FROM lobby_events WHERE room=? AND id>? AND ((target=? AND created>?) OR (target=? AND created>?)) ORDER BY id DESC LIMIT 40').bind(room,p.cursor,'',now-300000,self.voice||'-',now-20000).all()).results.reverse();
  if(Math.random()<.02)await db.prepare('DELETE FROM lobby_events WHERE created<?').bind(now-300000).run();
 }
 return json({time:now,events,voice:self?.voice,room,token,peers,count:rows.results.length,hit,respawned,self:self?{health:self.health,x:self.x,y:self.y,driving:self.driving,knocked:self.health<=0,healWait:Math.max(0,15000-(now-self.last_heal),7000-(now-self.last_damage))}:null});
}
export default {async fetch(request,env){const url=new URL(request.url);if(url.pathname==='/api/lobby'){try{return await lobby(request,env)}catch(e){console.error('Lobby request failed',e.message);return json({error:'Online-Verbindung fehlgeschlagen'},500)}}const key=url.pathname==='/'?'/index.html':url.pathname,asset=ASSETS[key];if(!asset)return new Response('Not found',{status:404});return new Response(asset[2]?Uint8Array.from(atob(asset[1]),c=>c.charCodeAt(0)):asset[1],{headers:{'Content-Type':asset[0],'Cache-Control':'no-store','X-Game-Version':'49','X-Content-Type-Options':'nosniff'}})}};
