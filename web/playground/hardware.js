/* Finite resource scheduling. Every placement has independent CPU, disk and
 * NIC budgets. Containers on a node share the node's clocks and also have
 * their own CPU and memory ceiling. The event engine owns task completion. */
(() => {
  'use strict';
  const L=globalThis.DesignLab;
  const fresh=()=>({mem:0,volume:0,files:0,cpu:0,io:0,tx:0,rx:0});
  const peak=(m,k,x)=>m.peak[k]=Math.max(m.peak[k],x);
  function account(a,key,start,duration,end,factor=1){
    const until=Math.min(start+duration,end);
    for(let t=start;t<until;){
      const sec=Math.floor(t/1000),next=Math.min((sec+1)*1000,until);
      if(next<=t)break;
      if(!a[sec])a[sec]=fresh();
      a[sec][key]+=(next-t)*factor;t=next;
    }
  }
  function hardware(d,a,states,api) {
    const {plan}=a,{at,time,stop}=api;
    const machines=plan.machines,events=[],dynamic=[],stores=[];
    const active=s=>s.instances.filter(r=>r.up);
    const hostCount=s=>new Set(active(s).map(r=>r.m).filter(Boolean)).size;
    function record(type,m,s,reason,detail) {
      if(events.length<300)events.push({t:time(),type,host:m?.id,node:s?.n.id,reason,detail});
    }
    function observe(m) {
      peak(m,'mem',m.mem);peak(m,'files',m.files);peak(m,'volume',m.volume);
    }
    // Remember the largest *attempt*, independently of the admitted peak.
    // A refused allocation can leave the usage graph below 100%.
    function mark(m,reason,requested,node,startup=false){
      m.errors[reason]=(m.errors[reason]||0)+1;
      if(requested!=null&&requested>(m.denied[reason]?.requested??-1))
        m.denied[reason]={requested,node:node?.n.id,startup};
      if(node&&requested!=null&&requested>(node.denied[reason]?.requested??-1))
        node.denied[reason]={requested,node:node.n.id,host:m.id,startup};
    }
    const dims=(m)=>({cpu:m.spec.cores,ram:m.spec.ram,storage:m.spec.storage*1024,
      files:m.spec.files,net:m.spec.nic,disk:m.spec.diskMB,iops:m.spec.iops});
    for(const m of machines.values()) {
      Object.assign(m,{limit:dims(m),mem:m.ram,volume:m.vol,files:m.fd,peak:fresh(),errors:{},denied:{},
        diskFree:0,tx:[],rx:[],series:[],timeline:[],offline:false,planned:false,
        transfers:new Set(),oom:0,crashes:0,cpuDelay:0,ioDelay:0,networkDelay:0,maxDemand:m.ram});
      if(m.ram>m.limit.ram||m.vol>m.limit.storage||m.fd>m.limit.files) {
        const reason=m.ram>m.limit.ram?'oom':m.vol>m.limit.storage?'storage':'files';
        m.blocked=true;
        if(reason==='oom')m.oom++;
        const demand=reason==='oom'?m.ram:reason==='storage'?m.vol:m.fd;
        mark(m,reason,demand,null,true);record('blocked',m,null,reason,reason==='files'?null:demand);
        m.mem=m.spec.reserve;m.files=0;
      }
      observe(m);
    }
    for(const s of states.values()){
      const c=plan.nodes.get(s.n.id),h=c.h;
      Object.assign(s,{cfg:c,t:c.t,lanes:c.lanes,desired:c.initial,desiredPeak:c.initial,
        cpuMs:0,cpuWait:0,ioWait:0,throttled:0,resourceTime:[],moves:0,coldStarts:0,
        sumOnlineMs:0,uptimeAt:0,scaleAt:0,normalFrom:null,peakOnline:0,blocked:0,
        nextRx:0,nextTx:0,retained:[],bytesWritten:0,diskMiB:0,maxMemory:0,
        stored:0,expireAt:0,usedRead:0,usedWrite:0,denied:{},
        clientLimit:L.serviceLimit(s.n,c.t,1),delivery:L.isBroker(s.n)?L.delivery(s.n,c.t):0,
        hold:s.p.hold||c.type==='run'||c.type==='lambda'||s.n.type==='lb'});
      if(c.dynamic)dynamic.push(s);
      if(s.n.type==='kafka')stores.push(s);
      if(c.source||c.managed){
        s.instances.forEach(r=>Object.assign(r,{up:true,ready:true,mem:0,base:0}));
      } else {
        s.instances=c.slots.map(r=>{
          const m=machines.get(r.host);
          const fail=m&&L.slotFailure(c,m,r);
          if(!m||fail) {
            s.blocked++;
            if(fail&&m&&(r.initial||!r.index)){
              mark(m,fail,fail==='oom'?r.ram:fail==='storage'?m.vol+r.vol:m.fd+r.fd,s,true);if(fail==='oom')m.oom++;
              record('blocked',m,s,fail,fail==='files'?null:fail==='storage'?r.vol:r.ram);
            }
          }
          return {m,used:0,disk:0,mem:r.initial&&m&&!fail?r.ram:0,base:r.ram,extraFiles:r.fd,extraVol:r.vol,
            ready:r.initial&&!!m&&!fail,up:r.initial&&!!m&&!m.blocked&&!fail,clocks:[],
            warming:false,index:r.index,unfit:!m||fail};
        });
      }
      s.online=active(s).length;s.peakOnline=s.online;
      s.hostsUp=hostCount(s);s.peakHosts=s.hostsUp;
      for(const r of s.instances)if(r.up)s.maxMemory=Math.max(s.maxMemory,r.mem);
      s.livePeak=0;
    }
    function isUp(s,r,i) {
      return r.ready&&!r.evicted&&!r.unfit&&!r.m?.offline&&!r.m?.planned&&!r.m?.blocked&&
        !s.stopped&&s.downIndex!==i;
    }
    function sync(s){
      api.update(s);
      s.sumOnlineMs+=s.online*(time()-s.uptimeAt);s.uptimeAt=time();
      let count=0;
      for(const [i,r] of s.instances.entries()){
        const was=r.up;r.up=isUp(s,r,i);if(r.up)count++;
        if(was&&!r.up){
          r.epoch=(r.epoch||0)+1;r.disk=0;
          // Recheck the surviving voting set now, even when the failed
          // follower's original response was beyond the observation window.
          for(const wake of r.followers||[])at(time(),wake);
        }
      }
      s.online=count;s.hostsUp=hostCount(s);
      if(count>s.peakOnline){s.peakOnline=count;s.peakHosts=s.hostsUp;}
    }
    function refresh(nodes,reason) {
      const affected=[...new Set(nodes)];
      for(const s of affected)sync(s);
      for(const s of affected)api.refresh(s,reason);
      api.pump();
    }
    function affected(m) {
      return m.members.map(v=>states.get(v.id));
    }
    function resetClocks(m){
      // CPU reservations are released per job. Cancel only the unconsumed
      // part of the current disk queue and the NIC calendar, including gaps.
      const now=time();
      if(m.diskFree>now)account(m.series,'io',now,m.diskFree-now,stop,-1);
      m.diskFree=0;
      for(const frame of m.transfers){
        const end=frame.src===m?frame.txEnd:frame.rxEnd;
        if(end<=now)continue; // Already off this NIC, e.g. propagation only.
        closeFrame(frame);
        if(frame.src!==m)unbook(frame.src,'tx',frame.begin,frame.txEnd);
        if(frame.dst!==m)unbook(frame.dst,'rx',frame.begin,frame.rxEnd);
        frame.lost=true;
        at(now,frame.interrupt);
      }
      for(const key of ['tx','rx']){
        for(const {start,end} of m[key]){
          const begin=Math.max(now,start);
          if(end>begin)account(m.series,key,begin,end-begin,stop,-1);
        }
        m[key]=[];
      }
    }
    function outage(m,on,why) {
      if(m.blocked)return;
      if(why==='oom')m.offline=on;else m.planned=on;
      if(on) {
        if(d.arch&&why==='host')m.interrupted=m.members.filter(v=>states.get(v.id).instances[v.index].up).map(v=>v.id);
        m.crashes++;resetClocks(m);
        for(const v of m.members){
          const r=states.get(v.id).instances[v.index];r.clocks=[];r.disk=0;
        }
      }
      record(on?'stop':'recover',m,null,why);
      refresh(affected(m),on?why:null);
    }
    function overflow(s,r,need) {
      const m=r.m;
      mark(m,'oom',(s.cfg.dynamic?r.mem:m.mem)+need,s);m.oom++;m.maxDemand=Math.max(m.maxDemand,m.mem+need);
      if(s.cfg.dynamic) {
        // A Pod or execution environment has its own cgroup limit. OOM
        // elsewhere on a node does not evict every other Pod.
        r.evicted=true;r.clocks=[];
        record('evict',m,s,'oom',r.mem+need);
        at(time(),()=>refresh([s],'oom'));
        at(time()+Math.max(1,s.cfg.h.boot),()=>{
          r.evicted=false;record('recover',m,s,'container');refresh([s],null);
        });
      } else if(!m.offline){
        m.offline=true;
        at(time(),()=>outage(m,true,'oom'));
        at(time()+m.spec.restart*1000,()=>outage(m,false,'oom'));
      }
      return 'oom';
    }
    function claim(s,r,mb,files=0) {
      const m=r.m;
      if(!m)return '';
      if(m.blocked||m.planned||m.offline||r.evicted)return 'down';
      if(m.files+files>m.limit.files){mark(m,'files',m.files+files,s);return 'files';}
      if(m.mem+mb>m.limit.ram+1e-8||(s.cfg.dynamic&&r.mem+mb>s.cfg.h.podRAM+1e-8))
        return overflow(s,r,mb);
      m.mem+=mb;r.mem+=mb;m.files+=files;
      s.maxMemory=Math.max(s.maxMemory,r.mem);observe(m);return '';
    }
    function give(r,mb,files=0) {
      if(!r?.m)return;
      r.m.mem=Math.max(0,r.m.mem-mb);r.mem=Math.max(0,r.mem-mb);r.m.files=Math.max(0,r.m.files-files);
    }
    function waiting(s,job){
      const r=s.instances.find(v=>v.up);
      if(!r||!r.m)return '';
      const why=claim(s,r,job.kb/1024);
      if(!why)job.buffered=r;
      return why;
    }
    function unbuffer(job) {
      if(job.buffered){give(job.buffered,job.kb/1024);job.buffered=null;}
    }
    function hold(s,job) {
      const r=s.instances[job.replica];
      if(!r.m)return '';
      const mb=L.workMB(s.n,s.t,job.op,job.kb),fd=s.n.type==='lb'?2:1;
      const why=claim(s,r,mb,fd);
      if(!why){job.reserved=mb;job.fd=fd;}
      return why;
    }
    function free(s,job) {
      if(job.cancelled)cancelCPU(job);
      if(job.reserved!=null){
        give(s.instances[job.replica],job.reserved,job.fd);
        job.reserved=null;
      }
    }
    function pick(s,field,preferred) {
      if(preferred!=null&&s.instances[preferred]?.up)return preferred;
      const length=s.instances.length;
      if(length===1)return 0;
      if(s.cfg.type==='private'&&s.n.type!=='snowflake'){
        let best=-1;
        for(let i=0;i<length;i++)if(s.instances[i].up&&(best<0||s.instances[i].used<s.instances[best].used))best=i;
        return Math.max(0,best);
      }
      for(let i=0;i<length;i++) {
        const idx=(s[field]++)%length;
        if(s.instances[idx].up)return idx;
      }
      return 0;
    }
    // Half-open, disjoint intervals. A future send on a slow logical link
    // does not monopolize the idle NIC between now and the send itself.
    function nextBooking(a,t) {
      let i=0,j=a.length;
      while(i<j){
        const k=(i+j)>>>1;
        if(a[k].end<=t)i=k+1;else j=k;
      }
      return i;
    }
    function firstGap(a,t,duration) {
      if(!duration||!a.length||a.at(-1).end<=t)return t;
      for(let i=nextBooking(a,t);i<a.length&&a[i].start<t+duration;i++)t=a[i].end;
      return t;
    }
    function book(m,key,start,duration,delay) {
      const a=m[key],now=time(),end=start+duration;
      if(a.length&&a.at(-1).end<=now)a.length=0;
      else if(a.length>128&&a[64].end<=now)a.splice(0,nextBooking(a,now));
      const i=a.length&&a.at(-1).end>start?nextBooking(a,start):a.length;
      const left=a[i-1],right=a[i];
      if(left?.end===start){
        left.end=end;
        if(right?.start===end){left.end=right.end;a.splice(i,1);}
      }else if(right?.start===end)right.start=start;
      else a.splice(i,0,{start,end});
      m.networkDelay+=delay;
      account(m.series,key,start,duration,stop);
    }
    function unbook(m,key,start,end) {
      const begin=Math.max(start,time());
      if(!m||begin>=end)return;
      const a=m[key],i=nextBooking(a,begin),v=a[i];
      if(!v||v.start>=end)return;
      const keep=[];
      if(v.start<begin)keep.push({start:v.start,end:begin});
      if(v.end>end)keep.push({start:end,end:v.end});
      a.splice(i,1,...keep);
      account(m.series,key,begin,end-begin,stop,-1);
    }
    function closeFrame(frame) {
      frame.src?.transfers.delete(frame);frame.dst?.transfers.delete(frame);
    }
    function network(src,dst,kb,ready,line=0) {
      const local=src&&src===dst;
      const up=!local&&src?.limit.net?L.transfer(kb,src.limit.net):0;
      const down=!local&&dst?.limit.net?L.transfer(kb,dst.limit.net):0;
      let begin=ready;
      for(;;) {
        const start=up?firstGap(src.tx,begin,up):begin;
        begin=down?firstGap(dst.rx,start,down):start;
        if(start===begin)break;
      }
      if(up)book(src,'tx',begin,up,begin-ready);
      if(down)book(dst,'rx',begin,down,begin-ready);
      const frame={begin,wire:Math.max(line,up,down),txEnd:begin+up,rxEnd:begin+down};
      if(up){frame.src=src;src.transfers.add(frame);}
      if(down){frame.dst=dst;dst.transfers.add(frame);}
      return frame;
    }
    function transmit(s,target,w,kb,tx){
      const now=time(),preferred=pick(target,'nextRx');
      const from=s.instances[pick(s,'nextTx',tx)]?.m,to=target.instances[preferred]?.m;
      const usable=m=>m&&!m.blocked&&!m.offline&&!m.planned?m:null;
      const src=usable(from),dst=usable(to);
      // A machine that is offline at submission cannot receive a packet
      // for free simply because it comes back before the nominal arrival.
      if(from&&!src||to&&!dst)return {unavailable:true,begin:now,wire:0,preferred};
      const frame=network(src,dst,kb,Math.max(now,w.free),L.transfer(kb,w.e.mbps));
      frame.preferred=preferred;
      return frame;
    }
    function traffic(s,kb){
      if(!L.fitsPayload(s.n,s.t,kb))return 'payload';
      if(['redis','memcached'].includes(s.n.type)&&s.active.size+s.waiting.size>=s.online*s.t.clients)return 'quota';
      const h=s.cfg.h;
      if(s.cfg.type==='lambda'&&kb>6144)return 'payload';
      const sec=Math.floor(time()/1000);
      if(s.budgetAt!==sec){s.budgetAt=sec;s.usedRead=s.usedWrite=s.quota=s.byteQuota=0;}
      if(s.cfg.type==='lambda'&&s.quota>=h.max*10)return 'quota';
      if(s.n.type==='pubsub'&&s.t.ordered&&(s.byteQuota+kb)*1024>s.t.ordered*1e6)return 'quota';
      // Snowflake's budget resets every millisecond per live node. Requests
      // rejected there must not consume a second, whole-second allowance.
      if(s.n.type==='snowflake'&&s.clientLimit===0)return 'quota';
      if(!['pubsub','dynamo','snowflake'].includes(s.n.type)&&s.quota>=s.clientLimit)return 'quota';
      s.quota++;s.byteQuota+=kb;
      return '';
    }
    function policy(s,job) {
      if(s.n.type==='snowflake'){
        const r=s.instances[job.replica],ms=Math.floor(time());
        if(r.tick!==ms){r.tick=ms;r.sequence=0;}
        if(r.sequence+s.t.batch>2**s.t.bits)return 'quota';
        r.sequence+=s.t.batch;
      }
      const {n,t}=s,op=job.op;
      if(n.type==='dynamo'){
        const sec=Math.floor(time()/1000);
        if(s.unitSec!==sec){s.unitSec=sec;s.readUnits=s.writeUnits=0;}
        const key=op==='write'?'writeUnits':'readUnits';
        const cost=L.dynUnits(n,t,op);
        if(s[key]+cost>t.keys*(op==='write'?1000:3000))return 'quota';
        s[key]+=cost;
      }
      const copies=L.copiesFor(n,t);
      if(copies>s.instances.length||Math.min(s.online,copies)<L.required(n,t,op))return 'quorum';
      if(n.type==='rabbit'&&t.watermark>0) {
        const r=s.instances[job.replica],cap=r.m?.limit.ram||Infinity;
        if(r.mem>=cap*t.watermark/100)return 'watermark';
      }
      return '';
    }
    function disk(s,m,mb,ops) {
      // Called only at the instant the application submits physical I/O.
      s.diskMiB+=mb;
      const now=time(),dur=Math.max(mb*1000/m.limit.disk,ops*1000/m.limit.iops);
      if(!dur)return now;
      const begin=Math.max(now,m.diskFree);
      m.ioDelay+=begin-now;
      account(m.series,'io',begin,dur,stop);m.diskFree=begin+dur;
      return m.diskFree;
    }
    // A CPU queue starts work only when a core is available. Active work
    // can release its lane immediately on cancellation. A partial core runs
    // at the residual CPU quota, e.g. 1.8 vCPU has lanes of 1.0 and 0.8.
    function fill(pool) {
      if(pool.pumping)return;
      pool.pumping=true;
      while(pool.queue.size&&pool.free.length) {
        const burst=pool.queue.values().next().value,{job,m,s}=burst;
        if(job.cancelled||m.offline||m.planned){pool.queue.delete(burst);continue;}
        const lane=pool.free.pop(),now=time(),delay=now-burst.since;
        if(--burst.waiting===0)pool.queue.delete(burst);
        const duration=burst.work/lane.rate;
        const part={lane,start:now,duration,burst};
        burst.active.add(part);
        if(delay>burst.delay){
          const diff=delay-burst.delay;
          s.cpuWait+=diff;m.cpuDelay+=diff;burst.delay=delay;
        }
        if((delay>0||lane.rate<1)&&!burst.delayed){s.throttled++;burst.delayed=true;}
        if(job.span)job.span.cpuWait=burst.delay;
        usage(part,now,1);
        at(now+duration,()=>{
          if(!burst.active.delete(part))return;
          pool.free.push(lane);
          if(lane.rate<1)pool.free.unshift(pool.free.pop());
          if(!burst.active.size&&!burst.waiting){
            job.burst=null;burst.done();
          }
          fill(pool);
        });
      }
      pool.pumping=false;
    }
    function usage(part,begin,sign){
      const {lane,start,duration,burst:{m,s}}=part;
      const factor=sign*lane.rate;
      const left=Math.max(0,start+duration-begin);
      s.cpuMs+=factor*Math.max(0,Math.min(stop,start+duration)-begin);
      account(m.series,'cpu',begin,left,stop,factor);
      if(s.cfg.dynamic)account(s.resourceTime,'cpu',begin,left,stop,factor);
    }
    function submit(s,r,job,work,done){
      if(!work)return done();
      const m=r.m,owner=s.cfg.dynamic?r:m;
      if(!owner.cpuPool){
        const size=s.cfg.perCPU||m.limit.cpu,free=[];
        if(size%1>1e-8)free.push({rate:size%1});
        for(let i=0;i<Math.floor(size);i++)free.push({rate:1});
        owner.cpuPool={free,queue:new Set()};
      }
      const pool=owner.cpuPool;
      const burst={s,m,job,pool,waiting:s.t.shards||1,work,done,since:time(),delay:0,active:new Set()};
      job.burst=burst;pool.queue.add(burst);fill(pool);
    }
    function cancelCPU(job){
      const burst=job.burst;
      if(!burst)return;
      const {pool,active}=burst;
      pool.queue.delete(burst);
      for(const part of active){
        usage(part,time(),-1);
        if(part.lane.rate<1)pool.free.unshift(part.lane);
        else pool.free.push(part.lane);
      }
      active.clear();job.burst=null;fill(pool);
    }
    function compute(s,job,cb) {
      const {n,t,cfg}=s,r=s.instances[job.replica],m=r.m,now=time();
      if(!m){
        // Managed services still share their configured per-unit bandwidth.
        const begin=job.io?Math.max(now,r.disk):now;
        if(job.io){s.ioWait+=begin-now;r.disk=begin+job.io;}
        return at(begin+job.io+job.work+job.extra,cb);
      }
      const p=s.p,io=L.opsFor(n,t,job.op,job.kb);
      // RF is copies of each record, not a capacity multiplier. Spread
      // replica data around the live replica ring, charging co-located disks
      // once per copy and rejecting the whole reservation if any disk is full.
      const rf=L.copiesFor(n,t);
      const copies=rf>1&&(job.op==='publish'||job.op==='write');
      let owners,replicaBytes=0,doneAt=now;
      if(copies){
        owners=[r];
        for(let i=1;i<s.instances.length&&owners.length<rf;i++){
          const other=s.instances[(job.replica+i)%s.instances.length];
          if(other.up&&!other.m.offline&&!other.m.blocked)owners.push(other);
        }
        if(owners.length<L.required(n,t,job.op))return 'quorum';
        replicaBytes=job.op==='write'?p.rowBytes/1024:job.kb;
      }
      if(job.spill){
        if(m.volume+job.spill>m.limit.storage+1e-8){mark(m,'storage',m.volume+job.spill,s);return 'storage';}
        m.volume+=job.spill;job.temp=job.spill;observe(m);
      }
      if(io.retain){
        const amount=io.retain/1024/(copies?rf:1);
        const locations=owners||[r];
        for(const {m:diskHost} of locations){
          if(diskHost.volume+amount>diskHost.limit.storage+1e-8){
            mark(diskHost,'storage',diskHost.volume+amount,s);
            for(let j=0;j<(job.reservations||0);j++)locations[j].m.volume-=amount;
            return 'storage';
          }
          diskHost.volume+=amount;observe(diskHost);
          job.reservations=(job.reservations||0)+1;
        }
        job.storage={amount,locations};
      }
      const mb=job.io*(p.readMB||0)/1000+(io.bytes-replicaBytes*(rf-1))/1024;
      // The application read rate is per instance. The physical disk is
      // reserved for its own service time, not for the slower application's
      // entire read interval. Different instances can share the spare rate.
      const ready=job.io?Math.max(now,r.disk):now;
      if(job.io)r.disk=ready+job.io;
      if(copies){
        job.mirrors=[];
        for(const target of owners.slice(1)){
          const host=target.m;
          const frame=network(m,host,replicaBytes,now);
          const arrival=frame.begin+frame.wire,info={end:arrival,target,epoch:target.epoch||0};
          frame.interrupt=()=>{
            info.lost=true;
            if(info.settle)info.settle();
            if(job.wake)job.wake();
          };
          job.mirrors.push(info);
          // Until delivery, the network arrival is the earliest possible
          // confirmation. At delivery, queue behind actual disk users.
          at(arrival,()=>{
            closeFrame(frame);
            if(job.cancelled||!mirrorOk(info))return;
            info.end=disk(s,host,replicaBytes/1024,0);
          });
        }
      }
      // A calibrated write/publication already includes its uncontended
      // commit. Allow that I/O to overlap its service interval. Scans and
      // user-entered additional operations are explicit serial work.
      const overlap=!job.io&&!t.ioOps&&!t.ioKiB&&n.extraLoad?.io?.when!==job.op&&!(job.op==='read'&&t.activeMB);
      function issue() {
        if(job.cancelled)return;
        const physical=disk(s,m,mb,io.ops+(job.io?1:0));
        doneAt=Math.max(physical,ready+job.io);
        s.ioWait+=Math.max(0,doneAt-now-(overlap?job.work:job.io));
        if(!overlap&&doneAt>time())at(doneAt,cpu);else cpu();
      }
      function cpu(){
        if(job.cancelled)return;
        const raw=job.work*t.cpuPct/100;
        if(job.span){job.span.ioMs=doneAt-now;job.span.host=m.id;}
        submit(s,r,job,raw,()=>{
          if(job.cancelled)return;
          const until=Math.max(doneAt,time()+job.work-raw)+job.extra;
          if(until<=time()+1e-10)cb();else at(until,cb);
        });
      }
      if(ready>now)at(ready,issue);else issue();
    }
    // A follower that restarts before receiving a record cannot acknowledge
    // it simply because it is online again. The epoch changes at each outage.
    function mirrorOk(v){
      return !v.lost&&v.target.up&&(v.target.epoch||0)===v.epoch;
    }
    function confirmCopies(s,job,resume){
      if(!job.mirrors)return '';
      const valid=job.mirrors.filter(mirrorOk);
      const needed=L.required(s.n,s.t,job.op)-1;
      if(valid.length<needed)return 'quorum';
      const waitFor=s.n.type==='kafka'&&s.t.acks==='all'?valid.length:
        s.t.majority==='one'?0:needed;
      if(waitFor){
        const until=valid.map(v=>v.end).sort((a,b)=>a-b)[waitFor-1]+job.extra;
        if(until>time()){
          const began=time();
          function wake(){
            if(job.wake!==wake)return;
            for(const v of valid)v.target.followers.delete(wake);
            job.wake=null;
            s.ioWait+=time()-began;
            if(job.span)job.span.ioMs+=time()-began;
            if(!job.cancelled)resume();
          }
          for(const v of valid)(v.target.followers??=new Set()).add(wake);
          job.wake=wake;
          at(until,wake);
          return 'pending';
        }
      }
      if(job.storage){
        const {amount,locations}=job.storage;
        for(const info of job.mirrors)if(!mirrorOk(info)){
          info.target.m.volume=Math.max(0,info.target.m.volume-amount);
          locations.splice(locations.indexOf(info.target),1);
        }
      }
      return '';
    }
    function keepRecord(s,target,amount){
      const sec=Math.floor(time()/1000);
      const tail=s.retained.at(-1);
      if(tail&&tail.sec===sec)tail.byHost.set(target,(tail.byHost.get(target)||0)+amount);
      else s.retained.push({sec,byHost:new Map([[target,amount]])});
      s.bytesWritten+=amount*1048576;
    }
    function releaseDisk(s,job,success) {
      if(job.wake)job.wake();
      const r=s.instances[job.replica],m=r.m;
      if(!m)return;
      if(job.temp){m.volume=Math.max(0,m.volume-job.temp);job.temp=0;}
      if(!job.storage)return;
      const {amount,locations}=job.storage;
      for(const replica of locations){
        const target=replica.m;
        if(!success)target.volume=Math.max(0,target.volume-amount);
        else if(s.n.type==='kafka'){
          const info=job.mirrors?.find(v=>v.target===replica);
          if(info&&info.end>time()){
            // acks=1 can release the caller before remote writes complete.
            const endCall=api.backgroundCall();
            function settle(){
              if(!info.settle)return;
              if(mirrorOk(info)&&info.end>time())return at(info.end,settle);
              replica.followers.delete(settle);info.settle=null;
              if(mirrorOk(info))keepRecord(s,target,amount);
              else target.volume=Math.max(0,target.volume-amount);
              endCall();
            }
            info.settle=settle;
            (replica.followers??=new Set()).add(settle);
            at(info.end,settle);
          }else keepRecord(s,target,amount);
        } else s.bytesWritten+=amount*1048576;
      }
      job.storage=null;
    }
    function retain(s,job) {
      if(!job.storage)return {release:()=>{}};
      const {amount,locations}=job.storage,rabbit=s.n.type==='rabbit';
      const mem=rabbit&&s.t.queueType==='quorum'?32/1048576:0;
      if(mem)for(let i=0;i<locations.length;i++){
        const error=claim(s,locations[i],mem);
        if(error){
          for(let j=0;j<i;j++)give(locations[j],mem);
          return {error};
        }
      }
      releaseDisk(s,job,true);
      return {release:rabbit?()=>{
        for(const r of locations){
          if(mem)give(r,mem);
          r.m.volume=Math.max(0,r.m.volume-amount);
        }
      }:()=>{}};
    }
    function tickStorage(sec){
      for(const s of stores){
        while(s.retained.length&&s.retained[0].sec+s.t.retention*3600<=sec){
          for(const [m,size] of s.retained.shift().byHost)m.volume=Math.max(0,m.volume-size);
        }
      }
    }
    function startUnit(s,r) {
      const h=s.cfg.h,m=r.m;
      if(!m||r.unfit||r.ready||r.warming||m.blocked||m.offline||m.planned)return;
      r.warming=true;s.coldStarts++;
      const armed=++s.moves;
      r.armed=armed;
      at(time()+h.boot,()=>{
        if(!r.warming||r.armed!==armed)return;
        r.warming=false;
        if(m.mem+r.base>m.limit.ram){overflow(s,r,r.base);return;}
        const reason=m.files+r.extraFiles>m.limit.files?'files':
          m.volume+r.extraVol>m.limit.storage?'storage':'';
        if(reason){
          mark(m,reason,reason==='files'?m.files+r.extraFiles:m.volume+r.extraVol,s,true);
          record('blocked',m,s,reason);return;
        }
        m.mem+=r.base;r.mem=r.base;m.files+=r.extraFiles;m.volume+=r.extraVol;observe(m);
        s.maxMemory=Math.max(s.maxMemory,r.mem);
        r.ready=true;refresh([s],null);
        record('ready',m,s,h.kind,s.online);
      });
    }
    function resize(s,amount,immediate=false) {
      const c=s.cfg,h=c.h;
      const desired=Math.max(h.min,Math.min(h.max,Math.ceil(amount)));
      if(desired<s.desired&&!immediate) {
        s.normalFrom??=time();
        if(time()-s.normalFrom<h.cool*1000)return;
      } else s.normalFrom=null;
      if(s.desired!==desired){
        record(desired>s.desired?'grow':'shrink',null,s,c.type,desired);
        s.scaleAt=time();s.desired=desired;
      }
      s.desiredPeak=Math.max(s.desiredPeak,desired);
      let changed=false;
      for(const [i,r] of s.instances.entries()){
        if(i<desired){if(!r.ready&&!r.warming)startUnit(s,r);}
        else if(r.warming)r.warming=false;
        else if(r.ready&&!r.used&&!s.waiting.size){
          r.ready=false;r.m.mem-=r.mem;r.mem=0;
          r.m.files-=r.extraFiles;r.m.volume-=r.extraVol;r.clocks=[];changed=true;
        }
      }
      if(changed)refresh([s],null);
    }
    function onDemand(s,increment=1) {
      const c=s.cfg,h=c.h;
      if(c.type!=='lambda'&&c.type!=='run')return '';
      const pending=s.active.size+s.waiting.size+increment;
      if(c.type==='lambda'&&pending>h.max)return 'quota';
      const target=c.type==='run'?h.target/100:1;
      const desired=Math.ceil(pending/(s.lanes*target));
      if(desired>s.desired||s.online===0)resize(s,Math.max(1,desired,s.desired),true);
      if(s.online===0&&!s.instances.some(r=>r.warming))return 'down';
      return '';
    }
    function control(s,second){
      const c=s.cfg,h=c.h;
      if(second%h.period)return;
      const pending=s.active.size+s.waiting.size;
      let usage=0;
      for(let i=second-h.period;i<second;i++)usage+=s.resourceTime[i]?.cpu||0;
      const cores=usage/(1000*h.period);
      const cpu=cores/(c.perCPU*h.target/100);
      let goal=cpu;
      if(c.type==='keda') {
        const queue=c.upstream.reduce((sum,id)=>sum+states.get(id).depth,0);
        goal=Math.max(queue/h.backlog,pending/s.lanes);
      } else if(c.type==='lambda')goal=pending;
      else if(c.type==='run')goal=Math.max(cpu,pending/(s.lanes*h.target/100));
      else if(s.online&&Math.abs(1-cpu/s.online)<=.1)goal=s.online;
      resize(s,goal);
    }
    function tick() {
      const second=Math.round(time()/1000);
      tickStorage(second);
      for(const s of dynamic)control(s,second);
      for(const n of d.nodes)if(n.type==='flink'){
        const s=states.get(n.id);
        if(!s.t.checkpoint||second%s.t.checkpoint||!s.t.stateMB)continue;
        for(const r of s.instances)if(r.up) {
          const m=r.m;
          if(m.volume+s.t.stateMB>m.limit.storage) {
            mark(m,'storage',m.volume+s.t.stateMB,s);record('checkpoint',m,s,'storage',s.t.stateMB);
          } else disk(s,m,s.t.stateMB,1);
        }
      }
      if(time()+1000<stop)at(time()+1000,tick);
    }
    function start() {
      for(const m of machines.values()) {
        const h=m.spec;
        if(!h.down||!L.metal(m.kind)||h.victim&&h.victim!==m.position+1)continue;
        at(h.at*1000,()=>outage(m,true,'host'));
        at((h.at+h.down)*1000,()=>outage(m,false,'host'));
      }
      if(dynamic.length||stores.length||d.nodes.some(n=>n.type==='flink'&&states.get(n.id).t.checkpoint))at(1000,tick);
    }
    function snapshot(second) {
      for(const m of machines.values()){
        const v=m.series[second]||fresh(),offline=m.blocked||m.offline||m.planned;
        const sample={cpu:Math.min(1,Math.max(0,v.cpu)/(m.limit.cpu*1000)),io:Math.min(1,Math.max(0,v.io)/1000),
          rx:Math.min(1,Math.max(0,v.rx)/1000),tx:Math.min(1,Math.max(0,v.tx)/1000),mem:offline?0:m.mem,files:offline?0:m.files,
          volume:m.volume,up:!offline};
        if(!api.light&&machines.size<=512)m.timeline.push(sample);
        for(const k of ['cpu','io','tx','rx'])peak(m,k,sample[k]);
      }
    }
    function report(end) {
      const hosts=[],workloads={};
      for(const m of machines.values()) {
        const {id,label,group,kind,members,limit,errors,peak,timeline,oom,crashes,blocked,
          cpuDelay,ioDelay,networkDelay,maxDemand,volume}=m;
        hosts.push({id,label,group,kind,members,limit,errors,denied:m.denied,peak,timeline,oom,crashes,
          ...(m.interrupted?{interrupted:m.interrupted}:{}),blocked:!!blocked,cpuDelay,ioDelay,networkDelay,maxDemand,volume});
      }
      for(const s of states.values()){
        const {cfg:c,desired,desiredPeak,peakOnline,coldStarts,online,cpuWait,ioWait,throttled,
          cpuMs,bytesWritten,blocked,maxMemory}=s;
        const liveMs=s.sumOnlineMs+s.online*Math.max(0,end-s.uptimeAt);
        workloads[s.n.id]={type:c.type,desired,desiredPeak,peakOnline,peakHosts:s.peakHosts,coldStarts,online,cpuWait,ioWait,denied:s.denied,
          throttled,cpuMs,bytesWritten,diskMiB:s.diskMiB,blocked,maxMemory,liveMs,initial:c.initial,limit:c.max,fit:c.fit};
      }
      return {hosts,workloads,events};
    }
    return {start,snapshot,report,sync,refresh,hold,free,waiting,unbuffer,transmit,policy,traffic,
      compute,confirmCopies,releaseDisk,retain,onDemand,claim,give,closeFrame};
  }
  Object.assign(L,{hardware});
})();
