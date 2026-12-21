// Verify a direct Present GET and opening a link copied at pause offline.
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
import {chromium} from 'playwright'
import {directStart} from './flight-start.mjs'

const base=process.argv[2]??'http://127.0.0.1:'+(process.env.PORT??4197)+'/'
const dir=process.env.CHECK_DIR??'artifacts/checks/presentation-time'
mkdirSync(dir,{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true})
const context=await browser.newContext({viewport:{width:1280,height:768}})
const pg=await context.newPage(),issues=[]
const wait=fn=>pg.waitForFunction(fn,null,{timeout:65000})
const saved=()=>pg.evaluate(()=>localStorage.getItem('apollo11:flight.v1'))
pg.on('pageerror',e=>issues.push(e.message))
pg.on('console',e=>{if(['warning','error'].includes(e.type()))issues.push(e.text().slice(0,200))})
await directStart(pg)
await pg.addInitScript(()=>{
  // The test must not affect the host clipboard.
  Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{
    if(location.search.includes('deny'))throw Error('No clipboard')
    window.copy=text
  }}})
  new MutationObserver((_,observer)=>{
    if(!document.querySelector('.hud.presentation')||!window.flight)return
    observer.disconnect()
    const s=flight.s
    window.opening={time:s.time,phase:s.phase,auto:flight.autoPlay}
  }).observe(document,{subtree:true,childList:true})
})
try{
  await pg.goto(new URL('?diagnostics&chapter=park',base).href)
  await wait(()=>window.r?.ready&&document.documentElement.dataset.offline==='ready')
  await pg.click('.launch')
  await wait(()=>window.flight&&localStorage.getItem('apollo11:flight.v1'))
  // The previous interactive page writes a final checkpoint on pagehide.
  await pg.goto('about:blank')
  let initial
  await context.setOffline(true)
  const check=async(query,seconds,scene,tag)=>{
    await pg.goto(new URL(query+'&diagnostics',base).href)
    await wait(()=>window.opening||document.querySelector('#status.broken'))
    const opened=await pg.evaluate(()=>window.opening??document.querySelector('#status')?.textContent)
    console.log('open',tag,JSON.stringify(opened))
    if(!initial){
      initial=await saved()
      assert.equal(JSON.parse(initial).s.phase,'park')
    }
    assert(Math.abs(opened.time-seconds)<.00051,query+' opened at '+opened.time)
    assert(opened.auto)
    if(scene)assert.equal(opened.phase,scene)
    await wait(()=>+getComputedStyle(document.querySelector('.present-clock')).opacity>.6)
    await pg.screenshot({path:dir+'/'+tag+'.png'})
    await wait(()=>flight.s.time>opening.time+.35||flight.s.phase==='complete')
    await pg.keyboard.press('Escape')
    await pg.waitForSelector('.presentation-pause')
    const time=await pg.evaluate(()=>flight.s.time)
    assert(await saved()===initial,'Presentation changed the flight save')
    return time
  }
  const time=await check('?present&chapter=park&t=T+102:45:32.125',369932.125,'final','final')
  await pg.click('#copy-presentation')
  await wait(()=>window.copy)
  const link=await pg.evaluate(()=>window.copy)
  console.log('copied',link,'at',time)
  assert(link.startsWith(base+'?present&t=102:'))
  assert(!link.includes('diagnostics'))
  await check(link,time,'final','again')
  await check('?present&t=-000:00:04&deny',-4,'count','count')
  await pg.click('#copy-presentation')
  const field=pg.locator('.presentation-pause input')
  assert.match(await field.inputValue(),/\?present&t=-000:/)
  await check('?present&t=109:24:13',393853,'eva','first-step')
  await check('?present&t=045:00:00',162000,'outward','coast')
  await pg.goto(new URL('?present&t=196:00:00&diagnostics',base).href)
  await wait(()=>document.querySelector('#status')?.textContent.includes('102:43:22'))
  assert(!await pg.evaluate(()=>window.flight))
  assert(await saved()===initial,'Presentation changed the flight save')
  assert.deepEqual(issues,[])
  console.log('Exact start, playback, copy, reopen, manual copy and invalid link passed offline. Save unchanged.')
}finally{
  if(issues.length)console.log(issues)
  await browser.close()
}
