(() => {
  'use strict';
  const L=globalThis.DesignLab,A=L.Arch;
  A.define('partition',b=>{
    b.guidance={
      move:'复制快照时仍会有新写入。追增量要保留变更历史，同步双写会增加前台写入工作。',
      guard:'路由切换后，旧客户端仍会向原节点发请求。拒绝旧任期或转发到新拥有者都要验证版本。'
    };
    b.trials=[
      ['move','dual','迁移时同时写入两处，前台同步和后台追赶各增加多少工作？'],
      ['move','snapshot','拷贝期间继续写入，只迁移最初快照会丢掉哪个版本？']
    ];
    b.dependencies={
      update:['controller epoch_write'],
      transfer:['copy one_read newShard_write']
    };
    const {part,app,db,flow,wire,anchor,choose,test,pick,plus,pro,alt}=b;
    b.headline='增加一个分片时，同时计算改归属的键、热点压力和追赶写入。旧路由不能覆盖已经确认的新值。';
    b.variants=['对照路由版本，拒绝旧任期写入','更多虚拟节点，旧请求转发给新所有者'];
    const change=choose('move','迁移写入',{delta:'拷贝后追增量',dual:'带版本双写',snapshot:'只拷贝初始快照'},'delta','dual');
    const guard=choose('guard','旧任期请求',{fence:'拒绝旧任期',forward:'带版本转发',accept:'在原分片照常确认'},'fence','forward');
    const rate=pick(70,210,390);
    part('route','分片路由','ring',{policy:'split',copies:pro?2:1},{tokens:alt?192:64,skew:pick(0,8,15)});
    const pieces=plus?['one','two','three']:['one','two'];
    for(const [i,key] of pieces.entries())db(key,'数据分片 '+(i+1),20,'mysql postgres',{lanes:12});
    flow('src','按键访问',rate,120,'route',{need:'route '+pieces.join('|')});
    for(const key of pieces)wire('route',key,{weight:1});
    app('controller','路由切换',1.2,'sync');db('epoch','分区表版本',100);
    flow('update','路由变更',1,220,'controller epoch',{clock:'pulse',every:3,type:'event',need:'controller epoch_write'});
    if(plus){
      app('copy','拷贝与追赶',1.2,'sync',{policy:'serial'});
      db('newShard','候选分片',100);
      flow('transfer','迁移批次',pick(2,12,32),300,'copy one',{clock:'steady',type:'event',need:'copy one_read newShard_write'});
      wire('copy','one',{access:'read',kb:32});wire('copy','newShard',{access:'write',kb:32});
    }
    b.load('controller',change==='snapshot'?.1:1.2);b.load('route',guard==='forward'?.12:.03);
    b.hazard={key:'route',kind:pro?'one':'slow'};anchor('epoch');
    b.expect('搬迁范围与热点','移动比例不超过均分值加 12 个百分点，最热不超过均值加 24 个百分点');
    b.expect('任期切换不丢确认','新任期仍可读到 v6');
    test(({check,fact,event,node,tune,d,active,order})=>{
      const n=node('route'),t=tune('route');
      const edges=d.edges.filter(e=>e.from===n?.id&&e.weight>0);
      const ids=new Set(d.nodes.filter(x=>pieces.includes(x.role)).map(x=>x.id));
      const valid=n?.p.policy==='split'&&edges.length>=pieces.length&&edges.every(e=>ids.has(e.to));
      const shift=valid?L.expansion(edges,t):null;
      const moved=shift?100*shift.moved/shift.keys:100;
      const hot=shift?Math.max(...shift.shares.values())*100:100;
      fact('改归属键占比',moved,'%','固定 4,096 个合成键，在当前路由上新增一个等权目标。');
      fact('最热分片',hot,'%','包含配置的额外单键热点。虚拟节点不能把一个键拆开。');
      const writes=Math.round(10000*.2*moved/100);
      fact('迁移期额外同步写',change==='dual'?writes:0,'次','另取 10,000 次均匀访问、20% 写入，按改归属键比例估算。增量日志把复制留给后台。');
      fact('迁移期后台追写',change==='delta'?writes:0,'次','同一批假设访问，只计复制后新增的写操作，不含初始拷贝。');
      event('切换前',change==='dual'?'同步给新旧分片':change==='delta'?'消费增量日志':'只复制一次',
        change==='dual'?'写入要等两侧确认':change==='delta'?'待追赶清零再切换':'快照以后有丢失风险');
      event('任期 1','新分片复制 v5，旧分片随后确认 v6',change==='snapshot'?'新分片停在 v5':'新分片追到 v6');
      let version=change==='snapshot'?5:6;
      if(guard==='accept')version=4;
      event('任期 2','旧路由携带 v4 重试','最终版本 v'+version);
      check('搬迁范围与热点',valid&&moved<=100/(pieces.length+1)+12&&hot<=100/pieces.length+24,
        '迁移 '+moved.toFixed(1)+'% · 最热 '+hot.toFixed(1)+'%',
        '连接多个独立分片，比较按数量取余和虚拟节点环。检查热键是否过于集中。','route '+pieces.join(' '));
      check('任期切换不丢确认',version===6&&(!plus||active('copy')&&order('transfer','one_read','newShard_write')),
        '读回 v'+version,'复制快照后继续同步增量。切换后拒绝过期版本，或由新主核验转发。','controller epoch copy newShard');
    });
  });
  A.define('kv',b=>{
    b.guidance={
      repair:'副本重新上线时可能缺少一段记录。先修复会延长不可用时间，直接参与读可能返回旧值。'
    };
    b.trials=[
      ['tombstone',24,'只保留一天删除记录，长时间离线的副本回来后旧值会复活吗？'],
      ['repair','direct','立即让刚上线的旧副本参与读，会引入什么风险？']
    ];
    b.dependencies={
      src:['put replicas_write'],
      getReq:['get replicas_read'],
      rejoin:['sync replicas_write']
    };
    const {app,db,flow,wire,choose,test,anchor,pick,plus,pro,alt}=b;
    b.headline='同一组副本同时承担读写。写入刚确认就掉一台时，读取要覆盖新版本，还要防止旧副本带回已删除的数据。';
    b.variants=['三个副本，读写各等两个','五个副本，读写各等三个，多占资源换更高的容错余量'];
    const repair=choose('repair','副本恢复',{catchup:'核对缺失版本后恢复',range:'按键范围修复后恢复',direct:'恢复后立刻读旧盘'},'catchup','range');
    const life=b.num('tombstone','删除标记保留','小时',1,720,48,36,'故障副本离线 24 小时，修复还需 2 小时。');
    const rf=alt?5:3,rate=pick(35,100,180);
    app('put','版本写入',.85,'sync');
    db('replicas','键值副本组',40,'cassandra',{copies:rf,lanes:16},
      {voters:rf,readCL:'majority',writeCL:'majority'});
    flow('src','写入键值',rate,150,'put replicas',{need:'put replicas_write',once:['replicas']});
    wire('put','replicas',{access:'write'});
    app('get','版本读取',.65,'query');
    flow('getReq','写后读取',rate*2,130,'get replicas',{need:'get replicas_read'});
    wire('get','replicas',{access:'read'});
    if(plus){
      app('sync','补齐版本',1.5,'sync');
      flow('rejoin','副本追赶',pick(2,12,28),220,'sync replicas',{type:'event',clock:'steady',need:'sync replicas_write'});
      wire('sync','replicas',{access:'write',kb:4});
    }
    b.hazard={key:'replicas',kind:'one',seconds:3};anchor('replicas');
    b.load('replicas',repair==='range'?.2:.05,0,life*rate*3600*24/1048576);
    b.expect('读写相交与可用性','副本集相交，副本分散，掉一台后仍能读写');
    b.expect('删除不复活','删除标记严格超过 26 小时，先修复再恢复服务');
    test(({check,event,fact,tune,node,a,active})=>{
      const n=node('replicas'),t=tune('replicas'),copies=t.voters||0;
      const r=n?L.required(n,t,'read'):0,w=n?L.required(n,t,'write'):0;
      const intersection=Math.max(0,r+w-copies);
      const distinct=new Set(a.plan.nodes.get(n?.id)?.usable.map(r=>r.host)).size;
      const available=Math.min(copies,distinct)-1;
      fact('最少重合副本',intersection,'份','仅限同一静态副本集和给定的单写历史。不能据此证明线性一致。');
      fact('可容离线副本',copies-Math.max(r,w),'份');
      event('写 v2','前 '+w+' 份确认','随后故障一台');
      event('立即读','选择尽量不相交的 '+r+' 份',intersection>0?'至少碰到一份新版本':'可能只读到 v1');
      event('26 小时后','旧副本恢复，检查删除标记',repair==='direct'||life<=26?'存在复活路径':'修复完成后才参与读取');
      check('读写相交与可用性',intersection>0&&Math.max(r,w)<=available&&copies>=3&&distinct>=copies,
        'R='+r+'，W='+w+'，RF='+copies+' · '+distinct+' 台',
        'ONE 降低等待，ALL 更容易停服。结合副本因子、主机数和故障后可用数选确认级别。','put get replicas');
      check('删除不复活',life>26&&repair!=='direct'&&(!plus||active('sync')),
        '保留 '+life+' 小时 · '+(repair==='direct'?'直接读旧盘':'先追赶'),
        '保留删除标记直到落后副本已修复，隔离未同步的节点。','sync replicas');
    });
  });
  A.define('ids',b=>{
    b.guidance={
      clock:'机器时间可能倒退。等待和拒绝会影响交付，继续使用倒退的时间可能重复使用已分配的编号。',
      lease:'旧实例可能只是暂停，稍后仍会继续发号。机器号复用需要能排除两个进程同时持有它。'
    };
    b.trials=[
      ['clock','ignore','让回拨后的时钟继续发号，有机会重复使用哪一段编号？'],
      ['lease','reuse','新机器立即复用旧编号，暂停的旧进程恢复后还会发生什么？']
    ];
    b.dependencies={
      src:['api generator'],
      renew:['lease registry_write'],
      watch:['watcher registry_read']
    };
    const {app,db,part,flow,wire,anchor,choose,test,pick,plus,pro,alt}=b;
    b.headline='每台机器按毫秒和本地序列生成一批编号。时钟倒退、租约转移及旧进程恢复都不能复用编号。';
    b.variants=['暂停到下一毫秒，靠租约阻止旧进程继续发号','回拨期间拒绝请求并换用新机器号，保留更大的序列空间'];
    const rollback=choose('clock','时钟回拨',{wait:'等到上一次时间之后',stop:'拒绝本批',ignore:'继续用旧时钟'},'wait','stop');
    const fence=choose('lease','机器号回收',{epoch:'核验租约代次',new:'新进程领取新编号',reuse:'马上重用编号'},'epoch','new');
    const rate=pick(80,250,500),batch=pick(16,128,512);
    app('api','发号请求',.35,'custom');
    part('generator','本地发号器','snowflake',{copies:2},{bits:alt?14:12,batch});
    flow('src','申请一批 ID',rate,55,'api generator',{once:['generator']});
    app('lease','租约协调',1.2,'auth');db('registry','机器号登记',100);
    flow('renew','租约续期',2,160,'lease registry',{clock:'pulse',every:3,type:'event',need:'lease registry_write'});
    if(plus){
      flow('watch','时钟采样',1,130,'watcher registry',{type:'event',clock:'pulse',every:2,need:'watcher registry_read'});
      app('watcher','回拨检测',.5,'custom');wire('watcher','registry',{access:'read'});
    }
    b.scale='每个请求领取 '+batch+' 个 ID';b.hazard={key:'generator',kind:'one',seconds:3};
    b.load('generator',rollback==='wait'?.04:0);b.load('lease',fence==='epoch'?.45:.15);
    anchor('generator','registry');
    b.expect('唯一性与机器号隔离','无重复，机器编号足够');
    b.expect('批次与序列边界','一批至少 '+batch+'，不超过 2 的序列位数次方');
    test(({event,fact,tune,node,check,lanes})=>{
      const t=tune('generator'),bits=t.bits||12;
      const machine=2**(22-bits),capacity=2**bits;
      const seen=new Set();let emitted=0,pause=0,rejected=0;
      const issue=(ms,m,seq)=>{
        const value=ms*2**22+m*capacity+seq;
        emitted++;event(ms+' ms','机器 '+m+' · 序号 '+seq,String(value)+(seen.has(value)?' 重复':''));seen.add(value);
      };
      issue(100,1,0);issue(101,1,0);
      if(rollback==='stop'){rejected++;event('100 ms','本地时钟回拨','拒绝本次申请');}
      else {pause=rollback==='wait'?2:0;issue(100+pause,1,0);}
      issue(103,1,0);
      if(fence==='epoch')event('103 ms','旧进程提交过期租约','拒绝继续发号');
      else issue(103,fence==='new'?2:1,0);
      fact('交付批次所含编号',lanes.src.delivered*(t.batch||0),'个');fact('回拨等待',pause,'ms');fact('主动拒绝',rejected,'批');
      check('唯一性与机器号隔离',seen.size===emitted&&node('generator')?.p.copies<=machine,
        '生成 '+emitted+' 个 · 唯一 '+seen.size,'时钟退回到历史刻度时等待或暂停。机器号转移要隔离旧进程。','generator lease');
      check('批次与序列边界',t.batch>=batch&&t.batch<=capacity, (t.batch||0)+' / '+capacity,'增加序列位可提高单毫秒能力，同时压缩机器号空间。','generator');
    });
  });
})();
