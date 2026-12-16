// Exercise both real transfer windows on the offline WebGPU path.
import {chromium} from 'playwright'
import {directStart} from './flight-start.mjs'
import {mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
const base=process.argv[2]??'http://127.0.0.1:'+(process.env.PORT??4197)+'/'
const dir=process.env.CHECK_DIR??'artifacts/checks/departures'
mkdirSync(dir,{recursive:true})
const phone=!!Number(process.env.TOUCH)
const prefix=phone?'phone-':''
const viewport=phone?{width:390,height:844}:{width:1512,height:900}
const browser=await chromium.launch({channel:'chrome',headless:true})
const ctx=await browser.newContext({isMobile:phone,hasTouch:phone,deviceScaleFactor:1,viewport})
const pg=await ctx.newPage(),issues=[]
pg.on('pageerror',e=>issues.push(e.message))
pg.on('console',e=>{if(['warning','error'].includes(e.type()))issues.push(e.text().slice(0,250))})
const wait=(fn,arg)=>pg.waitForFunction(fn,arg,{timeout:60000})
const click=q=>phone?pg.tap(q):pg.click(q)
const shot=async name=>pg.screenshot({path:dir+'/'+prefix+name+'.png'})
await directStart(pg)
async function start(phase){
  await pg.goto(new URL('?diagnostics&chapter='+phase,base).href)
  await wait(()=>window.r?.ready&&document.documentElement.dataset.offline==='ready')
  await ctx.setOffline(true)
  await click('.launch')
  await wait(()=>window.flight)
  assert.equal(await pg.evaluate(()=>flight.s.phase),phase)
  await click('[data-do=act]')
  await wait(()=>flight.s.order)
}
try{
  for(const phase of ['inward','outward']){
    const earth=phase==='outward'
    await start(phase)
    await wait(()=>document.querySelector('.departure-pass')&&world.mode===2)
    const stats=[]
    const times=earth?[5.3,6.5,8.25,10.27]:[136.35,136.6,137,137.48]
    for(let i=0;i<times.length;i++){
      await wait(t=>flight.s.time>=t*3600,times[i])
      const data=await pg.evaluate(earth=>{
        const f=r.frame.outside
        if(!f)throw Error('No exterior through port at '+flight.s.time+' in '+r.frame.mode)
        const c=f.cam,d=earth?f.earth:f.moon,radius=earth?f.earthSize:f.moonSize
        return {get:flight.s.time,angle:c.forward.angleTo(d)*180/Math.PI,
          size:Math.tan(Math.asin(radius))/(Math.tan(c.fov*Math.PI/360)*Math.min(c.aspect,1)),
          view:r.frame.mode,sky:f.mode,stars:f.params[138],frame:f.count}
      },earth)
      stats.push(data)
      await shot(phase+'-'+i)
      console.log(phase,i,Math.round(data.get),data.angle.toFixed(4)+'°',(100*data.size).toFixed(1)+'%')
    }
    for(const [i,d] of stats.entries()){
      assert.equal(d.view,6)
      assert.equal(d.sky,1)
      assert.equal(d.stars,1)
      assert(d.angle<.01,JSON.stringify(d))
      assert(d.size>.11&&d.size<.62,JSON.stringify(d))
      if(i)assert(d.size<stats[i-1].size)
    }
    await wait(()=>document.querySelector('.flight-chart')&&world.mode===0)
    await pg.waitForTimeout(1200)
    await shot(phase+'-chart')
    if(earth){
      await wait(()=>r.frame.mode===9)
      await wait(()=>r.frame.params[137]>.98&&flight.s.time>82970)
      await shot('portrait')
      await wait(()=>document.querySelector('.flight-chart')&&r.frame.mode!==9)
    }
    await wait(p=>flight.s.phase!==p,phase)
    assert.equal(await pg.evaluate(()=>flight.s.phase),earth?'loi':'service')
    assert.equal(await pg.evaluate(()=>flight.s.failure),'')
  }
  console.log(await pg.evaluate(()=>document.documentElement.dataset.bundle),'offline departure windows, chart, portrait and both arrivals passed')
  assert.deepEqual(issues,[])
} finally{
  if(issues.length)console.log(issues)
  await browser.close()
}
