/* Turn a check into evidence and addresses in the current design. This is a
 * read-only projection: no new samples, no changes to the simulation plan.
 * Never match a translated message, user-supplied label or node position. */
(() => {
  'use strict';
  const L=globalThis.DesignLab;
  const fmt=(v,d=3)=>v>0&&v<10**-d?'<'+10**-d:v.toLocaleString('en-US',{maximumFractionDigits:d});
  // Increase precision only near a boundary. Independent rounding can
  // otherwise turn a real comparison into "0.001 > 0.001".
  function compareValues(left,right,digits=3){
    for(let d=digits;d<=12;d++){
      const pair=[left,right].map(v=>fmt(v,d));
      if(pair[0]!==pair[1]&&pair.every(s=>!s.startsWith('<')))return pair;
    }
    return [String(left),String(right)];
  }
  function diagnosticName(d,item){
    if(!item)return '';
    const same=other=>other.id!==item.id&&other.name===item.name;
    return d.nodes.some(same)||d.hosts?.some(same)?item.name+'（'+item.id+'）':item.name;
  }
  const distinct=items=>[...new Set(items)];
  const resourceMap={oom:'ram',storage:'disk',files:'fd',cpu:'cpu',io:'io',ram:'ram',disk:'disk',fd:'fd',nic:'nic'};
  const meterNames={ram:'内存',disk:'磁盘空间',fd:'文件句柄',nic:'网卡',cpu:'CPU',io:'磁盘 I/O'};
  const memoryKeys={
    mysql:'bufferMB',postgres:'bufferMB',mongo:'bufferMB',objectdb:'bufferMB resultMB',
    sqlite:'rows rowBytes pageMB',cassandra:'heap',socket:'idle socketKB',lambda:'initMB',kafka:'heap',
    flink:'taskMB stateMB',spark:'heap cacheMB',rabbit:'walMB',elastic:'heap',vector:'vectors dims graphM',
    redis:'dataset quota',memcached:'dataset quota',zset:'members memberBytes',postgis:'spatial indexMB',osrm:'graphMB',prometheus:'series seriesKB'
  };
  function diagnose(d,a,r) {
    const report=L.inspect(d,a,r),{g}=report;
    const {machines,nodes,groups}=a.plan,lookup=new Map(d.nodes.map(n=>[n.id,n]));
    const edges=new Map(d.edges.map(e=>[e.id,e]));
    const runtime=new Map((r?.resources.hosts||[]).map(m=>[m.id,m]));
    const items=report.issues.filter(v=>v.code!=='keda');
    // Keep all structural failures, even when only the first one can be
    // displayed by the simulator. Duplicate component names are legal.
    const invalid=L.preflight(d,({code,message,nodes,edges})=>{
      items.push({level:'bad',code:'graph.'+code,blocking:true,id:nodes[0],nodes,edges,
        title:({source:'缺少流量源',output:'缺少下游',weight:'分流权重全为零',detached:'没有输入路径',keda:'找不到队列指标'})[code],detail:message});
    });
    // An unmatched condition is often intentional. Only flag broken
    // connections, incompatible observations or actual simulation limits.
    for(const e of d.triggers||[]){
      const event=r?.events?.[e.id],problem=L.Events.problem(e,lookup);
      function warn(code,title,detail,keys){
        items.push({id:e.id,edges:[e.id],nodes:[e.to],level:'risk',code:'event.'+code,
          title,detail,eventFields:keys});
      }
      if(problem)warn('compat','事件线已暂停',problem+'。改用可观察的指标后再启用。',
        [e.watch&&!L.Events.available(lookup.get(e.watch),e.watchMetric,true)?'watchMetric':
          !L.Events.available(lookup.get(e.from),e.metric)?'metric':'access','enabled']);
      else if(event?.limited)warn('limit','派发达到保护限额',event.limited+' 次派发被限制。先检查是否意外形成反馈，再检查派发数和最大代数。',['copies','maxDepth','maxEvents']);
      else if(event?.expired)warn('expired','等待超出观察时间',event.expired+' 次派发仍在等待。缩短分组等待或延长排空时间。',['delayMs','drain']);
      else if(event?.unclosed)warn('window','窗口未结束','观察期结束时仍有 '+event.unclosed+' 个窗口未结算。',['windowMs','drain']);
    }
    for(const n of d.nodes)if(n.clock?.mode==='event'&&!d.triggers?.some(e=>e.to===n.id))
      items.push({id:n.id,code:'event.detached',level:'risk',title:'没有事件来源',detail:'此输入只等待事件。用「事件」从触发方接入，或切换到独立时钟。',eventFields:['clock']});
    const b=a.bottleneck;
    if(!invalid.length&&b&&a.peak>b.cap&&b.cap>0)items.push({
      code:'bound',level:'risk',id:b.id,host:b.host,title:b.kind+' 限制了稳态吞吐',
      detail:'按当前访问比例估算。短峰可由队列吸收，是否发生拒绝还要看持续时间和实际等待。'});
    for(const [i,v] of report.scores.entries())if(!v.pass&&v.value!=null){
      const key=['p95','success','slo'][i];
      const [actual,target]=compareValues(v.value,v.target,2);
      items.push({code:'goal.'+key,level:'bad',title:v.name+' 未达到目标',
        evidence:actual+' '+v.unit+(v.dir==='le'?' > ':' < ')+target+' '+v.unit,
        detail:['仅统计成功请求的端到端耗时。结合排队与瓶颈数据检查慢请求。',
          '发出 '+fmt(r.sent)+' 次，失败 '+fmt(r.failed)+' 次，未完成 '+fmt(r.open)+' 次。',
          '发出的 '+fmt(r.sent)+' 次中有 '+fmt(r.timely)+' 次在 '+fmt(g.p95)+' ms 内成功。'][i]});
    }
    // Static limits remain useful before any traffic can run. A single host
    // may violate more than one limit; do not lose the second violation when
    // the runtime stops at the first failed reservation.
    const covered=new Set();
    for(const item of items)if(item.units)for(const unit of item.units)covered.add(unit+'/'+item.code);
    const staticIssues=new Map();
    for(const m of machines.values()){
      for(const [key,need,limit] of [['oom',m.ram,m.spec.ram],['storage',m.vol,m.spec.storage*1024],['files',m.fd,m.spec.files]]){
        const code='machine.'+key;
        if(need<=limit||covered.has(m.id+'/'+code))continue;
        const id=m.members[0]?.id,group=(m.group||id)+'/'+code;
        const sample={level:'bad',code,id,host:m.id,title:meterNames[resourceMap[key]]+'不足',
          detail:'启动需求超过单机上限，此机上的实例无法上线。'};
        if(!staticIssues.has(group))staticIssues.set(group,{...sample,units:[],samples:[]});
        const groupIssue=staticIssues.get(group);
        groupIssue.units.push(m.id);groupIssue.samples.push(sample);
        if(!groupIssue.demand||need>groupIssue.demand)Object.assign(groupIssue,{id,host:m.id,demand:need});
      }
    }
    items.push(...staticIssues.values());
    const rank=v=>v.blocking?0:v.level==='info'?7:v.code.startsWith('goal.')?6:
      v.code.startsWith('machine.')&&v.level==='bad'?1:
      v.code.startsWith('fault.')||v.code==='network'?4:v.level==='bad'?2:
      ['pods','bound','period','spill','cache'].includes(v.code)?3:5;
    items.sort((x,y)=>rank(x)-rank(y));
    const byNode=new Map(),byEdge=new Map(),byHost=new Map(),byUnit=new Map(),byMetric=new Map();
    const push=(map,k,v)=>{if(!map.has(k))map.set(k,[]);map.get(k).push(v);};
    // Fleet cards use the worst observed machine. The unit selector has its
    // own observations and precise addresses, even within a homogeneous pool.
    const samples=items.flatMap(v=>v.samples?.length>1?v.samples:[]);
    const unitOnly=new Set(samples);
    for(const v of [...items,...samples]){
      const {id,code}=v,n=lookup.get(id),c=nodes.get(id),t=c?.t,h=c?.h,p=n?.p;
      const targets=v.targets=[],nodeIds=new Set(v.nodes||[]),edgeIds=new Set(v.edges||[]),hostIds=new Set();
      const units=v.host?[v.host]:[];
      if(!v.host&&n)nodeIds.add(id);
      if(edges.has(id))edgeIds.add(id);
      for(const unit of units){
        const m=machines.get(unit);
        if(!m)continue;
        if(m.group)hostIds.add(m.group);
        const actor=runtime.get(unit)?.denied?.[code.split('.')[1]]?.node;
        if(actor&&L.pod(m.kind)&&code==='machine.oom')nodeIds.add(actor);
        else for(const member of m.members)nodeIds.add(member.id);
      }
      function target(scope,owner,key){
        if(!targets.some(x=>x.scope===scope&&x.owner===owner&&x.key===key))targets.push({scope,owner,key});
      }
      function part(keys,owner=id) {
        const node=lookup.get(owner),cfg=nodes.get(owner);
        if(!node)return;
        for(const key of keys.split(' ')){
          if(!key||key==='copies'&&cfg.dynamic||key==='lanes'&&(cfg.type==='lambda'||['redis','snowflake','zset'].includes(node.type))||
            key==='rowBytes'&&node.type==='dynamo'||key==='hot'&&node.type==='sqlite')continue;
          if(key==='type'&&!cfg.source)target('part',owner,key);
          else if(L.own(cfg.t,key))target('tune',owner,key);
          else if(L.own(node.p,key))target('part',owner,key);
        }
      }
      function env(keys,host=h){
        if(!host)return;
        hostIds.add(host.id);
        for(const key of keys.split(' '))if(key&&L.own(host,key))target('host',host.id,key);
      }
      const goal=k=>target('goal','',k);
      const flow=k=>target('flow','flow',k);
      function link(e,key){
        edgeIds.add(e.id);target('edge',e.id,key);
      }
      function location(owner=id){
        const cfg=nodes.get(owner);
        if(cfg&&!cfg.source&&!cfg.managed)target('place',owner,'place');
      }
      function memory(owner,working=false){
        const node=lookup.get(owner),cfg=nodes.get(owner);
        if(!node)return;
        const keys=memoryKeys[node.type]||'';
        if(working)part('workKB batchKB workMB aggregateMB',owner);
        if(node.type!=='rabbit'||cfg.t.queueType==='quorum')part(keys,owner);
        part('rss',owner);
      }
      function processing(owner){
        const node=lookup.get(owner),params=node.p;
        if(L.familyOf(node)!=='db')return part(({osrm:'ms origins destinations pairUs',postgis:'ms spatial radius density distanceUs',
          smtp:'ms perDomain domains replyMs setupMs reuseMail',prometheus:'ms samples sampleUs',zset:'ms command members returned stepUs'})[node.type]||'ms',owner);
        if(params.write)part('writeMs',owner);
        if(params.write+params.scan<100||params.scan&&!params.scanMs)part('ms',owner);
        if(params.scan&&params.scanMs)part('scanMs',owner);
      }
      function capacity(m,resource,actor,container=false,working=false){
        if(!m)return;
        const host=groups.get(m.group),dynamic=host&&host.kind!=='server';
        if(host){
          const instance=dynamic&&(container||!L.metal(host.kind));
          const fields={ram:instance?'podRAM':host.reserve?'ram reserve':'ram',
            cpu:instance?(host.kind==='lambda'?'podRAM':'podCPU'):'cores',
            disk:'storage',io:'diskMB iops',fd:'files',nic:'nic'};
          if(!instance||['ram','cpu'].includes(resource))env(fields[resource],host);
          if(resource==='disk'&&host.kind==='run')env('podRAM',host);
        }
        // Only attach per-instance costs to the requesting workload, or to
        // actual residents. A full shared meter doesn't identify a culprit.
        const residents=distinct(m.members.map(x=>x.id));
        const owners=actor?[actor]:residents.length===1||resource==='ram'||resource==='disk'?residents:[];
        for(const owner of owners){
          const node=lookup.get(owner);
          if(resource==='ram')memory(owner,working);
          if(resource==='disk')part('volume rows rowBytes retention sortMB stateMB',owner);
          if(resource==='fd')part('idle lanes',owner);
          if(resource==='cpu'&&!host){part('cpuPct',owner);processing(owner);}
          if(resource==='io'&&!host){
            if(node.p.scan)part('scan',owner);
            part('readMB',owner);
            for(const k of ['ioOps','ioKiB'])if(nodes.get(owner).t[k])part(k,owner);
          }
          if(resource==='nic'&&!host)location(owner);
        }
        if(!targets.length)location(residents[0]);
      }
      function machineProblem(m,key,attempt){
        if(!m)return;
        const live=runtime.get(m.id),denied=attempt||live?.denied?.[key],spec=m.spec;
        const resource=resourceMap[key];
        const container=key==='oom'&&!['server','private'].includes(m.kind);
        if(resource){
          v.meter=resource;
          capacity(m,resource,denied?.node,container,denied&&!denied.startup);
        }
        if(['oom','files','storage'].includes(key)){
          const amount=denied?.requested??(key==='oom'?m.ram:key==='files'?m.fd:m.vol);
          const limit=key==='oom'?(container?spec.podRAM:spec.ram):key==='files'?spec.files:spec.storage*1024;
          const unit=key==='files'?' 个':' MiB',name=container?'单实例内存':meterNames[resource];
          const active=denied&&!denied.startup;
          if(amount>limit){
            const [need,available]=compareValues(amount,limit,5);
            v.evidence=name+(active?'申请峰值 ':'启动需求 ')+need+' / '+available+unit+
              (active?'，当时还差 ':'，缺 ')+fmt(amount-limit,5)+unit;
          }
          if(live?.oom&&code==='machine.oom')v.evidence=(v.evidence||name+'超限')+' · OOM '+fmt(live.oom)+' 次';
          if(active)v.detail+=' 差额只对应最大一次被拒申请，整轮所需容量还取决于后续负载。';
        }else if(key==='impact'){
          if(spec.down)env('down at',spec);
          if(live?.oom)capacity(m,'ram',live.denied?.oom?.node);
          for(const owner of nodeIds)location(owner);
          v.evidence=[...nodeIds].map(owner=>diagnosticName(d,lookup.get(owner))).join('、')+' 同机';
        }else if(live){
          const p=live.peak;
          const measures={cpu:fmt(spec.cores)+' 核',io:fmt(spec.diskMB)+' MiB/s · '+fmt(spec.iops)+' IOPS',
            ram:fmt(p.mem)+' / '+fmt(spec.ram)+' MiB',disk:fmt(p.volume)+' / '+fmt(spec.storage*1024)+' MiB',
            fd:fmt(p.files)+' / '+fmt(spec.files)+' 个',nic:(p.rx>=p.tx?'接收':'发送')+' · '+fmt(spec.nic)+' Mbit/s'};
          v.evidence=measures[key]+' · 提醒线 90%';
        }
      }
      function pool(){
        const cpu=Math.floor((h.cores+1e-8)/h.podCPU),ram=Math.floor((h.ram-h.reserve)/h.podRAM);
        if(c.slots.some(slot=>slot.ram>h.podRAM)){
          env('podRAM');memory(id);
          v.evidence='每实例常驻 '+fmt(c.slots[0].ram)+' MiB > 额度 '+fmt(h.podRAM)+' MiB';
          return;
        }
        const scheduled=c.slots.filter(slot=>slot.host);
        let otherLimit='';
        if(scheduled.length>c.fit){
          // Same packing order as plan(): additional candidates share the
          // residual disk / descriptors after all resident allocations.
          const extras=new Map();
          for(const slot of scheduled){
            const m=machines.get(slot.host),used=extras.get(m.id)||{vol:m.vol,fd:m.fd};
            let failure=L.slotFailure(c,m,slot);
            if(!failure&&!slot.initial){
              if(used.vol+slot.vol>m.spec.storage*1024)failure='storage';
              if(used.fd+slot.fd>m.spec.files)failure='files';
              if(!failure){used.vol+=slot.vol;used.fd+=slot.fd;extras.set(m.id,used);}
            }
            if(failure==='storage'||failure==='files'){
              env(failure);part(failure==='files'?'idle':'volume');
              const files=failure==='files',need=files?used.fd+slot.fd:used.vol+slot.vol;
              otherLimit='放入第 '+(slot.index+1)+' 个 Pod 后，'+m.label+' 累计需要 '+(files?fmt(need)+' 个句柄 > '+fmt(m.spec.files):
                fmt(need)+' MiB 磁盘 > '+fmt(m.spec.storage*1024)+' MiB');
              v.evidence=otherLimit;
              break;
            }
          }
          if(targets.length&&scheduled.length===c.max)return;
        }
        const cpuBound=cpu<=ram,ramBound=ram<=cpu;
        if(cpuBound)env('cores podCPU');
        if(ramBound)env('ram podRAM'+(h.reserve?' reserve':''));
        env('units max'+(c.fit<c.initial?' min':''));
        const limit=Math.min(cpu,ram),other=limit*h.units-scheduled.length;
        v.evidence=(cpuBound?'每台 '+fmt(h.cores)+' 核 ÷ 每个 Pod '+fmt(h.podCPU)+' 核':'每台可用 '+fmt(h.ram-h.reserve)+' MiB ÷ 每个 Pod '+fmt(h.podRAM)+' MiB')+
          '，每台可排 '+limit+' 个，'+h.units+' 台共 '+limit*h.units+' 个'+(other>0?'，其他工作负载预留 '+other+' 个':'')+
          (otherLimit?'。'+otherLimit:'');
      }
      function quota(){
        if(c.type==='lambda')env('max');
        else part(({snowflake:'bits batch copies',dynamo:'keys itemKB consistency',sqs:'mode',pubsub:'ordered',cdn:'rate',s3:'quota prefixes'})[n.type]||'clients');
      }
      function payload(){
        const size=a.stat.get(id).kb;
        if(n.type==='dynamo'){
          part('itemKB');v.evidence='单项 '+fmt(t.itemKB)+' KiB，限制 400 KiB';return;
        }
        const limit=({sqs:1024,pubsub:1e7/1024})[n.type]||(c.type==='lambda'?6144:t.bodyKB);
        if(t.bodyKB)part('bodyKB');
        const inputs=d.edges.filter(e=>e.to===id);
        const rejected=code==='fault.payload'?inputs.filter(e=>r.links[e.id].rejectedKB>0):[];
        const large=inputs.filter(e=>a.links.get(e.id).ratio&&a.links.get(e.id).kb>limit)
          .sort((x,y)=>a.links.get(y.id).kb-a.links.get(x.id).kb);
        for(const e of rejected.length?rejected:large){
          link(e,'kb');
          if(!e.kb)part('kb records meta header',e.from);
        }
        if(!targets.length)for(const e of d.edges.filter(e=>e.to===id))link(e,'kb');
        const edge=rejected.sort((x,y)=>r.links[y.id].rejectedKB-r.links[x.id].rejectedKB)[0];
        const source=edge||large[0];
        const [actual,cap]=compareValues(edge?r.links[edge.id].rejectedKB:source?a.links.get(source.id).kb:size,limit);
        v.evidence=(source?diagnosticName(d,lookup.get(source.from))+(edge?' · 被拒单条最大 ':' · 链路平均 '):'平均 ')+
          actual+' KiB，限制 '+cap+' KiB';
      }
      function slotProblem(owner){
        const cfg=nodes.get(owner);
        if(!cfg?.dynamic)return false;
        for(const slot of cfg.slots){
          const m=machines.get(slot.host);
          if(!m)continue;
          const reason=L.slotFailure(cfg,m,slot);
          if(!reason)continue;
          const requested=reason==='oom'?slot.ram:reason==='storage'?m.vol+slot.vol:m.fd+slot.fd;
          machineProblem(m,reason,{node:owner,requested,startup:true});
          return true;
        }
        if(L.pod(cfg.type)&&cfg.fit<cfg.initial&&owner===id){pool();return true;}
        return false;
      }
      function outage(owner){
        const cfg=nodes.get(owner),node=lookup.get(owner);
        if(!cfg)return;
        if(slotProblem(owner))return;
        const local=r?.resources.workloads[owner]?.denied;
        if(local)for(const [reason,attempt] of Object.entries(local))
          machineProblem(machines.get(attempt.host),reason,attempt);
        if(node.p.fault!=='off'&&node.p.fault)part('fault at down',owner);
        for(const machine of cfg.hosts){
          const m=machines.get(machine),s=runtime.get(machine),h=groups.get(m.group);
          if(h?.down&&s?.crashes)env('down at',h);
          if(s?.oom&&!cfg.dynamic&&!local?.oom)capacity(m,'ram',s.denied.oom?.node);
          if(s?.blocked&&s.errors.files)capacity(m,'fd');
          if(s?.blocked&&s.errors.storage)capacity(m,'disk');
        }
        if(!targets.length&&cfg.dynamic)env('min boot',cfg.h);
      }
      if(v.eventFields){
        for(const key of v.eventFields)if(key==='drain')target('flow','flow','drain');
        else if(n)target('part',id,key);else target('edge',id,key);
      }
      else if(code.startsWith('machine.'))machineProblem(machines.get(v.host),code.slice(8));
      else if(code.startsWith('goal.')){
        const key=code.slice(5);goal(key);
        if(key==='slo')goal('p95');
        push(byMetric,key,v);
      }else switch(code){
        case 'graph.source':target('palette','','source');break;
        case 'graph.detached':for(const owner of nodeIds)target('input',owner,'input');break;
        case 'graph.output':target('output',id,'output');break;
        case 'graph.weight':
          for(const edge of edgeIds)link(edges.get(edge),'weight');
          target('part',id,'policy');break;
        case 'graph.keda':location();target('input',id,'input');break;
        case 'rss':part('rss');break;
        case 'isolated':case 'shared':
          if(c.dynamic)env('units min'+(h.max<2?' max':''));
          else{
            if(p.copies>1)for(const owner of n.on||[])env('units',groups.get(owner));
            part('copies');
          }
          location();if(g.isolate)goal('isolate');break;
        case 'pods':pool();break;
        case 'startup':{
          if(slotProblem(id))break;
          // A later allocation failure on a healthy sibling cannot explain
          // the replicas that were excluded by the static placement plan.
          const unavailable=c.slots.find(slot=>!c.usable.includes(slot));
          const m=machines.get(unavailable?.host);
          if(m){
            const key=m.ram>m.spec.ram?'oom':m.vol>m.spec.storage*1024?'storage':'files';
            const requested=key==='oom'?m.ram:key==='storage'?m.vol:m.fd;
            machineProblem(m,key,{requested,startup:true});
            v.evidence=m.label+' · '+v.evidence;
          }
          location();break;
        }
        case 'container':env('podRAM');memory(id);
          v.evidence='单实例常驻 '+fmt(c.slots[0].ram)+' MiB > 上限 '+fmt(h.podRAM)+' MiB';break;
        case 'period':env('period');flow(d.flow.mode==='trace'?'trace':'seconds');
          v.evidence='每 '+h.period+' 秒采样，输入持续 '+d.flow.seconds+' 秒';break;
        case 'concurrency':part('lanes');env('concurrency');break;
        case 'scale':
          if(L.pod(c.type)&&c.fit<c.max)pool();
          else if(c.dynamic)env('boot min'+(L.pod(c.type)?' period':''));
          else outage(id);
          break;
        case 'cold':env('min boot');break;
        case 'lanes':part('lanes clients threads pool');break;
        case 'payload':case 'fault.payload':payload();break;
        case 'copies':{
          const reasons=[];
          if(t.voters>c.max){
            part('voters copies');reasons.push('副本 '+t.voters+' > 实例 '+c.max);
          }
          if(n.type==='kafka'&&t.minISR>t.voters&&t.acks==='all'){
            part('minISR voters acks');reasons.push('最小同步副本 '+t.minISR+' > 复制因子 '+t.voters);
          }
          v.evidence=reasons.join(' · ');break;
        }
        case 'rabbit':part('copies queueType');v.evidence='当前 '+p.copies+' 个成员，建议至少 3 个';break;
        case 'deny':part('quota dataset policy');v.evidence='工作集 '+fmt(t.dataset)+' MiB > 上限 '+fmt(t.quota)+' MiB';break;
        case 'cache':
          part(n.type==='cdn'?'bypass hit':n.type==='memcached'&&t.maxItem&&(p.kb||a.stat.get(id).kb)>t.maxItem?
            'maxItem kb hit':'quota dataset hit');
          v.evidence='设定 '+fmt(p.hit)+'%，有效 '+fmt(L.hitRate(n,t,a.stat.get(id).kb))+'%';break;
        case 'pages':part('heap voters');
          for(const unit of v.lowHosts)env('ram',groups.get(machines.get(unit).group));
          break;
        case 'prefix':part('prefixes action');
          v.evidence=fmt(a.peak*a.stat.get(id).ratio)+' / '+fmt((t.action==='get'?11000:3500)*t.prefixes)+' RPS（参考值）';break;
        case 'spill':part('workMB sortMB scan');
          v.evidence='每次排序 '+fmt(t.sortMB)+' MiB > work_mem '+fmt(t.workMB)+' MiB';break;
        case 'replication':part('copies');break;
        case 'intersection':part('readCL writeCL voters');if(g.strong)goal('strong');
          v.evidence='R + W = '+L.required(n,t,'read')+' + '+L.required(n,t,'write')+' ≤ RF '+t.voters;break;
        case 'strong':part('consistency');goal('strong');break;
        case 'mongo':part('type');goal('strong');break;
        case 'readBudget':part('rows itemKB keys consistency');
          v.evidence='扫描 '+fmt(L.dynUnits(n,t,'scan'))+' > 单秒 '+fmt(3000*t.keys)+' 读单位';break;
        case 'flush':part('flush write');if(g.durable)goal('durable');break;
        case 'durable':
          part(n.type==='sqlite'?'type':'copies voters acks minISR queueType majority');
          if(n.type!=='sqlite'){
            location();
            v.evidence=fmt(c.fit)+' 个可启动实例 · '+new Set(c.usable.map(v=>v.host)).size+' 台主机'+(t.voters?' · '+t.voters+' 个副本':'');
          }
          goal('durable');break;
        case 'ordered':case 'route':part('mode ordered consumers');goal('ordered');break;
        case 'fault.full':part('queue');v.evidence='峰值等待 '+fmt(r.nodes[id].peakWait)+' 条，上限 '+fmt(p.queue)+' 条';
          v.detail='等待队列拒绝了新调用。检查处理速度和到达峰值，增大队列可能延长等待。次数含重试。';break;
        case 'fault.overflow':part('buffer consumers prefetch partitions');
          v.evidence='未确认峰值 '+fmt(r.nodes[id].peakBuffer)+' / '+fmt(p.buffer)+' 条';break;
        case 'fault.down':case 'fault.host':case 'fault.crash':
          outage(id);if(!targets.length)location();break;
        case 'fault.error':part('error');break;
        case 'shards':part('policy routing');break;
        case 'idSpace':part('bits copies');break;
        case 'idBatch':part('bits batch');break;
        case 'fault.limit':part(t.algorithm==='bucket'?'limit burst':'limit');v.evidence='每秒放行 '+fmt(p.limit)+' 次'+(t.algorithm==='bucket'?'，桶容量 '+fmt(t.burst):'');break;
        case 'fault.quota':quota();break;
        case 'quorum':case 'fault.quorum':
          part('voters minISR queueType copies readCL writeCL');location();break;
        case 'fault.watermark':part('watermark');break;
        case 'fault.timeout':env('timeout');part('ms');v.evidence='同步调用时限 '+fmt(h.timeout)+' 秒';break;
        case 'fault.oom':case 'fault.files':case 'fault.storage':{
          const key=code.slice(6);
          const attempt=r.resources.workloads[id].denied[key];
          const m=attempt?.host||c.hosts.find(x=>runtime.get(x)?.errors[key]&&!c.dynamic);
          if(m)machineProblem(machines.get(m),key,attempt);
          else if(key==='oom')memory(id,true);else part(key==='files'?'idle lanes':'volume');
          break;
        }
        case 'backlog':part('consumers retries');flow('drain');break;
        case 'network':{
          const e=edges.get(id);outage(e.from);outage(e.to);
          if(!targets.length){location(e.from);location(e.to);}
          break;
        }
        case 'budget':{
          goal('budget');
          for(const group of groups.values()){
            if(!L.metal(group.kind)||!(group.rate||g.hourly))continue;
            env('units',group);
            if(group.rate)env('rate',group);else goal('hourly');
          }
          for(const cfg of nodes.values()){
            if(cfg.type==='private'&&g.hourly){goal('hourly');part('copies',cfg.id);}
            if(!['lambda','run'].includes(cfg.type))continue;
            if(cfg.h.rate&&r.resources.workloads[cfg.id].liveMs)env('rate',cfg.h);
            if(cfg.h.perCall&&r.nodes[cfg.id].started)env('perCall',cfg.h);
          }
          const [cost,limit]=compareValues(report.amounts.amount,g.budget,6);
          v.evidence='已知费用 ¥'+cost+' > ¥'+limit;push(byMetric,'budget',v);break;
        }
        case 'bound':{
          const [peak,cap]=compareValues(a.peak,b.cap,1);
          v.evidence='输入峰值 '+peak+' > 稳态上限 '+cap+' RPS';
          push(byMetric,'capacity',v);
          if(b.host){
            const resource=({'共享 CPU':'cpu','共享磁盘':'io','共享网卡':'nic'})[b.kind];
            if(resource)capacity(machines.get(b.host),resource);
          } else if(edges.has(id)){link(edges.get(id),'mbps');link(edges.get(id),'kb');}
          else if(b.kind==='入口限速')part('limit');
          else if(b.kind==='读写带宽')part(p.scan?'scan readMB rows rowBytes':'readMB rows rowBytes');
          else if(b.kind==='热点写入')part('hot write writeMs');
          else if(b.kind==='分区消费'||b.kind==='确认窗口')part('partitions consumers prefetch buffer');
          else if(b.kind==='容器 CPU')env(h.kind==='lambda'?'podRAM max':'podCPU max');
          else if(b.kind==='函数请求率')env('max');
          else if(b.kind==='服务配额')quota();
          else {part('lanes copies');processing(id);if(c.dynamic)env('max');}
          if(d.flow.mode==='trace')flow('trace');
          else if(d.flow.mode!=='steady')flow('factor');
          break;
        }
      }
      if(!targets.length&&n)part(L.isSource(n)?'rps':'type');
      for(const ref of targets){
        if(['tune','part','place'].includes(ref.scope))nodeIds.add(ref.owner);
      }
      if(v.samples?.length>1)v.detail+=' 显示组内代表主机，其他机器的数值见单机明细。';
      if(v.host&&!(v.samples?.length>1))push(byUnit,v.host,v);
      if(unitOnly.has(v))continue;
      for(const owner of nodeIds){
        push(byNode,owner,v);
      }
      if(!v.host&&!hostIds.size)for(const owner of nodeIds)for(const key of lookup.get(owner).on||[])hostIds.add(key);
      for(const owner of edgeIds)push(byEdge,owner,v);
      for(const key of hostIds)push(byHost,key,v);
      v.nodes=[...nodeIds];v.edges=[...edgeIds];v.groups=[...hostIds];
    }
    return {...report,issues:items,byNode,byEdge,byHost,byUnit,byMetric};
  }
  Object.assign(L,{diagnose,diagnosticName});
})();
