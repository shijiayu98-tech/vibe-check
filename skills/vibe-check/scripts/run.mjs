import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { sizes, observe, compare } from './audit.mjs';
import { perform, run, verifyOutcome, assertion } from './session.mjs';

function escape(s) {
  return String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
}

async function audit(page) {
  return page.evaluate(()=>{
    const hint=e=>e.tagName.toLowerCase()+(e.id?'#'+e.id:e.classList.length?'.'+e.classList[0]:'');
    const unnamed=[...document.querySelectorAll('button,a[href],input:not([type=hidden]),textarea,select')]
      .filter(e=>e.getClientRects().length && !(
        e.innerText?.trim() || e.getAttribute('aria-label')?.trim() || e.getAttribute('aria-labelledby')
        || e.labels?.length || e.title || e.querySelector('img[alt]') || (e.type==='submit' && e.value)
      ));
    const missingNames=unnamed.length;
    const overflow=Math.max(0,document.documentElement.scrollWidth-innerWidth);
    const images=[...document.images].filter(i=>i.complete&&!i.naturalWidth);
    const broken=images.length;
    const wide=overflow>1?[...document.querySelectorAll('body *')].filter(e=>e.getBoundingClientRect().right>innerWidth+1):[];
    const hints={labels:unnamed.slice(0,3).map(hint),images:images.slice(0,3).map(hint),wide:wide.slice(0,3).map(hint)};
    const nav=performance.getEntriesByType('navigation')[0];
    return {title:document.title,hints,missingNames,overflow,broken,loadMs:Math.round(nav?.loadEventEnd||0)};
  });
}

function render(results, passed, total, summary) {
  const issues=results.flatMap(r=>r.checks.filter(c=>!c.ok).map(c=>
    '<div class="problem"><strong>'+r.name+' / '+escape(c.label)+'</strong><br>'+escape(c.detail)+'</div>'));
  const cards=results.map(r=>`<article>
    <h2>${r.name} <small>${r.width} × ${r.height}</small></h2>
    <div class="compare">
      <input id="${r.name}1" name="${r.name}" type="radio"><label for="${r.name}1">Before</label>
      <input id="${r.name}2" name="${r.name}" type="radio" checked><label for="${r.name}2">${r.failure?'At failure':'After'}</label>
      <div class="shots"><img alt="Before the flow" src="${r.before}"><img alt="Recorded outcome" src="${r.after}"></div>
    </div>
    ${r.diff?'<details><summary>Visual changes · '+r.visual.changed+' pixels</summary><img alt="Difference" src="'+r.diff+'"></details>':''}
    <p>${escape(r.title)} · last load ${r.loadMs||'—'} ms</p>
    ${r.checks.map(c=>`<div class="row ${c.ok?'pass':'fail'}"><b>${c.ok?'PASS':'FAIL'}</b> ${escape(c.label)}</div>`).join('')}
    ${r.skipped?`<p>Skipped ${r.skipped} dependent steps</p>`:''}
  </article>`).join('');
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:">
  <title>Vibe Check · Local report</title>
  <style>*{box-sizing:border-box}body{font:16px system-ui,sans-serif;background:#f3f4f8;color:#18243e;margin:0}
  main{width:min(1100px,92%);margin:36px auto}header{background:#162540;color:white;padding:26px 34px;border-radius:20px}
  strong{font:600 14px monospace;letter-spacing:3px;color:#90e9cd}h1{font-size:clamp(26px,4vw,44px);margin:10px 0;letter-spacing:-1.5px}
  section{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(345px,100%),1fr));gap:18px;margin:20px 0}
  article{background:white;padding:22px;border:1px solid #dfe2eb;border-radius:20px;overflow-wrap:anywhere}
  h2{margin:0 0 14px;font-size:22px}small{font:14px monospace;color:#52607d;float:right}
  img{width:100%;height:246px;background:#e9edf4;border-radius:12px;object-fit:contain}p{font-size:14px;color:#52607d}
   .problem{border-left:4px solid #ca563b;color:#713222;background:#fff1eb;
  margin-top:12px;padding:13px 20px;border-radius:8px;overflow-wrap:anywhere;line-height:1.6}
  .problem strong{letter-spacing:0;font:600 16px system-ui;color:#853718}
  .compare{display:flex;flex-wrap:wrap;gap:6px}.shots{flex-basis:100%;margin-top:6px}
  input{opacity:0;position:absolute;width:1px;height:1px}
  label{cursor:pointer;background:#eff2f6;border-radius:8px;padding:7px 16px;font-size:14px;font-weight:600}
  input:checked+label{color:white;background:#1b3e59}input:focus-visible+label{outline:3px solid #248dc2}
  input:first-child:checked~.shots img:last-child,input:nth-child(3):checked~.shots img:first-child{display:none}
  .row{padding:7px 0;border-top:1px solid #eef0f6}b{font:700 12px monospace;padding-right:10px;color:#087155}
  .fail,.fail b{color:#ad2b29}</style>
  <main><header><strong>VIBE CHECK &nbsp; / &nbsp; BROWSER QA</strong><h1>${passed} of ${total} checks passed</h1>
  ${passed===total?'All measured checks passed':'Review failed checks'} · ${results.length} viewport sizes · ${results.reduce((n,r)=>n+r.skipped,0)} steps skipped<p style="color:#bfeadf">${escape(summary)}</p></header>
  ${issues.join('')}<section>${cards}</section><p>Only the supplied flow and measured checks are covered. Labels are a heuristic. Switch between the initial state and the outcome in each viewport.</p></main></html>`;
}

const options={sizes:{type:'string'},baseline:{type:'string'},threshold:{type:'string',default:'0.001'},
  mask:{type:'string',multiple:true,default:[]},repair:{type:'string'}};

await run(options,async ({open,steps,output,values,browser})=>{
  verifyOutcome(steps);
  const out=resolve(output),views=sizes(values.sizes),limit=Number(values.threshold);
  if (!values.threshold.trim() || !(limit>=0 && limit<1)) throw Error('Threshold must be a fraction in [0,1)');
  const baseline=values.baseline && resolve(values.baseline);
  if (baseline) {
    if (baseline===out) throw Error('Use a separate baseline');
    const previous=JSON.parse(await readFile(join(baseline,'report.json'),'utf8'));
    if (previous.passed!==previous.total || JSON.stringify(previous.steps)!==JSON.stringify(steps)
        || JSON.stringify(previous.mask)!==JSON.stringify(values.mask)) throw Error('Need a passing baseline with matching steps and masks');
  }
  for(let attempt=0;attempt<=2;attempt++) {
    const dir=values.repair?join(out,'attempt-'+(attempt+1)):out;
    if (baseline===dir) throw Error('Use a separate baseline');
    await mkdir(dir,{recursive:true});
    const results=[],cards=[];
    for(const [name,width,height] of views){
      const events=[];
      const page=await open(width,height,{listen:p=>observe(p,events)});
      const checks=[];
      const check=(ok,label,detail='',kind='quality')=>checks.push({ok,label,kind,...(!ok?{detail}:{})});
      const beforeImage=name.toLowerCase()+'-before.png',image=name.toLowerCase()+'.png';
      const shot=file=>page.screenshot({path:join(dir,file),animations:'disabled',caret:'hide',mask:values.mask.map(s=>page.locator(s))});
      const before=await shot(beforeImage);
      let failure=null, skipped=0;
      const initial=await audit(page);
      const hint=(items,tip)=>items.length?tip+' · '+items.join(', '):tip;
      check(initial.overflow<=1,'Initial horizontal overflow · '+initial.overflow+' px',hint(initial.hints.wide,'Inspect wide elements'));
      for(const [index,step] of steps.entries()){
        const kind=assertion(step)?'assertion':'action';
        const label=(index+1)+'. '+step.action+' '+(step.selector||'')+(step.action==='expect'?' '+(step.match||'exact')+' '+step.text:'');
        try {
          await perform(page,step);
          check(true,label,'',kind);
        } catch(err) {
          let actual=step.action==='expectURL'?page.url():null;
          if(step.selector){
            const target=page.locator(step.selector).first();
            if(await target.isVisible().catch(()=>false)){
              actual=await target.evaluate(e=>(e.innerText||'').trim().replace(/\s+/g,' ').slice(0,120),undefined,{timeout:800}).catch(()=>null);
              await target.evaluate(e=>e.style.setProperty('outline','3px solid #d34628','important'),undefined,{timeout:800}).catch(()=>{});
            }
          }
          const reason=err.message.split('\n')[0],expected=step.text??(step.action==='expectURL'?step.value:undefined);
          const detail=expected?'Expected “'+expected+'” · Found '+(actual==null?'no visible match':actual?'“'+actual+'”':'empty text')+' · '+reason:reason;
          failure={step:index+1,action:step.action,selector:step.selector,expected,actual,reason};
          check(false,label,detail,kind);
          skipped=steps.length-index-1;
          break;
        }
      }
      await page.waitForTimeout(250);
      const measurements=await audit(page);
      check(measurements.overflow<=1,'Final horizontal overflow · '+measurements.overflow+' px',hint(measurements.hints.wide,'Inspect wide elements'));
      check(!measurements.missingNames,'Controls with no apparent label · '+measurements.missingNames,hint(measurements.hints.labels,'Add visible or accessible labels'));
      check(!measurements.broken,'Broken images · '+measurements.broken,hint(measurements.hints.images,'Check image sources'));
      check(Boolean(measurements.title.trim()),'Nonempty page title','Provide a descriptive document title');
      const after=await shot(image);
      await page.context().close();
      for(const [label,kinds] of [['Browser errors',['exception','console']],['Failed requests',['http','request']]]){
        const problems=events.filter(e=>kinds.includes(e.kind));
        check(!problems.length,label+' · '+problems.length,problems.map(e=>e.kind+' '+e.message).join(' · '));
      }
      let visual,diff;
      if (baseline && !failure) {
        try {
          const result=await compare(browser,baseline,dir,image,after);
          visual={changed:result.changed,ratio:result.ratio,limit};
          diff=result.diff;
          check(visual.ratio<=limit,'Visual difference · '+(100*visual.ratio).toFixed(3)+'%','Limit '+100*limit+'% · diff-'+image);
        } catch(e) {check(false,'Visual comparison',e.message)}
      }
      const result={name,width,height,checks,image,beforeImage,skipped,failure,events,visual,...measurements};
      const embed=b=>'data:image/png;base64,'+b.toString('base64');
      results.push(result);
      cards.push({...result,before:embed(before),after:embed(after),diff});
    }
    const all=results.flatMap(r=>r.checks);
    const passed=all.filter(c=>c.ok).length,total=all.length;
    const summary=['action','assertion','quality'].map(kind=>{
      const items=all.filter(c=>c.kind===kind);
      const count=kind==='quality'?items.length:views.length*steps.filter(s=>assertion(s)===(kind==='assertion')).length;
      return kind+' '+items.filter(c=>c.ok).length+'/'+count;
    }).join(' · ');
    const md=results.map(r=>'## '+r.name+'\n\n![Before]('+r.beforeImage+')\n\n!['+r.name+']('+r.image+')\n\n'+
      (r.visual?'![Diff](diff-'+r.image+')\n\n':'')+
      r.checks.map(c=>'- ['+(c.ok?'x':' ')+'] '+escape(c.label+(c.detail?' — '+c.detail:'')).replaceAll('\n',' ')).join('\n')+
      '\n\nSkipped steps — '+r.skipped).join('\n\n');
    const report=join(dir,'report.json');
    await writeFile(join(dir,'report.md'),'# Vibe Check · '+summary+'\n\n'+md+'\n');
    await writeFile(join(dir,'report.html'),render(cards,passed,total,summary));
    await writeFile(report,JSON.stringify({passed,total,summary,steps,mask:values.mask,results},null,2));
    console.log(passed+' of '+total+' checks passed · '+summary+' · '+join(dir,'report.html'));
    if (passed===total) return;
    if (!values.repair || attempt===2) {process.exitCode=1;return}
    // 修复入口仅接受操作者明确指定的本地脚本，网页和计划不能指定命令。
    execFileSync(process.execPath,['--',resolve(values.repair),report],{stdio:'inherit',timeout:120000});
  }
});
