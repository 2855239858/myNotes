// Every lens uses the same run. Totals are never reconstructed by adding
// independently sampled node counters or by averaging per-second percentiles.
let lens='architect';
const labels={architect:['架构','layout'],user:['用户','people'],business:['业务','wallet']};
const eventNames={grow:'申请扩容',shrink:'请求缩容',ready:'实例就绪',recover:'恢复',stop:'停机',blocked:'无法启动',evict:'内存超限重启',checkpoint:'快照未写入'};
function roleMetric(name,value,hint,tone='',key=''){
  const inner=`<span>${esc(name)}</span><strong>${esc(value)}</strong><small>${esc(hint)}</small>`;
  const alerts=reminders(inspection().byMetric.get(key));
  return alerts.length?`<button class="role-metric flagged" data-locate="goal//${key}"${summaryMark(alerts)}>${icon('warning')}${inner}</button>`:
    `<div class="role-metric ${tone}">${inner}</div>`;
}
const sectionBox=(title,content,action='')=>`<section class="report-box"><div class="box-title"><h3>${title}</h3>${action}</div>${content}</section>`;
function trend(series,unit='',minMax=0){
  const count=series[0][2].length;
  if(!count)return '<p>暂无逐秒记录。</p>';
  const high=Math.max(minMax,...series.flatMap(([, ,values])=>values.filter(Number.isFinite)),.01);
  const w=540,h=144,x=i=>46+477*i/count,y=v=>113-96*v/high;
  let out=`<div class="trend"><div class="trend-key">${series.map(([title,color])=>`<span style="--key:var(--curve-${color})">${esc(title)}</span>`).join('')}</div>
    <svg viewBox="0 0 ${w} ${h}" role="img" aria-label="按秒显示${esc(series.map(v=>v[0]).join('和'))}">`;
  for(const v of [0,high/2,high]){
    const label=v>=1000?short(v):pretty(v,high<1?3:1);
    out+=`<text x="39" y="${y(v)+4}" text-anchor="end">${label}${unit}</text><path class="gridline" d="M46 ${y(v)}H523"/>`;
  }
  const step=Math.ceil(count/4);
  for(let i=0;i<count;i+=step)if(i===0||i<count-step*.6)out+=`<text x="${x(i)}" y="133" text-anchor="middle">${i}s</text>`;
  out+=`<text x="523" y="133" text-anchor="end">${count}s</text>`;
  for(const [,color,values] of series){
    let path='',start=true;
    values.forEach((v,i)=>{
      if(v==null){start=true;return;}
      path+=(start?'M'+x(i)+' ':'V')+y(v)+'H'+x(i+1);start=false;
    });
    out+=`<path vector-effect="non-scaling-stroke" d="${path}" fill="none" stroke="var(--curve-${color})" stroke-linejoin="round" stroke-width="1.8"/>`;
  }
  return out+'</svg></div>';
}
function modelAlert(){
  const notice=$('#notice');
  const message=modelIssues[0]||(!result&&!notice.hidden&&$('#run-state').textContent==='待调整'?notice.textContent:'');
  return message?`<div class="model-alert">${icon('warning')}<span>${esc(message)}</span>
    <button data-view="map">回到拓扑</button></div>`:'';
}
function goalsDialog(){
  const g=design.goals||L.goalDefaults;
  const keys={p95:['响应时间目标','ms'],success:['最低成功率','%'],slo:['最低按时成功率','%'],
    value:['每笔未成功价值','元'],hourly:['主机默认时价','元 / 台'],budget:['本轮成本上限','元']};
  const row=k=>formNumber(k,...keys[k],g[k],L.goalLimits[k]);
  const checks={durable:'已确认写入要能抵御单点故障',strong:'读请求需要看到最新提交',ordered:'消息按业务键有序',isolate:'关键组件需要分散到不同主机'};
  openSheet('goals','设置系统目标',
    `<form id="goal-form">
      <div class="form-findings" hidden></div>
      ${groupInputs('用户体验',row('p95')+row('success')+row('slo'),'P95 只统计成功请求。按时成功率用目标时限内成功的入口请求数除以全部发出量。')}
      <fieldset class="host-set"><legend>技术约束</legend>
        ${Object.entries(checks).map(([k,v])=>`<label class="goal-check"><input type="checkbox" name="${k}" ${g[k]?'checked':''}>${v}</label>`).join('')}
        <p>只提示可由当前配置确定的冲突和验证事项。副本、隔离和顺序保证还需检查应用与真实集群。</p></fieldset>
      ${groupInputs('成本与业务假设',row('value')+row('hourly')+row('budget'),'0 表示未提供。每个入口请求视为一笔独立业务。主机单价可在环境内覆盖，托管执行环境单独定价。')}
      <div class="sheet-buttons"><button type="button" id="default-goals" class="plain">恢复初始值</button>
        <button type="submit" class="solid">应用目标</button></div></form>`,true);
  const form=$('#goal-form');
  const refresh=()=>{
    const changed=Object.keys(g).some(key=>{
      const el=form.elements.namedItem(key);
      return (el.type==='checkbox'?Number(el.checked):el.valueAsNumber)!==g[key];
    });
    hintForm(form,changed?[]:inspection().issues,'goal','');
  };
  form.oninput=refresh;refresh();
  $('#default-goals').onclick=()=>{
    for(const key of Object.keys(L.goalDefaults)){
      const el=form.elements.namedItem(key);
      if(el.type==='checkbox')el.checked=!!L.goalDefaults[key];else el.value=L.goalDefaults[key];
    }
    refresh();
  };
  form.onsubmit=e=>{
    e.preventDefault();
    const data=new FormData(form),goals={};
    for(const key of Object.keys(L.goalDefaults))goals[key]=key in checks?Number(data.has(key)):Number(data.get(key));
    if(edit(d=>d.goals=goals))closeSheet();
  };
}
function machineKey(m){
  const n=getNode(m.members[0]?.id);
  return hostById(m.group)?.id||n?.id;
}
function machineTrend(m){
  if(!m.timeline.length)return '<p>超过 512 个机器或执行环境时只保存峰值。</p>';
  return trend([['CPU','green',m.timeline.map(t=>100*t.cpu)],['内存','blue',m.timeline.map(t=>100*t.mem/m.limit.ram)],
    ['磁盘 I/O','orange',m.timeline.map(t=>100*t.io)],['收发较高方向','violet',m.timeline.map(t=>100*Math.max(t.tx,t.rx))]],'%',100);
}
function runtimeEvents(events){
  if(!events.length)return '<p>这段时间内未触发扩缩或停机事件。</p>';
  return `<div class="runtime-events">${events.map(v=>{
    const machine=analysis.plan.machines.get(v.host),node=getNode(v.node);
    const reason=L.reasons[v.reason]||'';
    const detail=v.detail!=null?['grow','shrink','ready'].includes(v.type)?pretty(v.detail)+' 实例':mib(v.detail):'';
    return `<div><time>${pretty(v.t/1000,3)} s</time><span>${esc(node?.name||machine?.label||'主机')}</span><strong>${eventNames[v.type]} ${esc(reason||detail)}${reason&&detail?' · '+detail:''}</strong></div>`;
  }).join('')}</div>`;
}
function workloadTrend(n){
  const s=result.nodes[n.id],w=result.resources.workloads[n.id],c=analysis.plan.nodes.get(n.id);
  return sectionBox(esc(n.name)+' · 扩缩过程',
    trend([['期望实例','orange',s.timeline.map(t=>t.desired)],['在线实例','green',s.timeline.map(t=>t.up)]],'',1)+
    `<p>${L.platforms[c.type][0]} · 期望峰值 ${w.desiredPeak}，在线峰值 ${w.peakOnline}，启动 ${w.coldStarts} 次。${hintsOn&&c.fit<c.max?'节点池最多可放 '+c.fit+' 个。':''} 逐秒图显示秒末状态。</p>`,
    `<button class="plain" data-place="${n.id}">调整部署 ${icon('next')}</button>`);
}
function resourceDialog(key,unit){
  const group=hostById(key),node=group?null:getNode(key);
  const list=[...analysis.plan.machines.values()].filter(m=>group?m.group===key:m.members.some(v=>v.id===key));
  if(!list.length)return;
  const first=list.find(m=>m.id===unit)||list[0];
  const names=[...new Set(list.flatMap(m=>m.members.map(v=>v.id)))].map(getNode);
  const title=group?.name||node.name;
  openSheet('resources','资源明细 · '+title,
    `<div class="unit-pick"><select aria-label="选择主机或执行环境" id="machine-unit">${chooser(list.map(m=>[m.id,m.label+' · '+shapeText(m.spec)]),first.id)}</select>
    ${group?`<button data-edit-env="${group.id}">${icon('sliders')}编辑环境</button>`:`<button data-place="${key}">${icon('server')}部署位置</button>`}</div>
    <div id="machine-report"></div>
    ${result?names.filter(n=>analysis.plan.nodes.get(n.id).dynamic).map(workloadTrend).join(''):''}`,true);
  function display(){
    const m=analysis.plan.machines.get($('#machine-unit').value),h=m.spec;
    const r=result?.resources.hosts.find(v=>v.id===m.id);
    const rows=m.members.map(v=>{
      const n=getNode(v.id),c=analysis.plan.nodes.get(v.id),slot=c.slots[v.index];
      return [`<button class="plain pick" data-open-node="${n.id}">${esc(n.name)} #${v.index+1}</button>`,slot.initial?'初始分配':'扩容候选',
        mib(slot.ram),mib(slot.vol),pretty(slot.fd),c.lanes];
    });
    const data=rows.length?table(['实例','放置','常驻预算','已有文件','常驻连接','并行槽'],rows):'<p>此主机尚无组件。</p>';
    const perGroup=result?names.map(n=>{
      const v=result.resources.workloads[n.id];
      return [esc(n.name),timeText(v.cpuMs),timeText(v.cpuWait),timeText(v.ioWait),pretty(v.throttled),mib(v.diskMiB),mib(v.bytesWritten/1048576)];
    }):[];
    const events=result?.resources.events.filter(v=>v.host===m.id||!v.host&&names.some(n=>n.id===v.node))||[];
    const info=r?`<h3>资源峰值</h3>${resourceMeters([r])}
      <p>实际内存峰值 ${mib(r.peak.mem)}，最高分配请求 ${mib(Math.max(r.maxDemand,r.peak.mem))}，本机内存上限 ${mib(h.ram)}。${r.blocked?'初始资源不足，无法启动。':''}
      OOM ${r.oom} 次。磁盘占用最高 ${mib(r.peak.volume)}，文件描述符峰值 ${pretty(r.peak.files)}。</p>
      ${machineTrend(r)}
      ${r.timeline.length?`<label class="second-inspect">查看某一秒<input id="resource-second" type="range" min="0" max="${r.timeline.length-1}" value="0"><span id="resource-time"></span></label>
      <div id="resource-sample"></div>`:''}
      ${events.length?'<h3>相关事件</h3>'+runtimeEvents(events):''}`:'<p>运行后可检查资源峰值和逐秒变化。</p>';
    $('#machine-report').innerHTML=`<p>${shapeText(h)} · 系统预留 ${mib(h.reserve)} · 磁盘 ${mib(h.storage*1024)} · ${pretty(h.diskMB,2)} MiB/s · ${pretty(h.iops)} IOPS · ${h.nic?pretty(h.nic)+' Mbit/s':'网卡未建模'} · ${pretty(h.files)} 句柄</p>
      ${reminderStrip(inspection().byUnit.get(m.id),'unit/'+m.id)}${info}<h3>本机分配</h3>
      <p>启动预算 ${mib(m.ram)}，包括预留。缓存、堆、进程和数据量只计已设置的项目。${m.reservedCPU?'含扩容候选，最多预留 '+pretty(m.reservedCPU,2)+' 核与 '+mib(m.reservedRAM)+'。':''}</p>${data}
      ${perGroup.length?'<h3>组件开销 · 跨全部实例累计</h3>'+table(['组件','CPU 时间','等 CPU','额外 I/O 等待','CPU 受限次数','磁盘读写提交量','新增持久数据'],perGroup)+
        '<p>各任务时间相加可能超过观察时长。提交量包含已发给磁盘的读、写和临时文件，含已中断任务的已提交部分。新增量统计成功写入的消息或对象，含冗余，不扣已确认或过期的数据。</p>':''}
      <p>${methodLink('查看资源统计口径','hardware')}</p>`;
    if(r?.timeline.length){
      const slider=$('#resource-second');
      slider.oninput=()=>{
        const i=+slider.value,v=r.timeline[i];
        $('#resource-time').textContent=i+'–'+(i+1)+' s';
        $('#resource-sample').textContent=(v.up?'主机可用':'停机')+' · CPU '+percent(v.cpu*100)+' · 内存 '+mib(v.mem)+
          ' · 磁盘忙 '+percent(v.io*100)+' · 占用 '+mib(v.volume)+' · 句柄 '+pretty(v.files)+(h.nic?' · 收 '+percent(v.rx*100)+' · 发 '+percent(v.tx*100):'');
      };
      slider.oninput();
    }
  }
  $('#machine-unit').onchange=display;display();
}
function architectureReport(i){
  const r=result;
  const bottleneck=analysis.bottleneck;
  const critical=i.issues.filter(v=>v.level==='bad').length;
  const cards=roleMetric('自管主机',pretty(i.physical)+' 台','含默认独占与节点池')+
    roleMetric('常规实例',pretty(i.fixed)+' 个',i.services+' 个弹性工作负载 · '+i.external+' 个托管产品')+
    roleMetric('预计峰值输入',pretty(analysis.peak)+' RPS',L.modes[design.flow.mode]+'流量')+
    roleMetric('理想稳态上限',bottleneck?pretty(bottleneck.cap)+' RPS':'—',bottleneck?hintsOn?bottleneck.name+' · '+bottleneck.kind:'理想稳态估算':'尚无数据路径');
  const groups=new Map();
  for(const m of r?.resources.hosts||[]){
    if(!m.members.length)continue;
    const name=machineKey(m);if(!groups.has(name))groups.set(name,[]);
    groups.get(name).push(m);
  }
  const pressures=[...groups.entries()].map(([key,ms])=>{
    const h=hostById(key),n=h?null:getNode(key);
    const worst=[...ms].sort((a,b)=>Math.max(b.peak.cpu,b.peak.io,b.peak.mem/b.limit.ram)-Math.max(a.peak.cpu,a.peak.io,a.peak.mem/a.limit.ram))[0];
    return `<button class="plain host-observation" data-resources="${key}" data-unit="${worst.id}">
      <span>${stackMachines(ms.length,1,ms[0].kind)}<strong>${esc(h?.name||n?.name)}</strong>${icon('next')}</span>
      ${resourceMeters(ms,true)}</button>`;
  }).join('');
  const dynamic=design.nodes.filter(n=>analysis.plan.nodes.get(n.id).dynamic);
  const events=r?.resources.events||[];
  const findings=hintsOn?sectionBox('配置与运行诊断',diagnosticList(i.issues),
    `<span class="flag-count">${critical} 项异常 · ${i.issues.filter(v=>v.level==='risk').length} 项提醒</span>`):'';
  const timeline=events.length?sectionBox('调度与故障记录',runtimeEvents(events)+'<p>按发生顺序保留前 300 个事件。</p>'):'';
  return `<div class="role-grid">${cards}</div><div class="report-grid"><div>${findings}${r?dynamic.map(workloadTrend).join(''):''}${timeline}</div>
    <div>${pressures?sectionBox('环境资源峰值',pressures+'<p>每项取组内单机最高值。CPU、磁盘和网卡逐秒取峰，内存按分配瞬间取峰。</p>',
      '<button class="plain" data-view="deploy">管理部署 '+icon('next')+'</button>'):''}
      ${sectionBox('检查范围','<p>根据当前输入、部署和已设置的约束检查。性能来自教学模型。缓存、常驻进程、额外读写等未校准项会影响资源估算，线上容量仍需压测。</p>'+methodLink('模型、默认值与测量方法'))}</div></div>`;
}
function latencyReport(i){
  const r=result,g=i.g;
  if(!r)return '';
  const ratio=(v,total)=>total?percent(v*100/total,2):'—';
  const score=(v,idx)=>roleMetric(v.name,v.value==null?'—':v.unit==='%'?percent(v.value,2):timeText(v.value),
    '目标 '+(v.dir==='le'?'≤ ':'≥ ')+pretty(v.target,3)+' '+v.unit+(v.value==null?' · 无样本':hintsOn?v.pass?' · 达到':' · 未达到':''),
    !hintsOn||v.value==null?'':v.pass?'good':'bad',['p95','success','slo'][idx]);
  const stats=i.scores.map(score).join('')+roleMetric('P99 延迟',timeText(r.p99),'P50 为 '+timeText(r.p50));
  const outcomes=[['按时成功',r.timely,'green'],['成功但超时限',r.ok-r.timely,'orange'],['显式失败',r.failed,'pink'],['未完成',r.open,'grey']];
  const bar=`<div class="outcome-strip">${outcomes.map(([key,v,color])=>`<span style="flex:${v};background:var(--curve-${color})" title="${key} ${v}"></span>`).join('')}</div>
    <div class="outcomes">${outcomes.map(([k,v,color])=>`<div><span style="--key:var(--curve-${color})">${k}</span><b>${pretty(v)}</b><small>${ratio(v,r.sent)}</small></div>`).join('')}</div>
    <p>共发出 ${pretty(r.sent)} 次。时限为 ${timeText(g.p95)}，成功但晚到仍计入成功。${r.background.enabled?'已入队就返回的调用只计到发布成功，交付结果见业务视角。':''}</p>`;
  const flow=trend([['发出','blue',r.timeline.map(v=>v.sent)],['完成','green',r.timeline.map(v=>v.ok)],['失败','pink',r.timeline.map(v=>v.failed)]]);
  const latency=trend([['每秒成功 P95 · ms','violet',r.timeline.map(v=>v.p95)],['时限','orange',r.timeline.map(()=>g.p95)]]);
  const worst=r.timeline.reduce((idx,v,index)=>(v.p95??-1)>(r.timeline[idx]?.p95??-1)?index:idx,0);
  const status=r.timeline[worst];
  return `<div class="role-grid">${stats}</div><div class="report-grid"><div>
    ${sectionBox('每次请求的结局',bar,'<button class="plain" data-action="trace" '+(r.sent?'':'disabled')+'>追踪请求 '+icon('next')+'</button>')}
    ${sectionBox('成功延迟',latency+'<p>按完成秒统计，空缺表示该秒没有成功响应。'+(status?.p95!=null?'最慢一秒在 '+worst+'–'+(worst+1)+' s，P95 为 '+timeText(status.p95)+'。':'')+'</p>')}</div>
    <div>${sectionBox('流量与完成',flow+'<p>输入结束后最多等待 '+design.flow.drain+' 秒。最高同时未结算 '+pretty(r.openPeak)+' 次。</p>')}
    ${hintsOn?sectionBox('影响响应的因素',diagnosticList(i.issues.filter(v=>v.level!=='info').slice(0,6))):''}</div></div>`;
}
function businessReport(i){
  const r=result;if(!r)return '';
  const b=r.background,g=i.g,cost=i.amounts,price=x=>'¥'+pretty(x,5);
  const budget=!hintsOn?(g.budget?'预算 '+price(g.budget):'已定价项目'):g.budget&&cost.priced?cost.amount>g.budget?'已知费用超出预算':cost.missing?'仍有项目未定价':'在本轮预算内':'填写单价与预算后核算';
  const stats=roleMetric('按时完成',pretty(r.timely)+' 笔','共 '+pretty(r.sent)+' 笔入口请求')+
    roleMetric('待核实',pretty(r.failed+r.open)+' 笔','失败或截止未得到结果',hintsOn&&(r.failed+r.open)?'bad':'')+
    roleMetric('涉及业务价值',g.value?price(cost.exposure):'未设单价','待核实笔数 × 每笔价值')+
    roleMetric('本轮已知成本',cost.priced?price(cost.amount):'未设单价',budget,hintsOn&&cost.priced&&g.budget&&cost.amount>g.budget?'bad':'','budget');
  const follow=b.enabled?`<div class="outcomes">${[['入队成功',b.published],['已确认',b.acked],['耗尽重试',b.failed],['未确认',b.pending]].map(([k,v])=>
    `<div><span>${k}</span><b>${pretty(v)}</b></div>`).join('')}</div>
    <p>${b.published?'后台未交付比例 '+percent(b.loss,2)+'，最高在途 '+pretty(b.peak)+' 条。'+(b.acked?'最慢确认 '+timeText(b.worstDelay)+'，平均 '+timeText(b.totalDelay/b.acked)+'。':''):''}消息可能来自扇出或重试，不能与前台请求简单相加。确认也不证明业务恰好执行一次。</p>`:
    '<p>当前没有启用入队即返回。主路径会等待必需消费者确认，入口成功数已经考虑这些调用。</p>';
  const pricing=`<p>本轮观察 ${pretty(r.observedMs/1000,3)} 秒。${cost.priced?'已填写 '+cost.priced+' 项单价。':''}${cost.missing?'另有 '+cost.missing+' 项没有单价，不计入合计。':''}</p>
    <div class="cost-rows">${cost.items.map(v=>`<div><span><b>${esc(v.label)}</b><small>${v.units==null?'外部托管产品':pretty(v.hours*3600,2)+' 实例秒 × '+price(v.rate)+'/小时'+(v.calls?' · 调用 '+pretty(v.calls)+' 次 × '+price(v.perCall)+'/百万次':'')}</small></span><b>${v.rate||v.perCall?price(v.cost):'未计价'}</b></div>`).join('')}</div>
    <p>自管主机按配置台数计时，同机只计一次。托管执行环境按实例在线秒及启动处理的调用数折算。未含流量、税费、折扣、平台最小计费粒度等。</p>`;
  const ratio=r.sent?(r.sent-r.timely)*100/r.sent:null;
  const margin=r.sent?Math.floor((100-g.slo)*r.sent/100+1e-8)-(r.sent-r.timely):null;
  const statement=`<p>目标为 ${percent(g.slo,2)} 的请求在 ${timeText(g.p95)} 内成功。${margin==null?'没有请求样本。':
    '本轮未按时成功 '+percent(ratio,2)+'，'+(margin>=0?'仍可容许 '+pretty(margin)+' 笔未达标。':'比目标多出 '+pretty(-margin)+' 笔未达标。')}</p>
    <p>按一笔业务对应一次入口请求估算。超时后仍可能提交成功，金额表示需要核实的业务价值，不推断实际损失。</p>`;
  return `<div class="role-grid">${stats}</div><div class="report-grid"><div>${sectionBox('交付目标',statement)}${sectionBox('后台交付',follow)}</div>
    <div>${sectionBox('成本明细',pricing,'<button class="plain" data-view="deploy">环境单价 '+icon('next')+'</button>')}</div></div>`;
}
function renderOverview(reset=false){
  const panel=$('#overview'),scroll=reset?0:panel.scrollTop;
  const i=inspection();
  const tabs=Object.entries(labels).map(([key,[name,symbol]])=>`<button class="plain" data-lens="${key}" aria-pressed="${key===lens}">${icon(symbol)}${name}</button>`).join('');
  const note=modelAlert();
  panel.innerHTML=`<div class="board-wrap">
    <div class="view-intro"><div><h2>系统总览</h2><p>${esc(design.name)} · ${design.flow.seconds} 秒${L.modes[design.flow.mode]}流量 · ${result?'种子 '+design.flow.seed:note?'待调整':'计算中…'}</p></div>
    <div class="view-actions">${historyControls()}<button data-action="compare" ${result?'':'disabled'}>${icon('compare')}${baseline?'对比基线':'设为基线'}</button>
    <button class="solid" data-goals>${icon('sliders')}设置目标</button></div></div>
    <div class="lens-bar"><div role="group" aria-label="总览视角">${tabs}</div>
    <div class="quick-targets">P95 ≤ ${timeText(i.g.p95)} · 成功 ≥ ${pretty(i.g.success,2)}% · 按时 ≥ ${pretty(i.g.slo,2)}%</div></div>
    ${reportCallout()}${note}${lens==='architect'?architectureReport(i):!result?'<p>运行完成后可查看此视角的指标。</p>':lens==='user'?latencyReport(i):businessReport(i)}
    </div>`;
  panel.scrollTop=scroll;
}
