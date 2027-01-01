/* Event-time and business-key histories intentionally differ from the
 * event engine's processing-time windows. Surface both numbers. */
(() => {
  'use strict';
  const L=globalThis.DesignLab,A=L.Arch;
  A.define('mq',b=>{
    b.guidance={
      ack:'确认后消费者可能立刻崩溃。提前确认有丢工作的风险，延后确认要能处理重新投递。',
      key:'把业务号作为唯一键可以复用已有写入。另写去重行需要额外磁盘操作，还要和业务效果一起提交。'
    };
    b.trials=[
      ['ack','before','刚确认就崩溃，恢复后少做了哪些工作？'],
      ['retention',10,'只保留最近 10 分钟的去重信息，迟到的重试会留下几个业务结果？']
    ];
    b.dependencies={
      src:['producer journal worker sink_write offset_write'],
      query:['check sink_read'],
      resume:['recovery offset_read']
    };
    const {app,part,db,queue,flow,wire,anchor,choose,test,pick,plus,pro,alt}=b;
    b.headline='发布确认只解决接收责任。消费进程在落库后、提交进度前崩溃，再投递不得重复产生业务效果。';
    b.variants=['分区日志与消费位点，保留可重放历史','仲裁队列和手动确认，完成记录单独留存'];
    const ack=choose('ack','提交进度',{after:'业务成功后确认',before:'收到消息即确认'},'after');
    const dedup=choose('key','消费端去重',{store:'直接用业务号作为结果键',transaction:'同一事务另记去重行',local:'进程内集合'},'store','transaction');
    const retain=b.num('retention','业务去重保留','分钟',1,600,60,35,'本题最迟重投在第 30 分钟。队列日志保留和业务去重需要分别计算。');
    const rate=pick(70,190,380);
    app('producer','接收发布',.5,'custom');
    const q=queue('journal','消息代理',alt?'rabbit':'kafka',
      {copies:3,consumers:12,...(alt?{prefetch:4}:{partitions:12})},
      alt?{queueType:'quorum'}:{acks:'all',voters:3,minISR:2,retention:12});
    app('worker','业务消费',1.3,'dedup',{policy:'serial',lanes:12});
    db('sink','业务结果',100,'postgres mysql',{lanes:16});
    flow('src','发布事件',rate,550,'producer journal worker sink',
      {type:'event',need:'producer journal worker sink_write',once:['sink'],api:80});
    wire('worker','sink',{access:'write'});
    flow('query','结果核对',pick(6,20,60),90,'check sink',{need:'check sink_read'});
    app('check','回执查询',.65,'query');wire('check','sink',{access:'read'});
    if(plus){
      db('offset','处理进度',90);
      wire('worker','offset',{access:'write',label:'确认记录'});
      b.lanes[0].need.push('offset_write');
      flow('resume','进度检查',1,250,'recovery offset',{type:'event',clock:'pulse',every:3,need:'recovery offset_read'});
      app('recovery','接管消费',2,'sync');wire('recovery','offset',{access:'read'});
    }
    const perKey=dedup==='local'?0:dedup==='transaction'?96:64;
    const dedupMB=retain*60*rate*perKey/1048576;
    b.load('worker',dedup==='local'?.05:.6);
    b.load('sink',0,0,dedupMB);
    if(dedup==='transaction')b.io('sink','write',1,96);
    b.hazard={key:pro?'worker':'journal',kind:pro?'one':'slow',factor:3};
    anchor('sink');
    b.expect('业务效果一次','K1 与 K2 各写一次，先写结果后提交进度');
    b.expect('跨机发布确认','三台主机上有可容一台离线的发布确认');
    test(({check,fact,event,tune,node,a,stat,order})=>{
      const broker=node('journal'),t=tune('journal');
      const durable=broker?.type==='rabbit'?t.queueType==='quorum':
        broker?.type==='kafka'?t.voters>=3&&t.acks==='all'&&t.minISR>=2&&t.minISR<t.voters:false;
      const domains=new Set(a.plan.nodes.get(broker?.id)?.usable.map(r=>r.host)).size;
      const seen=new Set();let writes=0;
      for(const [msg,minute] of [['K1',0],['K1',30],['K2',31]]){
        if(msg==='K2'&&ack==='before'){event('31 min','K2 确认后、写入前宕机','代理不再投递');continue;}
        const already=seen.has(msg)&&minute<retain;
        if(!already)writes++;seen.add(msg);
        event(minute+' min',msg+' 到达'+(minute===0?'，写完即宕机':''),already?'按业务键忽略':'产生业务效果');
        if(minute===0&&dedup==='local')seen.clear();
      }
      fact('去重记录估算',dedupMB,'MiB','按常态事件率和保留时长估算每个业务副本。结果键 64 B，另存去重行按 96 B 并为每次结果写入增加一次 I/O。');
      fact('最迟重放余量',retain-30,'分钟','第 30 分钟重投，保留期到达边界时即过期。');
      fact('峰值未确认',stat('journal').peakBuffer||0,'条');
      fact('实际消费通道',broker?L.delivery(broker,t):0,'个','分区、预取和消费者会限制同时处理的消息数。');
      check('业务效果一次',writes===2&&seen.size===2&&ack==='after'&&(!plus||order('src','sink','offset')),
        '写 '+writes+' 次，覆盖 '+seen.size+' 个业务号',
        '用持久标识跨进程去重，保留时间要覆盖最后一次重放。进度不能越过失败的写入。','worker sink offset');
      check('跨机发布确认',durable&&domains>=3,domains+' 台 · '+(durable?'可容一台离线':'确认不足'),'核对副本因子、最小同步副本或仲裁队列。发布确认和业务完成分别计量。','journal');
    });
  });
  // Three business identities across two publishers. Two deliveries share
  // a key, two different publishers legitimately reuse the same event ID.
  const sample=[['a','x',8,9,'A'],['a','x',8,12,'A'],['b','x',12,13,'B'],['a','y',6,24,'A']];
  A.define('aggregate',b=>{
    b.guidance={
      key:'不同上报方可能复用相同序号。需要同时识别同一事件的重投和不同来源的同号事件。',
      clock:'发生时间决定业务归属，到达时间受传输和重试影响。迟到时两个时间可能落在不同窗口。',
      late:'窗口结束后仍可能收到有效点击。立即修订要求可替换旧结果，后补需要留存原始事件。'
    };
    b.trials=[
      ['clock','arrival','按处理器收到的时间计费，迟到的点击会被算进哪个窗口？'],
      ['lateness',20,'放宽到 20 秒后，需要几次修正，又要保留多少窗口状态？']
    ];
    b.dependencies={
      src:['log dedup window totals_write','log raw_put'],
      read:['view totals_read'],
      repair:['revise raw_get totals_write']
    };
    const {choose,app,queue,part,flow,db,wire,anchor,test,pick,plus,pro,alt}=b;
    b.headline='点击按广告和发生时间归窗。原始事件可以重放，结算后的每个计费窗口只能有一个正确版本。';
    b.variants=['短处理窗口，超出容忍范围的事件走修正通道','延长等候时间，减少迟到修正并增加状态驻留'];
    const key=choose('key','去重范围',{both:'来源与事件号',id:'只看事件号',none:'按投递次数'},'both');
    const clock=choose('clock','账单时间',{event:'事件发生时间',arrival:'到达处理器的时间'},'event');
    const delay=b.num('lateness','允许迟到','秒',0,60,3,18,'这只控制业务反例的结算边界。性能模拟另用处理时间微批。');
    const fix=choose('late','超窗事件',{revise:'修订原窗口',side:'留存后批量补账',skip:'直接忽略'},'revise','side');
    const rate=pick(60,140,300);
    queue('log','点击日志','kafka',{partitions:64,consumers:64});
    app('dedup','事件去重',.65,'dedup');
    part('window','窗口处理','flink',{keep:100,windowMs:alt?70:35,lanes:12},{emit:'count',checkpoint:4,stateMB:12},
      '性能实验按处理时间批量写出。计费正确性在下方另按来源、事件时间和广告重放。');
    db('totals','结算结果',90);
    flow('src','广告点击',rate,450,'log dedup window totals',
      {type:'event',api:50,need:'log dedup window totals_write'});
    wire('window','totals',{access:'write',label:'窗口更新'});
    flow('read','查看报表',pick(4,20,50),90,'view totals',{need:'view totals_read'});
    app('view','报表查询',1,'query');wire('view','totals',{access:'read'});
    if(plus){
      part('raw','原始归档','s3',{},{action:'put'});
      wire('log','raw',{label:'保留原始点击',access:'write'});b.lanes[0].need.push('raw_put');
      flow('repair','重算时钟',1,500,'revise raw',{type:'event',clock:'pulse',every:3,need:'revise raw_get totals_write'});
      wire('revise','raw',{access:'read'});
      app('revise','迟到修正',2.5,'ledger',{policy:'serial'});wire('revise','totals',{access:'write'});
    }
    b.load('window',.1,rate*(delay+10)*128/1048576);b.load('dedup',key==='both'?.3:0,rate*64/1024);
    b.hazard={key:'dedup',kind:pro?'one':'slow'};anchor('totals');
    b.expect('按广告和事件时间计费','A 的第一个窗口 2 次，B 的第二个窗口 1 次');
    const batching=pro?'汇总过程可恢复':'批次有效合并';
    b.expect(batching,pro?'有效合并，保留快照和原始记录':'有效合并输入记录');
    test(({check,event,fact,stat,active,tune,lanes,order})=>{
      const windows=new Map(),seen=new Set();let corrected=0;
      for(const [source,id,t,at,ad] of sample){
        const k=key==='both'?source+'/'+id:key==='id'?id:seen.size;
        const start=Math.floor((clock==='event'?t:at)/10)*10,bucket=ad+start;
        const late=at>start+10+delay;
        let action='增加 1';
        if(seen.has(k))action='重复，跳过';
        else if(late&&(fix==='skip'||fix==='side'&&plus&&!active('revise')))action='未入账';
        else{
          seen.add(k);windows.set(bucket,(windows.get(bucket)||0)+1);
          if(late){corrected++;action=fix==='side'?'标记待补账，下次核对时修订':'立即修正原窗口';}
        }
        event(at+' s',source+'/'+id+' 发生在 '+t+' 秒，广告 '+ad,bucket+' · '+action);
      }
      const total=[...windows.values()].reduce((x,y)=>x+y,0);
      const w=stat('window');
      const writes=lanes.src.physical.totals_write||0;
      fact('结算写入',writes,'次','仅计广告点击触发的实际写入，独立重算另计。');
      fact('每次窗口输出涵盖',w.summaries?w.included/w.summaries:1,'条','性能模拟，仅记录处理时间批次。');
      fact('结算修正',corrected,'次','固定事件时间反例，共四次投递。');
      fact('超窗补账等待上限',fix==='side'&&corrected?3:0,'秒','立即修订或按 3 秒一轮补账，只算等待，不含实际写入耗时。');
      fact('窗口状态估算',rate*(delay+10)*128/1048576,'MiB','按常态速率、10 秒窗口、允许迟到和每条 128 B 估算。',3);
      check('按广告和事件时间计费',total===3&&windows.get('A0')===2&&windows.get('B10')===1,
        Array.from(windows,([k,v])=>k+' = '+v).join('，'),
        '去重键应包括来源。按发生时间归窗，让过迟的事件有明确修正去处。','dedup window totals revise');
      const merged=writes>0&&writes===w.summaries&&order('src','window','totals_write');
      check(batching,merged&&w.included>0&&w.summaries<w.included&&(!pro||tune('window').checkpoint>0&&active('raw')),
        (w.included||0)+' 条 → '+(w.summaries||0)+' 批 → '+writes+' 次写入',
        '每个窗口批次只向结算结果写入一次，不能同时绕过窗口逐笔提交。过短的窗口会增加写放大。'+(pro?'挑战档还要保留快照与重放数据。':''),'window raw');
    });
  });
  A.define('clicks',b=>{
    b.guidance={
      key:'业务事件和传输尝试是两种身份。前者决定计数，后者用来查重投原因。',
      archive:'覆盖同名对象能省空间，但会失去早期投递的证据。保留逐批原件还要另做逻辑去重。'
    };
    b.trials=[
      ['key','id','两个来源恰好发来同一个事件号，只按事件号去重会漏掉几笔？'],
      ['archive','id','同一事件反复覆盖原始归档，回放时还能查到每次投递吗？']
    ];
    b.dependencies={
      src:['log index details_write','log raw_put'],
      search:['fetch details_read'],
      redo:['recover raw_get index details_write']
    };
    const {choose,queue,app,db,flow,wire,anchor,test,pick,plus,pro,alt}=b;
    b.headline='归档保留每次合法投递的原始证据，查询索引只展示唯一点击。失败后能从原始数据补建。';
    b.variants=['先写原始对象再写唯一索引','日志并行派发原始对象与索引，缩短等待'];
    const identity=choose('key','业务事件身份',{pair:'来源和事件号',id:'只有事件号',transport:'每次投递单独编号'},'pair');
    const write=choose('archive','原始分区命名',{attempt:'按投递批次隔离',id:'同一事件覆盖'},'attempt');
    const rate=pick(36,120,250);
    queue('log','接收日志','kafka',{partitions:32,consumers:32,policy:alt?'parallel':'serial'});
    b.part('raw','原始记录','s3',{},{action:'put'});app('index','身份与索引',1,'dedup');
    db('details','点击索引',90,'postgres mysql',{lanes:18});
    flow('src','点击投递',rate,350,'log raw',{type:'event',need:'log raw_put index details_write',api:60});
    wire('log','raw',{access:'write'});
    b.line('log index details',{access:'write'});
    flow('search','明细查询',pick(4,18,40),110,'fetch details',{need:'fetch details_read'});
    app('fetch','按事件查询',1,'query');wire('fetch','details',{access:'read'});
    if(plus){
      flow('redo','归档追补',1,500,'recover raw',{type:'event',clock:'pulse',every:3,need:'recover raw_get index details_write'});
      wire('recover','raw',{access:'read'});
      app('recover','回放归档',3,'sync',{policy:'serial'});wire('recover','index');
    }
    b.load('index',identity==='pair'?.35:0);b.load('log',0,0,rate*3600/1024);
    b.hazard={key:'index',kind:pro?'one':'slow'};anchor('raw','details');
    b.expect('原始证据保留',plus?'4 条且能追补':'保留 4 条原始投递');
    b.expect('身份冲突','3 条唯一点击');
    test(({check,event,fact,active})=>{
      const unique=new Set(),raw=new Set();
      for(const [org,id,,at] of sample){
        raw.add(write==='attempt'?at:org+id);unique.add(identity==='pair'?org+id:identity==='id'?id:at);
        event(at+' s',org+'/'+id,'归档 '+raw.size+' 条 · 唯一 '+unique.size+' 条');
      }
      const truth=new Set(sample.map(([org,id])=>org+'/'+id)).size;
      fact('重放造成的额外投递',sample.length-truth,'条','投递数减真实来源与事件号的组合数。');
      fact('归档保留',raw.size,'条');fact('索引偏差',unique.size-truth,'条','负值为漏索引，正值为多计。');
      check('原始证据保留',raw.size===4&&(!plus||active('recover')),raw.size+' 条',
        '每批单独落档，保留重放所需的来源与投递标识。','raw recover');
      check('身份冲突',unique.size===3,unique.size+' 条','来源可以各自生成相同编号。用来源和事件号组合识别逻辑事件。','index details');
    });
  });
})();
