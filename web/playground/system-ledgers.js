/* Business invariants are checked on explicit, small histories in addition
 * to live service traffic. These are exercises, not settlement protocols. */
(() => {
  'use strict';
  const L=globalThis.DesignLab,A=L.Arch;
  A.define('charge',b=>{
    b.guidance={
      retry:'超时只表示调用方没有收到答复。原请求可能已经扣款，换键会让渠道把重试当作另一笔。',
      state:'渠道回调可能晚到或乱序。决定怎么验证金额，以及成功后还能否退回处理中。',
      unique:'同一笔收款可能对应多个回调号。账本要能区分重复上报和合法的另一笔业务。'
    };
    b.trials=[
      ['retry','new','渠道扣款成功后响应丢了。换一个键重试，用户实际被扣几次？'],
      ['ttl',24,'把去重记录缩短到一天，空间减少多少？挑战档的重试还受保护吗？']
    ];
    b.dependencies={
      src:['accept intent_write rail'],
      reply:['verify post intent_write ledger_write'],
      audit:['reconcile intent_read','reconcile ledger_read']
    };
    const {choose,app,db,queue,flow,line,wire,anchor,test,pick,plus,pro,alt}=b;
    b.headline='先持久记录支付意图。渠道已扣款但响应丢失时，既不能再扣，也不能漏记。';
    b.variants=['先记意图，再用同一业务键重试渠道','对未知结果主动查单，回调排队后入账'];
    const retry=choose('retry','渠道结果未知',{reuse:'原业务键重试',lookup:'先查单再决定',new:'换键重试',fail:'直接标失败'},'reuse','lookup');
    const state=choose('state','回调归并',{monotone:'校验金额与状态迁移',latest:'用最后到达的状态'},'monotone');
    const unique=choose('unique','账本唯一约束',{order:'订单与业务动作',event:'回调事件号',none:'每次都新增'},'order');
    const days=b.num('ttl','本地去重保留','小时',1,168,48,36,'挑战档在 30 小时后重放结果。这里调整本地去重，渠道键过期后需查单，不能假定仍能安全重试。');
    const rate=pick(12,48,96);
    app('accept','支付编排',1.4,'order',{policy:'serial'},'写意图成功后，才允许对渠道产生外部副作用。');
    db('intent','支付意图',75);
    app('rail','渠道适配',28,'payment',{lanes:20},'区分明确拒绝和未知结果。等待期间占用一个连接。');
    flow('src','发起支付',rate,180,'accept intent',{need:'accept intent_write rail',once:['rail']});
    wire('accept','intent',{access:'write',label:'先写意图'});wire('accept','rail',{label:'再请求渠道'});
    app('verify','回调验收',1,'auth');app('post','状态归并',1.5,'ledger',{policy:'serial'});
    db('ledger','实收账本',100);
    const log=queue('log','回调缓冲','rabbit');log.optional=!alt;
    flow('reply','渠道回调',rate,350,alt?'verify log post':'verify post',
      {need:'verify post intent_write ledger_write',once:['ledger'],api:80});
    b.trigger('rail','reply',{origin:'src',metric:'processed',label:'渠道处理后回调',delayMs:35});
    wire('post','intent',{access:'write',label:'核对凭据'});wire('post','ledger',{access:'write',label:'确认收入'});
    if(plus){
      flow('audit','对账批次',1,600,'reconcile intent',{clock:'pulse',every:3,type:'event',need:'reconcile intent_read ledger_read'});
      app('reconcile','渠道对账',6,'sync');
      wire('reconcile','intent',{access:'read'});wire('reconcile','ledger',{access:'read'});
    }
    anchor('ledger');b.hazard={key:'rail',kind:pro?'one':'slow',factor:2};
    const dedupMB=days*rate*3600*80/1048576;
    b.load('accept',retry==='lookup'?1.9:.25);b.load('intent',0,0,dedupMB);
    b.load('post',state==='monotone'?.55:0,unique==='order'?24:0);
    b.expect('先持久化后扣款','成功样本中先写意图，并等待持久化');
    b.expect('同一意图最多扣一次','恰好一笔且不误报失败');
    b.expect('乱序回调与账本','只入账一次，已成功状态不回退');
    test(({check,fact,event,active,order,node,tune})=>{
      const charged=new Set(),posted=new Set();
      const submit=k=>charged.add(k);
      submit('P7');event('1','P7 渠道扣款 80，响应超时','渠道已收 80，本站状态为未知');
      let status='unknown';
      if(retry==='new')submit('P8');
      else if(retry==='reuse')submit('P7');
      else if(retry==='fail')status='failed';
      const unresolved=status==='failed';
      event('2','客户端重试',charged.size+' 笔扣款，当前状态 '+status);
      const callbacks=[['E1','success',0],['E1','success',1],['E2','success',2],['E3','pending',3]];
      if(pro)callbacks.push(['E1','success',30]);
      let count=0;
      for(const [id,value,hour] of callbacks){
        if(value==='success'){
          const key=(unique==='order'?'P7':unique==='event'?id:String(count))+'/'+Math.floor(hour/days);
          if(!posted.has(key)){posted.add(key);count++;}
        }
        if(state==='latest'||status!=='success')status=value;
      }
      event('3','成功回调重复，处理中回调晚到','入账 '+count+' 次，最终状态 '+status);
      fact('意图去重记录',dedupMB,'MiB','按常态支付率、保留小时和每份 80 B 估算，计入意图库每副本磁盘。');
      fact('实际扣款',charged.size*80,'元');fact('实收入账',count*80,'元');
      check('先持久化后扣款',order('src','intent','rail')&&tune('intent').flush==='sync'&&node('accept')?.p.policy==='serial',
        tune('intent').flush!=='sync'?'未等待意图日志持久化':order('src','intent','rail')?'先意图后渠道':'未观察到正确顺序',
        '支付编排先串行写意图，再调用渠道。核对事务日志确认设置。','accept intent rail');
      check('同一意图最多扣一次',charged.size===1&&!unresolved,charged.size+' 笔'+(unresolved?'，误报失败':''),'未知时保留原业务键或查单，不能据超时判失败。','rail accept');
      check('乱序回调与账本',count===1&&status==='success'&&state==='monotone'&&(!plus||active('reconcile')),
        count+' 次 · '+status,'以业务动作去重并校验迁移，覆盖最迟重放，保留对账通道。','post ledger reconcile');
    });
  });
  A.define('wallet',b=>{
    b.guidance={
      reserve:'行锁能串行更新本地余额。冻结可跨步骤保护资金，但要跟踪未完成的预留并处理释放。',
      post:'借方扣款后、贷方入账前可能中断。两侧的入账状态需要能一起核对或恢复。',
      key:'一次转账可被不同设备重试。请求标识可能改变，原转账号和动作应能识别同一效果。'
    };
    b.trials=[
      ['reserve','read','两个请求先后读到同一余额，再各自扣款，最低余额会是多少？'],
      ['post','separate','借贷分两步写，第一步成功后服务中断，余额加总会怎样？']
    ];
    b.dependencies={
      src:['debit funds_write pair books_write'],
      balance:['view funds_read'],
      reverse:['refund books_write','refund funds_write'],
      audit:['auditJob books_read','auditJob funds_read']
    };
    const {choose,app,db,flow,wire,anchor,test,pick,plus,pro,alt}=b;
    b.headline='A 有 100 元，同时向 B 和 C 各转 80 元。处理重复确认、资金冻结和冲正。';
    b.variants=['按账户顺序加锁，在本地事务中成对过账','先冻结再完成，额外维护可追踪的预留记录'];
    const style=choose('reserve','并发控制',{lock:'事务锁定账户',hold:'先冻结再完成',read:'先读余额后扣款'},'lock','hold');
    const pair=choose('post','分录提交',{atomic:'同一提交单元',separate:'借贷分开写'},'atomic');
    const key=choose('key','唯一键',{transfer:'原转账号与动作',request:'每次请求号'},'transfer');
    const rate=pick(32,100,200);
    app('debit','余额准入',1.5,'reserve',{policy:'serial'});
    app('pair','借贷校验',1.8,'ledger',{policy:'serial'});
    db('books','复式分录',90,'postgres mysql',{lanes:16,hot:4});
    db('funds','余额与预留',60,'mysql postgres',{lanes:16,hot:8});
    flow('src','转账指令',rate,150,'debit funds',{need:'debit funds_write pair books_write',once:['books','funds']});
    wire('debit','funds',{access:'write',label:'条件扣减'});wire('debit','pair',{label:'准入后提交'});
    const hold=db('holds','预留日志',100);hold.optional=!alt;
    if(alt)wire('pair','holds',{access:'write',label:'预留凭据'});
    wire('pair','books',{access:'write',label:'成对分录'});
    flow('balance','查可用余额',rate*2,80,'view funds',{need:'view funds_read'});
    app('view','可用额查询',.75,'query');wire('view','funds',{access:'read'});
    if(plus){
      flow('reverse','转账冲正',pick(1,6,16),190,'refund books',{need:'refund books_write funds_write',once:['books','funds']});
      app('refund','按原单冲正',2,'ledger');
      wire('refund','books',{access:'write'});wire('refund','funds',{access:'write'});
    }
    if(pro){
      flow('audit','核账时钟',1,600,'auditJob books',{type:'event',clock:'pulse',every:3,need:'auditJob books_read funds_read'});
      app('auditJob','余额重算',4,'ledger');wire('auditJob','books',{access:'read'});wire('auditJob','funds',{access:'read'});
    }
    b.load('debit',style==='hold'?1.1:style==='lock'?.6:0,style==='hold'?40:0);
    b.load('pair',pair==='atomic'?.6:0,key==='transfer'?32:0);
    anchor('books');b.hazard={key:'pair',kind:pro?'one':'slow',factor:4};
    b.expect('并发不可透支','一笔成功，无负余额和悬挂冻结');
    b.expect('借贷守恒与提交顺序','同币借贷相抵，资金准入后才写账');
    if(b.plus)b.expect('冲正不增发','冲正一次后恢复到 100 元');
    test(({check,fact,event,active,tune,order})=>{
      let available=100,credit=0,debit=0,locked=0;const seen=new Set();
      const successful=[];
      for(const id of ['B','C']){
        if((style==='read'?100:available)>=80){
          available-=80;successful.push(id);if(style==='hold')locked+=80;
        }
      }
      const low=available;
      event('1','并发请求各 80','准入 '+successful.join('、')+'，可用 '+available+'，冻结 '+locked);
      for(const id of successful){
        debit+=80;if(style==='hold')locked-=80;
        if(pair==='atomic')credit+=80;
      }
      const delta=credit-debit;
      event('2','借方写完时进程退出','恢复后贷方 − 借方 = '+delta);
      if(plus)for(const req of ['R1','R2']){
        const id=key==='transfer'?'B:reverse':req;
        if(seen.has(id))continue;
        seen.add(id);available+=80;credit-=80;
      }
      if(plus)event('3','B 的冲正请求到达两次','执行 '+seen.size+' 次，可用 '+available);
      fact('最低可用余额',low,'元');fact('未配平差额',Math.abs(delta),'元');
      check('并发不可透支',low>=0&&successful.length===1&&locked===0&&(style!=='hold'||active('holds')),
        '准入 '+successful.length+' 笔 · 最低 '+low,'把余额条件与扣减放在同一操作。冻结方案还需要接好预留日志。','funds debit holds');
      check('借贷守恒与提交顺序',delta===0&&tune('books').flush==='sync'&&order('src','funds','books'),
        '差额 '+delta+' · '+(order('src','funds','books')?'先校验资金':'无顺序凭据'),
        '将借贷作为同一个提交单元。余额投影和分录分库时，还需说明恢复协议。','pair books funds debit');
      if(plus)check('冲正不增发',available===100&&seen.size===1&&available+credit+locked===100,'付款方 '+available+' 元，接收方合计 '+credit+' 元','冲正键需要关联原单，不能只依赖本次请求号。','refund books');
    });
  });
  A.define('payment',b=>{
    b.guidance={
      key:'重投可以沿用消息号，也可能生成新消息号。先确定哪一个标识代表同一次入账。',
      state:'迟到的处理中回执可能覆盖已支付状态。还要核对回执的金额与原始订单。'
    };
    b.trials=[
      ['key','message','同一笔业务收到两个不同的回执号，只按消息号去重会记多少钱？'],
      ['state','last','支付完成后又收到一份旧状态，哪种更新策略会让订单回退？']
    ];
    b.dependencies={
      src:['verify inbox_write merge books_write'],
      query:['view books_read'],
      retry:['replay inbox_read merge books_write']
    };
    const {choose,app,db,queue,flow,wire,anchor,test,alt,plus,pro,pick}=b;
    b.headline='支付机构重复投递已成功的结果。回调入口要快速确认，并确保收款最终只入账一次。';
    b.variants=['验收后写收件箱，同步完成归并','持久入队先回复，异步应用结果'];
    const idem=choose('key','回执去重键',{order:'交易号与动作',message:'消息号',attempt:'请求号'},'order');
    const compare=choose('state','状态冲突',{check:'对照原单并拒绝回退',last:'最后到达者覆盖'},'check');
    const rate=pick(24,68,140);
    app('verify','回执核对',1,'auth',{policy:'serial'});
    db('inbox','回执收件箱',100);db('books','交易分录',100);
    const q=queue('buffer','回执队列','rabbit',{early:true});q.optional=!alt;
    app('merge','入账处理',1.5,'ledger');
    flow('src','支付回执',rate,250,'verify inbox',{api:60,need:'verify inbox_write merge books_write',once:['books']});
    wire('verify','inbox',{access:'write'});wire('verify',alt?'buffer':'merge');
    if(alt)wire('buffer','merge');wire('merge','books',{access:'write'});
    flow('query','交易查询',rate,80,'view books',{need:'view books_read'});app('view','状态查询',1,'query');
    wire('view','books',{access:'read'});
    if(plus){
      flow('retry','重放时钟',1,400,'replay inbox',{clock:'pulse',every:2,type:'event',need:'replay inbox_read merge books_write'});
      app('replay','找回未处理回执',3,'sync',{policy:'serial'});
      wire('replay','inbox',{access:'read'});wire('replay','merge');
    }
    b.load('merge',compare==='check'?.8:0,idem==='order'?20:0);
    anchor('books');b.hazard={key:'merge',kind:pro?'one':'slow',factor:5};
    b.expect('收件责任','校验、持久记录、确认');
    b.expect('金额和最终状态','50 元，已支付');
    test(({check,fact,event,order,tune,lanes})=>{
      const seen=new Set();let booked=0,status='pending';
      for(const [attempt,msg,v,amount] of [['a','E1','paid',50],['b','E1','paid',50],['c','E2','paid',50],['d','E3','paid',51],['e','E4','pending',50]]){
        const id=idem==='order'?'P1:paid':idem==='message'?msg:attempt;
        if(!(compare==='check'&&(amount!==50||v==='pending'&&status==='paid'))){
          status=v;
          if(v==='paid'&&!seen.has(id)){seen.add(id);booked+=amount;}
        }
        event(attempt,msg+' · '+v+' · '+amount+' 元','账面 '+booked+' 元 · '+status);
      }
      fact('重复投递后实收',booked,'元');
      const before=lanes.src.delivered>0&&lanes.src.beforeAck.inbox_write===lanes.src.delivered;
      check('收件责任',before&&tune('inbox').flush==='sync'&&order('src','verify','inbox'),
        before?'确认前已记录':'没有记录凭据','先落收件箱再返回，不能只放到进程内。','verify inbox');
      check('金额和最终状态',booked===50&&status==='paid',booked+' 元 · '+status,'同一次业务动作只允许一条分录，丢弃不匹配的金额及倒退状态。','merge books');
    });
  });
})();
