import { mkdir, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { perform, run } from './session.mjs';

function escape(s) {
  return String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
}

async function audit(page) {
  return page.evaluate(()=>{
    const missingNames=[...document.querySelectorAll('button,a[href],input:not([type=hidden]),textarea,select')]
      .filter(e=>e.getClientRects().length && !(
        e.innerText?.trim() || e.getAttribute('aria-label')?.trim() || e.getAttribute('aria-labelledby')
        || e.labels?.length || e.title || e.querySelector('img[alt]') || (e.type==='submit' && e.value)
      )).length;
    const overflow=Math.max(0,document.documentElement.scrollWidth-innerWidth);
    const broken=[...document.images].filter(i=>i.complete && !i.naturalWidth).length;
    const nav=performance.getEntriesByType('navigation')[0];
    return {title:document.title,missingNames,overflow,broken,loadMs:Math.round(nav?.loadEventEnd||0)};
  });
}

function render(results, passed, total) {
  const cards=results.map(r=>`<article>
    <h2>${r.name} <small>${r.width} × ${r.height}</small></h2>
    <a href="${r.image}"><img alt="${r.name} final state" src="${r.image}"></a>
    <p>${escape(r.title)} · last load ${r.loadMs||'—'} ms</p>
    ${r.checks.map(c=>`<div class="${c.ok?'pass':'fail'}"><b>${c.ok?'PASS':'FAIL'}</b> ${escape(c.label)}</div>`).join('')}
    ${r.skipped?`<p>Skipped ${r.skipped} dependent steps</p>`:''}
  </article>`).join('');
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
  <title>Vibe Check · Local report</title>
  <style>*{box-sizing:border-box}body{font:16px system-ui,sans-serif;background:#f3f4f8;color:#18243e;margin:0}
  main{width:min(1100px,92%);margin:36px auto}header{background:#162540;color:white;padding:26px 34px;border-radius:20px}
  strong{font:600 14px monospace;letter-spacing:3px;color:#90e9cd}h1{font-size:clamp(26px,4vw,44px);margin:10px 0;letter-spacing:-1.5px}
  section{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(345px,100%),1fr));gap:18px;margin:20px 0}
  article{background:white;padding:22px;border:1px solid #dfe2eb;border-radius:20px;overflow-wrap:anywhere}
  h2{margin:0 0 14px;font-size:22px}small{font:14px monospace;color:#52607d;float:right}
  img{width:100%;height:246px;background:#e9edf4;border-radius:12px;object-fit:contain}p{font-size:14px;color:#52607d}
  div{padding:8px 0;border-top:1px solid #eef0f6}b{font:700 12px monospace;padding-right:10px;color:#087155}
  .fail,.fail b{color:#ad2b29}</style>
  <main><header><strong>VIBE CHECK &nbsp; / &nbsp; BROWSER QA</strong><h1>${passed} of ${total} checks passed</h1>
  ${passed===total?'All measured checks passed':'Review failed checks'} · 2 viewport sizes · ${results.reduce((n,r)=>n+r.skipped,0)} steps skipped</header>
  <section>${cards}</section><p>Only the supplied flow and measured checks are covered. Labels are a heuristic. Screenshots show the final or failed state.</p></main></html>`;
}

await run(async ({open,steps,output})=>{
  const out=resolve(output);
  await mkdir(out,{recursive:true});
  const results=[];
  for(const [name,width,height] of [['Desktop',1280,720],['Mobile',390,844]]){
    const page=await open(width,height);
    const checks=[];
    const check=(ok,label)=>checks.push({ok,label});
    const initial=await audit(page);
    check(initial.overflow<=1,'Initial horizontal overflow · '+initial.overflow+' px');
    let skipped=0;
    for(const [index,step] of steps.entries()){
      const label=(index+1)+'. '+step.action+' '+(step.selector||'')+(step.action==='expect'?' contains '+step.text:'');
      try{
        await perform(page,step);
        check(true,label);
      }catch(err){
        check(false,label+' — '+err.message.split('\n')[0]);
        skipped=steps.length-index-1;
        break;
      }
    }
    await page.waitForTimeout(250);
    const measurements=await audit(page);
    check(measurements.overflow<=1,'Final horizontal overflow · '+measurements.overflow+' px');
    check(!measurements.missingNames,'Controls with no apparent label · '+measurements.missingNames);
    check(!measurements.broken,'Broken images · '+measurements.broken);
    check(Boolean(measurements.title.trim()),'Nonempty page title');
    const image=name.toLowerCase()+'.png';
    await page.screenshot({path:join(out,image)});
    results.push({name,width,height,checks,image,skipped,...measurements});
    await page.context().close();
  }
  const all=results.flatMap(r=>r.checks);
  const passed=all.filter(c=>c.ok).length;
  const summary=passed+' of '+all.length+' checks passed';
  const md=results.map(r=>'## '+r.name+'\n\n!['+r.name+']('+r.image+')\n\n'+
    r.checks.map(c=>'- ['+(c.ok?'x':' ')+'] '+escape(c.label).replaceAll('\n',' ')).join('\n')+
    '\n\nSkipped steps — '+r.skipped).join('\n\n');
  await writeFile(join(out,'report.md'),'# Vibe Check · '+summary+'\n\n'+md+'\n');
  await writeFile(join(out,'report.html'),render(results,passed,all.length));
  await writeFile(join(out,'report.json'),JSON.stringify({passed,total:all.length,results},null,2));
  console.log(summary+' · '+join(out,'report.html'));
  if (passed<all.length) process.exitCode=1;
});
