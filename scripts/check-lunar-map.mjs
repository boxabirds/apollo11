// Enter a panned lunar map in diagnostics. Leave and rejoin it through
// the normal speed menu, with networking disabled after the first load.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {directStart} from './flight-start.mjs'

const url=new URL('?diagnostics&chapter=arm',process.argv[2]||'http://127.0.0.1:4197/')
const browser=await chromium.launch({channel:'chrome',headless:true})
async function run(touch){
  const viewport=touch?{width:390,height:844}:{width:1224,height:756}
  const ctx=await browser.newContext({viewport,hasTouch:touch,isMobile:touch})
  const page=await ctx.newPage()
  const issues=[]
  page.on('pageerror',e=>issues.push(e.message))
  page.on('console',m=>{if(['error','warning'].includes(m.type()))issues.push(m.text())})
  const wait=(fn,arg)=>page.waitForFunction(fn,arg,{timeout:60000})
  const press=async id=>{
    const button=page.locator('[data-do="'+id+'"]').filter({visible:true}).first()
    if(touch)await button.tap({timeout:7000})
    else await button.click({timeout:7000})
  }
  const speed=async rate=>{
    await press('rate')
    await press('speed:'+rate)
    await wait(n=>flight.rate===n,rate)
  }
  try{
    await directStart(page,{shake:false})
    await page.goto(url.href)
    await wait(()=>window.r?.ready&&document.documentElement.dataset.offline==='ready')
    await ctx.setOffline(true)
    await page.reload()
    await wait(()=>window.r?.ready&&document.documentElement.dataset.offline==='ready')
    await press('start')
    await wait(()=>window.flight)
    await page.evaluate(()=>{
      const m=flight
      m.s=m.constructor.start('orbit','easy').s
      m.onPhase()
      m.proceed()
      m.step(276250-m.s.time)
      Object.assign(world,{panX:-.793,panY:-.247,yaw:-1.102,pitch:-.527,zoom:.733})
      // Use the same held-input path as dragging, including on the
      // first frame after the diagnostic change of scene.
      const update=leash.update.bind(leash)
      leash.update=(held,s,dt,rate)=>update(held,s,dt,rate,true)
    })
    await wait(()=>document.querySelector('.flight-chart')&&r.frame.cam.eye.length()>3e6)
    console.log('wide',await page.evaluate(()=>[flight.s.phase,flight.s.time,flight.speedFactor,world.mode,world.panX]))
    await page.evaluate(()=>{
      const render=r.render.bind(r)
      let prev
      window.trace=[]
      r.render=()=>{
        const {cam:c,clock}=r.frame,{s}=flight
        const axes=[c.right,c.up,c.forward]
        if(prev&&clock>prev.clock){
          const cosine=(axes.reduce((n,v,i)=>n+v.dot(prev.axes[i]),0)-1)/2
          const turn=Math.acos(Math.min(1,Math.max(-1,cosine)))*180/Math.PI
          const height=Math.hypot(c.eye.x,c.eye.y+s.orbit.r,c.eye.z)-1737400
          trace.push({turn,height,dt:clock-prev.clock,clock,rate:flight.rate,speed:flight.speedFactor,range:c.eye.length()})
        }
        prev={clock,axes:axes.map(v=>v.clone())}
        render()
      }
    })
    await speed(10)
    await wait(()=>!document.querySelector('.flight-chart')&&r.frame.cam.eye.length()<1000)
    await speed(0)
    await wait(()=>document.querySelector('.flight-chart')&&r.frame.cam.eye.length()>3e6&&flight.speedFactor>500)
    const result=await page.evaluate(()=>({trace,version:document.documentElement.dataset.bundle,failure:flight.s.failure,phase:flight.s.phase,pan:world.panX}))
    const a=result.trace.filter(p=>p.rate===10),b=result.trace.slice(result.trace.findLastIndex(p=>p.rate===10)+1)
    const peak=Math.max(...result.trace.map(p=>p.turn/p.dt/60))
    const min=Math.min(...result.trace.map(p=>p.height))
    console.log(result.version,viewport,{frames:[a.length,b.length],peak,min,pan:result.pan,phase:result.phase})
    assert.equal(result.failure,'')
    assert.equal(result.phase,'orbit')
    assert.equal(result.pan,-.793)
    assert(a.length>=12&&b.length>=12)
    assert(a.every(p=>p.speed===10))
    assert(b.some(p=>p.speed===126)&&b.at(-1).speed>500)
    assert(peak<6&&min>15000)
    assert.deepEqual(issues,[])
  }finally{
    if(issues.length)console.log(issues)
    await ctx.close()
  }
}
try{await run(false);await run(true)}finally{await browser.close()}
