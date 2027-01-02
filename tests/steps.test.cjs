// Footsteps: sound of every ground and the rhythm of the feet.
const assert=require('assert'),S=require(process.cwd()+'/dist/steps.js'),R=22050;
const spectra=new WeakMap(),spectrum=x=>{let l=spectra.get(x);if(!l){l=[];for(let f=40;f<9000;f*=1.06){const turn=2*Math.cos(2*Math.PI*f/R);let a=0,b=0;for(let i=0;i<4096;i++){const c=x[i]+turn*a-b;b=a;a=c}l.push([f,(a*a+b*b-turn*a*b)*f])}spectra.set(x,l)}return l};
const share=(x,low,high)=>{let inside=0,all=0;for(const [f,e] of spectrum(x)){all+=e;if(f>=low&&f<high)inside+=e}return inside/all};
{
 for(const kind of Object.keys(S.grounds))for(const shoe of Object.keys(S.shoes))for(const run of [false,true])for(let v=0;v<2;v++){
  const x=S.render(kind,v,R,run,shoe);let peak=0,energy=0;for(const n of x){assert(Number.isFinite(n));peak=Math.max(peak,Math.abs(n));energy+=n*n}
  const loud=Math.sqrt(energy/x.length);assert(peak<1&&peak>.2&&loud>.012&&loud<.11,kind+' '+shoe+' has a sensible level: '+peak+' '+loud);
  assert(Math.abs(x[0])<.05&&Math.abs(x.at(-1))<.01,'No click at either end');
 }
 const a=S.render('road',0,R),b=S.render('road',1,R);assert(a.some((n,i)=>Math.abs(n-b[i])>.05),'Steps differ');assert.deepEqual(S.render('road',0,R),a);
 const mean=(kind,low,high)=>{let s=0;for(let v=0;v<4;v++)s+=share(S.render(kind,v,R),low,high)/4;return s};
 assert(mean('grass',1500,9000)>mean('wood',1500,9000)*1.5,'Grass rustles, wood knocks');
 assert(mean('carpet',1500,9000)<mean('stone',1500,9000)*.6,'Carpet is duller than stone');
 // The old sound was one falling tone. No narrow band may dominate now.
 for(let f=60;f<400;f*=1.15)assert(mean('road',f,f*1.15)<.25,'No whistle near '+f);
 console.log('PASS every ground has its own toneless step');
 // Colour and length of a step, averaged over its variants: no two shoes alike on
 // hard ground, no two grounds alike under the same shoe.
 const bands=[60,120,240,480,960,1900,3800,9000],print=(kind,shoe)=>{const sum=Array(9).fill(0);for(let v=0;v<6;v++){const x=S.render(kind,v,R,false,shoe);for(let b=0;b<7;b++)sum[b]+=share(x,bands[b],bands[b+1])/6;let e=0,late=0,c=0;x.forEach((n,i)=>{e+=n*n;c+=n*n*i/R;if(i/R>.05)late+=n*n});sum[7]+=late/e/6;sum[8]+=c/e*4/6}return sum},far=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
 const shoes=Object.keys(S.shoes),grounds=Object.keys(S.grounds).filter(k=>k!=='puddle'),all=Object.fromEntries(grounds.map(g=>[g,Object.fromEntries(shoes.map(s=>[s,print(g,s)]))])),low=[9,''],less=[9,''];
 for(const g of ['road','stone','wood'])for(const a of shoes)for(const b of shoes)if(a<b){const d=far(all[g][a],all[g][b]);if(d<low[0])low.splice(0,2,d,g+' '+a+' '+b)}
 for(const s of shoes)for(const a of grounds)for(const b of grounds)if(a<b){const d=far(all[a][s],all[b][s]);if(d<less[0])less.splice(0,2,d,s+' '+a+' '+b)}
 if(process.env.SHOW)console.log(low,less);
 assert(low[0]>.08,'Shoes too similar: '+low);assert(less[0]>.08,'Grounds too similar: '+less);
 assert.equal(S.shoeOf('polizist'),'boots');assert.equal(S.shoeOf('mann6'),'sneaker');assert.equal(S.shoeOf('frau5'),'heels');
 console.log('PASS each shoe and each ground has its own sound');
}
{
 const steps=(speed,fps,jitter=0)=>{const s={},times=[];let phase=.1,t=0;for(let i=0;i<fps*6;i++){const dt=(1+(i%3-1)*jitter)/fps;t+=dt;phase=(phase+speed*dt)%(2*Math.PI);const f=S.landing(s,phase,t);if(f)times.push([t-f.late,f.foot])}return times.slice(2)};
 const gaps=l=>l.slice(1).map((v,i)=>v[0]-l[i][0]);
 for(const fps of [30,60,120]){
  const sprint=steps(20.7,fps,.3),walk=steps(8,fps,.3);
  for(const g of gaps(sprint))assert(Math.abs(g-2*Math.PI/20.7)<.004,'Even rhythm at a sprint: '+g);
  assert(new Set(sprint.map(v=>v[1])).size===1);
  for(const g of gaps(walk))assert(Math.abs(g-Math.PI/8)<.004,'Every foot is heard when walking: '+g);assert(new Set(walk.map(v=>v[1])).size===2);
 }
 const s={};S.landing(s,1,0);assert(!S.landing(s,1,.1)&&!S.landing(s,1,.2),'Standing is silent');assert(!S.landing(s,4,5),'A pause or a jump across the map is no step');
 console.log('PASS feet sound when they land, evenly at any frame rate');
}
