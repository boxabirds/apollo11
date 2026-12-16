// Real WebGPU launch using the public launch chapter. LIVE=1 for Vite.
// Time is stepped through the simulation. There are no forced state vectors.
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
import {chromium} from 'playwright'
import {directStart} from './flight-start.mjs'
import {exhaust} from '../src/flight/launchExhaust.ts'
import {settlingThrust} from '../src/flight/launchPropulsion.ts'
import {launchAir} from '../src/flight/launchAir.ts'
import {EARTH} from '../src/flight/dynamics.ts'

const url=new URL('?diagnostics&chapter=ready',process.argv[2]||'http://127.0.0.1:4197/')
const out=process.env.CHECK_DIR||'artifacts/checks',live=!!process.env.LIVE
mkdirSync(out,{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true})
async function check(phone){
  const viewport=phone?{width:412,height:892}:{width:1512,height:924}
  const context=await browser.newContext({viewport,isMobile:phone,hasTouch:phone,reducedMotion:'reduce'})
  const page=await context.newPage(),issues=[]
  page.on('pageerror',e=>issues.push(e.message))
  page.on('console',e=>{if(['error','warning'].includes(e.type()))issues.push(e.text())})
  const ready=()=>page.waitForFunction(live=>window.r?.ready&&(live||document.documentElement.dataset.offline==='ready'),live,{timeout:60000})
  try{
    await directStart(page)
    await page.goto(url.href);await ready()
    if(!live){await context.setOffline(true);await page.reload();await ready()}
    const start=page.locator('[data-do="start"]')
    if(phone)await start.tap()
    else await start.click()
    await page.waitForFunction(()=>window.flight?.s.phase==='ready')
    await page.evaluate(()=>{
      flight.advance=()=>{}
      world.shake=false
      flight.act()
    })
    let peak=0,n=0
    const cases=[
      ['count',-6.4],['first-light',-3.25],['five',-2.2],['release',.3],['clear',5],['roll',24],
      ['sonic',66.3],['maxq',83],['cutoff',135.45],['four',150],['falloff',161.86],
      ['overlap',162.22],['first',163.3],['light',165.7],['ring',194.3],['cover',198.35],['tower',200.4],
      ['second-center',460.8],['shift',498],['second-falloff',548.5],['second',550.3],
      ['third',554.7],['case-release',561.01],['cases',562.18],['coast',625],['third-cutoff',699.54],['tail',699.85],['stop',700.1],['park',709.34]
    ]
    for(const [name,end] of cases){
      const data=await page.evaluate(async end=>{
        const s=flight.s
        let steps=0,peak=0
        while(!s.failure&&s.time<end-1e-7&&steps<16000){
          if(s.hold||s.phase!=='count'&&s.phase!=='park'&&!s.order&&flight.pending<10)flight.act()
          flight.step(Math.min(end-s.time,1/60))
          peak=Math.max(peak,s.telemetry.q);steps++
        }
        if(s.failure||steps===16000)throw Error(s.failure||'Stalled at '+s.time)
        for(let i=0;i<5;i++)await new Promise(requestAnimationFrame)
        const f=r.frame,jets=Array.from({length:f.jetCount},(_,i)=>Array.from(f.jets.slice(i*16,(i+1)*16)))
        const eye=f.cam.eye.toArray()
        const forward=f.cam.forward.toArray()
        const cases=f.names.slice(0,f.count).filter(id=>id==='ullageCase').length
        return {steps,peak,cases,volumes:f.volumeCount,at:s.time,phase:s.phase,r:s.orbit.r,eye,forward,thrust:s.telemetry.thrust,jets}
      },end)
      const {at,phase,eye,forward,jets}=data
      n+=data.steps;peak=Math.max(peak,data.peak)
      assert(Math.abs(at-end)<1e-5&&eye.concat(forward).every(Number.isFinite))
      const power=exhaust(at,launchAir(data.r-EARTH.radius).p).power.filter(x=>x>=.002).reverse()
      const main=jets.filter(x=>(x[3]>1&&x[11]===3)||x[11]===2)
      assert.equal(main.length,power.length,name+' at '+at+' nozzle count')
      const small=jets.filter(x=>x[11]===7)
      const count=at<500?4:2
      const fraction=settlingThrust(at)/(count===4?336000:32000)
      assert.equal(small.length,fraction>=.002?count:0,name+' settling jets')
      assert.equal(data.cases,at<586?2:0,name+' case count')
      for(const j of small)assert(Math.abs(j[12]-fraction)<1e-6,name+' settling power')
      if(name==='overlap')assert.equal(data.volumes,1+small.length,'separate volumes during booster overlap')
      for(const [i,jet] of main.entries()){
        assert(Math.abs(jet[12]-power[i])<.00002,name+' jet power')
        assert(Math.abs(Math.hypot(jet[4],jet[5],jet[6])-1)<1e-5)
      }
      if(name==='park')assert.equal(phase,'park')
      await page.screenshot({path:out+'/'+(phone?'mobile-':'')+'launch-'+name+'.png'})
    }
    assert(peak>35000&&peak<35400)
    assert.deepEqual(issues,[])
    console.log(phone?'phone':'desktop',n,'steps,',cases.length,'views, peak',peak.toFixed(1),'Pa')
  }catch(e){
    console.error(issues)
    throw e
  }finally{await context.close()}
}
try{await check(false);await check(true)}finally{await browser.close()}

