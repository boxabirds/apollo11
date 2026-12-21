// Desktop and touch WebGPU check. Exercise the real chapter, EVA controls
// and mission advance through the last tasks. Fixed intervals allow named
// frames at the same instants on both devices. Pass a dev URL with LIVE=1.
import assert from 'node:assert/strict'
import {inspectAt,job} from '../src/flight/fieldwork.ts'
import {pilotPorch,magazineOff,recoverFilm,lockFilm,secondLift,secondExit,secondPorch,secondLanding,sealedAt,boardTime} from '../src/flight/closeout.ts'
import {chromium} from 'playwright'
import {directStart} from './flight-start.mjs'
import {mkdirSync} from 'node:fs'
const env=process.env
const url=new URL(process.argv[2]||'http://127.0.0.1:4196/')
url.searchParams.set('diagnostics','1')
url.searchParams.set('eva','basalt')
const out=env.CHECK_DIR||'artifacts/checks'
mkdirSync(out,{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true})

async function check(phone){
  const viewport=phone?{width:412,height:892}:{width:1512,height:924}
  const ctx=await browser.newContext({viewport,isMobile:phone,hasTouch:phone})
  const page=await ctx.newPage()
  const issues=[]
  page.on('pageerror',e=>issues.push(String(e)))
  page.on('console',m=>{if(['warning','error'].includes(m.type()))issues.push(m.text())})
  const wait=(fn,x)=>page.waitForFunction(fn,x,{timeout:60000})
  const ready=()=>wait(live=>window.r?.ready&&(live||document.documentElement.dataset.offline==='ready'),!!env.LIVE)
  const press=async id=>{
    const el=page.locator('button[data-do="'+id+'"]').filter({visible:true}).first()
    if(phone)await el.tap({timeout:6000})
    else await el.click({timeout:6000})
  }
  const shot=async(name)=>{
    await page.waitForTimeout(113)
    await page.screenshot({path:out+'/'+(phone?'phone-':'')+'boarding-'+name+'.png'})
  }
  try{
    await directStart(page)
    await page.goto(url.href)
    await ready()
    if(!env.LIVE){
      await ctx.setOffline(true)
      await page.reload()
      await ready()
    }
    await press('start')
    await wait(id=>window.flight?.s.phase==='eva'&&flight.s.astronaut.done===id,job.coreB)
    await page.evaluate(({board,inspectAt})=>{
      const q=window.audit={board,inspectAt,gate:4.1,frames:0,errors:[],time:0,maxStep:0}
      const {s}=flight,a=s.astronaut
      const advance=flight.advance.bind(flight)
      const boarding=()=>a.work===board&&!a.staging
      flight.advance=(dt,controls)=>{
        if(boarding()&&a.workAt>=q.gate)return
        // advance() initiates the crew's routine jobs. Keep the real
        // controls and dwell timers, including the two magazine stops.
        const start=boarding()?a.workAt:0
        advance(Math.min(dt,1/30),controls)
        for(let i=0;i<18&&s.running&&!s.failure&&!s.hold&&s.phase==='eva';i++){
          if(boarding()&&(a.workAt>=q.gate||a.workAt-start>=.05-1e-8))break
          flight.step(1/60,controls)
        }
      }
      const camera=world.frameCamera.bind(world)
      world.frameCamera=(f,state)=>{
        camera(f,state)
        if(s.phase!=='eva'||a.work!==audit.board||a.staging||q.time===a.workAt)return
        q.frames++
        q.maxStep=Math.max(q.maxStep,a.workAt-q.time)
        q.time=a.workAt
        const ids=f.names.slice(0,f.count)
        for(const [id,n] of [['helmet',2],['lifeSupport',2],['torso',2],['rockBox',2],['rockLid',2],['rockCam',4],['bulkBase',1],['bulkRim',1],['filmBack',1],['filmSnap',1],['filmLock',1],
          ['coreTube',2],['lunarHatch',1],['lunarLatch',1]]){
          if(ids.filter(name=>name===id).length!==n)q.errors.push([id,q.time])
        }
        if(!f.cam.eye.toArray().every(Number.isFinite))q.errors.push(['eye',q.time])
      }
    },{board:job.board,inspectAt})
    for(let n=0;n<14;n++){
      await wait(()=>{
        const a=flight.s.astronaut,b=document.querySelector('#act')
        if(a.work===audit.board&&!a.staging)return true
        // The HUD can briefly retain the previous label while the
        // crew takes over. Only walks and inspecting the rock need input.
        if(a.move||!b?.getClientRects().length||b.disabled)return false
        return a.work?flight.s.hold&&a.workAt===audit.inspectAt:b.textContent.startsWith('Walk to ')
      })
      if(await page.evaluate(()=>flight.s.astronaut.work===audit.board&&!flight.s.astronaut.staging))break
      const before=await page.evaluate(()=>{
        const {astronaut:a,hold}=flight.s
        return [a.work,a.workAt,a.move,a.staging,hold]
      })
      if(phone)await press('act')
      else await page.keyboard.press('Enter')
      await wait(before=>{
        const {astronaut:a,hold}=flight.s
        return [a.work,a.workAt,a.move,a.staging,hold].some((v,i)=>v!==before[i])
      },before)
    }
    const at=async t=>{
      await page.evaluate(t=>audit.gate=t,t)
      await wait(t=>audit.time>=t,t)
    }
    const scenes=[[4.1,'pilot-climb'],[pilotPorch+.86,'pilot-hatch'],[pilotPorch+3.5,'pilot-crawl'],
      [pilotPorch+5.45,'pilot-boots'],[magazineOff-.294,'bulk-haul'],[magazineOff+1.186,'falling'],
      [magazineOff+2.06,'fallen'],[recoverFilm,'recover'],[recoverFilm+1.51,'grasp'],
      [recoverFilm+3.37,'lift'],[lockFilm,'lock'],[lockFilm+.933,'locked'],[lockFilm+4.137,'carry'],
      [secondLift+2.87,'haul'],[secondLift+4.98,'receive'],[secondExit+4.02,'commander-climb'],
      [secondPorch+3.26,'commander-crawl'],[secondPorch+5.27,'commander-boots'],
      [secondLanding-.29,'inside'],[secondLanding+1.74,'close'],[sealedAt-.19,'latch'],[boardTime-.29,'park']]
    for(const [t,name] of scenes){
      await at(t)
      await shot(name)
      if(t===recoverFilm||t===lockFilm){
        assert(await page.evaluate(()=>flight.s.hold))
        // Both magazine stops are crew jobs. Let advance() run
        // the dwell before allowing the next view.
      }
      if(name==='inside'||name==='latch'){
        await press('view')
        await press('view')
        await wait(()=>world.mode===2&&world.moonMove.progress===1)
        await shot(name+'-visor')
        await press('view')
        // The deployed TV camera follows the helmet in the cycle.
        await wait(()=>world.mode===3)
        await press('view')
        await wait(()=>world.mode===0&&world.moonMove.progress===1)
      }
    }
    await page.evaluate(()=>audit.gate=Infinity)
    await wait(()=>flight.s.phase==='return')
    const result=await page.evaluate(()=>({...audit,done:flight.s.astronaut.done,bundle:document.documentElement.dataset.bundle}))
    console.log(phone?'Touch':'Desktop',result)
    assert.equal(result.done,job.board)
    assert(result.frames>1490&&result.maxStep<.051)
    assert.deepEqual(result.errors,[])
    assert.deepEqual(issues,[])
  }catch(e){
    console.error(await page.evaluate(()=>{
      const a=window.flight?.s.astronaut
      return [a?.done,a?.work,a?.staging,a?.workAt,a?.move,window.flight?.s.hold,document.querySelector('#act')?.textContent,window.audit?.errors.slice(0,3)]
    }),issues.slice(0,4))
    await shot('failure')
    throw e
  }finally{await ctx.close()}
}
try{
  if(!env.TOUCH)await check(false)
  if(!env.DESKTOP)await check(true)
}finally{await browser.close()}

