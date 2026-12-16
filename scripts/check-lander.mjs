import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {directStart} from './flight-start.mjs'
import {mkdirSync} from 'node:fs'
const browser=await chromium.launch({channel:'chrome',headless:true})
const ctx=await browser.newContext({viewport:{width:1536,height:942}})
const page=await ctx.newPage()
const issues=[]
page.on('console',m=>{if(['warning','error'].includes(m.type()))issues.push(m.text())})
page.on('pageerror',e=>issues.push(String(e)))
const click=id=>page.locator('button[data-do="'+id+'"]').first().click({timeout:6000})
const wait=(fn,x,t=25000)=>page.waitForFunction(fn,x,{timeout:t})
const ready=()=>wait(()=>window.r?.ready&&document.documentElement.dataset.offline==='ready')
mkdirSync('artifacts/checks',{recursive:true})
async function shot(name,dt=140){
  await page.waitForTimeout(dt)
  assert(await page.evaluate(()=>world.mode===2&&r.frame.params[127]===2&&!flight.s.failure))
  await page.screenshot({path:'artifacts/checks/'+name+'.png'})
  console.log(name,await page.evaluate(()=>[flight.s.phase,+flight.s.time.toFixed(1),+r.frame.params[126].toFixed(1)]))
}
async function rate(speed){await click('rate');await click('speed:'+speed)}
async function drag(x,y){
  await page.mouse.move(680,433);await page.mouse.down()
  await page.mouse.move(680+x,433+y,{steps:9})
  await page.mouse.up()
}
try{
  await directStart(page)
  await page.goto('http://127.0.0.1:4196/?diagnostics')
  await ready();await ctx.setOffline(true);await page.reload();await ready()
  console.log('Offline',await page.evaluate(()=>document.documentElement.dataset.bundle))
  await click('chapters');await click('chapter:pdi');await click('start')
  await wait(()=>window.flight?.s.phase==='pdi')
  await click('view');await click('view')
  await shot('eagle-window',960)
  await drag(267,45);await shot('eagle-pilot')
  await drag(-144,1)
  await page.mouse.wheel(0,-616);await shot('eagle-panel')
  await page.mouse.dblclick(684,437)
  await click('act');await wait(()=>flight.s.phase==='brake')
  await rate(50)
  await wait(()=>flight.s.age>=226)
  await rate(1)
  await shot('eagle-roll')
  await click('skip')
  await wait(()=>flight.s.phase==='approach')
  await rate(10)
  await wait(()=>flight.s.age>77)
  await shot('eagle-approach')
  await click('skip');await wait(()=>flight.s.phase==='final'&&flight.s.hold)
  await shot('eagle-handover',878)
  await click('act');await rate(10)
  await wait(()=>flight.s.descent.h<1.53,undefined,59000)
  await shot('eagle-contact',0)
  await wait(()=>flight.s.phase==='landed')
  await shot('eagle-still',664)
  await click('act')
  await wait(()=>flight.s.phase==='eva'&&world.mode===0)
  assert.deepEqual(issues,[])
  console.log('Offline cockpit through landing. No warnings')
}finally{
  if(issues.length)console.error(issues)
  await browser.close()
}
