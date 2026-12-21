// Check the camera controls in a disposable, offline WebGPU page.
// PORT=4197 node --import tsx scripts/check-crew-views.mjs
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
import {chromium} from 'playwright'
import {directStart} from './flight-start.mjs'
import {job} from '../src/flight/jobs.ts'
import {helmetView,view} from '../src/flight/crewViews.ts'

const env=process.env,touch=!!env.TOUCH,out=env.CHECK_DIR||'artifacts/views'
mkdirSync(out,{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true})
const viewport=touch?{width:390,height:844}:{width:1224,height:756}
const ctx=await browser.newContext({viewport,hasTouch:touch})
const page=await ctx.newPage(),issues=[]
page.setDefaultTimeout(20000)
page.on('console',m=>{if(['warning','error'].includes(m.type()))issues.push(m.text())})
page.on('pageerror',m=>issues.push(String(m)))
const wait=(fn,arg)=>page.waitForFunction(fn,arg,{timeout:30000})
const click=selector=>touch?page.locator(selector).tap():page.locator(selector).click()
const ready=mode=>wait(id=>world.mode===id&&world.moonMove.progress===1,mode)
async function snap(name){
  const state=await page.evaluate(()=>{
    const a=flight.s.astronaut,c=r.frame.cam
    return [world.views.group,world.mode,a.work,+a.workAt.toFixed(2),+a.carryTime.toFixed(2),
      c.eye.toArray().map(n=>+n.toFixed(2)),c.target.toArray().map(n=>+n.toFixed(2))]
  })
  const visor=await page.evaluate(()=>{
    const f=r.frame
    if(!f.visor)return null
    const local=f.cam.eye.clone().applyMatrix4(f.visor.clone().invert())
    return local.toArray().map(k=>+k.toFixed(4))
  })
  if(helmetView(state[1])){
    assert(visor&&Math.abs(visor[0])<.04&&visor[1]>.12&&visor[1]<.22&&visor[2]>.001&&visor[2]<.15,name+' eye '+visor)
  }else assert.equal(visor,null,'visor outside helmet at '+name)
  console.log(name,JSON.stringify(state))
  await page.screenshot({path:out+'/'+name+'.jpg',type:'jpeg',quality:88})
}
async function advance(id,t,carry=0){
  await page.evaluate(({id,t,carry})=>{
    const m=flight,s=m.s,a=s.astronaut
    // Freeze mission input between samples. Camera and HUD use wall time.
    m.advance=()=>{}
    for(let i=0;i<60000;i++){
      if(carry?a.done===id&&a.carryTime>=carry:a.work===id&&!a.staging&&a.workAt>=t)return
      if(s.failure||a.done>id)break
      if(s.hold||!a.move&&!a.work&&i%15===0&&a.done!==id)m.act()
      m.step(1/60)
    }
    throw new Error('Could not reach '+[id,t,carry]+' at '+[a.work,a.workAt,a.done,a.carryTime,s.failure])
  },{id,t,carry})
}
async function choose(id,name){
  await click('#crew-picker')
  await click('[data-do="crew-view:'+id+'"]')
  await ready(id)
  await snap(name)
}
async function cycle(id,name){
  if(touch)await click('[data-do="view"]')
  else await page.keyboard.press('c')
  await ready(id)
  await snap(name)
}
try{
  await directStart(page)
  await page.goto('http://127.0.0.1:'+(env.PORT||4197)+'/?diagnostics&eva=inspection')
  await page.waitForFunction(()=>window.r?.ready&&document.documentElement.dataset.offline==='ready',null,{timeout:90000})
  await ctx.setOffline(true)
  await click('button[data-do="start"]')
  await wait(()=>window.flight?.s.phase==='eva')
  console.log('bundle',await page.evaluate(()=>document.documentElement.dataset.bundle))
  await advance(job.inspection,19.1)
  await wait(()=>world.views.group==='together'&&!document.querySelector('#crew-picker').hidden)
  const stamp=()=>page.evaluate(()=>JSON.stringify(flight.s.astronaut))
  const before=await stamp()
  await click('#crew-picker')
  await snap('choices')
  const options=()=>page.locator('#crew-views button').evaluateAll(nodes=>nodes.map(n=>Number(n.dataset.do.split(':')[1])))
  assert.deepEqual(await options(),[0,1,2,4,3])
  await page.keyboard.press('Escape')
  await wait(()=>!document.querySelector('#crew-views').matches(':popover-open'))
  await cycle(view.together,'both')
  await cycle(view.commanderHelmet,'commander')
  await cycle(view.pilotHelmet,'pilot')
  await cycle(view.tv,'television')
  await cycle(view.director,'director')
  assert.equal(await stamp(),before,'camera changed crew state')
  const interval=async n=>{
    await click('#crew-picker')
    await page.selectOption('#director-interval',String(n))
    await wait(value=>world.mode===0&&world.crewDirector.delay===value&&!document.querySelector('#crew-views').matches(':popover-open'),n)
  }
  const frame=id=>wait(n=>world.mode===0&&world.fieldView===n&&world.moonMove.progress===1,id)
  assert.equal(await page.evaluate(()=>world.crewDirector.delay),0)
  // The camera is between gloves. Enabling automatic framing must
  // leave it there until the exchange ends.
  await interval(30)
  await frame(view.director)
  assert.equal(await stamp(),before)
  await advance(job.inspection,24.1)
  await frame(view.together)
  await snap('automatic-pair')
  await advance(job.inspection,35.6)
  await frame(view.together)
  await advance(job.fetch,21.8)
  await frame(view.pilot)
  await snap('automatic-pilot')
  await page.keyboard.press('v')
  await ready(view.pilotHelmet)
  await page.keyboard.press('v')
  await frame(view.pilot)
  await interval(20)
  await frame(view.pilot)
  await advance(job.fetch,23.302)
  await choose(view.pilotHelmet,'pilot-at-bay')
  await advance(job.fetch,0,21)
  await wait(()=>world.views.group==='apart')
  const pause=()=>touch?click('[data-do="play"]'):page.keyboard.press('p')
  await pause()
  await wait(()=>document.getElementById('app').classList.contains('frozen'))
  const still=await stamp(),clock=await page.evaluate(()=>r.frame.clock)
  await click('#crew-picker')
  await snap('apart')
  assert.deepEqual(await options(),[0,5,6,2,4,3])
  await click('[data-do="crew-view:5"]')
  await ready(view.commander);await snap('follow-commander')
  await cycle(view.pilot,'follow-pilot')
  await page.keyboard.press('v');await ready(view.pilotHelmet);await snap('pilot-carry')
  await page.keyboard.press('v');await ready(view.pilot)
  assert.equal(await stamp(),still,'switching paused views moved the astronauts')
  assert.equal(await page.evaluate(()=>r.frame.clock),clock,'camera advanced the paused scene')
  await pause()
  await wait(()=>!document.getElementById('app').classList.contains('frozen'))
  await advance(job.reflector,4.557)
  await ready(view.together);await snap('rejoined')
  assert.equal(await page.evaluate(()=>world.crewDirector.delay),20)
  await interval(0)
  await frame(view.director)
  await choose(view.commanderHelmet,'commander-deploy')
  await page.keyboard.press('c');await page.keyboard.press('c');await page.keyboard.press('c')
  await ready(view.director)
  assert.deepEqual(issues,[])
  console.log('passed',viewport)
}catch(error){
  await snap('failure').catch(()=>{})
  console.log('issues',issues.slice(0,5))
  throw error
}finally{await browser.close()}
