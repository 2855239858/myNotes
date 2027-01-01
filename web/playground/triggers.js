/* Event links observe real invocations. They never attach a callback to
 * a grading rule or add a synchronous dependency to the caller's DAG. */
(() => {
  'use strict';
  const L=globalThis.DesignLab,{assert,isSource,own}=L;
  const metrics={
    success:'调用成功（含同步下游）',failure:'调用失败',arrive:'收到请求',processed:'本地处理成功',
    read:'完成读取',write:'完成写入',scan:'完成扫描',hit:'缓存命中',miss:'缓存未命中',
    published:'消息已入队',delivered:'消费者已确认',exhausted:'消费重试耗尽',
    latency:'调用耗时 · ms',queue:'抵达时排队数',size:'输入大小 · KiB',
    occupancy:'到达时并发占用 · %',unavailable:'转为不可接收',restored:'恢复接收',
    rate:'窗口成功速率 · 次/s',errors:'窗口失败比例 · %',silent:'窗口内无成功'
  };
  const modes={each:'每次满足',once:'整轮仅一次',rising:'恢复后再触发',window:'固定窗口汇总'};
  const comparisons={gte:'≥',gt:'>',lt:'<',lte:'≤',eq:'='};
  const tests={gte:(x,y)=>x>=y,gt:(x,y)=>x>y,lt:(x,y)=>x<y,lte:(x,y)=>x<=y,eq:(x,y)=>x===y};
  const numeric=k=>['latency','queue','size','occupancy','rate','errors'].includes(k);
  const windowed=k=>['rate','errors','silent'].includes(k);
  const bounded={threshold:[0,1e9,true],afterMs:[0,600000],untilMs:[0,600000],ageMs:[0,600000],
    holdMs:[0,600000],delayMs:[0,600000],cooldownMs:[0,600000],windowMs:[10,600000],
    count:[1,1000000],copies:[0,1000],maxDepth:[1,16],maxEvents:[1,300000],
    kb:[0,1048576,true],mbps:[.1,1000000,true],windowCpu:[0,36000,true]};
  const make=(id,from,to,opts={})=>({id,from,to,label:'',enabled:true,metric:'success',mode:'each',
    compare:'gte',threshold:1,origin:'',watch:'',watchMetric:'success',watchOrigin:'',
    afterMs:0,untilMs:0,ageMs:0,holdMs:0,count:1,delayMs:0,cooldownMs:0,windowMs:1000,windowNode:'',windowCpu:0,
    copies:1,maxDepth:8,maxEvents:100000,unique:false,cancel:false,kb:0,mbps:1000,access:'',...opts});
  const clock=()=>({mode:'event',every:1,offset:0});
  function available(n,key,watch=false){
    if(watch&&(numeric(key)||windowed(key)))return false;
    if(['read','write','scan'].includes(key))return L.Arch.supportsAccess(n,key);
    if(['hit','miss'].includes(key))return L.familyOf(n)==='cache';
    if(['published','delivered','exhausted'].includes(key))return L.isBroker(n);
    if(['queue','processed','occupancy','unavailable','restored'].includes(key))return !isSource(n);
    return own(metrics,key);
  }
  function problem(e,map){
    if(!available(map.get(e.from),e.metric))return '触发方不支持「'+metrics[e.metric]+'」';
    if(e.watch&&!available(map.get(e.watch),e.watchMetric,true))return '前置组件不支持「'+metrics[e.watchMetric]+'」';
    if(e.access&&!L.Arch.supportsAccess(map.get(e.to),e.access))return '接收方不支持这项读写操作';
    return '';
  }
  function valid(raw,map,checkId){
    assert(raw&&typeof raw==='object'&&map.has(raw.from)&&map.has(raw.to),'事件线端点不存在');
    const e=make(checkId(raw.id),raw.from,raw.to);
    for(const k of Object.keys(e))if(own(raw,k)){
      const v=raw[k];
      assert(typeof v===typeof e[k],'事件参数类型不正确 · '+k);
      if(own(bounded,k)){
        const [lo,hi,decimal]=bounded[k];
        assert(Number.isFinite(v)&&v>=lo&&v<=hi&&(decimal||Number.isSafeInteger(v)),
          '事件参数 '+k+' 应为 '+lo+' 至 '+hi+(decimal?'':' 的整数'));
      }
      e[k]=v;
    }
    assert(e.label.length<=48&&own(metrics,e.metric)&&own(modes,e.mode)&&own(comparisons,e.compare),'事件名称过长或选项无效');
    assert(!e.origin||!['unavailable','restored'].includes(e.metric),'可用性事件不属于某个输入，请清空来源过滤。');
    assert(!e.watchOrigin||!['unavailable','restored'].includes(e.watchMetric),'可用性前置条件不能指定来源。');
    assert(!e.untilMs||e.untilMs>e.afterMs,'观察结束时间必须晚于起始时间，填 0 表示不限。');
    for(const k of ['origin','watchOrigin'])if(e[k])assert(map.has(e[k])&&isSource(map.get(e[k])),'事件来源须指向画布上的输入。');
    assert(!e.watch||map.has(e.watch),'请检查前置组件。');
    assert(own(metrics,e.watchMetric)&&(!e.watchOrigin||e.watch),'请先选择前置组件。');
    assert(['','read','write','scan'].includes(e.access),'未知事件操作');
    if(e.windowNode)assert(map.has(e.windowNode)&&!isSource(map.get(e.windowNode)),'请为窗口附加开销选择处理组件。');
    if(raw.readMs!=null){
      const n=map.get(e.to);
      assert(n.type==='prometheus'&&n.extraLoad?.read&&e.access==='read'&&Number.isFinite(raw.readMs)&&
        raw.readMs>=0&&raw.readMs<=3600000,'事件读取开销需要时序库的专用读取成本。');
      e.readMs=raw.readMs;
    }
    const reason=problem(e,map);
    assert(!e.enabled||!reason,'事件条件与当前技术不兼容。'+reason+'。请更换指标或组件。');
    return e;
  }
  function connect(d,e){
    const target=d.nodes.find(n=>n.id===e.to);
    if(target&&isSource(target))target.clock=clock();
    (d.triggers??=[]).push(e);
    return e;
  }
  // Each window may carry a visible frequency-sensitive cost. It applies
  // to every visit at the selected component, even without an exercise.
  const windowCost=e=>e.enabled&&e.windowNode&&(e.mode==='window'||windowed(e.metric))?e.windowCpu*1000/e.windowMs:0;
  function windowCosts(d){
    const costs=new Map();
    for(const e of d.triggers||[])if(windowCost(e)){
      const sum=(costs.get(e.windowNode)||0)+windowCost(e);
      assert(sum<=3600000,'累计窗口开销过高，请降低基准耗时或增大窗口。');
      costs.set(e.windowNode,sum);
    }
    return costs;
  }
  function extend(raw,d,checkId){
    const map=new Map(d.nodes.map(n=>[n.id,n]));
    let links=raw.triggers;
    if(!own(raw,'triggers')){
      if(!d.arch)return;
      // One-time migration for pre-editor exports only. [] is intentional.
      const spec=L.Arch.specOf(d);
      for(const n of d.nodes)if(spec.roles[n.role]?.clock?.mode==='event')n.clock=clock();
      links=d.edges.length?L.Arch.legacyTriggers(d):[];
    }
    assert(Array.isArray(links)&&links.length<=64,'最多支持 64 条事件连线');
    d.triggers=[];
    const s=d.arch&&links.length?L.Arch.specOf(d):null;
    for(const t of links){
      const e=valid(t,map,checkId);
      L.Arch.syncTrigger(d,t,e,s);
      connect(d,e);
    }
    for(const [id,cpu] of windowCosts(d)){
      const n=map.get(id);
      if(!n.extraLoad)Object.defineProperty(n,'extraLoad',{value:{cpu:0,ram:0,volume:0}});
      n.extraLoad.baseCpu=n.extraLoad.cpu;
      n.extraLoad.cpu+=cpu;
      assert(n.extraLoad.cpu<=3600000,'每次附加开销合计过高，请降低基准耗时或增大窗口。');
    }
  }
  const seconds=ms=>ms<1000?ms+' ms':+(ms/1000).toFixed(3)+' s';
  function describe(e){
    const unit={rate:' 次/s',latency:' ms',errors:'%',occupancy:'%',queue:' 个',size:' KiB'}[e.metric]||'';
    const what=metrics[e.metric].split(/[（ ·]/)[0]+(numeric(e.metric)?comparisons[e.compare]+e.threshold+unit:'');
    return [!e.enabled?'暂停':'',what,e.mode==='window'?'':modes[e.mode],e.mode==='window'||windowed(e.metric)?seconds(e.windowMs)+' 窗口':'',
      e.count>1?e.count+' 次':'',e.holdMs?'持续 '+seconds(e.holdMs):'',e.delayMs?'等待 '+seconds(e.delayMs):'',
      e.copies!==1?'×'+e.copies:''].filter(Boolean).join(' · ');
  }
  // Per-run trace metadata is deliberately non-enumerable. One windowed
  // physical operation emits at most once, even when it settles many tickets.
  function tag(trace,source,begin,parent,gates){
    Object.defineProperty(trace,'eventRoot',{value:{source,begin,depth:parent?.depth||0,
      gates,seen:new Set()}});
  }
  function batch(trace,items){
    const roots=items.map(([j])=>j.trace?.eventRoot).filter(Boolean);
    if(!roots.length)return trace;
    const first=roots.reduce((a,b)=>a.begin<b.begin?a:b);
    const value={begin:first.begin,depth:roots.reduce((a,b)=>Math.max(a,b.depth),0),gates:first.gates,
      source:roots.every(r=>r.source===roots[0].source)?roots[0].source:'',seen:new Set()};
    Object.defineProperty(trace,'eventRoot',{value});
    return trace;
  }
  function runtime(d,{at,time,stop,dispatch}){
    const byNode=new Map(),results={},counts={},coverage={},end=d.flow.seconds*1000;
    let allocation=null;
    let pending=0,total=0,last=0,gates={};
    const index=(id,fn)=>{
      if(!byNode.has(id))byNode.set(id,[]);
      byNode.get(id).push(fn);
    };
    function log(r,action,n=1){
      const row={at:time(),action,n};
      if(r.history.length<14)r.history.push(row);
      else r.history[13]=row;
    }
    function later(t,fn,after=false){
      if(t>=stop)return false;
      pending++;
      at(t,()=>{pending--;last=time();fn();},after);
      return true;
    }
    // Measure producer outcomes independently from user filters. A learner
    // cannot meet the downstream goal by sampling only a small subset.
    function signal(id,stage,trace,value=0){
      const root=trace?.eventRoot;
      if(!root)return;
      const source=root.source;
      if(stage==='success'||stage==='processed'||stage==='failure'){
        const key=id+'>'+source;
        const row=counts[key]??={success:0,processed:0,failure:0};
        row[stage]++;
      }
      if(!byNode.has(id))return;
      allocation=null;
      for(const fn of byNode.get(id))fn(stage,root,value);
      // Check cardinality at each individual occurrence, including calls
      // grouped across several links. A duplicate cannot offset a later gap.
      if(allocation)for(const [target,count] of allocation){
        const key=[id,source,stage,target].join('>');
        const proof=coverage[key]??={occurrences:0,min:count,max:count};
        proof.occurrences++;proof.min=Math.min(proof.min,count);proof.max=Math.max(proof.max,count);
      }
      allocation=null;
    }
    function complete(ticket,ok){
      const r=ticket.state;
      const key=ok?'succeeded':'failed';
      r[key]++;
      if(ok)r.firstSuccess??=time();
      log(r,ok?'确认':'失败');
    }
    for(const e of d.triggers){
      const r=results[e.id]={observed:0,matched:0,fired:0,planned:0,dispatched:0,succeeded:0,failed:0,
        suppressed:0,blocked:0,cancelled:0,limited:0,expired:0,unclosed:0,history:[],enabled:e.enabled};
      if(!e.enabled)continue;
      let gateAt=null,since=null,consecutive=0,lastFire=-Infinity,latched=false,generation=0;
      const within=root=>root.begin>=e.afterMs&&(!e.untilMs||root.begin<e.untilMs);
      const gateValid=(t,observed=gates)=>!e.watch||own(observed,e.id)&&t>=observed[e.id]&&(!e.ageMs||t-observed[e.id]<=e.ageMs);
      if(e.watch)index(e.watch,(stage,root)=>{
        if(stage!==e.watchMetric||e.watchOrigin&&root.source!==e.watchOrigin||!within(root))return;
        if(gateAt==null){r.firstGate=time();log(r,'前置成立');}
        gateAt=time();
        // Snapshot evidence at dispatch, not completion. Later writes must
        // neither invalidate a prior sample nor retroactively qualify a read.
        if(e.ageMs||!own(gates,e.id))gates={...gates,[e.id]:gateAt};
      });
      function reset(){
        if(since!=null)log(r,'条件中断');
        since=null;consecutive=0;latched=false;generation++;
      }
      function evaluate(ok,stamp,depth,weight=1){
        if(!ok){reset();return;}
        if(since==null){
          since=stamp;
          r.firstMatch??=time();r.firstEvaluation??=stamp;
          log(r,'开始满足');
        }
        consecutive+=weight;
        if(consecutive<e.count||stamp-since+1e-8<e.holdMs)return;
        if(e.mode==='once'&&r.fired||e.mode==='rising'&&latched||time()-lastFire<e.cooldownMs){
          r.suppressed++;return;
        }
        if(depth>=e.maxDepth){r.limited+=e.copies;return;}
        const copies=Math.min(e.copies,e.maxEvents-r.planned,300000-total);
        r.limited+=e.copies-copies;
        if(!copies&&e.copies)return;
        latched=true;lastFire=time();r.fired++;r.firstFire??=time();
        log(r,'触发',copies);
        r.planned+=copies;total+=copies;
        if(!grouped&&copies){
          allocation??=new Map();
          allocation.set(e.to,(allocation.get(e.to)||0)+copies);
        }
        if(!copies)return;
        const when=time()+e.delayMs,token=generation;
        const sent=later(when,()=>{
          if(e.cancel&&(token!==generation||!gateValid(when)||e.untilMs&&when>=e.untilMs)){
            r.cancelled+=copies;log(r,'等待中恢复',copies);return;
          }
          r.dispatched+=copies;r.firstDispatch??=time();log(r,'派发',copies);
          for(let i=0;i<copies;i++)dispatch({state:r,edge:e,depth:depth+1});
        },true);
        if(!sent){r.expired+=copies;log(r,'超出排空',copies);}
      }
      const buckets=new Map();
      const grouped=e.mode==='window'||windowed(e.metric);
      function bucket(start){
        if(buckets.has(start))return buckets.get(start);
        const b={n:0,success:0,depth:0};
        buckets.set(start,b);
        const finish=start+e.windowMs;
        if(!later(finish,()=>{
          buckets.delete(start);
          if(!gateValid(finish)||finish<=e.afterMs||e.untilMs&&start>=e.untilMs)return reset();
          let ok=b.n>=e.count;
          if(windowed(e.metric)){
            const value=e.metric==='errors'?(b.n-b.success)*100/Math.max(1,b.n):b.success*1000/e.windowMs;
            ok=e.metric==='silent'?!b.success:(e.metric==='rate'||b.n>0)&&tests[e.compare](value,e.threshold);
            r.lastValue=e.metric==='silent'?b.success:e.metric==='errors'&&!b.n?null:value;
            if(ok)r.matched++;
          }else r.lastValue=b.n;
          if(ok)log(r,'窗口满足',b.n);
          evaluate(ok,finish,b.depth,windowed(e.metric)?1:b.n);
          consecutive=windowed(e.metric)?consecutive:0;
        })){
          // A not-yet-closed window is one unknown observation, not a
          // dropped notification for each arrival inside it.
          r.unclosed++;b.expired=true;
        }
        return b;
      }
      // Empty time windows matter for silence, rates and sustained rules.
      // Create one timer at a time, never an array proportional to traffic.
      if(grouped&&(windowed(e.metric)||e.holdMs||e.mode==='rising'||e.cancel)){
        const clock=start=>{
          if(start>=end||start+e.windowMs>=stop)return;
          bucket(start);
          at(start+e.windowMs,()=>clock(start+e.windowMs));
        };
        clock(0);
      }
      index(e.from,(stage,root,value)=>{
        if(e.origin&&root.source!==e.origin)return;
        const response=stage==='success'||stage==='failure';
        const eligible=windowed(e.metric)||['success','failure','latency'].includes(e.metric)?response:
          ['queue','size','occupancy'].includes(e.metric)?stage===e.metric:
          ['unavailable','restored'].includes(e.metric)?stage==='unavailable'||stage==='restored':
          ['hit','miss'].includes(e.metric)?stage==='hit'||stage==='miss':
          ['delivered','exhausted'].includes(e.metric)?stage==='delivered'||stage==='exhausted':stage===e.metric;
        if(!eligible)return;
        r.observed++;
        if(!within(root)||!gateValid(root.begin,root.gates)){
          r.blocked++;
          if((e.untilMs&&root.begin>=e.untilMs)||(gateAt!=null&&e.ageMs&&root.begin>gateAt+e.ageMs))reset();
          return;
        }
        if(windowed(e.metric)){
          const b=bucket(Math.floor(time()/e.windowMs)*e.windowMs);
          if(b.expired)return;
          b.n++;b.success+=+(stage==='success');b.depth=Math.max(b.depth,root.depth);return;
        }
        const ok=numeric(e.metric)?tests[e.compare](value,e.threshold):stage===e.metric;
        if(numeric(e.metric))r.lastValue=value;
        if(!ok){if(!grouped)reset();return;}
        if(e.unique){
          if(root.seen.has(e.id)){r.suppressed++;return;}
          root.seen.add(e.id);
        }
        r.matched++;
        if(grouped){
          const b=bucket(Math.floor(time()/e.windowMs)*e.windowMs);
          if(b.expired)return;
          b.n++;b.depth=Math.max(b.depth,root.depth);
        }else evaluate(true,e.holdMs?root.begin:time(),root.depth);
      });
    }
    function report(){
      for(const r of Object.values(results)){
        r.open=r.dispatched-r.succeeded-r.failed;
        r.unfinished=r.open+r.limited+r.expired;
      }
      const truncated=Object.values(results).reduce((a,r)=>a+r.limited+r.expired,0);
      const unclosed=Object.values(results).reduce((a,r)=>a+r.unclosed,0);
      return {events:results,observations:counts,coverage,truncated,unclosed};
    }
    return {signal,complete,report,get gates(){return gates;},get pending(){return pending;},get last(){return last;}};
  }
  L.Events={make,clock,connect,extend,metrics,modes,comparisons,numeric,windowed,bounded,
    available,problem,describe,seconds,windowCost,windowCosts,tag,batch,runtime};
})();
