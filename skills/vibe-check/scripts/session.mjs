import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { once } from 'node:events';

export const sample = [
  {action:'fill', selector:'input', value:'Record a product demo', caption:'Plan the next step'},
  {action:'click', selector:'#add', caption:'Add it to the launch board'},
  {action:'expect', selector:'li:first-child', text:'Record a product demo', caption:'See the new task'},
  {action:'click', selector:'li:first-child button', caption:'Mark it complete'},
  {action:'reload', caption:'Reload the board'},
  {action:'expect', selector:'#count', text:'2 of 3 done', caption:'Progress is saved'}
];

export function local(url) {
  const u = new URL(url);
  if (!['http:', 'https:'].includes(u.protocol) || !['127.0.0.1','localhost','[::1]'].includes(u.hostname)
      || u.username || u.password) throw Error('Supply a local HTTP(S) app without credentials');
  return u.href;
}

export function validate(plan) {
  if (!Array.isArray(plan) || plan.length > 50) throw Error('Expected an array of up to 50 steps');
  for (const s of plan) {
    if (!['fill','click','expect','reload'].includes(s?.action)) throw Error('Unknown action');
    if (s.action !== 'reload' && !(typeof s.selector === 'string' && s.selector.trim())) throw Error('Missing selector');
    if (s.action === 'fill' && typeof s.value !== 'string') throw Error('Missing value');
    if (s.action === 'expect' && !(typeof s.text === 'string' && s.text.trim())) throw Error('Missing text');
    if (s.caption != null && typeof s.caption !== 'string') throw Error('Invalid caption');
  }
  return plan;
}

export async function perform(page, s, animate=false) {
  if (s.action === 'reload') return page.reload({waitUntil:'domcontentloaded'});
  const el = page.locator(s.selector);
  await el.waitFor({state:'visible'});
  if (s.action === 'click') await el.click();
  if (s.action === 'fill') {
    if (await el.evaluate(e => e.type === 'password')) throw Error('Use synthetic non-secret data');
    if (animate && s.value.length < 60) {
      await el.fill('');
      await el.pressSequentially(s.value,{delay:45});
    } else await el.fill(s.value);
  }
  if (s.action === 'expect') await el.filter({hasText:s.text}).waitFor({state:'visible'});
}

export async function run(callback) {
  const [target, file, output='out'] = process.argv.slice(2);
  const demo = !target || target === 'sample';
  const steps = validate(file && file !== '-' ? JSON.parse(await readFile(file,'utf8')) : demo ? sample : []);
  let server, browser;
  try {
    let url;
    if (demo) {
      const html = await readFile(new URL('board.html',import.meta.url));
      server = createServer((req,res) => {
        res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'}); res.end(html);
      }).listen(0,'127.0.0.1');
      await once(server,'listening');
      url='http://127.0.0.1:'+server.address().port;
    } else url=local(target);
    browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL || undefined});
    async function open(width,height) {
      const context=await browser.newContext({viewport:{width,height},serviceWorkers:'block'});
      await context.route('**/*', route => {
        try {local(route.request().url())} catch {return route.abort()}
        return route.continue();
      });
      const page=await context.newPage();
      page.setDefaultTimeout(5000);
      const response=await page.goto(url,{waitUntil:'domcontentloaded',timeout:15000});
      if (!response?.ok()) throw Error('Page load failed '+response?.status());
      await page.waitForTimeout(350);
      return page;
    }
    await callback({open,steps,output});
  } finally {
    await browser?.close();
    server?.closeAllConnections();
    server?.close();
  }
}
