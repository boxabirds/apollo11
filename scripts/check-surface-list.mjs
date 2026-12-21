// PORT=4197 node --import tsx scripts/check-surface-list.mjs
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
import {chromium} from 'playwright'
import {directStart} from './flight-start.mjs'
import {surfaceWork} from '../src/flight/surfaceWork.ts'

const env=process.env,out=env.CHECK_DIR||'artifacts/tasks'
mkdirSync(out,{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true})
const url='http://127.0.0.1:'+(env.PORT||4197)+'/'
async function check(touch){
  const prefix=touch?'phone-':'desk-'
  const viewport=touch?{width:390,height:844}:{width:1224,height:756}
  const ctx=await browser.newContext({viewport,hasTouch:touch})
  const page=await ctx.newPage(),issues=[]
  page.setDefaultTimeout(18000)
  page.on('console',m=>{if(['error','warning'].includes(m.type()))issues.push(m.text())})
  page.on('pageerror',e=>issues.push(String(e)))
  const click=sel=>touch?page.locator(sel).tap():page.locator(sel).click()
  const snap=name=>page.screenshot({path:out+'/'+prefix+name+'.jpg',quality:85,type:'jpeg'})
  const wait=(fn,arg)=>page.waitForFunction(fn,arg)
  const open=async()=>{
    if(touch)await click('#cuff-picker')
    else await page.keyboard.press('Shift+t')
    await wait(()=>document.querySelector('#cuff-panel').matches(':popover-open'))
  }
  const progress=time=>page.evaluate(time=>{
    const m=flight,s=m.s,a=s.astronaut
    m.advance=()=>{}
    for(let i=0;i<60*470;i++){
      if((a.windAt??0)>=time)return
      if(s.hold||!a.move&&!a.work&&i%15===0)m.act()
      m.step(1/60)
    }
    throw new Error('Could not reach the TV sweep')
  },time)
  const room=async()=>{
    const over=await page.evaluate(()=>{
      const result=[]
      const controls=['#cuff-picker','#crew-picker','.tools','#phase-name']
      const panel=document.querySelector('#cuff-panel').getBoundingClientRect()
      if(innerHeight>480&&panel.top<document.querySelector('#crew-picker').getBoundingClientRect().bottom)result.push(['panel covers Views'])
      const controlsAt=controls.map(q=>document.querySelector(q).getBoundingClientRect())
      for(let i=0;i<controlsAt.length;i++){
        const a=controlsAt[i]
        for(let j=0;j<i;j++){
          const b=controlsAt[j]
          if(a.left<b.right&&a.right>b.left&&a.bottom>b.top&&a.top<b.bottom)result.push([controls[i],controls[j]])
        }
      }
      for(const q of [...controls,'#cuff-panel','.task-bar button','.task-scroll','.surface-list th','.surface-list td']){
        for(const n of document.querySelectorAll(q)){
          const b=n.getBoundingClientRect()
          if(b.left<-.5||b.right>innerWidth+.5||n.scrollWidth>n.clientWidth+1||q==='#cuff-panel'&&(b.top<0||b.bottom>innerHeight))result.push([q,n.textContent.slice(0,20),b.left,b.right,n.scrollWidth,n.clientWidth])
        }
      }
      return result
    })
    assert.deepEqual(over.slice(0,5),[])
  }
  try{
    await directStart(page)
    await page.goto(url+'?diagnostics&eva=station')
    await page.waitForFunction(()=>window.r?.ready&&document.documentElement.dataset.offline==='ready',null,{timeout:90000})
    await ctx.setOffline(true)
    await click('[data-do=start]')
    await wait(()=>window.flight?.s.phase==='eva')
    console.log(prefix,await page.evaluate(()=>document.documentElement.dataset.bundle))
    await progress(11.9)
    await wait(()=>!document.querySelector('#crew-picker').hidden)
    const stamp=()=>page.evaluate(()=>JSON.stringify(flight.s.astronaut))
    const before=await stamp()
    await open()
    await wait(()=>document.querySelector('.task-scroll').scrollTop>0)
    const active=()=>page.locator('#cuff-panel tr[data-state=doing]').evaluateAll(ns=>ns.map(n=>n.dataset.task))
    assert.deepEqual(await active(),['tv-pan','weigh-bag'])
    assert.equal(await page.locator('#cuff-panel .flown').getAttribute('data-role'),'commander')
    assert.equal(await page.locator('#cuff-panel [data-task]').count(),surfaceWork.length)
    await snap('both');await room()
    await page.keyboard.press('Shift+Tab')
    await page.keyboard.press('Tab')
    assert.equal(await page.locator('#app.bare').count(),0)
    if(touch){
      for(const [name,width,height] of [['narrow',320,568],['landscape',844,390],['short',667,375]]){
        await page.setViewportSize({width,height})
        await click('#task-current')
        await snap(name);await room()
      }
      await page.setViewportSize(viewport)
    }
    assert.equal(await stamp(),before)
    await page.locator('.task-scroll').evaluate(e=>e.scrollTop=0)
    await progress(69.4)
    await wait(()=>document.querySelector('#cuff-panel [data-task="foil-pictures"]')?.dataset.state==='doing')
    assert.equal(await page.locator('.task-scroll').evaluate(e=>e.scrollTop),0)
    assert.deepEqual(await active(),['foil-pictures','check-shadow'])
    await click('#task-current')
    await wait(()=>document.querySelector('.task-scroll').scrollTop>0)
    await snap('photos')
    await page.keyboard.press('Escape')
    await wait(()=>!document.querySelector('#cuff-panel').matches(':popover-open'))
    await click('#crew-picker')
    await wait(()=>document.querySelector('#crew-views').matches(':popover-open'))
    await click('[data-do="crew-view:4"]')
    await wait(()=>world.mode===4&&world.moonMove.progress===1)
    await open()
    assert.equal(await page.locator('#cuff-panel .flown').getAttribute('data-role'),'commander')
    await page.evaluate(()=>flight.setAutoPlay(true))
    await wait(()=>!document.querySelector('#cuff-panel .flown'))
    await snap('watch')
    await page.keyboard.press('k')
    await wait(()=>document.querySelector('.study')&&!document.querySelector('#cuff-panel').matches(':popover-open'))
    await click('[data-guide=library]')
    await page.fill('#study-query','cuff')
    await click('[data-topic=surface-checklist]')
    await wait(()=>document.querySelector('.study [data-task=foil-pictures]')?.dataset.state==='doing')
    await page.locator('.study [data-task=foil-pictures]').evaluate(n=>n.scrollIntoView({block:'center'}))
    await snap('learn')
    await page.goto(url+'?learn=surface-checklist')
    await page.waitForSelector('.study .surface-list')
    assert.equal(await page.locator('.study .surface-list [data-state]').count(),0)
    assert.equal(await page.locator('.study [data-task]').count(),surfaceWork.length)
    await page.locator('.study .surface-list').evaluate(n=>n.scrollIntoView())
    await snap('reference')
    assert.deepEqual(issues,[])
    console.log('passed',viewport)
  }catch(e){
    console.log('issues',issues.slice(0,3))
    await snap('failure').catch(()=>{})
    throw e
  }finally{await ctx.close()}
}
try{
  if(!env.TOUCH)await check(false)
  if(!env.DESK)await check(true)
}finally{await browser.close()}
