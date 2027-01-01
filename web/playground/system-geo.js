(() => {
  'use strict';
  const {Arch:A,spatialChecks}=globalThis.DesignLab;
  A.define('places',b=>{
    b.guidance={
      distance:'外接矩形可缩小查找范围，矩形角落却可能在目标半径之外。精查会再消耗计算。',
      fresh:'门店停业后，历史索引仍可能返回它。可以在查询时多读一次，也可以主动传播版本更新。',
      take:'每页多取一些，可能减少继续翻页的需要。这里按配置的页数发起查询，逐页增加处理量。'
    };
    b.trials=[
      ['pages',1,'最多只读一页时，过滤停业门店和圆外候选后还能凑足结果吗？'],
      ['distance','box','只按外接矩形判断，哪些圆外门店会混入候选？']
    ];
    b.dependencies={
      src:['find geo filter shops_read'],
      editReq:['edit shops_write geo'],
      refresh:['sync shops_read geo']
    };
    const {app,part,db,flow,wire,choose,anchor,test,pick,plus,pro,alt}=b;
    b.headline='在半径内返回最近的两家营业门店。更新后的停业状态与坐标必须能被查询看到。';
    b.variants=['查询时核对营业版本和距离','先维护候选投影，读取时小批补查'];
    const exact=choose('distance','空间复核',{circle:'按圆形距离精查',box:'只检查方框'},'circle');
    const fresh=choose('fresh','停业变更',{verify:'读取最新营业状态',index:'按版本失效后再查',skip:'只等旧条目到期'},'verify','index');
    const take=b.num('take','每页候选','家',1,40,6,3);
    const pages=b.num('pages','最多取页','页',1,8,2,4,'利用分页补足被过滤掉的候选。');
    const rate=pick(60,180,330);
    app('find','附近搜索',.75,'query',{policy:'serial'});
    part('geo','空间索引','postgis',{copies:pro?2:1},{density:pick(45,220,800),radius:1});
    app('filter','距离与营业核验',.4,'location');
    db('shops','门店资料',10);
    flow('src','附近门店',rate,100,'find geo',{need:'find geo filter shops_read'});
    wire('find','filter',{label:'核对候选'});wire('filter','shops',{access:'read',label:'批量营业状态'});
    app('edit','门店变更',1,'sync',{policy:'serial'});
    flow('editReq','更新门店',pick(3,12,28),200,'edit shops',{need:'edit shops_write geo'});
    wire('edit','shops',{access:'write'});wire('edit','geo',{label:'更新空间投影'});
    if(plus){
      flow('refresh','索引核对',1,400,'sync shops',{type:'event',clock:'pulse',every:4,need:'sync shops_read geo'});
      app('sync','修复过期坐标',2,'sync',{policy:'serial'});wire('sync','shops',{access:'read'});wire('sync','geo');
    }
    const fetched=Math.min(pages,Math.ceil(6/take));
    wire('find','geo',{calls:fetched,label:'按页取候选'});
    b.lanes[0].need[1]='geo:'+fetched;
    b.load('filter',Math.min(6,take*pages)*.1+(fresh==='verify'?.65:.15));
    b.load('edit',fresh==='index'?1.1:.2,0,0);anchor('geo','shops');
    b.hazard={key:'geo',kind:pro?'one':'slow',factor:2};
    b.expect('完整且无误报','在 1 km 内依次返回 B、C，排除圆外记录');
    b.expect('变更可见性','正式记录提交后再更新投影，停业 A 不出现');
    test(({tune,check,event,fact,order})=>{
      const t=tune('geo'),radius=t.radius||1;
      // Fixed local tangent-plane test in kilometres. Production distance
      // functions also need to account for the chosen coordinate system.
      const all=[['X',.8,.8],['Y',.9,.9],['A',.1,.1],['B',.4,0],['B',.4,0],['C',0,.7]];
      const seen=new Map();
      for(const [id,x,y] of all.slice(0,take*pages)){
        if(id==='A'&&fresh!=='skip')continue;
        if(Math.max(x,y)>radius||exact==='circle'&&Math.hypot(x,y)>radius)continue;
        seen.set(id,Math.hypot(x,y));
      }
      const top=Array.from(seen).sort((a,b)=>a[1]-b[1]).slice(0,2).map(x=>x[0]).join('、');
      event('T0','方框返回 X、Y、A、B、B、C','X 和 Y 在圆外，A 刚停业，B 重复');
      event('T1','按门店去重并补足候选','返回 '+(top||'空集'));
      fact('精查规模',t.points?spatialChecks(t):0,'条/次','由索引方式、密度和半径估算，和下方六条固定反例分开计算。');
      fact('反例检查候选',Math.min(6,take*pages),'家');
      fact('最多可取候选',take*pages,'家','本轮每次搜索按固定的六条候选取 '+fetched+' 页，页数上限再高也不会多取。');
      check('完整且无误报',top==='B、C'&&radius===1&&exact==='circle'&&take*pages>=6,
        top+' · 半径 '+radius+' km · 圆外候选仍有 '+[...seen.values()].filter(r=>r>radius).length+' 家','按真实距离过滤并补取下一页。不要在营业过滤前截断。','geo filter');
      check('变更可见性',fresh!=='skip'&&order('editReq','shops','geo'),fresh==='skip'?'仍可读到旧状态':'核对更新顺序','串行维护版本，或读取时重查权威门店状态。','edit shops geo');
    });
  });
  A.define('nearby',b=>{
    b.guidance={
      acl:'入队时允许不代表发送时仍被授权。推送前重查增加读取，版本过滤依赖及时传播撤销。',
      version:'设备重启会复用本地序号。用设备代次区分不同会话，再处理会话内的乱序。'
    };
    b.trials=[
      ['acl','start','好友在位置更新排队期间撤回授权，出队后谁还会收到位置？'],
      ['version','arrival','一次旧定位最后才到。按到达顺序更新，地图上会展示哪个位置？']
    ];
    b.dependencies={
      src:['check last_write geo privacy grant_read push'],
      revoke:['acl grant_write'],
      online:['resume last_read privacy grant_read push']
    };
    const {app,part,db,flow,wire,choose,anchor,test,pick,plus,pro,alt}=b;
    b.headline='位置写入、好友订阅和重连补取同时进行。撤回共享后，积压里的旧位置也不得发出。';
    b.variants=['推送出队时重查授权','先作废旧订阅，再按授权版本过滤'];
    const visibility=choose('acl','授权核验',{send:'实际推送前重查',token:'校验订阅版本',start:'仅在订阅时检查'},'send','token');
    const newer=choose('version','设备时序',{epoch:'设备代次和采样序',seq:'只看设备内序号',arrival:'以到达为准'},'epoch');
    const ttl=b.num('ttl','位置有效期','秒',1,3600,60,45,'允许 30 秒内的断线恢复，超过 90 秒的位置不得展示。');
    const degree=pick(2,4,8);
    const rate=pick(24,84,140);
    app('check','位置准入',.6,'location',{policy:'serial'});
    db('last','最近位置',80);part('geo','邻近候选','postgis',{},{points:500000,density:60});
    app('privacy','授权过滤',.4,'location',{policy:'serial'});
    db('grant','共享关系',5,'mysql postgres',{lanes:18});
    part('push','在线推送','socket',{lanes:32,ms:.2,copies:pro?2:1},{idle:pick(100,1000,8000)});
    flow('src','设备位置',rate,180,'check last',{type:'event',
      need:'check last_write geo privacy grant_read push:'+degree});
    wire('check','last',{access:'write'});wire('check','geo');wire('check','privacy');
    wire('privacy','grant',{access:'read'});wire('privacy','push',{calls:degree,label:'已授权好友'});
    app('acl','撤销订阅',1,'auth');
    flow('revoke','关闭共享',pick(1,4,12),100,'acl grant',{need:'acl grant_write'});wire('acl','grant',{access:'write'});
    if(plus){
      app('resume','恢复订阅',1,'sync',{policy:'serial'});
      flow('online','重新上线',pick(2,10,25),180,'resume last',{need:'resume last_read privacy grant_read push'});
      wire('resume','last',{access:'read'});wire('resume','privacy');
    }
    b.load('privacy',visibility==='send'?.2*degree:.12,visibility==='token'?64:4);
    b.load('check',newer==='epoch'?.2:0,rate*ttl/1024);
    b.scale='每次位置更新通知 '+degree+' 位好友';anchor('push','last');
    b.hazard={key:'push',kind:pro?'one':'slow',factor:5};
    b.expect('撤权即时生效','只给乙，发送在核验之后');
    b.expect('位置不回退','版本 2/9，有效期 30–90 秒');
    test(({event,check,fact,order,lanes})=>{
      let current=[2,8];
      for(const [gen,seq] of [[2,9],[1,250],[2,7]]){
        if(newer==='arrival'||(newer==='seq'?seq>current[1]:gen>current[0]||gen===current[0]&&seq>current[1]))current=[gen,seq];
        event('位置',gen+' 代 · 序 '+seq,'可见版本 '+current.join('/'));
      }
      const leaked=[{user:'甲',v:1},{user:'乙',v:2}].filter(job=>visibility==='start'||job.v===2);
      event('撤销','甲的消息已排队，授权从 1 更新到 2','投递给 '+leaked.map(x=>x.user).join('、'));
      fact('每次更新推送',lanes.src.sent?(lanes.src.counts.push||0)/lanes.src.sent:0,'次');
      check('撤权即时生效',leaked.length===1&&order('src','grant','push')&&(!plus||order('online','grant','push')),leaked.length+' 人收到',
        '推送和授权读取要有先后关系。排队消息出队时重查或校验授权代次。','privacy grant push');
      check('位置不回退',current.join('/')==='2/9'&&ttl>=30&&ttl<=90,current.join('/')+' · '+ttl+' 秒',
        '跨设备先看代次再看序号，并给断线补取设置时效。','last check resume');
    });
  });
  A.define('maps',b=>{
    b.guidance={
      assign:'单个司机到某位乘客最快，不一定让所有乘客的等待总和最小。成组比较需要更多候选时间。',
      closure:'旧路线仍能命中缓存。封路时可切换路网版本，也可在出发前再查一次路况。',
      off:'过于敏感会被定位噪声触发额外请求，反应太慢则让用户长时间沿着过期路线行驶。'
    };
    b.trials=[
      ['closure','stale','路段封闭后继续用旧缓存，路线耗时还能兑现吗？'],
      ['assign','greedy','优先派出最近司机，两单合计时间会变短吗？'],
      ['off','each','每次定位都重算，增加多少次行中计算？']
    ];
    b.dependencies={
      src:['geo route'],
      traffic:['refresh route'],
      batch:['dispatch table pair route'],
      gps:['match route']
    };
    const {app,part,flow,wire,choose,anchor,test,pick,plus,pro,alt}=b;
    b.headline='导航既要返回路线、展示地图，也要处理交通更新。批量派单要避免让一个司机的近路拖累整组。';
    b.variants=['按路网版本失效，偏航后重算','出发前复查封路清单，增加查询侧处理成本'];
    const assign=choose('assign','配对策略',{pair:'整组比较总耗时',greedy:'逐个选择最近司机'},'pair');
    const closure=choose('closure','封路处理',{version:'更新路网版本',confirm:'出发前复查封路',stale:'继续使用旧缓存'},'version','confirm');
    const off=choose('off','重算时机',{deviation:'连续两次偏航',each:'每次定位',never:'不重算'},'deviation','deviation');
    const rate=pick(15,45,90),side=pick(2,8,16);
    app('geo','地址与道路匹配',1.1,'location',{policy:'serial'});
    part('route','路线与 ETA','osrm',{copies:pro?2:1},{origins:1,destinations:1,graphMB:pick(512,1024,2048)});
    flow('src','路线请求',rate,160,'geo route');
    part('tiles','地图瓦片缓存','cdn',{hit:92,kb:56});
    part('origin','地图瓦片源站','s3');
    flow('view','地图显示',rate*3,180,'tiles origin',{need:'tiles @tiles|origin_get',kb:.3});
    wire('tiles','origin',{access:'read'});
    app('refresh','交通权重更新',2,'sync');
    flow('traffic','交通探针',rate*2,200,'refresh route',{type:'event',clock:'steady',every:1});
    if(plus){
      app('dispatch','批量派单',1,'query',{policy:'serial'});
      part('table','路网时间矩阵','osrm',{lanes:8},{origins:side,destinations:side,graphMB:1024});
      app('pair','司机乘客配对',.8,'rank');
      flow('batch','派单批次',pick(2,10,24),240,'dispatch table',{need:'dispatch table pair route'});
      wire('dispatch','pair');wire('pair','route');
      b.load('pair',assign==='pair'?side**3*.0009:side*.005);
    }
    if(pro){
      flow('gps','行中定位',off==='each'?rate*10:rate,160,'match route',{type:'event',need:'match route'});
      b.roles.gps.bind=n=>{n.p.rps=off==='each'?rate*10:rate;};
      app('match','偏航复核',.65,'location');
    }
    b.load('geo',closure==='confirm'?1.7:.4);b.load('refresh',closure==='version'?1:.1);
    anchor('route','origin');b.hazard={key:'route',kind:pro?'one':'slow',factor:3};
    b.scale=plus?side+' × '+side+' 路网时间矩阵，另有定位和地图请求':'一条路线、地图浏览和交通更新';
    b.expect('路况变化可见',pro?'避开封闭路段，偏航后能重算':'路况变更后不返回已封闭路段');
    if(b.plus)b.expect('矩阵覆盖与派单','至少 '+side+' × '+side+'，固定两单最短 135 秒，封路后改为 320 秒');
    test(({event,check,fact,tune,order,active,lanes})=>{
      fact('路线请求',lanes.src.sent,'次','单独统计目的地请求，不含交通更新或派单。');
      fact('瓦片回源',lanes.view.counts.origin_get||0,'次','命中边缘缓存时不回源。');
      if(pro)fact('行中重算',lanes.gps.counts.route||0,'次','每次定位重算的开销要和偏航触发比较。');
      const costs=[[60,65],[70,260]];
      const cost=(m,i)=>m[0][i]===null||m[1][1-i]===null?Infinity:m[0][i]+m[1][1-i];
      const solve=m=>assign==='pair'?Math.min(cost(m,0),cost(m,1)):cost(m,(m[0][0]??Infinity)<=(m[0][1]??Infinity)?0:1);
      const eta=solve(costs);costs[0][1]=null;
      event('R1','道路 A→B 已封闭',closure==='stale'?'仍返回旧路线':'检查新路网后绕行');
      check('路况变化可见',active('refresh')&&closure!=='stale'&&(!pro||off!=='never'),closure==='stale'?'旧路线':pro&&off==='never'?'偏航后不重算':'重新选路','失效旧路网版本或复查封路。定位噪声可能放大频繁重算。','refresh route geo match');
      if(plus){
        const t=tune('table'),pairs=(t.origins||0)*(t.destinations||0);
        fact('矩阵结果数',pairs,'对/批','每个结果按 8 B 暂存。');fact('两单合计',eta,'秒');
        event('R2','时间矩阵 [[60,65],[70,260]]','两单合计 '+eta+' 秒');
        event('R3','原本 65 秒的路线改为不可达','重排后 '+(Number.isFinite(solve(costs))?solve(costs)+' 秒':'无解'));
        check('矩阵覆盖与派单',eta===135&&solve(costs)===320&&t.origins>=side&&t.destinations>=side&&order('batch','table','pair'),
          pairs+' 对 · '+eta+' 秒',
          '先取矩阵再配对。不可达不能填 0，也要检查逐单贪心的整体代价。','table pair dispatch');
      }
    });
  });
})();
