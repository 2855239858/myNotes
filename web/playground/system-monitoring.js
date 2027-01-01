/* V2.5. One deterministic cell shares a real event calendar, TSDB and
 * physical servers. Project only additive quantities to a uniform fleet.
 * The alarm's clock starts at the incident, not at the notification RPC. */
(() => {
  'use strict';
  const L=globalThis.DesignLab,A=L.Arch;
  A.define('metrics',b=>{
    b.guidance={
      absent:'没收到样本可能意味着进程失联。补成零会混淆「请求量为零」和「根本没有上报」。',
      eval:'每次评估都要读时序库。读得更勤可以减少等待，但读到的可能仍是上次采集的点。',
      wait:'等待时间长，相关告警有机会到齐。首条告警也会晚到。',
      group:'通知数影响值班人的注意力和发送队列。按服务合并时，还要能追到故障域。',
      resolution:'长时间范围可读预聚合点。原始点保留尖峰细节，但查询需要扫更多点。'
    };
    b.trials=[
      ['group','raw','同一个服务同时出现多台异常，逐台通知会多发多少条？'],
      ['scrape',5,'把采样加密到每 5 秒一次，告警和热数据会怎样变化？'],
      ['tags',5,'标签组合增加到 5 组后，当前时序分区还放得下吗？']
    ];
    b.dependencies={
      src:['discover collect tsdb_write'],
      tick:['rule tsdb_read'],
      alarm:['router channel'],
      archive:['compact tsdb_read cold_put']
    };
    const {pick,plus,pro,alt,choose,num,part,app,queue,flow,line,wire,anchor,test}=b;
    const targets=pick(100,10000,1000000),metrics=pick(100,500,1000);
    const tags=num('tags','每项指标的标签组合','组',1,20,1,1,'增加组合同时提高活跃序列、采集字节和写入成本。');
    const every=num('scrape','采样周期','秒',2,60,pick(15,15,10),pick(15,15,10),'降低频率能省存储，也会错过短暂故障。');
    const cells=+choose('cells','采集与存储分区',Object.fromEntries(pick([1,2,4],[5,10,20],[500,1000,2000])
      .map(n=>[String(n),n.toLocaleString('en-US')+' 个等负载分区'])),String(pick(1,10,1000)),String(pick(1,10,1000)),
      '模拟一个分区，再按分区数合计机器与样本。全局查询对每区各发一份子查询。');
    const mode=choose('collection','采集模式',{pull:'按发现清单拉取',push:'代理主动上报'},'pull','push',
      '拉取可区分抓取失败和目标消失。主动上报需要额外心跳和过期规则。');
    const loss=choose('absent','目标消失后',{probe:'对照目标清单与心跳',zero:'补零',ignore:'仅看已有样本'},'probe','probe');
    const hold=num('hold','持续异常 for','秒',0,90,10,5,'规则只在评估时刻转换状态。多次评估可能读到同一个旧点，持续命中并不证明实际异常持续了同样长的时间。');
    const evalSec=num('eval','评估间隔','秒',1,30,5,5);
    const wait=num('wait','首次分组等待','秒',0,60,3,2);
    const group=choose('group','路由与降噪',{service:'按服务归并、抑制子告警',zone:'按故障域合并并去重',raw:'逐目标发送',mute:'整组静默'},'service','zone');
    const range=num('range','仪表盘查询跨度','小时',1,168,6,6,'按 2,000 条序列、每点 0.001 微秒估算扫描 CPU。');
    const step=choose('resolution','历史查询粒度',{raw:'直接访问原始点',rollup:'优先访问 5 分钟汇总'},plus?'rollup':'raw','raw');
    const days=num('days','热数据保留','天',1,60,15,7,'时序块按每个样本 2 B 估算，未包含 WAL 和索引。');
    const local=targets/cells,samples=metrics*tags,series=local*samples;
    const size=samples*16/1024;
    b.monitoredTargets=targets;
    b.cells=cells;b.sampleRate=samples*targets/every;b.seconds=60;b.boost=pick(2,3,4);b.unit='指标批次';
    b.hazard={key:'collect',kind:pro?'one':'slow',seconds:5,factor:5};
    b.headline='从服务异常到值班渠道确认，检验采集、查询与告警能否同时工作。';
    b.scale=targets.toLocaleString('en-US')+' 台 × '+samples.toLocaleString('en-US')+' 条 ÷ '+every+' 秒';
    b.variants=['拉取与按服务归并'+(plus?'，经日志缓冲、预聚合':'，保留两周以上'),
      '代理上报，按故障域合并，缩短热保留并直接查原始点'];
    const qps=pick(2,8,20),interval=step==='rollup'?Math.max(300,every):every;
    const readMs=2000*range*3600/interval*.001/1000;
    const batch=flow('src','目标样本',local,800,'discover collect',{
      type:'event',kb:size,clock:'steady',every,api:300,need:'discover collect tsdb_write',min:{tsdb_write:size},note:'每个信封包含该目标一次采集的全部样本。'});
    b.roles.src.bind=n=>{n.p.rps=local;n.p.kb=size;n.clock={mode:'steady',every,offset:0};};
    app('discover','服务发现',.15,'custom',{},'按目标清单记录预期成员。主动模式在这里登记心跳。');
    app('collect','指标采集器',.25,'convert',{copies:pro?2:1},'拉取或接收上报，校验标签并划到本区。');
    b.load('discover',mode==='push'?.05:.15,local/1024);
    b.load('collect',samples*(mode==='push'?.0003:.0006),loss==='probe'?local/64:0);
    const log=queue('log','采集缓冲','kafka',{early:true,buffer:4000},{retention:2},'使短暂的写入阻塞变为可观测的积压。');
    log.optional=!plus||alt;
    const roll=part('roll','流式预聚合','flink',{ms:.6,windowMs:0},{stateMB:64},'保留原始批次，并维护可供历史查询使用的汇总。');
    roll.optional=!plus||alt;
    const ts=part('tsdb','时序库','prometheus',{lanes:12},{series,interval:every,samples,days},
      '写入与查询共用一份内存、磁盘和执行槽。这里的 Prometheus 表示分区内本地 TSDB。');
    ts.bind=n=>{n.tune={...n.tune,series,interval:every,samples,days};};
    if(plus&&!alt)line('collect log roll tsdb');else line('collect tsdb');
    anchor('tsdb');
    flow('dash','仪表盘',qps,320,'query cache tsdb',{need:'query @cache|tsdb_read',note:'查本区 2,000 条序列。缓存未命中才争用时序库。'});
    app('query','查询前端',.9,'query');
    part('cache','结果缓存','redis',{hit:65},{},'仪表盘可复用结果。告警评估直接查询最新数据。');
    wire('cache','tsdb',{access:'read',kb:.25,label:'时间范围查询'});
    flow('tick','规则时钟',1,500,'rule tsdb',{type:'event',clock:'pulse',every:evalSec,offset:0,need:'rule tsdb_read'});
    b.roles.tick.bind=n=>{n.clock={mode:'pulse',every:evalSec,offset:0};};
    app('rule','规则评估',1,'alarm',{},'读取最新状态。连续超过 for 才触发下方的通知流。');
    wire('rule','tsdb',{access:'read',kb:.125,label:'最新窗口'});
    flow('alarm','触发告警',1,2000,'router channel',{type:'event',clock:'pulse',every:60,triggered:true,once:['channel'],
      note:'只有规则进入 firing 状态并等完分组窗口，才开始一次或多次真实的通知调用。'});
    b.signals=[['rule','alarm','触发并等待分组']];
    app('router','告警路由',.6,'custom',{},'按本题的服务或故障域分组，过滤被抑制或静默的目标。');
    app('channel','值班渠道',9,'notify',{lanes:4},'渠道确认表示通知交付。值班人员是否阅读需要人工验证。');
    anchor('channel');
    if(plus){
      flow('archive','归档时钟',1,2000,'compact tsdb',{type:'event',every:15,clock:'pulse',need:'compact tsdb_read cold_put'});
      app('compact','降采样归档',4,'convert',{policy:'serial'},'先读热库，再将历史汇总写到对象存储。');
      part('cold','历史块','s3',{},{action:'put'},'长期留存按 5 分钟聚合点估算。');
      wire('compact','tsdb',{access:'read',label:'回读热块'});
      wire('compact','cold',{kb:Math.max(1,series*2/1024/20),label:'汇总块',access:'write'});
    }
    if(pro){
      flow('watch','外部探测',1,500,'watchdog',{type:'event',clock:'pulse',every:10});
      app('watchdog','独立心跳',.35,'custom',{},'从另一台机器检查监控心跳，避免随被监控系统一同沉默。');
    }
    // A range scan and a rule evaluation use the same TSDB service slots,
    // but ask for different amounts of work. Resolve by incoming role.
    b.load('tsdb',0,0,0);
    b.effects.tsdb.read={cache:readMs,rule:.4,compact:series/100000,default:readMs};
    b.host('tsdb','时序分区',{cores:4,ram:pick(4096,8192,8192),reserve:512,storage:pick(100,320,512),diskMB:250,nic:5000});
    const incident=4000,limit=pick(45,38,30),affected=pick(4,80,500);
    // A target sampled just before the incident is observed one period
    // later. The latest completed ingest and evaluation are both required.
    b.react=({key,begin,now,emit,journal:j})=>{
      if(key==='src'&&begin>=incident+every*1000)j.sample??=now;
      if(key==='tick'&&j.sample!=null&&begin>=j.sample){
        j.pending??=now;j.firstEvaluation??=begin;
        if(j.fire==null&&begin>=j.firstEvaluation+hold*1000){
          j.fire=now;
          const pages={service:1,zone:2,raw:affected,mute:0}[group];
          j.requested=pages;
          if(pages)emit('alarm',now+wait*1000,pages);
        }
      }
      if(key==='alarm')j.received??=now;
    };
    b.expect('故障到渠道确认','≤ '+limit+' 秒');
    b.expect('抖动与通知风暴','1–2 条，规则条件持续命中至少 4 秒');
    b.expect('样本完整与新鲜','周期 ≤ '+pick(15,15,10)+' 秒，覆盖本区全部序列，写入达到该轮按时目标');
    if(b.plus)b.expect('服务从发现清单消失','区分无样本与真实的零');
    if(b.plus)b.expect('历史数据可查','至少 7 天热数据，先读热块再归档');
    if(b.pro)b.expect('监控本身失联','监控主机失效后仍有独立观测');
    test(({check,fact,event,result,lanes,laneRows,active,independent,node,tune,f,order})=>{
      const j=result.journal;
      const latency=j.received==null?null:(j.received-incident)/1000;
      const pages=lanes.alarm.counts.channel||0;
      const actual=lanes.src.delivered*samples*cells/Math.max(1,result.inputSeconds);
      const estimate=samples*targets/every;
      fact('采样周期',every,'秒','每台目标的采集间隔。');
      fact('每批样本',samples,'条','同一目标的全部序列。');
      fact('目标采集',estimate,'样本/s',b.scale);
      fact('成功写入',actual,'样本/s','按输入窗口折算，包含排空。');
      fact('活跃序列',targets*samples,'条','同名指标配上不同标签组合，各自占用时序库资源。');
      fact('热块估算',estimate*86400*days*2/1073741824,'GiB','每样本 2 B，只计原始数据块。');
      fact('每区热块',estimate*86400*days*2/1073741824/cells,'GiB','只含原始数据块，还要给 WAL、索引和临时文件留空间。');
      fact('查询额外 CPU',readMs,'ms/次','本区一次未命中的范围查询。');
      fact('首次送达',latency,'秒','从第 4 秒服务发生故障算起，含采集相位、评估、分组、排队和发送。');
      fact('渠道收到',pages,'条',affected+' 个受影响目标，要求收到 1–2 条可行动通知。');
      const at=t=>t==null?'未发生':f(t/1000,3)+' s';
      event('4 s','故障开始','同一服务的 '+affected+' 个目标出现异常');
      event(at(j.sample),'发现异常样本','计入最不利的一次采集相位');
      event(at(j.pending),'首次命中规则','进入 pending，等待持续 '+hold+' 秒');
      event(at(j.fire),'规则触发','进入 firing，等待分组 '+wait+' 秒');
      event(at(j.received),'渠道确认',pages+' 条通知送达');
      check('故障到渠道确认',latency!=null&&latency<=limit,latency==null?'未收到':f(latency,3)+' 秒',
        '分开查看采样间隔、规则等待和通知排队。缩短评估间隔会增加时序库读量。','src tick rule channel');
      check('抖动与通知风暴',pages>=1&&pages<=2&&hold>=4,pages+' 条 · for '+hold+' 秒',
        '先按服务或故障域分组，再保留足够的持续窗口。全局静默会漏掉根因。','rule router channel');
      const written=laneRows.find(l=>l.key==='src');
      check('样本完整与新鲜',every<=pick(15,15,10)&&tune('tsdb').series===series&&written.pass,
        '周期 '+every+' 秒 · 按时写入 '+f(written.good)+' / '+f(written.sent)+' 批',
        written.pass?'缩短采集间隔或核对每区序列数。':'检查每区热块和可用磁盘、活跃序列内存与写入积压。增加分区可以减小每区压力。','src collect tsdb');
      if(plus){
        const missing=loss==='probe'&&active('discover');
        check('服务从发现清单消失',missing,missing?'报告目标失联':loss==='zero'?'被记成零':'已消失，未报警','独立维护预期目标和最后心跳。主动推送也要清除过期目标。','discover collect');
        const saved=order('archive','tsdb_read','cold_put');
        check('历史数据可查',days>=7&&active('cold')&&saved&&(step==='raw'||active('roll')||active('compact')),
          days+' 天热数据 · '+(active('cold')?saved?'先读热块再归档':'缺少先读凭据':'无归档'),
          '归档任务要先读热块，再将摘要送到对象存储。','cold compact tsdb');
      }
      if(pro){
        const safe=active('watchdog')&&independent('watchdog tsdb')&&independent('watchdog collect')&&independent('watchdog rule');
        check('监控本身失联',safe,safe?'探针位于独立主机':'探针缺失或共用故障域',
          '把探针放到独立主机。此处验证主机隔离，真实部署还要隔离供电、网络和通知渠道。','watchdog rule tsdb collect');
      }
    });
  });
})();
