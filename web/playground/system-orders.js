(() => {
  'use strict';
  const L=globalThis.DesignLab,A=L.Arch;
  A.define('exchange',b=>{
    b.guidance={
      priority:'选择谁先成交会改变订单的剩余数量。这里按价格优先、同价先进先出的题设验收。',
      replay:'快照只能代表某个序号的状态。恢复时要能识别快照之后的缺口和重复事件。'
    };
    b.trials=[
      ['priority','size','同价的大单后到，优先处理它会改变谁的成交和撤单结果？'],
      ['snapshot',1,'每秒保留快照，恢复要读的日志与快照开销如何变化？']
    ];
    b.dependencies={
      src:['risk log match trades_write','match ticker'],
      cancel:['cancelGate log match trades_write','match ticker'],
      query:['read trades_read'],
      snap:['checkpoint disk_put']
    };
    const {choose,app,queue,part,db,flow,wire,line,anchor,test,pick,plus,pro,alt}=b;
    b.headline='同一交易对的买、卖、撤单共用一个序列。成交、行情和恢复后的订单簿必须相互核对。';
    b.variants=plus?['单写者与稀疏快照，恢复时多读日志','更密的快照和独立行情投递，减少回放量']:['撮合后直接推行情，减少一次排队','引入行情队列隔离慢订户'];
    const priority=choose('priority','同价委托优先级',{fifo:'价格优先，同价先到先得',size:'优先数量大的订单'},'fifo');
    const recover=choose('replay','快照恢复',{verified:'校验序号，去重后补齐',latest:'只取最近快照',again:'全部重复应用'},'verified');
    const snap=b.num('snapshot','快照间隔','秒',1,120,5,2,'间隔越长，恢复要补的命令越多。');
    const rate=pick(40,120,180);
    app('risk','下单风控',.65,'reserve');
    const cp=plus?3:1;
    queue('log','委托日志','kafka',{copies:cp,partitions:1,consumers:1,early:true},
      {voters:cp,minISR:plus?2:1,acks:'all',retention:12},'每个交易对一个有序分区，写入确认与成交分开计时。');
    app('match','单对撮合',.42,'match',{lanes:1,copies:1},'一个写者改变订单簿。行情读和历史查询在外部并行。');
    db('trades','委托与成交变更',95,'postgres mysql',{lanes:16,writeMs:1.3},{},'每笔订单或撤单都保留变更记录。写入次数不等于实际成交笔数。');
    part('ticker','行情推送','socket',{ms:.3,lanes:24});
    if(pro)queue('outbox','成交发件箱','rabbit',{ms:.24,early:true,consumers:12},{queueType:'quorum'},
      '撮合后先持久交接结果，慢查询与行情投递不再占用唯一的委托消费通道。').p.copies=3;
    const downstream=pro?'outbox':'match';
    flow('src','限价委托',rate,400,pro?'risk log match outbox trades':'risk log match trades',{type:'event',need:'risk log match trades_write ticker',once:['match','trades'],api:50});
    wire(downstream,'trades',{access:'write'});
    const fan=queue('fan','行情缓冲','rabbit',{ms:.25});fan.optional=!alt;
    if(alt)line(downstream+' fan ticker');else wire(downstream,'ticker');
    flow('cancel','撤单请求',Math.ceil(rate*.15),400,'cancelGate log',{need:'cancelGate log match trades_write ticker',once:['match','trades'],api:50});
    app('cancelGate','撤单校验',.5,'auth');
    flow('query','成交查询',rate,120,'read trades',{need:'read trades_read'});
    app('read','成交检索',.9,'query');wire('read','trades',{access:'read'});
    if(plus){
      flow('snap','生成快照',1,400,'checkpoint disk',{type:'event',need:'checkpoint disk_put',min:{disk_put:384}});
      wire('checkpoint','disk',{access:'write'});
      b.trigger('match','snap',{metric:'processed',label:'有变更才快照',mode:'window',windowMs:snap*1000},['windowMs'],{windowWork:{role:'checkpoint',perSecond:3}});
      app('checkpoint','簿与序号快照',3,'sync',{kb:384});
      part('disk','快照存储','s3',{},{action:'put'});
      b.load('checkpoint',0,64);
    }
    b.load('match',priority==='fifo'?.025:.055,pro?256:32);
    b.load('risk',recover==='verified'?.1:0);
    b.seconds=15;b.hazard={key:'log',kind:pro?'one':'slow',factor:2};
    anchor('trades','ticker');
    b.expect('价格、时间和数量守恒','A 成交 4，B 成交 2，撤掉 3，X 剩 2');
    if(b.plus)b.expect('快照与可恢复日志','恢复后逐单余额、成交和撤销与中断前一致，日志分布到 3 台，重放估算 ≤ 2 秒');
    test(({check,fact,event,node,tune,stat,active,order,a,d})=>{
      // Deliberately insert an earlier, more expensive ask. Price takes
      // precedence over time. Two asks at the best price test the tie break.
      const asks=[{id:'X',price:101,left:2},{id:'A',price:100,left:4},{id:'B',price:100,left:5}];
      const restoreBook=()=>asks.map(x=>({...x})).sort((x,y)=>x.price-y.price||(priority==='size'?y.left-x.left:0));
      const book=restoreBook();
      let incoming=6;const fills=[];
      for(const ask of book){
        if(!incoming||ask.price>100)break;
        const n=Math.min(incoming,ask.left);ask.left-=n;incoming-=n;
        fills.push(ask.id+'×'+n);
      }
      const target=book.find(n=>n.id==='B'),cancelled=target.left;target.left=0;
      event('seq 1–3','X 卖 2@101，A 卖 4@100，B 卖 5@100','A 和 B 同价，A 先到');
      event('seq 4','买 6@100',fills.join('、'));event('seq 5','撤销 B','撤掉 '+cancelled+'，余量 '+book.reduce((s,x)=>s+x.left,0));
      const log=node('log'),config=tune('log'),match=node('match');
      const ordered=log?.type==='kafka'&&log.p.partitions===1&&log.p.consumers===1&&match?.p.lanes===1&&
        a.plan.nodes.get(match.id).max===1;
      const count=book.reduce((v,x)=>v+x.left,0);
      fact('固定委托成交',fills.join(' + '),'','相同价格优先成交更早到达的卖单。');
      fact('撤销量',cancelled,'份');fact('余单',count,'份','按订单簿剩余量核对。');
      check('价格、时间和数量守恒',fills.join(',')==='A×4,B×2'&&cancelled===3&&count===2&&ordered,
        fills.join(' + ')+' · '+(ordered?'单序列':'顺序未保障'),
        priority==='size'?'同价委托按接收顺序撮合，不能因为后到委托数量更大就让它插队。':'同一交易对保留一个日志分区和单写者，横向扩展其他交易对或行情查询。','log match');
      if(plus){
        const replay=restoreBook(),applied=new Set();
        let executed=0,removed=0;
        for(const seq of recover==='latest'?[]:[4,4,5]){
          if(recover==='verified'&&applied.has(seq))continue;
          applied.add(seq);
          if(seq===5){
            const b=replay.find(x=>x.id==='B');removed+=b.left;b.left=0;
          }else{
            let size=6;
            for(const x of replay.filter(a=>a.price<=100)){
              const take=Math.min(size,x.left);executed+=take;x.left-=take;size-=take;
            }
          }
        }
        const restored=replay.reduce((s,x)=>s+x.left,0);
        const interval=d.triggers?.find(e=>e.to==='snap'&&e.enabled)?.windowMs/1000||snap;
        const commands=Math.ceil(rate*1.15*interval),cost=commands*(match?.p.ms||0)/1000;
        const durable=config.acks==='all'&&config.minISR>=2&&config.voters>=3&&
          new Set(a.plan.nodes.get(log?.id)?.usable.map(r=>r.host)).size>=3;
        fact('待重放上界',commands,'条','常态命令率 × 快照间隔，假设故障刚好发生在下次快照之前。');
        fact('串行重放时间',cost,'秒','单写者基准处理成本，不含下载和重新选主。');
        event('恢复','快照后重放 4、4、5','剩余 '+restored+' · 成交 '+executed+' · 撤销 '+removed);
        check('快照与可恢复日志',durable&&order('snap','checkpoint','disk_put')&&replay.every((x,i)=>x.id===book[i].id&&x.left===book[i].left)&&
          restored===count&&executed===6-incoming&&removed===cancelled&&cost<=2,
          '恢复后剩 '+restored+' · 成交 '+executed+' · 撤销 '+removed+' · '+(durable?'跨机日志':'日志不足')+' · '+cost.toFixed(2)+' 秒','保留三份故障隔离的日志并等待至少两份确认，校验序号，必要时提高快照频率。','log checkpoint disk match');
      }
    });
  });
  A.define('hotel',b=>{
    b.guidance={
      guard:'搜索页可能已经过时。写入时锁住对应日期或比较库存版本，冲突时需要等待或重读。',
      range:'连续入住需要每一晚都有房。逐晚提交要处理前几晚已扣、最后一晚失败的情况。',
      late:'预留到期后同一间房可能再次售出。渠道收款成功时还要确认能否履约或发起补偿。'
    };
    b.trials=[
      ['range','each','第二晚已经售罄，按晚分别提交会把第一晚留给谁？'],
      ['minutes',20,'把预留延长到 20 分钟，峰值占用和迟到款处理会怎样变化？']
    ];
    b.dependencies={
      src:['book stock_write orders_write'],
      pay:['confirm orders_write stock_write'],
      release:['reaper orders_read stock_write']
    };
    const {choose,app,db,part,flow,wire,test,anchor,pick,plus,pro,alt}=b;
    b.headline='搜索显示可订后，另一位客人抢走了第二晚。预留、支付和释放必须能对上每晚的库存。';
    b.variants=['按日期加锁，一次提交整个住宿区间','按版本条件提交，遇到冲突重新读取'];
    const strategy=choose('guard','扣减条件',{locked:'按日期顺序锁定',version:'条件写入与版本校验',blind:'按搜索快照扣减'},'locked','version');
    const span=choose('range','多晚提交',{all:'整段成功才提交',each:'逐晚单独提交'},'all');
    const late=choose('late','过期后收到付款',{refund:'登记待退款',confirm:'直接确认预订',drop:'忽略迟到回执'},'refund');
    const minutes=b.num('minutes','预留有效期','分钟',1,60,10,8,'题设要求至少留出五分钟支付，并在十五分钟内释放未支付库存。');
    const rate=pick(12,42,70);
    app('book','预订编排',1.5,'reserve',{policy:'serial'});
    db('stock','逐晚库存',60,alt?'mysql':'postgres',{hot:12,lanes:16});
    db('orders','订单与保留',100);
    flow('src','预订两晚',rate,160,'book stock',{need:'book stock_write orders_write',once:['orders']});
    wire('book','stock',{access:'write',label:'校验全程'});wire('book','orders',{access:'write',label:'预留编号'});
    flow('browse','搜索可售',rate*5,110,'search cache stock',{need:'search @cache|stock_read'});
    app('search','房型查询',1,'query');part('cache','可售快照','redis',{hit:80});
    wire('cache','stock',{access:'read'});
    app('confirm','支付确认',1,'payment',{policy:'serial'});
    flow('pay','支付回调',rate,230,'confirm orders',{type:'event',need:'confirm orders_write stock_write'});
    wire('confirm','orders',{access:'write'});wire('confirm','stock',{access:'write'});
    b.trigger('book','pay',{origin:'src',label:'预留成功后回调',delayMs:50});
    if(plus){
      flow('release','过期扫描',1,500,'reaper orders',{clock:'pulse',every:3,type:'event',need:'reaper orders_read stock_write'});
      app('reaper','释放过期保留',4,'sync',{policy:'serial'});
      wire('reaper','orders',{access:'read'});wire('reaper','stock',{access:'write'});
    }
    b.load('book',strategy==='locked'?1.8:strategy==='version'?.9:0,span==='all'?16:0);
    b.load('orders',late==='refund'?.25:0,0,rate*minutes*60*512/1048576);
    anchor('stock','orders');b.hazard={key:'book',kind:pro?'one':'slow'};
    b.expect('逐晚原子性','整段失败不扣任一晚，抢订后不为负');
    if(b.plus)b.expect('保留与迟到款','保留 5–15 分钟，释放后迟到款进入补偿');
    test(({check,fact,event,active,order})=>{
      const first=[1,0];
      if(span==='each'||first.every(i=>i>0))for(let i=0;i<first.length;i++)if(first[i])first[i]--;
      let available=1,held=0,sold=0,refund=0;
      for(const id of ['A','B'])if((strategy==='blind'?1:available)>0){available--;held++;}
      const negative=available;
      event('第 1 组','仅第一晚有余房，提交两晚','失败后库存 ['+first+']');
      event('第 2 组','两人同时读到最后一间','保留 '+held+' 间，可售 '+available);
      if(plus&&active('reaper')){available+=held;held=0;}
      if(plus){
        if(late==='refund')refund++;else if(late==='confirm')sold++;
        event('过期后','库存释放后支付才到达','可售 '+available+'，已订 '+sold+'，待退款 '+refund);
      }
      fact('峰值保留规模',rate*minutes*60,'单','按常态到达和全部等到过期估算占用上界。');
      check('逐晚原子性',first[0]===1&&negative===0&&order('src','stock','orders'),
        '首晚剩 '+first[0]+' · 抢订后可售 '+negative,
        '搜索快照只供展示。用排序加锁或条件更新检查所有入住日，成功后才登记订单。','stock book orders');
      if(plus)check('保留与迟到款',refund===1&&available+held+sold===1&&held===0&&minutes>=5&&minutes<=15,
        '保留 '+minutes+' 分钟 · 已售 '+sold+' · 待退 '+refund+' · 占用 '+held,
        minutes<5||minutes>15?'把设计取舍中的保留时长调到 5–15 分钟，重新观察峰值占用量。':'让到期扫描释放房量，支付回调对照保留状态。已释放时记录补偿责任。','confirm orders reaper');
    });
  });
  A.define('board',b=>{
    b.guidance={
      update:'赛果可能向下修正。最高分和最新业务版本对应不同的问题，收到顺序也可能与提交顺序相反。',
      tie:'同分仍需稳定次序，否则跨榜合并与重复翻页可能返回不同的名字。'
    };
    b.trials=[
      ['take',5,'如果全局前十都在同一个分榜，每榜只取 5 名够吗？'],
      ['update','max','玩家成绩被向下修正。只保留最高分时，榜单最终是多少分？']
    ];
    b.dependencies={
      src:['check history_write rank_write'],
      top:['combine rank_read'],
      player:['position rank_read'],
      rebuild:['restore history_read rank_write']
    };
    const {choose,app,db,part,flow,wire,anchor,test,plus,pro,pick,alt}=b;
    b.headline='比赛结果会重复、晚到和冲正。玩家查询前十与自己的名次时必须使用一致的排序口径。';
    b.variants=['单榜读写，并以版本拒绝旧分数','分榜并行读，再按统一顺序合并候选'];
    const update=choose('update','成绩更新',{version:'按业务版本覆盖',max:'只接受更高分',arrival:'最后到达者覆盖'},'version');
    const limit=b.num('take','每个分榜候选','人',1,100,10,15,'全局前十最坏情况下全在一个分榜。');
    const order=choose('tie','同分顺序',{reverse:'成员标识降序',arrival:'按到达先后'},'reverse');
    const shards=alt?2:1,rate=pick(50,160,320);
    app('check','赛果校验',.9,'dedup',{policy:'serial'});
    db('history','权威赛果',90);
    part('rank','分数索引','zset',{copies:shards},{members:pick(50000,500000,2000000),command:'add',returned:limit},'一份有序集合代表一个独立分榜。');
    flow('src','赛果上报',rate,100,'check history',{type:'event',need:'check history_write rank_write'});
    wire('check','history',{access:'write'});wire('check','rank',{access:'write'});
    flow('top','全服前十',rate,100,'combine rank',{need:'combine rank_read'});
    app('combine','合并与截断',.6,'rank');
    wire('combine','rank',{calls:shards,access:'read',label:'分榜候选'});
    if(plus){
      flow('player','个人名次',rate,110,'position rank',{need:'position rank_read'});
      app('position','跨榜计数',.6,'rank');wire('position','rank',{calls:shards,access:'read'});
    }
    if(pro){
      flow('rebuild','纠偏批次',1,400,'restore history',{clock:'pulse',every:3,type:'event',need:'restore history_read rank_write'});
      app('restore','重建榜单',5,'sync',{policy:'serial'});wire('restore','history',{access:'read'});wire('restore','rank',{access:'write'});
    }
    b.load('check',update==='version'?.25:0);b.load('combine',limit*.018);
    anchor('rank');b.hazard={key:'check',kind:pro?'one':'slow'};
    b.expect('迟到与冲正','版本 3，分数 70');
    b.expect('跨榜完整性',({node})=>'读取全部 '+(node('rank')?.p.copies||1)+' 榜，前十不缺，同分 J 在 A 前');
    test(({check,fact,event,node,d,lanes,tune})=>{
      let score=0,ver=0;
      for(const [seq,v] of [[1,90],[3,70],[3,70],[2,100]]){
        if(update==='arrival'||(update==='version'?seq>ver:v>score)){score=v;ver=seq;}
        event('v'+seq,'A 的分数更新为 '+v,'榜上 '+score+' 分');
      }
      const counts=node('rank')?.p.copies||1;
      const calls=k=>d.edges.find(e=>e.from===node(k)?.id&&e.to===node('rank')?.id)?.calls||0;
      const reached=counts<=calls('combine')&&(!plus||counts<=calls('position'));
      const available=Math.min(limit,tune('rank').returned||0,tune('rank').members||0);
      const entries=Array.from({length:10},(_,i)=>({id:String.fromCharCode(65+i),v:i?70:score})).slice(0,available);
      entries.sort((x,y)=>y.v-x.v||(order==='reverse'?y.id.localeCompare(x.id):0));
      fact('合并候选上界',available*counts,'人','受单榜成员、实际读取名次数和合并上限共同限制。');fact('每次查榜索引调用',calls('combine'),'次');
      check('迟到与冲正',score===70&&ver===3,'v'+ver+' · '+score,'允许降分，拒绝晚到的旧版本。','check history rank');
      check('跨榜完整性',entries.length===10&&entries[0].id==='J'&&reached,entries.length+' 位 · 第一名 '+(entries[0]?.id||'—')+' · 读 '+calls('combine')+' 榜','分榜数量改变时调整扇出。每个分榜至少保留和读取十名，合并后按统一规则截断。','rank combine position');
    });
  });
})();
