(() => {
  'use strict';
  const L=globalThis.DesignLab,A=L.Arch;
  A.define('chat',b=>{
    b.guidance={
      cursor:'最大序号不代表之前的消息都到了。跟踪缺口能精确补发，但必须保存额外状态。',
      scope:'手机已读不表示电脑已经持有那条消息。账号的阅读状态和设备的接收进度用途不同。'
    };
    b.trials=[
      ['cursor','max','83 比 82 先到，设备按最大序号开始续传，会漏掉哪条消息？'],
      ['cursor','gap','用缺口集合替代连续游标，收到 83 时还要额外记录什么？']
    ];
    b.dependencies={
      src:['socket history_write bus push'],
      join:['reconnect history_read push'],
      receipt:['ack state_write']
    };
    const {part,app,queue,db,flow,wire,choose,test,anchor,pick,plus,alt,pro}=b;
    b.headline='群消息先存历史，再向在线设备广播。设备掉线重连时要补齐缺口，同时避免重复展示。';
    b.variants=['每台设备维护连续游标，队列异步广播','按缺口集合补发，日志分区承接广播峰值'];
    const cursor=choose('cursor','同步位置',{prefix:'连续收到的最大序号',gap:'记录最大序号与缺口',max:'仅最大序号'},'prefix','gap');
    const scope=choose('scope','阅读与接收',{device:'设备接收进度独立',account:'全账号共享一个接收游标'},'device');
    const targets=pick(2,4,8),rate=pick(15,45,80);
    part('socket','连接接入','socket',{policy:'serial',ms:.5,copies:pro?2:1},{idle:pick(300,2000,10000)});
    db('history','会话历史',80,'mysql postgres',{lanes:16});
    queue('bus','在线广播',alt?'kafka':'rabbit',{consumers:16,...(alt?{partitions:16}:{prefetch:8})});
    app('push','设备推送',1,'notify',{lanes:24,copies:pro?2:1});
    flow('src','群聊消息',rate,400,'socket history',{type:'event',api:75,need:'socket history_write bus push:'+targets,once:['history']});
    wire('socket','history',{access:'write'});wire('socket','bus',{label:'已存消息'});
    wire('bus','push',{calls:targets,label:'在线设备'});
    app('reconnect','缺口补齐',1,'sync',{policy:'serial'});
    flow('join','设备重连',pick(4,12,32),180,'reconnect history',{need:'reconnect history_read push'});
    wire('reconnect','history',{access:'read'});wire('reconnect','push');
    if(plus){
      app('ack','合并回执',.55,'dedup');db('state','设备游标',100);
      flow('receipt','设备确认',rate*targets,150,'ack state',{type:'event',need:'ack state_write'});
      b.trigger('push','receipt',{origin:'src',label:'设备收到新消息',delayMs:20});
    }
    b.scale='每条新消息 → '+targets+' 个在线设备';
    b.load('reconnect',cursor==='gap'?.2:.65,cursor==='gap'?48:4);
    b.load('push',scope==='device'?.1:0);
    b.hazard={key:'push',kind:pro?'one':'slow'};anchor('history','push');
    b.expect('补齐与去重','本设备新增 82、83 各一次');
    b.expect('先持久再广播','历史同步刷盘后广播，重连先读缺口再推送');
    test(({fact,check,event,order,lanes,tune})=>{
      const messages=new Set([81]);let head=scope==='device'?81:83;
      for(const id of [83,83,82]){
        if(id>head)messages.add(id);
        if(cursor==='max')head=Math.max(head,id);else while(messages.has(head+1))head++;
        let contiguous=81;while(messages.has(contiguous+1))contiguous++;
        event('收到 '+id,'另一设备已经读到 83',(cursor==='gap'?'记录最大序号 '+Math.max(head,...messages):'记录游标 '+head)+' · 连续进度 '+contiguous+
          (cursor==='gap'&&messages.has(83)&&!messages.has(82)?' · 缺 82':'')+' · 已有 '+[...messages].sort().join('、'));
      }
      fact('每笔实际推送',(lanes.src.counts.push||0)/Math.max(1,lanes.src.sent),'次','调用次数由引擎记录，设备身份另由乱序样本检验。');
      check('补齐与去重',messages.size===3&&head===83,messages.size-1+' 条新消息 · 游标 '+head,'不能让另一台设备的已读位置覆盖本机缺口。先推进连续游标，或另存缺口。','ack state reconnect push');
      const durable=tune('history').flush==='sync',ordered=order('src','history_write','bus'),resumed=order('join','history_read','push');
      check('先持久再广播',durable&&ordered&&resumed,
        !durable?'未等待历史刷盘':!ordered?'广播可能先发生':!resumed?'补齐前就发送':'先存后发，先读后推',
        '串行安排持久化和派发，设备确认和服务端接受分开记录。','socket history bus reconnect');
    });
  });
  A.define('notify',b=>{
    b.guidance={
      retry:'供应商收到请求并不保证调用者收到确认。可以复用稳定键，也可以先查回执，前提是对方支持。',
      consent:'排队中的通知可能在用户退订后才发出。发送前复核需要额外的状态读取。'
    };
    b.trials=[
      ['consent','enroll','用户在排队后退订，只在提交时检查会多发几次？'],
      ['retry','blind','供应商确认丢失，直接重发后供应商会接受几次？']
    ];
    b.dependencies={
      src:['compose work dispatch preferences_read push','preferences_read mail'],
      out:['update preferences_write'],
      status:['settle receipt_write']
    };
    const {part,app,db,queue,flow,wire,anchor,choose,test,pick,alt,plus,pro}=b;
    b.headline='一笔通知发往多个渠道。退订、过期和供应商接受后断线时，哪些应该送，哪些必须停？';
    b.variants=['按渠道持久化发送身份，短重试后转人工','分区日志缓冲，供应商状态查询后再决定重试'];
    const retry=choose('retry','供应商结果未知',{stable:'稳定发送键与去重',lookup:'按回执查询',blind:'直接重新发送'},'stable','lookup');
    const preferences=choose('consent','偏好检查',{send:'发送时检查',enroll:'提交时检查'},'send');
    const ttl=b.num('ttl','消息寿命','秒',1,600,30,45,'训练样本在第 8 秒送达，第 60 秒已经失去价值。');
    const rate=pick(22,70,120);
    app('compose','生成通知',.8,'custom');
    queue('work','待发任务',alt?'kafka':'rabbit',{consumers:24,...(alt?{partitions:24}:{prefetch:4})});
    app('dispatch','偏好与路由',.85,'auth',{policy:'serial'});
    db('preferences','订阅偏好',10);
    app('push','推送渠道',4,'notify',{lanes:14});
    flow('src','通知请求',rate,550,'compose work dispatch preferences',{type:'event',api:50,
      need:'compose work dispatch preferences_read push'+(plus?' mail':''),once:['push','mail']});
    wire('dispatch','preferences',{access:'read'});wire('dispatch','push',{label:'应用推送'});
    flow('out','用户退订',pick(1,4,10),100,'update preferences',{need:'update preferences_write'});
    app('update','更新偏好',.7,'auth');wire('update','preferences',{access:'write'});
    if(plus){
      part('mail','邮件渠道','smtp',{lanes:30},{domains:4});
      wire('dispatch','mail',{label:'邮件副本'});
      db('receipt','回执与死信',100);app('settle','状态归并',.8,'dedup');
      flow('status','渠道回执',rate*2,140,'settle receipt',{type:'event',need:'settle receipt_write'});
      b.trigger('push','status',{origin:'src',label:'推送回执',delayMs:15});
      b.trigger('mail','status',{origin:'src',label:'邮件回执',delayMs:40});
    }
    b.hazard={key:'push',kind:pro?'one':'slow',factor:4};anchor('push');
    b.load('dispatch',retry==='lookup'?1.2:.45,preferences==='send'?4:0);
    b.load('work',0,0,rate*ttl/1024);
    b.expect('时效与退订','只给甲，发送前检查偏好，消息寿命在 9–60 秒之间');
    b.expect('未知回执不重复触达','只产生一次业务效果');
    test(({event,fact,check,order})=>{
      let sent=0,wrong=0;
      for(const [id,t,revoked] of [['甲',8,false],['乙',7,true],['丙',60,false]]){
        const allow=t<ttl&&(!revoked||preferences==='enroll');
        const times=allow?(retry==='blind'?2:1):0;
        sent+=times;if(id!=='甲')wrong+=times;
        event(t+' s',id+(revoked?' 已退订':t===60?' 已过业务期限':' 供应商收下，答复丢失'),'供应商接受 '+times+' 次');
      }
      fact('错误触达',wrong,'次');
      check('时效与退订',!wrong&&ttl>8&&ttl<=60&&order('src','preferences_read','push')&&(!plus||order('src','preferences_read','mail')),
        wrong+' 次误发 · 寿命 '+ttl+' 秒',
        '出队时校验订阅版本和时效，避免已退订、已过期的通知继续发送。','preferences dispatch work');
      check('未知回执不重复触达',sent===1&&retry!=='blind',sent+' 次',
        '供应商支持时使用稳定发送键，或查询已接受状态。独立保留不能确定结果的记录。','dispatch push receipt');
    });
  });
  A.define('feed',b=>{
    b.guidance={
      plan:'写扩散把工作放在发布时，拉取把工作留给每次刷新。热门作者会把写入量放大很多倍。',
      gate:'内容可能在写入收件箱后被撤回。刷新时要处理权限变化和翻页期间的新帖。'
    };
    b.trials=[
      ['plan','pull','每次刷新都拉取作者列表，发布和刷新两条流的压力各往哪边走？'],
      ['plan','push','热门作者也提前扩散，单帖要增加多少写入？']
    ];
    b.dependencies={
      publish:['write posts_write events fan inbox_write'],
      src:['read inbox_read posts_read rank'],
      remove:['revoke posts_write']
    };
    const {app,queue,db,flow,wire,anchor,choose,pick,alt,plus,pro,test}=b;
    b.headline='普通作者和热门作者都能发帖。比较提前写入收件箱与读时合并，撤回的内容不能在翻页后重新出现。';
    b.variants=['普通作者写扩散，热门作者读时合并','每帖只存一个作者指针，刷新时拉取多位作者再排序'];
    const distribution=choose('plan','扩散策略',{hybrid:'热点读合并，其他写扩散',pull:'全部读时拉取',push:'全部提前写入'},'hybrid','pull');
    const visibility=choose('gate','可见性与分页',{verify:'读取时过滤并按稳定游标翻页',snapshot:'按写入时快照与页码'},'verify');
    const followers=pick(3,6,10),hot=pick(1000,100000,1000000),rate=pick(8,20,40);
    app('write','发帖编排',.85,'custom',{policy:'serial'});
    db('posts','作者时间线',25,'postgres mysql',{lanes:20});
    queue('events','分发日志','kafka',{consumers:16,partitions:16});
    app('fan','分发处理',1,'convert');
    db('inbox','读者收件箱',80,'mysql postgres',{lanes:24,writeMs:1.5});
    flow('publish','作者发帖',rate,500,'write posts',{api:90,need:'write posts_write events fan inbox_write:'+(distribution==='pull'?1:followers)});
    wire('write','posts',{access:'write'});wire('write','events');wire('events','fan');
    wire('fan','inbox',{access:'write',calls:distribution==='pull'?1:followers,label:distribution==='pull'?'作者索引指针':'候选帖子'});
    app('read','候选合并',1.1,'query',{policy:'serial'});
    app('rank','过滤与排序',3.2,'rank',{lanes:16});
    flow('src','首页刷新',rate*6,180,'read inbox',{need:'read inbox_read posts_read:'+(distribution==='pull'?3:1)+' rank'});
    wire('read','inbox',{access:'read'});wire('read','posts',{access:'read',calls:distribution==='pull'?3:1});wire('read','rank');
    if(plus){
      app('revoke','撤回内容',1,'auth');
      flow('remove','撤回请求',pick(1,4,8),120,'revoke posts',{need:'revoke posts_write'});
      wire('revoke','posts',{access:'write'});
    }
    b.primary='src';b.hazard= {key:'rank',kind:pro?'one':'slow'};
    b.load('fan',distribution==='push'?hot*.002:.08);
    b.load('rank',distribution==='pull'?3.2:visibility==='verify'?.9:.2);
    anchor('posts','rank');
    b.expect('撤回与稳定分页','次页 5、4，读取候选后过滤和排序');
    b.expect('热门作者写放大','热门作者单帖写入不超过 100 份');
    test(({check,event,fact,lanes,order})=>{
      const written=distribution==='push'?hot:1;
      const collected=[8,7],next=[10,8,7,6,5,4];
      const page=visibility==='verify'?next.filter(id=>id<7&&id!==6).slice(0,2):next.slice(2,4);
      const unique=new Set([...collected,...page]);
      event('首屏','读取 8、7，随后新增 10、撤回 6','旧游标停在 7');
      event('翻页','下一页返回 '+page.join('、'),unique.size+' 条不同记录');
      fact('热门作者单帖写入',written,'份','固定热门作者反例。普通作者扇出和拉取调用另由画布计算。');
      fact('每次刷新读取作者表',(lanes.src.counts.posts||0)/Math.max(1,lanes.src.sent),'次');
      check('撤回与稳定分页',page.join(',')==='5,4'&&order('src','posts_read','rank'),
        '次页 '+page.join('、'),'用稳定排序键续页，合并后检查撤回与权限并补足候选。','read rank posts');
      check('热门作者写放大',written<=100,'每帖 '+written+' 份',
        '把高扇出作者放到读路径合并，比较刷新时增加的查询开销。','fan read inbox');
    });
  });
})();
