// The player takes the pilot in the middle of the bulk sample, on one clock:
// real time while he has him, the commander works on, Houston waits.
//   node scripts/check-clock-takeover.mjs http://127.0.0.1:4298/ [folder]
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {directStart} from './flight-start.mjs'
const [base='http://127.0.0.1:4197/',out]=process.argv.slice(2),hour=396000 // 110:00:00 GET
const b=await chromium.launch({channel:'chrome',headless:true}),p=await b.newPage({viewport:{width:1280,height:800}}),issues=[]
p.setDefaultTimeout(20000);p.on('pageerror',e=>issues.push(String(e)))
const until=t=>p.evaluate(async t=>{for(let i=0;flight.s.time<t;i++){flight.step(1/60);if(flight.s.hold)flight.act();if(i%400===0)await new Promise(requestAnimationFrame)}},hour+t)
const state=async name=>{
  const q=await p.evaluate(()=>{const s=flight.s,a=s.astronaut;return {get:Math.round(s.time-396000),rate:flight.speedFactor,pilot:!!a.pilotWalk?.active,lag:Math.round(a.lag),x:a.partnerX,z:a.partnerZ,stage:a.mobility?.stage,text:document.body.innerText}})
  if(out)await p.screenshot({path:out+'/take-'+name+'.jpg',type:'jpeg',quality:82})
  const {text,...rest}=q;console.log(name,JSON.stringify(rest));return q
}
const walker=async who=>{
  await p.keyboard.press('Shift+t');await p.waitForFunction(()=>document.querySelector('#cuff-panel').matches(':popover-open'))
  assert.equal(await p.locator('#walker').getAttribute('data-do'),'walker:'+who);await p.locator('#walker').click()
}
try{
  await directStart(p)
  await p.goto(new URL('?diagnostics&eva=bulk&clock=1',base).href)
  await p.waitForFunction(()=>window.r?.ready,null,{timeout:45000})
  await p.locator('[data-do=start]').click();await p.waitForFunction(()=>window.flight?.s.phase==='eva')
  await p.evaluate(()=>{if(!flight.s.astronaut.work)flight.act()})
  await until(13*60+50)
  await walker('pilot');await p.waitForFunction(()=>flight.s.astronaut.pilotWalk?.active)
  const before=await state('taken');assert.equal(before.rate,1)
  await p.keyboard.down('w');await p.waitForTimeout(4000);await p.keyboard.up('w')
  const walked=await state('walked');assert(Math.hypot(walked.x-before.x,walked.z-before.z)>1,'he walks where he is sent')
  await until(17*60);await p.waitForTimeout(700);assert.equal(await p.evaluate(()=>flight.s.log.some(e=>e.line==="president")),false,"the President waits too")
  const waiting=await state('waiting');assert.equal(waiting.stage,'trial');assert(waiting.lag>30);assert.match(waiting.text,/they will wait/)
  await walker('commander');await p.waitForTimeout(500)
  await p.waitForFunction(()=>flight.s.astronaut.mobility?.stage==='call')
  await state('back');assert.deepEqual(issues,[])
  console.log('takeover checks passed')
}catch(e){await state('failed');throw e}finally{await b.close()}
