function openSheet(kind,title,body,wide=false) {
  sheet.dataset.kind=kind;
  $('#sheet-content').onchange=$('#sheet-content').onclick=null;
  sheetKind=kind;$('#sheet-title').textContent=title;
  $('#sheet-content').innerHTML=body;sheet.classList.toggle('broad',wide);
  if(!sheet.open)sheet.showModal();
  sheet.scrollTop=0;$('#sheet-content').scrollTop=0;
}
function closeSheet(){if(sheet.open)sheet.close();}
function closeTask() {
  if(sheet.open)return;
  if(sheetKind==='interview')finishInterviewSheet();
  if(sheetKind==='architecture')finishArchitectureSheet();
  if(sheetKind==='capacity'||sheetKind==='trials'||sheetKind==='technology') {
    cancelRun();
    if(!result&&!modelIssues.length)queueSimulation();
  }
  sheetKind='';
}
function showProjects() {
  const items=Object.entries(L.examples).filter(([key])=>!key.startsWith('study-')).map(([key,[name,desc]],i)=>{
    const symbol=['layers','queue','stream','search','cloud','share','cube','db','server','layers','queue','lambda','plus'][i];
    return `<button class="example" data-example="${key}"><span class="emblem ${['teal','orange','pink','blue','green','slate','violet','blue','teal','blue','orange','violet','teal'][i]}">${icon(symbol)}</span>
      <span><b>${name}</b><small>${desc}</small></span></button>`;
  }).join('');
  openSheet('examples','示例与设计',`<div class="label-action"><strong>${esc(design.name)}</strong><button data-action="rename-project">${icon('edit')}重命名</button></div>
    <button data-action="assembly" class="slim">${icon('layout')}从零搭建 · 案例组件与事件</button>
    ${exampleCollections()}<div class="examples">${items}</div>
    <a href="system-design-research.html#cases" target="_blank" rel="noopener">从 40 篇架构案例进入对照实验 ${icon('external')}</a>
    <p class="tip">载入示例会替换当前画布，可用撤销返回。需要长期保留多个方案时，请分别导出 JSON。</p>
    <div class="inline-buttons"><button data-action="import">${icon('upload')}导入设计</button><button data-action="export">${icon('download')}导出设计</button>${preview?'<button data-action="save-preview">保存为本机草稿</button>':''}</div>`,true);
}
function showRename(project) {
  const val=project?design.name:getNode(selected).name;
  openSheet('rename',project?'修改设计名称':'修改组件名称',`<form id="rename-form"><input maxlength="48" required type="text" aria-label="名称" id="new-name" value="${esc(val)}"><button class="solid">确定</button></form>`);
  $('#new-name').select();
  $('#rename-form').onsubmit=e=>{
    e.preventDefault();const value=$('#new-name').value.trim();if(!value)return;
    edit(d=>{(project?d:d.nodes.find(n=>n.id===selected)).name=value;},{visual:true});
    closeSheet();
  };
}
function showHelp() {
  openSheet('help','第一次使用',`<div class="guide-text">
    <h3>从一道面试题开始</h3>
    <p>在题库选择业务场景，向面试官确认范围、估算流量，再连接给定端点。提交评审可对照参考图，查看高峰、故障与单位业务的资源开销。作答与自由画布分开保存。</p>
    <button class="solid" data-drill="library">${icon('cap')}面试题库</button>
    <h3>先自己判断，再打开提醒核对</h3>
    <p>顶部「提醒」旁的数字会列出本轮异常与风险。点击标记的参数名，页面会展开并定位对应设置。红色表示配置冲突、运行失败或目标未达成，橙色表示有待检查的限制。一次只改一个参数，用基线验证推测。</p>
    <p>关掉提醒进入「练习」，仍可看原始数据、回放和测容量。输入无效、无法保存或无法开始模拟时，页面仍会说明原因。开关保存在当前浏览器，不会修改设计。</p>
    <h3>先试一个只改一处的实验</h3>
    <p>在「商品详情查询」中，缓存未命中才会查 MySQL。先保留基线，把全表扫描从 3% 改到 1%，再看 P95 和失败率。预测一下，只加商品服务的实例会有效吗？</p>
    <button class="solid" data-action="lesson">${icon('play')}载入实验并固定基线</button>
    <p>想找变化的临界点，选中组件或连线，点「参数对比」。同一轮只改一个参数，可一次对比 2 至 7 个值。选「应用」才会更新画布。</p>
    <h3>事件与普通连线</h3>
    <p>按 E 或点击「事件」，依次选触发方和接收方，也可以拖输出圆点。紫色虚线发起独立请求，点击虚线可以设置条件、暂停、修改两端或删除。按 C 连普通数据线。组件库的「连接表」支持键盘操作。</p>
    <p>选择「从零搭建」可逐项放置案例组件、配置服务器和连接。<a href="system-design-research.html#event-method" target="_blank" rel="noopener">查看采样、分组等待和反馈示例</a></p>
    <h3>自己拼一套系统</h3>
    <ol><li>点顶部设计名选择空白画布。从组件库点击或拖入流量源、服务和存储。</li>
    <li>从一个组件的输出圆点拖到下一个组件。也可进入连线模式后依次点选两个组件。连线可编辑数据、大小、带宽、延迟和调用次数。</li>
    <li>选择节点配置参数。分支可以并行等待全部返回、串行依次调用或按权重分流。普通数据线不能成环。要把结果送回上游，可用事件线并限制派发次数和代数。消息队列支持有限重试。</li>
    <li>选择「输入流量」或点画布空白处切换波形。自定义支持逐秒请求数和单列 CSV。修改后自动重算，运行按钮能逐秒回放。</li>
    <li>在「故障注入」选择下线范围和恢复时刻。点击图表某一秒检查节点，再点同一秒回到汇总。</li></ol>
    <h3>比较技术与部署</h3>
    <p>点组件库右侧的 ⓘ 查看资料。选择同类技术，在相同输入下并排试跑。应用替换之前，原设计保持不变。</p>
    <p>切到「部署」，新建服务器或托管环境，拖入组件。触屏可点组件选位置。常规实例默认一机一个，混部后共享资源。点主机的资源图查看逐秒压力和故障。</p>
    <p>在「总览」设定目标，从架构、用户和业务角度检查同一次运行。主机时价和每笔业务价值由你填写。已有实测数据时，选择组件，展开「实例资源预算」换算 CPU 时间和磁盘访问。</p>
    <h3>读图与保存</h3>
    <p>节点左下为总到达次数除以输入秒数，右下为最高一秒的并发使用率。回放时两项都对应当前秒。橙色「瓶颈」来自理想稳态估算，详细报告列出实际模拟中的损失和等待。</p>
    <p>每个入口请求只结算一次。入口延迟包含各必需分支。启用「入队成功就返回上游」后，该分支计时到入队为止，后台交付另计。组件预设用于学习，页面不连接真实服务。草稿只存本浏览器，导出 JSON 可跨设备恢复。</p>
    <p class="keys">V 选择　H 平移　C 数据线　E 事件线　F 适应画布　Delete 删除　Ctrl / ⌘ Z 撤销　Esc 取消</p>
    <a target="_blank" rel="noopener" href="system-design-research.html">查看 40 篇架构案例、计算方法和实测校准 ${icon('external')}</a></div>`);
}
function showMore() {
  openSheet('more','设计工具',`<div class="menu-grid">
    <button data-action="examples">${icon('layout')}示例和空白画布</button>
    <button data-action="capacity">${icon('gauge')}测容量</button>
    <button data-action="import">${icon('upload')}导入设计</button><button data-action="export">${icon('download')}导出设计</button>
    <button data-action="arrange">${icon('layout')}自动布局</button>
    <button data-action="help">${icon('help')}操作说明</button>
    <button data-action="undo" ${undo.length?'':'disabled'}>${icon('undo')}撤销</button><button data-action="redo" ${redo.length?'':'disabled'}>${icon('redo')}重做</button>
    <button data-action="theme">${icon('sliders')}主题 · ${document.querySelector('.theme-picker [aria-pressed="true"]')?.title||'跟随系统'}</button>
    <a target="_blank" rel="noopener" href="system-design-research.html">${icon('book')}研究与模型</a>
    ${preview?'<button data-action="save-preview">保存为草稿</button>':''}
    <a href="system-design.html">返回系统设计笔记</a></div>`);
}
const table=(head,rows)=>`<div class="table-wrap" tabindex="0"><table><thead><tr>${head.map(h=>`<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map(cells=>`<tr>${cells.map(cell=>`<td>${cell}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
const clickName=(id,name)=>`<button class="plain pick" data-pick="${id}">${esc(name)}${icon('next')}</button>`;
function diagnosis() {
  const b=analysis.bottleneck;
  if(!b)return tip('没有可静态估算的普通调用路径，请查看事件派发和接收方的实测结果。');
  const n=getNode(b.id);
  let advice='';
  if(!n)advice='增大链路带宽，或缩小传递的数据量。';
  else if(b.kind==='读写带宽')advice='先试减少扫描行数、读取字节或扫描比例，再尝试提高单实例带宽。只加处理并发可能无法改善。';
  else if(b.kind==='分区消费')advice='比较分区和消费者数量，也检查下游处理时长。单独增加较大的一项没有收益。';
  else if(b.kind==='确认窗口')advice='增加消费者或预取窗口，观察积压是否转移到下游。';
  else if(b.kind==='热点写入')advice='试着降低争用同一条记录的写入比例。';
  else if(b.kind==='入口限速')advice='先检查限速保护了哪个下游，再比较放宽后的错误数。';
  else advice='试着增加该层实例数，并查看瓶颈是否转移到其他组件。';
  const over=analysis.peak>b.cap;
  const losses=design.nodes.map(n=>[n,result?.nodes[n.id]]).filter(([,s])=>s?.dropped).sort((a,b)=>b[1].dropped-a[1].dropped);
  const reason=L.reasons;
  return `<div class="explain"><h3>${esc(b.name)} · ${b.kind}</h3>
    ${design.triggers?.length?tip('此处静态估算不含事件派发。事件线请看下方实测计数。'):''}
    <p>${analysis.windowed?'按稳态极限附近的窗口合并比例，':''}每个入口请求预计触发 ${pretty(b.ratio,5)} 次访问。该处上限约 ${pretty(b.local,1)} 次/秒，换算为入口约 <strong>${pretty(b.cap,1)} RPS</strong>。设置的峰值 ${pretty(analysis.peak)} RPS${over?' 高于该上限，持续过久会积压。':' 在上限内，随机波动、故障和排队仍会影响延迟。'}</p>
    ${result?.throughput>b.cap?'<p>短时成功吞吐超过了稳态上限。上限假设长期维持完整的请求组合，短时抽样和较慢路径的拒绝会改变成功样本的组成。请同时看失败与未完成。</p>':''}
    ${losses.length?`<p>${losses.map(([node,s])=>esc(node.name)+' 的本地失败中，'+Object.entries(s.faults).filter(([,v])=>v).map(([k,v])=>reason[k]+' '+pretty(v)+' 次').join('，')).join('。')}。</p>`:''}
    <p>${advice}</p></div>`;
}
function showReport() {
  if(!result)return;
  const r=result,flow=design.flow,b=r.background;
  const asyncInfo=b.enabled?`<div class="explain"><h3>入口响应与后台交付</h3>
    <p>启用「入队成功就返回」的分支只等发布成功。以下按各异步队列收到的消息合计，一次入口可能产生多条。</p>
    <p>入队 <b>${pretty(b.published)}</b>，消费确认 <b>${pretty(b.acked)}</b>，重试耗尽 <b class="${b.failed?'bad':''}">${pretty(b.failed)}</b>，截止未确认 <b class="${b.pending?'bad':''}">${pretty(b.pending)}</b>。最高同时未确认 ${pretty(b.peak)} 条。</p>
    ${b.acked?`<p>从入队到消费确认平均 ${timeText(b.totalDelay/b.acked)}，最慢 ${timeText(b.worstDelay)}。</p>`:''}
    ${b.pending||!b.published?'':`<p>停发后 ${timeText(Math.max(0,b.last-flow.seconds*1000))}，已入队的后台消息全部结算。</p>`}</div>`:'';
  const rows=design.nodes.map(n=>{
    const s=r.nodes[n.id];
    return [clickName(n.id,hintName(n)),pretty(s.arrived),pretty(s.served),reportValue(s.dropped,'本地失败',n.id,'fault'),
      isNaN(s.peakUsage)||L.isSource(n)?'—':percent(s.peakUsage*100),
      reportValue(s.peakWait,'峰值等待',n.id,'fault.full'),timeText(s.meanWait),timeText(s.meanService)];
  });
  const brokers=design.nodes.filter(L.isBroker).map(n=>{
    const s=r.nodes[n.id];
    return [clickName(n.id,hintName(n)),pretty(s.published),pretty(s.acked),reportValue(s.depth,'未确认',n.id,'backlog'),
      reportValue(s.peakBuffer,'峰值未确认',n.id,'fault.overflow'),pretty(s.retried),reportValue(s.exhausted,'重试耗尽',n.id,'backlog')];
  });
  const detail=design.nodes.map(n=>{
    const s=r.nodes[n.id];
    if(L.familyOf(n)==='db')return `<li>${esc(n.name)} 开始点查 ${pretty(s.reads)} 次，写入 ${pretty(s.writes)} 次，全表扫描 ${pretty(s.scans)} 次。</li>`;
    if(L.familyOf(n)==='cache')return `<li>${esc(n.name)} 命中 ${pretty(s.hits)} 次，下游访问以连线统计为准。</li>`;
    if(L.familyOf(n)==='stream')return `<li>${esc(n.name)} 过滤 ${pretty(s.filtered)} 条，窗口仍有 ${pretty(s.windows)} 条。${s.summaries?pretty(s.included)+' 条输入合成 '+pretty(s.summaries)+' 条窗口汇总。':''}</li>`;
    return '';
  }).join('');
  const failures=design.nodes.filter(n=>n.p.fault&&n.p.fault!=='off').map(n=>{
    const time=n.p.at+n.p.down;
    const after=r.timeline.slice(time);
    const before=r.timeline.slice(0,n.p.at);
    const usual=Math.max(0,...before.map(s=>s.waiting));
    const back=after.findIndex(s=>s.waiting<=usual);
    const clear=after.findIndex(s=>s.waiting===0);
    const peak=Math.max(0,...r.timeline.slice(n.p.at).map(s=>s.waiting));
    const recovery=before.length&&after.length?`故障前最高 ${pretty(usual)}。${back<0?'观察结束时仍未回落到该范围。':'恢复后 '+(back+1)+' 秒，计数首次回落至该范围。'}`:'';
    return `<li>${esc(n.name)} 在第 ${n.p.at} 秒${L.faults[n.p.fault]}，计划第 ${time} 秒恢复。故障开始后各秒末的等待与未确认合计最高 ${pretty(peak)}。${recovery}${!after.length?'观察结束前未看到恢复。':clear<0?'恢复后直到观察结束仍未见该计数归零。':'恢复后首次在第 '+(time+clear+1)+' 秒末归零。'}</li>`;
  }).join('');
  const linkRows=design.edges.map(e=>{
    const s=r.links[e.id];
    return [clickName(e.id,edgeName(e)),esc(L.outName(getNode(e.from),e)),pretty(s.count),
      pretty(s.bytes/1048576,2),reportValue(s.interrupted,'传输中断',e.id,'network'),timeText(s.meanWait),timeText(s.peak)];
  });
  openSheet('report','模拟报告 · '+design.name,`${reportCallout()}<div class="summary-strip">
    <span>发出 <b>${pretty(r.sent)}</b></span><span>成功 <b class="good">${pretty(r.ok)}</b></span>
    <span>失败 <b class="bad">${pretty(r.failed)}</b></span><span>截止未完成 <b>${pretty(r.open)}</b></span></div>
    <p>${L.modes[flow.mode]}输入 ${flow.seconds} 秒，输入期间成功 ${pretty(r.finished)}，停发后成功 ${pretty(r.ok-r.finished)}。${r.open?'再观察 '+flow.drain+' 秒仍有未完成请求。':'停发后 '+timeText(r.drainMs)+' 完成入口结算。'}</p>
    <p>成功请求的 P50 为 ${timeText(r.p50)}，P95 为 ${timeText(r.p95)}，P99 为 ${timeText(r.p99)}。最多同时有 ${pretty(r.openPeak)} 个入口请求未结算。</p>
    ${asyncInfo}${hintsOn?diagnosis()+reminderStrip(inspection().issues,'all'):''}
    ${failures?'<h3>停机与恢复</h3><ul>'+failures+'</ul>'+tip('该合计包含在途消息与窗口内待发数据，同一请求可能在多个节点计入。流量持续时不一定归零。'):''}
    <h3>组件工作量</h3>
    ${table(['组件','到达','处理结束','本地失败','峰值占用','峰值等待','平均等待','平均处理'],rows)}
    ${tip('本地失败包含拒绝和中断。处理结束包含发生模拟错误的操作。重试和多分支可能令组件计数大于入口数。平均处理含共享 I/O 与热点锁等待，不含后续分支。')}
    ${detail?'<ul>'+detail+'</ul>':''}
    ${brokers.length?'<h3>消息交接</h3>'+table(['队列','入队','已确认','未确认','峰值未确认','计划重试','重试耗尽'],brokers):''}
    ${eventRows()}
    <h3>链路传输</h3>${table(['路径','数据','调用','提交量 MiB','传输中断','平均等带宽','最长等带宽'],linkRows)}
    <div class="inline-buttons"><button data-action="trace" ${r.sent?'':'disabled'}>${icon('route')}追踪请求</button><button data-action="csv">${icon('download')}逐秒 CSV</button>
    <button data-action="capacity">${icon('gauge')}测容量</button>
    <button class="solid" data-action="compare">${baseline?'对比基线':'设为基线'}</button></div>
    <p class="tip">当前结果来自本地离散事件模拟，未发起真实请求。<a href="system-design-research.html#model" target="_blank" rel="noopener">查看假设与计算方法</a></p>`,true);
}
function showComparison() {
  if(!baseline||!result)return;
  const m=measures(result,analysis),a=baseline.design;
  const rows=metricDefinitions.map(([key,label,,unit])=>[
    label+' ('+unit+')',pretty(baseline.values[key],2),pretty(m[key],2),delta(key,m[key],baseline.values[key])]);
  const facts=comparisonFacts(result,analysis,design);
  const same=JSON.stringify(a.flow)===JSON.stringify(design.flow)&&JSON.stringify(a.nodes.filter(L.isSource).map(n=>[n.id,n.type,n.p.rps,n.p.kb,n.clock,L.tune(n)]))===JSON.stringify(design.nodes.filter(L.isSource).map(n=>[n.id,n.type,n.p.rps,n.p.kb,n.clock,L.tune(n)]));
  const returns=d=>JSON.stringify(d.nodes.filter(n=>n.p.early).map(n=>n.id).sort());
  const responseChange=returns(a)!==returns(design);
  openSheet('comparison','基线对比',`${outcomeComparison(baseline.review,result.review)}<p>基线为「${esc(a.name)}」，当前为「${esc(design.name)}」。${same?'输入设置和随机种子相同。':'输入条件发生了变化，不能只用组件改动解释差异。'}</p>
    ${responseChange?'<p class="explain">消息返回时机有变化。入口延迟的统计终点不同，请同时比较后台交付情况。</p>':''}
    ${table(['指标','基线','当前','变化'],rows)}
    ${baseline.background?.enabled||result.background.enabled?table(['后台消息','基线','当前'],
       Object.entries({published:'入队',acked:'消费确认',failed:'重试耗尽',pending:'未确认',peak:'最高在途',worstDelay:'最慢确认'}).map(([k,label])=>
         [label,...[baseline.background,result.background].map(b=>!b?.enabled?'—':k==='worstDelay'?b.acked?timeText(b[k]):'—':pretty(b[k]))])):''}
    ${table(['部署与业务','基线','当前'],Object.entries({hosts:'自管主机',dynamic:'弹性工作负载',oom:'内存超限次数',timely:'按时成功',cost:'已知成本'}).map(([k,label])=>[label,baseline.facts[k],facts[k]]))}
    <p>发出 ${pretty(baseline.sent)} → ${pretty(result.sent)}，成功 ${pretty(baseline.ok)} → ${pretty(result.ok)}，失败 ${pretty(baseline.failed)} → ${pretty(result.failed)}，截止未完成 ${pretty(baseline.open)} → ${pretty(result.open)}。</p>
    <div class="inline-buttons"><button data-action="restore">恢复基线设计</button><button data-action="capture">更新基线</button><button data-action="clear-base">移除基线</button></div>
    ${tip('差值为当前减去基线。对比保留至刷新页面，导出文件只保存当前设计。')}`,true);
}
let previousGoal={period:10,repeats:1},goalStamp='';
function showCapacity() {
  if(modelIssues.length){closeSheet();toast(modelIssues[0],true);return;}
  stopPlay();cancelRun();
  const hasAsync=design.nodes.some(n=>n.p.early);
  const spec=currentSpec(),scalable=design.nodes.filter(n=>L.isSource(n)&&!n.clock);
  const g=design.goals||L.goalDefaults,stamp=[g.p95,g.slo,g.success,design.arch?.id,design.arch?.level].join('/');
  if(stamp!==goalStamp){
    goalStamp=stamp;
    previousGoal.period=spec?.seconds||10;
    Object.assign(previousGoal,{budget:g.p95,slo:g.slo,loss:Number((100-g.success).toFixed(8))});
  }
  const data=analysis.bounds.map(b=>[clickName(b.id,b.name),b.kind,pretty(b.ratio,4),pretty(b.local,1),pretty(b.cap,1)]);
  openSheet('capacity','容量测试',`<div class="capacity-start"><span>${spec?'原比例静态估算 · 合计':'理想稳态上限'}</span><strong>${pretty(analysis.bottleneck?.cap,0)} <small>RPS</small></strong>
    ${hintsOn&&analysis.bottleneck?'<span>受限于 '+esc(analysis.bottleneck.name)+' · '+analysis.bottleneck.kind+'</span>':''}</div>
    ${design.triggers?.length?'<p>静态估算只含外部与定时输入的普通调用路径。事件线按实测派发计入，合计到达包括派生请求。触发保护限额或排空截断的档位判为未通过。</p>':''}
    ${spec?`<p>只放大${esc(scalable.map(n=>'「'+n.name+'」').join('、')||'跟随流量曲线的入口')}，保持它们的相对比例。独立时钟和事件触发规则保持原样。${spec.cells>1?'按单一分区模拟。':''}</p>
    <p>目标列是可放大的业务 RPS，合计到达包含固定时钟。顶部估算假设所有入口同比放大，仅作原配置参考。本次平稳压测关闭计划故障，逐档核对每条流的交付、业务约束和下方全局目标。建议每档输入至少 ${spec.seconds} 秒，过短会漏掉定时任务。</p>`:
    '<p>按比例调整跟随流量曲线的入口，独立时钟保持原速。切换为平稳流量并关闭计划故障。以总览中的目标为起点，寻找能通过的最高档位。调整下方目标仅影响容量测试。</p>'}
    <p class="tip">P95 只看成功响应。按时成功还要求全部发出请求中，有足够比例在同一时限内返回成功。填 0 可关闭这项检查。</p>
    ${hasAsync?'<p class="explain">P95 衡量入口响应。对入队就返回的分支，另算后台消息的重试耗尽和未确认比例。两个比例都要满足设定上限。</p>':''}
    <form id="sweep-form">
    ${[['budget','P95 上限 (ms)'],['loss','失败及未完成上限 (%)'],['period','每档输入 (秒)']].map(([key,name])=>`<label>${name}<input type="number" name="${key}" required min="${L.ranges[key][0]}" max="${L.ranges[key][1]}" step="${key==='period'?1:'any'}" value="${previousGoal[key]}"></label>`).join('')}
    <label>每档复测<select name="repeats">${[1,3,5].map(n=>`<option value="${n}" ${n===previousGoal.repeats?'selected':''}>${n} 轮</option>`).join('')}</select></label>
    <label>最低按时成功 (%)<input type="number" name="slo" required min="0" max="100" step="any" value="${previousGoal.slo}"></label>
    <button type="submit" class="solid" id="sweep-go">${icon('play')}开始测试</button></form>
    <div id="sweep-result" role="status"></div><div id="sweep-table"></div>
    ${hintsOn?`<details class="capacity-list" open><summary>各处上限如何换算？${icon('chevron')}</summary>
    ${table(['组件或连线','限制因素','每请求访问','本地上限 /s','入口上限 RPS'],data)}
    ${tip('按每个入口请求预计触发的访问次数换算，取组件、连线和硬件的最低上限。共享主机已合计各组件的资源需求。该估计忽略随机排队、故障、重试和扩容滞后。')}</details>`:''}
    <p class="tip">有限样本和短时模拟用于比较方案，不能证明生产环境的最大请求量。<a href="system-design-research.html#calibration" target="_blank" rel="noopener">如何校准</a></p>`,true);
  const form=$('#sweep-form'),target=$('#sweep-result'),button=$('#sweep-go');
  form.onsubmit=e=>{
    e.preventDefault();
    if(button.dataset.running) {
      cancelRun();target.textContent='本轮已停止。';reset();return;
    }
    const entries=Object.fromEntries(new FormData(form));
    previousGoal={budget:+entries.budget,loss:+entries.loss,slo:+entries.slo,period:+entries.period,repeats:+entries.repeats};
    if(!Number.isInteger(previousGoal.period))return;
    const records=[];
    const draw=()=>{
      $('#sweep-table').innerHTML=table([spec?'业务目标 RPS':'目标 RPS',spec?'合计到达 RPS':'到达 RPS','成功 RPS','P95','按时成功','失败及未完成',...(hasAsync?['后台失败及未确认']:[]),'停发未结算',...(design.triggers?.length?['事件截断 / 未结窗']:[]),...(spec?['业务验收']:[]),'判定'],records.map(r=>[
        pretty(r.rate),pretty(r.sent/(previousGoal.period*r.runs.length)),pretty(r.throughput),timeText(r.p95),percent(r.onTime,3),percent(r.loss,3),...(hasAsync?[percent(r.backgroundLoss,3)]:[]),pretty(r.endOpen),...(design.triggers?.length?[pretty(r.truncated)+' / '+pretty(r.unclosed)]:[]),
        ...(spec?[r.failures.length?esc(r.failures.slice(0,2).join('、'))+(r.failures.length>2?'…':''):'符合']:[]),
        r.pass?'<b class="good">通过</b>':'<span class="bad">'+(r.over?'超过上限':'未通过')+'</span>']));
    };
    function reset() {
      button.innerHTML=icon('play')+'重新测试';delete button.dataset.running;
      for(const input of form.querySelectorAll('input,select'))input.disabled=false;
    }
    button.dataset.running='true';button.innerHTML=icon('stop')+'停止';
    for(const input of form.querySelectorAll('input,select'))input.disabled=true;
    const list=$('.capacity-list');
    if(list)list.open=false;
    $('#sweep-table').innerHTML='';target.textContent='正在模拟各档流量…';
    runJob('sweep',previousGoal,r=>{
      reset();
      target.innerHTML=`<div class="explain"><h3>${r.low?'最高通过 '+pretty(r.low)+(spec?' 业务 RPS':' RPS'):'没有通过的测试档位'}</h3>
        ${spec?`<p>原业务约 ${pretty(r.load,2)} RPS。${r.low?'本轮最高通过的倍率为 '+pretty(r.low/r.load,2)+' 倍。':''}低负载下，稀疏流量可能缺少样本。这里只报告实际试过的档位。</p>`:''}
        ${r.limited?'达到本轮浏览器工作量限制，实际边界可能更高。':spec?'相邻未通过的测试档为 '+pretty(r.high)+' 业务 RPS。':'最低未通过档位为 '+pretty(r.high)+' RPS。'}
        测试 ${r.records.length} 档，停发后每轮最多等待 ${Math.min(300,Math.max(5,Math.ceil(r.settings.budget/1000)+1))} 秒。到达 RPS 统计实际发出的请求，随机到达时会偏离目标值。
        ${r.seeds.length>1?`<p>每档用种子 ${r.seeds.join('、')} 分别模拟，全部通过才算达标。到达与成功 RPS 为各轮平均，其余列取最差一轮的数值。任一轮没有成功时，P95 记为 —。</p>`:''}</div>`;
      records.sort((a,b)=>a.rate-b.rate);draw();
      if(spec){
        const row=r.records.find(x=>x.rate===(r.low||r.high));
        target.insertAdjacentHTML('beforeend',`<h3>${pretty(row.rate)} 业务 RPS · 逐流结果</h3>`+
          table(['业务流','每轮到达均值','按时比例下限','交付 P95 最大值'],row.runs[0].lanes.map((l,i)=>{
            const lanes=row.runs.map(x=>x.lanes[i]);
            return [esc(l.name),pretty(lanes.reduce((v,n)=>v+n.sent,0)/lanes.length),percent(Math.min(...lanes.map(n=>n.ratio)),2),
              lanes.some(n=>n.p95==null)?'—':timeText(Math.max(...lanes.map(n=>n.p95)))];
          })));
      }
    },err=>{target.textContent=err;reset();},row=>{records.push(row);target.textContent='已测试 '+records.length+' 档';draw();});
  };
}
function download(text,mime,suffix) {
  const url=URL.createObjectURL(new Blob([text],{type:mime}));
  const a=document.createElement('a');
  a.href=url;a.download=design.name.replace(/[^\p{L}\p{N} _-]/gu,'_')+suffix;
  document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),6000);
}
function exportProject() {download(JSON.stringify(design,null,2),'application/json','.json');}
function exportMetrics() {
  if(!result)return;
  const keys=['sent','ok','failed','open','waiting','published','acked','p95'];
  const rows=result.timeline.map((r,i)=>[i,...keys.map(k=>r[k]??'')].join(','));
  rows.unshift('second_start,sent,success,failed,outstanding,waiting_plus_unacked,published,acknowledged,p95_ms');
  download(rows.join('\r\n'),'text/csv;charset=utf-8','-metrics.csv');
}
async function importProject(file) {
  if(!file)return;
  const target=design,session=interview,template=session?.template;
  try {
    if(file.size>L.limits.bytes)throw Error('设计文件不能超过 1 MiB。');
    const next=L.validate(JSON.parse((await file.text()).replace(/^\uFEFF/,'')));
    if(target!==design||session!==interview||template!==interview?.template){
      toast('读取文件时画布已变更。请在目标画布上重新导入。',true);return;
    }
    setProject(next);
  } catch(e) {toast('导入失败，保留原设计。'+(e instanceof SyntaxError?'文件不是有效 JSON。':e.message),true);}
}
