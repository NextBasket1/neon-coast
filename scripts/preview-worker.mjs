import http from 'node:http';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync} from 'node:fs';
import worker from '../dist/server/index.js';
const db=new DatabaseSync(':memory:');for(const file of readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())db.exec(readFileSync('drizzle/'+file,'utf8'));
const arg=(name)=>{const i=process.argv.indexOf(name);return i<0?undefined:process.argv[i+1]};
const port=Number(arg('--port')||process.env.PORT)||8025,host=arg('--host')||process.env.HOST||'127.0.0.1';
const env={DB:{prepare(sql){const stmt=db.prepare(sql);return{bind(...p){return{first:async()=>stmt.get(...p),run:async()=>({meta:{changes:Number(stmt.run(...p).changes)}}),all:async()=>({results:stmt.all(...p)})}}}}}};
http.createServer(async(req,res)=>{try{const model=/^\/((?:people|town)\/[\w.-]+)(?:\?.*)?$/.exec(req.url);if(model){res.end(readFileSync('dist/'+model[1]));return}const chunks=[];for await(const chunk of req)chunks.push(chunk);const response=await worker.fetch(new Request('http://127.0.0.1:'+port+req.url,{method:req.method,headers:req.headers,...(req.method==='POST'?{body:Buffer.concat(chunks)}:{})}),env);res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()))}catch(e){console.error(e);res.writeHead(500);res.end('Preview error')}}).listen(port,host,()=>console.log('Preview: http://'+host+':'+port));
