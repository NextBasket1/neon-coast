// Builds the game as plain files for a static host such as GitHub Pages.
// Nobody has to sign in. There is no worker on such a page: data-online selects
// the lobby in dist/p2p.js, where the players' browsers connect directly.
import {readFileSync,writeFileSync,mkdirSync,copyFileSync,cpSync} from 'node:fs';
await import('./build-worker.mjs');
const out=process.argv[2]||'dist/pages',js=readFileSync('dist/bundle.js','utf8'),css=readFileSync('dist/style.css','utf8');
const page=readFileSync('dist/index.html','utf8')
 .replace('<html lang="de">','<html lang="de" data-online="direct">')
 .replace(/<link rel="stylesheet" href="style\.css\?v=\d+">/,()=>'<style>'+css+'</style>')
 .replace(/<script src="bundle\.js\?v=\d+"><\/script>/,()=>'<script>'+js+'</script>');
if(!page.includes(js)||!page.includes(css)||!page.includes('data-online="direct"'))throw Error('Could not embed the game');
mkdirSync(out,{recursive:true});
writeFileSync(out+'/index.html',page);
// Unknown addresses open the game too instead of an error page.
writeFileSync(out+'/404.html','<!doctype html><html lang="de"><meta charset="utf-8"><title>Neon Coast</title><script>location.replace(location.hostname.endsWith("github.io")?"/"+location.pathname.split("/")[1]+"/":"/")</script><p>Das Spiel wird geöffnet …</p></html>');
writeFileSync(out+'/.nojekyll','');
for(const name of ['icon.svg','icon-192.png','icon-512.png','apple-touch-icon.png','manifest.webmanifest'])copyFileSync('dist/'+name,out+'/'+name);
// Models and photos of the people are loaded one by one while the game already runs.
cpSync('dist/people',out+'/people',{recursive:true});
cpSync('dist/town',out+'/town',{recursive:true});
console.log('Statische Seite: '+out);
