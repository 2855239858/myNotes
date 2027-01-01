// The interview workbook is separate from the free canvas and its undo stack.
// A reference is an ephemeral sandbox. Only the learner's own attempts count.
const interviewKey='yunchuan.design.interview.v1.';
const workbook=new Map(),tasks=Object.values(L.interviews);
const storedVersions=new WeakMap();
const levels=['全部','入门','进阶','挑战'];
let volumeFilter=0,bookTerm='';
const taskIcons=['connect','play','search','layers','queue','layout','radio','bucket','wallet','stream'];
let interview=null,suspended=null,drillFilter=0,reviewJob=null;
const task=()=>interview&&L.interviews[interview.id];
const taskNumber=q=>String(q.number).padStart(2,'0');
const isAnchor=id=>!!interview?.anchors.includes(id);
const readString=(s,limit=2000)=>typeof s==='string'?s.slice(0,limit):'';
const blankDrill=id=>({id,asked:[],answers:{},notes:{},self:[],draft:null,attempts:0,passed:false,best:null,checked:false});
let libraryTier=linkedTier??2;
const drillStoreId=(id,tier)=>id+(tier?'.tier'+tier:'');
function readDrill(id,fresh=false,tier=0){
  const workbookKey=drillStoreId(id,tier);
  const old=workbook.get(workbookKey);
  if(old&&(!fresh||interview?.book===old||interview?.own?.book===old||old.memory))return old;
  const row=blankDrill(id);
  try{
    const raw=localStorage.getItem(interviewKey+workbookKey);
    storedVersions.set(row,raw);
    if(raw){
      const v=JSON.parse(raw);
      if(v.draft){
        row.draft=L.validate(v.draft);
        if(tier?!matchesTier(row.draft,id,tier):row.draft.arch||!L.interviewDesign(id).nodes.every(n=>row.draft.nodes.some(m=>m.id===n.id&&L.familyOf(m)===L.familyOf(n))))throw Error();
      }
      if(v.best?.unit>0&&Number.isFinite(v.best.unit))row.best={unit:v.best.unit,design:L.validate(v.best.design)};
      for(const key of ['avg','peak','band','sizing'])row.answers[key]=readString(v.answers?.[key],32);
      for(const key of ['api','decision','measure','follow'])row.notes[key]=readString(v.notes?.[key]);
      row.asked=['scope','traffic','goals'].filter(k=>v.asked?.includes(k));
      row.self=[0,1,2].filter(k=>v.self?.includes(k));
      row.checked=v.checked===true;row.sized=v.sized===true;row.passed=v.passed===true;
      if(Number.isSafeInteger(v.attempts))row.attempts=Math.max(0,v.attempts);
    }
  }catch{Object.assign(row,blankDrill(id),{memory:true});}
  workbook.set(workbookKey,row);
  return row;
}
function storageLabel(){
  const b=interview.book;
  if(interview.template&&interview.tier)return '副本的设计、估算和笔记只在本次查看时保留';
  if(b.conflict)return '另一标签页已更新。本页保留独立副本，请导出设计和复盘。';
  if(b.memory)return '仅本页保留，请导出设计和复盘';
  return interview.template?'副本不覆盖设计，估算与笔记共用':'自动保存到此浏览器';
}
function storeDrill(){
  if(interview.template&&interview.tier)return;
  const row=interview.book;
  if(!row.memory)try{
    const key=interviewKey+drillStoreId(row.id,interview.tier);
    if(localStorage.getItem(key)!==storedVersions.get(row)){
      row.memory=true;row.conflict=true;
      toast(storageLabel(),true);
    }else{
      const raw=JSON.stringify(row);
      localStorage.setItem(key,raw);storedVersions.set(row,raw);
    }
  }catch{row.memory=true;toast(storageLabel(),true);}
  const label=$('#drill-storage');
  if(label)label.textContent=storageLabel();
}
function saveInterview(label,persist){
  if(!interview.template&&persist){
    interview.book.draft=design;
    storeDrill();
  }
  const text=interview.template?'参考副本':interview.book.memory?'仅本页':interview.book.draft?'作答已保存':'练习中';
  label.innerHTML=icon(interview.template?'copy':interview.book.memory?'warning':'check')+text;
  label.title=storageLabel();
}
function allowsInterviewChange(next){
  const q=task();
  if(!q)return true;
  if(interview.tier){
    if(matchesTier(next,interview.id,interview.tier))return true;
    toast('请保留本题和本档的输入、技术类别与交付职责。跨题导入请先退出练习。',true);
    return false;
  }
  if(next.arch){toast('请先切到相同的架构练习档位。',true);return false;}
  const anchors=L.interviewDesign(q.id).nodes;
  const ok=anchors.every(a=>next.nodes.some(n=>n.id===a.id&&L.familyOf(n)===L.familyOf(a)&&(!L.isSource(a)||n.type===a.type)));
  if(!ok){toast('需保留本题输入和交付端点。请导入这道题导出的设计，或先退出面试。',true);return false;}
  return true;
}
function snapshotBoard(){
  return {design,selected,tab,exercise,preview,baseline,undo:undo.slice(),redo:redo.slice(),
    surface,lens,camera:{...camera},autoFit,filter:$('#filter').value,chartMode,href:location.href,
    flowKey,small:monitor.classList.contains('minimized'),popped:monitor.classList.contains('popped')};
}
function restoreBoard(v){
  cancelRun();stopPlay();lastEdit=null;
  design=L.validate(v.design);
  sceneKey=design.arch&&v.flowKey!=null?design.arch.id+design.arch.level:'';
  flowKey=v.flowKey||'';selected=v.selected;tab=v.tab;exercise=v.exercise;preview=v.preview;baseline=v.baseline;
  undo.splice(0,undo.length,...v.undo);redo.splice(0,redo.length,...v.redo);
  chartMode=v.chartMode;lens=v.lens;
  $('#filter').value=v.filter;drawPalette();
  changeSurface('map');setMode('select');hidePanels();
  if(landscape.matches?!!v.popped!==monitor.classList.contains('popped'):
    (v.small??phone.matches)!==monitor.classList.contains('minimized'))$('#collapse').click();
  $('#fields').scrollTop=0;
  // Opening a task or returning from a copy must not write stale data.
  applyChange(true,false,false,false);
  if(v.autoFit===false){autoFit=false;Object.assign(camera,v.camera);transform();}
  if(v.surface!=='map')changeSurface(v.surface);
  requestAnimationFrame(()=>{if(autoFit&&surface==='map')fitView();});
}
function cleanBoard(d,selection='src'){
  return {design:d,selected:selection,tab:'node',exercise:null,preview:false,baseline:null,
    undo:[],redo:[],filter:'',chartMode:'rate',surface:'map',lens:'architect'};
}
function drillUrl(id){
  const url=new URL(location.href);
  for(const key of ['example','experiment','case','compare','trial','view','lens','interview','tier','plan'])url.searchParams.delete(key);
  if(id){url.searchParams.set('interview',id);url.searchParams.set('tier',interview?.tier||0);}
  url.hash='';
  return url;
}
function setDrillUrl(url){try{history.replaceState(null,'',url);}catch{/* file previews */}}
function enterInterview(id,tier=libraryTier){
  if(!L.own(L.interviews,id))return;
  if(interview?.id===id&&interview.tier===tier){interviewScreen('brief');return;}
  stopInterviewReview();libraryTier=tier;
  if(!interview){
    suspended=snapshotBoard();
    const previous=new URL(suspended.href);
    if(previous.searchParams.has('interview')){previous.searchParams.delete('interview');previous.searchParams.delete('tier');}
    suspended.href=previous.href;
  }
  const book=readDrill(id,true,tier),start=tier?Arch.designFor(id,tier,'start'):L.interviewDesign(id);
  interview={id,tier,book,anchors:start.nodes.map(n=>n.id),template:false,own:null,report:null,last:null,stage:1};
  setDrillUrl(drillUrl(id));
  restoreBoard(cleanBoard(book.draft||start));
  interviewScreen('brief');
}
function leaveInterview(){
  closeSheet();stopInterviewReview();
  const prior=suspended;interview=null;suspended=null;
  if(prior){
    const url=new URL(prior.href);
    if(url.searchParams.has('hints'))url.searchParams.set('hints',hintsOn?'on':'off');
    setDrillUrl(url);restoreBoard(prior);
  }else setDrillUrl(drillUrl(null));
  $('#interview-open').focus();
}
function openTemplate(){
  if(!interview)return;
  if(!interview.template)interview.own={...snapshotBoard(),report:interview.report,last:interview.last,stage:interview.stage,book:interview.book};
  if(interview.tier)interview.book=clone(interview.own.book);
  interview.template=true;interview.report=null;interview.last=null;
  interview.copyOption=!!interview.option;
  restoreBoard(cleanBoard(interview.tier?Arch.designFor(interview.id,interview.tier,interview.copyOption?'b':'a'):referenceDesign(interview.copyOption)));
  toast('参考方案在独立副本中运行。点「返回作答」可恢复你的设计。');
}
function resumeAnswer(){
  if(!interview?.template)return;
  interview.template=false;
  const {report,last,stage,book}=interview.own;Object.assign(interview,{report,last,stage,book});
  restoreBoard(interview.own);interview.own=null;
}
function stopInterviewReview(){
  if(!reviewJob)return;
  cancelRun();reviewJob=null;
}
function finishInterviewSheet(){
  stopInterviewReview();
  if(!result&&!modelIssues.length&&!simulation)queueSimulation();
}
function paintInterviewBar(){
  const bar=$('#interview-bar');
  studio.classList.toggle('in-interview',!!interview);
  bar.hidden=!interview;
  $('#interview-open').classList.toggle('learning',!!interview);
  if(!interview){bar.replaceChildren();return;}
  const q=task(),template=interview.template;
  bar.classList.toggle('copy-mode',template);
  bar.innerHTML=`<button class="plain ib-topic" data-drill="brief" title="查看题目与要求">
      <b>${template?'参考副本':'第 '+taskNumber(q)+' 题'}</b><span>${q.title}</span>${icon('chevron')}</button>
    <span class="ib-goal">${interview.tier?tierTitles[interview.tier]+' · '+currentSpec().lanes.length+' 条业务流 · '+(currentSpec().scale||'逐流交付与故障验收'):
        '高峰 '+pretty(q.peak)+' RPS · P95 ≤ '+q.ms+' ms'+(q.delivery?' · 交付 ≤ '+q.delivery+' ms':'')}</span>
    <div class="ib-actions">
      ${template?'<button data-drill="resume">'+icon('undo')+'返回作答</button>':
        '<button class="plain ib-brief" data-drill="build">要求</button><button class="plain ib-ref" data-drill="reference">参考解</button>'}
      <button class="solid" id="interview-submit" data-drill="grade">${icon('receipt')}${template?'评审副本':'提交评审'}</button>
      <button class="plain ib-exit" data-drill="exit" title="退出面试，恢复自由画布" aria-label="退出面试">${icon('close')}</button>
    </div>`;
}
const resourceLink=(url,label)=>`<a href="${esc(url)}" target="_blank" rel="noopener">${esc(label)} ${icon('external')}</a>`;
function methodSources(){
  return `<details class="drill-method"><summary>${icon('book')} 题目与评审依据</summary>
    <p>依据 ${resourceLink('https://blog.bytebytego.com/p/system-design-interview-books-volume','Alex Xu 的两卷目录')} 和公开工程案例设计原创练习。数字、故障、资源点和通过线均为练习设定，不代表公司招聘评分表、生产流量或云报价。</p>
    <p>面试过程参考 ${resourceLink('https://www.atlassian.com/company/careers/resources/interviewing/engineering','Atlassian 工程面试指南')}、${resourceLink('https://careers.microsoft.com/v2/global/en/hiring-tips/technical-interviewing.html','Microsoft 技术面试指南')} 与 ${resourceLink('https://www.hellointerview.com/learn/system-design/in-a-hurry/delivery','Hello Interview 解题流程')}。公开题型见 ${resourceLink('https://github.com/donnemartin/system-design-primer#system-design-interview-questions-with-solutions','System Design Primer')}。</p>
    <p>把服务目标写成可测比例，参考 ${resourceLink('https://sre.google/workbook/implementing-slos/','Google SRE · 服务目标')}。把成本除以合格业务量，参考 ${resourceLink('https://docs.aws.amazon.com/wellarchitected/latest/framework/cost02-bp02.html','AWS · 单位成本')}。每题另附可追溯的工程资料。</p>
  </details>`;
}
function interviewLibrary(focus=false){
  stopInterviewReview();
  const count=tasks.filter(q=>readDrill(q.id,true,libraryTier).passed).length;
  const pool=volumeFilter===3?syllabus.filter(s=>s.extra).map(s=>L.interviews[s.extra]):
    volumeFilter?courseKeys(volumeFilter).map(id=>L.interviews[id]):tasks;
  const visible=pool.filter(q=>libraryTier||!drillFilter||q.level===drillFilter);
  const body=`<div class="drill studio-books">
    <div class="drill-hero">
      <div><small>系统设计 · 面试训练</small><h3>从需求澄清到方案评审</h3>
      <p>31 道题，每题三档。选择难度，分别保存作答、估算和复盘。</p></div>
      <div class="book-progress"><strong>${count}<small> / ${tasks.length}</small></strong><span>通过验收</span>
        <progress value="${count}" max="${tasks.length}" aria-label="通过验收的题目"></progress></div>
    </div>
    <div class="arch-level-choice">${sceneTiers(libraryTier,'book-tier',true)}<small>${tierNotes[libraryTier]} · 本档通过 ${count} 题</small></div>
    <div class="study-chooser"><label>题目范围<select id="course-volume">${chooser([0,1,2,3].map(i=>[String(i),courseLabel(i)]),String(volumeFilter))}</select></label>
      <label>查找题目<input id="course-search" type="search" placeholder="题目、组件或考点…" value="${esc(bookTerm)}"></label>
      ${sourceLink('两卷导读','system-design-cases.html')}</div>
    <div class="book-levels" ${libraryTier?'hidden':''} role="group" aria-label="筛选难度">${levels.map((v,i)=>`<button class="plain" data-level="${i}" aria-pressed="${i===drillFilter}">${v}</button>`).join('')}
    ${interview?'<button class="plain book-resume" data-drill="brief">当前题目 '+icon('arrow')+'</button>':''}</div>
    <div class="book-list">${visible.map(q=>{
      const row=readDrill(q.id,false,libraryTier);
      const state=row.passed?'已通过':row.attempts?'待改进':row.draft||row.asked.length||Object.values(row.notes).some(Boolean)||Object.values(row.answers).some(Boolean)?'继续':'';
      const color=['','teal','blue','violet'][q.level];
      return `<button class="book-card plain" data-task="${q.id}">
        <span class="emblem ${color}">${taskIcons[q.number-1]?icon(taskIcons[q.number-1]):emblemIcon(topicOf(q.id).parts[0])}</span>
        <span class="book-meta"><b>${q.title}</b><small>${libraryTier?tierTitles[libraryTier]:levels[q.level]} · ${q.topic}</small><small>${courseName(topicOf(q.id),q.id)} · ${topicOf(q.id).title}</small></span>
        ${state?'<span class="book-state">'+(row.passed?icon('check'):'')+state+'</span>':'<span class="book-index">'+taskNumber(q)+'</span>'}
        ${icon('next')}</button>`;
    }).join('')}</div>
    <p role="status" id="course-result"></p>
    <p>每道题独立保存作答。参考副本和自由画布互不覆盖。关闭「提醒」可先自行判断，提交时仍会给出评审结果。</p>
    ${methodSources()}
    ${interview?'<div class="drill-foot"><button data-drill="exit">退出面试，返回自由画布</button></div>':''}
  </div>`;
  drillSheet('系统设计面试题库',body);
  const select=$('#course-volume'),search=$('#course-search');
  const filterCards=()=>{
    let count=0;
    for(const card of sheet.querySelectorAll('[data-task]')){
      card.hidden=!taskMatches(L.interviews[card.dataset.task],bookTerm);
      if(!card.hidden)count++;
    }
    $('#course-result').textContent=count?'显示 '+count+' / '+tasks.length+' 道题':'没有匹配的题目。试试清空搜索、切换卷别或难度。';
  };
  search.oninput=()=>{bookTerm=search.value;filterCards();};
  select.onchange=()=>{volumeFilter=Number(select.value);interviewLibrary();$('#course-volume').focus({preventScroll:true});};
  filterCards();
  if(focus)sheet.querySelector('[data-level="'+drillFilter+'"]').focus({preventScroll:true});
}

const drillSteps=[['brief','需求'],['estimate','估算'],['build','搭建'],['review','评审'],['debrief','复盘']];
const asks=[['scope','这次要做什么？哪些功能可以先不做？'],['traffic','每天有多少输入？高峰和数据量有多大？'],['goals','延迟、可靠性和资源预算有什么要求？']];
const estimateLabels={avg:'平均请求率',peak:'高峰请求率',band:'高峰数据量'};
const unitFor=k=>k==='band'?'MiB/s':'RPS';
function drillSheet(title,body){
  openSheet('interview',title,body,true);
  const caption=$('#sheet-title');
  caption.tabIndex=-1;caption.focus({preventScroll:true});
}
function nextStep(to,label){
  return `<button class="solid" data-drill="${to}">${label}${icon('arrow')}</button>`;
}
function drillFrame(step,body){
  const q=task();
  const nav=drillSteps.map(([key,name],i)=>`<button class="plain" data-drill="${key}" ${step===key?'aria-current="step"':''}><span>${i+1}</span>${name}</button>`);
  const shelf=`<nav class="drill-tabs" aria-label="面试步骤">
    ${nav.join('')}<button class="plain drill-answer" data-drill="reference" ${step==='reference'?'aria-current="page"':''}>${icon('book')}参考解</button>
  </nav>`;
  const footer=`<div class="drill-bottom">
    <button class="plain" data-drill="library">${icon('layout')}全部题目</button>
    <span id="drill-storage">${storageLabel()}</span>
    <button class="plain" data-drill="canvas">${interview.template?'查看副本':'回到画布'}${icon('next')}</button></div>`;
  drillSheet((interview.template?'参考副本 · ':taskNumber(q)+'  /  ')+q.title,
    `<div class="drill">${shelf}${step==='brief'?archTierChooser():''}${body}${footer}</div>`);
}
function trafficText(q){
  const population=q.actors?pretty(q.users)+' 个'+q.actors+'，每个':'日活 '+pretty(q.users)+' 人，每人';
  return `${population}每天平均 ${q.each} 次，高峰为日均速率的 ${q.factor} 倍。每次按 ${q.kb} KiB 计算。`;
}
function targetText(q){
  return `入口 P95 ≤ ${q.ms} ms，成功率 ≥ ${q.success}%，按时响应和按期完整交付都要达到 ${q.timely}%。${q.delivery?'后台交付 P95 ≤ '+q.delivery+' ms，最终交付率 ≥ '+q.success+'%。':''}每千次按期完整交付最多 ${q.cap} 资源点。${q.change}`;
}
function briefView(q,book,p){
  const replies={scope:p.scope,traffic:trafficText(q),goals:targetText(q)};
  return `<div class="drill-pitch"><span class="emblem teal">${icon('people')}</span><div><small>面试官 · ${levels[q.level]} · ${q.topic}</small>
    <h3>${esc(p.pitch)}</h3></div></div>${chapterExercise(q)}
    <div class="drill-line"><h3>先向面试官提问</h3><span id="ask-count" aria-live="polite">已确认 ${book.asked.length} / 3</span></div>
    <div class="ask-list">${asks.map(([k,text])=>{
      const done=book.asked.includes(k);
      return `<div class="ask-row"><button class="plain" data-ask="${k}" aria-controls="reply-${k}" aria-expanded="${done}">${text}
        <span>${icon(done?'minus':'plus')}</span></button><p id="reply-${k}" ${done?'':'hidden'}>${esc(replies[k])}</p></div>`;
    }).join('')}</div>
    <div class="drill-foot"><button class="plain" data-drill="build">直接看要求</button>${nextStep('estimate','开始估算')}</div>`;
}
function estimateView(q,book){
  const answers=L.estimateWorkload(q.id,book.answers);
  const bonus=L.sizingExercise(q.id,book.answers.sizing);
  const formulas={avg:pretty(q.users)+' × '+q.each+' ÷ 86,400',peak:pretty(q.avg)+' × '+q.factor,band:pretty(q.peak)+' × '+q.kb+' ÷ 1,024'};
  return `<h3>用业务规模推算容量</h3><p>${trafficText(q)} 仅估算一份有效载荷，不含副本、协议开销和内部扇出。</p>
    <form id="estimate-workload">
      <div class="estimate-fields">${answers.map(({key,value,pass,entered})=>`<label>
        ${estimateLabels[key]}<span><input id="estimate-${key}" type="number" name="${key}" step="any" min="0" inputmode="decimal"
          value="${esc(book.answers[key])}" placeholder="填入估算">${unitFor(key)}</span>
        ${book.checked?`<small class="estimate-mark" data-ok="${pass}">${icon(pass?'check':'info')}${pass?'估算合理':entered===null?'尚未填写':entered>value?'估算偏高':'估算偏低'}</small>`:''}</label>`).join('')}</div>
      <p>允许 ±5% 误差。估算帮助你选择规模，验收一律使用题设流量。</p>
      <div class="drill-foot"><button class="plain" data-drill="build" type="button">跳过估算</button>
        <button class="${book.checked?'':'solid'}" type="submit">${icon('check')}核对估算</button>
        ${book.checked?nextStep('build','查看搭建要求').replace('<button ','<button type="button" '):''}</div>
    </form>
    <details class="drill-method" ${book.checked?'open':''}><summary>${icon('help')}查看推导</summary>
      ${answers.map(({key,value})=>`<p><b>${estimateLabels[key]}</b>　${formulas[key]} ≈ <b>${pretty(value,4)} ${unitFor(key)}</b></p>`).join('')}
      <p>一天有 86,400 秒。1 MiB 等于 1,024 KiB。换算为链路的 Mbps 时，每秒 MiB 数乘以 8.388608。</p></details>
    <details class="drill-method" id="sizing-detail" ${book.sized?'open':''}>
      <summary>${icon('target')}专项估算 · ${bonus.title}（选做）</summary>
      <p id="sizing-prompt">${bonus.prompt} ${bonus.exact?'请填准确的整数。':'允许 ±5% 误差。'}</p>
      <form id="estimate-sizing">
        <label><input name="sizing" id="estimate-sizing-value" aria-label="${bonus.title}" aria-describedby="sizing-prompt" type="number" min="0"
          step="${bonus.exact?'1':'any'}" inputmode="${bonus.exact?'numeric':'decimal'}" placeholder="填入估算" value="${esc(book.answers.sizing)}">${bonus.unit}</label>
        <button type="submit">核对加练</button>
      </form>
      ${book.sized?`<div id="sizing-result" class="drill-callout" data-ok="${bonus.pass}" role="status">
        <h4>${bonus.pass?'估算合理':bonus.entered==null?'参考推导':bonus.entered>bonus.value?'估算偏高':'估算偏低'}</h4>
        <p>${bonus.formula} ≈ <b>${pretty(bonus.value,4)} ${bonus.unit}</b></p><p>${bonus.why}</p></div>`:''}
    </details>`;
}
function drillRules(q){
  return `<details class="drill-method"><summary>${icon('sliders')}验收口径与资源点算法</summary>
    <p>每种场景各测两次，随机种子 42 和 43。每秒固定请求总数，秒内时刻和处理时间随机。三组共六轮，各项都要过线。停流后最多再等待 5 秒，未完成也算入分母。</p>
    <p>入口成功率至少 ${q.success}%，成功请求的 P95 不高于 ${q.ms} ms，按时响应占全部输入至少 ${q.timely}%。整个输入窗口内的平均成功响应速率至少为输入速率的 97%。</p>
    <p>按笔核对指定的输出。允许的缓存命中算作对应查询完成。已报告完成却缺少输出或出现重复交付，均不通过。按时响应且按期完整交付的笔数至少占输入的 ${q.timely}%。${q.delivery?'后台从入口开始计时，交付 P95 不高于 '+q.delivery+' ms，最终交付率至少 '+q.success+'%，截止时不能有未确认任务。重试耗尽计入交付失败，占用 0.5% 的失败预算。':''}</p>
    <p>使用固定输入、故障和目标。按业务预设给本地耗时、波动、写入时间、常驻内存、CPU 需求和载荷设下限，链路延迟最低 0.4 ms。${q.hit!=null?'常态缓存命中上限为 '+q.hit+'%。':''}${q.id==='payment'?'账本刷盘至少 1 ms。':''}保留更大的开销、正常配额和额外错误率。普通「运行模拟」可自设故障，评审只复现题目指定的场景。</p>
    <h4>每千次合格交付的资源点</h4>
    <p>六轮资源点总和 × 1,000 ÷ 六轮按期完整交付总笔数。上限 ${q.cap}。这是透明的教学权重，可比较同一题的方案，不代表云价格。</p>
    <ul><li>每台独占或自建主机每秒计 1 + vCPU + 内存 MiB / 4,096 + 磁盘容量 / 500 + 磁盘带宽 / 250 + IOPS / 6,000 + 网卡 Mbps / 2,000 + 文件句柄上限 / 131,072。共享主机只计一次。</li>
    <li>每实例秒计 0.1 + 有效并发 / 50。每个组件每秒再加（等待队列上限 + 消息缓冲上限）/ 100,000。固定实例按观测时长计，动态实例按存活时长计。</li>
    <li>托管服务每实例秒加 1 + 键分区数 / 2（默认 1 个分区）。Lambda 和 Cloud Run 每实例秒加 1.25 ×（1 + vCPU + 内存 MiB / 4,096）。两者另按每千次到达各加 1。</li>
    <li>每条链路每秒加带宽 Mbps / 10,000，每传 1 GiB 加 1。停流后的实际排空时间也计费。</li></ul>
    <p>验收仅覆盖模型能观测的行为。数据正确性、去重实现、真实故障切换和运维复杂度需要另行验证。复盘中的自评独立记录。</p></details>`;
}
function buildView(q){
  const extra=[];
  if(['short','product','feed'].includes(q.id))extra.push('数据库按键读取时，写入和全表扫描均为 0%。本题的 SQLite 样本是内存表，不能充当持久库。');
  if(['chat','clicks'].includes(q.id))extra.push('持久库逐条写入，写入比例 100%。若用 MySQL 或 PostgreSQL，须同步提交。SQLite 样本为内存表，不作持久库。');
  if(q.hit!=null)extra.push('最多使用一层缓存，常态命中率按 '+q.hit+'% 封顶。');
  const stages=L.interviewStages(q);
  return `<div class="drill-flow"><span>${icon('globe')}${q.input}</span>${icon('arrow')}<b>你的设计</b>${icon('arrow')}<span>${icon('target')}${q.output}</span></div>
    <h3>需要交付什么</h3>
    <ul class="drill-list">${q.need.concat(extra).map(v=>'<li>'+v+'</li>').join('')}</ul>
    <h3>如何验收</h3>
    <div class="drill-stages">${stages.map(s=>`<div><small>${s.label} · ${s.seconds} 秒</small><strong>${pretty(s.rps)} <small>RPS</small></strong></div>`).join('')}</div>
    <p>${targetText(q)} 输入期间成功吞吐至少达到输入速率的 97%。</p>
    ${drillRules(q)}
    <details class="drill-method"><summary>${icon('cursor')}第一次使用画布</summary>
      <ol><li>带标签的组件已经放好。点组件库添加中间环节，拖动卡片调整位置。</li>
      <li>从输出圆点拖向下一张卡片，或选连线工具后依次点两个组件。点组件或连线调整参数，切换到「部署」分配主机。</li>
      <li>「运行模拟」试跑当前流量。「提交评审」按题设重测，从报告返回可疑参数。关闭导航中的提醒可自行排查。</li></ol>
    </details>
    <div class="drill-foot">${interview.template?'<button data-drill="resume">返回作答</button>':'<button class="plain" data-drill="reset">'+icon('undo')+'重置起始图</button>'}
      ${nextStep('canvas',interview.template?'查看副本':'进入画布')}</div>`;
}

const noteQuestions=p=>[
  ['api','接口与数据模型','请求和响应有哪些字段？数据按什么键读写？'],
  ['decision','技术选型与取舍','比较两个可行方案。为什么这样选？什么条件下你会换方案？'],
  ['measure','验证与改进','哪一轮最差？用两个数字说明限制在哪里，下一步只改一个什么参数？'],
  ['follow','面试官追问',p.follow]
];
const answerNames=['选型理由','故障边界','验证方法'];
function debriefView(q,book,p){
  return `<h3>用两分钟讲清楚你的方案</h3><p>先写下自己的回答，再展开面试官的观察要点。这里由你自评，文字内容不会被自动打分。</p>
    <div class="drill-notes">${noteQuestions(p).map(([key,title,hint])=>`<label><b>${title}</b><span>${esc(hint)}</span>
      <textarea rows="3" maxlength="2000" data-note="${key}" placeholder="写下你的思路…">${esc(book.notes[key])}</textarea></label>`).join('')}</div>
    <details class="drill-method"><summary>${icon('people')}对照面试官的观察要点 · <span id="self-count">${book.self.length} / 3</span></summary>
      <p>勾选自己已说明的内容。要试其他故障，可在画布设好参数后点「运行模拟」。正式评审只测试题目列出的扰动。</p>
      ${p.answer.map((v,i)=>`<label class="drill-self"><input type="checkbox" data-self-check="${i}" ${book.self.includes(i)?'checked':''}><span><b>${answerNames[i]}</b>　${esc(v)}</span></label>`).join('')}
      <h4>追问的一种回答</h4><p>${esc(p.reply)}</p>
      <h4>还有哪些选择</h4><p>${esc(p.alternative)}</p><p>追问和扩展方案可超出画布能力或本题限定的业务契约。</p>
    </details>
    ${chapterExtension(q)}<p>延伸阅读　${resourceLink(q.url,q.ref)}</p>
    <div class="drill-foot"><button data-drill="notes">${icon('download')}导出复盘</button>
      ${nextStep('reference','对照参考解')}</div>`;
}
function exportDrillNotes(){
  const q=task(),book=interview.book,p=prompts[q.id];
  const lines=['# '+q.title+' · 面试复盘','',p.pitch,'',p.scope,trafficText(q),targetText(q),'',...q.need,
    '','## 容量估算','',...L.estimateWorkload(q.id,book.answers).map(({key,value,entered})=>
      '- '+estimateLabels[key]+'　'+(entered==null?'未填':pretty(entered,4))+' / 参考 '+pretty(value,4)+' '+unitFor(key))];
  if(book.sized){
    const v=L.sizingExercise(q.id,book.answers.sizing);
    lines.push('','### 专项估算 · '+v.title,v.prompt,(v.entered??'未填')+' / 参考 '+pretty(v.value,4)+' '+v.unit,v.why);
  }
  if(!interview.template&&currentReview()){
    const r=interview.report,s=r.student;
    lines.push('','## 本次评审','',s?.pass?'通过验收':'待改进',...r.checks.filter(c=>!c.pass).map(v=>'- '+v.title+'　'+v.detail));
    if(s){
      lines.push('每千次合格交付 '+pretty(s.unit,3)+' 资源点，参考解 '+pretty(r.standard.unit,3)+'，上限 '+q.cap);
      for(const stage of s.stages)lines.push('','### '+stage.label,...stage.tests.map(t=>
        '- '+t.label+'　'+pretty(t.value,3)+' '+t.unit+'（目标 '+t.dir+' '+pretty(t.target,3)+'）'+(t.pass?'':'　待改进')));
    }
  }
  lines.push('','## 我的回答');
  for(const [key,title,hint] of noteQuestions(p))lines.push('','### '+title,'',hint,'',book.notes[key]||'（未作答）');
  lines.push('','## 自评','',...p.answer.map((v,i)=>'- ['+(book.self.includes(i)?'x':' ')+'] '+answerNames[i]+'　'+v),
    '', '追问参考　'+p.reply,'','同章延伸　'+topicOf(q.id).ask,topicOf(q.id).answer,'',q.ref+'　'+q.url,'');
  download(lines.join('\n'),'text/markdown;charset=utf-8','-面试复盘.md');
}
function interviewScreen(step){
  if(!interview)return interviewLibrary();
  stopInterviewReview();
  if(interview.tier)return architecturePractice(step);
  if(step==='review'||step==='reference')return reviewScreen(step);
  const renderer={brief:briefView,estimate:estimateView,build:buildView,debrief:debriefView}[step];
  if(renderer)drillFrame(step,renderer(task(),interview.book,prompts[interview.id]));
}
function drillClick(e){
  const b=e.target.closest('button');
  if(!b||b.disabled)return;
  const x=b.dataset,key=x.drill;
  if(key==='library')return interviewLibrary();
  if(x.task)return enterInterview(x.task);
  if(x.bookTier!=null){libraryTier=+x.bookTier;interviewLibrary();sheet.querySelector('[data-book-tier="'+libraryTier+'"]').focus({preventScroll:true});return;}
  if(x.level!=null&&b.closest('.book-levels')){drillFilter=Number(x.level);return interviewLibrary(true);}
  if(!interview)return;
  if(x.drillTier!=null)return enterInterview(interview.id,+x.drillTier);
  if(interview.tier&&practiceClick(x))return;
  const book=interview.book;
  if(x.ask){
    const k=x.ask,shown=b.getAttribute('aria-expanded')!=='true';
    b.setAttribute('aria-expanded',String(shown));
    b.querySelector('span').innerHTML=icon(shown?'minus':'plus');
    $('#reply-'+k).hidden=!shown;
    if(!book.asked.includes(k))book.asked.push(k);
    $('#ask-count').textContent='已确认 '+book.asked.length+' / 3';
    storeDrill();return;
  }
  if(x.round!=null)return changeReviewRound(Number(x.round));
  if(x.solution){
    interview.option=x.solution==='second';
    reviewScreen('reference');
    sheet.querySelector('[data-solution="'+x.solution+'"]').focus({preventScroll:true});
    return;
  }
  if(x.drillJump){
    closeSheet();
    const [scope,owner,field]=x.drillJump.split('/');
    if(scope==='part'&&(!field||field==='type')){
      openNode(owner);
      requestAnimationFrame(()=>{
        const target=fields.querySelector('[data-edit=type]')||fields.querySelector('button:not(:disabled),input');
        target?.focus({preventScroll:true});target?.scrollIntoView({block:'nearest'});
      });
    }
    else locateSetting(x.drillJump);
    return;
  }
  if(!key)return;
  switch(key){
    case 'exit':return leaveInterview();
    case 'canvas':closeSheet();return;
    case 'grade':return startReview(false);
    case 'retry-ref':return startReview(true);
    case 'copy':return openTemplate();
    case 'resume':return resumeAnswer();
    case 'notes':return exportDrillNotes();
    case 'cost':{
      const title=$('.drill-economy h3');
      title.tabIndex=-1;title.focus({preventScroll:true});title.scrollIntoView({block:'start'});return;
    }
    case 'apply-cut':return applyDrillCut();
    case 'best':
      if(!interview.template&&book.best){
        if(change(book.best.design,{selection:'src',pane:'node',fit:true})){
          changeSurface('map');toast('已恢复本题资源点最低的通过方案。可撤销。');
        }
      }
      return;
    case 'reset':
      if(interview.template)return;
      if(change(interview.tier?Arch.designFor(interview.id,interview.tier,'start'):L.interviewDesign(interview.id),{selection:'src',pane:'node',fit:true})){
        changeSurface('map');toast('已恢复输入和交付点，可点撤销返回。估算与笔记已保留。');
      }
      return;
    default:interviewScreen(key);
  }
}
function initInterview(){
  document.addEventListener('click',drillClick);
  sheet.addEventListener('input',e=>{
    if(!interview||sheetKind!=='interview')return;
    const el=e.target,book=interview.book;
    if(el.dataset.note)book.notes[el.dataset.note]=el.value;
    else if(el.form?.id==='estimate-workload'){
      book.answers[el.name]=el.value.slice(0,32);book.checked=false;
      sheet.querySelectorAll('.estimate-mark').forEach(el=>el.remove());
    }else if(el.form?.id==='estimate-sizing'){
      book.answers.sizing=el.value.slice(0,32);book.sized=false;
      $('#sizing-result')?.remove();
    }else if(el.dataset.selfCheck!=null){
      book.self=Array.from(sheet.querySelectorAll('[data-self-check]:checked'),el=>Number(el.dataset.selfCheck));
      $('#self-count').textContent=book.self.length+' / 3';
    }else return;
    storeDrill();
  });
  sheet.addEventListener('submit',e=>{
    if(!interview||!['estimate-workload','estimate-sizing'].includes(e.target.id))return;
    e.preventDefault();
    const bonus=e.target.id==='estimate-sizing';
    interview.book[bonus?'sized':'checked']=true;
    storeDrill();interviewScreen('estimate');
    const submit=$('#'+e.target.id+' button[type=submit]');
    submit.focus({preventScroll:true});submit.scrollIntoView({block:'nearest'});
    if(bonus)$('#sizing-result').scrollIntoView({block:'nearest'});
  });
  const id=new URLSearchParams(location.search).get('interview');
  if(!id||preview||techPair?.exercise)return false;
  if(L.own(L.interviews,id)){enterInterview(id);return true;}
  if(id==='library'){
    const vol=Number(new URLSearchParams(location.search).get('volume'));
    if([1,2,3].includes(vol))volumeFilter=vol;
    interviewLibrary();
  }
  return false;
}
