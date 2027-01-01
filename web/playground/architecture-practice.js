// Architecture interviews keep the established five steps but save their
// attempts, templates, estimates and scores independently for each tier.
function matchesTier(d,id,level){
  if(d.arch?.id!==id||d.arch?.level!==level)return false;
  const s=Arch.specOf(d);
  return s.anchors.every(k=>d.nodes.some(n=>n.id===k&&n.role===k&&s.roles[k].types.includes(n.type)));
}
function archTierChooser(){
  const tier=interview.tier;
  return `<div class="arch-level-choice">${sceneTiers(tier,'drill-tier',true)}<small>${tierNotes[tier]} · 各档进度独立</small></div>`;
}
function workloadName(s,lane){
  if(lane.triggered)return '事件触发';
  if(lane.clock==='pulse')return '每 '+lane.every+' 秒 '+lane.rate+' 次';
  return pretty(lane.rate/lane.every,2)+' /s'+(lane.clock==='steady'?' 均匀':'');
}
function workflowTargets(s){
  return `<div class="arch-targets">${s.lanes.map(lane=>{
    const need=lane.need.map(v=>v.split('|').map(x=>{
      const [role,qty]=x.split(':'),verb=role.match(/_(read|write|scan|put|get)$/)?.[1];
      const name=s.roles[role.replace(/^@/,'').replace(/_(read|write|scan|put|get)$/,'')]?.name;
      return (role.startsWith('@')?'命中':'')+(name||role)+(verb?{read:'读',write:'写',scan:'扫描',put:'存入',get:'取回'}[verb]:'')+(qty?' × '+qty:'');
    }).join(' 或 ')).join(' · ');
    const causes=s.triggers.filter(t=>t.to===lane.key).map(t=>{
      const e=E.make('',t.from,t.to,t);
      const origin=t.origin?'仅'+s.roles[t.origin].name:'';
      const watch=t.watch?'前置'+s.roles[t.watch].name+' · '+E.metrics[e.watchMetric]+
        (t.watchOrigin?'（仅'+s.roles[t.watchOrigin].name+'）':''):'';
      const line=[s.roles[t.from].name,origin,watch,E.describe(e)].filter(Boolean).join(' · ');
      return '<small class="arch-sequence">预设触发　'+esc(line)+'</small>';
    }).join('');
    return `<div><div><b>${esc(lane.name)}</b><span>${workloadName(s,lane)}</span></div>
      <p>${lane.api?'确认 ≤ '+lane.api+' ms，':''}交付 ≤ ${lane.ms} ms，按时 ≥ ${lane.goal}%</p><small>${esc(need)}</small>${causes}${lane.sequences.map(path=>
        '<small class="arch-sequence">先后顺序　'+esc(path.map(k=>s.roles[k.replace(/_(read|write|scan|put|get)$/,'')]?.name||k).join(' → '))+'</small>').join('')}</div>`;
  }).join('')}</div>`;
}
function businessTargets(s){
  const targets=Arch.requirements(design,s);
  return `<section class="arch-obligations"><h3>还要证明哪些业务结果</h3>
    <p>评审会用固定事件检查这些承诺。吞吐量合格时，每条承诺仍需成立。</p><dl>${targets.map(c=>
      `<div><dt>${esc(c.title)}</dt><dd>${esc(c.expected)}</dd></div>`).join('')}</dl></section>`;
}
function faultLabel(s){
  const h=s.hazard;
  return `${archName(s,h.key)}${h.kind==='one'?s.pro?'的一台自管主机离线（同机一起中断，无自管主机时停一个实例）':'一个实例离线':'处理耗时变为 '+(h.factor||4)+' 倍'}，持续 ${h.seconds||2} 秒。若有缓存，命中率上限降到 ${s.cold??40}%。`;
}
function tierEstimate(s){
  const lane=s.lanes.find(x=>x.key==='src')||s.lanes[0];
  const scale=s.cells,rate=lane.rate/lane.every;
  const avg=rate*scale,peak=avg*(lane.clock==='load'?s.boost:1);
  const volume=peak*lane.kb/1024;
  const metrics=s.id==='metrics';
  const samples=metrics?avg*lane.kb*1024/16:0;
  const daily=Math.round(avg*86400);
  const info=metrics?`${s.scale}，每个目标每轮发一批，按每样本 16 B 传输。采集独立于仪表盘的突发。`:
    `「${lane.name}」平均每天 ${pretty(daily,0)} 次。峰值为均值的 ${s.boost} 倍，每次 ${pretty(lane.kb,3)} KiB。`;
  const values=metrics?[
    ['avg','全局采集',samples,'样本/s',s.scale],
    ['peak','单分区写入',samples/scale,'样本/s','全局采集 ÷ '+pretty(scale)+' 个分区'],
    ['band','全局入口带宽',volume,'MiB/s','全局采集 × 16 ÷ 1,048,576']
  ]:[
    ['avg','平均到达',avg,'RPS',pretty(daily)+' ÷ 86,400'],
    ['peak','高峰到达',peak,'RPS','平均到达 × '+s.boost],
    ['band','高峰入口带宽',volume,'MiB/s','高峰到达 × '+lane.kb+' ÷ 1,024']
  ];
  return {values,info};
}
function estimateScene(s,book){
  const {values,info}=tierEstimate(s);
  return `<h3>先估数量级</h3><p>${esc(info)}${s.cells>1?' 均分到 '+pretty(s.cells)+' 个分区。':''}这里先不计协议头、重试和内部复制。</p>
    <form id="estimate-workload">
      <div class="estimate-fields">${values.map(([key,label,value,unit])=>{
        const answer=book.answers[key];
        const match=answer!==''&&Math.abs(+answer-value)<=value*.05;
        return `<label>${esc(label)}<span><input type="number" name="${key}" id="estimate-${key}" min="0" step="any" inputmode="decimal" value="${esc(answer)}">${unit}</span>
          ${book.checked?`<small data-ok="${!!match}" class="estimate-mark">${match?'估算合理':!answer?'尚未填写':+answer>value?'偏高':'偏低'}</small>`:''}</label>`;
      }).join('')}</div>
      <p>允许 ±5% 误差。估算单独练习，评审使用规定输入。</p>
      <div class="drill-foot"><button class="plain" data-drill="build" type="button">先搭建</button><button class="solid" type="submit">核对估算</button></div>
    </form>
    <details class="drill-method" ${book.checked?'open':''}><summary>展开计算</summary>
      ${values.map(([,label,value,unit,formula])=>`<p>${esc(label)}　${esc(formula)} ≈ <b>${pretty(value,5)} ${unit}</b></p>`).join('')}</details>
    ${book.checked?'<div class="drill-foot">'+nextStep('build','去搭建')+'</div>':''}`;
}
function sceneBrief(s,book){
  const replies=[s.headline+' '+(s.scale||''),
    tierEstimate(s).info+' 还有'+(s.lanes.length-1)+' 条流会同时运行。',
    '各条流单独验收，常态和高峰的按时比例至少 '+s.goal+'%，故障轮至少 '+s.recover+'%。'+faultLabel(s)];
  return `<div class="drill-pitch"><span class="emblem teal">${icon('people')}</span><div><small>面试官 · ${tierTitles[s.level]}</small>
     <h3>${esc(s.headline)}</h3></div></div>
     <p class="study-route">${sourceLink(courseName(topicOf(s.id),s.id)+' · 案例导读',chapterPath(topicOf(s.id)))}
     ${sourceLink('另开完整示例',samplePath(s.id)+'&tier='+s.level)}</p>
     <div class="drill-line"><h3>向面试官确认</h3><span id="ask-count" aria-live="polite">已确认 ${book.asked.length} / 3</span></div>
     <div class="ask-list">${asks.map(([k,label],i)=>{
       const done=book.asked.includes(k);
       return `<div class="ask-row"><button class="plain" data-ask="${k}" aria-controls="reply-${k}" aria-expanded="${done}">${label}<span>${icon(done?'minus':'plus')}</span></button>
         <p id="reply-${k}" ${done?'':'hidden'}>${esc(replies[i])}</p></div>`;
     }).join('')}</div>
     <h3>本档的交付标准</h3>
     ${s.triggers.length?'<p>预设触发列出参考方案的条件。分组等待可调整，验收会核对实际来源、派发数量、前置条件和交付时限。</p>':''}
     ${workflowTargets(s)}${businessTargets(s)}${scoringMethod(s)}
     <div class="drill-foot"><button class="plain" data-drill="build">直接搭建</button>${nextStep('estimate','开始估算')}</div>`;
}
function scoringMethod(s){
  return `<details class="drill-method"><summary>评分、资源预算与边界</summary>
    <p>交付路径 15 分、业务正确性 30 分、按时交付 25 分、故障恢复 15 分、资源效率 15 分。每项按该组通过的检查占比计分。任一必验项失败，或进阶、挑战档超预算，总分最高 79 分。</p>
    <p>资源点包括自管机器、执行槽、容器、托管调用和链路。${s.id==='metrics'?'三轮全区总点数除以合格目标分钟再乘 1,000。各轮目标数 × 分钟 × 按时写入比例，缩短采样周期不会增加被监控的目标数。':'三轮总点数除以主业务合格量再乘 1,000。'}效率满分以合格参考中单位成本较低的一套为准，成本更高按反比计分。${s.level===1?'入门档的成本只作反馈。':'本档预算为该参考成本的 '+(s.level===2?1.75:1.5)+' 倍。'}任一必验项失败时没有效率分。</p>
    <p>评审固定三轮时钟、种子和题设输入。评审为处理耗时及波动、CPU 占比、常驻内存、行大小和必要载荷设置下限。故障轮覆盖原故障设置。${s.pro&&s.hazard.kind==='one'?'同一职责跨多台主机时，从有初始实例的自管机器中选部署最密的一台，所有同机组件同时受影响。':''}标准图提供可验证的两种解法，未搜索全局最优。所有数字是本站教学假设。</p>
    ${evidenceLinks(s.id)}</details>`;
}
function sceneBuild(s){
  return `<h3>${s.lanes.length} 条工作流，共用一张部署图</h3>
    <p>保留题设的输入和交付端点。${s.triggers.length?'还需用「事件」添加虚线，连接 '+s.triggers.map(e=>s.roles[e.from].name+' → '+s.roles[e.to].name).join('、')+'。':''}在「本题组件」添加中间步骤，也可以为通用组件指定业务职责。沿输出圆点连线，点连线可选择读取或写入。也可以在「连接表」中选择上游和下游。需要先写后发时，把上游改为串行，并检查输出列表的顺序。</p>
    <div class="arch-callout"><div><b>高峰 × ${s.boost} · 输入 ${s.seconds} 秒</b><p>${esc(faultLabel(s))}故障轮各流至少 ${s.recover}% 合格。</p></div>
      <button data-arch="decide">设计取舍</button></div>
    ${workflowTargets(s)}${businessTargets(s)}
    <p>按题目要求写入的步骤需实际交付。异步发布只代表入口确认，仍须检查消费者。固定反例按业务号和时序另验。</p>
    ${scoringMethod(s)}
    <div class="drill-foot">${interview.template?'<button data-drill="resume">返回作答</button>':
      '<button data-drill="reset">只留端点</button><button data-arch-skeleton>给我组件，自己连线</button>'}
      ${nextStep('canvas','进入画布')}</div>`;
}
// Compare actual recipes and topology as well as high-level decisions.
// For example, two plans can agree on idempotency and use different queues.
function planChanges(d,other){
  const changes=[];
  const controlNames={copies:'实例',lanes:'并发槽',ms:'基础毫秒',partitions:'分区',consumers:'消费者',
    policy:'分支',hit:'命中率 %',windowMs:'窗口毫秒',writeMs:'写毫秒',early:'提前确认'};
  const entry=(name,detail)=>changes.push(`<div><b>${esc(name)}</b><span>${esc(detail)}</span></div>`);
  for(const n of d.nodes){
    const old=other.nodes.find(v=>v.role===n.role);
    const tech=L.catalog[n.type].title;
    if(!old){entry(n.name,tech+' · 本方案独有');continue;}
    const detail=[];
    if(n.type!==old.type)detail.push(tech);
    for(const [key,label] of Object.entries(controlNames)){
      const v=n.p[key];if(v==null||v===old.p[key])continue;
      detail.push(label+' '+(key==='policy'?L.policies[v]:typeof v==='boolean'?(v?'是':'否'):v));
    }
    if(n.type===old.type){
      const prior=L.tune(old),now=L.tune(n);
      for(const [k,f] of Object.entries(L.fields(n))){
        if(now[k]===prior[k]||decisionBinding(n,k))continue;
        detail.push(f.name+' '+(f.options?.[now[k]]||now[k])+(f.unit||''));
      }
    }
    if(detail.length)entry(n.name,detail.join(' · '));
  }
  for(const e of d.edges){
    const otherLink=other.edges.find(v=>v.from===e.from&&v.to===e.to);
    const a=d.nodes.find(n=>n.id===e.from),b=d.nodes.find(n=>n.id===e.to);
    if(!otherLink||e.calls!==otherLink.calls||e.kb!==otherLink.kb){
      const parts=[];
      if(!otherLink)parts.push('本方案路径');
      if(e.calls>1||otherLink&&e.calls!==otherLink.calls)parts.push(e.calls+' 次');
      if(e.kb)parts.push(pretty(e.kb,3)+' KiB');
      entry(a.name+' → '+b.name,parts.join(' · '));
    }
  }
  return changes.length?`<details><summary>组件和路径差异 · ${changes.length} 项</summary>
    <div class="plan-deltas">${changes.join('')}</div></details>`:'';
}
function planSummary(r){
  if(!r)return '<span>正在核算成本…</span>';
  const main=mainLane(r.rounds[1]);
  return `<div><strong>${r.points}</strong><small> / 100</small></div>
    <span>${r.basis} ${pretty(r.unit,2)} 点<br>高峰 P95 ${laneTime(main?.p95)}</span>`;
}
function plansMarkup(s,practice,data){
  const cards=['a','b'].map((key,i)=>{
    const d=Arch.designFor(s.id,s.level,key),spec=Arch.specOf(d);
    const other=Arch.designFor(s.id,s.level,i?'a':'b');
    const differences=decisionFields(spec).filter(f=>d.arch.settings[f.key]!==other.arch.settings[f.key]);
    return `<article class="arch-plan"><small>方案 ${key.toUpperCase()} · ${d.nodes.length} 个组件</small>
      <h4>${esc(s.variants[i])}</h4>
      <div class="plan-summary" data-plan-summary="${i}">${planSummary(data?.refs[i])}</div>
      ${planChanges(d,other)}
      <details><summary>全部业务组件</summary><div class="arch-plan-parts">${d.nodes.filter(n=>!L.isSource(n)).map(n=>`<span>${esc(n.name)} · ${esc(L.catalog[n.type].title)}</span>`).join('')}</div></details>
      ${differences.map(f=>`<p>${esc(f.label)}　<b>${esc(f.options?.[spec.settings[f.key]]??(spec.settings[f.key]+' '+f.unit))}</b></p>`).join('')}
      <button type="button" data-scene-plan="${key}">${practice?'打开独立副本':'载入方案'} ${key.toUpperCase()} ${icon('next')}</button></article>`;
  });
  return `<div class="arch-plans">${cards.join('')}</div>
    <p>${practice?'副本不会覆盖你的作答，返回时丢弃副本里的调整。':'载入会更换当前设计与参数，可用撤销恢复。'}两套方案均接受相同的验收条件。</p>
    <div id="arch-plan-results" aria-live="polite">${data?planComparison(data.refs):'正在复测参考方案…'}</div>`;
}
function planComparison(refs){
  const row=(label,fn)=>`<div><b>${label}</b>${refs.map(r=>`<span>${fn(r)}</span>`).join('')}</div>`;
  return `<div class="arch-diff two-plans${refs.length===3?' with-answer':''}"><h3>同题同档 · 三轮对照</h3>
    ${row('验收',r=>r.label+' · '+(r.passed?'通过':'待改进'))}
    ${row('评分',r=>r.points+' / 100')}
    ${row(refs[0].basis+'资源',r=>pretty(r.unit,2)+' 点')}
    ${row('三轮全系统资源',r=>pretty(r.total,2)+' 点')}
    ${row('自管主机',r=>pretty((r.rounds[0]?.cost.hosts||0)*(r.rounds[0]?.cells||1))+' 台')}
    ${row('故障影响',r=>r.rounds[2]?.incident?.kind==='host'?r.rounds[2].incident.replicas+' 个实例离线':
      r.rounds[2]?.incident?.kind==='one'?'一个实例离线':'耗时 × '+(r.rounds[2]?.incident?.factor||1))}
    ${['常态','高峰','故障'].map((k,i)=>row(k+' · 主流 P95',r=>laneTime(mainLane(r.rounds[i])?.p95))).join('')}
    ${(refs[0].rounds[1]?.lanes||[]).map(l=>row(esc(l.name)+' · 高峰交付',r=>{
      const v=r.rounds[1]?.lanes.find(x=>x.key===l.key);
      return v?percent(v.ratio,2)+' · '+laneTime(v.p95):'—';
    })).join('')}
    ${(refs[0].rounds[1]?.facts||[]).map(m=>row(esc(m.label),r=>formattedFact(r.rounds[1]?.facts.find(x=>x.label===m.label)||{value:null}))).join('')}</div>`;
}
function showArchitectureCopy(v){
  interview.option=v==='b';closeSheet();openTemplate();
}

function architecturePractice(step){
  const s=currentSpec(),book=interview.book;
  if(step==='reference'){
    if(!interview.designRefs)return gradeArchitecture(true);
    return drillFrame(step,plansMarkup(s,true,interview.designRefs)+scoringMethod(s));
  }
  if(step==='review'){
    const student=interview.report?.student;
    return drillFrame(step,currentReview()&&student?sceneScore(interview.report,s):
      `<h3>按同一题设复测当前设计</h3><p>${esc(faultLabel(s))}</p>
        <p>${student?'设计已经改变，请再次提交。':'评审会核对每条工作流、业务反例与实际资源，再和两套参考方案对比。'}</p>
        ${scoringMethod(s)}
        <div class="drill-foot"><button data-drill="canvas">回到画布</button>${nextStep('grade','提交评审')}</div>`);
  }
  if(step==='debrief'){
    const p=prompts[s.id],reading=caseReading[s.id];
    return drillFrame(step,debriefView(task(),book,{...p,follow:reading.ask,reply:reading.reply||p.reply,
      alternative:reading.journey,answer:[s.variants.join('。另一种选择是'),faultLabel(s),
        '分别核对每条业务流的按时比例，再验证'+Arch.requirements(design,s).map(x=>'「'+x.title+'」'+x.expected).join('。')]}));
  }
  const s0=Arch.blueprint(s.id,s.level);
  drillFrame(step,step==='estimate'?estimateScene(s0,book):step==='build'?sceneBuild(s):sceneBrief(s0,book));
}
function gradeArchitecture(reference=false){
  stopInterviewReview();stopPlay();
  const active=interview,job={},step=reference?'reference':'review';
  reviewJob=job;
  drillFrame(step,`<div class="drill-running" role="status">${icon('gauge')}<h3>在同一负载下逐项验证</h3>
    <p id="review-status">核对输入和交付端点…</p><progress aria-label="正在验证"></progress>
    <button data-drill="canvas">停止并回到画布</button></div>`);
  const current=()=>interview===active&&reviewJob===job&&sheet.open&&sheetKind==='interview';
  runJob('architecture',{id:active.id,level:active.tier,reference},r=>{
    if(!current())return;
    reviewJob=null;active.designRefs={refs:r.refs};
    if(!reference){
      active.report=r;active.last=JSON.stringify(design);
      const first=r.student.rounds.findIndex(t=>!t.pass);
      active.stage=first>=0?first:1;
      if(!active.template){
        const b=active.book;b.attempts++;
        if(r.student.passed){
          b.passed=true;
          if(!b.best||b.best.unit>r.student.unit)b.best={unit:r.student.unit,design:clone(design)};
        }
        storeDrill();
      }
    }
    architecturePractice(step);
  },message=>{
    if(!current())return;
    reviewJob=null;
    drillFrame(step,`<h3>本次未完成</h3><p>${esc(message)}</p>${nextStep('canvas','回到画布')}`);
  },progress=>{if(current())$('#review-status').textContent=progress.label+' · '+progress.round;});
}
function sceneScore(data,s){
  const x=data.student,i=interview.stage,r=x.rounds[i];
  const status=x.passed?'通过验收':x.valid?'还需调整':'需要接通';
  const summary=`<div class="arch-score" id="review-result" data-state="${x.passed?'ok':'warn'}">
    <div><strong>${x.points}<small> / 100</small></strong><b>${status}</b></div>
    <div class="arch-rubric">${x.detail.map(c=>`<div><span>${c.label}</span><b>${c.points} / ${c.weight}</b><progress max="${c.weight}" value="${c.points}"></progress></div>`).join('')}</div>
  </div>`;
  const cost=`<div class="arch-callout"><div><b>${x.basis} ${pretty(x.unit,2)} 点 · ${s.level===1?'建议线':'预算'} ${pretty(x.budget,2)} 点</b>
    <p>${x.pass?x.efficient?'合格参考中单位成本较低的一套为 '+pretty(data.best,2)+' 点。':'资源超出建议范围。先看最昂贵的主机，再复测减配后的故障余量。':'先满足全部交付和业务承诺，再计算资源效率分。'}</p>
    ${data.cut?`<p>试减「${esc(data.cut.name)}」到 ${data.cut.copies} 份，三轮仍合格，单位成本降低 ${percent(data.cut.change,2)}。</p>`:''}</div>
    ${data.cut?'<button data-arch-cut>应用减配</button>':''}</div>`;
  const delta=x.valid?`<details class="drill-method"><summary>我的设计和参考方案差在哪</summary>
    <p>${s.id==='metrics'?'固定监控目标规模与种子。采样频率和标签组合会改变总工作量。资源按全区折算，交付比例和延迟取代表分区。':'固定题设输入和种子。达标后，再比较每千笔成本与实际部署规模。'}</p>
    ${planComparison([x,...data.refs])}</details>`:'';
  const rounds=x.valid?`<div class="arch-rounds" role="group" aria-label="评审工况">
    ${x.rounds.map((row,j)=>`<button class="plain" data-arch-round="${j}" aria-pressed="${i===j}" data-state="${row.pass?'ok':'warn'}">
      ${icon(row.pass?'check':'warning')}${esc(row.roundName)}</button>`).join('')}</div>
      <div id="arch-round">${r?roundDetails(r):''}</div>`:
    `<div class="arch-missing"><h3>先完成这些连接</h3>${x.errors.map(m=>`<p>${esc(m)}</p>`).join('')}${workflowTargets(s)}</div>`;
  const cap=x.subtotal>x.points?`<p class="arch-note">分项合计 ${x.subtotal} 分。${x.pass?'本档资源超过预算':'还有必验项未满足'}，本次得分上限为 79 分。</p>`:'';
  const fixed=x.normalized?.length?`<details class="drill-method"><summary>按统一标准复测了 ${x.normalized.length} 个配置值</summary>
    <p>评审副本固定输入、工作量下限和命中率上限。下表列出画布与常态轮的差异，原图不受影响。故障轮还会另外注入故障并降低缓存命中率。</p>
    <div class="arch-diff">${x.normalized.map(([name,title,was,now])=>`<div><b>${esc(name)} · ${esc(title)}</b><span>${esc(String(was))}</span>${icon('arrow')}<strong>${esc(String(now))}</strong></div>`).join('')}</div>
  </details>`:'';
  return `${summary}${cap}${fixed}${x.valid?cost:''}
    <div class="drill-foot"><button data-drill="canvas">调整画布</button>
    ${interview.book.best&&!interview.template?'<button data-drill="best">恢复最佳作答</button>':''}
    ${nextStep('reference','对照两套方案')}</div>
    ${delta}${x.valid?scoringMethod(s):''}${rounds}
    <div class="drill-foot"><button data-drill="grade">再次验证</button>${nextStep('debrief','复盘')}</div>`;
}
function exportArchitectureNotes(){
  const s=currentSpec(),book=interview.book,reading=caseReading[s.id],r=currentReview()?interview.report?.student:null;
  const origin=interview.template?'参考副本 '+(interview.copyOption?'B':'A'):'我的作答';
  const lines=['# '+s.title+' · '+tierTitles[s.level]+' · '+origin,s.headline,s.scale||'',tierEstimate(s).info,'','## 我的估算'];
  for(const [key,label,value,unit] of tierEstimate(s).values)lines.push('- '+label+'　'+(book.answers[key]||'未填')+' / 参考 '+pretty(value,5)+' '+unit);
  lines.push('','## 技术决策');
  for(const f of decisionFields(s))lines.push('- '+f.label+'　'+(f.options?.[s.settings[f.key]]??s.settings[f.key]+f.unit));
  if(r){
    lines.push('','## 验收',r.points+' / 100　'+r.basis+' '+pretty(r.unit,2)+' 资源点，三轮合计 '+pretty(r.total,2)+' 点',...r.errors);
    if(r.normalized?.length)lines.push('','### 统一评审参数',...r.normalized.map(([name,k,a,b])=>'- '+name+' · '+k+'　'+a+' → '+b));
    for(const a of r.rounds){
      lines.push('','### '+a.roundName,...a.checks.map(c=>'- ['+(c.pass?'x':' ')+'] '+c.title+'　'+c.actual+'　'+c.expected+(c.pass?'':'　'+c.fix)));
      for(const event of a.story)lines.push('- '+event.join('　'));
    }
  }
  lines.push('','## 自我复盘',...noteQuestions({follow:reading.ask}).flatMap(([k,label,hint])=>['','### '+label,hint,book.notes[k]||'未填写']),'','## 追问参考',reading.reply||'','', '## 延伸阅读',...reading.sources.map(([label,url])=>'- ['+label+']('+url+')'));
  download(lines.join('\n'),'text/markdown;charset=utf-8',interview.template?'-'+origin+'-架构复盘.md':'-架构复盘.md');
}
function practiceClick(x){
  if(x.archRound!=null){
    interview.stage=+x.archRound;const scroll=sheet.scrollTop,inner=$('#sheet-content').scrollTop;
    architecturePractice('review');sheet.scrollTop=scroll;$('#sheet-content').scrollTop=inner;
    const control=$('[data-arch-round="'+x.archRound+'"]');
    control.focus({preventScroll:true});control.scrollIntoView({block:'center'});return true;
  }
  if(x.archSkeleton!=null&&!interview.template){
    const d=Arch.designFor(interview.id,interview.tier);d.edges=[];d.triggers=[];
    if(change(d,{selection:'src',pane:'node',fit:true})){
      closeSheet();toast('预设组件已摆好。先从输入节点开始连线，可撤销。');
    }
    return true;
  }
  if(x.archCut!=null&&currentReview()&&interview.report.cut){
    const cut=interview.report.cut;
    if(edit(d=>{d.nodes.find(n=>n.id===cut.id).p.copies=cut.copies;},{selection:cut.id,fit:true})){
      closeSheet();toast('减配已应用，可重新提交或撤销。');
    }
    return true;
  }
  if(x.drill==='grade'){gradeArchitecture();return true;}
  if(x.drill==='notes'){exportArchitectureNotes();return true;}
  return false;
}
