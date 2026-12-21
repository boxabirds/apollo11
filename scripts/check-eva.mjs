// Exercise the normal chapter picker, HUD, input stack and all thirteen
// operations. Defaults to the offline bundle. For a local Vite preview use
// LIVE=1 PORT=5173. FAST=1 integrates extra fixed steps between browser
// frames. SCIENCE_ONLY=1 starts at the bay,
// CLOSEOUT_ONLY=1 at the core tubes and TOUCH=1 uses phone controls.
import assert from 'node:assert/strict'
import {padAt,testAt} from '../src/flight/firstStep.ts'
import {job,earlyMass,rockMass,coreMass,closeAt,inspectAt} from '../src/flight/fieldwork.ts'
import {deployStops,unloadStops} from '../src/flight/science.ts'
import {photoOnWayBack,trip} from '../src/flight/crater.ts'
import {bulkMass} from '../src/flight/bulk.ts'
import {pilotPorch,magazineOff,secondLift,secondPorch,sealedAt} from '../src/flight/closeout.ts'
import {chromium} from 'playwright'
import {directStart} from './flight-start.mjs'
import {mkdirSync} from 'node:fs'

const env=process.env,phone=!!env.TOUCH,science=!!env.SCIENCE_ONLY
const inspection=!!env.INSPECTION_ONLY,closeout=!!env.CLOSEOUT_ONLY
const output=env.CHECK_DIR||'artifacts/checks'
mkdirSync(output,{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true})
const viewport=phone?{width:412,height:892}:{width:1512,height:924}
const ctx=await browser.newContext({viewport,hasTouch:phone})
const page=await ctx.newPage()
const issues=[]
page.on('console',m=>{if(['warning','error'].includes(m.type()))issues.push(m.text())})
// A failed draw stops the animation loop. Report it at the failing
// frame instead of waiting up to nine minutes for the next prompt.
const pageFailure=new Promise((_,reject)=>page.on('pageerror',e=>{
  issues.push(String(e))
  reject(e)
}))
const press=async id=>{
  const el=page.locator('button[data-do="'+id+'"]').first()
  const timeout=id==='start'?30000:6000
  if(phone)await el.tap({timeout})
  else await el.click({timeout})
}
const wait=(fn,x,t=43000)=>page.waitForFunction(fn,x,{timeout:t})
const ready=()=>wait(live=>window.r?.ready&&(live||document.documentElement.dataset.offline==='ready'),!!env.LIVE,60000)
const action=async()=>{
  await wait(()=>{const b=document.querySelector('#act');return b&&!b.hidden&&!b.disabled})
  if(phone)await press('act')
  else await page.keyboard.press('Enter')
}
async function shot(name){
  await page.waitForTimeout(116)
  await page.screenshot({path:output+'/'+(phone?'phone-':'')+name+'.png'})
  console.log(name,await page.evaluate(()=>[flight.s.phase,flight.s.astronaut.work,+flight.s.astronaut.workAt.toFixed(2),world.mode]))
}
async function adjust(key){
  const field=key==='d'?'reflectorYaw':'laserSlope'
  const before=await page.evaluate(k=>flight.s.astronaut[k],field)
  const movement=()=>wait(([k,x])=>Math.abs(flight.s.astronaut[k]-x)>.001,[field,before],5000)
  if(phone){
    const session=await ctx.newCDPSession(page)
    const box=await page.locator('button[data-control="'+key+'"]').boundingBox()
    assert(box&&box.width>42&&box.height>34)
    const x=box.x+box.width/2,y=box.y+box.height/2
    await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]})
    await movement()
    await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
    await session.detach()
  }else{
    await page.keyboard.down(key)
    await movement()
    await page.keyboard.up(key)
  }
}
async function align(){
  await wait(()=>document.querySelector('#app').classList.contains('aligning'))
  const before=await page.evaluate(()=>[flight.s.astronaut.reflectorYaw,flight.s.astronaut.laserSlope,flight.s.time])
  await adjust('d')
  await adjust('w')
  const after=await page.evaluate(()=>[flight.s.astronaut.reflectorYaw,flight.s.astronaut.laserSlope,flight.s.time])
  assert(after[0]>before[0]&&after[1]<before[1]&&before[2]===after[2])
  await shot('solar-compass')
}
async function run(){
  await directStart(page)
  await page.goto('http://127.0.0.1:'+(env.PORT||4196)+'/?diagnostics')
  await ready()
  if(!env.LIVE){
    await ctx.setOffline(true);await page.reload();await ready()
    console.log('Offline',await page.evaluate(()=>document.documentElement.dataset.bundle))
  }
  await press('flags');await press('flag:gb')
  await press('chapters');await press(closeout?'field:cores':inspection?'field:inspection':science?'field:science':'chapter:landed');await press('start')
  if(closeout)await wait(id=>window.flight?.s.phase==='eva'&&flight.s.astronaut.done===id,job.reflector)
  else if(inspection)await wait(id=>window.flight?.s.phase==='eva'&&flight.s.astronaut.done===id,job.bulk)
  else if(science)await wait(id=>window.flight?.s.phase==='eva'&&flight.s.astronaut.done===id,job.inspection)
  else{
    // The crew fast-forwards the coast from touchdown. Wait for the
    // actual handover. An optional action can be hidden during the coast.
    await wait(()=>window.flight?.s.phase==='eva'||window.flight?.s.phase==='landed'&&
      !flight.s.order&&document.querySelector('#act')?.getClientRects().length,null,90000)
    if(await page.evaluate(()=>flight.s.phase==='landed'))await action()
    await wait(t=>flight.s.phase==='eva'&&flight.s.hold&&flight.s.astronaut.exitTime===t,padAt,90000)
    assert.equal(await page.evaluate(()=>flight.s.astronaut.prints.length),0)
    await shot('footpad')
    // The crew tests the rung. Only the first step itself needs input.
    await wait(t=>flight.s.astronaut.exitTime>=t,padAt+1.89)
    await shot('rung-check')
    await wait(t=>flight.s.hold&&flight.s.astronaut.exitTime===t,testAt)
    await action()
    await wait(()=>flight.s.astronaut.prints.length===1)
    await shot('step-down')
    await wait(()=>mixer.current?.line==='smallStep'||flight.s.log.some(m=>m.line==='smallStep'))
    await page.waitForTimeout(366)
    assert(await page.evaluate(()=>flight.s.astronaut.prints.length===1&&flight.s.astronaut.pilotAt<0))
    await shot('first-words')
    await wait(()=>flight.s.astronaut.ladder===1&&flight.s.astronaut.printAt>0&&flight.s.age-flight.s.astronaut.printAt>2.14)
    assert(await page.evaluate(()=>r.land.micro&&document.querySelector('#app').classList.contains('first-print')))
    await shot('first-print')
    await wait(()=>!!document.querySelector('.jump')&&flight.s.age-flight.s.astronaut.printAt>5.8)
    await shot('step-return')
    if(env.STEP_ONLY)return
    if(phone)await page.locator('button[data-control=j]').tap()
    else await page.keyboard.press('Space')
    await wait(()=>flight.s.astronaut.h>.31)
    await shot('lunar-hop')
    await wait(()=>!flight.s.astronaut.h)
    assert.equal(await page.evaluate(()=>flight.s.astronaut.jumps),1)
  }
  await page.evaluate(fast=>{
    const advance=flight.advance.bind(flight)
    flight.advance=(dt,controls)=>{
      const s=flight.s
      const stopped=()=>s.astronaut.work===window.gate?.id&&s.astronaut.workAt>=window.gate.t
      if(stopped())return
      advance(dt,controls)
      for(let i=0;fast&&i<24&&s.running&&s.phase==='eva'&&!s.hold&&!s.failure&&!stopped();i++)flight.step(1/60,controls)
    }
  },!!env.FAST)
  const trail=async(id,scenes)=>{
    for(const [t,name] of scenes){
      await page.evaluate(q=>window.gate=q,{id,t})
      await wait(t=>flight.s.astronaut.workAt>=t,t)
      await shot(name)
    }
    await page.evaluate(()=>delete window.gate)
  }
  const stops={
    [job.contingency]:['scoop','detach','pocket-open'],[job.station]:['solar-wind','flag-kit'],
    [job.flag]:['hinge','crossbar','staff'],
    [job.bulk]:['attach-scoop','first-cut','first-tip','last-cut','last-tip','seal-bulk'],
    [job.inspection]:['plaque-pass','sample-area','return-camera','take-gold','stereo','east-pass'],
    [job.fetch]:['science-bay','seismic-unload','laser-unload','manual-pin','carry-handles'],
    [job.reflector]:['boom','cover','tilt','handle','compass','antenna','solar-panels'],
    [job.coreA]:['tap-1','drive-1','recover-1'],[job.coreB]:['tap-2','drive-2','recover-2'],
    [job.basalt]:['tongs','sample'],[job.board]:['recover-film','lock-film']
  }
  assert.equal(stops[job.fetch].length,unloadStops.length)
  assert.equal(stops[job.reflector].length,deployStops.length)
  for(let id=closeout?job.coreA:inspection?job.inspection:science?job.fetch:job.contingency;id<=(inspection?job.inspection:science?job.reflector:job.board);id++){
    // A walk, a crew-initiated task at the player's feet and a user
    // decision all start differently. Act only while this step is offered.
    if(id===job.coreA&&!closeout){
      // The trip to Little West comes between numbered jobs. The crew
      // can start the panorama as we arrive. Never press Enter twice
      // across it or wait for a walk which already finished.
      let photographed=false
      for(let offered=0;offered<6;offered++){
        await wait(({id,pictures})=>{
          const a=flight.s.astronaut
          return a.work===id||a.trip===pictures||!a.work&&!a.move&&!a.h&&!a.dy&&document.querySelector('#act')?.getClientRects().length
        },{id,pictures:trip.pictures},90000)
        const [work,leg,label]=await page.evaluate(()=>[flight.s.astronaut.work,flight.s.astronaut.trip,document.querySelector('#act')?.textContent])
        console.log('Little West',work,leg,label)
        if(work===id)break
        if(leg===trip.pictures){
          await wait(()=>flight.s.astronaut.tripAt>2.7)
          await shot('little-west')
          photographed=true
          await wait(t=>flight.s.astronaut.trip===t,trip.back)
        }else await action()
      }
      assert(photographed,'expected the crater panorama at the nominal site')
      assert.equal(await page.evaluate(()=>flight.s.astronaut.gold?.frame),photoOnWayBack)
    }else{
      // Only travel and the flag position need an order. At a site
      // the crew can start during Playwright's stability checks. A late
      // second tap could answer the first question in the next task.
      const order=await page.waitForFunction(flag=>{
        const a=flight.s.astronaut,b=document.querySelector('#act')
        if(a.work||a.move)return 'underway'
        if(!a.work&&!a.h&&!a.dy&&b?.getClientRects().length&&!b.disabled){
          if(b.textContent.startsWith('Walk to '))return 'walk'
          if(flag)return 'place'
        }
      },id===job.flag,{timeout:90000})
      if(await order.jsonValue()==='walk')await action()
      if(id===job.flag){
        await wait(()=>!flight.s.astronaut.move&&document.querySelector('#act')?.getClientRects().length)
        await action()
      }
    }
    await wait(id=>flight.s.astronaut.work===id&&!flight.s.astronaut.staging,id)
    if(id===job.board){
      await trail(id,[[4,'pilot-boarding'],[pilotPorch+3.54,'pilot-ingress'],[magazineOff-.32,'equipment-conveyor']])
    }
    for(const name of stops[id]??[]){
      await wait(()=>flight.s.hold,undefined,id===job.bulk?540000:id===job.station?240000:id===job.inspection?120000:45000)
      const time=await page.evaluate(()=>flight.s.astronaut.workAt)
      if(id===job.basalt)assert.equal(time,name==='tongs'?closeAt:inspectAt,name)
      if(name==='compass')await align()
      else await shot(name)
      if(await page.evaluate(t=>flight.s.hold&&flight.s.astronaut.workAt===t&&document.querySelector('#act')?.getClientRects().length,time))await action()
      await wait(t=>!flight.s.hold||flight.s.astronaut.workAt!==t,time)
    }
    if(id===job.reflector){
      await wait(()=>flight.s.astronaut.seismic)
      await shot('deployed-seismometer')
    }
    if(id===job.tools||id===job.seal){
      await trail(id,id===job.tools?[[2.81,'sample-bag']]:[[6.38,'seal-box'],[11.319,'remove-film']])
    }
    if(id===job.board){
      await trail(id,[[secondLift+4.997,'receive-second-box'],[secondPorch+3.73,'commander-boarding'],[sealedAt,'hatch-sealed']])
    }
    await wait(id=>flight.s.astronaut.done>=id,id,60000)
  }
  if(inspection){assert.equal(await page.evaluate(()=>flight.s.astronaut.done),job.inspection);return}
  if(!science)await wait(()=>flight.s.phase==='return')
  const result=await page.evaluate(()=>{
    const {astronaut:a,stats}=flight.s
    return {mass:a.sampleMass,printed:a.prints.length,walked:stats.walked,station:a.seismic,flag:a.flag,array:a.laser,done:a.done}
  })
  assert(Math.abs(result.mass-(earlyMass+bulkMass+(science?0:rockMass+coreMass[0]+coreMass[1])))<.0001&&result.walked>30&&result.printed>90)
  assert(result.station&&result.flag&&result.array)
  console.log('Completed',result)
}
try{
  await Promise.race([run(),pageFailure])
  assert.deepEqual(issues,[])
}catch(e){
  const state=await page.evaluate(()=>{const a=window.flight?.s.astronaut;return a&&[a.done,a.work,a.workAt,a.move,flight.s.hold,document.querySelector('#act')?.textContent]})
  const capacity=await page.evaluate(()=>{const f=window.r?.frame;return f&&{instances:f.count,texels:f.texels}})
  console.error(state,capacity,issues.slice(0,6))
  await page.screenshot({path:output+'/eva-failure.png'})
  throw e
}finally{await browser.close()}
