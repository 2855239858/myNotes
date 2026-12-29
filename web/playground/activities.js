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
