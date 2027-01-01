// Reminders are a local viewing preference, independent of project history,
// exports, the simulation worker and its random streams.
const hintKey='yunchuan.design.hints.v1';
let hintsOn=true,inspectionCache,activeHintList;
function inspection(){
  if(inspectionCache?.a!==analysis||inspectionCache?.r!==result)
    inspectionCache={a:analysis,r:result,report:L.diagnose(design,analysis,result)};
  return inspectionCache.report;
}
const reminders=items=>hintsOn?(items||[]).filter(v=>v.level!=='info'):[];
const priority=items=>items.some(v=>v.level==='bad')?'bad':items.length?'risk':'';
const hintName=item=>L.diagnosticName(design,item);
const edgeName=edge=>hintName(getNode(edge.from))+' → '+hintName(getNode(edge.to));
function unitName(m){
  if(!m)return '';
  const owner=m.group&&L.metal(m.kind)?hostById(m.group):getNode(m.members[0]?.id);
  return owner&&hintName(owner)!==owner.name?m.label+'（'+owner.id+'）':m.label;
}
function hintMessage(v){
  const n=getNode(v.id),edge=getEdge(v.id);
  const source=edge?edgeName(edge):v.code.startsWith('fault.')?hintName(n):'';
  return [source,v.title,v.evidence||v.detail].filter(Boolean).join(' · ');
}
const address=t=>[t.scope,t.owner,t.key].join('/');
const matchesField=(v,scope,owner,key)=>v.targets.some(t=>t.scope===scope&&t.owner===owner&&t.key===key);
const goalLabels={p95:'响应时间目标',slo:'最低按时成功率',success:'最低成功率',budget:'成本上限',hourly:'主机时价',
  isolate:'跨机隔离',strong:'最新读',ordered:'同键有序',durable:'持久性'};
const settingLabels={
  clock:'到达时钟',metric:'观察指标',watchMetric:'前置条件',enabled:'启用事件',access:'访问操作',delayMs:'分组等待',windowMs:'窗口长度',maxDepth:'最多派生代数',maxEvents:'本线派发上限',
  type:'技术选型',copies:'实例数',ms:'处理耗时',lanes:'并发',rps:'基础请求率',hit:'命中率',kb:'单条大小',scanMs:'实测扫描均值',
  factor:'峰值倍数',trace:'逐秒请求数',seconds:'输入时长',drain:'停发后等待',mbps:'链路带宽',
  scan:'全表扫描',write:'写入比例',writeMs:'写入耗时',hot:'同键争用',readMB:'单实例带宽',rowBytes:'每行读取',rows:'扫描行数',
  consumers:'消费者数',partitions:'分区数',prefetch:'预取',buffer:'未确认上限',queue:'等待上限',retries:'失败重试',
  fault:'故障类型',at:'开始时刻',down:'持续时长',limit:'每秒放行',error:'处理错误率',policy:'分支方式',weight:'相对权重',
  place:'部署位置',input:'上游连接',output:'连接新下游',source:'打开组件库'
};
function locationText(t){
  const {scope,owner,key}=t;
  if(scope==='host'){
    const h=hostById(owner);
    const label=key==='rate'&&!L.metal(h?.kind)?'每实例在线小时':hostNumbers[key][0];
    return (hintName(h)||'部署')+' · '+label;
  }
  if(scope==='goal')return '目标 · '+goalLabels[key];
  const edge=getEdge(owner),n=getNode(owner);
  const name=edge?edgeName(edge):hintName(n);
  const field=getTrigger(owner)&&key==='copies'?'每次派发数量':scope==='tune'?L.fields(n)[key].name:key==='ms'&&n&&L.familyOf(n)==='db'?'单次点查':
    scope==='part'&&key==='kb'&&!L.isSource(n)?'输出大小':settingLabels[key]||key;
  return (name?name+' · ':scope==='flow'?'输入 · ':'')+field;
}
function settingValue({scope,owner,key}){
  if(scope==='tune'){
    const n=getNode(owner);
    return numbered(L.fields(n)[key],analysis.plan.nodes.get(owner).t[key]);
  }
  if(scope==='host')return pretty(hostById(owner)[key],5)+' '+hostNumbers[key][1];
  if(scope==='goal')return '';
  const n=getNode(owner);
  if(key==='type')return L.catalog[n.type].title;
  const value=scope==='flow'?design.flow[key]:scope==='edge'?getEdge(owner)[key]:scope==='part'?n.p[key]:null;
  if(key==='kb'&&!value)return '沿用输入';
  if(key==='fault')return L.faults[value];
  if(key==='policy')return L.policies[value];
  if(typeof value!=='number')return '';
  const unit={delayMs:' ms',windowMs:' ms',maxDepth:' 代',maxEvents:' 次',ms:' ms',scanMs:' ms',writeMs:' ms',hit:'%',write:'%',scan:'%',error:'%',hot:'%',kb:' KiB',factor:'×',
    rows:' 行',rowBytes:' B',seconds:' s',drain:' s',down:' s',at:' s',readMB:' MiB/s',mbps:' Mbit/s'};
  return pretty(value,5)+(unit[key]||'');
}
function jumpMarkup(t){
  const value=settingValue(t);
  return `<button class="plain jump-target" data-locate="${address(t)}"><span>${esc(locationText(t))}${value?' <b>'+esc(value)+'</b>':''}</span>${icon('next')}</button>`;
}
function diagnosticList(items){
  if(!items.length)return '<p>当前检查项没有触发提醒。仍需用实测负载验证业务保证。</p>';
  return '<div class="issue-list">'+items.map(v=>{
    const m=analysis.plan.machines.get(v.host),n=getNode(v.id),edge=getEdge(v.id);
    const name=unitName(m)||hintName(n)||(edge?edgeName(edge):'系统');
    const [first]=v.targets;
    const links=v.targets.slice(0,5).map(jumpMarkup).join('')+
      (v.targets.length>5?`<details><summary>其余 ${v.targets.length-5} 项</summary>${v.targets.slice(5).map(jumpMarkup).join('')}</details>`:'');
    return `<div class="finding" data-check="${v.code}"><button class="plain issue ${v.level}" ${first?'data-locate="'+address(first)+'"':''}>
      ${icon(v.level==='info'?'info':'warning')}<span><b>${esc(name)} · ${esc(v.title)}</b>
      ${v.evidence?'<strong>'+esc(v.evidence)+'</strong>':''}<small>${esc(v.detail)}</small></span>${icon('next')}</button>
      <div class="finding-links">${links}${m?`<button class="plain jump-target" data-resources="${machineKey(m)}" data-unit="${m.id}">${icon('pulse')}单机明细</button>`:''}</div>
    </div>`;
  }).join('')+'</div>';
}
function showHints(filter='all'){
  if(!hintsOn)return;
  const [kind,id]=filter.split('/'),i=inspection();
  const source=kind==='node'?i.byNode.get(id):kind==='edge'?i.byEdge.get(id):
    kind==='host'?i.byHost.get(id):kind==='unit'?i.byUnit.get(id):
    kind==='flow'?i.issues.filter(v=>v.targets.some(t=>t.scope==='flow')):i.issues;
  const list=reminders(source);
  const name=kind==='unit'?unitName(analysis.plan.machines.get(id)):kind==='flow'?'输入流量':
    hintName(hostById(id))||hintName(getNode(id))||(getEdge(id)?edgeName(getEdge(id)):'全部');
  const body=`<div class="hint-key"><span data-signal="bad">异常</span><span data-signal="risk">留意</span>
    <span>点击下方参数可直接定位。标记表示与现象有关，原因需通过对照实验验证。</span></div>
    ${diagnosticList(list)}
    <div class="inline-buttons">${filter!=='all'?'<button data-why="all">查看全部提醒</button>':''}
    <button class="plain" data-practice>关闭提醒，独立练习</button></div>`;
  activeHintList=filter;
  openSheet('hints','诊断提醒 · '+name+'（'+list.length+'）',body,true);
}
function locateSetting(path){
  const [scope,owner,key]=path.split('/');
  let el;
  if(scope==='host'){
    const h=hostById(owner);if(!h)return;
    hostForm(h.kind,owner);el=$('#host-form').elements.namedItem(key);
  }else if(scope==='goal'){
    goalsDialog();el=$('#goal-form').elements.namedItem(key);
  }else if(scope==='place'){
    placementDialog(owner);el=$('#place-form input:checked');
  }else if(scope==='palette'){
    changeSurface('map');showPanel('palette');el=$('#filter');
  }else{
    if(scope==='flow')chooseFlow();
    else openNode(owner);
    if(scope==='input'){
      hidePanels();el=cards.querySelector('[data-node="'+owner+'"] .inlet');
      toast('从上游组件的输出圆点连到「'+hintName(getNode(owner))+'」的输入圆点。');
    }else if(scope==='output')el=fields.querySelector('[data-action=link]');
    else if(scope==='tune')el=fields.querySelector('[data-tune="'+key+'"]');
    else if(scope==='flow'&&key==='trace')el=$('#trace');
    else if(scope==='edge'&&getTrigger(owner))el=fields.querySelector('[data-event-field="'+key+'"]');
    else if(key==='clock')el=fields.querySelector('[data-arch-field="clock"]');
    else el=fields.querySelector('[data-owner="'+owner+'"][data-edit="'+key+'"]');
  }
  if(!el)return;
  const fold=el.closest('details');
  if(fold)fold.open=true;
  requestAnimationFrame(()=>{
    if(!el.isConnected)return;
    el.focus({preventScroll:true});
    if(scope!=='input')el.scrollIntoView({block:'center',inline:'nearest'});
  });
}
function reminderStrip(items,filter){
  const list=reminders(items);
  if(!list.length)return '';
  const v=list[0];
  return `<button type="button" class="plain hint-strip" data-why="${filter}" data-signal="${v.level}">
    ${icon('warning')}<span><b>${esc(v.title)}</b>${v.evidence?'<small>'+esc(v.evidence)+'</small>':''}</span>
    <em>${list.length} 项${icon('next')}</em></button>`;
}
function summaryMark(items){
  const list=reminders(items);
  if(!list.length)return '';
  return ` data-signal="${priority(list)}" title="${esc(list.map(hintMessage).join('\n'))}"`;
}
// Match specific observations in the report. A busy component can have
// several independent issues without every value on its row being wrong.
function reportValue(value,label,owner,code){
  if(!hintsOn||!value)return pretty(value);
  const i=inspection(),edge=getEdge(owner);
  const items=reminders((edge?i.byEdge:i.byNode).get(owner))
    .filter(v=>v.id===owner&&(code==='fault'?v.code.startsWith('fault.'):v.code===code));
  if(!items.length)return pretty(value);
  const name=edge?edgeName(edge):hintName(getNode(owner));
  return `<button class="plain report-mark" data-why="${edge?'edge':'node'}/${owner}"${summaryMark(items)}
    aria-label="${esc(name+' · '+label+' '+pretty(value)+'，查看提醒')}">${pretty(value)}${icon('warning')}</button>`;
}
// Decorate existing controls in place. Rebuilding the inspector after a
// worker response would interrupt typing, dragging, selection and tab order.
let hintSerial=0;
function markControls(root,list,match) {
  const items=reminders(list);
  for(const el of root.querySelectorAll('[data-signal]')){
    if(el.matches('.hint-strip'))continue;
    el.removeAttribute('data-signal');
    if(el.dataset.hintTitle){el.removeAttribute('title');delete el.dataset.hintTitle;}
    if(el.getAttribute('aria-describedby')?.startsWith('why-'))el.removeAttribute('aria-describedby');
  }
  for(const note of root.querySelectorAll('.field-evidence'))note.remove();
  if(!items.length)return;
  for(const input of root.querySelectorAll('input,textarea,select,[data-action=link],.node-tools [data-place]')){
    const relevant=items.filter(v=>match(v,input));
    if(!relevant.length)continue;
    const row=input.closest('.field,.entry,.goal-check,.toggle-line,.location-option,.node-tools,.trace')||input;
    const tone=priority(relevant),why=document.createElement('span');
    why.className='field-evidence';why.id='why-'+(++hintSerial);
    const messages=distinctMessages(relevant);
    why.textContent=messages.slice(0,2).map(s=>s.replace(/。$/,'')).join('。')+
      (messages.length>2?'。另有 '+(messages.length-2)+' 项，可在提醒列表查看。':'');
    input.setAttribute('aria-describedby',why.id);
    if(!input.hasAttribute('title')){
      input.title=why.textContent;input.dataset.hintTitle='1';
    }
    row.dataset.signal=input.dataset.signal=tone;
    if(row.matches('.entry'))row.append(why);else row.after(why);
    const fold=input.closest('details');
    if(fold&&fold.querySelector('summary')){
      const summary=fold.querySelector('summary');
      if(summary.dataset.signal!=='bad')summary.dataset.signal=tone;
    }
  }
}
function distinctMessages(list){
  const unique=new Map();
  for(const v of list){
    const key=v.evidence||hintMessage(v);
    if(!unique.has(key))unique.set(key,hintMessage(v));
  }
  return [...unique.values()];
}
function paintInspector(){
  const i=inspection(),flow=tab==='flow',node=getNode(selected),edge=getEdge(selected);
  const list=flow?i.issues.filter(v=>v.targets.some(t=>t.scope==='flow'||t.key==='rps')):
    (node?i.byNode:i.byEdge).get(selected);
  const filter=flow?'flow':(node?'node/':'edge/')+selected;
  const bar=fields.querySelector('.hint-strip');
  if(bar)bar.remove();
  const before=fields.querySelector('.node-tools')||fields.querySelector('.component-head');
  if(flow)fields.insertAdjacentHTML('afterbegin',reminderStrip(list,filter));
  else if(node||edge)before?.insertAdjacentHTML('afterend',reminderStrip(list,filter));
  markControls(fields,list,(v,el)=>{
    const x=el.dataset;
    if(x.eventField)return matchesField(v,'edge',selected,x.eventField);
    if(x.archField==='clock')return matchesField(v,'part',selected,'clock');
    if(x.tune)return matchesField(v,'tune',x.for,x.tune);
    if(x.place)return matchesField(v,'place',x.place,'place');
    if(x.action==='link')return matchesField(v,'output',selected,'output');
    if(el.id==='trace')return matchesField(v,'flow','flow','trace');
    if(!x.edit)return false;
    return matchesField(v,x.owner==='flow'?'flow':getEdge(x.owner)?'edge':'part',x.owner,x.edit);
  });
}
function updateHintCount(){
  const button=$('#hint-switch'),counter=$('#hint-count');
  button.setAttribute('aria-checked',String(hintsOn));
  button.title=hintsOn?'关闭诊断提醒，独立练习':'开启诊断提醒，核对本轮结果';
  $('#hint-mode').textContent=hintsOn?'提醒':'练习';
  const list=reminders(inspection().issues);
  counter.hidden=!list.length;
  counter.textContent=list.length>99?'99+':String(list.length);
  counter.title='查看 '+list.length+' 项诊断提醒';
  counter.setAttribute('aria-label',counter.title);
  counter.dataset.level=priority(list);
}
function paintGraph(){
  const i=inspection();
  for(const card of cards.children){
    const id=card.dataset.node,items=reminders(i.byNode.get(id));
    const badge=card.querySelector('.node-alert');
    const bound=hintsOn&&analysis.bottleneck?.id===id&&!modelIssues.length;
    if(!badge)continue;
    badge.hidden=!bound&&!items.length;
    badge.innerHTML=(bound?icon('bolt')+'瓶颈':'')+(items.length?(bound?' · ':icon('warning'))+items.length:'');
    badge.title=items.length?distinctMessages(items).join('\n'):'按理想稳态容量估计';
    if(items.length)card.dataset.signal=priority(items);
    else delete card.dataset.signal;
  }
  for(const wire of lines.querySelectorAll('[data-edge]')){
    const items=reminders(i.byEdge.get(wire.dataset.edge));
    if(items.length)wire.dataset.signal=priority(items);
    else delete wire.dataset.signal;
  }
}
function paintHints(){
  updateHintCount();paintGraph();paintInspector();
  if(sheet.open&&sheetKind==='hints'){
    const scroll=sheet.scrollTop,path=document.activeElement?.dataset.locate;
    showHints(activeHintList);
    if(path)sheet.querySelector('[data-locate="'+path+'"]')?.focus({preventScroll:true});
    sheet.scrollTop=scroll;
  }
}
function setHints(value){
  hintsOn=value;refreshEvents();
  if(design.arch)updateExercise();
  document.body.dataset.hints=value?'on':'off';
  try{localStorage.setItem(hintKey,value?'on':'off');}catch{/* The switch works without storage. */}
  const url=new URL(location.href);
  if(url.searchParams.has('hints')){
    url.searchParams.set('hints',value?'on':'off');
    try{history.replaceState(null,'',url);}catch{/* file:// */}
  }
  // The existing run, selection, chart cursor and baseline all stay live.
  drawLinks();highlight();updateNodeMetrics();
  if(result){renderMetrics();renderChart();}
  if(surface!=='deploy')$('#deployment').replaceChildren();
  if(surface!=='overview')$('#overview').replaceChildren();
  refreshSurface();
  toast(value?'诊断提醒已开启。点击数字查看涉及的参数。':'已进入独立练习。保留模拟数据与必要的输入校验。');
}
function initHints(){
  let pref=new URLSearchParams(location.search).get('hints');
  if(pref!=='off'&&pref!=='on')try{pref=localStorage.getItem(hintKey);}catch{}
  hintsOn=pref!=='off';
  document.body.dataset.hints=hintsOn?'on':'off';
  $('#hint-switch').onclick=()=>setHints(!hintsOn);
  $('#hint-count').onclick=()=>showHints();
  document.addEventListener('click',e=>{
    const button=e.target.closest('button');
    if(!button||button.disabled)return;
    const x=button.dataset;
    if(x.why)showHints(x.why);
    if(x.locate)locateSetting(x.locate);
    if(x.practice!==undefined){closeSheet();setHints(false);$('#hint-switch').focus();}
  });
}
function hintForm(form,list,scope,id){
  markControls(form,list,(v,el)=>el.name&&matchesField(v,scope,id,el.name));
  const summary=form.querySelector('.form-findings');
  if(!summary)return;
  const shown=reminders(list).filter(v=>v.targets.some(t=>t.scope===scope&&t.owner===id));
  const seen=new Set();
  summary.innerHTML=shown.filter(v=>{
    const key=v.evidence||v.title;
    if(seen.has(key))return false;
    seen.add(key);return true;
  }).slice(0,4).map(v=>`<div data-signal="${v.level}">${icon('warning')}<span>${esc(hintMessage(v))}</span></div>`).join('');
  summary.hidden=!shown.length;
}
// Invalid combinations always block saving. Advisory checks on an unsaved
// layout only use its new static plan, never the last run's measurements.
function checkHostForm(form,h,candidate,submit=false){
  const msg=form.querySelector('.form-error');
  const fields=[...form.elements].filter(el=>el.name);
  for(const el of fields){
    el.removeAttribute('aria-invalid');
    if(el.getAttribute('aria-describedby')===msg.id)el.removeAttribute('aria-describedby');
  }
  msg.textContent='';
  let conflicts=L.hostConflicts(h).filter(v=>v.keys.every(k=>form.elements.namedItem(k)?.validity.valid));
  if(!h.name)conflicts.unshift({keys:['name'],message:'请填写部署名称。'});
  if(conflicts.length){
    hintForm(form,[],'host',h.id);
    for(const v of conflicts)for(const key of v.keys){
      const el=form.elements.namedItem(key);
      el.setAttribute('aria-invalid','true');
      el.setAttribute('aria-describedby',msg.id);
      const fold=el.closest('details');if(fold)fold.open=true;
    }
    msg.textContent=conflicts.map(v=>v.message).join(' ');
    const first=form.elements.namedItem(conflicts[0].keys[0]);
    if(submit){first.focus({preventScroll:true});first.scrollIntoView({block:'center'});}
    return false;
  }
  if(!hintsOn||fields.some(el=>!el.validity.valid)){
    hintForm(form,[],'host',h.id);return true;
  }
  try{
    const next=L.validate(candidate),a=L.analyze(next);
    const unchanged=hostById(h.id)&&JSON.stringify(hostById(h.id))===JSON.stringify(next.hosts.find(x=>x.id===h.id));
    const i=unchanged?inspection():L.diagnose(next,a,null);
    hintForm(form,i.byHost.get(h.id)||[],'host',h.id);
  }catch(err){msg.textContent=err.message;hintForm(form,[],'host',h.id);return false;}
  return true;
}
function keepFormFocusVisible(form){
  requestAnimationFrame(()=>{
    const el=document.activeElement;
    if(!form.isConnected||!form.contains(el)||!el.matches('input,select'))return;
    const y=el.getBoundingClientRect(),bottom=form.querySelector('.sheet-buttons').getBoundingClientRect().top;
    const top=sheet.querySelector('.sheet-head').getBoundingClientRect().bottom;
    if(y.top<top+5||y.bottom>bottom-5)sheet.scrollTop+=(y.top+y.bottom-top-bottom)/2;
  });
}
