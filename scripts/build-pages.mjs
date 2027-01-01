// Builds the game as plain files for a static host such as GitHub Pages.
// Nobody has to sign in. Online play needs the worker and its database, so the
// lobby explains on such a page that only the single player game is available.
import {readFileSync,writeFileSync,mkdirSync,copyFileSync} from 'node:fs';
await import('./build-worker.mjs');
const out=process.argv[2]||'dist/pages',js=readFileSync('dist/bundle.js','utf8'),css=readFileSync('dist/style.css','utf8');
const page=readFileSync('dist/index.html','utf8')
 .replace(/<link rel="stylesheet" href="style\.css\?v=\d+">/,()=>'<style>'+css+'</style>')
 .replace(/<script src="bundle\.js\?v=\d+"><\/script>/,()=>'<script>'+js+'</script>');
if(!page.includes(js)||!page.includes(css))throw Error('Could not embed the game');
mkdirSync(out,{recursive:true});
writeFileSync(out+'/index.html',page);
// Unknown addresses open the game too instead of an error page.
writeFileSync(out+'/404.html','<!doctype html><html lang="de"><meta charset="utf-8"><title>Neon Coast</title><script>location.replace(location.hostname.endsWith("github.io")?"/"+location.pathname.split("/")[1]+"/":"/")</script><p>Das Spiel wird geöffnet …</p></html>');
writeFileSync(out+'/.nojekyll','');
for(const name of ['icon.svg','icon-192.png','icon-512.png','apple-touch-icon.png','manifest.webmanifest'])copyFileSync('dist/'+name,out+'/'+name);
console.log('Statische Seite: '+out);
