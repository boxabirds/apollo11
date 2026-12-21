// PORT=4197 node --import tsx scripts/check-crew-walk.mjs
// Keep the 60 Hz simulation, pausing it for camera and menu comparisons.
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
import {isDeepStrictEqual} from 'node:util'
import {chromium} from 'playwright'
import {directStart} from './flight-start.mjs'
import {job} from '../src/flight/jobs.ts'
import {view} from '../src/flight/crewViews.ts'

const env=process.env,out=env.CHECK_DIR||'artifacts/walkers'
mkdirSync(out,{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true})
const url='http://127.0.0.1:'+(env.PORT||4197)+'/?diagnostics&eva=inspection'
async function check(touch){
  const viewport=touch?{width:390,height:844}:{width:1224,height:756}
  const ctx=await browser.newContext({viewport,hasTouch:touch})
  const page=await ctx.newPage(),issues=[]
  page.setDefaultTimeout(24000)
  page.on('console',m=>{if(['warning','error'].includes(m.type()))issues.push(m.text())})
  page.on('pageerror',e=>issues.push(String(e)))
  const click=sel=>touch?page.locator(sel).tap():page.locator(sel).click()
  const wait=(fn,arg)=>page.waitForFunction(fn,arg)
  const ready=id=>wait(n=>world.mode===n&&world.moonMove.progress===1,id)
  const snap=async name=>{
    const state=await page.evaluate(()=>{
      const a=flight.s.astronaut
      return [world.mode,world.views.group,a.work,+a.workAt.toFixed(2),a.pilotWalk?.active,
        ...[a.x,a.z,a.partnerX,a.partnerZ].map(n=>+n.toFixed(2)),document.querySelector('#control-label')?.textContent]
    })
    console.log(name,JSON.stringify(state))
    await page.screenshot({path:out+'/'+(touch?'phone-':'desk-')+name+'.jpg',type:'jpeg',quality:88})
  }
  const open=async()=>{
    if(touch)await click('#cuff-picker')
    else await page.keyboard.press('Shift+t')
    await wait(()=>document.querySelector('#cuff-panel').matches(':popover-open'))
  }
  const viewOf=async id=>{
    await click('#crew-picker')
    await click('[data-do="crew-view:'+id+'"]')
    await ready(id)
  }
  const feet=()=>page.evaluate(()=>{
    const a=flight.s.astronaut
    return [a.x,a.z,a.partnerX,a.partnerZ,a.prints.length,a.work,a.workAt,flight.s.time]
  })
  const take=async who=>{
    const before=await feet()
    assert.equal(await page.locator('#walker').getAttribute('data-do'),'walker:'+who)
    await click('#walker')
    await wait(()=>!document.querySelector('#cuff-panel').matches(':popover-open'))
    assert.deepEqual(await feet(),before,'taking a suit moved the crew')
  }
  try{
    await directStart(page)
    await page.goto(url)
    await page.waitForFunction(()=>window.r?.ready&&document.documentElement.dataset.offline==='ready',null,{timeout:90000})
    await ctx.setOffline(true)
    await click('[data-do=start]')
    await wait(()=>window.flight?.s.phase==='eva')
    console.log('bundle',await page.evaluate(()=>document.documentElement.dataset.bundle))
    await page.evaluate(id=>{
      const m=flight,s=m.s,a=s.astronaut
      const advance=m.advance.bind(m)
      m.advance=(dt,input)=>{
        if(window.ticks>0&&(window.driving||input.x||input.jump)){
          if(input.x)window.sideStep=structuredClone(input)
          window.driving=true
          advance(Math.min(dt,window.ticks/60),input)
          window.ticks-=dt*60
        }
      }
      for(let i=0;i<60*120;i++){
        if(a.work===id&&a.workAt>=17.3)return
        if(s.hold||!a.move&&!a.work&&i%30===0)m.act()
        m.step(1/60)
      }
      throw new Error('could not reach camera exchange')
    },job.inspection)
    await viewOf(view.commanderHelmet)
    await open()
    await snap('request')
    await take('pilot')
    await ready(view.pilotHelmet)
    assert.equal(await page.evaluate(()=>flight.s.astronaut.pilotWalk?.active),false)
    await snap('finishing')
    await page.evaluate(id=>{
      const m=flight,s=m.s,a=s.astronaut
      for(let i=0;i<60*240;i++){
        if(a.done===id&&a.pilotWalk?.active)return
        if(s.hold)m.act()
        m.step(1/60)
      }
      throw new Error('did not give the pilot control')
    },job.inspection)
    await wait(()=>/control the pilot/i.test(document.querySelector('#control-label').textContent))
    await viewOf(view.commanderHelmet)
    await open()
    assert.equal(await page.locator('#cuff-panel .flown').getAttribute('data-role'),'pilot')
    assert(await page.evaluate(()=>flight.s.astronaut.pilotWalk?.active))
    await snap('independent')
    await take('commander')
    await ready(view.commanderHelmet)
    assert.equal(await page.evaluate(()=>flight.s.astronaut.pilotWalk),undefined)
    await viewOf(view.together)
    await open()
    await take('pilot')
    await ready(view.together)
    const initial=await feet()
    await page.evaluate(()=>{window.ticks=32;window.driving=false})
    if(touch){
      const session=await ctx.newCDPSession(page)
      const b=await page.locator('button[data-control="q"]').boundingBox()
      assert(b)
      await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:b.x+b.width/2,y:b.y+b.height/2}]})
      await wait(()=>window.ticks<=0)
      await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
      await session.detach()
    }else{
      await page.keyboard.down('q')
      await wait(()=>window.ticks<=0)
      await page.keyboard.up('q')
    }
    const next=await feet()
    assert(Math.hypot(next[2]-initial[2],next[3]-initial[3])>.04)
    await snap('side-step')
    await page.evaluate(()=>{window.ticks=45;window.driving=false})
    if(touch)await click('button[data-control="j"]')
    else await page.keyboard.press('Space')
    await wait(()=>window.ticks<=0)
    assert(await page.evaluate(()=>flight.s.astronaut.partnerJump?.h>.06&&!flight.s.astronaut.h),'pilot hops, commander walks')
    await snap('hop')
    const step=await page.evaluate(()=>window.sideStep)
    const pause=()=>touch?click('[data-do=play]'):page.keyboard.press('p')
    await pause()
    await wait(()=>document.getElementById('app').classList.contains('frozen'))
    const stamp=()=>page.evaluate(()=>JSON.parse(JSON.stringify(flight.s.astronaut)))
    const saved=await stamp()
    assert(saved.partnerJump.h>.06)
    const response=await page.reload()
    assert(response?.fromServiceWorker(),'offline reload missed cache')
    await page.waitForFunction(()=>window.r?.ready&&document.documentElement.dataset.offline==='ready',null,{timeout:90000})
    await click('[data-do=resume]')
    await wait(()=>window.flight?.s.phase==='eva'&&document.getElementById('app').classList.contains('frozen'))
    const resumed=await stamp()
    for(const key of new Set([...Object.keys(saved),...Object.keys(resumed)]))
      assert(isDeepStrictEqual(resumed[key],saved[key]),'resume changed '+key)
    await ready(view.together)
    await open()
    await snap('resumed')
    assert.equal(await page.locator('#cuff-panel .flown').getAttribute('data-role',{timeout:1200}),'pilot')
    assert(await page.locator('#walker').isDisabled())
    await page.keyboard.press('Escape')
    await page.evaluate(step=>{flight.advance=()=>{};window.sideStep=step},step)
    await pause()
    await wait(()=>!document.getElementById('app').classList.contains('frozen'))
    await page.evaluate(()=>{
      const m=flight,a=m.s.astronaut
      for(let i=0;i<3000&&(!i||a.partnerJump||a.move);i++)m.step(1/60)
      // The bay observer stops just three metres from the last pass.
      // Continue the same sidestep clear of him, then let the suit coast.
      for(let i=0;i<1500&&Math.hypot(a.x-a.partnerX,a.z-a.partnerZ)<8;i++)m.step(1/60,window.sideStep)
      for(let i=0;i<60;i++)m.step(1/60)
      if(Math.hypot(a.x-a.partnerX,a.z-a.partnerZ)<7)throw new Error('could not separate')
    })
    await ready(view.pilot)
    await open()
    assert(await page.locator('#walker').isDisabled())
    assert.match(await page.locator('#walker-state').innerText(),/within/)
    await snap('separated')
    await page.keyboard.press('Escape')
    await wait(()=>!document.querySelector('#cuff-panel').matches(':popover-open'))
    await snap('follow')
    if(touch)await click('#act')
    else await page.keyboard.press('Enter')
    await wait(()=>!flight.s.astronaut.pilotWalk?.active)
    await page.evaluate(id=>{
      const m=flight,s=m.s,a=s.astronaut
      for(let i=0;i<60*130;i++){
        if(a.work===id&&!a.staging)return
        if(!a.move&&!a.work&&i%30===0)m.act()
        m.step(1/60)
      }
      throw new Error('pilot did not rejoin at the bay')
    },job.fetch)
    await ready(view.together)
    await snap('rejoined')
    assert.deepEqual(issues,[])
    console.log('passed',viewport)
  }catch(e){
    console.log('issues',issues.slice(0,5))
    await snap('failure').catch(()=>{})
    throw e
  }finally{await ctx.close()}
}
try{
  if(!env.TOUCH)await check(false)
  if(!env.DESK)await check(true)
}finally{await browser.close()}
