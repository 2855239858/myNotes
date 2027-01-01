/* Seeded, open-loop discrete-event simulation. One root owns one final result
 * regardless of cache hits, fan-out, retries or the number of successful leaves. */
(() => {
  'use strict';
  const L=globalThis.DesignLab;
  const {assert,limits,familyOf,isSource,isBroker,serial,scanIO,pointMs,transfer,dispatchSlots}=L;
  function random(seed,text) {
    for (let k=0;k<text.length;k++) seed=Math.imul(seed^text.charCodeAt(k),16777619);
    return ()=>{
      let z=seed=(seed+0x6D2B79F5)|0;
      z=Math.imul(z^z>>>15,z|1);z^=z+Math.imul(z^z>>>7,z|61);
      return ((z^z>>>14)>>>0)/4294967296;
    };
  }
  // Mean-preserving log-normal service time with user-selected coefficient of variation.
  function jitter(cv,rng) {
    if (!cv) return ()=>1;
    const variance=Math.log1p((cv/100)**2),sigma=Math.sqrt(variance);
    return ()=>Math.exp(sigma*Math.sqrt(-2*Math.log(1-rng()))*Math.cos(2*Math.PI*rng())-variance/2);
  }
  class Calendar {
    heap=[];
    seq=0;
    add(t,fn,after=false) {
      const h=this.heap;
      assert(h.length<limits.pending,'同时在途的事件过多，请缩短输入时长或减少扇出。');
      const event={t,fn,after,index:this.seq++};
      let i=h.length;
      while(i>0) {
        const parent=(i-1)>>1;
        if(this.before(h[parent],event)) break;
        h[i]=h[parent];i=parent;
      }
      h[i]=event;
    }
    before(a,b) {
      if(a.t!==b.t)return a.t<b.t;
      // At the exact end of a grouping wait, a recovery or a contrary
      // observation at this timestamp can still cancel the notification.
      return a.after===b.after?a.index<b.index:!a.after;
    }
    pop() {
      const h=this.heap,e=h[0],tail=h.pop();
      if (h.length) {
        let i=0;
        while (i*2+1<h.length) {
          let j=i*2+1;
          if (j+1<h.length&&this.before(h[j+1],h[j])) j++;
          if (this.before(tail,h[j])) break;
          h[i]=h[j];i=j;
        }
        h[i]=tail;
      }
      return e;
    }
  }
  class FIFO {
    q=[];offset=0;
    get size(){return this.q.length-this.offset;}
    push(item){this.q.push(item);}
    take(){
      const first=this.q[this.offset];this.q[this.offset++]=undefined;
      if(this.offset>=512&&2*this.offset>=this.q.length) {this.q=this.q.slice(this.offset);this.offset=0;}
      return first;
    }
  }
  const quantile=(sorted,q)=>sorted.length?sorted[Math.ceil(sorted.length*q)-1]:null;
  function emptySecond() {
    return {sent:0,ok:0,failed:0,open:0,waiting:0,published:0,acked:0,p95:null};
  }
  function simulate(input,options={}) {
    const d=L.validate(input);
    const issues=L.preflight(d);
    assert(!issues.length,issues[0]);
    const g=L.graph(d), f=d.flow, a=L.analyze(d,options.payloadFloor);
    const fixed=g.roots.some(n=>n.clock);
    const load=g.roots.reduce((total,n)=>total+(n.clock?0:n.p.rps),0);
    const base=fixed?a.base:options.rate??a.base;
    // A case capacity probe scales only foreground origins. Sampling,
    // reconciliation and evaluation timers keep their physical cadence.
    const scale=options.loadScale??(fixed&&options.rate&&load?options.rate/load:1);
    assert(Number.isFinite(scale)&&scale>0,'无效的入口放大倍数。');
    const arrivalRate=(n,i)=>L.sourceAt(n,f,i,load)*(n.clock?1:scale)*base/a.base;
    const inputCount=scale===1?a.offered.reduce((v,r)=>v+r,0)*(base/a.base):
      a.offered.reduce((v,_,i)=>v+g.roots.reduce((u,n)=>u+arrivalRate(n,i),0),0);
    const tooLarge='单轮最多模拟 '+limits.arrivals.toLocaleString('en-US')+' 个入口请求，请缩短输入时长或降低速率。';
    assert(inputCount<=limits.arrivals,tooLarge);
    const timeline=[],latencies=[],current=[],cal=new Calendar();
    const stop=(f.seconds+f.drain)*1000;
    // Keep a bounded sample, independent of the random stream. Timelines
    // annotate the actual events, never schedule work or alter the workload.
    const sampleLimit=options.rate||options.trace===false?0:Math.min(64,Math.floor(3200/f.seconds));
    const samples=Array.from({length:f.seconds},()=>[]);
    let now=0,second=emptySecond(),sent=0,ok=0,failed=0,visits=0,emitted=0,liveCalls=0,lastCall=0,lastSeen=0,openPeak=0;
    const background={enabled:d.nodes.some(n=>n.p.early),published:0,acked:0,failed:0,
      pending:0,peak:0,last:0,totalDelay:0,worstDelay:0,loss:0};
    // Interview runs preserve a single receipt per input even if the queue
    // retries. The contract allows exactly one early handoff per request.
    const observer=d.arch?L.Arch.observe(d):null;
    const contract=options.receipts;
    const delivery=options.deliveryMs||contract?{complete:0,onTime:0,useful:0,withinInput:0,duplicate:0,missing:0}:null;
    const endTimes=[];
    function recordOutput(ticket,id){
      if(!ticket||!contract||!Object.hasOwn(contract.expected,id))return;
      if(Array.isArray(ticket)){for(const member of ticket)recordOutput(member,id);return;}
      const hits=ticket.outputs;
      hits[id]=(hits[id]||0)+1;
      if(hits[id]>contract.expected[id]&&!ticket.duplicate){
        ticket.duplicate=true;delivery.duplicate++;
      }
    }
    function reconcileReceipt(ticket){
      if(!ticket||ticket.counted||ticket.accepted==null||options.deliveryMs&&ticket.delivered==null)return;
      ticket.counted=true;
      if(ticket.duplicate)return;
      if(contract&&Object.keys(contract.expected).some(id=>ticket.outputs[id]!==contract.expected[id])){
        delivery.missing++;return;
      }
      const elapsed=Math.max(ticket.accepted,ticket.delivered??0)-ticket.begin;
      endTimes.push(elapsed);delivery.complete++;
      if(now<1000*f.seconds)delivery.withinInput++;
      if(!options.deliveryMs||elapsed<=options.deliveryMs){
        delivery.onTime++;
        if(ticket.accepted-ticket.begin<=(d.goals||L.goalDefaults).p95)delivery.useful++;
      }
    }
    const at=(t,fn,after=false)=>{assert(t>=now,'事件时钟不能倒退');if(t<stop)cal.add(t,fn,after);};
    const channel=e=>({e,free:0,count:0,bytes:0,wait:0,transmit:0,peak:0,interrupted:0,frames:new Set()});
    const wires=new Map(d.edges.map(e=>[e.id,channel(e)])),eventWires=new Map();
    const events=d.triggers?.length?L.Events.runtime(d,{at,stop,time:()=>now,dispatch:ticket=>{
      const e=ticket.edge,target=states.get(e.to);
      if(isSource(target.n))return launch(target,ticket);
      // A direct event is its own asynchronous call, with a real NIC frame
      // starting at the emitter. Its failure never changes the parent's ACK.
      if(!eventWires.has(e.id))eventWires.set(e.id,channel({...L.makeEdge(e.id,e.from,e.to),...e,delay:0,access:e.access||undefined}));
      launch(states.get(e.from),ticket,eventWires.get(e.id));
    }}):null;
    const states=new Map(d.nodes.map(n=>{
      const p=n.p;
      return [n.id,{n,p,kind:familyOf(n),links:g.out.get(n.id).map(e=>wires.get(e.id)),
        route:random(f.seed,n.id+'route'),mix:random(f.seed,n.id+'mix'),errors:random(f.seed,n.id+'errors'),
        hotDraw:random(f.seed,n.id+'hot'),
        vary:jitter(p.cv,random(f.seed,n.id+'duration')),active:new Set(),waiting:new FIFO(),
        ready:new FIFO(),acks:new FIFO(),windows:new Set(),pumping:false,dispatching:false,
        depth:0,inflight:0,online:p.copies||0,slowed:false,
        instances:Array.from({length:p.copies||0},()=>({used:0,disk:0})),hotQueue:new FIFO(),lockHolder:null,
        updateTime:0,busyTime:0,possible:0,loadTime:0,slotTime:0,peakUsage:0,secondIn:0,
        rateWindow:-1,accepted:0,arrived:0,served:0,serviceTime:0,waitTime:0,started:0,
        faults:{full:0,down:0,error:0,limit:0,overflow:0,crash:0,oom:0,host:0,files:0,storage:0,quorum:0,quota:0,payload:0,watermark:0,timeout:0},timeline:[],
        hits:0,filtered:0,reads:0,writes:0,scans:0,published:0,acked:0,retried:0,exhausted:0,
        peakWait:0,peakBuffer:0,lastClear:null}];
    }));
    const brokers=[...states.values()].filter(s=>isBroker(s.n));
    const update=s=>{
      const elapsed=now-s.updateTime;
      if(elapsed>0) {
        s.busyTime+=s.active.size*elapsed;
        s.possible+=s.online*s.lanes*elapsed;
        s.updateTime=now;
      }
    };
    const affectedAvailability=new Set();
    const hw=L.hardware(d,a,states,{at,stop,update,time:()=>now,refresh:reconcile,
      backgroundCall:()=>{liveCalls++;return ()=>{liveCalls--;lastCall=now;};},
      light:!!options.rate||!!options.light,pump:()=>{for(const s of brokers)dispatch(s);}});
    function snapshot() {
      hw.snapshot(timeline.length);
      let waiting=0;
      for(const s of states.values()) {
        if (!isSource(s.n)) update(s);
        const usage=s.possible?s.busyTime/s.possible:0;
        s.peakUsage=Math.max(s.peakUsage,usage);
        s.loadTime+=s.busyTime;s.slotTime+=s.possible;
        const backlog=s.waiting.size+s.depth+s.windows.size;
        waiting+=backlog;
        s.timeline.push({in:s.secondIn,q:backlog,usage,active:s.active.size,up:s.online,hosts:s.hostsUp,slow:s.slowed,desired:s.desired});
        s.secondIn=0;s.busyTime=0;s.possible=0;
      }
      current.sort((x,y)=>x-y);
      second.p95=quantile(current,.95);current.length=0;
      second.open=sent-ok-failed;second.waiting=waiting;
      timeline.push(second);second=emptySecond();
    }
    function countIn(s){s.arrived++;s.secondIn++;}
    function observeLink(w,frame,end){
      const waited=Math.max(0,Math.min(end,frame.begin)-frame.sent);
      w.wait+=waited;w.peak=Math.max(w.peak,waited);
    }
    function route(s,kb,done,trace,owner,replica,only) {
      if (!only&&!s.links.length) return done(true);
      let targets=only?[only]:s.links;
      if(!only&&s.p.policy==='split') {
        // Distribute competing consumers' work among online subscribers.
        // Ordinary weighted routers retain their configured weights.
        const health=s.t.balance&&s.t.balance!=='weighted';
        if(isBroker(s.n)||health)targets=targets.filter(w=>canReceive(states.get(w.e.to))&&w.e.weight>0);
        if(!targets.length)return done(false);
        if(s.t.balance==='least'){
          const best=Math.min(...targets.map(w=>(w.pending||0)/w.e.weight));
          targets=targets.filter(w=>(w.pending||0)/w.e.weight===best);
        }
        if(s.n.type==='ring'){
          if(!s.keys){
            const links=new Map(targets.map(w=>[w.e.to,w]));
            s.keys=L.distribution(targets.map(w=>w.e),s.t).owners.map(id=>links.get(id));
          }
          const draw=s.route(),hot=s.t.skew/100;
          const i=draw<hot?0:Math.min(s.keys.length-1,Math.floor((draw-hot)*s.keys.length/(1-hot)));
          targets=[s.keys[i]];
        }else{
          const total=targets.reduce((sum,w)=>sum+w.e.weight,0);
          let pick=total*s.route();
          const chosen=targets.find(w=>(pick-=w.e.weight)<0)||targets.find(w=>w.e.weight>0);
          targets=[chosen];
        }
      }
      function send(w,finish) {
        assert(++emitted<=limits.visits,'下游调用过多，请减少调用倍数或缩短时长。');
        assert(++liveCalls+background.pending<=limits.pending,'同时等待结果的调用过多，请减少并发输入、调用倍数或队列长度。');
        const e=w.e,target=states.get(e.to);
        const size=Math.max(options.payloadFloor?.get(e.id)||0,e.kb||(isSource(s.n)?kb:s.p.kb||kb));
        observer?.dispatch(trace,target.n.role,now);
        const frame=hw.transmit(s,target,w,size,replica);
        const {wire,preferred}=frame;
        frame.sent=now;
        if(!frame.unavailable){w.frames.add(frame);w.free=frame.begin+wire;}
        w.pending=(w.pending||0)+1;
        w.transmit+=wire;
        w.count++;w.bytes+=size*1024;
        let span;
        if(trace?.spans&&trace.spans.length<48) {
          span={edge:e.id,node:e.to,kb:size,sent:now,startWire:frame.begin,arrival:w.free+e.delay};
          trace.spans.push(span);
        } else if(trace?.spans) trace.clipped=true;
        function settle(result){
          if(span) {span.result=result;span.done=now;}
          w.pending--;liveCalls--;lastCall=now;finish(result);
        }
        frame.interrupt=()=>{
          w.frames.delete(frame);w.interrupted++;
          if(!frame.unavailable&&w.free===frame.begin+wire){
            w.free=now;
            for(const other of w.frames)if(!other.lost)w.free=Math.max(w.free,other.begin+other.wire);
          }
          observeLink(w,frame,now);
          if(span){
            span.arrival=now;span.startWire=Math.min(span.startWire,now);span.fault='network';
          }
          settle(false);
        };
        if(frame.unavailable)return at(now,frame.interrupt);
        at(w.free+e.delay,()=>{
          if(frame.lost)return;
          hw.closeFrame(frame);w.frames.delete(frame);
          observeLink(w,frame,now);
          receive(target,size,settle,trace,span,preferred,w,frame.sent);
        });
      }
      if(targets.length===1&&targets[0].e.calls===1) return send(targets[0],done);
      if (serial(s.n)) {
        let index=0,repeat=0;
        function next(success) {
          if (owner?.cancelled) return;
          if (!success||index===targets.length) return done(success);
          const w=targets[index];
          if (++repeat===w.e.calls) {repeat=0;index++;}
          send(w,next);
        }
        next(true);
      } else {
        let left=targets.reduce((sum,w)=>sum+w.e.calls,0),success=true;
        const join=result=>{success=success&&result;if(--left===0)done(success);};
        for (const w of targets) for(let i=0;i<w.e.calls;i++) send(w,join);
      }
    }
    // A durable queue keeps accepted messages until every required downstream call
    // has returned. The publisher and the consumer have separate capacity limits.
    const canReceive=s=>s.online>0||(!s.stopped&&['lambda','run'].includes(s.cfg.type)&&
      s.instances.some(r=>!r.unfit&&!r.evicted&&!r.m?.blocked));
    function dispatch(s) {
      if(s.dispatching||!s.online||!s.ready.size) return;
      const down=w=>!canReceive(states.get(w.e.to));
      if(s.p.policy==='split'?s.links.every(w=>!w.e.weight||down(w)):s.links.some(down)) return;
      const max=s.delivery;
      s.dispatching=true;
      while (s.ready.size&&s.inflight<max) {
        const msg=s.ready.take();s.inflight++;
        function confirm(success) {
          if(!s.online) {s.acks.push(()=>confirm(success));return;}
          if(!success&&msg.attempt<s.p.retries) {
            msg.attempt++;s.retried++;
            at(now+s.p.backoff,()=>{s.inflight--;s.ready.push(msg);dispatch(s);});
            return;
          }
          s.inflight--;s.depth--;msg.release();
          if(success) {s.acked++;second.acked++;} else s.exhausted++;
          events?.signal(s.n.id,success?'delivered':'exhausted',msg.trace);
          if (!s.depth) s.lastClear=now;
          msg.done(success);
          dispatch(s);
        }
        if(msg.span) {msg.span.release??=now;msg.span.attempts=msg.attempt+1;}
        route(s,msg.kb,confirm,msg.trace,null,msg.replica);
      }
      s.dispatching=false;
    }
    function fail(s,why,done,span) {
      if(span)span.fault=why;
      s.faults[why]++;done(false);
    }
    // A publish confirmation releases only this path's caller. The delivery
    // retains a separate completion and remains visible through the drain.
    function trackDelivery(span,ticket,trace) {
      const settle=observer?.asyncWork(trace);
      const start=now,b=background;
      b.published++;b.pending++;b.peak=Math.max(b.peak,b.pending);
      if(span)span.early=true;
      return success=>{
        settle?.(success,now);
        b.last=now;b.pending--;
        if(span){span.confirmed=now;span.delivered=success;}
        if(success){
          if(ticket){ticket.delivered=now;reconcileReceipt(ticket);}
          b.acked++;b.totalDelay+=now-start;
          b.worstDelay=Math.max(b.worstDelay,now-start);
        } else b.failed++;
      };
    }
    // A processing-time count, per task instance. One downstream call settles
    // every member, including its own delivery deadline and queue receipt.
    function collect(s,job,done,r){
      const end=(Math.floor(now/s.p.windowMs)+1)*s.p.windowMs;
      const pending=s.batches??=new Map(),key=job.replica+'/'+end;
      if(pending.has(key)){pending.get(key).push([job,done]);return;}
      const batch=[[job,done]];
      pending.set(key,batch);
      at(end,()=>{
        pending.delete(key);
        const kept=batch.filter(([item])=>s.windows.delete(item));
        if(!kept.length)return;
        s.summaries=(s.summaries||0)+1;
        s.included=(s.included||0)+kept.length;
        let size=0;
        for(const [item] of kept){
          hw.give(r,item.kb/1024);size=Math.max(size,item.kb);
          if(item.span){item.span.release=now;item.span.action='汇总 '+kept.length+' 条';}
        }
        const trace=kept.find(([item])=>item.trace?.spans)?.[0].trace;
        const group=observer?observer.batch(trace,kept):contract?{...trace,ticket:kept.map(([item])=>item.trace?.ticket)}:events?{...trace}:trace;
        if(events)L.Events.batch(group,kept);
        route(s,size,success=>{for(const [,settle] of kept)settle(success);},group,null,job.replica);
      });
    }
    function forward(s,job,done) {
      const {n,p}=s;
      if(isBroker(n)) {
        if(s.depth>=p.buffer) {hw.releaseDisk(s,job,false);return fail(s,'overflow',done,job.span);}
        const retained=hw.retain(s,job);
        if(retained.error){hw.releaseDisk(s,job,false);return fail(s,retained.error,done,job.span);}
        s.ready.push({kb:job.kb,done:p.early?trackDelivery(job.span,job.trace?.ticket,job.trace):done,attempt:0,trace:job.trace,span:job.span,
          release:retained.release,replica:job.replica});
        s.depth++;s.published++;second.published++;
        events?.signal(n.id,'published',job.trace);
        s.peakBuffer=Math.max(s.peakBuffer,s.depth);
        if(p.early)done(true);
        return dispatch(s);
      }
      if (s.kind==='cache') {
        const hit=s.mix()*100<L.hitRate(n,s.t,job.kb);
        events?.signal(n.id,hit?'hit':'miss',job.trace);
        if(job.span)job.span.action=hit?'缓存命中':'未命中';
        if(hit){if(n.role)observer?.record(job.trace,'@'+n.role,now);s.hits++;recordOutput(job.trace?.ticket,contract?.cached);return done(true);}
      }
      if (s.kind==='stream'&&s.mix()*100>=p.keep) {
        if(job.span)job.span.action='已过滤';
        s.filtered++;return done(true);
      }
      if (p.windowMs>0) {
        const r=s.instances[job.replica],why=hw.claim(s,r,job.kb/1024);
        if(why)return fail(s,why,done,job.span);
        s.windows.add(job);
        if(s.t.emit==='count')return collect(s,job,done,r);
        return at(Math.ceil(now/p.windowMs)*p.windowMs,()=>{
          if(s.windows.delete(job)) {
            hw.give(r,job.kb/1024);
            if(job.span)job.span.release=now;
            route(s,job.kb,done,job.trace,null,job.replica);
          }
        });
      }
      route(s,job.kb,done,job.trace,s.hold?job:null,job.replica);
    }
    function serviceTime(s,job) {
      const {n,p}=s;
      let work=p.ms,io=0,locked=false;
      job.op=isBroker(n)?'publish':'read';
      const factor=s.slowed?p.slow:1;
      if (s.kind==='db') {
        // Anchor scans and writes at opposite ends. Changing one share only
        // exchanges work with point reads. Hot-key draws never shift this mix.
        const x=s.mix()*100;
        if(job.access==='scan'||!job.access&&x<p.scan) {
          s.scans++;job.op='scan';
          if(job.span)job.span.action='全表扫描';
          if(p.scanMs) work=p.scanMs;
          else io=scanIO(p);
        } else if (job.access==='write'||!job.access&&x>=100-p.write) {
          work=p.writeMs;s.writes++;job.op='write';
          locked=p.hot>0&&s.hotDraw()*100<p.hot;
          if(job.span)job.span.action=locked?'热点写入':'写入';
        } else {
          s.reads++;work=pointMs(p);
          if(job.span)job.span.action='点查';
        }
      } else if(s.kind==='store'){
        const action=job.access==='read'?'get':job.access==='write'?'put':s.t.action;
        job.op=action;
        io=job.kb*L.storageRatio(n,{...s.t,action})*1000/(1024*p.readMB);
      }
      else if(n.type==='click')io=scanIO(p);
      else if(n.type==='gateway')work+=s.t.authMs;
      else if(p.units)work*=p.units;
      if(n.type==='zset'&&job.access){
        const command=job.access==='read'?'range':'add';job.op=job.access;
        work+=L.extraWork(n,{...s.t,command});
      }else if(n.extraLoad?.read&&job.access==='read'){
        const read=n.extraLoad.read;
        work+=(job.readMs??read[job.from]??read.default)+n.extraLoad.cpu;
        job.op='read';
      }else{
        if(n.type==='prometheus')job.op=job.access||'write';
        if(n.type==='zset')job.op=s.t.command==='range'?'read':'write';
        work+=L.extraWork(n,s.t);
      }
      const extra=L.costExtra(n,s.t,job.op);
      job.hot=locked;job.spill=extra.spill;job.extra=extra.wait*factor;
      job.io=(io+extra.io)*factor;job.work=work*s.vary()*factor;
    }

    function release(s,job,pump=true) {
      s.timed?.delete(job);update(s);hw.free(s,job);
      if(s.active.delete(job))s.instances[job.replica].used--;
      if(pump)startWaiting(s);
    }
    function grantLock(s) {
      // A newly granted write can fail its quorum check immediately. The
      // current pump must handle the next waiter, not recurse once per key.
      if(s.granting)return;
      s.granting=true;
      try{
        while(!s.lockHolder&&s.hotQueue.size) {
          const {job,run}=s.hotQueue.take();
          if(!job.cancelled){s.lockHolder=job;run();}
        }
      }finally{s.granting=false;}
    }
    function unlock(s,job) {
      if(s.lockHolder===job){s.lockHolder=null;grantLock(s);}
    }
    function abort(s,job,reason,pump=true) {
      if(job.cancelled||!s.active.has(job))return;
      job.cancelled=true;hw.releaseDisk(s,job,false);
      release(s,job,false);
      if(pump)unlock(s,job);
      fail(s,reason,job.done,job.span);
      if(pump)startWaiting(s);
    }
    // Cloud Run counts queueing and container startup against the timeout.
    // Use one alarm per component. Deadlines have the same FIFO order as
    // arrivals, even when multiple requests arrive simultaneously.
    function arm(s) {
      if(!s.timed?.size||s.alarm)return;
      s.alarm=true;
      at(s.timed.values().next().value.deadline,()=>{
        s.alarm=false;
        for(const job of s.timed){
          if(job.deadline>now)break;
          s.timed.delete(job);
          if(s.active.has(job))abort(s,job,'timeout');
          else if(job.queued){
            assert(s.waiting.take()===job,'等待队列顺序异常');
            job.cancelled=true;hw.unbuffer(job);
            fail(s,'timeout',job.done,job.span);
          }
        }
        arm(s);
      });
    }
    function setDeadline(s,job){
      if(job.cancelled)return;
      (s.timed??=new Set()).add(job);
      job.deadline=now+1000*s.cfg.h.timeout;
      arm(s);
    }
    function start(s,job){
      job.queued=false;
      update(s);
      let replica=-1,minimum=Infinity;
      for(let i=0;i<s.instances.length;i++){
        const r=s.instances[i];
        if(!r.up||r.used>=s.lanes||r.m?.offline||r.evicted)continue;
        const spent=s.n.type==='snowflake'&&r.tick===Math.floor(now)?r.sequence:0;
        const load=r.used+spent;
        if(load<minimum||load===minimum&&i===job.preferred){replica=i;minimum=load;}
      }
      hw.unbuffer(job);
      if(replica<0)return fail(s,'down',job.done,job.span);
      job.replica=replica;s.instances[replica].used++;s.active.add(job);
      // A contract may observe the start of an externally visible call
      // even if a later commit fails and the command is redelivered.
      const attempt=contract?.attempts?.[s.n.id];
      if(attempt)recordOutput(job.trace?.ticket,attempt);
      if(job.span){job.span.start=now;job.span.replica=replica+1;}
      s.started++;s.waitTime+=now-job.arrival;
      serviceTime(s,job);
      const denied=hw.policy(s,job)||hw.hold(s,job);
      if(denied)return abort(s,job,denied);
      const begin=now;
      function complete(){
        if(job.cancelled)return;
        const confirmation=hw.confirmCopies(s,job,complete);
        if(confirmation==='pending')return;
        if(confirmation)return abort(s,job,confirmation);
        if(job.span)job.span.finished=now;
        unlock(s,job);
        s.served++;s.serviceTime+=now-begin;
        if(s.p.error&&s.errors()*100<s.p.error)return abort(s,job,'error');
        recordOutput(job.trace?.ticket,s.n.id);
        if(events){
          events.signal(s.n.id,'processed',job.trace);
          if(s.kind==='db'||s.kind==='store'||['prometheus','zset'].includes(s.n.type))
            events.signal(s.n.id,job.op==='get'?'read':job.op==='put'?'write':job.op,job.trace);
        }
        if(observer&&s.n.role){
          observer.record(job.trace,s.n.role,now,job.kb);
          if(s.kind==='db'||s.kind==='store'||['prometheus','zset'].includes(s.n.type))
            observer.record(job.trace,s.n.role+'_'+job.op,now,job.kb,job.sentAt);
          job.trace=observer.descend(job.trace,s.n.role);
        }
        if(!isBroker(s.n))hw.releaseDisk(s,job,true);
        if(s.hold)forward(s,job,result=>{
          if(job.cancelled)return;
          release(s,job);job.done(result);
        });
        else {release(s,job);forward(s,job,job.done);}
      }
      function run(){
        const why=hw.compute(s,job,complete);
        if(why)abort(s,job,why);
      }
      if(job.hot){s.hotQueue.push({job,run});grantLock(s);}
      else run();
      // Lambda timeout applies to the invocation, excluding normal environment initialization.
      if(s.cfg.type==='lambda'&&s.active.has(job))setDeadline(s,job);
    }
    function startWaiting(s) {
      if(s.pumping)return;
      s.pumping=true;
      while(s.waiting.size&&s.active.size<s.online*s.lanes)start(s,s.waiting.take());
      s.pumping=false;
    }
    function receive(s,kb,done,trace,span,preferred,wire,sentAt) {
      assert(++visits<=limits.visits,'处理次数达到浏览器保护上限，请减少输入。');
      countIn(s);
      if(events){
        const finish=done,arrival=now;
        events.signal(s.n.id,'arrive',trace);
        events.signal(s.n.id,'size',trace,kb);
        events.signal(s.n.id,'queue',trace,s.waiting.size+s.depth+s.windows.size);
        const capacity=s.lanes*s.online;
        if(capacity)events.signal(s.n.id,'occupancy',trace,100*s.active.size/capacity);
        done=success=>{
          events.signal(s.n.id,success?'success':'failure',trace,now-arrival);
          finish(success);
        };
      }
      if(!canReceive(s))return fail(s,'down',done,span);
      const why=hw.traffic(s,kb)||hw.onDemand(s);
      if(why==='payload')wire.rejectedKB=Math.max(wire.rejectedKB||0,kb);
      if(why)return fail(s,why,done,span);
      if(s.p.limit>0&&s.t.algorithm==='bucket'){
        const credit=Math.min(s.t.burst,(s.credit??s.t.burst)+(now-(s.refilled??now))*s.p.limit/1000);
        s.refilled=now;s.credit=credit;
        if(credit<1-1e-10){observer?.refuse(trace,s.n.role);return fail(s,'limit',done,span);}
        s.credit=Math.max(0,credit-1);
      }else if(s.p.limit>0){
        const sec=Math.floor(now/1000);
        if(s.rateWindow!==sec){s.rateWindow=sec;s.accepted=0;}
        if(s.accepted>=s.p.limit){observer?.refuse(trace,s.n.role);return fail(s,'limit',done,span);}
        s.accepted++;
      }
      const job={kb,done,arrival:now,cancelled:false,trace,span,preferred,sentAt,access:wire?.e.access,
        from:wire?.e.from,readMs:wire?.e.readMs};
      if(s.active.size<s.online*s.lanes)start(s,job);
      else if(s.waiting.size>=s.p.queue&&!(s.cfg.type==='lambda'&&s.waiting.size<s.desired-s.online))return fail(s,'full',done,span);
      else{
        const refused=hw.waiting(s,job);
        if(refused)return fail(s,refused,done,span);
        job.queued=true;s.waiting.push(job);s.peakWait=Math.max(s.peakWait,s.waiting.size);
      }
      if(s.cfg.type==='run'&&(job.queued||s.active.has(job)))setDeadline(s,job);
    }
    // A host failure can coincide with an instance recovery. Observe the
    // resulting availability once all mutations at this timestamp have run.
    function flushAvailability() {
      for(const s of affectedAvailability){
        const up=canReceive(s);
        if(s.receiving!=null&&s.receiving!==up){
          const status={};L.Events.tag(status,'',now,null,events.gates);
          events.signal(s.n.id,up?'restored':'unavailable',status);
        }
        s.receiving=up;
      }
      affectedAvailability.clear();
    }
    // Jobs on failed replicas must still be aborted immediately.
    function reconcile(s,reason) {
      if(events&&!isSource(s.n))affectedAvailability.add(s);
      if(reason){
        const cause=reason==='host'?'host':reason==='oom'?'oom':'crash';
        for(const job of [...s.active])if(!s.instances[job.replica].up)abort(s,job,cause,false);
        for(const job of s.windows)if(!s.instances[job.replica].up){
          s.windows.delete(job);hw.give(s.instances[job.replica],job.kb/1024);
          fail(s,cause,job.done,job.span);
        }
        if(s.lockHolder?.cancelled){s.lockHolder=null;grantLock(s);}
        const count=s.waiting.size;
        for(let i=0;i<count;i++){
          const job=s.waiting.take();
          if(!s.online||job.buffered&&!job.buffered.up){
            s.timed?.delete(job);job.queued=false;hw.unbuffer(job);fail(s,cause,job.done,job.span);
          } else s.waiting.push(job);
        }
      }
      if(s.online){
        while(s.acks.size)s.acks.take()();
        startWaiting(s);
      }
    }
    // Faults take effect before arrivals and completions at the same timestamp.
    for(const s of states.values()){
      const p=s.p;
      if(!p.fault||p.fault==='off')continue;
      at(p.at*1000,()=>{
        if(p.fault==='slow'){s.slowed=true;return;}
        s.stopped=p.fault==='all';
        s.downIndex=p.fault==='one'?s.instances.findLastIndex(r=>r.up):-1;
        if(p.fault==='one'&&s.downIndex<0)s.downIndex=0;
        hw.refresh([s],'crash');
      });
      at((p.at+p.down)*1000,()=>{
        s.stopped=false;s.downIndex=-1;s.slowed=false;
        hw.refresh([s],null);
      });
    }
    if(events)for(const s of states.values())if(!isSource(s.n))s.receiving=canReceive(s);
    hw.start();
    function launch(s,ticket=null,direct=null) {
      const begin=now;
      assert(++sent<=limits.arrivals,tooLarge);
      if(!direct){countIn(s);s.served++;}
      second.sent++;
      openPeak=Math.max(openPeak,sent-ok-failed);
      let trace;
      const size=ticket?.edge.kb||(direct?s.p.kb||1:L.inputKB(s.n,s.t));
      if(second.sent<=sampleLimit&&now<f.seconds*1000) {
        trace={id:sent,source:s.n.id,begin,spans:[],end:stop,result:null};
        if(ticket)trace.trigger=ticket.edge.id;
        samples[Math.floor(now/1000)].push(trace);
      }
      if(delivery)(trace??={}).ticket={begin,outputs:{}};
      if(events){
        L.Events.tag(trace??={},direct?ticket.edge.id:s.n.id,begin,ticket,events.gates);
        if(!direct){events.signal(s.n.id,'arrive',trace);events.signal(s.n.id,'size',trace,size);}
      }
      if(observer&&!direct)observer.launch(trace??={},s.n,begin);
      const lead=direct?0:L.inputDelay(s.n,s.t);
      const send=()=>route(s,size,success=>{
        if(trace){trace.end=now;trace.result=success;}
        if(observer&&!direct)observer.accept(trace,success,now);
        if(events&&!direct)events.signal(s.n.id,success?'success':'failure',trace,now-begin);
        if(ticket)events.complete(ticket,success);
        if(success&&trace?.ticket){trace.ticket.accepted=now;reconcileReceipt(trace.ticket);}
        lastSeen=now;
        if(success) {
          ok++;second.ok++;latencies.push(now-begin);current.push(now-begin);
        } else {failed++;second.failed++;}
      },trace,null,undefined,direct);
      if(lead)at(now+lead,send);else send();
    }
    // Arrival streams are independent of all service-time and routing draws.
    // Round each global trace bucket once. Give spare arrivals to the sources
    // with the largest cumulative deficit so tiny rates do not vanish.
    let carry=0;
    const deficit=g.roots.map(()=>0);
    const clocks=g.roots.some(n=>n.clock)||scale!==1&&f.mode!=='trace';
    const weighted=g.roots.map((n,i)=>i).filter(i=>!g.roots[i].clock);
    const quotas=a.offered.map((_,i)=>{
      // Keep external buckets exact even in the presence of timers or
      // inactive event receivers. Each periodic clock has its own carry.
      const exact=(load?L.rateAt(f,i,load)*scale*base/a.base:0)+carry;
      const count=Math.floor(exact+1e-9);
      carry=exact-count;
      let spare=count;
      const assigned=g.roots.map((n,j)=>{
        if(n.clock){
          const quota=arrivalRate(n,i)+deficit[j],whole=Math.floor(quota+1e-9);
          deficit[j]=quota-whole;
          return whole;
        }
        const share=count*L.sourceRate(n)/load,whole=Math.floor(share);
        deficit[j]+=share-whole;spare-=whole;
        return whole;
      });
      const ranked=weighted.slice().sort((x,y)=>deficit[y]-deficit[x]);
      for(let j=0;j<spare;j++){assigned[ranked[j]]++;deficit[ranked[j]]--;}
      return assigned;
    });
    for (const [sourceIndex,n] of g.roots.entries()) {
      if(n.clock?.mode==='event')continue;
      const s=states.get(n.id),rng=random(f.seed,'arrive'+n.id);
      const share=L.sourceRate(n)/a.base;
      for (let i=0;i<f.seconds;i++) {
        const r=clocks?arrivalRate(n,i):a.offered[i]*share*base/a.base;
        if(!r) continue;
        const count=quotas[i][sourceIndex];
        at(i*1000,()=>{
          if(n.clock?.mode==='pulse'&&clocks){
            for(let j=0;j<count;j++)launch(s);
          }else if(options.quotaArrivals){
            // For comparable interview trials keep each second's exact
            // volume, with random arrival times inside the second.
            for(let j=0;j<count;j++)at((i+rng())*1000,()=>launch(s));
          } else if(f.arrival==='fixed'||n.clock?.mode==='steady') {
            // Stream events instead of filling the calendar a second in advance.
            let index=0;
            const tick=()=>{launch(s);if(++index<count)at(i*1000+(index+.5)*1000/count,tick);};
            if(count) at(i*1000+500/count,tick);
          } else {
            const schedule=()=>{
              const when=now-1000*Math.log(1-rng())/r;
              if(when<(i+1)*1000) at(when,()=>{launch(s);schedule();});
            };
            schedule();
          }
        });
      }
    }
    let boundary=1000;
    while(cal.heap.length) {
      const event=cal.pop();
      if(event.t>=1000*f.seconds&&sent===ok+failed&&!background.pending&&!liveCalls&&!events?.pending)break;
      while(boundary<=event.t) {now=boundary;snapshot();boundary+=1000;}
      now=event.t;event.fn();
      if(affectedAvailability.size&&(cal.heap[0]?.t!==now||cal.heap[0].after))flushAvailability();
    }
    // A timed-out caller can leave an independent child executing. Keep
    // observing its machine and the child, without counting a second reply.
    const open=sent-ok-failed;
    const observedMs=Math.max(f.seconds*1000,(open||background.pending||liveCalls)?stop:lastSeen,
      background.last,lastCall,events?.last||0);
    while(boundary<=f.seconds*1000||(boundary<=stop&&(open||background.pending||liveCalls||
      Math.max(lastSeen,background.last,lastCall,events?.last||0)>=boundary-1000))) {
      now=boundary;snapshot();boundary+=1000;
    }
    const nodes={};
    for (const [id,s] of states) {
      const {arrived,served,started,faults,hits,filtered,reads,writes,scans,published,acked,retried,exhausted,
        peakWait,peakBuffer,peakUsage,depth,inflight,lastClear,timeline}=s;
      nodes[id]={arrived,served,started,faults,hits,filtered,reads,writes,scans,published,acked,retried,exhausted,
        dropped:Object.values(faults).reduce((sum,n)=>sum+n,0),peakWait,peakBuffer,peakUsage,depth,inflight,lastClear,timeline,
        meanWait:started?s.waitTime/started:0,meanService:served?s.serviceTime/served:0,usage:s.slotTime?s.loadTime/s.slotTime:0,
        queued:s.waiting.size,windows:s.windows.size,busy:s.active.size,summaries:s.summaries||0,included:s.included||0};
    }
    const links={};
    for(const [id,w] of wires){
      for(const frame of w.frames)observeLink(w,frame,observedMs);
      links[id]={count:w.count,bytes:w.bytes,interrupted:w.interrupted,rejectedKB:w.rejectedKB||0,
        meanWait:w.count?w.wait/w.count:0,peak:w.peak,transmit:w.transmit};
    }
    latencies.sort((x,y)=>x-y);
    const finished=timeline.slice(0,f.seconds).reduce((sum,i)=>sum+i.ok,0);
    assert(open>=0,'入口请求计数不守恒');
    const traces=samples.map(batch=>{
      const ok=batch.filter(t=>t.result===true).sort((x,y)=>(x.end-x.begin)-(y.end-y.begin));
      return Object.fromEntries(Object.entries({slow:ok.at(-1),fast:ok[0],failed:batch.find(t=>t.result===false),
        open:batch.find(t=>t.result===null),scan:batch.find(t=>t.spans.some(v=>v.action==='全表扫描'))}).filter(([,t])=>t));
    });
    assert(background.published===background.acked+background.failed+background.pending,'后台消息计数不守恒');
    if(background.published)background.loss=(background.failed+background.pending)*100/background.published;
    const resources=hw.report(observedMs);
    const deadline=(d.goals||L.goalDefaults).p95;
    const timely=latencies.reduce((v,ms)=>v+(ms<=deadline?1:0),0);
    if(delivery)delivery.p95=quantile(endTimes.sort((a,b)=>a-b),.95);
    const result={sent,ok,failed,open,openPeak,finished,timely,deadline,observedMs,throughput:finished/f.seconds,traces,sampleLimit,stop,background,resources,
      ...(options.deliveryMs?{delivery}:{}),...(contract?{receipts:delivery}:{}),
      loss:sent?(failed+open)*100/sent:0,failRate:sent?failed*100/sent:0,
      p50:quantile(latencies,.5),p95:quantile(latencies,.95),p99:quantile(latencies,.99),
      lastSeen,drainMs:open?null:Math.max(0,lastSeen-1000*f.seconds),timeline,nodes,links};
    if(events){
      Object.assign(result,events.report());
      for(const [id,w] of eventWires)result.events[id].network={bytes:w.bytes,interrupted:w.interrupted,transmit:w.transmit};
    }
    if(observer){
      result.inputSeconds=f.seconds;
      result.lanes=observer.report();result.journal=L.Arch.eventJournal(d,result);
      result.review=L.Arch.review(d,result,a,options.round||'live');
    }
    return result;
  }
  function sweep(input,settings,report=()=>{}) {
    const d=L.validate(input),{budget,loss,period,repeats=1,slo=0}=settings;
    assert(Number.isFinite(slo)&&slo>=0&&slo<=100,'按时成功比例应在 0 到 100 之间。');
    assert(Number.isInteger(period)&&[1,3,5].includes(repeats),'请使用整数秒和 1、3 或 5 轮复测。');
    for (const [key,value] of Object.entries({budget,loss,period})) {
      const [lo,hi]=L.ranges[key];
      assert(Number.isFinite(value)&&value>=lo&&value<=hi,'压测目标超出范围');
    }
    const issues=L.preflight(d);assert(!issues.length,issues[0]);
    d.goals={...(d.goals||L.goalDefaults),p95:budget};
    d.flow={...d.flow,mode:'steady',seconds:period,drain:Math.min(300,Math.max(d.triggers?.length?d.flow.drain:5,5,Math.ceil(budget/1000)+1))};
    for(const e of d.triggers||[])if(e.enabled&&(e.mode==='window'||L.Events.windowed(e.metric)))
      d.flow.drain=Math.min(300,Math.max(d.flow.drain,Math.ceil(e.windowMs/1000)+1));
    for (const n of d.nodes) if(!isSource(n)) n.p.fault='off';
    for (const h of d.hosts||[]) h.down=0;
    if(d.arch)return L.Arch.capacity(d,settings,report);
    const a=L.analyze(d),load=d.nodes.filter(n=>isSource(n)&&!n.clock).reduce((v,n)=>v+n.p.rps,0);
    assert(load>0,'没有可放大的入口。请将至少一个输入改为跟随整体流量曲线。');
    const perRoot=[...a.links.values()].reduce((total,e)=>total+e.ratio,0);
    const maxRate=Math.max(1,Math.floor(Math.min(500000,1250000/Math.max(1,perRoot))/period));
    let high=Math.max(1,Math.min(maxRate,Math.ceil((a.bottleneck?.cap??load)*1.25))),low=0;
    const records=[],startSeed=d.flow.seed;
    const seeds=Array.from({length:repeats},(_,i)=>1+(startSeed-1+i)%L.ranges.seed[1]);
    function probe(rate) {
      const over=load===a.base&&rate>(a.bottleneck?.cap??Infinity)+1e-9;
      const runs=seeds.map(seed=>{
        d.flow.seed=seed;
        const {sent,ok,failed,open,p95,timely,throughput,loss:bad,timeline,background,truncated=0,unclosed=0}=simulate(d,{rate});
        const onTime=sent?timely*100/sent:0;
        return {seed,sent,failed,open,endOpen:timeline[period-1].open,p95,throughput,loss:bad,onTime,
          truncated,unclosed,backgroundLoss:background.loss,pass:!truncated&&!unclosed&&!over&&ok>0&&p95<=budget&&bad<=loss&&background.loss<=loss&&onTime>=slo};
      });
      const sum=k=>runs.reduce((s,r)=>s+r[k],0),max=k=>Math.max(...runs.map(r=>r[k]));
      const pass=runs.every(r=>r.pass);
      const row={rate,sent:sum('sent'),failed:sum('failed'),open:sum('open'),endOpen:max('endOpen'),
        p95:runs.some(r=>r.p95==null)?null:max('p95'),throughput:sum('throughput')/repeats,
        loss:max('loss'),onTime:Math.min(...runs.map(r=>r.onTime)),truncated:max('truncated'),unclosed:max('unclosed'),backgroundLoss:max('backgroundLoss'),over,pass,runs};
      records.push(row);report(row);
      return pass;
    }
    while(probe(high)) {
      low=high;
      if (high===maxRate) break;
      high=Math.min(high*2,maxRate);
    }
    // Finite-duration, bounded search. Noise or non-monotone SLOs can produce
    // isolated passes, so report actual probes and the remaining uncertainty.
    for(let k=0;k<10&&high-low>1;k++) {
      const mid=Math.floor((high+low)/2);
      if(probe(mid)) low=mid;else high=mid;
    }
    if(!low&&high>1) {if(probe(1))low=1;else high=1;}
    return {records,low,high,limited:low===maxRate,maxRate,settings,seeds};
  }
  function execute(op,d,settings,report) {
    if(op==='architecture')return L.Arch.assess(d,settings,report);
    if(op==='interview')return L.assessInterview(d,settings.id,report,settings);
    if(op==='sweep')return sweep(d,settings,report);
    if(op==='compare')return L.compare(d,settings,report);
    if(op==='technologies')return L.benchPair(d,settings);
    return simulate(d);
  }
  Object.assign(L,{simulate,sweep,execute});
  if (typeof document!=='undefined') L.workerURL=document.currentScript?.src;
  else if(typeof self!=='undefined'&&self.postMessage) self.onmessage=event=>{
    const {op,design,settings}=event.data;
    try {
      const result=execute(op,design,settings,probe=>self.postMessage({probe}));
      self.postMessage({result});
    } catch(e) {self.postMessage({error:e.message});}
  };
})();
