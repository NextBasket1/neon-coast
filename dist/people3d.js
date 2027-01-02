/* Photographed people (Microsoft Rocketbox, MIT licence, see people/LICENSE.txt).
   The graphics card bends the body; this file only works out where the bones are.
   Body frame in centimetres: x forward, y to the right, z up. */
(root=>{
 const BONES=26,WIDTH=BONES*3+6,CM=.123,MAX=112,UNIT=.72*.92/CM,SKIP=new Set(['car','helicopter']);
 const [PELVIS,SPINE,SPINE1,SPINE2,NECK,HEAD]=[0,1,2,3,4,5],limbs={'-1':6,1:14};
 const WOMEN=['frau1','frau2','frau3','frau4','frau5','frau6','frau7'],MEN=['mann1','mann2','mann3','mann4','mann5','mann6','mann7'],NAMES=[...WOMEN,...MEN,'polizist','aerztin','sanitaeter'],PLAYER='mann6';
 // Whose garments, skin and hair can take another colour without looking painted.
 const DYE={shirt:['frau1','frau2','frau7','mann3','mann4','mann6','mann7'],pants:['frau1','frau2','frau3','frau5','frau7','mann2','mann3','mann4','mann6','mann7'],skin:['frau2','frau3','frau5','frau7','mann1','mann2','mann4','mann6','mann7'],hair:['frau2','frau3','frau5','frau7','mann1','mann2','mann6','mann7']};
 // The usual skin colour of the editor and how skin looks in the photos.
 const SKIN=[.843,.667,.51],TYPICAL=[.745,.517,.41];
 const kinds={};let ready=false,loading=false,rows=new Float32Array(WIDTH*4*MAX);
 const mul=(a,b)=>{const o=new Array(9);for(let r=0;r<3;r++)for(let c=0;c<3;c++)o[r*3+c]=a[r*3]*b[c]+a[r*3+1]*b[3+c]+a[r*3+2]*b[6+c];return o};
 const at=(m,v)=>[m[0]*v[0]+m[1]*v[1]+m[2]*v[2],m[3]*v[0]+m[4]*v[1]+m[5]*v[2],m[6]*v[0]+m[7]*v[1]+m[8]*v[2]];
 const add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]],sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],len=a=>Math.hypot(a[0],a[1],a[2]),unit=a=>{const l=len(a)||1;return [a[0]/l,a[1]/l,a[2]/l]};
 const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
 const yaw=a=>{const c=Math.cos(a),s=Math.sin(a);return [c,-s,0,s,c,0,0,0,1]};
 const lean=a=>{const c=Math.cos(a),s=Math.sin(a);return [c,0,s,0,1,0,-s,0,c]};
 const roll=a=>{const c=Math.cos(a),s=Math.sin(a);return [1,0,0,0,c,s,0,-s,c]};
 const around=(u,a)=>{const c=Math.cos(a),s=Math.sin(a),t=1-c,[x,y,z]=unit(u);return [t*x*x+c,t*x*y-s*z,t*x*z+s*y,t*x*y+s*z,t*y*y+c,t*y*z-s*x,t*x*z-s*y,t*y*z+s*x,t*z*z+c]};
 // Axes along a bone and towards its bend; two such frames give a rotation.
 const frame=(dir,pole)=>{const u=unit(dir),k=dot(pole,u),v=unit([pole[0]-k*u[0],pole[1]-k*u[1],pole[2]-k*u[2]]),w=cross(u,v);return [u[0],v[0],w[0],u[1],v[1],w[1],u[2],v[2],w[2]]};
 const flip=m=>[m[0],m[3],m[6],m[1],m[4],m[7],m[2],m[5],m[8]];
 function prepare(k){
  const J=k.joints;k.rest={};J[22]=k.fingers[0][1];J[23]=k.fingers[1][1];J[24]=k.fingers[0][3];J[25]=k.fingers[1][3];
  for(const side of [-1,1]){
   const b=limbs[side],[,upper,fore,hand,thigh,calf,foot]=[0,1,2,3,4,5,6].map(i=>J[b+i]),r=k.rest[side]={};
   Object.assign(r,{upper:flip(frame(sub(fore,upper),[-1,0,0])),fore:flip(frame(sub(hand,fore),[-1,0,0])),thigh:flip(frame(sub(calf,thigh),[1,0,0])),calf:flip(frame(sub(foot,calf),[1,0,0])),a:len(sub(calf,thigh)),b:len(sub(foot,calf)),c:len(sub(fore,upper)),d:len(sub(hand,fore))});
   // The axis of the knuckles, the way the fingers point and the back of the hand.
   const [first,mid,last]=k.fingers[side<0?0:1];r.knuckles=unit(sub(last,first));r.along=unit(sub(mid,hand));
   r.back=unit(cross(r.along,r.knuckles));if(r.back[1]*side+r.back[2]*.6<0)r.back=r.back.map(v=>-v);r.hand=flip(frame(r.along,r.back));
  }
 }
 // Two bones from root to goal; the joint between them gives way towards pole.
 function bend(from,goal,a,b,pole){
  const to=sub(goal,from),d=Math.max(Math.abs(a-b)+.5,Math.min(len(to),(a+b)*.9995)),u=unit(to),along=(a*a-b*b+d*d)/(2*d),out=Math.sqrt(Math.max(0,a*a-along*along)),e=dot(pole,u),v=unit([pole[0]-e*u[0],pole[1]-e*u[1],pole[2]-e*u[2]]);
  return {joint:[0,1,2].map(i=>from[i]+u[i]*along+v[i]*out),tip:[0,1,2].map(i=>from[i]+u[i]*d)};
 }
 const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
 // Writes the 26 bone matrices of one person into rows and returns what the hands hold.
 function pose(k,p,time,row,woman){
  const J=k.joints,C=root.City3D,props=[],ride=p.ride,skate=p.skate,down=!!p.down,swim=!down&&!!p.swimming,sits=!down&&!!p.sitting;
  const moving=!down&&!sits&&!ride&&!skate&&!swim&&p.walking===true,run=!!(p.own||p.angry||p.running||p.fleeUntil>time),way=C.gait(p,run),pace=moving?way.pace:0;
  const gun=p.heldWeapon&&!p.heldWeapon.melee&&!down&&!swim&&!ride&&!skate?p.heldWeapon:null,spec=gun&&(C.gunSpecs[gun.name]||C.gunSpecs.Pistole),phone=!down&&!gun&&!swim&&!ride&&!skate?p.phone:null;
  const airborne=!down&&!sits&&!swim&&!ride&&!skate&&!p.officer&&(p.jumping??(p.altitude||0)>1),stepping=moving&&!airborne,gesture=!moving&&!gun&&!down&&!swim&&!phone&&p.speechUntil>time;
  const fists=!gun&&!down&&!swim&&!ride&&!skate&&(p.punching||p.own&&p.heldWeapon?.melee&&!moving&&!airborne),blow=p.punching?Math.sin(Math.PI*clamp(p.punchT??.5,0,1)):0,lead=p.punchSide||1;
  const t=p.stepPhase??(time*(run?12:5.6)+((p.x||0)+(p.y||0))*.016),trait=n=>C.noise(p.look||1,n),force=stepping?Math.min(1,pace/4):0,turn=stepping?clamp(p.turn||0,-3,3):0;
  const cos=Math.cos(t),sin=Math.sin(t),breath=down?0:Math.sin(time*1.7+(p.look||0))*.006,stroke=time*(p.paddling?5.2:2.5);
  const feet={},R=new Array(BONES),P=new Array(BONES);let hipX=0,hipZ=J[PELVIS][2]-.5;
  const shift=stepping?sin*(run?.8:(woman?2.3:1.7)*(.6+.8*trait(17.7)))*force:down||ride||skate||sits||swim||airborne?0:1.6*Math.sin(time*.23+trait(5)*9);
  if(sits)hipZ=54;if(ride){hipX=ride.seat[0];hipZ=ride.seat[1]}if(skate)hipZ-=9+3*Math.sin(time*2.1)*skate.pace;if(airborne)hipZ-=3;
  for(const side of [-1,1]){
   const ankle=J[limbs[side]+6],legs=k.rest[side].a+k.rest[side].b;let x=ankle[0]+1,y=side*(stepping?run?5.5:6.5+2.5*trait(19.3):10.5),z=ankle[2],pitch=0,toe=0,pole=[1,side*.1,0];
   if(stepping){
    const q=C.stepTarget({stepForward:p.stepForward,stepSide:p.stepSide,duty:way.duty,rise:run?.78:.3},side,t,pace,false),phase=C.gaitPhase(t,side,way.duty);
    x+=q[0]*UNIT;y+=(q[1]-side*1.98)*UNIT;z+=(q[2]-2)*UNIT;pitch=C.footPitch(phase)*(run?1.15:Math.min(1,pace/3.4));
    const s=Math.sin(pitch),c=Math.cos(pitch),h=ankle[2],ball=J[limbs[side]+7][0]-ankle[0];
    if(pitch<0){x+=-ball*c-h*s+ball;z+=h*c-ball*s-h}else{x+=5*c-h*s-5;z+=h*c+5*s-h}
    toe=pitch<0?Math.min(1,Math.max(0,(phase-.5)*7)):1;
    const reach=legs*(run?.985:.996);hipZ=Math.min(hipZ,z+Math.sqrt(Math.max(1,reach*reach-(x-J[PELVIS][0])**2-(y-side*8.8-shift)**2)));
   }else if(sits){x=37+4*trait(8.3)*side;y=side*(woman?6.5:13);pole=[1,side*(woman?-.02:.12),.5]}
   else if(ride){[x,y,z]=ride.foot(side);pitch=ride.motor?.05:-.12;toe=1;pole=[1,side*.18,.1]}
   else if(skate){x=0;y=side*23;pole=[1,side*.35,0]}
   else if(down){x=side>0?3:-2;y=side*(side>0?20:11);z=side>0?24:13;pitch=-1;toe=1;pole=[.25,side,0]}
   else if(airborne){x+=side>0?17:-16;z+=side>0?25:9;pitch=side>0?-.25:-.75;toe=1}
   else if(swim){const beat=p.paddling?Math.sin(3*stroke+(side>0?0:Math.PI)):0,u=stroke+(side>0?0:2.4);if(p.paddling){x=3+11*beat;y=side*9;z=hipZ-legs*.975;pitch=-1.15}else{x=6+15*Math.cos(u);y=side*(15+7*Math.sin(u));z=hipZ-legs*.86;pitch=-.7}toe=.4}
   else if(gun||fists){x+=side<0?13:-11;y=side*12;const reach=legs*.99;hipZ=Math.min(hipZ,z+Math.sqrt(Math.max(1,reach*reach-x*x)))}
   feet[side]={at:[x,y,z],pitch,toe,pole};
  }
  // Pelvis and shoulders turn against each other; the head stays calm.
  const calm=!!(gun||fists||ride||skate||down||swim),flinch=p.hit&&!down?.2:0;
  const forward=(ride?ride.lean:skate?.24:sits?-.07+.06*trait(6.1):swim||down?0:fists?.14:gun?.06:airborne?.1:run&&moving?.17:moving?.03+.05*trait(22.3):0)+flinch,roll0=swim&&p.paddling?.42*Math.sin(stroke):0;
  const hips=ride||skate?0:-.1*cos*force*(run?1.3:1)+roll0*.5,chest=gun?spec.small?0:.38:fists?-lead*(.12+.3*blow)*-1:(run?.2:.11)*cos*force+roll0,side=turn*(run?.05:.025);
  const gaze=skate?-1.05:gun||fists||ride?0:down?1.1:swim?p.paddling?.75*Math.max(0,Math.sin(stroke)):.18*Math.sin(time*.8):clamp(turn*.24,-.6,.6)+(moving?.05:phone?.04:.3)*Math.sin(time*.9+trait(3)*9);
  const nod=phone==='look'?.36:swim&&p.paddling?-.6:ride?ride.lean*.22:gesture?.07*Math.sin(7*time):.03*Math.sin(time*.7+trait(4)*9);
  const put=(i,parent,m)=>{R[i]=m;P[i]=parent<0?[hipX,shift,hipZ]:add(P[parent],at(R[parent],sub(J[i],J[parent])))};
  put(PELVIS,-1,mul(yaw(hips),mul(roll(-.045*sin*force+side),lean(sits?-.12:forward*(ride?.55:.4)))));
  put(SPINE,PELVIS,mul(yaw(hips*.4+chest*.2),mul(roll(side),lean(forward*.7))));
  put(SPINE1,SPINE,mul(yaw(chest*.55),mul(roll(side),lean(forward+breath))));
  put(SPINE2,SPINE1,mul(yaw(chest),mul(roll(side),lean(forward*(ride?1.15:1)+breath))));
  put(NECK,SPINE2,mul(yaw(gaze*.4),lean(forward*.5+nod*.4)));put(HEAD,NECK,mul(yaw(gaze),lean((calm?0:forward*.15)+nod)));
  const high=(J[limbs[1]+1][2]-J[PELVIS][2])+hipZ;
  let grip=null;if(gun){grip=(spec.small?[46,4,high-1]:[24,9,high-9]);grip[0]-=p.firing?4:0;props.push({type:'gun',name:gun.name,firing:!!p.firing,at:grip})}
  for(const s of [-1,1]){
   const b=limbs[s],rest=k.rest[s],arm=rest.c+rest.d;put(b,SPINE2,R[SPINE2]);put(b+1,b,R[SPINE2]);
   const from=P[b+1];let goal=null,pole=[-1,s*.4,-.6],heading=null,back=null,curl=.5+.25*trait(24.3);
   if(ride){goal=ride.hand(s);pole=[-.25,s*.9,-.6];heading=[1,-s*.2,-.25];back=[.15,s*.25,1];curl=1.3}
   else if(skate){goal=[from[0]+12+4*s,s*52,high-32+8*s+5*Math.sin(time*2.3+s)];pole=[-.6,s*.4,-.8]}
   else if(gun){
    const f=spec.fore;curl=1.25;pole=[0,s*(s>0?.75:.35),-1];
    if(s>0){goal=add(grip,[-8.7,2.3,-5.5]);heading=[1,-.06,.02];back=[0,1,.15]}
    else if(spec.small){goal=add(grip,[-6.7,-2.7,-6.7]);heading=[1,.28,-.1];back=[0,-1,-.2]}
    else{goal=add(grip,[(f[0]-.95)*UNIT,-.5,(f[1]-.72)*UNIT]);heading=[.9,.35,.12];back=[0,-.45,-1]}
   }else if(fists){goal=s===lead?[24+32*blow,s*(13-8*blow),high+2+5*blow]:[25,s*11,high+7];pole=[-.1,s*.6,-1];heading=[1,-s*.1,.12];back=[0,s*(.7-.5*blow),1];curl=1.45}
   else if(phone&&s===1){
    if(phone==='call'){goal=[P[HEAD][0]+3,15,P[HEAD][2]-1];pole=[.25,.55,-1.2];heading=[-.12,-.3,1];back=[-.1,1,.3]}else{goal=[26,9,high-10];pole=[-.2,.7,-1];heading=[.6,-.3,.7];back=[.6,.35,-.7]}curl=.9;
   }else if(sits){goal=gesture&&s===1?[27+4*Math.sin(time*5),20,high-20+5*Math.sin(time*6)]:[24,s*13,hipZ+12];pole=[-.6,s*.8,-.4];heading=gesture&&s===1?[1,-.2,.5]:[1,-s*.25,-.2];back=gesture&&s===1?[-.5,.4,.8]:[0,s*.15,1];curl=.35}
   else if(down){goal=s>0?[6,37,high+34]:[3,-34,high-46];pole=s>0?[-.2,1,-.3]:[-.3,-1,0];heading=s>0?[0,-.1,1]:[0,-.1,-1];back=[-1,0,0];curl=.4}
   else if(swim){
    if(p.paddling){const a=-stroke+(s>0?0:Math.PI),c=Math.cos(a),n=Math.sin(a),l=arm*(c>0?.97:.8);goal=[from[0]-(n>0?.5:.78)*n*l,from[1]+s*(n>0?13*n:-4*n*-1),from[2]+c*l];pole=n>0?[-1,s*.9,-.2]:[.1,s,-.2];heading=sub(goal,from);back=[-1,0,.1]}
    else{const u=stroke;goal=[22+10*Math.cos(u),s*(44+8*Math.sin(u)),high-12+4*Math.sin(u*2)];pole=[-.7,s*.5,-1];heading=[.7,s*.5,0];back=[0,0,1]}curl=.15;
   }else if(gesture&&s===1){goal=[31+5*Math.sin(time*5),24,high-12+6*Math.sin(time*6)];heading=[1,-.1,.45];back=[-.5,.5,.8];curl=.35}
   else if(airborne)goal=[10-13*s,s*45,high-22+6*s];
   if(goal){
    const q=bend(from,goal,rest.c,rest.d,pole),dir=unit(sub(q.tip,q.joint));R[b+1]=mul(frame(sub(q.joint,from),pole),rest.upper);put(b+2,b+1,mul(frame(dir,pole),rest.fore));
    let hand=R[b+2];if(heading){
     hand=mul(frame(heading,back),rest.hand);
     // The forearm takes half of the twist, as it does in a real arm.
     const u=at(R[b+2],rest.back),v=at(hand,rest.back),flat=w=>{const e=dot(w,dir);return sub(w,dir.map(c=>c*e))},m=flat(u),n=flat(v);if(len(m)>.1&&len(n)>.1)put(b+2,b+1,mul(around(dir,.5*Math.atan2(dot(dir,cross(m,n)),dot(m,n))),R[b+2]));
    }
    put(b+3,b+2,hand);
   }else{
    // Arms swing with the opposite leg, a moment later.
    const pocketed=p.bag&&s<0,swing=-s*Math.cos(t-.32)*(run?.72:.4*(.65+.7*trait(18.1)))*force*(pocketed?.35:1),a=swing+(run&&moving?-.12:.02),flex=run&&moving?1.5+.25*swing:(pocketed?.05:.2)+.3*Math.max(0,swing)+.12*trait(20.9)*(pocketed?0:1),f=a+flex;
    put(b+1,b,mul(frame([Math.sin(a),s*(woman?.1:.14),-Math.cos(a)],[-Math.cos(a),0,-Math.sin(a)]),rest.upper));
    put(b+2,b+1,mul(frame([Math.sin(f),s*(run&&moving?-.2:.03),-Math.cos(f)],[-Math.cos(f),0,-Math.sin(f)]),rest.fore));
    // Palms face the thighs, fingers hang loosely or close to a fist.
    put(b+3,b+2,mul(around([Math.sin(f),0,-Math.cos(f)],s*(run&&moving?.5:.75)),R[b+2]));curl=run&&moving||pocketed?1.35:curl;
   }
   // Two joints for all four fingers: loose, or folded into the palm.
   const near=s<0?22:23,folded=curl>1.2;put(near,b+3,mul(R[b+3],around(rest.knuckles,s*curl*(folded?1:.55))));put(near+2,near,mul(R[near],around(rest.knuckles,s*curl*(folded?1.25:.8))));
   const palm=add(P[b+3],at(R[b+3],rest.along.map((v,i)=>v*7-rest.back[i]*2.5)));
   if(phone&&s===1)props.push({type:'phone',call:phone==='call',at:phone==='call'?add(palm,[1,-1,1]):add(palm,[2,-1,3])});
   if(p.bag&&s<0&&!goal)props.push({type:'bag',at:palm,tone:(p.look||0)%4});
   put(b+4,PELVIS,R[PELVIS]);
   const leg=bend(P[b+4],feet[s].at,rest.a,rest.b,feet[s].pole);
   R[b+4]=mul(frame(sub(leg.joint,P[b+4]),feet[s].pole),rest.thigh);put(b+5,b+4,mul(frame(sub(leg.tip,leg.joint),feet[s].pole),rest.calf));
   const out2=s*(skate?.15:.06+.1*trait(23.1));put(b+6,b+5,mul(yaw(out2),lean(-feet[s].pitch)));put(b+7,b+6,mul(yaw(out2),lean(-feet[s].pitch*feet[s].toe)));
  }
  if(ride?.motor)R[HEAD]=R[HEAD].map(v=>v*.8);
  if(ride)props.push({type:'helmet',motor:ride.motor,at:add(P[HEAD],at(R[HEAD],ride.motor?[2.5,0,12]:[2,0,10.5])),nod:nod});
  // The whole body at once: falling over, lying in the water or leaning into a bend.
  let G=null,T=[0,0,0];
  if(down){const q=p.fall??1,a=q*q*Math.PI/2;G=lean(a);T=[-86*q,0,15*q]}
  else if(swim&&p.paddling){G=lean(1.5);const q=at(G,P[SPINE2]);T=[-q[0],0,-9-q[2]+1.8*Math.sin(2*stroke)]}
  else if(swim)T=[0,0,-high-9+2*Math.sin(stroke)];
  else if(skate&&skate.lean)G=roll(-skate.lean);
  if(G||T[2])for(let i=0;i<BONES;i++){if(G){R[i]=mul(G,R[i]);P[i]=at(G,P[i])}P[i]=add(P[i],T)}
  let w=row*WIDTH*4;for(let i=0;i<BONES;i++){const m=R[i],q=sub(P[i],at(m,J[i]));for(let r=0;r<3;r++){rows[w++]=m[r*3];rows[w++]=m[r*3+1];rows[w++]=m[r*3+2];rows[w++]=q[r]}}
  return {props,bones:P};
 }
 const hex=c=>{const n=parseInt(String(c).slice(1),16);return Number.isFinite(n)?[(n>>16&255)/255,(n>>8&255)/255,(n&255)/255]:[.5,.5,.5]},light=c=>.3*c[0]+.59*c[1]+.11*c[2];
 // Five colours and how strongly they replace those of the photo.
 function dye(name,k,p,row){
  const C=root.City3D,w=row*WIDTH*4+BONES*12,own=p.appearance&&!p.medic,civil=Number.isFinite(p.look)&&!p.officer&&!p.medic&&WOMEN.concat(MEN).includes(name),fit=civil&&!own?C.outfit(p.look):null,chance=n=>C.noise(p.look||1,n);
  const cloth=(i,color,much)=>{const c=hex(color),l=Math.max(.05,light(k.cloth[i]));for(let n=0;n<3;n++)rows[w+i*4+n]=c[n]/l;rows[w+i*4+3]=much};
  if(own){cloth(0,p.appearance.shirt,1);cloth(1,p.appearance.pants,1);cloth(2,p.appearance.shoes,1)}
  else if(fit){cloth(0,p.color||fit.jacket||'#6cb0aa',DYE.shirt.includes(name)&&chance(31.9)>.35?.82:0);cloth(1,fit.pants,DYE.pants.includes(name)&&chance(33.1)>.45?.75:0);cloth(2,fit.shoes,0)}
  else for(const i of [0,1,2])cloth(i,'#808080',0);
  const skin=own?hex(p.appearance.skin):fit&&DYE.skin.includes(name)?hex(fit.skin):null;for(let n=0;n<3;n++)rows[w+12+n]=skin?clamp(skin[n]/SKIN[n]*TYPICAL[n]/k.skin[n],.2,1.3)**.85:1;
  const pale=!fit||light(hex(fit.skin))>.62,hair=own?hex(p.appearance.hair):fit&&pale&&DYE.hair.includes(name)?hex(fit.hair):null;for(let n=0;n<3;n++)rows[w+16+n]=hair?hair[n]*.8:0;rows[w+19]=hair?own?.9:.75:0;
  rows[w+20]=1/Math.max(.05,light(k.scalp));rows[w+21]=1/Math.max(.05,light(k.hair));
 }
 // The same number always gives the same person.
 function kindOf(p){
  if(p.officer)return 'polizist';if(p.medic)return 'sanitaeter';if(p.appearance)return PLAYER;
  const look=p.look||0,woman=root.City3D.outfit(look).woman;if(p.color==='#f2f6f5')return woman?'aerztin':'sanitaeter';
  return (woman?WOMEN:MEN)[Math.floor(root.City3D.noise(look+.5,41.3)*7)%7];
 }
 // A number for somebody whose figure is not among those already close by.
 function lookFor(seed,taken){
  let look=seed;for(let i=0;i<90&&taken.has(kindOf({look}));i++)look++;
  return look;
 }
 // Seat, grips and pedals of a vehicle in centimetres, shared with the vehicle model.
 function rider(p,time){
  const type=p.vehicleType,base={x:p.x,y:p.y,a:p.a||0,altitude:p.altitude||0,own:p.own,appearance:p.appearance||root.City3D.defaultLook,walking:false};
  if(type==='skateboard')return {...base,a:base.a+1.22,skate:{pace:Math.min(1,Math.abs(p.speed||0)/40),lean:clamp((p.omega||0)*.13,-.24,.24)},over:2.35};
  const motor=type==='motorcycle',q=root.City3D.ridePlan(p,time),cm=v=>v/CM;
  return {...base,ride:{motor,lean:motor?.42:.62,seat:[cm(q.seat[0])+4,cm(q.seat[1]+1.5)],hand:s=>{const h=q.hand(s);return [cm(h[0])-8,cm(h[1]),cm(h[2])+4]},foot:s=>{const f=q.foot(s);return [cm(f[0])-9,cm(f[1]),cm(f[2])+(motor?7:9)]}},over:0};
 }
 const rides=p=>p.kind==='car'&&p.vehicleType&&!SKIP.has(p.vehicleType)&&(p.own||p.occupied||p.remote);
 // Takes everybody out of the list and draws them from the photographed models.
 function collect(list,s){
  const groups=Object.fromEntries(NAMES.map(n=>[n,[]])),rest=[],c=Math.cos(s.yaw),n=Math.sin(s.yaw),wide=Math.tan((s.fov||74)*Math.PI/360);let row=0;
  const take=q=>{
   let p=q;if(q.kind==='car'){if(!rides(q)||row>=MAX){rest.push(q);return}p=rider(q,s.time)}else if(q.kind!=='person'||row>=MAX){rest.push(q);return}
   const dx=p.x-s.x,dy=p.y-s.y,z=dx*c+dy*n;if(!p.own&&(Math.hypot(dx,dy)>1100||z<-90||Math.abs(dy*c-dx*n)>Math.max(z,0)*wide+145))return;
   const name=kindOf(p),k=kinds[name],woman=WOMEN.includes(name)||name==='aerztin',size=p.appearance||p.officer||p.medic?1:.965+root.City3D.noise(p.look||1,4.4)*.06;
   const {props}=pose(k,p,s.time,row,woman);dye(name,k,p,row);
   const lift=(p.altitude||0)+(p.over||0)+(!s.inside&&!(p.altitude>.9)&&!p.swimming?root.City3D.kerbHeight(p.x,p.y):0)-(p.swimming||p.down?0:(p.depth||0)*20.9);
   groups[name].push(p.x,p.y,lift,p.a||0,9,row,k.slot,CM*size,1,1,1,0);row++;
   if(q.kind==='car')rest.push({...q,noRider:true});
   if(props.length)rest.push({kind:'person',x:p.x,y:p.y,a:p.a||0,altitude:lift,own:p.own,props:props.map(v=>({...v,at:v.at.map(u=>u*size/UNIT)}))});
  };
  // The player comes first, so a crowd can never push them out.
  for(const p of list)if(p.own)take(p);for(const p of list)if(!p.own)take(p);
  return {groups,rest,count:row};
 }
 const wait=ms=>new Promise(r=>setTimeout(r,ms));
 async function fetched(name){for(let i=0;;i++)try{const r=await fetch('people/'+name);if(!r.ok)throw Error(name+' '+r.status);return r}catch(e){if(i>1)throw e;await wait(900*(i+1))}}
 // Everything arrives in the background; until then the built-in figures stay.
 async function load(gl,small){
  if(loading||typeof fetch!=='function')return;loading=true;const mine=load.turn=(load.turn||0)+1;
  try{
   const info=await (await fetched('people.json?v=55')).json(),SIZE=small?512:1024,HALF=SIZE/2,count=NAMES.length,quads=Math.ceil(count/4),hairs=count*2,masks=hairs+quads;
   const skins=gl.createTexture(),use=()=>{gl.activeTexture(gl.TEXTURE6);gl.bindTexture(gl.TEXTURE_2D_ARRAY,skins)},free=()=>gl.activeTexture(gl.TEXTURE0);
   use();gl.texStorage3D(gl.TEXTURE_2D_ARRAY,Math.log2(SIZE)+1,gl.RGBA8,SIZE,SIZE,masks+quads);free();
   const picture=async(name,w,h)=>{const b=await (await fetched(name)).blob();const image=await createImageBitmap(b);const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d',{willReadFrequently:true});x.imageSmoothingQuality='high';x.drawImage(image,0,0,w,h);image.close?.();return c};
   const put=(source,layer,x=0,y=0,w=SIZE,h=SIZE)=>{if(mine!==load.turn)throw Error('Grafik neu gestartet');use();gl.texSubImage3D(gl.TEXTURE_2D_ARRAY,0,x,y,layer,w,h,1,gl.RGBA,gl.UNSIGNED_BYTE,source);free()};
   const one=async(n,i)=>{
    const k=info[n],tail=small?'-klein.webp':'.webp',qx=(i&1)*HALF,qy=(i>>1&1)*HALF,layer=i>>2;
    const data=await (await fetched(n+'.bin')).arrayBuffer();
    for(const [part,at] of [['koerper',0],['kopf',1]]){const c=await picture(n+'-'+part+tail,SIZE,SIZE);put(c,i*2+at);await wait(12)}
    if(k.hairs)put(await picture(n+'-haar.webp',HALF,HALF),hairs+layer,qx,qy,HALF,HALF);
    // Four grey pictures side by side become the four channels of one mask.
    const grey=(await picture(n+'-maske.webp',HALF*4,HALF)).getContext('2d').getImageData(0,0,HALF*4,HALF).data,mask=new Uint8Array(HALF*HALF*4);
    for(let y=0;y<HALF;y++)for(let q=0;q<4;q++)for(let x=0,a=(y*HALF*4+q*HALF)*4,o=y*HALF*4+q;x<HALF;x++,a+=4,o+=4)mask[o]=grey[a];
    put(mask,masks+layer,qx,qy,HALF,HALF);
    const split=k.verts*24;prepare(k);k.slot=i;k.mesh=gl.createBuffer();k.index=gl.createBuffer();k.rowsBuffer=gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,k.mesh);gl.bufferData(gl.ARRAY_BUFFER,new Uint8Array(data,0,split),gl.STATIC_DRAW);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,k.index);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint8Array(data,split),gl.STATIC_DRAW);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,null);kinds[n]=k;await wait(12);
   };
   const queue=NAMES.map((n,i)=>[n,i]);await Promise.all([0,1,2].map(async()=>{for(let q;q=queue.shift();)await one(...q)}));
   if(mine!==load.turn)return;
   use();gl.generateMipmap(gl.TEXTURE_2D_ARRAY);gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);for(const q of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D_ARRAY,q,gl.CLAMP_TO_EDGE);
   const sharp=gl.getExtension('EXT_texture_filter_anisotropic');if(sharp)gl.texParameteri(gl.TEXTURE_2D_ARRAY,sharp.TEXTURE_MAX_ANISOTROPY_EXT,4);
   const bones=gl.createTexture();gl.activeTexture(gl.TEXTURE5);gl.bindTexture(gl.TEXTURE_2D,bones);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA32F,WIDTH,MAX,0,gl.RGBA,gl.FLOAT,null);for(const q of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,q,gl.NEAREST);
   free();ready=true;
  }catch(e){if(mine===load.turn)console.warn('Menschenmodelle nicht geladen:',e.message)}
 }
 function upload(gl,crowd){
  if(!crowd.count)return;gl.activeTexture(gl.TEXTURE5);gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,WIDTH,crowd.count,gl.RGBA,gl.FLOAT,rows);gl.activeTexture(gl.TEXTURE0);
  for(const n in crowd.groups){if(!crowd.groups[n].length)continue;gl.bindBuffer(gl.ARRAY_BUFFER,kinds[n].rowsBuffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(crowd.groups[n]),gl.DYNAMIC_DRAW)}
 }
 function draw(gl,crowd,shadow){
  for(const n in crowd.groups){
   const k=kinds[n],count=crowd.groups[n].length/12;if(!count)continue;
   gl.bindBuffer(gl.ARRAY_BUFFER,k.mesh);
   for(const [i,size,type,norm,off] of [[0,3,gl.SHORT,false,0],[1,1,gl.UNSIGNED_BYTE,false,11],[2,1,gl.UNSIGNED_SHORT,false,6],[3,3,gl.BYTE,true,8],[7,2,gl.UNSIGNED_SHORT,true,12],[8,4,gl.UNSIGNED_BYTE,false,16],[9,4,gl.UNSIGNED_BYTE,true,20]]){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,size,type,norm,24,off)}
   gl.bindBuffer(gl.ARRAY_BUFFER,k.rowsBuffer);for(let i=4;i<7;i++){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,4,gl.FLOAT,false,48,16*(i-4));gl.vertexAttribDivisor(i,1)}
   // Thin strands of hair would throw a solid shadow, so they stay out of that pass.
   gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,k.index);gl.drawElementsInstanced(gl.TRIANGLES,(k.counts[0]+k.counts[1]+(shadow?0:k.counts[2]))*3,gl.UNSIGNED_SHORT,0,count);
  }
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,null);for(let i=4;i<7;i++){gl.disableVertexAttribArray(i);gl.vertexAttribDivisor(i,0);gl.vertexAttrib4f(i,0,0,0,0)}for(const i of [7,8,9])gl.disableVertexAttribArray(i);gl.vertexAttrib4f(7,0,0,0,0);
 }
 const api={load,collect,upload,draw,get ready(){return ready},reset(){ready=loading=false;load.turn=(load.turn||0)+1},setKinds(all){Object.assign(kinds,all)},pose,prepare,kindOf,lookFor,rider,NAMES,CM,get rows(){return rows},WIDTH};
 if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.CityPeople=api;
})(typeof globalThis!=='undefined'?globalThis:this);
