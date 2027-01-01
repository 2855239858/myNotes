(() => {
  'use strict';
  const L=globalThis.DesignLab,A=L.Arch;
  A.define('vod',b=>{
    b.guidance={
      gate:'完整档可以独立播放。等待所有清晰度增加首发时间，过早列出尚未写好的片段又会造成缺片。',
      version:'同一视频会改版，也有不同清晰度。缓存键决定哪些播放请求可以安全地复用分片。'
    };
    b.trials=[
      ['gate','ready','先发已完整的一档，首个可见清单会提前吗？'],
      ['gate','any','任一分片到达就发布，第一位观众点播时清单中的片段齐了吗？']
    ];
    b.pairs={encode:'segments_put'};
    b.dependencies={
      src:['accept raw_put jobs publish raw_get fan encode manifest_write','fan segments_put manifest_write'],
      play:['start manifest_read cdn'],
      repair:['retry raw_get encode segments_put']
    };
    const {app,queue,part,db,flow,wire,anchor,choose,test,pick,plus,pro,alt}=b;
    b.headline='从原片上传到首片可播。某档清晰度转码失败时，播放清单不得承诺还不存在的分片。';
    b.variants=['等待所有清晰度就绪后发布','先发布完整档，后台补齐高码率档'];
    const gate=choose('gate','清单发布',{all:'等所有档完成',ready:'仅列出已完整的档',any:'任一分片到达就发布'},'all','ready');
    const versions=choose('version','播放器缓存键',{asset:'视频、版本与清晰度',url:'只有视频号'},'asset');
    const rate=pick(3,7,12),tracks=pick(2,3,4);
    app('accept','上传编排',1.1,'sync',{policy:'serial'});
    part('raw','原片存储','s3',{},{action:'put'});
    queue('jobs','转码调度','sqs',{consumers:12,prefetch:4});
    app('encode','多档转码',75,'encode',{lanes:8,copies:pick(1,2,3),kb:64});
    part('segments','可播分片','s3',{readMB:500},{action:'put'});
    app('publish','清单生成',1,'sync',{policy:'serial'});
    app('fan','并行转码编排',.4,'custom',{policy:'parallel'},'从存储取回原片，再把同一片段发给多档转码任务。');db('manifest','播放清单',15);
    flow('src','上传原片段',rate,1600,'accept raw',{kb:180,api:120,
      need:'accept raw_put jobs publish raw_get fan encode:'+tracks+' segments_put:'+tracks+' manifest_write',
      min:{raw_put:180,raw_get:180,encode:180,segments_put:64},once:['manifest']});
    wire('accept','raw',{access:'write'});wire('accept','jobs',{kb:.4,label:'原片位置'});
    wire('jobs','publish');wire('publish','raw',{access:'read',kb:180,label:'回读原片'});
    wire('publish','fan',{kb:180});wire('fan','encode',{calls:tracks,kb:180,label:'多档任务'});
    wire('encode','segments',{access:'write'});wire('publish','manifest',{access:'write',kb:.4,label:'就绪后提交'});
    app('start','播放器启动',.7,'query',{policy:'serial'});
    part('cdn','边缘缓存','cdn',{hit:85,kb:64});
    flow('play','首片播放',rate*10,180,'start manifest',{need:'start manifest_read cdn @cdn|segments_get',min:{segments_get:64}});
    wire('start','manifest',{access:'read'});wire('start','cdn');wire('cdn','segments',{access:'read'});
    if(plus){
      flow('repair','缺片核验',1,800,'retry raw',{type:'event',clock:'pulse',every:3,need:'retry raw_get encode segments_put'});
      app('retry','补齐缺片',2,'sync',{policy:'serial'});wire('retry','raw',{kb:180,access:'read'});wire('retry','encode',{kb:180});
    }
    anchor('manifest','segments');b.scale=tracks+' 档并发转码，同时提供播放流量';
    b.load('publish',gate==='ready'?2.1:.55,gate==='ready'?48:8);
    b.hazard={key:'encode',kind:pro?'one':'slow',seconds:2,factor:2};
    b.expect('清单不引用缺片','所有已列出的档必须完整，先存片再提交清单');
    if(b.plus)b.expect('不同版本互不混播','相同片号的不同清晰度与版本不能串用');
    test(({check,event,fact,order,lanes})=>{
      const release=gate==='all'?900:gate==='ready'?320:80,missing=gate==='any'?2:0;
      event('80 ms','低码率首片就绪','中间仍缺两片');
      event('320 ms','低码率齐全','高码率缺第 2 片');
      event('900 ms','所有分片齐全','所有档均可发布');
      fact('首个可见清单',release,'ms','固定缺片反例的发布时刻。画布按整组转码完成记后台交付。');
      fact('平均每笔转码',lanes.src.sent?(lanes.src.counts.encode||0)/lanes.src.sent:0,'档');
      const unmatched=(lanes.src.unpaired||0)+(lanes.repair?.unpaired||0);
      fact('无对应转码的写入',unmatched,'次','每个转码分支各自产出一份可播分片，其他档位可以继续执行。');
      check('清单不引用缺片',!missing&&!unmatched&&order('src','segments_put','manifest_write')&&order('src','raw_put','jobs')&&order('src','raw_get','fan'),
        '最早发布 '+release+' ms · 缺 '+missing+' 片 · 无对应转码 '+unmatched+' 次',
        unmatched?'把每档分片写入接到该档转码的下游。每档独立完成后即可存片。':'上传端和清单发布端按顺序等待，至少有一个完整档才开放播放。','accept raw jobs publish encode segments manifest');
      if(plus)check('不同版本互不混播',versions==='asset',versions==='asset'?'档位和版本独立':'复用了旧分片','给分片路径加入版本和档位，切换清单前保证对应分片可读。','cdn manifest');
    });
  });
  A.define('video',b=>{
    b.guidance={
      key:'不同音轨或版本可能都有第 1 片。缓存命中只有在内容也匹配时才能算成功。',
      adapt:'码率越高，每秒播放需要的字节越多。网络变慢后可暂时降低画质，或用预存的缓冲抵消缺口。'
    };
    b.trials=[
      ['adapt','fixed','带宽下降后坚持最高画质，缓冲还能支撑多久？'],
      ['buffer',15,'先缓冲 15 秒，画质、卡顿和启动约束各有什么变化？']
    ];
    b.dependencies={
      index:['manifest origin_get'],
      telemetry:['qoe report_write']
    };
    const {app,part,flow,wire,anchor,choose,test,pick,alt,plus,pro}=b;
    b.headline='边缘命中率很高时，慢速客户端仍然会卡顿。把分片下载时间、播放器缓冲与源站负载分开看。';
    b.variants=['单层边缘缓存，较短启动缓冲','增加区域缓存与缓冲，换取冷启动期间的稳定性'];
    const token=choose('key','分片键',{track:'影片、版本、清晰度、音轨和片号',number:'只有片号'},'track');
    const adapt=choose('adapt','带宽下降',{lower:'降低一档码率',fixed:'固定最高码率'},'lower','fixed');
    const buffer=b.num('buffer','初始缓冲','秒',1,30,5,12,'八段视频，每段播放四秒，高码率每段下载五秒。低码率下载三秒。');
    const rate=pick(18,42,90);
    part('edge','边缘分发','cdn',{hit:85,kb:256});
    part('region','区域缓存','cdn',{hit:70,kb:256}).optional=!alt;
    part('origin','分片源站','s3',{readMB:500});
    flow('src','分片下载',rate,220,alt?'edge region origin':'edge origin',
      {kb:.25,need:'edge @edge|@region|origin_get',min:{origin_get:256}});
    wire(alt?'region':'edge','origin',{access:'read',label:'回源分片'});
    app('manifest','清单解析',1.1,'query');
    flow('index','清单读取',pick(2,6,16),200,'manifest origin',{need:'manifest origin_get'});
    wire('manifest','origin',{access:'read',kb:3});
    if(plus){
      app('qoe','卡顿分析',1.4,'convert');b.db('report','播放体验',100);
      flow('telemetry','播放心跳',pick(2,8,18),300,'qoe report',{type:'event',clock:'steady',need:'qoe report_write'});
    }
    b.load('manifest',adapt==='lower'?.4:0);b.hazard={key:'origin',kind:'slow',factor:4};
    anchor('origin');
    b.expect('可连续播放','零卡顿，初始缓冲 ≤ 12 秒');
    if(b.plus)b.expect('音轨隔离','同片号可有不同音轨和版本');
    test(({event,check,fact,lanes})=>{
      let left=buffer,stalls=0,lower=0;
      for(let i=1;i<=8;i++){
        const low=adapt==='lower'&&left<=5;
        const seconds=low?3:5;if(low)lower++;
        stalls+=Math.max(0,seconds-left);left=Math.max(0,left-seconds)+4;
        if([1,4,8].includes(i))event('第 '+i+' 片','下载 '+seconds+' 秒 · 可播放 4 秒','缓冲 '+left+' 秒 · 累计卡顿 '+stalls+' 秒');
      }
      fact('固定回放卡顿',stalls,'秒');fact('低码率片数',lower,'片');
      fact('分片回源率',100*(lanes.src.counts.origin||0)/Math.max(1,lanes.src.sent),'%','仅分片下载，不含清单读取。');
      check('可连续播放',stalls===0&&buffer<=12,'卡顿 '+stalls+' 秒，启动缓冲 '+buffer+' 秒',
        '缓存只能改善服务端取片。再检查用户吞吐与码率，适时降档或增加有限的启动缓冲。','manifest edge');
      if(plus)check('音轨隔离',token==='track',token==='track'?'分开缓存':'同片号串音轨',
        '把会改变内容的维度放入缓存键，同时避免无关字段降低复用。','edge region');
    });
  });
  A.define('mail',b=>{
    b.guidance={
      retry:'同一封邮件的多个收件人可分别成功、暂时失败或永久失败。决定重发哪些目的地址。',
      unknown:'正文可能已被远端接收，最后的确认却没到达。强行判定成功或失败都可能造成错误。',
      cursor:'邮箱重建后旧 UID 可能重新分配。同步进度要与当前邮箱的有效代次对应。'
    };
    b.trials=[
      ['retry','all','三名收件人的结果不同，重新发送整封邮件会额外触达谁？'],
      ['unknown','ok','提交正文后连接中断，直接标记成功会掩盖什么？']
    ];
    b.dependencies={
      src:['jobs dispatch relay status_write'],
      in:['incoming body_put mailbox_write'],
      client:['sync mailbox_read body_get'],
      retry:['redrive status_read relay']
    };
    const {app,part,db,queue,flow,wire,anchor,choose,test,pick,alt,plus,pro}=b;
    b.headline='同一封邮件有多个收件人。区分下一跳接收、临时拒绝、永久拒绝，以及邮箱真正可见。';
    b.variants=['按收件人记录结果，异步处理临时失败','分区队列与更高的每域发送并发'];
    const retry=choose('retry','重试粒度',{recipient:'逐收件人状态',all:'重新发送整封',none:'一律不重试'},'recipient');
    const unknown=choose('unknown','正文提交后断线',{track:'标记结果未知并追查',ok:'假定成功',fail:'当成永久失败'},'track');
    const cursor=choose('cursor','邮箱游标',{epoch:'邮箱代次与 UID',uid:'只保存 UID'},'epoch');
    const rate=pick(12,36,80);
    queue('jobs','发件队列',alt?'kafka':'rabbit',alt?{partitions:32,consumers:32}:{consumers:12,prefetch:4});
    app('dispatch','按域投递',1,'custom',{policy:'serial'});
    part('relay','SMTP 中继','smtp',{lanes:32,copies:pro?2:1},{domains:3,perDomain:alt?12:8});
    db('status','收件人状态',100);
    flow('src','发送邮件',rate,700,'jobs dispatch relay',{type:'event',api:80,need:'jobs dispatch relay status_write',kb:6});
    wire('dispatch','status',{access:'write',kb:.4});
    app('incoming','收件处理',1.5,'sync',{policy:'serial'});
    part('body','正文与附件','s3',{},{action:'put'});db('mailbox','邮箱索引',60);
    flow('in','入站邮件',rate,180,'incoming body',{kb:12,need:'incoming body_put mailbox_write'});
    wire('incoming','body',{access:'write'});wire('incoming','mailbox',{kb:.5,access:'write'});
    if(plus){
      app('sync','邮箱同步',1,'sync',{policy:'serial'});
      flow('client','同步邮件',rate,150,'sync mailbox',{need:'sync mailbox_read body_get'});
      wire('sync','mailbox',{access:'read'});wire('sync','body',{kb:12,access:'read'});
    }
    if(pro){
      flow('retry','重试扫描',1,350,'redrive status',{type:'event',clock:'pulse',every:3,need:'redrive status_read relay'});
      app('redrive','暂拒重试',2,'sync',{policy:'serial'});wire('redrive','status',{access:'read'});wire('redrive','relay');
    }
    anchor('relay','mailbox');b.hazard={key:'relay',kind:pro?'one':'slow',factor:2};
    b.load('dispatch',retry==='recipient'?.65:0,unknown==='track'?8:0);
    b.expect('按收件人结算','只重试 451，断线结果另行追查');
    b.expect('入站可见性',plus?'先存正文再发布索引，代次变化后重建游标':'先存正文再发布索引');
    test(({check,fact,event,order})=>{
      const codes=[250,451,550],again=codes.filter(c=>retry==='all'||retry==='recipient'&&c===451);
      for(const code of codes)event('RCPT '+code,code===250?'收件地址已接受':code===451?'临时拒绝':'永久拒绝',again.includes(code)?'将重试':'不重试');
      event('DATA','正文发完，最终回复丢失',unknown==='track'?'保留未知状态':'错误推断了终态');
      fact('需重试的地址',again.length,'个');
      check('按收件人结算',again.length===1&&again[0]===451&&unknown==='track',again.join('、')||'无重试','记录每个收件人的状态。下一跳接收不等于收件人已读。','relay status dispatch');
      const saved=order('in','body_put','mailbox_write');
      check('入站可见性',saved&&(!plus||cursor==='epoch'),
        (saved?'先存正文再发布索引':'缺少先存正文的凭据')+(plus?(cursor==='epoch'?' · 同步含邮箱代次':' · 旧游标可能漏信'):''),
        '写入顺序需要可验证的完成凭据。'+(plus?'邮箱重建后旧 UID 不能独立标识新邮件。':''),'body mailbox sync incoming');
    });
  });
})();
