// Use the production WebGPU path and the game clock, including the speed ramps.
import {chromium} from 'playwright'
import {directStart} from './flight-start.mjs'
import {mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
const base=process.argv[2]??'http://127.0.0.1:'+(process.env.PORT??4197)+'/'
const mobile=!!Number(process.env.TOUCH)
const dir=process.env.CHECK_DIR??'artifacts/checks/cockpit'
mkdirSync(dir,{recursive:true})
const prefix=mobile?'phone-':''
const browser=await chromium.launch({channel:'chrome',headless:true})
const viewport=mobile?{width:390,height:844}:{width:1488,height:906}
const ctx=await browser.newContext({viewport,isMobile:mobile,hasTouch:mobile,deviceScaleFactor:mobile?1.65:1})
const pg=await ctx.newPage(),problems=[]
pg.on('pageerror',e=>problems.push(e.message))
pg.on('console',e=>{if(['warning','error'].includes(e.type()))problems.push(e.text().slice(0,260))})
const wait=(fn,arg)=>pg.waitForFunction(fn,arg,{timeout:60000})
const ready=()=>wait(()=>window.r?.ready&&document.documentElement.dataset.offline==='ready')
const snap=name=>pg.screenshot({path:dir+'/'+prefix+name+'.png'})
const press=key=>pg.keyboard.press(key)
const tap=selector=>mobile?pg.tap(selector):pg.click(selector)
const inside=()=>wait(()=>world.mode===2&&document.querySelector('#cockpit')?.textContent==='Exterior')
const outside=()=>wait(()=>world.mode===0&&document.querySelector('#cockpit')?.textContent==='Cockpit')
const route=async query=>{
  await pg.goto(new URL('?diagnostics&'+query,base).href)
  await ready()
  await tap('.launch')
  await wait(()=>window.flight)
}
try{
  await pg.goto(new URL('?diagnostics',base).href)
  await ready()
  await ctx.setOffline(true)
  await directStart(pg,{audio:false})
  await route('chapter=park&view=cockpit')
  assert.equal(await pg.evaluate(()=>navigator.onLine),false)
  await inside()
  await tap('[data-do=play]')
  await wait(()=>document.querySelector('.hud.frozen'))
  await tap('#cockpit')
  await outside()
  await press('v')
  await inside()
  const stamp=await pg.evaluate(()=>flight.s.time)
  for(const [width,height] of [[390,844],[320,640],[844,390],[568,320],[1024,700],[1366,768]]){
    await pg.setViewportSize({width,height})
    await pg.waitForTimeout(300)
    const ui=await pg.evaluate(()=>{
      const rect=q=>document.querySelector(q).getBoundingClientRect()
      const b=rect('#cockpit')
      const overlaps=['.tools','.playback','.phase','.fuel','.readouts'].filter(q=>{
        const a=rect(q)
        return a.right>b.left+.1&&a.left<b.right-.1&&a.top<b.bottom-.1&&a.bottom>b.top+.1
      })
      return {overlaps,visible:b.width>60&&b.left>=0&&b.right<=innerWidth&&b.bottom<innerHeight,
        hit:document.elementFromPoint((b.left+b.right)/2,(b.top+b.bottom)/2)?.id}
    })
    assert.deepEqual(ui,{overlaps:[],visible:true,hit:'cockpit'},width+'px')
  }
  assert.equal(stamp,await pg.evaluate(()=>flight.s.time))
  await pg.setViewportSize(viewport)
  await press('v')
  await outside()
  await press('c')
  await press('c')
  await inside()
  await tap('#cockpit')
  await outside()
  await tap('[data-do=play]')
  await wait(()=>!document.querySelector('.hud.frozen'))
  console.log('Manual camera, paused switches and six layouts passed')
  for(const [phase,middle,end] of [['park',1226,1242],['approach',58,88],['rise',20,54.5]]){
    await pg.evaluate(p=>{
      const m=flight
      m.s=m.constructor.start(p,'easy','us').s
      world.reset()
      m.onPhase(m.s)
      m.setAutoPlay(true)
    },phase)
    await inside()
    const start=Date.now()
    await wait(([p,t])=>(p==='park'?flight.s.time:flight.s.age)>=t,[phase,middle])
    const state=await pg.evaluate(()=>{
      const f=r.frame,c=f.outside||f
      return {at:flight.s.time,phase:flight.s.phase,mode:f.mode,near:c.cam.near,seat:document.querySelector('.view-name').textContent,
        earth:c.earth.dot(c.cam.forward),zoom:world.zoom}
    })
    console.log(phase,state)
    assert.equal(state.phase,phase)
    assert.equal(state.seat,phase==='park'?'Commander seat':'Eagle · CDR')
    if(phase==='park')assert(state.earth>.94&&state.mode===6)
    else assert(state.near<=.02)
    await snap(phase)
    await outside()
    const seconds=(Date.now()-start)/1000
    const t=await pg.evaluate(p=>p==='park'?flight.s.time:flight.s.age,phase)
    console.log('Return',phase,t,seconds)
    assert((phase==='park'?seconds>=3&&seconds<=5:seconds>4.6)&&t>=end&&t<end+(phase==='park'?42:11))
  }
  await route('chapter=final&view=cockpit')
  await inside()
  await pg.waitForTimeout(1780)
  await snap('final')
  assert.deepEqual(problems,[])
}finally{
  if(problems.length)console.error(problems)
  await browser.close()
}
