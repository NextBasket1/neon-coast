// Footsteps, rendered once per variant and then only played back.
// A step is a heel that lands, a sole that rolls and a toe that pushes off.
// Nothing in it is a pure tone: short noise excites a few strongly damped
// resonances, so it knocks or crunches instead of beeping.
(root=>{
 const VARIANTS=8,LENGTH=.34;
 // body: resonances [Hz, damping time, level], tap: contact noise [Hz, Q, decay, level],
 // roll: sole noise [Hz, Q, level], grit: tiny stones per second and level, edge: softness of the attack.
 const grounds={
  road:{body:[[92,.022,1],[178,.013,.5]],tap:[1150,.55,.013,.55],roll:[1900,.5,.13],grit:[420,.2],edge:.0016,top:5200},
  stone:{body:[[118,.019,.9],[262,.011,.5]],tap:[1650,.6,.011,.62],roll:[2500,.5,.09],grit:[200,.15],edge:.001,top:6500},
  wood:{body:[[104,.034,1],[212,.026,.6],[395,.014,.3]],tap:[820,.6,.012,.42],roll:[1200,.5,.06],grit:[0,0],edge:.0015,top:3600,room:.2},
  carpet:{body:[[78,.026,1],[140,.016,.4]],tap:[520,.5,.02,.28],roll:[900,.5,.08],grit:[0,0],edge:.005,top:1900,room:.08},
  grass:{body:[[72,.026,.75]],tap:[900,.5,.03,.2],roll:[3100,.45,.36],grit:[620,.17],edge:.007,top:6000},
  sand:{body:[[66,.03,.6]],tap:[700,.5,.04,.3],roll:[1500,.4,.4],grit:[1500,.15],edge:.011,top:4200},
  water:{body:[[88,.05,.35]],tap:[650,.5,.07,.5],roll:[1100,.5,.75],grit:[260,.5],edge:.016,top:3800,splash:true},
  puddle:{body:[],tap:[2300,.5,.02,.35],roll:[3000,.5,.4],grit:[330,.4],edge:.003,top:7000,splash:true}
 };
 function random(seed){let s=seed>>>0||1;return ()=>{s=s+0x6D2B79F5>>>0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296}}
 function band(rate,f,q){
  const w=2*Math.PI*Math.min(f,rate*.45)/rate,a=Math.sin(w)/(2*q),n=1+a,b0=a/n,a1=-2*Math.cos(w)/n,a2=(1-a)/n;let x1=0,x2=0,y1=0,y2=0;
  return x=>{const y=b0*(x-x2)-a1*y1-a2*y2;x2=x1;x1=x;y2=y1;y1=y;return y};
 }
 // run: shorter contact, heel and toe almost together and more weight on the ground.
 function render(kind,variant,rate=44100,run=false){
  const g=grounds[kind]||grounds.road,rnd=random(7919*(variant+1)+kind.length*131+kind.charCodeAt(0)*17+(run?50021:0)),about=k=>1+(rnd()-.5)*2*k,size=Math.ceil(rate*LENGTH),out=new Float32Array(size),noise=()=>rnd()*2-1;
  const contact=run?.1*about(.12):.17*about(.12);
  const hit=(at,level,bright)=>{
   const from=Math.floor(at*rate),modes=g.body.map(([f,decay,a])=>({f:band(rate,f*about(.13),1.6),decay:decay*about(.2),a:a*about(.2)})),tap=band(rate,g.tap[0]*bright*about(.16),g.tap[1]),fade=g.tap[2]*about(.25),loud=g.tap[3]*about(.2);
   for(let i=from;i<size;i++){
    const t=(i-from)/rate;if(t>.2)break;const n=noise(),soft=1-Math.exp(-t/g.edge);let v=0;
    for(const m of modes)v+=m.f(n)*Math.exp(-t/m.decay)*m.a*5;
    out[i]+=level*soft*(v+tap(n)*Math.exp(-t/fade)*loud*2.2);
   }
  };
  hit(.002,1,1);hit(.002+contact*(run?.42:.56)*about(.15),(run?.62:.4)*about(.25),1.25);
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
 function buffer(ac,kind,run){
  let n=Math.floor(Math.random()*(VARIANTS-1));if(n>=last)n++;last=n;const key=kind+n+run;let b=cache.get(key);
  if(!b){const data=render(kind,n,ac.sampleRate,run);b=ac.createBuffer(1,data.length,ac.sampleRate);b.getChannelData(0).set(data);cache.set(key,b)}
  return b;
 }
 function play(ac,to,kind,{run=false,level=1,foot=0,at=ac.currentTime}={}){
  const s=ac.createBufferSource(),g=ac.createGain();s.buffer=buffer(ac,kind,run);s.playbackRate.value=(foot?1.025:.985)*(.95+Math.random()*.1);
  g.gain.value=level*(.84+Math.random()*.3);s.connect(g);g.connect(to);s.start(at);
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
 const api={render,play,landing,grounds,VARIANTS};root.Steps=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
