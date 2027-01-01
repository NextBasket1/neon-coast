/* Weather, ambulance, ambient sound, landing pads on foot and moving the save game. */
const Life=(()=>{
 // --- Weather. Automatic weather follows the real time, so friends share it.
 const weatherKey='neon-coast-weather';let mode='auto',rain=0,wet=0;
 try{const m=localStorage.getItem(weatherKey);if(['auto','dry','rain'].includes(m))mode=m}catch{}
 if($('weatherMode')){$('weatherMode').value=mode;$('weatherMode').onchange=()=>{mode=$('weatherMode').value;try{localStorage.setItem(weatherKey,mode)}catch{}}}
 function wanted(){
  if(mode!=='auto')return mode==='rain'?1:0;
  const t=Date.now()/1000%900;return t>600&&t<780?1:0;
 }
 function tickWeather(dt){
  rain+=clamp(wanted()-rain,-dt/9,dt/9);
  wet=clamp(wet+(rain>.15?dt*rain/16:-dt/110),0,1);
 }
 function drawRain(view){
  if(rain<.03)return;
  const n=Math.round((W<700?60:120)*rain),speed=driving?Math.min(1,Math.abs(car.speed)/200):0,t=clock;
  ctx.save();ctx.setTransform(DPR,0,0,DPR,0,0);ctx.strokeStyle='rgba(208,226,236,'+(.3*rain)+')';ctx.lineWidth=1;ctx.beginPath();
  for(let i=0;i<n;i++){
   const near=.45+.55*((i*37)%17)/17,x=((i*97.3+view.yaw*-640*near+t*26*near)%(W+60)+W+60)%(W+60)-30,y=((i*211.7+t*(880+420*speed)*near)%(H+70)+H+70)%(H+70)-35;
   const lean=(x-W/2)*.05*speed+2.4*near;ctx.moveTo(x,y);ctx.lineTo(x+lean,y+17*near+9*speed);
  }
  ctx.stroke();ctx.restore();
 }
 // --- Ambulance. It comes for anybody who was killed, treats them and leaves.
 let call=null;
 function follow(c,goal,dt,top=92){
  if(!c.routeAt||clock>=c.routeAt){c.routeAt=clock+2.5;c.patrolRoute=RoadRouter.route(c,goal,outsideBlocked,buildingsKey())?.points||[];c.patrolIndex=1}
  const path=c.patrolRoute;while(c.patrolIndex<path.length-1&&distance(c,path[c.patrolIndex])<35)c.patrolIndex++;
  const to=path[c.patrolIndex];if(!to){c.speed=0;return}
  const turn=angle(Math.atan2(to.y-c.y,to.x-c.x)-c.a),speed=Math.min(top,Math.max(14,distance(c,goal)*.8))*(Math.abs(turn)>.8?.35:1);
  c.speed+=(speed-c.speed)*(1-Math.exp(-3*dt));const old=c.a;c.a+=clamp(turn,-1.4*dt,1.4*dt);if(vehicleBlocked(c,c.x,c.y))c.a=old;moveVehicle(c,dt);
 }
 function dropMedic(){if(call?.medic){const i=people.indexOf(call.medic);if(i>=0)people.splice(i,1);call.medic=null;call.car.empty=false}}
 function endCall(removeCar){if(!call)return;dropMedic();if(removeCar){const i=cars.indexOf(call.car);if(i>=0&&call.car!==car)cars.splice(i,1)}call=null}
 function tickRescue(dt){
  const me=driving?car:player;
  if(!call){
   const body=people.find(p=>p.diedAt!==undefined&&!p.officer&&!p.medic&&!p.rescued&&!p.noHelp&&!(p.helpAt>clock)&&clock-p.diedAt>4&&distance(p,me)<900&&p.x<2200);
   if(!body)return;
   const c=createPatrol(body)||createPatrol(body,true);if(!c){body.helpAt=clock+3;return}
   Object.assign(c,{model:'suv',color:'#f2efe6',medic:true,ai:false});cars.push(c);call={car:c,body,state:'drive',since:clock};return;
  }
  const {car:c,body}=call,age=clock-call.since;
  if(c===car&&driving||!cars.includes(c)){body.noHelp=true;endCall(false);return}
  if(call.state==='drive'){
   if(body.diedAt===undefined){call.state='leave';call.since=clock;return}
   if(distance(c,body)<74){
    c.speed=0;let spot=null;for(const s of [1,-1]){const x=c.x-Math.sin(c.a)*22*s,y=c.y+Math.cos(c.a)*22*s;if(!blocked(x,y,6)){spot={x,y};break}}
    if(!spot)spot={x:body.x+9,y:body.y};
    call.medic={...spot,a:0,medic:true,color:'#d8442f',appearance:{shirt:'#d8442f',skin:'#b58061',hair:'#282a2b',pants:'#26323f',shoes:'#172a36'},t:9,hp:100,downUntil:0,angryUntil:0,hitUntil:0,nextHit:0,walking:true};
    people.push(call.medic);c.empty=true;call.state='help';call.since=clock;
   }else{follow(c,body,dt);if(age>40){body.noHelp=true;call.state='leave';call.since=clock}}
  }else if(call.state==='help'){
   const m=call.medic,d=distance(m,body);
   if(!people.includes(m)||m.diedAt!==undefined){call.medic=null;body.noHelp=true;call.state='leave';call.since=clock;return}
   m.a=Math.atan2(body.y-m.y,body.x-m.x);m.walking=d>13&&age<14;
   if(m.walking){const x=m.x,y=m.y;m.x+=Math.cos(m.a)*30*dt;m.y+=Math.sin(m.a)*30*dt;stepPose(m,x,y,false);call.at=clock}
   else if(clock-(call.at||call.since)>.5&&!call.said){call.said=true;m.speechText='Wir kümmern uns darum.';speak(m,['Wir kümmern uns darum.','Ganz ruhig, Hilfe ist da.'],true)}
   if(clock-(call.at||call.since)>6){body.rescued=true;dropMedic();call.state='leave';call.since=clock}
  }else{
   if(!call.away){const s=c.x>1080?-1:1;call.away={x:clamp(c.x+s*1080,360,1800),y:Math.round(c.y/360)*360}}
   follow(c,call.away,dt,80);if(distance(c,me)>620||age>30&&distance(c,me)>160||age>70)endCall(true);
  }
 }
 // --- Standing on a landing pad.
 function padUnder(x,y){for(const b of nearBuildings(x,y)){const p=padOf(b);if(p&&x>p.x&&x<p.x+p.w&&y>p.y&&y<p.y+p.h)return p}return null}
 function stepOut(){
  const p=padUnder(car.x,car.y);if(!p||Math.abs(car.altitude-p.z)>2.5)return false;
  for(const s of [1,-1,2,-2]){const a=car.a+(Math.abs(s)>1?0:Math.PI/2),r=Math.abs(s)>1?62:30,x=car.x+Math.cos(a)*r*Math.sign(s),y=car.y+Math.sin(a)*r*Math.sign(s);
   if(x<p.x+5||x>p.x+p.w-5||y<p.y+5||y>p.y+p.h-5)continue;
   car.speed=0;car.ai=false;Object.assign(player,{x,y,a:car.a,altitude:p.z,roof:p});driving=false;toast('Du stehst auf dem Dach. Mit „Treppe nach unten“ oder R kommst du zur Straße.');return true}
  toast('Lande etwas weiter in der Mitte.');return true;
 }
 function stairs(){
  const b=player.roof?.b;if(!b)return false;
  for(const d of [{x:b.x+b.w/2,y:b.y+b.h+12},{x:b.x+b.w/2,y:b.y-12},{x:b.x-12,y:b.y+b.h/2},{x:b.x+b.w+12,y:b.y+b.h/2}])if(!blocked(d.x,d.y,7)){
   Object.assign(player,{x:d.x,y:d.y,altitude:0,roof:null});jumpVelocity=0;cam.x=player.x;cam.y=player.y;toast('Über die Treppe zurück zur Straße.');return true}
  return false;
 }
 function hud(){if(player.roof&&!driving){const b=$('building');b.disabled=false;b.textContent='Treppe nach unten';const a=$('raidAction');a.hidden=false;a.textContent='Treppe nach unten'}}
 // --- Sound made from filtered noise, following the normal sound switch.
 let nodes=null,lastFoot=0,steppedAt=-1,lastShot=0,nextSiren=0,high=false;
 function build(){
  const buffer=ac.createBuffer(1,ac.sampleRate*3,ac.sampleRate),d=buffer.getChannelData(0);let b=0;
  for(let i=0;i<d.length;i++){const w=Math.random()*2-1;b=.97*b+.03*w;d[i]=w*.5+b*3}
  const layer=(type,f,q=.6)=>{const s=ac.createBufferSource(),filter=ac.createBiquadFilter(),g=ac.createGain();s.buffer=buffer;s.loop=true;filter.type=type;filter.frequency.value=f;filter.Q.value=q;g.gain.value=0;s.connect(filter);filter.connect(g);g.connect(ac.destination);s.start(0,Math.random()*2);return {g,filter}};
  const siren=ac.createOscillator(),sirenGain=ac.createGain();siren.type='triangle';sirenGain.gain.value=0;siren.connect(sirenGain);sirenGain.connect(ac.destination);siren.start();
  nodes={buffer,sea:layer('lowpass',520),city:layer('lowpass',170),rain:layer('highpass',1900,.3),siren,sirenGain};
 }
 function puff(freq,length,volume,type='lowpass'){
  if(!nodes||!soundOn)return;const s=ac.createBufferSource(),f=ac.createBiquadFilter(),g=ac.createGain(),t=ac.currentTime;
  s.buffer=nodes.buffer;f.type=type;f.frequency.value=freq;g.gain.setValueAtTime(volume,t);g.gain.exponentialRampToValueAtTime(.0005,t+length);
  s.connect(f);f.connect(g);g.connect(ac.destination);s.start(t,Math.random()*2,length+.02);
 }
 // Where a sound comes from: quieter with distance, left or right of the view.
 function ears(x,y,range=230){
  const p=driving?car:player,d=Math.hypot(x-p.x,y-p.y);if(d>=range)return null;
  const yaw=p.a+(firstPerson?lookOffset:0),side=firstPerson?(-(x-p.x)*Math.sin(yaw)+(y-p.y)*Math.cos(yaw)):x-p.x;
  return {volume:(1-d/range)**2,pan:clamp(side/Math.max(40,d)*.85,-.85,.85)*Math.min(1,d/25)};
 }
 function voice(at,volume,length){
  const g=ac.createGain(),t=ac.currentTime;g.gain.value=volume*at.volume;let out=g;
  if(ac.createStereoPanner){const p=ac.createStereoPanner();p.pan.value=at.pan;g.connect(p);out=p}
  out.connect(ac.destination);setTimeout(()=>{try{out.disconnect()}catch{}},(length+.3)*1000);return {g,t};
 }
 // One grain of noise with a soft start, so nothing clicks.
 function grain(to,start,type,freq,q,length,volume){
  const s=ac.createBufferSource(),f=ac.createBiquadFilter(),g=ac.createGain();s.buffer=nodes.buffer;f.type=type;f.frequency.value=freq;f.Q.value=q;
  g.gain.setValueAtTime(.0001,start);g.gain.linearRampToValueAtTime(volume,start+Math.min(.008,length*.2));g.gain.exponentialRampToValueAtTime(.0004,start+length);
  s.connect(f);f.connect(g);g.connect(to);s.start(start,Math.random()*2.5,length+.02);
 }
 // What lies under the feet decides the sound of a step.
 function ground(p){
  if(interior)return 'floor';if(p.roof)return 'stone';
  if(p.x>2240&&p.x<3000||p.x>3400&&(p.x<3520||p.x>4400||p.y<1720||p.y>2600))return 'sand';
  const a=Math.abs(((p.x+180)%360+360)%360-180),b=Math.abs(((p.y+180)%360+360)%360-180),m=Math.min(a,b);
  return m<66?'road':m<79?'stone':'grass';
 }
 // A step is a heel that lands, a sole that rolls and, on soft ground, a rustle.
 function step(p,at,volume){
  if(!at||!nodes)return;const kind=ground(p),{g,t}=voice(at,volume,.3),v=()=>.8+Math.random()*.4,wetGround=wet>.4&&kind!=='floor'&&kind!=='sand';
  const heel=(f,a)=>{const o=ac.createOscillator(),h=ac.createGain();o.type='sine';o.frequency.setValueAtTime(f*v(),t);o.frequency.exponentialRampToValueAtTime(f*.45,t+.06);h.gain.setValueAtTime(.0001,t);h.gain.linearRampToValueAtTime(a,t+.004);h.gain.exponentialRampToValueAtTime(.0004,t+.085);o.connect(h);h.connect(g);o.start(t);o.stop(t+.1)};
  if(kind==='grass'){heel(85,.03);grain(g,t,'bandpass',2600*v(),.7,.13,.035);grain(g,t+.05,'bandpass',4200*v(),.9,.11,.022)}
  else if(kind==='sand'){heel(70,.026);grain(g,t,'bandpass',1500*v(),.5,.17,.045);grain(g,t+.06,'highpass',3000,.4,.12,.012)}
  else if(kind==='floor'){heel(150,.075);grain(g,t,'bandpass',950*v(),1.3,.05,.06);grain(g,t+.07*v(),'bandpass',620*v(),1.1,.06,.03)}
  else{heel(kind==='stone'?125:105,.06);grain(g,t,'bandpass',(kind==='stone'?1700:1250)*v(),1,.045,.06);grain(g,t+.065*v(),'bandpass',(kind==='stone'?2300:1700)*v(),.8,.07,.026)}
  if(wetGround)grain(g,t+.02,'highpass',2400,.5,.15,.03);
 }
 // Passing traffic: a few engines follow the nearest cars, pitched by their speed.
 const walkers=new WeakMap();let traffic=null,talkAt=0,hornAt=0;
 function trafficVoices(){
  return Array.from({length:4},()=>{
   const o=ac.createOscillator(),low=ac.createOscillator(),f=ac.createBiquadFilter(),g=ac.createGain(),n=ac.createBufferSource(),nf=ac.createBiquadFilter(),ng=ac.createGain(),pan=ac.createStereoPanner?.();
   o.type='sawtooth';low.type='triangle';f.type='lowpass';f.frequency.value=260;f.Q.value=.6;g.gain.value=0;n.buffer=nodes.buffer;n.loop=true;nf.type='bandpass';nf.frequency.value=700;nf.Q.value=.5;ng.gain.value=.0001;
   const mixGain=ac.createGain();mixGain.gain.value=.35;o.connect(mixGain);mixGain.connect(f);low.connect(f);f.connect(g);n.connect(nf);nf.connect(ng);ng.connect(g);
   if(pan){g.connect(pan);pan.connect(ac.destination)}else g.connect(ac.destination);o.start();low.start();n.start(0,Math.random()*2);return {o,low,f,g,ng,nf,pan,car:null};
  });
 }
 function around(t,on,out){
  traffic??=trafficVoices();const me=driving?car:player,list=[];
  if(on&&out){
   const add=(c,far)=>{if(c===car&&driving||c.parked||(!c.ai&&!c.remote&&!c.police&&Math.abs(c.speed||0)<2)||c.hp<=0)return;const at=ears(c.x,c.y,far);if(at)list.push({c,at})};
   for(const c of cars)add(c,260);for(const c of cops)add(c,300);for(const c of remotePlayers)if(c.kind==='car'||c.driving)add({...c,key:c.id,remote:true,speed:c.speed||60},300);
   list.sort((a,b)=>b.at.volume-a.at.volume);list.length=Math.min(4,list.length);
  }
  const id=c=>c.key||c.id||c,free=traffic.filter(v=>!list.some(l=>id(l.c)===v.car));
  for(const l of list)if(!traffic.some(v=>v.car===id(l.c))){const v=free.pop();if(v)v.car=id(l.c)}
  for(const v of traffic){
   const l=list.find(l=>id(l.c)===v.car);if(!l){v.g.gain.setTargetAtTime(0,t,.12);continue}
   const {c,at}=l,speed=Math.abs(c.speed||0),type=c.vehicleType||'car',quiet=type==='bicycle'||type==='skateboard',gearTop=[45,85,140,260].find(n=>speed<n)||300;
   // Closing in raises the pitch a little, driving away lowers it.
   const d=Math.max(20,Math.hypot(c.x-me.x,c.y-me.y)),near=-((c.x-me.x)*Math.cos(c.a)+(c.y-me.y)*Math.sin(c.a))/d*speed,doppler=1+clamp(near/1800,-.1,.1);
   const f=(type==='motorcycle'?62:type==='helicopter'?30:c.model==='suv'||c.medic?31:37)*(1+speed/gearTop*.95)*doppler;
   v.o.frequency.setTargetAtTime(f*2,t,.08);v.low.frequency.setTargetAtTime(f,t,.08);v.f.frequency.setTargetAtTime(190+f*3,t,.1);
   v.nf.frequency.setTargetAtTime(520+speed*6,t,.12);v.ng.gain.setTargetAtTime(Math.min(1.5,.1+speed*.011),t,.12);
   v.g.gain.setTargetAtTime((quiet?.01:.075)*at.volume*(driving?.55:1),t,.1);v.pan?.pan.setTargetAtTime(at.pan,t,.08);
  }
  if(!on||!out)return;
  // Footsteps of people close by, at the moment their own foot lands.
  let heard=0;
  const folk=[...people,...remotePlayers.filter(p=>p.kind==='person')];
  for(const p of folk){
   if(Math.abs(p.x-me.x)>110||Math.abs(p.y-me.y)>110||p.downUntil>clock||p.sitting||p.walking===false)continue;
   const run=p.angryUntil>clock||p.fleeUntil>clock,phase=Math.floor((p.stepPhase??(clock*(run?12:5.6)+(p.x+p.y)*.016))/Math.PI),last=walkers.get(p);walkers.set(p,phase);
   if(last===undefined||last===phase||heard>2)continue;const at=ears(p.x,p.y,110);if(at&&!driving){heard++;step(p,at,1.5)}
  }
  // Now and then somebody nearby mumbles, coughs or calls out; frightened people shout.
  if(clock>talkAt){
   const near=people.filter(p=>!(p.downUntil>clock)&&distance(p,me)<95);talkAt=clock+(near.length?1.6+Math.random()*3.4:1.5);
   const p=near.find(q=>q.fleeUntil>clock||q.angryUntil>clock||q.speechUntil>clock)||near[Math.floor(Math.random()*near.length)];if(p&&!driving)talk(p,ears(p.x,p.y,130));
  }
  // Impatient drivers sound the horn when something stands right in front of them.
  if(clock>hornAt){
   hornAt=clock+1;const c=cars.find(c=>c.ai&&c!==car&&Math.abs(c.speed)<6&&distance(c,me)<62&&Math.cos(Math.atan2(me.y-c.y,me.x-c.x)-c.a)>.88);
   if(c){hornAt=clock+5+Math.random()*5;const at=ears(c.x,c.y,220);if(at)horn(at)}
  }
 }
 // Speech without words: a buzzing voice through two moving vowel filters.
 function talk(p,at){
  if(!at)return;const upsetNow=p.fleeUntil>clock||p.angryUntil>clock,high=p.look!==undefined&&Math.sin((p.look+.5)*311.7)>0,syllables=upsetNow?2:2+Math.floor(Math.random()*5),each=upsetNow?.2:.15,{g,t}=voice(at,upsetNow?.2:.12,syllables*each+.2);
  const o=ac.createOscillator();o.type='sawtooth';const tone=(high?205:118)*(upsetNow?1.45:1)*(.92+((p.look||0)%7)*.03),a=ac.createBiquadFilter(),b=ac.createBiquadFilter(),env=ac.createGain(),soft=ac.createBiquadFilter();
  a.type=b.type='bandpass';a.Q.value=5;b.Q.value=7;soft.type='lowpass';soft.frequency.value=2600;env.gain.value=0;o.connect(a);o.connect(b);a.connect(env);b.connect(env);env.connect(soft);soft.connect(g);
  const vowels=[[700,1200],[420,2000],[320,2250],[480,900],[340,760]];
  for(let i=0;i<syllables;i++){const s=t+i*each*(.9+Math.random()*.2),[f1,f2]=vowels[Math.floor(Math.random()*5)];a.frequency.setTargetAtTime(f1*(high?1.15:1),s,.02);b.frequency.setTargetAtTime(f2*(high?1.12:1),s,.02);o.frequency.setTargetAtTime(tone*(1.08-.16*i/syllables+Math.random()*.08),s,.03);env.gain.setTargetAtTime(1,s,.02);env.gain.setTargetAtTime(.05,s+each*.6,.03)}
  const end=t+syllables*each+.05;env.gain.setTargetAtTime(0,end,.03);o.start(t);o.stop(end+.15);
 }
 function horn(at){const {g,t}=voice(at,.05,.6);for(const f of [392,494]){const o=ac.createOscillator(),e=ac.createGain(),l=ac.createBiquadFilter();o.type='square';o.frequency.value=f;l.type='lowpass';l.frequency.value=1500;e.gain.setValueAtTime(0,t);e.gain.linearRampToValueAtTime(.6,t+.02);e.gain.setValueAtTime(.6,t+.28);e.gain.linearRampToValueAtTime(0,t+.36);o.connect(l);l.connect(e);e.connect(g);o.start(t);o.stop(t+.4)}}
 function sound(){
  if(!ac||!soundOn&&!nodes)return;
  if(!nodes)try{build()}catch{return}
  const t=ac.currentTime,on=soundOn&&!paused&&started,p=driving?car:player,out=!interior;
  const shore=Math.max(0,p.x<2320?Math.min(2320-p.x,p.x+95,p.y+95,SIZE+95-p.y):p.x>3400?60:0),set=(node,v,s=.5)=>node.gain.setTargetAtTime(on?v:0,t,s);
  set(nodes.sea.g,(out?.085:.012)*Math.exp(-shore/260)*(.72+.28*Math.sin(clock*.62)));
  set(nodes.city.g,(out?.055:.02)*(p.x<2320?1:.3)*Math.max(.35,1-(p.altitude||0)/260));
  set(nodes.rain.g,rain*(out?.05:.012));
  // Siren of the closest ambulance or patrol car on its way.
  let near=null,best=520;for(const c of [...cops,...(call&&call.state==='drive'?[call.car]:[])]){if(Math.abs(c.speed)<8)continue;const d=distance(c,p);if(d<best){best=d;near=c}}
  if(clock>nextSiren||nextSiren-clock>2){high=!high;nextSiren=clock+.55;nodes.siren.frequency.setTargetAtTime(high?585:440,t,.01)}
  set(nodes.sirenGain,near&&out?.022*(1-best/520)**1.5:0,.15);
  around(t,on,out);
  if(!on)return;
  if(shotUntil!==lastShot){if(shotUntil>lastShot&&shotUntil>clock)puff(1500,.28,.24);lastShot=shotUntil}
  if(!driving&&player.stepPhase!==undefined){
   const foot=Math.floor(player.stepPhase/Math.PI);
   if(foot!==lastFoot&&player.paddling!==false){
    lastFoot=foot;const level=interior?0:waterLevel(player);
    // At full speed every second or third footfall is heard: about three per second.
    if(clock-steppedAt<.29&&clock>=steppedAt)return;steppedAt=clock;
    if(level>.05)puff(900,.22,.05);else if(player.altitude<1||player.roof)step(player,ears(player.x,player.y),1.9);
   }
  }
 }
 // --- Save game as text. Only known entries are read, and codes stay private.
 const keep=['neon-coast-v1','neon-coast-properties','neon-coast-skin','neon-coast-fov','neon-coast-graphics','neon-coast-sensitivity','neon-coast-light','neon-coast-car-paint','neon-coast-weather','neon-coast-race-coast-1'];
 const sum=s=>{let h=7;for(let i=0;i<s.length;i++)h=(h*31+s.charCodeAt(i))>>>0;return h.toString(36)};
 function exportSave(){
  save();const data={};for(const k of keep){const v=localStorage.getItem(k);if(v!==null)data[k]=v}
  const body=btoa(unescape(encodeURIComponent(JSON.stringify(data))));return 'NEON1.'+sum(body)+'.'+body;
 }
 function importSave(text){
  const [head,check,body]=String(text).replace(/\s+/g,'').split('.');
  if(head!=='NEON1'||!body||sum(body)!==check)throw Error('Der Code ist nicht vollständig. Kopiere ihn noch einmal ganz.');
  const data=JSON.parse(decodeURIComponent(escape(atob(body)))),valid=keep.filter(k=>typeof data[k]==='string'&&data[k].length<4000);
  if(!valid.length)throw Error('In diesem Code ist kein Spielstand.');
  for(const k of valid)localStorage.setItem(k,data[k]);return valid.length;
 }
 if($('saveMove')){
  const box=$('saveDialog'),note=$('saveNote'),field=$('saveText');
  $('saveMove').onclick=()=>{note.textContent='';try{field.value=exportSave()}catch{field.value='';note.textContent='Dieser Browser erlaubt kein Speichern.'}box.showModal()};
  $('saveClose').onclick=()=>box.close();
  $('saveCopy').onclick=async()=>{try{field.value=exportSave();await navigator.clipboard.writeText(field.value);note.textContent='Kopiert. Füge den Code im anderen Browser ein.'}catch{field.select?.();note.textContent='Markiere den Text und kopiere ihn.'}};
  $('saveLoad').onclick=()=>{try{importSave(field.value);note.textContent='Geladen. Das Spiel startet neu.';setTimeout(()=>location.reload(),700)}catch(e){note.textContent=e instanceof SyntaxError||!e.message?'Der Code ist ungültig.':e.message}};
  box.addEventListener('keydown',e=>e.stopPropagation());
 }
 function tick(dt){tickWeather(dt);if(!interior&&!paused)tickRescue(dt)}
 return {tick,hud,sound,drawRain,stepOut,stairs,padUnder,exportSave,importSave,get rain(){return rain},get wet(){return wet},set(r,w){mode=r?'rain':'dry';rain=r;wet=w},get call(){return call}};
})();
