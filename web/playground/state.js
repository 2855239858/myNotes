const $=s=>document.querySelector(s), all=s=>Array.from(document.querySelectorAll(s));
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clone=value=>JSON.parse(JSON.stringify(value));
const pretty=(v,max=1)=>Number.isFinite(v)?v.toLocaleString('en-US',{maximumFractionDigits:max}):'—';
const percent=(v,places=1)=>v>0&&v<10**(-places)?'<'+10**(-places)+'%':pretty(v,places)+'%';
const short=v=>v>=1e6?pretty(v/1e6,2)+'M':v>=10000?pretty(v/1000,1)+'k':pretty(v,0);
const clamp=(x,min,max)=>Math.min(max,Math.max(min,x));
const storageKey='yunchuan.design.v1';
const query=new URLSearchParams(location.search).get('example');
const deepParams=new URLSearchParams(location.search);
const linkedTier=deepParams.has('tier')&&/^[0-3]$/.test(deepParams.get('tier'))?Number(deepParams.get('tier')):null;
const Arch=L.Arch;
const caseId=Number(new URLSearchParams(location.search).get('case'));
function studySample(key,d){
  if(!key?.startsWith('study-')||!L.own(L.examples,key))return null;
  const id=key.slice(6);
  return {study:id,design:d||Arch.designFor(id,linkedTier||2,deepParams.get('plan')==='b'?'b':'a')};
}
let exercise=Number.isInteger(caseId)&&caseId>=1&&caseId<=studyCases.length?L.activity(caseId):null;
if (exercise) exercise.design.name=studyCases[caseId-1].title;
else if(L.own(Arch.lessons,deepParams.get('build'))){
  const study=deepParams.get('build');
  exercise={study,design:Arch.blankFor(study,linkedTier||2,deepParams.get('plan')==='b'?'b':'a')};
}
else exercise=studySample(query)||L.noteExercise(new URLSearchParams(location.search).get('experiment'));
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
const defaultSelection=d=>d.arch&&d.nodes.find(n=>n.id==='src')?.id||d.nodes.find(n=>L.familyOf(n)==='db')?.id||d.nodes[0]?.id||null;
let selected=exercise?.target||defaultSelection(design);
let tab='node', mode='select', wireStart=null, result=null, baseline=null, simulation=null, simTimer, playTimer, cursor=null;
let sheetKind='', messageTimer, lastEdit=null, chartMode='rate', autoFit=true;
const stage=$('#viewport'), studio=$('#main'), sheet=$('#sheet');
const narrow=matchMedia('(max-width: 1050px)'),phone=matchMedia('(max-width: 660px)');
const compact=matchMedia('(max-width: 900px)'), landscape=matchMedia('(max-height: 560px)');
const getNode=id=>design.nodes.find(n=>n.id===id);
const getTrigger=id=>design.triggers?.find(e=>e.id===id);
const getEdge=id=>design.edges.find(e=>e.id===id)||getTrigger(id);
const outEdges=id=>design.edges.filter(e=>e.from===id);
const unique=prefix=>{let i=1;while(getNode(prefix+i)||getEdge(prefix+i))i++;return prefix+i;};
function toast(message,warning=false) {
  const bar=$('#message');
  bar.hidden=false;bar.classList.toggle('warn',warning);bar.textContent=message;
  clearTimeout(messageTimer);messageTimer=setTimeout(()=>bar.hidden=true,warning?5300:3100);
}
function save(persist=true) {
  const label=$('#save-state');
  if(interview){saveInterview(label,persist);return;}
  if(preview) {
    label.innerHTML='<button class="plain" data-action="save-preview" title="此示例独立于本机草稿，点击保存">'+icon('copy')+'保存为草稿</button>';
    return;
  }
  if(persist&&!storageError) {
    try {localStorage.setItem(storageKey,JSON.stringify(design));}
    catch {storageError=true;}
  }
  label.innerHTML=storageError?icon('warning')+'请导出保存':icon('check')+'已保存';
  label.title=storageError?'本地存储不可用或草稿损坏，请导出 JSON':'仅保存在当前浏览器';
}
function updateTop() {
  syncArchitecture();
  $('#project-name').textContent=design.name;
  $('#undo').disabled=!undo.length;$('#redo').disabled=!redo.length;
  const options=['steady','spike','ramp'];
  if(!options.includes(design.flow.mode)) options.push(design.flow.mode);
  $('#modes').innerHTML=options.map(key=>`<button type="button" data-flow-mode="${key}" class="plain" aria-pressed="${design.flow.mode===key}">${icon(key)}${L.modes[key]}</button>`).join('');
  $('#traffic span').textContent=design.flow.mode==='trace'?'流量设置':short(analysis.base)+' RPS';
  $('#traffic').title='配置输入流量，峰值 '+pretty(analysis.peak)+' RPS';
  if(design.arch?.id==='metrics'&&design.flow.mode!=='trace'){
    const s=currentSpec();
    $('#traffic span').textContent=short(s.sampleRate)+' 样本/s';
    $('#traffic').title='全局 '+pretty(s.sampleRate,2)+' 样本/s，按 '+pretty(s.cells)+' 区均分。单区各入口合计均值约 '+pretty(analysis.base,2)+' 次/s。';
  }
  updateExercise();
  paintInterviewBar();
}
function recompute() {analysis=L.analyze(design);modelIssues=L.preflight(design);}
function currentState(){return {design:clone(design),selected,tab,route:preview&&design.arch&&!interview?location.href:null};}
function change(next,{selection=selected,pane=tab,fit=false,visual=false,merge='',skipFields=false}={}) {
  let clean;
  try {clean=L.validate(next);}
  catch (e) {toast(e.message,true);renderFields();return false;}
  if(interview&&!allowsInterviewChange(clean))return false;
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
function applyChange(fit,visual=false,skipFields=false,persist=true) {
  if(!visual) {stopPlay();cancelRun();result=null;}
  recompute();save(persist);updateTop();drawCanvas();
  if(fit) fitView();
  if(!skipFields) renderFields();
  if(!visual) queueSimulation();
  else updateNodeMetrics();
  refreshSurface();
}
function travel(back) {
  const src=back?undo:redo,dst=back?redo:undo;
  if(!src.length) return;
  dst.push(currentState());
  const state=src.pop();
  design=L.validate(state.design);selected=state.selected;tab=state.tab;
  if(preview&&state.route&&design.arch&&!interview)setDrillUrl(new URL(state.route));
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
  if(isAnchor(selected)){toast('这是题目给定的端点。可以更换同类技术、配置部署或修改连线。',true);return;}
  const edge=getEdge(selected);
  edit(d=>{
    d.nodes=d.nodes.filter(n=>n.id!==selected);
    d.edges=d.edges.filter(e=>e.id!==selected&&e.from!==selected&&e.to!==selected);
    if(d.triggers)d.triggers=d.triggers.filter(e=>![e.id,e.from,e.to,e.watch,e.origin,e.watchOrigin].includes(selected));
    for(const e of d.triggers||[])if(e.windowNode===selected){e.windowNode='';e.windowCpu=0;}
  },{selection:null,pane:'node'});
  hidePanels();toast((edge?'连线':'组件及相关连线')+'已删除，可撤销');
}
function setProject(next,keepExercise=false) {
  if(interview&&!allowsInterviewChange(next))return;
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
