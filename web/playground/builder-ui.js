// A checklist is a view over the same recipes as the reference. Every
// component, clock, data call and event remains separately selectable.
function assemblyPicker(){
  const a=design.arch||{id:'metrics',level:2,plan:'a'};
  const names=Object.entries(Arch.lessons).map(([id])=>[id,L.interviews[id].title])
    .sort((a,b)=>a[1].localeCompare(b[1],'zh'));
  return `<form id="build-form">
    <label>案例<select name="topic" aria-label="搭建案例">${chooser(names,a.id)}</select></label>
    <label>难度<select name="tier" aria-label="搭建难度">${chooser([['1','入门'],['2','进阶'],['3','挑战']],String(a.level))}</select></label>
    <label>方案<select name="plan" aria-label="搭建方案">${chooser([['a','A'],['b','B']],a.plan)}</select></label>
    <button class="solid" type="submit">${icon('plus')}从零搭建</button>
    <p id="build-preview"></p>
    <details class="build-reuse">
      <summary>只取一个组件，保留当前画布</summary>
      <label>选用上方案例里的组件<select name="reuse" aria-label="复用组件"></select></label>
      <p id="reuse-preview"></p>
      <button type="button" data-reuse-part>${icon('plus')}添加到当前画布</button>
      <p>复制当前参考预设的处理参数、时钟、额外开销和部署。不会接线或带入题目评分。若选择事件输入，还需自己设置事件线。</p>
    </details>
  </form>`;
}
function buildingLabel(step,s){
  if(step.kind==='part'){
    const r=s.roles[step.key],lane=s.lanes.find(l=>l.key===step.key);
    const clock=lane?.triggered?'等待事件':lane?.clock==='pulse'?'每 '+lane.every+' 秒触发':
      lane?.clock==='steady'?'均匀输入':lane?'跟随流量':'';
    return [L.catalog[r.type].title,clock,step.host?'部署到 '+step.host:''].filter(Boolean).join(' · ');
  }
  const e=step.ref;
  if(step.kind==='event'){
    const link=E.make('',e.from,e.to,e);
    return [E.describe(link),e.origin?'只看'+s.roles[e.origin].name:'',e.watch?'先观察'+s.roles[e.watch].name:''].filter(Boolean).join(' · ');
  }
  return [e.label,{read:'读取',write:'写入',scan:'扫描'}[e.access],e.calls?'× '+e.calls:'',e.kb?e.kb+' KiB':'',
    s.roles[e.from]?.p.policy==='serial'?'串行 · 第 '+(s.edges.filter(x=>x.from===e.from).indexOf(e)+1)+' 路':''].filter(Boolean).join(' · ')||'沿用组件输出';
}
function showAssembly(){
  const s=currentSpec();
  if(interview&&!s){toast('请在自由画布使用案例组件。',true);return;}
  const list=s?Arch.steps(design,s):[],done=list.filter(t=>t.found).length;
  const group=(kind,label)=>{
    const rows=list.filter(t=>t.kind===kind);
    if(!rows.length)return '';
    const missing=rows.filter(t=>!t.found),ready=missing.filter(t=>t.ready);
    return `<section class="build-group" data-build-group="${kind}">
      <div><h3>${label} <small>${rows.length-missing.length} / ${rows.length}</small></h3>
        ${ready.length>1&&kind!=='event'&&!interview?`<button data-build-many="${kind}">${kind==='part'?'放置剩余组件':'补齐可接的数据线'}</button>`:''}</div>
      <div class="build-grid">${rows.map(step=>`<button type="button" class="plain" ${step.found?'data-build-found="'+step.found+'"':'data-build-step="'+kind+'-'+step.key+'"'}
        ${!step.ready&&!step.found?'disabled':''}>
        ${kind==='part'?emblem(step.type):icon(kind==='event'?'bolt':'connect')}
        <span><b>${esc(step.name)}</b><small>${esc(buildingLabel(step,s))}</small></span>${icon(step.found?'check':'plus')}</button>`).join('')}</div>
      </section>`;
  };
  const detail=s?`<div class="build-brief">
      <b>${esc(s.title)} · ${tierTitles[s.level]} · ${design.arch.plan.toUpperCase()}</b>
      <p>${esc(s.variants[s.alt?1:0])}</p>
      <div><progress value="${done}" max="${list.length}"></progress><b>${done} / ${list.length}</b></div>
    </div>
    <p>点击「＋」逐项添加，勾号表示画布已有该职责或连接。数据线与事件线分开添加，灰色条目需要先补齐两端和前置组件。也可回到画布拖放。</p>
    ${group('part','组件与部署') }${group('wire','数据连线')}${group('event','事件虚线')}
    <p>进度只核对组件和连接是否存在。运行后点击「本轮达标」「待查」或「结果」核对实际派发、完成顺序和资源消耗。固定反例单独检查业务取舍，不会向画布注入请求。</p>
    <div class="build-actions">
      <button data-arch="decide">${icon('sliders')}设计取舍</button>
      <button data-arch-wire="open" ${design.nodes.length?'':'disabled'}>${icon('connect')}连接表</button>
      ${!interview?'<button data-build-free '+(design.nodes.length?'':'disabled')+'>转为自由画布</button>':''}
      <button class="solid" data-build-done>回到画布</button>
    </div>
    ${!interview?'<p class="tip">转为自由画布会保留当前开销、部署、时钟和连线，移除题目绑定与评分。可撤销。</p>':''}`:'';
  openSheet('assembly',s?'案例组件 · 搭建清单':'从零搭建',`<div class="build-panel">
    ${!interview?(s?'<details class="build-restart"><summary>换案例或重新开始</summary>':'')+
      `<p>从 ${Object.keys(Arch.lessons).length} 道题中选一套配置。空白方案只带业务目标和设计取舍，无组件、服务器或连线。当前画布可以撤销恢复。</p>${assemblyPicker()}`+
      (s?'</details>':''):''}
    ${detail}
    ${!s?`<h3>也可以完全自由搭建</h3><p>用普通线连好 HTTP 请求 → 自定义服务，再放一个「自定义服务」，业务预设选「消息推送」，从事件输入连到它。按 E，依次点选第一项服务与事件输入。点紫色虚线设置成功、失败、延迟、队列积压等触发条件。</p>`:''}
    <a href="system-design-research.html#event-method" target="_blank" rel="noopener">用监控告警练习事件触发 ${icon('external')}</a>
    </div>`,true);
  const form=$('#build-form');
  if(form){
    const choice=()=>[form.elements.topic.value,+form.elements.tier.value,form.elements.plan.value];
    function describePart(){
      const [id,tier,key]=choice(),spec=Arch.blueprint(id,tier,{},key==='b');
      const role=spec.roles[form.elements.reuse.value];
      const host=spec.hosts.find(p=>p.keys.includes(role.key));
      $('#reuse-preview').textContent=[role.note||L.catalog[role.type].detail,host?'将新建独立的「'+host.h.name+'」。':''].join(' ');
    }
    function update(ev){
      if(ev?.target===form.elements.reuse)return describePart();
      const [id,tier,key]=choice();
      const changed=s&&(s.id!==id||s.level!==tier||s.alt!==(key==='b'));
      for(const el of all('.build-group,.build-brief,.build-actions'))el.hidden=!!changed;
      const spec=Arch.blueprint(id,tier,{},key==='b');
      const rows=Object.values(spec.roles).filter(r=>!r.optional)
        .map(r=>[r.key,r.name+' · '+L.catalog[r.type].title]);
      form.elements.reuse.innerHTML=chooser(rows,rows[0][0]);describePart();
      $('#build-preview').textContent=spec.variants[key==='b'?1:0]+' · '+Object.values(spec.roles).filter(r=>!r.optional).length+
        ' 个组件 · '+spec.edges.length+' 条数据线 · '+spec.triggers.length+' 条事件线';
    }
    form.onchange=update;update();
    form.querySelector('[data-reuse-part]').onclick=()=>{
      const kit=Arch.portable(Arch.designFor(...choice())),key=form.elements.reuse.value;
      const part=kit.nodes.find(n=>n.id===key);
      // A single reused component has no live window link. Carry the
      // current per-visit cost as a fixed, manually editable value.
      if(part.extraLoad?.baseCpu!=null)part.work.cpu=part.extraLoad.cpu;
      const last=getNode(selected)||design.nodes.at(-1);
      const place=avoidOverlap(last?{x:last.x+236,y:last.y}:{x:0,y:0});
      const id=unique('n');Object.assign(part,{id,...place});
      if(flowFocus)focusFlow('');
      if(edit(d=>{
        if(part.on){
          const assigned=part.on.map(host=>{
            const h=kit.hosts.find(h=>h.id===host);
            let i=1;while(d.hosts?.some(v=>v.id==='hReuse'+i))i++;
            const fresh={...h,id:'hReuse'+i};
            (d.hosts??=[]).push(fresh);return fresh.id;
          });
          part.on=assigned;
        }
        d.nodes.push(part);
      },{selection:id,pane:'node',fit:true})){
        closeSheet();hidePanels();toast('已复用「'+part.name+'」的配置，等待接线。');
      }
    };
    form.onsubmit=ev=>{
      ev.preventDefault();
      const [id,tier,plan]=choice();
      const d=Arch.blankFor(id,tier,plan);
      baseline=null;flowKey='';setMode('select');changeSurface('map');
      if(change(d,{selection:null,pane:'node',fit:true})){
        if(preview){
          const url=new URL(location.href);
          url.search='';url.searchParams.set('build',id);url.searchParams.set('tier',tier);url.searchParams.set('plan',plan);
          setDrillUrl(url);
        }
        exercise=null;updateTop();hidePanels();showAssembly();
        $('[data-build-step]')?.focus({preventScroll:true});
      }
    };
  }
  $('.build-panel').onclick=ev=>{
    const btn=ev.target.closest('button');
    if(!btn||btn.disabled)return;
    const x=btn.dataset;
    if(x.buildDone!=null){closeSheet();hidePanels();return;}
    if(x.buildFree!=null){
      const next=Arch.portable(design);
      baseline=null;flowKey='';setProject(next);return;
    }
    if(x.buildFound){closeSheet();if(flowFocus)focusFlow('');openNode(x.buildFound);return;}
    if(x.buildStep||x.buildMany){
      const chosen=list.filter(step=>step.ready&&!step.found&&(step.kind===x.buildMany||x.buildStep===step.kind+'-'+step.key));
      if(!chosen.length)return;
      const scroll=sheet.scrollTop,content=$('#sheet-content').scrollTop;
      const next=clone(design);
      let last;
      try{for(const step of chosen)last=Arch.addStep(next,step,s);}
      catch(err){toast(err.message,true);return;}
      flowKey='';
      if(change(next,{selection:last,pane:'node',fit:true})){
        showAssembly();
        sheet.scrollTop=scroll;$('#sheet-content').scrollTop=content;
        const nextBtn=$('[data-build-step]:not([disabled])')||$('[data-build-done]');
        nextBtn?.focus({preventScroll:true});
        if(ev.detail===0||x.buildMany)nextBtn?.scrollIntoView({block:'nearest'});
      }
    }
  };
}
