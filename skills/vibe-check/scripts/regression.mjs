import { strict as assert } from 'node:assert';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { spawn } from 'node:child_process';
import { readFile, writeFile, mkdtemp } from 'node:fs/promises';
import { resolve, join } from 'node:path';

const root=await mkdtemp(resolve('out/regression-'));
const fixture=join(root,'page.html');
const ok='<title>Test</title><h1 role="status">Ready</h1><button onclick="document.querySelector(\'h1\').textContent=\'Saved\'">Save</button>';
const server=createServer(async(req,res)=>{
  if(req.url==='/error') return res.writeHead(503).end();
  if(req.url==='/disconnect') return req.socket.destroy();
  res.writeHead(200,{'Content-Type':'text/html'}).end(await readFile(fixture));
}).listen(0,'127.0.0.1');
await once(server,'listening');
const url='http://127.0.0.1:'+server.address().port;
const goal='Click "Save" and expect "Saved"';
const report=async path=>JSON.parse(await readFile(join(root,path,'report.json'),'utf8'));
async function check(dir,status,...args) {
  const child=spawn(process.execPath,['scripts/run.mjs',url,'-',join(root,dir),'--sizes','840x600','--goal',goal,...args],{stdio:'inherit'});
  assert.equal((await once(child,'exit'))[0],status,dir);
}
try {
  await writeFile(fixture,ok);
  await check('before',0);
  const baseline=['--baseline',join(root,'before')];
  await check('same',0,...baseline);
  assert.equal((await report('same')).results[0].visual.changed,0);
  await writeFile(fixture,ok+'<style>body{background:#123}</style>');
  await check('changed',1,...baseline);
  assert.ok((await report('changed')).results[0].visual.ratio>0.8);
  await writeFile(fixture,ok+'<script>console.error("broken");fetch("/error");fetch("/disconnect").catch(()=>{});throw Error("oops")</script>');
  await check('runtime',1);
  const events=(await report('runtime')).results[0].events;
  for(const kind of ['http','console','request','exception']) assert.ok(events.some(e=>e.kind===kind),kind);
  const repair=join(root,'repair.mjs');
  await writeFile(repair,`import {readFileSync,writeFileSync} from 'node:fs';
    const r=JSON.parse(readFileSync(process.argv[2],'utf8'));
    if(r.results[0].failure?.actual==='Not Saved')writeFileSync(new URL('page.html',import.meta.url),${JSON.stringify(ok)});`);
  await writeFile(fixture,ok.replace('Saved','Not Saved'));
  await check('fix',0,'--repair',repair);
  assert.equal((await report('fix/attempt-1')).results[0].failure.actual,'Not Saved');
  assert.equal((await report('fix/attempt-2')).results[0].failure,null);
  await writeFile(fixture,ok+'<script>console.error("still broken")</script>');
  await check('limit',1,'--repair',repair);
  assert.ok((await report('limit/attempt-3')).results[0].events.length);
  console.log('Regression, diagnostics, exact assertions and bounded repairs verified');
} finally { server.closeAllConnections(); server.close() }
