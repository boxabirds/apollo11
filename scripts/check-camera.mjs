import {chromium} from 'playwright'
import {directStart} from './flight-start.mjs'
import assert from 'node:assert/strict'

const browser=await chromium.launch({channel:'chrome',headless:true})
const ctx=await browser.newContext({viewport:{width:1440,height:855},reducedMotion:'reduce'})
const pg=await ctx.newPage()
const errors=[]
pg.on('pageerror',e=>errors.push(String(e)))
pg.on('console',q=>{if(['error','warning'].includes(q.type()))errors.push(q.text())})
const ready=()=>pg.waitForFunction(()=>document.documentElement.dataset.offline==='ready'&&window.r?.ready)
const snap=async name=>{
  await pg.waitForTimeout(190)
  await pg.screenshot({path:'artifacts/checks/'+name+'.png'})
}
const stage=async(phase,mode=0)=>{
  await pg.evaluate(([p,mode])=>{
    flight.s=flight.constructor.start(p,'easy').s
    flight.onPhase()
    world.reset()
    world.mode=mode
    flight.s.running=false
    world.shake=false
  },[phase,mode])
  await pg.waitForTimeout(132)
}
const cam=()=>pg.evaluate(()=>[...r.frame.cam.eye.toArray(),...r.frame.cam.forward.toArray(),world.panX,world.panY])
async function drag(){
  const pre=await cam()
  await pg.keyboard.down('Shift')
  await pg.mouse.move(530,357)
  await pg.mouse.down()
  await pg.mouse.move(572,318,{steps:3})
  await pg.mouse.up()
  await pg.keyboard.up('Shift')
  await pg.waitForTimeout(101)
  const post=await cam()
  assert(post[6]<0&&post[7]<0)
  assert(Math.hypot(...pre.slice(0,3).map((x,i)=>x-post[i]))>.005)
  assert(Math.hypot(...pre.slice(3,6).map((x,i)=>x-post[i+3]))<.012)
  await pg.mouse.dblclick(579,474)
  await pg.waitForTimeout(104)
  assert.deepEqual((await cam()).slice(6),[0,0])
}
try{
  await directStart(pg)
  await pg.goto(process.env.URL||'http://127.0.0.1:4196/?diagnostics')
  await ready()
  await ctx.setOffline(true)
  await pg.reload()
  await ready()
  await drag()
  await pg.locator('[data-do=start]').click()
  await pg.waitForFunction(()=>!!flight)
  for(const [p,m] of [['arm',0],['hatch',0],['sic',0],['tli',1],['orbit',0],['pdi',2],['final',0],['eva',2],['entry',0]]){
    await stage(p,m)
    await drag()
    console.log(p,m,'pan OK')
  }
  await stage('final')
  await pg.evaluate(()=>Object.assign(flight.s.descent,{rod:-6,h:78.9,pilot:true}))
  await pg.waitForFunction(()=>document.querySelector('.readouts .setpoint b')?.textContent==='-1.40 m/s')
  await stage('transpose')
  await pg.evaluate(()=>{flight.s.running=true;flight.expedite();flight.s.running=false})
  await snap('docking-sight')
  const el=pg.locator('.target')
  assert(await el.isVisible())
  assert((await el.evaluate(n=>getComputedStyle(n).background)).includes('gradient'))
  for(const [width,height] of [[1440,855],[844,390],[390,844],[640,320],[367,657],[834,1194]]){
    await pg.setViewportSize({width,height})
    await pg.waitForTimeout(120)
    const conflict=await el.evaluate(n=>{
      const r=n.getBoundingClientRect()
      if(r.left<innerWidth/2&&r.right>innerWidth/2)return 'centre'
      for(const i of document.querySelectorAll('.inputs,.fuel,.order,.readouts,.tools')){
        const b=i.getBoundingClientRect()
        if(!(b.left>=r.right||b.right<=r.left||b.bottom<=r.top||b.top>=r.bottom))return i.className
      }
    })
    assert(!conflict,width+' x '+height+' '+conflict)
  }
  await pg.setViewportSize({width:1480,height:915})
  await pg.evaluate(()=>{Object.assign(flight.s.docking,{x:.021,y:.015,range:.38});world.reset()})
  await snap('probe-to-drogue')
  await pg.evaluate(()=>Object.assign(flight.s.docking,{x:0,y:0,range:0,contactAge:1.62}))
  await snap('coupling-close')
  await pg.evaluate(()=>Object.assign(flight.s.docking,{contactAge:7.4}))
  await snap('coupling-locked')
  assert.deepEqual(errors,[])
  console.log('Offline camera tests passed',await pg.evaluate(()=>document.documentElement.dataset.bundle))
}finally{await browser.close()}
