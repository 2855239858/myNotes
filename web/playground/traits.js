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
    let reserved=(t.rss||0)+(n.extraLoad?.ram||0);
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
    let total=(t.volume||0)+(n.extraLoad?.volume||0);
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
    return (n.extraLoad?.cpu||0)+technologyWork(n,t);
  }
  function technologyWork(n,t) {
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
    const extra=n.extraLoad?.io;
    if(extra&&extra.when===op){ops+=extra.ops;bytes+=extra.bytes/1024;}
    const p=n.p;
    if(op==='read'&&t.activeMB){
      const miss=Math.max(0,1-t.bufferMB/t.activeMB);
      bytes+=Number(t.pageKB)*miss;ops+=miss;
    }
    if(n.type==='kafka'||n.type==='rabbit') {
      retain=kb*copiesFor(n,t);
      bytes+=retain;
    } else if(n.type==='minio'&&(op==='put'||op!=='get'&&t.action==='put'))retain=kb*storageRatio(n,{...t,action:'put'});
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
