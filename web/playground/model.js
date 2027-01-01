/* Shared by the editor, Web Worker and the headless tests. All times in ms,
 * data sizes in KiB and link rates in decimal Mbit/s unless explicitly noted.
 * Profiles are teaching assumptions, except the three SQLite operation means
 * measured with tests/measure_sqlite.py and recorded in sqlite-sample.json. */
(() => {
  'use strict';
  const groups = {
    source: '流量源', edge: '接入与路由', app: '应用服务', cache: '缓存与 CDN',
    db: '数据库', broker: '消息队列与事件流', stream: '流处理', store: '对象存储', search: '检索与分析'
  };
  const jobs = {
    query: ['查询与组装', 3, '查询参数'],
    auth: ['登录与鉴权', 5, '用户身份'],
    order: ['订单校验', 6, '订单事件'],
    payment: ['支付调用', 35, '支付结果'],
    convert: ['事件转换', 1.5, '结构化事件'],
    notify: ['消息推送', 4, '送达回执'],
    rank: ['候选排序', 12, '排序结果'],
    encode: ['媒体转码', 250, '媒体分片'],
    fetch: ['抓取与解析', 24, '去重后的网页'],
    sync: ['校验文件版本', 3, '文件变更'],
    reserve: ['条件预订', 5, '库存变更'],
    ledger: ['复式记账校验', 5, '借贷分录'],
    match: ['价格时间撮合', 0.5, '成交事件'],
    dedup: ['按事件去重', 1, '唯一事件'],
    location: ['可见性与时效检查', 2, '可见位置'],
    alarm: ['评估告警规则', 2, '规则状态'],
    custom: ['自定义逻辑', 4, '处理结果']
  };
  const catalog = {};
  function add(type, family, title, icon, color, detail, settings, aka = '') {
    catalog[type] = {type, family, title, icon, color, detail, settings, aka};
  }
  add('http','source','HTTP 请求','globe','blue','网页或移动端的请求',{rps:1200,kb:2,data:'HTTP 请求'},'浏览器 Web API client 客户端');
  add('event','source','业务事件','pulse','blue','订单、日志或埋点事件',{rps:800,kb:1,data:'业务事件'},'event log');
  add('iot','source','IoT 传感器','radio','blue','设备定期上报读数',{rps:400,kb:0.25,data:'设备读数'},'sensor MQTT');
  add('lb','edge','负载均衡','route','teal','按权重选择一个下游',{ms:0.25,lanes:16,policy:'split'},'load balancer Nginx HAProxy');
  add('gateway','edge','API 网关','shield','teal','鉴权、转发与入口限速',{ms:0.6,lanes:16,limit:8000},'gateway proxy');
  add('socket','edge','WebSocket','radio','teal','双向收发消息的长连接网关',{ms:0.45,lanes:12},'实时 chat');
  add('limiter','edge','限流器','shield','teal','令牌桶或固定窗口，超额立即拒绝',{ms:0.15,lanes:2,limit:1000},'rate limiter token bucket 429');
  add('ring','edge','一致性哈希','ring','teal','按键选择分片，观察热点与扩容迁移',{ms:0.12,lanes:2,policy:'split'},'分片 consistent hashing sharding 哈希环');
  add('service','app','自定义服务','code','violet','编排、查询或自定义业务',{job:'query',copies:2,lanes:10},'service software 业务 API 微服务');
  add('worker','app','后台 Worker','cpu','violet','消费消息，执行后台任务',{job:'convert',lanes:8},'consumer 异步 消费者');
  add('lambda','app','函数处理器','lambda','orange','事件处理 · 可部署为云函数',{job:'convert',lanes:1},'Lambda serverless 云函数');
  add('snowflake','app','Snowflake 发号器','dots','violet','按时间、节点与序列分配唯一 ID',{ms:0.08,lanes:1,data:'唯一 ID'},'雪花 分布式 ID generator');
  add('smtp','app','SMTP 投递','queue','violet','按目的域限制并发，等待下一跳接收',{ms:1,lanes:20,data:'邮件接收回执'},'mail Postfix 邮件 邮箱');
  add('redis','cache','Redis','redis','coral','命中直接返回，未命中回源',{ms:0.15,lanes:4,hit:80},'key value KV');
  add('memcached','cache','Memcached','layers','teal','内存键值缓存',{ms:0.15,lanes:4,hit:75});
  add('cdn','cache','CDN','cloud','blue','边缘命中与分层回源',{ms:1,lanes:64,hit:90},'CloudFront Cloudflare');
  const sql = {ms:1,lanes:6,writeMs:3,write:10,scan:2,rows:50000,rowBytes:512,readMB:512};
  add('mysql','db','MySQL','mysql','blue','关系型 · InnoDB',{...sql},'SQL RDBMS 行锁');
  add('postgres','db','PostgreSQL','postgres','blue','关系型 · 行存储',{...sql},'SQL Postgres PG');
  add('mongo','db','MongoDB','leaf','green','文档型 · 按文档计量',{...sql,rowBytes:2048,scan:1},'document NoSQL');
  add('objectdb','db','ObjectDB','cube','violet','面向对象 · 关联对象加载',{...sql,refs:3,identityHit:60},'object oriented OODB 对象数据库');
  add('cassandra','db','Cassandra','ring','teal','宽列 · 分区键读取',{...sql,scan:0,write:60,lanes:12},'ScyllaDB wide column NoSQL');
  add('dynamo','db','DynamoDB','db','blue','键值 · 按键访问',{...sql,rowBytes:1024,scan:0,lanes:12},'key value KV NoSQL');
  add('sqlite','db','SQLite','db','blue','嵌入式 · 内存库实测样本',
    {...sql,rows:100000,lanes:1,cv:0,write:1,scan:1,hot:100,ms:0.001392,writeMs:0.002148,scanMs:3.335889},'SQL 本地 memory');
  add('kafka','broker','Kafka','kafka','slate','分区日志 · 分区内有序消费',{ms:0.5,lanes:12,partitions:8,consumers:8},'Apache Kafka stream MQ 流');
  add('rabbit','broker','RabbitMQ','rabbit','orange','手动确认与预取窗口',{ms:0.6,lanes:8,consumers:4,prefetch:4},'AMQP MQ 消息');
  add('sqs','broker','Amazon SQS','queue','violet','托管任务队列',{ms:3,lanes:32,consumers:8,prefetch:4},'AWS 简单队列');
  add('pubsub','broker','Pub/Sub','share','blue','主题消息与订阅分发',{ms:2,lanes:32,consumers:8,prefetch:4},'Google 发布订阅');
  add('flink','stream','Apache Flink','stream','pink','逐条转换、过滤与聚合',{ms:0.8,lanes:8,keep:100,windowMs:0,data:'分析事件'},'Flink streaming 消费者');
  add('spark','stream','Spark Structured Streaming','spark','orange','微批处理与输出过滤',{ms:1.2,lanes:16,keep:80,windowMs:100,data:'聚合记录'},'streaming 消费者');
  add('s3','store','Amazon S3','bucket','green','对象读写与共享带宽',{ms:8,lanes:40,readMB:250},'AWS bucket 文件');
  add('minio','store','MinIO','bucket','coral','对象读写与共享带宽',{ms:8,lanes:40,readMB:250},'文件 bucket');
  add('elastic','search','Elasticsearch','search','orange','倒排索引检索',{ms:8,lanes:16,units:1,data:'候选集'},'ES 文本 search');
  add('vector','search','向量检索','dots','violet','向量近邻查询',{ms:12,lanes:12,units:1,data:'近邻结果'},'Qdrant vector');
  add('click','search','ClickHouse','bars','orange','分析查询 · 投影行与列',{ms:2,lanes:10,rows:100000,rowBytes:32,readMB:1024,data:'分析结果'},'OLAP 列存');
  add('postgis','search','PostGIS','postgres','blue','空间索引粗筛后核验距离',{ms:0.7,lanes:8,data:'半径内的地点'},'地理位置 geography PostgreSQL GiST 周边');
  add('osrm','search','OSRM 路由引擎','route','teal','路网最短路与时间矩阵',{ms:3,lanes:8,data:'路线与预计耗时'},'导航 地图 ETA route');
  add('prometheus','search','Prometheus','pulse','orange','时序样本写入与标签基数',{ms:0.35,lanes:6,data:'采样记录'},'监控 告警 指标 metrics time series');
  add('zset','search','Redis 有序集合','redis','coral','写入分数或读取排名区间',{ms:0.12,lanes:1,data:'榜单位置'},'排行榜 zset ZADD ZRANGE sorted set');
  const policies = {parallel:'并行调用全部',split:'按权重选一路',serial:'依次调用全部'};
  const modes = {steady:'平稳',spike:'突发',ramp:'爬坡',wave:'周期',trace:'自定义'};
  const faults = {off:'无故障',all:'全部停机',one:'一台停机',slow:'处理变慢'};
  const limits = {nodes:60,edges:130,bytes:1024*1024,arrivals:1500000,visits:7500000,pending:450000};
  const profile = () => ({mode:'spike',seconds:30,begin:10,length:8,factor:3,drain:15,seed:42,arrival:'poisson',trace:[]});
  function defaults(type) {
    const {family,settings} = catalog[type];
    if (family==='source') return {...settings,policy:'parallel'};
    const p = {copies:1,lanes:8,ms:1,cv:35,queue:1000,policy:'parallel',data:'',kb:0,error:0,
      fault:'off',at:12,down:5,slow:5};
    if (family==='app') p.hold=false;
    if (settings.job) Object.assign(p,{ms:jobs[settings.job][1],data:jobs[settings.job][2]});
    if (family==='edge') p.limit=0;
    if (family==='db') Object.assign(p,{hot:0,scanMs:0,data:'查询结果'});
    if (family==='broker') Object.assign(p,{buffer:20000,retries:2,backoff:200,cv:20,early:false,data:'队列消息'});
    return {...p,...settings};
  }
  const makeNode = (id,type,x,y,name='',opts={}) => ({id,type,x,y,name:name||catalog[type].title,p:{...defaults(type),...opts}});
  const makeEdge = (id,from,to,overrides={}) => ({id,from,to,delay:0.4,mbps:1000,weight:1,calls:1,label:'',kb:0,...overrides});
  const familyOf = n=>catalog[n.type].family;
  const isSource = n=>familyOf(n)==='source';
  const isBroker = n=>familyOf(n)==='broker';
  const dispatchSlots = (n,t)=>globalThis.DesignLab.delivery(n,t||globalThis.DesignLab.tune(n));
  const scanIO = p => p.rows*p.rowBytes*1000/(1048576*p.readMB);
  const pointMs = p => p.ms*(1+(p.refs||0)*(1-(p.identityHit||0)/100));
  const scanTime = p => p.scanMs||p.ms+scanIO(p);
  const transfer = (kb,mbps) => 8.192*kb/mbps;
  function cost(n,kb=1,t=globalThis.DesignLab.tune(n)) {
    const L=globalThis.DesignLab;
    const p=n.p, kind=familyOf(n);
    if (kind==='source') return {ms:0,io:0,lock:0,cpu:0};
    let io=0, lock=0, ms=p.ms, added=0;
    if (kind==='db') {
      io=p.scanMs?0:scanIO(p)*p.scan/100;
      ms=(pointMs(p)*(100-p.write-p.scan)+p.writeMs*p.write+scanTime(p)*p.scan)/100;
      lock=(n.type==='sqlite'?100:p.hot)*p.write*(p.writeMs+L.costExtra(n,t,'write').wait)/10000;
      for(const [op,fraction] of [['read',100-p.write-p.scan],['write',p.write],['scan',p.scan]]){
        const delta=L.costExtra(n,t,op);
        added+=delta.wait*fraction/100;io+=delta.io*fraction/100;ms+=delta.io*fraction/100;
      }
    } else if (kind==='store'||n.type==='click') {
      io=n.type==='click'?scanIO(p):kb*L.storageRatio(n,t)*1000/(1024*p.readMB);
      ms+=io;
    } else if(kind==='broker')added+=L.costExtra(n,t,'publish').wait;
    else if(n.type==='gateway')ms+=t.authMs;
    else if (p.units) ms*=p.units;
    ms+=L.extraWork(n,t);
    if(n.type==='smtp')added+=L.costExtra(n,t,'read').wait;
    return {ms:ms+added,io,lock,cpu:Math.max(0,ms-io)};
  }
  const pass=(n,t,kb=1)=>familyOf(n)==='cache'?1-globalThis.DesignLab.hitRate(n,t||globalThis.DesignLab.tune(n),kb)/100:familyOf(n)==='stream'?n.p.keep/100:1;
  const outName = (n,e) => e.label || n.p.data || (familyOf(n)==='cache'?'未命中查询':'沿用输入');
  const serial = n=>n.p.policy==='serial';
  const atSecond = (f,s) => f.mode==='steady'?1:
    f.mode==='spike'?(s>=f.begin&&s<f.begin+f.length?f.factor:1):
    f.mode==='ramp'?1+(f.factor-1)*s/Math.max(1,f.seconds-1):
    f.mode==='wave'?1+(f.factor-1)*(1-Math.cos(2*Math.PI*s/f.length))/2:1;
  function rateAt(f,s,base) { return f.mode==='trace'?f.trace[s]||0:base*atSecond(f,s); }
  const sourceRate=n=>n.clock?.mode==='event'?0:n.p.rps/(n.clock?.every||1);
  function sourceAt(n,f,i,base){
    if(n.clock?.mode==='event')return 0;
    if(f.mode==='trace'&&!n.clock)return base?rateAt(f,i,base)*sourceRate(n)/base:0;
    if(!n.clock)return rateAt(f,i,n.p.rps);
    const {mode,every,offset}=n.clock;
    if(mode==='pulse')return i%every===offset?n.p.rps:0;
    return sourceRate(n);
  }
  function arrivals(d,roots,base) {
    const clocks=roots.some(n=>n.clock);
    const weights=clocks?roots.reduce((v,n)=>v+(n.clock?0:n.p.rps),0):base;
    return Array.from({length:d.flow.seconds},(_,i)=>clocks?
      roots.reduce((a,n)=>a+sourceAt(n,d.flow,i,weights),0):rateAt(d.flow,i,base));
  }

  // Numeric constraints also drive the editor, so imported projects obey the same bounds.
  const ranges = {
    rps:[1,1000000],kb:[0,1048576,0.001],copies:[1,128],lanes:[1,4096],ms:[0.001,600000,0.001],
    cv:[0,200],queue:[0,1000000],error:[0,100,0.01],at:[0,599],down:[1,600],slow:[1,200,0.1],
    limit:[0,10000000],hit:[0,100,0.1],
    writeMs:[0.001,600000,0.001],write:[0,100,0.01],scan:[0,100,0.01],hot:[0,100,0.1],
    rows:[1,1000000000],rowBytes:[1,1048576],readMB:[0.1,100000,0.1],scanMs:[0,3600000,0.001],
    refs:[0,1000],identityHit:[0,100,0.1],buffer:[1,1000000],retries:[0,10],backoff:[1,60000],
    partitions:[1,4096],consumers:[1,4096],prefetch:[0,4096],keep:[0,100,0.1],windowMs:[0,60000],
    units:[1,1000],delay:[0,60000,0.01],mbps:[0.1,1000000,0.1],weight:[0,100000,0.01],calls:[1,32],
    seconds:[1,300],begin:[0,299],length:[1,300],factor:[1,100,0.1],drain:[0,300],seed:[1,2147483647],
    budget:[0.001,3600000,0.001],loss:[0,100,0.01],period:[2,60]
  };
  const keys = {policy:policies,job:jobs,fault:faults,mode:modes,arrival:{poisson:'随机到达',fixed:'等间隔'}};
  const own = (object,key) => Object.prototype.hasOwnProperty.call(object,key);
  function assert(ok,reason) { if (!ok) throw Error(reason); }
  const validId = id=>typeof id==='string'&&/^[a-zA-Z][a-zA-Z0-9_-]{0,39}$/.test(id)&&
    !['flow','title'].includes(id)&&!own(Object.prototype,id);
  function title(x) {
    assert(typeof x==='string'&&x.trim()&&x.length<=48,'设计和组件名称需为 1 至 48 个字符');
    return x.trim();
  }
  function checked(obj,base) {
    assert(obj&&typeof obj==='object'&&!Array.isArray(obj),'缺少参数对象');
    const out={};
    for (const [key,def] of Object.entries(base)) {
      // Original v1 designs always waited for the consumer to finish.
      const val=key==='early'&&!own(obj,key)?false:obj[key];
      if (own(ranges,key)) {
        const [min,max,step=1]=ranges[key];
        assert(Number.isFinite(val)&&val>=min&&val<=max&&(step<1||Number.isInteger(val)),
          key+' 应在 '+min+' 到 '+max+' 之间'+(step===1?'，且为整数':''));
      } else if (own(keys,key)) assert(typeof val==='string'&&own(keys[key],val),'未知选项 '+key);
      else if (key==='trace') assert(Array.isArray(val)&&val.length<=300&&val.every(v=>Number.isFinite(v)&&v>=0&&v<=1000000),'流量序列无效');
      else if (typeof def==='string') assert(typeof val==='string'&&val.length<=48,'标签内容过长或缺失');
      else assert(typeof val===typeof def,'参数类型不正确 '+key);
      out[key]=val;
    }
    return out;
  }
  function graph(d,layout=false) {
    const map=new Map(d.nodes.map(n=>[n.id,n]));
    const incoming=new Map(),out=new Map();
    for(const n of d.nodes) { incoming.set(n.id,0);out.set(n.id,[]); }
    const pairs=new Set();
    for(const e of d.edges) {
      assert(map.has(e.from)&&map.has(e.to),'连线指向不存在的组件');
      assert(layout||!isSource(map.get(e.to)),'流量源只能输出，不能作为下游');
      assert(e.from!==e.to,'不能把组件连接到自己');
      assert(!pairs.has(e.from+'>'+e.to),'两者已经连接，可在连线上修改调用次数');
      pairs.add(e.from+'>'+e.to);
      out.get(e.from).push(e);
      incoming.set(e.to,incoming.get(e.to)+1);
    }
    const order=d.nodes.filter(n=>!incoming.get(n.id));
    const roots=order.filter(isSource);
    for(let i=0;i<order.length;i++) for(const e of out.get(order[i].id)) {
      const left=incoming.get(e.to)-1;
      incoming.set(e.to,left);
      if (!left) order.push(map.get(e.to));
    }
    assert(order.length===d.nodes.length,'普通连线会形成环。异步反馈可用「事件」并限制派发次数，消费失败也可用队列的有限重试。');
    return {map,out,order,roots};
  }
  function validate(d) {
    assert(d&&d.version===1&&d.format==='myNotes-system-design','请选择本实验室导出的 v1 设计 JSON');
    assert(Array.isArray(d.nodes)&&d.nodes.length<=limits.nodes&&Array.isArray(d.edges)&&d.edges.length<=limits.edges,
      '最多支持 '+limits.nodes+' 个组件和 '+limits.edges+' 条连线');
    const ids=new Set();
    function checkId(id) { assert(validId(id)&&!ids.has(id),'组件或连线 ID 重复或无效');ids.add(id);return id; }
    const nodes=d.nodes.map(n=>{
      assert(typeof n?.type==='string'&&own(catalog,n.type),'未知组件类型');
      assert([n.x,n.y].every(x=>Number.isFinite(x)&&Math.abs(x)<=100000),'画布位置无效');
      const p=checked(n.p,defaults(n.type));
      if(n.type==='sqlite')p.hot=100;
      if (isSource(n)) assert(p.kb>0,'输入大小必须大于零');
      if (familyOf(n)==='db') assert(p.write+p.scan<=100+1e-9,'写入与扫描比例之和不能超过 100%');
      return makeNode(checkId(n.id),n.type,n.x,n.y,title(n.name),p);
    });
    const edges=d.edges.map(e=>{
      assert(validId(e?.from)&&validId(e.to),'无效的连线端点');
      return checked(e,makeEdge(checkId(e.id),e.from,e.to));
    });
    const flow=checked(d.flow,profile());
    if (flow.mode==='trace') assert(flow.trace.length===flow.seconds&&flow.trace.some(Boolean),'请提供逐秒请求数，至少一秒有流量');
    if (flow.mode==='spike') assert(flow.begin+flow.length<=flow.seconds,'突发时段要落在输入时间内');
    if (flow.mode==='wave') assert(flow.length>=2,'周期至少为 2 秒');
    const clean={format:d.format,version:1,name:title(d.name),nodes,edges,flow};
    graph(clean);
    globalThis.DesignLab.verifyExtra(d,clean);
    globalThis.DesignLab.Arch?.extend(d,clean);
    globalThis.DesignLab.Events?.extend(d,clean,checkId);
    return clean;
  }
  function preflight(d,report) {
    const {out,roots,order}=graph(d);
    const issues=[];
    const add=(code,message,nodes,edges=[])=>{
      issues.push(message);
      report?.({code,message,nodes:nodes.map(n=>n.id),edges:edges.map(e=>e.id)});
    };
    if (!roots.length) add('source','请先添加 HTTP 请求、业务事件或传感器作为流量源。',[]);
    if(roots.length&&!roots.some(n=>sourceRate(n)>0))add('source','全部输入都在等待事件。请将一个输入切换为负载或独立时钟。',roots);
    const seen=new Set(roots.map(n=>n.id));
    // Event-only targets need not be on a synchronous path. A disabled
    // edge is still a valid physical connection for a failure experiment.
    for(const id of seen){
      for(const e of out.get(id))seen.add(e.to);
      for(const e of d.triggers||[])if(e.from===id)seen.add(e.to);
    }
    for (const n of order) {
      const links=out.get(n.id);
      if (!links.length&&(isSource(n)&&!d.triggers?.some(e=>e.from===n.id)||isBroker(n))) add('output',n.name+' 还没有连接下游'+(isBroker(n)?'消费者':'组件')+'。',[n]);
      if (links.length&&n.p.policy==='split'&&!links.some(e=>e.weight>0)) add('weight',n.name+' 至少需要一条权重大于 0 的连线。',[n],links);
      if (seen.has(n.id)) for (const e of links) seen.add(e.to);
    }
    const detached=d.nodes.filter(n=>!seen.has(n.id));
    for(const n of d.nodes)if(n.on?.length&&globalThis.DesignLab.effective(d,n)?.kind==='keda'&&
        !d.edges.some(e=>e.to===n.id&&isBroker(d.nodes.find(v=>v.id===e.from)))) {
      add('keda',n.name+' 的 KEDA 需要直接连接上游队列，或改为 CPU 驱动的 HPA。',[n]);
    }
    if (detached.length) add('detached','没有输入路径的组件为 '+detached.map(n=>n.name).join('、')+'。请连接或删除。',detached);
    return issues;
  }
  // Deterministic synthetic sharding keys, unrelated to client request IDs.
  // Keep the same key universe when users add a new target. No ring rebuild
  // on a temporary failure; managing ownership requires a separate protocol.
  function bucketHash(s){
    let v=2166136261;
    for(let i=0;i<s.length;i++)v=Math.imul(v^s.charCodeAt(i),16777619);
    v=Math.imul(v^(v>>>16),0x7feb352d);
    v=Math.imul(v^(v>>>15),0x846ca68b);
    return (v^(v>>>16))>>>0;
  }
  const sampleKeys=Array.from({length:4096},(_,i)=>bucketHash('example-key-'+i));
  function distribution(edges,t) {
    const targets=edges.filter(e=>e.weight>0);
    const shares=new Map(),tokens=[],owners=[];
    if(!targets.length)return {shares,owners};
    if(t.routing==='ring'){
      for(const e of targets){
        const size=Math.max(1,Math.min(512,Math.round(e.weight*t.tokens)));
        for(let i=0;i<size;i++)tokens.push({hash:bucketHash(e.to+'#'+i),to:e.to});
      }
      tokens.sort((a,b)=>a.hash-b.hash);
    }
    for(const key of sampleKeys){
      let lo=0,hi=tokens.length;
      while(lo<hi){
        const mid=(lo+hi)>>>1;
        if(tokens[mid].hash<key)lo=mid+1;
        else hi=mid;
      }
      const target=tokens.length?tokens[lo%tokens.length]:targets[key%targets.length];
      const fraction=(1-t.skew/100)/sampleKeys.length+(owners.length?0:t.skew/100);
      owners.push(target.to);
      shares.set(target.to,(shares.get(target.to)||0)+fraction);
    }
    return {shares,owners};
  }
  function expansion(edges,t){
    const current=distribution(edges,t);
    const next=distribution([...edges,{to:'_added',weight:1}],t);
    const moved=current.owners.filter((v,i)=>v!==next.owners[i]).length;
    return {shares:current.shares,after:next.shares,moved,keys:current.owners.length};
  }
  // Propagate visits and expected message bytes. This computes the sustainable
  // rate bound for the source mix, not a percentile or an SLO guarantee.
  function analyze(d,payloadFloor) {
    if(!d.nodes.some(n=>n.p.windowMs>0&&n.tune?.emit==='count'))return project(d,payloadFloor);
    // Window output saturates. Prices and hardware demand use the offered
    // peak mix. Evaluate the bound again near its own rate, otherwise a
    // sparse initial workload falsely caps the whole pipeline at sink RPS.
    const roots=d.nodes.filter(isSource),base=roots.reduce((v,n)=>v+sourceRate(n),0);
    const peak=Math.max(1,...arrivals(d,roots,base));
    const a=project(d,payloadFloor,peak);
    if(!a.bottleneck||!a.bottleneck.cap)return a;
    const rows=rate=>project(d,payloadFloor,Math.max(1e-9,rate)).bounds;
    let high=rows(1e12)[0].cap,low=0;
    if(!high||!Number.isFinite(high))return a;
    let result=rows(high);
    if(result[0].cap+1e-9<high){
      for(let i=0;i<44;i++){
        const mid=(high+low)/2;
        const test=rows(mid);
        if(test[0].cap<mid)high=mid;
        else low=mid;
      }
      result=rows(high);
    }
    a.bounds=result;a.bottleneck=result[0];a.windowed=true;
    return a;
  }
  // Preserve separate classes when several origins share a database. One
  // inbound edge can request a scan even if the component default is 0%.
  // Widths go with their own operation (e.g. small GETs and larger PUTs).
  function visitCost(n,s,t) {
    if(!s.ratio||!s.visits?.some(v=>v.access))return cost(n,s.kb,t);
    const mean={ms:0,io:0,lock:0,cpu:0},family=familyOf(n);
    const mix={write:0,scan:0,explicit:0};
    for(const {ratio,kb,access,from} of s.visits){
      if(!ratio)continue;
      const share=ratio/s.ratio;
      let portion=cost(n,kb,t);
      if(access)mix.explicit+=share;
      if(family==='db'){
        const p=access?{...n.p,write:access==='write'?100:0,scan:access==='scan'?100:0}:n.p;
        mix.write+=share*p.write;mix.scan+=share*p.scan;
        if(access)portion=cost({...n,extraLoad:n.extraLoad,p},kb,t);
      }else if(family==='store'&&access){
        portion=cost(n,kb,{...t,action:access==='write'?'put':'get'});
      }else if(n.type==='zset'&&access){
        portion=cost(n,kb,{...t,command:access==='read'?'range':'add'});
      }else if(n.extraLoad?.read&&access==='read'){
        const read=n.extraLoad.read;
        const work=n.p.ms+(read[from]??read.default)+n.extraLoad.cpu;
        portion={ms:work,cpu:work,io:0,lock:0};
      }
      for(const key of Object.keys(mean))mean[key]+=share*portion[key];
    }
    if(family==='db')s.mix=mix;
    return mean;
  }
  function project(d,payloadFloor,rate) {
    const L=globalThis.DesignLab;
    const {order,out,roots,map}=graph(d);
    const base=roots.reduce((v,n)=>v+sourceRate(n),0);
    const stat=new Map(order.map(n=>[n.id,{ratio:0,kb:0,own:0,full:0}]));
    const links=new Map(),bounds=[];
    // A floor applied to the mean of two merged streams would underprice
    // small packets. Keep weighted size classes only for this assessment.
    const mixes=payloadFloor?.size?new Map(order.map(n=>[n.id,new Map()])):null;
    for (const n of order) {
      const s=stat.get(n.id), edges=out.get(n.id);
      const t=L.tune(n);
      if (isSource(n)) {s.ratio=base?sourceRate(n)/base:0;s.kb=L.inputKB(n,t);}
      else s.kb=s.ratio?s.kb/s.ratio:0;
      Object.assign(s,visitCost(n,s,t));
      delete s.visits;
      s.pass=pass(n,t,s.kb);
      const total=edges.reduce((v,e)=>v+e.weight,0);
      const forwarded=rate&&t.emit==='count'&&n.p.windowMs?
        Math.min(s.ratio*s.pass,n.p.copies*1000/n.p.windowMs/rate):s.ratio*s.pass;
      const ring=n.type==='ring'&&n.p.policy==='split'&&total?L.distribution(edges,t):null;
      for(const e of edges) {
        const fixed=e.kb||(isSource(n)?s.kb:n.p.kb);
        let kb=fixed||s.kb;
        const share=ring?ring.shares.get(e.to)||0:n.p.policy==='split'?(total?e.weight/total:0):1;
        const ratio=forwarded*share*e.calls;
        if(mixes&&ratio){
          const min=payloadFloor.get(e.id)||0,dest=mixes.get(e.to);
          const input=fixed?[[fixed,s.ratio]]:mixes.get(n.id);
          kb=0;
          for(const [size,weight] of input){
            const packet=Math.max(size,min),fraction=weight/s.ratio;
            dest.set(packet,(dest.get(packet)||0)+fraction*ratio);
            kb+=packet*fraction;
          }
        }
        const target=stat.get(e.to);
        target.ratio+=ratio;target.kb+=kb*ratio;
        (target.visits??=[]).push({ratio,kb,access:e.access,from:n.id});
        const wire=transfer(kb,e.mbps);
        links.set(e.id,{ratio,kb,wire,share});
        if (ratio&&wire) bounds.push({id:e.id,name:n.name+' → '+map.get(e.to).name,kind:'链路带宽',
          ratio,local:1000/wire,cap:1000/wire/ratio});
      }
    }
    const plan=L.plan(d,stat);
    for (const n of [...order].reverse()) {
      const s=stat.get(n.id),p=n.p;
      const c=plan.nodes.get(n.id);
      let wait=0;
      for (const e of out.get(n.id)) {
        const l=links.get(e.id), rt=e.delay+l.wire+stat.get(e.to).full;
        if (p.policy==='split') wait+=(rt+(e.calls-1)*l.wire)*l.share;
        else if (serial(n)) wait+=rt*e.calls;
        else wait=Math.max(wait,rt+(e.calls-1)*l.wire);
      }
      s.own=s.ms+(p.windowMs||0)/2;
      s.full=s.own+(p.early?0:wait*s.pass);
      if (isSource(n)||!s.ratio) continue;
      const costs=[[c.fit*c.lanes*1000/(p.hold||c.type==='lambda'||c.type==='run'||n.type==='lb'?s.full:s.ms),'处理并发']];
      if(c.dynamic&&s.cpu*c.t.cpuPct>0)costs.push([c.fit*c.perCPU*100000/(s.cpu*c.t.cpuPct),'容器 CPU']);
      if(!c.fit)costs.unshift([0,'无可用实例']);
      const write=s.mix?.write??p.write;
      const required=Math.min(write>=100-1e-8?Infinity:L.required(n,c.t,'read'),
        write?L.required(n,c.t,'write'):Infinity);
      if(c.t.voters>c.max||required>Math.min(c.fit,L.copiesFor(n,c.t)))
        costs.push([0,'副本配置']);
      if(n.type==='dynamo'&&c.t.itemKB>400)costs.push([0,'项目过大']);
      if(n.type==='dynamo'&&(s.mix?.scan??p.scan)>=100-1e-8&&L.dynUnits(n,c.t,'scan')>3000*c.t.keys)
        costs.push([0,'单次扫描超过读预算']);
      if(c.type==='lambda')costs.push([c.max*10,'函数请求率']);
      if (s.io) costs.push([c.fit*1000/s.io,'读写带宽']);
      if (s.lock) costs.push([1000/s.lock,'热点写入']);
      if (p.limit) costs.push([p.limit,'入口限速']);
      if (isBroker(n)&&wait) costs.push([dispatchSlots(n,c.t)*1000/wait,n.type==='kafka'?'分区消费':'确认窗口']);
      const priced=n.type==='dynamo'&&s.mix?{...n,p:{...p,write:s.mix.write,scan:s.mix.scan}}:n;
      costs.push([L.serviceLimit(priced,c.t,s.kb),'服务配额']);
      const [local,kind]=costs.sort((a,b)=>a[0]-b[0])[0];
      Object.assign(s,{local,kind,cap:local/s.ratio});
      bounds.push({id:n.id,name:n.name,kind,ratio:s.ratio,local,cap:s.cap});
    }
    L.hardwareBounds(d,plan,stat,links,bounds);
    bounds.sort((a,b)=>a.cap-b.cap);
    const offered=arrivals(d,roots,base);
    return {stat,links,base,bounds,bottleneck:bounds[0],offered,peak:Math.max(...offered),plan};
  }

  const examples={
    shop:['商品详情查询','查询商品，未命中时回源，同时通过 Kafka 处理浏览事件。'],
    order:['异步订单处理','消息已入队，消费者宕机 5 秒，恢复后多久能追上？'],
    stream:['实时数据管道','传感器 → Kafka → Flink → ClickHouse，试试增加分区。'],
    search:['并行搜索','关键词与向量检索并行执行，慢分支决定何时完成。'],
    media:['图片分发','CDN 未命中时访问对象存储，比较大文件和小请求。'],
    chat:['消息广播','把一条消息分发给多位订阅者，放大下游工作量。'],
    object:['对象关联查询','跟随关联加载多个对象，观察命中率对点查成本的影响。'],
    sqlite:['SQLite 实测样本','用十万行内存表的实测均值，观察 1% 扫描对突发请求的影响。'],
    shared:['混部与故障域','API、RabbitMQ 和 MySQL 共用一台主机。迁出数据库，观察内存和 CPU。'],
    elastic:['容器扩容','流量突增时观察 HPA 的采样、启动等待和节点池上限。'],
    queueScale:['队列驱动扩容','用 KEDA 按未确认消息数拉起 Worker，比较轮询与积压。'],
    functions:['从零启动','同一个处理器在 Cloud Run 和 Lambda 上的启动、配额与并发。'],
    empty:['空白画布','从一个流量源开始，自己搭建系统。']
  };
  function example(key='shop') {
    if (!own(examples,key)) key='shop';
    if(key.startsWith('study-'))return globalThis.DesignLab.Arch?.designFor(key.slice(6))||globalThis.DesignLab.interviewDesign(key.slice(6),true);
    const d={format:'myNotes-system-design',version:1,name:examples[key][0],flow:profile(),nodes:[],edges:[]};
    const node=(type,x,y=0,name='',opts={})=>{
      const n=makeNode('n'+(d.nodes.length+1),type,Math.round(x*236),Math.round(y*188),name,opts);
      d.nodes.push(n);return n.id;
    };
    const link=(a,b,opts={})=>d.edges.push(makeEdge('e'+(d.edges.length+1),a,b,opts));
    const chain=(...ns)=>ns.slice(1).forEach((v,i)=>link(ns[i],v));
    if (key==='shop') {
      const web=node('http',0,0,'网页请求',{data:'商品 ID'});
      const api=node('service',1,0,'商品服务',{data:'商品查询'});
      const cache=node('redis',2,-0.57);
      const mysql=node('mysql',3,-0.57,'MySQL',{lanes:4,write:0,scan:3,rows:100000});
      const queue=node('kafka',2,0.57);
      const analytics=node('flink',3,0.57,'Flink');
      chain(web,api,cache,mysql);link(api,queue,{label:'浏览事件',kb:0.5});link(queue,analytics);
    } else if (key==='order') {
      d.flow.mode='steady';
      const api=node('service',1,0,'下单服务',{job:'order',ms:6,data:'新订单'});
      chain(node('http',0,0,'下单请求',{rps:500}),api,node('rabbit',2,0),
        node('worker',3,0,'订单处理',{fault:'all',at:10,down:5}),node('mysql',4,0,'订单库',{write:100,scan:0}));
    } else if (key==='stream') {
      chain(node('iot',0,0,'设备上报',{rps:2000}),node('kafka',1,0,'Kafka',{partitions:4}),
        node('flink',2,0,'Flink 聚合',{keep:5}),node('click',3,0,'ClickHouse',{rows:2000}));
    } else if (key==='search') {
      const svc=node('service',1,0,'搜索服务',{data:'搜索词'});
      chain(node('http',0,0,'搜索请求',{rps:550}),svc);
      link(svc,node('elastic',2,-0.52));
      link(svc,node('vector',2,0.52));
    } else if (key==='media') {
      chain(node('http',0,0,'图片请求',{rps:600,kb:0.5}),node('cdn',1,0,'CDN',{kb:512}),
        node('s3',2,0));
    } else if (key==='chat') {
      const gateway=node('socket',1,0);
      const bus=node('pubsub',2,0.52);
      chain(node('event',0,0,'聊天消息',{rps:300}),gateway);
      link(gateway,node('cassandra',2,-0.52,'消息存档',{write:100}));
      link(gateway,bus);
      link(bus,node('worker',3,0.52,'推送服务',{job:'notify',ms:4,copies:2,lanes:10,data:'送达回执'}),{calls:6});
    } else if (key==='object') {
      chain(node('http',0,0,'查询请求',{rps:500}),node('service',1,0,'客户资料服务'),
        node('objectdb',2,0,'ObjectDB',{refs:6,identityHit:40,scan:0,write:0}));
    } else if (key==='shared') {
      chain(node('http',0,0,'下单请求',{rps:130}),node('service',1,0,'订单 API',{ms:5,job:'order',copies:2}),
        node('rabbit',2,0,'RabbitMQ',{early:true}),node('worker',3,0,'入账任务',{ms:3}),
        node('mysql',4,0,'订单库',{scan:0,write:100,rows:100000}));
      d.hosts=[globalThis.DesignLab.host('h1','server','订单主机',{cores:2,ram:1024,reserve:256,at:13,down:3})];
      for(const i of [1,2,4])d.nodes[i].on=['h1'];
      d.nodes[2].tune={rss:96};d.nodes[4].tune={bufferMB:384};
    } else if (key==='elastic') {
      Object.assign(d.flow,{seconds:60,begin:15,length:24,factor:6});
      chain(node('http',0,0,'网页请求',{rps:90}),node('service',1,0,'用户服务',{ms:6,lanes:10}),
        node('redis',2,0),node('postgres',3,0,'用户库',{scan:0,write:5}));
      d.hosts=[globalThis.DesignLab.host('h1','hpa','API 节点池',{units:2,cores:2,max:6,boot:2000,cool:15,period:5})];
      d.nodes[1].on=['h1'];
    } else if (key==='queueScale') {
      Object.assign(d.flow,{seconds:45,begin:12,length:10,factor:7,drain:30});
      chain(node('event',0,0,'通知事件',{rps:90}),node('rabbit',1,0,'待发送',{early:true}),
        node('worker',2,0,'推送任务',{job:'notify',ms:8}),node('redis',3,0,'发送记录'));
      d.hosts=[globalThis.DesignLab.host('h1','keda','消费节点池',{units:2,cores:3,max:6,boot:1500,cool:6,period:4,backlog:80})];
      d.nodes[2].on=['h1'];
    } else if (key==='functions') {
      Object.assign(d.flow,{mode:'trace',seconds:25,arrival:'fixed',
        trace:[1,10,30,30,30,0,0,0,0,0,0,0,0,1,20,60,150,200,300,500,300,200,60,20,1]});
      chain(node('http',0,0,'图片请求',{rps:100,kb:12}),node('service',1,0,'生成缩略图',{job:'custom',ms:12,kb:64}),
        node('s3',2,0));
      d.hosts=[globalThis.DesignLab.host('h1','run','缩略图容器',{cool:4,boot:800,max:10,concurrency:8}),
        globalThis.DesignLab.host('h2','lambda','备选函数环境',{max:20,cool:4,boot:160})];
      d.nodes[1].on=['h1'];d.nodes[2].tune={action:'put'};
    } else if (key==='sqlite') {
      Object.assign(d.flow,{seconds:12,begin:4,length:4});
      link(node('event',0,0,'本地查询',{rps:12000,kb:0.125,data:'查询参数'}),node('sqlite',1),
        {delay:0,mbps:1000000});
    }
    return d;
  }
  globalThis.DesignLab={groups,catalog,jobs,policies,modes,faults,limits,keys,ranges,profile,defaults,makeNode,makeEdge,
    familyOf,isSource,isBroker,dispatchSlots,scanIO,pointMs,scanTime,transfer,cost,pass,outName,serial,
    rateAt,sourceAt,sourceRate,own,assert,validate,graph,preflight,analyze,examples,example,distribution,expansion};
})();
