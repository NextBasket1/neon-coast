// The title camera, clock and navigation use the same world as the game.
const Coast=(()=>{
 const lighting=$('lightMode'),pref='neon-coast-light';
 try{const mode=localStorage.getItem(pref);if(['day','sunset','night','auto'].includes(mode))lighting.value=mode}catch{}
 lighting.onchange=()=>{try{localStorage.setItem(pref,lighting.value)}catch{}};
 const help=$('helpDialog');
 $('startHelp').onclick=$('pauseHelp').onclick=()=>{if(!help.open){help.showModal();help.scrollTop=0}};
 $('helpClose').onclick=()=>help.close();
 let titleBoxes,titleProps;
 const reduced=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
 function title(t){
  if(!titleBoxes){
   titleBoxes=sceneryBuildings().map(b=>({...b}));titleProps=[];const streetPalms=[];
   for(let i=0;i<10;i++){
    titleProps.push({kind:'palm',x:2236+(i%3)*6,y:1516-i*115,r:20},
                    {kind:'lamp',x:2090,y:1475-i*140,a:0});
    streetPalms.push({kind:'palm',x:2080,y:1530-i*140,r:20});
   }
   titleProps.push(...placePalms(streetPalms));
  }
  const time=reduced?0:t/1000,portrait=W<H*.94,drift=Math.sin(time*.23);
  const x=2152+drift*2,y=1650+2*Math.cos(time*.23),yaw=-Math.PI/2;
  const proj=Math.min(W*(portrait?1.09:.78),H*1.36),dep=portrait?82:94;
  const carHere={kind:'car',vehicleType:'car',model:'sport',color:'#23eacb',a:-.53,x:2152+(portrait?0:.215)*W*dep/proj,y:1650-dep,speed:0,own:true,altitude:0};
  City3D.render(ctx,W,H,DPR,{x,y,yaw,eye:portrait?20:19+drift*.7,pitch:portrait?.20:.045,
   fov:Math.atan(W/(2*proj))*360/Math.PI,sunYaw:yaw+Math.atan((portrait?.2:.215)*W/proj),
   boxes:titleBoxes,detail:1,gardens,pools:[],routePoints:[],inside:false,driving:true,chase:true,
   time,speed:0,sprites:[...titleProps,carHere],intro:true,daylight:.52,dusk:1});
 }
 const updateText=(id,text)=>{if($(id).textContent!==text)$(id).textContent=text};
 function light(){
  const hour=({day:12,sunset:18,night:22})[lighting.value]??(16.5+clock/38)%24;
  const sun=Math.cos((hour-12)*Math.PI/12),daylight=clamp(.5+sun*1.65,0,1),dusk=Math.max(0,1-Math.abs(sun)*2.65);
  const p=driving?car:player;
  document.body.classList.toggle('settled',clock>6);
  document.body.classList.toggle('mission-marker',!!(firstPerson&&mission?.type&&navigation?.source==='mission'));
  const district=interior?'Innenraum':p.x>3400?'Neon Island':p.x>2320?(Math.abs(p.y-BRIDGE.y)<70?'Neon Bridge':'Meer'):p.y>4680?'Hafen':p.y>3600?'Bay City':p.x>2000?'Ocean Drive':p.y>2500?'Southside':p.y<725?'North End':p.x<710?'West End':p.x>1490?'Palm Park':'Downtown';
  updateText('district',district);
  updateText('cityClock',[Math.floor(hour),Math.floor(hour*60)%60].map(n=>String(n).padStart(2,'0')).join(':'));
  return{daylight,dusk,sunYaw:(12-hour)*Math.PI/12,sunElevation:Math.max(.075,sun*1.04)};
 }
 function radar(){
  const p=typeof Spectator!=='undefined'&&Spectator.active?{...Spectator.camera,a:Spectator.camera.yaw}:driving?car:player,k=.172/(1+(driving?Math.min(1,Math.abs(car.speed)/220)*.32+(car.altitude||0)/95:0));
  const size=SIZE*k,road=ROAD*k;
  mc.save();mc.setTransform(2,0,0,2,0,0);
  mc.fillStyle='#132530';mc.fillRect(0,0,156,156);
  mc.save();mc.translate(78-p.x*k,78-p.y*k);
  mc.fillStyle='#466762';mc.fillRect(0,0,2220*k,size);
  mc.fillStyle='#c5ab7d';mc.fillRect(2220*k,0,100*k,size);
  mc.fillStyle='#2183a0';mc.fillRect(2320*k,0,size,size);
  const {x:ix,y:iy,w:iw,h:ih}=ISLAND;
  mc.fillStyle='#c5ab7d';mc.fillRect((ix-30)*k,(iy-30)*k,(iw+60)*k,(ih+60)*k);mc.fillStyle='#466762';mc.fillRect((ix+45)*k,(iy+45)*k,(iw-90)*k,(ih-90)*k);
  mc.fillStyle='#233743';mc.fillRect(2215*k,(BRIDGE.y-62)*k,1330*k,124*k);
  for(const q of [3600,3960,4320])mc.fillRect((q-66)*k,1734*k,road,852*k);for(const q of [1800,2160,2520])mc.fillRect(3534*k,(q-66)*k,852*k,road);
  for(let n=0;n<=15;n++){
   if(n<7)mc.fillRect(n*BLOCK*k-road/2,0,road,size);
   mc.fillRect(0,n*BLOCK*k-road/2,2226*k,road);
  }
  mc.fillStyle='#6d8683';
  for(const b of buildings)if(Math.abs(b.x-p.x)<85/k+b.w&&Math.abs(b.y-p.y)<85/k+b.h)mc.fillRect(b.x*k,b.y*k,b.w*k,b.h*k);
  for(const c of cops){mc.fillStyle='#ff7388';mc.fillRect(c.x*k-2,c.y*k-2,4,4)}
  drawExtraMap(mc,k);drawRouteOnMap(mc,k);mc.restore();
  const goal=mission?.target||navigation?.points?.at(-1)||(propertyTarget&&{x:propertyTarget.x+propertyTarget.w/2,y:propertyTarget.y+propertyTarget.h/2});
  if(goal){
   const dx=(goal.x-p.x)*k,dy=(goal.y-p.y)*k,ratio=Math.min(1,67/(Math.hypot(dx,dy)||1));
   mc.fillStyle='#ffd377';mc.strokeStyle='#182a37';mc.lineWidth=2;mc.beginPath();
   mc.arc(78+dx*ratio,78+dy*ratio,5,0,2*Math.PI);mc.fill();mc.stroke();
  }
  mc.save();mc.translate(78,78);mc.rotate(p.a);mc.fillStyle='#82ffda';mc.strokeStyle='#112531';mc.lineWidth=2;
  mc.beginPath();mc.moveTo(10,0);mc.lineTo(-7,-7);mc.lineTo(-4,0);mc.lineTo(-7,7);mc.closePath();mc.fill();mc.stroke();mc.restore();
  mc.fillStyle='#122531';mc.beginPath();mc.arc(78,11,9,0,Math.PI*2);mc.fill();
  mc.fillStyle='#fff';mc.font='bold 11px Arial';mc.fillText('N',74,15);mc.restore();
 }
 function overheadLight({daylight,dusk}){
  if(daylight===1&&!dusk)return;
  ctx.save();ctx.setTransform(DPR,0,0,DPR,0,0);
  ctx.globalAlpha=Math.max(0,1-daylight)*.44;ctx.fillStyle='#091535';ctx.fillRect(0,0,W,H);
  ctx.globalAlpha=dusk*.2;ctx.fillStyle='#ff7744';ctx.fillRect(0,0,W,H);
  ctx.restore();
 }
 const paintKey='neon-coast-car-paint',palette=[['Serie',''],['Minze','#32e1be'],['Koralle','#ff684d'],['Sonne','#ffc545'],['Blau','#408bfa'],['Lila','#b582ed'],['Perle','#ecf4eb'],['Graphit','#35414d']];
 let paint='';
 try{const saved=localStorage.getItem(paintKey);if(palette.some(p=>p[1]===saved))paint=saved}catch{}
 const stock=['#91b5bd','#e5bf32','#52656b','#dd7764'];
 if(paint)car.color=paint;
 if($('paintRow'))for(const [name,value] of palette){
  const button=document.createElement('button');
  button.type='button';button.title=name;button.setAttribute('aria-label',name);
  button.setAttribute('aria-pressed',String(paint===value));
  if(value)button.style.backgroundColor=value;else button.textContent=name;
  button.onclick=()=>{
   paint=value;
   for(const option of $('paintRow').querySelectorAll('button'))option.setAttribute('aria-pressed',String(option===button));
   try{localStorage.setItem(paintKey,paint)}catch{}
   if(driving&&car.vehicleType==='car'&&!car.taxi&&!car.police){
    const model=['sedan','sport','suv','compact'].indexOf(car.model);
    car.color=paint||stock[model]||stock[0];
   }
   for(const el of $('vehicleOptions').querySelectorAll('canvas[data-car]'))el.remove();
   garage()
  };
  $('paintRow').append(button)
 }
 function garage(){
  if(!$('vehicleDialog').open)return;
  for(const [i,id] of ['car','model-sport','model-suv','model-compact','skateboard','bicycle','motorcycle','helicopter'].entries()){
   const button=$('get-'+id);if(button.querySelector('canvas'))continue;
   const el=document.createElement('canvas');el.width=304;el.height=114;el.setAttribute('aria-hidden','true');
   const c=el.getContext('2d'),type=i<4?'car':id;
   const p={kind:'car',x:140,y:0,a:2.2,vehicleType:type,model:i<4?id.split('-')[1]||'sedan':'sedan',color:['#8bdad9','#ff825e','#e7ba6a','#b9ce7a','#f0b874','#64c7de','#ff9869','#75dfc3'][i],own:false};
   if(i<4){p.color=paint||stock[i];el.dataset.car='true'}
   const faces=City3D.projectedMesh(p,{x:0,y:0,yaw:0,time:0},304,0,450,35,140);
   let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
   for(const f of faces)for(const [x,y] of f.pts){minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y)}
   if(!Number.isFinite(minX))continue;
   const scale=Math.min(276/(maxX-minX),103/(maxY-minY));
   c.translate(152,56);c.scale(scale,scale);c.translate(-(maxX+minX)/2,-(maxY+minY)/2);
   for(const f of faces){c.fillStyle=c.strokeStyle=f.color;c.lineWidth=.55/scale;c.beginPath();for(const [x,y] of f.pts)c.lineTo(x,y);c.closePath();c.fill();c.stroke()}
   button.prepend(el);
  }
 }
 $('vehiclePicker').addEventListener('click',garage);
 return {title,light,radar,reduced,overheadLight,get paint(){return paint}};
})();
