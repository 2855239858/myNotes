// The same blueprint powers the case bar, role recipes, independent
// traffic controls, practice workbook, worker and import validation.
let sceneKey='',roleKey='',flowKey='',flowFocus=null,sceneSheet=null;
const currentSpec=()=>design.arch&&Arch.specOf(design);
const tierTitles=['单链路','入门','进阶','挑战'];
const tierNotes=['复现单链路实验','理解主流程和结果凭证','同时处理读写、异步或更新','在更高负载与故障下守住业务约束'];
const sceneTiers=(level,key,classic=false)=>`<div class="arch-tiers" role="group" aria-label="难度">${[1,2,3,...(classic?[0]:[])].map(i=>
  `<button type="button" class="plain" data-${key}="${i}" title="${tierNotes[i]}" aria-pressed="${level===i}">${tierTitles[i]}</button>`).join('')}</div>`;
const archName=(s,k)=>s.roles[k]?.name||k;
const clockMode=n=>n.clock?.mode==='event'?'事件':n.clock?.mode==='pulse'?'定时':n.clock?'均匀':L.modes[design.flow.mode];
const clockRate=v=>v>0&&v<1?pretty(v,3):short(v);
function clockLabel(n){
  if(n.clock?.mode==='event')return design.triggers?.some(e=>e.to===n.id&&e.enabled)?'由事件触发':'等待事件线';
  if(n.clock?.mode==='pulse')return n.clock.every+' s / '+pretty(n.p.rps)+' 次';
  return pretty(L.sourceRate(n),2)+' RPS';
}
function syncArchitecture(){
  const key=design.arch?design.arch.id+design.arch.level:'';
  const roles=key?key+design.arch.plan+'-'+design.nodes.map(n=>n.id+'@'+n.role).join(',')+'/'+design.edges.length+'/'+design.triggers?.length:'';
  if(sceneKey!==key){
    flowKey=key&&phone.matches&&design.nodes.length>7&&design.edges.length?'src':'';
    sceneKey=key;
  }
  if(roleKey!==roles){roleKey=roles;drawPalette();}
  studio.classList.toggle('architecture-mode',!!design.arch);
  const src=design.nodes.find(n=>flowKey&&n.role===flowKey&&L.isSource(n));
  studio.classList.toggle('flow-focus',!!src);
  if(!src){flowKey='';flowFocus=null;focusPoints=null;return;}
  flowFocus=new Set([src.id]);
  for(const id of flowFocus){
    for(const e of outEdges(id))flowFocus.add(e.to);
    for(const e of design.triggers||[])if(e.from===id)flowFocus.add(e.to);
  }
  for(const e of design.triggers||[])if(e.to===src.id)flowFocus.add(e.from);
  layoutFocus();
}
function focusFlow(key){
  flowKey=key;syncArchitecture();updateExercise();drawCanvas();fitView();
  const src=design.nodes.find(n=>n.role===flowKey);
  if(src)choose(src.id,false);
}
function paintFlowFocus(){
  const failed=new Set((hintsOn&&result?.review?.checks||[]).filter(c=>!c.pass).flatMap(c=>c.ids));
  for(const card of cards.children){
    const key=card.dataset.node;
    card.classList.toggle('out-of-flow',!!flowFocus&&!flowFocus.has(key));
    card.classList.toggle('outcome-warning',failed.has(key));
  }
  for(const wire of lines.querySelectorAll('[data-edge]')){
    const edge=getEdge(wire.dataset.edge);
    if(!edge)continue;
    wire.classList.toggle('out-of-flow',!!flowFocus&&(!flowFocus.has(edge.from)||!flowFocus.has(edge.to)));
  }
}

function architectureBar(pane){
  const s=currentSpec(),chapter=topicOf(s.id),r=result?.review;
  const old=pane.contains(document.activeElement)?document.activeElement:null;
  const failed=r?.checks.filter(c=>!c.pass).length;
  const caption=r?(hintsOn?(failed?failed+' 项待查':'本轮达标'):'结果'):'业务目标';
  const choices=s.lanes.map((l,i)=>[l.key,(i+1)+' · '+l.name]);
  pane.innerHTML=`<div class="arch-switch">
      <a class="arch-chapter" href="${chapterPath(chapter)}" target="_blank" rel="noopener">${courseName(chapter,s.id)}${icon('external')}</a>
      ${sceneTiers(s.level,'scene-tier')}
      ${!interview?'<button type="button" class="arch-practice" data-action="practice-sample" data-study="'+s.id+'">'+icon('cap')+'练这道题</button>':'<button type="button" data-arch-wire="open">'+icon('connect')+'连接表</button>'}
    </div>
    <div class="arch-tools">
      <select id="flow-focus" aria-label="聚焦业务流">${chooser([['','全部 '+choices.length+' 条流'],...choices],flowKey)}</select>
      <button type="button" data-arch="decide">${icon('sliders')}设计取舍</button>
      <button type="button" data-arch="outcome" class="arch-status" data-state="${!hintsOn||!r?'':failed?'warn':'ok'}">${icon('pulse')}${caption}</button>
      <button type="button" data-arch="plans" title="对照两种方案">${icon('compare')}A / B</button>
    </div>
    ${flowKey?`<div class="focus-strip"><button data-arch-focus="">${icon('layout')}全图编辑</button><b>${esc(archName(s,flowKey))}</b><small>滑动看下游</small>
      <button data-arch-focus="${choices[(choices.findIndex(x=>x[0]===flowKey)+1)%choices.length][0]}">下一条 · ${choices.length} 条流 ${icon('next')}</button></div>`:''}`;
  if(old){
    const saved=old.id==='flow-focus'?$('#flow-focus'):old.dataset.archFocus!=null?
      pane.querySelector(old.dataset.archFocus?'[data-arch-focus]:last-child':'[data-arch-focus=""]'):
      old.dataset.sceneTier?pane.querySelector('[data-scene-tier="'+old.dataset.sceneTier+'"]'):null;
    saved?.focus({preventScroll:true});
  }
  // A worker response updates the case bar without redrawing the links.
  // Refresh warnings on the existing nodes as well as on a graph redraw.
  paintFlowFocus();
}
function roleLibrary(search){
  const s=currentSpec();if(!s)return '';
  const rows=Object.values(s.roles).filter(r=>(!r.source||!interview)&&(!search||
    [r.name,r.note,...r.types.map(t=>L.catalog[t].title)].join(' ').toLowerCase().includes(search)));
  if(!rows.length)return '';
  return `<details class="role-library" data-kind="arch" open><summary>${icon('next')}本题组件<small>${rows.length}</small></summary>
    <p>输入、处理与交付节点。点击或拖入画布。</p>
    ${rows.map(r=>{
      const n=design.nodes.find(x=>x.role===r.key);
      const data=n?'data-arch-node="'+n.id+'"':'draggable="true" data-recipe="'+r.key+'" data-type="'+r.type+'"';
      return `<div class="part-row"><button class="part role-item" ${data} title="${esc((n?'查看已放置的':'添加')+r.name+' · '+(r.note||L.catalog[r.type].detail))}">
        ${emblem(n?.type||r.type)}<span>${esc(r.name)}<small>${esc(L.catalog[n?.type||r.type].title)}</small></span>${icon(n?'check':'plus')}</button>
        <button class="plain part-preview" data-tech="${n?.type||r.type}" aria-label="技术对比 · ${esc(r.name)}">${icon('info')}</button></div>`;
    }).join('')}</details>`;
}
const archOption=(k,label,values,v,disabled=false)=>`<label class="field"><span>${label}</span>
  <select aria-label="${label}" data-arch-field="${k}" ${disabled?'disabled':''}>${chooser(Object.entries(values),v)}</select></label>`;
function roleFields(n){
  const s=currentSpec();if(!s)return '';
  const list=Object.values(s.roles).filter(r=>r.types.includes(n.type)&&!r.source);
  const role=s.roles[n.role],hint=role?.note||'选择业务职责后，评审会检查这个步骤是否真的完成。组件名称只用于显示。';
  const select=!L.isSource(n)&&list.length?archOption('role','业务职责',{'':'通用组件',...Object.fromEntries(list.map(r=>[r.key,r.name]))},n.role||'',isAnchor(n.id)):'';
  const effect=n.extraLoad||s.effects[n.role],extra=effect?[effect.cpu>0?'+'+pretty(effect.cpu,3)+' ms / 次':'',effect.ram?'+'+pretty(effect.ram,2)+' MiB 常驻':'',effect.volume?'+'+pretty(effect.volume,2)+' MiB 磁盘':'',effect.io?'每次写入另计 '+effect.io.ops+' 次 I/O · '+effect.io.bytes+' B':''].filter(Boolean):[];
  const lane=s.lanes.find(l=>l.key===n.role);
  return `<section class="controls role-fields"><h3>${lane?'输入与交付':'架构职责'}
    <button class="plain" data-arch="decide">${icon('sliders')}设计取舍</button></h3>
    ${select}${lane?`<p class="role-rate">${clockLabel(n)} · ${lane.ms} ms 内交付</p>`:''}
    ${lane&&s.id==='metrics'&&n.role==='src'?tip('全局 '+pretty(s.sampleRate,2)+' 样本/s。每区处理 '+pretty(s.sampleRate/s.cells,2)+' 样本/s，画布按采集批次计数。'):''}
    ${lane?.triggered?tip('用紫色事件线连接触发方。点击虚线可以查看条件与运行记录。'):''}
    ${tip(esc(lane&&!role.note?s.headline:hint))}${extra.length?tip('当前方案每实例 '+extra.join(' · ')):''}
    ${n.type==='prometheus'&&n.role==='tsdb'?tip('活跃序列、每批样本、保留天数和采集周期由「设计取舍」统一计算。'):''}</section>`;
}
function accessFields(e,to){
  const type=L.familyOf(to);
  if(!Arch.supportsAccess(to,'read'))return '';
  return section('本次访问',archOption('access','访问操作',{'':'按组件配置',read:type==='db'?'点读':'读取',write:'写入',...(type==='db'?{scan:'全表扫描'}:{})},e.access||'')+
     tip('操作只影响这条连线。不同来源可以在同一组件上分开读写，共享执行槽和硬件。'));
}
function clockFields(n){
  const role=currentSpec()?.roles[n.role];
  const incoming=(design.triggers||[]).filter(e=>e.to===n.id);
  if(role?.bind&&!incoming.length&&n.clock?.mode!=='event')return `<p class="tip">${esc(clockLabel(n))} · 单批 ${pretty(n.p.kb,3)} KiB。由案例联动计算。</p><button class="slim" data-arch="decide">调整输入与策略</button>`;
  const periodic=n.clock;
  const field=(k,label,value,min,max)=>`<label class="field"><span>${label}</span><input type="number" min="${min}" max="${max}" step="1" value="${value}" aria-label="${label}" data-arch-field="${k}"></label>`;
  return archOption('clock','到达时钟',{load:'跟随整体流量曲线',steady:'固定周期内均匀到达',pulse:'定时集中触发',event:'等待事件线'},periodic?.mode||'load',!!incoming.length)+
    (periodic?.mode==='event'?tip(incoming.length?'仅由上面的事件线派发。删除全部事件线后可以改回独立输入。':'当前不会自行产生流量。用「事件」连接触发方，或切换到独立时钟。'):
    number(n.id,'rps',periodic?'每周期数量':design.flow.mode==='trace'?'分流权重':'基础请求率',periodic?'次':'/s')+
    (periodic?field('every','周期（秒）',periodic.every,1,300)+(periodic.mode==='pulse'?field('offset','首次触发（秒）',periodic.offset,0,periodic.every-1):''):''))+
    number(n.id,'kb','单条大小','KiB',{min:.001})+
    (periodic?.mode==='event'?'':tip('独立时钟不跟随整体曲线。逐秒输入在跟随曲线的入口之间分配。'));
}
function connectingDefaults(from,to){
  const s=currentSpec();if(!s)return {};
  const start=getNode(from),end=getNode(to);
  const ref=s.edges.find(e=>e.from===start.role&&e.to===end.role);
  if(!ref)return {};
  const {from:f,to:t,...rest}=ref;
  return rest;
}
function archEditField(el){
  const key=el.dataset.archField,id=selected,value=el.value;
  if(!el.checkValidity()){el.reportValidity();return;}
  edit(d=>{
    const n=d.nodes.find(v=>v.id===id),e=d.edges.find(v=>v.id===id);
    if(key==='access'){if(value)e.access=value;else delete e.access;if(value!=='read')delete e.readMs;return;}
    if(key==='role'){
      const r=currentSpec()?.roles[value];
      if(!r)delete n.role;
      else{
        n.role=value;
        if(r.p.job&&n.p.job){n.p.job=r.p.job;n.p.ms=r.p.ms;}
        if(n.name===L.catalog[n.type].title)n.name=r.name;
      }
    }else if(key==='clock'){
      if(value==='load')delete n.clock;
      else n.clock={mode:value,every:value==='pulse'?5:1,offset:0};
    }else if(n.clock){
      n.clock[key]=+value;
      n.clock.offset=Math.min(n.clock.offset,n.clock.every-1);
    }
  });
}

// All canvas edges are also editable without aiming at tiny ports. Restrict
// the destinations to valid downstream nodes and preserve serial order.
function showConnections(start,notice='',event=false){
  if(flowFocus)focusFlow('');
  if(sheetKind==='interview')stopInterviewReview();
  const source=getNode(start)||getNode(selected)||design.nodes[0];
  if(!source)return toast('请先在画布添加组件。');
  sceneSheet='wires';setMode('select');
  openSheet('architecture','连接表 · '+(currentSpec()?.title||design.name),`<section class="arch-wiring">
    <p>先选上游再选下游，连续添加时会自动跟到下一站。并行分支同时发出，串行分支按表中顺序执行。点连线名称可改读写操作、扇出和延迟。</p>
    <div class="wire-kinds" role="group" aria-label="连接类型">
      <button type="button" data-wire-type="data" aria-pressed="${!event}">${icon('connect')}数据连线</button>
      <button type="button" data-wire-type="event" aria-pressed="${event}">${icon('bolt')}事件虚线</button>
    </div>
    ${event?'<p>触发后独立派发。以输入为目标时，它将只接收事件。完成后点击紫色连线修改条件。</p>':''}
    <form id="wire-builder">
      <label>上游组件<select name="start">${chooser(design.nodes.map(n=>[n.id,n.name]),source.id)}</select></label>
      <label>下游组件<select name="end" required></select></label>
      <button class="solid" type="submit">${icon(event?'bolt':'connect')}${event?'添加事件线':'添加连线'}</button>
    </form>
    <p role="status" id="wire-feedback">${esc(notice)}</p>
    ${eventRows(true)}
    <h3>数据连线 · ${design.edges.length}</h3>
    ${design.nodes.map(n=>{
      const out=outEdges(n.id);
      if(!out.length)return '';
      return `<div class="wire-group"><div><b>${esc(n.name)}</b><select aria-label="${esc(n.name)}的分支方式" data-wire-policy="${n.id}">${chooser(Object.entries(L.policies),n.p.policy)}</select></div>
        ${out.map((e,i)=>`<div>
        <button class="plain wire-name" data-wire-detail="${e.id}">${icon('next')}${i+1} · ${esc(getNode(e.to).name)}
          <small>${{read:'读取',write:'写入',scan:'扫描'}[e.access]||''} ${e.calls>1?'× '+e.calls:''}</small></button>
        ${i&&n.p.policy==='serial'?`<button data-wire-move="${e.id}">提前</button>`:''}
        <button class="plain" data-wire-drop="${e.id}" aria-label="断开 ${esc(n.name)} 到 ${esc(getNode(e.to).name)}">${icon('trash')}</button></div>`).join('')}</div>`;
    }).join('')}
    <div class="arch-foot"><button data-action="arrange">${icon('layout')}自动布局</button>
      <button class="solid" data-wire-done>回到画布</button></div></section>`,true);
  const form=$('#wire-builder'),feedback=$('#wire-feedback'),from=form.elements.start,to=form.elements.end;
  function options(){
    const exclude=new Set([from.value]);
    for(const id of exclude)for(const e of design.edges)if(e.to===id)exclude.add(e.from);
    const rows=design.nodes.filter(n=>event||!L.isSource(n)&&!exclude.has(n.id)&&
      !outEdges(from.value).some(e=>e.to===n.id)).map(n=>[n.id,n.name]);
    to.innerHTML=rows.length?chooser(rows,rows[0][0]):'<option value="">没有可选的下游</option>';
    form.querySelector('button').disabled=!rows.length;
  }
  from.onchange=options;options();
  form.onsubmit=e=>{
    e.preventDefault();
    const a=from.value,b=to.value,id=unique(event?'v':'e');
    if(!b)return;
    if(event){
      const link=eventPreset(a,b,id)||L.Events.make(id,a,b);
      if(edit(d=>L.Events.connect(d,link),{selection:id,pane:'node'}))
        showConnections(a,'已添加事件线 '+getNode(a).name+' → '+getNode(b).name+'。点击下方事件线修改条件。',true);
      else feedback.textContent='事件线无效，请检查两端及条件。';
      return;
    }
    const opts=connectingDefaults(a,b);
    if(edit(d=>d.edges.push(L.makeEdge(id,a,b,opts)),{selection:id,pane:'node'})){
      showConnections(b,'已连接 '+getNode(a).name+' → '+getNode(b).name+'。');
    }else feedback.textContent='连线无效，请检查上下游。';
  };
  const box=$('.arch-wiring');
  box.onchange=e=>{
    const id=e.target.dataset.wirePolicy;if(!id)return;
    if(edit(d=>{d.nodes.find(n=>n.id===id).p.policy=e.target.value;})){
      showConnections(from.value,'已调整分支方式。');
      $('[data-wire-policy="'+id+'"]').focus();
    }
  };
  box.onclick=e=>{
    const x=e.target.closest('button')?.dataset;if(!x)return;
    if(x.wireType)return showConnections(from.value,'',x.wireType==='event');
    if(x.wireDone!=null){
      closeSheet();hidePanels();
      ($('#case-bar [data-arch-wire]')||$('#case-bar [data-arch="decide"]'))?.focus({preventScroll:true});return;
    }
    if(x.wireDetail){
      closeSheet();choose(x.wireDetail);
      requestAnimationFrame(()=>(fields.querySelector('select,input')||fields.querySelector('button:not(.danger)'))?.focus());return;
    }
    if(x.wireMove||x.wireDrop){
      const edge=getEdge(x.wireMove||x.wireDrop);
      if(edit(d=>{
        if(getTrigger(edge.id)){d.triggers=d.triggers.filter(e=>e.id!==edge.id);return;}
        const i=d.edges.findIndex(v=>v.id===edge.id);
        if(x.wireMove){
          const j=d.edges.findLastIndex((v,k)=>k<i&&v.from===edge.from);
          if(j>=0)[d.edges[j],d.edges[i]]=[d.edges[i],d.edges[j]];
        }else d.edges.splice(i,1);
      },{selection:edge.from})){
        const scroll=sheet.scrollTop;
        showConnections(edge.from,x.wireMove?'调用已提前。':'已断开，可在画布撤销。',event);
        sheet.scrollTop=scroll;
        const next=$('[data-wire-detail="'+edge.id+'"]')||$('[data-wire-policy="'+edge.from+'"]')||
          $('#wire-builder [name=start]');
        next.focus({preventScroll:true});next.scrollIntoView({block:'center'});
      }
    }
  };
  from.focus({preventScroll:true});
}

// Flow focus is an inspection view. Reflow the induced graph for legible
// ports and labels without persisting temporary coordinates to the design.
let focusPoints=null;
function layoutFocus(){
  focusPoints=null;
  if(!flowFocus||flowFocus.size<2)return;
  const subset={nodes:design.nodes.filter(n=>flowFocus.has(n.id)).map(n=>({...n})),
    edges:design.edges.filter(e=>flowFocus.has(e.from)&&flowFocus.has(e.to)),
    triggers:design.triggers?.filter(e=>flowFocus.has(e.from)&&flowFocus.has(e.to))};
  Arch.arrange(subset);
  focusPoints=new Map(subset.nodes.map(n=>[n.id,n]));
}
function architectureEdge(a,b,edge){
  const rotate=phone.matches;
  const [u,v,x,y]=rotate?[a.y,a.x,b.y,b.x]:[a.x,a.y,b.x,b.y];
  const width=rotate?size().h:size().w,height=rotate?size().w:size().h;
  if(x-u<width+37)return curve(a,b);
  const mids=design.nodes.filter(n=>n.id!==edge.from&&n.id!==edge.to&&(!flowFocus||flowFocus.has(n.id)))
    .map(point).map(p=>rotate?[p.y,p.x]:[p.x,p.y]).filter(([m])=>m>u+width/2&&m<x-width/2);
  if(!mids.length)return curve(a,b);
  const centre=(v+y)/2,margin=height/2+(rotate?7:14);
  const routes=[centre,v,y,...mids.flatMap(([,n])=>[n+margin,n-margin])];
  const price=n=>Math.abs(n-v)+Math.abs(n-y)+Math.abs(n-centre)*.1;
  const lane=routes.filter(j=>mids.every(([,n])=>Math.abs(n-j)>=margin-.01)).sort((a,b)=>price(a)-price(b))[0];
  if(lane==null)return curve(a,b);
  const xy=(m,n)=>rotate?n+','+m:m+','+n;
  const gap=rotate?16:32;
  const adjust=design.edges.indexOf(edge)%3*3;
  const start=u+gap+adjust,end=x-gap-adjust;
  const path='M'+xy(u,v)+' C'+xy(start+gap*.4,v)+' '+xy(start-gap*.4,lane)+' '+xy(start+gap,lane)+
    ' L'+xy(end-gap,lane)+' C'+xy(end+gap*.4,lane)+' '+xy(end-gap*.4,y)+' '+xy(x,y);
  return {path,center:rotate?{x:lane,y:(x+u)/2}:{x:(x+u)/2,y:lane}};
}
function sceneChange(level,variant='a'){
  const id=design.arch.id;
  if(interview)return enterInterview(id,level);
  const next=Arch.designFor(id,level,variant);
  flowKey='';baseline=null;
  if(change(next,{selection:'src',pane:'node',fit:true})){
    if(preview&&exercise?.study===id){
      const url=new URL(location.href);url.searchParams.set('tier',level);
      if(url.searchParams.has('build')){url.searchParams.delete('build');url.searchParams.set('example','study-'+id);}
      if(variant==='b')url.searchParams.set('plan',variant);else url.searchParams.delete('plan');
      setDrillUrl(url);
    }
    closeSheet();hidePanels();toast('已切换到'+tierTitles[level]+' · 方案 '+variant.toUpperCase()+'，可撤销。');
  }
}

const laneTime=v=>v==null?'—':pretty(v,2)+' ms';
const formattedFact=m=>(typeof m.value==='string'?esc(m.value):pretty(m.value,m.digits))+(m.value!=null&&m.unit?' '+esc(m.unit):'');
function mainLane(r){return r?.lanes.find(l=>l.key===r.primary)||r?.lanes[0];}
function outcomeMetrics(r){
  const main=mainLane(r),ok=r.lanes.filter(l=>l.pass).length;
  const all=r.lanes.length;
  const exact=r.facts.find(m=>m.label==='首次送达');
  return [
    ['合格工作流',ok,'/ '+all,ok===all,'达标的业务流数，另需通过业务反例。'],
    [main.protected?'正确处理':'按时交付',main.ratio,'%',main.pass,main.name+' · 含异步结果'+(main.protected?'和按规则提前拒绝':'')],
    exact?['首次告警',exact.value,'s',null,exact.note]:['交付 P95',main.p95,'ms',main.p95!=null&&main.p95<=main.ms,main.name+' · 包含后台工作'],
    [r.basis+'资源',r.unit,'点',null,r.id==='metrics'?'全区资源点 ÷（监控目标数 × 分钟 × 按时写入比例）× 1,000':'全系统资源点 ÷ 主业务按时完成量 × 1,000，非云账单']
  ];
}
function renderOutcomeMetrics(){
  const r=result.review,prior=baseline?.review,baselineValues=prior&&prior.id===r.id&&prior.level===r.level&&prior.primary===r.primary?outcomeMetrics(prior):null;
  $('#metrics').innerHTML=outcomeMetrics(r).map(([label,value,unit,ok,title],i)=>{
    const last=baselineValues?.[i],diff=value!=null&&last?.[1]!=null&&last[0]===label?value-last[1]:null;
    const change=diff==null?'—':Math.abs(diff)<.001?'不变':(diff>0?'+':'')+pretty(diff,2);
    return `<button class="metric plain ${hintsOn&&ok===false?'bad':hintsOn&&ok?'good':''}" data-arch="outcome" title="${esc(title)}"><span>${label}</span>
      ${dimension(value==null?'—':i===3?short(value):pretty(value,2),value==null?'':unit)}
      ${baseline?'<div class="delta">'+change+'</div>':''}</button>`;
  }).join('');
}
function reportCallout(){
  if(!result?.review)return '';
  const r=result.review,flow=mainLane(r);
  return `<div class="arch-callout"><div><strong>${esc(flow.name)} · ${pretty(flow.ratio,2)}% 按时</strong>
    <p>${r.lanes.length} 条独立工作流 · ${r.cells>1?'以下机器和负载为一个分区，共 '+pretty(r.cells)+' 区。':''}通用指标合并所有入口，逐流交付和故障推演见业务报告。</p></div>
    <button data-arch="outcome">业务报告 ${icon('next')}</button></div>`;
}
function outcomeComparison(before,after){
  if(!before||!after||before.id!==after.id||before.level!==after.level||before.primary!==after.primary)return '';
  const row=(name,a,b)=>`<div class="${a===b?'same-reading':'changed-reading'}"><b>${esc(name)}</b><span>${a}</span>${icon('arrow')}<strong>${b}</strong></div>`;
  const differences=after.checks.filter(c=>c.group==='safety').map(m=>{
    const a=before.checks.find(x=>x.group==='safety'&&x.title===m.title);
    return a&&a.actual!==m.actual?row(m.title,esc(a.actual),esc(m.actual)):'';
  }).join('');
  const history=after.story.map(([when,action,proof],i)=>{
    const a=before.story[i];if(!a)return '';
    const label=when===a[0]?when:action;
    const v=([at,act,out])=>esc((label===at?'':at+' · ')+(label===act?'':act+' · ')+out);
    return v(a)===v(after.story[i])?'':row(label,v(a),v(after.story[i]));
  }).join('');
  const facts=after.facts.map(m=>{
    const a=before.facts.find(x=>x.label===m.label&&x.unit===m.unit);
    return a?row(m.label,formattedFact(a),formattedFact(m)):'';
  });
  const lanes=after.lanes.map(l=>{
    const a=before.lanes.find(x=>x.key===l.key);
    return a?row(l.name+' · P95',laneTime(a.p95),laneTime(l.p95))+
      row(l.name+' · 按时',percent(a.ratio,2),percent(l.ratio,2)):'';
  });
  return `<section class="arch-diff"><h3>业务结果 · 基线 → 当前</h3>${row(after.basis+'资源点',pretty(before.unit,2),pretty(after.unit,2))}${row('本轮全系统资源点',pretty(before.fleetCost,2),pretty(after.fleetCost,2))}${differences}${facts.join('')}${history}${lanes.join('')}</section>`;
}
function evidenceLinks(id){
  return `<div class="arch-sources">${caseReading[id].sources.map(([name,url])=>resourceLink(url,name)).join('')}
    ${sourceLink('计算方法与限制','system-design-research.html#architecture-model')}</div>`;
}
function architectureReading(id){
  const v=caseReading[id];
  return `<div class="arch-read"><h3>单链路遗漏了什么</h3><p>${esc(v.gap)}</p><h3>几条路径如何协作</h3>
    <p>${esc(v.journey)}</p><h3>面试延伸 · 换一个条件</h3><p>${esc(v.incident)}</p>
    <h4>${esc(v.ask)}</h4><p>这是补充讨论。画布只验收本档列出的工作流和固定反例。</p>${evidenceLinks(id)}</div>`;
}
function roundFacts(r){
  if(!r.facts.length)return '';
  return `<div class="arch-facts">${r.facts.map(m=>`<div><span>${esc(m.label)}</span>
    <b>${formattedFact(m)}</b>${m.note?'<small>'+esc(m.note)+'</small>':''}</div>`).join('')}</div>`;
}
function deliveryTrace(sample,reveal){
  if(!sample)return '<p class="arch-note">暂无完整交付可供展开。先核对上方计数和结果凭据。</p>';
  const {ack,elapsed,begin,steps,broken}=sample;
  const scale=ms=>Math.max(0,Math.min(100,100*ms/Math.max(.0001,elapsed))).toFixed(4)+'%';
  const tails=elapsed-ack;
  const caption=broken?'一笔次序异常的交付':'本轮耗时最长的完整交付';
  return `<section class="arch-timing" style="--ack:${scale(ack)}">
    <div><b>${broken&&!reveal?'一笔完整交付':caption}</b><small>第 ${pretty(begin/1000,3)} 秒发出 · 从发出时算起</small></div>
    <div class="time-track"><span>入口确认</span><div><i style="width:${scale(ack)}"></i></div><span>${laneTime(ack)}</span></div>
    ${steps.map(item=>`<div class="time-track"${reveal&&broken?.includes(item.key)?' data-state="warn"':''}>
      <span>${esc(item.label)}${item.count>1?' × '+item.count:''}</span><div><i style="left:${scale(item.sent)};width:${scale(item.end-item.sent)}"></i></div><span>${pretty(item.sent,2)}–${laneTime(item.end)}</span>
    </div>`).join('')}
    <div class="time-track"><span>完整交付</span><div><i style="width:100%"></i></div><span>${laneTime(elapsed)}</span></div>
    <small>${tails>.001?'入口确认后，后台又用了 '+laneTime(tails)+'。':'入口确认时已经完成全部交付。'}虚线标出入口确认，色条从首次派发到末次完成，包含排队和网络等待。重叠的耗时不能相加。</small>
  </section>`;
}
function resourceShares(r){
  const items=[['自管主机','machines'],['执行槽和队列','slots'],['按需计算','cloud'],['托管服务','managed'],['传输链路','links']];
  return `<section class="arch-cost"><b>本轮全系统共 ${pretty(r.fleetCost,2)} 点</b>
    ${items.filter(([,key])=>r.cost.totals[key]>0).map(([name,key])=>{
      const points=r.cost.totals[key]*r.cells;
      return `<div><span>${name}</span><progress value="${points}" max="${r.fleetCost}"></progress>
        <span>${pretty(points,2)} 点 · ${percent(100*points/r.fleetCost,1)}</span></div>`;
    }).join('')}</section>`;
}
function laneCard(l,focus,reveal){
  const bg=reveal?(l.pass?'ok':'warn'):'';
  const counts=[['入口确认',l.accepted],['完整交付',l.delivered],['超过时限',l.late],['明确失败',l.failed],['仍未完成',l.open],
    ['缺少凭据',l.missing],['重复效果',l.duplicates],['按规拒绝',l.protected||0]];
  return `<details class="arch-lane" data-state="${bg}">
    <summary><div><b>${esc(l.name)}</b><small>${pretty(l.good)} / ${pretty(l.sent)} ${l.protected?'正确处理':'按时交付'}</small></div>
      <div><strong>${percent(l.ratio,2)}</strong><small>目标 ≥ ${l.goal}%</small></div>
      <div><b>${laneTime(l.p95)}</b><small>交付 P95</small></div>${icon('chevron')}</summary>
    <div class="lane-body"><p>入口确认 P95 ${laneTime(l.ack95)}，要求 ${l.api} ms 内确认且 ${l.ms} ms 内完成。${l.protected?'在指定配额点提前拒绝也算符合策略。':''}</p>
      <div class="arch-counters">${counts.filter(([,v],i)=>i<2||v).map(([k,v])=>`<span>${k} <b>${pretty(v)}</b></span>`).join('')}</div>
      <p>结果凭据　${l.required.map(esc).join(' · ')}</p>
      ${deliveryTrace(l.example,reveal)}
      ${focus?`<button data-arch-focus="${l.key}">定位这条流 ${icon('arrow')}</button>`:''}</div>
  </details>`;
}
function safetyCard(c,locate,reveal){
  return `<div class="arch-check" data-state="${reveal?c.pass?'ok':'warn':''}">${icon(reveal?c.pass?'check':'warning':'pulse')}
    <div><b>${esc(c.title)}</b><p>${esc(c.actual)}</p><small>目标　${esc(c.expected)}</small>
    ${reveal&&!c.pass?'<p class="arch-fix">'+esc(c.fix)+'</p>':''}
    ${locate&&reveal&&!c.pass?`<div class="arch-locate">${c.ids.filter(id=>getNode(id)).slice(0,4).map(id=>`<button data-arch-node="${id}">${esc(getNode(id).name)} ${icon('next')}</button>`).join('')}</div>`:''}</div></div>`;
}
function outageCard(i){
  if(!i)return '';
  const detail=i.kind==='host'?
    '主机离线，牵连 '+i.replicas+' 个实例。涉及 '+i.members.map(esc).join('、')+'。':
    i.kind==='one'?'一个实例离线。':'处理耗时变成 '+pretty(i.factor)+' 倍。';
  return `<div class="arch-callout"><div><b>第 ${i.start}–${i.start+i.seconds} 秒 · ${esc(i.name)}</b><p>${detail}</p></div>
    ${i.ids.length?`<button data-arch-node="${i.ids[0]}">查看组件 ${icon('next')}</button>`:''}</div>`;
}
function roundDetails(r,options={}){
  const {reference=false,live=false}=options;
  const reveal=!live||hintsOn;
  const safety=r.checks.filter(c=>c.group==='safety'||!c.pass),failed=safety.filter(c=>!c.pass);
  const perCell=r.cells>1;
  return `<section class="arch-outcomes">${outageCard(r.incident)}
    ${failed.length&&reveal?`<h3>需要先检查的地方 · ${failed.length}</h3>${failed.map(c=>safetyCard(c,!reference,true)).join('')}`:''}
    <h3>业务证据</h3>${roundFacts(r)}
    ${roundEventReport(r,!reference)}
    <h3>逐流验收 <small>${perCell?'单个分区 · ':''}点击展开确认与交付</small></h3>
    ${r.lanes.map(l=>laneCard(l,!reference,reveal)).join('')}
    <h3>${design.arch?.id==='metrics'?'告警事件时间线':'固定反例推演'}</h3>
    <ol class="arch-events">${r.story.map(([when,action,proof])=>`<li><b>${esc(when)}</b><div>${esc(action)}<strong>${esc(proof)}</strong></div></li>`).join('')}</ol>
    <p class="arch-note">${design.arch?.id==='metrics'?'规则和渠道在同一事件时钟上执行，外部故障和影响范围由题设给出。':'反例使用少量固定业务记录验证决策，和上方负载模拟相互补充。通过代表这些输入下符合约束。'}</p>
    ${safety.filter(c=>c.pass||!reveal).map(c=>safetyCard(c,!reference,reveal)).join('')}
    <h3>资源与代价</h3>
    <div class="arch-facts">
      <div><span>${r.basis}资源</span><b>${pretty(r.unit,2)} 点</b><small>${r.id==='metrics'?'按目标数 × 分钟 × 按时写入比例折算':'按「'+esc(mainLane(r).name)+'」折算全部流的成本'}</small></div>
      <div><span>${perCell?'全区自管主机估算':'自管主机'}</span><b>${pretty(r.cost.hosts*r.cells)} 台</b><small>${perCell?pretty(r.cost.hosts)+' 台 / 区 × '+pretty(r.cells)+' 个等负载分区':'不含托管服务'}</small></div>
      <div><span>${perCell?'全区自管资源估算':'自管资源合计'}</span><b>${pretty(r.cost.cores*r.cells)} 核</b><small>${pretty(r.cost.ram*r.cells/1024)} GiB 内存</small></div>
    </div>
    ${resourceShares(r)}
    ${r.cost.top?`<p>本轮单项资源点最多的是「${esc(r.cost.top.name)}」。${r.pressure&&reveal?'静态估算先受「'+esc(r.pressure.name)+'」的'+esc(r.pressure.kind)+'制约。':''}</p>`:''}
    <p class="arch-note">资源点用于同题同档比较，按预留、运行时长、托管调用和链路计入。${perCell?'逐事件仿真只运行一个区，集群总量按均匀分区外推，不预测跨区长尾。':''}</p>
  </section>`;
}

const decisionFields=Arch.decisionFields;
function trialValue(f,v){
  return f.options?.[v]||pretty(v,2)+(f.unit?' '+f.unit:'');
}
function trialPicker(s){
  if(!result?.review)return '';
  const cards=s.trials.map(([key,v,prompt],i)=>{
    const f=decisionFields(s).find(c=>c.key===key);
    if(!f||s.settings[key]===v)return '';
    return `<button type="button" class="plain" data-arch-trial="${i}">${icon('play')}
      <span><b>${esc(prompt)}</b><small>${esc(f.label)}　${esc(trialValue(f,s.settings[key]))} → ${esc(trialValue(f,v))}</small></span></button>`;
  }).join('');
  return cards?`<section class="arch-trials"><h3>只换一个条件</h3>
    <p class="arch-note">先预测，再选择问题试算。以当前画布为基线，下面尚未应用的编辑会保留。</p>
    ${cards}<div id="single-result" role="status"></div></section>`:'';
}
function decisionForm(s){
  return `${decisionOverrides()}${trialPicker(s)}<form id="architecture-form">
    <h3>自行调整参数</h3>
    <p class="arch-note">保留当前拓扑、部署和故障，应用后可撤销。</p>
    <div class="arch-decisions">${decisionFields(s).map(f=>{
      const value=s.settings[f.key];
      return `<label><b>${esc(f.label)}${f.unit?' · '+esc(f.unit):''}</b>
        ${f.options?`<select name="${f.key}">${chooser(Object.entries(f.options),value)}</select>`:
          `<input name="${f.key}" type="number" required min="${f.min}" max="${f.max}" step="1" value="${value}">`}
        ${f.note?'<small>'+esc(f.note)+'</small>':''}</label>`;
    }).join('')}</div>
    <div class="arch-foot"><button type="button" data-arch-preview>${icon('play')}先试算</button>
    <button class="solid" type="submit">${result?'保留基线并应用':'应用到画布'} ${icon('arrow')}</button></div>
    <div id="arch-preview" role="status"></div></form><details class="drill-method"><summary>查看本档的业务约束</summary>${businessTargets(s)}</details>`;
}
function readDecisions(){
  const form=$('#architecture-form');
  if(!form.reportValidity())return null;
  const changes={};
  for(const f of decisionFields(currentSpec())){
    const v=form.elements.namedItem(f.key).value;
    changes[f.key]=f.options?v:Number(v);
  }
  try{
    return Arch.revise(design,changes);
  }catch(e){$('#arch-preview').textContent=e.message;return null;}
}
function trialDesign(i){
  const s=currentSpec(),[k,v]=s.trials[i];
  try{return Arch.revise(design,{[k]:v});}catch(e){$('#single-result').textContent=e.message;return null;}
}
function applyDecisions(next){
  if(!next)return;
  if(result)captureBaseline();
  if(change(next,{fit:autoFit})){closeSheet();toast(decisionOverrides()?'已应用，事件线的手动设置保持不变。':'已应用到相关工作流，可撤销。');}
}
function trySettings(trial=null){
  const single=trial!=null;
  const next=single?trialDesign(trial):readDecisions();if(!next)return;
  const target=$(single?'#single-result':'#arch-preview');
  const s=currentSpec();
  const changes=decisionFields(s).filter(f=>next.arch.settings[f.key]!==s.settings[f.key]);
  const other=$(single?'#arch-preview':'#single-result');
  if(other)other.replaceChildren();
  for(const button of sheet.querySelectorAll('[data-arch-trial]'))
    button.setAttribute('aria-pressed',single&&+button.dataset.archTrial===trial?'true':'false');
  target.innerHTML='<p>正在同一时钟上运行新设置…</p>';
  runJob('simulate',{},data=>{
    if(!target.isConnected)return;
    const r=data.review,miss=r.checks.filter(c=>!c.pass);
    target.innerHTML=`<h3>${hintsOn?(r.pass?'当前负载下符合要求':miss.length+' 项需要检查'):'试算结果'}</h3>
      <div class="trial-changes">${changes.map(f=>{
        const desc=esc(f.label)+'　'+esc(trialValue(f,s.settings[f.key]))+' → '+esc(trialValue(f,next.arch.settings[f.key]));
        return single?`<b>${desc}</b>`:`<button type="button" data-focus-control="${f.key}">${desc} ${icon('sliders')}</button>`;
      }).join('')}</div>
      ${hintsOn?miss.map(c=>safetyCard(c,false,true)).join(''):''}
      ${result?.review?outcomeComparison(result.review,r):roundFacts(r)}
      ${single?`<div class="arch-foot"><button type="button" data-close-trial="${trial}">返回问题</button>
      <button type="button" data-use-trial="${trial}" class="solid">只应用这项改动 ${icon('arrow')}</button></div>`:''}`;
    const start=target.querySelector('h3');
    start.tabIndex=-1;start.focus({preventScroll:true});
    start.scrollIntoView({block:'center'});
  },message=>{if(target.isConnected)target.textContent=message;},null,next);
}
function finishArchitectureSheet(){
  sceneSheet=null;cancelRun();
  if(!result&&!modelIssues.length)queueSimulation();
}
function architectureSheet(tab='outcome'){
  const s=currentSpec();if(!s)return;
  if(sheetKind==='interview')stopInterviewReview();
  const tabs={outcome:'业务结果',decide:'设计取舍',plans:'方案对照',learn:'案例导读'};
  if(!Object.hasOwn(tabs,tab))return;
  const r=result?.review;
  const body=tab==='decide'?decisionForm(s):tab==='plans'?plansMarkup(s,false):tab==='learn'?architectureReading(s.id)+businessTargets(s)+workflowTargets(s):
    r?roundDetails(r,{live:true}):`<p>${esc(modelIssues[0]||'正在计算。')}</p>${workflowTargets(s)}`;
  sceneSheet=tab;
  openSheet('architecture',s.title+' · '+tierTitles[s.level],
    `<div class="arch-panel"><nav class="arch-tabs" aria-label="架构案例">${Object.entries(tabs).map(([k,v])=>`<button class="plain" data-arch="${k}" aria-pressed="${tab===k}">${v}</button>`).join('')}</nav>
     <div class="arch-brief"><p>${esc(s.headline)}</p>${s.scale?'<b>'+esc(s.scale)+'</b>':''}</div>
     ${body}
     <button class="plain arch-wiring-link" data-arch-wire="open">${icon('connect')}打开连接表</button></div>`,true);
  if(tab==='outcome'&&!r&&!modelIssues.length){
    runJob('simulate',{},data=>{
      if(sheetKind!=='architecture'||!sheet.open||sceneSheet!==tab)return;
      result=data;$('#notice').hidden=true;$('#readout').hidden=false;$('#run-state').textContent='';
      $('#report').disabled=$('#baseline').disabled=$('#trace-open').disabled=false;
      renderMetrics();renderChart();showFrame(null);refreshSurface();updateExercise();architectureSheet(tab);
    },message=>{if(sheet.open&&sheetKind==='architecture')$('.arch-brief').textContent=message;});
  }
  if(tab==='plans')previewPlans(s);
  $('#sheet-title').tabIndex=-1;$('#sheet-title').focus({preventScroll:true});
}
function previewPlans(s){
  const area=$('#arch-plan-results');
  if(!area)return;
  runJob('architecture',{id:s.id,level:s.level,reference:true,optimize:false},data=>{
    if(!area.isConnected)return;
    area.innerHTML=planComparison(data.refs);
    data.refs.forEach((r,i)=>{
      const el=sheet.querySelector('[data-plan-summary="'+i+'"]');
      if(el)el.innerHTML=planSummary(r);
    });
  },message=>{if(area.isConnected)area.textContent=message;},p=>{
    if(area.isConnected)area.textContent=p.label+' · '+p.round;
  });
}
function initArchitecture(){
  document.addEventListener('input',e=>{
    const el=e.target;
    if(el.form?.id!=='architecture-form')return;
    el.closest('label').classList.toggle('edited',el.value!==String(currentSpec().settings[el.name]));
    cancelRun();$('#arch-preview').replaceChildren();
    $('#single-result')?.replaceChildren();
    for(const b of sheet.querySelectorAll('[data-arch-trial]'))b.removeAttribute('aria-pressed');
  });
  document.addEventListener('change',e=>{
    const el=e.target;
    if(el.id==='flow-focus')focusFlow(el.value);
    if(el.dataset.archField)archEditField(el);
  });
  document.addEventListener('submit',e=>{
    if(e.target.id!=='architecture-form')return;
    e.preventDefault();applyDecisions(readDecisions());
  });
  document.addEventListener('click',e=>{
    const b=e.target.closest('button');if(!b||b.disabled)return;
    const x=b.dataset;
    if(x.archNode){
      closeSheet();if(flowFocus&&!flowFocus.has(x.archNode))focusFlow('');
      openNode(x.archNode);return;
    }
    if(x.archFocus!=null){
      closeSheet();changeSurface('map');focusFlow(x.archFocus);return;
    }
    if(x.archWire)return showConnections(x.archWire==='open'?selected:x.archWire);
    if(x.arch)return architectureSheet(x.arch);
    if(x.archPreview!=null)return trySettings();
    if(x.archTrial!=null)return trySettings(+x.archTrial);
    if(x.useTrial!=null)return applyDecisions(trialDesign(+x.useTrial));
    if(x.closeTrial!=null){
      const button=sheet.querySelector('[data-arch-trial="'+x.closeTrial+'"]');
      $('#single-result').replaceChildren();button?.removeAttribute('aria-pressed');button?.focus();return;
    }
    if(x.focusControl){
      const control=$('#architecture-form').elements.namedItem(x.focusControl);
      control?.focus();control?.scrollIntoView({block:'center'});return;
    }
    if(x.sceneTier!=null&&design.arch&&+x.sceneTier!==design.arch.level)sceneChange(+x.sceneTier);
    if(x.scenePlan&&design.arch){
      if(interview)return showArchitectureCopy(x.scenePlan);
      sceneChange(design.arch.level,x.scenePlan);
    }
  });
}
