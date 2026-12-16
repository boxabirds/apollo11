// Fresh profiles, real Start, two separately saved briefings, real EVA
// inputs and source badges. Exercise offline reloads without test prefs.
import {chromium} from 'playwright'
import {mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
const base=process.argv[2]??'http://127.0.0.1:'+(process.env.PORT??4197)+'/'
const dir=process.env.CHECK_DIR??'artifacts/checks/briefings'
mkdirSync(dir,{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true})
const mobile=!!Number(process.env.TOUCH)
const viewport=mobile?{width:390,height:844}:{width:1420,height:845}
const tag=mobile?'phone-':'desktop-'
const ctx=await browser.newContext({isMobile:mobile,hasTouch:mobile,deviceScaleFactor:1,viewport})
const p=await ctx.newPage(),issues=[]
p.setDefaultTimeout(15000)
p.on('pageerror',e=>issues.push(e.message))
p.on('console',e=>{if(['warning','error'].includes(e.type()))issues.push(e.text().slice(0,155))})
const wait=(fn,arg,timeout=15000)=>p.waitForFunction(fn,arg,{timeout})
const ready=()=>wait(()=>window.r?.ready&&document.documentElement.dataset.offline==='ready',null,65000)
const click=q=>mobile?p.tap(q):p.click(q)
const control=name=>click('button[data-do="'+name+'"]')
const photo=name=>p.screenshot({path:dir+'/'+tag+name+'.png'})
const preferences=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('apollo11:settings')))
async function brief(kind){
  await wait(k=>document.querySelector('.introduction')?.dataset.briefing===k,kind)
  const body=await p.locator('.introduction').innerText()
  assert(body.includes('Don’t show again'))
  assert.equal(await p.isChecked('#skip-briefing'),false)
  assert.equal(await p.evaluate(()=>document.activeElement?.dataset.do),'begin')
  const list=kind==='flightBriefing'?['3D','Learn','Cockpit','NASA','AI','clock']:
    mobile?['stick','sidestep','Lope','Jump','action']:['W','S','A','D','Q','E','Shift','Space','Enter']
  for(const label of list)assert(body.toLowerCase().includes(label.toLowerCase()),label)
  const check=async()=>{
    const size=await p.locator('.introduction').evaluate(el=>{
      const area=el.querySelector('.panel-main'),r=el.getBoundingClientRect()
      const small=matchMedia('(max-width:570px),(max-height:725px)').matches
      const wide=matchMedia('(max-height:475px) and (min-width:615px)').matches
      const heading=el.querySelector('h2'),rows=el.querySelectorAll('h3')
      const pixels=node=>parseFloat(getComputedStyle(node).fontSize)
      const readable=pixels(heading)===(wide?46:small?52:60)&&rows.length===5&&
        [...rows].every(row=>pixels(row)===(small?30:32))
      const buttons=[...el.querySelectorAll('button,input')].every(node=>{
        const rect=node.getBoundingClientRect()
        return rect.left>=r.left&&rect.right<=r.right&&rect.top>=r.top&&rect.bottom<=r.bottom
      })
      return {readable,buttons,usable:area.clientHeight,fits:r.top>=-.5&&r.left>=0&&r.bottom<=innerHeight+.5&&r.right<=innerWidth+.5,
        overflow:Math.max(el.scrollWidth-el.clientWidth,area.scrollWidth-area.clientWidth),
        scroll:area.scrollHeight-area.clientHeight}
    })
    assert(size.fits&&size.readable&&size.buttons&&size.usable>95&&size.overflow<=1,JSON.stringify(size))
    return size.scroll
  }
  const scroll=await check()
  console.log(kind,'hidden text height',scroll)
  await photo(kind)
  if(mobile){
    for(const [width,height] of [[844,390],[740,360],[615,375],[568,320],[320,568],[360,640],[430,932]]){
      await p.setViewportSize({width,height})
      await check()
      if(width===844)await photo(kind+'-wide')
      else if([320,568].includes(width))await photo(kind+'-'+width)
    }
    await p.setViewportSize(viewport)
  }
}
try{
  await p.goto(new URL('?diagnostics&eva=contingency',base).href)
  await ready()
  await ctx.setOffline(true)
  await control('start')
  await brief('flightBriefing')
  assert(await p.evaluate(()=>!window.flight))
  await click('#skip-briefing')
  await control('begin')
  await brief('walkBriefing')
  let options=await preferences()
  assert(!options.flightBriefing&&options.walkBriefing)
  const met=await p.evaluate(()=>flight.s.time)
  await p.waitForTimeout(270)
  assert.equal(await p.evaluate(()=>flight.s.time),met)
  await control('begin')
  await wait(()=>flight.s.time>0&&flight.s.astronaut.ladder===1&&!document.querySelector('.introduction'))
  if(!mobile){
    // Player jumps can come in the middle of the powder description.
    // Keep the original tape, and resume it after the short replay.
    await p.evaluate(()=>flight.say('outside'))
    // A new AudioContext may stay suspended until its output device wakes.
    // Measure the recording, so a successful resume must have a positive offset.
    await wait(()=>mixer.current?.line==='outside'&&mixer.playing&&mixer.ctx.currentTime-mixer.voiceStart>.37)
  }
  const jump=async n=>{
    await wait(()=>flight.s.astronaut.landedAgo>.3&&!flight.s.astronaut.h)
    if(mobile)await click('.jump')
    else await p.keyboard.press('Space')
    await wait(k=>flight.s.astronaut.jumps===k,n)
  }
  await jump(1)
  await wait(()=>mixer.current?.tape==='jumpLaugh'&&mixer.playing)
  const sound=await p.evaluate(()=>[mixer.playing.buffer.duration,flight.s.astronaut.h,document.querySelector('#radio').innerText])
  assert(sound[0]>.68&&sound[0]<.8&&sound[1]>0&&/tape replay/i.test(sound[2]),sound)
  await photo('replay')
  if(!mobile){
    await wait(()=>mixer.current?.line==='outside'&&mixer.current?.offset>0&&mixer.playing)
    await p.evaluate(()=>mixer.clearRadio())
  }
  await jump(2)
  await wait(()=>mixer.current?.line==='jump'&&mixer.current?.mode==='guidance')
  await wait(()=>!mixer.current)
  await control('sound');await p.uncheck('#captions');await control('close')
  await jump(3)
  await wait(()=>mixer.current?.reaction==='woo'&&mixer.playing)
  await wait(()=>/AI · CDR/i.test(document.querySelector('#radio.voice-badge')?.innerText))
  await photo('ai')
  assert.equal(await p.evaluate(()=>flight.s.log.filter(x=>x.delivered?.some(y=>y.tape==='jumpLaugh')).length),1)
  await control('sound');await p.uncheck('#generated');await control('close')
  await jump(4);await jump(5)
  assert(!await p.evaluate(()=>mixer.current?.reaction))
  await p.reload();await ready()
  await control('start');await brief('walkBriefing')
  await click('#skip-briefing');await control('begin')
  options=await preferences()
  assert(!options.flightBriefing&&!options.walkBriefing)
  await p.reload();await ready()
  await control('settings');await p.check('#flightBriefing');await control('close')
  await control('start');await brief('flightBriefing')
  await control('begin')
  await wait(()=>window.flight?.s.phase==='eva'&&flight.s.age>0)
  await p.waitForTimeout(380)
  assert(!await p.$('.introduction'))
  await p.reload();await ready()
  await control('settings');await p.check('#walkBriefing');await p.check('#auto-play');await control('close')
  await control('start');await wait(()=>window.flight?.autoPlay)
  await p.waitForTimeout(410)
  assert(!await p.$('.introduction'))
  assert.deepEqual(issues,[])
  console.log(tag,await p.evaluate(()=>document.documentElement.dataset.bundle),'offline Start, controls, replay, AI, independent preferences and Auto play passed')
}finally{await browser.close()}
