// GPU time of each render and compute pass during the launch, in a real browser:
//   node scripts/measure-pass-times.mjs <url> [width height scale [quality [level]]]
// Adds WebGPU timestamp queries to every pass from outside the game (an init
// script wraps the encoder), so the same measurement runs on any build. Also
// times the page's animation-frame callbacks on the CPU. Starts the flight at
// "ready" as scripts/measure-launch-fps.mjs does and reports, per window of
// mission time, each pass's mean GPU ms per frame, the GPU sum, the CPU ms
// and the frame interval.
// Unlabelled passes are named by kind and order within their encoder.
import {chromium} from 'playwright'
import {directStart} from './flight-start.mjs'
const url=process.argv[2]??'http://127.0.0.1:4196/'
const width=+(process.argv[3]??1280),height=+(process.argv[4]??832),scale=+(process.argv[5]??2)
const quality=process.argv[6]??'high'
const level=process.argv[7]===undefined?undefined:+process.argv[7]
const windows=[['T+0 to +5',0,5],['T+5 to +10',5,10],['T+10 to +15',10,15],['T+25 to +35',25,35]]
const runSeconds=+(process.env.SECONDS_RUN??62)
const browser=await chromium.launch({channel:'chrome',headless:true,
  args:['--disable-frame-rate-limit','--disable-gpu-vsync','--enable-webgpu-developer-features']})
try{
  const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:scale})
  const page=await context.newPage()
  await directStart(page,{quality})
  await page.addInitScript(()=>{
    const slots=128            // queries per encoder: two per pass
    const T={lastEnd:undefined,order:undefined,on:false,frames:[],current:new Map(),cpu:0,supported:false}
    window.__passTimes=T
    const ask=GPUAdapter.prototype.requestDevice
    GPUAdapter.prototype.requestDevice=function(desc={}){
      if(this.features.has('timestamp-query')){T.supported=true;desc={...desc,requiredFeatures:[...(desc.requiredFeatures??[]),'timestamp-query']}}
      return ask.call(this,desc)
    }
    const pool=[],state=new WeakMap()
    const take=device=>pool.pop()??{set:device.createQuerySet({type:'timestamp',count:slots}),
      resolve:device.createBuffer({size:slots*8,usage:GPUBufferUsage.QUERY_RESOLVE|GPUBufferUsage.COPY_SRC}),
      read:device.createBuffer({size:slots*8,usage:GPUBufferUsage.MAP_READ|GPUBufferUsage.COPY_DST})}
    const devices=new WeakMap()
    const makeEnc=GPUDevice.prototype.createCommandEncoder
    GPUDevice.prototype.createCommandEncoder=function(d){const e=makeEnc.call(this,d);devices.set(e,this);return e}
    const wrap=(name,kind)=>{
      const begin=GPUCommandEncoder.prototype[name]
      GPUCommandEncoder.prototype[name]=function(desc={}){
        if(!T.supported||!T.on||desc.timestampWrites)return begin.call(this,desc)
        let s=state.get(this)
        if(!s){s={q:take(devices.get(this)),names:[],n:0};state.set(this,s)}
        if(s.n+2>slots)return begin.call(this,desc)
        const i=s.n;s.n+=2
        s.names.push(desc.label||kind+'#'+(i/2))
        return begin.call(this,{...desc,timestampWrites:{querySet:s.q.set,beginningOfPassWriteIndex:i,endOfPassWriteIndex:i+1}})
      }
    }
    wrap('beginRenderPass','render');wrap('beginComputePass','compute')
    const finish=GPUCommandEncoder.prototype.finish
    const pending=new WeakMap()
    GPUCommandEncoder.prototype.finish=function(d){
      const s=state.get(this)
      if(s&&s.n){
        this.resolveQuerySet(s.q.set,0,s.n,s.q.resolve,0)
        this.copyBufferToBuffer(s.q.resolve,0,s.q.read,0,s.n*8)
      }
      const b=finish.call(this,d)
      if(s)pending.set(b,s)
      return b
    }
    const submit=GPUQueue.prototype.submit
    GPUQueue.prototype.submit=function(list){
      submit.call(this,list)
      for(const b of list){
        const s=pending.get(b)
        if(!s)continue
        const frame=T.current
        s.q.read.mapAsync(GPUMapMode.READ,0,s.n*8).then(()=>{
          const t=new BigInt64Array(s.q.read.getMappedRange(0,s.n*8))
          // Passes overlap on a tiled GPU and a pass's span includes waiting for the one
          // before, so each pass is charged from the later of its start and the end of the last.
          let prev=T.lastEnd
          s.names.forEach((name,k)=>{
            const begin=t[2*k],end=t[2*k+1]
            const from=prev!==undefined&&prev>begin?prev:begin
            const ms=Number(end-from)/1e6
            if(ms>=0&&ms<1000)frame.set(name,(frame.get(name)??0)+ms)
            if(prev===undefined||end>prev)prev=end
          })
          T.lastEnd=prev
          if(!T.order||s.names.length>T.order.length)T.order=[...s.names]
          s.q.read.unmap();pool.push(s.q)
        },()=>pool.push(s.q))
      }
    }
    // CPU time of the frame callbacks.
    const raf=window.requestAnimationFrame
    window.requestAnimationFrame=function(cb){
      return raf.call(window,now=>{const a=performance.now();try{cb(now)}finally{T.cpu+=performance.now()-a}})
    }
  })
  await page.goto(url+'?diagnostics&chapter=ready')
  await page.waitForFunction(()=>window.r?.ready,null,{timeout:120000})
  await page.locator('[data-do="start"]').click()
  await page.waitForFunction(()=>window.flight?.s.phase==='ready',null,{timeout:60000})
  const result=await page.evaluate(async ([seconds,level])=>{
    const T=window.__passTimes
    if(level!==undefined&&r.cloud){if("lowest" in r.cloud)r.cloud.lowest=level;else r.cloud.governor?.limit(level)}
    T.on=true
    flight.act()
    const out=[]
    let last=performance.now()
    const t0=last
    await new Promise(done=>{
      const tick=now=>{
        // Each frame's record: interval, mission time, CPU of the previous frame's callbacks, its passes (filled when read back).
        const passes=new Map()
        T.current=passes
        out.push({dt:now-last,time:flight.s.time,cpu:T.cpu,passes,level:r.cloud?.governor?.level??-1,scale:r.internalScale})
        T.cpu=0
        last=now
        if(now-t0<seconds*1000)requestAnimationFrame(tick);else done()
      }
      requestAnimationFrame(tick)
    })
    await new Promise(x=>setTimeout(x,1500))
    return {order:T.order,supported:T.supported,frames:out.map(f=>({...f,passes:Object.fromEntries(f.passes)}))}
  },[runSeconds,level])
  console.log(url,width+'x'+height+' @'+scale+'x quality '+quality+(level===undefined?'':' level '+level)+', '+result.frames.length+' frames, timestamps '+(result.supported?'on':'NOT AVAILABLE'))
  console.log('pass order of the first frame: '+result.order?.join(' > '))
  for(const [name,a,b] of windows){
    const fs=result.frames.filter(f=>f.time>=a&&f.time<b)
    if(!fs.length){console.log(name,'no frames');continue}
    const mean=x=>x.reduce((p,q)=>p+q,0)/x.length
    const dt=mean(fs.map(f=>f.dt)),cpu=mean(fs.map(f=>f.cpu))
    const totals=new Map(),counts=new Map()
    for(const f of fs)for(const [k,v] of Object.entries(f.passes)){totals.set(k,(totals.get(k)??0)+v);counts.set(k,(counts.get(k)??0)+1)}
    const sum=[...totals.values()].reduce((p,q)=>p+q,0)/fs.length
    console.log('\n'+name+': '+fs.length+' frames, interval '+dt.toFixed(1)+' ms = '+(1000/dt).toFixed(0)+' fps, CPU '+cpu.toFixed(1)+' ms, GPU busy (sum of increments) '+sum.toFixed(1)+' ms, levels '+[...new Set(fs.map(f=>f.level))].join(',')+', scale '+[...new Set(fs.map(f=>f.scale.toFixed(2)))].join(','))
    for(const [k,v] of [...totals].sort((x,y)=>y[1]-x[1]))if(v/fs.length>=.05)console.log('  '+(v/fs.length).toFixed(2).padStart(6)+' ms  '+k.padEnd(30)+' in '+(100*counts.get(k)/fs.length).toFixed(0)+'% of frames, '+(v/counts.get(k)).toFixed(2)+' ms each')
  }
}finally{await browser.close()}
