// A replica stack and a separate host stack encode different quantities.
// Show at most three silhouettes. Never create one DOM element per replica.
function stackedPart(n,count) {
  const depth=count<1?0:Math.min(3,count);
  return `<span class="replica-stack depth-${depth}" data-size="${count}" aria-hidden="true">
    ${Array.from({length:Math.max(0,depth-1)},(_,i)=>`<i style="--i:${depth-1-i}" class="${L.catalog[n.type].color}"></i>`).join('')}${emblem(n.type)}</span>`;
}
const shapeKeys=['cores','ram','reserve','storage','diskMB','iops','nic','files'];
const shapeKey=h=>shapeKeys.map(k=>h[k]).join('/');
const hostById=id=>(design.hosts||[]).find(h=>h.id===id);
const hardwareFor=c=>c.hosts.map(id=>analysis.plan.machines.get(id));
function stackMachines(count,shapes=1,kind='server'){
  const n=Math.min(3,Math.max(1,count)),layers=[];
  for(let i=n-1;i>=0;i--){
    const tone=i<shapes?i:0;
    layers.push(`<g transform="translate(${i*4},${8-i*4})" class="tier-${tone}">
      <rect width="24" height="16" x="1" y="1" rx="3.5" fill="var(--control)" stroke="currentColor" stroke-width="1.7"/>
      <path d="M2 9H24M5 5.2h1M5 13h1M11 5.2h9M11 13h9" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></g>`);
  }
  if(['run','lambda','managed'].includes(kind))return icon(kind==='lambda'?'lambda':'cloud');
  return `<svg class="machine-stack ${count?'':'idle'}" aria-hidden="true" viewBox="0 0 34 27">${layers.join('')}</svg>`;
}
function locationLabel(n,count,live=false,activeHosts) {
  const c=analysis.plan.nodes.get(n.id);
  if(c.source)return esc(nodeDetail(n));
  if(c.managed)return `${stackMachines(1,1,'managed')} 托管 · ${n.p.copies} 分片`;
  count??=c.initial;
  const types=new Set(hardwareFor(c).map(m=>shapeKey(m.spec))).size;
  const units=activeHosts??c.count;
  const stamp=c.dynamic&&!live&&result?'峰':'';
  const hosts=c.type==='lambda'?'函数':c.type==='run'?'容器':units+'台';
  const short=String(count).length+String(units).length+stamp.length>4;
  const label=short?`${hosts}·${stamp}${count}实例`:`${hosts} · ${stamp}${count}实例`;
  return `${stackMachines(units,types,c.type)}<span class="${short?'dense-count':''}">${label}</span>`;
}
const mib=v=>v>=1024?pretty(v/1024,2)+' GiB':pretty(v,2)+' MiB';
const shapeText=h=>pretty(h.cores,2)+' 核 · '+mib(h.ram);
const hostNumbers={
  units:['相同配置主机数','台'],cores:['每台 vCPU','核'],ram:['每台内存','MiB'],reserve:['系统预留','MiB'],
  storage:['磁盘容量','GiB'],diskMB:['磁盘带宽','MiB/s'],iops:['随机 I/O 上限','IOPS'],nic:['网卡单向带宽','Mbit/s'],
  files:['文件描述符上限','个'],restart:['整机 OOM 后重启','秒'],at:['开始时刻','秒'],down:['停机时长','秒'],victim:['第几台停机','0 为全部'],
  min:['常驻实例','个'],max:['扩容上限','个'],target:['目标利用率','%'],period:['控制器采样间隔','秒'],
  cool:['缩容等待','秒'],boot:['实例启动时间','ms'],podCPU:['每实例 vCPU','核'],podRAM:['每实例内存','MiB'],
  concurrency:['每容器并发上限','次'],backlog:['目标未确认量','条 / Pod'],rate:['每台每小时','元'],perCall:['每百万次启动调用','元'],timeout:['请求超时','秒']
};
function formNumber(k,label,unit,value,limits,opts={}){
  const [lo,hi,decimal]=limits;
  return `<label class="entry"><span>${esc(label)}</span><span>
    <input type="number" name="${k}" aria-label="${esc(label)}" min="${lo}" max="${hi}" step="${decimal?'any':1}"
      ${opts.optional?'':'required'} value="${value}" inputmode="${decimal?'decimal':'numeric'}">${unit?'<small>'+esc(unit)+'</small>':''}</span></label>`;
}
const groupInputs=(heading,body,hint='')=>`<fieldset class="host-set"><legend>${heading}</legend>
  <div class="form-grid">${body}</div>${hint?`<p>${hint}</p>`:''}</fieldset>`;
function freshId(){
  let i=1;while(hostById('h'+i)||getNode('h'+i)||getEdge('h'+i))i++;
  return 'h'+i;
}
function platformPicker(node){
  const n=getNode(node);
  openSheet('platforms','新建部署环境',
    `<p>自建主机可以混部。托管策略对每个接入的组件分别扩缩，Kubernetes 工作负载共用节点池。</p>
    <div class="platform-list">${Object.entries(L.platforms).map(([k,[label,symbol,desc]])=>{
      const why=n?L.hostReason(n,{kind:k}):'';
      return `<button data-platform="${k}" data-for="${node||''}" ${why?'disabled':''}>
        <span class="emblem ${k==='server'?'teal':L.pod(k)?'blue':'violet'}">${icon(symbol)}</span>
        <span><b>${label}</b><small>${esc(why||desc)}</small></span>${icon('next')}</button>`;
    }).join('')}</div>
    <p>${methodLink('平台支持范围和简化规则','scaling')}</p>`);
}
function hostForm(kind,id,node){
  const n=getNode(node),old=hostById(id);
  const name=kind==='server'?'服务器':L.platforms[kind][0];
  const same=(design.hosts||[]).filter(h=>h.kind===kind).length;
  let h=old?clone(old):L.host(freshId(),kind,name+' '+(same+1));

  const physical=L.metal(kind),cloud=!physical,lambda=kind==='lambda',run=kind==='run',pod=L.pod(kind);
  const control=k=>{
    let [label,unit]=hostNumbers[k];
    let limits=L.hostLimits[k];
    if(k==='podCPU'&&run)return `<label class="entry"><span>每容器 vCPU</span><select aria-label="每容器 vCPU" name="podCPU">${chooser([1,2,4,6,8].map(v=>[v,v+' 核']),h.podCPU)}</select></label>`;
    if(k==='podRAM'&&lambda)limits=[128,10240];
    if(k==='timeout'&&lambda)limits=[1,1800];
    if(k==='min'&&kind==='hpa')limits=[1,128];
    if(k==='rate'&&cloud)label='每实例在线小时';
    if(k==='min'&&lambda)label='预热执行环境';
    if(k==='max'&&lambda)label='并发额度';
    if(k==='podCPU'&&pod)label='Pod CPU 请求与上限';
    if(k==='podRAM'&&pod)label='Pod 内存请求与上限';
    return formNumber(k,label,unit,h[k],limits);
  };
  const items=s=>s.split(' ').map(control).join('');
  const config=physical?`<div class="shape-options" aria-label="主机参考规格">${Object.entries(L.shapes).map(([k,[label]])=>
    `<button type="button" data-shape="${k}">${label}</button>`).join('')}</div>`+
    groupInputs('主机规格',items('units cores ram reserve'), '快捷规格按 M7i 和 gp3 的基准能力填写。预留、可用文件数和恢复时间请按环境调整。')+
    `<details class="host-detail" open><summary>每台主机的磁盘、网络与连接 ${icon('chevron')}</summary>
      <div class="form-grid">${items('storage diskMB iops nic files'+(pod?'':' restart'))}</div></details>`:'';
  const autoscale=kind==='server'?'':groupInputs(pod?'每个组件的 Pod 策略':'每个组件的托管策略',
    items('min max '+(lambda?'':'podCPU ')+'podRAM boot cool'+(lambda?'':' period')+(kind==='keda'?' backlog':lambda?'':' target')+(run?' concurrency':'')+(cloud?' timeout':'')),
    lambda?'按同步调用估算。每个执行环境一次处理一个请求，1,769 MiB 对应约 1 个 vCPU。':
    run?'参考第二代环境，按并发和 CPU 需求估算。实际并发取应用与容器的较小值。采样、启动和缩容等待都是本轮假设。':
    kind==='keda'?'读取直接上游的未确认量。轮询间隔和启动时间会推迟从零扩容。':
    '按 CPU 与请求量的比值扩容。模拟器令 request 等于 limit，常驻 Pod 优先获得调度。');
  const outage=physical?`<details class="host-detail" ${h.down?'open':''}><summary>主机故障注入 ${icon('chevron')}</summary>
    <div class="form-grid">${items('at down victim')}</div><p>停机时长填 0 表示关闭。停机会同时影响本机所有实例。</p></details>`:'';
  openSheet('host',(old?'编辑':'新建')+' · '+L.platforms[kind][0],
    `<form id="host-form"><div class="env-summary">${icon(L.platforms[kind][1])}<span>${L.platforms[kind][2]} ${n?'保存后移入「'+esc(n.name)+'」。':''}</span></div>
      <label class="env-name">名称 <input type="text" name="name" maxlength="48" required value="${esc(h.name)}" aria-label="部署名称"></label>
      <div class="form-error" role="alert" id="host-errors"></div>
      <div class="form-findings" hidden></div>
      ${config}${autoscale}${outage}
      <details class="host-detail" ${h.rate||h.perCall?'open':''}><summary>成本假设 · 可选 ${icon('chevron')}</summary>
        <div class="form-grid">${items(cloud?'rate perCall':'rate')}</div><p>0 表示未填写。按输入的单价估算，不复刻云厂商账单。</p></details>
      <div class="sheet-buttons">${old?`<button class="plain danger-link" type="button" data-remove-env="${id}">${icon('trash')}删除</button>`:`<button class="plain" type="button" data-create-env="${node||''}">改选环境</button>`}
        <span>${methodLink('参数依据',physical?'hardware':'scaling')}</span><button class="solid" id="submit-env" type="submit">${old?'保存配置':n?'创建并移入':'创建环境'}</button></div>
    </form>`,true);
  const form=$('#host-form');
  function previewHost(submit=false){
    const data=new FormData(form),next=clone(design),draft={...h};
    for(const [key,v] of data)draft[key]=key==='name'?v.trim():Number(v);
    if(old)next.hosts[next.hosts.findIndex(v=>v.id===id)]=draft;
    else (next.hosts??=[]).push(draft);
    if(n)next.nodes.find(v=>v.id===n.id).on=[draft.id];
    if(checkHostForm(form,draft,next,submit))return next;
  }
  form.oninput=()=>{previewHost();keepFormFocusVisible(form);};
  form.onfocusin=()=>keepFormFocusVisible(form);
  previewHost();
  form.onclick=e=>{
    const btn=e.target.closest('[data-shape]');if(!btn)return;
    const [,cores,ram,nic,diskMB]=L.shapes[btn.dataset.shape];
    for(const [key,v] of Object.entries({cores,ram,nic,diskMB,iops:3000}))form.elements.namedItem(key).value=v;
    for(const v of form.querySelectorAll('[data-shape]'))v.setAttribute('aria-pressed',String(v===btn));
    previewHost();
  };
  form.onsubmit=e=>{
    e.preventDefault();
    const next=previewHost(true);
    if(!next)return;
    try {
      L.validate(next);
      if(change(next)){
        closeSheet();changeSurface('deploy');revealHost(h.id);
        toast(hostById(h.id).name+' 已保存，可撤销');
      }
    }catch(err){form.querySelector('.form-error').textContent=err.message;}
  };
}
function removeEnv(id){
  const h=hostById(id);
  if(!h)return;
  const affected=design.nodes.filter(n=>n.on?.includes(id));
  openSheet('remove-env','删除部署环境',`<p>删除「${esc(h.name)}」会移除这组机器和策略。${affected.length?'其中 '+affected.length+' 个组件会保留，改用剩余位置或默认部署。':'所有组件保持不变。'}可以撤销。</p>
    <div class="inline-buttons"><button data-edit-env="${id}">取消</button><button class="solid" id="confirm-delete">删除环境</button></div>`);
  $('#confirm-delete').onclick=()=>{
    edit(d=>{
      d.hosts=d.hosts.filter(h=>h.id!==id);
      for(const n of d.nodes)if(n.on)n.on=n.on.filter(k=>k!==id);
    });
    closeSheet();
  };
}
function placementDialog(id){
  const n=getNode(id);if(!n||L.isSource(n))return;
  const c=analysis.plan.nodes.get(id),auto=!n.on?.length;
  if(c.managed){openNode(id,'choices');return;}
  const options=(design.hosts||[]).map(h=>{
    const why=L.hostReason(n,h),on=n.on?.includes(h.id);
    return `<label class="location-option"><input type="checkbox" name="place" value="${h.id}" data-mode-host="${h.kind}" ${on?'checked':''} ${why?'disabled':''}>
      ${stackMachines(h.units,1,h.kind)}<span><b>${esc(h.name)}</b><small>${esc(why||hostDescription(h))}</small></span></label>`;
  }).join('');
  openSheet('place','部署 · '+n.name,
    `<form id="place-form">
    <p>选多个自建主机组，实例会按机器轮流放置。一个弹性策略会接管该组件的副本数。</p>
    <label class="location-option"><input name="place" type="checkbox" value="" ${auto?'checked':''}>
      ${stackMachines(n.p.copies)}<span><b>自动独占</b>
      <small>每个实例一台按工作量估算的独立主机。</small></span></label>
    ${options}
    <button type="button" class="slim" data-create-env="${id}">${icon('plus')} 新建服务器或托管环境</button>
    <div id="place-count">${formNumber('copies','固定实例数','个',n.p.copies,L.ranges.copies)}</div>
    <div class="assignment-preview"></div>
    <div class="form-findings" hidden></div>
    <div class="sheet-buttons"><button class="plain" type="button" data-view="deploy">${icon('server')}部署全图</button>
      <button class="solid" id="place-save">应用部署</button></div></form>`);
  const form=$('#place-form'),all=[...form.querySelectorAll('[name=place]')],count=form.elements.namedItem('copies');
  function next(){
    const d=clone(design),node=d.nodes.find(v=>v.id===id);
    node.on=all.filter(t=>t.checked&&t.value).map(t=>t.value);
    node.p.copies=Number(count.value);
    return d;
  }
  function refresh(e){
    const el=e?.target;
    if(el?.name==='place'&&el.checked){
      for(const t of all)if(t!==el&&(!el.value||!t.value||el.dataset.modeHost!=='server'||t.dataset.modeHost!=='server'))t.checked=false;
    }
    if(!all.some(t=>t.checked))all[0].checked=true;
    const dynamic=all.some(t=>t.checked&&t.value&&t.dataset.modeHost!=='server');
    $('#place-count').hidden=dynamic;count.disabled=dynamic;
    if(dynamic)count.value=n.p.copies;
    const notes=form.querySelector('.form-findings');
    for(const el of form.querySelectorAll('[data-signal]'))delete el.dataset.signal;
    notes.hidden=true;notes.replaceChildren();
    if(!count.validity.valid)return;
    const d=L.validate(next()),a=L.analyze(d),plan=a.plan,c=plan.nodes.get(id);
    $('.assignment-preview').innerHTML=c.dynamic?
      `${icon(L.platforms[c.type][1])} ${esc(c.h.name)} · ${c.initial}–${c.max} 个实例，${L.pod(c.type)?'最多可调度 '+c.fit+' 个 Pod':'底层机器由平台管理'}。`:
      `${stackMachines(c.count,new Set(c.hosts.map(host=>shapeKey(plan.machines.get(host).spec))).size)}
      ${c.initial} 实例 · ${c.count} 台主机
      <small>${[...new Set(c.hosts.map(host=>shapeText(plan.machines.get(host).spec)))].join('　/　')}</small>`;
    if(!hintsOn)return;
    const items=reminders(L.diagnose(d,a,null).byNode.get(id)).filter(v=>
      ['pods','startup','container','shared','isolated','copies','rabbit','graph.keda','period','replication'].includes(v.code)||
      v.code.startsWith('machine.'));
    if(!items.length)return;
    for(const check of all)if(check.checked&&items.some(v=>!v.groups.length||v.groups.includes(check.value)))
      check.closest('label').dataset.signal=priority(items);
    if(items.some(v=>matchesField(v,'part',id,'copies')))count.dataset.signal=priority(items);
    notes.hidden=false;
    notes.innerHTML=items.slice(0,3).map(v=>`<div data-signal="${v.level}">${icon('warning')}<span>${esc(hintMessage(v))}</span></div>`).join('');
  }
  form.oninput=refresh;refresh();
  form.onsubmit=e=>{
    e.preventDefault();if(!change(next(),{selection:id,pane:'node'}))return;
    closeSheet();toast('已调整 '+n.name+' 的部署');
  };
}
function hostDescription(h){
  if(h.kind==='server')return h.units+' 台 · '+shapeText(h)+' / 台';
  return (L.pod(h.kind)?h.units+' 台 · ':'')+L.platforms[h.kind][0]+' · '+h.min+'–'+h.max+' 实例';
}
function placeOn(id,target,additive=false){
  const n=getNode(id),h=hostById(target);
  if(!n||L.isSource(n)||L.managed.has(n.type))return;
  if(target&&!h)return;
  const reason=h&&L.hostReason(n,h);if(reason)return toast(reason,true);
  const together=h&&additive&&h.kind==='server'&&n.on?.every(hid=>hostById(hid).kind==='server');
  if(edit(d=>{
    const node=d.nodes.find(v=>v.id===id);
    node.on=!h?[]:together?[...new Set([...n.on,h.id])]:[h.id];
  },{selection:id,pane:'node'}))toast(n.name+' 已移至'+(h?'「'+h.name+'」':'默认环境')+'，可撤销');
}
function hostStats(ids) {
  if(!result)return [];
  const set=new Set(ids);
  return result.resources.hosts.filter(m=>set.has(m.id));
}
const pctWidth=ratio=>clamp(ratio*100,0,100).toFixed(3)+'%';
function resourceMeters(machines,summary=false) {
  if(!machines.length)return '';
  const pick=(fn)=>Math.max(...machines.map(fn));
  const values=[
    ['CPU',pick(m=>m.peak.cpu),'cpu'],
    ['内存',pick(m=>m.peak.mem/m.limit.ram),'ram'],
    ['磁盘 I/O',pick(m=>m.peak.io),'io'],
    ['网卡',pick(m=>Math.max(m.peak.rx,m.peak.tx)),'nic'],
    ['已用空间',pick(m=>m.peak.volume/m.limit.storage),'disk'],
    ['文件句柄',pick(m=>m.peak.files/m.limit.files),'fd']
  ];
  const nic=machines.some(m=>m.limit.net);
  const issues=reminders([...new Set(machines.flatMap(m=>inspection().byUnit.get(m.id)||[]))]);
  return `<div class="resource-meters">${values.map(([label,v,key],index)=>{
    const flags=issues.filter(i=>i.meter===key);
    if(summary&&index>=4&&!flags.length)return '';
    return `<span class="resource-meter" data-meter="${key}"${summaryMark(flags)}>
      <span>${label}<b>${flags.length?icon('warning'):''}${key==='nic'&&!nic?'未建模':percent(v*100,1)}</b></span>
      <i><i style="width:${pctWidth(v)}"></i></i></span>`;
  }).join('')}</div>`;
}
function workloadCount(n) {
  const c=analysis.plan.nodes.get(n.id),w=result?.resources.workloads[n.id];
  if(c.dynamic)return w?.peakOnline??c.initial;
  return c.initial;
}
function workloadChip(n,extra='',placement=false){
  const c=analysis.plan.nodes.get(n.id),w=result?.resources.workloads[n.id],num=workloadCount(n);
  const text=c.dynamic?c.initial+'–'+c.max+' 实例'+(w?' · 峰值 '+num:''):num+' 实例 · '+c.count+' 台';
  const place=placement?': '+(n.on?.length>1?'多个位置':placementTitle(c)):'';
  const issues=reminders(inspection().byNode.get(n.id));
  return `<button class="work-chip" draggable="true" data-workload="${n.id}" data-place="${n.id}" ${issues.length?summaryMark(issues):'title="拖动或点选部署 · '+esc(n.name+place)+'"'}>
    ${stackedPart(n,num)}<span><b>${esc(n.name)}</b><small>${esc(extra||text)}</small></span><i class="grip"></i></button>`;
}
function deploymentShelf(){
  const placeable=design.nodes.filter(n=>!L.isSource(n)&&!L.managed.has(n.type));
  const other=design.nodes.filter(n=>!placeable.includes(n));
  return `<aside class="deployment-shelf">
    <h2>画布组件 <span class="count">${placeable.length}</span></h2>
    <p>拖到目标环境，或点击选择位置。</p>
    <div class="shelf-list">${placeable.map(n=>workloadChip(n,'',true)).join('')||'<p>画布中暂无可部署组件。</p>'}</div>
    <details id="more-parts"><summary>${icon('plus')} 从组件库新建 ${icon('chevron')}</summary>
      <p>拖到环境上直接部署，或点击放到默认位置。新组件仍需在拓扑连线。</p>
      <div class="shelf-list">${Object.values(L.catalog).filter(c=>c.family!=='source'&&!L.managed.has(c.type)).map(c=>
       `<button class="plain" draggable="true" data-create-part="${c.type}">${emblem(c.type)}${esc(c.title)}</button>`).join('')}</div></details>
    ${other.length?`<div class="shelf-others"><h3>外部与托管</h3>
      ${other.map(n=>`<button class="plain" data-open-node="${n.id}">${emblem(n.type)}${esc(n.name)}${icon('next')}</button>`).join('')}
      <p>流量源和供应商托管服务无需自建主机，可在组件参数中配置。</p></div>`:''}
  </aside>`;
}
function revealHost(id){
  requestAnimationFrame(()=>{
    const el=Array.from(document.querySelectorAll('[data-drop-env]')).find(v=>v.dataset.dropEnv===id);
    el?.scrollIntoView({block:'nearest'});
    el?.querySelector('[data-edit-env]')?.focus({preventScroll:true});
  });
}
function allocationSummary(h) {
  const list=reminders(inspection().byHost.get(h.id)),tags=[];
  const tag=(keys,label)=>{
    const fields=keys.split(' '),issues=list.filter(v=>fields.some(key=>matchesField(v,'host',h.id,key)));
    const key=fields.find(k=>issues.some(v=>matchesField(v,'host',h.id,k)));
    tags.push(issues.length?`<button class="plain spec-target" data-locate="host/${h.id}/${key}"${summaryMark(issues)}>${icon('warning')}${esc(label)}</button>`:'<span>'+esc(label)+'</span>');
  };
  if(L.metal(h.kind)){
    tag('units',h.units+' 台');tag('cores',pretty(h.cores)+' 核 / 台');tag('ram reserve',mib(h.ram)+' / 台');
    tag('diskMB',pretty(h.diskMB)+' MiB/s');tag('iops',pretty(h.iops)+' IOPS');tag('nic',pretty(h.nic)+' Mbit/s');
    for(const key of ['files','storage'])if(list.some(v=>matchesField(v,'host',h.id,key)))tag(key,pretty(h[key],3)+(key==='files'?' 句柄':' GiB 磁盘'));
  }
  if(h.kind!=='server'){
    if(h.kind==='lambda')tag('podRAM',pretty(h.podRAM/1769,2)+' 核 / 实例');
    else tag('podCPU',pretty(h.podCPU,2)+' 核 / 实例');
    tag('podRAM',mib(h.podRAM)+' / 实例');
    tag('max min',h.min+'–'+h.max+' 实例 / 组件');
    if(h.kind!=='lambda')tag('period','每 '+h.period+' s 采样');
    if(h.kind!=='keda'&&h.kind!=='lambda')tag('target',h.target+'% 目标');
    if(!L.metal(h.kind))tag('timeout','超时 '+h.timeout+' s');
  }
  if(h.down&&L.metal(h.kind))tag('down at',h.at+' s 起停机 '+h.down+' s');
  return '<div class="spec-line">'+tags.join('')+'</div>'+reminderStrip(list,'host/'+h.id);
}
function groupCard(h){
  const ns=design.nodes.filter(n=>n.on?.includes(h.id));
  const ms=[...analysis.plan.machines.values()].filter(m=>m.group===h.id),ids=ms.map(m=>m.id);
  const reports=hostStats(ids),physical=L.metal(h.kind);
  const cards=ns.map(n=>{
    const c=analysis.plan.nodes.get(n.id);
    const here=c.slots.filter(v=>v.host&&analysis.plan.machines.get(v.host)?.group===h.id);
    const more=c.dynamic?'':here.length+'/'+c.initial+' 实例 · '+new Set(here.map(v=>v.host)).size+' 台';
    return workloadChip(n,more);
  }).join('');
  const total=ns.reduce((v,n)=>v+workloadCount(n),0);
  return `<article class="host-block" data-drop-env="${h.id}">
    <div class="host-title">
      <span class="host-visual">${stackMachines(h.units,1,h.kind)}</span>
      <div><h3>${esc(h.name)}</h3><small>${L.platforms[h.kind][0]} · ${physical?h.units+' 台':'托管执行环境'}</small></div>
      <button class="plain" data-edit-env="${h.id}" aria-label="编辑 ${esc(h.name)}">${icon('sliders')}配置</button>
    </div>
    ${allocationSummary(h)}
    <div class="drop-tray">${cards||`<p>${icon('plus')}拖入组件，或点这里选择</p>`}
      <button class="add-here plain" data-enroll="${h.id}" aria-label="给 ${esc(h.name)} 添加组件">${icon('plus')}</button></div>
    ${reports.length?resourceMeters(reports,true):''}
    <div class="host-foot">
      <small>${physical?'启动内存最高 '+mib(Math.max(...ms.map(m=>m.ram))):(total?'各服务峰值合计 '+total+' 实例':'暂无工作负载')}</small>
      <button class="plain" data-trial-environment="${h.id}" ${modelIssues.length?'disabled':''}>${icon('bars')}参数对比</button>
      <button class="plain" data-resources="${h.id}" ${!ids.length?'disabled':''}>${icon('pulse')}资源明细 ${icon('next')}</button></div>
  </article>`;
}
function autoRow(n){
  const c=analysis.plan.nodes.get(n.id),ms=hardwareFor(c),first=ms[0],stat=hostStats(c.hosts);
  const status=c.dynamic?hostDescription(c.h):shapeText(first.spec)+' / 台';
  return `<div class="auto-item">
    ${workloadChip(n)}
    <div class="auto-spec">${stackMachines(c.count,1,c.type)}<span>${esc(status)}<small>${c.dynamic?'平台管理底层主机':'每台磁盘 '+mib(first.spec.storage*1024)+' · '+pretty(first.spec.diskMB)+' MiB/s'}</small></span></div>
    <div>${resourceMeters(stat,true)}${reminderStrip(inspection().byNode.get(n.id),'node/'+n.id)}</div>
    <button class="plain" data-resources="${n.id}" aria-label="查看 ${esc(n.name)} 资源">${icon('pulse')} 明细 ${icon('next')}</button>
  </div>`;
}
function renderDeployment(){
  const panel=$('#deployment'),hosts=design.hosts||[];
  const editing=document.activeElement?.dataset.editEnv;
  const auto=design.nodes.filter(n=>!n.on?.length&&!L.isSource(n)&&!L.managed.has(n.type));
  const more=$('#more-parts')?.open,scroll=$('.deployment-shelf')?.scrollTop||0,board=$('.host-board')?.scrollTop||0;
  panel.innerHTML=deploymentShelf()+`<div class="host-board"><div class="board-wrap">
    <div class="view-intro">
      <div><h2>部署与资源</h2>
        <p>${esc(design.name)} · ${design.flow.seconds} 秒${L.modes[design.flow.mode]}流量 · ${result?'显示各机资源峰值':modelIssues.length?'静态检查':'计算中…'}</p></div>
      <div class="view-actions">${historyControls()}
        <button class="outline-btn" data-view="overview">${icon('dashboard')}检查系统</button>
        <button class="solid" data-create-env="" id="new-environment">${icon('plus')}新建环境</button></div>
    </div>
    ${modelAlert()}
    ${hosts.length?`<div class="host-grid">${hosts.map(groupCard).join('')}</div>`:
      `<div class="welcome-hosts">
        <div class="merge-illustration" aria-hidden="true">${emblem('service')}${emblem('rabbit')}${emblem('mysql')}${icon('arrow')}${stackMachines(1)}</div>
        <div><h3>哪些组件应该共用一台机器？</h3>
          <p>新建主机，拖入已有组件，观察它们如何争用 CPU、内存和磁盘。也可以比较按需扩容与常驻实例。</p>
          <div class="view-actions"><button class="solid" data-platform="server">${icon('plus')}创建服务器</button>
            <button data-create-env="">${icon('cloud')}容器与函数</button>
            <button class="plain" data-example="shared">试试混部示例 ${icon('arrow')}</button></div>
        </div>
      </div>`}
    <section class="automatic" data-drop-env="">
      <div class="auto-heading"><div><h3>默认部署</h3>
        <p>每个常规实例使用一台独立主机，按工作量估算初始规格。拖回这里可取消手动部署。</p></div>
        ${methodLink('估算规则','hardware')}</div>
      <div class="auto-list">${auto.map(autoRow).join('')||'<p class="drop-back">拖入组件，恢复默认部署</p>'}</div>
    </section>
    <div class="placement-key">${stackedPart({type:'service'},3)} 实例叠放 ${stackMachines(3)} 同规格主机 ${stackMachines(3,3)} 多规格主机 <span>最多画三层，完整数量看标注。</span></div>
    ${hosts.length?'':`<div class="starter-links">其他实验 ${['elastic','queueScale','functions'].map(k=>`<button data-example="${k}">${L.examples[k][0]}</button>`).join('')}</div>`}
    </div></div>`;
  if(more)$('#more-parts').open=true;
  $('.deployment-shelf').scrollTop=scroll;$('.host-board').scrollTop=board;
  if(editing)panel.querySelector('[data-edit-env="'+editing+'"]')?.focus({preventScroll:true});
}
function enroll(id){
  const h=hostById(id);if(!h)return;
  let rows='';
  for(const n of design.nodes){
    if(L.isSource(n))continue;
    const why=L.hostReason(n,h),current=n.on?.includes(id);
    rows+=`<button data-transfer="${n.id}" data-dest="${id}" ${why||current?'disabled':''}>
      ${emblem(n.type)}<span><b>${esc(n.name)}</b><small>${esc(current?'已在这里':why||placementTitle(analysis.plan.nodes.get(n.id)))}</small></span>${icon(current?'check':'arrow')}</button>`;
  }
  const parts=Object.values(L.catalog).filter(c=>!L.hostReason(c,h));
  openSheet('enroll','添加到 '+h.name,
    `<p>点击将该组件所有实例移到这里，原有连线不变。选多个位置请点组件本身。</p>
    <div class="platform-list">${rows||'<p>暂时没有可移动的组件。</p>'}</div>
    <div class="inline-buttons"><select id="add-from-catalog" aria-label="新建组件类型">${chooser(parts.map(c=>[c.type,c.title]),'service')}</select>
      <button class="solid" data-insert-at="${id}">${icon('plus')}新建并部署</button></div>`);
}
function initPlacement(){
  const root=$('#deployment');
  let active=null;
  function incompatible(target){
    const h=hostById(target.dataset.dropEnv);
    if(!h||!active)return '';
    const n=active.id?getNode(active.id):L.makeNode('test',active.type,0,0);
    const why=L.hostReason(n,h);
    return why?'「'+n.name+'」不能放在「'+h.name+'」。'+why:'';
  }
  function clear(){
    for(const el of root.querySelectorAll('.drop-ready')){
      el.classList.remove('drop-ready');el.removeAttribute('data-rejected');
    }
  }
  root.addEventListener('dragstart',e=>{
    const el=e.target.closest('[data-workload],[data-create-part]');
    if(!el)return;
    active={id:el.dataset.workload,type:el.dataset.createPart};
    e.dataTransfer.effectAllowed=active.id?'move':'copy';
    e.dataTransfer.setData('application/x-lab-placement',JSON.stringify(active));
  });
  root.addEventListener('dragend',()=>{active=null;clear();});
  root.addEventListener('dragover',e=>{
    if(!active)return;
    const el=e.target.closest('[data-drop-env]');
    if(!el){clear();return;}
    e.preventDefault();e.dataTransfer.dropEffect=active.id?'move':'copy';
    if(!el.classList.contains('drop-ready')){
      clear();el.classList.add('drop-ready');
      const why=incompatible(el);
      if(hintsOn&&why)el.dataset.rejected=why;
    }
  });
  root.addEventListener('dragleave',e=>{if(!root.contains(e.relatedTarget))clear();});
  root.addEventListener('drop',e=>{
    const el=e.target.closest('[data-drop-env]');
    if(!active||!el)return;
    e.preventDefault();clear();
    const why=incompatible(el);
    const info=active;active=null;
    if(why){
      root.querySelector('.rejected-note')?.remove();
      const box=document.createElement('div');
      box.className='rejected-note';box.setAttribute('role','alert');
      box.innerHTML=icon('warning')+'<span>'+esc(why)+'</span><button type="button" class="plain" aria-label="关闭部署提示">'+icon('close')+'</button>';
      box.querySelector('button').onclick=()=>box.remove();
      el.querySelector('.drop-tray').before(box);
      box.scrollIntoView({block:'nearest'});return;
    }
    const id=el.dataset.dropEnv;
    if(info.id)placeOn(info.id,id,e.shiftKey);
    else if(info.type)addComponent(info.type,null,null,id);
  });
  root.addEventListener('click',e=>{
    const el=e.target.closest('.drop-tray');
    if(el&&!e.target.closest('button'))enroll(el.closest('[data-drop-env]').dataset.dropEnv);
  });
}
