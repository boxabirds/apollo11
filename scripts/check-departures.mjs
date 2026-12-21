// Exercise both real transfer windows on the offline WebGPU path.
// WIDE=1 runs just the outward flight on a 32:9 screen.
import {chromium} from 'playwright'
import {directStart} from './flight-start.mjs'
import {chartEnd,recordDeparture,checkDeparture} from './coast-trace.mjs'
import {mkdirSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const base=process.argv[2]??'http://127.0.0.1:'+(process.env.PORT??4197)+'/'
const dir=process.env.CHECK_DIR??'artifacts/checks/departures'
mkdirSync(dir,{recursive:true})
const phone=!!Number(process.env.TOUCH)
const wide=!!Number(process.env.WIDE)
const prefix=phone?'phone-':wide?'wide-':''
const viewport=phone?{width:390,height:844}:wide?{width:2304,height:648}:{width:1512,height:900}
const browser=await chromium.launch({channel:'chrome',headless:true})
const ctx=await browser.newContext({isMobile:phone,hasTouch:phone,deviceScaleFactor:1,viewport})
const pg=await ctx.newPage(),issues=[]
pg.on('pageerror',e=>issues.push(e.message))
pg.on('console',e=>{if(['warning','error'].includes(e.type()))issues.push(e.text().slice(0,250))})
const wait=(fn,arg)=>pg.waitForFunction(fn,arg,{timeout:60000})
const click=q=>phone?pg.tap(q):pg.click(q)
const shot=async name=>pg.screenshot({path:dir+'/'+prefix+name+'.png'})
await directStart(pg,{looked:true,learnHint:true})
async function start(phase){
  await pg.goto(new URL('?diagnostics&chapter='+phase,base).href)
  await wait(()=>window.r?.ready&&document.documentElement.dataset.offline==='ready')
  await ctx.setOffline(true)
  await click('.launch')
  await wait(()=>window.flight)
  assert.equal(await pg.evaluate(()=>flight.s.phase),phase)
  if(!await pg.evaluate(()=>flight.s.order))await pg.keyboard.press('Enter')
  await wait(()=>flight.s.order)
}
try{
  for(const phase of wide?['outward']:['inward','outward']){
    const earth=phase==='outward'
    await start(phase)
    await wait(()=>document.querySelector('.departure-pass')&&world.mode===2)
    if(earth)await recordDeparture(pg)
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
    if(earth){
      await wait(()=>document.querySelector('.earth-pass')&&flight.s.time>=82970)
      const portrait=await pg.evaluate(()=>{
        const f=r.frame,c=f.cam
        return [f.mode,f.params[201],c.forward.angleTo(f.earth),
          Math.tan(Math.asin(f.earthSize))/(Math.tan(c.fov*Math.PI/360)*Math.min(c.aspect,1))]
      })
      assert.equal(portrait[0],7)
      assert.equal(portrait[1],11)
      assert(portrait[2]<1e-5&&Math.abs(portrait[3]-.0756)<.001,JSON.stringify(portrait))
      await shot('portrait')
      // Only the explicit gallery command may enlarge the photograph.
      // Pausing here must leave the same world camera on return.
      if(process.env.GALLERY){
        if(phone)await click('.earth-pass button')
        else await pg.keyboard.press('b')
        await wait(()=>document.querySelector('.marble')&&r.frame.mode===9)
        const held=await pg.evaluate(()=>({time:flight.s.time,id:r.frame.params[136],opacity:r.frame.params[137],fov:r.frame.cam.fov}))
        assert.equal(held.id,11)
        assert.equal(held.opacity,1)
        await shot('original')
        const select=which=>click('.marble [data-mb="'+which+'"]')
        await select('in')
        await wait(fov=>r.frame.cam.fov<fov*.9,held.fov)
        await select('scan')
        await wait(()=>{
          const img=document.querySelector('.earth-negative:not([hidden]) img')
          return img?.naturalWidth>0&&img.src.endsWith('/as11-36-5355.jpg')
        })
        await select('globe')
        // The other expedition is a deliberate choice in the viewer.
        // Neither its photograph nor the manual zoom can affect the flight.
        await select('17')
        await wait(()=>r.frame.params[136]===17&&r.frame.params[137]===1)
        assert.equal(await pg.evaluate(()=>flight.s.time),held.time)
        const comparison=await pg.evaluate(()=>r.frame.cam.fov)
        await select('in')
        await wait(fov=>r.frame.cam.fov<fov*.9,comparison)
        if(phone)await click('.marble [data-do="close"]')
        else await pg.keyboard.press('Escape')
        await wait(()=>!document.querySelector('.marble')&&r.frame.mode===7)
        assert(await pg.evaluate(t=>{
          const f=r.frame,c=f.cam
          const lens=Math.tan(c.fov*Math.PI/360)*Math.min(c.aspect,1)
          return flight.s.time-t<10&&f.params[201]===11&&Math.abs(Math.tan(Math.asin(f.earthSize))/lens-.0756)<.001
        },held.time))
        console.log('Opened Apollo 11 photograph and resumed at',held.time)
      }
    }
    await wait(()=>document.querySelector('.flight-chart')&&world.mode===0)
    await pg.waitForTimeout(1350)
    await shot(phase+'-pull')
    await wait(()=>r.frame.cam.eye.length()>3e8&&document.querySelector('.travelled')?.getAttribute('d')?.length>100)
    await pg.waitForTimeout(1550)
    await shot(phase+'-chart')
    if(earth)await wait(end=>flight.s.time>=end,chartEnd)
    const view=await pg.evaluate(()=>{
      const f=r.frame,c=f.cam
      return {range:c.eye.length(),disk:f.earthSize,moon:f.moonSize,
        line:document.querySelector('.travelled').getAttribute('d'),
        marker:document.querySelector('.pointer').getAttribute('transform')}
    })
    assert(view.range>3e8&&view.disk<.026&&view.moon<.008)
    assert(view.line.endsWith(view.marker.slice(10,-1)),view.marker)
    await wait(()=>r.frame.cam.eye.length()<10000)
    if(earth){
      const {disc,cleared}=await pg.evaluate(()=>window.coastTrace)
      writeFileSync(dir+'/'+prefix+'disc.json',JSON.stringify(disc))
      checkDeparture(disc,cleared)
    }
    await shot(phase+'-return')
    await wait(p=>flight.s.phase!==p,phase)
    assert.equal(await pg.evaluate(()=>flight.s.phase),earth?'loi':'service')
    assert.equal(await pg.evaluate(()=>flight.s.failure),'')
  }
  console.log(await pg.evaluate(()=>document.documentElement.dataset.bundle),wide?'ultrawide departure passed':'offline departure windows, chart, portrait and both arrivals passed')
  assert.deepEqual(issues,[])
} finally{
  if(issues.length)console.log(issues)
  await browser.close()
}
