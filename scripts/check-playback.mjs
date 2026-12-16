// Rewind a live coast, then scrub elsewhere and restore the
// exact starting point from disk. The page stays offline after setup.
import {chromium} from 'playwright'
import {directStart} from './flight-start.mjs'
import {mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
const env=process.env
const base=process.argv[2]??'http://127.0.0.1:'+(env.PORT??4197)+'/'
const dir=env.CHECK_DIR??'artifacts/checks/playback'
mkdirSync(dir,{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true})
async function check(phone){
  const viewport=phone?{width:390,height:844}:{width:1366,height:768}
  const context=await browser.newContext({viewport,hasTouch:phone,isMobile:phone,deviceScaleFactor:phone?2:1})
  const page=await context.newPage(),errors=[]
  const tag=phone?'phone':'desktop'
  const capture=name=>page.screenshot({path:dir+'/'+tag+'-'+name+'.jpg',quality:93})
  page.on('console',m=>{if(['warning','error'].includes(m.type()))errors.push(m.text().slice(0,240))})
  page.on('pageerror',e=>errors.push(e.message))
  page.setDefaultTimeout(20000)
  const key=k=>page.keyboard.press(k)
  const wait=(fn,arg)=>page.waitForFunction(fn,arg)
  const ready=()=>page.waitForFunction(()=>window.r?.ready&&document.documentElement.dataset.offline==='ready',null,{timeout:60000})
  const click=async(q,pos)=>phone?page.locator(q).tap({position:pos}):page.locator(q).click({position:pos})
  const act=id=>click('[data-do="'+id+'"]')
  const done=()=>wait(()=>document.querySelector('.hud.frozen:not(.scrubbing) [data-mode=Play]'))
  const state=()=>page.evaluate(()=>JSON.parse(JSON.stringify(flight.s)))
  const stamp=()=>page.evaluate(()=>flight.s.time)
  const saved=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('apollo11:flight.v1')))
  try{
    await directStart(page)
    await page.goto(new URL('?diagnostics&chapter=park',base).href)
    await ready()
    await context.setOffline(true)
    await page.reload()
    await ready()
    await act('start')
    // Ten seconds of play have to be on record. Hold the clock at 1x.
    await page.evaluate(()=>{flight.rate=1})
    await wait(()=>window.flight?.s.age>11.4)
    await act('play')
    await done()
    const live=await state()
    console.log(tag,'pause',live.phase,live.time)
    assert.equal(await page.locator('.rate').textContent(),'Paused')
    await page.waitForTimeout(320)
    assert.equal(await stamp(),live.time)
    await act('rewind')
    await done()
    const earlier=await state()
    console.log(tag,'rewind',earlier.time)
    assert(Math.abs(earlier.time-live.time+10)<.19)
    assert(Math.abs(earlier.orbit.theta-live.orbit.theta)>.001)
    assert.deepEqual((await saved()).origin.s,live)
    await act('forward')
    await done()
    assert.deepEqual(await state(),live)
    await capture('live')
    // A drag can be cancelled even after the reconstruction has finished.
    const rail=page.locator('#scrub')
    const {x,y,width,height}=await rail.boundingBox()
    const at=u=>({x:Math.round(u*width),y:Math.round(height/2)})
    if(!phone){
      await page.mouse.move(x+width*.09,y+height/2)
      await page.mouse.down()
      await page.mouse.move(x+width*.38,y+height/2,{steps:13})
      await wait(()=>document.querySelector('.hud.scrubbing'))
      await page.waitForTimeout(420)
      await capture('preview')
      await key('Escape')
      await page.mouse.up()
      await done()
      assert.deepEqual(await state(),live)
      await page.mouse.move(x+width*.1,y+height/2)
      await page.mouse.down()
      await page.mouse.move(x+width*.83,y+height/2,{steps:22})
      await page.mouse.move(x+width*.5,y+height/2,{steps:11})
      await page.mouse.up()
    }else await click('#scrub',at(.5))
    await done()
    const destination=await stamp()
    assert(destination>370000&&destination<409000,'unexpected thumb position '+destination)
    assert(Math.abs(await rail.evaluate(e=>Number(e.value))-.5)<.02)
    console.log(tag,'dragged',destination)
    await capture('scrub')
    const step=async(k,delta)=>{
      const start=await stamp()
      if(k.startsWith('Arrow')||k.startsWith('Page'))await rail.focus()
      await key(k)
      await done()
      const difference=await stamp()-start
      assert(Math.abs(difference-delta)<.002,k+' moved '+difference)
    }
    await step('ArrowLeft',-1)
    await step('PageUp',3600)
    await step('Shift+BracketLeft',-60)
    await step('BracketRight',10)
    // Burst navigation must keep only the last worker result.
    const before=await stamp()
    await page.evaluate(()=>{
      for(const c of ['forward','forward','rewind','forward'])
        document.querySelector('[data-do='+c+']').click()
    })
    await done()
    assert(Math.abs(await stamp()-before-20)<.002)
    const paused=await stamp()
    console.log(tag,'stepped',paused)
    await page.reload();await ready()
    await act('resume');await done()
    assert.equal(await stamp(),paused)
    await click('#clock')
    await act('returnFlight')
    await page.waitForSelector('.time-arrival')
    assert.deepEqual(await state(),live)
    assert.equal((await saved()).origin,undefined)
    await click('.time-arrival [data-do=close]')
    await wait(()=>flight.s.time>0)
    await page.goto(new URL('?diagnostics&chapter=return',base).href)
    await ready()
    await act('start')
    await wait(()=>window.flight?.s.phase==='return')
    const visit=await state()
    assert(visit.astronaut.prints.length>1100)
    await click('#clock')
    await page.fill('#time-get','195:26:15')
    await page.locator('#time-get').press('Enter')
    await page.waitForSelector('.time-arrival')
    const data=await saved()
    assert(data.sole64.length>40)
    assert.equal(data.s.phase,'splash')
    console.log(tag,'pooled return checkpoint',visit.astronaut.prints.length,JSON.stringify(data).length)
    await page.reload();await ready()
    await act('resume')
    await click('.time-arrival [data-do=timeline]')
    await act('returnFlight')
    await page.waitForSelector('.time-arrival')
    assert.deepEqual((await state()).astronaut.prints,visit.astronaut.prints)
    // Simulate localStorage being full as we leave the surface. Keep the
    // last durable save and test the in-tab resume path independently.
    await page.evaluate(()=>{
      window.storageWrite=Storage.prototype.setItem
      Storage.prototype.setItem=function(k,v){
        if(k==='apollo11:flight.v1')throw new DOMException('storage full','QuotaExceededError')
        return storageWrite.call(this,k,v)
      }
    })
    await click('.time-arrival [data-do=close]')
    await click('#act')
    await wait(()=>flight.s.phase==='rise')
    await page.waitForSelector('#save-note')
    await key('Escape')
    const climb=await stamp()
    assert.equal((await saved()).s.phase,'return')
    await act('quit')
    await act('resume')
    await wait(t=>window.flight?.s.phase==='rise'&&flight.s.time>=t,climb)
    await page.evaluate(()=>Storage.prototype.setItem=storageWrite)
    await key('Escape')
    await page.waitForSelector('#save-note',{state:'hidden'})
    const written=await saved()
    assert.equal(written.s.phase,'rise')
    await page.reload();await ready();await act('resume')
    await wait(t=>window.flight?.s.phase==='rise'&&flight.s.time>=t,written.s.time)
    assert.deepEqual((await state()).astronaut.prints,visit.astronaut.prints)
    console.log(tag,'quota fallback and recovery passed')
    assert.deepEqual(errors,[])
    console.log(tag,'playback and stored footprints passed')
  }catch(e){
    console.error(errors,await page.evaluate(()=>[window.flight?.s.phase,window.flight?.s.time,
      document.querySelector('#app')?.className,document.querySelector('#clock')?.textContent,
      document.activeElement?.id]))
    await capture('failure')
    throw e
  }finally{await context.close()}
}
try{
  if(!env.TOUCH)await check(false)
  if(!env.DESKTOP)await check(true)
}finally{await browser.close()}
