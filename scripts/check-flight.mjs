// Fly from the gangway to the Pacific through the normal controls, with
// the server disconnected. No chapter starts, skipped events, game clock
// overrides or direct changes to the mission. A full run takes a while.
// TOUCH=1 uses the touch layout instead of keys. QUIET=1 omits captures.
// AUTO_PLAY=1 chooses the crew option in Settings and sends no controls after Start.
// PRESENT=1 starts Present from the menu with Auto play disabled in settings.
// The crew must reach the last frame with no prompt, report or save.
// LEVEL=medium or LEVEL=hard with AUTO_PLAY=1 verifies the entire flight
// with the lunar orbit job, including its actual ignition and cutoff.
// ONLINE=1 leaves the network connected.
// AUTOMATIC_RECOVERY=1 leaves the release and righting sequence to the crew.
// node --import tsx scripts/check-flight.mjs http://127.0.0.1:4197/
import {chromium} from 'playwright'
import {recordDeparture,checkDeparture} from './coast-trace.mjs'
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs'
import {join} from 'node:path'
import {GET} from '../src/flight/transfer.ts'
import {job,earlyMass,rockMass,coreMass} from '../src/flight/fieldwork.ts'
import {bulkMass} from '../src/flight/bulk.ts'

const env=process.env,phone=!!env.TOUCH,present=env.PRESENT==='1',auto=present||env.AUTO_PLAY==='1',online=env.ONLINE==='1'
const difficulty=env.LEVEL??'easy'
assert(['easy','medium','hard'].includes(difficulty))
assert(auto||difficulty==='easy','Manual flight here checks Easy. Use check-insertion for the two cabin jobs.')
const profile=phone?'touch':'desktop'
const out=join(env.CHECK_DIR||'artifacts/flight',profile)
mkdirSync(out,{recursive:true})
const path=n=>join(out,n)
const required='arm hatch ready count sic sii sivb park tli separate transpose extract outward loi capture orbit undock doi low pdi brake approach final landed eva return rise rendezvous dock link tei depart inward service orient entry drogue mains splash complete'.split(' ')
const base=new URL('?diagnostics',process.argv[2]||'http://127.0.0.1:4197/')
// Recheck a completed recording with the original profile flags, without opening Chrome.
if(env.RECHECK){
  const report=JSON.parse(readFileSync(env.RECHECK,'utf8'))
  assert.equal(report.offline,!online)
  assert.equal(report.autoPlay,auto)
  assert.deepEqual(report.physical,phone?[824,1784]:[2560,1664])
  verify(report)
  console.log(report.version,profile,auto?'Auto':'manual','recording passed')
  process.exit(0)
}
const browser=await chromium.launch({channel:'chrome',headless:true})
const viewport=phone?{width:412,height:892}:{width:1280,height:832}
const ctx=await browser.newContext({viewport,screen:viewport,deviceScaleFactor:2,isMobile:phone,hasTouch:phone})
const pg=await ctx.newPage()
pg.setDefaultTimeout(20000)
const issues=[]
pg.on('pageerror',e=>issues.push(String(e)))
pg.on('console',e=>{if(['error','warning'].includes(e.type()))issues.push(e.text().slice(0,400))})
const wait=ms=>pg.waitForTimeout(ms)
const tap=async s=>phone?pg.locator(s).first().tap():pg.locator(s).first().click()
const hit=async id=>tap('[data-do="'+id+'"]')
const ready=()=>pg.waitForFunction(()=>window.r?.ready&&document.documentElement.dataset.offline==='ready',null,{timeout:90000})
const stamp=()=>new Date().toISOString().slice(11,19)
const shot=async name=>{
  if(env.QUIET)return
  await pg.screenshot({path:path(name+'.jpg'),quality:90})
}
async function setup(){
  await pg.goto(base.href)
  await ready()
  if(!online)await ctx.setOffline(true)
  await pg.reload()
  await ready()
  await hit('settings')
  if(!phone)await pg.selectOption('#quality','high')
  if(present)assert(!await pg.locator('#auto-play').isChecked())
  else if(auto)await pg.locator('#auto-play').check()
  else{
    await pg.locator('#flightBriefing').uncheck()
    await pg.locator('#walkBriefing').uncheck()
  }
  await tap('.dialog-actions [data-do=fullscreen]')
  await pg.waitForFunction(()=>!!document.fullscreenElement)
  await tap('.dialog-actions [data-do=close]')
  await hit('flags')
  await hit('flag:gb')
  await hit('level:'+difficulty)
  if(difficulty==='hard')await pg.locator('#cabin-controls').check()
  await hit(present?'present':'start')
  await pg.waitForFunction(()=>!!window.flight&&!!document.querySelector('#act'))
  if(present)await pg.waitForSelector('.hud.presentation',{state:'attached'})
  await recordDeparture(pg)
  const version=await pg.evaluate(()=>{
    const rows=[],marks=[],geometry=new Set()
    // Isolate the frames around a screenshot. Count those frames in the
    // unfiltered result as well. Quiet runs contain only ordinary frames.
    let last=0,phase,work=-1,t0=0,prevTime=-Infinity
    window.stampRun={rows,marks,geometry,backwards:[],insertion:[],stops:[],cabins:[],scores:[],started:performance.now()}
    function track(now){
      const s=window.flight?.s
      if(!s)return
      const a=s.astronaut
      if(flight.autoPlay&&(s.hold||!document.getElementById('task')?.hidden)&&!stampRun.stops.length)
        stampRun.stops.push([s.phase,s.time,s.hold])
      const j=s.cabin
      if(j&&j.stage!==stampRun.insertion.at(-1)?.stage){
        stampRun.insertion.push({stage:j.stage,time:s.time,mode:world.mode,crew:j.crew,
          pilot:j.pilotSteps,checks:j.crewSteps,errors:j.errors,pitch:j.pitchChecked,yaw:j.yawChecked,
          engine:!!(j.flight.computer.core.channels[0o11]&0o10000),cutoff:j.cutoff,ems:j.ems,heights:j.heights})
      }
      if(world.mode===2&&!stampRun.cabins.includes(s.phase))stampRun.cabins.push(s.phase)
      for(const key of ['touchdown-score','moonwalk-score','splashdown-score']){
        if(s.flags.includes(key)&&!stampRun.scores.some(v=>v.key===key))stampRun.scores.push({key,phase:s.phase,time:s.time})
      }
      if(s.phase!==phase||s.phase==='eva'&&a.work!==work){
        phase=s.phase;work=a.work;t0=now
        const segment={phase,work,from:s.time,at:now,frames:[],start:s.age}
        rows.push(segment)
      }
      if(s.time+.00001<prevTime)stampRun.backwards.push([phase,prevTime,s.time])
      prevTime=s.time
      const row=rows.at(-1)
      row.to=s.time;row.length=now-t0
      if(last&&now>last){
        const gap=Math.round((now-last)*100)/100
        row.frames.push(gap)
        if(gap>25)(row.slow??=[]).push([gap,+s.time.toFixed(3),+s.age.toFixed(3),+a.workAt.toFixed(3)])
      }
      if(r.target)geometry.add(r.target.width+'x'+r.target.height)
      last=now
      if(s.phase!=='complete')requestAnimationFrame(track)
    }
    requestAnimationFrame(track)
    return {version:document.documentElement.dataset.bundle,physical:[innerWidth*devicePixelRatio,innerHeight*devicePixelRatio],samples:r.samples,offline:!navigator.onLine,fullscreen:!!document.fullscreenElement,level:flight.s.level,flag:flight.s.flag,phase:flight.s.phase}
  })
  console.log(stamp(),profile,version)
  assert(version.offline!==online&&version.fullscreen&&version.flag==='gb'&&version.phase==='arm'&&version.level===difficulty)
  return version
}
async function state(){
  return pg.evaluate(([automatic,board])=>{
    const s=flight.s,a=s.astronaut,b=s.sea
    // Docking and the heat shield turn wait for steering or an explicit handover.
    const handover=['transpose','dock','orient'].includes(s.phase)&&!flight.autoPlay&&
      !!document.getElementById('hand-over')?.getClientRects().length
    const button=document.getElementById(handover?'hand-over':'act')
    const enabled=button&&!button.disabled&&!button.hidden&&button.getClientRects().length>0
    const label=enabled?button.firstChild?.textContent:''
    // When an automatic sequence is active, wait for the next decision.
    const next=()=>{
      if(handover)return true
      if(!enabled||!label||button.dataset.do==='accept')return false
      switch(s.phase){
        case 'arm':return !s.walk
        case 'hatch':case 'ready':case 'loi':case 'pdi':case 'service':return true
        case 'sii':case 'sic':case 'sivb':case 'park':case 'outward':case 'orbit':case 'inward':
          return !s.leg&&!s.order
        case 'separate':case 'extract':case 'landed':case 'return':case 'link':case 'tei':
          return !s.order
        case 'transpose':case 'dock':return false
        case 'undock':return !s.order&&s.leg===0
        case 'final':return s.hold
        case 'eva':
          if(a.ladder<1||a.work)return s.hold
          return !a.move&&!a.staging&&a.done<board
        case 'orient':return false
        case 'splash':return b.stableAt>=0||!automatic&&(b.released<0||b.inverted&&b.pumpAt<0)
        default:return false
      }
    }
    return {phase:s.phase,autoPlay:flight.autoPlay,age:s.age,t:s.time,leg:s.leg,rate:flight.speedFactor,
      hold:s.hold,label,handover,act:next(),failure:s.failure,done:a.done,work:a.work,workAt:a.workAt,
      progress:[a.x,a.z,a.move,a.staging,a.ladder],frames:stampRun.rows.length,
      busy:document.getElementById('overlay')?.innerText.slice(0,80)}
  },[!!env.AUTOMATIC_RECOVERY,job.board])
}
const short=s=>[s.phase,s.leg,s.t.toFixed(2),s.done,s.work,s.workAt.toFixed(2),s.label]
async function run(){
  const start=Date.now()
  let lastAction=0,previous='',at=0,lastShot='',lastLog=0,lastState='',lastProgress=0
  const commands=[]
  for(;;){
    const s=await state(),now=Date.now()
    assert(!s.failure,s.failure)
    if(auto)assert(s.autoPlay&&!s.hold&&!s.act,'Auto play stopped '+JSON.stringify(s))
    assert(!issues.length,issues.slice(0,4).join('\n'))
    const phase=s.phase+(s.phase==='eva'?'-'+s.work+'-'+s.done:'')
    const progress=[phase,s.t.toFixed(2),...s.progress].join(',')
    if(lastState!==progress){lastState=progress;lastProgress=now}
    assert(now-lastProgress<35000,'Mission stopped advancing '+JSON.stringify(s))
    assert(now-start<5400000,'Flight exceeded 90 minutes')
    if(phase!==previous||now-lastLog>60000){
      if(previous!==phase)at=now
      previous=phase;lastLog=now
      console.log(stamp(),...short(s),'×'+s.rate.toFixed(2))
    }
    if(s.phase==='complete')break
    if(lastShot!==phase&&now-at>1850){
      lastShot=phase
      await shot(String(s.frames).padStart(3,'0')+'-'+phase)
    }
    if(!auto&&s.act&&now-lastAction>690&&now-at>(s.hold?260:s.phase==='splash'?1120:820)){
      // The HUD can briefly show a step that the crew has already taken.
      // Wait through a HUD refresh and require the same control and task.
      await wait(250)
      const check=await state()
      const same=q=>q.act&&q.handover===s.handover&&q.label===s.label&&q.phase===s.phase&&q.work===s.work&&q.done===s.done
      if(!same(check))continue
      if(phone){
        const button=pg.locator(s.handover?'#hand-over':'#act').filter({hasText:s.label})
        try{await button.tap({timeout:1200})}
        catch(e){
          if(e.name==='TimeoutError'&&!same(await state()))continue
          throw e
        }
      }else await pg.keyboard.press(s.handover?'Escape':'Enter')
      console.log(stamp(),'press',s.label,...short(s).slice(0,6))
      commands.push(short(s))
      lastAction=Date.now()
    }
    await wait(247)
  }
  await pg.waitForFunction(isPresent=>stampRun.rows.at(-1).phase==='complete'&&
    (isPresent?document.querySelector('.hud.presentation')&&!document.querySelector('.panel'):!!document.querySelector('.panel')),present)
  await wait(250)
  await shot(present?'last-frame':'report')
  return commands
}
async function collect(){
  const data=await pg.evaluate(()=>{
    const {rows,geometry,backwards}=stampRun,{astronaut:a,stats,sea,heat,power,log}=flight.s
    return {geometry:Array.from(geometry),backwards,rows,stats,flag:flight.s.flag,
      presentation:!!document.querySelector('.hud.presentation'),
      departure:window.coastTrace.disc,cleared:window.coastTrace.cleared,
      level:flight.s.level,insertion:stampRun.insertion,autoPlay:flight.autoPlay,stops:stampRun.stops,cabins:stampRun.cabins,scores:stampRun.scores,
      eva:{done:a.done,printed:a.prints.length,mass:a.sampleMass,flag:a.flag,station:a.seismic,array:a.laser,rock:a.sample},
      recovered:{released:sea.released,inverted:sea.inverted,pumpAt:sea.pumpAt,filled:sea.filled,stableAt:sea.stableAt,stableTime:sea.stableTime,drogue:heat.drogue,mains:heat.mains},
      power:power.energy,time:flight.s.time,radio:log.map(c=>[c.time,c.line,...(c.delivered||[]).map(x=>x.mode)]),
      saved:!!localStorage.getItem('apollo11:flight.v1'),fullscreen:!!document.fullscreenElement}
  })
  const all=[...new Set(data.rows.map(q=>q.phase))]
  const stats=rows=>{
    const dt=rows.flatMap(q=>q.frames).sort((a,b)=>a-b)
    const seconds=dt.reduce((a,b)=>a+b,0)/1000
    const percentile=q=>dt[Math.floor(q*dt.length)]??0
    return {frames:dt.length,seconds:+seconds.toFixed(2),fps:+(dt.length/seconds||0).toFixed(3),
      median:percentile(.5),p95:percentile(.95),p99:percentile(.99),
      over25:dt.filter(x=>x>25).length,over100:dt.filter(x=>x>100).length,max:dt.at(-1)||0}
  }
  const performance=Object.fromEntries(all.map(p=>[p,stats(data.rows.filter(q=>q.phase===p))]))
  performance.total=stats(data.rows)
  const segments=data.rows.map(({frames,...rest})=>({...rest,performance:stats([{frames}])}))
  return {...data,rows:segments,performance,all}
}
function verify(report){
  const {all,stats:s,eva:a,recovered:b,power,backwards,geometry}=report
  assert.deepEqual(all,required)
  assert.deepEqual(backwards,[])
  assert(report.fullscreen&&!report.saved)
  assert.equal(!!report.presentation,present)
  if(auto){
    assert(report.autoPlay)
    assert.deepEqual(report.commands,[])
    assert.deepEqual(report.stops,[])
  }
  // Both directed transfer departures now begin inside Columbia.
  assert.equal(report.level??'easy',difficulty)
  const cabin=difficulty==='hard'?['loi','capture','orbit']:difficulty==='medium'?['loi']:[]
  assert.deepEqual(report.cabins,['park','outward',...cabin,'approach','rise','inward'])
  // Early reports stop at the first chart frame or have no trace.
  if(!env.RECHECK||'cleared' in report)checkDeparture(report.departure,report.cleared)
  else if(report.departure){
    const d=report.departure
    assert(d[0].size>.22&&d[0].sky===1&&d.at(-1).size<.05&&d.at(-1).sky===7)
    for(const [i,row] of d.entries()){
      assert.equal(row.atlas,11)
      assert(row.size>0)
      if(i)assert(row.size<=d[i-1].size+1e-6,'Earth grew at '+row.time)
    }
    console.log(d.length,'receding Earth frames',d[0].size,d.at(-1).size)
  }
  const stages=report.insertion??[]
  if(difficulty==='easy')assert.deepEqual(stages,[])
  else{
    assert.deepEqual(stages.map(v=>v.stage),[
      ...difficulty==='hard'?['program','prepare','align']:[],
      'test','stroke','enable','count','monitor','count','authorise','ready','burn',
      'secure','residuals','orbitCheck','confirmOrbit','idle','done'
    ])
    assert(stages.every(v=>v.crew&&!v.pilot&&!v.errors))
    const on=stages.find(v=>v.stage==='burn'),done=stages.at(-1)
    assert(on.engine&&on.pitch&&on.yaw&&on.time>=GET.loi&&on.time-GET.loi<1)
    assert(!done.engine&&Math.abs(done.cutoff-GET.loi-357.53)<.1)
    assert(done.heights[0]>150&&done.heights[1]>55&&Math.abs(done.ems+6.8)<.55)
  }
  // The moonwalk loops and has no one-shot flag (sound/score.ts).
  assert.deepEqual(report.scores.map(n=>[n.key,n.phase]),[
    ['touchdown-score','landed'],['splashdown-score','splash']
  ])
  if(!phone)assert.deepEqual(geometry,['2560x1664'])
  assert(a.done===job.board&&a.station&&a.array&&a.rock&&a.flag&&a.printed>90)
  assert(Math.abs(a.mass-(earlyMass+bulkMass+rockMass+coreMass[0]+coreMass[1]))<1e-5)
  assert(Math.abs(s.touchdown-GET.touchdown)<8&&s.range<4&&Math.abs(s.landingV)<1)
  assert(s.dockRate>0&&s.dockRate<=.25&&s.walked>30)
  assert(s.g>5&&s.g<7.5&&s.maxHeat>0&&power>350&&power<430)
  assert(b.drogue>=0&&b.mains>=0&&b.released>=0&&b.stableAt>=0)
  if(env.AUTOMATIC_RECOVERY){
    assert(b.inverted&&b.released>=7.1&&b.pumpAt>b.released&&b.stableAt>b.pumpAt)
    assert(b.filled>.6&&b.stableTime>160)
  }
  assert(Math.abs(s.waterAt-GET.splash)<15&&Math.abs(s.splash-9)<.5)
  assert.deepEqual(report.issues,[])
}
try{
  const meta=await setup()
  const commands=await run()
  const report={...meta,...await collect(),commands,issues,captures:!env.QUIET}
  writeFileSync(path('result.json'),JSON.stringify(report,null,2)+'\n')
  console.log(stamp(),report.performance.total,report.stats,report.eva,report.recovered)
  verify(report)
  console.log(stamp(),online?'Continuous flight passed':'Continuous offline flight passed')
}catch(e){
  console.error(stamp(),issues.slice(0,6),await state().catch(()=>''),String(e).slice(0,450))
  const partial=await collect().catch(()=>null)
  if(partial)writeFileSync(path('partial.json'),JSON.stringify(partial,null,2)+'\n')
  await pg.screenshot({path:path('failure.jpg')}).catch(()=>{})
  throw e
}finally{await browser.close()}
