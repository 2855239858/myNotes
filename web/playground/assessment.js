/* Review service semantics first, then replay a common workload. A passing
 * design can differ from the reference in products, placement and topology. */
(() => {
  'use strict';
  const L=globalThis.DesignLab;
  const names=ns=>ns.map(n=>n.name).join('、');
  const app=job=>n=>L.familyOf(n)==='app'&&n.p.job===job;
  const lookup=n=>app('query')(n)||n.type==='gateway';
  const db=n=>L.familyOf(n)==='db'&&n.type!=='sqlite';
  const stored=n=>L.familyOf(n)==='store';
  const candidate=n=>db(n)||['elastic','vector'].includes(n.type);
  const cache=n=>L.familyOf(n)==='cache';
  const stream=n=>L.familyOf(n)==='stream';
  const early=n=>L.isBroker(n)&&n.p.early;
  const active=e=>e.weight>0;
  const seeds=[42,43];
  const fmt=(v,d=2)=>v==null?'无样本':v.toLocaleString('en-US',{maximumFractionDigits:d});
  function checkInterview(input,id){
    L.assert(L.own(L.interviews,id),'请先选一道面试题');
    const q=L.interviews[id],d=L.validate(input),starter=L.interviewDesign(id);
    const {map,out,order,roots}=L.graph(d),checks=[];
    const check=(pass,title,detail,owner='',field='',scope='part')=>{
      checks.push({pass:!!pass,title,detail,owner,field,scope});
    };
    const end=map.get('end');
    const anchors=starter.nodes.every(n=>map.has(n.id));
    check(anchors&&roots.length===1&&roots[0].id==='src'&&roots[0].type===q.source,
      '输入与交付点',anchors?'保留题目给定的唯一流量源，多余的入口会稀释统计。':'缺少题目给定的组件。重置起始图可恢复输入与交付点。');
    if(!checks[0].pass)return checks;
    const links=n=>n.p.policy==='split'?out.get(n.id).filter(active):out.get(n.id);
    // A split chooses one path, while serial and parallel fanout require
    // every branch. Cap counts above the largest possible required fanout.
    function paths(match,stop=false){
      const counts=new Map();
      for(const n of [...order].reverse()){
        const own=Number(match(n)),es=links(n);
        const branch=i=>es.map(e=>counts.get(e.to)[i]*e.calls);
        const sum=xs=>xs.reduce((s,v)=>s+v,0);
        const score=i=>!es.length||own&&stop?own:Math.min(4,own+
          (n.p.policy==='split'?(i?Math.max:Math.min)(...branch(i)):sum(branch(i))));
        counts.set(n.id,[score(0),score(1)]);
      }
      return counts;
    }
    const reachable=(from,to,avoid=()=>false)=>{
      const seen=new Set([from]);
      for(const n of order)if(seen.has(n.id)&&!avoid(n)){
        if(n.id===to)return true;
        for(const e of links(n))seen.add(e.to);
      }
      return false;
    };
    const through=(to,required,from='src')=>reachable(from,to)&&!reachable(from,to,required);
    const commonEntry=required=>d.nodes.every(n=>{
      if(n.p.policy==='split'||links(n).length<2)return true;
      return through(n.id,required);
    });
    const unused=d.nodes.filter(n=>!reachable('src',n.id));
    const outputs=starter.nodes.filter(n=>!['src','original'].includes(n.id));
    const leaves=d.nodes.filter(n=>!links(n).length&&!outputs.some(v=>v.id===n.id));
    const problems=[],invalid=L.preflight(d,v=>problems.push(v));
    const issue=problems[0];
    const target=issue?.code==='weight'?[issue.edges[0],'weight','edge']:
      issue?.code==='output'?[issue.nodes[0],'output','output']:
      issue?.code==='keda'?[issue.nodes[0],'place','place']:
      [issue?.nodes[0]||unused[0]?.id||leaves[0]?.id];
    check(!invalid.length&&!unused.length&&!leaves.length,'所有组件都在有效路径中',
      invalid[0]||(unused.length?names(unused)+' 没有正权重输入。':leaves.length?names(leaves)+' 尚未连接到指定输出。':'无悬空或无效分支。'),
      ...target);
    for(const target of starter.nodes.filter(n=>n.id!=='src')){
      const expected=id==='chat'&&target.id==='end'?3:1;
      const [low,high]=paths(n=>n.id===target.id,true).get('src');
      const leaf=target.id==='original'||!out.get(target.id).length;
      const actual=low===4?'至少 4':low===high?low:low+'–'+(high===4?'4+':high);
      const grouped=id==='aggregate'&&target.id==='end';
      check(low===expected&&high===expected&&leaf,grouped?'每个非空窗口一次提交':target.name+' × '+expected,
        !leaf?'交付点应当结束这条路径，不能再接无关下游。':(grouped?'合并前每条输入应进入一条计数路径，当前为 '+actual+' 条。合并后以窗口为单位写入。':'每次入口预计调用 '+actual+' 次（按全部未命中计算）。')+
        (expected===3?'选中连线，将调用次数设为 3。':expected!==low||expected!==high?'检查分支策略、权重及重复连线。':''),target.id);
    }
    if(unused.length||invalid.length||leaves.length)return checks;
    const filters=d.nodes.filter(n=>stream(n)&&n.p.keep!==100);
    const combined=d.nodes.find(n=>stream(n)&&n.p.windowMs>0&&L.tune(n).emit==='count');
    if(combined&&id!=='aggregate')check(false,'保留逐条交付','汇总改变了下游调用次数。请把窗口输出改回逐条转发。',combined.id,'emit','tune');
    check(!filters.length,'保留每次输入',filters.length?names(filters)+' 会过滤记录。把输出比例调到 100%。':'没有把过滤掉的记录当作已完成。',
      filters[0]?.id,'keep');
    const queues=d.nodes.filter(L.isBroker),front=queues.filter(early);
    if(q.delivery){
      const [lo,hi]=paths(early).get('src');
      const ok=lo===1&&hi===1&&through('end',early)&&queues.length===front.length;
      check(ok,'一次受理，一次后台交付',ok?'每条路径有一次提前确认。':'每条路径要通过一层队列，启用「入队成功就返回」。多级提前确认无法代表同一笔业务。',
        queues.find(n=>!early(n))?.id||front[0]?.id,'early');
    }else check(!front.length,'等待全部必需结果',front.length?'关闭 '+names(front)+' 的提前返回，否则调用方无法确认结果。':'所有必需分支均同步等待。',front[0]?.id,'early');
    const caches=d.nodes.filter(cache),limit=id==='product'?'goods':'end';
    const badCache=caches.filter(n=>q.hit==null||!reachable(n.id,limit)||id==='product'&&reachable(n.id,'end')||
      id!=='video'&&!through(n.id,lookup)||caches.some(m=>m!==n&&reachable(n.id,m.id)));
    check(!badCache.length,'缓存不能跳过必需工作',badCache.length?names(badCache)+' 命中即结束该分支。'+
      (q.hit==null?'本题不允许跳过后续处理。':id==='product'?'只在商品查询服务后的资料支路缓存，库存必须每次回源。':'处理请求后最多放一层缓存，不可串接多层虚增命中率。'):'所有命中路径满足本题范围。',badCache[0]?.id);
    function read(n,strict=false){
      const t=L.tune(n);
      check(db(n)&&!n.p.write&&!n.p.scan,'按键读取 · '+n.name,'选持久数据库（SQLite 样本为内存表），写入和全表扫描都应为 0%。',n.id,
        !db(n)?'type':n.p.write?'write':'scan');
      if(strict&&n.type==='dynamo')check(t.consistency==='strong','库存读取模式','库存需要强一致读，核对读单位消耗。',n.id,'consistency','tune');
      if(strict&&n.type==='cassandra')check(L.required(n,t,'read')+L.required(n,t,'write')>t.voters,'库存读写副本相交','调整读写确认数，使 R + W > RF。相交本身不能保证线性一致性。',n.id,'readCL','tune');
    }
    function write(n){
      const t=L.tune(n);
      check(db(n)&&n.p.write===100,(id==='aggregate'?'按窗口写入 · ':'逐条写入 · ')+n.name,'选持久数据库，将写入比例调至 100%，不做扫描。',n.id,db(n)?'write':'type');
      if(t.flush)check(t.flush==='sync','等待本地提交','异步刷盘存在丢失窗口。请改为同步提交。',n.id,'flush','tune');
    }
    if(q.course){
      L.checkCourse(id,d,{check,through,paths,links,read,write,app,lookup,db,stored,stream,early,map,end,queues});
      return checks;
    }
    if(['short','suggest','product'].includes(id)){
      check(through('end',lookup)&&(id!=='product'||through('goods',lookup)&&commonEntry(lookup)),'请求处理',
        id==='product'?'先进入共同的查询服务或网关，再发起两项查询。':'在数据源之前先用 API 网关或「查询与组装」服务处理请求。');
    }
    if(id==='short')read(end);
    if(id==='suggest')check(end.type==='elastic','前缀检索','使用文本索引，向量相似度不能直接验证前缀匹配。',end.id,'type');
    if(id==='product'){read(map.get('goods'));read(end,true);}
    if(id==='video'){
      check(through('end',n=>cache(n)||lookup(n)||n.type==='lb'),'分片分发入口','设置缓存、代理网关、负载均衡或查询服务。');
      check(stored(end)&&L.tune(end).action==='get','读取源站','源站需要从对象存储读取分片。',end.id,'action','tune');
    }
    if(id==='feed'){
      check(through('end',candidate)&&paths(candidate).get('src')[1]===1,'候选召回','每次排序前需要一次候选读取，可选持久数据库、文本或向量检索。');
      for(const n of d.nodes.filter(db))read(n);
      check(app('rank')(end),'个性化排序','把交付点的业务设为「候选排序」。',end.id,'job');
    }
    if(id==='notify'||id==='chat'){
      const extra=d.nodes.find(n=>n!==end&&app('notify')(n));
      check(app('notify')(end)&&!extra,'推送回执',extra?extra.name+' 也在执行推送。只让给定的推送端发送消息，避免重复通知。':
        '把推送端的业务设为「消息推送」。',extra?.id||end.id,'job');
    }
    if(id==='chat'){
      const socket=n=>n.type==='socket';
      check(through('history',socket)&&through('end',socket)&&commonEntry(socket),'双向连接入口','消息要先经过共同的 WebSocket 接入，再入库和推送。');
      write(map.get('history'));
    }
    if(id==='image'){
      const original=map.get('original');
      for(const n of [original,end])check(stored(n)&&L.tune(n).action==='put','写入 · '+n.name,'请将对象操作改为写入。',n.id,'action','tune');
      const premature=d.nodes.find(n=>app('encode')(n)&&!through(n.id,early));
      check(!premature&&front.length&&through('end',n=>n.id==='original')&&front.every(n=>through(n.id,v=>v.id==='original')&&through('end',app('encode'),n.id)),
        '先存原图，再受理和转码',premature?premature.name+' 提前转码。保存完整原图并入队后，才能缩小图片。':
          '原图存储之后连接队列，消费者执行「媒体转码」后才能写入小图。',premature?.id,'job');
    }
    if(id==='payment'){
      const verify=app('order'),plan=L.analyze(d).plan;
      const debit=d.nodes.find(app('payment'));
      check(!debit,'只处理回执','交易已完成。移除「支付调用」，避免再次扣款。',debit?.id,'job');
      check(through('end',verify),'校验回执','所有账本写入路径须先执行「订单校验」。');
      write(end);
      check(['mysql','postgres'].includes(end.type)&&plan.nodes.get(end.id).max===1,'单写入口','本题只模拟 MySQL 或 PostgreSQL 的一个写入者，不用多份独立账本分流。',end.id,'copies');
      const hosts=new Set(),placements=new Map();
      for(const n of d.nodes){
        const assigned=plan.nodes.get(n.id).usable.filter(v=>v.initial).map(v=>v.host);
        placements.set(n.id,assigned);
        if(verify(n))for(const host of assigned)hosts.add(host);
      }
      // A decorative, tiny-weight branch cannot rescue a failed pool.
      // Only a health-aware dispatcher can skip a directly failed upstream.
      const survives=failed=>{
        const alive=n=>verify(n)?placements.get(n.id).some(h=>h!==failed):!placements.get(n.id).length||placements.get(n.id).some(h=>h!==failed);
        const viable=new Map();
        for(const n of [...order].reverse()){
          const health=n.p.policy==='split'&&(L.isBroker(n)||n.type==='lb'&&L.tune(n).balance!=='weighted');
          const es=links(n).filter(e=>!health||alive(map.get(e.to)));
          viable.set(n.id,alive(n)&&(n===end||es.length>0&&es.every(e=>viable.get(e.to))));
        }
        return viable.get('src');
      };
      const isolated=hosts.size>=2&&[...hosts].every(survives);
      check(isolated,'校验层跨机部署','当前有 '+hosts.size+' 个校验故障域。移除任一校验主机后，每条仍会被选中的路径都必须能完成记账。请分散实例，或让负载均衡跳过失效后端。',d.nodes.find(verify)?.id,'place','place');
    }
    if(id==='clicks'){
      check(front.length&&front.every(n=>through('end',stream,n.id)),'流式处理','在队列和归档之间加入流处理，保留每条明细。');
      write(end);
    }
    return checks;
  }
  // Local what-if controls remain editable. The examiner owns arrivals,
  // lower bounds on work, payloads and latency, and the fault schedule.
  function interviewRun(input,id,stage,seed,normalized=new Set(),payloadFloor=new Map()){
    const d=L.validate(input),q=L.interviews[id],shock=stage.key==='shock';
    d.flow={...L.profile(),mode:'steady',seconds:stage.seconds,begin:2,length:3,drain:5,seed};
    d.goals={...L.goalDefaults,p95:q.ms,slo:q.timely,success:q.success};
    const entry=d.nodes.find(n=>n.id==='src');
    entry.p={...L.defaults(q.source),rps:stage.rps,kb:q.kb,policy:entry.p.policy,data:q.input};
    delete entry.tune;
    for(const h of d.hosts||[])h.down=0;
    function floor(obj,key,min,name){
      if(obj[key]<min){obj[key]=min;normalized.add(name);}
    }
    for(const n of d.nodes){
      if(L.isSource(n))continue;
      const p=n.p,base=L.defaults(n.type),t=L.tune(n);
      p.fault='off';
      floor(p,'ms',p.job?L.jobs[p.job][1]:base.ms,n.name+' · 本地处理');
      floor(p,'cv',base.cv,n.name+' · 耗时波动');
      if(L.familyOf(n)==='db')floor(p,'writeMs',base.writeMs,n.name+' · 写入');
      if(t.cpuPct!=null){
        floor(t,'cpuPct',100,n.name+' · CPU 占比');
        floor(t,'rss',L.tune({...n,tune:null}).rss,n.name+' · 常驻内存');
      }
      if(id==='payment'&&n.id==='end')floor(t,'flushMs',1,n.name+' · 刷盘');
      if(t.itemKB!=null)floor(t,'itemKB',q.kb,n.name+' · 单项大小');
      if(cache(n)){
        if(p.hit>q.hit)normalized.add(n.name+' · 命中率');
        p.hit=Math.min(p.hit,shock&&q.cold!=null?q.cold:q.hit);
      }
      n.tune=t;
      if(q.course)L.courseRun(id,n,t,shock,normalized,floor);
      if(!shock)continue;
      const fault=(kind,down=3,slow=2)=>Object.assign(p,{fault:kind,at:2,down,slow});
      if(id==='product'&&n.id==='end')fault('slow',3,4);
      if(id==='notify'&&n.id==='end')fault('all',2);
      if(id==='feed'&&n.id==='end')fault('slow');
      if(id==='chat'&&n.type==='socket')fault('one');
      if(id==='image'&&app('encode')(n))fault('slow');
      if(id==='clicks'&&n.id==='end')fault('slow',3,3);
      if(id==='suggest'&&n.id==='end')p.units=Math.min(L.ranges.units[1],p.units*2);
    }
    const {map,out,order}=L.graph(d);
    const bytes=new Map([['src',q.kb]]);
    const smallest=new Map([['src',L.inputKB(entry)]]);
    for(const n of order){
      const min=id==='image'&&app('encode')(n)?16:id==='feed'&&candidate(n)?16:
        id==='vod'&&app('encode')(n)?128:id==='crawler'&&app('fetch')(n)?32:bytes.get(n.id)||q.kb;
      for(const e of out.get(n.id)){
        // Keep 0 as inherit. In particular, never shrink a larger packet
        // after a hop or erase differences between two incoming routes.
        const explicit=e.kb||n.p.kb;
        const actual=explicit||smallest.get(n.id);
        const grow=actual<min;
        if(grow||e.delay<.4)normalized.add(n.name+' → '+map.get(e.to).name+' · 大小或延迟');
        if(grow&&explicit)e.kb=min;
        // A candidate producer can receive both small and large requests.
        // Apply its floor per call without reducing a larger inherited size.
        if(grow&&!explicit)payloadFloor.set(e.id,min);
        e.delay=Math.max(.4,e.delay);
        bytes.set(e.to,Math.max(bytes.get(e.to)||0,min));
        smallest.set(e.to,Math.min(smallest.get(e.to)??Infinity,Math.max(min,actual)));
      }
    }
    if(shock&&id==='payment'){
      const a=L.analyze(d),weights=new Map();
      for(const n of d.nodes.filter(app('order'))){
        const slots=a.plan.nodes.get(n.id).usable.filter(v=>v.initial);
        for(const slot of slots)weights.set(slot.host,(weights.get(slot.host)||0)+a.stat.get(n.id).ratio/slots.length);
      }
      const [hot]=[...weights].sort((a,b)=>b[1]-a[1]);
      if(hot){
        const m=a.plan.machines.get(hot[0]);
        if(L.metal(m.kind))Object.assign(d.hosts.find(h=>h.id===m.group),{at:2,down:3,victim:m.position+1});
        else Object.assign(map.get(m.members[0].id).p,{fault:'one',at:2,down:3});
      }
    }
    return L.validate(d);
  }
  // Explicit teaching weights. Charge shared machines only once, including
  // idle paid capacity. Per-process quotas are separate from host resources.
  function interviewCost(d,a,r){
    const time=r.observedMs/1000,totals={machines:0,cloud:0,managed:0,slots:0,links:0};
    let hosts=0,cores=0,ram=0;
    const workload=r.resources.workloads,owners=[];
    for(const m of a.plan.machines.values()){
      if(m.kind!=='private'&&!L.metal(m.kind))continue;
      const h=m.spec;
      hosts++;cores+=h.cores;ram+=h.ram;
      const value=time*(1+h.cores+h.ram/4096+h.storage/500+h.diskMB/250+h.iops/6000+h.nic/2000+h.files/131072);
      totals.machines+=value;
      owners.push({name:m.label,value,id:m.group||m.members[0]?.id,kind:m.group?'host':'node'});
    }
    for(const n of d.nodes){
      if(L.isSource(n))continue;
      const c=a.plan.nodes.get(n.id),p=n.p,w=workload[n.id];
      const calls=r.nodes[n.id].arrived;
      const billing=c.dynamic?w.liveMs/1000:c.max*time;
      totals.slots+=billing*(.1+c.lanes/50)+time*(p.queue/100000+(p.buffer||0)/100000);
      if(c.managed){
        const value=billing*(1+(c.t.keys||1)/2)+calls/1000;
        totals.managed+=value;
        owners.push({name:n.name,value,id:n.id,kind:'node'});
      }
      if(c.type==='lambda'||c.type==='run'){
        const value=1.25*billing*(1+c.h.podCPU+c.h.podRAM/4096)+calls/1000;
        totals.cloud+=value;
        owners.push({name:n.name,value,id:c.h.id,kind:'host'});
      }
    }
    for(const e of d.edges)totals.links+=time*e.mbps/10000+r.links[e.id].bytes/1073741824;
    for(const e of d.triggers||[])if(e.enabled&&!L.isSource(d.nodes.find(n=>n.id===e.to)))
      totals.links+=time*e.mbps/10000+(r.events?.[e.id]?.network?.bytes||0)/1073741824;
    const total=Object.values(totals).reduce((a,b)=>a+b,0);
    return {totals,hosts,cores,ram,total,top:owners.sort((a,b)=>b.value-a.value)[0]};
  }
  function oneRun(d,q,stage,payloadFloor){
    const a=L.analyze(d,payloadFloor);
    const expected={end:q.id==='chat'?3:1};
    if(q.id==='product')expected.goods=1;
    if(q.id==='image'||q.id==='vod')expected.original=1;
    if(q.id==='chat')expected.history=1;
    if(q.id==='charge')expected._payment=1;
    const attempts=q.id==='charge'?Object.fromEntries(d.nodes.filter(app('payment')).map(n=>[n.id,'_payment'])):undefined;
    const receipts={expected,cached:q.id==='product'?'goods':'end',attempts};
    const r=L.simulate(d,{trace:false,light:true,deliveryMs:q.delivery,receipts,quotaArrivals:true,payloadFloor});
    const pct=n=>r.sent?100*n/r.sent:0,delivery=r.delivery;
    const success=pct(r.ok),onTime=pct(r.timely),complete=r.receipts.complete;
    const useful=r.receipts.useful;
    const output=complete/stage.seconds,good=pct(useful),rate=useful/stage.seconds;
    const background=r.background,cost=interviewCost(d,a,r);
    const p95=r.p95,checks=[
      ['入口 P95',p95,q.ms,'≤','ms'],['成功比例',success,q.success,'≥','%'],
      ['按时响应',onTime,q.timely,'≥','%'],['输入期间成功吞吐',r.throughput,stage.rps*.97,'≥','RPS'],
      ['按期完整交付',rate,stage.rps*q.timely/100,'≥','次/s']
    ];
    if(delivery)checks.push(['交付 P95',delivery.p95,q.delivery,'≤','ms'],
      ['最终交付比例',pct(complete),q.success,'≥','%'],['截止未确认',background.pending,0,'≤','条']);
    if(q.id==='aggregate'){
      const summaries=Object.values(r.nodes).reduce((sum,s)=>sum+s.summaries,0);
      const included=Object.values(r.nodes).reduce((sum,s)=>sum+s.included,0);
      checks.push(['生成的非空窗口',summaries,Math.ceil(r.observedMs/100),'≤','条'],
        ['未成功写入的窗口',r.nodes.end.dropped,0,'≤','条'],
        ['窗口与提交次数差异',Math.abs(r.nodes.end.arrived-summaries),0,'≤','条'],
        ['汇总覆盖条数与输入差异',Math.abs(included-r.sent),0,'≤','条']);
    }
    checks.push(['重复交付的请求',r.receipts.duplicate,0,'≤','笔'],['已报完成却缺少输出',r.receipts.missing,0,'≤','笔']);
    const tests=checks.map(([label,value,target,dir,unit])=>({label,value,target,dir,unit,
      pass:value!=null&&(dir==='≤'?value<=target+1e-9:value+1e-9>=target)}));
    const hints=L.diagnose(d,a,r).issues.filter(v=>v.level!=='info'&&!v.code.startsWith('goal.'));
    const serious=hints.find(v=>v.level==='bad'&&v.code!=='fault.crash'&&v.code!=='fault.down');
    const problem=serious||hints.find(v=>v.code==='bound')||hints[0];
    const failure=Object.entries(r.nodes).filter(([,n])=>n.dropped).sort((a,b)=>b[1].dropped-a[1].dropped)[0];
    const bottleneck=a.bottleneck;
    const focus=problem?.targets.find(t=>t.scope!=='flow'&&t.scope!=='goal'&&t.key!=='fault'&&t.key!=='at'&&t.key!=='down');
    const slowest=d.nodes.filter(n=>!L.isSource(n)).sort((a,b)=>r.nodes[b.id].meanWait-r.nodes[a.id].meanWait)[0];
    const backlog=d.nodes.filter(L.isBroker).reduce((v,n)=>v+r.nodes[n.id].peakBuffer,0);
    const visited=d.nodes.map(n=>{
      const s=r.nodes[n.id];
      return {id:n.id,arrived:s.arrived,served:s.served,fail:s.dropped,hits:s.hits,acked:s.acked,
        wait:s.meanWait,buffer:s.peakBuffer,confirmed:s.published,peak: r.resources.workloads[n.id].peakOnline};
    });
    const cause=r.receipts.duplicate?{title:q.id==='charge'?'渠道调用或结果提交重复':'一次输入产生了多余的成功输出',detail:q.id==='charge'?
      '核对同一入口请求触发的渠道调用次数。账本提交失败后不能重放整段支付流程。先按幂等标识查询渠道结果。':'检查重试范围。一个分支失败时重放整组会重复推送或写入。缩小重试范围，并在实际服务验证业务幂等。'}:
      problem?{title:problem.title,detail:problem.detail,evidence:problem.evidence,focus}:
      {title:'核对排队与慢路径',detail:'比较入口等待、处理时间和交付时限，逐段检查调用。'};
    return {seed:d.flow.seed,pass:tests.every(v=>v.pass),tests,p95,success,onTime,good,complete,useful,
      sent:r.sent,failed:r.failed,open:r.open,output,rate,throughput:r.throughput,backend:delivery?.p95,
      published:background.published,acked:background.acked,pending:background.pending,exhausted:background.failed,
      observed:r.observedMs,backlog,cost,visited,cause,
      failure:failure&&{id:failure[0],count:failure[1].dropped},
      wait:slowest&&{id:slowest.id,ms:r.nodes[slowest.id].meanWait},
      bound:bottleneck&&{id:bottleneck.id,label:bottleneck.name,kind:bottleneck.kind,cap:bottleneck.cap}};
  }
  function stageSummary(stage,runs){
    // Show the least favorable result per metric and retain both raw runs.
    const tests=runs[0].tests.map((_,idx)=>runs.map(row=>({...row.tests[idx],seed:row.seed})).reduce((a,b)=>
      a.value==null?a:b.value==null?b:(a.dir==='≤'?a.value>=b.value:a.value<=b.value)?a:b));
    return {...stage,pass:runs.every(row=>row.pass),runs,tests};
  }
  function benchmark(input,id,progress,cut=false){
    const q=L.interviews[id],normalized=new Set(),stages=[];
    const totals={machines:0,cloud:0,managed:0,slots:0,links:0};
    let sent=0,useful=0,total=0;
    for(const stage of L.interviewStages(q)){
      const runs=[];
      for(const seed of seeds){
        const floor=new Map(),d=interviewRun(input,id,stage,seed,normalized,floor);
        progress?.(stage,seed);
        const row=oneRun(d,q,stage,floor);
        if(cut&&!row.pass)return null;
        runs.push(row);
        sent+=row.sent;useful+=row.useful;total+=row.cost.total;
        for(const key of Object.keys(totals))totals[key]+=row.cost.totals[key];
      }
      stages.push(stageSummary(stage,runs));
    }
    const performance=stages.every(v=>v.pass),unit=useful?1000*total/useful:null;
    const economical=unit!=null&&unit<=q.cap;
    return {performance,economical,pass:performance&&economical,stages,normalized:[...normalized],totals,
      sent,useful,total,unit,peak:stages[1].runs[0].cost,delivered:100*useful/sent};
  }
  function applyReduction(input,step){
    const d=L.validate(input);
    const obj=step.scope==='host'?d.hosts?.find(v=>v.id===step.owner):d.nodes.find(v=>v.id===step.owner)?.p;
    L.assert(obj&&obj[step.key]===step.before,'设计已修改，请重新评审');
    obj[step.key]=step.value;
    return L.validate(d);
  }
  function tryReducing(d,id,current,report){
    const plan=L.analyze(d).plan;
    const choices=[];
    function offer(scope,item,key,label,min,weight){
      const before=(scope==='host'?item:item.p)[key];
      if(before<=min)return;
      const value=Math.max(min,Math.floor(before*.7));
      if(value>=before)return;
      const add=v=>choices.push({scope,owner:item.id,key,before,value:v,label,name:L.diagnosticName(d,item),weight:(before-v)*weight});
      if(value>Math.max(min,2))add(Math.max(min,2));
      add(value);
    }
    for(const h of d.hosts||[])if(L.metal(h.kind)){
      offer('host',h,'cores','每台 vCPU',1,h.units);
      offer('host',h,'units','主机数',Math.max(1,h.victim),h.cores+1);
    }
    for(const n of d.nodes)if(!L.isSource(n)){
      const c=plan.nodes.get(n.id),p=n.p;
      const min=Math.max(1,c.t.voters||0,c.t.queueType==='quorum'?3:1,
        id==='chat'&&n.type==='socket'||id==='payment'&&app('order')(n)?2:1);
      if(!c.dynamic)offer('part',n,'copies','固定实例数',min,c.type==='private'?c.lanes+3:1);
      if(c.lanes===p.lanes&&c.lanes>1)offer('part',n,'lanes','单实例并发',1,c.type==='private'?p.copies:.02);
    }
    choices.sort((a,b)=>b.weight-a.weight);
    let tested=0;
    for(const step of choices){
      if(tested===3)break;
      try{
        const trial=applyReduction(d,step);
        if(!checkInterview(trial,id).every(v=>v.pass))continue;
        const a=L.analyze(trial);
        // Do not recommend a cheaper configuration which loses a replica,
        // fault domain or explicit reliability guarantee.
        if([...a.plan.nodes.values()].some(c=>c.fit<c.initial&&!c.source&&!c.managed))continue;
        if([...a.plan.nodes.values()].some(c=>{
          const before=plan.nodes.get(c.id);
          return before.count>=2&&c.count<2&&!before.managed;
        }))continue;
        tested++;
        report?.({kind:'reduce',index:tested,label:step.name+' · '+step.label});
        const r=benchmark(trial,id,null,true);
        if(r?.performance&&r.unit<current.unit*.995)return {tested,step,unit:r.unit,
          peak:r.stages[1].tests[0].value,shock:r.stages[2].tests[0].value,delivered:r.delivered,pass:r.pass};
      }catch{/* A reduction can be invalid for this deployment. */}
    }
    return {tested};
  }
  function assessInterview(input,id,report,options={}){
    L.assert(L.own(L.interviews,id),'未知练习题');
    const reference=L.interviewDesign(id,true);
    const checks=options.reference?[]:checkInterview(input,id);
    const progress=kind=>(stage,seed)=>report?.({kind,label:stage.label,seed});
    let student=null,error='',reduction=null;
    if(!options.reference&&checks.every(v=>v.pass)){
      try{
        student=benchmark(input,id,progress('student'));
      }catch(e){error=e.message;}
    }
    const standard=benchmark(reference,id,progress('standard'));
    const alternative=benchmark(L.interviewAlternative(id),id,progress('alternative'));
    if(student?.performance&&options.optimize!==false)reduction=tryReducing(input,id,student,report);
    return {id,checks,student,standard,alternative,error,reduction};
  }
  Object.assign(L,{checkInterview,interviewRun,interviewCost,benchmark,assessInterview,applyReduction,interviewSeeds:seeds});
})();
