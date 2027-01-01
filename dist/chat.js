const comms=(()=>{
 let session=null,cursor=0,unread=0,stream=null,voice='',pending=false,muted=false,ptt=false,held=null,lastSync=0;
 const links=new Map(),dialog=$('commDialog'),log=$('messages'),field=$('chatText');
 function ui(){
  $('chatToggle').textContent=unread?'Chat · '+unread:'Chat';
  $('micToggle').hidden=$('voiceMute').hidden=$('voiceMode').hidden=!stream;
  $('talkKey').hidden=!stream||!ptt||muted;
  $('voiceJoin').textContent=stream?'Sprachchat verlassen':pending?'Warten …':'Sprachchat starten';
  $('voiceJoin').disabled=pending;
  $('voiceMode').textContent=ptt?'Dauerhaft sprechen':'Push-to-Talk';
  $('voiceMute').textContent=muted?'Mikro einschalten':'Stummschalten';
  const live=!muted&&(!ptt||held!==null);
  $('micToggle').textContent=muted?'Mikro aus':live?'Mikro an':'Sprechtaste';
  $('micToggle').classList.toggle('live',!!stream&&live);
  if(stream){
   stream.getAudioTracks()[0].enabled=live;
   const states=[...links.values()].map(l=>l.pc.connectionState);
   $('voiceInfo').textContent=(live?'Mikro an':muted?'Stumm':'Zum Sprechen „Halten“ drücken')+' · '+(states.length?states.filter(s=>s==='connected').length+' von '+states.length+' verbunden':'Warte auf Freunde')+(states.includes('failed')?' · Verbindung blockiert. Sprachchat neu starten.':'');
  }
 }
 function drop(id){
  const l=links.get(id);if(!l)return;
  links.delete(id);l.pc.close();l.audio.srcObject=null;l.audio.remove();
 }
 function stop(reason='Mikrofon aus. Direkte Sprachverbindungen zeigen anderen Teilnehmern eventuell deine IP-Adresse.'){
  pending=false;voice='';held=null;muted=ptt=false;
  stream?.getTracks().forEach(t=>t.stop());stream=null;
  for(const id of links.keys())drop(id);
  $('hear').hidden=true;$('voiceInfo').textContent=reason;ui();
 }
 function reset(){
  if(session===lobby)return;
  session=lobby;cursor=unread=0;lastSync=Date.now();stop();
  $('commBar').hidden=!session;log.textContent='Schreib die erste Nachricht.';field.value='';$('chatError').textContent='';
  if(dialog.open)closePanel('commDialog');
 }
 function show(){
  if(!session)return;
  if($('lobbyDialog').open)closePanel('lobbyDialog');
  openPanel('commDialog');unread=0;ui();log.scrollTop=log.scrollHeight;
 }
 $('chatToggle').onclick=$('openComms').onclick=show;
 $('chatClose').onclick=()=>closePanel('commDialog');
 dialog.addEventListener('cancel',e=>{e.preventDefault();closePanel('commDialog')});
 dialog.addEventListener('keydown',e=>e.stopPropagation());
 $('sendChat').onsubmit=async e=>{
  e.preventDefault();const text=field.value.trim(),old=session;if(!text||!old)return;
  $('chatError').textContent='';field.value='';
  try{await lobbyRequest('chat',{...old,text});if(session===old)syncLobby()}
  catch(err){if(session===old){$('chatError').textContent=err.message;if(!field.value)field.value=text}}
 };
 function message(m){
  if(!log.childElementCount)log.textContent='';
  const line=document.createElement('div'),name=document.createElement('strong');
  name.textContent=m.sender===session.token.slice(0,8)?'Du':m.name;name.style.color=m.color;
  line.append(name,'  '+m.body);log.append(line);if(log.childElementCount>50)log.firstElementChild.remove();
  log.scrollTop=log.scrollHeight;
  if(!dialog.open&&m.sender!==session.token.slice(0,8))unread++;
 }
 $('voiceJoin').onclick=async()=>{
  if(stream){stop();syncLobby();return}
  if(!session||pending)return;
  if(!navigator.mediaDevices?.getUserMedia||!window.RTCPeerConnection){stop('Dieser Browser unterstützt keinen Sprachchat. Öffne das Spiel in Safari oder Chrome.');return}
  const id=voice=crypto.randomUUID();pending=true;ui();
  try{
   const mic=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true},video:false});
   if(id!==voice){mic.getTracks().forEach(t=>t.stop());return}
   pending=false;stream=mic;lastSync=Date.now();mic.getAudioTracks()[0].onended=()=>{if(stream===mic)stop('Mikrofon getrennt.')};ui();syncLobby();
  }catch{if(id===voice)stop('Kein Mikrofonzugriff. Prüfe die Browserfreigabe und versuche es erneut.')}
 };
 $('voiceMute').onclick=$('micToggle').onclick=()=>{held=null;muted=!muted;ui()};
 $('voiceMode').onclick=()=>{held=null;ptt=!ptt;ui()};
 const talk=$('talkKey');
 talk.onpointerdown=e=>{if(held!==null)return;e.preventDefault();talk.setPointerCapture(e.pointerId);held=e.pointerId;ui()};
 talk.onpointerup=talk.onpointercancel=talk.onlostpointercapture=e=>{if(held===e.pointerId){held=null;ui()}};
 addEventListener('pagehide',()=>stop());
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&(stream||pending))stop('Sprachchat beim Wechsel in den Hintergrund beendet.')});
 if(typeof setInterval==='function')setInterval(()=>{if(stream&&Date.now()-lastSync>12000)stop('Lobby-Verbindung unterbrochen. Mikrofon aus.')},2000);
 function listen(audio){audio.play().catch(()=>{$('hear').hidden=false})}
 $('hear').onclick=()=>{$('hear').hidden=true;for(const l of links.values())listen(l.audio)};
 async function send(id,l,type){
  const pc=l.pc;
  await pc.setLocalDescription(type==='offer'?await pc.createOffer():await pc.createAnswer());
  if(pc.iceGatheringState!=='complete')await new Promise(resolve=>{
   const timer=setTimeout(resolve,4500);
   pc.onicegatheringstatechange=()=>{if(pc.iceGatheringState==='complete'){clearTimeout(timer);resolve()}};
  });
  if(links.get(id)===l)await lobbyRequest('signal',{...session,voice,target:id,type,sdp:pc.localDescription.sdp});
 }
 function link(id){
  const pc=new RTCPeerConnection({iceServers:[{urls:'stun:stun.cloudflare.com:3478'}]}),audio=document.createElement('audio');
  const l={pc,audio};links.set(id,l);audio.hidden=true;document.body.append(audio);
  pc.ontrack=e=>{audio.srcObject=e.streams[0]||new MediaStream([e.track]);listen(audio)};
  pc.onconnectionstatechange=ui;
  pc.addTrack(stream.getAudioTracks()[0],stream);
  return l;
 }
 function failed(){if(stream)$('voiceInfo').textContent='Sprachverbindung fehlgeschlagen. Bitte neu starten.'}
 async function signal(m){
  const id=m.sender,desc=JSON.parse(m.body);
  if((desc.type==='offer')!==(id<voice))return;
  const l=links.get(id);if(!l)return;
  await l.pc.setRemoteDescription(desc);
  if(desc.type==='offer')await send(id,l,'answer');
 }
 function receive(data){
  lastSync=Date.now();
  const ready=stream&&voice===data.voice;
  if(ready){
   const ids=new Set(data.peers.map(p=>p.voice).filter(Boolean));
   for(const id of links.keys())if(!ids.has(id))drop(id);
   for(const id of ids)if(!links.has(id)){
    const l=link(id);if(voice<id)send(id,l,'offer').catch(failed);
   }
  }
  for(const m of data.events||[]){
   if(m.id<=cursor)continue;cursor=m.id;
   if(!m.target)message(m);else if(ready&&m.target===voice)signal(m).catch(failed);
  }
  ui();
 }
 return {reset,receive,payload:()=>({cursor,voice:stream?voice:''})};
})();
function commSession(){comms.reset()}
function commReceive(data){comms.receive(data)}
function commPayload(){return comms.payload()}
