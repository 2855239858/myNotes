/* The same inspection runs in the worker's side-by-side trial and the
 * interactive report. It separates violations from unknown guarantees. */
(() => {
  'use strict';
  const L=globalThis.DesignLab;
  const reasons={
    full:'等待队列已满',down:'无在线实例',crash:'停机中断',limit:'入口限速',error:'处理出错',overflow:'未确认区已满',
    oom:'内存耗尽',host:'主机停机',files:'文件描述符用尽',storage:'存储空间不足',quorum:'可用副本不足',
    quota:'超出服务配额',payload:'超过消息大小限制',watermark:'触及发布水位',timeout:'托管调用超时',network:'网卡传输中断'
  };
  const pct=(n,total)=>total?100*n/total:null;
  const lookup=(d,id)=>d.nodes.find(n=>n.id===id);
  const common=['rss','cpuPct','workKB','volume','ioKiB','ioOps'];
  function substitute(d,id,type){
    const old=lookup(d,id);
    L.assert(old&&L.own(L.catalog,type)&&L.catalog[type].family===L.familyOf(old),'只能在同一分类中切换技术');
    if(old.type===type)return old;
    const base=L.defaults(type),was=L.defaults(old.type);
    // Reuse the workload even if its values happened to match the old preset.
    // Keep deliberate overrides on common controls. Technology-specific defaults
    // (e.g. SQLite's measured timings and Kafka partitions) belong to the target.
    const workload=['rps','kb','policy','job','data','write','scan','rows','rowBytes','early','hold','keep','windowMs','fault','at','down','slow','error'];
    for(const key of Object.keys(base))if(key in was&&(old.p[key]!==was[key]||workload.includes(key)))base[key]=old.p[key];
    if(base.job&&base.job!=='custom'&&old.p.ms===L.jobs[old.p.job]?.[1])base.ms=L.jobs[base.job][1];
    if(type==='sqlite'&&old.type!=='sqlite'&&!old.p.scanMs&&base.rows!==100000)base.scanMs=0;
    const name=old.name===L.catalog[old.type].title?'':old.name;
    const node=L.makeNode(id,type,old.x,old.y,name,base);
    if(old.role&&L.Arch?.specOf(d)?.roles[old.role].types.includes(type))node.role=old.role;
    if(old.clock)node.clock={...old.clock};
    if(old.on?.length&&old.on.every(h=>!L.hostReason(node,d.hosts.find(v=>v.id===h))))node.on=old.on.slice();
    const next=L.fields(node);
    for(const [k,v] of Object.entries(old.tune||{})){
      if(next[k]&&(common.includes(k)||['activeMB','dataset','quota','flush','flushMs','action','emit'].includes(k))&&
        (!next[k].options||L.own(next[k].options,v))) (node.tune??={})[k]=v;
    }
    // A search product replacing a time-series store, for example,
    // cannot silently keep a write operation it does not implement.
    if(L.Arch)for(const e of d.edges)if(e.to===id&&e.access&&!L.Arch.supportsAccess(node,e.access))delete e.access;
    if(old.work){node.work={...old.work};if(node.type!=='prometheus')delete node.work.readMs;}
    if(node.type!=='prometheus')for(const e of [...d.edges,...(d.triggers||[])])if(e.to===id)delete e.readMs;
    d.nodes[d.nodes.indexOf(old)]=node;
    if(d.triggers?.length){
      const map=new Map(d.nodes.map(n=>[n.id,n]));
      for(const e of d.triggers)if(L.Events.problem(e,map))e.enabled=false;
    }
    return node;
  }
  function reference(type) {
    const d=L.example('empty');
    d.name='固定输入小实验';
    Object.assign(d.flow,{seconds:12,begin:4,length:4,arrival:'fixed'});
    const node=L.makeNode('nt',type,236,0);
    d.nodes.push(node);
    if(!L.isSource(node)){
      d.nodes.unshift(L.makeNode('ns','http',0,0,'',{rps:500,kb:2}));
      d.edges.push(L.makeEdge('ei','ns','nt'));
    }else Object.assign(node.p,{rps:500,kb:2});
    if(L.isSource(node)||['cache','broker','edge','stream'].includes(L.familyOf(node))){
      d.nodes.push(L.makeNode('ne',L.isBroker(node)?'worker':'service',472,0));
      d.edges.push(L.makeEdge('eo','nt','ne'));
    }
    return d;
  }
  function variantFor(project,slot,type,changes={}){
    const d=L.validate(project),n=substitute(d,slot,type);
    if(changes[type]){
      const {tune,p}=changes[type];
      for(const key of Object.keys(p||{})){
        L.assert(L.own(n.p,key)&&typeof n.p[key]==='number','无法比较该基础参数');
        n.p[key]=p[key];
      }
      if(tune)n.tune={...n.tune,...tune};
    }
    return L.validate(d);
  }
  // Paired exercises use explicit workload assumptions. Only the model's
  // product knobs differ. Nothing is written back until a column is applied.
  function pairedExercise(left,right){
    const pair=[left,right].sort().join('/');
    if(pair==='mysql/postgres'){
      const options=pageKB=>({p:{scan:0,write:0,rows:262144,rowBytes:512,ms:1},
        tune:{activeMB:128,bufferMB:32,pageKB}});
      return {label:'比较同一组点查',changes:{mysql:options('16'),postgres:options('8')},
        note:'两列都用 262,144 行、每行 512 B，点查 1 ms，读 128 MiB 热数据，缓冲 32 MiB。每次读一页的假设下，比较 16 和 8 KiB 页的磁盘提交量，再看 IOPS 是否限制了速度。'};
    }
    if(pair==='kafka/rabbit')return {label:'比较三副本消息',
      changes:{kafka:{p:{copies:3},tune:{voters:3,minISR:2,acks:'all'}},rabbit:{p:{copies:3},tune:{queueType:'quorum'}}},
      note:'两列均为三个实例。Kafka 等待当前 ISR，最少需要两个同步副本。RabbitMQ 使用仲裁队列。观察消费完成后两种存储的占用，再核对主机隔离。'};
    return null;
  }
  function benchPair(input,{id,left,right,changes}){
    const rows=[];
    const project=id?L.validate(input):reference(left);
    if(!id&&input.goals)project.goals={...input.goals};
    const slot=id||'nt';
    for(const type of [left,right]){
      const d=variantFor(project,slot,type,changes),prior=lookup(project,slot);
      const n=lookup(d,slot);
      const a=L.analyze(d),p=a.plan.nodes.get(slot);
      const row={type,p:n.p,t:p.t,hosting:p.type,detached:!!(prior.on?.length&&!n.on?.length),
        lanes:p.lanes,initial:p.initial,cap:a.bottleneck?.cap,cost:a.stat.get(slot).ms,source:p.source,
        staticMB:p.slots[0]?.ram,blocking:a.bottleneck?.kind};
      row.resetIO=project.edges.filter(e=>e.to===slot&&e.access&&!d.edges.find(a=>a.id===e.id)?.access).length;
      rows.push(row);
      try{
        const r=L.simulate(d,{trace:false,light:true}),s=r.nodes[slot],w=r.resources.workloads[slot];
        if(r.review){
          const m=r.review.lanes.find(l=>l.key===r.review.primary);
          row.arch={compatible:!prior.role||prior.role===n.role,passed:r.review.pass,ratio:m.ratio,p95:m.p95,
            failed:r.review.checks.filter(c=>!c.pass).map(c=>c.title),unit:r.review.unit,basis:r.review.basis};
        }
        const report=inspect(d,a,r);
        const relevant=r.resources.hosts.filter(m=>m.members.some(v=>v.id===slot));
        const notices=report.issues.filter(v=>v.level!=='info'&&
          (v.id===slot||v.host&&relevant.some(m=>m.id===v.host)));
        const outgoing=d.edges.filter(e=>e.from===slot);
        Object.assign(row,{sent:r.sent,throughput:r.throughput,p95:r.p95,loss:r.loss,deadline:r.deadline,timely:pct(r.timely,r.sent),
          scores:report.scores,ok:r.ok,hits:s.hits,filtered:s.filtered,summaries:s.summaries,
          forwarded:outgoing.length?outgoing.reduce((sum,e)=>sum+r.links[e.id].count,0):null,
          published:s.published,acked:s.acked,retried:s.retried,exhausted:s.exhausted,
          scans:s.scans,writes:s.writes,reads:s.reads,
          arrived:s.arrived,dropped:s.dropped,background:r.background.loss,peakBuffer:s.peakBuffer,mem:w.maxMemory,
          peak:w.peakOnline,hosts:w.peakHosts,physical:report.physical,
          cpuMs:w.cpuMs,cpuWait:w.cpuWait,diskMiB:w.diskMiB,ioWait:w.ioWait,
          volume:relevant.reduce((v,m)=>v+m.volume,0),ioPeak:Math.max(0,...relevant.map(m=>m.peak.io)),
          knownCost:report.amounts.priced?report.amounts.amount:null,partial:!!report.amounts.missing,
          issues:notices.map(v=>v.title)});
      }catch(e){row.error=e.message;}
    }
    return rows;
  }
  function budget(d,a,r){
    const g=d.goals||L.goalDefaults;
    let amount=0,items=[],missing=0;
    const entry=(label,units,hours,calls,rate,perCall=0)=>{
      const cost=hours*rate+calls*perCall/1e6;
      items.push({label,units,hours,calls,cost,rate,perCall});
      if(!rate&&!perCall)missing++;
      amount+=cost;
    };
    for(const h of d.hosts||[])if(L.metal(h.kind))
      entry(h.name,h.units,h.units*r.observedMs/36e5,0,h.rate||g.hourly);
    for(const n of d.nodes){
      const c=a.plan.nodes.get(n.id),w=r.resources.workloads[n.id],s=r.nodes[n.id];
      if(c.type==='private')entry(n.name,c.max,c.max*r.observedMs/36e5,0,g.hourly);
      if(c.type==='lambda'||c.type==='run')entry(n.name,w.peakOnline,w.liveMs/36e5,s.started,c.h.rate,c.h.perCall);
      if(c.managed)entry(n.name,null,0,0,0);
    }
    return {amount,items,missing,priced:items.length-missing,exposure:g.value*(r.failed+r.open)};
  }
  // Convert a low-load observation of ONE component into editable settings.
  // Preserve the original. A blank measurement does not erase an override.
  function measuredVariant(input,id,sample){
    const d=L.validate(input),n=lookup(d,id);
    L.assert(n&&!L.isSource(n)&&!L.managed.has(n.type),'请选择可部署的组件');
    const {count,cpuSeconds,localMs,rss,extraMiB,extraOps}=sample;
    L.assert(Number.isSafeInteger(count)&&count>0,'填写本次窗口内完成的组件调用次数。');
    L.assert([cpuSeconds,localMs,rss,extraMiB,extraOps].some(v=>v!=null),'请至少填写一项实测值。');
    for(const v of [cpuSeconds,localMs,rss,extraMiB,extraOps])if(v!=null)
      L.assert(Number.isFinite(v)&&v>=0,'测量值需要是非负数。');
    if(localMs!=null){
      L.assert(L.familyOf(n)==='app','请用组件设置中的各操作均值表示当前工作负载。');
      n.p.ms=localMs;if(n.p.job)n.p.job='custom';
    }
    const t=L.tune(n),updated={...n.tune};
    if(cpuSeconds!=null){
      const limit=L.cost(n,1,t).cpu*(t.shards||1);
      const ms=cpuSeconds*1000/count;
      L.assert(limit>0&&ms<=limit+1e-9,'每次 CPU 时间超过本地处理预算。检查单位、多核工作和操作组合，或修正处理均值。');
      updated.cpuPct=Math.min(100,ms/limit*100);
    }
    if(rss!=null)updated.rss=rss;
    if(extraMiB!=null)updated.ioKiB=1024*extraMiB/count;
    if(extraOps!=null){
      L.assert(Number.isSafeInteger(extraOps),'额外磁盘操作总数需填整数。');
      updated.ioOps=extraOps/count;
    }
    if(Object.keys(updated).length)n.tune=updated;
    return L.validate(d);
  }
  function inspect(d,a,r){
    const g=d.goals||L.goalDefaults,issues=[],grouped=new Map(),physical=new Set(),external=new Set();
    const add=(code,level,title,detail,id,host)=>issues.push({code,level,title,detail,id,host});
    const hosts=r?.resources.hosts||[];
    const amounts=r?budget(d,a,r):null;
    for(const m of a.plan.machines.values()){
      if(m.kind==='private'||L.metal(m.kind))physical.add(m.id);
    }
    let fixed=0,services=0;
    for(const n of d.nodes){
      const id=n.id,p=n.p,c=a.plan.nodes.get(id),t=c.t,s=r?.nodes[id],w=r?.resources.workloads[id];
      if(c.source)continue;
      function alert(code,title,detail,level='risk'){
        // Keep untested guarantees in the architect's inventory, but do not
        // report a failed read requirement for a write-only workload (or vice versa).
        const reading=['strong','intersection','mongo'].includes(code);
        if(L.familyOf(n)==='db'&&(reading||code==='flush'||code==='durable')){
          const seen=reading?(s?s.reads+s.scans:p.write<100):(s?s.writes:p.write);
          if(!seen){
            const op=reading?'读取':'写入';
            return add(code,'info',op+'保证尚未验证', (s?'本轮未执行':'未配置')+op+'操作。'+detail,id);
          }
        }
        add(code,level,title,detail,id);
      }
      if(c.managed)external.add(id);
      else if(c.dynamic)services++;
      else fixed+=c.max;
      const state=a.stat.get(id);
      if(n.type==='snowflake'&&p.copies>2**(22-t.bits))
        alert('idSpace','节点编号不够用','时间占 41 位，序列占 '+t.bits+' 位，机器号只剩 '+(22-t.bits)+' 位。先缩小序列或减少实例，否则停发。','bad');
      if(n.type==='snowflake'&&t.batch>2**t.bits)
        alert('idBatch','整批无法在同一毫秒内分配','每毫秒每实例最多 '+2**t.bits+' 个编号，请拆分批次或调整序列位数。','bad');
      if(n.type==='ring'&&(p.policy!=='split'||d.edges.filter(e=>e.from===id&&e.weight>0).length<2))
        alert('shards','尚未形成按键分片','连接两个以上正权重目标，并在输出中选择「按权重选一路」。并行或依次调用会绕过分片算法。');
      if(n.type==='zset'&&p.copies>1)
        alert('boards','多份实例按独立榜单计量','单个热榜仍由一个主节点更新。分榜需要归并才能得到全局顺序。','info');
      if(!c.managed&&c.slots.length&&c.slots.every(v=>!v.ram))
        alert('rss','尚未计入进程常驻内存','当前只计活动工作集等已设置的开销。在实例资源预算里填入实测值，再判断能否安全混部。','info');
      if(!c.dynamic&&!c.managed&&c.count<c.initial)
        alert('shared',c.initial+' 个实例共用 '+c.count+' 台主机','同机实例无法抵御整机故障。可增加主机数或选多个不同规格的主机组。',g.isolate?'bad':'risk');
      if(g.isolate&&!c.managed&&(!c.dynamic||L.pod(c.type))){
        const resident=c.usable.filter(v=>v.initial);
        const domains=new Set(resident.map(v=>v.host)).size;
        if(domains<2||domains<resident.length&&c.dynamic)
          alert('isolated','常驻实例未满足跨机隔离','可启动的常驻实例有 '+resident.length+' 个，分布在 '+domains+
            ' 台主机。要求跨机容灾时，至少安排两个常驻实例并分散放置。数据库还需要复制与故障切换。','bad');
      }
      if(L.pod(c.type)&&c.fit<c.max)
        alert('pods','最多放得下 '+c.fit+' / '+c.max+' 个 Pod','检查 CPU 和内存请求、启动占用及节点池的容量。减小单个 Pod 或增加节点。',c.fit<c.initial?'bad':'risk');
      if(!c.managed&&!L.pod(c.type)&&c.fit<c.max&&!(c.dynamic&&c.slots.some(v=>v.ram>c.h.podRAM)))
        alert('startup','仅 '+c.fit+' / '+c.max+' 个实例可启动','部分主机放不下启动所需的内存、文件或句柄。容量估算已排除这些实例。','bad');
      if(c.dynamic&&c.slots.some(v=>v.ram>c.h.podRAM))
        alert('container','运行时内存超过容器额度','提高每个容器的内存，或减少依赖、缓存与进程常驻量。','bad');
      if(c.type==='keda'&&!c.upstream.some(v=>L.isBroker(lookup(d,v))))
        alert('keda','找不到队列指标','KEDA 示例读取直接上游队列的未确认量。接入队列，或换用 CPU 驱动的 HPA。',c.initial?'risk':'bad');
      if(L.pod(c.type)&&c.initial<c.max&&c.h.period>=d.flow.seconds)
        alert('period','输入结束前没有扩容采样','延长输入时长或缩短观察间隔。第一轮采样之前只能使用常驻 Pod。');
      if(c.type==='run'&&p.lanes<c.h.concurrency)
        alert('concurrency','应用并发低于容器上限','每容器取应用与平台两个上限的较小值。提高并发前先看 CPU 和每个请求的内存。','info');
      if(c.dynamic&&w?.desiredPeak>w?.peakOnline&&c.fit>0)
        alert('scale','期望 '+w.desiredPeak+'，实际峰值 '+w.peakOnline,'查看启动等待、容器内存上限、主机故障和调度余量。');
      if(w?.coldStarts&&c.initial===0)
        alert('cold','从零启动了 '+w.coldStarts+' 次','从零扩容需要先完成初始化。提高最小副本可减少首批请求的等待，也会增加驻留时长。','info');
      if(p.lanes>c.lanes&&!c.dynamic&&n.type!=='redis')
        alert('lanes','有效并行度为 '+c.lanes,'已设置每实例 '+p.lanes+' 并发，实际还受执行线程、连接池或代理连接数限制。','info');
      const tooLarge=kb=>!L.fitsPayload(n,t,kb)||c.type==='lambda'&&kb>6144;
      if(tooLarge(state.kb)||d.edges.some(e=>e.to===id&&a.links.get(e.id).ratio&&tooLarge(a.links.get(e.id).kb)))
        alert('payload','输入超过大小限制','尝试拆分消息，或将文件存到对象存储，只传递引用。','bad');
      if(t.voters&&t.voters>c.max||n.type==='kafka'&&t.minISR>t.voters&&t.acks==='all')
        alert('copies','复制设置无法满足','副本总数不能超过可用实例数，Kafka 的最小同步副本数也不能大于复制因子。','bad');
      else if((t.voters||t.queueType==='quorum')&&c.fit<c.max){
        const needed=Math.max(p.write===100?0:L.required(n,t,'read'),p.write?L.required(n,t,'write'):0);
        if(needed>c.fit)alert('quorum','可启动实例不足以满足确认条件',
          '当前操作最多需要 '+needed+' 个可用副本，仅 '+c.fit+' 个实例能启动。先排除启动失败，再核对确认设置。','bad');
      }
      if(n.type==='rabbit'&&t.queueType==='quorum'&&p.copies<3)
        alert('rabbit','仲裁队列不足三个成员','节点只有一两个时，失去一个就会丢失多数派。建议使用三个独立故障域。');
      if(n.type==='redis'&&t.policy==='deny'&&t.quota&&t.dataset>t.quota)
        alert('deny','Redis 新键可能写入失败','noeviction 会拒绝增加内存的命令。模型只估读命中率，请单独验证填充失败后的处理。');
      if(L.familyOf(n)==='cache'&&L.hitRate(n,t,state.kb)+1e-7<p.hit)
        alert('cache','有效命中率低于设定值','考虑容量、条目大小或不可缓存比例后约为 '+Number(L.hitRate(n,t,state.kb).toFixed(2))+'%。留意回源压力。');
      if(n.type==='kafka'&&c.fit) {
        const cache=state.kb*state.ratio*a.peak*t.voters*30/1024/c.fit;
        const lowHosts=[...new Set(c.usable.map(v=>v.host))].filter(h=>{const m=a.plan.machines.get(h);
          return m.spec.ram-m.ram<cache*m.members.filter(v=>v.id===id).length;});
        if(lowHosts.length){
          alert('pages','Kafka 页缓存余量偏小','按峰值写入的 30 秒估算，每个 broker 约需 '+cache.toFixed(1)+' MiB 可用页缓存。该值用于规划，系统可回收页缓存。');
          issues.at(-1).lowHosts=lowHosts;
        }
      }
      if(n.type==='s3'){
        const v=(t.action==='get'?11000:3500)*t.prefixes;
        if(a.peak*state.ratio>v)alert('prefix','超过 S3 前缀参考速率','峰值高于通用桶所选前缀的公开最低能力。确认爬坡、重试与前缀分布，模型未把该值作为限速线。');
      }
      if(n.type==='postgres'&&p.scan&&t.sortMB>t.workMB)
        alert('spill','每次排序都会溢写','单次排序暂存 '+(t.sortMB-t.workMB).toFixed(2)+' MiB，写入后还要回读。调高 work_mem 前核对并发占用。');
      if(L.familyOf(n)==='db'&&p.copies>1&&!t.voters)
        alert('replication','多实例没有配置数据复制','当前把独立实例视为可分担请求。实际还要指定分片键、写入主节点或读副本路由。');
      if(n.type==='cassandra'&&L.required(n,t,'read')+L.required(n,t,'write')<=t.voters)
        alert('intersection','读写副本不保证相交','R + W 不大于 RF，读可能看不到最近的写入。提高确认数会减少允许离线的副本。',g.strong?'bad':'risk');
      if(g.strong&&n.type==='dynamo'&&t.consistency==='eventual')
        alert('strong','不符合强读要求','选择表的强一致读取后，相同数据量消耗的读单位加倍。','bad');
      if(n.type==='dynamo'&&p.scan&&L.dynUnits(n,t,'scan')>3000*t.keys)
        alert('readBudget','单次扫描超过一秒的读预算','模型一次扣除整次扫描的读单位，会拒绝全部此类扫描。真实请求可以分页跨秒读取。','bad');
      if(g.strong&&n.type==='mongo')alert('mongo','需验证 MongoDB 读关注','当前模型只提供写关注，无法验证读到最新值。请在实际部署中核对读关注、主节点读取与会话语义。');
      if(t.flush==='defer'&&p.write)
        alert('flush','已确认写入存在丢失窗口','异步提交不等本地持久化。发生故障时可能丢失已响应的更改，未在请求失败数中扣除。',g.durable?'bad':'risk');
      const replicated=['kafka','rabbit','mongo'].includes(n.type);
      const domains=new Set(c.usable.map(v=>v.host)).size;
      if(g.durable&&(replicated&&domains<2||n.type==='kafka'&&(t.acks!=='all'||t.minISR<2)||
        n.type==='rabbit'&&t.queueType==='classic'||n.type==='mongo'&&(t.majority==='one'||t.voters<2)||n.type==='sqlite'))
        alert('durable','单点故障下的持久性不足',replicated&&domains<2?
          '所有可用副本不足两个独立主机。把实例分散部署，再核对复制和确认策略。':
          '请核对多副本、持久化与发布确认。进程内数据或只等一个节点无法证明满足要求。','bad');
      if(g.ordered&&L.isBroker(n)){
        if(n.type==='sqs'&&t.mode==='standard'||n.type==='pubsub'&&!t.ordered||
          n.type==='rabbit'&&p.consumers>1)
          alert('ordered','当前投递不保证同键顺序','检查有序键、消息组和并发消费者，再验证重试是否会打乱顺序。','bad');
        else alert('route','顺序依赖同键路由','需保持相同业务键进入同一分区或消息组，并串行确认。模拟只检查配置与并行上限。','info');
      }
      if(s){
        for(const [reason,num] of Object.entries(s.faults))if(num)
          alert('fault.'+reason,reasons[reason]+' · '+num.toLocaleString('en-US')+' 次','统计本组件的本地失败，含重试。上游可能已经返回，不能与入口失败直接相加。','bad');
        if(s.exhausted||s.depth)alert('backlog','后台尚有损失或积压','重试耗尽 '+s.exhausted+' 条，未确认 '+s.depth+' 条。检查消费速度、故障与停发后等待时间。','bad');
      }
    }
    if(r)for(const e of d.edges){
      const count=r.links[e.id].interrupted;
      if(count)add('network','bad','网卡传输中断 · '+count+' 次',
        lookup(d,e.from).name+' → '+lookup(d,e.to).name+' 的数据在网卡完成收发前遇到主机故障，未送达下游。',e.id);
    }
    // Collapse identical host messages for large fleets without hiding the
    // outlier. Preserve the worst individual machine for a drill-down.
    const hostIssue=(m,key,title,detail,level='risk',value=1)=>{
      const id=m.members[0]?.id,group=(m.group||id)+'-'+key;
      const old=grouped.get(group),units=old?.units||[],samples=old?.samples||[];
      const sample={code:'machine.'+key,level,title,detail,id,host:m.id,value};
      units.push(m.id);samples.push(sample);
      if(!old||value>old.value)grouped.set(group,{...sample,units,samples,count:samples.length});
      else old.count++;
    };
    for(const m of hosts){
      const p=m.peak;
      if(m.oom)hostIssue(m,'oom',m.kind==='private'||m.kind==='server'?'主机内存不足':'容器内存不足',
        '检查常驻预算、待处理请求和任务工作内存。'+(m.blocked?'超出启动预算，无法上线。':'超限时按故障策略停机并尝试恢复。'),'bad',m.oom);
      for(const key of ['files','storage'])if(m.errors[key])
        hostIssue(m,key,reasons[key],key==='files'?'检查常驻连接与代理两端的句柄。':'检查日志保留、排序临时文件和数据冗余。','bad',m.errors[key]);
      if(m.crashes&&new Set(m.members.map(v=>v.id)).size>1)
        hostIssue(m,'impact','混部放大了停机影响','这台机器同时承载 '+new Set(m.members.map(v=>v.id)).size+' 个组件。可以移走关键路径或增加独立部署。','bad',m.crashes);
      const pressure=[
        ['cpu',p.cpu,'CPU','提高并发只会让更多任务争用核心。先核对 CPU 占比和核数。'],
        ['io',p.io,'磁盘','检查读写大小与 IOPS。减少扫描、排序溢写或将日志和数据分开放置。'],
        ['nic',Math.max(p.rx,p.tx),'网卡','检查消息大小、广播倍数和同机业务的收发总量。'],
        ['ram',p.mem/m.limit.ram,'内存','核对数据缓存、并发工作集与系统预留。'],
        ['fd',p.files/m.limit.files,'文件描述符','减少闲置长连接，核对连接池与进程限制。'],
        ['disk',p.volume/m.limit.storage,'磁盘容量','核对已有文件、日志保留期、复制因子和临时文件。']
      ];
      for(const [key,ratio,name,message] of pressure)if(ratio>=.9&&!m.blocked)
        hostIssue(m,key,name+' 峰值 '+(ratio*100).toFixed(1)+'%',message,'risk',ratio);
    }
    for(const item of grouped.values()){
      if(item.count>1)item.title+=' · '+item.count+' 处';
      issues.push(item);
    }
    if(amounts?.priced&&g.budget&&amounts.amount>g.budget)
      add('budget','bad','已知费用超过本轮预算','检查主机数、最低常驻副本和调用量等。这里只累计已填写单价的项目。');
    const scores=r?[['P95 延迟',r.p95,g.p95,'ms','le'],['成功比例',pct(r.ok,r.sent),g.success,'%','ge'],
      ['按时成功',pct(r.timely,r.sent),g.slo,'%','ge']].map(([name,value,target,unit,dir])=>({
        name,value,target,unit,dir,pass:value!=null&&(dir==='le'?value<=target:value>=target)
      })):[];
    const rank={bad:0,risk:1,info:2};
    issues.sort((x,y)=>rank[x.level]-rank[y.level]);
    return {g,amounts,scores,issues,physical:physical.size,external:external.size,fixed,services};
  }
  Object.assign(L,{variantFor,substitute,reference,pairedExercise,benchPair,measuredVariant,inspect,reasons,budget,common});
})();
