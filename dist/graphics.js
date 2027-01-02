/* Optional quality control. Only distant geometry is simplified in Auto. */
let graphicsMode='auto',graphicsDetail=1,renderAverage=0,frameAverage=16.7,graphicsSamples=0,lastQualityChange=0;
try{graphicsMode=localStorage.getItem('neon-coast-graphics')||'auto'}catch{}
if(!['auto','high','smooth'].includes(graphicsMode))graphicsMode='auto';
function graphicsTick(elapsed,frameDt,now){if(paused||!started)return;graphicsSamples++;renderAverage+=(elapsed-renderAverage)*(graphicsSamples<30?1/graphicsSamples:.035);frameAverage+=(frameDt*1000-frameAverage)*.025;
 if(graphicsMode==='high')graphicsDetail=1;else if(graphicsMode==='smooth')graphicsDetail=.58;else if(graphicsSamples>80&&now-lastQualityChange>2500){if(renderAverage>23||(frameAverage>27&&renderAverage>6))graphicsDetail=Math.max(.58,graphicsDetail-.12);else if(renderAverage<13&&frameAverage<20)graphicsDetail=Math.min(1,graphicsDetail+.06);lastQualityChange=now}
 if(graphicsSamples%30===0){document.documentElement.dataset.renderMs=renderAverage.toFixed(2);document.documentElement.dataset.frameMs=frameAverage.toFixed(2);document.documentElement.dataset.graphicsDetail=graphicsDetail.toFixed(2);$('graphicsInfo').textContent='Darstellung: '+Math.round(1000/Math.max(1,frameAverage))+' Bilder/s'}
}
$('graphicsQuality').value=graphicsMode;$('graphicsQuality').onchange=()=>{graphicsMode=$('graphicsQuality').value;graphicsDetail=graphicsMode==='smooth'?.58:1;graphicsSamples=0;lastQualityChange=0;try{localStorage.setItem('neon-coast-graphics',graphicsMode)}catch{}};

/* Personal camera and character preferences are independent of the save game. */
const skinFields={shirt:'skinShirt',skin:'skinSkin',hair:'skinHair',pants:'skinPants',shoes:'skinShoes'};
function setCameraFov(value){
 if(!Number.isFinite(+value))return;
 cameraFov=clamp(Math.round(+value),55,115);
 $('fovRange').value=cameraFov;$('fovValue').textContent=cameraFov+'°';
 try{localStorage.setItem('neon-coast-fov',String(cameraFov))}catch{}
}
function drawSkinPreview(){
 const c=$('skinPreview'),pc=c.getContext('2d'),w=c.width,h=c.height;
 pc.clearRect(0,0,w,h);pc.fillStyle='#142a36';pc.fillRect(0,0,w,h);
 pc.fillStyle='#06151e88';pc.beginPath();pc.ellipse(w/2,h-15,37,8,0,0,Math.PI*2);pc.fill();
 const figure={x:48,y:0,a:Math.PI-.42,kind:'person',own:true,walking:false,color:playerSkin.shirt,appearance:playerSkin};
 // The real figure as it walks through the city; the drawn one only until its photos have arrived.
 if(typeof CityPeople!=='undefined'&&CityPeople.ready&&City3D.portrait?.(pc,w,h,figure))return;
 for(const f of City3D.projectedMesh(figure,{x:0,y:0,yaw:0,time:0},w,h/2,300,12,48)){
  pc.fillStyle=f.color;pc.beginPath();pc.moveTo(...f.pts[0]);for(const pt of f.pts.slice(1))pc.lineTo(...pt);pc.closePath();pc.fill();pc.strokeStyle=f.color;pc.lineWidth=.4;pc.stroke();
 }
}
function refreshSkinEditor(){
 $('fovRange').value=cameraFov;$('fovValue').textContent=cameraFov+'°';
 for(const [key,id] of Object.entries(skinFields))$(id).value=playerSkin[key];
 drawSkinPreview();
}
function saveSkin(){
 playerSkin=validSkin(playerSkin);try{localStorage.setItem('neon-coast-skin',JSON.stringify(playerSkin))}catch{}
 drawSkinPreview();
}
$('fovRange').oninput=()=>setCameraFov($('fovRange').value);
$('fovReset').onclick=()=>setCameraFov(74);
for(const [key,id] of Object.entries(skinFields))$(id).oninput=()=>{playerSkin={...playerSkin,[key]:$(id).value};saveSkin()};
// The kind of shoe only changes the sound of the steps; three of them are played at once.
$('shoeKind').innerHTML=Object.entries(Steps.shoes).map(([key,s])=>'<option value="'+key+'">'+s.name+'</option>').join('');$('shoeKind').value=playerShoe;
$('shoeKind').onchange=()=>{
 const shoe=$('shoeKind').value;if(!Object.hasOwn(Steps.shoes,shoe))return;playerShoe=shoe;try{localStorage.setItem('neon-coast-shoe',shoe)}catch{}
 if(soundOn){startAudio();if(ac)for(let i=0;i<4;i++)Steps.play(ac,ac.destination,'road',{shoe,level:.16,foot:i&1,at:ac.currentTime+.08+i*.5})}
};
$('skinReset').onclick=()=>{playerSkin={...defaultSkin};saveSkin();refreshSkinEditor()};

function setSensitivity(value,save=true){
 const percent=Number.isFinite(+value)?clamp(Math.round(+value),25,250):100;
 lookSensitivity=percent/100;
 $('sensRange').value=percent;$('sensValue').textContent=percent+' %';
 if(save)try{localStorage.setItem('neon-coast-sensitivity',String(percent))}catch{}
}
let savedSensitivity=100;
try{savedSensitivity=localStorage.getItem('neon-coast-sensitivity')||100}catch{}
setSensitivity(savedSensitivity,false);
$('sensRange').oninput=()=>setSensitivity($('sensRange').value);
$('sensReset').onclick=()=>setSensitivity(100);
