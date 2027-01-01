(() => {
  'use strict';
  const L=globalThis.DesignLab,A=L.Arch;
  A.define('short',b=>{
    b.guidance={
      alias:'两个客户端可能同时查到别名为空。最终由写入端决定是否允许创建，失败方还要收到明确结果。',
      revoke:'依赖过期时间能省掉逐次检查，也会延长撤销后的错误跳转窗口。'
    };
    b.trials=[
      ['ttl',60,'把目标缓存 60 秒，撤销后最久还可能错跳多久？'],
      ['alias','blind','两个用户同时申请同一短码，先查后写会让几人收到成功？']
    ];
    b.dependencies={
      src:['entry cache','entry events'],
      newLink:['create ids map_write'],
      remove:['expire map_write']
    };
    const {part,app,db,choose,anchor,wire,flow,test,pick,pro,alt,plus}=b;
    b.headline='短链创建成功后要稳定跳转。两个用户同时申请同一别名，以及撤销后缓存失效丢失，都不能把人送错地方。';
    b.variants=['唯一索引配合短期缓存，限制最坏错跳时间','条件创建，跳转前核对版本，允许更长缓存'];
    const write=choose('alias','别名冲突',{unique:'唯一约束',cas:'条件创建',blind:'先查后覆盖'},'unique','cas');
    const revoke=choose('revoke','撤销校验',{ttl:'到期后重新查库',version:'逐次核对失效版本'},'ttl','version');
    const ttl=b.num('ttl','目标缓存时间','秒',1,3600,5,60,'服务端撤销须在 5 秒内生效。核验版本假设每次都能读到最新值。浏览器缓存另作面试讨论。');
    const rate=pick(85,260,500);
    part('entry','跳转入口','gateway',{copies:pro?2:1});
    part('cache','短码缓存',alt?'memcached':'redis',{hit:80});
    db('map','短码映射',10,'mysql postgres',{lanes:16});
    flow('src','短码跳转',rate,90,'entry cache map',{need:'entry cache @cache|map_read'});
    wire('cache','map',{access:'read'});
    app('create','别名分配',.9,'order',{policy:'serial'});
    part('ids','唯一编号','snowflake');
    flow('newLink','创建短链',Math.ceil(rate/12),110,'create ids',{need:'create ids map_write'});
    wire('create','map',{access:'write',label:'条件创建'});
    if(plus){
      app('expire','撤销与失效',.75,'sync');
      flow('remove','撤销短链',pick(1,4,12),130,'expire map',{need:'expire map_write'});
      wire('expire','map',{access:'write'});
      part('events','跳转计数','flink',{ms:.4,keep:100,windowMs:30},{emit:'count'});
      b.queue('bus','点击日志','kafka',{partitions:100,consumers:100});
      b.line('entry bus events');b.lanes[0].need.push('events');
    }
    b.load('entry',revoke==='version'?.55:.02);b.load('cache',.1,ttl*rate*48/1048576);
    b.load('create',write==='blind'?0:.35);
    b.hazard={key:'entry',kind:pro?'one':'slow'};anchor('map');
    b.expect('别名唯一','同名并发申请只成功一笔');
    b.expect('撤销时限','失效丢失时错误跳转 ≤ 5 秒');
    test(({event,check,fact,order,lanes})=>{
      let owner='',accepted=0;
      for(const user of ['甲','乙']){
        if(!owner||write==='blind'){accepted++;owner=user;}
        event(user,'同时申请 /u','已确认 '+accepted+' 人，目标为'+owner);
      }
      const wrong=revoke==='ttl'?ttl:0;
      const collision=write==='unique'?'第二次插入被唯一约束拒绝':write==='cas'?'条件不成立，第二次创建未生效':'两个用户都收到成功';
      event('争用同一键','第二位申请者看到的结果',collision);
      fact('别名冲突',write==='unique'?'唯一性冲突':write==='cas'?'条件未满足':'错误覆盖','','两种原子方式都能阻止重复确认。选择取决于数据库是否支持条件创建。');
      event('撤销','失效事件未到达边缘','最坏仍可错跳 '+wrong+' 秒');
      fact('最坏错跳时间',wrong,'秒');fact('回源查询',lanes.src.counts.map_read||0,'次');
      check('别名唯一',accepted===1&&order('newLink','ids','map_write'),accepted+' 人收到创建成功',
        '把唯一性放到存储提交条件内，发号器本身不保护自定义别名。','create ids map');
      check('撤销时限',wrong<=5,wrong+' 秒',
        '缩短缓存时间或在跳转前查验版本。比较验证成本和缓存占用。','entry cache expire');
    });
  });
  A.define('suggest',b=>{
    b.guidance={
      ban:'热前缀会被很多查询复用。下架后可以逐次核查，也可主动使相关版本失效。',
      rank:'自动补全要求候选确实匹配输入前缀，并考虑语言与热度。字典序和包含匹配回答的是其他问题。'
    };
    b.trials=[
      ['rank','alpha','候选改为字典排序，排在前两位的还符合用户意图吗？'],
      ['take',2,'只取两个候选，过滤掉已下架内容后能补足前两位吗？']
    ];
    b.dependencies={
      src:['search hot rank'],
      words:['log build index'],
      block:['remove deny_write index']
    };
    const {part,app,db,choose,anchor,wire,flow,test,pick,pro,alt,plus}=b;
    b.headline='前缀查询要低延迟。热度更新和敏感词下架时，旧索引与命中缓存都不能绕过过滤。';
    b.variants=['查询时即时过滤并补足候选','维护已过滤的热前缀版本，读时校验版本'];
    const rule=choose('ban','下架传播',{live:'响应前复核',version:'逐版本失效',later:'等待缓存到期'},'live','version');
    const mode=choose('rank','排序信号',{score:'语言、前缀和热度',alpha:'只看字典序',infix:'允许中间匹配'},'score');
    const take=b.num('take','候选池','个',1,100,6,10,'前两名中可能包含被屏蔽的词，需要多取再过滤。');
    const rate=pick(80,220,400);
    app('search','前缀查询',.6,'query',{policy:'serial'});
    part('hot','热词缓存',alt?'memcached':'redis',{hit:78});
    part('index','词条索引','elastic',{ms:4,lanes:18,copies:pro?2:1},{heap:512});
    app('rank','安全过滤排序',.8,'rank');
    flow('src','键入前缀',rate,100,'search hot index',{need:'search hot @hot|index rank'});
    wire('search','rank',{label:'复核候选'});
    b.queue('log','词频日志','kafka',{partitions:16,consumers:16});
    app('build','热词构建',2,'convert');
    flow('words','词频变化',Math.ceil(rate/5),350,'log build index',{type:'event',api:90});
    if(plus){
      app('remove','词条下架',1,'auth',{policy:'serial'});db('deny','屏蔽版本',100);
      flow('block','下架请求',pick(1,4,12),150,'remove deny',{need:'remove deny_write index'});
      wire('remove','index');
    }
    b.load('rank',take*.05+(rule==='live'?.6:.1));b.load('build',rule==='version'?1.1:.2);
    b.hazard={key:'index',kind:pro?'one':'slow'};anchor('index');
    b.expect('前缀相关性','cave 后接 cat');
    b.expect('缓存不绕过下架','缓存命中也不显示 car');
    test(({event,check,fact})=>{
      const list=[['car',100],['scar',96],['cave',90],['cat',80],['cab',50],['cake',45]];
      const result=list.filter(([str])=>mode==='infix'?str.includes('ca'):str.startsWith('ca'))
        .slice(0,take).filter(([s])=>s!=='car'||rule==='later')
        .sort((a,b)=>mode==='alpha'?a[0].localeCompare(b[0]):b[1]-a[1]).slice(0,2).map(row=>row[0]);
      const correct=result.filter(w=>['cat','cave'].includes(w)).length;
      event('0','查询 ca，car 刚被下架','scar 只在中间包含前缀');
      event('1','热度由高到低返回两个词',result.join('、')||'无候选');
      fact('Precision@2',correct/2*100,'%','前两个位置里有几项相关，空位按无关算。排序另行校验。');
      check('前缀相关性',result.join(',')==='cave,cat',result.join('、')||'无',
        '确保真正的前缀匹配，按热度排序，过滤后不足两项时补足候选。','rank search index');
      check('缓存不绕过下架',!result.includes('car')&&rule!=='later',rule==='later'?'旧版本可见':'已隔离旧版本','在结果返回前校验屏蔽条件或按版本失效。','hot rank remove');
    });
  });
  A.define('crawler',b=>{
    b.guidance={
      policy:'首次取不到来源访问规则时没有可沿用的缓存。这里考察题设要求的暂停行为。',
      dedup:'访问前可按规范化地址避免重复抓取。不同地址仍可能返回相同正文，入库时要再判断。'
    };
    b.trials=[
      ['dedup','url','同一篇文章有两个地址，只按地址去重会保存几份正文？'],
      ['gap',100,'缩短到 100 毫秒，同一来源的访问间隔还符合题设吗？']
    ];
    b.dependencies={
      src:['schedule frontier fetch parse pages_put','parse seen_write'],
      links:['discover seen_read'],
      refresh:['rules seen_write']
    };
    const {app,queue,part,db,flow,wire,choose,anchor,test,pick,pro,alt,plus}=b;
    b.headline='在许可范围内离线演练抓取。队列有循环链接、重复正文和暂时无法取得规则的来源，仍要保证其他来源前进。';
    b.variants=['按来源维护就绪时间，正文另行去重','独立来源队列与更长访问间隔，减少同源压力'];
    const policy=choose('policy','首次规则不可达',{deny:'暂停该来源',allow:'先抓再补规则'},'deny');
    const key=choose('dedup','去重依据',{both:'访问地址与正文独立去重',url:'只看地址',none:'不去重'},'both');
    const gap=b.num('gap','同源最小间隔','ms',1,5000,500,800,'教学站点要求相邻访问至少间隔 500 ms，固定样本要在两秒内访问两个可用来源的三个地址。间隔只作用于这组反例。');
    const rate=pick(5,16,32);
    app('schedule','按来源调度',.8,'dedup');
    queue('frontier','待抓地址',alt?'kafka':'rabbit',{consumers:10,...(alt?{partitions:10}:{prefetch:4})});
    app('fetch','许可与抓取',20,'fetch',{kb:32,lanes:12});
    app('parse','提取链接',2.5,'convert');
    part('pages','页面归档','s3',{},{action:'put'});
    flow('src','许可地址',rate,800,'schedule frontier fetch parse pages',{type:'event',api:60,need:'schedule frontier fetch parse pages_put'});
    db('seen','地址与内容指纹',80);wire('parse','seen',{access:'write',kb:.4});b.lanes[0].need.push('seen_write');
    app('discover','新链接归并',1,'dedup');
    flow('links','下一轮地址',rate*2,120,'discover seen',{type:'event',need:'discover seen_read'});
    wire('discover','seen',{access:'read'});
    if(plus){
      flow('refresh','规则更新',1,500,'rules seen',{type:'event',clock:'pulse',every:3,need:'rules seen_write'});
      app('rules','来源许可检查',3,'auth');wire('rules','seen',{access:'write'});
    }
    b.trigger('parse','links',{origin:'src',metric:'processed',copies:2,label:'发现候选地址'});
    b.load('schedule',gap/10000,16);b.load('parse',key==='both'?2:.2,key==='both'?48:0);
    b.hazard={key:'fetch',kind:pro?'one':'slow'};anchor('pages','seen');
    b.expect('许可与公平性','C 不可达时暂停，B 不等待 A，A 相邻两次间隔 500–2,000 ms');
    b.expect('循环与镜像','访问 3 个地址，保留 2 份正文');
    test(({check,fact,event})=>{
      const visited=new Set(),stored=new Set(),times={},work=[['A','/1','x'],['A','/2','x'],['B','/1','y'],['A','/1','x'],['C','/1','z']];
      let forbidden=0,total=0;
      const audit=[];
      for(const [host,path,body] of work){
        const url=host+path;
        if(host==='C'&&policy==='deny')continue;
        if(host==='C')forbidden++;
        if(key!=='none'&&visited.has(url))continue;
        const when=times[host]||0;times[host]=when+gap;total++;
        visited.add(url);stored.add(key==='both'?body:url);
        audit.push([when,url,body]);
      }
      for(const [t,url,body] of audit.sort((a,b)=>a[0]-b[0]))event(t+' ms',url,'正文 '+body);
      fact('访问与保留',total+' 次访问 / '+stored.size+' 份正文');
      check('许可与公平性',!forbidden&&gap>=500&&gap<=2000&&visited.has('B/1'),
        forbidden+' 次越界 · '+gap+' ms 间隔',
        '按来源建立独立就绪时间。首次无法取得规则时暂停该来源。','schedule fetch rules');
      check('循环与镜像',total===3&&stored.size===2,total+' 次访问 · '+stored.size+' 份归档',
        '分别记录已访问地址和已存正文。循环链接不能无限回到队列。','parse discover seen pages');
    });
  });
})();
