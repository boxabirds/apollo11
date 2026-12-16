// node scripts/bench-orbit.mjs http://127.0.0.1:4197/ [mobile] [auto]
// Fullscreen-sized output on the M2 display, or a phone-shaped viewport
// on the same host. Run without competing tests for meaningful timing.
import {chromium} from 'playwright'
import {directStart} from './flight-start.mjs'
import assert from 'node:assert/strict'

const url=new URL('?diagnostics&chapter=park',process.argv[2]??'http://127.0.0.1:4197/')
const mobile=process.argv.includes('mobile')
const quality=process.argv.includes('auto')?'auto':'high'
const browser=await chromium.launch({channel:'chrome',headless:true})
const context=await browser.newContext({
  viewport:mobile?{width:412,height:898}:{width:1280,height:832},
  deviceScaleFactor:mobile?1.5:2,isMobile:mobile,hasTouch:mobile,reducedMotion:'reduce'
})
const page=await context.newPage()
const issues=[]
page.on('pageerror',e=>issues.push(e.message))
page.on('console',e=>{if(['warning','error'].includes(e.type()))issues.push(e.text())})
// This isolated diagnostics context requests optional timing support.
// Production does not require the feature.
await directStart(page,{quality,music:false,audio:false,radio:false,shake:false})
await page.addInitScript(quality=>{
  const open=GPUAdapter.prototype.requestDevice
  GPUAdapter.prototype.requestDevice=function(descriptor={}){
    if(quality==='high'&&this.features.has('timestamp-query')){
      const features=new Set(descriptor.requiredFeatures)
      features.add('timestamp-query')
      descriptor={...descriptor,requiredFeatures:[...features]}
    }
    return open.call(this,descriptor)
  }
},quality)
const ready=()=>page.waitForFunction(()=>window.r?.ready&&document.documentElement.dataset.offline==='ready',null,{timeout:60000})
try{
  await page.goto(url.href)
  await ready()
  await context.setOffline(true)
  await page.reload()
  await ready()
  await page.locator('[data-do=start]').click()
  await page.waitForFunction(()=>window.flight?.s.phase==='park')
  console.log(await page.evaluate(()=>[r.device.adapterInfo?.vendor,r.device.adapterInfo?.architecture,r.samples,r.width,r.height,navigator.onLine]))
  // Browser frame cadence includes the vehicle, shadows, UI and post.
  const cadence=await page.evaluate(async()=>{
    const next=()=>new Promise(resolve=>requestAnimationFrame(resolve))
    flight.rate=1
    flight.proceed()
    for(let i=0;i<100;i++)await next()
    const start=await next(),t=flight.s.time
    let last=start,small=Infinity,big=0
    const intervals=[]
    for(let i=0;i<180;i++){
      const now=await next()
      intervals.push(now-last)
      last=now
      small=Math.min(small,r.internalScale)
      big=Math.max(big,r.internalScale)
    }
    intervals.sort((a,b)=>a-b)
    flight.s.running=false
    return {wallMS:last-start,flightSeconds:flight.s.time-t,fps:180000/(last-start),
      medianMS:intervals[90],p95MS:intervals[171],small,big,final:[r.target.width,r.target.height]}
  })
  console.log('Moving orbit at 1×',quality,cadence)
  assert(cadence.flightSeconds>0)
  if(await page.evaluate(()=>r.device.features.has('timestamp-query'))){
    const samples=[['park',20,0,0],['park',80,0,.95],['park',630,-.7,.31],['park',1490,.9,.67],
      ['park',1950,.15,.36],['tli',220,0,.37]]
    for(const args of samples){
      const result=await page.evaluate(async([phase,seconds,yaw,pitch])=>{
        const next=()=>new Promise(resolve=>requestAnimationFrame(resolve))
        flight.s=flight.constructor.start(phase,'easy','us').s
        flight.onPhase(flight.s)
        if(phase==='park')flight.step(seconds)
        else for(let i=0;i<Math.round(seconds*60);i++)flight.step(1/60)
        flight.s.running=false
        world.reset()
        world.yaw=yaw
        world.pitch=pitch
        for(let i=0;i<12;i++)await next()
        // No geometry masks this sky pass. On tile GPUs passes can
        // overlap. Time a batch from the first start to the last end.
        const batch=async n=>{
          const d=r.device,t=r.target,enc=d.createCommandEncoder()
          const q=d.createQuerySet({type:'timestamp',count:2*n})
          const gpu=d.createBuffer({size:16*n,usage:GPUBufferUsage.QUERY_RESOLVE|GPUBufferUsage.COPY_SRC})
          const cpu=d.createBuffer({size:16*n,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ})
          const hdr=t.hdr.createView(),z=t.depth.createView()
          const rgb=t.msaa?{view:t.msaa.createView(),resolveTarget:hdr,loadOp:'clear',storeOp:'discard'}:
            {view:hdr,loadOp:'clear',storeOp:'store'}
          for(let i=0;i<n;i++){
            const stamp={querySet:q,beginningOfPassWriteIndex:2*i,endOfPassWriteIndex:2*i+1}
            const pass=enc.beginRenderPass({colorAttachments:[rgb],timestampWrites:stamp,
              depthStencilAttachment:{view:z,depthLoadOp:'clear',depthClearValue:0,depthStoreOp:'discard'}})
            pass.setBindGroup(0,r.commands)
            pass.setBindGroup(1,r.surfaces)
            pass.setPipeline(r.background)
            pass.draw(3)
            pass.end()
          }
          enc.resolveQuerySet(q,0,2*n,gpu,0)
          enc.copyBufferToBuffer(gpu,0,cpu,0,16*n)
          const list=enc.finish()
          await d.queue.onSubmittedWorkDone()
          d.queue.submit([list])
          await cpu.mapAsync(GPUMapMode.READ)
          const stamps=new BigUint64Array(cpu.getMappedRange())
          const ms=Number(stamps[2*n-1]-stamps[0])*1e-6/n
          cpu.unmap();cpu.destroy();gpu.destroy();q.destroy()
          return ms
        }
        await batch(2)
        const times=[]
        for(let i=0;i<6;i++)times.push(await batch(6))
        times.sort((a,b)=>a-b)
        return {get:flight.s.time,medianMS:(times[2]+times[3])*.5,limits:[times[0],times[5]]}
      },args)
      console.log('Unoccluded sky GPU',result)
      assert.ok(result.medianMS>0)
    }
  }
  assert.deepEqual(issues,[])
}finally{
  await browser.close()
}
