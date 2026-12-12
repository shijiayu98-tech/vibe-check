import { join, resolve } from 'node:path';
import { chromium } from 'playwright';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { parseArgs } from 'node:util';
import { generate } from './plan.mjs';

export const sample = [
  {action:'fill', selector:'input', value:'Record a product demo', caption:'Plan the next step',zoom:1},
  {action:'click', selector:'#add', caption:'Add it to the launch board'},
  {action:'expect', selector:'li:first-child', text:'Record a product demo', caption:'See the new task'},
  {action:'click', selector:'li:first-child button', caption:'Mark it complete'},
  {action:'reload', caption:'Reload the board'},
  {action:'expect', selector:'#count', text:'2 of 3 done', caption:'Progress is saved',zoom:1.15}
];

export function local(url) {
  const u = new URL(url);
  if (!['http:', 'https:'].includes(u.protocol) || !['127.0.0.1','localhost','[::1]'].includes(u.hostname)
      || u.username || u.password) throw Error('Supply a local HTTP(S) app without credentials');
  return u.href;
}

const actions = ['fill','click','expect','reload','hover','select','press','scroll','drag',
  'waitFor','expectVisible','expectURL'];
const text = s => typeof s === 'string' && s.trim();
export const assertion = s => ['expect','expectVisible','expectURL'].includes(s.action);
export const needsTarget = s => !['reload','expectURL'].includes(s.action);

export function validate(input) {
  const plan = input?.version==='1.0' ? input.steps : input;
  if (!Array.isArray(plan) || !plan.length || plan.length > 50) throw Error('Expected 1 to 50 steps');
  for (const [i,s] of plan.entries()) {
    const check=(ok,message)=>{if(!ok) throw Error('Step '+(i+1)+': '+message)};
    check(actions.includes(s?.action),'Unknown action');
    if (needsTarget(s)) check(text(s.selector),'Missing selector');
    if (s.action==='fill') check(typeof s.value==='string','Missing value');
    if (['select','press','drag','expectURL'].includes(s.action)) check(text(s.value),'Missing value');
    if (s.action==='expect') check(text(s.text),'Missing text');
    if (s.match!==undefined) check(s.action==='expect' && ['exact','contains'].includes(s.match),'Invalid text match');
    if (s.zoom!==undefined) check(Number.isFinite(s.zoom) && s.zoom>=1 && s.zoom<=2,'Zoom must be 1 to 2');
    if (s.holdMs!==undefined) check(Number.isInteger(s.holdMs) && s.holdMs>=250 && s.holdMs<=8000,'Hold must be 250 to 8000 ms');
    if (s.caption!=null) check(typeof s.caption==='string','Invalid caption');
  }
  return plan;
}

export function verifyOutcome(steps) {
  const last=steps.findLastIndex(s=>!assertion(s) && s.action!=='waitFor');
  if (!steps.slice(last+1).some(assertion)) throw Error('Add an assertion after the last action');
}

export async function perform(page,s) {
  if (s.action==='reload') return page.reload({waitUntil:'domcontentloaded'});
  if (s.action==='expectURL') {
    const target=local(new URL(s.value,page.url()).href);
    return page.waitForURL(url=>url.href===target);
  }
  const el=page.locator(s.selector);
  await el.waitFor({state:'visible'});
  switch (s.action) {
    case 'click': return el.click();
    case 'fill':
      if (await el.evaluate(e=>e.type==='password')) throw Error('Use synthetic non-secret data');
      return el.fill(s.value);
    case 'hover': return el.hover();
    case 'press': return el.press(s.value);
    case 'scroll': return el.scrollIntoViewIfNeeded();
    case 'select': return el.selectOption({value:s.value});
    case 'drag': return el.dragTo(page.locator(s.value));
    case 'expect': {
      const norm=str=>str.trim().replace(/\s+/g,' ');
      const expected=norm(s.text), until=Date.now()+5000;
      do {
        const actual=norm(await el.innerText());
        if ((s.match==='contains'?actual.includes(expected):actual===expected) && await el.isVisible()) return;
        await page.waitForTimeout(100);
      } while (Date.now()<until);
      throw Error('Visible text did not match '+JSON.stringify(expected));
    }
  }
}

export async function run(options,callback) {
  const {positionals,values}=parseArgs({allowPositionals:true,options:{goal:{type:'string'},...options}});
  const [target='sample',file,output='out']=positionals;
  if (positionals.length>3 || (values.goal!==undefined && (file && file!=='-' || !text(values.goal)))) {
    throw Error('Use target [steps.json | -] [output] [--goal "sentence"]');
  }
  const demo=target==='sample';
  let steps=values.goal ? null : validate(file && file!=='-' ? JSON.parse(await readFile(file,'utf8')) : demo ? sample : []);
  let server,browser;
  try {
    let url;
    if (demo) {
      const html=await readFile(new URL('board.html',import.meta.url));
      server=createServer((req,res)=>{
        res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});res.end(html);
      }).listen(0,'127.0.0.1');
      await once(server,'listening');
      url='http://127.0.0.1:'+server.address().port;
    } else url=local(target);
    browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL || undefined});
    async function open(width,height,{listen,scale=1}={}) {
      const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:scale,serviceWorkers:'block'});
      await context.route('**/*',route=>{
        try {local(route.request().url())} catch {return route.abort()}
        return route.continue();
      });
      const page=await context.newPage();
      page.setDefaultTimeout(5000);
      listen?.(page);
      const response=await page.goto(url,{waitUntil:'domcontentloaded',timeout:15000});
      if (!response?.ok() && !listen) throw Error('Page load failed '+response?.status());
      await page.waitForTimeout(350);
      return page;
    }
    if (!steps) {
      const page=await open(1280,720);
      steps=validate(await generate(page,values.goal));
      await page.context().close();
    }
    if (values.baseline && resolve(output)===resolve(values.baseline)) throw Error('Use a separate baseline');
    await mkdir(output,{recursive:true});
    await writeFile(join(output,'plan.json'),JSON.stringify(steps,null,2));
    await callback({open,steps,output,values,demo,browser});
  } finally {
    await browser?.close();
    server?.closeAllConnections();
    server?.close();
  }
}
