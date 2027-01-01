/* Controllers are found automatically. They write to the same inputs as the touch
   controls, so every vehicle, weapon and menu works without special cases. */
const Pad=(()=>{
 const A=0,B=1,X=2,Y=3,LB=4,RB=5,LT=6,RT=7,VIEW=8,MENU=9,R3=11,UP=12,DOWN=13,LEFT=14,RIGHT=15;
 let before=[],driven=false,turned=false,repeatAt=0,heldDirection='',lastHealth=100,named='';
 const dead=v=>Math.abs(v)<.16?0:Math.sign(v)*Math.min(1,(Math.abs(v)-.16)/.8);
 function find(){
  let list=[];try{list=[...(navigator.getGamepads?.()||[])]}catch{return null}
  const live=list.filter(g=>g&&g.connected!==false&&g.buttons?.length>=10);
  // With several controllers the one being touched wins.
  return live.find(g=>g.buttons.some(b=>b.pressed)||g.axes.some(a=>Math.abs(a)>.4))||live[0]||null;
 }
 function release(){
  if(!driven)return;driven=false;
  touch.x=touch.y=0;touch.gas=touch.brake=touch.boost=touch.fire=touch.rise=touch.descend=false;
 }
 function mode(on){document.body.classList.toggle('pad-mode',on)}
 function rumble(g,strength,ms=180){
  try{g.vibrationActuator?.playEffect?.('dual-rumble',{duration:ms,strongMagnitude:strength,weakMagnitude:strength*.6})?.catch?.(()=>{})}catch{}
 }
 // Menus: the D-pad or left stick moves to the closest control in that direction.
 function openDialog(){const all=[...(document.querySelectorAll?.('dialog[open]')||[])];return all[all.length-1]||null}
 function controls(root){return [...root.querySelectorAll('button,select,input,a[href]')].filter(e=>!e.disabled&&e.getClientRects().length)}
 function step(root,direction){
  const list=controls(root),now=document.activeElement;if(!list.length)return;
  if(!list.includes(now)){list[0].focus();return}
  if((direction==='left'||direction==='right')&&change(now,direction==='right'?1:-1))return;
  const middle=e=>{const r=e.getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]};
  const [x,y]=middle(now),flat=direction==='left'||direction==='right',sign=direction==='right'||direction==='down'?1:-1;
  let best=null,score=Infinity;
  for(const e of list){
   if(e===now)continue;
   const [u,v]=middle(e),along=(flat?u-x:v-y)*sign,across=Math.abs(flat?v-y:u-x);
   if(along<4)continue;
   if(along+across*2<score){score=along+across*2;best=e}
  }
  if(best){best.focus();best.scrollIntoView?.({block:'nearest'})}
 }
 function change(e,by){
  if(e.tagName==='SELECT')e.selectedIndex=Math.max(0,Math.min(e.options.length-1,e.selectedIndex+by));
  else if(e.type==='range')e.value=Number(e.value)+by*Number(e.step||1)*2;
  else return false;
  for(const name of ['input','change'])e.dispatchEvent(new Event(name,{bubbles:true}));
  return true;
 }
 function back(dialog){
  const close=dialog.querySelector('#resume,[id$="Close"],[id$="Cancel"]');
  if(close)close.click();else dialog.dispatchEvent(new Event('cancel',{cancelable:true}));
 }
 function menu(root,pressed,g,now){
  const x=dead(g.axes[0]||0),y=dead(g.axes[1]||0),hold=i=>g.buttons[i]?.pressed;
  const direction=hold(UP)||y<-.6?'up':hold(DOWN)||y>.6?'down':hold(LEFT)||x<-.6?'left':hold(RIGHT)||x>.6?'right':'';
  if(direction&&(direction!==heldDirection||now>=repeatAt)){repeatAt=now+(direction===heldDirection?110:380);step(root,direction)}
  heldDirection=direction;
  if(pressed(A)){
   const e=document.activeElement;
   if(controls(root).includes(e))e.click();else controls(root)[0]?.focus();
  }
  if(root.tagName==='DIALOG'&&(pressed(B)||pressed(MENU)))back(root);
  root.scrollBy?.(0,dead(g.axes[3]||0)*14);
 }
 function look(g,dt){
  const x=dead(g.axes[2]||0),y=dead(g.axes[3]||0);
  if(Spectator.active){Spectator.look(x*2.4*dt*lookSensitivity,-y*1.3*dt*lookSensitivity);return}
  if(!firstPerson){
   // Seen from above, the right stick points straight at the target.
   if(Math.hypot(x,y)>.35){const yaw=Math.atan2(y,x);if(driving)lookOffset=angle(yaw-car.a);else{player.a=yaw;lookOffset=0}}
   return;
  }
  // Squared response: small movements aim finely, full deflection turns quickly.
  const turn=x*Math.abs(x)*3.1*dt*lookSensitivity;
  lookPitch=clamp(lookPitch-y*Math.abs(y)*.62*dt*lookSensitivity,-.34,.42);
  if(driving){
   if(x||y)turned=true;
   lookOffset=clamp(lookOffset+turn,-Math.PI,Math.PI);
   // Let go of the stick and the camera returns behind the car.
   if(turned&&!x&&!y&&Math.abs(car.speed)>25){const ease=Math.exp(-3*dt);lookOffset*=ease;lookPitch*=ease;if(Math.abs(lookOffset)<.01)turned=false}
  }else player.a+=turn;
 }
 function poll(dt,now=0){
  const g=find();
  if(!g){if(named){named='';before=[];release();mode(false)}return}
  if(named!==(g.id||'Controller')){
   named=g.id||'Controller';before=g.buttons.map(b=>b.pressed);
   mode(true);toast('Controller verbunden. RT Gas · LT Bremse · Y Ein- und Aussteigen · Menütaste Pause');
  }
  const pressed=i=>!!g.buttons[i]?.pressed&&!before[i],value=i=>g.buttons[i]?.value||(g.buttons[i]?.pressed?1:0);
  const busy=g.buttons.some(b=>b.pressed)||g.axes.slice(0,4).some(a=>Math.abs(a)>.25);
  if(busy)mode(true);
  const dialog=openDialog();
  if(dialog||!started){
   release();menu(dialog||$('overlay'),pressed,g,now);
   if(!started&&!dialog&&pressed(MENU)&&!$('play').disabled)$('play').click();
  }else if(!paused){
   const x=dead(g.axes[0]||0),y=dead(g.axes[1]||0),rt=value(RT),lt=value(LT);
   if(busy||driven){
    driven=busy;
    touch.x=x;
    if(Spectator.active){touch.y=y;touch.rise=rt>.15;touch.descend=lt>.15}
    else if(driving){
     touch.y=0;touch.gas=rt>.06?rt:false;touch.brake=lt>.06?lt:false;touch.boost=!!g.buttons[A]?.pressed;
     touch.rise=!!g.buttons[RB]?.pressed;touch.descend=!!g.buttons[LB]?.pressed;touch.fire=false;
    }else{touch.y=y;touch.fire=rt>.35;touch.gas=touch.brake=touch.boost=touch.rise=touch.descend=false}
   }
   look(g,dt);
   if(Spectator.active){
    if(pressed(A))Spectator.next();
    if(pressed(B)||pressed(MENU))Spectator.stop();
   }else{
    if(pressed(MENU))pause();
    else if(pressed(Y))$('enter').onclick();
    else if(pressed(X))useDoor();
    else if(pressed(VIEW))toggleView();
    else if(pressed(R3)){lookOffset=lookPitch=0}
    else if(pressed(UP))openMap();
    else if(pressed(LEFT))showJobs();
    else if(pressed(RIGHT))openVehicles();
    else if(pressed(DOWN))healPlayer();
    else if(!driving&&pressed(A))jump();
    else if(!driving&&pressed(RB))cycleWeapon();
    else if(!driving&&pressed(LB)){for(let i=1;i<weapons.length;i++)cycleWeapon()}
   }
   if(health<lastHealth-1)rumble(g,Math.min(1,.25+(lastHealth-health)/45));
  }
  lastHealth=health;
  before=g.buttons.map(b=>b.pressed);
 }
 // Touching the screen or a key brings the normal controls back at once.
 for(const name of ['pointerdown','keydown'])addEventListener(name,e=>{if(e.isTrusted!==false)mode(false)},true);
 return {poll,get connected(){return !!named}};
})();
