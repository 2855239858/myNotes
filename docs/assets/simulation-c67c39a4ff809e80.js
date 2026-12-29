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
  add('socket','edge','WebSocket','radio','teal','按消息计费的长连接网关',{ms:0.45,lanes:12},'实时 chat');
  add('service','app','自定义服务','code','violet','编排、查询或自定义业务',{job:'query',copies:2,lanes:10},'service software 业务 API 微服务');
  add('worker','app','后台 Worker','cpu','violet','消费消息，执行后台任务',{job:'convert',lanes:8},'consumer 异步 消费者');
  add('lambda','app','云函数','lambda','orange','有限并发的无状态函数',{job:'convert',lanes:20,cold:2,coldMs:80},'Lambda serverless');
  add('redis','cache','Redis','redis','coral','命中直接返回，未命中回源',{ms:0.15,lanes:4,hit:80},'key value KV');
  add('memcached','cache','Memcached','layers','teal','内存键值缓存',{ms:0.15,lanes:4,hit:75});
  add('cdn','cache','CDN','cloud','blue','边缘命中与分层回源',{ms:1,lanes:64,hit:90},'CloudFront Cloudflare');
  const sql = {ms:1,lanes:6,writeMs:3,write:10,scan:2,rows:50000,rowBytes:512,readMB:512};
  add('mysql','db','MySQL','mysql','blue','关系型 · InnoDB',{...sql},'SQL RDBMS 行锁');
  add('postgres','db','PostgreSQL','postgres','blue','关系型 · 行存储',{...sql},'SQL Postgres PG');
  add('mongo','db','MongoDB','leaf','green','文档型 · 按文档计量',{...sql,rowBytes:2048,scan:1},'document NoSQL');
  add('objectdb','db','ObjectDB','cube','violet','面向对象 · 关联对象加载',{...sql,refs:3,identityHit:60},'object oriented OODB 对象数据库');
  add('cassandra','db','Cassandra','ring','teal','宽列 · 分区键读取',{...sql,scan:0,write:60,lanes:12},'ScyllaDB wide column NoSQL');
  add('dynamo','db','DynamoDB','db','blue','键值 · 按键访问',{...sql,scan:0,lanes:12},'key value KV NoSQL');
  add('sqlite','db','SQLite','db','blue','嵌入式 · 内存库实测样本',
    {...sql,rows:100000,lanes:1,cv:0,write:1,scan:1,hot:100,ms:0.001392,writeMs:0.002148,scanMs:3.335889},'SQL 本地 memory');
  add('kafka','broker','Kafka','kafka','slate','分区日志 · 组内顺序消费',{ms:0.5,lanes:12,partitions:8,consumers:8},'Apache Kafka stream MQ 流');
  add('rabbit','broker','RabbitMQ','rabbit','orange','手动确认与预取窗口',{ms:0.6,lanes:8,consumers:4,prefetch:4},'AMQP MQ 消息');
  add('sqs','broker','Amazon SQS','queue','violet','托管任务队列',{ms:3,lanes:32,consumers:8,prefetch:4},'AWS 简单队列');
  add('pubsub','broker','Pub/Sub','share','blue','主题消息与订阅分发',{ms:2,lanes:32,consumers:8,prefetch:4},'Google 发布订阅');
  add('flink','stream','Apache Flink','stream','pink','逐条转换、过滤与聚合',{ms:0.8,lanes:8,keep:100,windowMs:0,data:'分析事件'},'Flink streaming 消费者');
  add('spark','stream','Spark Streaming','spark','orange','微批处理与输出过滤',{ms:1.2,lanes:16,keep:80,windowMs:100,data:'聚合记录'},'streaming 消费者');
  add('s3','store','Amazon S3','bucket','green','对象读写与共享带宽',{ms:8,lanes:40,readMB:250},'AWS bucket 文件');
  add('minio','store','MinIO','bucket','coral','对象读写与共享带宽',{ms:8,lanes:40,readMB:250},'文件 bucket');
  add('elastic','search','Elasticsearch','search','orange','倒排索引检索',{ms:8,lanes:16,units:1,data:'候选集'},'ES 文本 search');
  add('vector','search','向量检索','dots','violet','向量近邻查询',{ms:12,lanes:12,units:1,data:'近邻结果'},'Qdrant vector');
  add('click','search','ClickHouse','bars','orange','分析查询 · 投影行与列',{ms:2,lanes:10,rows:100000,rowBytes:32,readMB:1024,data:'分析结果'},'OLAP 列存');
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
    if (family==='app') Object.assign(p,{hold:false,ms:jobs[settings.job][1],data:jobs[settings.job][2]});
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
  const dispatchSlots = n => n.type==='kafka'?Math.min(n.p.buffer,n.p.consumers,n.p.partitions):
    Math.min(n.p.buffer,n.p.prefetch===0?n.p.buffer:n.p.prefetch*n.p.consumers);
  const scanIO = p => p.rows*p.rowBytes*1000/(1048576*p.readMB);
  const pointMs = p => p.ms*(1+(p.refs||0)*(1-(p.identityHit||0)/100));
  const scanTime = p => p.scanMs||p.ms+scanIO(p);
  const transfer = (kb,mbps) => 8.192*kb/mbps;
  function cost(n,kb=1) {
    const p=n.p, kind=familyOf(n);
    if (kind==='source') return {ms:0,io:0,lock:0};
    let io=0, lock=0, ms=p.ms;
    if (kind==='db') {
      io=p.scanMs?0:scanIO(p)*p.scan/100;
      ms=(pointMs(p)*(100-p.write-p.scan)+p.writeMs*p.write+scanTime(p)*p.scan)/100;
      lock=p.hot*p.write*p.writeMs/10000;
    } else if (kind==='store'||n.type==='click') {
      io=n.type==='click'?scanIO(p):kb*1000/(1024*p.readMB);
      ms+=io;
    } else if (n.type==='lambda') ms+=p.cold*p.coldMs/100;
    else if (p.units) ms*=p.units;
    return {ms,io,lock};
  }
  const pass = n=>familyOf(n)==='cache'?1-n.p.hit/100:familyOf(n)==='stream'?n.p.keep/100:1;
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
    limit:[0,10000000],cold:[0,100,0.1],coldMs:[0.01,600000,0.01],hit:[0,100,0.1],
    writeMs:[0.001,600000,0.001],write:[0,100,0.01],scan:[0,100,0.01],hot:[0,100,0.1],
    rows:[1,1000000000],rowBytes:[1,1048576],readMB:[0.1,100000,0.1],scanMs:[0,3600000,0.001],
    refs:[0,1000],identityHit:[0,100,0.1],buffer:[1,1000000],retries:[0,10],backoff:[1,60000],
    partitions:[1,4096],consumers:[1,4096],prefetch:[0,4096],keep:[0,100,0.1],windowMs:[0,60000],
    units:[1,1000],delay:[0,60000,0.01],mbps:[0.1,1000000,0.1],weight:[0,100000,0.01],calls:[1,32],
    seconds:[1,300],begin:[0,299],length:[1,300],factor:[1,100,0.1],drain:[0,300],seed:[1,2147483647],
    budget:[0.1,600000,0.1],loss:[0,99,0.01],period:[2,60]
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
    return clean;
  }
  function preflight(d) {
    const {out,roots,order}=graph(d);
    const issues=[];
    if (!roots.length) issues.push('请先添加 HTTP 请求、业务事件或传感器作为流量源。');
    const seen=new Set(roots.map(n=>n.id));
    for (const n of order) {
      const links=out.get(n.id);
      if (!links.length&&(isSource(n)||isBroker(n))) issues.push(n.name+' 还没有连接下游'+(isBroker(n)?'消费者':'组件')+'。');
      if (links.length&&n.p.policy==='split'&&!links.some(e=>e.weight>0)) issues.push(n.name+' 至少需要一条权重大于 0 的连线。');
      if (seen.has(n.id)) for (const e of links) seen.add(e.to);
    }
    const detached=d.nodes.filter(n=>!seen.has(n.id));
    if (detached.length) issues.push('没有输入路径的组件为 '+detached.map(n=>n.name).join('、')+'。请连接或删除。');
    return issues;
  }
  // Propagate visits and expected message bytes. This computes the sustainable
  // rate bound for the source mix, not a percentile or an SLO guarantee.
  function analyze(d) {
    const {order,out,roots,map}=graph(d);
    const base=roots.reduce((v,n)=>v+n.p.rps,0);
    const stat=new Map(order.map(n=>[n.id,{ratio:0,kb:0,own:0,full:0}]));
    const links=new Map(),bounds=[];
    for (const n of order) {
      const s=stat.get(n.id), edges=out.get(n.id);
      if (isSource(n)) {s.ratio=n.p.rps/base;s.kb=n.p.kb;}
      else s.kb=s.ratio?s.kb/s.ratio:0;
      Object.assign(s,cost(n,s.kb));
      const total=edges.reduce((v,e)=>v+e.weight,0);
      for(const e of edges) {
        const kb=e.kb||n.p.kb||s.kb;
        const share=n.p.policy==='split'?(total?e.weight/total:0):1;
        const ratio=s.ratio*pass(n)*share*e.calls;
        const target=stat.get(e.to);
        target.ratio+=ratio;target.kb+=kb*ratio;
        const wire=transfer(kb,e.mbps);
        links.set(e.id,{ratio,kb,wire,share});
        if (ratio&&wire) bounds.push({id:e.id,name:n.name+' → '+map.get(e.to).name,kind:'链路带宽',
          ratio,local:1000/wire,cap:1000/wire/ratio});
      }
    }
    for (const n of [...order].reverse()) {
      const s=stat.get(n.id),p=n.p;
      let wait=0;
      for (const e of out.get(n.id)) {
        const l=links.get(e.id), rt=e.delay+l.wire+stat.get(e.to).full;
        if (p.policy==='split') wait+=(rt+(e.calls-1)*l.wire)*l.share;
        else if (serial(n)) wait+=rt*e.calls;
        else wait=Math.max(wait,rt+(e.calls-1)*l.wire);
      }
      s.own=s.ms+(p.windowMs||0)/2;
      s.full=s.own+(p.early?0:wait*pass(n));
      if (isSource(n)||!s.ratio) continue;
      const costs=[[p.copies*p.lanes*1000/(p.hold?s.full:s.ms),'处理并发']];
      if (s.io) costs.push([p.copies*1000/s.io,'读写带宽']);
      if (s.lock) costs.push([1000/s.lock,'热点写入']);
      if (p.limit) costs.push([p.limit,'入口限速']);
      if (isBroker(n)&&wait) costs.push([dispatchSlots(n)*1000/wait,n.type==='kafka'?'分区消费':'确认窗口']);
      const [local,kind]=costs.sort((a,b)=>a[0]-b[0])[0];
      Object.assign(s,{local,kind,cap:local/s.ratio});
      bounds.push({id:n.id,name:n.name,kind,ratio:s.ratio,local,cap:s.cap});
    }
    bounds.sort((a,b)=>a.cap-b.cap);
    const offered=Array.from({length:d.flow.seconds},(_,s)=>rateAt(d.flow,s,base));
    return {stat,links,base,bounds,bottleneck:bounds[0],offered,peak:Math.max(...offered)};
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
    empty:['空白画布','从一个流量源开始，自己搭建系统。']
  };
  function example(key='shop') {
    if (!own(examples,key)) key='shop';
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
    } else if (key==='sqlite') {
      Object.assign(d.flow,{seconds:12,begin:4,length:4});
      link(node('event',0,0,'本地查询',{rps:12000,kb:0.125,data:'查询参数'}),node('sqlite',1),
        {delay:0,mbps:1000000});
    }
    return d;
  }
  globalThis.DesignLab={groups,catalog,jobs,policies,modes,faults,limits,keys,ranges,profile,defaults,makeNode,makeEdge,
    familyOf,isSource,isBroker,dispatchSlots,scanIO,pointMs,scanTime,transfer,cost,pass,outName,serial,
    rateAt,own,assert,validate,graph,preflight,analyze,examples,example};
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
        a=node('rabbit',1,0,{consumers:2,prefetch:1});chain(event(520),a,node('lambda',2,0,{ms:5}));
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
  function dimensions(d,id) {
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
      return list;
    }
    if(L.familyOf(n)==='db') {
      const scans=p.scan<=1?[0,.1,.5,1,2]:p.scan<=5?[0,1,2,3,5]:[0,1,5,10,25,50];
      add('scan','全表扫描','%',scans,100-p.write);
      add('write','写入更新','%',[0,10,25,50,100],100-p.scan);
      add('refs','关联对象数','个',[0,1,2,4,8]);
      add('identityHit','上下文命中率','%',[0,50,80,95,100]);
      if(p.write) {
        add('hot',n.type==='sqlite'?'写入串行比例':'热点写入占比','%',[0,10,25,50,100]);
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
    add('copies','实例数','台',[1,2,3,4,8]);
    add('lanes','每实例并发','');
    add('ms',L.familyOf(n)==='db'?'点查耗时':'本地处理耗时','ms');
    add('queue','等待上限','条',[0,50,250,1000,5000]);
    add('cold','冷启动比例','%',[0,1,5,10,20]);
    add('cv','耗时变异系数','%',[0,25,50,100,150]);
    if(p.fault!=='off')add('down','故障时长','秒',[1,3,5,10,15]);
    return list;
  }
  function compare(input,{id,key,values},report=()=>{}) {
    const d=L.validate(input);
    const axis=dimensions(d,id).find(a=>a.key===key);
    L.assert(axis,'请选择可以比较的参数');
    const p=d.nodes.find(n=>n.id===id)?.p||d.edges.find(e=>e.id===id);
    L.assert(Array.isArray(values)&&values.length<=7,'最多输入 7 档');
    const levels=[...new Set([axis.current,...values])].sort((a,b)=>a-b);
    L.assert(levels.length>=2&&levels.length<=7,'含当前值在内，请比较 2 至 7 个不同取值。');
    for(const v of levels) {
      L.assert(Number.isFinite(v)&&v>=axis.min&&v<=axis.max&&(!axis.integer||Number.isInteger(v)),
        axis.title+' 应在 '+axis.min+' 至 '+axis.max+' 之间'+(axis.integer?'且为整数。':'。'));
    }
    return levels.map(value=>{
      p[key]=value;
      const a=L.analyze(d);
      const r=L.simulate(d,{trace:false});
      const b=a.bottleneck;
      const row={value,current:value===axis.current,throughput:r.throughput,p95:r.p95,sent:r.sent,ok:r.ok,
        failed:r.failed,open:r.open,loss:r.loss,peak:r.openPeak,cap:b.cap,name:b.name,kind:b.kind,
        background:r.background};
      report(row);
      return row;
    });
  }
  Object.assign(L,{dimensions,compare});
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
    const g=L.graph(d), f=d.flow, a=L.analyze(d);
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
    let now=0,second=emptySecond(),sent=0,ok=0,failed=0,visits=0,emitted=0,liveCalls=0,lastSeen=0,openPeak=0;
    const background={enabled:d.nodes.some(n=>n.p.early),published:0,acked:0,failed:0,
      pending:0,peak:0,last:0,totalDelay:0,worstDelay:0,loss:0};
    const at=(t,fn)=>{if(t<stop)cal.add(t,fn);};
    const wires=new Map(d.edges.map(e=>[e.id,{e,free:0,count:0,bytes:0,wait:0,transmit:0,peak:0}]));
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
        faults:{full:0,down:0,error:0,limit:0,overflow:0,crash:0},timeline:[],
        hits:0,filtered:0,reads:0,writes:0,scans:0,published:0,acked:0,retried:0,exhausted:0,
        peakWait:0,peakBuffer:0,lastClear:null}];
    }));
    const brokers=[...states.values()].filter(s=>isBroker(s.n));
    const update=s=>{
      const elapsed=now-s.updateTime;
      if(elapsed>0) {
        s.busyTime+=s.active.size*elapsed;
        s.possible+=s.online*s.p.lanes*elapsed;
        s.updateTime=now;
      }
    };
    function snapshot() {
      let waiting=0;
      for(const s of states.values()) {
        if (!isSource(s.n)) update(s);
        const usage=s.possible?s.busyTime/s.possible:0;
        s.peakUsage=Math.max(s.peakUsage,usage);
        s.loadTime+=s.busyTime;s.slotTime+=s.possible;
        const backlog=s.waiting.size+s.depth+s.windows.size;
        waiting+=backlog;
        s.timeline.push({in:s.secondIn,q:backlog,usage,active:s.active.size,up:s.online,slow:s.slowed});
        s.secondIn=0;s.busyTime=0;s.possible=0;
      }
      current.sort((x,y)=>x-y);
      second.p95=quantile(current,.95);current.length=0;
      second.open=sent-ok-failed;second.waiting=waiting;
      timeline.push(second);second=emptySecond();
    }
    function countIn(s){s.arrived++;s.secondIn++;}
    function route(s,kb,done,trace,owner) {
      if (!s.links.length) return done(true);
      let targets=s.links;
      if(s.p.policy==='split') {
        // Distribute competing consumers' work among online subscribers.
        // Ordinary weighted routers retain their configured weights.
        if (isBroker(s.n)) targets=targets.filter(w=>states.get(w.e.to).online&&w.e.weight>0);
        const total=targets.reduce((sum,w)=>sum+w.e.weight,0);
        let pick=total*s.route();
        const chosen=targets.find(w=>(pick-=w.e.weight)<0)||targets.find(w=>w.e.weight>0);
        targets=[chosen];
      }
      function send(w,finish) {
        assert(++emitted<=limits.visits,'下游调用过多，请减少调用倍数或缩短时长。');
        assert(++liveCalls+background.pending<=limits.pending,'同时等待结果的调用过多，请减少并发输入、调用倍数或队列长度。');
        const e=w.e, size=e.kb||s.p.kb||kb, wire=transfer(size,e.mbps), wait=Math.max(0,w.free-now);
        w.wait+=wait;w.free=now+wait+wire;w.transmit+=wire;
        w.count++;w.bytes+=size*1024;w.peak=Math.max(w.peak,wait);
        let span;
        if(trace&&trace.spans.length<48) {
          span={edge:e.id,node:e.to,kb:size,sent:now,startWire:now+wait,arrival:w.free+e.delay};
          trace.spans.push(span);
        } else if(trace) trace.clipped=true;
        at(w.free+e.delay,()=>receive(states.get(e.to),size,result=>{
          if(span) {span.result=result;span.done=now;}
          liveCalls--;finish(result);
        },trace,span));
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
    function dispatch(s) {
      if(s.dispatching||!s.online||!s.ready.size) return;
      const down=w=>!states.get(w.e.to).online;
      if(s.p.policy==='split'?s.links.every(w=>!w.e.weight||down(w)):s.links.some(down)) return;
      const max=dispatchSlots(s.n);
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
          s.inflight--;s.depth--;
          if(success) {s.acked++;second.acked++;} else s.exhausted++;
          if (!s.depth) s.lastClear=now;
          msg.done(success);
          dispatch(s);
        }
        if(msg.span) {msg.span.release??=now;msg.span.attempts=msg.attempt+1;}
        route(s,msg.kb,confirm,msg.trace);
      }
      s.dispatching=false;
    }
    function fail(s,why,done,span) {
      if(span)span.fault=why;
      s.faults[why]++;done(false);
    }
    // A publish confirmation releases only this path's caller. The delivery
    // retains a separate completion and remains visible through the drain.
    function trackDelivery(span) {
      const start=now,b=background;
      b.published++;b.pending++;b.peak=Math.max(b.peak,b.pending);
      if(span)span.early=true;
      return success=>{
        b.last=now;b.pending--;
        if(span){span.confirmed=now;span.delivered=success;}
        if(success){
          b.acked++;b.totalDelay+=now-start;
          b.worstDelay=Math.max(b.worstDelay,now-start);
        } else b.failed++;
      };
    }
    function forward(s,job,done) {
      const {n,p}=s;
      if(isBroker(n)) {
        if(s.depth>=p.buffer) return fail(s,'overflow',done,job.span);
        s.ready.push({kb:job.kb,done:p.early?trackDelivery(job.span):done,attempt:0,trace:job.trace,span:job.span});
        s.depth++;s.published++;second.published++;
        s.peakBuffer=Math.max(s.peakBuffer,s.depth);
        if(p.early)done(true);
        return dispatch(s);
      }
      if (s.kind==='cache') {
        const hit=s.mix()*100<p.hit;
        if(job.span)job.span.action=hit?'缓存命中':'未命中';
        if(hit){s.hits++;return done(true);}
      }
      if (s.kind==='stream'&&s.mix()*100>=p.keep) {
        if(job.span)job.span.action='已过滤';
        s.filtered++;return done(true);
      }
      if (p.windowMs>0) {
        s.windows.add(job);
        return at(Math.ceil(now/p.windowMs)*p.windowMs,()=>{
          if(s.windows.delete(job)) {
            if(job.span)job.span.release=now;
            route(s,job.kb,done,job.trace);
          }
        });
      }
      route(s,job.kb,done,job.trace,s.p.hold?job:null);
    }
    function serviceTime(s,job) {
      const {n,p}=s;
      let work=p.ms,io=0,locked=false;
      const factor=s.slowed?p.slow:1;
      if (s.kind==='db') {
        // Anchor scans and writes at opposite ends. Changing one share only
        // exchanges work with point reads. Hot-key draws never shift this mix.
        const x=s.mix()*100;
        if(x<p.scan) {
          s.scans++;
          if(job.span)job.span.action='全表扫描';
          if(p.scanMs) work=p.scanMs;
          else io=scanIO(p);
        } else if (x>=100-p.write) {
          work=p.writeMs;s.writes++;
          locked=p.hot>0&&s.hotDraw()*100<p.hot;
          if(job.span)job.span.action=locked?'热点写入':'写入';
        } else {
          s.reads++;work=pointMs(p);
          if(job.span)job.span.action='点查';
        }
      } else if(s.kind==='store') io=job.kb*1000/(1024*p.readMB);
      else if(n.type==='click') io=scanIO(p);
      else if(n.type==='lambda'&&s.mix()*100<p.cold) {
        work+=p.coldMs;
        if(job.span)job.span.action='冷启动';
      }
      else if(p.units) work*=p.units;
      work*=s.vary()*factor;
      job.hot=locked;
      if(io) {
        // A single sequential I/O lane per instance. The slot stays occupied
        // while its scan waits for bandwidth, even with many worker slots.
        const instance=s.instances[job.replica];
        instance.disk=Math.max(now,instance.disk)+io*factor;
        return instance.disk-now+work;
      }
      return work;
    }

    function release(s,job) {
      update(s);
      s.active.delete(job);s.instances[job.replica].used--;
      startWaiting(s);
    }
    // A single contended record serializes writers. Cancelled jobs must not
    // leave phantom reservations after a replica crashes.
    function grantLock(s) {
      while (!s.lockHolder&&s.hotQueue.size) {
        const {job,run}=s.hotQueue.take();
        if (!job.cancelled) {s.lockHolder=job;run();}
      }
    }
    function start(s,job) {
      update(s);
      let replica=0;
      for(let i=1;i<s.online;i++) if(s.instances[i].used<s.instances[replica].used) replica=i;
      job.replica=replica;s.instances[replica].used++;s.active.add(job);
      if(job.span) {job.span.start=now;job.span.replica=replica+1;}
      s.started++;s.waitTime+=now-job.arrival;
      const elapsed=serviceTime(s,job),begin=now;
      const run=()=>at(now+elapsed,()=>{
        if (job.cancelled) return;
        if(job.span)job.span.finished=now;
        if (job.hot) {s.lockHolder=null;grantLock(s);}
        s.served++;s.serviceTime+=now-begin;
        if (s.p.error&&s.errors()*100<s.p.error) {
          release(s,job);return fail(s,'error',job.done,job.span);
        }
        if(s.p.hold) forward(s,job,result=>{
          if(job.cancelled) return;
          release(s,job);job.done(result);
        });
        else {release(s,job);forward(s,job,job.done);}
      });
      if (job.hot) {s.hotQueue.push({job,run});grantLock(s);}
      else run();
    }
    function startWaiting(s) {
      if (s.pumping) return;
      s.pumping=true;
      while(s.waiting.size&&s.active.size<s.online*s.p.lanes) start(s,s.waiting.take());
      s.pumping=false;
    }
    function receive(s,kb,done,trace,span) {
      assert(++visits<=limits.visits,'处理次数达到浏览器保护上限，请减少输入。');
      countIn(s);
      if (!s.online) return fail(s,'down',done,span);
      if (s.p.limit>0) {
        const sec=Math.floor(now/1000);
        if(s.rateWindow!==sec){s.rateWindow=sec;s.accepted=0;}
        if(s.accepted>=s.p.limit) return fail(s,'limit',done,span);
        s.accepted++;
      }
      const job={kb,done,arrival:now,cancelled:false,trace,span};
      if(s.active.size<s.online*s.p.lanes) start(s,job);
      else if(s.waiting.size>=s.p.queue) fail(s,'full',done,span);
      else {s.waiting.push(job);s.peakWait=Math.max(s.peakWait,s.waiting.size);}
    }
    // Faults take effect before arrivals and completions at the same timestamp.
    for(const s of states.values()) {
      const p=s.p;
      if(!p.fault||p.fault==='off') continue;
      at(p.at*1000,()=>{
        if(p.fault==='slow') {s.slowed=true;return;}
        update(s);s.online=p.fault==='one'?p.copies-1:0;
        for(let k=s.online;k<p.copies;k++) s.instances[k].disk=0;
        for(const job of [...s.active]) if(job.replica>=s.online) {
          job.cancelled=true;s.active.delete(job);s.instances[job.replica].used--;
          fail(s,'crash',job.done,job.span);
        }
        for(const job of s.windows) if(job.replica>=s.online) {
          s.windows.delete(job);
          fail(s,'crash',job.done,job.span);
        }
        if(s.lockHolder?.cancelled) {s.lockHolder=null;grantLock(s);}
        if (!s.online) while (s.waiting.size) {
          const job=s.waiting.take();fail(s,'crash',job.done,job.span);
        }
      });
      at((p.at+p.down)*1000,()=>{
        update(s);s.online=p.copies;s.slowed=false;
        while(s.acks.size) s.acks.take()();
        startWaiting(s);for (const b of brokers) dispatch(b);
      });
    }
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
      route(s,s.p.kb,success=>{
        if(trace){trace.end=now;trace.result=success;}
        lastSeen=now;
        if(success) {
          ok++;second.ok++;latencies.push(now-begin);current.push(now-begin);
        } else {failed++;second.failed++;}
      },trace);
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
          if(f.arrival==='fixed') {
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
      while(boundary<=event.t) {now=boundary;snapshot();boundary+=1000;}
      now=event.t;event.fn();
    }
    while(boundary<=f.seconds*1000||(boundary<=stop&&(sent>ok+failed||background.pending||
      Math.max(lastSeen,background.last)>=boundary-1000))) {
      now=boundary;snapshot();boundary+=1000;
    }
    const nodes={};
    for (const [id,s] of states) {
      const {arrived,served,started,faults,hits,filtered,reads,writes,scans,published,acked,retried,exhausted,
        peakWait,peakBuffer,peakUsage,depth,inflight,lastClear,timeline}=s;
      nodes[id]={arrived,served,started,faults,hits,filtered,reads,writes,scans,published,acked,retried,exhausted,
        dropped:Object.values(faults).reduce((sum,n)=>sum+n,0),peakWait,peakBuffer,peakUsage,depth,inflight,lastClear,timeline,
        meanWait:started?s.waitTime/started:0,meanService:served?s.serviceTime/served:0,usage:s.slotTime?s.loadTime/s.slotTime:0,
        queued:s.waiting.size,windows:s.windows.size,busy:s.active.size};
    }
    const links={};
    for(const [id,w] of wires) links[id]={count:w.count,bytes:w.bytes,meanWait:w.count?w.wait/w.count:0,peak:w.peak,transmit:w.transmit};
    latencies.sort((x,y)=>x-y);
    const finished=timeline.slice(0,f.seconds).reduce((sum,i)=>sum+i.ok,0);
    const open=sent-ok-failed;
    assert(open>=0,'入口请求计数不守恒');
    const traces=samples.map(batch=>{
      const ok=batch.filter(t=>t.result===true).sort((x,y)=>(x.end-x.begin)-(y.end-y.begin));
      return Object.fromEntries(Object.entries({slow:ok.at(-1),fast:ok[0],failed:batch.find(t=>t.result===false),
        open:batch.find(t=>t.result===null),scan:batch.find(t=>t.spans.some(v=>v.action==='全表扫描'))}).filter(([,t])=>t));
    });
    assert(background.published===background.acked+background.failed+background.pending,'后台消息计数不守恒');
    if(background.published)background.loss=(background.failed+background.pending)*100/background.published;
    return {sent,ok,failed,open,openPeak,finished,throughput:finished/f.seconds,traces,sampleLimit,stop,background,
      loss:sent?(failed+open)*100/sent:0,failRate:sent?failed*100/sent:0,
      p50:quantile(latencies,.5),p95:quantile(latencies,.95),p99:quantile(latencies,.99),
      lastSeen,drainMs:open?null:Math.max(0,lastSeen-1000*f.seconds),timeline,nodes,links};
  }
  function sweep(input,settings,report=()=>{}) {
    const d=L.validate(input),{budget,loss,period,repeats=1}=settings;
    assert(Number.isInteger(period)&&[1,3,5].includes(repeats),'请使用整数秒和 1、3 或 5 轮复测。');
    for (const [key,value] of Object.entries({budget,loss,period})) {
      const [lo,hi]=L.ranges[key];
      assert(Number.isFinite(value)&&value>=lo&&value<=hi,'压测目标超出范围');
    }
    const issues=L.preflight(d);assert(!issues.length,issues[0]);
    d.flow={...d.flow,mode:'steady',seconds:period,drain:Math.min(300,Math.max(5,Math.ceil(budget/1000)+1))};
    for (const n of d.nodes) if(!isSource(n)) n.p.fault='off';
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
        const {sent,ok,failed,open,p95,throughput,loss:bad,timeline,background}=simulate(d,{rate});
        return {seed,sent,failed,open,endOpen:timeline[period-1].open,p95,throughput,loss:bad,
          backgroundLoss:background.loss,pass:!over&&ok>0&&p95<=budget&&bad<=loss&&background.loss<=loss};
      });
      const sum=k=>runs.reduce((s,r)=>s+r[k],0),max=k=>Math.max(...runs.map(r=>r[k]));
      const pass=runs.every(r=>r.pass);
      const row={rate,sent:sum('sent'),failed:sum('failed'),open:sum('open'),endOpen:max('endOpen'),
        p95:runs.some(r=>r.p95==null)?null:max('p95'),throughput:sum('throughput')/repeats,
        loss:max('loss'),backgroundLoss:max('backgroundLoss'),over,pass,runs};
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
    if(op==='sweep')return sweep(d,settings,report);
    if(op==='compare')return L.compare(d,settings,report);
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
