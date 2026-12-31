/* Companion architectures for the book workshops. A and B have the same
 * external contract. Nodes use editor presets, including measured overrides. */
(() => {
  'use strict';
  const L=globalThis.DesignLab;
  function courseDesign(id,reference=false,b=false){
    const q=L.interviews[id],d=L.example('empty');
    d.name=q.title;
    Object.assign(d.flow,{seconds:9,begin:2,length:3,factor:q.factor,drain:5});
    d.goals={...L.goalDefaults,p95:q.ms,success:q.success,slo:q.timely};
    const read={write:0,scan:0},write={write:100,scan:0};
    const make=(key,type,col,name,p={},tune,y=0)=>{
      const n=L.makeNode(key,type,236*col,y,name,p);
      if(p.job)Object.assign(n.p,{ms:L.jobs[p.job][1],data:L.jobs[p.job][2]});
      if(tune)n.tune=tune;
      d.nodes.push(n);
      return key;
    };
    const wire=(...ids)=>ids.slice(1).forEach((to,i)=>d.edges.push(L.makeEdge('w'+d.edges.length,ids[i],to)));
    const end=(type,col,name,p,t)=>make('end',type,col,name,p,t);
    const app=(key,col,name,job,lanes=2,copies=1,kb=0)=>make(key,'service',col,name,{job,lanes,copies,kb});
    const gate=(x=1)=>make('gateway','gateway',x,'接入网关',{lanes:2});
    const put=(key,type,col,name,lanes=4)=>make(key,type,col,name,{lanes},{action:'put'});
    const queue=(type,col,p={},t)=>make('jobs',type,col,L.catalog[type].title,{early:true,lanes:3,buffer:3000,...p},t);
    const filter=(col=1)=>app('dedup',col,'幂等校验','dedup',2);
    const ledger=(col,name,lanes=4,hot=0)=>end(id==='hotel'&&!b?'mysql':'postgres',col,name,{...write,lanes,hot},{flush:'sync',flushMs:1});
    make('src',q.source,0,q.input,{rps:q.avg,kb:q.kb,data:q.input});
    switch(id){
      case 'scale':
        end('mysql',b?3:4,'资料库',{...read,lanes:b?4:3});
        if(reference){
          wire('src',make('entry','lb',1,'均衡入口',{lanes:12}),app('query',2,'主页组装','query',4,2),
            ...(b?[]:[make('cache','redis',3,'主页缓存',{hit:80})]),'end');
        }
        break;
      case 'throttle':
        end('service',2,'受保护的查询',{job:'query',lanes:5,copies:1});
        if(reference)wire('src',make('rate','limiter',1,'租户限额',{limit:500,lanes:1},{algorithm:b?'fixed':'bucket',burst:60}),'end');
        break;
      case 'partition':{
        end('service',3,'结果组装',{job:'query',lanes:5,copies:1});
        if(reference){
          wire('src',make('router','ring',1,'按键路由',{lanes:1},{tokens:128}));
          const count=b?3:2;
          for(let i=0;i<count;i++){
            wire('router',make('part'+i,'mysql',2,'数据分片 '+(i+1),{...read,lanes:2},null,(i-(count-1)/2)*165),'end');
          }
        }
        break;
      }
      case 'kv':
        end(b?'mongo':'cassandra',2,'键值副本组',{...write,copies:3,lanes:3},b?{voters:3,majority:'majority',replicaMs:2}:
          {voters:3,writeCL:'majority',replicaMs:2});
        if(reference)wire('src',gate(),'end');
        break;
      case 'ids':
        end('snowflake',2,'批量发号',{copies:b?3:2},{bits:b?11:12,batch:128});
        if(reference)wire('src',gate(),'end');
        break;
      case 'crawler':
        put('end','s3',4,'页面归档');
        if(reference)wire('src',filter(),queue(b?'rabbit':'sqs',2,{lanes:2}),make('fetch','worker',3,'提取页面',{job:'fetch',lanes:8,kb:32}),'end');
        break;
      case 'vod':
        put('original',b?'minio':'s3',1,'原片存储',2);
        put('end','s3',4,'可播分片',2);
        if(reference)wire('src','original',queue('sqs',2,{lanes:1}),make('encode','worker',3,'制作分片',{job:'encode',lanes:10,kb:128}),'end');
        break;
      case 'drive':
        ledger(3,'文件版本');
        if(reference)wire('src',app('version',1,'同步检查','sync'),put('chunk',b?'minio':'s3',2,'不可变文件块',6),'end');
        break;
      case 'places':
        end('postgis',2,'半径内候选',{lanes:6});
        if(reference)wire('src',b?app('query',1,'坐标预处理','query',4):gate(),'end');
        break;
      case 'nearby':
        end('service',b?4:3,'权限与时效',{job:'location',lanes:3,copies:1});
        if(reference)wire('src',make('entry','socket',1,'位置通道',{lanes:2,copies:2}),...(b?[app('auth',2,'验证身份','auth',5)]:[]),
          make('where','postgis',b?3:2,'附近候选',{lanes:3},{density:300}),'end');
        break;
      case 'maps':
        end('osrm',2,'道路耗时矩阵',{lanes:b?4:8,copies:b?2:1},{origins:4,destinations:8});
        if(reference)wire('src',gate(),'end');
        break;
      case 'mq':
        end('worker',2,'任务执行',{lanes:5,job:'convert'});
        if(reference)wire('src',queue(b?'rabbit':'kafka',1,{copies:3,consumers:12,...(b?{}:{partitions:12})},
          b?{queueType:'quorum',replicaMs:2}:{voters:3,minISR:2,acks:'all',replicaMs:2}),'end');
        break;
      case 'metrics':
        end('service',2,'规则状态',{job:'alarm',lanes:3,copies:1});
        if(reference){
          wire('src',make('ts','prometheus',1,'监控采集',{lanes:2},{series:150000}),'end');
          d.hosts=[L.host('hMetrics','server','监控主机',{cores:4,ram:8192,reserve:512,storage:320})];
          for(const n of d.nodes)if(n.id==='ts'||!b&&n.id==='end')n.on=['hMetrics'];
        }
        break;
      case 'aggregate':
        ledger(4,'窗口计数',2);
        if(reference)wire('src',queue('rabbit',1,{lanes:3,consumers:16,prefetch:20}),filter(2),
          make('window',b?'spark':'flink',3,'窗口计数',{windowMs:100,keep:100,lanes:4},{emit:'count'}),'end');
        break;
      case 'hotel':
        ledger(2,'库存与预订',4,10);
        if(reference)wire('src',app('reserve',1,'校验日历','reserve',3),'end');
        break;
      case 'mail':
        end('smtp',2,'收件域中继',{lanes:b?10:16,copies:b?2:1},{domains:8,perDomain:10,reuseMail:b?2:10});
        if(reference)wire('src',queue('rabbit',1,{consumers:10,prefetch:4}),'end');
        break;
      case 'objects':
        ledger(3,'对象目录',2);
        if(reference)wire('src',gate(),make('data','minio',2,'纠删盘组',{lanes:3},{drives:b?10:6,parity:2,action:'put'}),'end');
        break;
      case 'board':
        end('zset',2,'全服总榜');
        if(reference)wire('src',app('dedup',1,'赛果核验','dedup',b?2:3,b?2:1),'end');
        break;
      case 'charge':
        ledger(b?4:3,'支付记录',2);
        if(reference){
          if(b){
            wire('src',filter(),make('pool','lb',2,'渠道分流',{lanes:14},{balance:'least'}));
            for(const i of [0,1])wire('pool',make('psp'+i,'service',3,'渠道客户端 '+(i+1),{job:'payment',lanes:5,copies:1},null,180*i-90),'end');
            d.hosts=[L.host('hPay','server','支付入口',{cores:3,ram:4096})];
            for(const n of d.nodes)if(['pool','dedup'].includes(n.id))n.on=['hPay'];
          }else wire('src',filter(),app('psp',2,'渠道客户端','payment',11),'end');
        }
        break;
      case 'wallet':
        ledger(3,'转账分录',4,5);
        if(reference)wire('src',filter(),app('verify',2,'借贷平衡','ledger',b?2:4,b?2:1),'end');
        break;
      case 'exchange':
        end('service',b?3:2,'单交易对撮合',{job:'match',copies:1,lanes:1});
        if(reference)wire('src',...(b?[app('order',1,'格式校验','order',10)]:[]),
          queue('kafka',b?2:1,{copies:3,lanes:3,partitions:1,consumers:1,early:false},{voters:3,minISR:2,acks:'all',replicaMs:2}),'end');
        break;
      default:throw Error('未登记的练习');
    }
    return L.validate(d);
  }
  function limiterProbe(node){
    const d=L.example('empty');
    d.flow={...L.profile(),mode:'steady',seconds:1,arrival:'fixed'};
    d.nodes=[L.makeNode('probe','http',0,0,'',{rps:2000,kb:1}),
      {...L.makeNode('rate','limiter',240,0,'',{limit:node.p.limit}),tune:{algorithm:L.tune(node).algorithm,burst:L.tune(node).burst}}];
    d.edges=[L.makeEdge('wire','probe','rate',{delay:0})];
    const r=L.simulate(d,{light:true,trace:false});
    return {admitted:r.ok,rejected:r.nodes.rate.faults.limit};
  }
  function checkCourse(id,d,ctx){
    const {check,through,paths,links,read,write,app,lookup,db,stored,stream,early,map,end,queues}=ctx;
    const {nodes}=d,source=map.get('src'),plan=L.analyze(d).plan;
    const is=type=>n=>n.type===type;
    const step=job=>n=>app(job)(n);
    const singleton=(n)=>plan.nodes.get(n.id).max===1;
    const independent=(n,count)=>{
      const cfg=plan.nodes.get(n.id);
      return new Set(cfg.usable.filter(s=>s.initial).map(s=>s.host)).size>=count;
    };
    const redundant=pred=>{
      const hosts=new Map(nodes.map(n=>[n.id,plan.nodes.get(n.id).usable.filter(s=>s.initial).map(s=>s.host)]));
      const domains=new Set(nodes.filter(pred).flatMap(n=>hosts.get(n.id)));
      // A health-aware load balancer can route around a dead single-instance
      // service only if it observes that backend directly.
      return domains.size>=2&&[...domains].every(failed=>{
        const live=n=>!hosts.get(n.id).length?!pred(n):hosts.get(n.id).some(h=>h!==failed);
        const reachable=new Map();
        for(const n of L.graph(d).order.reverse()){
          const health=n.type==='lb'&&n.p.policy==='split'&&L.tune(n).balance!=='weighted';
          const active=links(n).filter(e=>!health||live(map.get(e.to)));
          reachable.set(n.id,live(n)&&(n===end||active.length>0&&active.every(e=>reachable.get(e.to))));
        }
        return reachable.get('src');
      });
    };
    // All possible routes to a stage must include every earlier step.
    // Count both sides of fan-out and the min/max of competing paths.
    const once=(pred,label,after=null)=>{
      const matches=nodes.filter(pred),counts=paths(pred).get('src');
      check(through('end',pred)&&counts.every(v=>v===1)&&(!after||matches.every(n=>through(n.id,after))),
        label,'每条有效路径都需要'+label+'，只执行一次。检查业务预设、分支和调用次数。',matches[0]?.id);
      return matches;
    };
    const finalJob=(job,label)=>check(step(job)(end),label,'交付点需要执行「'+L.jobs[job][0]+'」。','end','job');
    const put=n=>check(stored(n)&&L.tune(n).action==='put','对象写入 · '+n.name,'存储需要执行 PUT 写入。',n.id,stored(n)?'action':'type',stored(n)?'tune':'part');
    const activeFrom=links(source);
    const first=pred=>activeFrom.length===1&&activeFrom[0].calls===1&&pred(map.get(activeFrom[0].to));
    const exclusive={ids:is('snowflake'),mail:is('smtp'),board:n=>is('zset')(n)&&L.tune(n).command==='add',
      nearby:step('location'),metrics:step('alarm'),kv:n=>db(n)&&n.p.write>0}[id];
    if(exclusive){
      const extra=nodes.find(n=>n!==end&&exclusive(n));
      if(extra)check(false,'交付动作不能重复','只在给定的交付点执行本次最终操作。额外调用了 '+extra.name+'。',extra.id,'type');
    }
    if(id!=='charge'){
      const extra=nodes.find(step('payment'));
      if(extra)check(false,'避免发起额外支付','此流程不应向外部支付渠道发起扣款。',extra.id,'job');
    }
    if(['drive','aggregate','hotel','objects','charge','wallet'].includes(id)){
      write(end);
      check(['mysql','postgres'].includes(end.type)&&singleton(end),'单一事务提交点','用一个 MySQL 或 PostgreSQL 写实例，提交一次完整结果。','end',!['mysql','postgres'].includes(end.type)?'type':'copies');
      const extra=nodes.find(n=>n!==end&&L.familyOf(n)==='db'&&n.p.write>0);
      if(extra)check(false,'不得分拆提交','删除额外数据库写入。此次练习只核验一个事务提交点。',extra.id,'write');
    }
    if(id==='scale'){
      once(is('lb'),'负载均衡');
      const services=once(step('query'),'查询与组装',is('lb'));
      check(redundant(step('query')),'服务跨机','查询层跨两台主机。移除任一查询主机后，被选中的路径仍然要可用。单实例分组可用健康感知负载均衡直连。',services[0]?.id,'place','place');
      const earlyCache=nodes.find(n=>L.familyOf(n)==='cache'&&!through(n.id,step('query')));
      if(earlyCache)check(false,'查询后再缓存','命中不可绕过查询层。',earlyCache.id);
      read(end);
    }
    if(id==='throttle'){
      const limiter=once(is('limiter'),'限流器')[0];
      check(first(is('limiter')),'在入口限流','先放行，再进行下游处理。','src');
      if(limiter){
        const t=L.tune(limiter),p=limiterProbe(limiter);
        check(limiter.p.limit===500,'共享速率','整组每秒放行设为 500 次。',limiter.id,'limit');
        check(t.algorithm!=='bucket'||t.burst>=25&&t.burst<=100,'限制突发','容量需在 25 到 100 之间。',limiter.id,'burst','tune');
        check(p.admitted>=500&&p.admitted<=600&&p.admitted+p.rejected===2000,'单秒准入探针',
          '单测限额策略，等间隔输入 2,000 次，实际放行 '+p.admitted+' 次、拒绝 '+p.rejected+' 次。目标放行 500 至 600 次。',limiter.id,'limit');
      }
      finalJob('query','受保护的查询');
    }
    if(id==='partition'){
      const routers=once(is('ring'),'一致性哈希'),n=routers[0];
      check(routers.length===1,'一份统一分片表','本题只允许一个分片路由节点。',n?.id);
      if(n){
        const t=L.tune(n),edges=links(n);
        check(n.p.policy==='split'&&t.routing==='ring','按键选一路','输出选择按权重选一路，分片算法使用虚拟节点环。',n.id,n.p.policy==='split'?'routing':'policy',n.p.policy==='split'?'tune':'part');
        const shardCount=edges.length;
        check(shardCount>=2&&edges.every(e=>e.weight===1&&db(map.get(e.to))),'独立分片','路由须直连至少两个权重为 1 的不同持久数据库。',n.id);
        if(shardCount>=2){
          const sample=L.expansion(edges,{...t,skew:0}),moved=sample.moved/sample.keys,max=Math.max(...sample.after.values());
          check(moved>=.5/(shardCount+1)&&moved<=1.5/(shardCount+1)&&max<=2/(shardCount+1),
            '分片扩容试验','无额外热点时，扩容后最忙片占 '+(100*max).toFixed(1)+'%。加入一片，'+sample.keys+' 个键中 '+sample.moved+
            ' 个换归属，理想值约 '+(100/(shardCount+1)).toFixed(1)+'%。调整虚拟节点数。',n.id,'tokens','tune');
        }
      }
      for(const part of once(db,'单片点查',is('ring')))read(part);
      finalJob('query','组装结果');
    }
    if(id==='kv'){
      once(lookup,'网关或查询服务');
      write(end);
      const t=L.tune(end);
      check(end.p.copies===3&&t.voters===3&&independent(end,3),'数据副本跨机','实例数和投票数或 RF 都为 3，分别部署在不同主机。','end','place','place');
      check(end.type==='cassandra'&&t.writeCL==='majority'||end.type==='mongo'&&t.majority==='majority','多数确认','选择 Cassandra 的 QUORUM 写或 MongoDB 的 majority 写。','end','type');
    }
    if(id==='ids'){
      once(lookup,'网关或查询服务');
      check(is('snowflake')(end),'发号服务','交付点需要分布式发号器。','end','type');
      if(is('snowflake')(end)){
        const t=L.tune(end);
        check(independent(end,2),'独立节点号','至少部署两个独立发号节点。','end','place','place');
        check(t.batch===128,'每批申请量','每次申请 128 个 ID。','end','batch','tune');
        check(t.bits>=7&&end.p.copies<=2**(22-t.bits),'检查位数','需要至少 7 位序列，且每台机器须有独立编号。','end','bits','tune');
      }
    }
    if(id==='crawler'){
      once(step('dedup'),'调度去重');
      check(queues.every(n=>through(n.id,step('dedup'))),'去重后入队','每个队列前都要按事件去重。');
      once(step('fetch'),'抓取与解析',early);
      put(end);
    }
    if(id==='vod'){
      put(map.get('original'));put(end);
      check(queues.every(n=>through(n.id,v=>v.id==='original'))&&through('end',v=>v.id==='original'),'先保存原片','把原片存储置于任务队列上游。','original');
      once(step('encode'),'后台媒体转码',early);
    }
    if(id==='drive'||id==='objects'){
      const before=id==='drive'?step('sync'):lookup;
      once(before,id==='drive'?'校验文件版本':'网关或查询服务');
      for(const n of once(stored,'数据块写入',before)){
        put(n);
        if(id==='objects'){
          const t=L.tune(n);
          check(n.type==='minio'&&t.drives-t.parity>=4&&t.parity>=2&&singleton(n),'纠删布局','每组使用一个 MinIO 实例，至少 4 片数据和 2 片校验。',n.id,n.type==='minio'?'parity':'type',n.type==='minio'?'tune':'part');
        }
      }
    }
    if(id==='places'||id==='maps'){
      once(lookup,'网关或查询服务');
      const type=id==='places'?'postgis':'osrm';
      check(end.type===type,'地理计算','输出必须由 '+L.catalog[type].title+' 计算。','end','type');
    }
    if(id==='nearby'){
      const channels=once(is('socket'),'双向位置通道');
      check(channels.every(n=>independent(n,2)),'接入跨机','每个连接入口至少有两台独立常驻实例。',channels[0]?.id,'place','place');
      once(is('postgis'),'邻域检索',is('socket'));
      finalJob('location','交付前检查权限');
    }
    if(id==='mq'||id==='exchange'){
      const n=queues[0],t=n&&L.tune(n);
      const kafka=n?.type==='kafka'&&t.acks==='all'&&t.voters===3&&t.minISR===2;
      check(queues.length===1&&(kafka||id==='mq'&&t?.queueType==='quorum'),'日志确认策略',
        '仅用一个 Kafka 日志，RF 3、acks=all、最少两个 ISR。'+(id==='mq'?'也可以用 RabbitMQ 仲裁队列。':''),n?.id);
      if(n)check(n.p.copies===3&&independent(n,3),'消息副本跨机','三个消息实例分散到三台主机。',n.id,'place','place');
      if(id==='mq')finalJob('convert','消费任务');
      else{
        check(n&&through('end',L.isBroker)&&n.p.partitions===1&&n.p.consumers===1&&links(n).length===1&&links(n)[0].to==='end',
          '串行命令通道','撮合器必须紧接单分区、单消费者的 Kafka 日志。',n?.id,'partitions');
        once(step('match'),'一次撮合',L.isBroker);finalJob('match','交易对撮合');
        check(singleton(end)&&plan.nodes.get('end').lanes===1,'一个串行状态机','仅一个实例、一个并发槽。','end','lanes');
      }
    }
    if(id==='metrics'){
      const stores=once(is('prometheus'),'写入时序样本'),n=stores[0];
      check(stores.length===1&&singleton(n),'单库时间序列','只接入一个 Prometheus 实例。',n?.id,'copies');
      if(n)check(!!n.on?.length,'固定监控主机','请把监控库放到手动配置的服务器上，确保标签增长前后使用同样的资源上限。',n.id,'place','place');
      finalJob('alarm','评估规则');
    }
    if(id==='aggregate'){
      once(step('dedup'),'按事件去重',early);
      const jobs=once(stream,'窗口汇总',step('dedup')),n=jobs[0];
      check(jobs.length===1&&singleton(n)&&n.p.windowMs===100,'一个处理时间窗口','用单个流处理实例，窗口设为 100 ms。',n?.id,'windowMs');
      if(n)check(L.tune(n).emit==='count','定时写入汇总','把窗口输出设为按窗口计数，不能只延迟后逐条转发。',n.id,'emit','tune');
    }
    if(id==='hotel')once(step('reserve'),'条件预订');
    if(id==='mail'){
      check(is('smtp')(end),'下一跳接受','把交付端点设为 SMTP 投递。','end','type');
      const extra=nodes.find(step('notify'));
      if(extra)check(false,'只投递一次','不要在 SMTP 交付前再次执行消息推送。',extra.id,'job');
    }
    if(['charge','wallet','board'].includes(id))once(step('dedup'),'按事件去重');
    if(id==='charge')once(step('payment'),'支付调用',step('dedup'));
    if(id==='wallet')once(step('ledger'),'复式记账校验',step('dedup'));
    if(id==='board'){
      check(end.type==='zset'&&L.tune(end).command==='add'&&singleton(end),'单榜更新','选一个 Redis 有序集合实例，ZADD 更新分数。','end','type');
    }
  }
  // The examiner owns workload dimensions and disturbance schedules. A
  // faster local assumption must not erase part of the assigned task.
  function courseRun(id,n,t,shock,normalized,floor){
    const p=n.p,job=p.job;
    const force=(obj,key,value,label)=>{
      if(obj[key]!==value&&!shock)normalized.add(n.name+' · '+label);
      obj[key]=value;
    };
    const min=(key,v,label)=>floor(t,key,v,n.name+' · '+label);
    const fault=(kind='slow',slow=2)=>Object.assign(p,{fault:kind,at:2,down:3,slow});
    if(id==='partition'&&n.type==='ring')force(t,'skew',shock?40:0,'热点流量');
    if(['kv','mq','exchange'].includes(id)&&t.replicaMs!=null)min('replicaMs',2,'副本往返');
    if(id==='places'||id==='nearby'){
      if(n.type==='postgis'){
        force(t,'radius',1,'搜索半径');force(t,'points',1000000,'地点数');
        force(t,'density',id==='nearby'?300:shock?1200:100,'密度');
        min('distanceUs',1,'距离核验');
        if(t.spatial==='gist')min('indexMB',64,'索引工作集');
      }
    }
    if(id==='maps'&&n.type==='osrm'){
      force(t,'origins',shock?16:4,'出发点数');force(t,'destinations',shock?32:8,'目的地数');
      min('pairUs',30,'地点对耗时');min('graphMB',512,'路网');
    }
    if(id==='metrics'&&n.type==='prometheus'){
      force(t,'series',shock?1500000:150000,'活跃序列');force(t,'samples',100,'样本数');force(t,'interval',15,'采集周期');
      min('days',15,'保留天数');min('seriesKB',3,'序列内存');min('sampleUs',1,'样本开销');
    }
    if(['hotel','wallet'].includes(id)&&n.id==='end'){
      force(p,'hot',id==='hotel'?shock?80:10:shock?75:5,'热点写入');
      min('flushMs',1,'刷盘等待');
    }
    if(id==='mail'&&n.type==='smtp'){
      force(t,'domains',shock?1:8,'目的域数');
      if(t.perDomain>10)force(t,'perDomain',10,'每域并发');
      if(t.reuseMail>10)force(t,'reuseMail',10,'连接复用');
      min('replyMs',25,'接收应答');min('setupMs',30,'新建连接');
    }
    if(id==='board'&&n.type==='zset'){
      force(t,'members',shock?5000000:100000,'参赛成员');
      min('memberBytes',128,'成员开销');min('stepUs',1,'查找成本');
    }
    if(!shock)return;
    if(id==='throttle'&&n.id==='end'||id==='vod'&&job==='encode'||id==='objects'&&n.type==='minio'||id==='exchange'&&job==='match')fault();
    if((id==='kv'||id==='ids')&&n.id==='end'||id==='nearby'&&n.type==='socket'||id==='mq'&&L.isBroker(n))fault('one');
    if(id==='crawler'&&job==='fetch'||id==='drive'&&L.familyOf(n)==='store'||id==='charge'&&job==='payment')fault('slow',3);
    if(id==='aggregate'&&n.id==='end')fault('slow',4);
  }
  Object.assign(L,{courseDesign,courseRun,checkCourse,limiterProbe});
})();
