// Suspension and crash damage of every car near the player. Pure functions without
// any access to the page. The renderer reads c.rig and c.dents, see instanceGL.
(function(root){
 const AXLE=15,TRACK=10,clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
 // Springs: natural frequency in rad/s and damping. A van rolls more than a sports car.
 const tune={sedan:[10.5,.3,1],sport:[14,.42,.55],suv:[8.6,.26,1.4],compact:[11,.3,1.05]};
 const isCar=c=>!c.vehicleType||c.vehicleType==='car';
 function rigOf(c){return c.rig||(c.rig={h:0,p:0,r:0,vh:0,vp:0,vr:0,steer:0,w:[0,0,0,0],a:c.a,v:c.speed||0,load:0,turn:0})}
 // Worn asphalt: two soft waves and the joints between the slabs.
 function rough(x,y){return .1*Math.sin(x*.21+y*.13)+.07*Math.sin(x*.083-y*.29+1.7)+.09*Math.max(0,Math.sin(x*.047)*Math.sin(y*.052))**8}
 // One step. ground(x,y) is the height under a tyre, steer the wanted wheel angle.
 function step(c,dt,ground=()=>0,steer=null){
  if(!isCar(c)||!(dt>0))return;
  const q=rigOf(c),s=root.VehiclePhysics?.spec(c)||{sx:1,sy:1},t=tune[c.model]||tune.sedan,fx=Math.cos(c.a),fy=Math.sin(c.a),speed=c.speed||0;
  const X=AXLE*s.sx,Y=TRACK*s.sy,pace=Math.min(1,Math.abs(speed)/90);
  const ease=1-Math.exp(-dt*(18+Math.abs(speed)*.35));
  for(let i=0;i<4;i++){
   const u=i<2?X:-X,v=i%2?Y:-Y,x=c.x+u*fx-v*fy,y=c.y+u*fy+v*fx,g=ground(x,y)+rough(x,y)*pace;
   q.w[i]+=(g-q.w[i])*ease;
  }
  const yaw=Math.atan2(Math.sin(c.a-q.a),Math.cos(c.a-q.a))/dt;q.a=c.a;
  const jump=(speed-q.v)/dt;q.v=speed;
  q.turn+=(clamp(yaw,-4,4)-q.turn)*(1-Math.exp(-dt*12));
  q.load+=(clamp(jump/185,-1.25,1)-q.load)*(1-Math.exp(-dt*10));
  const [w,z,soft]=t,[a,b,d,e]=q.w;
  const goalH=(a+b+d+e)/4,goalP=(a+b-d-e)/(4*X)+q.load*.034*soft,goalR=(b+e-a-d)/(4*Y)+clamp(speed*q.turn/520,-1,1)*.075*soft;
  q.vh+=((goalH-q.h)*w*w-2*z*w*q.vh)*dt;q.h+=q.vh*dt;
  q.vp+=((goalP-q.p)*w*w*1.1-2*z*w*q.vp)*dt;q.p+=q.vp*dt;
  q.vr+=((goalR-q.r)*w*w-2*z*w*q.vr)*dt;q.r+=q.vr*dt;
  // Bump stops: the body never touches the tyres or floats away from them.
  const limit=(k,v,at,far)=>{const o=q[k]-at;if(Math.abs(o)>far){q[k]=at+Math.sign(o)*far;if(q[v]*o>0)q[v]*=-.25}};
  limit('h','vh',goalH,1.5);limit('p','vp',(a+b-d-e)/(4*X),.075);limit('r','vr',(b+e-a-d)/(4*Y),.115);
  const want=steer!==null?steer*.5/(1+Math.abs(speed)/190):clamp(Math.atan(2*X*q.turn/Math.max(25,Math.abs(speed)))*Math.sign(speed||1),-.5,.5);
  q.steer+=(want-q.steer)*(1-Math.exp(-dt*11));
 }
 function kick(c,h,p=0,r=0){if(!isCar(c))return;const q=rigOf(c);q.vh+=h;q.vp+=p;q.vr+=r}
 // Dents: front left, front right, rear left, rear right, left side, right side, 0 to 1.
 // (x,y) is the point of contact and speed the closing speed. Returns the strength.
 function hit(c,x,y,speed){
  const k=clamp((Math.abs(speed)-18)/250,0,.85);if(!k||!isCar(c))return k;
  const s=root.VehiclePhysics?.spec(c)||{halfLength:24,halfWidth:12},fx=Math.cos(c.a),fy=Math.sin(c.a),dx=x-c.x,dy=y-c.y;
  const u=clamp((dx*fx+dy*fy)/s.halfLength,-1,1),v=clamp((dy*fx-dx*fy)/s.halfWidth,-1,1),d=c.dents||(c.dents=[0,0,0,0,0,0]);
  const add=(i,n)=>{d[i]=Math.min(1,d[i]+n*(1-d[i]*.6))},share=.5+v*.5,end=u>0?0:2;
  if(Math.abs(u)>=Math.abs(v)*.96){add(end,k*(.3+.9*(1-share)));add(end+1,k*(.3+.9*share))}
  else{add(v<0?4:5,k*1.15);if(Math.abs(u)>.35)add(end+(v<0?0:1),k*Math.abs(u)*.8)}
  kick(c,k*16,-Math.sign(u)*Math.abs(u)*k*1.5,-v*k*1.9);
  return k;
 }
 const damage=c=>{const d=c.dents;return d?Math.max((d[0]+d[1])/2,(d[2]+d[3])/2*.8,d[4]*.6,d[5]*.6):0};
 // How badly the engine suffers: front damage and bullets.
 const engine=c=>Math.max(c.dents?(c.dents[0]+c.dents[1])/2:0,1-Math.max(0,c.hp??100)/100);
 function repair(c){if(!c)return;c.dents=null;c.hp=100;if(c.rig)Object.assign(c.rig,{vh:0,vp:0,vr:0})}
 // Sixteen numbers for the vertex shader.
 const still=[0,0,0,0];
 function row(c){
  const q=c.rig,w=q?.w||still,d=c.dents,n=(c.id??0)%17+.5;
  return [q?.h||0,q?.p||0,q?.r||0,q?.steer||0,w[0],w[1],w[2],w[3],d?.[0]||0,d?.[1]||0,d?.[2]||0,d?.[3]||0,d?.[4]||0,d?.[5]||0,n,d?Math.max(...d):0];
 }
 const api={step,kick,hit,damage,engine,repair,row,rough,isCar};
 if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.CarRig=api;
})(typeof window==='undefined'?globalThis:window);
