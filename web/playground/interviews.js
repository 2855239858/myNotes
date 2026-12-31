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
