// Both the reference and the learner run through the same worker. The
// numeric checks, saved learning history and oral self-assessment stay distinct.
const currentReview=()=>interview?.report&&interview.last===JSON.stringify(design);
const referenceDesign=other=>other?L.interviewAlternative(interview.id):L.interviewDesign(interview.id,true);
const activeStandard=()=>interview.template&&interview.copyOption?interview.alternative:interview.standard;
function startReview(reference){
  stopInterviewReview();stopPlay();
  const session=interview,job={},step=reference?'reference':'review';
  reviewJob=job;
  const status=reference?'正在验证参考方案':'正在验收当前设计';
  drillFrame(step,`<div class="drill-running" role="status">${icon('gauge')}<h3>${status}</h3>
    <p id="review-status">检查端点、路径和业务要求…</p>
    <progress aria-label="${status}"></progress>
    <button data-drill="canvas">停止并回到画布</button></div>`);
  const waiting=()=>reviewJob===job&&session===interview&&sheet.open&&sheetKind==='interview';
  runJob('interview',{id:session.id,reference},r=>{
    if(!waiting())return;
    reviewJob=null;
    session.standard=r.standard;session.alternative=r.alternative;
    if(!reference){
      session.report=r;session.last=JSON.stringify(design);
      const bad=r.student?.stages.findIndex(s=>!s.pass);
      session.stage=bad>=0?bad:1;
      if(!session.template){
        const b=session.book;
        b.attempts++;
        if(r.student?.pass){
          b.passed=true;
          if(!b.best||b.best.unit>r.student.unit)b.best={unit:r.student.unit,design:clone(design)};
        }
        storeDrill();
      }
    }
    reviewScreen(step);
  },message=>{
    if(!waiting())return;
    reviewJob=null;
    drillFrame(step,`<div class="drill-callout" data-ok="false"><h3>本轮没有得出结果</h3><p>${esc(message)}</p></div>
      <div class="drill-foot"><button data-drill="canvas">回到画布</button>${nextStep(reference?'retry-ref':'grade','重试')}</div>`);
  },info=>{
    if(!waiting())return;
    const part={student:'你的设计',standard:'参考解 A',alternative:'参考解 B',reduce:'复测减配方案'}[info.kind];
    $('#review-status').textContent=part+' · '+info.label+(info.seed?' · 种子 '+info.seed:'');
  });
}
function applyDrillCut(){
  const step=interview.report?.reduction?.step;
  if(!step||!currentReview())return interviewScreen('review');
  const next=L.applyReduction(design,step);
  if(change(next,{selection:step.scope==='host'?selected:step.owner,pane:'node'})){
    changeSurface(step.scope==='host'?'deploy':'map');
    toast('已应用一处修改，可撤销。再次提交可查看完整报告。');
  }
}
function reviewScreen(step){
  const ref=step==='reference';
  if(ref&&!interview.standard)return startReview(true);
  const ready=currentReview();
  interview.page=step;
  let body;
  if(ref)body=referenceView(task(),interview.option?interview.alternative:interview.standard);
  else if(ready)body=reportView(task(),interview.report);
  else body=`<div class="drill-pitch"><span class="emblem blue">${icon('receipt')}</span>
      <div><h3>${interview.report?'设计已修改，请重新提交':'准备好接受评审了吗？'}</h3>
      <p>先验证业务要求，再把你的设计和参考方案放在相同的三组场景中，各跑两次。最后检查资源预算，并尝试降低配置。</p></div></div>
      ${progressView(task())}${drillRules(task())}
      <div class="drill-foot"><button data-drill="canvas">继续搭建</button>${nextStep('grade','提交评审')}</div>`;
  drillFrame(step,body);
}
function changeReviewRound(i){
  if(![0,1,2].includes(i))return;
  interview.stage=i;
  const ref=interview.page==='reference';
  const d=ref?referenceDesign(interview.option):design;
  const r=ref?(interview.option?interview.alternative:interview.standard):interview.report.student;
  $('#review-round').innerHTML=roundBody(d,r.stages[i],ref?null:activeStandard().stages[i]);
  sheet.querySelectorAll('[data-round]').forEach(el=>el.setAttribute('aria-pressed',String(Number(el.dataset.round)===i)));
}
const reviewMark=(ok,label)=>`<span class="drill-status" data-ok="${ok}">${icon(ok?'check':'warning')}${label|| (ok?'通过':'待改进')}</span>`;
function drillJump(owner,label,key='',scope='part'){
  return owner?`<button class="plain drill-jump" data-drill-jump="${esc([scope,owner,key].join('/'))}">${esc(label)}${icon('next')}</button>`:'';
}
function reviewReasons(rows){
  return rows.map(c=>`<div class="review-reason" data-ok="${c.pass}">
    <div>${reviewMark(c.pass,(c.pass?'':'未满足 · ')+esc(c.title))}${!c.pass?drillJump(c.owner,'定位',c.field,c.scope):''}</div>
    ${c.pass&&!['单秒准入探针','分片扩容试验'].includes(c.title)?'':'<p>'+esc(c.detail)+'</p>'}</div>`).join('');
}
function progressView(q){
  if(interview.template)return '<p>正在试用参考副本。这次评审不会写入你的通过记录。</p>';
  const b=interview.book,correct=b.checked?L.estimateWorkload(q.id,b.answers).filter(v=>v.pass).length:0;
  const missing=asks.filter(([key])=>!b.asked.includes(key));
  const todo=missing.length?'再问清'+({scope:'业务范围',traffic:'流量规模',goals:'验收目标'}[missing[0][0]]):
    correct<3?'复查容量估算':b.self.length<3?'补充选型理由和验证方法':'查看复盘';
  return `<div class="drill-progress">
    <span>已提问 ${b.asked.length}/3　核对估算 ${correct}/3　口述自评 ${b.self.length}/3</span>
    <button class="plain drill-jump" data-drill="${missing.length?'brief':correct<3?'estimate':'debrief'}">${todo}${icon('next')}</button></div>`;
}
function reportView(q,r){
  const s=r.student,book=interview.book,missing=r.checks.filter(v=>!v.pass);
  const title=s?.pass?'通过验收':!s?missing.length?'先补齐业务路径':'本次测试未完成':!s.performance?'运行指标未达标':'性能通过，资源超出预算';
  const wins=s?.stages.flatMap(stage=>stage.runs).filter(v=>v.pass).length||0;
  const top=`<section id="review-result" class="drill-verdict" data-ok="${!!s?.pass}">
    <div>${icon(s?.pass?'check':'target')}<h3>${title}</h3><small>${interview.template?'参考副本':'第 '+book.attempts+' 次提交'}</small></div>
    <div class="drill-verdict-grid">
      <div><small>已检查的业务条件</small><strong>${r.checks.length-missing.length} / ${r.checks.length}</strong></div>
      <div><small>模拟通过</small><strong>${s?wins+' / 6':'未判定'}</strong></div>
      <div><small>资源点 / 千次 · 上限 ${q.cap}</small><strong>${s?pretty(s.unit,2):'未判定'}</strong></div>
    </div>
    ${s?.performance?`<button class="plain drill-jump" data-drill="cost">${r.reduction?.step?'有一处减配已通过六轮复测':'比较资源开销与两种参考解'}${icon('next')}</button>`:''}</section>`;
  const checks=`${reviewReasons(missing)}
    ${r.error?'<p class="drill-callout" data-ok="false">'+esc(r.error)+'</p>':''}
    <details class="drill-method"><summary>已满足的业务条件 · ${r.checks.length-missing.length}</summary>${reviewReasons(r.checks.filter(v=>v.pass))}</details>`;
  const content=s?`${roundsView(design,s,activeStandard())}
    ${costView(q,s,activeStandard(),r.reduction)}
    ${compareSolutions(q,s)}
    ${s.normalized.length?`<details class="drill-method"><summary>本轮有 ${s.normalized.length} 项按题设校正</summary>
      <p>${esc(s.normalized.join('、'))}</p></details>`:''}`:'<p>先修复以上问题，再提交到三组场景。当前结果不计作性能分数。</p>';
  const saved=book.best&&!interview.template?`<div class="drill-progress"><span>历史通过方案最低 ${pretty(book.best.unit,2)} 点 / 千次</span>
    <button class="plain drill-jump" data-drill="best">恢复方案${icon('undo')}</button></div>`:'';
  return `${top}${checks}${content}${saved}${drillRules(q)}
    <h3>面试过程 · 单独练习</h3>${progressView(q)}
    <div class="drill-foot"><button class="plain" data-drill="reference">${icon('book')}参考解</button>
      <button data-drill="debrief">做复盘</button>${nextStep('canvas',s?.pass?'继续优化':'回去修改')}</div>`;
}

function roundsView(d,summary,other){
  return `<section class="drill-rounds"><div class="drill-line"><h3>场景对照</h3><small>每项取两轮中较差的值</small></div>
    <div role="group" aria-label="验收场景" class="drill-stages">${summary.stages.map((s,i)=>`<button class="plain" data-round="${i}" aria-pressed="${interview.stage===i}">
      <b>${s.label}</b><small>${pretty(s.rps)} RPS · ${s.seconds} 秒</small>${reviewMark(s.pass)}</button>`).join('')}</div>
    <div id="review-round" aria-live="polite">${roundBody(d,summary.stages[interview.stage],other?.stages[interview.stage])}</div>
    </section>`;
}
function metricValue(t){
  if(t.value==null)return '无样本';
  // Preserve an actual threshold miss when rounding to two decimals.
  return pretty(t.value,!t.pass&&Math.abs(t.value-t.target)<.01?6:2);
}
function roundBody(d,stage,other){
  const q=task(),tests=stage.tests;
  const bad=tests.find(t=>!t.pass),row=stage.runs.find(r=>!r.pass);
  const label=id=>d.nodes.find(n=>n.id===id)?.name||'';
  const columns=other?'<th>你的结果</th><th>参考解</th>':'<th>参考解</th>';
  const detail=stage.key==='shock'?q.change:stage.key==='base'?'按日均速率稳定输入，检查日常负载。':'整段持续输入高峰流量，检查排队是否累积。';
  const rows=tests.map((t,i)=>`<tr data-ok="${t.pass}">
    <th scope="row">${t.label}<small> ${t.unit}</small></th>
    <td>${t.dir} ${pretty(t.target,3)}</td><td><b>${icon(t.pass?'check':'warning')}${metricValue(t)}</b></td>
    ${other?'<td>'+metricValue(other.tests[i])+'</td>':''}</tr>`).join('');
  let advice='';
  if(other&&bad&&row){
    const focus=row.cause.focus,cap=row.bound,w=row.wait;
    const act=focus?drillJump(focus.owner,'查看相关设置',focus.key,focus.scope):'';
    const location=cap&&cap.id!==focus?.owner?drillJump(cap.id,'查看容量限制'):'';
    advice=`<div class="drill-callout" data-ok="false"><h4>${esc(row.cause.title)}</h4>
      <p>${esc(row.cause.evidence)} ${esc(row.cause.detail)}</p>
      ${w?.ms>.01?'<p>'+esc(label(w.id))+' 平均等待最长，为 '+pretty(w.ms,2)+' ms。'+(row.failure?esc(label(row.failure.id))+' 丢弃 '+pretty(row.failure.count)+' 次调用。':'')+'</p>':''}
      ${cap?.cap!=null&&Number.isFinite(cap.cap)?'<p>静态估计中，'+esc(cap.label)+' 的'+esc(cap.kind)+'限制了入口速率，约 '+pretty(cap.cap)+' RPS。故障和随机排队会改变实际结果。</p>':''}
      <div class="drill-line"><small>诊断样本 · 种子 ${row.seed}</small>${act}${location}</div></div>`;
  }
  const runs=stage.runs.map(r=>{
    const measures=r.tests.map(t=>[t.label,t.dir+' '+pretty(t.target,3)+' '+t.unit,metricValue(t),reviewMark(t.pass)]);
    const calls=r.visited.map(v=>[esc(label(v.id)),pretty(v.arrived),pretty(v.served),pretty(v.fail),pretty(v.hits),pretty(v.wait,2),pretty(v.buffer),pretty(v.peak)]);
    return `<details class="drill-method raw-round"><summary>第 ${stage.runs.indexOf(r)+1} 轮 · 种子 ${r.seed} · 合格 ${pretty(r.useful)} / ${pretty(r.sent)} 笔</summary>
       <p>输入 ${pretty(r.sent)}，明确失败 ${pretty(r.failed)}，入口未完成 ${pretty(r.open)}，完整交付 ${pretty(r.complete)}，按期完整交付 ${pretty(r.useful)}。观测 ${pretty(r.observed/1000,3)} 秒。</p>
       ${q.delivery?`<p>已入队 ${pretty(r.published)}，已确认 ${pretty(r.acked)}，重试耗尽 ${pretty(r.exhausted)}，未确认 ${pretty(r.pending)}。队列各自峰值之和 ${pretty(r.backlog)}。</p>`:''}
       ${table(['指标','目标','结果','判定'],measures)}
       <h4>调用明细</h4><p>调用次数包含分支与重试。等待为单次平均值，积压和在线实例取峰值。</p>
       ${table(['组件','到达','处理','丢弃','命中','等待 ms','积压','在线'],calls)}
       </details>`;
  }).join('');
  return `<p>${detail}</p>${advice}<div class="drill-metrics"><table>
    <thead><tr><th>指标</th><th>目标</th>${columns}</tr></thead><tbody>${rows}</tbody>
    </table></div>${runs}`;
}
const expenseTypes={machines:'主机',cloud:'弹性托管',managed:'托管组件',slots:'并发与队列',links:'链路'};
function costView(q,s,ref,cut){
  const primary=s.peak,other=ref?.peak;
  const percentDiff=s.unit==null||!ref?null:100*(s.unit/ref.unit-1);
  const delta=percentDiff==null?'':Math.abs(percentDiff)<.05?'与参考解相近':'比参考解'+(percentDiff>0?'多 ':'少 ')+pretty(Math.abs(percentDiff))+'%';
  const compare=ref?(interview.template?'当前副本':'你的设计'):'参考解';
  const expense=Object.entries(expenseTypes).map(([k,label])=>{
    const per=r=>pretty(r.useful?1000*r.totals[k]/r.useful:null,3);
    return '<tr><th scope="row">'+label+'</th><td>'+per(s)+'</td>'+(ref?'<td>'+per(ref)+'</td>':'')+'</tr>';
  });
  let suggestion='';
  if(ref&&cut?.step){
    const t=cut.step;
    suggestion=`<div class="drill-callout" data-ok="true"><h4>实测可节省 ${pretty(100*(1-cut.unit/s.unit))}%</h4>
      <p>把「${esc(t.name)}」的${t.label}从 ${t.before} 调到 ${t.value}。重测六轮，性能仍达标，每千次资源点降为 ${pretty(cut.unit,2)}。${cut.pass?'满足预算。':'仍超预算，需要继续调整。'}</p>
      <p>高峰入口 P95　${pretty(s.stages[1].tests[0].value,2)} → ${pretty(cut.peak,2)} ms。扰动时　${pretty(s.stages[2].tests[0].value,2)} → ${pretty(cut.shock,2)} ms。</p>
      <button data-drill="apply-cut">${icon('sliders')}应用这处修改</button></div>`;
  }else if(ref&&s.performance){
    suggestion=`<p>${cut?.tested?'复测了 '+cut.tested+' 种单项减配，暂未找到还能通过性能要求并节省超过 0.5% 的方案。':'没有可安全复测的单项减配。'}这无法证明全局最优。${s.economical?'可以尝试调整部署方式。':'先比较下表中差距最大的资源项，再检查闲置主机或多余链路。'}</p>`;
  }else if(ref)suggestion='<p>先让所有场景的交付达标。失败会减少合格笔数，单次资源开销也会变高。</p>';
  const largest=primary.top;
  return `<section class="drill-economy"><div class="drill-line"><h3>资源效率</h3>${reviewMark(s.economical,s.economical?'预算内':s.unit==null?'无合格交付':'超出预算')}</div>
    <div class="drill-cost">
      <div><small>${compare} · 资源点 / 千次</small><strong>${pretty(s.unit,2)}</strong></div>
      ${ref?'<div><small>参考解</small><strong>'+pretty(ref.unit,2)+'</strong></div>':''}
      <div><small>题设上限</small><strong>${q.cap}</strong></div>
    </div>
    <p>六轮合计 ${pretty(s.total,2)} 点，按期完整交付 ${pretty(s.useful)} 笔。${delta?delta+'。':''}</p>
    ${suggestion}
    <details class="drill-method" ${!s.economical?'open':''}><summary>按资源拆分 · 每千次合格交付</summary>
      <div class="drill-metrics"><table><thead><tr><th>资源</th><th>${compare}</th>${ref?'<th>参考解</th>':''}</tr></thead><tbody>${expense.join('')}</tbody></table></div>
      <p>高峰首轮的独占和自建主机共 ${primary.hosts} 台，${pretty(primary.cores)} vCPU，${pretty(primary.ram)} MiB。${other?'参考解 '+other.hosts+' 台，'+pretty(other.cores)+' vCPU，'+pretty(other.ram)+' MiB。':''}托管资源单独计量。</p>
      ${largest?`<p>高峰首轮开销最大的主机或托管项为「${esc(largest.name)}」，${pretty(largest.value,2)} 点。
      ${ref&&largest.id?drillJump(largest.id,'查看设置',largest.kind==='host'?'cores':'',largest.kind==='host'?'host':'part'):''}</p>`:''}
    </details>
    <p>只尝试最多三种单项减配。可靠性余量、真实账单和交付质量仍需结合业务判断。</p></section>`;
}

function compareSolutions(q,s){
  const series=[];
  const add=(label,r)=>{
    const tail=i=>q.delivery?r.stages[i].tests.find(v=>v.label==='交付 P95').value:r.stages[i].tests[0].value;
    series.push({label,unit:r.unit,pass:r.pass,peak:tail(1),shock:tail(2)});
  };
  if(s)add(interview.template?'当前副本':'你的设计',s);
  add('A · '+q.primary,interview.standard);add('B · '+q.second,interview.alternative);
  const passed=series.filter(v=>v.pass);
  const least=Math.min(...passed.map(v=>v.unit));
  const cheapest=passed.filter(v=>Math.abs(v.unit-least)<.005);
  const labels=cheapest.map(v=>v.label).join('、');
  const tableRows=series.map(o=>`<tr><th scope="row">${o.label}${!o.pass?'<small> · 未通过</small>':''}</th>
      <td>${pretty(o.peak,2)}</td><td>${pretty(o.shock,2)}</td><td>${cheapest.includes(o)?'<strong>'+pretty(o.unit,2)+'</strong>':pretty(o.unit,2)}</td></tr>`);
  const better=s?.pass&&passed.find(v=>v.unit<s.unit*.995&&v.peak<=series[0].peak&&v.shock<=series[0].shock);
  const note=better?better.label+' 消耗更少，高峰与扰动两项 P95 也都没有变大。可对照组件和部署，再试改一个参数。':
    labels?'在下表通过验收的方案里，'+labels+' 的单位资源开销最低。':'暂无可比的通过方案。';
  return `<div class="drill-line"><h3>同题方案对照</h3><small>${q.delivery?'后台交付':'入口响应'} P95 · 毫秒</small></div>
    <div class="drill-metrics solution-cost"><table><thead><tr><th>方案</th><th>高峰</th><th>扰动</th><th>点 / 千次</th></tr></thead>
    <tbody>${tableRows.join('')}</tbody></table></div>
    <p>${note}</p>${s||!interview.option?'<p>'+q.discussion+'</p>':''}
    ${s?'<button class="plain drill-jump" data-drill="reference">打开两种架构与配置'+icon('next')+'</button>':''}`;
}
function referenceView(q,r){
  const d=referenceDesign(interview.option),{order,out}=L.graph(d);
  const columns=[],depth=new Map([['src',0]]);
  for(const n of order){
    const pos=depth.get(n.id);
    (columns[pos]??=[]).push(n);
    for(const e of out.get(n.id))depth.set(e.to,Math.max(pos+1,depth.get(e.to)||0));
  }
  const diagram=columns.map(col=>`<div class="drill-layer">${col.map(n=>{
    const calls=d.edges.find(e=>e.to===n.id)?.calls||1;
    const policy=n.type==='lb'&&L.tune(n).balance==='least'?'最少在途请求，跳过不可用后端':L.policies[n.p.policy];
    const branch=out.get(n.id).length>1?' · '+policy:'';
    const extra=(n.p.copies>1?' × '+n.p.copies:'')+(calls>1?' · 调用 '+calls+' 次':'')+branch;
    return `<div>${emblem(n.type)}<div><b>${esc(n.name)}</b><small>${esc(L.catalog[n.type].title+extra)}</small></div></div>`;
  }).join('')}</div>`).join(icon('arrow'));
  const plan=L.analyze(d).plan;
  const rows=order.filter(n=>n.id!=='src').map(n=>{
    const c=plan.nodes.get(n.id),p=n.p;
    const note=c.t.emit==='count'?p.windowMs+' ms 计数':p.job?L.jobs[p.job][0]:L.familyOf(n)==='cache'?'命中 '+p.hit+'%':L.isBroker(n)?'消费者 '+p.consumers:
      L.familyOf(n)==='db'?p.write?'逐条写入':'按键读':p.keep?'保留 '+p.keep+'%':L.familyOf(n)==='store'?c.t.action==='put'?'写入':'读取':'请求处理';
    return [esc(n.name),esc(note),pretty(c.initial),pretty(c.lanes),c.managed?'托管':c.h?esc(c.h.name):'每实例独占'];
  });
  return `<section class="drill-model">
    <div class="drill-line"><div class="drill-choices" role="group" aria-label="参考解">
      <button data-solution="primary" class="plain" aria-pressed="${!interview.option}">A · ${q.primary}</button>
      <button data-solution="second" class="plain" aria-pressed="${!!interview.option}">B · ${q.second}</button>
    </div>${reviewMark(r.pass,r.pass?'六轮通过 · 预算内':'待复核')}</div>
    <div class="drill-map">${diagram}</div>
    ${q.course?reviewReasons(L.checkInterview(d,q.id).filter(v=>['单秒准入探针','分片扩容试验'].includes(v.title))):''}
    <p>${interview.option?q.discussion:q.choice}</p>
    <details class="drill-method"><summary>组件与并发配置</summary>
      ${table(['组件','业务','实例','有效并发 / 实例','部署'],rows)}
      <p>查看或试改全部参数，请打开独立参考副本。切回作答时副本中的修改会丢弃。</p></details>
    <div class="drill-foot"><button class="plain" data-drill="${interview.template?'resume':'canvas'}">返回作答</button>
      <button class="solid" data-drill="copy">${icon('copy')}${interview.template?'重新载入参考副本':'试用参考副本'}</button></div>
    ${compareSolutions(q,null)}
    <div class="drill-callout"><h4>建议做一次对照</h4><p>${q.watch}</p></div>
    <p>这是通过本题约束的一种配置。可以用不同产品或拓扑通过，也可能再降低成本。</p>
    ${roundsView(d,r)}${costView(q,r)}
    <h3>工程背景</h3><p>${resourceLink(q.url,q.ref)}。案例提供设计背景，本练习的参数、限额和测试结果仅适用于模拟器。</p>
    ${methodSources()}${drillRules(q)}
    <div class="drill-foot">${nextStep('debrief','复盘选择与追问')}</div>
    </section>`;
}
