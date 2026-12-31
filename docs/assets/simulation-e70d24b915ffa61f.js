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
  function graph(d) {
    const map=new Map(d.nodes.map(n=>[n.id,n]));
    const incoming=new Map(),out=new Map();
    for(const n of d.nodes) { incoming.set(n.id,0);out.set(n.id,[]); }
    const pairs=new Set();
    for(const e of d.edges) {
      assert(map.has(e.from)&&map.has(e.to),'连线指向不存在的组件');
      assert(!isSource(map.get(e.to)),'流量源只能输出，不能作为下游');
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
    assert(order.length===d.nodes.length,'这条连线会形成环。请用消息队列的有限重试处理失败。');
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
    const seen=new Set(roots.map(n=>n.id));
    for (const n of order) {
      const links=out.get(n.id);
      if (!links.length&&(isSource(n)||isBroker(n))) add('output',n.name+' 还没有连接下游'+(isBroker(n)?'消费者':'组件')+'。',[n]);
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
    const base=d.nodes.filter(isSource).reduce((v,n)=>v+n.p.rps,0);
    const peak=Math.max(1,...Array.from({length:d.flow.seconds},(_,i)=>rateAt(d.flow,i,base)));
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
  function project(d,payloadFloor,rate) {
    const L=globalThis.DesignLab;
    const {order,out,roots,map}=graph(d);
    const base=roots.reduce((v,n)=>v+n.p.rps,0);
    const stat=new Map(order.map(n=>[n.id,{ratio:0,kb:0,own:0,full:0}]));
    const links=new Map(),bounds=[];
    // A floor applied to the mean of two merged streams would underprice
    // small packets. Keep weighted size classes only for this assessment.
    const mixes=payloadFloor?.size?new Map(order.map(n=>[n.id,new Map()])):null;
    for (const n of order) {
      const s=stat.get(n.id), edges=out.get(n.id);
      const t=L.tune(n);
      if (isSource(n)) {s.ratio=n.p.rps/base;s.kb=L.inputKB(n,t);}
      else s.kb=s.ratio?s.kb/s.ratio:0;
      Object.assign(s,cost(n,s.kb,t));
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
      const required=Math.min(p.write===100?Infinity:L.required(n,c.t,'read'),
        p.write?L.required(n,c.t,'write'):Infinity);
      if(c.t.voters>c.max||required>Math.min(c.fit,L.copiesFor(n,c.t)))
        costs.push([0,'副本配置']);
      if(n.type==='dynamo'&&c.t.itemKB>400)costs.push([0,'项目过大']);
      if(n.type==='dynamo'&&p.scan===100&&L.dynUnits(n,c.t,'scan')>3000*c.t.keys)
        costs.push([0,'单次扫描超过读预算']);
      if(c.type==='lambda')costs.push([c.max*10,'函数请求率']);
      if (s.io) costs.push([c.fit*1000/s.io,'读写带宽']);
      if (s.lock) costs.push([1000/s.lock,'热点写入']);
      if (p.limit) costs.push([p.limit,'入口限速']);
      if (isBroker(n)&&wait) costs.push([dispatchSlots(n,c.t)*1000/wait,n.type==='kafka'?'分区消费':'确认窗口']);
      costs.push([L.serviceLimit(n,c.t,s.kb),'服务配额']);
      const [local,kind]=costs.sort((a,b)=>a[0]-b[0])[0];
      Object.assign(s,{local,kind,cap:local/s.ratio});
      bounds.push({id:n.id,name:n.name,kind,ratio:s.ratio,local,cap:s.cap});
    }
    L.hardwareBounds(d,plan,stat,links,bounds);
    bounds.sort((a,b)=>a.cap-b.cap);
    const offered=Array.from({length:d.flow.seconds},(_,s)=>rateAt(d.flow,s,base));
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
    if(key.startsWith('study-'))return globalThis.DesignLab.interviewDesign(key.slice(6),true);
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
    rateAt,own,assert,validate,graph,preflight,analyze,examples,example,distribution,expansion};
})();

/* Technology-specific decisions, resource parameters and validation.
 * An unset override follows the profile. Observed costs, upstream defaults
 * and workload assumptions have deliberately different labels in the UI. */
(() => {
  'use strict';
  const L=globalThis.DesignLab;
  const managed=new Set(['cdn','dynamo','sqs','pubsub','s3']);
  const number=(name,value,unit,max,note,min=0,integer=false)=>({name,value,unit,min,max,integer,note});
  const count=(name,value,max,note,min=1)=>number(name,value,'',max,note,min,true);
  const choice=(name,value,options,note)=>({name,value,options,note});
  const percent=(name,value,note)=>number(name,value,'%',100,note);
  const mb=(name,value,note)=>number(name,value,'MiB',1048576,note);
  const ms=(name,value,note)=>number(name,value,'ms',600000,note);
  const conn=(value,note,min=1)=>count('每实例连接上限',value,1000000,note,min);
  const response=()=>ms('复制确认往返',0,'填实测增量。0 表示原耗时已含确认，写入仍须满足副本要求。');
  const sync=(name,v='sync')=>({
    flush:choice(name,v,{sync:'等待刷盘',defer:'异步刷盘'},'异步可能丢失最后一段已确认写入。该风险也进入系统总览。'),
    flushMs:ms('额外刷盘等待',0,'仅同步写入等待。原写耗时已含持久化时设 0，避免重复。')
  });
  const cache=(size,where)=>({
    dataset:mb('有效工作集',size,'场景输入。按活跃键和实测单键内存估算，没有通用命中率。'),
    quota:mb('数据内存上限',size,where)
  });
  const formatKB=(name,def,note)=>number(name,def,'KiB',1048576,note);
  const replication=()=>count('复制因子 RF',1,128,'同一条记录的副本数，与总工作实例数分开。超过实例数会给出诊断。');
  const pages=pageKB=>({
    activeMB:mb('点查热数据',0,'填实际反复访问的页总量。0 表示本地耗时已含随机读，关闭此附加估算。'),
    pageKB:choice('数据库页大小',String(pageKB),Object.fromEntries((pageKB===16?[4,8,16,32,64]:[1,2,4,8,16,32]).map(v=>[v,v+' KiB'])),
      '按均匀访问、每次点查请求一页估算未命中读。另有操作系统缓存时，可下调热数据量。')
  });
  function product(n) {
    switch(n.type) {
      case 'limiter':return {
        algorithm:choice('放行算法','bucket',{bucket:'令牌桶',fixed:'固定秒窗'},'整组共享一份放行速率，模拟已协调的配额。真实的进程内桶不能自动跨机器共享。'),
        burst:count('桶容量',150,10000000,'初始满桶，每个请求消耗 1 枚，按毫秒间隔连续补充。固定秒窗忽略此项。')
      };
      case 'ring':return {
        routing:choice('分片算法','ring',{ring:'虚拟节点环',modulo:'按节点数取余'},'仅在「按权重选一路」下生效。按目标 ID 固定映射。取余模式下所有正权重节点等权。'),
        tokens:count('每单位权重的虚拟节点',64,512,'每个正权重目标取权重乘本值并四舍五入，至少 1 个，最多 512 个。增大可改善区间不均，无法拆开单个热键。'),
        skew:percent('额外热点流量',0,'这部分请求固定落到同一个键。其余均匀抽取 4,096 个示例键。下游失效时保留原归属，不自动复制数据。')
      };
      case 'snowflake':return {
        bits:count('毫秒内序列位数',12,20,'每台每毫秒有 2 的该次方个序号。示例保留 41 位时间，同 10 位机器号共享其余 22 位。'),
        batch:count('每次申请 ID 数',1,1048576,'同一批必须在一个节点、同一毫秒内分配。超额立即拒绝，可在上游排队。未产生真实 ID。')
      };
      case 'smtp':return {
        domains:count('均匀受载的目的域',1,1000000,'假设收件人均匀分布。集中投递到一个域时请填 1。'),
        perDomain:count('每实例每域并发',20,100000,'参考 Postfix 的 default_destination_concurrency_limit。实际还受退避与服务进程数影响。'),
        replyMs:ms('等待下一跳应答',25,'每封占用连接，计入网络与远端接收处理。示例耗时请用实测替换。'),
        setupMs:ms('建连与握手',30,'复用连接时把该成本均摊到多封邮件。'),
        reuseMail:count('每连接邮件数',5,100000,'平均复用数。不同收件域之间无法任意复用连接。')
      };
      case 'postgis':return {
        spatial:choice('候选筛选','gist',{gist:'GiST 包围盒',scan:'遍历所有位置'},'局部平面、均匀密度模型。先用正方形框选，再做精确距离判断。无需表达全部 SQL 查询计划。'),
        points:count('位置总数',1000000,1000000000,'本实例可检索地点总量。'),
        density:count('每平方公里地点数',100,1000000,'用城市热点区域的实际密度替换。'),
        radius:number('搜索半径',1,'km',10000,'矩形粗筛面积约 4 × 半径²，候选数不超过位置总数。',.001),
        distanceUs:number('每个候选核验',1,'μs',1000000,'输入本机测得的单次距离判断成本。基础耗时另计。'),
        indexMB:mb('GiST 索引工作集',64,'索引模式才保留，填入驻留内存的部分。')
      };
      case 'osrm':return {
        graphMB:mb('路网驻留内存',512,'按实际切片和预处理算法测量。此值仅为练习输入。'),
        origins:count('出发点数',1,10000,'单条路线填 1 × 1。表查询按出发点数乘目的地数计算。'),
        destinations:count('目的地数',1,10000,'矩阵中的每个结果按额外 8 B 暂存，响应序列化另计。'),
        pairUs:number('每多一对地点',30,'μs',1000000,'首对包含在基础耗时，追加项按实测均摊。实际耗时还取决于路网与搜索范围。')
      };
      case 'prometheus':return {
        series:count('活跃时间序列',100000,1000000000,'每个指标名与完整标签组合对应一条序列。用于估计已有数据，含历史已过期序列时另加磁盘。'),
        seriesKB:formatKB('每序列实测内存',3,'示例预算，实测 Head 增量除以新增序列数。'),
        interval:count('采集周期（秒）',15,86400,'用于推算全量采集速率和保留空间。模拟的实际入口流量由上游决定。'),
        days:count('保留天数',15,3650,'未另设保留策略时常用 15 天。按每样本压缩后 2 B 估算数据块，WAL 和索引另加。'),
        samples:count('每批样本数',100,1000000,'一次请求包含多少个样本。上游负载大小应覆盖整批。'),
        sampleUs:number('每样本追加',1,'μs',1000000,'根据实测 CPU 时间填写，额外计入单批处理成本。')
      };
      case 'zset':return {
        command:choice('有序集合命令','add',{add:'ZADD 更新一个分数',range:'ZRANGE 读取区间'},'单榜单的写入由一个主节点串行执行。多个实例表示独立分榜，不能直接合成全局名次。'),
        members:count('每榜成员数',100000,1000000000,'用大集合的对数查找成本近似。小集合的紧凑编码和具体实现可能不同。'),
        memberBytes:count('实测平均成员开销（B）',128,1048576,'用 MEMORY USAGE 增量除以新增成员数，包含索引和分配开销。'),
        returned:count('读取名次数',10,1000000,'仅按排名读取时有效，最多取实际成员数。'),
        stepUs:number('每次查找或返回开销',1,'μs',1000000,'示例将查找步数取为向上取整的 log₂(N+1)，读取再加返回成员数。按实测校准。')
      };
      case 'http':return {
        reuse:choice('HTTP/1.1 连接','keep',{keep:'复用已建连接',fresh:'每次新建'},'重建时给每次调用增加下方握手延迟。'),
        handshake:ms('连接建立耗时',0,'填入 TCP、TLS 建连时延，0 代表尚未计入。'),
        header:formatKB('附加请求头',0,'额外字节进入每条出站链路。')
      };
      case 'event':return {
        records:count('单个信封的事件数',1,10000,'入口速率计信封数，单条大小为单个事件。组包会放大消息、带宽和缓冲占用。'),
        meta:formatKB('信封开销',0,'包括实际元数据和序列化开销。')
      };
      case 'iot':return {
        qos:choice('MQTT 交付级别','q0',{q0:'0 · 不等确认',q1:'1 · 至少一次',q2:'2 · 恰好一次'},'只估发布方到代理一跳。QoS 2 用于通用 MQTT，AWS IoT Core 仅支持 0 和 1。业务去重另计。'),
        rtt:ms('设备网络 RTT',0,'QoS 1 加一轮，QoS 2 加两轮。按链路观测填写。')
      };
      case 'lb':return {
        balance:choice('分流策略','weighted',{weighted:'按权重',healthy:'跳过不可用后端',least:'最少在途请求'},'只对按权重选一路的分支生效。后两项假设能立即识别故障。'),
        clients:conn(512,'参考 NGINX 单个 worker 的默认连接数，代理的上下游都要占用连接。',2)
      };
      case 'gateway':return {
        bodyKB:formatKB('请求大小上限',0,'0 不限制。可参照 API Gateway REST API 10 MB 设置。'),
        authMs:ms('额外鉴权开销',0,'企业网关可叠加实际策略执行耗时。')
      };
      case 'socket':return {
        idle:count('每实例常驻连接',0,10000000,'常驻连接单独占用句柄，活动调用另计。',0),
        socketKB:formatKB('每连接基线内存',64,'参考 websockets 15 asyncio 默认压缩时的单连接基线。另计应用内存。'),
        bodyKB:formatKB('消息大小上限',0,'0 不限制。自建 WebSocket 不继承云网关配额。')
      };
      case 'service':return {
        pool:count('下游连接池上限',0,100000,'每实例的同步调用池。0 表示未单独限制，等待下游占槽时才生效。',0)
      };
      case 'worker':return {
        batchKB:formatKB('单任务解码空间',0,'解析、反序列化额外占用，按正在处理的任务数计入内存。')
      };
      case 'lambda':return {
        initMB:mb('依赖与运行时增量',0,'函数包和扩展的实测常驻增量，随执行环境复制。冷启动由部署层调度。')
      };
      case 'mysql':return {
        bufferMB:mb('InnoDB 缓冲池',128,'8.4 默认 128 MiB。独占主机的内存比例不能直接套在每个混部实例上。'),
        ...pages(16),
        clients:conn(151,'MySQL 8.4 默认 151 个连接。这里按每次活动查询独占一个连接。'),
        ...sync('事务日志提交')
      };
      case 'postgres':return {
        bufferMB:mb('shared_buffers',128,'通常为 128 MiB。专用服务器可从内存的 25% 起调。'),
        ...pages(8),
        clients:conn(100,'通常为 100。此处未扣除超级用户预留的连接。'),
        workMB:mb('work_mem',4,'PostgreSQL 18 默认每个排序操作 4 MiB，超出部分写临时文件。'),
        sortMB:mb('扫描附加排序量',0,'仅在扫描需要排序时填写。每次扫描假设一个排序算子，溢写部分一写一读。'),
        ...sync('synchronous_commit')
      };
      case 'mongo':return {
        bufferMB:mb('WiredTiger 内部缓存',0,'0 表示按容器或主机 RAM 自动估算。混部时应明确限制每个进程的缓存。'),
        voters:count('投票数据节点',1,7,'按全员投票、无仲裁者的副本集估算。失去多数后无法继续维持主节点。'),
        majority:choice('写关注','majority',{majority:'majority · 多数确认',one:'w:1 · 主节点确认'},'少数分区内的主节点按立即退位处理。w:1 不等待复制确认，存在回滚风险。'),
        replicaMs:response()
      };
      case 'objectdb':return {
        bufferMB:mb('页缓存',64,'参考 ObjectDB 引擎配置示例，不是内存下限。'),
        resultMB:mb('查询结果缓存',32,'配置示例。关联对象在请求类型区域单独设置。'),
        clients:count('引擎并发线程上限',10,100000,'以配置示例中的 max-threads 为起点。')
      };
      case 'cassandra':return {
        heap:mb('JVM 堆预算',2048,'Cassandra 生产建议从 2 GiB 堆起，还需给页缓存和堆外留空间。'),
        voters:replication(),
        readCL:choice('读一致性','one',{one:'ONE',majority:'QUORUM',all:'ALL'},'提高要求会减少可容忍的离线副本数。'),
        writeCL:choice('写一致性','one',{one:'ONE',majority:'QUORUM',all:'ALL'},'模型按单数据中心计算，未模拟冲突修复。'),
        replicaMs:response()
      };
      case 'dynamo':return {
        consistency:choice('读取方式','eventual',{eventual:'最终一致',strong:'强一致'},'表读取每 4 KiB 向上取整，最终一致使用一半的读单位。'),
        keys:count('均匀受载分区',1,10000,'按每分区 3,000 RCU 和 1,000 WCU 做稳态预算。热点只填热点命中的分区。'),
        itemKB:number('单个项目大小',n.p.rowBytes/1024,'KiB',1024,'上限 400 KiB。实验一次扣除全扫的读单位，超过单秒预算就拒绝。实际可分页跨秒读取。',1/1024)
      };
      case 'sqlite':return {pageMB:mb('额外内存页开销',0,'内存库按行数 × 负载字节计内存下界，页、索引和驱动开销请另加。')};
      case 'redis':return {
        ...cache(0,'maxmemory。0 按给定的有效工作集保留，不模拟逐键驱逐。'),
        clients:conn(10000,'默认 maxclients 还受操作系统文件描述符约束。'),
        policy:choice('满载策略','lru',{lru:'近似 LRU',deny:'noeviction'},'工作集大于上限时按均匀访问估算命中率。拒绝新写时会提示缓存填充风险。')
      };
      case 'memcached':return {
        ...cache(0,'-m 限制数据内存。0 按给定的有效工作集保留。'),
        quota:mb('数据内存上限',64,'Memcached 1.6.39 默认 -m 64。0 按给定工作集估算。'),
        threads:count('worker 线程',4,1024,'默认 4，限制同时处理的命令数。'),
        clients:conn(1024,'常见默认 1,024。一个工作线程可管理多个连接。'),
        maxItem:formatKB('最大条目',1024,'常用默认 1 MiB。超过限制视为不能缓存，直接回源。')
      };
      case 'cdn':return {
        bypass:percent('禁止缓存比例',0,'例如含私人数据的响应，直接回源。其余才按命中率抽样。'),
        rate:count('分发 RPS 配额',250000,100000000,'按 CloudFront 常规分发的可调默认值，不适用于固定费率计划。')
      };
      case 'kafka':return {
        heap:mb('Broker 堆预算',1024,'4.2 启动脚本未设置 KAFKA_HEAP_OPTS 时的示例。操作系统页缓存另计。'),
        voters:replication(),acks:choice('写入确认','all',{all:'acks=all',one:'acks=1'},'all 等待当前所有 ISR，min ISR 是准入门槛。acks=1 只等 leader。'),
        minISR:count('min.insync.replicas',1,128,'近似假设存活副本均在 ISR。'),
        retention:number('日志保留',168,'小时',87600,'按删除策略 7 天起算。已消费仍占盘。可用小数模拟短保留。'),
        replicaMs:response()
      };
      case 'rabbit':return {
        queueType:choice('队列实现','classic',{classic:'Classic',quorum:'Quorum'},'Quorum 需要可用副本过半。每份在途索引按至少 32 B 计。'),
        walMB:mb('仲裁队列 WAL',512,'4.2 默认 512 MiB，同一 broker 节点只算一次，按上限预留。'),
        watermark:percent('发布内存水位',60,'按 RabbitMQ 4.2 参考值。到达水位暂不接收新发布，统计为限流。'),
        replicaMs:response()
      };
      case 'sqs':return {
        mode:choice('队列类型','standard',{standard:'Standard',fifo:'FIFO · 非高吞吐'},'单分区 FIFO、每次一条消息，按每操作 300 次/秒建模。'),
        groups:count('活跃消息组',1,4096,'FIFO 模式逐组顺序消费。'),
        inFlight:count('在途预算',120000,10000000,'Standard 常见约 120,000 条。未投递的不占在途。')
      };
      case 'pubsub':return {
        ordered:count('有序键数',0,1000000,'0 为无序。每个有序键按发布 1 MB/s 和组内顺序消费估算。',0)
      };
      case 'flink':return {
        taskMB:mb('TaskManager 进程',1728,'Flink 2.1 发行配置值。用本作业不含下方额外状态的预算覆盖。'),
        stateMB:mb('额外任务状态',0,'超出进程预算的内存状态，同时作为单次全量快照的有效数据大小。'),
        checkpoint:count('快照间隔（秒）',0,3600,'0 表示不做周期快照。按每轮一次全量顺序写计本地暂存带宽。',0)
      };
      case 'spark':return {
        heap:mb('Executor 堆',1024,'Spark JVM executor 默认 1 GiB，另计常规 YARN/K8s 开销预算。'),
        cacheMB:mb('额外堆外缓存',0,'仅填 executor 堆外另行保留的缓存。')
      };
      case 's3':return {
        action:choice('对象操作','get',{get:'GET / HEAD',put:'PUT'},'在总览中核对每前缀参考速率。该参考是服务能力的下界。'),
        prefixes:count('均匀分区前缀',1,1000000,'仅对通用桶估算。AWS 可以逐渐扩容，未将公开的最低能力设为硬限速。'),
        quota:count('客户端请求预算',0,10000000,'每个前缀的应用限额，0 表示不额外限制。',0)
      };
      case 'minio':return {
        action:choice('对象操作','get',{get:'完整读取',put:'持续写入'},'写入按纠删码计算实际磁盘写量，读路径假设无损坏分片。'),
        drives:count('纠删组盘数',16,16,'示例为一个 16 盘的纠删组。',4),
        parity:count('校验分片数',4,8,'不得超过组盘数一半。增大冗余会减少可用空间。')
      };
      case 'elastic':return {
        heap:mb('JVM 堆',0,'0 表示用可用额度 50% 作预算上界。同机堆之和也要留出文件系统缓存。'),
        shards:count('每次查询的分片数',1,1024,'按每个搜索分片一个线程的处理工作估算总 CPU，单次耗时为单片基准。')
      };
      case 'vector':return {
        vectors:count('每副本向量数',0,1000000000,'0 表示未填语料规模。',0),dims:count('向量维数',768,65536,'按实际 embedding 维数设置。'),
        precision:choice('内存表示','float',{float:'Float32',int8:'Int8 · 标量量化'},'内存按 4 或 1 字节计，量化仍保留原始磁盘数据。召回率需实测。'),
        graphM:count('HNSW m',16,512,'图边额外内存按 Qdrant 的容量指南估算。')
      };
      case 'click':return {
        block:count('并发处理块行数',8192,10000000,'按小内存调优示例。单次活跃内存按投影宽度 × 块行数。'),
        aggregateMB:mb('每查询聚合状态',0,'按观测值填入，按活动查询数计。')
      };
      default:return {};
    }
  }
  function fields(n) {
    const app=L.familyOf(n)==='app';
    const base=product(n);
    if(L.familyOf(n)==='stream')base.emit=choice('窗口输出','each',{each:'逐条转发',count:'按窗口计数'},
      '计数时，每个实例在一个非空处理时间窗口只发一条汇总。下游成功才确认整组。窗口为 0 时仍逐条发。未重建事件时间、水位线或去重状态。');
    if(!L.isSource(n)&&!managed.has(n.type)) Object.assign(base,{
      rss:mb('额外常驻内存',app?45:n.type==='gateway'?500:0,app?'示例为实测 Node.js 进程 RSS 向上取整。用本服务实测常驻量覆盖。':n.type==='gateway'?'以 Kong 单 worker 的参考预算起步。按实际 worker 数和插件调高。':'实例的进程、系统库等额外常驻量，不重复计上面的缓存和堆。0 为未校准。'),
      cpuPct:percent('本地耗时中 CPU 占比',100,'未校准时按本地固定处理完全占用一个核的上界估算。磁盘传输和网络等待不占核。'),
      workKB:formatKB('每任务额外工作内存',0,'每个活动请求已保留一份输入，额外工作集可按实测添加。'),
      volume:mb('额外已用磁盘',0,'每实例已有文件、索引和日志，不重复计入模型已有的数据量。'),
      ioKiB:formatKB('每次附加磁盘传输',0,'只填模型外的平均磁盘字节，例如缓存未命中后的随机读取。'),
      ioOps:number('每次附加 I/O 次数',0,'IO',100000,'额外磁盘操作或其期望值。例如 10% 点查触发一次随机读，填 0.1。')
    });
    return base;
  }
  function tune(n) {
    const defaults=Object.fromEntries(Object.entries(fields(n)).map(([k,v])=>[k,v.value]));
    return Object.assign(defaults,n.tune);
  }
  function validateTuning(n,custom) {
    L.assert(custom&&typeof custom==='object'&&!Array.isArray(custom),'组件选型设置格式错误');
    const allowed=fields(n),clean={};
    for (const [key,value] of Object.entries(custom)) {
      L.assert(L.own(allowed,key),'未知的组件决策参数');
      const f=allowed[key];
      L.assert(f.options?typeof value==='string'&&L.own(f.options,value):
        Number.isFinite(value)&&value>=f.min&&value<=f.max&&(!f.integer||Number.isInteger(value)),
        n.name+' · '+f.name+' 超出允许范围');
      clean[key]=value;
    }
    const v=tune({...n,tune:clean});
    const problem=tuningConflict(n,v);
    L.assert(!problem,problem?.message);
    return clean;
  }
  function tuningConflict(n,v){
    if(n.type==='minio'&&v.parity*2>v.drives)return {keys:['parity','drives'],
      message:'纠删组有 '+v.drives+' 块盘，最多允许 '+Math.floor(v.drives/2)+' 个校验分片，当前为 '+v.parity+' 个。'};
    return null;
  }

  function inputKB(n,t=tune(n)) {
    if(n.type==='http')return n.p.kb+t.header;
    if(n.type==='event')return n.p.kb*t.records+t.meta;
    return n.p.kb;
  }
  function inputDelay(n,t=tune(n)) {
    if(n.type==='http')return t.reuse==='fresh'?t.handshake:0;
    if(n.type==='iot')return t.rtt*({q0:0,q1:1,q2:2}[t.qos]);
    return 0;
  }
  function hitRate(n,t,kb) {
    if(n.type==='cdn')return n.p.hit*(1-t.bypass/100);
    if(n.type==='memcached'&&t.maxItem&&(n.p.kb||kb)>t.maxItem)return 0;
    const ratio=t.quota&&t.dataset?Math.min(1,t.quota/t.dataset):1;
    return n.p.hit*ratio;
  }
  function copiesFor(n,t) {
    return n.type==='rabbit'&&t.queueType==='quorum'?n.p.copies:t.voters||1;
  }
  function required(n,t,op) {
    const rf=copiesFor(n,t),quorum=Math.floor(rf/2)+1;
    if(n.type==='rabbit'&&t.queueType==='quorum')return quorum;
    if(n.type==='kafka')return t.acks==='all'?t.minISR:1;
    if(n.type==='mongo'&&op==='write')return quorum;
    if(n.type==='cassandra') {
      const level=op==='write'?t.writeCL:t.readCL;
      return level==='all'?rf:level==='majority'?quorum:1;
    }
    return 1;
  }
  function maxSlots(n,t,hold=n.p.hold) {
    if(L.isSource(n))return 1;
    let slots=n.p.lanes;
    if(t.clients)slots=Math.min(slots,Math.floor(t.clients/(n.type==='lb'?2:1)));
    if(n.type==='service'&&t.pool&&hold)slots=Math.min(slots,t.pool);
    if(n.type==='memcached')slots=Math.min(slots,t.threads);
    if(n.type==='smtp')slots=Math.min(slots,t.domains*t.perDomain);
    if(['redis','zset','snowflake'].includes(n.type))slots=1;
    return Math.max(1,slots);
  }
  function staticMemory(n,t,limit) {
    const p=n.p;
    let reserved=t.rss||0;
    switch(n.type) {
      case 'zset':reserved+=t.members*t.memberBytes/1048576;break;
      case 'postgis':if(t.spatial==='gist')reserved+=t.indexMB;break;
      case 'osrm':reserved+=t.graphMB;break;
      case 'prometheus':reserved+=t.series*t.seriesKB/1024;break;
      case 'mysql': case 'postgres': reserved+=t.bufferMB;break;
      case 'mongo':reserved+=t.bufferMB||Math.max(256,(limit-1024)*.5); break;
      case 'objectdb':reserved+=t.bufferMB+t.resultMB;break;
      case 'sqlite':reserved+=p.rows*p.rowBytes/1048576+t.pageMB;break;
      case 'cassandra':reserved+=t.heap;break;
      case 'socket':reserved+=t.idle*t.socketKB/1024;break;
      case 'lambda':reserved+=t.initMB;break;
      case 'kafka':reserved+=t.heap;break;
      case 'flink':reserved+=t.taskMB+t.stateMB;break;
      case 'spark':reserved+=t.heap+Math.max(384,t.heap*.1)+t.cacheMB;break;
      case 'rabbit':if(t.queueType==='quorum')reserved+=t.walMB;break;
      case 'elastic':reserved+=t.heap||limit/2;break;
      case 'vector':reserved+=t.vectors*(t.dims*(t.precision==='int8'?1:4)+t.graphM*2*4*1.2)/1048576;break;
      case 'redis':case 'memcached':reserved+=Math.min(t.dataset||t.quota,t.quota||Infinity);break;
    }
    return reserved;
  }
  function staticDisk(n,t) {
    let total=t.volume||0;
    if(n.type==='prometheus')total+=t.series/t.interval*t.days*86400*2/1048576;
    if(n.type==='vector') total+=t.vectors*t.dims*(t.precision==='int8'?5:4)/1048576;
    if(n.p.rows&&n.type!=='sqlite'&&!managed.has(n.type))total+=n.p.rows*n.p.rowBytes/1048576;
    return total;
  }
  function workMB(n,t,op,kb) {
    let amount=((t.workKB||0)+(t.batchKB||0)+kb)/1024;
    if(n.type==='osrm')amount+=t.origins*t.destinations*8/1048576;
    if(n.type==='postgres'&&op==='scan')amount+=Math.min(t.workMB,t.sortMB);
    if(n.type==='click')amount+=Math.min(n.p.rows,t.block)*n.p.rowBytes/1048576+t.aggregateMB;
    return amount;
  }
  function costExtra(n,t,op) {
    const write=op==='write';
    const spill=n.type==='postgres'&&op==='scan'?Math.max(0,t.sortMB-t.workMB):0;
    const wait=(write&&t.flush==='sync'?t.flushMs:0)+
      ((required(n,t,op)>1&&t.majority!=='one')||n.type==='kafka'&&t.acks==='all'&&t.voters>1?t.replicaMs||0:0);
    return {wait:wait+(n.type==='smtp'?t.replyMs+t.setupMs/t.reuseMail:0),spill,io:spill*2*1000/(n.p.readMB||1)};
  }
  function spatialChecks(t) {
    return t.spatial==='scan'?t.points:Math.min(t.points,Math.ceil(4*t.radius**2*t.density));
  }
  function extraWork(n,t) {
    switch(n.type){
      case 'postgis':return spatialChecks(t)*t.distanceUs/1000;
      case 'osrm':return (t.origins*t.destinations-1)*t.pairUs/1000;
      case 'prometheus':return t.samples*t.sampleUs/1000;
      case 'zset':return (Math.ceil(Math.log2(t.members+1))+(t.command==='range'?Math.min(t.returned,t.members):0))*t.stepUs/1000;
      default:return 0;
    }
  }
  function storageRatio(n,t) {
    return n.type==='minio'&&t.action==='put'?t.drives/(t.drives-t.parity):1;
  }
  function opsFor(n,t,op,kb) {
    let bytes=t.ioKiB||0,ops=t.ioOps||0,retain=0;
    const p=n.p;
    if(op==='read'&&t.activeMB){
      const miss=Math.max(0,1-t.bufferMB/t.activeMB);
      bytes+=Number(t.pageKB)*miss;ops+=miss;
    }
    if(n.type==='kafka'||n.type==='rabbit') {
      retain=kb*copiesFor(n,t);
      bytes+=retain;
    } else if(n.type==='minio'&&t.action==='put')retain=kb*storageRatio(n,t);
    if(op==='write'&&L.familyOf(n)==='db'&&n.type!=='sqlite'&&!managed.has(n.type)){
      bytes+=p.rowBytes*copiesFor(n,t)/1024;
      if(t.flush==='sync')ops+=1;
    }
    return {bytes,ops,retain};
  }
  function dynUnits(n,t,op) {
    return op==='write'?Math.ceil(Math.max(.001,t.itemKB)):
      Math.ceil(Math.max(.001,op==='scan'?n.p.rows*t.itemKB:t.itemKB)/4)*(t.consistency==='strong'?1:.5);
  }
  function serviceLimit(n,t,kb) {
    if(n.type==='snowflake')return n.p.copies>2**(22-t.bits)?0:n.p.copies*1000*Math.floor(2**t.bits/t.batch);
    if(n.type==='sqs'&&t.mode==='fifo')return 300;
    if(n.type==='pubsub'&&t.ordered&&kb)return t.ordered*1e6/(kb*1024);
    if(n.type==='s3'&&t.quota)return t.prefixes*t.quota;
    if(n.type==='cdn')return t.rate;
    if(n.type==='dynamo') {
      const w=n.p.write/100,s=n.p.scan/100,r=1-w-s;
      const read=dynUnits(n,t,'scan')*s+dynUnits(n,t,'read')*r;
      const write=dynUnits(n,t,'write')*w;
      return t.keys*Math.min(3000/read,1000/write);
    }
    return Infinity;
  }
  function fitsPayload(n,t,kb) {
    if(n.type==='sqs')return kb<=1024;
    if(n.type==='pubsub')return kb*1024<=1e7;
    if(n.type==='dynamo')return t.itemKB<=400;
    return !t.bodyKB||kb<=t.bodyKB;
  }
  function delivery(n,t) {
    const p=n.p;
    if(n.type==='kafka')return Math.min(p.buffer,p.consumers,p.partitions);
    let cap=Math.min(p.buffer,p.prefetch===0?p.buffer:p.prefetch*p.consumers);
    if(n.type==='sqs')cap=Math.min(cap,t.inFlight,t.mode==='fifo'?t.groups:Infinity);
    if(n.type==='pubsub'&&t.ordered)cap=Math.min(cap,t.ordered);
    return cap;
  }
  Object.assign(L,{managed,fields,tune,validateTuning,tuningConflict,inputKB,inputDelay,hitRate,copiesFor,required,extraWork,spatialChecks,
    maxSlots,staticMemory,staticDisk,workMB,costExtra,storageRatio,opsFor,dynUnits,serviceLimit,fitsPayload,delivery});
})();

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
    const write=(p.write||0)/100,scan=(p.scan||0)/100;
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
        const busy=L.familyOf(n)==='db'?n.p.scan/100:1;
        const io=Math.max(1000*cost.scanMB/h.diskMB,cost.scanMB>0?1000*busy/h.iops:0);
        const rf=L.copiesFor(n,c.t),liveRF=Math.min(c.fit,rf);
        const bytes=L.isBroker(n)?s.kb:(n.p.write||0)*(n.p.rowBytes||0)/102400;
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

/* Finite resource scheduling. Every placement has independent CPU, disk and
 * NIC budgets. Containers on a node share the node's clocks and also have
 * their own CPU and memory ceiling. The event engine owns task completion. */
(() => {
  'use strict';
  const L=globalThis.DesignLab;
  const fresh=()=>({mem:0,volume:0,files:0,cpu:0,io:0,tx:0,rx:0});
  const peak=(m,k,x)=>m.peak[k]=Math.max(m.peak[k],x);
  function account(a,key,start,duration,end,factor=1){
    const until=Math.min(start+duration,end);
    for(let t=start;t<until;){
      const sec=Math.floor(t/1000),next=Math.min((sec+1)*1000,until);
      if(next<=t)break;
      if(!a[sec])a[sec]=fresh();
      a[sec][key]+=(next-t)*factor;t=next;
    }
  }
  function hardware(d,a,states,api) {
    const {plan}=a,{at,time,stop}=api;
    const machines=plan.machines,events=[],dynamic=[],stores=[];
    const active=s=>s.instances.filter(r=>r.up);
    const hostCount=s=>new Set(active(s).map(r=>r.m).filter(Boolean)).size;
    function record(type,m,s,reason,detail) {
      if(events.length<300)events.push({t:time(),type,host:m?.id,node:s?.n.id,reason,detail});
    }
    function observe(m) {
      peak(m,'mem',m.mem);peak(m,'files',m.files);peak(m,'volume',m.volume);
    }
    // Remember the largest *attempt*, independently of the admitted peak.
    // A refused allocation can leave the usage graph below 100%.
    function mark(m,reason,requested,node,startup=false){
      m.errors[reason]=(m.errors[reason]||0)+1;
      if(requested!=null&&requested>(m.denied[reason]?.requested??-1))
        m.denied[reason]={requested,node:node?.n.id,startup};
      if(node&&requested!=null&&requested>(node.denied[reason]?.requested??-1))
        node.denied[reason]={requested,node:node.n.id,host:m.id,startup};
    }
    const dims=(m)=>({cpu:m.spec.cores,ram:m.spec.ram,storage:m.spec.storage*1024,
      files:m.spec.files,net:m.spec.nic,disk:m.spec.diskMB,iops:m.spec.iops});
    for(const m of machines.values()) {
      Object.assign(m,{limit:dims(m),mem:m.ram,volume:m.vol,files:m.fd,peak:fresh(),errors:{},denied:{},
        diskFree:0,tx:[],rx:[],series:[],timeline:[],offline:false,planned:false,
        transfers:new Set(),oom:0,crashes:0,cpuDelay:0,ioDelay:0,networkDelay:0,maxDemand:m.ram});
      if(m.ram>m.limit.ram||m.vol>m.limit.storage||m.fd>m.limit.files) {
        const reason=m.ram>m.limit.ram?'oom':m.vol>m.limit.storage?'storage':'files';
        m.blocked=true;
        if(reason==='oom')m.oom++;
        const demand=reason==='oom'?m.ram:reason==='storage'?m.vol:m.fd;
        mark(m,reason,demand,null,true);record('blocked',m,null,reason,reason==='files'?null:demand);
        m.mem=m.spec.reserve;m.files=0;
      }
      observe(m);
    }
    for(const s of states.values()){
      const c=plan.nodes.get(s.n.id),h=c.h;
      Object.assign(s,{cfg:c,t:c.t,lanes:c.lanes,desired:c.initial,desiredPeak:c.initial,
        cpuMs:0,cpuWait:0,ioWait:0,throttled:0,resourceTime:[],moves:0,coldStarts:0,
        sumOnlineMs:0,uptimeAt:0,scaleAt:0,normalFrom:null,peakOnline:0,blocked:0,
        nextRx:0,nextTx:0,retained:[],bytesWritten:0,diskMiB:0,maxMemory:0,
        stored:0,expireAt:0,usedRead:0,usedWrite:0,denied:{},
        clientLimit:L.serviceLimit(s.n,c.t,1),delivery:L.isBroker(s.n)?L.delivery(s.n,c.t):0,
        hold:s.p.hold||c.type==='run'||c.type==='lambda'||s.n.type==='lb'});
      if(c.dynamic)dynamic.push(s);
      if(s.n.type==='kafka')stores.push(s);
      if(c.source||c.managed){
        s.instances.forEach(r=>Object.assign(r,{up:true,ready:true,mem:0,base:0}));
      } else {
        s.instances=c.slots.map(r=>{
          const m=machines.get(r.host);
          const fail=m&&L.slotFailure(c,m,r);
          if(!m||fail) {
            s.blocked++;
            if(fail&&m&&(r.initial||!r.index)){
              mark(m,fail,fail==='oom'?r.ram:fail==='storage'?m.vol+r.vol:m.fd+r.fd,s,true);if(fail==='oom')m.oom++;
              record('blocked',m,s,fail,fail==='files'?null:fail==='storage'?r.vol:r.ram);
            }
          }
          return {m,used:0,disk:0,mem:r.initial&&m&&!fail?r.ram:0,base:r.ram,extraFiles:r.fd,extraVol:r.vol,
            ready:r.initial&&!!m&&!fail,up:r.initial&&!!m&&!m.blocked&&!fail,clocks:[],
            warming:false,index:r.index,unfit:!m||fail};
        });
      }
      s.online=active(s).length;s.peakOnline=s.online;
      s.hostsUp=hostCount(s);s.peakHosts=s.hostsUp;
      for(const r of s.instances)if(r.up)s.maxMemory=Math.max(s.maxMemory,r.mem);
      s.livePeak=0;
    }
    function isUp(s,r,i) {
      return r.ready&&!r.evicted&&!r.unfit&&!r.m?.offline&&!r.m?.planned&&!r.m?.blocked&&
        !s.stopped&&s.downIndex!==i;
    }
    function sync(s){
      api.update(s);
      s.sumOnlineMs+=s.online*(time()-s.uptimeAt);s.uptimeAt=time();
      let count=0;
      for(const [i,r] of s.instances.entries()){
        const was=r.up;r.up=isUp(s,r,i);if(r.up)count++;
        if(was&&!r.up){
          r.epoch=(r.epoch||0)+1;r.disk=0;
          // Recheck the surviving voting set now, even when the failed
          // follower's original response was beyond the observation window.
          for(const wake of r.followers||[])at(time(),wake);
        }
      }
      s.online=count;s.hostsUp=hostCount(s);
      if(count>s.peakOnline){s.peakOnline=count;s.peakHosts=s.hostsUp;}
    }
    function refresh(nodes,reason) {
      const affected=[...new Set(nodes)];
      for(const s of affected)sync(s);
      for(const s of affected)api.refresh(s,reason);
      api.pump();
    }
    function affected(m) {
      return m.members.map(v=>states.get(v.id));
    }
    function resetClocks(m){
      // CPU reservations are released per job. Cancel only the unconsumed
      // part of the current disk queue and the NIC calendar, including gaps.
      const now=time();
      if(m.diskFree>now)account(m.series,'io',now,m.diskFree-now,stop,-1);
      m.diskFree=0;
      for(const frame of m.transfers){
        const end=frame.src===m?frame.txEnd:frame.rxEnd;
        if(end<=now)continue; // Already off this NIC, e.g. propagation only.
        closeFrame(frame);
        if(frame.src!==m)unbook(frame.src,'tx',frame.begin,frame.txEnd);
        if(frame.dst!==m)unbook(frame.dst,'rx',frame.begin,frame.rxEnd);
        frame.lost=true;
        at(now,frame.interrupt);
      }
      for(const key of ['tx','rx']){
        for(const {start,end} of m[key]){
          const begin=Math.max(now,start);
          if(end>begin)account(m.series,key,begin,end-begin,stop,-1);
        }
        m[key]=[];
      }
    }
    function outage(m,on,why) {
      if(m.blocked)return;
      if(why==='oom')m.offline=on;else m.planned=on;
      if(on) {
        m.crashes++;resetClocks(m);
        for(const v of m.members){
          const r=states.get(v.id).instances[v.index];r.clocks=[];r.disk=0;
        }
      }
      record(on?'stop':'recover',m,null,why);
      refresh(affected(m),on?why:null);
    }
    function overflow(s,r,need) {
      const m=r.m;
      mark(m,'oom',(s.cfg.dynamic?r.mem:m.mem)+need,s);m.oom++;m.maxDemand=Math.max(m.maxDemand,m.mem+need);
      if(s.cfg.dynamic) {
        // A Pod or execution environment has its own cgroup limit. OOM
        // elsewhere on a node does not evict every other Pod.
        r.evicted=true;r.clocks=[];
        record('evict',m,s,'oom',r.mem+need);
        at(time(),()=>refresh([s],'oom'));
        at(time()+Math.max(1,s.cfg.h.boot),()=>{
          r.evicted=false;record('recover',m,s,'container');refresh([s],null);
        });
      } else if(!m.offline){
        m.offline=true;
        at(time(),()=>outage(m,true,'oom'));
        at(time()+m.spec.restart*1000,()=>outage(m,false,'oom'));
      }
      return 'oom';
    }
    function claim(s,r,mb,files=0) {
      const m=r.m;
      if(!m)return '';
      if(m.blocked||m.planned||m.offline||r.evicted)return 'down';
      if(m.files+files>m.limit.files){mark(m,'files',m.files+files,s);return 'files';}
      if(m.mem+mb>m.limit.ram+1e-8||(s.cfg.dynamic&&r.mem+mb>s.cfg.h.podRAM+1e-8))
        return overflow(s,r,mb);
      m.mem+=mb;r.mem+=mb;m.files+=files;
      s.maxMemory=Math.max(s.maxMemory,r.mem);observe(m);return '';
    }
    function give(r,mb,files=0) {
      if(!r?.m)return;
      r.m.mem=Math.max(0,r.m.mem-mb);r.mem=Math.max(0,r.mem-mb);r.m.files=Math.max(0,r.m.files-files);
    }
    function waiting(s,job){
      const r=s.instances.find(v=>v.up);
      if(!r||!r.m)return '';
      const why=claim(s,r,job.kb/1024);
      if(!why)job.buffered=r;
      return why;
    }
    function unbuffer(job) {
      if(job.buffered){give(job.buffered,job.kb/1024);job.buffered=null;}
    }
    function hold(s,job) {
      const r=s.instances[job.replica];
      if(!r.m)return '';
      const mb=L.workMB(s.n,s.t,job.op,job.kb),fd=s.n.type==='lb'?2:1;
      const why=claim(s,r,mb,fd);
      if(!why){job.reserved=mb;job.fd=fd;}
      return why;
    }
    function free(s,job) {
      if(job.cancelled)cancelCPU(job);
      if(job.reserved!=null){
        give(s.instances[job.replica],job.reserved,job.fd);
        job.reserved=null;
      }
    }
    function pick(s,field,preferred) {
      if(preferred!=null&&s.instances[preferred]?.up)return preferred;
      const length=s.instances.length;
      if(length===1)return 0;
      if(s.cfg.type==='private'&&s.n.type!=='snowflake'){
        let best=-1;
        for(let i=0;i<length;i++)if(s.instances[i].up&&(best<0||s.instances[i].used<s.instances[best].used))best=i;
        return Math.max(0,best);
      }
      for(let i=0;i<length;i++) {
        const idx=(s[field]++)%length;
        if(s.instances[idx].up)return idx;
      }
      return 0;
    }
    // Half-open, disjoint intervals. A future send on a slow logical link
    // does not monopolize the idle NIC between now and the send itself.
    function nextBooking(a,t) {
      let i=0,j=a.length;
      while(i<j){
        const k=(i+j)>>>1;
        if(a[k].end<=t)i=k+1;else j=k;
      }
      return i;
    }
    function firstGap(a,t,duration) {
      if(!duration||!a.length||a.at(-1).end<=t)return t;
      for(let i=nextBooking(a,t);i<a.length&&a[i].start<t+duration;i++)t=a[i].end;
      return t;
    }
    function book(m,key,start,duration,delay) {
      const a=m[key],now=time(),end=start+duration;
      if(a.length&&a.at(-1).end<=now)a.length=0;
      else if(a.length>128&&a[64].end<=now)a.splice(0,nextBooking(a,now));
      const i=a.length&&a.at(-1).end>start?nextBooking(a,start):a.length;
      const left=a[i-1],right=a[i];
      if(left?.end===start){
        left.end=end;
        if(right?.start===end){left.end=right.end;a.splice(i,1);}
      }else if(right?.start===end)right.start=start;
      else a.splice(i,0,{start,end});
      m.networkDelay+=delay;
      account(m.series,key,start,duration,stop);
    }
    function unbook(m,key,start,end) {
      const begin=Math.max(start,time());
      if(!m||begin>=end)return;
      const a=m[key],i=nextBooking(a,begin),v=a[i];
      if(!v||v.start>=end)return;
      const keep=[];
      if(v.start<begin)keep.push({start:v.start,end:begin});
      if(v.end>end)keep.push({start:end,end:v.end});
      a.splice(i,1,...keep);
      account(m.series,key,begin,end-begin,stop,-1);
    }
    function closeFrame(frame) {
      frame.src?.transfers.delete(frame);frame.dst?.transfers.delete(frame);
    }
    function network(src,dst,kb,ready,line=0) {
      const local=src&&src===dst;
      const up=!local&&src?.limit.net?L.transfer(kb,src.limit.net):0;
      const down=!local&&dst?.limit.net?L.transfer(kb,dst.limit.net):0;
      let begin=ready;
      for(;;) {
        const start=up?firstGap(src.tx,begin,up):begin;
        begin=down?firstGap(dst.rx,start,down):start;
        if(start===begin)break;
      }
      if(up)book(src,'tx',begin,up,begin-ready);
      if(down)book(dst,'rx',begin,down,begin-ready);
      const frame={begin,wire:Math.max(line,up,down),txEnd:begin+up,rxEnd:begin+down};
      if(up){frame.src=src;src.transfers.add(frame);}
      if(down){frame.dst=dst;dst.transfers.add(frame);}
      return frame;
    }
    function transmit(s,target,w,kb,tx){
      const now=time(),preferred=pick(target,'nextRx');
      const from=s.instances[pick(s,'nextTx',tx)]?.m,to=target.instances[preferred]?.m;
      const usable=m=>m&&!m.blocked&&!m.offline&&!m.planned?m:null;
      const src=usable(from),dst=usable(to);
      // A machine that is offline at submission cannot receive a packet
      // for free simply because it comes back before the nominal arrival.
      if(from&&!src||to&&!dst)return {unavailable:true,begin:now,wire:0,preferred};
      const frame=network(src,dst,kb,Math.max(now,w.free),L.transfer(kb,w.e.mbps));
      frame.preferred=preferred;
      return frame;
    }
    function traffic(s,kb){
      if(!L.fitsPayload(s.n,s.t,kb))return 'payload';
      if(['redis','memcached'].includes(s.n.type)&&s.active.size+s.waiting.size>=s.online*s.t.clients)return 'quota';
      const h=s.cfg.h;
      if(s.cfg.type==='lambda'&&kb>6144)return 'payload';
      const sec=Math.floor(time()/1000);
      if(s.budgetAt!==sec){s.budgetAt=sec;s.usedRead=s.usedWrite=s.quota=s.byteQuota=0;}
      if(s.cfg.type==='lambda'&&s.quota>=h.max*10)return 'quota';
      if(s.n.type==='pubsub'&&s.t.ordered&&(s.byteQuota+kb)*1024>s.t.ordered*1e6)return 'quota';
      // Snowflake's budget resets every millisecond per live node. Requests
      // rejected there must not consume a second, whole-second allowance.
      if(s.n.type==='snowflake'&&s.clientLimit===0)return 'quota';
      if(!['pubsub','dynamo','snowflake'].includes(s.n.type)&&s.quota>=s.clientLimit)return 'quota';
      s.quota++;s.byteQuota+=kb;
      return '';
    }
    function policy(s,job) {
      if(s.n.type==='snowflake'){
        const r=s.instances[job.replica],ms=Math.floor(time());
        if(r.tick!==ms){r.tick=ms;r.sequence=0;}
        if(r.sequence+s.t.batch>2**s.t.bits)return 'quota';
        r.sequence+=s.t.batch;
      }
      const {n,t}=s,op=job.op;
      if(n.type==='dynamo'){
        const sec=Math.floor(time()/1000);
        if(s.unitSec!==sec){s.unitSec=sec;s.readUnits=s.writeUnits=0;}
        const key=op==='write'?'writeUnits':'readUnits';
        const cost=L.dynUnits(n,t,op);
        if(s[key]+cost>t.keys*(op==='write'?1000:3000))return 'quota';
        s[key]+=cost;
      }
      const copies=L.copiesFor(n,t);
      if(copies>s.instances.length||Math.min(s.online,copies)<L.required(n,t,op))return 'quorum';
      if(n.type==='rabbit'&&t.watermark>0) {
        const r=s.instances[job.replica],cap=r.m?.limit.ram||Infinity;
        if(r.mem>=cap*t.watermark/100)return 'watermark';
      }
      return '';
    }
    function disk(s,m,mb,ops) {
      // Called only at the instant the application submits physical I/O.
      s.diskMiB+=mb;
      const now=time(),dur=Math.max(mb*1000/m.limit.disk,ops*1000/m.limit.iops);
      if(!dur)return now;
      const begin=Math.max(now,m.diskFree);
      m.ioDelay+=begin-now;
      account(m.series,'io',begin,dur,stop);m.diskFree=begin+dur;
      return m.diskFree;
    }
    // A CPU queue starts work only when a core is available. Active work
    // can release its lane immediately on cancellation. A partial core runs
    // at the residual CPU quota, e.g. 1.8 vCPU has lanes of 1.0 and 0.8.
    function fill(pool) {
      if(pool.pumping)return;
      pool.pumping=true;
      while(pool.queue.size&&pool.free.length) {
        const burst=pool.queue.values().next().value,{job,m,s}=burst;
        if(job.cancelled||m.offline||m.planned){pool.queue.delete(burst);continue;}
        const lane=pool.free.pop(),now=time(),delay=now-burst.since;
        if(--burst.waiting===0)pool.queue.delete(burst);
        const duration=burst.work/lane.rate;
        const part={lane,start:now,duration,burst};
        burst.active.add(part);
        if(delay>burst.delay){
          const diff=delay-burst.delay;
          s.cpuWait+=diff;m.cpuDelay+=diff;burst.delay=delay;
        }
        if((delay>0||lane.rate<1)&&!burst.delayed){s.throttled++;burst.delayed=true;}
        if(job.span)job.span.cpuWait=burst.delay;
        usage(part,now,1);
        at(now+duration,()=>{
          if(!burst.active.delete(part))return;
          pool.free.push(lane);
          if(lane.rate<1)pool.free.unshift(pool.free.pop());
          if(!burst.active.size&&!burst.waiting){
            job.burst=null;burst.done();
          }
          fill(pool);
        });
      }
      pool.pumping=false;
    }
    function usage(part,begin,sign){
      const {lane,start,duration,burst:{m,s}}=part;
      const factor=sign*lane.rate;
      const left=Math.max(0,start+duration-begin);
      s.cpuMs+=factor*Math.max(0,Math.min(stop,start+duration)-begin);
      account(m.series,'cpu',begin,left,stop,factor);
      if(s.cfg.dynamic)account(s.resourceTime,'cpu',begin,left,stop,factor);
    }
    function submit(s,r,job,work,done){
      if(!work)return done();
      const m=r.m,owner=s.cfg.dynamic?r:m;
      if(!owner.cpuPool){
        const size=s.cfg.perCPU||m.limit.cpu,free=[];
        if(size%1>1e-8)free.push({rate:size%1});
        for(let i=0;i<Math.floor(size);i++)free.push({rate:1});
        owner.cpuPool={free,queue:new Set()};
      }
      const pool=owner.cpuPool;
      const burst={s,m,job,pool,waiting:s.t.shards||1,work,done,since:time(),delay:0,active:new Set()};
      job.burst=burst;pool.queue.add(burst);fill(pool);
    }
    function cancelCPU(job){
      const burst=job.burst;
      if(!burst)return;
      const {pool,active}=burst;
      pool.queue.delete(burst);
      for(const part of active){
        usage(part,time(),-1);
        if(part.lane.rate<1)pool.free.unshift(part.lane);
        else pool.free.push(part.lane);
      }
      active.clear();job.burst=null;fill(pool);
    }
    function compute(s,job,cb) {
      const {n,t,cfg}=s,r=s.instances[job.replica],m=r.m,now=time();
      if(!m){
        // Managed services still share their configured per-unit bandwidth.
        const begin=job.io?Math.max(now,r.disk):now;
        if(job.io){s.ioWait+=begin-now;r.disk=begin+job.io;}
        return at(begin+job.io+job.work+job.extra,cb);
      }
      const p=s.p,io=L.opsFor(n,t,job.op,job.kb);
      // RF is copies of each record, not a capacity multiplier. Spread
      // replica data around the live replica ring, charging co-located disks
      // once per copy and rejecting the whole reservation if any disk is full.
      const rf=L.copiesFor(n,t);
      const copies=rf>1&&(job.op==='publish'||job.op==='write');
      let owners,replicaBytes=0,doneAt=now;
      if(copies){
        owners=[r];
        for(let i=1;i<s.instances.length&&owners.length<rf;i++){
          const other=s.instances[(job.replica+i)%s.instances.length];
          if(other.up&&!other.m.offline&&!other.m.blocked)owners.push(other);
        }
        if(owners.length<L.required(n,t,job.op))return 'quorum';
        replicaBytes=job.op==='write'?p.rowBytes/1024:job.kb;
      }
      if(job.spill){
        if(m.volume+job.spill>m.limit.storage+1e-8){mark(m,'storage',m.volume+job.spill,s);return 'storage';}
        m.volume+=job.spill;job.temp=job.spill;observe(m);
      }
      if(io.retain){
        const amount=io.retain/1024/(copies?rf:1);
        const locations=owners||[r];
        for(const {m:diskHost} of locations){
          if(diskHost.volume+amount>diskHost.limit.storage+1e-8){
            mark(diskHost,'storage',diskHost.volume+amount,s);
            for(let j=0;j<(job.reservations||0);j++)locations[j].m.volume-=amount;
            return 'storage';
          }
          diskHost.volume+=amount;observe(diskHost);
          job.reservations=(job.reservations||0)+1;
        }
        job.storage={amount,locations};
      }
      const mb=job.io*(p.readMB||0)/1000+(io.bytes-replicaBytes*(rf-1))/1024;
      // The application read rate is per instance. The physical disk is
      // reserved for its own service time, not for the slower application's
      // entire read interval. Different instances can share the spare rate.
      const ready=job.io?Math.max(now,r.disk):now;
      if(job.io)r.disk=ready+job.io;
      if(copies){
        job.mirrors=[];
        for(const target of owners.slice(1)){
          const host=target.m;
          const frame=network(m,host,replicaBytes,now);
          const arrival=frame.begin+frame.wire,info={end:arrival,target,epoch:target.epoch||0};
          frame.interrupt=()=>{
            info.lost=true;
            if(info.settle)info.settle();
            if(job.wake)job.wake();
          };
          job.mirrors.push(info);
          // Until delivery, the network arrival is the earliest possible
          // confirmation. At delivery, queue behind actual disk users.
          at(arrival,()=>{
            closeFrame(frame);
            if(job.cancelled||!mirrorOk(info))return;
            info.end=disk(s,host,replicaBytes/1024,0);
          });
        }
      }
      // A calibrated write/publication already includes its uncontended
      // commit. Allow that I/O to overlap its service interval. Scans and
      // user-entered additional operations are explicit serial work.
      const overlap=!job.io&&!t.ioOps&&!t.ioKiB&&!(job.op==='read'&&t.activeMB);
      function issue() {
        if(job.cancelled)return;
        const physical=disk(s,m,mb,io.ops+(job.io?1:0));
        doneAt=Math.max(physical,ready+job.io);
        s.ioWait+=Math.max(0,doneAt-now-(overlap?job.work:job.io));
        if(!overlap&&doneAt>time())at(doneAt,cpu);else cpu();
      }
      function cpu(){
        if(job.cancelled)return;
        const raw=job.work*t.cpuPct/100;
        if(job.span){job.span.ioMs=doneAt-now;job.span.host=m.id;}
        submit(s,r,job,raw,()=>{
          if(job.cancelled)return;
          const until=Math.max(doneAt,time()+job.work-raw)+job.extra;
          if(until<=time()+1e-10)cb();else at(until,cb);
        });
      }
      if(ready>now)at(ready,issue);else issue();
    }
    // A follower that restarts before receiving a record cannot acknowledge
    // it simply because it is online again. The epoch changes at each outage.
    function mirrorOk(v){
      return !v.lost&&v.target.up&&(v.target.epoch||0)===v.epoch;
    }
    function confirmCopies(s,job,resume){
      if(!job.mirrors)return '';
      const valid=job.mirrors.filter(mirrorOk);
      const needed=L.required(s.n,s.t,job.op)-1;
      if(valid.length<needed)return 'quorum';
      const waitFor=s.n.type==='kafka'&&s.t.acks==='all'?valid.length:
        s.t.majority==='one'?0:needed;
      if(waitFor){
        const until=valid.map(v=>v.end).sort((a,b)=>a-b)[waitFor-1]+job.extra;
        if(until>time()){
          const began=time();
          function wake(){
            if(job.wake!==wake)return;
            for(const v of valid)v.target.followers.delete(wake);
            job.wake=null;
            s.ioWait+=time()-began;
            if(job.span)job.span.ioMs+=time()-began;
            if(!job.cancelled)resume();
          }
          for(const v of valid)(v.target.followers??=new Set()).add(wake);
          job.wake=wake;
          at(until,wake);
          return 'pending';
        }
      }
      if(job.storage){
        const {amount,locations}=job.storage;
        for(const info of job.mirrors)if(!mirrorOk(info)){
          info.target.m.volume=Math.max(0,info.target.m.volume-amount);
          locations.splice(locations.indexOf(info.target),1);
        }
      }
      return '';
    }
    function keepRecord(s,target,amount){
      const sec=Math.floor(time()/1000);
      const tail=s.retained.at(-1);
      if(tail&&tail.sec===sec)tail.byHost.set(target,(tail.byHost.get(target)||0)+amount);
      else s.retained.push({sec,byHost:new Map([[target,amount]])});
      s.bytesWritten+=amount*1048576;
    }
    function releaseDisk(s,job,success) {
      if(job.wake)job.wake();
      const r=s.instances[job.replica],m=r.m;
      if(!m)return;
      if(job.temp){m.volume=Math.max(0,m.volume-job.temp);job.temp=0;}
      if(!job.storage)return;
      const {amount,locations}=job.storage;
      for(const replica of locations){
        const target=replica.m;
        if(!success)target.volume=Math.max(0,target.volume-amount);
        else if(s.n.type==='kafka'){
          const info=job.mirrors?.find(v=>v.target===replica);
          if(info&&info.end>time()){
            // acks=1 can release the caller before remote writes complete.
            const endCall=api.backgroundCall();
            function settle(){
              if(!info.settle)return;
              if(mirrorOk(info)&&info.end>time())return at(info.end,settle);
              replica.followers.delete(settle);info.settle=null;
              if(mirrorOk(info))keepRecord(s,target,amount);
              else target.volume=Math.max(0,target.volume-amount);
              endCall();
            }
            info.settle=settle;
            (replica.followers??=new Set()).add(settle);
            at(info.end,settle);
          }else keepRecord(s,target,amount);
        } else s.bytesWritten+=amount*1048576;
      }
      job.storage=null;
    }
    function retain(s,job) {
      if(!job.storage)return {release:()=>{}};
      const {amount,locations}=job.storage,rabbit=s.n.type==='rabbit';
      const mem=rabbit&&s.t.queueType==='quorum'?32/1048576:0;
      if(mem)for(let i=0;i<locations.length;i++){
        const error=claim(s,locations[i],mem);
        if(error){
          for(let j=0;j<i;j++)give(locations[j],mem);
          return {error};
        }
      }
      releaseDisk(s,job,true);
      return {release:rabbit?()=>{
        for(const r of locations){
          if(mem)give(r,mem);
          r.m.volume=Math.max(0,r.m.volume-amount);
        }
      }:()=>{}};
    }
    function tickStorage(sec){
      for(const s of stores){
        while(s.retained.length&&s.retained[0].sec+s.t.retention*3600<=sec){
          for(const [m,size] of s.retained.shift().byHost)m.volume=Math.max(0,m.volume-size);
        }
      }
    }
    function startUnit(s,r) {
      const h=s.cfg.h,m=r.m;
      if(!m||r.unfit||r.ready||r.warming||m.blocked||m.offline||m.planned)return;
      r.warming=true;s.coldStarts++;
      const armed=++s.moves;
      r.armed=armed;
      at(time()+h.boot,()=>{
        if(!r.warming||r.armed!==armed)return;
        r.warming=false;
        if(m.mem+r.base>m.limit.ram){overflow(s,r,r.base);return;}
        const reason=m.files+r.extraFiles>m.limit.files?'files':
          m.volume+r.extraVol>m.limit.storage?'storage':'';
        if(reason){
          mark(m,reason,reason==='files'?m.files+r.extraFiles:m.volume+r.extraVol,s,true);
          record('blocked',m,s,reason);return;
        }
        m.mem+=r.base;r.mem=r.base;m.files+=r.extraFiles;m.volume+=r.extraVol;observe(m);
        s.maxMemory=Math.max(s.maxMemory,r.mem);
        r.ready=true;refresh([s],null);
        record('ready',m,s,h.kind,s.online);
      });
    }
    function resize(s,amount,immediate=false) {
      const c=s.cfg,h=c.h;
      const desired=Math.max(h.min,Math.min(h.max,Math.ceil(amount)));
      if(desired<s.desired&&!immediate) {
        s.normalFrom??=time();
        if(time()-s.normalFrom<h.cool*1000)return;
      } else s.normalFrom=null;
      if(s.desired!==desired){
        record(desired>s.desired?'grow':'shrink',null,s,c.type,desired);
        s.scaleAt=time();s.desired=desired;
      }
      s.desiredPeak=Math.max(s.desiredPeak,desired);
      let changed=false;
      for(const [i,r] of s.instances.entries()){
        if(i<desired){if(!r.ready&&!r.warming)startUnit(s,r);}
        else if(r.warming)r.warming=false;
        else if(r.ready&&!r.used&&!s.waiting.size){
          r.ready=false;r.m.mem-=r.mem;r.mem=0;
          r.m.files-=r.extraFiles;r.m.volume-=r.extraVol;r.clocks=[];changed=true;
        }
      }
      if(changed)refresh([s],null);
    }
    function onDemand(s,increment=1) {
      const c=s.cfg,h=c.h;
      if(c.type!=='lambda'&&c.type!=='run')return '';
      const pending=s.active.size+s.waiting.size+increment;
      if(c.type==='lambda'&&pending>h.max)return 'quota';
      const target=c.type==='run'?h.target/100:1;
      const desired=Math.ceil(pending/(s.lanes*target));
      if(desired>s.desired||s.online===0)resize(s,Math.max(1,desired,s.desired),true);
      if(s.online===0&&!s.instances.some(r=>r.warming))return 'down';
      return '';
    }
    function control(s,second){
      const c=s.cfg,h=c.h;
      if(second%h.period)return;
      const pending=s.active.size+s.waiting.size;
      let usage=0;
      for(let i=second-h.period;i<second;i++)usage+=s.resourceTime[i]?.cpu||0;
      const cores=usage/(1000*h.period);
      const cpu=cores/(c.perCPU*h.target/100);
      let goal=cpu;
      if(c.type==='keda') {
        const queue=c.upstream.reduce((sum,id)=>sum+states.get(id).depth,0);
        goal=Math.max(queue/h.backlog,pending/s.lanes);
      } else if(c.type==='lambda')goal=pending;
      else if(c.type==='run')goal=Math.max(cpu,pending/(s.lanes*h.target/100));
      else if(s.online&&Math.abs(1-cpu/s.online)<=.1)goal=s.online;
      resize(s,goal);
    }
    function tick() {
      const second=Math.round(time()/1000);
      tickStorage(second);
      for(const s of dynamic)control(s,second);
      for(const n of d.nodes)if(n.type==='flink'){
        const s=states.get(n.id);
        if(!s.t.checkpoint||second%s.t.checkpoint||!s.t.stateMB)continue;
        for(const r of s.instances)if(r.up) {
          const m=r.m;
          if(m.volume+s.t.stateMB>m.limit.storage) {
            mark(m,'storage',m.volume+s.t.stateMB,s);record('checkpoint',m,s,'storage',s.t.stateMB);
          } else disk(s,m,s.t.stateMB,1);
        }
      }
      if(time()+1000<stop)at(time()+1000,tick);
    }
    function start() {
      for(const m of machines.values()) {
        const h=m.spec;
        if(!h.down||!L.metal(m.kind)||h.victim&&h.victim!==m.position+1)continue;
        at(h.at*1000,()=>outage(m,true,'host'));
        at((h.at+h.down)*1000,()=>outage(m,false,'host'));
      }
      if(dynamic.length||stores.length||d.nodes.some(n=>n.type==='flink'&&states.get(n.id).t.checkpoint))at(1000,tick);
    }
    function snapshot(second) {
      for(const m of machines.values()){
        const v=m.series[second]||fresh(),offline=m.blocked||m.offline||m.planned;
        const sample={cpu:Math.min(1,Math.max(0,v.cpu)/(m.limit.cpu*1000)),io:Math.min(1,Math.max(0,v.io)/1000),
          rx:Math.min(1,Math.max(0,v.rx)/1000),tx:Math.min(1,Math.max(0,v.tx)/1000),mem:offline?0:m.mem,files:offline?0:m.files,
          volume:m.volume,up:!offline};
        if(!api.light&&machines.size<=512)m.timeline.push(sample);
        for(const k of ['cpu','io','tx','rx'])peak(m,k,sample[k]);
      }
    }
    function report(end) {
      const hosts=[],workloads={};
      for(const m of machines.values()) {
        const {id,label,group,kind,members,limit,errors,peak,timeline,oom,crashes,blocked,
          cpuDelay,ioDelay,networkDelay,maxDemand,volume}=m;
        hosts.push({id,label,group,kind,members,limit,errors,denied:m.denied,peak,timeline,oom,crashes,
          blocked:!!blocked,cpuDelay,ioDelay,networkDelay,maxDemand,volume});
      }
      for(const s of states.values()){
        const {cfg:c,desired,desiredPeak,peakOnline,coldStarts,online,cpuWait,ioWait,throttled,
          cpuMs,bytesWritten,blocked,maxMemory}=s;
        const liveMs=s.sumOnlineMs+s.online*Math.max(0,end-s.uptimeAt);
        workloads[s.n.id]={type:c.type,desired,desiredPeak,peakOnline,peakHosts:s.peakHosts,coldStarts,online,cpuWait,ioWait,denied:s.denied,
          throttled,cpuMs,bytesWritten,diskMiB:s.diskMiB,blocked,maxMemory,liveMs,initial:c.initial,limit:c.max,fit:c.fit};
      }
      return {hosts,workloads,events};
    }
    return {start,snapshot,report,sync,refresh,hold,free,waiting,unbuffer,transmit,policy,traffic,
      compute,confirmCopies,releaseDisk,retain,onDemand,claim,give,closeFrame};
  }
  Object.assign(L,{hardware});
})();

/* One small, controlled experiment for each source. These teach a mechanism,
 * not the scale, hardware or complete design of the referenced organization. */
(() => {
  const L=globalThis.DesignLab;
  function activity(id) {
    if(!Number.isInteger(id)||id<1||id>40)throw Error('不存在此练习');
    const d=L.example('empty');
    d.name='架构实验 '+id;
    Object.assign(d.flow,{mode:'steady',seconds:15,begin:5,length:5,drain:15});
    const peak=()=>d.flow.mode='spike';
    const node=(type,x,y=0,p={},name='')=>{
      const n=L.makeNode('n'+(d.nodes.length+1),type,236*x,105*y,name,p);
      d.nodes.push(n);return n;
    };
    const link=(a,b,opts={})=>{
      const e=L.makeEdge('e'+(d.edges.length+1),a.id,b.id,opts);
      d.edges.push(e);return e;
    };
    const chain=(...list)=>list.slice(1).map((n,i)=>link(list[i],n));
    const http=(rps=1000,kb=1)=>node('http',0,0,{rps,kb});
    const event=(rps=600,kb=1)=>node('event',0,0,{rps,kb});
    const sql=(x,y=0,p={},name='')=>node('mysql',x,y,{scan:0,write:0,...p},name);
    const handler=(x,y=0,p={},name='后台处理')=>node('worker',x,y,p,name);
    const push=(x,y=0)=>handler(x,y,{job:'notify',ms:4,lanes:12,data:'送达回执'},'推送服务');
    const down={fault:'all',at:5,down:4};
    const slow={fault:'slow',at:5,down:4,slow:8};
    function change(target,overrides,action) {
      if(overrides===down) {
        // Keep the same fault interval, change only whether it is active.
        Object.assign(target.p,{at:down.at,down:down.down});
        overrides={fault:down.fault};
      }
      return {design:d,target:target.id,overrides,action};
    }
    let a,b,c,e;
    switch(id) {
      case 1:
        a=node('memcached',1,0,{hit:95});chain(http(2500),a,sql(2,0,{lanes:2}));
        return change(a,{hit:40},'把命中率降到 40%');
      case 2:
        a=node('redis',2,0,{hit:0},'二级缓存');chain(http(2000),node('redis',1,0,{hit:80},'一级缓存'),a,sql(3));
        return change(a,{hit:80},'二级命中率改为 80%');
      case 3:
        a=node('s3',1,0,{ms:2,lanes:8},'图片存储');link(http(600,32),a);
        return change(a,{ms:16},'寻址开销增至 16 ms');
      case 4:
        a=node('cassandra',1,0,{...down,copies:2,fault:'one'},'消息存储');link(event(1000),a);
        return change(a,{fault:'all'},'中断整个存储组');
      case 5:
        a=node('service',1,0,{job:'rank',lanes:10,ms:12,data:'候选查询'},'排序服务');
        link(http(700),a);e=link(a,node('elastic',2));
        return change(e,{calls:4},'检索次数改为 4 次');
      case 6:case 8:case 18:case 22:case 24:{
        const gateway=id===22,chat=id===6;
        a=node('lb',1,0,{},chat?'频道路由':'负载均衡');link(http(gateway?1200:1500),a);
        const branch=(y,name)=>gateway?node('gateway',2,y,{limit:800},name):
          chat?node('cassandra',2,y,{lanes:2,write:40},name):sql(2,y,{lanes:1},name);
        const label=gateway?'入口':id===24?'读副本':'分片';
        b=branch(-1,label+' A');c=branch(1,label+' B');
        e=link(a,b);link(a,c);
        if(id===18)return change(b,down,'停掉分片 A 四秒');
        if(id===24)return change(e,{weight:0},'摘除读副本 A');
        return change(e,{weight:id===6?19:9},id===6?'95% 路由到 A':'90% 路由到 A');
      }
      case 7:case 28:
        a=node('socket',1);link(event(500),a);e=link(a,push(2),{calls:2,label:'频道消息'});
        return change(e,{calls:id===7?8:12},id===7?'每条分发 8 次':'广播给 12 个接收端');
      case 9:
        a=http(45,512);link(a,node('s3',1),{calls:2,label:'文件块'});
        return change(a,{kb:2048},'块大小增加到 2 MiB');
      case 10:case 33:
        a=node('service',1,0,{data:'搜索词'},'并行查询');link(http(400),a);
        b=node('elastic',2,-1,{},'索引 A');c=node('elastic',2,1,{},'索引 B');
        link(a,b);link(a,c);
        return id===10?change(b,{ms:28},'索引 A 增至 28 ms'):change(c,{cv:160},'提高索引 B 耗时波动');
      case 11:
        a=node('kafka',1,0,{retries:0,backoff:40});chain(event(250),a,handler(2,0,{error:15}));
        return change(a,{retries:2},'失败后最多重试 2 次');
      case 12:case 39:
        a=node('flink',1,0,{lanes:2,ms:1.5},'Flink');
        b=node(id===12?'event':'iot',0,-1,{rps:900},id===12?'实时事件':'传感器 A');
        c=node(id===12?'event':'iot',0,1,{rps:100},id===12?'历史回填':'传感器 B');
        link(b,a);link(c,a);
        e=link(a,sql(2,0,{lanes:2},'查表补充'),{label:'关联键'});
        return id===12?change(c,{rps:850},'回填增加到 850 条/s'):change(e,{calls:3},'每条执行 3 次查询');
      case 13:
        a=node('rabbit',1,0,{buffer:200});chain(event(),a,sql(2,0,{...down,write:100}));
        return change(a,{buffer:5000},'未确认上限改为 5,000');
      case 14:
        a=push(2);chain(event(450),node('sqs',1),a);
        return change(a,down,'通知服务下线 4 秒');
      case 15:case 37:
        a=node('flink',1,0,{},id===15?'指标聚合':'事件过滤');
        chain(event(1100),a,sql(2,0,{write:100,lanes:2},id===15?'指标写入':'履约记录'));
        return change(a,{keep:id===15?10:30},id===15?'保留 10% 的指标':'仅转发 30% 的事件');
      case 16:case 19:
        peak();a=node('gateway',1,0,{limit:0});chain(http(750),a,id===16?
          node('service',2,0,{copies:1,lanes:5,ms:4},'鉴权服务'):sql(2,0,{write:100,lanes:4},'订单写入'));
        return change(a,{limit:1000},'每秒最多放行 1,000 次');
      case 17:
        a=node('service',1,0,{data:'新记录'},'双写服务');link(http(850),a);
        b=sql(2,-1,{write:100},'旧表');c=sql(2,1,{write:100},'新表');
        link(a,b);link(a,c);return change(c,{lanes:2},'新表并发降到 2');
      case 20:
        a=node('s3',2);chain(event(600,64),node('pubsub',1),a);
        return change(a,{readMB:18},'写入带宽降至 18 MiB/s');
      case 21:
        a=node('cdn',1,0,{hit:60},'边缘缓存');b=node('cdn',2,0,{hit:80},'上层缓存');
        link(http(),a);e=link(a,b);link(b,node('s3',3));
        return change(e,{delay:40},'跨层延迟增至 40 ms');
      case 23:
        a=node('rabbit',1,0,{consumers:1,prefetch:1});chain(event(800),a,handler(2,0,{ms:5}));
        return change(a,{consumers:8},'消费者增加到 8 个');
      case 25:
        a=node('service',1,0,{policy:'split',data:'仓库块'},'仓库服务');link(http(260,256),a);
        link(a,node('s3',2,-1,{},'仓库 A'));link(a,node('s3',2,1,{},'仓库 B'));
        return change(a,{policy:'parallel'},'每次都写两个副本');
      case 26:case 29:
        a=node('rabbit',1,0,{buffer:350});chain(event(700),a,id===26?
          handler(2,0,down):sql(2,0,{...slow,write:100,lanes:4},'业务库'));
        return change(a,{buffer:5000},'未确认上限改为 5,000');
      case 27:
        a=node('kafka',1,0,{partitions:12,consumers:12});
        b=node('flink',2,-1,{ms:3,lanes:4},'实时统计');
        c=node('flink',2,1,{ms:3,lanes:4},'数据清洗');
        link(event(900),a);link(a,b);link(a,c);
        return change(c,{lanes:1},'清洗并发降到 1');
      case 30:
        a=node('service',1,0,{policy:'split',data:'播放记录'},'查询入口');link(http(1100),a);
        link(a,node('elastic',2,-1,{ms:4},'历史记录'));
        link(a,handler(2,1,{ms:9,lanes:8},'偏好过滤'));
        return change(a,{policy:'parallel'},'两条路径全部计算');
      case 31:
        a=handler(1,0,{copies:3,lanes:2,ms:5,...down,fault:'one'},'任务执行池');link(event(1050),a);
        return change(a,{copies:4},'预留一台实例');
      case 32:
        a=node('cassandra',1,0,{lanes:6,scan:1,write:0});link(http(900),a);
        return change(a,{scan:5},'扫描比例增加到 5%');
      case 34:
        a=node('click',1,0,{rows:500000,rowBytes:32},'列式分析');link(http(120),a);
        return change(a,{rowBytes:8},'每行只读 8 字节');
      case 35:
        a=node('flink',2,0,{windowMs:30,lanes:8},'Flink');
        chain(event(180),node('kafka',1,0,{partitions:12,consumers:12}),a,sql(3));
        return change(a,down,'中断流处理 4 秒');
      case 36:
        a=node('service',1,0,{data:'购物车记录'},'购物车服务');link(http(600),a);
        link(a,sql(2,-1,{write:100,...down},'写入 A'));link(a,sql(2,1,{write:100},'写入 B'));
        return change(a,{policy:'split'},'改为每次只选一路');
      case 38:
        a=handler(2,0,{job:'encode',data:'视频片段',ms:250,lanes:4},'视频转码');
        chain(http(25,2048),node('s3',1),a);
        return change(a,{lanes:10},'转码并发增加到 10');
      case 40:
        d.hosts=[L.host('h1','lambda','事件函数',{max:80})];
        a=node('rabbit',1,0,{consumers:2,prefetch:1});chain(event(520),a,node('lambda',2,0,{ms:5}));
        d.nodes.at(-1).on=['h1'];
        return change(a,{prefetch:5},'每个消费者预取 5 条');
    }
  }
  function variant(d,experiment) {
    const next=L.validate(d);
    const n=next.nodes.find(n=>n.id===experiment.target);
    const e=next.edges.find(e=>e.id===experiment.target);
    if(!n&&!e)throw Error('实验对象已移除。请从案例页重新打开。');
    const object=n?.p||e;
    if(Object.keys(experiment.overrides).some(key=>!(key in object)))throw Error('技术选型发生变化。请从案例页重新打开。');
    Object.assign(object,experiment.overrides);
    return L.validate(next);
  }
  Object.assign(L,{activity,variant});
})();

/* One-factor trials. Preserve the exact workload and all parameters except
 * the explicitly selected number. Never normalize another setting implicitly. */
(() => {
  'use strict';
  const L=globalThis.DesignLab;
  function additionalAxes(d,n,host) {
    const axes=[];
    function offer(key,title,unit,current,min,max,integer,candidates) {
      if(max<=min)return;
      const magnitude=current||1;
      const guesses=candidates||[.25,.5,1,2,4].map(v=>v*magnitude);
      const rounded=guesses.map(v=>Math.max(min,Math.min(max,integer?Math.round(v):Number(v.toPrecision(6)))));
      const values=[...new Set([current,...rounded])].sort((a,b)=>a-b);
      if(values.length>=2)axes.push({key,title,unit,current,min,max,integer,values});
    }
    if(n){
      const cfg=L.tune(n);
      for(const [k,v] of Object.entries(L.fields(n)))if(!v.options){
        let {min,max}=v;
        if(n.type==='minio'&&k==='parity')max=Math.floor(cfg.drives/2);
        if(n.type==='minio'&&k==='drives')min=Math.max(min,2*cfg.parity);
        const defaults={cpuPct:[10,25,50,75,100],rss:[0,64,128,256,512],activeMB:[0,128,256,512],
          ioOps:[0,.1,.5,1,2],workKB:[0,16,128,512,1024],sortMB:[0,2,4,8,16],volume:[0,128,512,1024]};
        offer('tune.'+k,v.name,v.unit,cfg[k],min,max,v.integer,defaults[k]);
      }
    }
    if(host) {
      const {kind}=host;
      const opts={};
      if(L.metal(kind))Object.assign(opts,{
        cores:['每台 vCPU','核',[1,2,4,8,16]],ram:['主机内存','MiB'],units:['主机数量','台',[1,2,3,4,6]],
        diskMB:['磁盘带宽','MiB/s'],iops:['磁盘 IOPS',''],nic:['网卡带宽','Mbit/s'],storage:['磁盘容量','GiB'],files:['描述符上限','']});
      if(kind!=='server')Object.assign(opts,{
        min:['最小实例数','',[0,1,2,4,8]],max:['实例上限',''],boot:['启动时间','ms',[0,50,200,500,1000]],cool:['缩容等待','秒'],podRAM:['实例内存','MiB']});
      if(L.pod(kind))opts.podCPU=['实例 CPU','核',[.25,.5,1,1.5,2]];
      if(kind==='run')opts.concurrency=['容器并发上限',''];
      if(kind==='keda')opts.backlog=['目标未确认量','条'];
      if(['run','keda','hpa'].includes(kind))opts.period=['采样间隔','秒'];
      if(['run','hpa'].includes(kind))opts.target=['目标利用率','%',[30,50,60,75,90]];
      for(const [k,[title,unit,candidates]] of Object.entries(opts)){
        let [min,max,decimal]=L.hostLimits[k];
        if(k==='min'){min=kind==='hpa'?1:0;max=host.max;}
        if(k==='max')min=Math.max(1,host.min);
        if(k==='units'){
          min=Math.max(1,host.victim);
          max=Math.min(max,512-d.hosts.filter(h=>h.id!==host.id&&L.metal(h.kind)).reduce((v,h)=>v+h.units,0));
        }
        if(k==='ram')min=host.reserve+1;
        if(k==='podRAM'&&kind==='lambda'){min=128;max=10240;}
        if(k==='podRAM'&&kind==='run')[min,max]=L.runRam[host.podCPU];
        offer(k,title,unit,host[k],min,max,!decimal,candidates);
      }
    }
    return axes;
  }
  function applyAxis(input,id,key,value){
    const d=L.validate(input),n=d.nodes.find(v=>v.id===id),h=d.hosts?.find(v=>v.id===id);
    const axis=dimensions(d,id).find(a=>a.key===key);
    L.assert(axis,'该参数与当前设计不匹配');
    if(key.startsWith('tune.'))(n.tune??={})[key.slice(5)]=value;
    else (h||n?.p||d.edges.find(e=>e.id===id))[key]=value;
    return L.validate(d);
  }
  function dimensions(d,id) {
    const h=d.hosts?.find(v=>v.id===id);
    if(h)return additionalAxes(d,null,h);
    const n=d.nodes.find(v=>v.id===id),p=n?.p||d.edges.find(v=>v.id===id);
    L.assert(p,'找不到选中的组件或连线');
    const list=[];
    function add(key,title,unit='',points=null,upper=Infinity) {
      if(!L.own(p,key))return;
      const [min,ceiling,step=1]=L.ranges[key],max=Math.min(ceiling,upper);
      if(max<=min)return;
      const current=p[key],scale=current||1;
      const series=points||[.25,.5,1,2,4].map(m=>m*scale);
      const guesses=series.map(x=>step===1?Math.round(x):Number(x.toPrecision(5)))
        .map(x=>Math.min(max,Math.max(min,x)));
      const values=[...new Set([current,...guesses])].sort((a,b)=>a-b);
      if(values.length<2) values.push(current===min?max:min);
      list.push({key,title,unit,current,min,max,integer:step===1,values});
    }
    if(!n) {
      add('mbps','可用带宽','Mbit/s');
      add('delay','额外网络延迟','ms',[0,.5,2,10,50]);
      add('calls','每次调用次数','次',[1,2,4,8]);
      add('kb','单条大小','KiB',[0,.5,2,8,64]);
      return list;
    }
    if(L.isSource(n)) {
      if(d.flow.mode!=='trace'||d.nodes.filter(L.isSource).length>1)
        add('rps',d.flow.mode==='trace'?'入口权重':'基础请求率',d.flow.mode==='trace'?'':'RPS');
      add('kb','单条大小','KiB');
      return list.concat(additionalAxes(d,n));
    }
    if(L.familyOf(n)==='db') {
      const scans=p.scan<=1?[0,.1,.5,1,2]:p.scan<=5?[0,1,2,3,5]:[0,1,5,10,25,50];
      add('scan','全表扫描','%',scans,100-p.write);
      add('write','写入更新','%',[0,10,25,50,100],100-p.scan);
      add('refs','关联对象数','个',[0,1,2,4,8]);
      add('identityHit','上下文命中率','%',[0,50,80,95,100]);
      if(p.write) {
        if(n.type!=='sqlite')add('hot','热点写入占比','%',[0,10,25,50,100]);
        add('writeMs','单次写入','ms');
      }
      if(p.scanMs)add('scanMs','扫描均值','ms');
    }
    add('hit','缓存命中率','%',[0,50,80,90,95,99]);
    add('partitions','分区数','',[1,2,4,8,16]);
    add('consumers','消费者数','',[1,2,4,8,16]);
    add('prefetch','每消费者预取','条',[1,2,4,8,16]);
    add('buffer','未确认上限','条');
    add('keep','输出比例','%',[5,10,25,50,100]);
    add('windowMs','窗口长度','ms',[0,10,50,100,500]);
    if(!p.scanMs) {add('rows','扫描行数','行');add('readMB','单实例带宽','MiB/s');}
    add('units','工作量','倍',[1,2,4,8]);
    const env=L.effective(d,n);
    if(!env||env.kind==='server')add('copies',L.managed.has(n.type)?'逻辑分片数':'实例数','',[1,2,4,8]);
    if(env?.kind!=='lambda'&&n.type!=='redis')add('lanes','每实例并发','');
    add('ms',L.familyOf(n)==='db'?'点查耗时':'本地处理耗时','ms');
    add('queue','等待上限','条',[0,50,250,1000,5000]);

    add('cv','耗时变异系数','%',[0,25,50,100,150]);
    if(p.fault!=='off')add('down','故障时长','秒',[1,3,5,10,15]);
    return list.concat(additionalAxes(d,n));
  }
  function compare(input,{id,key,values},report=()=>{}) {
    const d=L.validate(input);
    const axis=dimensions(d,id).find(a=>a.key===key);
    L.assert(axis,'请选择可以比较的参数');
    L.assert(Array.isArray(values)&&values.length<=7,'最多输入 7 档');
    const levels=[...new Set([axis.current,...values])].sort((a,b)=>a-b);
    L.assert(levels.length>=2&&levels.length<=7,'含当前值在内，请比较 2 至 7 个不同取值。');
    for(const v of levels) {
      L.assert(Number.isFinite(v)&&v>=axis.min&&v<=axis.max&&(!axis.integer||Number.isInteger(v)),
        axis.title+' 应在 '+axis.min+' 至 '+axis.max+' 之间'+(axis.integer?'且为整数。':'。'));
    }
    return levels.map(value=>{
      const sample=applyAxis(d,id,key,value),a=L.analyze(sample);
      const r=L.simulate(sample,{trace:false,light:true});
      const b=a.bottleneck;
      const row={value,current:value===axis.current,throughput:r.throughput,p95:r.p95,sent:r.sent,ok:r.ok,
        failed:r.failed,open:r.open,loss:r.loss,peak:r.openPeak,cap:b.cap,name:b.name,kind:b.kind,
        background:r.background,timely:r.timely,oom:r.resources.hosts.reduce((v,m)=>v+m.oom,0)};
      report(row);
      return row;
    });
  }
  Object.assign(L,{dimensions,compare,applyAxis});
})();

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
    if(old.on?.length&&old.on.every(h=>!L.hostReason(node,d.hosts.find(v=>v.id===h))))node.on=old.on.slice();
    const next=L.fields(node);
    for(const [k,v] of Object.entries(old.tune||{})){
      if(next[k]&&(common.includes(k)||['activeMB','dataset','quota','flush','flushMs','action','emit'].includes(k))&&
        (!next[k].options||L.own(next[k].options,v))) (node.tune??={})[k]=v;
    }
    d.nodes[d.nodes.indexOf(old)]=node;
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
      rows.push(row);
      try{
        const r=L.simulate(d,{trace:false,light:true}),s=r.nodes[slot],w=r.resources.workloads[slot];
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
      if(code.startsWith('machine.'))machineProblem(machines.get(v.host),code.slice(8));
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

/* Original interview drills. Workloads, limits and resource credits are
 * classroom assumptions, not measurements or company hiring rubrics. */
(() => {
  'use strict';
  const L=globalThis.DesignLab;
  const interviews={};
  function task(id,title,level,topic,users,each,factor,kb,ms,delivery,cap,extra){
    const avg=users*each/86400,peak=avg*factor;
    const i=Object.keys(interviews).length;
    interviews[id]={id,title,level,topic,users,each,factor,kb,avg,peak,ms,delivery,cap,
      success:99.5,timely:98,source:'http',number:i+1,...extra};
  }
  task('short','短链跳转',1,'读多写少',2160000,12,4,1,25,0,28,{
    input:'短码请求',output:'返回目标地址',shock:'热链接过期',hit:80,cold:20,
    change:'缓存命中率上限从 80% 降至 20%，检查集中回源时的查询能力。',
    need:['经 API 网关或「查询与组装」处理短码。','从持久映射库按键读。允许在处理请求后加入一层缓存，未命中必须回源。'],
    choice:'网关负责请求入口，按短码直读映射库。先用最少的环节验证回源能力，再考虑热点缓存。',
    watch:'高峰测 6 秒，缓存过期测 9 秒。用数据库到达次数除以总输入再比较。若没用缓存，两组访问比例应当接近。',
    ref:'AWS · 短链网关与键值查询',url:'https://aws.amazon.com/blogs/compute/building-a-serverless-url-shortener-app-without-lambda-part-1/'});
  task('video','视频分片分发',1,'大对象与带宽',216000,40,5,512,100,0,28,{
    input:'分片读取',output:'交付视频分片',shock:'分散拖动',hit:90,cold:55,
    change:'边缘命中上限从 90% 降到 55%。每次回源仍需传输完整分片。',
    need:['设置边缘缓存、代理入口或查询服务，未命中时从对象存储读取。','每次按 512 KiB 分片计量。为模拟单向传输，上游沿线按等量数据计费，客户端实际的下载速度需另测。'],
    choice:'CDN 吸收重复访问，源站保留分片。高峰的前段链路需要独立扩容，缓存只能减少后段回源。',
    watch:'把分片大小乘以每秒播放请求，先检查第一条链路。源站磁盘和链路则应按未命中量核算。',
    ref:'AWS · CloudFront 视频点播',url:'https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/on-demand-streaming-video.html'});
  task('suggest','搜索联想',1,'检索与缓存',864000,20,5,0.5,70,0,52,{
    input:'前缀查询',output:'返回匹配建议',shock:'长尾前缀',hit:75,cold:30,
    change:'热词命中上限从 75% 降到 30%，未命中时每次检索工作量翻倍。',
    need:['先用网关或「查询与组装」处理前缀，再到联想索引检索。','允许缓存常用前缀，未命中必须查询文本索引。结果相关性另行评审。'],
    choice:'查询层归一化前缀，Redis 复用热词结果，文本索引提供未命中的候选。索引端按冷门前缀留出余量。',
    watch:'观察热词失效后的索引并发与排队时间。扩大查询层对检索瓶颈帮助有限。',
    ref:'Elastic · 输入时匹配前缀',url:'https://www.elastic.co/docs/reference/elasticsearch/mapping-reference/search-as-you-type'});
  task('product','商品详情聚合',2,'并行与新鲜度',1728000,10,5,2,40,0,65,{
    input:'商品详情请求',output:'详情与库存齐全',shock:'库存查询变慢',hit:80,
    change:'第 2 至 5 秒，库存查询的本地处理耗时变为 4 倍。',
    need:['由「查询与组装」服务或网关取齐商品资料与库存，每项一次。两项均完成才可返回。','只允许缓存商品资料。库存每次回源读取。DynamoDB 要求强一致读，Cassandra 要求读写确认数之和大于副本数。此规则不证明真实数据新鲜度。'],
    choice:'在查询服务并行发起两条必需分支，库存直接查主存储。资料支路可单独加缓存，避免整页缓存隐藏库存变化。',
    watch:'用串行与并行做一次对照。查看库存变慢的场景，再判断继续优化资料读取的收益。',
    ref:'Redis · Cache-aside 的新鲜度边界',url:'https://redis.io/docs/latest/develop/use-cases/cache-aside/'});
  task('notify','异步订单通知',2,'排队与恢复',864000,10,6,1,45,3200,50,{
    source:'event',input:'通知任务',output:'发送服务确认',shock:'发送端停机',
    change:'第 2 至 4 秒暂停发送端。积压任务仍须按期交付，不能用返回成功代替通知完成。',
    need:['经一层队列受理，启用「入队成功就返回」。一次受理对应一次后台任务。','只在给定的发送端执行一次「消息推送」。从入口开始计时，后台成功需由发送端完成确认。'],
    choice:'用工作队列隔开受理与发送。调节预取窗口与消费者数，使下游恢复后有足够的空余并发清掉积压。',
    watch:'先看入队耗时，再看最终交付。入口绿灯和后台超时可以同时出现。',
    ref:'Amazon · 防止队列积压失控',url:'https://aws.amazon.com/builders-library/avoiding-insurmountable-queue-backlogs/'});
  task('feed','首页信息流',2,'候选与排序',864000,10,4,1,100,0,115,{
    input:'首页刷新',output:'返回个性化排序',shock:'排序开销上涨',
    change:'第 2 至 5 秒排序开销翻倍。每次排序仍要接收至少 16 KiB 候选。',
    need:['每次先读取已准备好的候选，只需一次数据库按键读或文本／向量检索。','把候选送到「候选排序」服务。不得用缓存命中提前结束个性化排序。'],
    choice:'先按用户键读取预制候选，再交给独立的排序服务。排序层按峰值 CPU 和变慢时的排队留出空间。',
    watch:'候选读取比排序快时，继续扩容存储大多只会增加成本。展开单轮调用明细，比较两层的平均等待。',
    ref:'Meta · 信息流候选与排序',url:'https://engineering.fb.com/2021/01/26/ml-applications/news-feed-ranking/'});
  task('chat','在线群聊',3,'扇出与容错',432000,20,4,1,65,0,140,{
    input:'群聊新消息',output:'写入历史并转发三份',shock:'连接网关失效',
    change:'第 2 至 5 秒，每个 WebSocket 组件有一个实例停机。模型只测请求处理，不模拟客户端重连。',
    need:['经 WebSocket 接入。每条消息写入历史库一次，仅由给定的在线推送端推送三次，可在连线上设调用次数。','必须等待历史写入和三份推送全部完成，不允许提前返回。三次调用不证明三个用户实际收到。'],
    choice:'两台独立网关吸收单实例故障。网关并行写历史和转发，每次发送向推送端发起三次调用。',
    watch:'核对两条分支的调用量是否为 1 比 3。再让一个网关离线，检查仍有多少请求及时完成。',
    ref:'Slack · 实时消息传递',url:'https://slack.engineering/real-time-messaging/'});
  task('image','图片上传与缩略图',3,'异步处理与存储',86400,10,4,128,95,1900,1050,{
    input:'上传原图',output:'原图与缩略图落盘',shock:'转码节点变慢',
    change:'第 2 至 5 秒，图片转换耗时翻倍。比较受理延迟和两张图都保存完的时间。',
    need:['先写原图，再将任务交给一层队列，入队即返回。题内队列携带 128 KiB 原图，避免漏算后台读取。','后台用「媒体转码」处理后写入独立的缩略图存储，输出至少 16 KiB。两个存储均须写入。'],
    choice:'用两个对象存储端点区分原图和结果。队列解耦上传和耗时的媒体处理，转码服务输出较小的分片。',
    watch:'按每张图的处理时间估计同时在转码的数量，再比较高峰与转码变慢时的交付 P95。',
    ref:'AWS · 对象写入触发缩略图生成',url:'https://docs.aws.amazon.com/lambda/latest/dg/with-s3-tutorial.html'});
  task('payment','支付回执入账',3,'写入承诺与恢复',432000,10,5,2,60,0,150,{
    input:'支付结果回执',output:'账本写入后确认',shock:'校验主机失效',
    change:'第 2 至 5 秒，预计最忙的一台校验主机停机。独占或托管环境按单实例失效演练。',
    need:['只处理回执，不能再次发起「支付调用」。先执行「订单校验」再写账本，写入比例 100%，提交后才响应。','账本使用单写 MySQL 或 PostgreSQL 同步提交。校验层至少两台常驻主机或托管实例。失去任一校验主机后，仍被路由的路径都要可用。账本自身容灾另作追问。'],
    choice:'分散部署两份校验服务，单写账本等待同步提交完成。这样能测试校验节点失效，无法证明数据库故障时仍可用。',
    watch:'对照失效期间的明确失败与延迟。单机增加线程不等于增加故障域，数据库高可用仍需另行设计。',
    ref:'Stripe · Webhook 重复投递与确认',url:'https://docs.stripe.com/webhooks'});
  task('clicks','广告点击归档',3,'事件流与背压',1728000,10,5,1,50,1200,42,{
    source:'event',input:'广告点击事件',output:'逐条归档明细',shock:'归档端变慢',
    change:'第 2 至 5 秒，归档写入的本地服务时间增至三倍。窗口等待也计入交付时间。',
    need:['经一层队列入队即返回。后台用 Flink 或 Spark 逐条处理，再写入明细库。','每条都要保留，输出比例必须为 100%。不可用过滤模拟汇总。重复和迟到事件的处理另行核对。'],
    choice:'通过分区日志控制消费者并发，流计算保留每一条明细，最后写入按键分散的存储。流处理只留一个并发槽。增为两个能降低高峰交付延迟，也会增加独占主机的 CPU 和资源点。',
    watch:'对照消费窗口、未确认条数和写入容量。只有前端受理达标时，继续只扩容发布端没有解决后台积压。',
    ref:'AWS · Delivery Hero 的实时广告处理',url:'https://aws.amazon.com/blogs/big-data/how-delivery-hero-rebuilt-real-time-ad-measurement-with-apache-flink/'});
  function estimateWorkload(id,answers={}){
    const q=interviews[id],expected={avg:q.avg,peak:q.peak,band:q.peak*q.kb/1024};
    return Object.entries(expected).map(([key,value])=>{
      const entered=Number(answers[key]),filled=Number.isFinite(entered)&&entered>0;
      return {key,value,entered:filled?entered:null,pass:filled&&Math.abs(entered-value)<=.05*value+1e-10};
    });
  }
  // A fourth, optional estimate ties each workload to its key decision.
  // These are bounds or expected values, independent of the learner's graph.
  function sizingExercise(id,input){
    const q=interviews[id],peak=q.peak,miss=1-(q.cold??q.hit??0)/100;
    const jobs={
      short:['缓存过期后的回源','高峰时缓存只命中 20%。每次未命中都要查一次库，平均每秒会查库多少次？',
        '次/s',peak*miss,`${peak} × (1 − 20%)`,'这是期望值。大量短码同时过期时，还要为短时间内的集中访问留余量。'],
      video:['源站出口带宽','高峰时边缘命中率为 55%，其余分片全从源站取。忽略协议开销，每秒要从源站读出多少 MiB？',
        'MiB/s',peak*miss*q.kb/1024,`${peak} × (1 − 55%) × ${q.kb} ÷ 1,024`,'即使源站只承担未命中部分，靠近播放器的一段仍需交付全部分片。'],
      suggest:['冷门前缀的检索工作量','高峰时缓存命中率降到 30%，每次未命中的检索开销变为平时两倍。每秒相当于多少次普通检索？',
        '次/s',peak*miss*2,`${peak} × (1 − 30%) × 2`,'未命中的请求数只乘一次未命中率。再乘二是把工作量换算成普通检索次数。'],
      product:['聚合请求的读放大','高峰时商品资料命中缓存的比例是 80%，库存每笔回源。每项只读一次，两个数据库合计每秒读几次？',
        '次/s',peak*(1+miss),`${peak} × [1 + (1 − 80%)]`,'并行发起两次读取可以缩短等待时间，仍需为两个数据库分别估算容量。'],
      notify:['恢复后的最低消费速率','高峰持续，发送端停机 2 秒。恢复后要在 4 秒内清掉全部积压，同时继续接新任务。忽略重试，平均每秒至少发送几条？',
        '条/s',peak+peak*2/4,`${peak} + ${peak} × 2 ÷ 4`,'先留出处理新流量的容量，再加上每秒消化的旧任务。实际还要检查单条通知是否超时。'],
      feed:['候选传输开销','每次刷新都要把 16 KiB 候选交给排序层。高峰时，仅这一段每秒会传输多少 MiB？',
        'MiB/s',peak*16/1024,`${peak} × 16 ÷ 1,024`,'内部链路可能比入口更忙。缩减候选可以降低传输与排序开销，也可能漏掉相关内容。'],
      chat:['在线推送扇出','每条群消息要在线推送三份。忽略历史写入和重试，高峰时推送端每秒会收到多少次调用？',
        '次/s',peak*3,`${peak} × 3`,'调用量按收件人数量成倍增加。等待所有人时，完成时间还取决于最慢的收件端。'],
      image:['转码并发下界','假设变慢后的状态持续下去，每张原图平均独占一个转码槽 500 ms。高峰时理论上至少要多少个并发槽才能匹配输入？',
        '个',Math.ceil(peak*.5),`向上取整（${peak} × 0.5）`,'下界对应满载，没有排队余量。题设只慢 3 秒，较少并发也可能靠队列缓冲通过。'],
      payment:['允许的失败笔数','高峰按题设速率持续 9 秒。入口成功率至少 99.5%，最多允许多少笔失败或未完成？',
        '笔',Math.floor(peak*9*(100-q.success)/100),`向下取整（${peak} × 9 × 0.5%）`,'失败笔数必须向下取整。满足成功率还要检查提交保障和响应时限。'],
      clicks:['原始明细日增量','每次点击归档一份明细。按全天平均流量估算，忽略压缩、副本和索引，每天新增多少 GiB？',
        'GiB/天',q.users*q.each*q.kb/1048576,`${q.users} × ${q.each} × ${q.kb} ÷ 1,024²`,'用全天输入总量估算存储。高峰速率更适合计算瞬时写入能力。']
    };
    const [title,prompt,unit,value,formula,why]=q.sizing||jobs[id];
    const raw=Number(input),entered=Number.isFinite(raw)&&raw>0?raw:null;
    const exact=id==='image'||id==='payment'||!!q.exact;
    const pass=entered!=null&&(exact?entered===value:Math.abs(entered-value)<=value*.05+1e-10);
    return {title,prompt,unit,value,formula,why,entered,exact,pass};
  }
  function interviewDesign(id,reference=false){
    const q=interviews[id];L.assert(L.own(interviews,id),'未知练习题');
    if(q.course)return L.courseDesign(id,reference);
    const d=L.example('empty');
    d.name=q.title;
    Object.assign(d.flow,{seconds:9,begin:2,length:3,factor:q.factor,drain:5});
    d.goals={...L.goalDefaults,p95:q.ms,success:q.success,slo:q.timely};
    const node=(id,type,col,name,p={},tune=null,y=0)=>{
      const v=L.makeNode(id,type,col*236,y,name,p);
      if(p.job)Object.assign(v.p,{ms:L.jobs[p.job][1],data:L.jobs[p.job][2]});
      if(tune)v.tune=tune;
      d.nodes.push(v);return v;
    };
    const endpoint=(id,type,col,name,p={},tune=null,y=0)=>{
      const v=node(id,type,col,name,p,tune,y);
      return v;
    };
    const read={write:0,scan:0},write={write:100,scan:0};
    node('src',q.source,0,q.input,{kb:q.kb,rps:q.avg,data:q.input});
    switch(id){
      case 'short':endpoint('end','mysql',2,'短码映射库',{...read,lanes:2});break;
      case 'video':endpoint('end','s3',2,'分片源站',{lanes:4});break;
      case 'suggest':endpoint('end','elastic',3,'前缀索引',{lanes:13});break;
      case 'product':
        endpoint('goods','mysql',2,'商品资料',{...read,lanes:2},null,-100);
        endpoint('end','postgres',2,'实时库存',{...read,lanes:5},null,100);break;
      case 'notify':endpoint('end','worker',2,'通知发送端',{job:'notify',lanes:4});break;
      case 'feed':endpoint('end','service',2,'个性化排序',{job:'rank',copies:2,lanes:5});break;
      case 'chat':
        endpoint('history','mysql',2,'聊天历史',{...write,lanes:2},null,-100);
        endpoint('end','worker',2,'在线推送',{job:'notify',lanes:6},null,100);break;
      case 'image':
        node('original','s3',1,'原图存储',{lanes:2},{action:'put'});
        endpoint('end','s3',4,'缩略图存储',{lanes:2},{action:'put'});break;
      case 'payment':endpoint('end','postgres',2,'交易账本',{...write,lanes:2},{flush:'sync',flushMs:1});break;
      case 'clicks':endpoint('end','dynamo',3,'点击明细',{...write,lanes:9},{keys:3});break;
    }
    if(!reference)return L.validate(d);
    const link=(from,to,options)=>d.edges.push(L.makeEdge('edge'+d.edges.length,from,to,options));
    const chain=(...path)=>path.slice(1).forEach((to,i)=>link(path[i],to));
    switch(id){
      case 'short':
        node('router','gateway',1,'跳转网关',{lanes:1});
        chain('src','router','end');break;
      case 'video':
        node('edge','cdn',1,'边缘分发',{hit:90,lanes:2});
        link('src','edge',{mbps:4000});link('edge','end',{mbps:2000});break;
      case 'suggest':
        node('router','gateway',1,'联想入口',{lanes:1});
        node('cache','redis',2,'热词缓存',{hit:75});
        chain('src','router','cache','end');break;
      case 'product':
        node('api','service',1,'商品聚合',{copies:1,lanes:4});
        chain('src','api','goods');link('api','end');break;
      case 'notify':
        node('jobs','rabbit',1,'通知队列',{lanes:1,early:true,consumers:4,prefetch:4,buffer:3000});
        chain('src','jobs','end');break;
      case 'feed':
        node('candidates','mysql',1,'预生成候选',{...read,lanes:1,kb:16});
        chain('src','candidates','end');break;
      case 'chat':
        node('socket','socket',1,'长连接接入',{copies:2,lanes:1});
        chain('src','socket','history');link('socket','end',{calls:3});break;
      case 'image':
        node('jobs','sqs',2,'转码任务',{early:true,lanes:2,consumers:4,prefetch:6,buffer:500});
        node('convert','worker',3,'生成小图',{job:'encode',lanes:14,kb:16});
        chain('src','original','jobs','convert','end');break;
      case 'payment':
        node('verify','service',1,'回执校验',{job:'order',copies:2,lanes:2});
        chain('src','verify','end');break;
      case 'clicks':
        node('log','kafka',1,'点击日志',{early:true,lanes:1,consumers:20,partitions:20,buffer:4000});
        node('process','flink',2,'补充事件字段',{lanes:1,keep:100});
        chain('src','log','process','end');break;
    }
    return L.validate(d);
  }
  // Each second design changes a decision, not just the answer's label.
  // They are also fixtures for the "more than one valid solution" tests.
  const alternatives={
    short:['直接查库','加热点缓存','缓存减少了高峰时的查库次数，也多了一次网络跳转。对照过期时的延迟，判断访问集中度是否足以抵消这笔开销。'],
    video:['边缘分发','网关直连源站','用网关直接读取对象，避免缓存失效与版本管理。每份分片都要回源，需要给存储和回源链路留出更高的带宽。'],
    suggest:['缓存热词','直接检索','去掉热词缓存，把并发留在索引层。结果更新时少一道失效流程，但每次输入都要走检索。'],
    product:['并行查询','依次查询','依次查询时，资料查询失败就不再查库存。正常情况下两次等待会相加。对比库存变慢时的尾部延迟。'],
    notify:['RabbitMQ','托管队列','换用 SQS，把队列进程交给平台。比较受理时延、积压与资源点，实际还需核算消息请求费和重复消费的处理。'],
    feed:['预生成列表','向量召回','用向量检索替代读取预制列表。召回开销和所需容量都会改变。相关性与候选的新鲜度需用真实样本另测。'],
    chat:['并行扇出','先写后发','按顺序写历史，再逐一推送，可避免历史写入失败时先发出消息。代价是所有下游延迟相加，仍需单独处理部分送达。'],
    image:['托管任务队列','自建任务队列','把 SQS 换为 RabbitMQ。对照同样大小原图的入队时间和主机资源。自建队列的备份、恢复与值班也要有人负责。'],
    payment:['多实例校验','健康分流','让负载均衡按在途请求数选择两组独立部署的校验后端。可独立更新后端，但分流层增加等待和新故障点。本题假设立即识别故障。'],
    clicks:['Flink 逐条处理','Spark 短窗口','切换到短窗口处理，每条点击仍单独归档。窗口让写入更集中，比较交付延迟和积压。模型未计入真正批量写可能带来的收益。']
  };
  for(const [id,[primary,second,discussion]] of Object.entries(alternatives)){
    Object.assign(interviews[id],{primary,second,discussion});
  }
  function interviewAlternative(id){
    if(interviews[id]?.course)return L.courseDesign(id,true,true);
    const d=interviewDesign(id,true);
    const get=key=>d.nodes.find(n=>n.id===key);
    const replace=(key,type,name,p)=>{
      const n=get(key);
      d.nodes[d.nodes.indexOf(n)]=L.makeNode(key,type,n.x,n.y,name,p);
    };
    switch(id){
      case 'short':
        get('end').x=708;
        d.nodes.push(L.makeNode('cache','redis',472,0,'热门短链',{hit:80,lanes:1}));
        d.edges[1].to='cache';d.edges.push(L.makeEdge('edge2','cache','end'));break;
      case 'video':
        replace('edge','gateway','分片代理',{lanes:2});
        Object.assign(get('end').p,{lanes:9,readMB:450});d.edges[1].mbps=3500;break;
      case 'suggest':
        d.nodes=d.nodes.filter(n=>n.id!=='cache');
        d.edges.pop();d.edges[1].to='end';
        get('end').p.lanes=20;get('end').x=472;break;
      case 'product':get('api').p.policy='serial';break;
      case 'notify':
        replace('jobs','sqs','托管通知队列',{early:true,lanes:2,consumers:4,prefetch:4,buffer:3000});break;
      case 'feed':
        replace('candidates','vector','相似候选',{lanes:5,kb:16});get('end').p.lanes=6;break;
      case 'chat':get('socket').p.policy='serial';break;
      case 'image':
        replace('jobs','rabbit','自建转码队列',{early:true,lanes:2,consumers:4,prefetch:6,buffer:500});break;
      case 'payment':{
        const v=get('verify');
        v.p.copies=1;v.x=472;v.y=-100;v.name='校验 A';get('end').x=708;
        d.nodes.push({...v,id:'backup',p:{...v.p},name:'校验 B',y:100});
        d.nodes.push({...L.makeNode('lb','lb',236,0,'健康分流',{lanes:4}),tune:{balance:'least'}});
        d.edges[0].to='lb';
        d.edges.push(L.makeEdge('edge2','lb','verify'),L.makeEdge('edge3','lb','backup'),L.makeEdge('edge4','backup','end'));
        break;
      }
      case 'clicks':replace('process','spark','补充事件字段',{lanes:4,windowMs:5,keep:100,data:'点击明细'});break;
    }
    return L.validate(d);
  }
  function interviewStages(q){
    return [
      {key:'base',label:'日常',rps:q.avg,seconds:6},
      {key:'peak',label:'持续高峰',rps:q.peak,seconds:6},
      {key:'shock',label:q.shock,rps:q.peak,seconds:9}
    ];
  }
  Object.assign(L,{registerTask:task,interviews,interviewDesign,interviewAlternative,estimateWorkload,sizingExercise,interviewStages});
})();

/* Individual drills use synthetic workloads, not measurements from the books.
 * The first ten IDs keep their progress keys. New drills start at number 11. */
(() => {
  'use strict';
  const L=globalThis.DesignLab;
  const add=(id,title,level,topic,users,each,factor,kb,ms,delivery,cap,settings)=>
    L.registerTask(id,title,level,topic,users,each,factor,kb,ms,delivery,cap,{course:true,...settings});
  add('scale','百万用户的首页',1,'扩容与回源',1080000,16,5,1,50,0,85,{
    input:'用户首页请求',output:'返回个人资料',shock:'热数据换代',hit:80,cold:10,
    change:'命中率上限降到 10%。没有缓存时按全量回源测试。',
    need:['负载均衡后由「查询与组装」服务处理。至少两台独立常驻主机或托管实例。移除任一查询主机，仍被选中的路径要可用。','在服务后可加一层缓存。未命中时由持久库按键读取，写入与扫描均为 0%。'],
    primary:'缓存热点',second:'全量回源',
    choice:'把入口、无状态服务与资料库分开。缓存只挡住可复用的资料读取，过期时仍保留数据库容量。',
    discussion:'拿掉缓存，同时增加读库并发，省去一致性维护和一跳等待。比较平时读量和工作集切换时的排队。',
    watch:'按实际秒数折算数据库到达率。命中率从 80% 降到 10% 时，回源压力约为原来的 4.5 倍。',
    sizing:['突发回源','峰值 1,000 RPS 下只有 10% 命中，资料库每秒约接到几次读取？','次/s',900,'1,000 × (1 − 10%)','压力应按未命中量估算，仍要留意不同节点同时过期。'],
    ref:'Amazon · 缓存陷阱与策略',url:'https://aws.amazon.com/builders-library/caching-challenges-and-strategies/'});
  add('throttle','保护限额接口',1,'令牌桶与过载',864000,10,4,1,65,0,68,{
    input:'租户 API 请求',output:'返回受保护的查询',shock:'下游处理变慢',
    change:'第 2 至 5 秒，查询时间翻倍。额外用每秒 2,000 次等间隔流量单测 1 秒准入。',
    need:['第一个组件必须是唯一的限流器，整组每秒放行 500 次。可用固定秒窗，或容量 25 至 100 的令牌桶。','查询端执行「查询与组装」。额外准入探针须放行 500 至 600 次，其余在限流器拒绝。正常三种场景仍要满足成功率。'],
    primary:'令牌桶',second:'固定秒窗',
    choice:'用 60 个初始令牌吸收短突发。消耗速度超过补充速度后，限流发生在昂贵查询之前。',
    discussion:'固定秒窗容易解释，单秒内的额度集中在秒末消耗时，下一秒开始能立即再花一整份。单秒探针检测不了跨界双突发。',
    watch:'设想 0.99 秒和 1.01 秒分别收到一批请求。比较固定边界和连续补充的差异，再考虑重试退避。',
    sizing:['满桶出发','令牌桶容量 60，每秒补 500 枚，开始时已满。持续有请求，100 ms 内可用令牌的理论上界是多少？','枚',110,'60 + 500 × 0.1','边界时刻是否收到最后一笔请求会影响实测。'],exact:true,
    ref:'Envoy · 本地限流',url:'https://www.envoyproxy.io/docs/envoy/latest/configuration/http/http_filters/local_rate_limit_filter'});
  add('partition','扩容时搬多少键',2,'一致性哈希',864000,12,5,1,55,0,95,{
    input:'按商品键查询',output:'合成一份商品结果',shock:'单一热键',
    change:'峰值总量不变，其中 40% 固定打到同一个热键。扩容检查另在无热点时增加权重为 1 的目标，测量样本键迁移率与最忙片占比。',
    need:['用一个一致性哈希组件按键选一路，直接接至少两个等权为 1 的不同持久库，各自点查。每次只读其中一个库。','按键路由后再由给定的「查询与组装」服务返回。新增一片时迁移率须在均匀期望的 0.5 至 1.5 倍内，最忙片至多承担平均值两倍。'],
    primary:'两个分片',second:'三个分片',
    choice:'固定键集，经虚拟节点环选两个分片之一。均匀时先看每片请求数，切换热点后定位最忙分片。',
    discussion:'多一片会降低均匀负载下的单片压力，单个热键仍不能摊薄。实际扩容要处理路由版本、复制和在途写入。',
    watch:'选择路由节点查看新增一片会改变多少键的归属。迁移比例按键计，负载按请求计，两个比例未必相近。',
    sizing:['理想搬迁量','原有三个等容量分片，加入同容量的第四片。分布均匀且只搬必须的键，1,200 万个键预计迁移多少万个？','万个',300,'1,200 ÷ (3 + 1)','理想情况下只搬给新节点的那一份。'],
    ref:'Amazon Dynamo · 键分区与复制',url:'https://www.cs.cornell.edu/courses/cs5414/2017fa/papers/dynamo.pdf'});
  add('kv','键值存储的写入确认',2,'副本与可用性',432000,12,5,1,65,0,195,{
    input:'写入一个键值',output:'多数副本确认',shock:'一个数据节点离线',
    change:'第 2 至 5 秒，写入端一个实例停机。未重放已在故障节点上中断的请求。',
    need:['经网关或服务「查询与组装」解析键，再向给定存储写入，写入比例 100%。','用 Cassandra 三副本 QUORUM 写，或 MongoDB 三个投票数据节点 majority 写。三个实例分散在三台主机，确认往返至少 2 ms。'],
    primary:'Cassandra',second:'MongoDB',
    choice:'按单数据中心三副本部署，写请求需两份确认。再失去一个副本时必须重新面对可用性和确认强度的取舍。',
    discussion:'换成有主节点的副本集，多数确认仍需两份。本实验没有模拟选主时间、冲突修复和分区容忍的全部语义。',
    watch:'尝试把写确认提高到 ALL。先看结构检查的反馈，再到普通模拟手动故障，观察存活数和写失败率。',
    sizing:['读写交集','复制因子 3，写确认数为 2。若要求读写集合必有交集，读至少要几份？','份',2,'3 − 2 + 1','交集是必要的推理步骤，不能排除并发更新或过期版本。'],exact:true,
    ref:'Apache Cassandra · 复制策略和确认级别',url:'https://cassandra.apache.org/doc/latest/cassandra/architecture/dynamo.html'});
  add('ids','批量分配订单 ID',1,'位数与时钟',864000,20,5,0.25,25,0,42,{
    input:'批量申请编号',output:'返回一批 128 个 ID',shock:'一个发号点离线',
    change:'第 2 至 5 秒发号端停掉一个实例。用毫秒级序列上限检查批次，超额不等待。',
    need:['先经网关或「查询与组装」服务。使用 Snowflake 发号器，每次分配 128 个 ID。','至少两个实例，分散到独立主机。保留 41 位毫秒时间，剩余位数必须容纳所有机器号和单批序号。'],
    primary:'大序列空间',second:'多发号节点',
    choice:'每台使用 12 位序列，给一毫秒内的多批申请留空间。独立的机器号要由外部分配并防止旧进程复用。',
    discussion:'多一台发号实例再缩短序列，留给机器号的空间更大。短时间请求偏向同一台时，批次仍会耗尽单点序列。',
    watch:'关注一毫秒能分配几批。演练停机能验证剩余容量，不能证明回拨后无重复 ID。',
    sizing:['单毫秒容量','某发号节点有 12 位序列，每次必须完整发出 128 个编号。同一毫秒最多几批？','批',32,'2¹² ÷ 128','留意序号从零开始，整批不可跨到另一个机器号。'],exact:true,
    ref:'Snowflake · 编号组成',url:'https://github.com/bwmarrin/snowflake'});
  add('crawler','公开文档抓取与归档',2,'抓取调度与解耦',86400,20,4,2,65,1600,425,{
    source:'event',actors:'授权文档源',input:'许可范围内的 URL',output:'归档一份页面',shock:'来源响应变慢',
    change:'第 2 至 5 秒，「抓取与解析」耗时增至三倍。只模拟已获许可的调度任务，不访问外部站点。',
    need:['先由「按事件去重」处理调度项。再交给一层队列，入队即返回。练习输入均为首次访问。','消费端执行「抓取与解析」，将至少 32 KiB 的页面写入对象存储。是否遵守各来源约定另行讨论。'],
    primary:'托管队列',second:'自建任务队列',
    choice:'调度层保留 URL 版本，队列缓冲慢源任务。用独立处理槽抓取解析，归档成功才确认。',
    discussion:'自建队列可调预取与消费者，但要照管磁盘和副本。按来源限速和遵守 robots 约定要独立实现。',
    watch:'总输入按任务数计。观察抓取后字节数、共享消费槽与积压。按来源隔离和公平调度留作口述。',
    sizing:['归档带宽','每秒 80 个授权页面，每个抓取结果 32 KiB，压缩前每秒新增多少 MiB？','MiB/s',2.5,'80 × 32 ÷ 1,024','任务信封很小，不代表归档流量也小。'],
    ref:'RFC 9309 · Robots Exclusion Protocol',url:'https://www.rfc-editor.org/rfc/rfc9309.html'});
  add('vod','视频上传与转码',3,'点播制作链路',86400,6,4,512,110,2200,1450,{
    input:'原始视频片段',output:'原片与播放分片落盘',shock:'编码器变慢',
    change:'第 2 至 5 秒编码耗时增至两倍。配套「视频分片分发」训练播放器读取路径。',
    need:['先完整写入给定的原片对象存储，再经一层队列入队即返回。为计入编码读量，练习让队列携带整个 512 KiB 片段。','消费者用「媒体转码」生成至少 128 KiB 的单一清晰度分片，再写入给定的成品存储。'],
    primary:'托管上传',second:'自建原片层',
    choice:'两个存储端点分开保留原片与成品，缓冲编码任务。用户看到上传成功时还不能承诺已经可播。',
    discussion:'把原片层换为自建纠删存储，比较入库时间和磁盘开销。生产队列常只传对象引用，编码器需要另读源文件。',
    watch:'观察编码变慢后队列未确认条数、交付 P95 和两段数据大小。发布播放清单前还要核实所有必需分片就绪。',
    sizing:['编码并发','每秒 24 个片段，持续慢速时每片占槽 500 ms。忽略额外开销，理论上至少需要多少编码槽？','个',12,'24 × 0.5','这是满负荷下界，实际要留排队余量。'],exact:true,
    ref:'AWS · 点播制作与分发',url:'https://docs.aws.amazon.com/solutions/latest/video-on-demand-on-aws/architecture-overview.html'});
  add('drive','多端文件同步',2,'版本发布与冲突',216000,12,4,128,120,0,315,{
    input:'一个增量文件块',output:'新版本元数据提交',shock:'块存储变慢',
    change:'第 2 至 5 秒对象写入成本变成三倍。版本发布必须等到块写入完成。',
    need:['先执行「校验文件版本」，再写一个对象存储，最后将新版本写到给定的元数据库。','元数据库用一个 MySQL 或 PostgreSQL 写入实例，写入 100%，同步提交。模型保守地把块大小计入后续链路。'],
    primary:'块存储托管',second:'自建纠删组',
    choice:'先保存不可变文件块，随后发布引用它的版本。最后一步失败只会留下未被引用的块，可单独回收。',
    discussion:'自建存储能控制盘组与冗余，同时要承担容量和修复成本。两者都需要元数据提交时再次核对基版本。',
    watch:'盯住块存储等待时间和元数据库的提交次序。让两台设备离线修改同一版本，说明冲突副本由谁生成。',
    sizing:['增量同步','每天发生 259.2 万次同步，每次仅上传 128 KiB，忽略元数据和冗余。每天新增多少 GiB？','GiB/天',2592000*128/1048576,'2,592,000 × 128 ÷ 1,024²','保留历史版本时需要再乘以保留天数，并扣除实际可复用的块。'],
    ref:'Dropbox · 重写同步引擎',url:'https://dropbox.tech/infrastructure/rewriting-the-heart-of-our-sync-engine'});
  add('places','附近的营业门店',1,'地理半径检索',864000,10,5,1,50,0,65,{
    input:'附近门店请求',output:'半径内的地点候选',shock:'市中心高密度',
    change:'场景固定搜索半径 1 km、100 万个地点。平时每平方公里 100 个，高峰扰动时升到 1,200 个。',
    need:['经 API 网关或「查询与组装」服务解析经纬度，使用 PostGIS 返回半径内候选。','课堂模型限定地点数、半径和密度，单个候选核验至少 1 μs。营业状态与距离精度留作追问。'],
    primary:'网关直查',second:'服务预处理',
    choice:'GiST 先缩小候选，逐一核验距离。集中在城市中心的查询会产生远高于全城平均的候选数。',
    discussion:'改由应用层预处理筛选条件，便于统一营业规则。查询层增加的等待和资源是否值得，取决于规则复杂度。',
    watch:'切换到遍历所有位置，对照 CPU 成本和队列，再根据选择率考虑索引。模型没有执行真实 SQL。',
    sizing:['粗筛候选量','局部密度为每平方公里 1,200 个，半径 1 km。按外接正方形粗筛要精查多少个地点？','个',4800,'(2 × 1)² × 1,200','外接方形比圆形多出四角，需要再验距。'],
    ref:'PostGIS · 索引与精确过滤',url:'https://postgis.net/workshops/postgis-intro/indexing.html'});
  add('nearby','附近好友的位置更新',2,'实时性与隐私',432000,20,4,0.5,70,0,115,{
    input:'在线好友位置更新',output:'仅交付可见位置',shock:'连接节点失效',
    change:'第 2 至 5 秒每个 WebSocket 入口有一个实例离线。查询半径固定 1 km，密度固定每平方公里 300 个位置。',
    need:['每条更新需经过 WebSocket 和一次 PostGIS 邻域检索。接入层至少两个常驻实例并跨主机。','候选最后交给「可见性与时效检查」，禁止整页命中绕开授权。模拟器不持有真实位置或权限数据。'],
    primary:'先查范围',second:'入口增加鉴权',
    choice:'双实例接收位置，先选附近候选，再按好友权限和过期时间过滤。仅返回仍可见的结果。',
    discussion:'接入后先验证身份可挡住无效请求，但合法用户也会多一次等待。对象级权限仍要在交付前核对。',
    watch:'检查失去一个入口后剩余容量。真实系统还要测设备重连、撤销授权和乱序坐标。',
    sizing:['过期前的位置','设备每 5 秒上报一次，保留最近 60 秒的明细。稳定状态下 4 万台设备约保留多少条记录？','条',480000,'40,000 × 60 ÷ 5','只存最后一条可以降低存储，但不能据此重建完整轨迹。'],
    ref:'Android · 前台和后台位置权限',url:'https://developer.android.com/develop/sensors-and-location/location/permissions'});
  add('maps','导航与到达时间矩阵',2,'路网与矩阵查询',432000,10,5,1,90,0,115,{
    input:'一组司机位置',output:'返回道路耗时矩阵',shock:'派单范围扩大',
    change:'每次从 4 个出发点到 8 个目的地。扰动时改为 16 × 32，追加每对地点至少按 30 μs 计。',
    need:['由 API 网关或「查询与组装」验证坐标，使用 OSRM 返回路网时间矩阵。','至少预留 512 MiB 路网数据。输入规模由评审固定。不可用直线距离绕过道路搜索。'],
    primary:'一个路网进程',second:'分摊查询',
    choice:'复用一份预处理路网，多槽服务矩阵请求。计算和结果内存都随矩阵增大。',
    discussion:'用两份独立路网分担请求，减小单点影响，代价是重复驻留并需要协调地图版本。',
    watch:'比较单对路线成本和矩阵增加的成本。若某些路段不可达，要说明如何表达缺失时间。',
    sizing:['返回矩阵下界','一次计算 16 个出发点到 32 个目的地。每个耗时占 8 B，数值部分一共多少 KiB？','KiB',4,'16 × 32 × 8 ÷ 1,024','实际返回还包含坐标、状态和序列化额外开销。'],
    ref:'OSRM · Table 服务',url:'https://project-osrm.org/docs/v5.24.0/api/#table-service'});
  add('mq','分布式队列的确认',3,'复制与故障恢复',864000,10,5,1,60,1000,140,{
    source:'event',input:'异步工作项',output:'消费端执行回执',shock:'一台消息节点离线',
    change:'第 2 至 5 秒有一个消息实例离线。确认往返至少 2 ms，考察发布和消费两条路径。',
    need:['一层队列，开启入队即返回。三个实例分布在三台主机上。选 Kafka 时 RF 3、acks=all、最少两个 ISR，或使用三成员 RabbitMQ 仲裁队列。','消费端执行「事件转换」，每条只确认一次。应用去重和日志恢复另行设计。'],
    primary:'复制日志',second:'仲裁工作队列',
    choice:'日志保留与消费确认分开。写时等当前同步副本，存活同步副本低于 2 时拒绝写入。',
    discussion:'仲裁队列靠多数派接受任务，确认后可回收占用。需要历史重放时还要考虑额外事件存储。',
    watch:'对照已发布条数与已确认条数。实验将存活副本近似视为同步副本，不模拟选主或追赶过程。',
    sizing:['日志日增量','全天平均每秒写 100 条，每条 1 KiB，复制因子 3，不考虑压缩与清理。合计每天写入多少 GiB？','GiB/天',100*86400*3/1048576,'100 × 86,400 × 3 ÷ 1,024²','副本增加写盘量。接收一条消息不代表所有消费者都处理了它。'],
    ref:'RabbitMQ · 仲裁队列',url:'https://www.rabbitmq.com/docs/quorum-queues'});
  add('metrics','服务监控与告警',2,'标签基数与规则',8640,1000,3,4,50,0,95,{
    source:'event',actors:'采集目标',input:'一批指标样本',output:'完成一次规则评估',shock:'标签组合暴涨',
    change:'每批 100 个样本，活跃序列从 15 万到 150 万。每条至少 3 KiB 内存。按全量 15 秒采一次、至少保留 15 天估算磁盘。模拟入口是单独的抽样负载。',
    need:['经一次 Prometheus 样本写入，再由给定的「评估告警规则」处理，每批评估一次。','把一个时间序列库放到手动配置的服务器上，保留至少 15 天，三种场景保持同样规格。实际定时评估、持续时间和通知分组需另外讨论。'],
    primary:'集中部署',second:'采集与评估分离',
    choice:'给指标库预留足够的内存和磁盘，规则评估与采集同机。将闲置成本与一次故障停两项工作的风险放在一起看。',
    discussion:'把规则执行放到独立主机，降低争用和共同故障的代价，但要计入额外主机与访问开销。模拟用一批触发一次评估近似工作量。',
    watch:'标签数量暴涨时检查常驻内存、预留磁盘和 OOM。真实告警要区分没有样本与观测到零。',
    sizing:['活跃序列内存','150 万条活跃序列，每条占 3 KiB。仅这部分需要多少 GiB？','GiB',1500000*3/1048576,'1,500,000 × 3 ÷ 1,024²','留出 WAL、查询与操作系统空间。3 KiB 是本题给出的测量假设。'],
    ref:'Prometheus · 存储估算',url:'https://prometheus.io/docs/prometheus/latest/storage/'});
  add('aggregate','按窗口汇总广告点击',3,'聚合与交付凭据',864000,20,5,1,65,700,85,{
    source:'event',input:'一个广告位的点击',output:'写入非空窗口计数',shock:'汇总存储变慢',
    change:'第 2 至 5 秒汇总表写入工作变成四倍。按处理时间每 100 ms 聚合一次，每个非空窗口写一条汇总。',
    need:['经一层队列入队即返回。队列后先用「按事件去重」，再用一个 Flink 或 Spark 实例，输出比例 100%，窗口 100 ms，窗口输出设为按窗口计数。','末端用同步提交的 MySQL 或 PostgreSQL，写入 100%。每个非空窗口只提交一次，不得失败后重新分窗。所有输入均为唯一点击，每条必须覆盖一次。真实迟到与去重由口述评审。'],
    primary:'流式计数',second:'微批计数',
    choice:'延长队列确认窗口，允许多条点击同时进入同一处理时间窗口。每笔点击都要等汇总落库才确认。',
    discussion:'使用 Spark 处理相同窗口。比较消息系统的在途上限、CPU 和批次大小。实验只复现时间边界，不代表两个引擎生产实测。',
    watch:'查看流处理到达数与末端写入数。少量消费者若必须等写入才收下一条，窗口内甚至装不满一批。',
    sizing:['连续窗口写入','一个广告位每 100 ms 生成一条非空窗口计数。无重试时，一分钟最多写几条完整窗口？','条',600,'60 × 1,000 ÷ 100','本题只有一个广告位。多键时还要估算每个窗口的不同键数。'],exact:true,
    ref:'Apache Flink · 窗口与触发器',url:'https://nightlies.apache.org/flink/flink-docs-stable/docs/dev/datastream/operators/windows/'});
  add('hotel','抢订最后一间客房',2,'条件更新与热点',216000,10,4,1,90,0,275,{
    input:'预订一间房',output:'库存事务提交',shock:'同一房型抢订',
    change:'写入中命中同一热点的比例从 10% 升至 80%，每次写入额外刷盘至少 1 ms。',
    need:['先由「条件预订」计算入住日期和库存条件，交给唯一的 MySQL 或 PostgreSQL 写入实例，100% 写入、同步提交。','热点比例由评审固定。所有请求都要拿到处理结果，业务拒绝和成功预订需自行区分。'],
    primary:'MySQL 条件更新',second:'PostgreSQL 条件更新',
    choice:'把库存条件和订单落库纳入一笔事务，单写入口按热点串行估算。支付过程放在持锁范围之外。',
    discussion:'相同的教学写入成本下，两种数据库有可能跑出相近结果。面试时进一步解释隔离级别、行版本、重试与过期占位。',
    watch:'在热点被锁住时，增加连接数未必增加吞吐。模拟结果不能证明没有超售，要补充并发更新反例和事务约束。',
    sizing:['热点写入上界','若每次持有同一热点行锁 4 ms 且全部请求访问该行，理论上每秒最多处理多少次？','次/s',250,'1,000 ÷ 4','锁内等待越长，同一库存行能串行完成的请求越少。'],
    ref:'PostgreSQL · 行锁与死锁',url:'https://www.postgresql.org/docs/current/explicit-locking.html'});
  add('mail','跨域邮件投递',2,'下一跳确认与限速',432000,12,5,8,60,1900,170,{
    source:'event',input:'待发送邮件',output:'下一跳接受邮件',shock:'单域集中投递',
    change:'收件域从 8 个集中到 1 个。每实例每域并发上限 10，等待应答至少 25 ms，新连接握手至少 30 ms。',
    need:['使用一层消息队列，入队即返回。交给 SMTP 投递并等待下一跳接受，不以已读为目标。','连接复用最多按每连接 10 封计。域分布由评审固定，拒收、退信与重复投递另作追问。'],
    primary:'复用投递连接',second:'多中继分摊',
    choice:'调整消费预取和 SMTP 连接复用，避免对同一目的域反复握手。观察单域并发限制是否先于工作线程饱和。',
    discussion:'增加一台中继以换取更少的连接复用。模型按各中继独立限额，真实接收方也可能按来源组织统一限速。',
    watch:'区别受理耗时和下一跳确认耗时。永久拒收时应生成退信，不能靠不断重试清空队列。',
    sizing:['单域吞吐','一个目的域、10 个并发槽。每封等待 25 ms、处理 1 ms，每 5 封共用一次 30 ms 握手。每秒理论可投递几封？','封/s',312.5,'10 × 1,000 ÷ (25 + 1 + 30 ÷ 5)','对方的限速还可能进一步降低可用吞吐。'],
    ref:'RFC 5321 · 交付和重试',url:'https://datatracker.ietf.org/doc/html/rfc5321#section-4.5.4.1'});
  add('objects','对象存储的写入路径',3,'分片冗余与发布',86400,12,5,256,160,0,980,{
    input:'上传一个对象块',output:'块就绪并发布清单',shock:'数据盘变慢',
    change:'第 2 至 5 秒对象层本地写入开销加倍。容量按盘数与校验片比例计量。',
    need:['网关或「查询与组装」服务后，每个块只写一个 MinIO 纠删组。可分流到不同组，每组单实例，至少 4 片数据和 2 片校验，校验片不得超过一半。','写完数据才可向唯一 MySQL 或 PostgreSQL 目录提交清单。写入 100%，同步提交。'],
    primary:'四份数据两份校验',second:'八份数据两份校验',
    choice:'小盘组让每组包含四个数据片和两个校验片。只在数据写完后公布清单，可避免读者引用未完成的对象。',
    discussion:'增大盘组，在校验片数不变时减少空间放大。每次修复涉及的盘和故障域也会变化。模拟只估字节，不演算重建时间。',
    watch:'比较两组的写盘字节与 P95。此处用 MinIO 练习公开的纠删布局，不推测 S3 内部盘组。',
    sizing:['物理写入量','4 片数据、2 片校验，忽略对齐与元数据，上传 256 KiB 需要写入多少 KiB？','KiB',384,'256 × 6 ÷ 4','先算数据片数，再把校验片加回去。'],
    ref:'AWS · 对象分段上传与完成',url:'https://docs.aws.amazon.com/AmazonS3/latest/userguide/mpuoverview.html'});
  add('board','实时游戏排行榜',2,'热榜与重复事件',864000,20,5,0.5,45,0,45,{
    source:'event',input:'一场对局的结算',output:'更新全服榜分数',shock:'赛季参与者增多',
    change:'榜单成员从 10 万扩到 500 万。每个成员至少预留 128 B，单步工作按至少 1 μs 计。',
    need:['先执行「按事件去重」，再使用 Redis 有序集合的 ZADD 更新一个全服榜单。','同一榜单只设一个写实例。练习按绝对分数更新，版本顺序和跨榜合并另作追问。'],
    primary:'单组结算器',second:'多实例校验',
    choice:'把可并行的校验工作放在榜单写入之前。单键串行更新分数，按成员覆盖并由业务保证版本单调。',
    discussion:'为去重服务多加一个实例能隔离单点故障，也要维护共享的事件身份表。写榜仍然只有一个串行入口。',
    watch:'看成员增长后的驻留内存，再切到按排名读取，比较前 10 与前一万名的开销。',
    sizing:['榜单内存','500 万个成员，每个平均占 128 B。忽略其他进程，至少需要多少 MiB？','MiB',5000000*128/1048576,'5,000,000 × 128 ÷ 1,024²','单榜驻留量需用真实成员长度和编码采样。'],
    ref:'Redis · 有序集合与排名',url:'https://redis.io/docs/latest/develop/data-types/sorted-sets/'});
  add('charge','支付请求与渠道确认',3,'幂等与外部调用',216000,4,5,2,250,0,980,{
    input:'发起一笔支付',output:'记录渠道返回结果',shock:'渠道响应变慢',
    change:'第 2 至 5 秒「支付调用」处理时间变为三倍。只测试明确得到结果的路径，未决支付另设追问。',
    need:['先用「按事件去重」核对幂等键，再执行唯一一次「支付调用」。渠道结果必须在调用之后提交。','给定账本使用单个 MySQL 或 PostgreSQL 写实例，100% 写入、同步提交。另有配套支付回执题。'],
    primary:'单组渠道客户端',second:'按请求分流',
    choice:'支付请求先绑定操作标识，渠道调用结束后在本地提交结果。一次调用的拓扑不能证明外部幂等。',
    discussion:'去重与分流共用入口主机，降低空闲资源，同时引入共同故障点。两组独立客户端只选一路调用。即便存在多个实例，重试也得复用同一个渠道请求标识。',
    watch:'对照慢渠道期间的在途量和占槽时间。若渠道已扣款而本地提交失败，必须有可查询的未决状态和对账路径。',
    sizing:['慢渠道并发','高峰每秒 50 笔，渠道平均耗时 105 ms。忽略队列，向上取整至少需要多少并发槽？','个',6,'向上取整（50 × 0.105）','这是平均工作量的容量下界，峰值波动还要额外余量。'],exact:true,
    ref:'Stripe · 幂等重试',url:'https://stripe.com/blog/idempotency'});
  add('wallet','账户转账与复式记账',3,'原子提交与对账',432000,6,4,1,115,0,355,{
    input:'一笔同币种转账',output:'借贷分录一起提交',shock:'热门商家收款',
    change:'账本热点写比例从 5% 上升到 75%。每次写入含至少 1 ms 额外刷盘。',
    need:['先执行「按事件去重」，再做「复式记账校验」，最后将借贷两侧作为同一事务提交一次。','给定账本使用单个 MySQL 或 PostgreSQL 写入实例，同步提交，写入比例 100%。不向外部渠道扣款。'],
    primary:'单库转账',second:'分离校验负载',
    choice:'把对称分录放入一个本地事务。应用预检不能替代提交时的余额条件、唯一转账号和借贷平衡检查。',
    discussion:'把校验服务拆成两份独立处理能力，保持账本单写。高峰时分别看 CPU 等待和热点锁，判断哪一层值得扩。',
    watch:'尝试把借方和贷方分成两个并行写入，观察审核为何拒绝。模型只核对提交边界，不验证账本数值守恒。',
    sizing:['分录增长','每天 259.2 万笔内部转账，每笔一借一贷，不计其他费用，每天增加多少万条分录？','万条',518.4,'259.2 × 2','一笔事务可以写两条记录，事务提交次数不等于分录条数。'],
    ref:'Stripe · 资金流与账本核验',url:'https://stripe.com/blog/ledger-stripe-system-for-tracking-and-validating-money-movement'});
  add('exchange','单一交易对的撮合',3,'串行撮合与可重放日志',864000,20,2,0.5,75,0,125,{
    source:'event',input:'限价委托',output:'按序生成撮合结果',shock:'撮合运算变慢',
    change:'第 2 至 5 秒撮合成本翻倍。所有委托属于同一交易对，不能靠增加撮合器分流。',
    need:['用一个 Kafka 分区作为顺序日志，消费者数 1。RF 3、acks=all、最少两个 ISR，三个实例跨机，不提前返回。','给定的「价格时间撮合」处理器固定为一个实例、一个槽。评审不执行真实订单簿或证明严格顺序。'],
    primary:'直接进入日志',second:'先做入口校验',
    choice:'把同一交易对的命令放进同一个分区，顺序驱动单个状态机。回放还需要可重现的时钟、快照和外部副作用控制。',
    discussion:'增加订单校验层，可以提前拒绝格式问题，也引入一次网络跳转。到达顺序的定义要明确放在校验前还是日志追加时。',
    watch:'观察单分区消费窗口和单槽撮合能力。失败后从哪一个偏移恢复，以及迟到撤单如何排序，都要另行说明。',
    sizing:['串行撮合能力','一个撮合器一次只处理一条委托，变慢后每条耗时 1 ms。忽略网络与日志，理论上每秒最多处理多少条？','条/s',1000,'1,000 ÷ 1','单分区和传输确认可能把实际吞吐进一步压低。'],
    ref:'Martin Fowler · LMAX 架构',url:'https://martinfowler.com/articles/lmax.html'});
  for(const q of Object.values(L.interviews))L.examples['study-'+q.id]=[q.title,q.topic+' · '+q.output];
})();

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
    const receipts={expected,cached:q.id==='product'?'goods':'end',singleCharge:q.id==='charge'};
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

/* Seeded, open-loop discrete-event simulation. One root owns one final result
 * regardless of cache hits, fan-out, retries or the number of successful leaves. */
(() => {
  'use strict';
  const L=globalThis.DesignLab;
  const {assert,limits,familyOf,isSource,isBroker,serial,scanIO,pointMs,transfer,dispatchSlots}=L;
  function random(seed,text) {
    for (let k=0;k<text.length;k++) seed=Math.imul(seed^text.charCodeAt(k),16777619);
    return ()=>{
      let z=seed=(seed+0x6D2B79F5)|0;
      z=Math.imul(z^z>>>15,z|1);z^=z+Math.imul(z^z>>>7,z|61);
      return ((z^z>>>14)>>>0)/4294967296;
    };
  }
  // Mean-preserving log-normal service time with user-selected coefficient of variation.
  function jitter(cv,rng) {
    if (!cv) return ()=>1;
    const variance=Math.log1p((cv/100)**2),sigma=Math.sqrt(variance);
    return ()=>Math.exp(sigma*Math.sqrt(-2*Math.log(1-rng()))*Math.cos(2*Math.PI*rng())-variance/2);
  }
  class Calendar {
    heap=[];
    seq=0;
    add(t,fn) {
      const h=this.heap;
      assert(h.length<limits.pending,'同时在途的事件过多，请缩短输入时长或减少扇出。');
      const event={t,fn,index:this.seq++};
      let i=h.length;
      while(i>0) {
        const parent=(i-1)>>1;
        if(h[parent].t<=t) break;
        h[i]=h[parent];i=parent;
      }
      h[i]=event;
    }
    before(a,b) {return a.t===b.t?a.index<b.index:a.t<b.t;}
    pop() {
      const h=this.heap,e=h[0],tail=h.pop();
      if (h.length) {
        let i=0;
        while (i*2+1<h.length) {
          let j=i*2+1;
          if (j+1<h.length&&this.before(h[j+1],h[j])) j++;
          if (this.before(tail,h[j])) break;
          h[i]=h[j];i=j;
        }
        h[i]=tail;
      }
      return e;
    }
  }
  class FIFO {
    q=[];offset=0;
    get size(){return this.q.length-this.offset;}
    push(item){this.q.push(item);}
    take(){
      const first=this.q[this.offset];this.q[this.offset++]=undefined;
      if(this.offset>=512&&2*this.offset>=this.q.length) {this.q=this.q.slice(this.offset);this.offset=0;}
      return first;
    }
  }
  const quantile=(sorted,q)=>sorted.length?sorted[Math.ceil(sorted.length*q)-1]:null;
  function emptySecond() {
    return {sent:0,ok:0,failed:0,open:0,waiting:0,published:0,acked:0,p95:null};
  }
  function simulate(input,options={}) {
    const d=L.validate(input);
    const issues=L.preflight(d);
    assert(!issues.length,issues[0]);
    const g=L.graph(d), f=d.flow, a=L.analyze(d,options.payloadFloor);
    const base=options.rate??a.base;
    const inputCount=a.offered.reduce((v,r)=>v+r,0)*(base/a.base);
    const tooLarge='单轮最多模拟 '+limits.arrivals.toLocaleString('en-US')+' 个入口请求，请缩短输入时长或降低速率。';
    assert(inputCount<=limits.arrivals,tooLarge);
    const timeline=[],latencies=[],current=[],cal=new Calendar();
    const stop=(f.seconds+f.drain)*1000;
    // Keep a bounded sample, independent of the random stream. Timelines
    // annotate the actual events, never schedule work or alter the workload.
    const sampleLimit=options.rate||options.trace===false?0:Math.min(64,Math.floor(3200/f.seconds));
    const samples=Array.from({length:f.seconds},()=>[]);
    let now=0,second=emptySecond(),sent=0,ok=0,failed=0,visits=0,emitted=0,liveCalls=0,lastCall=0,lastSeen=0,openPeak=0;
    const background={enabled:d.nodes.some(n=>n.p.early),published:0,acked:0,failed:0,
      pending:0,peak:0,last:0,totalDelay:0,worstDelay:0,loss:0};
    // Interview runs preserve a single receipt per input even if the queue
    // retries. The contract allows exactly one early handoff per request.
    const contract=options.receipts;
    const delivery=options.deliveryMs||contract?{complete:0,onTime:0,useful:0,withinInput:0,duplicate:0,missing:0}:null;
    const endTimes=[];
    function recordOutput(ticket,id){
      if(!ticket||!contract||!Object.hasOwn(contract.expected,id))return;
      if(Array.isArray(ticket)){for(const member of ticket)recordOutput(member,id);return;}
      const hits=ticket.outputs;
      hits[id]=(hits[id]||0)+1;
      if(hits[id]>contract.expected[id]&&!ticket.duplicate){
        ticket.duplicate=true;delivery.duplicate++;
      }
    }
    function reconcileReceipt(ticket){
      if(!ticket||ticket.counted||ticket.accepted==null||options.deliveryMs&&ticket.delivered==null)return;
      ticket.counted=true;
      if(ticket.duplicate)return;
      if(contract&&Object.keys(contract.expected).some(id=>ticket.outputs[id]!==contract.expected[id])){
        delivery.missing++;return;
      }
      const elapsed=Math.max(ticket.accepted,ticket.delivered??0)-ticket.begin;
      endTimes.push(elapsed);delivery.complete++;
      if(now<1000*f.seconds)delivery.withinInput++;
      if(!options.deliveryMs||elapsed<=options.deliveryMs){
        delivery.onTime++;
        if(ticket.accepted-ticket.begin<=(d.goals||L.goalDefaults).p95)delivery.useful++;
      }
    }
    const at=(t,fn)=>{assert(t>=now,'事件时钟不能倒退');if(t<stop)cal.add(t,fn);};
    const wires=new Map(d.edges.map(e=>[e.id,{e,free:0,count:0,bytes:0,wait:0,transmit:0,peak:0,interrupted:0,frames:new Set()}]));
    const states=new Map(d.nodes.map(n=>{
      const p=n.p;
      return [n.id,{n,p,kind:familyOf(n),links:g.out.get(n.id).map(e=>wires.get(e.id)),
        route:random(f.seed,n.id+'route'),mix:random(f.seed,n.id+'mix'),errors:random(f.seed,n.id+'errors'),
        hotDraw:random(f.seed,n.id+'hot'),
        vary:jitter(p.cv,random(f.seed,n.id+'duration')),active:new Set(),waiting:new FIFO(),
        ready:new FIFO(),acks:new FIFO(),windows:new Set(),pumping:false,dispatching:false,
        depth:0,inflight:0,online:p.copies||0,slowed:false,
        instances:Array.from({length:p.copies||0},()=>({used:0,disk:0})),hotQueue:new FIFO(),lockHolder:null,
        updateTime:0,busyTime:0,possible:0,loadTime:0,slotTime:0,peakUsage:0,secondIn:0,
        rateWindow:-1,accepted:0,arrived:0,served:0,serviceTime:0,waitTime:0,started:0,
        faults:{full:0,down:0,error:0,limit:0,overflow:0,crash:0,oom:0,host:0,files:0,storage:0,quorum:0,quota:0,payload:0,watermark:0,timeout:0},timeline:[],
        hits:0,filtered:0,reads:0,writes:0,scans:0,published:0,acked:0,retried:0,exhausted:0,
        peakWait:0,peakBuffer:0,lastClear:null}];
    }));
    const brokers=[...states.values()].filter(s=>isBroker(s.n));
    const update=s=>{
      const elapsed=now-s.updateTime;
      if(elapsed>0) {
        s.busyTime+=s.active.size*elapsed;
        s.possible+=s.online*s.lanes*elapsed;
        s.updateTime=now;
      }
    };
    const hw=L.hardware(d,a,states,{at,stop,update,time:()=>now,refresh:reconcile,
      backgroundCall:()=>{liveCalls++;return ()=>{liveCalls--;lastCall=now;};},
      light:!!options.rate||!!options.light,pump:()=>{for(const s of brokers)dispatch(s);}});
    function snapshot() {
      hw.snapshot(timeline.length);
      let waiting=0;
      for(const s of states.values()) {
        if (!isSource(s.n)) update(s);
        const usage=s.possible?s.busyTime/s.possible:0;
        s.peakUsage=Math.max(s.peakUsage,usage);
        s.loadTime+=s.busyTime;s.slotTime+=s.possible;
        const backlog=s.waiting.size+s.depth+s.windows.size;
        waiting+=backlog;
        s.timeline.push({in:s.secondIn,q:backlog,usage,active:s.active.size,up:s.online,hosts:s.hostsUp,slow:s.slowed,desired:s.desired});
        s.secondIn=0;s.busyTime=0;s.possible=0;
      }
      current.sort((x,y)=>x-y);
      second.p95=quantile(current,.95);current.length=0;
      second.open=sent-ok-failed;second.waiting=waiting;
      timeline.push(second);second=emptySecond();
    }
    function countIn(s){s.arrived++;s.secondIn++;}
    function observeLink(w,frame,end){
      const waited=Math.max(0,Math.min(end,frame.begin)-frame.sent);
      w.wait+=waited;w.peak=Math.max(w.peak,waited);
    }
    function route(s,kb,done,trace,owner,replica) {
      if (!s.links.length) return done(true);
      let targets=s.links;
      if(s.p.policy==='split') {
        // Distribute competing consumers' work among online subscribers.
        // Ordinary weighted routers retain their configured weights.
        const health=s.t.balance&&s.t.balance!=='weighted';
        if(isBroker(s.n)||health)targets=targets.filter(w=>canReceive(states.get(w.e.to))&&w.e.weight>0);
        if(!targets.length)return done(false);
        if(s.t.balance==='least'){
          const best=Math.min(...targets.map(w=>(w.pending||0)/w.e.weight));
          targets=targets.filter(w=>(w.pending||0)/w.e.weight===best);
        }
        if(s.n.type==='ring'){
          if(!s.keys){
            const links=new Map(targets.map(w=>[w.e.to,w]));
            s.keys=L.distribution(targets.map(w=>w.e),s.t).owners.map(id=>links.get(id));
          }
          const draw=s.route(),hot=s.t.skew/100;
          const i=draw<hot?0:Math.min(s.keys.length-1,Math.floor((draw-hot)*s.keys.length/(1-hot)));
          targets=[s.keys[i]];
        }else{
          const total=targets.reduce((sum,w)=>sum+w.e.weight,0);
          let pick=total*s.route();
          const chosen=targets.find(w=>(pick-=w.e.weight)<0)||targets.find(w=>w.e.weight>0);
          targets=[chosen];
        }
      }
      function send(w,finish) {
        assert(++emitted<=limits.visits,'下游调用过多，请减少调用倍数或缩短时长。');
        assert(++liveCalls+background.pending<=limits.pending,'同时等待结果的调用过多，请减少并发输入、调用倍数或队列长度。');
        const e=w.e,target=states.get(e.to);
        const size=Math.max(options.payloadFloor?.get(e.id)||0,e.kb||(isSource(s.n)?kb:s.p.kb||kb));
        const frame=hw.transmit(s,target,w,size,replica);
        const {wire,preferred}=frame;
        frame.sent=now;
        if(!frame.unavailable){w.frames.add(frame);w.free=frame.begin+wire;}
        w.pending=(w.pending||0)+1;
        w.transmit+=wire;
        w.count++;w.bytes+=size*1024;
        let span;
        if(trace?.spans&&trace.spans.length<48) {
          span={edge:e.id,node:e.to,kb:size,sent:now,startWire:frame.begin,arrival:w.free+e.delay};
          trace.spans.push(span);
        } else if(trace?.spans) trace.clipped=true;
        function settle(result){
          if(span) {span.result=result;span.done=now;}
          w.pending--;liveCalls--;lastCall=now;finish(result);
        }
        frame.interrupt=()=>{
          w.frames.delete(frame);w.interrupted++;
          if(!frame.unavailable&&w.free===frame.begin+wire){
            w.free=now;
            for(const other of w.frames)if(!other.lost)w.free=Math.max(w.free,other.begin+other.wire);
          }
          observeLink(w,frame,now);
          if(span){
            span.arrival=now;span.startWire=Math.min(span.startWire,now);span.fault='network';
          }
          settle(false);
        };
        if(frame.unavailable)return at(now,frame.interrupt);
        at(w.free+e.delay,()=>{
          if(frame.lost)return;
          hw.closeFrame(frame);w.frames.delete(frame);
          observeLink(w,frame,now);
          receive(target,size,settle,trace,span,preferred,w);
        });
      }
      if(targets.length===1&&targets[0].e.calls===1) return send(targets[0],done);
      if (serial(s.n)) {
        let index=0,repeat=0;
        function next(success) {
          if (owner?.cancelled) return;
          if (!success||index===targets.length) return done(success);
          const w=targets[index];
          if (++repeat===w.e.calls) {repeat=0;index++;}
          send(w,next);
        }
        next(true);
      } else {
        let left=targets.reduce((sum,w)=>sum+w.e.calls,0),success=true;
        const join=result=>{success=success&&result;if(--left===0)done(success);};
        for (const w of targets) for(let i=0;i<w.e.calls;i++) send(w,join);
      }
    }
    // A durable queue keeps accepted messages until every required downstream call
    // has returned. The publisher and the consumer have separate capacity limits.
    const canReceive=s=>s.online>0||(!s.stopped&&['lambda','run'].includes(s.cfg.type)&&
      s.instances.some(r=>!r.unfit&&!r.evicted&&!r.m?.blocked));
    function dispatch(s) {
      if(s.dispatching||!s.online||!s.ready.size) return;
      const down=w=>!canReceive(states.get(w.e.to));
      if(s.p.policy==='split'?s.links.every(w=>!w.e.weight||down(w)):s.links.some(down)) return;
      const max=s.delivery;
      s.dispatching=true;
      while (s.ready.size&&s.inflight<max) {
        const msg=s.ready.take();s.inflight++;
        function confirm(success) {
          if(!s.online) {s.acks.push(()=>confirm(success));return;}
          if(!success&&msg.attempt<s.p.retries) {
            msg.attempt++;s.retried++;
            at(now+s.p.backoff,()=>{s.inflight--;s.ready.push(msg);dispatch(s);});
            return;
          }
          s.inflight--;s.depth--;msg.release();
          if(success) {s.acked++;second.acked++;} else s.exhausted++;
          if (!s.depth) s.lastClear=now;
          msg.done(success);
          dispatch(s);
        }
        if(msg.span) {msg.span.release??=now;msg.span.attempts=msg.attempt+1;}
        route(s,msg.kb,confirm,msg.trace,null,msg.replica);
      }
      s.dispatching=false;
    }
    function fail(s,why,done,span) {
      if(span)span.fault=why;
      s.faults[why]++;done(false);
    }
    // A publish confirmation releases only this path's caller. The delivery
    // retains a separate completion and remains visible through the drain.
    function trackDelivery(span,ticket) {
      const start=now,b=background;
      b.published++;b.pending++;b.peak=Math.max(b.peak,b.pending);
      if(span)span.early=true;
      return success=>{
        b.last=now;b.pending--;
        if(span){span.confirmed=now;span.delivered=success;}
        if(success){
          if(ticket){ticket.delivered=now;reconcileReceipt(ticket);}
          b.acked++;b.totalDelay+=now-start;
          b.worstDelay=Math.max(b.worstDelay,now-start);
        } else b.failed++;
      };
    }
    // A processing-time count, per task instance. One downstream call settles
    // every member, including its own delivery deadline and queue receipt.
    function collect(s,job,done,r){
      const end=(Math.floor(now/s.p.windowMs)+1)*s.p.windowMs;
      const pending=s.batches??=new Map(),key=job.replica+'/'+end;
      if(pending.has(key)){pending.get(key).push([job,done]);return;}
      const batch=[[job,done]];
      pending.set(key,batch);
      at(end,()=>{
        pending.delete(key);
        const kept=batch.filter(([item])=>s.windows.delete(item));
        if(!kept.length)return;
        s.summaries=(s.summaries||0)+1;
        s.included=(s.included||0)+kept.length;
        let size=0;
        for(const [item] of kept){
          hw.give(r,item.kb/1024);size=Math.max(size,item.kb);
          if(item.span){item.span.release=now;item.span.action='汇总 '+kept.length+' 条';}
        }
        const trace=kept.find(([item])=>item.trace?.spans)?.[0].trace;
        const group=contract?{...trace,ticket:kept.map(([item])=>item.trace?.ticket)}:trace;
        route(s,size,success=>{for(const [,settle] of kept)settle(success);},group,null,job.replica);
      });
    }
    function forward(s,job,done) {
      const {n,p}=s;
      if(isBroker(n)) {
        if(s.depth>=p.buffer) {hw.releaseDisk(s,job,false);return fail(s,'overflow',done,job.span);}
        const retained=hw.retain(s,job);
        if(retained.error){hw.releaseDisk(s,job,false);return fail(s,retained.error,done,job.span);}
        s.ready.push({kb:job.kb,done:p.early?trackDelivery(job.span,job.trace?.ticket):done,attempt:0,trace:job.trace,span:job.span,
          release:retained.release,replica:job.replica});
        s.depth++;s.published++;second.published++;
        s.peakBuffer=Math.max(s.peakBuffer,s.depth);
        if(p.early)done(true);
        return dispatch(s);
      }
      if (s.kind==='cache') {
        const hit=s.mix()*100<L.hitRate(n,s.t,job.kb);
        if(job.span)job.span.action=hit?'缓存命中':'未命中';
        if(hit){s.hits++;recordOutput(job.trace?.ticket,contract?.cached);return done(true);}
      }
      if (s.kind==='stream'&&s.mix()*100>=p.keep) {
        if(job.span)job.span.action='已过滤';
        s.filtered++;return done(true);
      }
      if (p.windowMs>0) {
        const r=s.instances[job.replica],why=hw.claim(s,r,job.kb/1024);
        if(why)return fail(s,why,done,job.span);
        s.windows.add(job);
        if(s.t.emit==='count')return collect(s,job,done,r);
        return at(Math.ceil(now/p.windowMs)*p.windowMs,()=>{
          if(s.windows.delete(job)) {
            hw.give(r,job.kb/1024);
            if(job.span)job.span.release=now;
            route(s,job.kb,done,job.trace,null,job.replica);
          }
        });
      }
      route(s,job.kb,done,job.trace,s.hold?job:null,job.replica);
    }
    function serviceTime(s,job) {
      const {n,p}=s;
      let work=p.ms,io=0,locked=false;
      job.op=isBroker(n)?'publish':'read';
      const factor=s.slowed?p.slow:1;
      if (s.kind==='db') {
        // Anchor scans and writes at opposite ends. Changing one share only
        // exchanges work with point reads. Hot-key draws never shift this mix.
        const x=s.mix()*100;
        if(x<p.scan) {
          s.scans++;job.op='scan';
          if(job.span)job.span.action='全表扫描';
          if(p.scanMs) work=p.scanMs;
          else io=scanIO(p);
        } else if (x>=100-p.write) {
          work=p.writeMs;s.writes++;job.op='write';
          locked=p.hot>0&&s.hotDraw()*100<p.hot;
          if(job.span)job.span.action=locked?'热点写入':'写入';
        } else {
          s.reads++;work=pointMs(p);
          if(job.span)job.span.action='点查';
        }
      } else if(s.kind==='store')io=job.kb*L.storageRatio(n,s.t)*1000/(1024*p.readMB);
      else if(n.type==='click')io=scanIO(p);
      else if(n.type==='gateway')work+=s.t.authMs;
      else if(p.units)work*=p.units;
      work+=L.extraWork(n,s.t);
      const extra=L.costExtra(n,s.t,job.op);
      job.hot=locked;job.spill=extra.spill;job.extra=extra.wait*factor;
      job.io=(io+extra.io)*factor;job.work=work*s.vary()*factor;
    }

    function release(s,job,pump=true) {
      s.timed?.delete(job);update(s);hw.free(s,job);
      if(s.active.delete(job))s.instances[job.replica].used--;
      if(pump)startWaiting(s);
    }
    function grantLock(s) {
      // A newly granted write can fail its quorum check immediately. The
      // current pump must handle the next waiter, not recurse once per key.
      if(s.granting)return;
      s.granting=true;
      try{
        while(!s.lockHolder&&s.hotQueue.size) {
          const {job,run}=s.hotQueue.take();
          if(!job.cancelled){s.lockHolder=job;run();}
        }
      }finally{s.granting=false;}
    }
    function unlock(s,job) {
      if(s.lockHolder===job){s.lockHolder=null;grantLock(s);}
    }
    function abort(s,job,reason,pump=true) {
      if(job.cancelled||!s.active.has(job))return;
      job.cancelled=true;hw.releaseDisk(s,job,false);
      release(s,job,false);
      if(pump)unlock(s,job);
      fail(s,reason,job.done,job.span);
      if(pump)startWaiting(s);
    }
    // Cloud Run counts queueing and container startup against the timeout.
    // Use one alarm per component. Deadlines have the same FIFO order as
    // arrivals, even when multiple requests arrive simultaneously.
    function arm(s) {
      if(!s.timed?.size||s.alarm)return;
      s.alarm=true;
      at(s.timed.values().next().value.deadline,()=>{
        s.alarm=false;
        for(const job of s.timed){
          if(job.deadline>now)break;
          s.timed.delete(job);
          if(s.active.has(job))abort(s,job,'timeout');
          else if(job.queued){
            assert(s.waiting.take()===job,'等待队列顺序异常');
            job.cancelled=true;hw.unbuffer(job);
            fail(s,'timeout',job.done,job.span);
          }
        }
        arm(s);
      });
    }
    function setDeadline(s,job){
      if(job.cancelled)return;
      (s.timed??=new Set()).add(job);
      job.deadline=now+1000*s.cfg.h.timeout;
      arm(s);
    }
    function start(s,job){
      job.queued=false;
      update(s);
      let replica=-1,minimum=Infinity;
      for(let i=0;i<s.instances.length;i++){
        const r=s.instances[i];
        if(!r.up||r.used>=s.lanes||r.m?.offline||r.evicted)continue;
        const spent=s.n.type==='snowflake'&&r.tick===Math.floor(now)?r.sequence:0;
        const load=r.used+spent;
        if(load<minimum||load===minimum&&i===job.preferred){replica=i;minimum=load;}
      }
      hw.unbuffer(job);
      if(replica<0)return fail(s,'down',job.done,job.span);
      job.replica=replica;s.instances[replica].used++;s.active.add(job);
      // A payment attempt is visible at the external boundary, even when
      // the subsequent commit fails and a queue redelivers the command.
      if(contract?.singleCharge&&s.p.job==='payment')recordOutput(job.trace?.ticket,'_payment');
      if(job.span){job.span.start=now;job.span.replica=replica+1;}
      s.started++;s.waitTime+=now-job.arrival;
      serviceTime(s,job);
      const denied=hw.policy(s,job)||hw.hold(s,job);
      if(denied)return abort(s,job,denied);
      const begin=now;
      function complete(){
        if(job.cancelled)return;
        const confirmation=hw.confirmCopies(s,job,complete);
        if(confirmation==='pending')return;
        if(confirmation)return abort(s,job,confirmation);
        if(job.span)job.span.finished=now;
        unlock(s,job);
        s.served++;s.serviceTime+=now-begin;
        if(s.p.error&&s.errors()*100<s.p.error)return abort(s,job,'error');
        recordOutput(job.trace?.ticket,s.n.id);
        if(!isBroker(s.n))hw.releaseDisk(s,job,true);
        if(s.hold)forward(s,job,result=>{
          if(job.cancelled)return;
          release(s,job);job.done(result);
        });
        else {release(s,job);forward(s,job,job.done);}
      }
      function run(){
        const why=hw.compute(s,job,complete);
        if(why)abort(s,job,why);
      }
      if(job.hot){s.hotQueue.push({job,run});grantLock(s);}
      else run();
      // Lambda timeout applies to the invocation, excluding normal environment initialization.
      if(s.cfg.type==='lambda'&&s.active.has(job))setDeadline(s,job);
    }
    function startWaiting(s) {
      if(s.pumping)return;
      s.pumping=true;
      while(s.waiting.size&&s.active.size<s.online*s.lanes)start(s,s.waiting.take());
      s.pumping=false;
    }
    function receive(s,kb,done,trace,span,preferred,wire) {
      assert(++visits<=limits.visits,'处理次数达到浏览器保护上限，请减少输入。');
      countIn(s);
      if(!canReceive(s))return fail(s,'down',done,span);
      const why=hw.traffic(s,kb)||hw.onDemand(s);
      if(why==='payload')wire.rejectedKB=Math.max(wire.rejectedKB||0,kb);
      if(why)return fail(s,why,done,span);
      if(s.p.limit>0&&s.t.algorithm==='bucket'){
        const credit=Math.min(s.t.burst,(s.credit??s.t.burst)+(now-(s.refilled??now))*s.p.limit/1000);
        s.refilled=now;s.credit=credit;
        if(credit<1-1e-10)return fail(s,'limit',done,span);
        s.credit=Math.max(0,credit-1);
      }else if(s.p.limit>0){
        const sec=Math.floor(now/1000);
        if(s.rateWindow!==sec){s.rateWindow=sec;s.accepted=0;}
        if(s.accepted>=s.p.limit)return fail(s,'limit',done,span);
        s.accepted++;
      }
      const job={kb,done,arrival:now,cancelled:false,trace,span,preferred};
      if(s.active.size<s.online*s.lanes)start(s,job);
      else if(s.waiting.size>=s.p.queue&&!(s.cfg.type==='lambda'&&s.waiting.size<s.desired-s.online))return fail(s,'full',done,span);
      else{
        const refused=hw.waiting(s,job);
        if(refused)return fail(s,refused,done,span);
        job.queued=true;s.waiting.push(job);s.peakWait=Math.max(s.peakWait,s.waiting.size);
      }
      if(s.cfg.type==='run'&&(job.queued||s.active.has(job)))setDeadline(s,job);
    }
    // Reconcile exactly the replicas affected by an outage. Independent
    // instance and host outages can overlap and may recover in either order.
    function reconcile(s,reason) {
      if(reason){
        const cause=reason==='host'?'host':reason==='oom'?'oom':'crash';
        for(const job of [...s.active])if(!s.instances[job.replica].up)abort(s,job,cause,false);
        for(const job of s.windows)if(!s.instances[job.replica].up){
          s.windows.delete(job);hw.give(s.instances[job.replica],job.kb/1024);
          fail(s,cause,job.done,job.span);
        }
        if(s.lockHolder?.cancelled){s.lockHolder=null;grantLock(s);}
        const count=s.waiting.size;
        for(let i=0;i<count;i++){
          const job=s.waiting.take();
          if(!s.online||job.buffered&&!job.buffered.up){
            s.timed?.delete(job);job.queued=false;hw.unbuffer(job);fail(s,cause,job.done,job.span);
          } else s.waiting.push(job);
        }
      }
      if(s.online){
        while(s.acks.size)s.acks.take()();
        startWaiting(s);
      }
    }
    // Faults take effect before arrivals and completions at the same timestamp.
    for(const s of states.values()){
      const p=s.p;
      if(!p.fault||p.fault==='off')continue;
      at(p.at*1000,()=>{
        if(p.fault==='slow'){s.slowed=true;return;}
        s.stopped=p.fault==='all';
        s.downIndex=p.fault==='one'?s.instances.findLastIndex(r=>r.up):-1;
        if(p.fault==='one'&&s.downIndex<0)s.downIndex=0;
        hw.refresh([s],'crash');
      });
      at((p.at+p.down)*1000,()=>{
        s.stopped=false;s.downIndex=-1;s.slowed=false;
        hw.refresh([s],null);
      });
    }
    hw.start();
    function launch(s) {
      const begin=now;
      assert(++sent<=limits.arrivals,tooLarge);
      countIn(s);s.served++;second.sent++;
      openPeak=Math.max(openPeak,sent-ok-failed);
      let trace;
      if(second.sent<=sampleLimit) {
        trace={id:sent,source:s.n.id,begin,spans:[],end:stop,result:null};
        samples[Math.floor(now/1000)].push(trace);
      }
      if(delivery)(trace??={}).ticket={begin,outputs:{}};
      const lead=L.inputDelay(s.n,s.t);
      const send=()=>route(s,L.inputKB(s.n,s.t),success=>{
        if(trace){trace.end=now;trace.result=success;}
        if(success&&trace?.ticket){trace.ticket.accepted=now;reconcileReceipt(trace.ticket);}
        lastSeen=now;
        if(success) {
          ok++;second.ok++;latencies.push(now-begin);current.push(now-begin);
        } else {failed++;second.failed++;}
      },trace);
      if(lead)at(now+lead,send);else send();
    }
    // Arrival streams are independent of all service-time and routing draws.
    // Round each global trace bucket once. Give spare arrivals to the sources
    // with the largest cumulative deficit so tiny rates do not vanish.
    let carry=0;
    const deficit=g.roots.map(()=>0);
    const quotas=a.offered.map(value=>{
      const exact=value*base/a.base+carry;
      const count=Math.floor(exact+1e-9);
      carry=exact-count;
      let spare=count;
      const assigned=g.roots.map((n,i)=>{
        const share=count*n.p.rps/a.base,whole=Math.floor(share);
        deficit[i]+=share-whole;spare-=whole;
        return whole;
      });
      const ranked=g.roots.map((_,i)=>i).sort((x,y)=>deficit[y]-deficit[x]);
      for (let i=0;i<spare;i++) {assigned[ranked[i]]++;deficit[ranked[i]]--;}
      return assigned;
    });
    for (const [sourceIndex,n] of g.roots.entries()) {
      const s=states.get(n.id),rng=random(f.seed,'arrive'+n.id);
      const share=n.p.rps/a.base;
      for (let i=0;i<f.seconds;i++) {
        const r=a.offered[i]*share*base/a.base;
        if(!r) continue;
        const count=quotas[i][sourceIndex];
        at(i*1000,()=>{
          if(options.quotaArrivals){
            // For comparable interview trials keep each second's exact
            // volume, with random arrival times inside the second.
            for(let j=0;j<count;j++)at((i+rng())*1000,()=>launch(s));
          } else if(f.arrival==='fixed') {
            // Stream events instead of filling the calendar a second in advance.
            let index=0;
            const tick=()=>{launch(s);if(++index<count)at(i*1000+(index+.5)*1000/count,tick);};
            if(count) at(i*1000+500/count,tick);
          } else {
            const schedule=()=>{
              const when=now-1000*Math.log(1-rng())/r;
              if(when<(i+1)*1000) at(when,()=>{launch(s);schedule();});
            };
            schedule();
          }
        });
      }
    }
    let boundary=1000;
    while(cal.heap.length) {
      const event=cal.pop();
      if(event.t>=1000*f.seconds&&sent===ok+failed&&!background.pending&&!liveCalls)break;
      while(boundary<=event.t) {now=boundary;snapshot();boundary+=1000;}
      now=event.t;event.fn();
    }
    // A timed-out caller can leave an independent child executing. Keep
    // observing its machine and the child, without counting a second reply.
    const open=sent-ok-failed;
    const observedMs=Math.max(f.seconds*1000,(open||background.pending||liveCalls)?stop:lastSeen,
      background.last,lastCall);
    while(boundary<=f.seconds*1000||(boundary<=stop&&(open||background.pending||liveCalls||
      Math.max(lastSeen,background.last,lastCall)>=boundary-1000))) {
      now=boundary;snapshot();boundary+=1000;
    }
    const nodes={};
    for (const [id,s] of states) {
      const {arrived,served,started,faults,hits,filtered,reads,writes,scans,published,acked,retried,exhausted,
        peakWait,peakBuffer,peakUsage,depth,inflight,lastClear,timeline}=s;
      nodes[id]={arrived,served,started,faults,hits,filtered,reads,writes,scans,published,acked,retried,exhausted,
        dropped:Object.values(faults).reduce((sum,n)=>sum+n,0),peakWait,peakBuffer,peakUsage,depth,inflight,lastClear,timeline,
        meanWait:started?s.waitTime/started:0,meanService:served?s.serviceTime/served:0,usage:s.slotTime?s.loadTime/s.slotTime:0,
        queued:s.waiting.size,windows:s.windows.size,busy:s.active.size,summaries:s.summaries||0,included:s.included||0};
    }
    const links={};
    for(const [id,w] of wires){
      for(const frame of w.frames)observeLink(w,frame,observedMs);
      links[id]={count:w.count,bytes:w.bytes,interrupted:w.interrupted,rejectedKB:w.rejectedKB||0,
        meanWait:w.count?w.wait/w.count:0,peak:w.peak,transmit:w.transmit};
    }
    latencies.sort((x,y)=>x-y);
    const finished=timeline.slice(0,f.seconds).reduce((sum,i)=>sum+i.ok,0);
    assert(open>=0,'入口请求计数不守恒');
    const traces=samples.map(batch=>{
      const ok=batch.filter(t=>t.result===true).sort((x,y)=>(x.end-x.begin)-(y.end-y.begin));
      return Object.fromEntries(Object.entries({slow:ok.at(-1),fast:ok[0],failed:batch.find(t=>t.result===false),
        open:batch.find(t=>t.result===null),scan:batch.find(t=>t.spans.some(v=>v.action==='全表扫描'))}).filter(([,t])=>t));
    });
    assert(background.published===background.acked+background.failed+background.pending,'后台消息计数不守恒');
    if(background.published)background.loss=(background.failed+background.pending)*100/background.published;
    const resources=hw.report(observedMs);
    const deadline=(d.goals||L.goalDefaults).p95;
    const timely=latencies.reduce((v,ms)=>v+(ms<=deadline?1:0),0);
    if(delivery)delivery.p95=quantile(endTimes.sort((a,b)=>a-b),.95);
    return {sent,ok,failed,open,openPeak,finished,timely,deadline,observedMs,throughput:finished/f.seconds,traces,sampleLimit,stop,background,resources,
      ...(options.deliveryMs?{delivery}:{}),...(contract?{receipts:delivery}:{}),
      loss:sent?(failed+open)*100/sent:0,failRate:sent?failed*100/sent:0,
      p50:quantile(latencies,.5),p95:quantile(latencies,.95),p99:quantile(latencies,.99),
      lastSeen,drainMs:open?null:Math.max(0,lastSeen-1000*f.seconds),timeline,nodes,links};
  }
  function sweep(input,settings,report=()=>{}) {
    const d=L.validate(input),{budget,loss,period,repeats=1,slo=0}=settings;
    assert(Number.isFinite(slo)&&slo>=0&&slo<=100,'按时成功比例应在 0 到 100 之间。');
    assert(Number.isInteger(period)&&[1,3,5].includes(repeats),'请使用整数秒和 1、3 或 5 轮复测。');
    for (const [key,value] of Object.entries({budget,loss,period})) {
      const [lo,hi]=L.ranges[key];
      assert(Number.isFinite(value)&&value>=lo&&value<=hi,'压测目标超出范围');
    }
    const issues=L.preflight(d);assert(!issues.length,issues[0]);
    d.goals={...(d.goals||L.goalDefaults),p95:budget};
    d.flow={...d.flow,mode:'steady',seconds:period,drain:Math.min(300,Math.max(5,Math.ceil(budget/1000)+1))};
    for (const n of d.nodes) if(!isSource(n)) n.p.fault='off';
    for (const h of d.hosts||[]) h.down=0;
    const a=L.analyze(d);
    const perRoot=[...a.links.values()].reduce((total,e)=>total+e.ratio,0);
    const maxRate=Math.max(1,Math.floor(Math.min(500000,1250000/Math.max(1,perRoot))/period));
    let high=Math.max(1,Math.min(maxRate,Math.ceil(a.bottleneck.cap*1.25))),low=0;
    const records=[],startSeed=d.flow.seed;
    const seeds=Array.from({length:repeats},(_,i)=>1+(startSeed-1+i)%L.ranges.seed[1]);
    function probe(rate) {
      const over=rate>a.bottleneck.cap+1e-9;
      const runs=seeds.map(seed=>{
        d.flow.seed=seed;
        const {sent,ok,failed,open,p95,timely,throughput,loss:bad,timeline,background}=simulate(d,{rate});
        const onTime=sent?timely*100/sent:0;
        return {seed,sent,failed,open,endOpen:timeline[period-1].open,p95,throughput,loss:bad,onTime,
          backgroundLoss:background.loss,pass:!over&&ok>0&&p95<=budget&&bad<=loss&&background.loss<=loss&&onTime>=slo};
      });
      const sum=k=>runs.reduce((s,r)=>s+r[k],0),max=k=>Math.max(...runs.map(r=>r[k]));
      const pass=runs.every(r=>r.pass);
      const row={rate,sent:sum('sent'),failed:sum('failed'),open:sum('open'),endOpen:max('endOpen'),
        p95:runs.some(r=>r.p95==null)?null:max('p95'),throughput:sum('throughput')/repeats,
        loss:max('loss'),onTime:Math.min(...runs.map(r=>r.onTime)),backgroundLoss:max('backgroundLoss'),over,pass,runs};
      records.push(row);report(row);
      return pass;
    }
    while(probe(high)) {
      low=high;
      if (high===maxRate) break;
      high=Math.min(high*2,maxRate);
    }
    // Finite-duration, bounded search. Noise or non-monotone SLOs can produce
    // isolated passes, so report actual probes and the remaining uncertainty.
    for(let k=0;k<10&&high-low>1;k++) {
      const mid=Math.floor((high+low)/2);
      if(probe(mid)) low=mid;else high=mid;
    }
    if(!low&&high>1) {if(probe(1))low=1;else high=1;}
    return {records,low,high,limited:low===maxRate,maxRate,settings,seeds};
  }
  function execute(op,d,settings,report) {
    if(op==='interview')return L.assessInterview(d,settings.id,report,settings);
    if(op==='sweep')return sweep(d,settings,report);
    if(op==='compare')return L.compare(d,settings,report);
    if(op==='technologies')return L.benchPair(d,settings);
    return simulate(d);
  }
  Object.assign(L,{simulate,sweep,execute});
  if (typeof document!=='undefined') L.workerURL=document.currentScript?.src;
  else if(typeof self!=='undefined'&&self.postMessage) self.onmessage=event=>{
    const {op,design,settings}=event.data;
    try {
      const result=execute(op,design,settings,probe=>self.postMessage({probe}));
      self.postMessage({result});
    } catch(e) {self.postMessage({error:e.message});}
  };
})();

// Each post opens an isolated baseline. Only the stated fields change on the
// second run, so edits elsewhere on the reader's canvas remain in effect.
(() => {
  'use strict';
  const L=globalThis.DesignLab;
  function noteExercise(key) {
    if(!L.own(L.catalog,key))return null;
    let d=L.example('empty');
    const steady=seconds=>Object.assign(d.flow,{mode:'steady',arrival:'fixed',seconds,drain:15,seed:42});
    function part(type,p={},tune={},name=''){
      const n=L.makeNode('n'+(d.nodes.length+1),type,d.nodes.length*236,0,name,p);
      if(p.job&&!p.data)n.p.data=L.jobs[p.job][2];
      if(Object.keys(tune).length)n.tune=tune;
      d.nodes.push(n);return n;
    }
    const web=(rps,kb=2,seconds=10,tune={})=>{
      steady(seconds);return part('http',{rps,kb},tune);
    };
    const event=(rps,kb=1,seconds=10,tune={})=>{
      steady(seconds);return part('event',{rps,kb},tune);
    };
    const wire=(u,v,options)=>{
      const e=L.makeEdge('e'+(d.edges.length+1),u.id,v.id,options);
      d.edges.push(e);return e;
    };
    const chain=(...path)=>path.slice(1).map((v,i)=>wire(path[i],v));
    function place(n,opts={},name='',kind='server'){
      const id='h'+((d.hosts?.length||0)+1);
      const h=L.host(id,kind,name||L.catalog[n.type].title+' 主机',opts);
      (d.hosts??=[]).push(h);(n.on??=[]).push(id);return h;
    }
    const changes=[];
    const modify=(obj,values,group='p')=>changes.push({id:obj.id,group,values,type:obj.type||obj.kind});
    const tune=(n,values)=>modify(n,values,'tune');
    const focus=()=>d.nodes.find(n=>n.type===key);
    const lesson=(question,action)=>{
      d.name=L.catalog[key].title+' · 笔记实验';
      return {design:L.validate(d),target:focus().id,note:key,question,action,changes};
    };
    const worker=(lanes,ms)=>part('worker',{copies:1,lanes,ms,cv:0});
    const broker=(type,p={},t={})=>part(type,{early:true,cv:0,...p},t);
    const db=(type='mysql',p={},t={})=>part(type,{write:0,scan:0,cv:0,...p},t);
    const use=id=>{d=L.interviewDesign(id,true);};
    let a,b,c,h;
    switch(key){
      case 'http':
        wire(web(1000,2,10,{header:1,handshake:30}),part('service',{job:'order',ms:6,cv:0}),{mbps:32});
        tune(focus(),{reuse:'fresh'});
        return lesson('同样的业务每次重新建连，在途请求和尾延迟会怎样变化？','每次重建连接');
      case 'event':
        chain(event(9600,.75,10,{meta:.5}),b=part('service',{job:'convert',ms:.2,cv:0}));
        tune(focus(),{records:16});modify(focus(),{rps:600});modify(b,{ms:1.7});
        return lesson('保持每秒 9,600 条事件。每包 16 条后，调用和传输量有何不同？','改为每包 16 条');
      case 'iot':
        chain(part('iot',{rps:1200}),a=part('service',{copies:1,lanes:3,ms:1,cv:0,queue:70000}));
        Object.assign(d.flow,{seconds:65,arrival:'fixed',factor:6,begin:10,length:15});
        modify(a,{queue:1000});
        return lesson('补传时的最大积压是多少？等待空间变小后，有多少输入被拒绝？','仅允许排队 1,000 条');
      case 'lb':
        chain(web(1080,2,20),a=part('lb',{lanes:1024,cv:0},{clients:4096}));
        b=part('service',{copies:1,lanes:8,ms:10,cv:0,queue:700},{},'后端 A');
        c=part('service',{copies:1,lanes:8,ms:20,cv:0,queue:700},{},'后端 B');
        b.y=-106;c.x=b.x;c.y=106;
        modify(wire(a,b),{weight:2},'edge');wire(a,c);place(a);
        return lesson('慢后端的队列是否已满？把权重分配给更快的 A，再检查拒绝数。','A 的权重改成 2');
      case 'gateway':
        chain(web(1500,2,10,{header:1}),a=part('gateway',{cv:0}),part('service'));place(a);
        tune(a,{authMs:2});
        return lesson('每次多两毫秒鉴权，一台四核网关能否继续接住每秒 1,500 次请求？','鉴权增加 2 ms');
      case 'socket':
        chain(event(100,4,5),a=part('socket',{}, {socketKB:64}),part('service'));
        place(a,{cores:2,ram:8192,files:65536});tune(a,{idle:50000});
        return lesson('消息速率不变，多出五万条空闲连接会占用多少内存和文件描述符？','加五万条常驻连接');
      case 'service':
        chain(web(900),a=part('service',{copies:1,hold:true,lanes:64,ms:3,cv:0},{pool:24},'首页服务'),
          b=part('service',{copies:1,lanes:64,ms:30,cv:0},{},'候选读取')).forEach(e=>e.delay=0);
        place(a,{cores:4},'首页主机');place(b,{cores:32},'候选主机');modify(a,{hold:false});
        return lesson('在等待下游时释放并发槽，连接池约束和积压有何变化？','关闭等待占槽');
      case 'worker':
        chain(event(100,1,20),broker('rabbit'),a=worker(8,50));modify(a,{fault:'all',at:3,down:3});
        return lesson('工人停机三秒，持续输入的情况下多久能清掉积压？','第 3 秒起停机 3 秒');
      case 'lambda':
        chain(event(20,1,5),a=part('lambda',{ms:100,cv:0}),part('s3',{ms:8,cv:0},{action:'put'}));
        Object.assign(d.flow,{mode:'trace',trace:[0,0,20,20,0]});
        h=place(a,{min:0,max:8,podRAM:1769,boot:50},'函数环境','lambda');
        modify(h,{boot:400},'host');
        return lesson('从零启动遇上短促的高峰，谁会等到热实例，谁会被拒绝？','启动改为 400 ms');
      case 'redis':
        chain(web(20000),part('service',{ms:.2,cv:0}),a=part('redis',{hit:99,ms:.02,cv:0},{dataset:1000,quota:1000}),
          db('mysql',{lanes:1,ms:2.5}));
        modify(a,{hit:95});
        return lesson('命中率少四个百分点，回源量和数据库拒绝数会增加多少？','命中率降到 95%');
      case 'memcached':
        chain(web(40,2,30),part('service'),a=part('memcached',{hit:90,kb:512},{dataset:64,quota:64}),db());
        modify(a,{kb:1200});
        return lesson('让单条记录超过缓存条目上限，再看有效命中和回源流量。','条目改为 1,200 KiB');
      case 'cdn':
        chain(web(20000),a=part('cdn',{hit:98}),part('s3'));tune(a,{bypass:5});
        return lesson('保留名义命中率，让少量请求绕过缓存，检查源站每秒承受多少调用。','5% 绕过缓存');
      case 'mysql':
        chain(web(250),part('service'),a=db('mysql',{writeMs:5,rows:1000000,readMB:250},{activeMB:512,bufferMB:128}));
        modify(a,{scan:1});
        return lesson('混入少量全表扫描，观察读盘量、等待和未完成请求。','1% 全表扫描');
      case 'postgres':
        chain(web(10),part('service'),a=db('postgres',{scan:100,rows:10000},{sortMB:20,workMB:4}));
        tune(a,{workMB:20});
        return lesson('让排序留在内存，比较处理时间和每个活动查询占用的空间。','排序预算改为 20 MiB');
      case 'objectdb':
        chain(web(60),part('service'),a=db('objectdb',{ms:2,refs:12,identityHit:75}));
        modify(a,{identityHit:25});
        return lesson('同样加载十二个引用，上下文中的对象复用减少后要多读几次？','命中率降到 25%');
      case 'mongo':case 'cassandra':
        chain(web(60),a=db(key,{copies:3,write:100},{voters:3,replicaMs:1,...(key==='cassandra'?{writeCL:'all'}:{})}));
        h=place(a,{units:2,at:2,down:2,victim:1},'A 组');place(a,{},'B 组');
        if(key==='mongo'){
          modify(h,{victim:0},'host');
          return lesson('一个节点离线后多数仍在。若 A 组整组同时离线，写入还会成功吗？','同时停掉 A 组两台');
        }
        tune(a,{writeCL:'majority'});
        return lesson('三个副本只剩两个可用时，ALL 和 QUORUM 的写入各能完成多少？','改为 QUORUM');
      case 'dynamo':
        chain(web(2400),a=db('dynamo',{},{consistency:'strong',itemKB:4}));tune(a,{itemKB:5});
        return lesson('强一致读取跨过计费粒度后，为什么同一个热分区无法继续接收全部点查？','项目增至 5 KiB');
      case 'sqlite':
        d=L.example('sqlite');modify(focus(),{scan:.1});
        return lesson('固定实测操作均值，对比 1% 和 0.1% 扫描在尖峰期间的等待。','扫描降至 0.1%');
      case 'kafka':
        chain(event(240),a=broker(key,{copies:3,partitions:2,consumers:6},{voters:3,minISR:2,acks:'all'}),worker(8,10));
        modify(a,{partitions:4});
        return lesson('消费者已经有六个。增加分区后，停发时还有多少消息没有确认？','扩到 4 个分区');
      case 'rabbit':
        chain(event(120),a=broker(key,{copies:3,consumers:1,prefetch:1},{queueType:'quorum'}),worker(4,20));
        modify(a,{prefetch:4});
        return lesson('一个消费者每次只能拿一条，四个处理槽能用满吗？','预取改为 4 条');
      case 'sqs':
        chain(event(100),a=broker(key,{consumers:4,prefetch:4},{mode:'fifo',groups:1}),worker(8,50));
        tune(a,{groups:8});
        return lesson('按组串行的任务能否在等待截止前确认？增加独立消息组再检查。','活跃组增至 8 个');
      case 'pubsub':
        chain(event(300,4),a=broker(key),worker(8,1));tune(a,{ordered:1});
        return lesson('所有消息改用同一个有序键，先碰到发布配额还是消费上限？','使用单个有序键');
      case 'flink':
        chain(event(500,1,5),broker('rabbit',{consumers:16,prefetch:20}),part('service',{job:'dedup',ms:1,cv:0}),
          a=part('flink',{keep:100,windowMs:100,cv:0},{emit:'count'}),db('mysql',{write:100,writeMs:2}));
        tune(a,{emit:'each'});
        return lesson('五秒输入会落入几个窗口？比较窗口计数和逐条转发的末端写入次数。','改成逐条转发');
      case 'spark':
        chain(event(200,1,5),a=part('spark',{keep:100,windowMs:100,cv:0}),db('postgres',{write:100,writeMs:2}));
        tune(a,{emit:'count'});
        return lesson('同样的输入与窗口，比较逐条转发和窗口计数的末端写入压力。','改为窗口计数');
      case 's3':
        wire(web(40,6144),a=part('s3',{readMB:250,ms:8,cv:0},{action:'put'}),{mbps:10000});
        tune(a,{quota:30});
        return lesson('大块上传时，先把客户端请求预算调低，再把上限与传输带宽分开核对。','每秒只允许 30 次');
      case 'minio':
        chain(web(80,1024),a=part('minio',{readMB:120,ms:8,cv:0},{drives:16,parity:4,action:'put'}));
        place(a,{diskMB:120});tune(a,{parity:8});
        return lesson('保留十六块盘，用更多校验片以后，物理写入量和等待增加多少？','改为 8 个校验片');
      case 'limiter':
        wire(web(2000,1,1),a=part(key,{limit:500,cv:0},{burst:60}),{delay:0,mbps:1000000});
        tune(a,{algorithm:'fixed'});
        return lesson('一秒内的两千次调用，满令牌桶和固定秒窗各放行几次？','改为固定秒窗');
      case 'snowflake':
        wire(web(2000,1,1),a=part(key,{cv:0},{bits:7,batch:128}),{delay:0});
        modify(a,{copies:4});
        return lesson('七个序列位、每次整批申请 128 个。独立发号节点能否挽回配额拒绝？','增加到 4 个实例');
      case 'ring':
        use('partition');tune(focus(),{routing:'modulo'});
        return lesson('在节点的「参数推算」对照扩容前后换归属的键数与最忙分片的份额。','改成取余分片');
      case 'smtp':
        use('mail');tune(focus(),{domains:1});
        return lesson('八个收件域集中到一个，前台延迟和后台最慢确认会一起变化吗？','集中到一个域');
      case 'postgis':
        use('places');tune(focus(),{density:1200});
        return lesson('保持搜索半径不变，比较郊区和商圈的精查量与尾延迟。','每平方公里 1,200 家');
      case 'osrm':
        use('maps');tune(focus(),{origins:16,destinations:32});
        return lesson('两个方向的候选数各翻两番，每秒的矩阵请求量没变，计算量变了多少？','改为 16 × 32');
      case 'prometheus':
        use('metrics');tune(focus(),{series:1500000});
        return lesson('标签组合增加十倍，检查监控主机的内存、存储和入口吞吐。','增到 150 万条序列');
      case 'zset':
        use('board');tune(focus(),{members:5000000});
        return lesson('赛季扩大到五百万人，单榜写入时间和常驻内存是否等比例增长？','增到 500 万名玩家');
      case 'elastic':case 'vector':case 'click':
        // Keep the fixed-input node IDs. Sampled service times depend on them.
        d=L.reference(key);steady(10);d.flow.drain=5;
        d.nodes[0].p.rps=key==='click'?10:100;
        a=focus();place(a,{ram:key==='vector'?3072:8192,reserve:key==='vector'?512:0});
        if(key==='elastic'){
          tune(a,{shards:8});
          return lesson('保持单片耗时不变，对比四核主机上的 CPU 占用和未完成请求。','每次查询 8 个分片');
        }
        if(key==='vector'){
          a.tune={vectors:1000000};tune(a,{precision:'int8'});
          return lesson('一百万条向量能否驻留在这台主机上？量化前后分别核对内存与磁盘。','改用 Int8');
        }
        modify(a,{rows:1000000});
        return lesson('保持投影列不变，扫描量增大十倍后能否按时读完？','每次扫描一百万行');
    }
  }

  function noteFields(d,change,edit){
    const {group,id,type}=change;
    if(group==='edge')return d.edges.find(e=>e.id===id);
    if(group==='host')return d.hosts?.find(h=>h.id===id&&h.kind===type);
    const n=d.nodes.find(n=>n.id===id&&n.type===type);
    if(!n)return;
    if(group==='p')return n.p;
    return edit?(n.tune??={}):L.tune(n);
  }
  function noteCompatible(d,exercise){
    const byId=new Map(d.nodes.map(n=>[n.id,n]));
    const original=exercise.design;
    // New and unrelated inputs are fine. The original path and the target
    // of an edge/host intervention still need to represent the same work.
    if(original.nodes.some(n=>byId.get(n.id)?.type!==n.type))return false;
    if(original.edges.some(e=>!d.edges.some(w=>w.from===e.from&&w.to===e.to)))return false;
    const focus=byId.get(exercise.target);
    if(focus.type==='ring'||focus.type==='lb'){
      if(focus.p.policy!=='split'||!d.edges.some(e=>e.from===focus.id&&e.weight>0))return false;
    }
    return exercise.changes.every(c=>{
      if(c.group==='host'&&!focus.on?.includes(c.id))return false;
      const obj=noteFields(d,c,false);
      if(!obj)return false;
      if(c.group==='edge'){
        const old=original.edges.find(w=>w.id===c.id);
        return obj.from===old.from&&obj.to===old.to;
      }
      return true;
    });
  }
  function noteChanged(d,exercise){
    return noteCompatible(d,exercise)&&exercise.changes.every(c=>{
      const fields=noteFields(d,c,false);
      return fields&&Object.entries(c.values).every(([key,value])=>fields[key]===value);
    });
  }
  function noteVariant(d,exercise){
    const next=L.validate(d);
    L.assert(noteCompatible(next,exercise),'原实验路径或目标已更换，请先还原示例。');
    for(const c of exercise.changes){
      const fields=noteFields(next,c,true);
      L.assert(fields,'原实验组件或主机已更换，请重新打开笔记实验。');
      Object.assign(fields,c.values);
    }
    return L.validate(next);
  }
  // Show the measurement that answers the article's question. In particular
  // a fast queue admission can conceal a much slower downstream delivery.
  function noteMetric(d,r,ex) {
    if(!r||!ex?.note||!noteCompatible(d,ex))return null;
    const n=d.nodes.find(n=>n.id===ex.target&&n.type===ex.note);
    const m=n&&r.nodes[n.id];
    if(!m)return null;
    const t=L.tune(n),out=d.edges.filter(e=>e.from===n.id);
    // Downstream totals may include unrelated producers added by a reader.
    const sent=out.length===1?r.links[out[0].id]?.count:null;
    const child=out.length===1?r.nodes[out[0].to]:null;
    const peak=r.resources.hosts.find(h=>h.members.some(v=>v.id===n.id))?.peak;
    const stat=(label,value,unit='',places=0)=>Number.isFinite(value)?{key:n.type,label,value,unit,places}:null;
    switch(n.type){
      case 'http':case 'lambda':case 'osrm':case 'postgis':
        return stat('入口 P95',r.p95,'ms',2);
      case 'event':return stat('输入信封',r.sent,'包');
      case 'iot':return stat('下游最大排队',child?.peakWait,'条');
      case 'gateway':return stat('主机峰值 CPU',peak?.cpu*100,'%',1);
      case 'socket':return stat('主机内存峰值',peak?.mem,'MiB',1);
      case 'limiter':case 'snowflake':case 'service':return stat('成功请求',r.ok,'次');
      case 'ring':return out.length>1?stat('扩容迁移样本',L.expansion(out,t).moved,'键'):null;
      case 'worker':return stat('后台最高在途',r.background.peak,'条');
      case 'smtp':return r.background.acked?stat('后台最慢确认',r.background.worstDelay,'ms',1):null;
      case 'redis':case 'memcached':case 'cdn':return stat('本段发起回源',sent,'次');
      case 'mysql':case 'sqlite':return stat('数据库最大排队',m.peakWait,'条');
      case 'objectdb':case 'postgres':return m.served?stat('本地平均处理',m.meanService,'ms',2):null;
      case 'lb':case 'mongo':case 'cassandra':case 'dynamo':case 'pubsub':case 's3':
        return stat('入口失败',r.failed,'次');
      case 'sqs':return stat('截止未确认',r.background.pending,'条');
      case 'kafka':case 'rabbit':return stat('停发时等待与未确认',m.timeline[d.flow.seconds-1]?.q,'条');
      case 'flink':case 'spark':return stat('本段发往下游',sent,'次');
      case 'minio':return stat('主机存储峰值',peak?.volume,'MiB',1);
      case 'elastic':case 'click':return stat('截止未完成',r.open,'次');
      case 'vector':case 'zset':return stat('每实例静态内存预算',L.staticMemory(n,t,0),'MiB',1);
      case 'prometheus':return stat('每实例存储预算',L.staticDisk(n,t)/1024,'GiB',1);
      default:return null;
    }
  }
  Object.assign(L,{noteExercise,noteCompatible,noteChanged,noteVariant,noteMetric});
})();
