(() => {
  'use strict';
  const L=globalThis.DesignLab,A=L.Arch;
  A.define('scale',b=>{
    b.guidance={
      session:'请求可能被路由到另一台实例。共享状态依赖额外存储，可验证凭据还需考虑撤销和过期。',
      miss:'同一热键失效时，可合并同键请求或限制回源并发。等待成本和数据库压力会随之改变。'
    };
    b.trials=[
      ['miss','each','热键失效后所有请求各自回源，后端将承受多少并发？'],
      ['pool',20,'把每个实例的连接池增到 20，扩容后总连接还在预算内吗？']
    ];
    b.dependencies={
      src:['lb api cache','api sessions_read'],
      edit:['write profile_write'],
      auth:['login sessions_write']
    };
    const {part,app,db,flow,wire,anchor,choose,test,pick,plus,pro,alt}=b;
    b.headline='首页既有大量读取，也有资料变更和登录。摘掉一台应用主机时，缓存同时变冷，仍应保持会话。';
    b.variants=['共享会话表，合并相同键的回源','可跨实例校验的会话凭据，限制并行回源'];
    const session=choose('session','会话位置',{shared:'共享会话记录',stateless:'无状态校验',local:'实例内存'},'shared','stateless');
    const cold=choose('miss','并发未命中',{join:'同键合并',bound:'回源并发限额',each:'逐个回源'},'join','bound');
    const limit=b.num('pool','每实例连接预算','条',1,100,12,16,'本题资料库给在线服务的连接总预算为 64 条。');
    const rate=pick(80,260,500);
    part('lb','请求入口','lb',{policy:'split'},{balance:'least'});
    app('api','首页组装',1.35,'query',{copies:pro?3:2,lanes:12,hold:true});
    b.roles.api.bind=n=>{if(n.type==='service')n.tune={...n.tune,pool:limit};};
    part('cache','资料缓存',alt?'memcached':'redis',{hit:84});
    db('profile','资料库',12,'mysql postgres',{lanes:16});
    flow('src','首页访问',rate,140,'lb api cache profile',{need:'lb api cache @cache|profile_read'});
    wire('cache','profile',{access:'read'});
    app('write','更新资料',1,'sync');
    flow('edit','资料更新',Math.ceil(rate/20),130,'write profile',{need:'write profile_write'});
    wire('write','profile',{access:'write'});
    app('login','建立会话',1.5,'auth');db('sessions','会话记录',30);
    flow('auth','用户登录',Math.ceil(rate/12),150,'login sessions',{need:'login sessions_write'});
    wire('login','sessions',{access:'write'});
    if(!alt)wire('api','sessions',{access:'read'});
    if(session==='shared')b.lanes[0].need.push('sessions_read');
    if(plus){
      part('cdn','静态内容','cdn',{hit:92,kb:24});part('static','静态源站','s3');
      flow('assets','静态资源',rate,180,'cdn static',{need:'cdn @cdn|static_get'});
      wire('cdn','static',{access:'read'});
    }
    b.cold=15;b.hazard={key:'api',kind:'one',seconds:3};anchor('profile');
    b.load('api',session==='stateless'?.7:.05,cold==='join'?12:1);
    b.expect('摘机后登录连续','至少两个独立放置的实例，乙能识别会话');
    b.expect('回源与连接预算','单实例同键并发 ≤ 20，全部首页实例连接合计 ≤ 64');
    test(({check,fact,event,a,node,paths,stat})=>{
      const api=node('api'),cfg=a.plan.nodes.get(api?.id);
      const safe=session==='stateless'||session==='shared'&&paths('api','sessions');
      const domains=new Set(cfg?.usable.map(r=>r.host)).size;
      const pressure=cold==='join'?1:cold==='bound'?limit:100;
      const clients=(cfg?.max||0)*limit;
      event('T0','应用甲登录成功，随后甲下线',safe&&domains>1?'乙可识别会话':'会话无法接续');
      event('T1','同一应用实例的 100 个请求访问同键并未命中','并发回源 '+pressure+' 次');
      fact('回源并发反例',pressure,'次','固定一台应用实例上的同一热门键。实际缓存未命中由模拟器独立采样。');
      fact('连接预算总和',clients,'条');fact('本轮资料库访问',stat('profile').arrived||0,'次');
      check('摘机后登录连续',safe&&domains>1,domains+' 台 · '+(safe?'跨实例会话':'本地会话失效'),'共享会话需要连到可读状态，或由每个实例独立校验。','api sessions');
      check('回源与连接预算',pressure<=20&&clients<=64,pressure+' 次 · '+clients+' 条','合并同键查询或限制回源并发。增加实例时重新分配连接预算。','api cache profile');
    });
  });
  A.define('product',b=>{
    b.guidance={
      failure:'读不到最新库存时，要决定还能展示什么、是否允许下单，以及是否值得多做一次核对。',
      source:'商品描述和库存的更新频率不同。缓存里的旧数量能否作为购买依据，取决于缺货时的业务承诺。'
    };
    b.trials=[
      ['failure','old','库存服务超时就展示旧值，会把售罄的商品误显示为有货吗？'],
      ['source','cache','把库存也交给商品缓存，最后一件卖出后会展示什么？']
    ];
    b.dependencies={
      src:['combine stock_read','combine cache'],
      sale:['change stock_write'],
      edit:['publish catalog_write']
    };
    const {part,app,db,flow,wire,anchor,choose,test,pick,alt,plus,pro}=b;
    b.headline='商品详情可以短时陈旧，库存不能把未知当成有货。验证并发聚合是否仍能给出可靠的购买提示。';
    b.variants=['并行读商品与库存，保留相对独立的故障边界','先核实库存再取资料，串行等候并检查版本'];
    const unknown=choose('failure','库存读取超时',{wait:'标示未知，禁用购买',check:'再做一次版本核对',old:'继续展示旧库存'},'wait','check');
    const read=choose('source','库存依据',{authoritative:'读取权威版本',cache:'沿用商品缓存'},'authoritative');
    const rate=pick(60,200,350);
    app('combine','商品聚合',1.1,'query',{policy:alt?'serial':'parallel',copies:pro?2:1});
    part('cache','资料缓存',alt?'memcached':'redis',{hit:78});
    db('catalog','商品资料',5,'mysql postgres',{lanes:16});db('stock','实时库存',20,'postgres mysql',{lanes:18});
    flow('src','商品详情',rate,130,'combine stock',{need:'combine stock_read cache @cache|catalog_read'});
    wire('combine','stock',{access:'read',label:'现有库存'});b.line('combine cache catalog',{access:'read'});
    app('change','库存扣减',1,'reserve');
    flow('sale','售出商品',Math.ceil(rate/8),130,'change stock',{need:'change stock_write'});
    wire('change','stock',{access:'write'});
    if(plus){
      flow('edit','更新资料',pick(2,8,16),120,'publish catalog',{need:'publish catalog_write'});
      app('publish','资料发布',1,'sync');wire('publish','catalog',{access:'write'});
    }
    anchor('stock','catalog');b.load('combine',unknown==='check'?1.1:0);
    b.hazard={key:'combine',kind:pro?'one':'slow'};
    b.expect('不显示虚假库存','商品可命中缓存，库存仍读到 0 件');
    b.expect('未查到和已售罄分开','未验证时不得继续承诺有货');
    test(({check,fact,event,lanes,nodes})=>{
      const display=read==='cache'?1:0,timeout=unknown==='old'?'有货':unknown==='wait'?'未知':'核对为零';
      event('库存 v1','旧商品页面缓存 1 件','最后一件被售出');
      event('库存 v2','已提交 0 件','读取显示 '+display+' 件');
      event('超时','另一次查询没有得到新库存',timeout);
      fact('聚合等待方式',nodes('combine')[0]?.p.policy==='parallel'?'等待最慢分支':'按次序等待');
      fact('库存查询覆盖',100*(lanes.src.counts.stock_read||0)/Math.max(1,lanes.src.sent),'%');
      check('不显示虚假库存',display===0&&lanes.src.counts.stock_read>=lanes.src.delivered,display+' 件','把实时库存放在独立分支，确保缓存命中不会跳过库存读取。','combine cache stock');
      check('未查到和已售罄分开',timeout!=='有货',timeout,'明确超时语义并限制重复核对的成本。','combine stock');
    });
  });
  A.define('throttle',b=>{
    b.guidance={
      scope:'入口各自维护完整额度会放大全局上限。切分额度则可能出现一边用完、另一边仍有余额。',
      outage:'额度服务失联时，拒绝可以保护后端。继续服务需要能说明还有多少不会重复使用的额度。'
    };
    b.trials=[
      ['scope','each','每个入口各自拿一份完整额度，全局持续速率是多少？'],
      ['outage','open','协调服务断开时直接放行，后端还受到什么保护？']
    ];
    b.dependencies={
      src:['entry limit api'],
      config:['change policy_write'],
      inspect:['audit policy_read']
    };
    const {app,part,db,flow,wire,choose,test,anchor,pick,plus,pro,alt}=b;
    b.headline='同一租户在两个网关突发。正常流量要放行，超过限额则在昂贵操作前明确拒绝。';
    b.variants=['协调一个全局令牌桶','分给两个入口独立份额，协调中断使用剩余额度'];
    const scope=choose('scope','跨网关额度',{global:'集中协调',split:'预分两份',each:'各自完整额度'},'global','split');
    const outage=choose('outage','额度服务失联',{closed:'暂停放行',reserve:'只用已预留额度',open:'直接放行'},'closed','reserve');
    const rate=pick(80,180,300),quota=Math.floor(rate*1.25),burst=Math.ceil(quota*.2);
    b.boost=3;
    part('entry','租户入口','gateway',{copies:2});
    part('limit','配额执行','limiter',{limit:quota,lanes:8},{algorithm:'bucket',burst},'画布按整组共享额度。跨网关分配另用同租户边界事件验证。');
    app('api','受保护查询',2,'query',{lanes:16,copies:pro?2:1});
    flow('src','租户访问',rate,100,'entry limit api',{refusal:'limit',protect:'api',once:['api']});
    app('change','配额控制',1,'sync');db('policy','租户配置',100);
    flow('config','额度变更',1,180,'change policy',{type:'event',clock:'pulse',every:3,need:'change policy_write'});
    if(plus){
      app('audit','用量对账',1,'ledger');
      flow('inspect','用量核验',2,160,'audit policy',{type:'event',clock:'steady',need:'audit policy_read'});
      wire('audit','policy',{access:'read'});
    }
    b.load('limit',scope==='global'?.75:.12,scope==='split'?8:2);
    b.scale='租户 '+quota+' 次/秒，瞬时额度 '+burst+'，两个入口共用';
    anchor('api');b.hazard={key:'entry',kind:pro?'one':'slow'};
    b.expect('先限流再调用','拒绝的请求不调用受保护服务，放行的请求先取得额度');
    b.expect('跨窗口与跨网关限额','边界 20 ms 内 ≤ '+(burst+Math.floor(quota*.02))+'，持续速率 '+quota+'，额度服务失联时不无限放行');
    b.expect('保留有效流量','常态至少 95%，高峰和故障至少 60% 仍可服务');
    test(({check,fact,event,lanes,node,tune,round,order})=>{
      const l=node('limit'),t=tune('limit'),q=l?.p.limit||0;
      const partitions=scope==='global'?1:2;
      const buckets=Array.from({length:partitions},(_,i)=>({
        cap:scope==='split'?Math.floor(((t.burst||0)+i)/2):t.burst||0,
        rate:scope==='split'?Math.floor((q+i)/2):q,tokens:0}));
      let allowed=0;
      for(const ms of [990,1010]){
        let count=0;
        for(const state of buckets){
          state.tokens=t.algorithm==='fixed'?state.rate:ms===990?state.cap:Math.min(state.cap,state.tokens+.02*state.rate);
          const accepted=Math.min(q,Math.floor(state.tokens));state.tokens-=accepted;count+=accepted;
        }
        allowed+=count;event(ms+' ms','两个入口同时突发','允许 '+count+' 次');
      }
      const row=lanes.src,share=100*row.delivered/Math.max(1,row.sent);
      const maximum=burst+Math.floor(quota*.02);
      // A separate outage fixture holds the starting token balance fixed.
      const held=Math.floor(burst/2),waiting=burst+1;
      const served=outage==='closed'?0:outage==='reserve'?held:waiting;
      event('协调中断','本地还剩 '+held+' 份已预留额度，同时到达 '+waiting+' 笔',
        '继续服务 '+served+' 笔 · 拒绝 '+(waiting-served)+' 笔');
      fact('失联时放行',served,'笔','固定反例，已预留 '+held+' 份。停发能守住全局上限，但部分正常请求也会被拒绝。');
      fact('提前拒绝',row.protected||0,'次','只有配额执行点的明确拒绝可计为正确保护。');
      fact('实际放行占比',share,'%');
      const ordered=order('src','limit','api');
      check('先限流再调用',ordered&&!row.leaked,
        (ordered?'已核验先后':'缺少限流先行凭据')+' · 越过拒绝 '+(row.leaked||0)+' 次',
        '把受保护的调用接在额度检查之后。并行发出请求会让被拒绝的流量仍占用下游。','entry limit api');
      const refill=buckets.reduce((v,x)=>v+x.rate,0),totalBurst=buckets.reduce((v,x)=>v+x.cap,0);
      fact('跨入口持续速率',refill,'次/秒','各可独立使用的桶的速率之和。令牌桶不保证任意滑动一秒都不超过持续速率。');
      check('跨窗口与跨网关限额',allowed<=maximum&&refill===quota&&totalBurst<=burst&&served<=held,allowed+' 次 · 每秒 '+refill+(outage==='open'?' · 失联时无限放行':''),'核对桶容量与补充速率。多个本地桶不能各自重复分配整份额度。','entry limit');
      check('保留有效流量',share>=(round==='normal'?95:60)&&row.delivered>0&&row.accepted===row.delivered,
        share.toFixed(1)+'% 到达查询',
        '全拒绝不能保护正常用户。先检查令牌额度和桶深，再看下游故障。','limit api');
    });
  });
})();
