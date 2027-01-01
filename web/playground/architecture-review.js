/* Architecture rubric. A topology is evidence of reachability, not delivery.
 * A delivery receipt is not a proof of cross-request correctness. Evaluate both
 * and keep efficiency separate from hard service and safety commitments. */
(() => {
  'use strict';
  const L=globalThis.DesignLab,A=L.Arch;
  const f=(n,places=1)=>Number.isFinite(n)?n.toLocaleString('en-US',{maximumFractionDigits:places}):'—';
  const per=(x,y)=>y?x*100/y:0;
  const roundNames={live:'当前画布',normal:'常态',peak:'高峰',fault:'故障与恢复'};
  const roleTitle=(s,k)=>s.roles[k.replace(/^@/,'').replace(/_(write|read|scan|put|get)$/,'')]?.name||k;
  function effectTitle(s,key){
    const verb=key.match(/_(write|read|scan|put|get)$/)?.[1];
    return (key.startsWith('@')?'命中':'')+roleTitle(s,key)+
      (verb?' · '+{read:'点读',write:'写入',scan:'扫描',put:'存入',get:'取回'}[verb]:'');
  }
  function timeline(s,e){
    if(!e)return null;
    const tagged=Object.keys(e.hits).filter(k=>/_(write|read|scan|put|get)$/.test(k)||k.startsWith('@'));
    const base=k=>k.replace(/^@/,'').replace(/_(write|read|scan|put|get)$/,'');
    const omit=new Set(tagged.map(base));
    const steps=Object.keys(e.hits).filter(k=>!omit.has(k)).map(k=>({
      key:k,label:effectTitle(s,k),count:e.hits[k],
      sent:(e.dispatch[k]??e.dispatch[base(k)]??e.begin)-e.begin,
      first:e.first[k]-e.begin,end:e.last[k]-e.begin
    })).sort((a,b)=>a.end-b.end);
    return {ack:e.ack-e.begin,elapsed:e.elapsed,begin:e.begin,broken:e.broken,steps};
  }
  const roundList=['normal','peak','fault'];
  // Instructions and assessment use the same level-specific targets. Some
  // targets follow a learner's own replication / storage configuration.
  function requirements(d,s=A.specOf(d)){
    const node=k=>d.nodes.find(n=>n.role===k);
    const tune=k=>node(k)?L.tune(node(k)):{};
    return s.criteria.map(({title,target})=>({title,expected:typeof target==='function'?target({node,tune}):target}));
  }
  function context(d,result,a,round){
    const s=A.specOf(d),checks=[],facts=[],story=[],laneRows=[];
    const byKey=new Map();
    for(const n of d.nodes)if(n.role){
      const v=byKey.get(n.role)||[];v.push(n);byKey.set(n.role,v);
    }
    const nodes=k=>byKey.get(k)||[];
    const node=k=>nodes(k)[0],tune=k=>node(k)?L.tune(node(k)):{};
    const stat=k=>result.nodes[node(k)?.id]||{};
    const paths=(from,to,strict=false)=>{
      const seen=new Set(nodes(from).map(n=>n.id));
      const out=L.graph(d).out;
      for(const id of seen)for(const e of out.get(id)||[]){
        if(d.nodes.find(n=>n.id===id).p.policy==='split'&&!e.weight)continue;
        if(nodes(to).some(n=>n.id===e.to))return true;
        if(!strict)seen.add(e.to);
      }
      return false;
    };
    function check(title,pass,actual,expected,fix,keys='',group='safety'){
      const roles=A.split(keys);
      checks.push({title,pass:!!pass,actual:String(actual),expected:String(expected),fix,
        roles,ids:roles.flatMap(k=>nodes(k).map(n=>n.id)),group});
    }
    function fact(label,value,unit='',note='',digits=2){
      facts.push({label,value:Number.isFinite(value)||typeof value==='string'?value:null,unit,note,digits});
    }
    function event(at,action,evidence){story.push([String(at),String(action),String(evidence)]);}
    const lanes=result.lanes;
    function order(key,left,right){
      const row=lanes[key];
      return row?.delivered>0&&row.precedence[left+'>'+right]===row.delivered;
    }
    function independent(keys){
      const ids=new Map();
      for(const k of A.split(keys)){
        if(!node(k))return false;
        for(const n of nodes(k))for(const id of a.plan.nodes.get(n.id).hosts){
          if(ids.has(id)&&ids.get(id)!==k)return false;
          ids.set(id,k);
        }
      }
      return true;
    }
    const active=k=>nodes(k).some(n=>result.nodes[n.id]?.served>0);
    return {d,result,a,s,checks,facts,story,laneRows,nodes,node,tune,stat,paths,active,lanes,independent,order,
      check,fact,event,round,f,per};
  }
  // A derived input has two obligations. The real producer must cause the
  // dispatches, and the receiver must separately meet its delivery budget.
  function verifyEvents(ctx){
    const {d,s,result,check,node}=ctx;
    const targetIds=new Set();
    for(const ref of s.triggers){
      const producer=node(ref.from),target=node(ref.to),origin=node(ref.origin);
      const from=producer?.id,to=target?.id;
      const edges=(d.triggers||[]).filter(e=>e.enabled&&e.to===to&&e.from===from);
      const stats=edges.map(e=>result.events?.[e.id]).filter(Boolean);
      const dispatched=stats.reduce((a,r)=>a+r.dispatched,0);
      let good=edges.length>0&&stats.length===edges.length&&stats.every(r=>!r.expired&&!r.limited);
      const metric=ref.metric||'success',rule=s.roles[ref.from].name+' → '+s.roles[ref.to].name;
      let expected='符合条件后派发，且无超限或截断';
      if(ref.watch){
        // Check every delivery path. A second unconditional notification
        // must not be covered by the first edge's evidence.
        good&&=edges.every((e,i)=>{
          const seen=stats[i];
          return seen.firstGate!=null&&seen.firstMatch>=seen.firstGate&&seen.firstDispatch>=seen.firstMatch&&
            e.watch===node(ref.watch)?.id&&e.watchOrigin===node(ref.watchOrigin)?.id&&e.watchMetric===ref.watchMetric&&
            e.origin===origin?.id&&e.metric===metric&&e.afterMs>=ref.afterMs&&e.holdMs>=(ref.contract?.minHoldMs||0);
        });
        expected='异常采样写入后规则成功读取，才能通知';
      }else if(ref.mode==='window'){
        good&&=edges.length===1&&edges[0].mode==='window'&&edges[0].metric===metric&&
          edges[0].count===1&&!edges[0].origin&&!edges[0].afterMs&&!edges[0].untilMs&&!edges[0].watch&&
          stats[0].fired>0&&stats[0].fired===dispatched&&stats[0].suppressed===0&&!edges[0].holdMs;
        expected='每个发生过变更的窗口恰好生成一次';
      }else{
        const producerCount=result.observations?.[from+'>'+origin?.id]?.[metric]||0;
        const wanted=producerCount*(ref.copies||1);
        const proof=result.coverage?.[[from,origin?.id,metric,to].join('>')];
        good&&=dispatched===wanted&&stats.every(r=>!r.cancelled)&&
          edges.every(e=>e.mode!=='window'&&e.metric===metric&&(!e.origin||e.origin===origin?.id))&&
          (producerCount===0||proof?.occurrences===producerCount&&proof.min===(ref.copies||1)&&proof.max===proof.min);
        expected=producerCount+' 次上游完成，每次派发 '+(ref.copies||1)+' 次，合计 '+wanted+' 次';
        if(!good&&dispatched===wanted)expected+='。实际覆盖 '+(proof?.occurrences||0)+' 次完成';
      }
      targetIds.add(to);
      check(rule+' · 事件来源',good,edges.length?dispatched+' 次派发':'没有启用的事件线',expected,
        '点紫色虚线检查观察节点、来源过滤、触发指标、倍率和排空时限。',ref.from+' '+ref.to,'contract');
    }
    for(const id of targetIds){
      const n=d.nodes.find(v=>v.id===id);
      if(!n)continue;
      const allowed=s.triggers.filter(t=>t.to===n.role).map(t=>node(t.from)?.id);
      const extra=d.triggers.some(e=>e.enabled&&e.to===id&&!allowed.includes(e.from));
      if(extra||n.clock?.mode!=='event')check(n.name+' · 来源',false,'存在额外输入','只接收题设的上游事件',
        '移除额外触发，检查输入时钟。',n.role,'contract');
    }
  }
  function review(d,result,a,round='live'){
    const ctx=context(d,result,a,round);
    const {s,check,checks,lanes,laneRows,nodes,stat}=ctx;
    // A count window or duplicate role that invalidates evidence must
    // also fail the live business report and capacity probes.
    for(const message of gates(d))check('交付约束',false,message,'每条凭据对应有效的交付',message,'','contract');
    verifyEvents(ctx);
    if(result.unclosed)check('事件窗口',false,result.unclosed+' 个窗口未结束','完成观察后再评估派发',
      '延长排空时长，或缩短窗口。','','contract');
    if(result.truncated)check('事件完整性',false,result.truncated+' 次截断','全部应派发的事件在观察时限内进入下游',
      '检查事件代数、每条线的上限、分组等待与排空时长。','','contract');
    for(const lane of s.lanes){
      const row=lanes[lane.key],goal=round==='fault'?(lane.recover??s.recover):lane.goal;
      const required=lane.need.map(expr=>expr.split('|').map(t=>{
        const [key,count]=t.split(':'),verb=key.match(/_(read|write|scan|put|get)$/)?.[1];
        return (key[0]==='@'?'命中':'')+roleTitle(s,key)+(verb?{read:'点读',write:'写入',scan:'扫描',put:'存入',get:'取回'}[verb]:'')+(count?' × '+count:'');
      }).join(' 或 '));
      const miss=Object.entries(row.miss).sort((a,b)=>b[1]-a[1])[0];
      const reasons=miss?.[0].split('|').map(k=>k.replace(/^@/,'').replace(/_(write|read|scan|put|get)$/,''))||[];
      const label=miss?reasons.map(k=>roleTitle(s,k)).join(' 或 '):'';
      const busy=Object.values(s.roles).filter(r=>!r.source&&ctx.paths(lane.key,r.key))
        .sort((l,r)=>(stat(r.key).dropped||0)-(stat(l.key).dropped||0)||(stat(r.key).peakUsage||0)-(stat(l.key).peakUsage||0))[0];
      const cause=row.undersized?'传入「'+label+'」的实际载荷小于业务下限，检查上游输出大小和连线覆盖值。':miss?f(miss[1])+' 笔缺少「'+label+'」凭据，检查分支、读写操作和缓存短路。':
        row.duplicates?'检查同一次交付中的重复写入、扇出和重试。':
        '先看'+(busy?'「'+busy.name+'」的排队和失败':'下游连线')+'，再核对截止时间和网络等待。';
      const ok=row.sent>0&&row.ratio+1e-8>=goal;
      const detail={...row,goal,pass:ok,required};
      detail.example=timeline(s,row.example);
      delete detail.beforeAck;delete detail.perSecond;delete detail.precedence;
      // Compare completion of the whole prerequisite with *dispatch* of
      // the next effect for every delivery, including asynchronous batches.
      for(const [left,right] of lane.before){
        const n=row.delivered-(row.precedence[left+'>'+right]||0);
        if(!n)continue;
        const trail=effectTitle(s,left)+' → '+effectTitle(s,right);
        const roles=[left,right].map(k=>k.replace(/_(write|read|scan|put|get)$/,''));
        check(lane.name+' · 先后关系',false,n+' / '+row.delivered+' 笔未满足「'+trail+'」',
          '前一步全部完成，才能发起后一步。','在上游选择顺序调用并调整顺序，或把后一步接在已完成的环节后面。',roles.join(' '),'contract');
      }
      laneRows.push(detail);
      check(lane.name,ok,f(row.good)+' / '+f(row.sent)+(lane.refusal?' 正确执行或拒绝 · ':' 按时 · ')+f(row.ratio,2)+'%',
        '≥ '+goal+'% 在 '+(row.api===row.ms?'':row.api+' ms 内确认、')+row.ms+' ms 内交付',
        cause,[lane.key,...(reasons.length?reasons:busy?[busy.key]:[])].join(' '),'delivery');
      if(row.missing||row.duplicates)check(lane.name+' 的结果凭据',false,'缺 '+row.missing+' · 重复 '+row.duplicates,
        '已回应的请求不得跳过必要步骤或多次产生排他结果',cause,[lane.key,...reasons].join(' '),'contract');
    }
    // Optional caches may answer warm traffic, but they cannot substitute
    // for a disconnected source of truth during the cold-start probe.
    for(const key of s.anchors){
      const r=s.roles[key];
      const found=nodes(key).filter(n=>n.id===key);
      check(r.name+' 可达',found.length===1&&(r.source||s.lanes.some(l=>ctx.paths(l.key,key))),
        found.length?found[0].name:'缺少端点','保留题设端点，并接入有效路径','从组件库添加相应职责并接好连线。',key,'contract');
    }
    for(const lane of s.lanes){
      for(const expr of lane.need){
        const roles=expr.split('|').map(x=>x.split(':')[0].replace(/^@/,'').replace(/_(write|read|scan|put|get)$/,''));
        const relevant=roles.filter(k=>s.roles[k]);
        if(!relevant.some(k=>ctx.paths(lane.key,k)))check(lane.name+' 的下游',false,'没有有效连线',
          relevant.map(k=>roleTitle(s,k)).join(' 或 '),'确认职责与连线方向，分流权重不能为零。',[lane.key,...relevant].join(' '),'contract');
      }
    }
    const targets=new Map(requirements(d,s).map(c=>[c.title,c.expected]));
    const verify=(title,passed,actual,fix,keys)=>{
      L.assert(targets.has(title),'业务检查与题设不一致。');
      check(title,passed,actual,targets.get(title),fix,keys);
      targets.delete(title);
    };
    for(const fn of s.probes)fn({...ctx,check:verify});
    L.assert(!targets.size,'业务检查有遗漏。');
    const cost=L.interviewCost(d,a,result);
    const main=laneRows.find(l=>l.key===(s.primary||'src'))||laneRows[0];
    // Sampling more frequently cannot manufacture more monitored machines.
    // Price the same target population over the same interval across designs.
    const fleetCost=cost.total*s.cells;
    const units=s.monitoredTargets?s.monitoredTargets*(result.inputSeconds/60)*(main.sent?main.good/main.sent:0):main.good*s.cells;
    const basis=s.monitoredTargets?'每千目标分钟':'每千笔';
    const unit=units?fleetCost*1000/units:null;
    const peak=a.bottleneck;
    const fault=s.hazard;
    // One outage on a shared host can remove several replicas and
    // unrelated services. Record the affected placement in the debrief.
    let incident=null;
    if(round==='fault'){
      const machine=[...a.plan.machines.values()].find(m=>m.spec.down&&m.spec.victim===m.position+1);
      const n=ctx.node(fault.key);
      if(machine){
        const affected=result.resources.hosts.find(m=>m.id===machine.id)?.interrupted||[];
        const occupants=affected.map(id=>d.nodes.find(n=>n.id===id)).filter(Boolean);
        const names=[...new Set(occupants.map(n=>n.name))];
        incident={name:machine.label,kind:'host',start:machine.spec.at,seconds:machine.spec.down,
          members:names,replicas:occupants.length,ids:[...new Set(occupants.map(n=>n.id))]};
      }else if(n)incident={name:n.name,kind:fault.kind,start:n.p.at,seconds:n.p.down,factor:n.p.slow,
        replicas:1,members:[n.name],ids:[n.id]};
    }
    const eventRows=(d.triggers||[]).map(e=>{
      const r=result.events[e.id];
      const name=id=>d.nodes.find(n=>n.id===id)?.name;
      return {id:e.id,from:name(e.from),to:name(e.to),rule:L.Events.describe(e),
        observed:r.observed,matched:r.matched,fired:r.fired,dispatched:r.dispatched,
        succeeded:r.succeeded,failed:r.failed,open:r.open,clipped:r.expired+r.limited,
        cancelled:r.cancelled,unclosed:r.unclosed,at:r.firstDispatch,ack:r.firstSuccess};
    });
    const healthy=checks.every(c=>c.pass);
    return {round,eventRows,roundName:roundNames[round],checks,lanes:laneRows,facts:ctx.facts,story:ctx.story,
      pass:healthy,id:s.id,level:s.level,cells:s.cells,primary:main.key,cost,unit,units,basis,fleetCost,fault,incident,
      pressure:peak?{name:peak.name,kind:peak.kind,id:peak.id,limit:peak.cap}:null};
  }
  function stage(d,key){
    const next=A.copy(d),s=A.specOf(d);
    next.flow={...A.designFor(s.id,s.level).flow,mode:key==='normal'?'steady':'spike',
      seed:{normal:37,peak:73,fault:109}[key],arrival:'fixed'};
    const norm=A.blueprint(s.id,s.level);
    for(const field of norm.controls)if(field.given)next.arch.settings[field.key]=field.initial;
    const fixed=A.specOf(next),windowCosts=A.eventWorkFloors(next,fixed),linkedCosts=L.Events.windowCosts(next);
    for(const h of next.hosts||[])h.down=0;
    for(const n of next.nodes){
      const r=fixed.roles[n.role];
      if(L.isSource(n)){
        if(!r?.source)continue;
        n.p={...L.defaults(r.type),...r.p};delete n.tune;
        if(r.clock)n.clock={...r.clock};else delete n.clock;
        continue;
      }
      n.p.fault='off';
      const floor=fixed.effects[n.role];
      if(windowCosts.has(n.role)){
        const missing=windowCosts.get(n.role)-(linkedCosts.get(n.id)||0);
        if(missing>(n.work?.cpu??floor?.cpu??0))(n.work??={}).cpu=missing;
      }
      if(floor&&n.work){
        for(const k of ['cpu','ram','volume'])if(n.work[k]!=null)n.work[k]=Math.max(n.work[k],floor[k]||0);
        if(floor.io&&n.work.io&&(!['ops','bytes'].every(k=>n.work.io[k]>=floor.io[k])||n.work.io.when!==floor.io.when))delete n.work.io;
        if(floor.read)delete n.work.readMs;
      }
      if(floor?.read)for(const e of [...next.edges,...(next.triggers||[])])if(e.to===n.id&&e.readMs!=null){
        const role=next.nodes.find(v=>v.id===e.from)?.role;
        e.readMs=Math.max(e.readMs,floor.read[role]??floor.read.default);
      }
      // A learner may calibrate arbitrary workloads on the open canvas.
      // In a scored comparison the same job has a common minimum work cost.
      const base=L.defaults(n.type);
      const min=r&&r.p.ms!=null?r.p.ms:base.ms;
      n.p.ms=Math.max(n.p.ms,min);
      n.p.cv=Math.max(n.p.cv,r?.p.cv??base.cv);
      const costs=L.tune(n);
      if(costs.cpuPct!=null){
        const baseline=L.tune({...n,tune:null});
        n.tune={...n.tune,cpuPct:Math.max(costs.cpuPct,r?.tune.cpuPct??baseline.cpuPct),
          rss:Math.max(costs.rss,r?.tune.rss??baseline.rss)};
      }
      if(L.familyOf(n)==='db'){
        n.p.writeMs=Math.max(n.p.writeMs,r?.p.writeMs??base.writeMs);
        n.p.rowBytes=Math.max(n.p.rowBytes,r?.p.rowBytes??base.rowBytes);
      }
      if(L.familyOf(n)==='cache'){
        const hit=r?.p.hit??base.hit;
        n.p.hit=Math.min(n.p.hit,hit,key==='fault'?(fixed.cold??40):100);
      }
      if(key==='fault'&&n.role===s.hazard?.key){
        const h=s.hazard;
        Object.assign(n.p,{fault:h.kind||'slow',at:next.flow.begin,down:h.seconds||2,slow:h.factor||4});
      }
    }
    if(key==='fault'&&s.pro&&s.hazard.kind==='one'){
      const n=next.nodes.find(x=>x.role===s.hazard.key);
      if(n?.on?.length){
        const {plan}=L.analyze(L.validate(next));
        const group=plan.nodes.get(n.id);
        const hosts=[...new Set(group.usable.filter(r=>r.initial).map(r=>r.host))];
        const occupancy=m=>m.members.filter(v=>plan.nodes.get(v.id).slots[v.index].initial).length;
        const victim=hosts.map(id=>plan.machines.get(id)).filter(m=>m?.group&&L.metal(m.kind))
          .sort((x,y)=>occupancy(y)-occupancy(x)||x.id.localeCompare(y.id))[0];
        if(victim){
          const h=next.hosts.find(x=>x.id===victim.group);
          Object.assign(h,{at:next.flow.begin,down:s.hazard.seconds||2,victim:victim.position+1});
          n.p.fault='off';
        }
      }
    }
    if(key==='fault')fixed.disturb?.(next);
    return L.validate(next);
  }
  function gates(d){
    const s=A.specOf(d),nodes=d.nodes;
    const errors=L.preflight(d);
    const matched=key=>nodes.filter(n=>n.role===key);
    if(!matched(s.hazard.key).length)errors.push('故障轮需要「'+s.roles[s.hazard.key].name+'」职责，请先为对应的组件分配职责。');
    for(const key of s.anchors)if(!matched(key).some(n=>n.id===key))errors.push('需保留题设端点「'+s.roles[key].name+'」。');
    for(const t of s.triggers){
      if(!d.triggers?.some(e=>e.enabled&&matched(t.from).some(n=>n.id===e.from)&&matched(t.to).some(n=>n.id===e.to)))
        errors.push('缺少启用的事件线「'+s.roles[t.from].name+' → '+s.roles[t.to].name+'」。选择「事件」后连接两端。');
    }
    for(const n of nodes){
      const r=s.roles[n.role];
      if(r?.source&&!s.lanes.find(l=>l.key===r.key)?.triggered&&
        (n.clock?.mode==='event'||d.triggers?.some(e=>e.to===n.id)))
        errors.push('「'+r.name+'」是题设外部或定时输入。请移除接入它的事件线，恢复原到达时钟。');
      if(L.isSource(n)&&(!r?.source||n.id!==r.key))errors.push('评审只使用题设输入，移除额外的流量源。');
      if(n.p.windowMs&&L.tune(n).emit==='count'){
        const allowed=(s.id==='aggregate'&&n.role==='window')||(s.id==='short'&&n.role==='events');
        const out=L.graph(d).out,seen=new Set([n.id]);
        for(const k of seen)for(const e of out.get(k))seen.add(e.to);
        const wrong=nodes.some(x=>x.id!==n.id&&seen.has(x.id)&&!(s.id==='aggregate'&&x.role==='totals'));
        const mixed=s.lanes.some(l=>{
          if(l.key==='src')return false;
          const path=new Set([l.key]);
          for(const k of path)for(const e of out.get(k)||[])path.add(e.to);
          return path.has(n.id);
        });
        if(!allowed||wrong||mixed)errors.push(n.name+' 的计数窗口不能代替逐笔结果。仅点击聚合和短链计数允许专用汇总路径。');
      }
      if(r?.p.job&&n.p.job!==r.p.job)errors.push(n.name+' 应执行「'+L.jobs[r.p.job][0]+'」，可从本题组件库重新添加。');
      if(r?.source&&n.type!==r.type)errors.push(n.name+' 的输入协议与题设不符。');
    }
    for(const r of Object.values(s.roles))if(matched(r.key).length>1&&!r.multiple)
      errors.push('「'+r.name+'」只绑定一个逻辑组件。增加实例或为副本分配其他职责。');
    return [...new Set(errors)];
  }
  // Report the common reference workload without changing the learner's
  // editable design. The separate injected failure is shown on its own round.
  function calibrationChanges(d,trial){
    const changes=[];
    const labels={ms:'本地处理 ms',cv:'耗时波动',writeMs:'写入 ms',rowBytes:'每行字节',
      cpuPct:'CPU 占比 %',rss:'常驻内存 MiB',hit:'命中率 %'};
    for(const node of d.nodes){
      const tested=trial.nodes.find(n=>n.id===node.id);
      if(!tested)continue;
      if(L.isSource(node)){
        if(node.p.rps!==tested.p.rps||node.p.kb!==tested.p.kb||JSON.stringify(node.clock)!==JSON.stringify(tested.clock))
          changes.push([node.name,'入口负载','画布自定','题设输入']);
        continue;
      }
      const a=L.tune(node),b=L.tune(tested);
      for(const [k,title] of [['cpu','额外 CPU ms'],['ram','额外内存 MiB'],['volume','额外存储 MiB']]){
        const x=node.extraLoad?.[k]??0,y=tested.extraLoad?.[k]??0;
        if(x!==y)changes.push([node.name,title,x,y]);
      }
      for(const [k,title] of Object.entries(labels)){
        const x=node.p[k]??a[k],y=tested.p[k]??b[k];
        if(Number.isFinite(x)&&Number.isFinite(y)&&x!==y)changes.push([node.name,title,x,y]);
      }
    }
    return changes;
  }
  function measure(d,label,report=()=>{}){
    const errors=gates(d),rounds=[];
    let normalized=[];
    if(!errors.length)for(const key of roundList){
      report({label,round:roundNames[key]});
      try{
        const trial=stage(d,key);
        if(key==='normal')normalized=calibrationChanges(d,trial);
        rounds.push(L.simulate(trial,{trace:false,quotaArrivals:true,round:key}).review);
      }catch(e){errors.push(e.message);break;}
    }
    const valid=!errors.length&&rounds.length===roundList.length;
    const pass=valid&&rounds.every(t=>t.pass);
    const total=rounds.reduce((v,t)=>v+t.fleetCost,0),good=rounds.reduce((v,t)=>v+t.units,0);
    const basis=d.arch.id==='metrics'?'每千目标分钟':'每千笔';
    return {label,errors,rounds,valid,pass,basis,normalized,total:valid?total:null,unit:valid&&good?1000*total/good:null};
  }
  function score(row,budget,level){
    const groups=[['contract','交付路径',15],['safety','业务正确性',30],['delivery','按时交付',25],['fault','故障恢复',15]];
    const detail=groups.map(([key,label,weight])=>{
      const list=row.rounds.filter(r=>key==='fault'?r.round==='fault':r.round!=='fault')
        .flatMap(r=>r.checks).filter(c=>key==='fault'||c.group===key);
      const points=list.length?Math.round(weight*list.filter(c=>c.pass).length/list.length):0;
      return {key,label,weight,points};
    });
    const efficient=!!row.unit&&row.unit<=budget;
    const efficientUnit=budget/[0,2,1.75,1.5][level];
    const econ=row.unit?Math.min(1,efficientUnit/row.unit):0;
    detail.push({key:'cost',label:'资源效率',weight:15,points:row.pass?Math.round(econ*15):0});
    const passed=row.pass&&(level===1||efficient);
    const subtotal=detail.reduce((a,c)=>a+c.points,0);
    const points=passed?subtotal:Math.min(subtotal,79);
    return {...row,budget,efficient,passed,subtotal,points,detail};
  }
  function assess(input,settings={},report=()=>{}){
    const d=L.validate(input);
    L.assert(d.arch&&d.arch.id===settings.id&&d.arch.level===settings.level,'案例或难度与当前作答不匹配');
    const {id,level}=d.arch;
    const student=settings.reference?null:measure(d,'当前设计',report);
    const refs=['a','b'].map((v,i)=>measure(A.designFor(id,level,v),i?'参考 B':'参考 A',report));
    const best=Math.min(...refs.filter(r=>r.pass&&r.unit>0).map(r=>r.unit));
    L.assert(Number.isFinite(best),'参考方案未通过本轮条件，请检查版本。');
    const budget=best*[0,2,1.75,1.5][level];
    const scored=student&&score(student,budget,level);
    let cut=null;
    if(student?.pass&&settings.optimize!==false){
      const candidates=d.nodes.filter(n=>n.p.copies>1&&!L.effective(d,n))
        .sort((a,b)=>b.p.copies-a.p.copies).slice(0,3);
      for(const n of candidates){
        const trial=A.copy(d);
        trial.nodes.find(x=>x.id===n.id).p.copies--;
        const probe=measure(trial,'减配复测',report);
        if(probe.pass&&probe.unit<student.unit&&(!cut||probe.unit<cut.unit))
          cut={id:n.id,name:n.name,copies:n.p.copies-1,unit:probe.unit,change:100*(1-probe.unit/student.unit)};
      }
    }
    return {id,level,student:scored,refs:refs.map(r=>score(r,budget,level)),cut,best,budget};
  }
  // This is a live workload exploration. The workbook separately resets
  // inputs, injects a failure and evaluates the fixed three-round contract.
  function capacity(d,settings,report){
    const {period,budget,loss,repeats=1,slo=0}=settings;
    const roots=d.nodes.filter(n=>L.isSource(n)&&!n.clock);
    const load=roots.reduce((sum,n)=>sum+L.sourceRate(n),0);
    L.assert(load>0,'至少保留一条跟随流量曲线的业务流。');
    const a=L.analyze(d),record=[],baseSeed=d.flow.seed;
    const seeds=Array.from({length:repeats},(_,i)=>1+(baseSeed-1+i)%L.ranges.seed[1]);
    const fixed=Math.max(0,a.base-load);
    const fanout=1+[...a.links.values()].reduce((sum,e)=>sum+e.ratio,0);
    // Budget the browser's event volume, never silently clip the offered
    // rate at a machine limit or pass an incomplete simulated time series.
    const maxRate=Math.max(1,Math.floor(Math.min(220000,850000/fanout)/period-fixed));
    const seen=new Map();
    function probe(rate){
      if(seen.has(rate))return seen.get(rate);
      const runs=seeds.map(seed=>{
        d.flow.seed=seed;
        const r=L.simulate(d,{loadScale:rate/load,trace:false,light:true,round:'live'});
        const onTime=per(r.timely,r.sent),backgroundLoss=r.background.loss;
        const failures=r.review.checks.filter(c=>!c.pass).map(c=>c.title);
        const pass=r.ok>0&&r.p95!=null&&r.p95<=budget&&r.loss<=loss&&backgroundLoss<=loss&&onTime>=slo&&r.review.pass;
        const lanes=r.review.lanes.map(l=>({key:l.key,name:l.name,ratio:l.ratio,sent:l.sent,good:l.good,p95:l.p95}));
        return {seed,sent:r.sent,failed:r.failed,open:r.open,endOpen:r.timeline[period-1].open,p95:r.p95,
          throughput:r.throughput,loss:r.loss,truncated:r.truncated||0,unclosed:r.unclosed||0,onTime,backgroundLoss,pass,failures,lanes};
      });
      const sum=k=>runs.reduce((s,r)=>s+r[k],0),max=k=>Math.max(...runs.map(r=>r[k]));
      const row={rate,sent:sum('sent'),failed:sum('failed'),open:sum('open'),endOpen:max('endOpen'),
        p95:runs.some(r=>r.p95==null)?null:max('p95'),throughput:sum('throughput')/repeats,
        loss:max('loss'),onTime:Math.min(...runs.map(r=>r.onTime)),backgroundLoss:max('backgroundLoss'),truncated:max('truncated'),unclosed:max('unclosed'),
        failures:[...new Set(runs.flatMap(r=>r.failures))],pass:runs.every(r=>r.pass),runs};
      record.push(row);report(row);seen.set(rate,row.pass);
      return row.pass;
    }
    // Very low rates may not contain even one request of a rare class.
    // Start at the chosen mixture and keep the highest actual passing probe.
    let high=Math.max(1,Math.min(Math.round(load),maxRate)),low=0;
    const first=high;
    const valid=!gates(d).length;
    if(probe(high)){
      do{
        low=high;if(high===maxRate)break;
        high=Math.min(high*2,maxRate);
      }while(probe(high));
    }else if(valid){
      while(high>1&&record.length<10){
        const next=Math.floor(high/2);
        if(probe(next)){low=next;break;}
        high=next;
      }
    }
    // An undersampled low rate can fail while larger batches are valid.
    // Do not assume monotonicity when the initial downward pass found none.
    if(!low&&valid){
      let trial=first;
      for(let i=0;i<10&&trial<maxRate;i++){
        trial=Math.min(maxRate,trial*2);
        if(probe(trial)){
          low=high=trial;
          while(high<maxRate){
            high=Math.min(maxRate,high*2);
            if(!probe(high))break;
            low=high;
          }
          break;
        }
      }
    }
    if(low)for(let n=0;n<9&&high-low>1;n++){
      const rate=Math.floor((high+low)/2);
      if(probe(rate))low=rate;else high=rate;
    }
    return {records:record,low,high,limited:low===maxRate,maxRate,settings,seeds,load,fixed,architecture:true};
  }
  Object.assign(A,{capacity,requirements,review,measure,score,assess,stage,gates,roundNames});
})();
