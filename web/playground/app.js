function noteOutcome(){
  const metric=L.noteMetric(design,result,exercise),ref=baseline?.note;
  if(!metric)return '';
  const compare=metric.key===ref?.key&&metric.label===ref.label;
  const previous=compare?'基线 '+pretty(ref.value,metric.places)+' → ':'';
  return `<strong class="experiment-value" aria-live="polite">${esc(metric.label)}　${previous}${pretty(metric.value,metric.places)} ${metric.unit}</strong>`;
}
function updateExercise() {
  const pane=$('#case-bar');
  pane.hidden=!exercise&&!design.arch;
  studio.classList.toggle('has-case',!!exercise||!!design.arch);
  pane.classList.toggle('arch-bar',!!design.arch);
  if(design.arch)return architectureBar(pane);
  if(!exercise){pane.replaceChildren();return;}
  if(exercise.study){
    const id=exercise.study,s=topicOf(id);
    if(pane.querySelector('[data-study]')?.dataset.study===id)return;
    pane.innerHTML=`<a href="${chapterPath(s)}" target="_blank" rel="noopener">${courseName(s,id)} 导读</a>
      <span>${esc(L.interviews[id].topic)} · ${esc(s.ask)}</span>
      <button data-action="practice-sample" data-study="${id}">${icon('edit')}练这道题</button>`;
    return;
  }
  const focus=getNode(exercise.target)?.p||getEdge(exercise.target);
  const detached=exercise.note&&!L.noteCompatible(design,exercise);
  const changed=exercise.note?detached||L.noteChanged(design,exercise):
    focus&&Object.entries(exercise.overrides).every(([k,v])=>focus[k]===v);
  const code=String(caseId).padStart(2,'0');
  const source=exercise.note?`<a href="${readingPath(exercise.note)}" target="_blank" rel="noopener">阅读笔记</a>`:
    `<a title="回到原文和案例" href="system-design-research.html#case-${code}">实验 ${code}</a>`;
  const focused=document.activeElement===pane||document.activeElement.id==='case-run';
  const reading=pane.querySelector('a')===document.activeElement;
  pane.innerHTML=`${source}
    <span><i>${detached?'原实验路径已改变。可以继续自由编辑，或还原示例后再对照。':esc(exercise.question||studyCases[caseId-1].question)}</i>${noteOutcome()}</span>
    <button id="case-run" data-action="${changed?'reset-case':'run-case'}" ${!changed&&!result?'disabled':''}>${icon(changed?'undo':'compare')}${changed?'还原示例':exercise.action}</button>`;
  if(focused)($('#case-run').disabled?pane:$('#case-run')).focus({preventScroll:true});
  else if(reading)pane.querySelector('a').focus({preventScroll:true});
}
function compareExercise() {
  if(!exercise||!result)return;
  try {
    const next=exercise.note?L.noteVariant(design,exercise):L.variant(design,exercise);
    captureBaseline();
    change(next,{selection:exercise.target,pane:'node'});
    toast('已保留修改前的基线，结果区会显示差异。');
  } catch(e) {toast(e.message,true);}
}
function lesson() {
  if(interview){interviewScreen('build');return;}
  changeSurface('map');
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
function chooseFlow() {changeSurface('map');tab='flow';renderFields(true);showPanel('inspector');}
function action(key) {
  const n=getNode(selected),edge=getEdge(selected);
  switch(key) {
    case 'palette':case 'inspector':togglePanel(key);break;
    case 'examples':interview?interviewLibrary():showProjects();break;
    case 'run-case':compareExercise();break;
    case 'practice-sample':if(design.arch)enterInterview(design.arch.id,design.arch.level);else if(exercise?.study)enterInterview(exercise.study,0);break;
    case 'reset-case':
      if(exercise) {baseline=null;change(exercise.design,{selection:exercise.target,pane:'node',fit:true});}
      break;
    case 'clear-filter':$('#filter').value='';drawPalette();break;
    case 'first':addComponent('http');break;
    case 'help':showHelp();break;
    case 'assembly':showAssembly();break;
    case 'event-source':addEventSource();break;
    case 'event-link':hidePanels();if(flowFocus)focusFlow('');setMode('event',n?.id||null);break;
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
    case 'clear-base':baseline=null;closeSheet();updateExercise();renderMetrics();renderChart();refreshSurface();break;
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
    if(surface==='map'&&k==='d'&&getNode(selected)){e.preventDefault();action('duplicate');}
    return;
  }
  if(e.altKey||surface!=='map')return;
  if(k==='escape') {
    if(cursor!==null)stopPlay();
    if(studio.classList.contains('wide'))$('#expand').click();
    hidePanels();setMode('select');
  }
  if(k==='?'||k==='？')showHelp();
  if(k==='delete'||k==='backspace'){e.preventDefault();removeSelected();}
  if(k==='f')fitView();
  if(k==='c')setMode('connect');
  if(k==='e'){if(flowFocus)focusFlow('');setMode('event');}
  if(k==='v')setMode('select');
  if(k==='h')setMode('hand');
  if(k===' '&&!e.target.closest('button,summary,a')){e.preventDefault();spaceHeld=true;}
}
function initApp() {
  syncIcons();initHints();initArchitecture();initEvents();initPalette();initFields();initCanvas();initMonitor();
  document.addEventListener('click',e=>{
    const button=e.target.closest('button');if(!button||button.disabled)return;
    const {action:key,example,tab:pane,pick,flowMode}=button.dataset;
    if(key)action(key);
    if(example){
      const next=L.example(example);
      exercise=studySample(example,next);setProject(next,true);
    }
    if(pane){tab=pane;renderFields(true);}
    if(pick)openNode(pick);
    if(flowMode)setValue('flow','mode',flowMode);
  });
  document.addEventListener('keydown',shortcuts);
  document.addEventListener('keyup',e=>{if(e.key===' ')spaceHeld=false;});
  addEventListener('blur',()=>spaceHeld=false);
  $('#templates').onclick=()=>interview?interviewLibrary():showProjects();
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
  updateTop();save();drawCanvas();fitView();renderFields();updateHintCount();initViews();
  if(storageError)toast('无法读取本机草稿。请导出 JSON 保留设计。',true);
  else if(preview&&!design.arch&&narrow.matches)toast('当前为示例副本。点右上角「···」可保存为草稿。');
  // An explicitly linked trial owns the worker until its sheet closes.
  if(!initInterview()&&techPair?.topic!=='measure')runSimulation();
}
initApp();
