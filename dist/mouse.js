/* Full screen with a captured mouse on computers. Moving the mouse looks around
   without holding a button, and it cannot leave the game by accident. */
const Mouse=(()=>{
 let wanted=false,free=false,retry=0,firing=false;
 const page=document.documentElement;
 const full=()=>document.fullscreenElement||document.webkitFullscreenElement||null;
 const locked=()=>!!document.pointerLockElement&&document.pointerLockElement===canvas;
 const canFull=()=>!!(page?.requestFullscreen||page?.webkitRequestFullscreen);
 // Seen from above the free pointer is the aim, so it stays visible there.
 const useful=()=>started&&!paused&&(firstPerson||Spectator.active)&&!document.querySelector('dialog[open]');
 function lock(){
  if(!canvas.requestPointerLock||locked())return;
  try{canvas.requestPointerLock()?.catch?.(()=>{})}catch{}
 }
 function release(){if(locked())document.exitPointerLock()}
 function stopFire(){if(firing){firing=false;touch.fire=false}}
 async function toggle(){
  try{
   if(full()){wanted=false;release();await (document.exitFullscreen||document.webkitExitFullscreen).call(document)}
   else{
    wanted=matchMedia('(pointer:fine)').matches;free=false;
    // Full screen uses up the key press or click, so ask for the mouse first.
    if(wanted&&useful())lock();
    await (page.requestFullscreen||page.webkitRequestFullscreen).call(page);
   }
  }catch{wanted=false;toast('Vollbild ist in diesem Browser nicht möglich.')}
  label();
 }
 function label(){for(const id of ['fullscreen','startFullscreen'])$(id).textContent=(full()?'Vollbild beenden':'Vollbild')}
 // Menus need the pointer. Afterwards it is captured again.
 function poll(now){
  if(locked()&&!useful()){stopFire();release();return}
  if(wanted&&!free&&full()&&!locked()&&useful()&&now>retry){retry=now+400;lock()}
 }
 function toggleFree(){
  if(!wanted)return false;
  free=!free;if(free){release();toast('Maus ist frei. Klick ins Spiel, um sie wieder festzuhalten.')}else lock();
  return true;
 }
 function init(){
  for(const id of ['fullscreen','startFullscreen']){$(id).hidden=!canFull();$(id).onclick=toggle}
  for(const name of ['fullscreenchange','webkitfullscreenchange'])document.addEventListener(name,()=>{if(!full()){wanted=false;release()}label()});
  document.addEventListener('pointerlockchange',()=>{document.body.classList.toggle('mouse-locked',locked());if(!locked())stopFire();stopLooking()});
  canvas.addEventListener('click',e=>{if(wanted&&e.pointerType!=='touch'&&useful()){free=false;lock()}});
  document.addEventListener('mousemove',e=>{
   if(!locked()||!useful())return;
   // Some browsers report one huge jump right after capturing the mouse.
   if(Math.abs(e.movementX)>400||Math.abs(e.movementY)>400)return;
   turnView(e.movementX*.0026*lookSensitivity,-e.movementY*.0011*lookSensitivity);
  });
  document.addEventListener('mousedown',e=>{
   if(!locked()||e.button!==0||!useful()||Spectator.active||driving||onlineKnocked)return;
   firing=touch.fire=true;fireCannon();
  });
  document.addEventListener('mouseup',e=>{if(e.button===0)stopFire()});
  label();
 }
 return {init,poll,toggle,toggleFree,get locked(){return locked()}};
})();
