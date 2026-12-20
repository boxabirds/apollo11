// Exercise the live WebGPU bindings across a graphics switch and staging.
// Slow the frame callbacks to make the Adaptive decision deterministic even on fast GPUs.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {directStart} from './flight-start.mjs'

const browser=await chromium.launch({channel:'chrome',headless:true})
try{
  const page=await browser.newPage({viewport:{width:1100,height:700}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(['warning','error'].includes(m.type()))errors.push(m.text())})
  await directStart(page,{quality:'auto'})
  await page.addInitScript(()=>{
    const frame=requestAnimationFrame.bind(window)
    window.requestAnimationFrame=fn=>window.flight?.s.phase==='count'?
      frame(()=>frame(()=>frame(fn))):frame(fn)
  })
  await page.goto(new URL('?diagnostics&chapter=ready',process.argv[2]??'http://127.0.0.1:4197/').href)
  await page.waitForFunction(()=>window.r?.ready,null,{timeout:90000})
  await page.click('.launch')
  await page.waitForFunction(()=>window.flight?.s.phase==='ready')
  await page.evaluate(()=>{window.fullSky=r.weather.map;flight.act()})
  const width=async n=>{
    await page.waitForFunction(w=>r.weather.map.width===w,n,{timeout:12000})
    const data=await page.evaluate(async()=>{
      await r.device.queue.onSubmittedWorkDone()
      return [flight.s.phase,r.weather.map.width,r.weather.map.height,r.weather.map===fullSky]
    })
    console.log(data)
    assert.deepEqual(data.slice(1),n===704?[704,432,true]:[416,256,false])
  }
  await width(416)
  await page.keyboard.press(',')
  await page.selectOption('#quality','high')
  await width(704)
  await page.selectOption('#quality','auto')
  await page.click('.dialog-actions [data-do=close]')
  await width(416)
  await page.waitForFunction(()=>flight.s.phase==='sii',null,{timeout:90000})
  await width(704)
  assert.deepEqual(errors,[])
}finally{await browser.close()}
