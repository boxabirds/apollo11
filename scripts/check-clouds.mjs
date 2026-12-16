// node scripts/check-clouds.mjs http://127.0.0.1:4197/ [mobile]
// A vertical-column diagnostic complements the in-flight renders.
// The coverage fraction uses vertical optical depth > 0.10, so it is
// intentionally not a direct measurement of the human sky-cover scale.
import {chromium} from 'playwright'
import {directStart} from './flight-start.mjs'
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
const base=process.argv[2]??'http://127.0.0.1:4197/'
const mobile=process.argv[3]==='mobile'
const browser=await chromium.launch({channel:'chrome',headless:true})
const viewport=mobile?{width:412,height:898}:{width:1488,height:914}
const offline=!process.env.LIVE
const errors=[]
const out=process.env.CHECK_DIR??'artifacts/checks'
mkdirSync(out,{recursive:true})
const path=n=>out+'/clouds-'+(mobile?'mobile':'desktop')+'-'+n+'.png'
try {
  const context=await browser.newContext({viewport,hasTouch:mobile,isMobile:mobile,deviceScaleFactor:mobile?1.5:1,reducedMotion:'reduce'})
  const page=await context.newPage()
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',e=>{if(['error','warning'].includes(e.type()))errors.push(e.text())})
  const ready=()=>page.waitForFunction(offline=>window.r?.ready&&(!offline||document.documentElement.dataset.offline==='ready'),offline,{timeout:24000})
  await directStart(page)
  await page.goto(new URL('?diagnostics&chapter=ready',base).href)
  await ready()
  if(offline){await context.setOffline(true);await page.reload();await ready()}
  const columns=await page.evaluate(async()=>{
 const d=r.device,f=r.weather.field,N=f.width,S=f.depthOrArrayLayers/4,bytes=N*N*S*16
 const out=d.createBuffer({size:bytes,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ})
 const enc=d.createCommandEncoder()
 enc.copyTextureToBuffer({texture:f},{buffer:out,bytesPerRow:N*4,rowsPerImage:N},[N,N,4*S])
 d.queue.submit([enc.finish()])
 await out.mapAsync(GPUMapMode.READ)
 const vox=new Uint8Array(out.getMappedRange())
 let totals=[];
 for(let k=0;k<4;k++){
   const c=new Float32Array(N*N)
   const factor=[1270*.026,1070*.016,2820*.00048,1050*.026][k]/S/255
   let avg=0,n1=0,n2=0
   for(let i=0;i<N*N;i++){
     let tau=0
     for(let h=0;h<S;h++)tau+=vox[4*(i+N*N*(k*S+h))]*factor
     c[i]=tau
     if(tau>.10)n1++
     if(tau>.2)n2++
     avg+=1-Math.exp(-tau)
   }
   
   totals.push([k,n1/(N*N),n2/(N*N),avg/(N*N),Math.max(...c)].map(x=>+x.toFixed(3)))
 }
 out.unmap();out.destroy();return totals
})
  const bundle=await page.evaluate(()=>[document.documentElement.dataset.bundle,navigator.onLine,r.weather.size])
  if(offline)assert.equal(bundle[1],false)
  console.log(bundle,'type, coverage at τ > .1 / .2, mean opacity, peak τ',columns)
  // The marine volume is nearly closed. The recovery map opens its gaps, and
  // check-cloud-repeat.mjs measures the six tenths that are left.
  const targets=[.1,.2,.9,.88]
  for(const [k,fraction] of columns)assert.ok(Math.abs(fraction-targets[k])<.038,'Cloud coverage '+k+' '+fraction)
  await page.locator('[data-do=start]').click()
  await page.waitForFunction(()=>window.flight?.s.phase==='ready')
  await page.waitForTimeout(320)
  await page.evaluate(()=>{
    world.shake=false
    flight.s.running=false
    window.cloudMeasure=async()=>{
      const d=r.device,t=r.weather.map
      const w=t.width,h=t.height,n=w*h*8
      const dst=d.createBuffer({size:n*3,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ})
      const enc=d.createCommandEncoder()
      enc.copyTextureToBuffer({texture:t},{buffer:dst,bytesPerRow:w*8,rowsPerImage:h},[w,h,3])
      d.queue.submit([enc.finish()])
      await dst.mapAsync(GPUMapMode.READ)
      const pixels=new Uint16Array(dst.getMappedRange())
      const fl=value=>{const e=value>>>10;return e?2**(e-15)*(1+(value&1023)/1024):value*2**-24}
      const cn=4*((h>>1)*w+(w>>1))
      const center=[cn+3,cn+n/2,cn+n/2+1,cn+n/2+2,cn+n/2+3,cn+n+2].map(i=>+fl(pixels[i]).toFixed(4))
      let issue=0,total=0,lo=1,hi=0
      for(let i=0;i<w*h*4;i+=4){
        const end=fl(pixels[i+3])
        const j=i+n/2,a=pixels[j],b=pixels[j+1],c=pixels[j+2],e=pixels[j+3]
        if(a>b+1||b>c+1||c>e+1||e>pixels[i+3]+1||end>1||!Number.isFinite(end))issue++
        total+=end;lo=Math.min(lo,end);hi=Math.max(hi,end)
      }
      dst.unmap();dst.destroy()
      return {center,avg:+(total/w/h).toFixed(5),lo,hi,issue}
    }
  })
  const states=[['sic',16,'below'],['sic',24.5,'base'],['sic',27.3,'inside'],['sic',28.7,'side',1.52],['sic',29.5,'chase',0,1],
    ['sic',32,'emerge'],['sic',38,'above'],['sic',54,'middle'],['sic',56,'through'],['sic',64,'high'],['sic',75,'ice'],['sic',101,'stratosphere'],
    ['mains',210,'pacific'],['mains',244,'marine'],['mains',263,'drift',.76],['mains',293,'sea'],['splash',.5,'impact']]
  const values={}
  for(const args of states){
    const [,time,name]=args
    const info=await page.evaluate(async([phase,t,key,yaw=0,mode=0])=>{
      const m=flight
      if(window.branch!==phase){
        window.branch=phase
        window.baseFlight=m.constructor.start(phase,'easy','us').s
      }
      m.s=structuredClone(window.baseFlight)
      m.onPhase(m.s)
      world.reset()
      for(let i=0;i<Math.round(t*60);i++)m.step(1/60)
      m.s.running=false
      world.yaw=yaw
      world.mode=mode
      await new Promise(f=>requestAnimationFrame(()=>requestAnimationFrame(f)))
      const v=await window.cloudMeasure()
      return {phase:m.s.phase,h:Math.round(r.frame.altitude),...v}
    },args)
    values[name]=info
    console.log(name,time,info.h,info.center.join(', '),info.avg,info.issue)
    assert.equal(info.issue,0,'Layer transmittance increases with distance')
    if(!process.env.NO_SHOTS)await page.screenshot({path:path(name)})
  }
  assert.ok(values.inside.center[2]>.05&&values.inside.center[0]>.72,'Cumulus should obscure scene and attenuate exposed hardware')
  // The capsule enters its cloud between these two samples, at about 750 m.
  assert.ok(values.drift.center[2]>.02&&values.drift.center[0]>.48,'Marine cloud crossing')
  assert.ok(values.sea.center[2]<.001&&values.below.center[2]<.001,'Visibility should return after crossing')
  assert.ok(values.above.hi-values.above.lo>.45)
  assert.notEqual(values.side.avg,values.inside.avg)
  assert.deepEqual(errors,[])
  await context.close()
  console.log('Cloud volume, atmosphere, camera range and sea crossing passed')
}finally{
  if(errors.length)console.warn(errors.slice(0,3))
  await browser.close()
}
