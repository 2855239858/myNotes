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
