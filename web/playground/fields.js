const fields=$('#fields');
const openGroups=new Set(['source','app','db','broker']);
function drawPalette() {
  const search=$('#filter').value.trim().toLowerCase(),groups=Object.entries(L.groups);
  const special=roleLibrary(search);
  let num=0;
  $('#library').innerHTML=special+groups.map(([family,name])=>{
    const list=Object.values(L.catalog).filter(c=>c.family===family&&[name,c.title,c.type,c.aka,c.detail].join(' ').toLowerCase().includes(search));
    if(!list.length)return '';
    num+=list.length;
    return `<details data-kind="${family}" ${(search||openGroups.has(family))?'open':''}>
      <summary>${icon('next')}${name}<small>${list.length}</small></summary>
      ${list.map(c=>`<div class="part-row"><button draggable="true" class="part" data-type="${c.type}" title="${c.detail} · 点击或拖入画布">${emblem(c.type)}<span>${c.title}</span></button>
        <button class="plain part-preview" data-tech="${c.type}" aria-label="预览与对比 ${esc(c.title)}" title="预览与同类对比">${icon('info')}</button></div>`).join('')}
    </details>`;
  }).join('')||(`<p class="empty-filter">没有匹配的组件<br><button data-action="clear-filter">清空搜索</button></p>`);
  if(!search||'事件 触发 event 从零搭建 案例组件 连接表'.includes(search))$('#library').insertAdjacentHTML('afterbegin',eventTools());
  $('#component-count').textContent=num;
}
function initPalette() {
  drawPalette();
  const library=$('#library');
  library.addEventListener('toggle',e=>{
    if(!e.target.dataset.kind||$('#filter').value)return;
    if(e.target.open)openGroups.add(e.target.dataset.kind);else openGroups.delete(e.target.dataset.kind);
  },true);
  library.addEventListener('dragstart',e=>{
    if(e.target.closest('[data-action=event-source]')){
      e.dataTransfer.setData('application/x-design-node','event');
      e.dataTransfer.setData('application/x-event-only','yes');
      e.dataTransfer.effectAllowed='copy';return;
    }
    const item=e.target.closest('[data-type]');if(!item)return;
    e.dataTransfer.setData('application/x-design-node',item.dataset.type);
    if(item.dataset.recipe)e.dataTransfer.setData('application/x-arch-role',item.dataset.recipe);
    e.dataTransfer.effectAllowed='copy';
  });
  library.onclick=e=>{const btn=e.target.closest('[data-type]');if(btn)addComponent(btn.dataset.type,null,null,null,null,btn.dataset.recipe);};
  $('#filter').oninput=drawPalette;
}
const dataField=(o,key)=>`data-owner="${o}" data-edit="${key}"`;
function control(o) {
  if(o==='flow')return design.flow;
  if(o==='title')return getNode(selected);
  return getNode(o)?.p||getEdge(o);
}
function number(o,key,label,unit='',opts={}) {
  const value=control(o)[key], [lo,hi,step=1]=L.ranges[key];
  const min=opts.min??lo,max=opts.max??hi;
  const field=`<input aria-label="${label}" type="number" min="${min}" max="${max}" step="${step===1?1:'any'}" inputmode="${step===1?'numeric':'decimal'}" value="${value}" ${dataField(o,key)}>`;
  const range=opts.bar?`<input class="slider" type="range" min="${min}" max="${opts.bar}" step="${opts.inc||1}" value="${value}" data-range="${key}" data-for="${o}" aria-label="调整${label}">`:'';
  return `<div class="field ${opts.step?'stepper':''} ${opts.tone||''}"><span>${label}</span>${range}
    <div class="val">${opts.step?'<button class="plain" data-step="-1" aria-label="减少'+label+'">'+icon('minus')+'</button>':''}${field}${unit?'<small>'+unit+'</small>':''}${opts.step?'<button class="plain" data-step="1" aria-label="增加'+label+'">'+icon('plus')+'</button>':''}</div></div>`;
}
function textField(o,key,label,placeholder='') {
  return `<label class="field text-input"><span>${label}</span><input type="text" maxlength="48" aria-label="${label}" placeholder="${esc(placeholder)}" value="${esc(control(o)[key])}" ${dataField(o,key)}></label>`;
}
function selectOpt(o,key,label,choices,value=control(o)?.[key]) {
  return `<label class="field"><span>${label}</span><select aria-label="${label}" ${dataField(o,key)}>${Object.entries(choices).map(([k,v])=>`<option value="${k}" ${value===k?'selected':''}>${esc(Array.isArray(v)?v[0]:v)}</option>`).join('')}</select></label>`;
}
const tip=msg=>`<p class="tip">${msg}</p>`;
const section=(heading,body)=>`<section class="controls"><h3>${heading}</h3>${body}</section>`;
const trialLink=title=>`<span class="trial-link">${title}<button type="button" class="plain" data-action="trials">${icon('bars')}参数对比</button></span>`;
const moreFields=(tag,heading,body,open=false)=>`<details class="controls" data-fold="${tag}" ${open?'open':''}><summary>${heading}${icon('chevron')}</summary>${body}</details>`;
const pair=(left,right)=>`<div class="pair">${left}${right}</div>`;
function smallEstimate(n) {
  const state=analysis.stat.get(n.id),isLimit=analysis.bottleneck?.id===n.id;
  const mean=state.ratio?state.ms:L.cost(n,state.kb||1).ms;
  const rate=state.local?short(state.local)+'/s':'—';
  return `<div class="estimate${isLimit?' limiting':''}"><span>无竞争均值 <b>${timeText(mean,3)}</b></span><span>理想上限 <b>${rate}</b></span></div>`;
}
function distribution(n) {
  const mix=analysis.stat.get(n.id)?.mix;
  const {write,scan}=mix||n.p,read=Math.max(0,100-write-scan);
  return `<div class="mix"><i style="flex:${read}"></i><i style="flex:${write}"></i><i style="flex:${scan}"></i></div>
    <div class="field regular"><span>按键点查</span><small>自动</small><b class="comp-read">${percent(read,2)}</b></div>
    ${mix?tip('按路径估算为点读 '+percent(read,1)+'、写入 '+percent(write,1)+'、扫描 '+percent(scan,1)+'。有 '+percent(mix.explicit*100,1)+' 的访问由连线明确指定，以下比例仅用于其余访问。'):''}`;
}
function database(n) {
  const id=n.id,p=n.p;
  return section('请求类型',`<div id="mix-summary">${distribution(n)}</div>`+
    number(id,'write','写入更新','%',{tone:'writes',bar:100,inc:1})+
    number(id,'scan','全表扫描','%',{tone:'scans',bar:100,inc:1})+
    (n.type==='objectdb'?number(id,'refs','关联对象数','',{step:true})+number(id,'identityHit','上下文命中率','%'):'')+
    tip(n.type==='mysql'?'普通快照读不加行锁。扫描成本取决于读取量和共享带宽。':
      n.type==='sqlite'?'预设取自十万行内存表的<a href="system-design-research.html#sqlite" target="_blank" rel="noopener">单连接实测</a>。默认按一个写入者串行处理。':
      '点查比例自动补足至 100%，其余按当前请求组合抽样。'))+
    moreFields('query','查询开销与数据量',
      number(id,'ms','单次点查','ms')+number(id,'writeMs','单次写入','ms')+
      number(id,'rows','扫描行数','行')+(n.type==='dynamo'?'':number(id,'rowBytes','每行读取','B'))+
      number(id,'readMB','单实例带宽','MiB/s')+number(id,'scanMs','实测扫描均值','ms')+
      tip('扫描均值填 0，按点查开销与扫描字节数估算。填入实测值后取代带宽模型。')+
      (n.type==='sqlite'?tip('模型假设共享同一个 SQLite 文件，所有写入均串行。'):
        number(id,'hot','写入中争用同一键','%')+tip('争用同一记录的写入串行执行。普通点查不参与这个锁。')));
}
function faultHint(p) {
  return p.at>=design.flow.seconds+design.flow.drain?'故障在模拟范围之外，请提前开始时刻。':`从第 ${p.at} 秒开始，第 ${p.at+p.down} 秒恢复。${p.fault==='one'&&p.copies===1?'当前只有一台实例。':''}`;
}
function faults(n) {
  const p=n.p,id=n.id;
  return moreFields('fault',`<span class="heading-icon">${icon('bolt')}故障注入${p.fault!=='off'?'<em>已启用</em>':''}</span>`,
    selectOpt(id,'fault','故障类型',L.faults)+(p.fault==='off'?
      `<button class="fault-btn" data-action="break">模拟停机 5 秒</button>`:
      number(id,'at','开始时刻','s')+number(id,'down','持续时长','s')+
      (p.fault==='slow'?number(id,'slow','耗时倍数','×'):'')+
      tip('<span id="fault-hint">'+faultHint(p)+'</span>')+
      `<button class="slim" data-action="repair">移除故障</button>`),p.fault!=='off');
}
function outputSettings(n) {
  const list=outEdges(n.id),source=L.isSource(n);
  const text=list.map((e,i)=>`<button class="row-link plain" data-pick="${e.id}"><span>${i+1} · ${esc(getNode(e.to).name)}</span>${icon('next')}</button>`).join('');
  return moreFields('output','输出与下游'+(list.length?' · '+list.length:''),
    (source?'':textField(n.id,'data','输出数据','沿用输入')+number(n.id,'kb','输出大小','KiB')+tip('大小为 0 时沿用输入，可在连线上单独覆盖。'))+
    selectOpt(n.id,'policy','分支方式',L.policies)+
    tip(n.p.policy==='parallel'?'所有分支同时开始，等待全部结束。':n.p.policy==='serial'?'按下方顺序依次调用，失败后停止。':'每次只选一路。在连线上修改相对权重。')+
    text+`<button class="slim" data-action="link">${icon('connect')}连接新下游</button>`+
    `<button class="slim" data-arch-wire="${n.id}">${icon('layout')}在连接表中编辑</button>`,list.length>1);
}
function headerFor(n) {
  const c=L.catalog[n.type];
  return `<div class="component-head">${emblem(n.type)}<div><h3><button data-action="rename" class="plain" title="修改名称">${esc(n.name)}${icon('edit')}</button></h3>
    <small>${esc(c.detail)}</small></div>
    <button class="plain" data-action="duplicate" aria-label="复制组件" title="复制组件">${icon('copy')}</button>
    <button class="plain" data-action="remove" aria-label="删除组件" ${isAnchor(n.id)?'disabled title="本题给定的组件需保留"':'title="删除组件"'}>${icon('trash')}</button></div>`;
}
function sourceFields(n) {
  return section(trialLink('初始数据'),textField(n.id,'data','数据内容')+
    clockFields(n))+
    `<button class="jump-flow plain" data-tab="flow">${icon(design.flow.mode)}${L.modes[design.flow.mode]}流量 · ${design.flow.seconds} 秒 ${icon('next')}</button>`;
}
function sizingNote(n){
  const t=L.tune(n);
  switch(n.type){
    case 'ring':{
      const edges=outEdges(n.id);
      if(n.p.policy!=='split'||!edges.some(e=>e.weight))return '按键路由需选择「按权重选一路」并接入分片。';
      const sample=L.expansion(edges,t);
      return [...sample.shares].map(([id,f])=>esc(getNode(id).name)+' '+pretty(f*100,1)+'%').join(' · ')+
        '<br>再加一个权重为 1 的分片，'+pretty(sample.keys)+' 个样本键中约 '+pretty(100*sample.moved/sample.keys,1)+'% 会换归属。上方流量份额含热点，迁移比按不同键计。';
    }
    case 'snowflake':return '41 位毫秒时间，'+(22-t.bits)+' 位节点号，'+t.bits+' 位序列。最多 '+pretty(2**(22-t.bits))+' 个节点，每毫秒每台最多 '+pretty(Math.floor(2**t.bits/t.batch))+' 批。需另行保证时钟与编号唯一。';
    case 'smtp':return '每封平均另等 '+pretty(t.replyMs+t.setupMs/t.reuseMail,2)+' ms，受目的域限制后每实例有 '+L.maxSlots(n,t)+' 个并发槽。';
    case 'postgis':return '约需精查 '+pretty(L.spatialChecks(t))+' 个候选，额外耗时 '+pretty(L.extraWork(n,t),3)+' ms。';
    case 'osrm':return '本次矩阵包含 '+pretty(t.origins*t.destinations)+' 对地点，除首对外预计增加 '+pretty(L.extraWork(n,t),3)+' ms。';
    case 'prometheus':return '全量采集约 '+pretty(t.series/t.interval,1)+' 样本/秒，保留的数据块约 '+pretty(t.series/t.interval*t.days*86400*2/1048576,1)+' MiB。入口每次另按 '+pretty(t.samples)+' 个样本计 CPU。';
    case 'zset':return '每榜约 '+pretty(t.members*t.memberBytes/1048576,2)+' MiB，每次操作额外耗时 '+pretty(L.extraWork(n,t),3)+' ms。';
    default:return '';
  }
}
function nodeFields(n) {
  const p=n.p,id=n.id,kind=L.familyOf(n);
  const variants=Object.fromEntries(Object.values(L.catalog).filter(c=>c.family===kind).map(c=>[c.type,c.title]));
  const c=analysis.plan.nodes.get(id);
  let body=headerFor(n)+selectionActions(n)+roleFields(n)+eventConnections(n);
  if(L.isSource(n))return body+sourceFields(n)+tuneFields(n)+outputSettings(n);
  let basic='';
  if(Object.keys(variants).length>1)basic+=selectOpt(id,'type','技术选型',variants,n.type);
  if(p.job)basic+=selectOpt(id,'job','业务预设',L.jobs);
  const cpuManaged=['run','lambda'].includes(c.type);
  if(c.dynamic){
    basic+=`<button class="row-link plain" data-place="${id}">${icon('layers')}${L.platforms[c.type][0]} · ${c.initial}–${c.max} 实例 ${icon('next')}</button>`;
    if(c.type!=='lambda')basic+=number(id,'lanes','应用并发','',{step:true});
    else basic+=tip('一个执行环境同时处理一次同步调用。可在部署中修改预热、扩容与内存。');
  }else{
    const lane=['redis','zset','snowflake'].includes(n.type)?tip('按单线程串行执行，每实例 1 槽。'):number(id,'lanes','单实例并发','',{step:true});
    basic+=pair(number(id,'copies',c.managed?'逻辑分片数':'实例数','',{step:true}),lane);
  }
  if(kind!=='db')basic+=number(id,'ms',kind==='broker'?'发布处理均值':kind==='store'?'固定开销':'平均处理耗时','ms');
  body+=section(trialLink('基础配置'),basic+'<div id="service-estimate">'+smallEstimate(n)+'</div>');
  if(kind==='db')body+=database(n);
  if(kind==='cache')body+=section('缓存行为',number(id,'hit','命中率','%',{bar:100})+
    tip('命中即返回，未命中才调用下游。容量、条目大小和绕过比例可能降低有效命中率。'));
  if(kind==='broker')body+=section('投递与确认',
    `<label class="toggle-line"><input type="checkbox" ${dataField(id,'early')} ${p.early?'checked':''}>入队成功就返回上游</label>`+
    tip(p.early?'入口响应不再等待本队列的消费者。报告中请同时看后台未确认和重试耗尽。':'入口响应会等待本队列的消费结果，包含排队和重试。')+
    (n.type==='kafka'?number(id,'partitions','分区数','',{step:true}):number(id,'prefetch','每消费者预取','条'))+
    number(id,'consumers','消费者数','',{step:true})+
    number(id,'buffer','未确认上限','条')+
    tip(n.type==='kafka'?'按一个消费组估算。每条通道等处理完成再取下一条，并行数受分区、消费者与未确认上限约束。':'下游处理完成才确认。预取为 0 时只受未确认上限约束。')+
    number(id,'retries','失败重试','次')+number(id,'backoff','重试间隔','ms')+
    tip('直接下游不可用时暂停投递。分流时只选在线且权重大于零的消费者。重试可能重复执行。'));
  if(kind==='stream')body+=section('流式计算',number(id,'keep','输出比例','%',{bar:100})+
    number(id,'windowMs','窗口长度','ms')+tip('过滤掉的事件视为处理完成。窗口为 0 时立即发出，否则在下一个窗口边界集中发出。')+
    (L.tune(n).emit==='count'?tip('每实例每个非空窗口发一次。静态估算假设各实例均匀收数，实际写入量以模拟为准。'):''));
  if(kind==='app'&&cpuManaged)body+=section('执行方式',tip('托管请求在等待下游时仍占用一个并发槽，启动耗时与超时由部署环境控制。'));
  else if(kind==='app')body+=section('执行方式',`<label class="toggle-line"><input type="checkbox" ${dataField(id,'hold')} ${p.hold?'checked':''}>等待下游时占用并发槽</label>`+
    tip('关闭时本地处理完就释放并发槽。入口响应仍会等待需要确认的下游。'));
  if(kind==='edge')body+=section('入口保护',number(id,'limit','整组每秒放行','次')+tip(L.tune(n).algorithm==='bucket'?'0 为不限速。按时间连续补充令牌，满桶后停止积累，超额即拒绝。':'0 为不限速。到达整秒时额度刷新，超额立即拒绝。'));
  const estimate=sizingNote(n);
  if(estimate)body+=section('参数推算',tip(estimate));
  if(kind==='store'||n.type==='click')body+=section('存储开销',(n.type==='click'?number(id,'rows','扫描行数','行')+number(id,'rowBytes','每行读取','B'):'')+
    number(id,'readMB','单实例带宽','MiB/s')+tip(n.type==='click'?'每行只统计查询读取的列。':'本次操作的数据量由上游传入，用文件大小模拟完整读写。'));
  if(p.units)body+=section('查询开销',number(id,'units','单次查询工作量','倍')+tip('总耗时按工作量线性放大，多分片检索可另建并行分支。'));
  return body+tuneFields(n)+workloadFields(n)+faults(n)+moreFields('common','排队与波动',number(id,'queue','等待上限','条')+
    number(id,'cv','耗时变异系数','%')+number(id,'error','处理错误率','%')+
    tip('等待上限是整组共享队列，设为 0 表示无空闲槽就拒绝。变异系数是标准差与平均值之比。'))+outputSettings(n);
}
function edgeFields(e) {
  if(getTrigger(e.id))return eventFields(e);
  const n=getNode(e.from),to=getNode(e.to),p=n.p,id=e.id;
  const label=L.outName(n,e),info=analysis.links.get(id),order=outEdges(n.id),index=order.indexOf(e);
  return `<div class="component-head"><span class="emblem teal">${icon('connect')}</span><div><h3>数据连线</h3><small>${esc(n.name)} → ${esc(to.name)}</small></div>
    <button class="plain" data-action="remove" aria-label="删除连线" title="删除连线">${icon('trash')}</button></div>`+
    accessFields(e,to)+readWorkField(e,to)+section(trialLink('传递数据'),textField(id,'label','数据名称',label)+number(id,'kb','单条大小','KiB')+
      tip(`0 表示沿用上游，当前平均为 <span id="edge-size">${pretty(info.kb,3)}</span> KiB。大小影响链路与对象存储耗时，名称只作标注。`)+
      number(id,'calls','每次调用次数','',{step:true})+selectOpt(n.id,'policy','上游分支',L.policies)+
      (p.policy==='split'?number(id,'weight','相对权重')+tip('按权重随机选一路。权重为 0 时不再分配。'):
        p.policy==='serial'?`<button class="slim" data-action="earlier" ${index===0?'disabled':''}>提前一次 · 目前第 ${index+1} 位</button>`:
        tip('并行发出所有调用，最后一个分支完成才结算整条请求。')))+
    section('网络传输',number(id,'delay','额外网络延迟','ms')+number(id,'mbps','可用带宽','Mbit/s')+
      tip('每条连线独占一条串行传输通道。网络延迟只加一次，不额外模拟返回包。'))+
    section('两端组件',[n,to].map(node=>`<button class="plain row-link" data-pick="${node.id}">${emblem(node.type)}<span>${esc(node.name)}</span>${icon('next')}</button>`).join(''));
}
function flowGraph() {
  const values=analysis.offered,top=Math.max(1,...values),w=252,h=56;
  const line=values.map((v,i)=>`L${w*i/values.length} ${h-48*v/top}H${w*(i+1)/values.length}`).join('');
  return `<div class="mini-chart"><div><span>预计峰值</span><strong>${pretty(analysis.peak)} RPS</strong></div>
    <svg viewBox="0 0 252 60" aria-hidden="true" preserveAspectRatio="none"><path d="M0 ${h}${line}V${h}Z" fill="var(--tint)" stroke="none"/><path d="M0 ${h}${line}" stroke="var(--accent)" stroke-width="1.7" fill="none"/></svg>
    <div><small>0 s</small><small>${values.length} s</small></div></div>`;
}
function flowFields() {
  const f=design.flow,src=design.nodes.filter(L.isSource);
  const trace=f.mode==='trace',spike=f.mode==='spike';
  const curve=selectOpt('flow','mode','流量模式',L.modes)+
    (trace?`<label class="trace"><span>逐秒总请求数</span><textarea id="trace" rows="4" maxlength="6000">${f.trace.join(', ')}</textarea></label>
      <div class="inline-buttons"><button data-action="trace-load">导入 CSV</button><button class="solid" data-action="trace-apply">应用序列</button></div><input type="file" id="trace-file" accept=".csv,.txt" hidden>`+
      tip('每秒一个跟随曲线的入口合计，独立时钟和事件派发另计。用逗号、空格或换行分隔，最多 300 秒。导入后默认等间隔到达。'):
      number('flow','seconds','输入时长','s')+
      (f.mode!=='steady'?number('flow','factor','峰值倍数','×'):'')+
      (spike?number('flow','begin','突发开始','s'):'')+
      (spike||f.mode==='wave'?number('flow','length',spike?'持续时长':'波动周期','s',{min:spike?1:2}):''))+
    selectOpt('flow','arrival','到达间隔',L.keys.arrival);
  return '<div id="flow-preview">'+flowGraph()+'</div>'+(design.triggers?.length?tip('上图只估算外部和定时输入。事件派发量请查看实测结果。'):'')+
    section('流量曲线',curve+tip(f.arrival==='fixed'?'固定每秒总数，同一秒内均匀到达。':'按泊松过程独立到达，每秒实际数量有随机波动。'))+
    section(trace?'入口相对权重':'输入与时钟',src.map(n=>n.clock?`<button class="row-link plain" data-pick="${n.id}">${esc(n.name)} · ${clockLabel(n)}${icon('next')}</button>`:number(n.id,'rps',esc(n.name),trace?'':'/s')).join('')||tip('请先添加流量源。'))+
    section('观察窗口',number('flow','drain','停发后最多等待','s')+number('flow','seed','随机种子')+
      tip('相同配置和种子可以复现结果。到观察截止仍未完成的请求会单独列出。'));
}
function renderFields(reset=false) {
  const prev=fields.scrollTop,n=getNode(selected),e=getEdge(selected),key=tab==='flow'?'flow':selected||'blank';
  const folds=Object.fromEntries([...fields.querySelectorAll('details[data-fold]')].map(el=>[el.dataset.fold,el.open]));
  for(const btn of all('.inspector-head [data-tab]')) {
    const node=btn.dataset.tab==='node';
    btn.setAttribute('aria-pressed',String(btn.dataset.tab===tab));
    if(node)btn.textContent=getTrigger(selected)?'事件参数':e?'连线参数':'组件参数';
  }
  fields.innerHTML=tab==='flow'?flowFields():n?nodeFields(n):e?edgeFields(e):
    `<div class="pick-hint">${icon('cursor')}<h3>选择组件或连线</h3><p>选中后可调整处理方式、数据流与故障。</p><button data-tab="flow">设置输入流量</button></div>`;
  paintInspector();
  if(fields.dataset.key===key&&!reset) {
    for(const item of fields.querySelectorAll('details[data-fold]')) if(item.dataset.fold in folds)item.open=folds[item.dataset.fold];
    fields.scrollTop=prev;
  } else fields.scrollTop=0;
  fields.dataset.key=key;
}
function replaceType(d,id,type) {
  const before=getNode(id),next=L.substitute(d,id,type);
  if(d.triggers?.some(e=>!e.enabled&&getTrigger(e.id)?.enabled))
    toast('原事件条件与新技术不兼容，相关事件线已暂停。请点虚线修改条件。',true);
  else if(before?.on?.length&&!next.on?.length)toast('目标技术与原部署不兼容，已使用默认环境。');
}
function setFlowMode(f,mode) {
  f.mode=mode;
  if(mode==='trace') {
    if (!f.trace.length) f.trace=analysis.offered.map(x=>clamp(Math.round(x),0,1000000));
    if(!f.trace.some(Boolean)) f.trace=[100,100,500,500,100];
    f.seconds=f.trace.length;f.arrival='fixed';
  }
  f.begin=Math.min(f.begin,f.seconds-1);
  if(mode==='spike')f.length=Math.min(f.length,f.seconds-f.begin);
  if(mode==='wave')f.length=Math.max(2,f.length);
}
function setValue(owner,key,value,preserve=false) {
  const n=getNode(owner);
  return edit(d=>{
    const current=d.nodes.find(a=>a.id===owner);
    if(owner==='flow') {
      if(key==='mode')setFlowMode(d.flow,value);
      else {
        d.flow[key]=value;
        if(d.flow.mode==='spike'){
          d.flow.begin=Math.min(d.flow.begin,d.flow.seconds-1);
          d.flow.length=Math.min(d.flow.length,d.flow.seconds-d.flow.begin);
        }
      }
    } else if(key==='type')replaceType(d,owner,value);
    else if(n) {
      const p=current.p;
      p[key]=value;
      if(key==='job'&&value!=='custom') {p.ms=L.jobs[value][1];p.data=L.jobs[value][2];}
      if(key==='fault'&&value!=='off'&&p.at>=d.flow.seconds)p.at=Math.floor(d.flow.seconds/3);
      if(key==='write'&&p.scan+value>100)p.scan=100-value;
      if(key==='scan'&&p.write+value>100)p.write=100-value;
    } else d.edges.find(x=>x.id===owner)[key]=value;
  },{merge:owner+'-'+key,skipFields:preserve});
}
function refreshNumbers() {
  for(const el of fields.querySelectorAll('input[data-edit][type=number]')) {
    if(el!==document.activeElement) el.value=control(el.dataset.owner)[el.dataset.edit];
  }
  for(const el of fields.querySelectorAll('[data-range]'))el.value=control(el.dataset.for)[el.dataset.range];
  const n=getNode(selected);
  if($('#mix-summary'))$('#mix-summary').innerHTML=distribution(n);
  if($('#service-estimate'))$('#service-estimate').innerHTML=smallEstimate(n);
  if($('#flow-preview'))$('#flow-preview').innerHTML=flowGraph();
  if($('#fault-hint'))$('#fault-hint').textContent=faultHint(n.p);
  if($('#edge-size'))$('#edge-size').textContent=pretty(analysis.links.get(selected).kb,3);
}
function parseTrace(value) {
  const entries=value.replace(/^\uFEFF/,'').trim().split(/[\s,，;]+/).filter(Boolean);
  if(['rps','requests','count'].includes(entries[0]?.toLowerCase()))entries.shift();
  const trace=entries.map(Number);
  if(!trace.length||trace.length>300||trace.some(t=>!Number.isInteger(t)||t<0||t>1000000)||!trace.some(Boolean)) {
    toast('请提供 1 至 300 个按秒排列的整数（0–1,000,000），不能全为零。',true);return;
  }
  edit(d=>Object.assign(d.flow,{mode:'trace',seconds:trace.length,trace,arrival:'fixed'}));
  toast('已应用 '+trace.length+' 秒流量');
}
function initFields() {
  fields.addEventListener('input',e=>{
    const el=e.target,{edit:key,owner,range,for:ref}=el.dataset;
    if(range){setValue(ref,range,Number(el.value),true);refreshNumbers();return;}
    if(!key||el.type!=='number')return;
    if(el.validity.valid&&el.value!=='') {
      setValue(owner,key,el.valueAsNumber,true);refreshNumbers();el.removeAttribute('aria-invalid');
    } else el.setAttribute('aria-invalid','true');
  });
  fields.addEventListener('focusout',e=>{
    const el=e.target,{edit:key,owner}=el.dataset;
    if(key&&el.type==='number'&&el.isConnected) {
      const v=control(owner)?.[key];
      if(el.hasAttribute('aria-invalid'))toast('请输入 '+el.min+' 至 '+el.max+' 范围内的有效数值。',true);
      if(v!=null)el.value=v;
      el.removeAttribute('aria-invalid');
    }
  });
  fields.addEventListener('change',async e=>{
    const el=e.target,{edit:key,owner}=el.dataset;
    if(el.id==='trace-file') {
      const file=el.files[0];
      if(file&&file.size<50000){try{parseTrace(await file.text());}catch{toast('无法读取文件。',true);}}
      else if(file)toast('流量文件不能超过 50 KB。',true);
      return;
    }
    if(!key||el.type==='number')return;
    const value=el.type==='checkbox'?el.checked:el.value;
    setValue(owner,key,value,el.type==='text');
  });
  fields.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.matches('input')) e.target.blur();});
  fields.addEventListener('click',e=>{
    const step=e.target.closest('[data-step]');
    if(step) {
      const input=step.parentNode.querySelector('input');
      const val=clamp(input.valueAsNumber+Number(step.dataset.step),+input.min,+input.max);
      setValue(input.dataset.owner,input.dataset.edit,val,true);refreshNumbers();
    }
  });
}
