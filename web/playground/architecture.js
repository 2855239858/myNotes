/* Multi-workload scenarios share the v1 canvas, placement planner, hardware
 * scheduler and event calendar.  Keep the only persisted extension small:
 * case, tier, decisions, role bindings, independent clocks and I/O intent.
 * Regenerate prices, input contracts and probes from trusted definitions. */
(() => {
  'use strict';
  const L=globalThis.DesignLab, {assert,own}=L;
  const lessons=Object.create(null);
  const levels=['单链路','入门','进阶','挑战'];
  const copy=x=>JSON.parse(JSON.stringify(x));
  const split=s=>s.trim().split(/\s+/).filter(Boolean);
  const dbs='postgres mysql',bus='kafka rabbit sqs pubsub',appTypes='service worker lambda';
  const alternatives={
    service:appTypes,worker:'worker service lambda',lambda:'lambda worker service',
    mysql:'mysql postgres',postgres:dbs,redis:'redis memcached',memcached:'memcached redis',
    s3:'s3 minio',kafka:bus,rabbit:'rabbit kafka sqs pubsub',sqs:'sqs pubsub kafka rabbit',
    pubsub:'pubsub sqs kafka rabbit',flink:'flink spark',spark:'spark flink'
  };
  const specOf=d=>d.arch&&blueprint(d.arch.id,d.arch.level,d.arch.settings,d.arch.plan==='b');
  function blueprint(id,level,settings={},alt=false) {
    assert(typeof id==='string'&&own(lessons,id)&&[1,2,3].includes(level),'无效的架构案例或难度。');
    assert(settings&&typeof settings==='object'&&!Array.isArray(settings),'架构决策格式错误');
    const roles=Object.create(null),lanes=[],edges=[],triggers=[],controls=[],effects={},anchors=[];
    const pick=(a,b,c)=>[a,b,c][level-1];
    const spec={id,level,pick,alt,plus:level>1,pro:level===3,controls,roles,lanes,edges,triggers,anchors,effects,
      settings:{},title:L.interviews[id].title,cells:1,unit:'业务请求',seconds:12,boost:pick(1.5,2,2.5),
      goal:pick(97,98,99),recover:pick(90,93,95),criteria:[],probes:[],assets:[],hosts:[]};
    function field(f){
      const value=own(settings,f.key)?settings[f.key]:f.initial;
      if(f.options)assert(typeof value==='string'&&own(f.options,value),f.label+' 选项无效');
      else assert(Number.isSafeInteger(value)&&value>=f.min&&value<=f.max,
        f.label+' 应为 '+f.min+' 至 '+f.max+' 的整数');
      controls.push(f);spec.settings[f.key]=value;
      return value;
    }
    function choose(key,label,options,a,b=a,note=''){
      return field({key,label,options,initial:alt?b:a,note});
    }
    function num(key,label,unit,min,max,a,b=a,note='',given=false){
      return field({key,label,unit,min,max,initial:alt?b:a,note,given});
    }
    // A role is a reusable component recipe, never inferred from the label.
    function part(key,name,types,p={},tune={},note='',opts={}){
      assert(!roles[key]&&own(L.catalog,split(types)[0]),'未知或重复的职责 '+key);
      const list=split(alternatives[types]||types);
      const type=list[0],role={key,name,types:list,type,p,tune,note,...opts};
      roles[key]=role;
      if(opts.anchor)anchors.push(key);
      return role;
    }
    function app(key,name,ms=1,job='custom',p={},note=''){
      return part(key,name,'service',{job,ms,copies:level===3?2:1,lanes:8,...p},{},note);
    }
    function db(key,name,write=0,types=dbs,p={},tune={},note=''){
      return part(key,name,types,{scan:0,write,lanes:12,...p},tune,note);
    }
    function queue(key,name,type='kafka',p={},tune={},note=''){
      const kafka=type==='kafka';
      return part(key,name,type,{early:true,consumers:12,...(kafka?{partitions:12}:{}),...p},tune,note);
    }
    function wire(from,to,opts={}){
      const existing=edges.find(e=>e.from===from&&e.to===to);
      if(existing)Object.assign(existing,opts);
      else edges.push({from,to,...opts});
    }
    function line(path,opts={}){
      const keys=split(path);
      for(let i=1;i<keys.length;i++)wire(keys[i-1],keys[i],i===keys.length-1?opts:{});
    }
    // Each origin has a separate delivery target. Obligations are ANDs of
    // alternatives, e.g. '@cache|store' accepts a hit or an actual store read.
    function flow(key,name,rate,ms,path,opts={}){
      const {type='http',kb=1,every=1,clock='load',need=path,note='',label=name}=opts;
      const source=part(key,name,type,{rps:rate,kb,data:label},{},note,{source:true,anchor:true});
      if(clock!=='load')source.clock={mode:clock,every,offset:opts.offset||0};
      const lane={key,name,ms,rate,need:split(need),clock,every,kb,goal:spec.goal,...opts};
      lane.need=split(need);
      lanes.push(lane);
      if(path)line(key+' '+path);
      return lane;
    }
    // Additional CPU is per visit. RAM and volume are per replica in MiB.
    function load(key,cpu=0,ram=0,volume=0){
      const e=effects[key]??={cpu:0,ram:0,volume:0};
      e.cpu+=cpu;e.ram+=ram;e.volume+=volume;
    }
    // Reservations for per-operation bookkeeping, separate from the
    // calibrated cost of the underlying query or commit.
    function io(key,when,ops,bytes){
      load(key);
      effects[key].io={when,ops,bytes};
    }
    function trigger(from,to,options={},sync=[],contract={}){
      const lane=lanes.find(l=>l.key===to);
      assert(roles[from]&&lane,'事件起点或接收流程不存在');
      lane.triggered=true;lane.clock='event';lane.every=1;
      roles[to].clock=L.Events.clock();
      triggers.push({from,to,...options,sync,contract});
    }
    function anchor(...keys){anchors.push(...keys);}
    function expect(title,target){spec.criteria.push({title,target});}
    function test(fn){spec.probes.push(fn);}
    function host(keys,name,params){
      spec.hosts.push({keys:split(keys),h:L.host('hPool'+(spec.hosts.length+1),'server',name,params)});
    }
    Object.assign(spec,{choose,num,part,app,db,queue,wire,line,flow,load,io,trigger,anchor,expect,test,host});
    lessons[id](spec);
    for(const control of controls)control.note||=spec.guidance?.[control.key];
    // Order only the dependencies the business needs. Parallel branches
    // can take either order. A shorter tier may omit an entire obligation.
    for(const lane of lanes){
      const required=new Set(lane.need.map(key=>key.split(':')[0]));
      lane.sequences=(spec.dependencies?.[lane.key]||[]).map(path=>
        split(path).filter(k=>required.has(k))).filter(path=>path.length>1);
      lane.before=lane.sequences.flatMap(path=>path.slice(1).map((k,i)=>[path[i],k]));
    }
    for(const k of Object.keys(settings))assert(own(spec.settings,k),'未知架构决策 '+k);
    return spec;
  }
  function recipe(r,id=r.key,x=0,y=0){
    const n=L.makeNode(id,r.type,x,y,r.name,r.p);
    if(Object.keys(r.tune).length)n.tune={...r.tune};
    if(r.clock)n.clock={...r.clock};
    n.role=r.key;
    return n;
  }
  // Columns follow the longest dependency path. The previous column's
  // barycentre keeps parallel read and write flows near their predecessors.
  function arrange(d){
    if(d.arch?.id==='metrics'){
      const slots={src:[0,0],discover:[1,0],collect:[2,0],log:[3,0],roll:[4,0],tsdb:[5,1.35],
        dash:[0,1],query:[1,1],cache:[2,1],archive:[0,2],compact:[1,2],cold:[2,2.25],
        tick:[0,3.35],rule:[1,3.35],alarm:[2.35,3.35],router:[3.35,3.35],channel:[4.35,3.35],
        watch:[3.1,2.32],watchdog:[4.1,2.32]};
      if(d.nodes.every(n=>own(slots,n.role))&&new Set(d.nodes.map(n=>n.role)).size===d.nodes.length){
        if(!d.nodes.some(n=>n.role==='archive')){
          for(const k of ['tick','rule','alarm','router','channel'])slots[k][1]=2.25;
          slots.tsdb=[3,1];
        }
        for(const n of d.nodes){const [x,y]=slots[n.role];n.x=Math.round(228*x);n.y=Math.round(182*y);}
        return d;
      }
    }
    // Prefer left-to-right dispatch paths when possible. Feedback is
    // perfectly valid for events and does not block layout of the data DAG.
    const layout={nodes:d.nodes,edges:[...d.edges]};
    for(const e of d.triggers||[]){
      const seen=new Set([e.to]);
      for(const id of seen)for(const a of layout.edges)if(id===a.from)seen.add(a.to);
      if(!seen.has(e.from)&&!layout.edges.some(a=>a.from===e.from&&a.to===e.to))layout.edges.push(e);
    }
    const {out,order}=L.graph(layout,true),rows=new Map(),cols=[];
    for(const n of order){
      const col=rows.get(n.id)||0;
      (cols[col]??=[]).push(n);
      for(const e of out.get(n.id))rows.set(e.to,Math.max(rows.get(e.to)||0,col+1));
    }
    const parents=new Map(order.map(n=>[n.id,[]])),index=new Map();
    for(const e of layout.edges)parents.get(e.to).push(e.from);
    for(const [x,col] of cols.entries()){
      const pos=n=>{const p=parents.get(n.id);return p.reduce((a,k)=>a+index.get(k),0)/Math.max(1,p.length);};
      col.sort((a,b)=>pos(a)-pos(b));
      for(const [y,n] of col.entries()){
        const row=y-(col.length-1)/2;
        index.set(n.id,row);n.x=x*229;n.y=Math.round(row*184);
      }
    }
    return d;
  }
  // These operations back both the assembly checklist and the free-hand
  // editor. No hidden edges, hosts or answer graph live in a blank design.
  function blankFor(id,level=2,plan='a'){
    const s=blueprint(id,level,{},plan==='b');
    return L.validate({format:'myNotes-system-design',version:1,name:s.title+' · '+levels[level],
      flow:{...L.profile(),mode:'spike',seconds:s.seconds,begin:Math.floor(s.seconds/3),
        length:Math.ceil(s.seconds/4),factor:s.boost,arrival:'fixed',drain:Math.max(10,s.drain||0)},
      arch:{version:1,id,level,plan:s.alt?'b':'a',settings:{...s.settings}},nodes:[],edges:[],triggers:[]});
  }
  function assignHost(d,n,s=specOf(d)){
    const pool=s.hosts.find(p=>p.keys.includes(n.role));
    if(!pool||n.on?.length)return;
    if(!d.hosts?.some(h=>h.id===pool.h.id))(d.hosts??=[]).push(copy(pool.h));
    n.on=[pool.h.id];
  }
  function steps(d,s=specOf(d)){
    const role=key=>d.nodes.find(n=>n.role===key);
    const parts=Object.values(s.roles).filter(r=>!r.optional).map(r=>({kind:'part',key:r.key,name:r.name,
      host:s.hosts.find(p=>p.keys.includes(r.key))?.h.name,type:r.type,found:role(r.key)?.id,ready:true}));
    function step(ref,i,event){
      const a=role(ref.from),b=role(ref.to);
      const found=a&&b&&(event?d.triggers||[]:d.edges).find(e=>e.from===a.id&&e.to===b.id);
      const ready=!!(a&&b&&(!event||triggerFor(d,ref,'v1')));
      return {kind:event?'event':'wire',key:i,ref,name:s.roles[ref.from].name+' → '+s.roles[ref.to].name,
        from:a?.id,to:b?.id,ready,found:found?.id};
    }
    return [...parts,...s.edges.map((e,i)=>step(e,i,false)),...s.triggers.map((e,i)=>step(e,i,true))];
  }
  function addStep(d,step,s=specOf(d)){
    assert(step.ready&&!step.found,'请先放置上游、下游及前置组件，并检查是否已连接。');
    const used=id=>[...d.nodes,...d.edges,...(d.triggers||[])].some(v=>v.id===id);
    let id=step.key;
    if(step.kind==='part'){
      assert(!used(id),'已有其他组件占用这个标识');
      const n=recipe(s.roles[id]);assignHost(d,n,s);d.nodes.push(n);
    }else{
      const event=step.kind==='event',prefix=event?'v':'e';
      let i=step.key+1;while(used(prefix+i))i++;
      id=prefix+i;
      if(event)L.Events.connect(d,triggerFor(d,step.ref,id));
      else{
        const {from,to,...opts}=step.ref;
        const link=L.makeEdge(id,step.from,step.to,opts);
        const role=id=>d.nodes.find(n=>n.id===id)?.role;
        const at=d.edges.findIndex(e=>e.from===step.from&&
          s.edges.findIndex(v=>v.from===from&&v.to===role(e.to))>step.key);
        if(at<0)d.edges.push(link);else d.edges.splice(at,0,link);
      }
    }
    arrange(d);
    return id;
  }
  function designFor(id,level=2,variant='a'){
    const s=blueprint(id,level,{},variant==='b');
    const blank=variant==='start';
    const d=blankFor(id,level,variant);
    for(const r of Object.values(s.roles)){
      if(blank?!s.anchors.includes(r.key):r.optional)continue;
      const n=recipe(r);
      if(blank&&!r.source){n.x=474;n.y=d.nodes.filter(o=>!L.isSource(o)).length*174;}
      if(blank&&r.source)n.y=d.nodes.filter(L.isSource).length*174;
      d.nodes.push(n);
    }
    if(!blank){
      for(const [i,e] of s.edges.entries()){
        const opts={...e};delete opts.from;delete opts.to;
        d.edges.push(L.makeEdge('e'+(i+1),e.from,e.to,opts));
      }
      if(s.hosts.length)d.hosts=s.hosts.map(p=>p.h);
      for(const {h,keys} of s.hosts)for(const n of d.nodes)if(keys.includes(n.id))n.on=[h.id];
      d.triggers=legacyTriggers(d);
      arrange(d);
    }
    return L.validate(d);
  }
  function triggerFor(d,ref,id,from,to){
    const idFor=role=>d.nodes.find(n=>n.role===role)?.id;
    const {sync,contract,...rest}=ref;
    const link=L.Events.make(id,from||idFor(ref.from),to||idFor(ref.to),{...rest,
      from:from||idFor(ref.from),to:to||idFor(ref.to)});
    for(const k of ['origin','watch','watchOrigin'])if(link[k])link[k]=idFor(link[k]);
    if(!link.from||!link.to||['origin','watch','watchOrigin'].some(k=>ref[k]&&!link[k]))return null;
    const cost=contract?.windowWork;
    if(cost){
      link.windowNode=idFor(cost.role);
      if(!link.windowNode)return null;
      link.windowCpu=cost.perSecond;
    }
    if(sync?.length)link.sync=Object.fromEntries(sync.map(k=>[k,link[k]]));
    return link;
  }
  function legacyTriggers(d){
    const s=specOf(d),taken=new Set([...d.nodes,...d.edges].map(n=>n.id));
    return s.triggers.map((ref,i)=>{
      let index=i+1;
      while(taken.has('v'+index))index++;
      taken.add('v'+index);
      return triggerFor(d,ref,'v'+index);
    }).filter(Boolean);
  }
  // Remember the last template value. A manual edit detaches just that field
  // until the learner explicitly reapplies the event preset.
  function syncTrigger(d,raw,e,s){
    if(!s||!raw.sync)return;
    const role=id=>d.nodes.find(n=>n.id===id)?.role;
    const ref=s.triggers.find(t=>t.from===role(e.from)&&t.to===role(e.to));
    for(const k of ref?.sync||[]){
      if(!own(raw.sync,k)||e[k]!==raw.sync[k])continue;
      (e.sync??={})[k]=e[k]=ref[k];
    }
  }
  // Only the rubric needs the reference cost. The live run reads the
  // editable coefficient and target on the event link itself.
  function eventWorkFloors(d,s){
    const floors=new Map();
    for(const ref of s.triggers){
      const rule=ref.contract?.windowWork;
      if(!rule)continue;
      const id=k=>d.nodes.find(n=>n.role===k)?.id;
      const e=d.triggers?.find(e=>e.enabled&&e.mode==='window'&&e.from===id(ref.from)&&e.to===id(ref.to));
      if(e)floors.set(rule.role,rule.perSecond*1000/e.windowMs);
    }
    return floors;
  }
  function eventJournal(d,result){
    const s=specOf(d);
    // This compatibility view is read-only. No assessment can create
    // work, change clocks, or otherwise mutate the simulation.
    const journal={};let first=Infinity;
    for(const ref of s.triggers){
      const edges=d.triggers?.filter(e=>e.enabled&&d.nodes.some(n=>n.id===e.from&&n.role===ref.from)&&
        d.nodes.some(n=>n.id===e.to&&n.role===ref.to))||[];
      for(const e of edges){
        const r=result.events?.[e.id];
        if(!r)continue;
        journal.requested=(journal.requested||0)+r.planned;
        const at=r.firstSuccess??(r.firstDispatch??Infinity)+1e9;
        if(at>first)continue;
        first=at;
        Object.assign(journal,{sample:r.firstGate,pending:r.firstMatch,firstEvaluation:r.firstEvaluation,
          fire:r.firstFire,received:result.lanes[ref.to]?.firstDelivery,delay:e.delayMs,hold:e.holdMs});
      }
    }
    return journal;
  }
  function workload(raw,n,d,source){
    const effect=source?copy(source):{};
    if(source?.read){
      effect.read={default:source.read.default};
      for(const item of d.nodes)if(item.role&&own(source.read,item.role))effect.read[item.id]=source.read[item.role];
    }
    if(own(raw,'work')){
      assert(!L.isSource(n)&&raw.work&&typeof raw.work==='object'&&!Array.isArray(raw.work),'额外开销仅用于处理组件。');
      const work=n.work={};
      for(const [k,hi] of [['cpu',3600000],['ram',1e9],['volume',1e12],['readMs',3600000]])if(own(raw.work,k)){
        const v=raw.work[k];assert(Number.isFinite(v)&&v>=0&&v<=hi,'无效的额外开销 · '+k);
        work[k]=v;
        if(k==='readMs'){
          assert(n.type==='prometheus','专用读取成本仅用于时序库。');
          effect.read={default:v};
        }else effect[k]=v;
      }
      if(own(raw.work,'io')){
        const io=raw.work.io;
        assert(io&&['write','read','scan','put','get','publish'].includes(io.when)&&
          [io.ops,io.bytes].every(v=>Number.isFinite(v)&&v>=0&&v<=1e9),'每次操作的额外 I/O 无效。');
        effect.io=work.io={when:io.when,ops:io.ops,bytes:io.bytes};
      }
    }
    if(Object.keys(effect).length)Object.defineProperty(n,'extraLoad',{value:{cpu:0,ram:0,volume:0,...effect}});
  }
  // Bake live work costs, clocks and placement into an ordinary canvas. No
  // case id, source names or grading roles are needed to replay the traffic.
  function portable(design){
    const d=L.validate(design),next=copy(d);
    delete next.arch;
    for(const [i,n] of next.nodes.entries()){
      const cost=d.nodes[i].extraLoad;
      if(cost){
        const {read,baseCpu,...work}=cost;
        if(baseCpu!=null)work.cpu=baseCpu;
        n.work=work;
        if(read){
          n.work.readMs=read.default;
          for(const e of [...next.edges,...(next.triggers||[])])if(e.to===n.id&&e.access==='read')e.readMs??=read[e.from]??read.default;
        }
      }
      delete n.role;
    }
    for(const e of next.triggers||[])delete e.sync;
    return L.validate(next);
  }
  function supportsAccess(n,op){
    const family=L.familyOf(n);
    if(op==='scan')return family==='db';
    return (op==='read'||op==='write')&&(['store','db'].includes(family)||['prometheus','zset'].includes(n.type));
  }
  function extend(original,d){
    let s;
    if(own(original,'arch')){
      const a=original.arch;
      assert(a&&a.version===1&&a.settings,'未知的架构练习版本');
      assert(a.plan==null||['a','b'].includes(a.plan),'未知的参考版本');
      s=blueprint(a.id,a.level,a.settings,a.plan==='b');
      d.arch={version:1,id:s.id,level:s.level,plan:s.alt?'b':'a',settings:{...s.settings}};
    }
    for(const [i,n] of d.nodes.entries()){
      const raw=original.nodes[i];
      if(own(raw,'clock')){
        const c=raw.clock;
        assert(L.isSource(n)&&c&&['steady','pulse','event'].includes(c.mode)&&Number.isInteger(c.every)&&
          c.every>=1&&c.every<=300&&Number.isInteger(c.offset)&&c.offset>=0&&c.offset<c.every,
          '独立时钟仅用于流量源，周期 1–300 秒，起始偏移需小于周期。');
        n.clock={mode:c.mode,every:c.every,offset:c.offset};
      }
      if(raw.role!=null){
        const r=s?.roles[raw.role];
        assert(typeof raw.role==='string'&&r&&r.types.includes(n.type),'职责与技术不兼容。请先调整职责或选择兼容技术。');
        n.role=r.key;
        if(r.bind){
          const dormant=n.clock?.mode==='event';
          r.bind(n);if(dormant)n.clock=L.Events.clock();
        }
      }
    }
    for(const [i,n] of d.nodes.entries())workload(original.nodes[i],n,d,s?.effects[n.role]);
    for(const [i,e] of d.edges.entries()){
      const op=original.edges[i].access;
      if(op!=null){
        const target=d.nodes.find(n=>n.id===e.to);
        assert(target&&supportsAccess(target,op),'连线目标不支持这种读写操作。全表扫描只适用于数据库。');
        e.access=op;
      }
      const readMs=original.edges[i].readMs;
      if(readMs!=null){
        const n=d.nodes.find(n=>n.id===e.to);
        assert(op==='read'&&n.type==='prometheus'&&Number.isFinite(readMs)&&readMs>=0&&readMs<=3600000,
          '按来源计算读取的开销仅用于时序库的读取连接。');
        e.readMs=readMs;
        if(!n.extraLoad?.read)assert(false,'请先在时序库上启用专用读取成本。');
        n.extraLoad.read[e.from]=readMs;
      }
    }
  }
  const upperOnly={objects:['gc'],vod:['version'],metrics:['absent','resolution'],hotel:['late','minutes'],wallet:['key'],drive:['cursor','life'],exchange:['replay','snapshot'],image:['prefix'],video:['key'],mail:['cursor'],maps:['assign']};
  const decisionFields=s=>s.controls.filter(f=>(s.plus||!upperOnly[s.id]?.includes(f.key))&&
    (s.pro||s.id!=='maps'||f.key!=='off'));
  // Change only dimensions owned by the decision. Preserve deployment,
  // user wiring, overridden labels and unrelated calibrated parameters.
  function revise(d,changes){
    const s=specOf(d),next=copy(d);
    Object.assign(next.arch.settings,changes);
    const revised=specOf(next);
    const role=id=>d.nodes.find(n=>n.id===id)?.role;
    for(const e of next.edges){
      const from=role(e.from),to=role(e.to);
      const match=x=>x.from===from&&x.to===to;
      const before=s.edges.find(match),after=revised.edges.find(match);
      if(!before||!after)continue;
      for(const k of ['calls','kb','label'])if(before[k]!==after[k]&&after[k]!=null){
        if(k!=='label'||!e.label||e.label===before.label)e[k]=after[k];
      }
    }
    if(s.id==='board'&&s.settings.take!==revised.settings.take){
      const rank=next.nodes.find(n=>n.role==='rank');
      if(rank)rank.tune={...rank.tune,returned:revised.settings.take};
    }
    return L.validate(next);
  }
  const A={lessons,levels,decisionFields,revise,supportsAccess,split,blueprint,specOf,recipe,arrange,designFor,blankFor,assignHost,steps,addStep,extend,copy,triggerFor,legacyTriggers,syncTrigger,eventWorkFloors,eventJournal,portable,
    define(id,build){assert(own(L.interviews,id)&&!lessons[id],'重复的架构案例 '+id);lessons[id]=build;}};
  L.Arch=A;
})();
