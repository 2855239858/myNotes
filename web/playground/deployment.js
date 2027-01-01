/* The physical placement plan is shared by the capacity estimate, runtime,
 * source-code-free editor and reports. Replicas are not data copies by default. */
(() => {
  'use strict';
  const L=globalThis.DesignLab,{assert,own}=L;
  const platforms={
    server:['自建服务器','server','直接共享主机资源。内存超限按整机停机处理，所有同机实例受影响。'],
    hpa:['Kubernetes HPA','layers','按 CPU 与 request 的比值增减 Pod。已有节点放不下时，新增 Pod 等待调度。'],
    keda:['KEDA 队列扩缩','queue','按上游未确认量扩缩 Worker，可缩到零。轮询与启动会延迟消费。'],
    run:['Cloud Run','cloud','按请求并发与 CPU 扩缩无状态容器，支持缩到零。后台任务按推送调用模拟。'],
    lambda:['AWS Lambda','lambda','每个普通事件执行环境同时处理一个请求。内存决定 CPU 份额，受并发配额限制。']
  };
  const metal=k=>['server','hpa','keda'].includes(k);
  const pod=k=>['hpa','keda'].includes(k);
  const shapes={
    small:['2 核 · 8 GiB',2,8192,781,77.49],
    medium:['4 核 · 16 GiB',4,16384,1562,125],
    large:['8 核 · 32 GiB',8,32768,3125,125]
  };
  const hostLimits={
    units:[1,128],cores:[1,256],ram:[1,4194304],reserve:[0,4194304],
    storage:[.001,1048576,1],diskMB:[.1,1000000,1],iops:[1,10000000],nic:[.1,1000000,1],
    files:[1,100000000],restart:[1,600],at:[0,599],down:[0,600],victim:[0,128],
    min:[0,128],max:[1,128],target:[1,100],period:[1,300],cool:[0,600],
    boot:[0,600000,1],podCPU:[.01,256,1],podRAM:[1,4194304],concurrency:[1,1000],
    backlog:[1,1000000],rate:[0,1000000,1],perCall:[0,1000000,1],timeout:[1,3600]
  };
  const goalLimits={p95:[.001,3600000,1],success:[0,100,1],slo:[0,100,1],value:[0,10000000,1],
    hourly:[0,10000000,1],budget:[0,1e9,1],durable:[0,1],strong:[0,1],ordered:[0,1],isolate:[0,1]};
  const goalDefaults={p95:100,success:99,slo:95,value:0,hourly:0,budget:0,
    durable:0,strong:0,ordered:0,isolate:0};
  function host(id,kind='server',name='',overrides={}) {
    assert(own(platforms,kind),'未知部署类型');
    return {id,kind,name:name||platforms[kind][0],
      units:pod(kind)?2:1,cores:4,ram:16384,reserve:0,storage:100,diskMB:125,iops:3000,nic:1562,
      files:65536,restart:5,at:10,down:0,victim:0,
      min:kind==='hpa'?1:0,max:kind==='lambda'?20:8,target:60,
      period:kind==='hpa'?15:kind==='keda'?30:1,cool:pod(kind)?300:60,
      boot:kind==='lambda'?80:1000,podCPU:1,podRAM:kind==='lambda'?1769:512,
      concurrency:kind==='lambda'?1:80,backlog:20,rate:0,perCall:0,timeout:kind==='run'?300:kind==='lambda'?3:30,...overrides};
  }
  function validNumbers(obj,limits,label) {
    assert(obj&&typeof obj==='object'&&!Array.isArray(obj),'缺少'+label+'参数');
    const result={};
    for(const [key,[lo,hi,decimal]] of Object.entries(limits)){
      const v=obj[key];
      assert(Number.isFinite(v)&&v>=lo&&v<=hi&&(decimal||Number.isInteger(v)),
        label+' · '+key+' 需要'+(decimal?'':'整数')+' '+lo+' 至 '+hi);
      result[key]=v;
    }
    return result;
  }
  const runRam={1:[512,4096],2:[512,8192],4:[2048,16384],6:[4096,24576],8:[4096,32768]};
  // One set of rules for the editor and JSON import. A cross-field violation
  // belongs to both inputs, even if the user changed the other one last.
  function hostConflicts(h) {
    const errors=[];
    const check=(ok,keys,message)=>{if(!ok)errors.push({keys,message});};
    check(h.reserve<h.ram,['reserve','ram'],'系统预留 '+h.reserve+' MiB 需要小于每台内存 '+h.ram+' MiB。');
    check(h.victim<=h.units,['victim','units'],'停机序号 '+h.victim+' 超出主机数量 '+h.units+'。');
    check(h.min<=h.max,['min','max'],'常驻副本 '+h.min+' 不能超过扩容上限 '+h.max+'。');
    if(h.kind==='hpa')check(h.min>=1,['min'],'CPU 模式 HPA 至少需要 1 个常驻 Pod');
    if(h.kind==='lambda'){
      check(h.podRAM>=128&&h.podRAM<=10240,['podRAM'],'Lambda 内存可填 128 至 10,240 MiB');
      check(h.timeout<=1800,['timeout'],'同步 Lambda 调用超时最大 1,800 秒');
    }
    if(h.kind==='run'){
      const range=runRam[h.podCPU];
      check(range,['podCPU'],'Cloud Run 示例可选 1、2、4、6、8 vCPU');
      if(range)check(h.podRAM>=range[0]&&h.podRAM<=range[1],['podRAM','podCPU'],
        h.podCPU+' 核的容器需要 '+range[0]+' 至 '+range[1]+' MiB 内存，当前为 '+h.podRAM+' MiB。');
    }
    return errors;
  }
  function validHost(h) {
    assert(h&&typeof h.kind==='string'&&own(platforms,h.kind),'未知部署环境');
    assert(typeof h.id==='string'&&/^h[a-zA-Z0-9_-]{1,35}$/.test(h.id),'部署环境 ID 无效');
    assert(typeof h.name==='string'&&h.name.trim()&&h.name.length<=48,'请输入不超过 48 字的部署名称');
    const v=validNumbers(h,hostLimits,h.name);
    const [first]=hostConflicts({...v,kind:h.kind});
    assert(!first,first?.message);
    if(h.kind==='lambda') {
      v.podCPU=v.podRAM/1769;v.concurrency=1;
    }
    return {id:h.id,kind:h.kind,name:h.name.trim(),...v};
  }
  function hostReason(n,h) {
    if(L.isSource(n))return '外部流量源无需部署。';
    if(L.managed.has(n.type))return '该产品由供应商托管。请调整服务配额或改用可自行部署的实现。';
    if(h.kind==='server')return '';
    if(n.type==='snowflake')return '本实验需要固定节点编号。动态平台的编号租约或围栏机制须另行设计。';
    if(n.type==='smtp')return '本实验按固定服务器上的邮件中继建模，含连接复用和每域并发。';
    if(n.type==='limiter')return '本实验按一组共享配额建模。动态扩缩需要额外协调配额。';
    if(h.kind==='keda')return L.familyOf(n)==='app'?'':'KEDA 示例仅接收队列下游的应用处理器。';
    if(h.kind==='hpa'&&L.familyOf(n)==='edge')return '';
    return L.familyOf(n)==='app'?'':'此模板仅部署无状态处理器。持久化存储请使用独立主机或托管产品。';
  }
  function verifyExtra(original,clean) {
    const all=new Set([...clean.nodes,...clean.edges].map(x=>x.id));
    if(own(original,'hosts')){
      assert(Array.isArray(original.hosts)&&original.hosts.length<=60,'最多保留 60 个部署环境');
      clean.hosts=original.hosts.map(h=>{
        const v=validHost(h);assert(!all.has(v.id),'部署环境 ID 重复');all.add(v.id);return v;
      });
      assert(clean.hosts.reduce((sum,h)=>sum+(metal(h.kind)?h.units:0),0)<=512,'自管主机总数不能超过 512');
    }
    for(const [i,n] of clean.nodes.entries()) {
      const raw=original.nodes[i];
      if(own(raw,'tune'))n.tune=L.validateTuning(n,raw.tune);
      // Old v1 function nodes exposed a cold-start probability. Migrate
      // their duration to an explicit policy and let traffic drive starts.
      if(n.type==='lambda'&&!own(raw,'on')&&own(raw.p,'coldMs')) {
        let seq=i+1;while(all.has('hLegacy'+seq))seq++;
        const id='hLegacy'+seq;all.add(id);
        (clean.hosts??=[]).push(validHost(host(id,'lambda','导入的函数环境 '+seq,{
          boot:raw.p.coldMs,max:Math.min(128,n.p.copies*n.p.lanes)
        })));
        assert(clean.hosts.length<=60,'部署环境过多');
        n.on=[id];
      }
      if(n.type==='dynamo'&&n.tune?.itemKB)n.p.rowBytes=Math.max(1,Math.round(n.tune.itemKB*1024));
      if(own(raw,'on')){
        assert(Array.isArray(raw.on)&&raw.on.length<=60&&new Set(raw.on).size===raw.on.length,'每个环境只能放置一次');
        n.on=raw.on.map(id=>{
          const h=clean.hosts?.find(g=>g.id===id);
          assert(h,'放置指向不存在的部署环境');
          const reason=hostReason(n,h);assert(!reason,n.name+' · '+reason);
          assert(raw.on.length===1||h.kind==='server','弹性托管与手动分布不能同时启用');
          return id;
        });
      }
    }
    if(own(original,'goals'))clean.goals=validNumbers(original.goals,goalLimits,'目标');
    return clean;
  }
  function privateSpec(n,t,kb) {
    // A transparent envelope, not an invented vendor machine. Isolated by
    // default, auto-sized from service slots, working set and input bytes.
    const p=n.p,lanes=L.maxSlots(n,t);
    const min=n.type==='cassandra'?8192:n.type==='click'?32768:
      n.type==='rabbit'&&t.queueType==='quorum'?3*t.walMB:1024;
    let ram=min;
    const active=L.workMB(n,t,'scan',kb)*lanes;
    for(let i=0;i<24;i++){
      const need=L.staticMemory(n,t,ram)+active;
      if(need<=ram)break;
      ram=Math.max(ram*2,2**Math.ceil(Math.log2(need)));
    }
    const cores=Math.max(n.type==='cassandra'?2:1,Math.ceil(lanes*(t.cpuPct??100)/100*(t.shards||1)));
    const io=Math.max(125,p.readMB||0);
    return host('hPrivate','server',n.name+' · 独立',{
      cores,ram,diskMB:io,nic:Math.max(1000,p.readMB?Math.ceil(p.readMB*8.388608):0),
      storage:Math.max(100,Math.ceil(L.staticDisk(n,t)/1024)+1),files:Math.max(65536,(t.idle||0)+2*lanes)
    });
  }
  function effective(d,n) {
    return d.hosts?.find(h=>h.id===n.on?.[0]);
  }
  function slotFailure(c,m,r) {
    if(!c.dynamic)return '';
    if(r.blocker)return r.blocker;
    if(r.ram>c.h.podRAM)return 'oom';
    if(r.vol>m.spec.storage*1024)return 'storage';
    if(r.fd>m.spec.files)return 'files';
    return '';
  }
  function plan(d,stat) {
    const machines=new Map(),nodes=new Map(),groups=new Map((d.hosts||[]).map(h=>[h.id,h]));
    const incoming=new Map(d.nodes.map(n=>[n.id,[]]));
    for(const e of d.edges)incoming.get(e.to)?.push(e.from);
    function machine(id,label,spec,kind,group,position=0) {
      const m={id,label,spec,kind,group,position,members:[],ram:spec.reserve,vol:0,fd:0,
        reservedCPU:0,reservedRAM:0,cpuDemand:0,ioDemand:0,rxDemand:0,txDemand:0};
      machines.set(id,m);return m;
    }
    for(const h of groups.values())if(metal(h.kind))for(let i=0;i<h.units;i++){
      machine(h.id+'~'+i,h.name+(h.units>1?' #'+(i+1):''),h,h.kind,h.id,i);
    }
    const physical=Array.from(machines.values());
    for(const n of d.nodes) {
      const p=n.p,t=L.tune(n),kb=stat.get(n.id)?.kb||1;
      const h=effective(d,n),dynamic=h&&h.kind!=='server';
      const managed=L.managed.has(n.type),source=L.isSource(n);
      const type=source?'external':managed?'managed':h?.kind||'private';
      const max=dynamic?h.max:p.copies||1,initial=dynamic?h.min:max;
      const lanes=type==='lambda'?1:Math.min(L.maxSlots(n,t,p.hold||type==='run'),type==='run'?h.concurrency:Infinity);
      const config={id:n.id,t,h,type,lanes,max,initial,dynamic:!!dynamic,managed,source,
        upstream:incoming.get(n.id),slots:[],count:0,fit:max,perCPU:0};
      nodes.set(n.id,config);
      if(source||managed)continue;
      if(h&&!groups.has(h.id))groups.set(h.id,h);
      const list=physical.filter(m=>n.on?.includes(m.group))
        .sort((a,b)=>a.position-b.position||n.on.indexOf(a.group)-n.on.indexOf(b.group));
      const standalone=!h?privateSpec(n,t,kb):null;
      if(standalone){
        const bandwidth=side=>d.edges.reduce((sum,e)=>sum+(e[side]===n.id?e.mbps:0),0);
        standalone.nic=Math.max(standalone.nic,bandwidth('from'),bandwidth('to'));
      }
      const virtual=h&&!metal(h.kind)?{...h,cores:type==='lambda'?h.podRAM/1769:h.podCPU,
        ram:h.podRAM,reserve:0,files:type==='lambda'?1024:65536,
        nic:type==='lambda'?625:0,storage:type==='lambda'?.5:h.podRAM/1024}:null;
      for(let i=0;i<max;i++){
        let m;
        if(standalone) m=machine(n.id+'~p'+i,n.name+' #'+(i+1),standalone,type,null,i);
        else if(virtual)m=machine(n.id+'~v'+i,n.name+' #'+(i+1),virtual,type,h.id,i);
        else if(dynamic){
          // First schedule minimums, then reserve possible placements below.
          m=list[i%list.length];
          if(i>=initial)m=null;
        } else m=list[i%list.length];
        const r={index:i,host:m?.id||null,ram:L.staticMemory(n,t,(dynamic?h.podRAM:m?.spec.ram)||0),
          vol:L.staticDisk(n,t),fd:t.idle||0,initial:i<initial};
        config.slots.push(r);
        if(m&&!pod(type))assign(m,config,r);
      }
      config.perCPU=dynamic?virtual?.cores||h.podCPU:0;
    }
    function assign(m,c,r) {
      r.host=m.id;m.members.push({id:c.id,index:r.index});
      // A Pod that cannot initialize must not bring the other residents down.
      if(pod(c.type)&&r.initial){
        if(m.vol+r.vol>m.spec.storage*1024)r.blocker='storage';
        else if(m.fd+r.fd>m.spec.files)r.blocker='files';
      }
      if(r.initial&&!slotFailure(c,m,r)){
        m.ram+=r.ram;m.vol+=r.vol;m.fd+=r.fd;
      }
      if(pod(c.type)){m.reservedCPU+=c.h.podCPU;m.reservedRAM+=c.h.podRAM;}
    }
    const clustered=[...nodes.values()].filter(c=>pod(c.type));
    // Reserve in rounds to avoid one service consuming all possible Pod slots.
    for(const initial of [true,false])for(let i=0;i<Math.max(0,...clustered.map(c=>c.max));i++){
      for(const c of clustered){
        const r=c.slots[i];if(!r||initial!==r.initial)continue;
        r.host=null;
        const pool=physical.filter(m=>m.group===c.h.id&&
          m.reservedCPU+c.h.podCPU<=m.spec.cores+1e-8&&m.reservedRAM+c.h.podRAM+m.spec.reserve<=m.spec.ram);
        pool.sort((a,b)=>a.members.length-b.members.length);
        if(pool[0])assign(pool[0],c,r);
      }
    }
    for(const c of nodes.values()) {
      c.count=new Set(c.slots.filter(r=>r.initial&&r.host).map(r=>r.host)).size;
      c.hosts=[...new Set(c.slots.filter(r=>r.host).map(r=>r.host))];
      // Keep placements for the editor, even when some machines cannot
      // start. Only schedulable replicas contribute concurrency or I/O.
      const additional=new Map();
      c.usable=c.slots.filter(r=>{
        const m=machines.get(r.host);
        if(!m||m.ram>m.spec.ram||m.vol>m.spec.storage*1024||m.fd>m.spec.files||slotFailure(c,m,r))return false;
        // Start with all residents. Bound each workload's extra slots on
        // the same node together, allowing others to stay at their minima.
        if(!r.initial&&pod(c.type)){
          const used=additional.get(m)||{vol:m.vol,fd:m.fd};
          if(used.vol+r.vol>m.spec.storage*1024||used.fd+r.fd>m.spec.files)return false;
          used.vol+=r.vol;used.fd+=r.fd;additional.set(m,used);
        }
        return true;
      });
      if(!c.source&&!c.managed)c.fit=c.usable.length;
    }
    return {machines,nodes,groups};
  }

  function demands(n,t,s) {
    const p=n.p;
    const write=(s.mix?.write??p.write??0)/100,scan=(s.mix?.scan??p.scan??0)/100;
    let extraMB=0,extraOps=0;
    for(const [op,fraction] of [['write',write],['scan',scan],['read',1-write-scan]]) {
      if(!fraction)continue;
      const io=L.opsFor(n,t,op,s.kb);
      extraOps+=io.ops*fraction;extraMB+=io.bytes*fraction/1024;
    }
    const cpu=s.cpu*(t.cpuPct??100)/100*(t.shards||1);
    return {cpu,extraMB,extraOps,scanMB:s.io*(p.readMB||0)/1000};
  }
  function hardwareBounds(d,compiled,stat,links,bounds) {
    for(const n of d.nodes) {
      const c=compiled.nodes.get(n.id),s=stat.get(n.id);
      if(c.managed||c.source||!s.ratio)continue;
      const cost=demands(n,c.t,s),q=s.ratio/Math.max(1,c.fit);
      for(const [index,r] of c.usable.entries()) {
        const m=compiled.machines.get(r.host),h=m.spec;
        m.cpuDemand+=cost.cpu*q;
        const busy=L.familyOf(n)==='db'?(s.mix?.scan??n.p.scan)/100:1;
        const io=Math.max(1000*cost.scanMB/h.diskMB,cost.scanMB>0?1000*busy/h.iops:0);
        const rf=L.copiesFor(n,c.t),liveRF=Math.min(c.fit,rf);
        const bytes=L.isBroker(n)?s.kb:(s.mix?.write??n.p.write??0)*(n.p.rowBytes||0)/102400;
        if(liveRF>1&&h.nic) {
          for(let i=1;i<liveRF;i++){
            const peer=compiled.machines.get(c.usable[(index+i)%c.fit].host);
            if(peer&&peer!==m) {
              m.txDemand+=q*L.transfer(bytes,h.nic);
              peer.rxDemand+=q*L.transfer(bytes,peer.spec.nic);
            }
          }
        }
        const extraMB=Math.max(0,cost.extraMB-(rf-liveRF)*bytes/1024);
        m.ioDemand+=q*(io+Math.max(1000*extraMB/h.diskMB,1000*cost.extraOps/h.iops));
      }
    }
    for(const e of d.edges) {
      const a=compiled.nodes.get(e.from),b=compiled.nodes.get(e.to),link=links.get(e.id);
      for(const [c,opposite,key] of [[a,b,'txDemand'],[b,a,'rxDemand']]) {
        if(!c.hosts.length)continue;
        const shares=new Map();
        for(const r of opposite.usable)shares.set(r.host,(shares.get(r.host)||0)+1/opposite.fit);
        for(const r of c.usable){
          const m=compiled.machines.get(r.host);
          if(m.spec.nic)m[key]+=L.transfer(link.kb,m.spec.nic)*link.ratio*Math.max(0,1-(shares.get(r.host)||0))/c.fit;
        }
      }
    }
    for(const m of compiled.machines.values()) {
      if(!m.members.length)continue;
      const member=m.members[0].id;
      const cap=Math.min(1000*m.spec.cores/m.cpuDemand,1000/m.ioDemand,1000/m.rxDemand,1000/m.txDemand);
      const kind=cap===1000*m.spec.cores/m.cpuDemand?'共享 CPU':cap===1000/m.ioDemand?'共享磁盘':'共享网卡';
      const failed=m.ram>m.spec.ram||m.vol>m.spec.storage*1024||m.fd>m.spec.files;
      // Do not count a failed machine as zero capacity for its healthy siblings.
      if(failed&&m.members.some(({id})=>compiled.nodes.get(id).hosts.length===1&&stat.get(id).ratio)){
        bounds.push({id:member,name:m.label,kind:'主机无法启动',ratio:1,local:0,cap:0,host:m.id});
      } else if(Number.isFinite(cap)&&cap>=0){
        bounds.push({id:member,name:m.label,kind,ratio:1,local:cap,cap,host:m.id});
      }
    }
  }
  Object.assign(L,{runRam,platforms,metal,pod,shapes,hostLimits,host,hostConflicts,validHost,hostReason,
    slotFailure,goalLimits,goalDefaults,verifyExtra,effective,plan,hardwareBounds,demands});
})();
