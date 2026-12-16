// Drive both tubes through the normal control path. Reproduce a previous
// rear-facing, zoomed walking camera, then turn and zoom during the holds.
import assert from 'node:assert/strict'
import {job} from '../src/flight/fieldwork.ts'
import {chromium} from 'playwright'
import {directStart} from './flight-start.mjs'
import {mkdirSync} from 'node:fs'

const {LIVE,PORT,CHECK_DIR,TOUCH,PORTRAIT}=process.env
const out=CHECK_DIR||'artifacts/checks'
mkdirSync(out,{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true})
const viewport=PORTRAIT?{width:412,height:892}:TOUCH?{width:892,height:412}:{width:1472,height:848}
const ctx=await browser.newContext({viewport,hasTouch:!!TOUCH||!!PORTRAIT})
const page=await ctx.newPage()
const issues=[]
page.on('console',m=>{if(['warning','error'].includes(m.type()))issues.push(m.text())})
page.on('pageerror',e=>issues.push(String(e)))
const wait=(fn,x)=>page.waitForFunction(fn,x,{timeout:62000})
const touch=!!TOUCH||!!PORTRAIT
const press=async id=>{
  const button=page.locator('button[data-do="'+id+'"]').first()
  if(touch)await button.tap()
  else if(id==='act')await page.keyboard.press('Enter')
  else await button.click()
}
async function shot(id){
  await page.waitForTimeout(121)
  await page.screenshot({path:out+'/'+(PORTRAIT?'portrait-':touch?'phone-':'')+'coring-'+id+'.png'})
  console.log(id,await page.evaluate(()=>[flight.s.astronaut.work,+flight.s.astronaut.workAt.toFixed(3),
    world.lens.work.amount,world.orbitInput.zoom]))
}
async function adjust(sign){
  const x=viewport.width/2,y=viewport.height/2
  if(!touch){
    await page.mouse.move(x,y)
    await page.mouse.down()
    await page.mouse.move(x+sign*195,y-38,{steps:5})
    await page.mouse.up()
    await page.mouse.wheel(0,-sign*611)
    await page.keyboard.down('Shift')
    await page.mouse.down()
    await page.mouse.move(x+sign*130,y-23,{steps:4})
    await page.mouse.up()
    await page.keyboard.up('Shift')
  }else{
    const session=await ctx.newCDPSession(page)
    const send=(type,...touchPoints)=>session.send('Input.dispatchTouchEvent',{type,touchPoints})
    await send('touchStart',{x,y})
    await send('touchMove',{x:x+sign*119,y:y+21})
    await send('touchEnd')
    const pinch=(type,w)=>send(type,{id:2,x:x-w,y},{id:3,x:x+w,y})
    await pinch('touchStart',51)
    await pinch('touchMove',sign>0?92:27)
    await send('touchEnd')
    await session.detach()
  }
}
try{
  await directStart(page)
  await page.goto('http://127.0.0.1:'+(PORT||4196)+'/?diagnostics')
  const ready=()=>wait(live=>window.r?.ready&&(live||document.documentElement.dataset.offline==='ready'),!!LIVE)
  await ready()
  if(!LIVE){await ctx.setOffline(true);await page.reload();await ready()}
  await press('chapters')
  await press('field:cores')
  await press('start')
  await wait(id=>window.flight?.s.phase==='eva'&&flight.s.astronaut.done===id,job.reflector)
  await page.evaluate(()=>{
    const advance=flight.advance.bind(flight)
    window.stopAt=4.12
    flight.advance=(dt,controls)=>{
      const s=flight.s
      if(s.astronaut.workAt>=window.stopAt)return
      advance(Math.min(dt,.034),controls)
      for(let i=0;i<6&&s.running&&s.phase==='eva'&&!s.hold&&!s.failure&&s.astronaut.workAt<window.stopAt;i++)flight.step(1/60,controls)
    }
  })
  for(const id of [job.coreA,job.coreB]){
    await page.evaluate(first=>Object.assign(world,first?{yaw:4.2,pitch:-.18,zoom:1.7}:
      {yaw:-10.22,pitch:.78,zoom:.4,panX:.71,panY:.2}),id===job.coreA)
    await press('act')
    await wait(id=>!flight.s.astronaut.move||flight.s.astronaut.work===id,id)
    if(await page.evaluate(()=>!flight.s.astronaut.work)){await page.waitForTimeout(131);await press('act')}
    await wait(id=>flight.s.astronaut.work===id&&!flight.s.astronaut.staging,id)
    await wait(()=>flight.s.astronaut.workAt>=4.12)
    await shot(id+'-carry')
    await page.evaluate(()=>{window.stopAt=18.51})
    for(const [k,t] of [8.5,10.8,15.4].entries()){
      await wait(()=>flight.s.hold)
      const info=await page.evaluate(()=>[flight.s.astronaut.workAt,world.orbitInput===world.lens.work,
        world.orbitInput.zoom,world.yaw])
      assert(Math.abs(t-info[0])<1e-6&&info[1]&&info[3]===(id===job.coreA?4.2:-10.22))
      if(!k)assert.equal(info[2],1)
      await shot(id+'-gate'+k)
      if(k<2){
        await adjust((k===0)===(id===job.coreA)?1:-1)
        await wait(z=>Math.abs(world.orbitInput.zoom-z)>.05,info[2])
        await shot(id+'-zoom'+k)
      }
      await press('act')
      await wait(t=>!flight.s.hold||flight.s.astronaut.workAt!==t,info[0])
    }
    await wait(()=>flight.s.astronaut.workAt>18.51)
    await shot(id+'-invert')
    await page.evaluate(()=>{window.stopAt=27.38})
    await wait(()=>flight.s.astronaut.workAt>27.38)
    await shot(id+'-cap')
    await page.evaluate(()=>{window.stopAt=Infinity})
    await wait(id=>flight.s.astronaut.done===id&&world.orbitInput===world,id)
    await page.evaluate(()=>{window.stopAt=4.12})
  }
  assert(await page.evaluate(()=>flight.s.astronaut.core))
  assert.deepEqual(issues,[])
  console.log('Both cores completed at',viewport)
}finally{
  if(issues.length)console.error(issues.slice(0,5))
  await browser.close()
}
