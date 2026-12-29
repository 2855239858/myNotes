// Waterfall for one sampled entry. An edge's callback includes its descendants,
// so the waiting and service columns use the local timestamps, not callback time.
function showTrace() {
  if(!result?.sent)return;
  if(playTimer)replay();
  const buckets=result.traces.map((row,sec)=>({row,sec})).filter(b=>Object.keys(b.row).length);
  const longest=buckets.reduce((best,b)=>{
    const delay=r=>r.slow?r.slow.end-r.slow.begin:-1;
    return delay(b.row)>delay(best.row)?b:best;
  });
  let initial=buckets.find(b=>b.sec===cursor)||longest;
  const choices={slow:'较慢成功',fast:'较快成功',failed:'失败',open:'截止未完成',scan:'全表扫描'};
  const reasons={full:'等待队列已满',down:'正在停机',crash:'中途宕机',limit:'被限速',error:'处理出错',overflow:'未确认区已满'};
  openSheet('trace','追踪一条请求',`<div class="trace-pick"><label>到达时段<select id="trace-second">
    ${buckets.map(({sec})=>`<option value="${sec}" ${initial.sec===sec?'selected':''}>${sec}–${sec+1} s</option>`).join('')}</select></label>
    <label>抽样类型<select id="trace-kind"></select></label>
    <button class="plain" data-action="report">查看报告 ${icon('arrow')}</button></div>
    <div id="trace-detail"></div>
    <p class="tip">每秒最多跟踪前 ${result.sampleLimit} 个入口请求。较慢和较快分别选取该批成功样本中的最大和最小值。它们只用于观察路径，P95 仍由所有成功请求计算。单条记录最多展示 48 次调用。</p>`,true);
  const seconds=$('#trace-second'),kind=$('#trace-kind');
  function render() {
    const r=result.traces[Number(seconds.value)][kind.value];
    const rows=[],stages=[],nodes=r.spans;
    // If an aborted blocking parent left an active child behind, that child
    // can legitimately complete after the root's result was already known.
    const settlement=v=>v.early?v.confirmed:v.done;
    const last=Math.max(r.end,...nodes.map(v=>settlement(v)??result.stop)),length=Math.max(1e-7,last-r.begin);
    const position=t=>100*clamp((t-r.begin)/length,0,1);
    function bar(t1,t2,css,desc) {
      if(t1==null||t2==null||t1>=t2||t1>=last)return '';
      const width=position(t2)-position(t1);
      return `<i class="stage-${css}" style="left:${position(t1)}%;width:${width}%" title="${desc} ${timeText(Math.min(t2,last)-t1)}"></i>`;
    }
    for(const span of nodes) {
      const n=getNode(span.node),e=getEdge(span.edge),from=getNode(e.from);
      const end=settlement(span)??last,arrive=Math.min(span.arrival,last);
      const spanName=span.action||(L.isBroker(n)?'消息发布':n.p.job?L.jobs[n.p.job][0]:L.groups[L.familyOf(n)]);
      const waiting=span.start==null?Math.max(0,end-arrive):span.start-arrive;
      const processing=span.start==null?null:(span.finished??end)-span.start;
      const hold=span.finished!=null&&(span.release!=null||L.isBroker(n)||n.p.windowMs>0)?
        (span.release??end)-span.finished:0;
      const tag=span.early?(span.delivered==null?'后台未确认':span.delivered?'后台已确认':'后台失败'):
        span.fault?reasons[span.fault]:span.result===false?'下游失败':span.done==null?'未完成':spanName;
      const text=`${esc(n.name)}<small class="${span.result===false||span.delivered===false?'bad':''}">${tag}${span.attempts>1?' · '+span.attempts+' 次投递':''}</small>`;
      const bars=bar(span.sent,arrive,'wire','链路')+
        bar(arrive,span.start??end,'queue','排队')+
        bar(span.start,span.finished??end,'work','处理')+
        (hold?bar(span.finished,span.finished+hold,'buffer','等待发出'):'')+
        bar(span.release??span.finished,end,'child','下游与确认')+
        (span.fault?`<em style="left:${position(end)}%" title="${reasons[span.fault]}"></em>`:'');
      stages.push(`<div class="trace-stage"><div title="${esc(n.name)}">${text}</div><div class="stage-lane">${bars}</div></div>`);
      rows.push([clickName(n.id,n.name),esc(L.outName(from,e)),pretty(span.kb,3),
        timeText(arrive-span.sent),timeText(waiting),timeText(processing),timeText(hold),settlement(span)==null?'待定':timeText(end-r.begin)]);
    }
    const status=r.result===false?'失败':r.result?'成功':'截止未完成';
    $('#trace-detail').innerHTML=`<p><strong>${esc(getNode(r.source).name)} #${r.id}</strong> 在 ${pretty(r.begin/1000,4)} 秒发出，${status}，${r.result==null?'已观察':'端到端'} <strong>${timeText(r.end-r.begin)}</strong>。</p>
      <div class="waterfall"><div class="trace-key"><span class="stage-wire">链路</span><span class="stage-queue">排队</span><span class="stage-work">本地处理</span><span class="stage-buffer">等待发出</span><span class="stage-child">下游与确认</span></div>
      ${stages.join('')}<div class="trace-stage"><div></div><div class="trace-axis"><span>0</span><span>${timeText(length/2)}</span><span>${timeText(length)}</span></div></div></div>
      <p class="tip">同一时间段的横条表示并行或嵌套调用，不能直接相加。链路含带宽等待，处理含共享读写与热点锁竞争。最右列从入口发出时算起。${nodes.some(v=>v.early)?'入队成功就返回的队列按后台确认时刻绘制，下游可能在入口返回后继续运行。':last>r.end?'调用方已中断，发出的下游任务仍可能继续。':''}${r.clipped?'此请求还有未展示的分支。':''}</p>
      ${table(['组件','收到的数据','KiB','链路','排队','处理','待发','结算时刻'],rows)}`;
  }
  function selectSecond() {
    const previous=kind.value,row=result.traces[Number(seconds.value)];
    kind.innerHTML=Object.keys(row).map(key=>`<option value="${key}" ${key===previous?'selected':''}>${choices[key]}</option>`).join('');
    render();
  }
  seconds.onchange=selectSecond;kind.onchange=render;selectSecond();
}
