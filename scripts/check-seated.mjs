// Board normally, then take the exterior camera before the hatch closes.
// Medium waits at the fuel-cell check, so the count cannot mask a camera reset.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {directStart} from './flight-start.mjs'

const browser=await chromium.launch({channel:'chrome',headless:true})
try{
  const page=await browser.newPage({viewport:{width:960,height:600}})
  const wait=fn=>page.waitForFunction(fn,null,{timeout:90000})
  const key=k=>page.keyboard.press(k)
  await directStart(page,{level:'medium'})
  await page.goto(new URL('?diagnostics&chapter=arm',process.argv[2]??'http://127.0.0.1:4197/').href)
  await wait(()=>window.r?.ready)
  await page.click('.launch')
  await wait(()=>window.flight?.s.phase==='arm')
  await key('Enter')
  await wait(()=>flight.s.armPosition>1)
  await key('Space')
  const stopped=await page.evaluate(()=>flight.s.armPosition)
  await page.waitForTimeout(400)
  assert.equal(await page.evaluate(()=>flight.s.armPosition),stopped)
  await key('Tab')
  await page.waitForSelector('.bare-hint')
  await key('Tab')
  await key('Space')
  await page.waitForFunction(x=>flight.s.armPosition>x,stopped,{timeout:5000})
  await wait(()=>flight.s.phase==='hatch'&&!flight.boarding)
  await key('c')
  await wait(()=>world.mode===1&&world.windows.port==='forward')
  await wait(()=>world.windows.progress==null)
  await wait(()=>flight.s.phase==='ready')
  assert.equal(await page.evaluate(()=>world.mode),1,'Closing the hatch must preserve the selected exterior camera')
  await key('c')
  await wait(()=>world.mode===2&&world.windows.port==='forward')
  await wait(()=>world.windows.progress==null)
  await key('c')
  await wait(()=>world.mode===0&&world.windows.port==='forward')
  await wait(()=>world.windows.progress==null)
  console.log('Seated camera cycle, pause and controls hint passed')
}finally{await browser.close()}
