// node scripts/check-recovery.mjs [http://127.0.0.1:4197/] [mobile]
// Run in an isolated profile, including a second load with the network
// disabled. Numerical probes advance real flight steps between GPU frames.
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
import {chromium} from 'playwright'
import {directStart} from './flight-start.mjs'
import {cg,openHull} from '../src/data/cmHull.ts'

const base=process.argv[2]||'http://127.0.0.1:4197/'
const mobile=process.argv[3]==='mobile'
const debug=process.env.LIVE
const out=process.env.CHECK_DIR||'artifacts/checks'
mkdirSync(out,{recursive:true})
const viewport=mobile?{width:412,height:892}:{width:1416,height:824}
const round=v=>+v.toFixed(5)
// Independent quadrature. Slice each frustum into thin disks and integrate
// the exact circular segment below the tangent plane. The shader instead
// casts vertical rays through the entire shell and integrates their chords.
function volume(b){
  const {roll,pitch,yaw,sx,sz}=b
  const right=-sx*Math.cos(yaw)+sz*Math.sin(yaw)
  const z=-sx*Math.sin(yaw)-sz*Math.cos(yaw)
  const up=Math.cos(roll)+z*Math.sin(roll)
  const y=up*Math.cos(pitch)-right*Math.sin(pitch)
  const side=up*Math.sin(pitch)+right*Math.cos(pitch)
  const cross=Math.sqrt(Math.max(1e-12,1+sx*sx+sz*sz-y*y))
  const n=512
  let sum=0
  for(let i=1;i<openHull.length;i++){
    const [r0,y0]=openHull[i-1], [r1,y1]=openHull[i]
    if(y0===y1)continue
    for(let step=0;step<n;step++){
      const u=(step+.5)/n,r=r0+(r1-r0)*u
      const level=y0+(y1-y0)*u-cg.y
      const f=Math.min(1,Math.max(-1,(b.y-b.h+y*level-side*cg.z)/(r*cross)))
      sum+=r*r*(Math.acos(f)-f*Math.sqrt(1-f*f))*(y1-y0)/n
    }
  }
  return sum
}
const browser=await chromium.launch({channel:'chrome',headless:true})
try{
  const ctx=await browser.newContext({hasTouch:mobile,viewport,reducedMotion:'reduce'})
  const page=await ctx.newPage()
  const errors=[]
  page.on('pageerror',e=>errors.push(String(e)))
  page.on('console',m=>{if(['error','warning'].includes(m.type()))errors.push(m.text())})
  const ready=()=>page.waitForFunction(live=>window.r?.ready&&(live||document.documentElement.dataset.offline==='ready'),!!debug,{timeout:60000})
  await directStart(page)
  await page.goto(new URL('?diagnostics&chapter=splash',base).href)
  await ready()
  if(!debug){await ctx.setOffline(true);await page.reload();await ready()}
  await page.locator('[data-do="start"]').click()
  await page.waitForFunction(()=>!!window.flight)
  const intro=await page.evaluate(()=>{
    const m=flight
    m.s=m.constructor.start('splash','easy','us').s
    m.s.running=false
    window.referenceContact=structuredClone(m.s)
    r.device.addEventListener('uncapturederror',e=>console.error(e.error.message))
    return [document.documentElement.dataset.bundle,m.s.phase,m.s.stats.splash,navigator.onLine]
  })
  assert.equal(intro[1],'splash')
  assert.equal(intro[3],!!debug)
  console.log(viewport,intro)
  const probe=async(t,replay=false)=>page.evaluate(async({t,replay})=>{
    const m=flight
    if(replay)m.s=structuredClone(window.referenceContact)
    m.s.running=true
    for(let k=0;k<5000&&m.s.sea.elapsed<t-.00001&&!m.s.failure&&m.s.phase==='splash';k++)m.step(1/60)
    m.s.running=false
    const b=m.s.sea
    if(replay)m.s=JSON.parse(JSON.stringify(m.s))
    await new Promise(requestAnimationFrame)
    await new Promise(requestAnimationFrame)
    const d=r.device,w=r.water.setup.impact
    const read=async source=>{
      const buffer=d.createBuffer({size:source.size,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ})
      const enc=d.createCommandEncoder()
      enc.copyBufferToBuffer(source,0,buffer,0,source.size)
      d.queue.submit([enc.finish()])
      await buffer.mapAsync(GPUMapMode.READ)
      const data=buffer.getMappedRange().slice(0)
      buffer.unmap();buffer.destroy()
      return data
    }
    const [grid,cloud]=await Promise.all([read(w.field),read(w.parcels[w.active])])
    const dx=1/(w.patch.width*w.offset[2])
    const a=new Float32Array(grid)
    const p=new Float32Array(cloud)
    const count=new Uint32Array(cloud)[1]
    let head=0,occupied=0,peak=0,litres=0,speed=0,air=0,potential=0,kinetic=0
    let hash=0
    for(let j=0;j<a.length;j+=4){
      head+=a[j]*dx*dx
      occupied+=a[j+2]*dx*dx
      peak=Math.max(peak,a[j])
      speed=Math.max(speed,Math.abs(a[j+1]))
      air+=a[j+3]*dx*dx
      potential+=1025*9.80665*.5*dx*dx*a[j]*a[j]
      hash+=(j%733)*a[j]
    }
    for(let i=0;i<count;i++){
      const j=4+12*i
      litres+=p[j+3]*1000
      kinetic+=.5*1025*p[j+3]*(p[j+4]**2+p[j+5]**2+p[j+6]**2)
    }
    return {head,occupied,peak,speed,air,litres,count,hash,kinetic,potential,
      work:b.cuts.reduce((sum,p)=>p.loss+sum,0),time:b.elapsed,mission:b.clock,
      pose:b.cuts.at(-1),stable:b.stableAt,inverted:b.inverted,failure:m.s.failure,phase:m.s.phase}
  },{t,replay})
  const shot=id=>page.screenshot({path:out+'/'+(mobile?'mobile-':'')+'splash-'+id+'.png'})
  let saved
  for(const t of [0,.1,.25,.5,.8,1.2,1.6,2,3,7.6,13,44]){
    const s=await probe(t)
    assert.equal(s.failure,'')
    const measured=volume(s.pose),error=s.occupied-measured
    const balance=s.occupied-s.head-s.litres/1000
    console.log('t, immersed, error, balance, drops, litres, crest, speed, air',
      [t,measured,error,balance,s.count,s.litres,s.peak,s.speed,s.air].map(round).join(' '))
    assert(Math.abs(error)<.086,'CM excluded volume')
    assert(s.peak<4&&s.speed<35&&s.air>=0&&Number.isFinite(s.hash))
    assert(s.count<24576)
    // Past the first two seconds, falling drops and gravity waves start
    // leaving the finite patch through its perimeter damping zone.
    if(t<1.2)assert(Math.abs(balance)<.001)
    if(t<=2)assert(Math.abs(balance)<.025)
    if(t>0&&t<=2)assert(s.kinetic+s.potential<s.work)
    if(t===0)assert(s.count===0&&s.air===0)
    if(t===.5){saved=s;assert(s.count>50&&s.litres>1)}
    if(t===2)assert.equal(s.count,0)
    if(t===7.6)assert(s.inverted&&s.stable<0)
    if(t===44)assert(s.inverted&&s.stable>0&&s.mission>380&&s.mission<520)
    if([.25,.5,1.2,3,7.6,44].includes(t))await shot(String(t))
  }
  const result=await probe(.5,true)
  assert.deepEqual(result.pose,saved.pose)
  assert.equal(result.count,saved.count)
  assert(Math.abs(result.litres-saved.litres)<.01)
  assert(Math.abs(result.hash-saved.hash)<.01)
  for(const yaw of [.9,2.48,4.37]){
    await page.evaluate(value=>{world.yaw=value},yaw)
    await page.waitForTimeout(210)
    await shot('angle-'+yaw)
  }
  assert.deepEqual(errors,[])
  console.log('Impact, pressure energy, free-surface balance, roll, stable recovery and serialized replay passed')
}finally{await browser.close()}
