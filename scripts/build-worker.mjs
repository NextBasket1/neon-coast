import vm from 'node:vm';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
const worldContext={atob,document:{getElementById:()=>({getContext:()=>({})})},innerWidth:1280,innerHeight:720,localStorage:{getItem:()=>null}};vm.createContext(worldContext);
for(const name of ['shore.js','lippspringe-data.js','lippspringe-colors.js','lippe.js'])vm.runInContext(readFileSync('dist/'+name,'utf8'),worldContext);
vm.runInContext(readFileSync('dist/game.js','utf8').split('function onRoad')[0]+readFileSync('dist/features.js','utf8').split('function buyProperty')[0]+';initProperties();',worldContext);
const worldWalls=vm.runInContext('buildings.map(({x,y,w,h})=>({x,y,w,h}))',worldContext);
const gameScripts=['physics.js','shore.js','lippspringe-data.js','lippspringe-colors.js','lippe.js','rig.js','view3d.js','people3d.js','effects.js','steps.js','cologne.js','lippe3d.js','gpu3d.js','game.js','p2p.js','features.js','routing.js','police.js','navigation.js','graphics.js','mobility.js','experience.js','town.js','jobs.js','chat.js','coast.js','spectator.js','gamepad.js','mouse.js','life.js'];
writeFileSync('dist/bundle.js',gameScripts.map(name=>'/* '+name+' */\n'+readFileSync('dist/'+name,'utf8')).join('\n;\n'));
const names={'bundle.js':'text/javascript; charset=utf-8','gpu3d.js':'text/javascript; charset=utf-8','graphics.js':'text/javascript; charset=utf-8','routing.js':'text/javascript; charset=utf-8','navigation.js':'text/javascript; charset=utf-8','police.js':'text/javascript; charset=utf-8','index.html':'text/html; charset=utf-8','mobility.js':'text/javascript; charset=utf-8','game.js':'text/javascript; charset=utf-8','experience.js':'text/javascript; charset=utf-8','features.js':'text/javascript; charset=utf-8','physics.js':'text/javascript; charset=utf-8','view3d.js':'text/javascript; charset=utf-8','style.css':'text/css; charset=utf-8','icon.svg':'image/svg+xml','manifest.webmanifest':'application/manifest+json','apple-touch-icon.png':'image/png','icon-192.png':'image/png','icon-512.png':'image/png'};
const assets=Object.fromEntries(Object.entries(names).map(([name,type])=>['/'+name,[type,readFileSync('dist/'+name,type==='image/png'?'base64':'utf8'),type==='image/png']]));
// The published entry must be atomic, even during a rolling release or a stale
// subresource cache. Keep public assets working for tabs opened before the change.
const js=assets['/bundle.js'][1],css=assets['/style.css'][1];
if(/<\/script/i.test(js)||/<\/style/i.test(css))throw Error('Inline asset contains a closing HTML tag');
const home=assets['/index.html'][1]
 .replace(/<link rel="stylesheet" href="style\.css\?v=\d+">/,()=>'<style>'+css+'</style>')
 .replace(/<script src="bundle\.js\?v=\d+"><\/script>/,()=>'<script>'+js+'</script>');
if(!home.includes(js)||!home.includes(css))throw Error('Could not embed matching game and stylesheet');
assets['/index.html'][1]=home;
mkdirSync('dist/server',{recursive:true});writeFileSync('dist/server/index.js','const COMBAT_WALLS='+JSON.stringify(worldWalls)+';\nconst ASSETS='+JSON.stringify(assets)+';\n'+readFileSync('worker.mjs','utf8'));
