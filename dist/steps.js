// Footsteps, rendered once per variant and then only played back.
// A step is a heel that lands, a sole that rolls and a toe that pushes off.
// Nothing in it is a pure tone: short noise excites a few strongly damped
// resonances, so it knocks or crunches instead of beeping.
(root=>{
 const VARIANTS=8,LENGTH=.34;
 // body: resonances [Hz, damping time, level], tap: contact noise [Hz, Q, decay, level],
 // roll: sole noise [Hz, Q, level], grit: tiny stones per second and level, edge: softness of the attack.
 // hard: how much of the shoe is heard; soft ground swallows most of it.
 // Chosen by ear: light, short taps that stay in the background.
 const grounds={
  road:{hard:1,body:[[105,.01,.6]],tap:[850,.5,.008,.5],roll:[1300,.5,.03],grit:[170,.1],edge:.002,top:2800},
  stone:{hard:1,body:[[150,.008,.5],[340,.006,.3]],tap:[1500,.6,.006,.6],roll:[1900,.5,.012],grit:[0,0],edge:.0012,top:4200},
  wood:{hard:.9,body:[[128,.022,.9],[236,.016,.6],[410,.009,.25]],tap:[640,.6,.006,.3],roll:[800,.5,.008],grit:[0,0],edge:.0018,top:2000,room:.1},
  carpet:{hard:.35,body:[[82,.013,.6]],tap:[380,.5,.012,.22],roll:[620,.5,.03],grit:[0,0],edge:.006,top:1000},
  grass:{hard:.3,body:[[84,.012,.35]],tap:[1500,.5,.016,.2],roll:[2900,.5,.16],grit:[160,.08],edge:.006,top:5200},
  sand:{hard:.22,body:[[70,.016,.35]],tap:[620,.5,.026,.25],roll:[1350,.45,.19],grit:[520,.09],edge:.011,top:3000},
  water:{hard:.2,body:[[95,.02,.2]],tap:[620,.5,.045,.35],roll:[950,.5,.4],grit:[100,.3],edge:.013,top:3000,splash:true},
  puddle:{hard:.2,body:[],tap:[1800,.5,.012,.3],roll:[2500,.5,.15],grit:[110,.2],edge:.004,top:4800,splash:true}
 };
 // Factors on the ground: pitch and weight of the knock, colour, level and length
 // of the tap, softness, brightness, scuffing, toe against heel and loudness.
 // slap: the loose sole of a sandal hits the foot once more.
 const shoes={
  sneaker:{name:'Turnschuhe',pitch:1,weight:1,tap:.8,click:.8,long:1.1,edge:1.5,top:.85,scuff:1.2,toe:1,loud:1},
  leather:{name:'Lederschuhe',pitch:1.35,weight:.9,tap:1.5,click:1.35,long:.8,edge:.7,top:1.5,scuff:.8,toe:1.35,loud:1.05},
  boots:{name:'Stiefel',pitch:.66,weight:1.9,tap:.62,click:.95,long:1.5,edge:1,top:.9,scuff:1.7,toe:1.1,loud:1.3},
  heels:{name:'Absätze',pitch:2.3,weight:.5,tap:2.7,click:1.9,long:.5,edge:.35,top:2.4,scuff:.25,toe:.55,loud:1},
  flats:{name:'Ballerinas',pitch:1.2,weight:.32,tap:1.2,click:1.2,long:.55,edge:1,top:1.15,scuff:.5,toe:2,loud:.8},
  sandals:{name:'Sandalen',pitch:.95,weight:.6,tap:1.25,click:1.15,long:1.2,edge:1,top:1.35,scuff:2,toe:.6,slap:.75,loud:1},
  barefoot:{name:'Barfuß',pitch:.82,weight:.8,tap:.42,click:.9,long:1.9,edge:2.6,top:.45,scuff:1,toe:.8,loud:.75}
 };
 const blends=new Map();
 function blend(kind,shoe){
  const key=kind+shoe;let b=blends.get(key);if(b)return b;
  const g=grounds[kind]||grounds.road,s=shoes[shoe]||shoes.sneaker,by=v=>v**g.hard;
  b={...g,body:g.body.map(([f,d,a])=>[f*by(s.pitch),d,a*by(s.weight)]),tap:[g.tap[0]*by(s.tap),g.tap[1],g.tap[2]*by(s.long),g.tap[3]*by(s.click)],
   roll:[g.roll[0],g.roll[1],g.roll[2]*by(s.scuff)],edge:g.edge*by(s.edge),top:g.top*by(s.top),toe:by(s.toe),slap:(s.slap||0)*(.25+.75*g.hard)};
  blends.set(key,b);return b;
 }
 function random(seed){let s=seed>>>0||1;return ()=>{s=s+0x6D2B79F5>>>0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296}}
 function band(rate,f,q){
  const w=2*Math.PI*Math.min(f,rate*.45)/rate,a=Math.sin(w)/(2*q),n=1+a,b0=a/n,a1=-2*Math.cos(w)/n,a2=(1-a)/n;let x1=0,x2=0,y1=0,y2=0;
  return x=>{const y=b0*(x-x2)-a1*y1-a2*y2;x2=x1;x1=x;y2=y1;y1=y;return y};
 }
 // run: shorter contact, heel and toe almost together and more weight on the ground.
 function render(kind,variant,rate=44100,run=false,shoe='sneaker'){
  const g=blend(kind,shoe),rnd=random(7919*(variant+1)+kind.length*131+kind.charCodeAt(0)*17+(run?50021:0)+Object.keys(shoes).indexOf(shoe)*3571),about=k=>1+(rnd()-.5)*2*k,size=Math.ceil(rate*LENGTH),out=new Float32Array(size),noise=()=>rnd()*2-1;
  const contact=run?.1*about(.12):.17*about(.12);
  const hit=(at,level,bright)=>{
   const from=Math.floor(at*rate),modes=g.body.map(([f,decay,a])=>({f:band(rate,f*about(.13),1.6),decay:decay*about(.2),a:a*about(.2)})),tap=band(rate,g.tap[0]*bright*about(.16),g.tap[1]),fade=g.tap[2]*about(.25),loud=g.tap[3]*about(.2);
   for(let i=from;i<size;i++){
    const t=(i-from)/rate;if(t>.2)break;const n=noise(),soft=1-Math.exp(-t/g.edge);let v=0;
    for(const m of modes)v+=m.f(n)*Math.exp(-t/m.decay)*m.a*5;
    out[i]+=level*soft*(v+tap(n)*Math.exp(-t/fade)*loud*2.2);
   }
  };
  hit(.002,1,1);hit(.002+contact*(run?.42:.56)*about(.15),(run?.62:.4)*g.toe*about(.25),1.25);
  if(g.slap)hit(.002+contact*(run?.95:.86)*about(.1),g.slap*about(.2),1.7);
  const sole=band(rate,g.roll[0]*about(.15),g.roll[1]),wash=band(rate,g.roll[0]*.45,.5),long=contact*(g.splash?1.5:1);let flutter=1,aim=1;
  for(let i=0;i<size;i++){
   const t=i/rate/long;if(t>1)break;if(i%Math.round(rate*.004)===0)aim=.35+rnd()*1.3;flutter+=(aim-flutter)*.02;
   const n=noise(),shape=Math.sin(Math.PI*Math.min(1,t**.62))**1.3;out[i]+=g.roll[2]*shape*flutter*(sole(n)*1.7+(g.splash?wash(n)*1.1:0));
  }
  // Single grains or drops: each one a very short click with its own colour.
  for(let t=.003-Math.log(1-rnd())/(g.grit[0]||1e-9);t<long*(g.splash?1.25:1);t-=Math.log(1-rnd())/g.grit[0]){
   const from=Math.floor(t*rate),f=band(rate,(g.splash?900+rnd()*2600:1800+rnd()*3800),g.splash?3:1.1),life=(g.splash?.006:.0016)*about(.5),a=g.grit[1]*rnd()**2*3*Math.sin(Math.PI*Math.min(1,t/(long*1.3)));
   for(let i=from,n=Math.min(size,from+Math.ceil(rate*life*6));i<n;i++)out[i]+=f(noise())*a*Math.exp(-(i-from)/rate/life);
  }
  // Walls of a room send back a few dull copies.
  if(g.room){const dry=out.slice();for(const [delay,a] of [[.013,.55],[.023,.4],[.037,.28],[.058,.16]]){const d=Math.floor(delay*about(.1)*rate);let low=0;for(let i=d;i<size;i++){low+=(dry[i-d]-low)*.22;out[i]+=low*a*g.room*2}}}
  const k=1-Math.exp(-2*Math.PI*g.top/rate),h=Math.exp(-2*Math.PI*42/rate);let low=0,base=0,prev=0,peak=0,energy=0;
  for(let i=0;i<size;i++){low+=(out[i]-low)*k;base=h*(base+low-prev);prev=low;out[i]=base}
  const end=Math.floor(size*.8);for(let i=0;i<size;i++){if(i>end)out[i]*=(size-i)/(size-end);peak=Math.max(peak,Math.abs(out[i]));energy+=out[i]**2}
  // Equal loudness between variants, without letting a single spike stand out.
  const gain=Math.min(.95/peak,.085/Math.sqrt(energy/size))*about(.08);for(let i=0;i<size;i++)out[i]=Math.tanh(out[i]*gain);
  return out;
 }
 const cache=new Map();let last=-1;
 function buffer(ac,kind,run,shoe){
  let n=Math.floor(Math.random()*(VARIANTS-1));if(n>=last)n++;last=n;const key=kind+shoe+n+run;let b=cache.get(key);
  if(!b){const data=render(kind,n,ac.sampleRate,run,shoe);b=ac.createBuffer(1,data.length,ac.sampleRate);b.getChannelData(0).set(data);cache.set(key,b)}
  return b;
 }
 function play(ac,to,kind,{run=false,level=1,foot=0,shoe='sneaker',at=ac.currentTime}={}){
  const s=ac.createBufferSource(),g=ac.createGain();s.buffer=buffer(ac,kind,run,shoe);s.playbackRate.value=(foot?1.025:.985)*(.95+Math.random()*.1);
  g.gain.value=level*(shoes[shoe]||shoes.sneaker).loud*(.84+Math.random()*.3);s.connect(g);g.connect(to);s.start(at);
 }
 // When does a foot land? At a sprint both feet together would rattle like a
 // drum roll, so then only one of them is heard, always the same one.
 // Returns how long ago it landed, so playback can even out the frame rate.
 function landing(state,phase,clock){
  const before=state.phase,dt=clock-state.clock;state.phase=phase;state.clock=clock;
  if(before===undefined||dt<=0||dt>.25){state.rate=0;return null}
  const moved=((phase-before)%(2*Math.PI)+2*Math.PI)%(2*Math.PI);if(moved<1e-6){state.rate=0;return null}
  if(moved>2.5)return null;
  const rate=moved/dt;state.rate=state.rate?state.rate+(rate-state.rate)*.3:rate;
  const foot=Math.floor(phase/Math.PI)&1;if(foot===(Math.floor(before/Math.PI)&1))return null;
  if(Math.PI/state.rate<.24&&foot)return null;
  return {foot,late:Math.min(dt,(phase%Math.PI)/rate)};
 }
 // What the photographed people wear on their feet; everybody else has sneakers.
 const worn={frau1:'leather',frau2:'heels',frau3:'flats',frau4:'boots',frau5:'heels',frau6:'flats',frau7:'heels',mann2:'leather',mann3:'leather',mann5:'leather',mann7:'leather',polizist:'boots'};
 const shoeOf=name=>worn[name]||'sneaker';
 const api={render,play,landing,grounds,shoes,shoeOf,VARIANTS};root.Steps=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
