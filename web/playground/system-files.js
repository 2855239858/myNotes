(() => {
  'use strict';
  const L=globalThis.DesignLab,A=L.Arch;
  A.define('objects',b=>{
    b.guidance={
      publish:'分块物理写入和对象可见是两件事。目录一旦对外承诺可读，客户端会按清单取回完整内容。',
      gc:'长时间上传的首块可能很旧。要区分正在被租约保护的分块和确实没有引用的孤儿。'
    };
    b.trials=[
      ['publish','first','第一块写完就发布，后续上传中断时读者会看到什么？'],
      ['gc','age','只按创建时间回收，慢上传正在使用的旧分块会怎样？']
    ];
    b.dependencies={
      src:['put disks_put meta_write'],
      read:['get meta_read disks_get'],
      sweep:['collector meta_read disks_get'],
      repair:['heal disks_put']
    };
    const {app,db,part,flow,wire,choose,test,pick,alt,anchor,plus,pro}=b;
    b.headline='大文件按块写入，只有可恢复的完整对象才能出现在目录里。盘故障与中断上传要分别处理。';
    b.variants=['16 盘，4 份校验，优先节省磁盘','12 盘，6 份校验，提高读容错并增加写带宽'];
    const publish=choose('publish','目录发布',{manifest:'核对完整清单后提交',first:'首个分块完成即发布'},'manifest');
    const gc=choose('gc','回收依据',{lease:'无引用且上传租约过期',age:'只看创建时间'},'lease');
    const size=pick(96,160,256),rate=pick(8,20,32);
    part('disks','纠删盘组','minio',{readMB:375},{action:'put',drives:alt?12:16,parity:alt?6:4},
      '一个盘组包含数据分片和校验分片。读操作不增加保留量。');
    db('meta','对象目录',35);
    app('put','分块上传',1.2,'sync',{policy:'serial'});
    flow('src','写入分块',rate,260,'put disks',{kb:size,need:'put disks_put meta_write',min:{disks_put:size},once:['meta']});
    wire('put','disks',{access:'write',label:'数据分片'});wire('put','meta',{access:'write',kb:.35,label:'清单版本'});
    app('get','对象读取',1.4,'query',{policy:'serial'});
    flow('read','读取对象',rate*2,260,'get meta',{need:'get meta_read disks_get',min:{disks_get:size},kb:.2});
    wire('get','meta',{access:'read'});wire('get','disks',{access:'read',kb:size,label:'完整块'});
    if(plus){
      app('collector','核对孤块',4,'sync',{policy:'serial'});
      flow('sweep','回收时钟',1,500,'collector meta',{type:'event',clock:'pulse',every:3,need:'collector meta_read disks_get'});
      wire('collector','meta',{access:'read'});wire('collector','disks',{access:'read',kb:.25});
    }
    if(pro){
      app('heal','分片重建',2,'convert',{kb:size});
      flow('repair','修复任务',4,500,'heal disks',{type:'event',clock:'steady',need:'heal disks_put'});
      wire('heal','disks',{access:'write'});
    }
    b.load('put',publish==='manifest'?.45:.03);b.load('meta',gc==='lease'?.12:0,24);
    b.hazard={key:'disks',kind:'slow',factor:3};anchor('meta','disks');
    b.expect('完整对象才可见','先落块后发布，读取先查清单再取块');
    b.expect('读写门槛',({tune})=>{
      const t=tune('disks'),k=t.drives-t.parity;
      return Number.isFinite(k)?'读至少 '+k+' 块，写至少 '+(k+(t.drives===2*t.parity?1:0))+' 块':'满足数据块和写入门槛';
    });
    if(b.plus)b.expect('回收不伤活跃上传','未提交且仍有租约的块保留');
    test(({event,check,fact,tune,order,active})=>{
      const t=tune('disks'),k=t.drives-t.parity,write=k+(t.drives===2*t.parity?1:0);
      const missing=pick(1,2,3),live=t.drives-missing;
      fact('写入放大',t.drives/k,'倍','数据和校验分片的合计字节除以原始大小。');
      fact('最少在线盘',k+' 读 / '+write+' 写','块盘','按题设的 MinIO 纠删组计算，未模拟具体对象存储服务内部布局。');
      const pieces=new Set([1,3]);
      const visible=publish==='first'?pieces.size>0:[1,2,3].every(x=>pieces.has(x));
      event('上传中','块 1、3 已落盘，块 2 尚在重试',visible?'目录已暴露残缺对象':'读者看不到新版本');
      event('故障','掉 '+missing+' 块盘',live+' 块在线，写入门槛 '+write);
      check('完整对象才可见',!visible&&order('src','disks','meta')&&order('read','meta','disks'),
        visible?'半件可见':'检查清单和读写顺序',
        '把上传、读取的两条分支设为串行并检查次序。完成分段请求仍需确认实际结果。','put get meta disks');
      check('读写门槛',live>=write&&live>=k,live+' 块在线',
        '校验份数能换取容错，也会提高传输量。增加独立故障域，不能只调并发。','disks');
      if(plus)check('回收不伤活跃上传',gc==='lease'&&active('collector'),gc==='lease'?'保留有效租约':'按时间删除','验证引用和上传租约，再回收孤块。','collector meta');
    });
  });
  A.define('drive',b=>{
    b.guidance={
      conflict:'两台设备都从同一版开始编辑。保留冲突副本占用空间，返回冲突要求客户端参与合并。',
      cursor:'长期离线可能错过已清理的变更。补一次快照会增加下载，但能恢复当前完整目录。'
    };
    b.trials=[
      ['block',256,'同样传 1 MiB，改用 256 KiB 的块要做几次对象操作？'],
      ['conflict','last','较旧编辑最后到达，直接覆盖后另一台设备的更改还在吗？']
    ];
    b.dependencies={
      src:['sync upload chunks_put versions_write notify'],
      down:['pull versions_read download chunks_get'],
      remove:['deleteJob versions_write'],
      sweep:['gc versions_read']
    };
    const {app,db,part,flow,wire,anchor,choose,test,pick,plus,pro,alt}=b;
    b.headline='两台离线设备编辑同一版本，删除和编辑乱序到达。任何可见的版本都必须能取回完整文件。';
    b.variants=['基于原版本条件更新，冲突另存','冲突返回客户端合并，保存更长的删除记录'];
    const conflict=choose('conflict','旧版本写入',{copy:'保留冲突副本',reject:'拒绝并让客户端合并',last:'按到达覆盖'},'copy','reject');
    const cursor=choose('cursor','游标失效',{snapshot:'全量快照再接增量',skip:'从最新尾部继续'},'snapshot');
    const life=b.num('life','删除记录保留','天',1,180,14,30,'离线设备在 7 天后重连。');
    const size=b.num('block','传输块大小','KiB',32,512,128,64,'固定传输 1 MiB 文件。尾块按整块预留，每次提交等全部分块落盘。');
    const rate=pick(3,9,18),blocks=Math.ceil(1024/size);
    b.scale='每次同步 1 MiB · '+blocks+' 块 × '+size+' KiB，尾块补齐';
    app('sync','版本提交',1.4,'sync',{policy:'serial'});
    part('chunks','不可变块','s3',{},{action:'put'});db('versions','版本目录',55);
    app('upload','并行写块',.45,'sync');app('download','并行取块',.4,'sync');
    flow('src','版本上传',rate,250,'sync upload chunks',{kb:1024,need:'sync upload chunks_put:'+blocks+' versions_write',min:{chunks_put:size},once:['versions_write']});
    wire('src','sync',{mbps:5000});wire('sync','upload',{mbps:5000});
    wire('upload','chunks',{access:'write',kb:size,calls:blocks,mbps:5000});wire('sync','versions',{access:'write',kb:.5,label:'预期版本'});
    app('pull','同步游标',1,'sync',{policy:'serial'});
    flow('down','跨端拉取',rate*2,250,'pull versions',{need:'pull versions_read download chunks_get:'+blocks,min:{chunks_get:size}});
    wire('pull','versions',{access:'read'});wire('pull','download');wire('download','chunks',{access:'read',kb:size,calls:blocks,mbps:5000});
    if(plus){
      app('deleteJob','写入删除记录',1,'sync');
      flow('remove','删除请求',pick(1,3,6),130,'deleteJob versions',{need:'deleteJob versions_write'});
      wire('deleteJob','versions',{access:'write'});
      part('notify','变更推送','socket',{ms:.5,lanes:16});
      wire('sync','notify',{kb:.3,label:'版本通知'});b.lanes[0].need.push('notify');
    }
    if(pro){
      flow('sweep','过期核对',1,300,'gc versions',{type:'event',clock:'pulse',every:3,need:'gc versions_read'});
      app('gc','引用与游标核对',3,'sync');wire('gc','versions',{access:'read'});
    }
    anchor('chunks','versions');b.hazard={key:'sync',kind:pro?'one':'slow'};
    b.load('versions',conflict==='copy'?.5:.2,0,plus?life*pick(1,3,6)*86400*48/1048576:0);
    b.load('pull',cursor==='snapshot'?.5:0);
    b.expect('并发版本和发布','写齐所有块再发布'+(plus?'和通知':'')+'，保留 v2，报告一次冲突');
    if(b.plus)b.expect('删除与游标续接','重连不复活，过期游标重建快照');
    test(({event,fact,check,order})=>{
      let file='v1',conflicts=0;
      for(const [device,base,value] of [['甲','v1','v2'],['乙','v1','v3']]){
        if(file===base||conflict==='last')file=value;else conflicts++;
        event(device,'基于 '+base+' 提交 '+value,'当前 '+file+' · 冲突 '+conflicts);
      }
      const revived=life<7||conflict==='last';
      if(plus)fact('删除记录估算',life*pick(1,3,6)*86400*48/1048576,'MiB','按每条删除记录 48 B 与日常删除速率估算。');
      fact('传输一份 1 MiB 文件',Math.ceil(1024/size),'块','未扣除重复块。减小块能减少局部编辑的重传字节，也增加元数据操作。');
      check('并发版本和发布',file==='v2'&&conflicts===1&&order('src','chunks_put','versions_write')&&order('down','versions_read','chunks_get')&&(!plus||order('src','versions_write','notify')),
        file+' · 冲突 '+conflicts,'依据基础版本比较提交，不允许第二个设备静默覆盖。','sync versions chunks pull');
      if(plus){
        event('7 天后','另一台旧设备补传已删除文件',revived?'旧文件复活':'保留删除状态');
        check('删除与游标续接',!revived&&cursor==='snapshot',revived?'旧文件复活':cursor==='snapshot'?'重建同步':'跳过历史','保留删除记录覆盖离线期。先建立新快照再接增量。','versions pull deleteJob');
      }
    });
  });
  A.define('image',b=>{
    b.guidance={
      guard:'并行任务的完成顺序不受上传顺序约束。发布时要知道转换的是哪一个对象版本。',
      prefix:'派生图也是一次对象写入。输入输出共用通知范围时，结果可能反过来再次触发处理。'
    };
    b.trials=[
      ['guard','finish','第二次上传先完成转码。以完成顺序发布，用户最终看到第几版？'],
      ['prefix','all','如果缩略图也触发制图事件，任务会在何处停止？']
    ];
    b.dependencies={
      src:['put original_put jobs convert thumb_put'],
      redo:['retry original_get convert thumb_put']
    };
    const {app,queue,part,flow,wire,anchor,choose,test,pick,plus,pro,alt}=b;
    b.headline='同一张头像被连续上传两次。旧版转码更慢，也不能覆盖用户的新头像。';
    b.variants=['事件只携带对象位置和版本，任务再读取原图','队列携带完整小图，减少一次源站读取'];
    const guard=choose('guard','派生文件发布',{version:'按对象版本条件更新',finish:'最后完成者覆盖'},'version');
    const prefix=choose('prefix','通知范围',{raw:'仅接收原图前缀',all:'所有新对象'},'raw');
    const rate=pick(4,12,25),size=128;
    app('put','上传协调',1,'sync',{policy:'serial'});
    part('original','原图存储','s3',{},{action:'put'});
    queue('jobs','制图任务','sqs',{consumers:12,prefetch:3});
    app('convert','缩略图生成',24,'convert',{policy:'serial',lanes:10,kb:16});
    part('thumb','缩略图存储','s3',{},{action:'put'});
    flow('src','原图上传',rate,900,'put original',{api:100,kb:size,need:'put original_put jobs convert thumb_put',min:{original_put:size,thumb_put:16},once:['original_put','thumb_put'],evidence:t=>{
      const whole=t.sizes.jobs>=size&&t.sizes.convert>=size;
      const fetched=t.sizes.original_get>=size&&t.ready.original_get<=t.dispatch.thumb_put&&t.ready.jobs<=t.dispatch.original_get;
      return whole||fetched?null:'original_get';
    }});
    wire('put','original',{access:'write'});wire('put','jobs',{kb:alt?size:.3,label:alt?'原图数据':'对象指针'});wire('jobs','convert');
    if(!alt)wire('convert','original',{access:'read',kb:size,label:'读原图'});
    wire('convert','thumb',{access:'write',label:'写缩略图'});
    part('cdn','缩略图分发','cdn',{hit:80,kb:16});
    flow('view','预览头像',rate*4,140,'cdn thumb',{need:'cdn @cdn|thumb_get'});
    wire('cdn','thumb',{access:'read'});
    if(plus){
      flow('redo','漏转复核',1,900,'retry original',{clock:'pulse',every:3,type:'event',need:'retry original_get convert thumb_put',min:{original_get:size,thumb_put:16}});
      app('retry','补发制图',2,'sync',{policy:'serial'});wire('retry','original',{access:'read',kb:size});wire('retry','convert',{kb:size});
    }
    b.load('convert',guard==='version'?1:0);anchor('original','thumb');b.hazard={key:'convert',kind:pro?'one':'slow'};
    b.expect('图像可取且有版本','先保存原图，最终显示 v2，传指针要能回读');
    if(b.plus)b.expect('阻断派生通知循环','缩略图写入不触发自身');
    test(({event,check,fact,node,d,result,order,lanes})=>{
      let current=0;
      for(const v of [2,1,2,1]){
        if(guard==='finish'||v>current)current=v;
        event('完成 v'+v,'任务回调','展示 v'+current);
      }
      const edge=d.edges.find(e=>e.from===node('put')?.id&&e.to===node('jobs')?.id);
      const kb=edge?result.links[edge.id].bytes/1024/Math.max(1,result.links[edge.id].count):0;
      fact('每条队列消息',kb,'KiB','只放对象指针时，生成端还要读取原图。');
      const bad=lanes.src.miss.original_get||0;
      const sequenced=order('src','original_put','jobs')&&order('src','jobs','convert')&&order('src','convert','thumb_put')&&
        (!plus||order('redo','original_get','convert')&&order('redo','convert','thumb_put'));
      check('图像可取且有版本',current===2&&sequenced&&!bad,
        '当前版本 '+current+'，队列 '+kb.toFixed(1)+' KiB · 缺原图 '+bad+' 次'+(sequenced?'':' · 未满足先取图、再转换、最后保存'),
        '核对事件载荷和读原图连线，并以版本判断是否还允许发布。','put jobs original convert thumb');
      if(plus)check('阻断派生通知循环',prefix==='raw',prefix==='raw'?'限定输入目录':'输出再次触发','通知只订阅原图前缀，或分开输入输出容器。','jobs thumb');
    });
  });
})();
