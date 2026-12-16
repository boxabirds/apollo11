// Example: node scripts/profile-flight.mjs sic:27.3 brake:237 eva:0 field-flag:6 splash:0.5
// The optional instrumentation lives only in the isolated Playwright page.
// No timestamp-query adapter feature is required to play the game.
import {chromium} from 'playwright'
import {directStart} from './flight-start.mjs'
import {mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
const mobile=!!process.env.TOUCH
const viewport=mobile?{width:412,height:898}:{width:1280,height:832}
const base=process.env.URL??'http://127.0.0.1:4197/'
const sceneList=process.argv.slice(2)
const out=process.env.OUT??'artifacts/profile'
mkdirSync(out,{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true})
const context=await browser.newContext({viewport,hasTouch:mobile,isMobile:mobile,deviceScaleFactor:+process.env.DPR||2})
const page=await context.newPage()
const errors=[]
page.on('console',m=>{if(['error','warning'].includes(m.type()))errors.push(m.text().slice(0,300))})
page.on('pageerror',e=>errors.push(String(e)))
if(!process.env.NO_GPU)await page.addInitScript(()=>{
  if(!navigator.gpu)return
  const adapter=GPUAdapter.prototype,request=adapter.requestDevice
  const encoders=new WeakMap(),buffers=new WeakMap()
  const stats=window.profile={enabled:false,records:[],pending:0}
  const proto=GPUCommandEncoder.prototype
  const finish=proto.finish,submit=GPUQueue.prototype.submit
  const pool=[]
  adapter.requestDevice=async function(options={}){
    const supported=this.features.has('timestamp-query')
    const dev=await request.call(this,supported?{...options,requiredFeatures:[...(options.requiredFeatures??[]),'timestamp-query']}:options)
    if(supported){
      for(let i=0;i<4;i++)pool.push({
        qs:dev.createQuerySet({type:'timestamp',count:128}),
        resolve:dev.createBuffer({size:1024,usage:GPUBufferUsage.QUERY_RESOLVE|GPUBufferUsage.COPY_SRC}),
        read:dev.createBuffer({size:1024,usage:GPUBufferUsage.MAP_READ|GPUBufferUsage.COPY_DST}),
        names:[]
      })
    }
    return dev
  }
  for(const name of ['beginRenderPass','beginComputePass']){
    const begin=proto[name]
    proto[name]=function(options={}){
      if(!stats.enabled)return begin.call(this,options)
      if(!encoders.has(this))encoders.set(this,pool.pop())
      const rec=encoders.get(this)
      if(!rec||rec.names.length>=64)return begin.call(this,options)
      const start=rec.names.length*2
      rec.names.push(options.label||'Post')
      return begin.call(this,{...options,timestampWrites:{querySet:rec.qs,beginningOfPassWriteIndex:start,endOfPassWriteIndex:start+1}})
    }
  }
  proto.finish=function(...args){
    const rec=encoders.get(this)
    if(rec){
      this.resolveQuerySet(rec.qs,0,rec.names.length*2,rec.resolve,0)
      this.copyBufferToBuffer(rec.resolve,0,rec.read,0,rec.names.length*16)
    }
    const cmd=finish.apply(this,args)
    if(rec)buffers.set(cmd,rec)
    return cmd
  }
  GPUQueue.prototype.submit=function(cmds){
    submit.call(this,cmds)
    for(const cmd of cmds){
      const rec=buffers.get(cmd)
      if(!rec)continue
      stats.pending++
      rec.read.mapAsync(GPUMapMode.READ).then(()=>{
        const a=new BigUint64Array(rec.read.getMappedRange())
        const row={}
        for(const [i,name] of rec.names.entries()){
          const dt=Number(a[2*i+1]-a[2*i])/1e6
          if(dt>=0&&dt<1000)row[name]=(row[name]||0)+dt
        }
        if('Flight' in row){
          // Passes can overlap heavily on a tile-based GPU. Report the
          // command-buffer span, never the sum of per-pass latencies.
          row.span=Number(a[rec.names.length*2-1]-a[0])/1e6
          stats.records.push(row)
        }
        rec.read.unmap()
        rec.names.length=0;pool.push(rec)
        stats.pending--
      })
    }
  }
})
try{
  await directStart(page)
  await page.goto(base+'?chapter=ready&diagnostics')
  const ready=()=>page.waitForFunction(()=>window.r?.ready&&document.documentElement.dataset.offline==='ready',null,{timeout:55000})
  await ready()
  if(!process.env.LIVE){await context.setOffline(true);await page.reload();await ready()}
  console.log(await page.evaluate(()=>[document.documentElement.dataset.bundle,innerWidth,innerHeight,devicePixelRatio,r.samples,Array.from(r.device.features),navigator.onLine]))
  await page.locator('[data-do=start]').click()
  await page.waitForFunction(()=>!!window.flight)
  if(process.env.SCALE)await page.evaluate(scale=>{
    const resize=r.resize.bind(r)
    r.resize=(w,h)=>{r.quality=scale;return resize(w,h,scale)}
  },+process.env.SCALE)
  if(process.env.KEEP_ALL)await page.evaluate(()=>{r.visibility.visible=()=>true})
  for(const title of (sceneList.length?sceneList:['arm:0','sic:27.3','sic:52','park:0','brake:237','eva:0','entry:120','splash:0.5'])){
    const [phase,t=0,mode=0,probe='']=title.split(':')
    const report=await page.evaluate(async({phase,t,mode,probe,settle,duration,moving})=>{
      const m=flight,w=world
      const frame=()=>new Promise(fn=>requestAnimationFrame(fn))
      const field=phase.startsWith('field-')?phase.slice(6):''
      const states=window.profilePhases??=new Map()
      if(!states.has(phase))states.set(phase,field?m.constructor.field(field,'easy','us').s:m.constructor.start(phase,'easy','us').s)
      m.s=structuredClone(states.get(phase))
      m.onPhase(m.s)
      w.reset();w.mode=mode
      if(phase==='arm')m.s.walk=true
      if(field)m.act()
      for(let i=0;i<Math.round(t*60);i++){
        if(field&&m.s.hold)m.act()
        m.step(1/60)
      }
      if(m.s.failure)throw Error(m.s.failure)
      m.s.running=moving==='live';m.rate=1
      const spin=ms=>{if(moving==='pan')w.yaw=.25*Math.sin(.00081*ms)}
      // Optional component-isolation probes for profiling. Only affect
      // this headless page. Omit for normal rendering and visual checks.
      const native=r.render,weather=r.weather.run,sky=r.farField,launch=r.launch
      if(probe==='freeze'||probe==='shell')r.weather.run=()=>{}
      if(probe==='native')r.farField=()=>undefined
      if(probe==='shell')r.farField=()=>r.target.atmosphere.group
      if(probe)r.render=function(){
        if(probe==='ground')this.frame.air=1
        if(probe==='orbit')this.frame.air=0
        if(probe==='coast')this.frame.jetCount=0
        if(probe==='one')this.frame.jetCount=1
        if(probe==='clear')this.frame.particles=0
        if(probe==='bare'){this.frame.jetCount=0;this.frame.air=1}
        if(probe==='standard')this.launch=this.geometry
        return native.call(this)
      }
      const start=await frame()
      while(performance.now()-start<settle)spin((await frame())-start)
      const p=window.profile
      if(p){p.records=[];p.enabled=true}
      const times=[],scales=[],cpu=[]
      let drawn=0
      for(const call of r.frame.draws){
        const vis=r.visibility
        if(vis){
          vis.set(r.frame.cam.vp)
          vis.draw({setVertexBuffer(){},setIndexBuffer(){},drawIndexed(length,count){drawn+=length*count/3}},r.frame.instances,call)
        }
      }
      const original=r.render
      let before=0
      const draw=w.draw
      w.draw=function(...args){before=performance.now();return draw.apply(this,args)}
      r.render=function(...args){original.apply(this,args);cpu.push(performance.now()-before)}
      const begin=await frame()
      let prev=begin
      while(prev-begin<duration){
        const now=await frame()
        spin(now-start)
        times.push(now-prev);scales.push(r.internalScale);prev=now
      }
      w.draw=draw;r.render=native;r.weather.run=weather;r.farField=sky;r.launch=launch
      if(p){p.enabled=false;for(let i=0;p.pending&&i<40;i++)await frame()}
      const records=p?.records??[]
      const metrics=a=>{
        if(!a.length)return null
        a.sort((a,b)=>a-b)
        return [a.reduce((s,v)=>s+v,0)/a.length,a[Math.floor(a.length*.5)],a[Math.floor(a.length*.95)]].map(x=>+x.toFixed(3))
      }
      const passes=Array.from(new Set(records.flatMap(row=>Object.keys(row))))
      const gpu=Object.fromEntries(passes.map(k=>[k,metrics(records.map(r=>r[k]??0))]))
      return {phase:field?phase:m.s.phase,t,mode,probe,work:m.s.astronaut.work,workAt:m.s.astronaut.workAt,altitude:r.frame.altitude,frames:times.length,fps:+(1000*times.length/(prev-begin)).toFixed(2),target:[r.target.width,r.target.height],
        drawn,triangles:r.frame.draws.reduce((n,c)=>n+c.mesh.length*c.count/3,0),age:+m.s.age.toFixed(3),scale:metrics(scales),frameMs:metrics(times),over20:times.filter(t=>t>20).length,cpu:metrics(cpu.slice(1)),gpuFrames:records.length,gpu}
    },{phase,t:+t,mode:+mode,probe,settle:+process.env.SETTLE||2400,duration:+process.env.DURATION||3000,moving:process.env.MOTION||'pan'})
    console.log(JSON.stringify(report))
    if(!process.env.NO_SHOTS)await page.screenshot({path:out+'/'+(mobile?'mobile-':'')+title.replaceAll(':','-')+'.png'})
    assert.deepEqual(errors,[])
  }
}finally{
  if(errors.length)console.log(errors.slice(0,3))
  await browser.close()
}
