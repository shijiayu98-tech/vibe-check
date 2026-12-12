// 只从明确的意图生成操作。复杂流程交给宿主 Agent 根据源码编写。
export async function generate(page,goal) {
  const cn=/[\u4e00-\u9fff]/.test(goal);
  const quotes=[];
  const intent=goal.replace(/["“「‘]([^"”」’]+)["”」’]/g,(_,value)=>{quotes.push(value);return ' '});
  const caption=(zh,en)=>cn?zh:en;
  const reload=/刷新|重载|reload|refresh/i.test(intent);
  const steps=[];
  const add=(action,selector,label,props={})=>steps.push({action,selector,caption:label,...props});
  const refresh=()=>{if(reload) steps.push({action:'reload',caption:caption('刷新页面','Refresh the page')})};
  const explain='Provide an explicit plan for this goal. Use a unique target and a verifiable result.';
  if (/点击|单击|\bclick\b/i.test(intent) && quotes.length===2) {
    const control=page.getByText(quotes[0],{exact:true});
    if (await control.count()!==1 || !await control.evaluate(e=>!!e.closest('button,a,[role="button"],[role="tab"]'))) throw Error(explain);
    if (await page.getByText(quotes[1],{exact:true}).count()) throw Error('Expected result is already present. Use an explicit selector.');
    const status='[role=status],output,[aria-live=polite]';
    const result=await page.locator(status).count()===1?status:'text='+JSON.stringify(quotes[1]);
    add('click','text='+JSON.stringify(quotes[0]),quotes[0]);
    refresh();
    add('expect',result,quotes[1],{text:quotes[1]});
  } else if (/添加|新增|新建|创建|\b(add|create)\b/i.test(intent) && quotes.length===1) {
    if (/删除|移除|取消|编辑|修改|\b(delete|remove|edit|undo)\b/i.test(intent)) throw Error(explain);
    const complete=/勾选|标记.{0,4}完成|\b(complete|mark .{0,12}done)\b/i.test(intent);
    const forms=await page.evaluate(()=>{
      const selector=el=>el.id?'#'+CSS.escape(el.id):el.tagName.toLowerCase();
      return [...document.forms].flatMap((form,i)=>{
        const fields=[...form.querySelectorAll('input:not([type]),input[type=text],textarea')].filter(e=>e.getClientRects().length&&!e.disabled);
        const buttons=[...form.querySelectorAll('button,input[type=submit]')].filter(e=>e.getClientRects().length&&!e.disabled&&/add|create|新建|添加|新增|创建/i.test(e.innerText||e.value||e.ariaLabel));
        if(fields.length!==1||buttons.length!==1) return [];
        const prefix=form.id?selector(form):'form >> nth='+i;
        const path=el=>prefix+' >> '+selector(el)+' >> nth='+[...form.querySelectorAll(selector(el))].indexOf(el);
        return [{field:path(fields[0]),button:path(buttons[0])}];
      });
    });
    if(forms.length!==1 || await page.getByText(quotes[0],{exact:true}).count()) throw Error(explain);
    const [{field,button}]=forms;
    add('fill',field,caption('输入内容','Enter the new item'),{value:quotes[0]});
    add('click',button,caption('添加记录','Add the item'));
    const text=JSON.stringify(quotes[0]);
    if (complete) {
      const row='li:has-text('+text+') ';
      if (!await page.locator('li button[aria-pressed],li input[type=checkbox]').count()) throw Error(explain);
      const checked=row+':is(button[aria-pressed=true],input[type=checkbox]:checked)';
      add('expect','text='+text,caption('确认新增任务','Check the new task'),{text:quotes[0]});
      add('click',row+':is(button[aria-pressed=false],input[type=checkbox]:not(:checked))',caption('勾选任务','Mark it complete'));
      if(reload) add('expectVisible',checked,caption('任务已完成','Task completed'));
      refresh();
      add('expectVisible',checked,caption('确认完成状态','Verify completion'));
    } else {
      refresh();
      add('expect','text='+text,caption('确认结果','Confirm the result'),{text:quotes[0]});
    }
  } else if (/检查页面|浏览页面|展示页面|\b(inspect|tour) (the )?page\b/i.test(intent) && !quotes.length) {
    const headings=await page.locator('h1:visible,h2:visible').allInnerTexts();
    for (const title of headings.slice(0,5)) {
      if (!title.trim() || await page.getByText(title,{exact:true}).count()!==1) continue;
      const sel='text='+JSON.stringify(title);
      add('scroll',sel,title,{zoom:1.12});
      add('expect',sel,title,{text:title});
    }
  }
  if (!steps.length) throw Error(explain);
  return steps;
}
