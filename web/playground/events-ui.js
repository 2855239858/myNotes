// Canvas and table use the same event objects and editing history.
const E=L.Events;
function eventPreset(from,to,id){
  const ref=currentSpec()?.triggers.find(e=>e.from===getNode(from)?.role&&e.to===getNode(to)?.role);
  return ref&&Arch.triggerFor(design,ref,id,from,to);
}
function signalLinks(){
  return (design.triggers||[]).map(e=>{
    const from=getNode(e.from),to=getNode(e.to),a=port(from,true),b=port(to,false),vertical=phone.matches;
    const parallel=[...design.edges,...design.triggers].filter(v=>v.from===e.from&&v.to===e.to);
    const shift=parallel.indexOf(e),offset=shift?(shift%2?-1:1)*Math.min(40,Math.ceil(shift/2)*24):0;
    if(vertical){a.x+=offset;b.x+=offset;b.y-=5;}
    else{a.y+=offset;b.y+=offset;b.x-=5;}
    const {path,center:c}=architectureEdge(a,b,e);
    const title=esc('事件 · '+from.name+' → '+to.name+' · '+(e.label?e.label+' · ':'')+E.describe(e)+'，点选编辑');
    const word=e.enabled?e.label||E.metrics[e.metric].split(/[（ ·]/)[0]:'已暂停';
    const label=[...word].length>6?[...word].slice(0,5).join('')+'…':word;
    const w=18+[...label].length*11.5;
    const arrow=vertical?'M'+(b.x-4)+' '+(b.y-6)+'l4 6 4-6':'M'+(b.x-6)+' '+(b.y-4)+'l6 4-6 4';
    return `<g class="wire arch-signal${e.enabled?'':' paused'}" role="button" tabindex="0" data-trigger="${e.id}" data-edge="${e.id}" aria-label="${title}">
      <title>${title}</title><path class="wire-hit" d="${path}"/><path class="road" d="${path}"/>
      <path class="arrowhead" d="${arrow}"/>
      <g transform="translate(${c.x},${c.y})" class="edge-word"><rect x="${-w/2}" y="-10" width="${w}" height="20" rx="6"/>
        <text y="4" text-anchor="middle">${esc(label)}</text></g></g>`;
  }).join('');
}
function addEventSource(pos){
  const r=currentSpec()?.lanes.find(l=>l.triggered&&!design.nodes.some(n=>n.role===l.key));
  if(r)return addComponent(currentSpec().roles[r.key].type,pos,null,null,null,r.key);
  addComponent('event',pos,null,null,{name:'事件输入',clock:E.clock(),p:{rps:1}});
}
function eventTools(){
  const missing=currentSpec()?.lanes.find(l=>l.triggered&&!design.nodes.some(n=>n.role===l.key));
  return `<div class="builder-tools">
    <button type="button" data-action="assembly">${icon('layout')}${design.arch?'案例组件':'从零搭建'}</button>
    <button type="button" data-arch-wire="open">${icon('connect')}连接表</button>
    <button type="button" data-action="event-source" draggable="true" title="点按或拖入只接收事件的输入节点">${icon('bolt')}事件输入${missing?' · '+esc(missing.name):''}${icon('plus')}</button>
  </div>`;
}
function eventConnections(n){
  const inbound=(design.triggers||[]).filter(e=>e.to===n.id);
  const links=(design.triggers||[]).filter(e=>e.from===n.id||e.to===n.id);
  const items=links.map(e=>`<button class="plain row-link" data-event-open="${e.id}" title="${esc(E.describe(e))}">${icon('bolt')}
    <span>${e.enabled?'':'暂停 · '}${esc(e.to===n.id?'来自 '+getNode(e.from).name:'触发 '+getNode(e.to).name)}</span>${icon('next')}</button>`).join('');
  const hint=n.clock?.mode==='event'&&!inbound.some(e=>e.enabled)?
    tip('等待触发。请选择发出事件的组件，再用「事件」连到这里。'):'';
  return `<div class="event-links">${items}${hint}
    <button type="button" class="plain event-add" data-action="event-link">${icon('bolt')}从这里触发事件${icon('plus')}</button></div>`;
}
function eventRows(editable=false){
  if(!design.triggers?.length)return '';
  return `<h3>事件派发 · ${design.triggers.length}</h3><div class="event-list">${design.triggers.map(e=>{
    const r=result?.events?.[e.id];
    return `<div><button type="button" class="plain" data-${editable?'wire-detail':'event-open'}="${e.id}">
      ${icon('bolt')}<span><b>${esc(getNode(e.from).name)} → ${esc(getNode(e.to).name)}</b>
      <small>${esc(E.describe(e))}</small>
      ${r?`<small>派发 ${pretty(r.dispatched)} · 确认 ${pretty(r.succeeded)} · 失败 ${pretty(r.failed)} · 未完成 ${pretty(r.open)} · 截断 ${pretty(r.expired+r.limited)}${r.unclosed?' · 未结窗 '+r.unclosed:''}</small>`:''}</span></button>
      ${editable?`<button type="button" class="plain" data-wire-drop="${e.id}" aria-label="断开事件线 ${esc(getNode(e.from).name)} 到 ${esc(getNode(e.to).name)}">${icon('trash')}</button>`:''}</div>`;
  }).join('')}</div>`;
}
function eventOverrides(e){
  const defaults=eventPreset(e.from,e.to,e.id);
  const names={afterMs:'起始时刻',holdMs:'持续时间',delayMs:'分组等待',copies:'派发数量',windowMs:'窗口长度'};
  return Object.keys(defaults?.sync||{}).filter(k=>!L.own(e.sync||{},k)).map(k=>
    names[k]+' '+(k==='copies'?e[k]+' 次':E.seconds(e[k])));
}
function eventOverrideNotice(e){
  const text=eventOverrides(e).join('、');
  return text?`<div class="event-overridden">
    <b>手动设置优先</b><p>${esc(text)}。这些值不会随「设计取舍」或试算变化。</p>
    <button class="plain" data-event-reset>恢复案例条件</button></div>`:'';
}
function decisionOverrides(){
  const rows=(design.triggers||[]).map(e=>{
    const text=eventOverrides(e).join('、');
    return text?`<button type="button" class="plain" data-event-open="${e.id}">${icon('bolt')}${esc(getNode(e.from).name+' → '+getNode(e.to).name+' · '+text)}${icon('next')}</button>`:'';
  }).join('');
  return rows?`<div class="event-overridden"><b>部分参数由事件线单独控制</b>
    <p>以下手动值在试算和应用时优先。点击事件线，选择「恢复案例条件」即可重新跟随方案。</p>${rows}</div>`:'';
}
function eventSummary(e){
  const r=result?.events?.[e.id];
  const problem=E.problem(e,new Map(design.nodes.map(n=>[n.id,n])));
  if(problem)return tip('事件线已暂停。'+esc(problem)+'。请修改条件或更换技术后启用。');
  if(!e.enabled)return tip('这条事件线已暂停。重新启用后才会观察上游。');
  if(!r)return tip(modelIssues.length?'接好输入和下游后运行，查看命中与派发记录。':'正在等待本轮结果…');
  const items=[['观察',r.observed],[E.windowed(e.metric)?'命中窗口':'命中',r.matched],['派发',r.dispatched],['确认',r.succeeded]];
  const reasons=[[r.failed,'派发后失败'],[r.open,'等待确认'],[r.unclosed,'个窗口未结束'],[r.expired,'超出排空时间'],[r.limited,'超过派发或代数上限'],
    [r.cancelled,'等待中恢复'],[r.blocked,'时段或前置条件未满足'],[r.suppressed,'重复或冷却中']];
  const cause=!r.observed&&!E.windowed(e.metric)?'上游没有可观察的结果，请检查连线与来源。':
    r.limited?'达到保护限额，部分事件未派发。':r.expired?'观察结束，等待中的事件被截断。':
    r.dispatched?'':!r.matched?'尚未命中，请核对指标、来源、前置和时段。':
    !e.copies?'派发数量为 0，该组已静默。':!r.fired?'未达到持续时间或最少次数。':'请检查等待和取消条件。';
  return `<div class="event-counts">${items.map(([label,n])=>`<span>${label}<b>${pretty(n)}</b></span>`).join('')}</div>
    ${hintsOn&&cause?tip(cause):''}
    ${reasons.some(([n])=>n)?tip(reasons.filter(([n])=>n).map(([n,label])=>label+' '+pretty(n)).join(' · ')):''}
    ${r.lastValue!=null?tip('最后观测值 '+pretty(r.lastValue,3)):''}
    ${r.history.length?`<details class="event-history"><summary>事件记录 · ${pretty(r.fired)} 次触发</summary>
      ${r.history.map(h=>`<div><time>${pretty(h.at/1000,4)} s</time><span>${h.action}${h.n!==1?' × '+pretty(h.n):''}</span></div>`).join('')}
      <small>最多保留前 13 条及末条。确认按调用返回统计，队列提前确认后的消费结果另计。</small></details>`:''}`;
}
function refreshEvents(){
  const target=$('#event-run'),edge=getTrigger(selected);
  if(target&&edge){
    target.innerHTML=eventSummary(edge);
    $('#event-rule-text').textContent=E.describe(edge);
    $('#event-sync').innerHTML=eventOverrideNotice(edge);
    const cost=$('#event-cost-preview');
    if(cost)cost.textContent=windowCostPreview(edge);
  }
}
const editorNumber=(attr,k,label,value,lo,hi,unit='',decimal=false)=>`<label class="field"><span>${label}</span><span class="val">
  <input type="number" required data-${attr}="${k}" aria-label="${label}" value="${value}" min="${lo}" max="${hi}" step="${decimal?'any':1}">
  ${unit?`<small>${unit}</small>`:''}</span></label>`;
function windowCostPreview(e){
  if(!e.enabled)return '事件线已暂停，窗口不会增加处理开销。';
  if(!E.windowed(e.metric)&&e.mode!=='window')return '当前条件不按窗口计算，联动暂停。';
  return '基准耗时 ÷ 窗口秒数。每次处理另加 '+pretty(E.windowCost(e),5)+' ms。';
}
function eventFields(e){
  const from=getNode(e.from),to=getNode(e.to),watch=getNode(e.watch);
  const choices=(n,w=false)=>Object.fromEntries(Object.entries(E.metrics).filter(([k])=>E.available(n,k,w)));
  const sources=Object.fromEntries(design.nodes.filter(L.isSource).map(n=>[n.id,n.name]));
  const nodes=Object.fromEntries(design.nodes.map(n=>[n.id,n.name]));
  const select=(k,label,opts)=>`<label class="field"><span>${label}</span><select aria-label="${label}" data-event-field="${k}">${chooser([...(L.own(opts,e[k])?[]:[[e[k],'不兼容 · '+(E.metrics[e[k]]||e[k])]]),...Object.entries(opts)],e[k])}</select></label>`;
  const num=(k,label,unit='')=>{
    const [min,max,decimal]=E.bounded[k];
    return editorNumber('event-field',k,label,e[k],min,max,unit,decimal);
  };
  const toggle=(k,label)=>`<label class="toggle-line"><input type="checkbox" data-event-field="${k}" ${e[k]?'checked':''}>${label}</label>`;
  const grouped=E.windowed(e.metric)||e.mode==='window';
  const preset=eventPreset(e.from,e.to,e.id);
  const suffix=['errors','occupancy'].includes(e.metric)?'%':e.metric==='rate'?'/s':e.metric==='size'?'KiB':e.metric==='latency'?'ms':'';
  const about={
    occupancy:'按请求抵达前的在用执行槽 ÷ 可用执行槽计算。没有可用执行槽时请观察可用性事件。',
    unavailable:'只有从可接收转为不可接收才触发。建议连接独立的事件输入，离线主机自身的直连网卡也可能不可用。',
    restored:'从不可接收恢复到可接收时触发一次。可用它启动积压核对或补偿任务。',
    success:'等当前组件返回成功。提前确认的队列可以在消费者完成前返回。',
    failure:'包含排队拒绝、处理错误、超时和同步下游失败。断网未抵达的调用不计入接收端。',
    processed:'只看本地处理完成，不等待下游。队列持久接收请改选「消息已入队」。',
    published:'消息成功进入缓冲才计数。缓冲已满或保留失败不会触发。',
    silent:'每个完整窗口检查一次。窗口内没有成功返回即命中，停发后不再开启新的空窗口。',
    latency:'从抵达到返回，包含本地排队和同步下游等待，失败调用也在内。',
    errors:'失败次数除以该窗口全部返回次数。完全没有返回时不计失败率。',
    rate:'按窗口内的成功返回数除以窗口秒数，计入空窗口。'
  };
  return `<div class="component-head event-head"><span class="emblem violet">${icon('bolt')}</span>
    <div><h3>事件触发</h3><small>${esc(from.name)} → ${esc(to.name)}</small></div>
    <button class="plain" data-action="remove" aria-label="删除事件线" title="删除事件线">${icon('trash')}</button></div>
    <section class="event-run"><p id="event-rule-text">${esc(E.describe(e))}</p>
      <div id="event-run" aria-live="polite">${eventSummary(e)}</div><div id="event-sync">${eventOverrideNotice(e)}</div></section>`+
    section('触发条件',toggle('enabled','启用这条事件线')+
      select('metric','观察指标',choices(from))+
      (E.numeric(e.metric)?select('compare','比较方式',E.comparisons)+num('threshold','阈值',suffix):'')+
      (about[e.metric]?tip(about[e.metric]):'')+
      (['unavailable','restored'].includes(e.metric)?'':select('origin','来源过滤',{'':'任意输入',...sources}))+
      select('mode','触发方式',E.modes)+
      (grouped?num('windowMs','窗口长度','ms')+tip('按模拟零点划分窗口。普通指标在非空窗口结束时合并派发一次。'):'')+
      num('count',e.mode==='window'&&!E.windowed(e.metric)?'窗口最少命中':'连续命中次数','次')+
      num('holdMs','持续时间','ms')+
      tip('只在观察时判断。持续时间按输入发起时刻或窗口边界计算。首次满足后若观测到相反结果，将重新计时。'))+
    section('派发行为',num('delayMs','分组等待','ms')+num('copies','每次派发数量','次')+num('cooldownMs','冷却时间','ms')+
      toggle('cancel','等待期间条件恢复则取消')+
      tip('0 次表示静默。派发是新的独立调用，计入总请求和资源消耗，不延长原请求的等待。'))+
    moreFields('guard','前置观察与时段',
      select('watch','前置组件',{'':'无',...nodes})+(watch?
      select('watchMetric','前置条件',choices(watch,true))+(['unavailable','restored'].includes(e.watchMetric)?'':select('watchOrigin','前置来源',{'':'任意输入',...sources}))+
      num('ageMs','前置有效期','ms')+tip('先等前置结果完成。此后发起的输入才能触发。0 表示本轮持续有效。'):'')+
      num('afterMs','起始时刻','ms')+num('untilMs','结束时刻','ms')+
      tip('以模拟开始为零点，按输入发起时刻筛选。结束填 0 表示不限。前置观察也使用这个时段。'),!!e.watch||!!e.afterMs)+
    (grouped||e.windowNode?moreFields('window-cost','窗口与处理开销',
      select('windowNode','联动组件',{'':'不联动',...Object.fromEntries(design.nodes.filter(n=>!L.isSource(n)).map(n=>[n.id,n.name]))})+
      (e.windowNode?num('windowCpu','1 秒窗口基准','ms')+
        `<p class="tip" id="event-cost-preview">${esc(windowCostPreview(e))}</p>`+
        tip('教学假设。窗口越短，每次维护的开销越高。应用于所选组件的所有调用，多条线会累加。'):
        tip('可选。用来模拟频繁保存快照等额外开销。')),!!e.windowNode):'')+
    moreFields('event-limits','重复与反馈保护',
      (E.windowed(e.metric)?'':toggle('unique','同一笔输入只计首次命中'))+
      num('maxDepth','最多派生代数','代')+num('maxEvents','本线派发上限','次')+
      tip('一次事件派发增加一代，普通调用不增加。每轮所有事件线合计上限 300,000 次。回路请优先用来源过滤。'))+
    moreFields('event-endpoints','两端、名称与载荷',
      `<label class="field text-input"><span>线名称</span><input data-event-field="label" maxlength="48" type="text" aria-label="线名称" value="${esc(e.label)}"></label>`+
      select('from','触发方',nodes)+select('to','接收方',nodes)+
      num('kb','载荷覆盖','KiB')+
      (e.access==='read'&&to.type==='prometheus'&&to.extraLoad?.read?
        editorNumber('event-field','readMs','查询工作量',e.readMs??to.extraLoad.read[from.id]??to.extraLoad.read.default,0,3600000,'ms',true):'')+
      (L.isSource(to)?tip('填 0 使用事件输入的载荷大小。事件输入负责新请求，实际传输由其下游连线计算。'):
      num('mbps','可用带宽','Mbit/s')+tip('直接派发经过网络。0 KiB 沿用触发方的输出大小，未指定时用 1 KiB。')+
      (e.access||Arch.supportsAccess(to,'read')?select('access','访问操作',{'':'按组件配置',...(Arch.supportsAccess(to,'read')?{read:'读取',write:'写入'}:{}),...(L.familyOf(to)==='db'?{scan:'全表扫描'}:{})}):'')))+
    `<div class="event-footer">${preset?'<button type="button" data-event-reset>恢复案例条件</button>':''}
      <button type="button" data-arch-wire="${from.id}">连接表</button>
      <a target="_blank" rel="noopener" href="system-design-research.html#event-method">触发规则说明 ${icon('external')}</a></div>`;
}
function changeEventInput(el){
  const key=el.dataset.eventField,id=selected,prev=getTrigger(id);
  if(!prev||!L.own(prev,key)&&key!=='readMs')return;
  if(!el.checkValidity()){el.reportValidity();return;}
  const value=el.type==='number'?el.valueAsNumber:el.type==='checkbox'?el.checked:el.value;
  if(value===prev[key])return;
  const mutate=d=>{
    const e=d.triggers.find(t=>t.id===id);
    e[key]=value;
    if(key==='from'||key==='to'){
      if(!E.available(getNode(e.from),e.metric))e.metric='success';
      if(!Arch.supportsAccess(getNode(e.to),e.access))e.access='';
      delete e.sync;
    }
    if(key==='watch'){
      if(!value){e.watchOrigin='';e.watchMetric='success';}
      else if(!E.available(getNode(value),e.watchMetric,true))e.watchMetric='success';
    }
    if(key==='metric'&&E.windowed(value))e.unique=false;
    if(['unavailable','restored'].includes(value)){
      if(key==='metric')e.origin='';
      if(key==='watchMetric')e.watchOrigin='';
    }
    if(key==='access'||key==='from'||key==='to')delete e.readMs;
  };
  const keep=el.type==='number'||el.type==='text';
  if(edit(mutate,{merge:'event/'+id+'/'+key,skipFields:keep})){
    if(keep){refreshEvents();return;}
    const next=fields.querySelector('[data-event-field="'+key+'"]');
    if(el===document.activeElement||el.tagName==='SELECT'||el.type==='checkbox')next?.focus({preventScroll:true});
  }
}
function workloadFields(n){
  const w=n.extraLoad||{},io=w.io,db=L.familyOf(n)==='db',store=L.familyOf(n)==='store',broker=L.isBroker(n);
  const field=(k,label,unit,hi=1e9,initial=w[k]||0)=>editorNumber('work-field',k,label,initial,0,hi,unit,true);
  const options=db?{write:'写入',read:'读取',scan:'扫描'}:store?{put:'存入',get:'取回'}:broker?{publish:'发布'}:
    Arch.supportsAccess(n,'write')?{write:'写入',read:'读取'}:{read:'处理'};
  return moreFields('work','业务附加开销',tip('叠加在组件本身的处理成本之上。常驻与磁盘按每个副本预留。')+
    field('cpu','每次处理','ms',3600000,w.baseCpu??w.cpu??0)+
    (design.triggers||[]).filter(e=>e.windowNode===n.id).map(e=>
      `<button class="slim" type="button" data-event-open="${e.id}">窗口另加 ${pretty(E.windowCost(e),5)} ms · ${esc(e.label||getNode(e.from).name)} ${icon('next')}</button>`).join('')+
    field('ram','常驻内存','MiB')+field('volume','磁盘占用','MiB',1e12)+
    (n.type==='prometheus'?field('readMs','默认查询工作量','ms',3600000,w.read?.default??0)+
      tip('按读路径计费时替代写入样本开销。每条查询连线可单独覆盖。'):'')+
    `<label class="field"><span>额外 I/O</span><select aria-label="额外 I/O" data-work-field="when">${chooser(Object.entries(options),io?.when)}</select></label>`+
    field('ops','额外磁盘操作','次',1e9,io?.ops||0)+field('bytes','额外传输','B',1e9,io?.bytes||0)+
    (n.work?'<button class="slim" type="button" data-work-reset>恢复默认开销</button>':'')+
    (n.role?tip('手动改过的字段独立于案例取舍。正式评审保留统一成本下限。'):''));
}
function readWorkField(e,n){
  if(e.access!=='read'||n.type!=='prometheus'||!n.extraLoad?.read)return '';
  const read=n.extraLoad.read;
  return section('读取开销',editorNumber('work-field','readMs','查询工作量',read[e.from]??read.default,0,3600000,'ms',true)+
    (e.readMs==null?'':'<button class="slim" type="button" data-work-reset>沿用组件设置</button>'));
}
function changeWorkInput(el){
  const key=el.dataset.workField,id=selected;
  if(!el.checkValidity()){el.reportValidity();return;}
  const value=el.type==='number'?el.valueAsNumber:el.value;
  edit(d=>{
    const n=d.nodes.find(n=>n.id===id);
    if(!n){d.edges.find(e=>e.id===id).readMs=value;return;}
    const work=n.work??={};
    if(['when','ops','bytes'].includes(key)){
      const io=work.io??={when:fields.querySelector('[data-work-field=when]').value,ops:0,bytes:0,...getNode(id).extraLoad?.io};
      io[key]=value;
    }else work[key]=value;
  },{merge:'work/'+id+'/'+key});
}
function initEvents(){
  fields.addEventListener('change',e=>{
    const el=e.target;
    if(el.dataset.eventField)changeEventInput(el);
    if(el.dataset.workField)changeWorkInput(el);
  });
  document.addEventListener('click',ev=>{
    const btn=ev.target.closest('button');
    if(!btn||btn.disabled)return;
    const x=btn.dataset;
    if(x.eventOpen){
      const link=getTrigger(x.eventOpen);
      if(!link)return;
      closeSheet();changeSurface('map');
      if(flowFocus&&(!flowFocus.has(link.from)||!flowFocus.has(link.to)))focusFlow('');
      choose(link.id);
      if(ev.detail===0)fields.querySelector('[data-event-field=enabled]')?.focus({preventScroll:true});
    }
    if(x.eventReset!=null){
      const e=getTrigger(selected),ref=e&&eventPreset(e.from,e.to,e.id);
      if(ref)edit(d=>{d.triggers[d.triggers.findIndex(t=>t.id===e.id)]=ref;});
    }
    if(x.workReset!=null)edit(d=>{
      const n=d.nodes.find(n=>n.id===selected);
      if(!n){delete d.edges.find(e=>e.id===selected).readMs;return;}
      delete n.work;
      if(!currentSpec()?.effects[n.role]?.read)for(const e of [...d.edges,...(d.triggers||[])])if(e.to===selected)delete e.readMs;
    });
  });
}

function roundEventReport(r,locate){
  if(!r.eventRows?.length)return '';
  return `<h3>事件派发 <small>本轮实际调用</small></h3><div class="event-list">
    ${r.eventRows.map(row=>{
      const jump=locate&&getTrigger(row.id);
      const t=ms=>ms==null?'—':pretty(ms/1000,3)+' s';
      return `<div><button type="button" class="plain" ${jump?'data-event-open="'+row.id+'"':'disabled'}>
        ${icon('bolt')}<span><b>${esc(row.from)} → ${esc(row.to)}</b>
        <small>${esc(row.rule)}</small>
        <small>观察 ${pretty(row.observed)} · 命中 ${pretty(row.matched)} · 触发 ${pretty(row.fired)} · 派发 ${pretty(row.dispatched)} · 确认 ${pretty(row.succeeded)}</small>
        <small>首次派发 ${t(row.at)} · 首次确认 ${t(row.ack)}</small>
        ${row.failed||row.open||row.cancelled||row.clipped||row.unclosed?`<small>失败 ${row.failed} · 未完成 ${row.open} · 取消 ${row.cancelled} · 截断 ${row.clipped} · 未结窗 ${row.unclosed}</small>`:''}
        </span>${jump?icon('next'):''}</button></div>`;
    }).join('')}</div><p class="arch-note">确认按接收方的调用返回计数。若队列提前确认，实际交付还要核对下方的工作流。</p>`;
}
