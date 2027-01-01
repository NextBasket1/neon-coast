/* Extra vehicles share existing solid-body physics and the ordinary world. */
let vehicleLandingNotice=0;
// Higher than every tower, so a helicopter can cross the whole city.
const CEILING=340,roofTiers=new WeakMap();
// Roof height at one point. Setbacks count as what they look like: open air.
function roofAt(b,x,y){
 const H=b.height||70+Math.round(b.z/12)*18;
 let tiers=roofTiers.get(b);
 if(!tiers){tiers=typeof CityGPU!=='undefined'&&CityGPU.buildingTiers?CityGPU.buildingTiers({...b,height:H}):[{...b,top:H}];roofTiers.set(b,tiers)}
 const last=tiers.at(-1);let roof=0;
 for(const t of tiers){
  if(x<=t.x-1||x>=t.x+t.w+1||y<=t.y-1||y>=t.y+t.h+1)continue;
  let extra=t===last?6:2;
  if(t===last&&b.style==='tower')extra=Math.hypot(x-t.x-t.w/2,y-t.y-t.h/2)<16?15:3;
  if(t===last&&(b.style==='terrace'||b.style==='cottage'))extra=H-t.top+16;
  roof=Math.max(roof,t.top+extra);
 }
 return roof;
}
function vehiclePointBlocked(c,x,y){if(x<-EDGE||y<-EDGE||x>SIZE-12||y>SIZE+EDGE)return true;if((c.altitude||0)<3)return blocked(x,y,1)||waterDepth(x,y)>0;for(const b of nearBuildings(x,y)){const roof=roofAt(b,x,y);if(roof&&(c.altitude||0)<roof+4)return true}return false}
function updateAltitude(c,dt){if(c.vehicleType!=='helicopter')return;let step=((touch.rise||keys.t?1:0)-(touch.descend||keys.g?1:0))*36*dt;if(!step)return;const next=clamp((c.altitude||0)+step,0,CEILING);if(!vehicleBlocked({...c,altitude:next},c.x,c.y)){c.altitude=next}else if(clock>vehicleLandingNotice){toast('Unter dir ist ein Hindernis. Zum Landen eine freie Straße suchen.');vehicleLandingNotice=clock+4}}
function freeVehicleSpot(type,model){const p=driving?car:player,probe={vehicleType:type,model,a:p.a,altitude:0};if(driving){const here={...probe,x:p.x,y:p.y};if(!vehicleBlocked(here,here.x,here.y)&&!cars.some(b=>b!==car&&VehiclePhysics.contact(here,b))&&!cops.some(b=>VehiclePhysics.contact(here,b)))return{x:p.x,y:p.y,a:p.a}}for(const radius of [58,82,112,150])for(let n=0;n<16;n++){const a=p.a+n*Math.PI/8,x=p.x+Math.cos(a)*radius,y=p.y+Math.sin(a)*radius,c={...probe,x,y};if(!vehicleBlocked(c,x,y)&&!cars.some(b=>VehiclePhysics.contact(c,b))&&!cops.some(b=>VehiclePhysics.contact(c,b)))return{x,y,a:p.a}}return null}
function chooseVehicle(type,model="sedan"){if(!VehiclePhysics.specs[type]||interior||swimming())return false;if(driving&&(Math.abs(car.speed)>25||(car.altitude||0)>2)){toast('Bitte erst anhalten und landen.');return false}const place=freeVehicleSpot(type,model);if(!place){$('vehicleNotice').textContent='Hier ist kein Platz. Geh auf eine freie Straße.';toast($('vehicleNotice').textContent);return false}const replaced=car;car.speed=0;car.ai=false;if(driving&&place.x===car.x&&place.y===car.y){const index=cars.indexOf(replaced);if(index>=0)cars.splice(index,1)}const old=cars.find(c=>c.spawned&&c.vehicleType===type&&c!==car);if(old)cars.splice(cars.indexOf(old),1);const v=newCar(place.x,place.y,place.a,['skateboard','bicycle'].includes(type)?'#dda86e':'#8fc4bc');v.vehicleType=type;v.model=VehiclePhysics.models[model]?model:"sedan";if(type==='car')v.color={sport:'#e5bf32',suv:'#52656b',compact:'#dd7764',sedan:'#91b5bd'}[v.model];if(type==='car'&&typeof Coast!=='undefined'&&Coast.paint)v.color=Coast.paint;v.spawned=true;cars.push(v);car=v;driving=true;lookOffset=lookPitch=0;chaseYaw=null;thirdPerson=false;keysClear();$('vehicleDialog').close();paused=false;toast(VehiclePhysics.spec(v).name+' bereit.'+(type==='helicopter'?' Mit STEIGEN abheben.':''));updateHUD();return true}
function openVehicles(){if(!started)return;if(swimming()){toast('Schwimm zuerst ans Ufer.');return}if(interior){toast('Fahrzeuge sind draußen verfügbar.');return}if(driving&&(Math.abs(car.speed)>25||(car.altitude||0)>2)){toast('Bitte erst anhalten und landen.');return}paused=true;keysClear();if(gain)gain.gain.value=0;$('vehicleNotice').textContent='';$('vehicleDialog').showModal()}
function updateMobilityHUD(){const heli=driving&&car.vehicleType==='helicopter';$('flight').hidden=!heli;$('vehiclePicker').disabled=!!interior;$('altitude').textContent=heli?Math.round(car.altitude||0)+' m':'';$('boost').textContent=driving&&['skateboard','bicycle'].includes(car.vehicleType)?'SPRINT':'NITRO';$('enter').textContent=driving?(car.vehicleType==='car'?'Aussteigen':'Absteigen'):'Einsteigen'}
function drawSmallVehicle(c){ctx.save();ctx.translate(c.x,c.y);ctx.rotate(c.a);const s=VehiclePhysics.spec(c);ctx.fillStyle='#06121d60';ctx.fillRect(-s.halfLength,-s.halfWidth,s.halfLength*2,s.halfWidth*2);ctx.strokeStyle=c.color;ctx.fillStyle=c.color;ctx.lineWidth=4;if(c.vehicleType==='helicopter'){ctx.fillRect(-22,-12,42,24);ctx.fillStyle='#244855';ctx.fillRect(9,-10,12,20);ctx.fillStyle=c.color;ctx.fillRect(-47,-3,28,6);ctx.strokeStyle='#1b2f3c';ctx.save();ctx.rotate(clock*(c.altitude>0?24:5));ctx.beginPath();ctx.moveTo(-44,0);ctx.lineTo(44,0);ctx.moveTo(0,-44);ctx.lineTo(0,44);ctx.stroke();ctx.restore()}else{ctx.fillRect(-s.halfLength,-4,s.halfLength*2,8);ctx.fillStyle='#182a36';ctx.fillRect(-s.halfLength,-7,7,14);ctx.fillRect(s.halfLength-7,-7,7,14);ctx.fillStyle='#a6f5c5';ctx.beginPath();ctx.arc(0,0,7,0,Math.PI*2);ctx.fill()}ctx.restore()}
$('vehiclePicker').onclick=openVehicles;function closeVehicles(){$('vehicleDialog').close();paused=false;keysClear()}$('vehiclesClose').onclick=closeVehicles;$('vehicleDialog').addEventListener('cancel',e=>{e.preventDefault();closeVehicles()});for(const type of Object.keys(VehiclePhysics.specs))$('get-'+type).onclick=()=>chooseVehicle(type);hold('rise','rise');hold('descend','descend');

for(const model of ['sport','suv','compact'])$('get-model-'+model).onclick=()=>chooseVehicle('car',model);
