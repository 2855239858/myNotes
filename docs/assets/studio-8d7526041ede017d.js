(() => {
'use strict';
const L=globalThis.DesignLab;
const studyCases=[{"title": "分布式 Memcache", "question": "把 Memcached 命中率从 95% 降到 40%。数据库访问量会放大几倍？这里不模拟租约合并。"}, {"title": "TAO 社交图", "question": "第一级命中 80%，把第二级从 0% 提到 80%。预计只剩多少请求会到达数据库？"}, {"title": "Haystack 照片存储", "question": "把图片寻址开销从 2 ms 提到 16 ms。再放大图片，比较寻址与传输的影响。"}, {"title": "HydraBase 消息存储", "question": "先让两台存储中的一台停机，再中断整个组。比较中断请求数和停机期间的失败。"}, {"title": "动态消息排序", "question": "让每个入口请求从一次检索改为四次并行检索，看看瓶颈会从哪里移到哪里。"}, {"title": "万亿条消息的冷热分区", "question": "提高 A 分片的权重，使约 95% 的请求集中到它。总容量是否还能按两台机器相加？"}, {"title": "实时消息分发", "question": "每条消息从投递两次改为八次，比较入口消息数与推送调用量。"}, {"title": "用 Vitess 扩展数据存储", "question": "对照等权与九比一分流，观察最忙分片的占用和等待。"}, {"title": "Magic Pocket 文件块", "question": "保持请求数和分块数不变，把块从 512 KiB 增加到 2 MiB。最先受限的是网络还是存储？"}, {"title": "Blackbird 代码搜索", "question": "并行查询两个索引，让其中一个慢下来，观察端到端 P95。"}, {"title": "保险事件重试与死信", "question": "下游错误率为 15%。把重试从零次改为两次，比较失败和延迟。重试耗尽后记为失败，未单独存储死信。"}, {"title": "Kappa 实时与回填", "question": "逐步提高历史回填速率，查看与实时流共用的计算组件何时出现排队。"}, {"title": "Schemaless 行程存储", "question": "数据库短暂停机时，把消息缓冲从 200 条加到 5,000 条。比较丢弃量与完成时间。"}, {"title": "行程与配送履约平台", "question": "让通知服务短时离线。队列仍能接收多少条消息？何时才收到消费确认？"}, {"title": "M3 指标平台", "question": "把指标的输出比例降至 10%。核对数据库每秒到达量与等待队列。"}, {"title": "API 速率与并发保护", "question": "收紧网关的每秒放行上限，在报告中区分主动拒绝与服务队列满。"}, {"title": "不停机迁移", "question": "并行双写时，降低新表的写入并发。观察旧表正常时整条请求是否仍能成功。"}, {"title": "Pod 故障隔离", "question": "停掉分片 A，观察分片 B 的处理量。对照整个请求链的失败率。"}, {"title": "抢购结账的入口保护", "question": "给抢购入口设置每秒 1,000 次的上限，比较被拒绝数和数据库等待时间。"}, {"title": "事件投递到云端", "question": "将末端写入带宽调低，比较消息进入速度、确认速度和最终未完成数量。"}, {"title": "分层缓存的拓扑选择", "question": "在两层缓存间增加 40 ms 网络延迟。即使命中率不变，端到端延迟会怎样？"}, {"title": "分布式等候室", "question": "将两条限速路径从均分改为九比一，检查总放行量。此处只模拟准入，不模拟排队页面。"}, {"title": "Queues 横向扩展", "question": "在处理器并行度不变时增加消费者数，检查瓶颈何时移到处理器或发布端。"}, {"title": "HAProxy 与 MySQL 读池", "question": "把读副本 A 的权重设为零，模拟从读池摘除。此实验不判定副本数据的新旧。"}, {"title": "DGit 仓库复制", "question": "从一次只选一个存储改为同时写两份，比较带宽用量与请求完成时间。"}, {"title": "ATF 异步任务调度", "question": "执行器停机四秒，把队列加大，比较丢弃量、积压与追赶时间。"}, {"title": "Iguazu 实时事件处理", "question": "只把清洗分支的并发降到 1。两条分支共享确认窗口，哪一层会积压？"}, {"title": "直播聊天室", "question": "让广播投递数从两次增加到十二次，查看推送端的负载。实验没有模拟在线订阅的失联语义。"}, {"title": "任务队列过载", "question": "数据库暂时变慢，先看小队列的损失，再增大缓冲。失败与等待各有什么变化？"}, {"title": "个性化偏好的过滤路径", "question": "先在历史和偏好两条路径间分流，再改成每次两路都计算，比较运算量。"}, {"title": "Borg 集群调度", "question": "在近满载时下线一台实例。再预留一台，观察排队和长尾变化。"}, {"title": "Bigtable 的行范围", "question": "固定总并发，把扫描比例从 1% 增到 5%。再改变扫描行数，观察容量变化。"}, {"title": "大规模扇出的长尾", "question": "保持平均值不变，增加一个分支的耗时波动，比较两次完整请求的 P95。"}, {"title": "Dremel 交互分析", "question": "减少 ClickHouse 每行读取的字节，比较这项优化和单纯增加并发的效果。"}, {"title": "MillWheel 有状态计算", "question": "中断流处理四秒，查看积压和恢复。实验不保证水位、窗口重建或恰好一次语义。"}, {"title": "Dynamo 购物车", "question": "一个写入分支持续出错时，对比两路都必须成功与只选一路。两者均未实现仲裁写。"}, {"title": "订单履约事件", "question": "筛选后只转发 30% 的事件，核对履约记录的工作量和整个系统的失败率。"}, {"title": "视频点播", "question": "比较提升转码并发前后的排队，再增加文件大小，判断先受限于传输还是计算。"}, {"title": "物联网传感器链路", "question": "保持两个数据源不变，每条记录从查表一次改为三次，测算补充信息的额外成本。"}, {"title": "RabbitMQ 触发 Lambda", "question": "保持消费者数量不变，把每个消费者预取从 1 增加到 5，比较入队量、确认量和在途数。"}];
// Monochrome line icons share the page's high-contrast palette.
const paths={
  chevron:'M6 9l6 6 6-6',next:'m9 6 6 6-6 6',arrow:'M4 12h16m-6-6 6 6-6 6',
  undo:'M3 10l5-5m-5 5 5 5M3 10h11a6 6 0 0 1 0 12',redo:'M21 10l-5-5m5 5-5 5m5-5H10a6 6 0 0 0 0 12',
  cursor:'m4 3 16 9-7 1.5L10 21Z',hand:'M7 12V6a1.5 1.5 0 0 1 3 0v5-7a1.5 1.5 0 0 1 3 0v7-6a1.5 1.5 0 0 1 3 0v6-3a1.5 1.5 0 0 1 3 0v7a7 7 0 0 1-13 4l-4-7a1.8 1.8 0 0 1 3-1l2 3',
  layout:'M3 4h7v6H3zm11 10h7v6h-7ZM6.5 10v5a2 2 0 0 0 2 2H14m0-13h7v6h-7zm3.5 6v4',
  connect:'M4.5 18a2.5 2.5 0 1 0 0 .1M19 3a2.5 2.5 0 1 0 .1 0M7 18h4q2 0 2-2V8q0-2 2-2h1.5',
  plus:'M5 12h14M12 5v14',minus:'M5 12h14',close:'M6 6l12 12M6 18 18 6',
  panel:'M3 4h18v16H3zM9 4v16',panelRight:'M3 4h18v16H3zM15 4v16',
  fit:'M3 9V4h5m8 0h5v5m0 6v5h-5m-8 0H3v-5M8 9h8v6H8z',
  expand:'M3 9V4h5m8 0h5v5m0 6v5h-5m-8 0H3v-5',shrink:'M8 4v5H3m18 0h-5V4m0 16v-5h5M3 15h5v5',
  external:'M14 4h6v6m0-6-10 10M9 5H4v15h15v-5',
  download:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',upload:'M12 16V4m-5 5 5-5 5 5M4 15v5h16v-5',
  search:'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0m-2 5 6 6',
  play:'m7 4 13 8-13 8Z',pause:'M8 5v14m8-14v14',stop:'M5 5h14v14H5z',
  check:'m4 12 5 5L20 6',warning:'M12 3 2 21h20ZM12 9v5m0 3v.1',
  help:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M9 9a3 3 0 1 1 4 3q-1 .4-1 2m0 3v.1',
  gauge:'M3 18a10 10 0 1 1 18 0ZM12 14l5-6M6 11l1 1M12 6v1',sliders:'M3 7h3m4 0h11M3 17h11m4 0h3M6 7a2 2 0 1 1 4 0 2 2 0 1 1-4 0m8 10a2 2 0 1 1 4 0 2 2 0 1 1-4 0',
  more:'M5 12h.2m6.7 0h.2m6.7 0h.2',book:'M12 6Q7 3 2 5v15q5-2 10 1 5-3 10-1V5q-5-2-10 1v15',
  pulse:'M2 12h5l3-9 4 18 3-9h5',compare:'M3 6h12m-4-4 4 4-4 4m10 8H9m4-4-4 4 4 4M5 12v8M19 4v8',
  copy:'M9 9h12v12H9ZM5 15H3V3h12v2',trash:'M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15m-8 4v7m4-7v7',
  edit:'m4 16 13-13 4 4-13 13-5 1zm10-10 4 4',time:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M12 6v6l4 2',
  bolt:'M13 2 4 14h7l-1 8 10-13h-7z',steady:'M2 12h20',spike:'M2 17h6V6h8v11h6',
  ramp:'M3 18 21 6',wave:'M2 12q5-14 10 0t10 0',trace:'M3 15l4-7 4 8 4-12 6 14',
  globe:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M2 12h20M12 2c-6 5-6 15 0 20 6-5 6-15 0-20Z',
  radio:'M10 12a2 2 0 1 0 4 0 2 2 0 1 0-4 0M7 7q-5 5 0 10m10 0q5-5 0-10M4 4q-8 8 0 16m16 0q8-8 0-16',
  route:'M3 9h6v6H3zm12-6h6v6h-6zm0 12h6v6h-6zM9 12h3V6h3m-3 6v6h3',
  shield:'M12 2 3 6v5q0 7 9 11 9-4 9-11V6ZM8 12l3 3 5-6',
  code:'M7 7l-5 5 5 5m10 0 5-5-5-5m-3-4-4 18',
  cpu:'M5 5h14v14H5zm4 4h6v6H9zM9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3m14-6h3m-3 6h3',
  lambda:'M4 20 10 8m-4-5h5l7 17h4M3 20h4l4-8',
  layers:'M2 7l10-5 10 5-10 5ZM2 12l10 5 10-5M2 17l10 5 10-5',
  cloud:'M7 19a5 5 0 1 1-1-10 7 7 0 0 1 13 2 4 4 0 0 1 0 8Z',
  db:'M4 6a8 3 0 1 0 16 0A8 3 0 1 0 4 6M4 6v12a8 3 0 0 0 16 0V6M4 12a8 3 0 0 0 16 0',
  mysql:'M2 5Q6 3 11 6q6-1 8 6l3 3-4-1q-3-3-7-2l-3 4-1-4Q6 8 2 5ZM15 14q1 4 7 6-6 0-9-3M9 8h.1',
  postgres:'M8 16q-4 5-5-5T12 4q12-3 8 8l-2 3m-9-2Q5 5 12 5t3 9q-1 8-3 8t-1-9q-4 1-6 5 4 1 5-1M14 14q3 5 7 2m-11-7h.2m5-1h.2',
  leaf:'M12 22V8m0 11Q2 16 12 2q10 14 0 17Z',cube:'M12 2 3 7v10l9 5 9-5V7ZM3 7l9 5 9-5m-9 5v10',
  ring:'M1 12Q12 1 23 12 12 23 1 12ZM8 12a4 4 0 1 0 8 0 4 4 0 1 0-8 0',
  queue:'M3 6v12m6-9v6m6-6v6m6-9v12M6 4h12M6 20h12',
  share:'M3 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0M15 5a3 3 0 1 0 6 0 3 3 0 1 0-6 0m0 14a3 3 0 1 0 6 0 3 3 0 1 0-6 0M9 11l6-5m-6 7 6 5',
  stream:'M2 7c7-8 13 8 20 0M2 12c7-8 13 8 20 0M2 17c7-8 13 8 20 0',
  spark:'M13 2l1 7 8 1-7 4 1 7-6-5-7 3 3-7-4-5 8 1Z',
  bucket:'M3 5a9 3 0 1 0 18 0A9 3 0 1 0 3 5M3 5l3 15q6 3 12 0l3-15M6 15q6 3 12 0',
  dots:'M4 7h.1M14 4h.1M10 12h.1M19 11h.1M5 19h.1M16 18h.1',bars:'M4 4v16m5-16v16m5-16v16m5-16v10'
};
const signs={
  kafka:'<g fill="var(--control)" stroke="currentColor" stroke-width="2"><path d="M9 5v14m1-7 8-5m-8 5 8 5"/><circle cx="9" cy="12" r="3.4"/><circle cx="9" cy="3.5" r="2.3"/><circle cx="9" cy="20.5" r="2.3"/><circle cx="18" cy="7" r="2.3"/><circle cx="18" cy="17" r="2.3"/></g>',
  redis:'<g fill="currentColor"><path d="M1 15l11 4 11-4v3l-11 4-11-4zm0-5 11 4 11-4v3l-11 4-11-4z"/><path d="m1 7 11-5 11 5-11 5z"/><path fill="#fff" d="m6 7 3-1 3 1-3 1zm7 0 4-1v2z"/></g>',
  rabbit:'<path fill="currentColor" fill-rule="evenodd" d="M3 2h4v8h4V2h4v8h5q2 0 2 2v8q0 2-2 2H5q-2 0-2-2zm12 11v4h4v-4z"/>'
};
function icon(key) {
  const w=['more','dots'].includes(key)?4:key==='pause'?3:1.8;
  return '<svg class="li" aria-hidden="true" viewBox="0 0 24 24" fill="none">'+(signs[key]||
    '<path d="'+paths[key]+'" stroke="currentColor" stroke-width="'+w+'" stroke-linecap="round" stroke-linejoin="round"'+
    (['play','stop'].includes(key)?' fill="currentColor"':'')+'/>')+'</svg>';
}
function emblem(type) {
  const c=L.catalog[type];
  return '<span class="emblem '+c.color+'">'+icon(c.icon)+'</span>';
}

const $=s=>document.querySelector(s), all=s=>Array.from(document.querySelectorAll(s));
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clone=value=>JSON.parse(JSON.stringify(value));
const pretty=(v,max=1)=>Number.isFinite(v)?v.toLocaleString('en-US',{maximumFractionDigits:max}):'—';
const percent=(v,places=1)=>v>0&&v<10**(-places)?'<'+10**(-places)+'%':pretty(v,places)+'%';
const short=v=>v>=1e6?pretty(v/1e6,2)+'M':v>=10000?pretty(v/1000,1)+'k':pretty(v,0);
const clamp=(x,min,max)=>Math.min(max,Math.max(min,x));
const storageKey='yunchuan.design.v1';
const query=new URLSearchParams(location.search).get('example');
const caseId=Number(new URLSearchParams(location.search).get('case'));
let exercise=Number.isInteger(caseId)&&caseId>=1&&caseId<=studyCases.length?L.activity(caseId):null;
if (exercise) exercise.design.name=studyCases[caseId-1].title;
const historyLimit=60, undo=[],redo=[];
let preview=!!exercise||L.own(L.examples,query),storageError=false;
function loadProject() {
  if (exercise) return L.validate(exercise.design);
  if (preview) return L.example(query);
  try {
    const raw=localStorage.getItem(storageKey);
    if (raw) return L.validate(JSON.parse(raw));
  } catch {storageError=true;}
  return L.example();
}
let design=loadProject(), analysis=L.analyze(design), modelIssues=L.preflight(design);
const defaultSelection=d=>d.nodes.find(n=>L.familyOf(n)==='db')?.id||d.nodes[0]?.id||null;
let selected=exercise?.target||defaultSelection(design);
let tab='node', mode='select', wireStart=null, result=null, baseline=null, simulation=null, simTimer, playTimer, cursor=null;
let sheetKind='', messageTimer, lastEdit=null, chartMode='rate', autoFit=true;
const stage=$('#viewport'), studio=$('#main'), sheet=$('#sheet');
const narrow=matchMedia('(max-width: 1050px)'),phone=matchMedia('(max-width: 660px)');
const compact=matchMedia('(max-width: 900px)'), landscape=matchMedia('(max-height: 560px)');
const getNode=id=>design.nodes.find(n=>n.id===id);
const getEdge=id=>design.edges.find(e=>e.id===id);
const outEdges=id=>design.edges.filter(e=>e.from===id);
const unique=prefix=>{let i=1;while(getNode(prefix+i)||getEdge(prefix+i))i++;return prefix+i;};
function toast(message,warning=false) {
  const bar=$('#message');
  bar.hidden=false;bar.classList.toggle('warn',warning);bar.textContent=message;
  clearTimeout(messageTimer);messageTimer=setTimeout(()=>bar.hidden=true,warning?5300:3100);
}
function save() {
  const label=$('#save-state');
  if(preview) {
    label.innerHTML='<button class="plain" data-action="save-preview" title="此示例独立于本机草稿，点击保存">'+icon('copy')+'保存为草稿</button>';
    return;
  }
  if(!storageError) {
    try {localStorage.setItem(storageKey,JSON.stringify(design));}
    catch {storageError=true;}
  }
  label.innerHTML=storageError?icon('warning')+'请导出保存':icon('check')+'已保存';
  label.title=storageError?'本地存储不可用或草稿损坏，请导出 JSON':'仅保存在当前浏览器';
}
function updateTop() {
  $('#project-name').textContent=design.name;
  $('#undo').disabled=!undo.length;$('#redo').disabled=!redo.length;
  const options=['steady','spike','ramp'];
  if(!options.includes(design.flow.mode)) options.push(design.flow.mode);
  $('#modes').innerHTML=options.map(key=>`<button type="button" data-flow-mode="${key}" class="plain" aria-pressed="${design.flow.mode===key}">${icon(key)}${L.modes[key]}</button>`).join('');
  $('#traffic span').textContent=design.flow.mode==='trace'?'流量设置':short(analysis.base)+' RPS';
  $('#traffic').title='配置输入流量，峰值 '+pretty(analysis.peak)+' RPS';
  updateExercise();
}
function recompute() {analysis=L.analyze(design);modelIssues=L.preflight(design);}
function currentState(){return {design:clone(design),selected,tab};}
function change(next,{selection=selected,pane=tab,fit=false,visual=false,merge='',skipFields=false}={}) {
  let clean;
  try {clean=L.validate(next);}
  catch (e) {toast(e.message,true);renderFields();return false;}
  const stamp=Date.now();
  if(!merge||!lastEdit||lastEdit.key!==merge||stamp-lastEdit.stamp>800) {
    undo.push(currentState());
    if(undo.length>historyLimit) undo.shift();
  }
  lastEdit={key:merge,stamp};redo.length=0;
  design=clean;selected=selection;tab=pane;
  applyChange(fit,visual,skipFields);
  return true;
}
function edit(fn,options={}) {const next=clone(design);fn(next);return change(next,options);}
function applyChange(fit,visual=false,skipFields=false) {
  if(!visual) {stopPlay();cancelRun();result=null;}
  recompute();save();updateTop();drawCanvas();
  if(fit) fitView();
  if(!skipFields) renderFields();
  if(!visual) queueSimulation();
  else updateNodeMetrics();
}
function travel(back) {
  const src=back?undo:redo,dst=back?redo:undo;
  if(!src.length) return;
  dst.push(currentState());
  const state=src.pop();
  design=state.design;selected=state.selected;tab=state.tab;
  lastEdit=null;setMode('select');applyChange(true);
}
function choose(id,open=true) {
  selected=id;tab=id?'node':'flow';lastEdit=null;
  highlight();renderFields(true);
  if(open) showPanel('inspector');
}
function showPanel(which) {
  if(studio.classList.contains('wide'))$('#expand').click();
  studio.classList.remove(which+'-closed');
  if(which==='palette'?compact.matches:narrow.matches) {
    studio.classList.remove('show-palette','show-inspector');
    studio.classList.add('show-'+which);$('#veil').hidden=false;
  }
}
function hidePanels() {
  studio.classList.remove('show-palette','show-inspector');$('#veil').hidden=true;
}
function togglePanel(which) {
  const overlay=which==='palette'?compact.matches:narrow.matches;
  if (overlay) {
    if(studio.classList.contains('show-'+which)) hidePanels();
    else showPanel(which);
  } else studio.classList.toggle(which+'-closed');
}
function removeSelected() {
  if(!selected) return;
  const edge=getEdge(selected);
  edit(d=>{
    d.nodes=d.nodes.filter(n=>n.id!==selected);
    d.edges=d.edges.filter(e=>e.id!==selected&&e.from!==selected&&e.to!==selected);
  },{selection:null,pane:'node'});
  hidePanels();toast((edge?'连线':'组件及相关连线')+'已删除，可撤销');
}
function setProject(next,keepExercise=false) {
  setMode('select');
  if(!keepExercise)exercise=null;
  const id=defaultSelection(next);
  if(change(next,{selection:id,pane:'node',fit:true})) {
    closeSheet();hidePanels();$('#fields').scrollTop=0;
    toast(next.name+' · 已载入，原设计可撤销');
  }
}
function savePreview() {
  let previous=null;
  try { const data=localStorage.getItem(storageKey);if(data)previous=L.validate(JSON.parse(data)); } catch {}
  if (previous) undo.push({design:previous,selected:previous.nodes[0]?.id,tab:'node'});
  preview=false;history.replaceState(null,'',location.pathname);save();updateTop();
  toast(storageError?'本地存储不可用，请导出设计':'已保存当前示例，原草稿可撤销',storageError);
}
function syncIcons(root=document) {
  for(const i of root.querySelectorAll('[data-icon]')) i.outerHTML=icon(i.dataset.icon);
}

const camera={x:0,y:0,z:1};
let gesture=null,spaceHeld=false,hoverTarget=null;
const world=$('#world'),lines=$('#lines'),cards=$('#cards');
const size=()=>phone.matches?{w:154,h:84}:{w:158,h:landscape.matches?78:100};
const point=n=>phone.matches?{x:n.y*.92,y:n.x*.54}:{x:n.x,y:n.y*(landscape.matches?.67:1)};
const modelPoint=(x,y)=>phone.matches?{x:y/.54,y:x/.92}:{x,y:y/(landscape.matches?.67:1)};
function toWorld(x,y) {
  const rect=stage.getBoundingClientRect();
  return {x:(x-rect.left-camera.x)/camera.z,y:(y-rect.top-camera.y)/camera.z};
}
function transform() {
  world.style.transform=`translate(${camera.x}px,${camera.y}px) scale(${camera.z})`;
  stage.style.backgroundPosition=`${camera.x}px ${camera.y}px`;
  stage.style.backgroundSize=`${Math.max(10,20*camera.z)}px ${Math.max(10,20*camera.z)}px`;
  $('#scale').textContent=Math.round(camera.z*100)+'%';
}
function fitView() {
  autoFit=true;
  const pts=design.nodes.map(point),{w,h}=size();
  const xs=pts.map(p=>p.x),ys=pts.map(p=>p.y);
  const left=pts.length?Math.min(...xs)-w/2:-w/2,top=pts.length?Math.min(...ys)-h/2:-h/2;
  const width=pts.length?Math.max(...xs)+w/2-left:w,height=pts.length?Math.max(...ys)+h/2-top:h;
  const sw=stage.clientWidth,sh=stage.clientHeight;
  const pad=phone.matches?20:54;
  camera.z=clamp(Math.min((sw-pad)/width,(sh-(phone.matches?72:landscape.matches?62:100))/height),.12,phone.matches?1.04:1.23);
  camera.x=sw/2-(left+width/2)*camera.z;
  camera.y=(sh-24)/2-(top+height/2)*camera.z;
  transform();
}
function zoomTo(z,x=stage.clientWidth/2,y=stage.clientHeight/2) {
  autoFit=false;
  z=clamp(z,.12,2.4);
  camera.x=x-(x-camera.x)*z/camera.z;camera.y=y-(y-camera.y)*z/camera.z;
  camera.z=z;transform();
}
function ensureVisible(id) {
  const n=getNode(id);if(!n) return;
  const p=point(n),x=camera.x+p.x*camera.z,y=camera.y+p.y*camera.z;
  if(x<80||x>stage.clientWidth-80||y<60||y>stage.clientHeight-60) {
    camera.x=stage.clientWidth/2-p.x*camera.z;camera.y=stage.clientHeight/2-p.y*camera.z;
    autoFit=false;transform();
  }
}
function autoLayout() {
  const {order,out}=L.graph(design),columns=[],depth=new Map();
  for (const n of order) {
    const d=depth.get(n.id)||0;
    (columns[d]??=[]).push(n.id);
    for (const e of out.get(n.id)) depth.set(e.to,Math.max(depth.get(e.to)||0,d+1));
  }
  edit(d=>{
    for(const column of columns) column.sort((a,b)=>getNode(a).y-getNode(b).y);
    for(const n of d.nodes) {const x=depth.get(n.id)||0,items=columns[x];n.x=x*236;n.y=(items.indexOf(n.id)-(items.length-1)/2)*200;}
  },{fit:true,visual:true});
}
function nodeDetail(n) {
  const p=n.p;
  if(L.isSource(n)) return design.flow.mode==='trace'?pretty(p.rps/analysis.base*100)+'% 输入':pretty(p.rps)+' RPS';
  if(L.familyOf(n)==='cache')return pretty(p.hit,2)+'% 命中率';
  if(n.type==='kafka') return p.partitions+' 分区 · '+p.consumers+' 消费者';
  if(L.isBroker(n))return p.consumers+' 消费者 · 预取 '+(p.prefetch||'∞');
  if(L.familyOf(n)==='db')return p.copies+' 实例 · '+p.lanes+' 并发';
  if(n.type==='lb')return p.policy==='split'?'按权重分流':L.policies[p.policy];
  return p.copies+' 实例 · '+p.lanes+' 并发';
}
function nodeHTML(n) {
  const {w,h}=size(),pos=point(n),p=n.p;
  const input=L.isSource(n)?'':`<button class="pin inlet" data-pin="in" aria-label="连入${esc(n.name)}" title="连接到此组件"></button>`;
  const flag=analysis.bottleneck?.id===n.id&&!modelIssues.length?'瓶颈':null;
  return `<div class="block" data-node="${n.id}" style="left:${pos.x-w/2}px;top:${pos.y-h/2}px;width:${w}px;height:${h}px">
    <button class="node-face" title="${esc(n.name)} · ${esc(L.catalog[n.type].detail)}，点选编辑">
      <span class="node-top">${emblem(n.type)}<span class="node-text"><strong>${esc(n.name)}</strong><small>${esc(nodeDetail(n))}</small></span></span>
      <span class="node-bottom"></span>
      ${flag?`<span class="bottleneck" title="按理想稳态容量估计">${icon('bolt')} ${flag}</span>`:''}
      ${p.fault&&p.fault!=='off'?`<span class="fault-tag" title="${L.faults[p.fault]}">${icon('warning')} ${p.at}s</span>`:''}
    </button>${input}
    <button class="pin outlet" data-pin="out" aria-label="从${esc(n.name)}连线" title="拖到下一个组件，或点此再点下游"></button>
  </div>`;
}
function updateNodeMetrics() {
  for (const card of cards.children) {
    const n=getNode(card.dataset.node);if(!n) continue;
    const stat=result?.nodes[n.id],t=cursor==null?null:stat?.timeline[cursor];
    const value=t?t.usage:stat?.peakUsage;
    const isSource=L.isSource(n), offline=t&&!isSource&&!t.up;
    const key=offline?'danger':value>=.97?'hot':value>=.8?'warm':'safe';
    card.classList.toggle('offline',!!offline);
    const bottom=card.querySelector('.node-bottom');
    bottom.className='node-bottom '+key;
    const rate=t?t.in:stat?stat.arrived/design.flow.seconds:analysis.stat.get(n.id).ratio*analysis.base;
    if(isSource) {
      const f=design.flow;
      bottom.innerHTML=`<span class="origin">${icon(f.mode)} ${L.modes[f.mode]}</span><b>${cursor==null?f.seconds+' s':short(rate)+'/s'}</b>`;
    } else {
      const label=offline?'离线':t?.slow?'变慢':value==null?'—':percent(value*100,0);
      bottom.innerHTML=`<span class="rate">${short(rate)}<small> /s</small></span><i class="meter"><i style="width:${Math.min(100,(value||0)*100)}%"></i></i><b>${label}</b>`;
      bottom.title=t?`本秒到达 ${t.in} 次，待处理 ${t.q}，使用率 ${label}`:
        `${stat?'总到达量 ÷ 输入时长':'预计每秒到达量'}，右侧为峰值并发使用率。${stat?'最高等待 '+stat.peakWait+'，最高未确认 '+stat.peakBuffer:''}`;
    }
  }
}
function port(n,output) {
  const p=point(n),{w,h}=size(),side=output?1:-1;
  return phone.matches?{x:p.x,y:p.y+side*h/2}:{x:p.x+side*w/2,y:p.y};
}
// Edges normally exit right and enter left. Fold backwards links around
// cards. In portrait the same geometry is rotated with top/bottom ports.
function curve(a,b) {
  const rotate=phone.matches;
  const u=rotate?a.y:a.x,v=rotate?a.x:a.y,x=rotate?b.y:b.x,y=rotate?b.x:b.y;
  const xy=(m,n)=>rotate?`${n},${m}`:`${m},${n}`;
  let path,labelV=(v+y)/2;
  if (x-u>=28) {
    const gap=(x-u)*.54;
    path=`M${xy(u,v)}C${xy(u+gap,v)} ${xy(x-gap,y)} ${xy(x,y)}`;
  } else {
    const r=26;
    if(Math.abs(y-v)<(rotate?166:110)) labelV=Math.min(v,y)-(rotate?114:82);
    path=`M${xy(u,v)}C${xy(u+r*2,v)} ${xy(u+r*2,labelV)} ${xy(u,labelV)}L${xy(x,labelV)}C${xy(x-r*2,labelV)} ${xy(x-r*2,y)} ${xy(x,y)}`;
  }
  return {path,center:rotate?{x:labelV,y:(x+u)/2}:{x:(x+u)/2,y:labelV}};
}
function edgeTitle(e) {
  const n=getNode(e.from),p=n.p;
  if (p.policy==='split')return percent(100*analysis.links.get(e.id).share,1);
  if (e.calls>1) return '× '+e.calls;
  if (L.familyOf(n)==='cache')return '回源 '+percent(100-p.hit,1);
  if (L.familyOf(n)==='stream'&&p.keep<100)return '通过 '+percent(p.keep,1);
  return L.outName(n,e);
}
function drawLinks() {
  const vertical=phone.matches;
  const markup=design.edges.map(e=>{
    const from=getNode(e.from),to=getNode(e.to),a=port(from,true),b=port(to,false);
    if(vertical)b.y-=6;else b.x-=6;
    const {path,center:c}=curve(a,b);
    const raw=edgeTitle(e),label=[...raw].length>8?[...raw].slice(0,6).join('')+'…':raw;
    const length=[...label].reduce((l,c)=>l+(c.charCodeAt(0)<128?6.7:11.5),0)+10;
    const title=esc(from.name+' → '+to.name+' · '+raw+' · '+L.outName(from,e)+'，点选编辑');
    const arrow=vertical?`M${b.x-3.5} ${b.y-6}l3.5 6 3.5-6`:`M${b.x-6} ${b.y-3.5}l6 3.5-6 3.5`;
    return `<g data-edge="${e.id}" role="button" tabindex="0" aria-label="${title}" class="wire${analysis.bottleneck?.id===e.id?' bound':''}">
      <title>${title}</title><path class="wire-hit" d="${path}"/><path class="road" d="${path}"/><path class="arrowhead" d="${arrow}"/>
      <circle r="3.2" class="packet"><animateMotion dur="1.65s" repeatCount="indefinite" path="${path}"/></circle>
      <g transform="translate(${c.x},${c.y})" class="edge-word"><rect x="${-length/2}" y="-10" width="${length}" height="20" rx="5"/><text y="4" text-anchor="middle">${esc(label)}</text></g></g>`;
  }).join('');
  lines.innerHTML=markup+'<path class="guide" d=""/>';
}
function highlight() {
  for(const card of cards.children) {
    card.classList.toggle('chosen',card.dataset.node===selected);
    card.classList.toggle('linking',card.dataset.node===wireStart);
    card.classList.toggle('target',card.dataset.node===hoverTarget);
  }
  for(const line of lines.querySelectorAll('[data-edge]')) line.classList.toggle('chosen',line.dataset.edge===selected);
}
function drawCanvas() {
  cards.innerHTML=design.nodes.map(nodeHTML).join('');drawLinks();highlight();updateNodeMetrics();
  const empty=!design.nodes.length;
  $('#blank').hidden=!empty;$('#canvas-help').hidden=empty;
  if(empty) $('#blank').innerHTML=`${icon('layout')}<h2>从一个输入开始</h2><p>添加组件，再从输出圆点连到下游。</p><button class="solid" data-action="first">${icon('plus')}添加 HTTP 请求</button> <button data-action="examples">选择示例</button>`;
}
function setMode(next,start=null) {
  mode=next;wireStart=start;hoverTarget=null;
  stage.dataset.mode=next;
  for(const el of all('[data-mode].mode'))el.setAttribute('aria-pressed',String(el.dataset.mode===next));
  const hint=$('#wire-prompt');
  hint.hidden=mode!=='connect';
  if(!hint.hidden) hint.innerHTML=`<span>${start?'点选下游组件':'先点选输出组件'}</span><button class="plain" data-action="cancel-wire" aria-label="取消连线">${icon('close')}</button>`;
  lines.querySelector('.guide')?.setAttribute('d','');
  highlight();
}
function connect(from,to) {
  const id=unique('e');setMode('select');
  if(edit(d=>d.edges.push(L.makeEdge(id,from,to)),{selection:id,pane:'node'}))toast('已连接，点选连线可调整数据和网络延迟');
}
// Preserve free placement, but separate adjacent ports so a newly dropped
// component cannot cover its neighbour's only connection handle.
function avoidOverlap(pos,except=null) {
  const rest=design.nodes.filter(n=>n.id!==except);
  const clear=p=>rest.every(n=>Math.abs(n.x-p.x)>=184||Math.abs(n.y-p.y)>=169);
  if(clear(pos))return pos;
  const candidates=rest.flatMap(n=>[
    {x:n.x-230,y:pos.y},{x:n.x+230,y:pos.y},
    {x:pos.x,y:n.y-188},{x:pos.x,y:n.y+188}
  ]).filter(clear);
  const dist=p=>Math.hypot(p.x-pos.x,p.y-pos.y);
  return candidates.sort((a,b)=>dist(a)-dist(b))[0]||pos;
}
function addComponent(type,pos,copyOf) {
  if (!L.own(L.catalog,type)) return;
  const id=unique('n'),next=getNode(selected)||design.nodes.at(-1);
  let place=pos?modelPoint(pos.x,pos.y):next?{x:next.x+236,y:next.y}:{x:0,y:0};
  if(copyOf)place={x:copyOf.x,y:copyOf.y+182};
  const {x,y}=avoidOverlap(place);
  const item=copyOf?{...clone(copyOf),id,x,y,name:(copyOf.name.slice(0,43)+' 副本')}:
    L.makeNode(id,type,Math.round(x),Math.round(y));
  if(!copyOf) {
    const count=design.nodes.filter(n=>n.type===type).length;
    if(count) item.name+=' '+(count+1);
  }
  setMode('select');
  if(edit(d=>d.nodes.push(item),{selection:id,fit:!pos,pane:'node'})) {
    $('#fields').scrollTop=0;hidePanels();ensureVisible(id);
    if(!pos&&!L.isSource(item)&&design.nodes.length>1)toast('已添加 '+item.name+'，从上游圆点拖到这里即可连线');
  }
}

function handleNode(id,action) {
  if(wireStart) {if(wireStart===id)setMode('select');else connect(wireStart,id);return;}
  if(action==='out'||mode==='connect') return setMode('connect',id);
  choose(id);
}
function initCanvas() {
  stage.addEventListener('wheel',e=>{
    if(e.target.closest('.floating')) return;
    e.preventDefault();
    const rect=stage.getBoundingClientRect();
    zoomTo(camera.z*Math.exp(-e.deltaY*.0016),e.clientX-rect.left,e.clientY-rect.top);
  },{passive:false});
  stage.addEventListener('pointerdown',e=>{
    if(gesture||e.button>1||e.target.closest('.floating'))return;
    const node=e.target.closest('[data-node]')?.dataset.node,edge=e.target.closest('[data-edge]')?.dataset.edge;
    const pin=e.target.closest('[data-pin]')?.dataset.pin;
    const pan=spaceHeld||mode==='hand'||e.button===1;
    const type=pan?'pan':pin==='out'?'wire':node?'move':edge?'edge':'pan';
    const n=getNode(node);
    gesture={id:e.pointerId,sx:e.clientX,sy:e.clientY,type,node,edge,pin,pan,moved:false,
      camera:{...camera},original:n?{x:n.x,y:n.y}:null};
    stage.setPointerCapture(e.pointerId);
    if(type==='pan') stage.classList.add('moving');
    if(type==='wire') setMode('connect',node);
  });
  stage.addEventListener('pointermove',e=>{
    if(!gesture||e.pointerId!==gesture.id) return;
    const g=gesture,dx=e.clientX-g.sx,dy=e.clientY-g.sy;
    if(!g.moved&&Math.hypot(dx,dy)<4)return;
    g.moved=true;
    if(g.type==='pan') {
      autoFit=false;camera.x=g.camera.x+dx;camera.y=g.camera.y+dy;transform();
    } else if(g.type==='move'&&mode!=='connect') {
      const n=getNode(g.node);if(!n)return;
      const d=modelPoint(dx/camera.z,dy/camera.z);
      n.x=Math.round(g.original.x+d.x);n.y=Math.round(g.original.y+d.y);
      const p=point(n),el=cards.querySelector('[data-node="'+g.node+'"]');
      el.style.left=(p.x-size().w/2)+'px';el.style.top=(p.y-size().h/2)+'px';
      el.classList.add('dragging');drawLinks();highlight();
    } else if(g.type==='wire') {
      const b=toWorld(e.clientX,e.clientY);
      const over=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-node]')?.dataset.node;
      hoverTarget=over&&over!==g.node?over:null;highlight();
      const target=hoverTarget?port(getNode(hoverTarget),false):b;
      lines.querySelector('.guide')?.setAttribute('d',curve(port(getNode(g.node),true),target).path);
    }
  });
  function finish(e) {
    if(!gesture||e.pointerId!==gesture.id)return;
    const g=gesture;gesture=null;stage.classList.remove('moving');
    // Touch browsers may retarget the synthesized click to a newly opened
    // inspector or its backdrop. Never consume the next independent gesture.
    if(e.type==='pointerup'&&e.pointerType!=='mouse') {
      const guard=new AbortController();
      const clear=()=>guard.abort();
      document.addEventListener('click',ev=>{
        if(ev.detail!==0) {ev.preventDefault();ev.stopImmediatePropagation();}
        clear();
      },{capture:true,signal:guard.signal});
      document.addEventListener('pointerdown',clear,{capture:true,signal:guard.signal});
      setTimeout(clear,500);
    }
    if(stage.hasPointerCapture(e.pointerId))stage.releasePointerCapture(e.pointerId);
    const aborted=e.type!=='pointerup';
    if(g.type==='move'&&g.moved&&mode!=='connect') {
      const n=getNode(g.node);if(!n)return;
      const pos=avoidOverlap({x:n.x,y:n.y},n.id);Object.assign(n,g.original);
      if(aborted){drawCanvas();return;}
      autoFit=false;
      if(!edit(d=>Object.assign(d.nodes.find(node=>node.id===g.node),pos),{selection:g.node,pane:'node',visual:true}))drawCanvas();
      return;
    }
    if(aborted){setMode('select');return;}
    if(g.type==='wire') {
      if(g.moved&&hoverTarget) connect(g.node,hoverTarget);
      else if(g.moved) setMode('select');
      return;
    }
    if(g.moved||g.pan)return;
    if(g.node) handleNode(g.node,g.pin);
    else if(g.edge) {setMode('select');choose(g.edge);}
    else if(mode==='connect')setMode('select');
    else choose(null,false);
  }
  for(const evt of ['pointerup','pointercancel','lostpointercapture'])stage.addEventListener(evt,finish);
  cards.addEventListener('click',e=>{
    if(e.detail!==0)return;
    const block=e.target.closest('[data-node]');
    if(block)handleNode(block.dataset.node,e.target.closest('[data-pin]')?.dataset.pin);
  });
  stage.addEventListener('keydown',e=>{
    const edge=e.target.closest('[data-edge]');
    if(edge&&['Enter',' '].includes(e.key)){e.preventDefault();choose(edge.dataset.edge);}
  });
  stage.ondragover=e=>{if(e.dataTransfer.types.includes('application/x-design-node')){e.preventDefault();e.dataTransfer.dropEffect='copy';stage.classList.add('receiving');}};
  stage.ondragleave=e=>{if(!stage.contains(e.relatedTarget))stage.classList.remove('receiving');};
  stage.ondrop=e=>{
    e.preventDefault();stage.classList.remove('receiving');
    const type=e.dataTransfer.getData('application/x-design-node');
    if(L.own(L.catalog,type))addComponent(type,toWorld(e.clientX,e.clientY));
  };
  $('#minus').onclick=()=>zoomTo(camera.z/1.2);
  $('#plus').onclick=()=>zoomTo(camera.z*1.2);
  $('#scale').onclick=()=>zoomTo(1);
  $('#fit').onclick=fitView;$('#arrange').onclick=autoLayout;
  $('#expand').onclick=()=>{
    const big=studio.classList.toggle('wide');
    $('#expand').innerHTML=icon(big?'shrink':'expand');$('#expand').title=big?'恢复面板':'展开画布';
    $('#expand').setAttribute('aria-label',$('#expand').title);
    requestAnimationFrame(fitView);
  };
  for(const button of all('.mode'))button.onclick=()=>setMode(button.dataset.mode);
  phone.addEventListener('change',()=>{hidePanels();drawCanvas();fitView();});
  landscape.addEventListener('change',()=>{drawCanvas();fitView();});
  narrow.addEventListener('change',hidePanels);
  compact.addEventListener('change',hidePanels);
  new ResizeObserver(()=>{if(autoFit)fitView();}).observe(stage);
}

const fields=$('#fields');
const openGroups=new Set(['source','app','db','broker']);
function drawPalette() {
  const search=$('#filter').value.trim().toLowerCase(),groups=Object.entries(L.groups);
  let num=0;
  $('#library').innerHTML=groups.map(([family,name])=>{
    const list=Object.values(L.catalog).filter(c=>c.family===family&&[name,c.title,c.type,c.aka,c.detail].join(' ').toLowerCase().includes(search));
    if(!list.length)return '';
    num+=list.length;
    return `<details data-kind="${family}" ${(search||openGroups.has(family))?'open':''}>
      <summary>${icon('next')}${name}<small>${list.length}</small></summary>
      ${list.map(c=>`<button draggable="true" class="part" data-type="${c.type}" title="${c.detail} · 点击或拖入画布">${emblem(c.type)}<span>${c.title}</span><i class="grip"></i></button>`).join('')}
    </details>`;
  }).join('')||(`<p class="empty-filter">没有匹配的组件<br><button data-action="clear-filter">清空搜索</button></p>`);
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
    const item=e.target.closest('[data-type]');if(!item)return;
    e.dataTransfer.setData('application/x-design-node',item.dataset.type);
    e.dataTransfer.effectAllowed='copy';
  });
  library.onclick=e=>{const btn=e.target.closest('[data-type]');if(btn)addComponent(btn.dataset.type);};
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
  const mean=L.cost(n,state.kb||1).ms;
  const rate=state.local?short(state.local)+'/s':'—';
  return `<div class="estimate${isLimit?' limiting':''}"><span>无竞争均值 <b>${timeText(mean,3)}</b></span><span>理想上限 <b>${rate}</b></span></div>`;
}
function distribution(n) {
  const {write,scan}=n.p,read=Math.max(0,100-write-scan);
  return `<div class="mix"><i style="flex:${read}"></i><i style="flex:${write}"></i><i style="flex:${scan}"></i></div>
    <div class="field regular"><span>按键点查</span><small>自动</small><b class="comp-read">${percent(read,2)}</b></div>`;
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
      number(id,'rows','扫描行数','行')+number(id,'rowBytes','每行读取','B')+
      number(id,'readMB','单实例带宽','MiB/s')+number(id,'scanMs','实测扫描均值','ms')+
      tip('扫描均值填 0，按点查开销与扫描字节数估算。填入实测值后取代带宽模型。')+
      (n.type==='sqlite'?number(id,'hot','写入串行比例','%')+tip('单库写入应为 100%。改成其他值或增加并发用于假设实验。'):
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
    text+`<button class="slim" data-action="link">${icon('connect')}连接新下游</button>`,list.length>1);
}
function headerFor(n) {
  const c=L.catalog[n.type];
  return `<div class="component-head">${emblem(n.type)}<div><h3><button data-action="rename" class="plain" title="修改名称">${esc(n.name)}${icon('edit')}</button></h3>
    <small>${esc(c.detail)}</small></div>
    <button class="plain" data-action="duplicate" aria-label="复制组件" title="复制组件">${icon('copy')}</button>
    <button class="plain" data-action="remove" aria-label="删除组件" title="删除组件">${icon('trash')}</button></div>`;
}
function sourceFields(n) {
  return section(trialLink('初始数据'),textField(n.id,'data','数据内容')+
    number(n.id,'rps',design.flow.mode==='trace'?'分流权重':'基础请求率',design.flow.mode==='trace'?'':'/s')+number(n.id,'kb','单条大小','KiB',{min:0.001})+
    tip('每个输入单独发生，多个输入共享同一时间曲线。'))+
    `<button class="jump-flow plain" data-tab="flow">${icon(design.flow.mode)}${L.modes[design.flow.mode]}流量 · ${design.flow.seconds} 秒 ${icon('next')}</button>`;
}
function nodeFields(n) {
  const p=n.p,id=n.id,kind=L.familyOf(n);
  const variants=Object.fromEntries(Object.values(L.catalog).filter(c=>c.family===kind).map(c=>[c.type,c.title]));
  let body=headerFor(n);
  if(L.isSource(n))return body+sourceFields(n)+outputSettings(n);
  let basic='';
  if(Object.keys(variants).length>1)basic+=selectOpt(id,'type','技术选型',variants,n.type);
  if(p.job)basic+=selectOpt(id,'job','业务预设',L.jobs);
  basic+=pair(number(id,'copies','实例数','',{step:true}),number(id,'lanes','单实例并发','',{step:true}));
  if(kind!=='db')basic+=number(id,'ms',kind==='broker'?'发布处理均值':kind==='store'?'固定开销':'平均处理耗时','ms');
  body+=section(trialLink('基础配置'),basic+'<div id="service-estimate">'+smallEstimate(n)+'</div>');
  if(kind==='db')body+=database(n);
  if(kind==='cache')body+=section('缓存行为',number(id,'hit','命中率','%',{bar:100})+
    tip('命中即返回，只有未命中才调用下游。固定命中率不模拟逐键过期。'));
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
    number(id,'windowMs','窗口长度','ms')+tip('过滤掉的事件视为处理完成。窗口为 0 时立即发出，否则在下一个窗口边界集中发出。'));
  if(kind==='app')body+=section('执行方式',`<label class="toggle-line"><input type="checkbox" ${dataField(id,'hold')} ${p.hold?'checked':''}>等待下游时占用并发槽</label>`+
    tip('关闭时本地处理完就释放并发槽。入口响应仍会等待需要确认的下游。')+
    (n.type==='lambda'?number(id,'cold','冷启动比例','%')+number(id,'coldMs','冷启动开销','ms'):''));
  if(kind==='edge')body+=section('入口保护',number(id,'limit','整组每秒放行','次')+tip('0 为不限速。到达整秒时额度刷新，超额立即拒绝。'));
  if(kind==='store'||n.type==='click')body+=section('存储开销',(n.type==='click'?number(id,'rows','扫描行数','行')+number(id,'rowBytes','每行读取','B'):'')+
    number(id,'readMB','单实例带宽','MiB/s')+tip(n.type==='click'?'每行只统计查询读取的列。':'本次操作的数据量由上游传入，用文件大小模拟完整读写。'));
  if(p.units)body+=section('查询开销',number(id,'units','单次查询工作量','倍')+tip('总耗时按工作量线性放大，多分片检索可另建并行分支。'));
  return body+faults(n)+moreFields('common','排队与波动',number(id,'queue','等待上限','条')+
    number(id,'cv','耗时变异系数','%')+number(id,'error','处理错误率','%')+
    tip('等待上限是整组共享队列，设为 0 表示无空闲槽就拒绝。变异系数是标准差与平均值之比。'))+outputSettings(n);
}
function edgeFields(e) {
  const n=getNode(e.from),to=getNode(e.to),p=n.p,id=e.id;
  const label=L.outName(n,e),info=analysis.links.get(id),order=outEdges(n.id),index=order.indexOf(e);
  return `<div class="component-head"><span class="emblem teal">${icon('connect')}</span><div><h3>数据连线</h3><small>${esc(n.name)} → ${esc(to.name)}</small></div>
    <button class="plain" data-action="remove" aria-label="删除连线" title="删除连线">${icon('trash')}</button></div>`+
    section(trialLink('传递数据'),textField(id,'label','数据名称',label)+number(id,'kb','单条大小','KiB')+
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
      tip('每秒一个总数，用逗号、空格或换行分隔，最多 300 秒。导入后默认等间隔到达。'):
      number('flow','seconds','输入时长','s')+
      (f.mode!=='steady'?number('flow','factor','峰值倍数','×'):'')+
      (spike?number('flow','begin','突发开始','s'):'')+
      (spike||f.mode==='wave'?number('flow','length',spike?'持续时长':'波动周期','s',{min:spike?1:2}):''))+
    selectOpt('flow','arrival','到达间隔',L.keys.arrival);
  return '<div id="flow-preview">'+flowGraph()+'</div>'+
    section('流量曲线',curve+tip(f.arrival==='fixed'?'固定每秒总数，同一秒内均匀到达。':'按泊松过程独立到达，每秒实际数量有随机波动。'))+
    section(trace?'入口相对权重':'基础请求率',src.map(n=>number(n.id,'rps',esc(n.name),trace?'':'/s')).join('')||tip('请先添加流量源。'))+
    section('观察窗口',number('flow','drain','停发后最多等待','s')+number('flow','seed','随机种子')+
      tip('相同配置和种子可以复现结果。到观察截止仍未完成的请求会单独列出。'));
}
function renderFields(reset=false) {
  const prev=fields.scrollTop,n=getNode(selected),e=getEdge(selected),key=tab==='flow'?'flow':selected||'blank';
  const folds=Object.fromEntries([...fields.querySelectorAll('details[data-fold]')].map(el=>[el.dataset.fold,el.open]));
  for(const btn of all('.inspector-head [data-tab]')) {
    const node=btn.dataset.tab==='node';
    btn.setAttribute('aria-pressed',String(btn.dataset.tab===tab));
    if(node)btn.textContent=e?'连线参数':'组件参数';
  }
  fields.innerHTML=tab==='flow'?flowFields():n?nodeFields(n):e?edgeFields(e):
    `<div class="pick-hint">${icon('cursor')}<h3>选择组件或连线</h3><p>选中后可调整处理方式、数据流与故障。</p><button data-tab="flow">设置输入流量</button></div>`;
  if(fields.dataset.key===key&&!reset) {
    for(const item of fields.querySelectorAll('details[data-fold]')) if(item.dataset.fold in folds)item.open=folds[item.dataset.fold];
    fields.scrollTop=prev;
  } else fields.scrollTop=0;
  fields.dataset.key=key;
}
function replaceType(d,id,type) {
  const idx=d.nodes.findIndex(n=>n.id===id),old=d.nodes[idx],base=L.defaults(type),was=L.defaults(old.type);
  // Keep deliberate overrides if the new technology exposes the same parameter.
  for(const key of Object.keys(base)) if(key in was&&old.p[key]!==was[key])base[key]=old.p[key];
  if(base.write+base.scan>100){base.write=old.p.write;base.scan=old.p.scan;}
  const name=old.name===L.catalog[old.type].title?'':old.name;
  d.nodes[idx]=L.makeNode(id,type,old.x,old.y,name,base);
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
    let tone=key==='throughput'?'good':key==='failRate'&&v?'bad':key==='capacity'?'limit':'';
    return `<button class="metric plain ${tone}" title="${title}" data-action="${key==='capacity'?'capacity':'report'}">
      <span>${label}${key==='capacity'?icon('gauge'):''}</span>${dimension(text,seconds?'s':micros?'µs':v==null?'':unit)}
      ${baseline?`<div class="delta">${delta(key,v,base)}</div>`:''}</button>`;
  }).join('');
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
    if(!p.fault||p.fault==='off'||p.at>=length)continue;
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
function runJob(op,settings,done,error,progress) {
  cancelRun();
  const designCopy=clone(design);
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
  if($('#case-run'))$('#case-run').disabled=true;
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
    result=data;stopPlay();$('#run-state').textContent='';
    $('#notice').hidden=true;$('#readout').hidden=false;
    $('#report').disabled=$('#baseline').disabled=false;
    $('#trace-open').disabled=!result.sent;
    updateExercise();
    renderMetrics();renderChart();showFrame(null);
    if(!result.sent)$('#run-state').textContent='本轮无到达';
    if(animate)replay();
  },message=>{stopPlay();showNotice(message,true);});
}
function queueSimulation() {
  if(modelIssues.length) {showNotice(modelIssues[0],true);return;}
  showNotice('正在更新模拟结果…');
  simTimer=setTimeout(()=>runSimulation(),200);
}
function captureBaseline() {
  if(!result)return;
  baseline={design:clone(design),values:measures(result,analysis),timeline:clone(result.timeline),
    sent:result.sent,failed:result.failed,open:result.open,ok:result.ok,p99:result.p99,background:clone(result.background)};
  renderMetrics();renderChart();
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

function openSheet(kind,title,body,wide=false) {
  sheetKind=kind;$('#sheet-title').textContent=title;
  $('#sheet-content').innerHTML=body;sheet.classList.toggle('broad',wide);
  if(!sheet.open)sheet.showModal();
  sheet.scrollTop=0;$('#sheet-content').scrollTop=0;
}
function closeSheet(){if(sheet.open)sheet.close();}
function closeTask() {
  if(sheetKind==='capacity'||sheetKind==='trials') {
    cancelRun();
    if(!result&&!modelIssues.length)queueSimulation();
  }
  sheetKind='';
}
function showProjects() {
  const items=Object.entries(L.examples).map(([key,[name,desc]],i)=>{
    const symbol=['layers','queue','stream','search','cloud','share','cube','db','plus'][i];
    return `<button class="example" data-example="${key}"><span class="emblem ${['teal','orange','pink','blue','green','slate','violet','blue','teal'][i]}">${icon(symbol)}</span>
      <span><b>${name}</b><small>${desc}</small></span></button>`;
  }).join('');
  openSheet('examples','示例与设计',`<div class="label-action"><strong>${esc(design.name)}</strong><button data-action="rename-project">${icon('edit')}重命名</button></div>
    <div class="examples">${items}</div>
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
    <h3>先试一个只改一处的实验</h3>
    <p>在「商品详情查询」中，缓存未命中才会查 MySQL。先保留基线，把全表扫描从 3% 改到 1%，再看 P95 和失败率。预测一下，只加商品服务的实例会有效吗？</p>
    <button class="solid" data-action="lesson">${icon('play')}载入实验并固定基线</button>
    <p>想找变化的临界点，选中组件或连线，点「参数对比」。同一轮只改一个参数，可一次对比 2 至 7 个值。选「应用」才会更新画布。</p>
    <h3>自己拼一套系统</h3>
    <ol><li>点顶部设计名选择空白画布。从组件库点击或拖入流量源、服务和存储。</li>
    <li>从一个组件的输出圆点拖到下一个组件。也可进入连线模式后依次点选两个组件。连线可编辑数据、大小、带宽、延迟和调用次数。</li>
    <li>选择节点配置参数。分支可以并行等待全部返回、串行依次调用或按权重分流。画布只允许有向无环图，重试可在消息队列配置。</li>
    <li>选择「输入流量」或点画布空白处切换波形。自定义支持逐秒请求数和单列 CSV。修改后自动重算，运行按钮能逐秒回放。</li>
    <li>在「故障注入」选择下线范围和恢复时刻。点击图表某一秒检查节点，再点同一秒回到汇总。</li></ol>
    <h3>读图与保存</h3>
    <p>节点左下为总到达次数除以输入秒数，右下为最高一秒的并发使用率。回放时两项都对应当前秒。橙色「瓶颈」来自理想稳态估算，详细报告列出实际模拟中的损失和等待。</p>
    <p>每个入口请求只结算一次。入口延迟包含各必需分支。启用「入队成功就返回上游」后，该分支计时到入队为止，后台交付另计。组件预设用于学习，页面不连接真实服务。草稿只存本浏览器，导出 JSON 可跨设备恢复。</p>
    <p class="keys">V 选择　H 平移　C 连线　F 适应画布　Delete 删除　Ctrl / ⌘ Z 撤销　Esc 取消</p>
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
  const b=analysis.bottleneck,n=getNode(b.id);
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
  const reason={full:'等待队列已满',down:'停机期间到达',crash:'执行或等待时中断',limit:'超过限速',error:'模拟处理出错',overflow:'未确认消息已满'};
  return `<div class="explain"><h3>${esc(b.name)} · ${b.kind}</h3>
    <p>每个入口请求预计触发 ${pretty(b.ratio,5)} 次访问。该处上限约 ${pretty(b.local,1)} 次/秒，换算为入口约 <strong>${pretty(b.cap,1)} RPS</strong>。设置的峰值 ${pretty(analysis.peak)} RPS${over?' 高于该上限，持续过久会积压。':' 在上限内，随机波动、故障和排队仍会影响延迟。'}</p>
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
    return [clickName(n.id,n.name),pretty(s.arrived),pretty(s.served),pretty(s.dropped),isNaN(s.peakUsage)||L.isSource(n)?'—':percent(s.peakUsage*100),
      pretty(s.peakWait),timeText(s.meanWait),timeText(s.meanService)];
  });
  const brokers=design.nodes.filter(L.isBroker).map(n=>{
    const s=r.nodes[n.id];
    return [clickName(n.id,n.name),pretty(s.published),pretty(s.acked),pretty(s.depth),pretty(s.peakBuffer),pretty(s.retried),pretty(s.exhausted)];
  });
  const detail=design.nodes.map(n=>{
    const s=r.nodes[n.id];
    if(L.familyOf(n)==='db')return `<li>${esc(n.name)} 开始点查 ${pretty(s.reads)} 次，写入 ${pretty(s.writes)} 次，全表扫描 ${pretty(s.scans)} 次。</li>`;
    if(L.familyOf(n)==='cache')return `<li>${esc(n.name)} 命中 ${pretty(s.hits)} 次，下游访问以连线统计为准。</li>`;
    if(L.familyOf(n)==='stream')return `<li>${esc(n.name)} 过滤 ${pretty(s.filtered)} 条，窗口仍有 ${pretty(s.windows)} 条。</li>`;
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
    return [clickName(e.id,getNode(e.from).name+' → '+getNode(e.to).name),esc(L.outName(getNode(e.from),e)),pretty(s.count),
      pretty(s.bytes/1048576,2),timeText(s.meanWait),timeText(s.peak)];
  });
  openSheet('report','模拟报告 · '+design.name,`<div class="summary-strip">
    <span>发出 <b>${pretty(r.sent)}</b></span><span>成功 <b class="good">${pretty(r.ok)}</b></span>
    <span>失败 <b class="bad">${pretty(r.failed)}</b></span><span>截止未完成 <b>${pretty(r.open)}</b></span></div>
    <p>${L.modes[flow.mode]}输入 ${flow.seconds} 秒，输入期间成功 ${pretty(r.finished)}，停发后成功 ${pretty(r.ok-r.finished)}。${r.open?'再观察 '+flow.drain+' 秒仍有未完成请求。':'停发后 '+timeText(r.drainMs)+' 完成入口结算。'}</p>
    <p>成功请求的 P50 为 ${timeText(r.p50)}，P95 为 ${timeText(r.p95)}，P99 为 ${timeText(r.p99)}。最多同时有 ${pretty(r.openPeak)} 个入口请求未结算。</p>
    ${asyncInfo}${diagnosis()}
    ${failures?'<h3>停机与恢复</h3><ul>'+failures+'</ul>'+tip('该合计包含在途消息与窗口内待发数据，同一请求可能在多个节点计入。流量持续时不一定归零。'):''}
    <h3>组件工作量</h3>
    ${table(['组件','到达','处理结束','本地失败','峰值占用','峰值等待','平均等待','平均处理'],rows)}
    ${tip('本地失败包含拒绝和中断。处理结束包含发生模拟错误的操作。重试和多分支可能令组件计数大于入口数。平均处理含共享 I/O 与热点锁等待，不含后续分支。')}
    ${detail?'<ul>'+detail+'</ul>':''}
    ${brokers.length?'<h3>消息交接</h3>'+table(['队列','入队','已确认','未确认','峰值未确认','计划重试','重试耗尽'],brokers):''}
    <h3>链路传输</h3>${table(['路径','数据','调用','数据量 MiB','平均等带宽','最长等带宽'],linkRows)}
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
  const same=JSON.stringify(a.flow)===JSON.stringify(design.flow)&&JSON.stringify(a.nodes.filter(L.isSource).map(n=>[n.id,n.p.rps,n.p.kb]))===JSON.stringify(design.nodes.filter(L.isSource).map(n=>[n.id,n.p.rps,n.p.kb]));
  const returns=d=>JSON.stringify(d.nodes.filter(n=>n.p.early).map(n=>n.id).sort());
  const responseChange=returns(a)!==returns(design);
  openSheet('comparison','基线对比',`<p>基线为「${esc(a.name)}」，当前为「${esc(design.name)}」。${same?'输入设置和随机种子相同。':'输入条件发生了变化，不能只用组件改动解释差异。'}</p>
    ${responseChange?'<p class="explain">消息返回时机有变化。入口延迟的统计终点不同，请同时比较后台交付情况。</p>':''}
    ${table(['指标','基线','当前','变化'],rows)}
    ${baseline.background?.enabled||result.background.enabled?table(['后台消息','入队','消费确认','重试耗尽','未确认'],[baseline.background,result.background].map((b,i)=>
      [i?'当前':'基线',...['published','acked','failed','pending'].map(k=>b?.enabled?pretty(b[k]):'—')])):''}
    <p>发出 ${pretty(baseline.sent)} → ${pretty(result.sent)}，成功 ${pretty(baseline.ok)} → ${pretty(result.ok)}，失败 ${pretty(baseline.failed)} → ${pretty(result.failed)}，截止未完成 ${pretty(baseline.open)} → ${pretty(result.open)}。</p>
    <div class="inline-buttons"><button data-action="restore">恢复基线设计</button><button data-action="capture">更新基线</button><button data-action="clear-base">移除基线</button></div>
    ${tip('差值为当前减去基线。对比保留至刷新页面，导出文件只保存当前设计。')}`,true);
}
let previousGoal={budget:100,loss:1,period:10,repeats:1};
function showCapacity() {
  if(modelIssues.length){closeSheet();toast(modelIssues[0],true);return;}
  stopPlay();cancelRun();
  const hasAsync=design.nodes.some(n=>n.p.early);
  const data=analysis.bounds.map(b=>[clickName(b.id,b.name),b.kind,pretty(b.ratio,4),pretty(b.local,1),pretty(b.cap,1)]);
  openSheet('capacity','容量测试',`<div class="capacity-start"><span>理想稳态上限</span><strong>${pretty(analysis.bottleneck.cap,0)} <small>RPS</small></strong>
    <span>受限于 ${esc(analysis.bottleneck.name)} · ${analysis.bottleneck.kind}</span></div>
    <p>保持各入口比例与业务参数，切换为平稳流量，关闭计划故障。对不同请求率进行有界搜索，记录符合目标且未超过理想上限的最高测试档位。</p>
    ${hasAsync?'<p class="explain">P95 衡量入口响应。对入队就返回的分支，另算后台消息的重试耗尽和未确认比例。两个比例都要满足设定上限。</p>':''}
    <form id="sweep-form">
    ${[['budget','P95 上限 (ms)'],['loss','失败及未完成上限 (%)'],['period','每档输入 (秒)']].map(([key,name])=>`<label>${name}<input type="number" name="${key}" required min="${L.ranges[key][0]}" max="${L.ranges[key][1]}" step="${key==='period'?1:'any'}" value="${previousGoal[key]}"></label>`).join('')}
    <label>每档复测<select name="repeats">${[1,3,5].map(n=>`<option value="${n}" ${n===previousGoal.repeats?'selected':''}>${n} 轮</option>`).join('')}</select></label>
    <button type="submit" class="solid" id="sweep-go">${icon('play')}开始测试</button></form>
    <div id="sweep-result" role="status"></div><div id="sweep-table"></div>
    <details class="capacity-list" open><summary>各处上限如何换算？${icon('chevron')}</summary>
    ${table(['组件或连线','限制因素','每请求访问','本地上限 /s','入口上限 RPS'],data)}
    ${tip('本地上限 ÷ 每个入口请求预计访问次数，取所有组件与连线的最小值。该估计忽略随机排队、故障、重试和跨组件资源争用。')}</details>
    <p class="tip">有限样本和短时模拟用于比较方案，不能证明生产环境的最大请求量。<a href="system-design-research.html#calibration" target="_blank" rel="noopener">如何校准</a></p>`,true);
  const form=$('#sweep-form'),target=$('#sweep-result'),button=$('#sweep-go');
  form.onsubmit=e=>{
    e.preventDefault();
    if(button.dataset.running) {
      cancelRun();target.textContent='本轮已停止。';reset();return;
    }
    const entries=Object.fromEntries(new FormData(form));
    previousGoal={budget:+entries.budget,loss:+entries.loss,period:+entries.period,repeats:+entries.repeats};
    if(!Number.isInteger(previousGoal.period))return;
    const records=[];
    const draw=()=>{
      $('#sweep-table').innerHTML=table(['目标 RPS','到达 RPS','成功 RPS','P95','失败及未完成',...(hasAsync?['后台失败及未确认']:[]),'停发未结算','判定'],records.map(r=>[
        pretty(r.rate),pretty(r.sent/(previousGoal.period*r.runs.length)),pretty(r.throughput),timeText(r.p95),percent(r.loss,3),...(hasAsync?[percent(r.backgroundLoss,3)]:[]),pretty(r.endOpen),
        r.pass?'<b class="good">通过</b>':'<span class="bad">'+(r.over?'超过上限':'未通过')+'</span>']));
    };
    function reset() {
      button.innerHTML=icon('play')+'重新测试';delete button.dataset.running;
      for(const input of form.querySelectorAll('input,select'))input.disabled=false;
    }
    button.dataset.running='true';button.innerHTML=icon('stop')+'停止';
    for(const input of form.querySelectorAll('input,select'))input.disabled=true;
    $('.capacity-list').open=false;$('#sweep-table').innerHTML='';target.textContent='正在模拟各档流量…';
    runJob('sweep',previousGoal,r=>{
      reset();
      target.innerHTML=`<div class="explain"><h3>${r.low?'最高通过 '+pretty(r.low)+' RPS':'没有通过的测试档位'}</h3>
        ${r.limited?'达到本轮浏览器工作量限制，实际边界可能更高。':'最低未通过档位为 '+pretty(r.high)+' RPS。'}
        测试 ${r.records.length} 档，停发后每轮最多等待 ${Math.min(300,Math.max(5,Math.ceil(r.settings.budget/1000)+1))} 秒。到达 RPS 统计实际发出的请求，随机到达时会偏离目标值。
        ${r.seeds.length>1?`<p>每档用种子 ${r.seeds.join('、')} 分别模拟，全部通过才算达标。到达与成功 RPS 为各轮平均，其余列取最差一轮的数值。任一轮没有成功时，P95 记为 —。</p>`:''}</div>`;
      records.sort((a,b)=>a.rate-b.rate);draw();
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
  try {
    if(file.size>L.limits.bytes)throw Error('设计文件不能超过 1 MiB。');
    const next=L.validate(JSON.parse((await file.text()).replace(/^\uFEFF/,'')));
    setProject(next);
  } catch(e) {toast('导入失败，保留原设计。'+(e instanceof SyntaxError?'文件不是有效 JSON。':e.message),true);}
}

/* Run the original graph at several settings before applying any change. */
function showTrials() {
  if(modelIssues.length){toast(modelIssues[0],true);return;}
  const id=selected,n=getNode(id),edge=getEdge(id);
  if(!n&&!edge)return;
  const title=n?n.name:getNode(edge.from).name+' → '+getNode(edge.to).name;
  const list=L.dimensions(design,id);
  stopPlay();cancelRun();
  openSheet('trials','参数对比 · '+title,`
    <p>每次只改一个参数，沿用当前流量曲线、随机种子和故障计划。最多比较 7 档，自动包含当前值。</p>
    <form id="trial-form">
      <label>选择参数<select id="trial-choice">${list.map(a=>`<option value="${a.key}">${a.title}${a.unit?' ('+a.unit+')':''}</option>`).join('')}</select></label>
      <label>取值，用逗号分隔<input type="text" id="trial-values" maxlength="155" autocomplete="off" required></label>
      <button type="submit" class="solid" id="trial-go"></button>
    </form>
    <div id="trial-hint" class="tip"></div>
    <div id="trial-status" role="status"></div>
    <div id="trial-rows"></div>
    <p class="tip">柱长按各列最大值分别缩放。延迟只统计成功请求。零成功时 P95 留空，需结合未完成与失败一起判断。</p>
    <p class="tip">点击「应用」将对应值带回画布，保留已有基线。若尚无基线且当前模拟已完成，会先固定当前结果。</p>`,true);
  const form=$('#trial-form'),choice=$('#trial-choice'),values=$('#trial-values'),go=$('#trial-go');
  const target=$('#trial-rows'),status=$('#trial-status');
  let rows=[],axis,busy=false;
  function indicate(running,message) {
    busy=running;status.textContent=message;
    go.innerHTML=running?icon('stop')+'停止':icon('play')+'开始对比';
  }
  function clear() {
    cancelRun();
    rows=[];target.innerHTML='';
    indicate(false,'');
  }
  function draw() {
    const scale=key=>Math.max(1e-12,...rows.map(r=>r[key]||0));
    const bar=(key,label,r)=>`<span class="trial-cell trial-${key}"><em>${label}</em><i><b style="width:${100*(r[key]||0)/scale(key)}%"></b></i></span>`;
    target.innerHTML=`<div class="trial-row trial-head"><span>${axis.title}</span><span>成功 RPS</span><span>P95 延迟</span><span>失败及未完成</span><span>稳态上限 RPS</span><span></span></div>`+
      rows.map((r,i)=>`<div class="trial-row ${r.current?'trial-now':''}">
        <strong>${r.value}${axis.unit}</strong>
        ${bar('throughput',pretty(r.throughput),r)}${bar('p95',timeText(r.p95),r)}
        ${bar('loss',percent(r.loss,2),r)}
        <span class="trial-bound">${pretty(r.cap,1)}<small title="${esc(r.name+' · '+r.kind)}">${esc(r.name)}</small></span>
        ${r.current?'<span class="trial-current">当前</span>':`<button type="button" class="plain" data-use="${i}" aria-label="应用 ${axis.title} ${r.value}${axis.unit}">应用</button>`}
        <small>发出 ${pretty(r.sent)}　失败 ${pretty(r.failed)}　截止未完成 ${pretty(r.open)}　峰值未结算 ${pretty(r.peak)}　·　${esc(r.name)} ${r.kind}
        ${r.background.enabled?'<br>后台入队 '+pretty(r.background.published)+'　重试耗尽 '+pretty(r.background.failed)+'　未确认 '+pretty(r.background.pending):''}</small>
      </div>`).join('');
  }
  function run() {
    clear();
    const levels=values.value.trim().split(/[\s,，;；]+/).filter(Boolean).map(Number);
    const total=new Set([...levels,axis.current]).size;
    indicate(true,'正在模拟…');
    runJob('compare',{id,key:axis.key,values:levels},data=>{
      rows=data;draw();
      indicate(false,'已完成 '+rows.length+' 档 · 当前值 '+axis.current+axis.unit+' · 种子 '+design.flow.seed);
    },message=>indicate(false,message),row=>{
      rows.push(row);draw();status.textContent='已完成 '+rows.length+' / '+total+' 档';
    });
  }
  choice.onchange=()=>{
    axis=list.find(a=>a.key===choice.value);
    const hints={kb:'0 KiB 表示沿用输入大小。',scanMs:'0 ms 表示按读量和带宽估算扫描时间。',prefetch:'预取为 0 表示不设预取上限，仍受未确认上限约束。'};
    $('#trial-hint').textContent=axis.min===0&&hints[axis.key]||'';
    values.value=axis.values.join(', ');
    run();
  };
  values.oninput=clear;
  form.onsubmit=e=>{
    e.preventDefault();
    if(busy){cancelRun();indicate(false,'本次对比已停止。');}
    else run();
  };
  target.onclick=e=>{
    const button=e.target.closest('[data-use]');
    if(!button)return;
    const row=rows[+button.dataset.use];
    cancelRun();
    if(result&&!baseline)captureBaseline();
    closeSheet();setValue(id,axis.key,row.value);
    toast('已应用 '+axis.title+' '+row.value+axis.unit+'，可撤销');
  };
  choice.onchange();
}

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

function updateExercise() {
  const pane=$('#case-bar');
  pane.hidden=!exercise;
  studio.classList.toggle('has-case',!!exercise);
  if(!exercise)return;
  const focus=getNode(exercise.target)?.p||getEdge(exercise.target);
  const changed=focus&&Object.entries(exercise.overrides).every(([k,v])=>focus[k]===v);
  const code=String(caseId).padStart(2,'0');
  pane.innerHTML=`<a title="回到原文和案例" href="system-design-research.html#case-${code}">实验 ${code}</a>
    <span>${esc(studyCases[caseId-1].question)}</span>
    <button id="case-run" data-action="${changed?'reset-case':'run-case'}" ${!changed&&!result?'disabled':''}>${icon(changed?'undo':'compare')}${changed?'还原示例':exercise.action}</button>`;
}
function compareExercise() {
  if(!exercise||!result)return;
  try {
    const next=L.variant(design,exercise);
    captureBaseline();
    change(next,{selection:exercise.target,pane:'node'});
    toast('已保留修改前的基线，结果区会显示差异。');
  } catch(e) {toast(e.message,true);}
}
function lesson() {
  const example=L.example('shop');
  setProject(example);choose('n4',!narrow.matches);
  baseline=null;showNotice('正在保存商品查询基线…');
  runJob('simulate',{},data=>{
    result=data;$('#notice').hidden=true;$('#readout').hidden=false;
    $('#report').disabled=$('#baseline').disabled=false;
    $('#trace-open').disabled=false;
    captureBaseline();showFrame(null);
    toast('基线已固定。将 MySQL 的全表扫描改为 1%，观察差值。');
  },e=>showNotice(e,true));
}
function chooseFlow() {tab='flow';renderFields(true);showPanel('inspector');}
function action(key) {
  const n=getNode(selected),edge=getEdge(selected);
  switch(key) {
    case 'palette':case 'inspector':togglePanel(key);break;
    case 'examples':showProjects();break;
    case 'run-case':compareExercise();break;
    case 'reset-case':
      if(exercise) {baseline=null;change(exercise.design,{selection:exercise.target,pane:'node',fit:true});}
      break;
    case 'clear-filter':$('#filter').value='';drawPalette();break;
    case 'first':addComponent('http');break;
    case 'help':showHelp();break;
    case 'link':hidePanels();setMode('connect',selected);break;
    case 'cancel-wire':setMode('select');break;
    case 'duplicate':if(n)addComponent(n.type,null,n);break;
    case 'remove':removeSelected();break;
    case 'rename':showRename(false);break;
    case 'rename-project':showRename(true);break;
    case 'report':showReport();break;
    case 'trace':showTrace();break;
    case 'capacity':showCapacity();break;
    case 'trials':showTrials();break;
    case 'replay':replay();break;
    case 'csv':exportMetrics();break;
    case 'export':exportProject();break;
    case 'import':closeSheet();$('#import-file').click();break;
    case 'save-preview':closeSheet();savePreview();break;
    case 'trace-load':$('#trace-file').click();break;
    case 'trace-apply':parseTrace($('#trace').value);break;
    case 'lesson':lesson();break;
    case 'break':edit(d=>Object.assign(d.nodes.find(node=>node.id===selected).p,
      {fault:'all',at:Math.floor(d.flow.seconds/3),down:5}));break;
    case 'repair':setValue(n.id,'fault','off');break;
    case 'earlier':
      if(edge)edit(d=>{
        const ids=outEdges(edge.from).map(e=>e.id),prev=ids[ids.indexOf(edge.id)-1];
        if(!prev)return;
        const i=d.edges.findIndex(e=>e.id===edge.id),j=d.edges.findIndex(e=>e.id===prev);
        [d.edges[i],d.edges[j]]=[d.edges[j],d.edges[i]];
      });
      break;
    case 'compare':if(baseline)showComparison();else{closeSheet();captureBaseline();}break;
    case 'capture':closeSheet();captureBaseline();break;
    case 'restore':setProject(clone(baseline.design),true);break;
    case 'clear-base':baseline=null;closeSheet();renderMetrics();renderChart();break;
    case 'arrange':closeSheet();autoLayout();break;
    case 'undo':case 'redo':closeSheet();travel(key==='undo');break;
    case 'theme':{
      const buttons=all('.theme-picker button');
      const idx=buttons.findIndex(b=>b.getAttribute('aria-pressed')==='true');
      buttons[(idx+1)%buttons.length]?.click();showMore();break;
    }
  }
}
function shortcuts(e) {
  if(e.defaultPrevented||e.isComposing||document.querySelector('dialog[open]')||e.target.closest('input,textarea,select,[contenteditable]'))return;
  const k=e.key.toLowerCase();
  if(e.ctrlKey||e.metaKey) {
    if(k==='z'||k==='y'){e.preventDefault();travel(k==='z'&&!e.shiftKey);}
    if(k==='s'){e.preventDefault();exportProject();}
    if(k==='d'&&getNode(selected)){e.preventDefault();action('duplicate');}
    return;
  }
  if(e.altKey)return;
  if(k==='escape') {
    if(cursor!==null)stopPlay();
    if(studio.classList.contains('wide'))$('#expand').click();
    hidePanels();setMode('select');
  }
  if(k==='?'||k==='？')showHelp();
  if(k==='delete'||k==='backspace'){e.preventDefault();removeSelected();}
  if(k==='f')fitView();
  if(k==='c')setMode('connect');
  if(k==='v')setMode('select');
  if(k==='h')setMode('hand');
  if(k===' '&&!e.target.closest('button,summary,a')){e.preventDefault();spaceHeld=true;}
}
function initApp() {
  syncIcons();initPalette();initFields();initCanvas();initMonitor();
  document.addEventListener('click',e=>{
    const button=e.target.closest('button');if(!button||button.disabled)return;
    const {action:key,example,tab:pane,pick,flowMode}=button.dataset;
    if(key)action(key);
    if(example)setProject(L.example(example));
    if(pane){tab=pane;renderFields(true);}
    if(pick){closeSheet();choose(pick);ensureVisible(pick);}
    if(flowMode)setValue('flow','mode',flowMode);
  });
  document.addEventListener('keydown',shortcuts);
  document.addEventListener('keyup',e=>{if(e.key===' ')spaceHeld=false;});
  addEventListener('blur',()=>spaceHeld=false);
  $('#templates').onclick=showProjects;
  $('#more').onclick=showMore;
  $('#help').onclick=$('#canvas-help').onclick=showHelp;
  $('#import').onclick=()=>action('import');
  $('#import-file').onchange=e=>{const file=e.target.files[0];e.target.value='';importProject(file);};
  $('#export').onclick=exportProject;
  $('#capacity').onclick=showCapacity;
  $('#traffic').onclick=chooseFlow;
  $('#undo').onclick=()=>travel(true);$('#redo').onclick=()=>travel(false);
  $('#close-sheet').onclick=closeSheet;sheet.onclose=closeTask;
  sheet.addEventListener('click',e=>{
    const b=sheet.getBoundingClientRect();
    if(e.target===sheet&&(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom))closeSheet();
  });
  $('#veil').onclick=hidePanels;
  updateTop();save();drawCanvas();fitView();renderFields();
  if(storageError)toast('无法读取本机草稿。请导出 JSON 保留设计。',true);
  else if(preview&&narrow.matches)toast('当前为示例副本。点右上角「···」可保存为草稿。');
  runSimulation();
}
initApp();

})();
