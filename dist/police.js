/* Patrol cars stop safely; officers attack in the open world without a duel UI or control lock. */
let policeDuel=null,policeRestUntil=0,duelResult=null;
function policeSight(a,b,range=215){const d=distance(a,b);if(d>range||d<1)return d<1;const dx=(b.x-a.x)/d,dy=(b.y-a.y)/d;if(a.x>3400&&Lippe.ray(a.x,a.y,b.x-a.x,b.y-a.y,1-8/d)<1)return false;for(const wall of buildings){const hit=City3D.rayBox(a.x,a.y,dx,dy,wall);if(hit&&hit.d<d-8)return false}return true}
function removeOfficer(c){if(c.officer){const i=people.indexOf(c.officer);if(i>=0)people.splice(i,1);c.officer=null;c.empty=false}}
function resetPoliceFight(keepResult=false){for(const c of cops)removeOfficer(c);policeDuel=null;if(!keepResult)duelResult=null;policeRestUntil=clock+12}
function finishPoliceFight(outcome){if(!policeDuel)return;const {officer:p,car:c}=policeDuel;policeDuel=null;policeRestUntil=clock+12;duelResult=null;if(outcome==='win'){p.hp=0;fallDead(p);c.abandoned=true}else removeOfficer(c);p.angryUntil=0;p.windup=0;updatePoliceHUD()}
function spawnOfficer(c){for(const sign of [1,-1]){const x=c.x+Math.cos(c.a+Math.PI/2)*34*sign,y=c.y+Math.sin(c.a+Math.PI/2)*34*sign;if(blocked(x,y,8))continue;const p={x,y,a:Math.atan2(player.y-y,player.x-x),color:'#476b91',t:3,hp:100,downUntil:0,angryUntil:0,hitUntil:0,nextHit:clock+1,windup:0,officer:true,heldWeapon:weapons[1],firingUntil:0,walking:false};people.push(p);c.officer=p;c.empty=true;policeDuel={officer:p,car:c,state:driving?'challenge':'active'};c.speed=0;c.slideX=c.slideY=0;return true}return false}
function createPatrol(target,flip=false){if(target.x>3300)return Town.patrol(target,flip);const nx=RoadRouter.XS.reduce((a,b)=>Math.abs(a-target.x)<Math.abs(b-target.x)?a:b),ny=RoadRouter.YS.reduce((a,b)=>Math.abs(a-target.y)<Math.abs(b-target.y)?a:b),vertical=Math.abs(nx-target.x)<Math.abs(ny-target.y),sign=(cops.length%2===1)!==flip?1:-1;for(const offset of [360,420,480,540]){let x=vertical?(nx===42?42:nx+30):clamp(target.x+sign*offset,45,2150),y=vertical?clamp(target.y+sign*offset,45,SIZE-45):(ny===42||ny===RoadRouter.YS.at(-1)?ny:ny+30);const c=newCar(x,y,Math.atan2(target.y-y,target.x-x),'#e2edf0');if(!vehicleBlocked(c,x,y)&&!cars.some(b=>VehiclePhysics.contact(c,b))&&!cops.some(b=>VehiclePhysics.contact(c,b)))return c}return null}
function officerCanStand(x,y){if(blocked(x,y,7))return false;for(const c of [...cars,...cops]){if((c.altitude||0)>10)continue;const fx=Math.cos(c.a),fy=Math.sin(c.a),dx=x-c.x,dy=y-c.y,s=VehiclePhysics.spec(c);if(Math.abs(dx*fx+dy*fy)<s.halfLength+8&&Math.abs(-dx*fy+dy*fx)<s.halfWidth+8)return false}return true}
function officerStep(p,dt){
 for(const turn of [0,.7,-.7,1.4,-1.4,2.1,-2.1]){
  const a=p.a+turn,x=p.x,y=p.y,nx=x+Math.cos(a)*52*dt,ny=y+Math.sin(a)*52*dt;
  if(officerCanStand(nx,ny)){p.x=nx;p.y=ny;p.walking=p.running=true;stepPose(p,x,y,true);return true}
 }
 return p.walking=false;
}
function updatePolice(dt,target){
 if(policeDuel&&(!cops.includes(policeDuel.car)||!people.includes(policeDuel.officer)))policeDuel=null;
 // When the player drives off, the officer walks back to the patrol car and gets in.
 if(policeDuel&&driving&&policeDuel.officer.hp>0&&distance(policeDuel.officer,target)>150){
  const {officer:p,car:c}=policeDuel;p.back??=clock;p.angryUntil=p.windup=0;p.a=Math.atan2(c.y-p.y,c.x-p.x);
  if(distance(p,c)<31||clock-p.back>9){removeOfficer(c);policeDuel=null;policeRestUntil=clock+1;updatePoliceHUD()}
  else officerStep(p,dt);
 }else if(policeDuel)policeDuel.officer.back=undefined;
 if(policeDuel&&policeDuel.officer.back===undefined){const duel=policeDuel,p=duel.officer;p.walking=false;if(p.hp<=0){finishPoliceFight('win')}else if(interior||distance(p,target)>420){finishPoliceFight('escape')}else{
  const active=!driving&&!interior;duel.state=active?'active':'challenge';p.angryUntil=active?clock+1:0;
  if(active){p.a=Math.atan2(player.y-p.y,player.x-p.x);const d=distance(p,player);if(d>115)officerStep(p,dt);
   if(p.windup&&clock>=p.windup){if(distance(p,player)<210&&policeSight(p,player,210)){health-=8;p.firingUntil=clock+.16;burst(player.x,player.y,'#ffe0ab',4)}p.windup=0}
   if(!p.windup&&d<210&&policeSight(p,player,210)&&clock>=p.nextHit){p.windup=clock+.6;p.nextHit=clock+1.8}
  }else p.windup=0;
 }}
 for(let i=cops.length-1;i>=0;i--){const c=cops[i];// A patrol car whose officer is down stays behind empty until nobody is near.
  if(c.abandoned){c.empty=true;c.speed=0;c.slideX=c.slideY=0;if(distance(c,target)>520){const gone=c.officer;removeOfficer(c);if(gone&&policeDuel?.officer===gone)policeDuel=null;cops.splice(i,1)}continue}
  if(heat<=0&&!c.officer){cops.splice(i,1);continue}if(c.officer||clock<policeRestUntil){c.speed=0;c.slideX=c.slideY=0;continue}
  const d=distance(c,target);
  if(d>145){
   if(!c.routeAt||clock>=c.routeAt){c.routeAt=clock+2;c.patrolRoute=RoadRouter.route(c,target,outsideBlocked,buildingsKey())?.points||[];c.patrolIndex=1}
   const path=c.patrolRoute||[];while(c.patrolIndex<path.length-1&&distance(c,path[c.patrolIndex])<35)c.patrolIndex++;
   const goal=path[c.patrolIndex];if(goal){const turn=angle(Math.atan2(goal.y-c.y,goal.x-c.x)-c.a),desiredSpeed=Math.min(85,(d-145)*.8)*(Math.abs(turn)>.8?.35:1);c.speed+=(desiredSpeed-c.speed)*(1-Math.exp(-3*dt));const old=c.a;if(c.speed>1)c.a+=clamp(turn,-1.25*dt,1.25*dt);if(vehicleBlocked(c,c.x,c.y))c.a=old;moveVehicle(c,dt)}else c.speed=0;
  }else{c.speed=0;c.slideX=c.slideY=0}
  if(!policeDuel&&clock>=policeRestUntil&&(target.altitude||0)<8&&d<185&&c.speed<25&&policeSight(c,target))spawnOfficer(c);
 }
}
function updatePoliceHUD(){$('duelBanner').hidden=true;document.body.classList.toggle('duel-active',false)}
