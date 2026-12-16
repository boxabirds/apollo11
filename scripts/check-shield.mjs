// Packaged site only. Run node scripts/check-shield.mjs http://localhost:4196/
import {chromium} from 'playwright'
import {directStart} from './flight-start.mjs'
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
const url=new URL('?chapter=arm&diagnostics',process.argv[2]||'http://127.0.0.1:4196/')
const out=process.env.CHECK_DIR||'artifacts/checks'
mkdirSync(out,{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true})
async function test(phone){
  const name=phone?'mobile':'desktop'
  const ctx=await browser.newContext({viewport:phone?{width:390,height:844}:{width:1440,height:900},
    hasTouch:phone,isMobile:phone,reducedMotion:'reduce'})
  const page=await ctx.newPage()
  const errors=[]
  page.on('pageerror',e=>errors.push(String(e)))
  page.on('console',m=>{if(['warning','error'].includes(m.type()))errors.push(m.text())})
  const wait=fn=>page.waitForFunction(fn,undefined,{timeout:60000})
  const ready=()=>wait(()=>window.r?.ready&&document.documentElement.dataset.offline==='ready'&&!!navigator.serviceWorker.controller)
  const tap=sel=>phone?page.tap(sel):page.click(sel)
  const next=()=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
  const shot=async id=>{
    await next()
    await page.screenshot({path:out+'/shield-'+name+'-'+id+'.jpg',quality:92})
  }
  try{
    await directStart(page)
    await page.goto(url.href)
    await ready()
    await ctx.setOffline(true)
    const res=await page.reload()
    assert(res?.fromServiceWorker(),'missing offline app')
    await ready()
    await tap('[data-do="start"]')
    await wait(()=>!!window.flight&&!!window.world)
    const seek=async time=>{
      await tap('#clock')
      const field=page.locator('#time-get')
      await field.fill(time)
      await field.press('Enter')
      await wait(()=>document.querySelector('.time-arrival')&&flight.s.phase==='entry')
      // Use real time to hold a reproducible heat pulse through the input.
      await page.evaluate(()=>{flight.rate=1})
      await tap('.time-arrival [data-do="close"]')
      if(phone)await tap('[data-do=learn]')
      else await page.keyboard.press('k')
      await page.waitForSelector('.study h2')
      await next()
    }
    await seek('195:04:18.7')
    const frame=await page.evaluate(()=>{
      const f=r.frame,h=flight.s.heat,idx=f.names.indexOf('recovered')
      if(idx<0)return null
      const at=f.instances[24*idx+20]
      return {mode:world.mode,tag:f.instances[24*idx+21],columns:Array.from(f.fabrics.slice(at,at+20)),
        time:h.elapsed,wind:h.layers[0],lee:h.profile.lee.layers[0],peak:h.peakTemp}
    })
    console.log(name,frame)
    assert(frame&&frame.tag===-1&&frame.mode===0)
    assert(frame.wind>frame.lee+500&&frame.peak>2700&&frame.wind<=frame.peak)
    const c=frame.columns
    assert(c.every(Number.isFinite))
    // CPU sends greyscale emissivity times CIE-integrated RGB.
    assert(c[4]>c[0]&&c[0]>c[8]&&c[4]>c[16])
    await tap('[data-guide=camera]')
    await wait(()=>world.mode===1)
    await shot('chase')
    async function scan(){
      return page.evaluate(async()=>{
        const seen=new Set()
        for(const [x,y] of [[.5,.5],[.55,.5],[.44,.53],[.51,.43],[.5,.61],[.61,.48],[.35,.52],[.65,.5],[.5,.36],[.56,.67]]){
          const q=await study.inspect(x,y)
          if(!q)continue
          seen.add(q.slug)
          if(q.slug==='heat-shield')return {x,y,slug:q.slug,seen:[...seen]}
        }
        return {seen:[...seen]}
      })
    }
    let hit=await scan()
    console.log(name,'peak picker',hit)
    if(!hit.slug){
      // The hot bow shock is separately selectable and may cover the
      // entire face. Rotate to a cooling view after the luminous pass.
      await tap('[data-guide=close]')
      await seek('195:07:16.7')
      await tap('[data-guide=camera]')
      await wait(()=>world.mode===1)
      await page.evaluate(()=>{world.yaw=.87;world.pitch=-.25})
      await next()
      hit=await scan()
      console.log(name,'cooling picker',hit)
    }
    assert.equal(hit.slug,'heat-shield')
    const box=await page.locator('#viewport').boundingBox()
    const x=box.x+hit.x*box.width,y=box.y+hit.y*box.height
    if(phone)await page.touchscreen.tap(x,y)
    else await page.mouse.click(x,y)
    await wait(()=>study.slug==='heat-shield')
    await tap('[data-guide=technical]')
    await page.waitForSelector('.study .katex')
    await page.locator('.study-data').scrollIntoViewIfNeeded()
    await next()
    const rows=async()=>page.locator('.study-data button').allTextContents()
    const heat=await rows()
    assert(heat[1].includes('Leeward face')&&heat[3].includes('MJ/m²'))
    await shot('shield')
    await tap('.study [data-topic="avcoat"]')
    await wait(()=>study.slug==='avcoat')
    assert((await rows()).some(row=>row.includes('Shoulder loss')))
    assert.equal(await page.locator('.katex-error').count(),0)
    await page.locator('.study-data').scrollIntoViewIfNeeded()
    await shot('avcoat')
    await tap('[data-guide=camera]')
    await wait(()=>world.mode===2&&!!r.frame.outside)
    await next()
    const inside=await page.evaluate(async()=>{
      const hits=[]
      for(const [x,y] of [[.5,.5],[.6,.7],[.3,.6],[.9,.25]])hits.push((await study.inspect(x,y))?.slug)
      return {hits,time:flight.s.heat.elapsed}
    })
    assert(inside.hits.filter(Boolean).length>=3)
    await shot('onboard')
    await tap('[data-guide=close]')
    await wait(()=>!document.querySelector('.study'))
    await tap('[data-do=view]')
    await tap('[data-do=view]')
    await wait(()=>world.mode===2&&!!r.frame.outside)
    await shot('windows')
    console.log(name,heat,inside)
    assert.deepEqual(errors,[])
  }catch(e){
    await shot('failure').catch(()=>{})
    console.error(name,errors,await page.evaluate(()=>[window.flight?.s.phase,window.study?.slug,document.body.innerText.slice(0,200)]))
    throw e
  }finally{await ctx.close()}
}
try{
  await test(false)
  await test(true)
}finally{await browser.close()}
