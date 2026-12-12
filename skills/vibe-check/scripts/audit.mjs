import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

export function sizes(spec='1280x720,768x1024,390x844') {
  const list=spec.split(',');
  if (list.length>8 || new Set(list).size!==list.length) throw Error('Choose 1–8 distinct sizes');
  return list.map(pair=>{
    const [w,h]=pair.split('x').map(Number);
    if (!/^[1-9]\d{2,3}x[1-9]\d{2,3}$/.test(pair) || w>3840 || h>3840) throw Error('Invalid viewport '+pair);
    return [({'1280x720':'Desktop','768x1024':'Tablet','390x844':'Mobile'})[pair]||'Screen-'+pair,w,h];
  });
}

export function observe(page,events) {
  const record=(kind,message)=>events.push({kind,message:message.slice(0,500)});
  const path=req=>new URL(req.url()).pathname;
  page.on('console',msg=>{if(msg.type()==='error') record('console',msg.text())});
  page.on('pageerror',err=>record('exception',err.message));
  page.on('requestfailed',req=>record('request',req.method()+' '+path(req)+' '+req.failure()?.errorText));
  page.on('response',res=>{if(res.status()>=400) record('http',res.status()+' '+path(res.request()))});
}

export async function compare(browser,baseline,out,image,current) {
  const old=await readFile(join(baseline,image),'base64');
  const page=await browser.newPage();
  try {
    const result=await page.evaluate(async data=>{
      const buffers=await Promise.all(data.map(async encoded=>{
        const img=new Image();
        img.src='data:image/png;base64,'+encoded;
        await img.decode();
        const c=document.createElement('canvas');
        c.width=img.width;c.height=img.height;
        const ctx=c.getContext('2d');
        ctx.drawImage(img,0,0);
        return {c,ctx,pixels:ctx.getImageData(0,0,c.width,c.height)};
      }));
      const [a,b]=buffers;
      const {width,height}=a.c;
      if(width!==b.c.width || height!==b.c.height) throw Error('Viewport mismatch');
      const base=a.pixels.data,now=b.pixels.data;
      let changed=0;
      for(let i=0;i<base.length;i+=4) {
        if (Math.max(Math.abs(base[i]-now[i]),Math.abs(base[i+1]-now[i+1]),Math.abs(base[i+2]-now[i+2]))>16) {
          changed++;
          now[i]=245;now[i+1]=28;now[i+2]=84;
        } else now[i+3]=65;
      }
      b.ctx.putImageData(b.pixels,0,0);
      return {changed,ratio:changed/(width*height),diff:b.c.toDataURL()};
    },[old,current.toString('base64')]);
    await writeFile(join(out,'diff-'+image),Buffer.from(result.diff.split(',')[1],'base64'));
    return result;
  } finally {await page.close()}
}
