// Preview a family without mutating the canvas or the user's saved design.
const byKind=type=>Object.values(L.catalog).filter(v=>v.family===L.catalog[type].family);
const sourceLink=(name,url)=>`<a target="_blank" rel="noopener noreferrer" href="${esc(url)}">${esc(name)} ${icon('external')}</a>`;
const methodLink=(name='模型与依据',hash='infrastructure')=>sourceLink(name,'system-design-research.html#'+hash);
const sourceList=type=>`<ul class="sources">${technology[type].sources.map(([name,url])=>'<li>'+sourceLink(name,url)+'</li>').join('')}</ul>`;
const numbered=(f,v)=>f.options?f.options[v]:pretty(v,5)+(f.unit?' '+f.unit:'');
const chooser=(values,current)=>values.map(([v,label])=>`<option value="${esc(v)}" ${v===current?'selected':''}>${esc(label)}</option>`).join('');
function placementTitle(c,brief=false){
  const ids=getNode(c.id)?.on;
  if(ids?.length>1)return brief?ids.length+' 个主机组':ids.map(id=>hostById(id).name).join('、');
  return c.managed?'供应商托管':c.source?'外部输入':c.h?c.h.name:'每实例独占';
}
function selectionActions(n) {
  const c=analysis.plan.nodes.get(n.id);
  return `<div class="node-tools">
    <button class="plain" data-tech="${n.type}" data-for="${n.id}">${icon('compare')}选型对比</button>
    ${c.source?'':`<button class="plain" data-place="${n.id}" title="${esc(placementTitle(c))}">${icon(c.managed?'cloud':'server')}<span>${esc(c.h?placementTitle(c,true):c.managed?'托管配额':'部署位置')}</span></button>`}
  </div><div class="node-reading">${articleLink(n.type)}</div>`;
}
function decisionBinding(n,key){
  return design.arch&&((n.role==='tsdb'&&n.type==='prometheus'&&['samples','series','interval','days'].includes(key))||
    (design.arch.id==='scale'&&n.role==='api'&&n.type==='service'&&key==='pool'));
}
function tuneFields(n) {
  const values=L.tune(n),fields=L.fields(n),c=analysis.plan.nodes.get(n.id);
  const row=([key,f])=>{
    const linked=decisionBinding(n,key);
    if(linked)return `<div class="field tune-row"><span>${esc(f.name)}</span><b>${pretty(values[key],3)} ${esc(f.unit||'')}</b></div>
      <button class="slim" data-arch="decide">${icon('sliders')}由设计取舍联动</button>${tip(esc(f.note))}`;
    const attrs=`data-tune="${key}" data-for="${n.id}" aria-label="${esc(f.name)}"`;
    const input=f.options?`<select ${attrs}>${chooser(Object.entries(f.options),values[key])}</select>`:
      `<span class="val"><input type="number" min="${f.min}" max="${f.max}" step="${f.integer?'1':'any'}" value="${values[key]}" ${attrs}>${f.unit?'<small>'+f.unit+'</small>':''}</span>`;
    return `<label class="field tune-row"><span>${esc(f.name)}</span>${input}</label>${tip(esc(f.note))}`;
  };
  const common=Object.entries(fields).filter(([k])=>L.common.includes(k));
  const tech=Object.entries(fields).filter(([k])=>!L.common.includes(k));
  const choices=moreFields('choices','选型与行为 · '+tech.length,
    tech.map(row).join('')+`<button class="slim" data-tech="${n.type}" data-for="${n.id}">${icon('book')}查看依据与同类对比</button>`);
  if(!common.length)return choices;
  const reserved=c.slots.map(r=>r.ram),min=Math.min(...reserved),max=Math.max(...reserved);
  return choices+moreFields('usage','实例资源预算',
    tip('单实例静态内存约 '+pretty(min,2)+(min===max?'':'–'+pretty(max,2))+' MiB。仅累计已配置项，零值可能代表尚未测量。')+
    `<button class="slim" data-measure="${n.id}">${icon('sliders')}用实测数据校准</button>`+
    common.map(row).join('')+tip(methodLink('资源计算与实测样本'))+
    `<button class="slim" data-place="${n.id}">${icon('server')}管理部署</button>`);
}
function checkTuning(el){
  const n=getNode(el.dataset.for);
  if(!n||el.type!=='number')return;
  const cfg={...L.tune(n),[el.dataset.tune]:el.valueAsNumber};
  const problem=L.tuningConflict(n,cfg);
  for(const input of fields.querySelectorAll('[data-tune][aria-invalid]')){
    input.removeAttribute('aria-invalid');input.removeAttribute('aria-errormessage');
  }
  $('#tune-error')?.remove();
  if(problem||!el.validity.valid||el.value===''){
    const note=document.createElement('p');
    note.id='tune-error';note.className='form-error';note.setAttribute('role','alert');
    note.textContent=problem?.message||el.getAttribute('aria-label')+' 需填 '+el.min+' 至 '+el.max+(el.step==='1'?' 的整数。':' 的数值。');
    for(const k of problem?.keys||[el.dataset.tune]){
      const input=fields.querySelector('[data-tune="'+k+'"]');
      input.setAttribute('aria-invalid','true');input.setAttribute('aria-errormessage',note.id);
    }
    el.closest('label').after(note);
    return note.textContent;
  }
}
function setTuning(el){
  const {tune:key,for:id}=el.dataset,n=getNode(id),v=el.type==='number'?el.valueAsNumber:el.value;
  if(!n)return;
  const error=checkTuning(el);
  if(error){
    toast(error+' 已还原。',true);
    el.value=L.tune(n)[key];checkTuning(el);return;
  }
  edit(d=>{
    const node=d.nodes.find(x=>x.id===id);
    (node.tune??={})[key]=v;
  },{merge:id+'-decision-'+key});
}
let peekTimer;
function hidePeek(){clearTimeout(peekTimer);$('#tech-peek').hidden=true;}
function peek(target) {
  hidePeek();if(phone.matches||sheet.open)return;
  const type=target.dataset.type||target.dataset.tech;
  peekTimer=setTimeout(()=>{
    if(!target.isConnected||sheet.open||surface!=='map')return;
    const c=L.catalog[type],info=technology[type],el=$('#tech-peek'),box=target.getBoundingClientRect();
    el.innerHTML=`<div class="tech-name">${emblem(type)}<strong>${esc(c.title)}</strong></div>
      <p>${esc(info.purpose)}</p><p>${esc(info.choose)}</p>
      <small>点 ${icon('info')} 查看特性、来源与 ${byKind(type).length-1} 种同类技术</small>`;
    el.hidden=false;
    el.style.left=Math.min(innerWidth-el.offsetWidth-10,$('#palette').getBoundingClientRect().right+6)+'px';
    el.style.top=clamp(box.top-10,10,innerHeight-el.offsetHeight-10)+'px';
  },420);
}
function initSelection(){
  const lib=$('#library');
  for(const evt of ['mouseover','focusin'])lib.addEventListener(evt,e=>{
    const item=e.target.closest('button');if(item&&!item.contains(e.relatedTarget)&&
      (item.dataset.type||item.dataset.tech))peek(item);
  });
  for(const evt of ['mouseout','focusout'])lib.addEventListener(evt,e=>{
    const item=e.target.closest('button');if(item&&!item.contains(e.relatedTarget))hidePeek();
  });
  for(const evt of ['dragstart','pointerdown'])lib.addEventListener(evt,hidePeek);
  $('.palette-scroll').addEventListener('scroll',hidePeek);
  fields.addEventListener('input',e=>{if(e.target.dataset.tune)checkTuning(e.target);});
  fields.addEventListener('change',e=>{if(e.target.dataset.tune)setTuning(e.target);});
}
function historical(left,right){
  if(![left,right].every(v=>v==='mysql'||v==='postgres'))return '';
  const sample=sqlSamples,root='https://github.com/ClickHouse/ClickBench/blob/'+sample.ref+'/';
  const series=a=>a.map(v=>pretty(v,3)).join(' / ');
  return `<section class="history-data"><h3>公开实测 · ClickBench</h3>
    <p>${sample.date}，两者均为 ${sample.machine} 单机、未调优。下表是每条分析查询连续三次的原始秒数。</p>
    ${table(['查询',L.catalog[left].title+' · 秒',L.catalog[right].title+' · 秒'],
      sample.queries.map(v=>['Q'+v.id+' '+v.name,series(v[left]),series(v[right])]))}
    <p>整表计数的首轮和后两轮快慢次序不同。原记录均标记 no-cold，不能把三轮当作冷、热缓存对照。该实验没有测并发交易，数据不参与上方模拟。</p>
    <div class="data-links">${sample.paths.map((v,i)=>sourceLink(['MySQL 记录','PostgreSQL 记录','MySQL 查询','PostgreSQL 查询'][i],root+v)).join('')}</div>
    </section>`;
}
function trialOption(type,kind,key,field,value){
  const attrs=`data-tweak="${key}" data-section="${kind}" data-variant="${type}" title="${esc(field.note||field.name)}" aria-label="${esc(L.catalog[type].title+' · '+field.name)}"`;
  if(field.options)return `<select ${attrs}>${chooser(Object.entries(field.options),value)}</select>`;
  return `<input type="number" ${attrs} min="${field.min}" max="${field.max}" step="${field.integer?1:'any'}" required value="${value}">`;
}
function tweakTable(ns,types,heading){
  const fields=ns.map(n=>L.fields(n)),cfg=ns.map(n=>L.tune(n));
  const keys=[...new Set(fields.flatMap(p=>Object.keys(p)))];
  const rows=keys.map(key=>{
    const f=fields[0][key]||fields[1][key];
    const labels=[...new Set(fields.map(p=>p[key]?.name).filter(Boolean))];
    const notes=[...new Set(fields.map(p=>p[key]?.note).filter(Boolean))];
    const label=esc(labels.join(' / '))+(f.unit?' · '+esc(f.unit):'');
    const help=notes.length?`<details class="knob-help"><summary>${label}</summary>${notes.map(v=>'<p>'+esc(v)+'</p>').join('')}</details>`:label;
    return [help,...fields.map((p,i)=>!p[key]?'—':decisionBinding(ns[i],key)?esc(cfg[i][key])+' · 案例联动':trialOption(types[i],'tune',key,p[key],cfg[i][key]))];
  });
  const costs={copies:'静态实例数',lanes:'并发配置',ms:'基础耗时 / ms',writeMs:'写入 / ms',scan:'扫描比例 / %',write:'写入比例 / %',hit:'命中率 / %',consumers:'消费者',partitions:'分区数',readMB:'单实例 MiB/s'};
  Object.assign(costs,{rows:'扫描行数',rowBytes:'每行读取 / B'});
  const basics=Object.entries(costs).filter(([k])=>ns.some(n=>k in n.p)).map(([k,name])=>{
    const [min,max,step=1]=L.ranges[k];
    return [name,...ns.map(n=>{
      if(!(k in n.p))return '—';
      if(k==='rowBytes'&&n.type==='dynamo')return '按项目大小';
      const h=L.effective(design,n);
      if(k==='copies'&&h&&h.kind!=='server')return h.min+'–'+h.max+' 动态';
      if(k==='lanes'&&(['redis','zset','snowflake'].includes(n.type)||h?.kind==='lambda'))return '1 槽';
      return trialOption(n.type,'p',k,{name,min,max,integer:step===1},n.p[k]);
    })];
  });
  return `<div class="tweak-table">${table(heading,[...basics,...rows])}</div>`;
}
const tweakHint=()=>'<div id="trial-issue" role="alert" class="form-error"></div>';
function trialBase(pair){
  if(pair.id)return design;
  const d=L.reference(pair.left);
  if(design.goals)d.goals={...design.goals};
  return d;
}
function markTrialSettings(pair){
  if(!hintsOn)return;
  const slot=pair.id||'nt',base=trialBase(pair);
  const items=[pair.left,pair.right].flatMap(variant=>{
    const d=L.variantFor(base,slot,variant,pair.changes);
    const report=L.diagnose(d,L.analyze(d),null);
    return (report.byNode.get(slot)||[]).map(v=>({...v,variant}));
  });
  markControls($('#tech-results .tweak-table'),items,(v,el)=>{
    const {tweak,section,variant}=el.dataset;
    return variant===v.variant&&matchesField(v,section==='p'?'part':'tune',slot,tweak);
  });
}
function promptActions(types){
  return `<div class="compare-cta"><button data-topic="params" class="plain">${icon('sliders')}调整两列参数</button>
     <button data-reset-pair class="plain">恢复参数</button></div>`;
}
function scenarioAction(types){
  const choice=L.pairedExercise(...types);
  if(!choice)return '';
  return `<div class="tech-scenario"><strong>对照练习</strong><p>${esc(choice.note)}</p>
    <button class="plain" data-exercise>${icon('play')}${choice.label}</button>
    <small>载入两列练习参数并试跑，保留原设计。</small></div>`;
}
function exerciseSummary(rows){
  const [a,b]=rows;
  if(!techPair.exercise||a.error||b.error)return '';
  const label=esc(L.pairedExercise(a.type,b.type).note);
  const sql=a.type==='mysql'||a.type==='postgres';
  const explanation=sql?'注意每次物理读写要同时满足带宽与 IOPS 预算。页更小可以减少字节数，但若每页耗时已由 IOPS 决定，P95 可能相同。':
    'Kafka 消费确认后仍保留日志。RabbitMQ 确认完成会释放对应消息的空间。实际磁盘还受清理与压缩影响。';
  return `<div class="tech-scenario"><strong>本轮对照练习</strong><p>${label}</p><p>${explanation}</p></div>`;
}
const compareTopics={decision:'选型依据',architect:'架构取舍',oral:'面试追问',params:'参数差异',measure:'性能试跑',references:'资料来源'};
let techPair=null;
function showTechnology(left,id='',right='',topic='decision',practice=false){
  hidePeek();
  const family=byKind(left);
  if(!family.some(t=>t.type===right&&right!==left))right=bestPeer(left);
  const placed=design.nodes.filter(n=>L.familyOf(n)===L.catalog[left].family);
  if(!id&&!modelIssues.length)id=(placed.find(n=>n.type===left&&n.id===selected)||placed.find(n=>n.type===left))?.id||'';
  if(!L.own(compareTopics,topic))topic='decision';
  techPair={left,right,id,topic,changes:{}};
  const preset=practice&&L.pairedExercise(left,right);
  if(preset)Object.assign(techPair,{id:'',changes:preset.changes,topic:'measure',exercise:true});
  openSheet('technology',L.groups[L.catalog[left].family]+' · 技术对比',
    `<div class="compare-head"><div class="tech-header"></div><div class="tech-switch" role="group" aria-label="比较内容"></div></div><div class="tech-body"></div>`,true);
  const redraw=()=>{
    const pair=techPair,types=[pair.left,pair.right];
    $('.tech-header').innerHTML=types.map((type,i)=>{
      const key=i?'right':'left',applied=getNode(pair.id)?.type===type&&!pair.changes[type];
      return `<div class="tech-side">${emblem(type)}
        <select data-compare="${key}" aria-label="${i?'对比技术':'当前技术'}">${chooser(family.map(c=>[c.type,c.title]),type)}</select>
        <button class="plain" data-use="${type}" ${applied?'disabled':''}>${icon(applied?'check':pair.id?'compare':'plus')}${applied?'已选':pair.id?'应用':'添加'}</button>
      </div>`;
    }).join('');
    $('.tech-header').insertAdjacentHTML('beforeend',types.map(t=>`<div class="header-reading">${articleLink(t)}</div>`).join(''));
    $('.tech-switch').innerHTML=Object.entries(compareTopics).map(([key,label])=>`<button class="plain" aria-pressed="${pair.topic===key}" data-topic="${key}">${label}</button>`).join('');
    const duo=(fn)=>`<div class="tech-duo">${types.map(type=>'<div>'+fn(type)+'</div>').join('')}</div>`;
    const body=$('.tech-body');
    if(pair.topic==='decision'){
      const lines={purpose:'解决什么问题',choose:'什么时候选它',model:'访问方式',guarantees:'语义与可靠性',scaling:'扩展方式与限制',ops:'运维与故障',resources:'资源与配额'};
      body.innerHTML=pairAdvice(types)+Object.entries(lines).map(([key,title])=>`<h3>${title}</h3>${duo(type=>esc(technology[type][key]))}`).join('')+
        `<button class="solid try-pair" data-topic="measure">${icon('play')}用相同流量试跑</button>`;
    }else if(pair.topic==='architect'){
      body.innerHTML=compareArchitect(types,duo);
    }else if(pair.topic==='oral'){
      body.innerHTML=compareInterview(types,duo);
    }else if(pair.topic==='references'){
      body.innerHTML=duo(t=>articleLink(t,true)+sourceList(t))+
        `<p>上面是技术文档与参考实现。每种部署的官方约束、模型简化与本机测量见${methodLink()}。</p>
        <h3>面经线索 · 个人回忆，未经雇主核实</h3>${duo(reportSource)}`;
    }else{
      const options=placed.map(n=>[n.id,hintName(n)+(n.name===L.catalog[n.type].title?'':' · '+L.catalog[n.type].title)]);
      body.innerHTML=`<div class="test-choice"><label>试跑位置 <select id="trial-slot" aria-label="试跑位置">
        ${chooser([...options,['','独立样例 · 12 秒']],pair.id)}</select></label>
        <span>${pair.id?(exercise?.note?'沿用笔记实验的当前配置':'沿用当前拓扑、流量和随机种子'):'等间隔 · 500 → 1,500 → 500 RPS'}</span></div><div id="tech-results" aria-live="polite"></div>`;
      const host=$('#tech-results');
      const base=trialBase(pair),slot=pair.id||'nt';
      const ns=types.map(type=>L.variantFor(base,slot,type,pair.changes).nodes.find(v=>v.id===slot));
      const intro=`<p class="comparison-note">试跑保留输入与手动修改的共用参数。两列可以分别调整。${pair.id?'点「应用」后才会替换画布节点。':'点「添加」会把该列作为新组件放到画布上，原节点保持不变。'}${ns.some(n=>getNode(pair.id)?.on?.length&&!n.on?.length)?'有方案无法使用原部署，将转至默认环境。':''}${ns.some(n=>n.type==='sqlite')?'SQLite 样本为特定内存表，请按数据量重测。':''}</p>`;
      if(pair.topic==='params'){
        const heading=['参数',...types.map(type=>L.catalog[type].title)];
        const tip=hintsOn?'<p class="trial-tip">两列分别检查配置。点选标记的参数可查看原因，实际运行表现请用相同流量试跑。</p>':'';
        host.innerHTML=intro+scenarioAction(types)+tweakHint()+tip+tweakTable(ns,types,heading)+`<p>点参数名称展开计算口径。横线表示模型没有相应设置。处理耗时为场景输入，不能用于产品排名。部署策略可能进一步限制实际并发或覆盖实例数。</p>`+
          `<div class="compare-cta"><button class="solid" data-topic="measure">${icon('play')}用相同流量试跑</button><button class="plain" data-reset-pair>恢复参数</button></div>`;
        markTrialSettings(pair);
      }else{
        host.innerHTML='<p>正在用相同流量运行两个方案…</p>';
        runJob('technologies',pair,rows=>{
          if(host.isConnected)host.innerHTML=exerciseSummary(rows)+pairScores(rows)+promptActions(types)+
            (pair.exercise?'':scenarioAction(types))+intro+historical(...types);
        },error=>{if(host.isConnected)host.innerHTML=`<p class="bad">${esc(error)}</p>`+historical(...types);});
      }
    }
    $('#sheet-content').scrollTop=0;sheet.scrollTop=0;
  };
  const root=$('#sheet-content');
  root.onchange=e=>{
    if(sheetKind!=='technology')return;
    const key=e.target.dataset.compare,val=e.target.value;
    if(e.target.dataset.tweak){
      const el=e.target,{variant:type,section,tweak}=el.dataset;
      const next=clone(techPair.changes);
      const entry=next[type]??={};
      (entry[section]??={})[tweak]=el.type==='number'?el.valueAsNumber:val;
      const message=$('#trial-issue');
      try{
        if(!el.checkValidity())throw Error(el.getAttribute('aria-label')+' 请输入 '+el.min+' 到 '+el.max+' 的有效值。');
        const d=trialBase(techPair);
        L.variantFor(d,techPair.id||'nt',type,next);
        techPair.changes=next;techPair.exercise=false;
        markTrialSettings(techPair);
        const button=$('.tech-header [data-use="'+type+'"]');
        if(techPair.id){button.disabled=false;button.innerHTML=icon('check')+'应用';}
        message.textContent='';
      }catch(err){message.textContent=err.message;el.value=techPair.changes[type]?.[section]?.[tweak]??el.defaultValue??el.querySelector('option[selected]')?.value??'';
        message.scrollIntoView({block:'center'});}
      return;
    }
    if(key){
      const other=key==='left'?'right':'left';
      if(val===techPair[other])techPair[other]=techPair[key];
      techPair[key]=val;techPair.changes={};techPair.exercise=false;redraw();$('.tech-header [data-compare="'+key+'"]').focus({preventScroll:true});
    }else if(e.target.id==='trial-slot'){
      techPair.id=val;techPair.changes={};techPair.exercise=false;redraw();
      $('#trial-slot')?.focus({preventScroll:true});
    }
  };
  root.onclick=e=>{
    if(sheetKind!=='technology')return;
    const btn=e.target.closest('button');if(!btn)return;
    const {topic,use}=btn.dataset;
    if(btn.hasAttribute('data-exercise')){
      const exercise=L.pairedExercise(techPair.left,techPair.right);
      if(!exercise)return;
      techPair.changes=exercise.changes;techPair.exercise=true;techPair.topic='measure';redraw();
      $('.tech-switch [data-topic="measure"]').focus({preventScroll:true});return;
    }
    if(btn.hasAttribute('data-reset-pair')){
      techPair.changes={};techPair.exercise=false;redraw();
      $('.tech-switch [data-topic="'+techPair.topic+'"]').focus({preventScroll:true});return;
    }
    if(topic){techPair.topic=topic;redraw();$('.tech-switch [data-topic="'+topic+'"]').focus({preventScroll:true});}
    if(use){
      const old=getNode(techPair.id);
      if(old){
        const next=L.variantFor(design,old.id,use,techPair.changes),n=next.nodes.find(v=>v.id===old.id);
        const moved=old.on?.length&&!n.on?.length;
        const reset=design.edges.some(e=>e.to===old.id&&e.access&&!next.edges.find(a=>a.id===e.id)?.access);
        const changes=[moved?'改用默认环境':'',old.role&&!n.role?'需重新指定业务职责':'',reset?'已移除不支持的读写设置':''].filter(Boolean);
        if(change(next,{selection:old.id,pane:'node'})){
          closeSheet();openNode(old.id);
          toast('已更换为 '+L.catalog[use].title+(changes.length?'。'+changes.join('，'):'')+'，可撤销。');
        }
      }else{
        // The independent reference can carry shared values that differ
        // from this product's defaults, especially the entrance rate.
        const trial=L.variantFor(L.reference(techPair.left),'nt',use,techPair.changes);
        const chosen=trial.nodes.find(v=>v.id==='nt');
        closeSheet();changeSurface('map');addComponent(use,null,null,null,chosen);
      }
    }
  };
  redraw();
}
function pairScores(rows){
  const calc=fn=>rows.map(row=>row.error?'—':fn(row));
  const headings=['同输入模拟',...rows.map(r=>L.catalog[r.type].title)];
  const family=L.catalog[rows[0].type].family;
  const limits=rows.find(r=>r.scores)?.scores;
  const results=[
    ...(hintsOn&&limits?[['入口目标',...calc(v=>v.sent?(
      v.scores.every(s=>s.pass)?'三项达标':v.scores.filter(s=>!s.pass).map(s=>s.name).join('、')+' 未达标'):'没有输入')]]:[]),
    ...(rows.some(r=>r.resetIO)?[['连线操作',...calc(v=>v.resetIO?v.resetIO+' 条需重设':'保留')]]:[]),
    ...(rows.some(r=>r.arch)?[
      ['业务职责',...calc(v=>v.arch.compatible?'保留':'不兼容，需重新分配')],
      ...(hintsOn?[['案例验收',...calc(v=>v.arch.passed?'本轮通过':esc(v.arch.failed.slice(0,2).join('、')))]]:[]),
      ['主业务按时交付',...calc(v=>percent(v.arch.ratio,2))],
      ['主业务交付 P95',...calc(v=>laneTime(v.arch.p95))],
      [rows.find(r=>r.arch).arch.basis+'资源点',...calc(v=>pretty(v.arch.unit,2))]
    ]:[]),
    ['发出 / 成功',...calc(v=>pretty(v.sent)+' / '+pretty(v.ok))],
    ['入口成功吞吐 / RPS',...calc(v=>pretty(v.throughput))],
    ['入口 P95',...calc(v=>timeText(v.p95))],
    ['失败或未完成',...calc(v=>percent(v.loss,2))],
    ['按时成功',...calc(v=>v.timely==null?'—':percent(v.timely,2))],
    ['理想上限 / RPS',...calc(v=>pretty(v.cap))],
    ...(hintsOn?[['限制因素',...calc(v=>esc(v.blocking))]]:[]),
    ['此处到达 / 本地失败',...calc(v=>pretty(v.arrived)+' / '+pretty(v.dropped))],
    ['单实例内存峰值（含常驻）',...calc(v=>v.mem?pretty(v.mem,3)+' MiB':'—')]
  ];
  if(rows.some(r=>r.detached))results.push(['原部署',...calc(v=>v.detached?'不兼容，使用默认环境':'沿用')]);
  if(rows.some(r=>r.forwarded!=null))results.push(['本段发往下游 / 次',...calc(v=>v.forwarded==null?'—':pretty(v.forwarded))]);
  if(family==='cache')results.push(['实际命中 / 次',...calc(v=>pretty(v.hits))]);
  if(family==='db')results.push(['点查 / 扫描 / 写入',...calc(v=>[v.reads,v.scans,v.writes].map(n=>pretty(n)).join(' / '))]);
  if(family==='stream')results.push(['向下游输出',...calc(v=>v.t.emit==='count'&&v.p.windowMs?'窗口计数':'逐条转发')],
    ['过滤 / 窗口汇总',...calc(v=>pretty(v.filtered)+' / '+pretty(v.summaries))]);
  if(family==='broker')results.push(['本段返回时机',...calc(v=>v.p.early?'入队后返回':'等消费完成')],
    ['入队 / 消费确认',...calc(v=>pretty(v.published)+' / '+pretty(v.acked))],
    ['重试 / 耗尽',...calc(v=>pretty(v.retried)+' / '+pretty(v.exhausted))]);
  if(rows.some(r=>r.peakBuffer))results.push(['未确认峰值',...calc(v=>pretty(v.peakBuffer))],['后台损失与积压',...calc(v=>percent(v.background,2))]);
  const machine=fn=>calc(v=>v.source||v.hosting==='managed'?'—':fn(v));
  if(rows.some(v=>!v.source&&v.hosting!=='managed')){
    results.push(['在线峰值 / 承载主机',...machine(v=>v.peak+' 实例 / '+(['lambda','run'].includes(v.hosting)?'托管':v.hosts+' 台'))],
      ['组件 CPU 时间',...machine(v=>timeText(v.cpuMs))],
      ['组件等待 CPU',...machine(v=>timeText(v.cpuWait))],
      ['组件磁盘读写提交量',...machine(v=>mib(v.diskMiB))],
      ['所在主机磁盘忙碌峰值',...machine(v=>percent(v.ioPeak*100,2))],
      ['所在主机期末占用空间',...machine(v=>mib(v.volume))]);
  }
  if(rows.some(v=>v.knownCost!=null))results.push(['系统已知成本',...calc(v=>v.knownCost==null?'未定价':'¥'+pretty(v.knownCost,5)+(v.partial?' · 部分':''))]);
  const notices=rows.map(v=>v.error||(hintsOn?v.issues.slice(0,3).join('、'):''));
  const targets=limits?'入口目标为 P95 ≤ '+timeText(limits[0].target)+'，成功 ≥ '+pretty(limits[1].target,3)+'%，在该时限内成功 ≥ '+pretty(limits[2].target,3)+'%。':'';
  const caveat={broker:'入队即返回时，入口成功只代表已受理。请另查消费确认、耗尽和积压。',
    edge:'分流、鉴权、限流和维持连接承担不同职责。先解释哪些请求应该被拒绝，再看成功比例。',
    app:'先核对谁接手任务、何时可以返回和重试能否重复执行。相同的耗时假设不代表两种实现做了同样的事。',
    stream:'过滤也算入口成功。比较窗口计数与逐条转发时，先核对下游需要的是汇总还是明细。',
    search:'不同查询会返回不同内容。先核对查询语义、召回质量和数据新鲜度。',
    cache:'命中减少了回源。命中内容是否仍然有效，需要另外验证。',
    db:'点查、扫描和写入按模型计数。入口达标后还要核对事务、持久化和副本读取约束。',
    store:'先确认两列执行相同操作、传输相同字节，再核对冗余与恢复能力。',
    source:'请先统一每次输入承载的记录数和字节数。相同请求数可以代表不同业务量。'}[family];
  const pair=pairings.find(p=>rows.some(r=>r.type===p[0])&&rows.some(r=>r.type===p[1]));
  return `<p>两列均为教学模拟。${targets}</p>`+
    table(headings,results)+(rows.some(v=>v.hosts)?'<p class="tip">组件读写量与 CPU 时间跨实例累计。主机占用包含其他同机组件，空间在观察结束时统计。自动独占会根据配置估算规格，公平比较时可先绑定相同主机。</p>':'')+
    notices.map((notice,i)=>notice?`<p class="tech-alert">${esc(headings[i+1])} · ${esc(notice)}</p>`:'').join('')+
    (caveat?`<p class="tip">${caveat}</p>`:'')+
    (pair?`<details class="tech-scenario pair-reply"><summary>${esc(pair[2])}</summary><p>${esc(pair[3])}</p>
      <button class="plain" data-topic="architect">${icon('book')}核对架构取舍</button></details>`:'')+
    (rows.every(r=>!r.error)&&rows[0].p95===rows[1].p95&&rows[0].loss===rows[1].loss?
    '<p>本轮入口 P95 和失败及未完成比例相同。再看内存、磁盘读写量和后台积压，两个方案的资源开销仍可能不同。</p>':'');
}
