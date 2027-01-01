const camera={x:0,y:0,z:1};
let gesture=null,spaceHeld=false,hoverTarget=null;
const world=$('#world'),lines=$('#lines'),cards=$('#cards');
const size=()=>phone.matches?{w:154,h:84}:{w:158,h:landscape.matches?78:100};
const yScale=()=>landscape.matches ? .67 : (design.arch&&!flowFocus ? .76 : 1);
const point=n=>{
  const v=focusPoints?.get(n.id)||n;
  return phone.matches?{x:v.y*(design.arch ? .96 : .92),y:v.x*(design.arch ? .58 : .54)}:{x:v.x,y:v.y*yScale()};
};
const modelPoint=(x,y)=>phone.matches?{x:y/(design.arch ? .58 : .54),y:x/(design.arch ? .96 : .92)}:{x,y:y/yScale()};
function toWorld(x,y) {
  const rect=stage.getBoundingClientRect();
  return {x:(x-rect.left-camera.x)/camera.z,y:(y-rect.top-camera.y)/camera.z};
}
function transform() {
  world.style.transform=`translate(${camera.x}px,${camera.y}px) scale(${camera.z})`;
  stage.style.backgroundPosition=`${camera.x}px ${camera.y}px`;
  stage.style.backgroundSize=`${Math.max(10,20*camera.z)}px ${Math.max(10,20*camera.z)}px`;
  $('#scale').textContent=Math.round(camera.z*100)+'%';
  stage.classList.toggle('arch-mini',!!design.arch&&camera.z<.76);
}
function fitView() {
  autoFit=true;
  if(!stage.clientWidth||!stage.clientHeight)return;
  const pts=design.nodes.filter(n=>!flowFocus||flowFocus.has(n.id)).map(point),{w,h}=size();
  const xs=pts.map(p=>p.x),ys=pts.map(p=>p.y);
  const left=pts.length?Math.min(...xs)-w/2:-w/2,top=pts.length?Math.min(...ys)-h/2:-h/2;
  const width=pts.length?Math.max(...xs)+w/2-left:w,height=pts.length?Math.max(...ys)+h/2-top:h;
  const sw=stage.clientWidth,sh=stage.clientHeight;
  const pad=phone.matches?22:design.arch?34:54;
  camera.z=clamp(Math.min((sw-pad)/width,(sh-(phone.matches?78:landscape.matches?62:design.arch?76:100))/height),.12,phone.matches?1.04:1.23);
  camera.x=sw/2-(left+width/2)*camera.z;
  camera.y=(sh-24)/2-(top+height/2)*camera.z;
  // A six-stage path on a short screen otherwise shrinks to 4 px text.
  // Start at its source and leave the rest reachable by a vertical swipe.
  const scroll=flowFocus&&phone.matches&&camera.z<.73;
  stage.classList.toggle('arch-scroll',!!scroll);
  if(scroll){
    camera.z=.73;camera.y=22-top*camera.z;
    camera.x=sw/2-point(design.nodes.find(n=>n.role===flowKey)).x*camera.z;
  }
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
  if(design.arch||design.triggers?.length){
    if(flowKey)focusFlow('');
    return edit(d=>Arch.arrange(d),{fit:true,visual:true});
  }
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
  if(L.isSource(n))return !n.clock&&design.flow.mode==='trace'?pretty(L.sourceRate(n)/analysis.base*100)+'% 输入':clockLabel(n);
  if(L.familyOf(n)==='cache')return pretty(p.hit,2)+'% 命中率';
  if(n.type==='kafka') return p.partitions+' 分区 · '+p.consumers+' 消费者';
  if(L.isBroker(n))return p.consumers+' 消费者 · 预取 '+(p.prefetch||'∞');
  if(L.familyOf(n)==='db')return p.copies+' 实例 · '+p.lanes+' 并发';
  if(n.type==='lb')return p.policy==='split'?'按权重分流':L.policies[p.policy];
  return p.copies+' 实例 · '+p.lanes+' 并发';
}
function nodeHTML(n) {
  const {w,h}=size(),pos=point(n),p=n.p;
  const input=L.isSource(n)?'<span class="pin inlet event-port" aria-hidden="true"></span>':`<button class="pin inlet" data-pin="in" aria-label="连入${esc(n.name)}" title="连接到此组件"></button>`;
  return `<div class="block" data-node="${n.id}" style="left:${pos.x-w/2}px;top:${pos.y-h/2}px;width:${w}px;height:${h}px">
    <button class="node-face" title="${esc(n.name)} · ${esc(nodeDetail(n))} · ${esc(placementTitle(analysis.plan.nodes.get(n.id)))}">
      <span class="node-top">${stackedPart(n,analysis.plan.nodes.get(n.id).initial)}<span class="node-text"><strong>${esc(n.name)}</strong><small>${L.isSource(n)&&n.clock?clockLabel(n):locationLabel(n)}</small></span></span>
      <span class="node-bottom"></span>
      ${isAnchor(n.id)?'<span class="drill-anchor">'+(L.isSource(n)?'输入':n.id==='original'?'原图':'交付')+'</span>':''}
      <span class="bottleneck node-alert" hidden></span>
      ${p.fault&&p.fault!=='off'?`<span class="fault-tag" title="${L.faults[p.fault]}">${icon('warning')} ${p.at}s</span>`:''}
    </button>${input}
    <button class="pin outlet" data-pin="out" aria-label="从${esc(n.name)}连线" title="拖到下一个组件，或点此再点下游"></button>
  </div>`;
}
function updateNodeMetrics() {
  for (const card of cards.children) {
    const n=getNode(card.dataset.node);if(!n) continue;
    const stat=result?.nodes[n.id],t=cursor==null?null:stat?.timeline[cursor];
    const c=analysis.plan.nodes.get(n.id);
    if(!c.source&&!c.managed){
      const workload=result?.resources.workloads[n.id];
      const count=t?.up??workload?.peakOnline??c.initial;
      const top=card.querySelector('.node-top');
      top.querySelector('.node-text small').innerHTML=locationLabel(n,count,t!=null,t?.hosts??workload?.peakHosts);
      const stack=top.querySelector('.replica-stack');
      if(stack&&+stack.dataset.size!==count)stack.outerHTML=stackedPart(n,count);
    }
    const value=t?t.usage:stat?.peakUsage;
    const isSource=L.isSource(n), offline=t&&!isSource&&!t.up;
    const key=!hintsOn?'safe':offline?'danger':value>=.97?'hot':value>=.8?'warm':'safe';
    card.classList.toggle('offline',hintsOn&&!!offline);
    const bottom=card.querySelector('.node-bottom');
    bottom.className='node-bottom '+key;
    const rate=t?t.in:stat?stat.arrived/design.flow.seconds:analysis.stat.get(n.id).ratio*analysis.base;
    if(isSource) {
      const f=design.flow;
      bottom.innerHTML=n.clock?`<span class="origin">${icon('pulse')} ${clockMode(n)}</span><b>${cursor==null?(n.clock.mode==='event'?(stat?short(stat.arrived)+' 次':'按事件'):clockRate(L.sourceRate(n))+'/s'):short(rate)+'/s'}</b>`:`<span class="origin">${icon(f.mode)} ${L.modes[f.mode]}</span><b>${cursor==null?f.seconds+' s':short(rate)+'/s'}</b>`;
    } else {
      const label=offline?'离线':t?.slow?'变慢':value==null?'—':percent(value*100,0);
      bottom.innerHTML=`<span class="rate">${design.arch?clockRate(rate):short(rate)}<small> /s</small></span><i class="meter"><i style="width:${Math.min(100,(value||0)*100)}%"></i></i><b>${label}</b>`;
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
  if(e.access&&!e.label)return {read:'读',write:'写',scan:'扫描'}[e.access]+(e.calls>1?' × '+e.calls:'');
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
    const {path,center:c}=design.arch?architectureEdge(a,b,e):curve(a,b);
    const raw=edgeTitle(e),label=[...raw].length>8?[...raw].slice(0,6).join('')+'…':raw;
    const length=[...label].reduce((l,c)=>l+(c.charCodeAt(0)<128?6.7:11.5),0)+10;
    const title=esc(from.name+' → '+to.name+' · '+raw+' · '+L.outName(from,e)+'，点选编辑');
    const arrow=vertical?`M${b.x-3.5} ${b.y-6}l3.5 6 3.5-6`:`M${b.x-6} ${b.y-3.5}l6 3.5-6 3.5`;
    return `<g data-edge="${e.id}" role="button" tabindex="0" aria-label="${title}" class="wire${hintsOn&&analysis.bottleneck?.id===e.id?' bound':''}">
      <title>${title}</title><path class="wire-hit" d="${path}"/><path class="road" d="${path}"/><path class="arrowhead" d="${arrow}"/>
      <circle r="3.2" class="packet"><animateMotion dur="1.65s" repeatCount="indefinite" path="${path}"/></circle>
      <g transform="translate(${c.x},${c.y})" class="edge-word"><rect x="${-length/2}" y="-10" width="${length}" height="20" rx="5"/><text y="4" text-anchor="middle">${esc(label)}</text></g></g>`;
  }).join('');
  lines.innerHTML=markup+signalLinks()+'<path class="guide" d=""/>';
  paintGraph();paintFlowFocus();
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
  if(empty&&design.arch)$('#blank').innerHTML=`${icon('layout')}<h2>从案例输入开始</h2><p>先放置「${esc(currentSpec().roles.src?.name||currentSpec().lanes[0].name)}」，再逐步连接处理与交付节点。</p><button class="solid" data-action="assembly">${icon('plus')}案例组件</button> <button data-action="palette">打开组件库</button>`;
  else if(empty) $('#blank').innerHTML=`${icon('layout')}<h2>从一个输入开始</h2><p>添加组件，再从输出圆点连到下游。</p><button class="solid" data-action="first">${icon('plus')}添加 HTTP 请求</button> <button data-action="assembly">${design.arch?'案例组件':'从零搭建'}</button>`;
}
function setMode(next,start=null) {
  mode=next;wireStart=start;hoverTarget=null;
  stage.dataset.mode=next;
  for(const el of all('[data-mode].mode'))el.setAttribute('aria-pressed',String(el.dataset.mode===next));
  const hint=$('#wire-prompt');
  hint.hidden=!['connect','event'].includes(mode);
  if(!hint.hidden) hint.innerHTML=`<span>${mode==='event'?(start?'选择事件接收方':'事件 · 先点触发方'):start?'点选下游组件':'先点选输出组件'}</span><button class="plain" data-action="cancel-wire" aria-label="取消连线">${icon('close')}</button>`;
  lines.querySelector('.guide')?.setAttribute('d','');
  highlight();
}
function connect(from,to) {
  const event=mode==='event'||L.isSource(getNode(to)),id=unique(event?'v':'e');setMode('select');
  if(event){
    const link=eventPreset(from,to,id)||L.Events.make(id,from,to);
    if(edit(d=>L.Events.connect(d,link),{selection:id,pane:'node'})){
      choose(id);toast('已创建事件线，点紫色虚线可调整触发条件');
    }
    return;
  }
  const defaults=connectingDefaults(from,to);
  if(edit(d=>d.edges.push(L.makeEdge(id,from,to,defaults)),{selection:id,pane:'node'}))toast('已连接，点选连线可调整数据和网络延迟');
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
function addComponent(type,pos,copyOf,on,changes,role) {
  if (!L.own(L.catalog,type)) return;
  if(flowKey)focusFlow('');
  const r=role&&currentSpec()?.roles[role];
  const id=r&&!getNode(r.key)?r.key:unique('n'),next=getNode(selected)||design.nodes.at(-1);
  let place=pos?modelPoint(pos.x,pos.y):next?{x:next.x+236,y:next.y}:{x:0,y:0};
  if(copyOf)place={x:copyOf.x,y:copyOf.y+182};
  const {x,y}=avoidOverlap(place);
  const item=r?Arch.recipe(r,id,Math.round(x),Math.round(y)):copyOf?{...clone(copyOf),id,x,y,name:(copyOf.name.slice(0,43)+' 副本')}:
    L.makeNode(id,type,Math.round(x),Math.round(y));
  if(on)item.on=[on];
  if(changes?.clock){item.clock=changes.clock;item.name=changes.name||item.name;}
  if(changes){Object.assign(item.p,changes.p);if(changes.tune)item.tune=changes.tune;}
  if(!copyOf&&!r) {
    const count=design.nodes.filter(n=>n.type===type).length;
    if(count) item.name+=' '+(count+1);
  }
  setMode('select');
  if(edit(d=>{if(r&&!on){delete item.on;Arch.assignHost(d,item);}d.nodes.push(item);},{selection:id,fit:!pos,pane:'node'})) {
    $('#fields').scrollTop=0;hidePanels();if(surface==='map')ensureVisible(id);
    if(!pos&&!L.isSource(item)&&design.nodes.length>1)toast('已添加 '+item.name+'，从上游圆点拖到这里即可连线');
  }
}

function handleNode(id,action) {
  if(wireStart) {if(wireStart===id&&mode!=='event')setMode('select');else connect(wireStart,id);return;}
  if(action==='out'||mode==='connect'||mode==='event') return setMode(mode==='event'?'event':'connect',id);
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
    if(type==='wire') setMode(mode==='event'?'event':'connect',node);
  });
  stage.addEventListener('pointermove',e=>{
    if(!gesture||e.pointerId!==gesture.id) return;
    const g=gesture,dx=e.clientX-g.sx,dy=e.clientY-g.sy;
    if(!g.moved&&Math.hypot(dx,dy)<4)return;
    g.moved=true;
    if(g.type==='pan') {
      autoFit=false;camera.x=g.camera.x+dx;camera.y=g.camera.y+dy;transform();
    } else if(g.type==='move'&&mode!=='connect'&&mode!=='event') {
      const n=getNode(g.node);if(!n)return;
      if(focusPoints){
        autoFit=false;camera.x=g.camera.x+dx;camera.y=g.camera.y+dy;transform();return;
      }
      const d=modelPoint(dx/camera.z,dy/camera.z);
      n.x=Math.round(g.original.x+d.x);n.y=Math.round(g.original.y+d.y);
      const p=point(n),el=cards.querySelector('[data-node="'+g.node+'"]');
      el.style.left=(p.x-size().w/2)+'px';el.style.top=(p.y-size().h/2)+'px';
      el.classList.add('dragging');drawLinks();highlight();
    } else if(g.type==='wire') {
      const b=toWorld(e.clientX,e.clientY);
      const over=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-node]')?.dataset.node;
      hoverTarget=over&&(over!==g.node||mode==='event')?over:null;highlight();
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
      // Chromium may send a compatibility mousedown to a native select
      // before click, after the inspector has replaced the original target.
      document.addEventListener('mousedown',ev=>{
        ev.preventDefault();ev.stopImmediatePropagation();
      },{capture:true,signal:guard.signal});
      document.addEventListener('click',ev=>{
        if(ev.detail!==0) {ev.preventDefault();ev.stopImmediatePropagation();}
        clear();
      },{capture:true,signal:guard.signal});
      document.addEventListener('pointerdown',clear,{capture:true,signal:guard.signal});
      setTimeout(clear,500);
    }
    if(stage.hasPointerCapture(e.pointerId))stage.releasePointerCapture(e.pointerId);
    const aborted=e.type!=='pointerup';
    if(g.type==='move'&&g.moved&&mode!=='connect'&&mode!=='event') {
      if(focusPoints)return;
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
    else if(mode==='connect'||mode==='event')setMode('select');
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
    if(edge&&['Enter',' '].includes(e.key)){
      e.preventDefault();setMode('select');choose(edge.dataset.edge);
      if(edge.dataset.trigger)fields.querySelector('[data-event-field=enabled]')?.focus({preventScroll:true});
    }
  });
  stage.ondragover=e=>{if(e.dataTransfer.types.includes('application/x-design-node')){e.preventDefault();e.dataTransfer.dropEffect='copy';stage.classList.add('receiving');}};
  stage.ondragleave=e=>{if(!stage.contains(e.relatedTarget))stage.classList.remove('receiving');};
  stage.ondrop=e=>{
    e.preventDefault();stage.classList.remove('receiving');
    if(e.dataTransfer.getData('application/x-event-only')==='yes')return addEventSource(toWorld(e.clientX,e.clientY));
    const type=e.dataTransfer.getData('application/x-design-node');
    if(L.own(L.catalog,type))addComponent(type,toWorld(e.clientX,e.clientY),null,null,null,e.dataTransfer.getData('application/x-arch-role'));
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
  for(const button of all('.mode'))button.onclick=()=>{
    if(button.dataset.mode==='event'&&flowFocus)focusFlow('');
    setMode(mode==='event'&&button.dataset.mode==='event'?'select':button.dataset.mode);
  };
  phone.addEventListener('change',()=>{hidePanels();drawCanvas();fitView();});
  landscape.addEventListener('change',()=>{drawCanvas();fitView();});
  narrow.addEventListener('change',hidePanels);
  compact.addEventListener('change',hidePanels);
  new ResizeObserver(()=>{if(autoFit)fitView();}).observe(stage);
}
