const chart=$('#chart'),monitor=$('#monitor'),runButton=$('#run');
const timeText=(v,places=2)=>v==null?'—':v>=1000?pretty(v/1000,2)+' s':
  v>0&&v<0.1?pretty(v*1000,places)+' µs':pretty(v,places)+' ms';
const dimension=(value,unit)=>`<strong>${value} <small>${unit}</small></strong>`;
const metricDefinitions=[
  ['throughput','成功吞吐','输入期间完成的入口请求数 ÷ 输入时长，停发后完成的请求另计。','RPS'],
  ['p95','P95 延迟','全部成功请求中 95% 在此时间内完成，含排队、网络和所有必需分支。','ms'],
  ['failRate','失败率','明确失败 ÷ 发出总数。截止未完成的请求另计。','%'],
  ['capacity','稳态上限','根据访问比例、并行度、带宽等估算的理想上限，不保证满足延迟目标。','RPS']
];
function measures(r,a) {return {throughput:r.throughput,p95:r.p95,failRate:r.failRate,capacity:a.bottleneck?.cap};}
function delta(key,value,previous) {
  if(value==null||previous==null)return '—';
  const diff=value-previous;
  if(Math.abs(diff)<1e-6)return '<span>不变</span>';
  const good=key==='throughput'||key==='capacity'?diff>0:diff<0;
  const amount=key==='failRate'?pretty(Math.abs(diff),3)+' 个百分点':key==='p95'?timeText(Math.abs(diff)):pretty(Math.abs(diff),1)+' RPS';
  return `<span class="${good?'good':'bad'}">${diff>0?'+':'−'}${amount}</span>`;
}
function renderMetrics() {
  if(!result)return;
  const m=measures(result,analysis);
  $('#metrics').innerHTML=metricDefinitions.map(([key,label,title,unit])=>{
    const v=m[key],base=baseline?.values[key],seconds=key==='p95'&&v>=1000;
    const micros=key==='p95'&&v>0&&v<.1;
    const text=key==='capacity'?pretty(v,0):key==='failRate'?(v>0&&v<.01?'&lt;0.01':pretty(v,2)):pretty(seconds?v/1000:micros?v*1000:v,key==='p95'?2:1);
    const tone=!hintsOn?'':key==='throughput'?'good':key==='failRate'&&v?'bad':key==='capacity'?'limit':'';
    // A shortfall due solely to unfinished requests is not a failed call.
    const report=inspection(),overFailures=key==='failRate'&&v>100-report.g.success;
    const note=reminders(report.byMetric.get(overFailures?'success':key))[0];
    const info=note?title+' '+hintMessage(note):title;
    return `<button class="metric plain ${tone}" title="${esc(info)}" ${note?'data-signal="'+note.level+'"':''} data-action="${key==='capacity'?'capacity':'report'}">
      <span>${label}${note?icon('warning'):key==='capacity'?icon('gauge'):''}</span>${dimension(text,seconds?'s':micros?'µs':v==null?'':unit)}
      ${baseline?`<div class="delta">${delta(key,v,base)}</div>`:''}</button>`;
  }).join('');
  if(result.review)renderOutcomeMetrics();
  const baseButton=$('#baseline');
  baseButton.innerHTML=icon('compare')+'<span>'+(baseline?'对比基线':'设为基线')+'</span>';
  baseButton.classList.toggle('comparing',!!baseline);baseButton.title=baseline?'查看与基线的差异':'保留本次设计与结果';
  $('#monitor').classList.toggle('comparing',!!baseline);
}
const chartModes={rate:'吞吐',latency:'延迟',queues:'积压'};
function chartLines() {
  const entries=chartMode==='rate'?[['sent','输入','blue'],['ok','成功','green']]:
    chartMode==='latency'?[['p95','P95','violet']]:[['open','未结算','orange'],['waiting','等待与未确认','pink']];
  if(baseline)entries.push([entries.at(-1)[0],'基线','grey',true]);
  return entries;
}
let plot=null,hoverSecond=null;
function renderChart() {
  if(!result||!chart.clientWidth||!chart.clientHeight||$('#readout').hidden)return;
  const series=chartLines();
  $('#graph-options').innerHTML=`<button class="plain play-chart" data-action="replay" aria-label="${playTimer?'暂停':'回放'}" title="逐秒回放">${icon(playTimer?'pause':'play')}</button>`+
    Object.entries(chartModes).map(([key,title])=>`<button class="plain" data-chart="${key}" aria-pressed="${chartMode===key}">${title}</button>`).join('');
  $('#legend').innerHTML=series.map(([,label,color])=>`<span class="key-${color}">${label}</span>`).join('');
  const w=chart.clientWidth,h=chart.clientHeight;
  const left=44,right=w-14,bottom=h-21,top=11;
  const values=series.map(([name,,,base])=>(base?baseline.timeline:result.timeline).map(s=>s[name]));
  const length=Math.max(...values.map(x=>x.length),1);
  const high=Math.max(1,...values.flat().filter(Number.isFinite));
  const magnitude=10**Math.floor(Math.log10(high));
  const max=Math.ceil(high/magnitude*2)/2*magnitude;
  const x=i=>left+(right-left)*i/length, y=v=>bottom-(bottom-top)*v/max;
  plot={left,right,length,x};
  let svg=`<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true"><defs>`;
  for(const [,,color] of series)svg+=`<linearGradient id="area-${color}" x1="0" y1="0" x2="0" y2="1"><stop stop-color="var(--curve-${color})" stop-opacity=".18"/><stop offset="1" stop-color="var(--curve-${color})" stop-opacity=".015"/></linearGradient>`;
  svg+='</defs>';
  const rows=h<122?2:3;
  for(let i=0;i<=rows;i++){
    const val=max*i/rows,py=y(val);
    svg+=`<path d="M${left},${py}H${right}" class="gridline"/><text x="${left-8}" y="${py+3.5}" text-anchor="end">${val>=1000?pretty(val/1000,1)+'k':pretty(val,1)}</text>`;
  }
  const step=Math.max(1,Math.ceil(length/Math.max(2,Math.floor((w-42)/70))));
  for(let i=0;i<=length;i+=step){
    if(i<length&&(length-i)*(right-left)/length<34)break;
    svg+=`<text x="${x(i)}" y="${h-3}" text-anchor="middle">${i}s</text>`;
  }
  if(length%step)svg+=`<text x="${right}" y="${h-3}" text-anchor="end">${length}s</text>`;
  const end=design.flow.seconds;
  if(length>end)svg+=`<rect class="drain" x="${x(end)}" y="${top}" width="${right-x(end)}" height="${bottom-top}"/>`;
  for(const n of design.nodes) {
    const p=n.p;
    if(!hintsOn||!p.fault||p.fault==='off'||p.at>=length)continue;
    svg+=`<rect class="failure-zone" x="${x(p.at)}" y="${top}" width="${x(Math.min(length,p.at+p.down))-x(p.at)}" height="${bottom-top}"><title>${esc(n.name)} · ${L.faults[p.fault]}</title></rect>`;
  }
  series.forEach((entry,k)=>{
    const [,,color,base]=entry,vs=values[k];
    // Each sample is a count or percentile over [t,t+1). Do not imply
    // intermediate measurements by fitting a smooth spline through it.
    let i=0;
    while(i<vs.length) {
      if(vs[i]==null){i++;continue;}
      const initial=i;let path=`M${x(i)} ${y(vs[i])}`;
      while(i<vs.length&&vs[i]!=null) {
        const v=y(vs[i]),x0=x(i),x1=x(i+1);
        path+=(i===initial?'':`L${x0+Math.min(3,(x1-x0)*.16)} ${v}`)+`H${x1}`;
        i++;
      }
      if(!base)svg+=`<path d="${path}V${bottom}H${x(initial)}Z" fill="url(#area-${color})"/>`;
      svg+=`<path d="${path}" class="curve" stroke="var(--curve-${color})" ${base?'stroke-dasharray="4 4"':''}/>`;
    }
  });
  chart.innerHTML=svg+'<line id="playhead" y1="'+(top-3)+'" y2="'+bottom+'"/></svg><div class="chart-tip" hidden></div>';
  drawCursor();
}
function drawCursor() {
  const head=$('#playhead'),tip=$('.chart-tip');
  if(!head||!result||!plot)return;
  const i=hoverSecond??cursor;
  head.style.display=i==null?'none':'block';
  tip.hidden=i==null;
  if(i==null)return;
  const x=plot.x(i+.5);
  head.setAttribute('x1',x);head.setAttribute('x2',x);
  const r=result.timeline[i],b=baseline?.timeline[i];
  let text=`<strong>${i}–${i+1} s${i>=design.flow.seconds?' · 停发后':''}</strong>`;
  if(r)text+=`<span>输入 ${pretty(r.sent)}　成功 ${pretty(r.ok)}　失败 ${pretty(r.failed)}</span>
    <span>P95 ${timeText(r.p95)}　未结算 ${pretty(r.open)}</span>`;
  if(b)text+=`<span>基线 · 成功 ${pretty(b.ok)}　P95 ${timeText(b.p95)}</span>`;
  tip.innerHTML=text;
  tip.style.left=clamp(x>chart.clientWidth/2?x-tip.offsetWidth-12:x+12,0,Math.max(0,chart.clientWidth-tip.offsetWidth))+'px';
}
function showFrame(index) {
  cursor=index;
  stage.classList.toggle('playing',index!==null);
  updateNodeMetrics();drawCursor();
  const b=result?.background;
  const summary=result?.open?'尚有 '+pretty(result.open)+' 条未完成':
    b?.enabled?(b.failed||b.pending?'后台异常 '+pretty(b.failed+b.pending)+' 条':'入队即返 · 模拟值'):design.flow.seconds+' s · 模拟值';
  if(result)$('#run-state').textContent=cursor==null?summary:
    (cursor+1)+' / '+result.timeline.length+' s';
}
function stopPlay() {
  clearInterval(playTimer);playTimer=null;hoverSecond=null;
  if (cursor!==null)showFrame(null);
  runButton.innerHTML=icon('play')+'<span>运行模拟</span>';
  runButton.setAttribute('aria-label','运行模拟');
  const b=$('.play-chart');if(b){b.innerHTML=icon('play');b.setAttribute('aria-label','回放');}
}
function replay() {
  if(!result)return;
  if(playTimer) {
    clearInterval(playTimer);playTimer=null;
    runButton.innerHTML=icon('play')+'<span>继续回放</span>';runButton.setAttribute('aria-label','继续回放');
  } else {
    if(cursor==null||cursor>=result.timeline.length-1)showFrame(0);
    runButton.innerHTML=icon('pause')+'<span>暂停回放</span>';runButton.setAttribute('aria-label','暂停回放');
    playTimer=setInterval(()=>{
      if(cursor+1>=result.timeline.length) {stopPlay();return;}
      showFrame(cursor+1);
    },clamp(8200/result.timeline.length,60,450));
  }
  renderChart();
}
function cancelRun() {
  clearTimeout(simTimer);
  if(simulation) {simulation.terminate();simulation=null;}
}
function runJob(op,settings,done,error,progress,input=design) {
  cancelRun();
  const designCopy=clone(input);
  const isFile=location.protocol==='file:';
  if(typeof Worker==='function'&&!isFile) {
    try {
      const worker=new Worker(L.workerURL);
      simulation=worker;
      worker.onmessage=e=>{
        if(worker!==simulation)return;
        if(e.data.probe)return progress?.(e.data.probe);
        cancelRun();if(e.data.error)error(e.data.error);else done(e.data.result);
      };
      worker.onerror=()=>{if(simulation===worker){cancelRun();error('模拟线程加载失败，请刷新页面后重试。');}};
      worker.postMessage({op,design:designCopy,settings});return;
    } catch { /* Local-file previews may disallow workers. */ }
  }
  simTimer=setTimeout(()=>{
    try{done(L.execute(op,designCopy,settings,progress));}
    catch(e){error(e.message);}
  },10);
}
function showNotice(message,bad=false) {
  $('#notice').hidden=false;$('#readout').hidden=true;
  $('#notice').innerHTML=icon(bad?'warning':'pulse')+`<span>${esc(message)}</span>`;
  $('#run-state').textContent=bad?'待调整':'计算中';
  $('#report').disabled=$('#baseline').disabled=true;
  $('#trace-open').disabled=true;
  if($('#case-run')?.dataset.action==='run-case'){
    if(document.activeElement.id==='case-run')$('#case-bar').focus({preventScroll:true});
    $('#case-run').disabled=true;
  }
  if(bad)refreshSurface();
}
function runSimulation(animate=false) {
  cancelRun();stopPlay();
  if(modelIssues.length){showNotice(modelIssues[0],true);if(animate)toast(modelIssues[0],true);return;}
  if(!result)showNotice('正在按当前设计模拟…');
  if(animate) {
    monitor.classList.remove('minimized');studio.classList.remove('min-monitor');
    $('#collapse').setAttribute('aria-label',landscape.matches?'展开结果':'折叠结果');
    $('#collapse').title=$('#collapse').getAttribute('aria-label');
    runButton.innerHTML=icon('stop')+'<span>停止计算</span>';runButton.setAttribute('aria-label','停止计算');
  }
  runJob('simulate',{},data=>{
    result=data;refreshEvents();stopPlay();$('#run-state').textContent='';
    $('#notice').hidden=true;$('#readout').hidden=false;
    $('#report').disabled=$('#baseline').disabled=false;
    $('#trace-open').disabled=!result.sent;
    updateExercise();
    renderMetrics();renderChart();showFrame(null);
    if(!result.sent)$('#run-state').textContent='本轮无到达';
    refreshSurface();
    if(animate&&surface==='map')replay();
    else if(animate)toast('模拟完成 · '+pretty(result.sent)+' 次输入 · '+pretty(result.ok)+' 次成功');
  },message=>{stopPlay();showNotice(message,true);});
}
function queueSimulation() {
  // A change and closing its dialog can both schedule a preview. Keep just
  // one timer so a stale preview cannot terminate a subsequent review.
  clearTimeout(simTimer);
  if(modelIssues.length) {showNotice(modelIssues[0],true);return;}
  showNotice('正在更新模拟结果…');
  simTimer=setTimeout(()=>runSimulation(),200);
}
function comparisonFacts(r,a,d){
  const i=L.inspect(d,a,r);
  return {
    hosts:pretty(i.physical)+' 台',
    dynamic:pretty(i.services)+' 个',
    timely:r.sent?percent(r.timely*100/r.sent,2)+'（≤ '+timeText(r.deadline)+'）':'—',
    oom:pretty(r.resources.hosts.reduce((n,h)=>n+h.oom,0)),
    cost:i.amounts.priced?'¥'+pretty(i.amounts.amount,5)+(i.amounts.missing?' · 部分':''):'未定价'
  };
}
function captureBaseline() {
  if(!result)return;
  baseline={design:clone(design),review:result.review&&clone(result.review),values:measures(result,analysis),timeline:clone(result.timeline),note:L.noteMetric(design,result,exercise),
    sent:result.sent,failed:result.failed,open:result.open,ok:result.ok,p99:result.p99,background:clone(result.background),facts:comparisonFacts(result,analysis,design)};
  renderMetrics();renderChart();updateExercise();
  refreshSurface();
  toast('已固定本次结果。修改参数即可对比，本次基线仅在本页保留。');
}
function initMonitor() {
  new ResizeObserver(renderChart).observe(chart);
  function orient() {
    monitor.classList.remove('minimized','popped');
    studio.classList.remove('min-monitor');
    $('#collapse').title=landscape.matches?'展开结果':'折叠结果';
    $('#collapse').setAttribute('aria-label',$('#collapse').title);
  }
  orient();landscape.addEventListener('change',orient);
  $('#collapse').onclick=()=>{
    const small=landscape.matches?!monitor.classList.toggle('popped'):monitor.classList.toggle('minimized');
    studio.classList.toggle('min-monitor',small&&!landscape.matches);
    $('#collapse').setAttribute('aria-label',small?'展开结果':'折叠结果');
    $('#collapse').title=small?'展开结果':'折叠结果';
    if(!small)requestAnimationFrame(renderChart);
  };
  // Give a linked lesson enough canvas height to keep node labels readable.
  if((exercise?.study||exercise?.note)&&phone.matches&&!landscape.matches&&
      (innerHeight<=740||design.nodes.length>=4))$('#collapse').click();
  $('#graph-options').onclick=e=>{const t=e.target.closest('[data-chart]');if(t){chartMode=t.dataset.chart;renderChart();}};
  const index=e=>clamp(Math.floor((e.clientX-chart.getBoundingClientRect().left-plot.left)*plot.length/(plot.right-plot.left)),0,plot.length-1);
  chart.onpointermove=e=>{if(!plot||!result||e.pointerType==='touch')return;hoverSecond=index(e);drawCursor();};
  chart.onpointerleave=()=>{hoverSecond=null;drawCursor();};
  chart.onclick=e=>{if(!plot||!result)return;const i=index(e);if(playTimer)replay();hoverSecond=null;showFrame(cursor===i||i>=result.timeline.length?null:i);};
  chart.onkeydown=e=>{
    if(!result)return;
    if(e.key===' '){e.preventDefault();replay();}
    if(['ArrowLeft','ArrowRight'].includes(e.key)) {
      e.preventDefault();if(playTimer)replay();showFrame(clamp((cursor??-1)+(e.key==='ArrowRight'?1:-1),0,result.timeline.length-1));
    }
    if(e.key==='Escape')stopPlay();
  };
  runButton.onclick=()=>{
    if(playTimer||cursor!==null)return replay();
    if(simulation&&runButton.getAttribute('aria-label')==='停止计算') {
      cancelRun();stopPlay();if(!result)showNotice('已停止，点击运行模拟重新计算。',true);return;
    }
    runSimulation(true);
  };
  $('#baseline').onclick=()=>baseline?showComparison():captureBaseline();
  $('#report').onclick=showReport;
  $('#trace-open').onclick=showTrace;
}
