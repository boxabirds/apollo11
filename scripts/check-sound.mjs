// Validate the offline mixer on desktop and phone viewports, including
// the old-default migration, live gain controls and radio key waveform.
import {chromium} from 'playwright'
import {acceptBriefing} from './flight-start.mjs'
import {mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
const base=process.argv[2]??'http://127.0.0.1:4197/'
const out='artifacts/checks'
mkdirSync(out,{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true})
try{
 for(const mobile of [false,true]){
  const issues=[]
  const ctx=await browser.newContext({viewport:mobile?{width:375,height:812}:{width:1366,height:828},hasTouch:mobile,isMobile:mobile})
  const page=await ctx.newPage()
  page.on('pageerror',e=>issues.push(String(e)))
  page.on('console',m=>{if(['error','warning'].includes(m.type()))issues.push(m.text().slice(0,200))})
  const wait=(fn,arg)=>page.waitForFunction(fn,arg,{timeout:90000})
  const ready=()=>wait(()=>window.r?.ready&&document.documentElement.dataset.offline==='ready')
  const click=id=>page.locator('button[data-do="'+id+'"]').first().click({timeout:4500})
  const level=page.locator('[data-slider=musicVolume]')
  const master=page.locator('[data-slider=volume]')
  await page.goto(base+'?chapter=ready&diagnostics')
  await ready()
  await ctx.setOffline(true)
  await page.evaluate(v=>localStorage.setItem('apollo11:settings',JSON.stringify({musicVolume:v,volume:.64,flag:'gb'})),mobile?.17:.42)
  await page.reload();await ready()
  await click('sound')
  assert.equal(await level.inputValue(),mobile?'0.17':'0.1764')
  assert.equal(await master.inputValue(),'0.64')
  await page.locator('#music').uncheck()
  assert(await level.isDisabled())
  await page.locator('#music').check()
  await master.fill('.5')
  await level.fill('.42')
  await click('preview')
  await wait(()=>mixer.previewSource?.buffer)
  const tones=await page.evaluate(()=>{
    const buf=mixer.previewSource.buffer
    const samples=buf.getChannelData(0)
    const f=start=>{
      const a=Math.round(.19*buf.sampleRate)
      let n=0,sum=0
      for(let i=start;i<start+a;i++){
        if(samples[i]<=0&&samples[i+1]>0)n++
        sum+=samples[i]*samples[i]
      }
      return [n*buf.sampleRate/a,Math.sqrt(sum/a)]
    }
    return [f(Math.round(.01*buf.sampleRate)),f(samples.length-Math.round(.23*buf.sampleRate)),buf.duration]
  })
  console.log(mobile?'touch':'desktop',await page.evaluate(()=>document.documentElement.dataset.bundle),tones)
  for(const i of [0,1]){
    assert.ok(Math.abs(tones[i][0]-(i?2475:2525))<6)
    assert.ok(tones[i][1]>.05&&tones[i][1]<.09)
  }
  await page.locator('#tones').uncheck()
  await click('preview')
  await wait(()=>mixer.previewSource?.buffer)
  assert.ok(Math.abs(tones[2]-await page.evaluate(()=>mixer.previewSource.buffer.duration)-.548)<.00015)
  await page.locator('#tones').check()
  await click('close')
  await page.reload();await ready()
  await click('settings')
  assert.equal(await level.inputValue(),'0.42')
  assert.equal(await master.inputValue(),'0.5')
  await click('close')
  await click('start')
  await acceptBriefing(page)
  await wait(()=>window.flight?.s.phase==='ready')
  await click('act')
  await wait(()=>mixer.music?.current?.source?.buffer)
  await click('sound')
  const when=await page.evaluate(()=>flight.s.time)
  await level.fill('.252')
  await master.fill('.77')
  await wait(()=>Math.abs(mixer.music.level.gain.value-.252)<.002&&Math.abs(mixer.master.gain.value-.77)<.002)
  await page.screenshot({path:out+'/sound-'+(mobile?'phone':'flight')+'.png'})
  await page.locator('#music').uncheck()
  await wait(()=>!mixer.music.current)
  await page.locator('#music').check()
  await wait(()=>mixer.music.current)
  await page.locator('#audio').uncheck()
  await wait(()=>mixer.master.gain.value<.005)
  assert(await page.locator('[data-do=preview]').isDisabled())
  await page.locator('#audio').check()
  assert.equal(when,await page.evaluate(()=>flight.s.time))
  await click('close')
  await wait(t=>flight.s.time>t,when)
  if(mobile){
    await page.setViewportSize({width:812,height:375})
    await click('sound')
    await page.screenshot({path:out+'/sound-landscape.png'})
    assert.ok(await page.evaluate(()=>{const p=document.querySelector('.sound .panel-main');return p.clientHeight+2>=p.scrollHeight}))
    await click('close')
  }
  await page.keyboard.press('m')
  await wait(()=>mixer.master.gain.value<.005)
  await page.keyboard.press('m')
  await wait(()=>mixer.master.gain.value>.76)
  // Reach full Settings with the flight still on screen. The held clock must
  // resume in place, and the live track must not restart on gain changes.
  const sizes=mobile?[[320,568],[375,812],[390,844],[568,320],[844,390]]:[[1366,828]]
  for(const [width,height] of sizes){
    await page.setViewportSize({width,height})
    await wait(w=>window.innerWidth===w,width)
    await page.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok()))))
    const bad=await page.evaluate(()=>Array.from(document.querySelectorAll('.hud-head button')).filter(b=>{
      const r=b.getBoundingClientRect()
      return r.width&&(r.x<0||r.right>innerWidth+.1||!b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)))
    }).map(b=>b.dataset.do))
    assert.deepEqual(bad,[],'Off-screen controls at '+width+': '+bad)
    await page.screenshot({path:out+'/settings-hud-'+width+'.jpg',quality:88})
    await page.evaluate(()=>{window.beforeTrack=mixer.music.current})
    await click('settings')
    const at=await page.evaluate(()=>flight.s.time)
    await level.fill('.311')
    await master.fill('.58')
    await wait(()=>mixer.ctx.state==='running'&&Math.abs(mixer.music.level.gain.value-.311)<.002&&Math.abs(mixer.master.gain.value-.58)<.002)
    assert.equal(at,await page.evaluate(()=>flight.s.time))
    assert.ok(await page.evaluate(()=>window.beforeTrack===mixer.music.current&&!!mixer.music.current))
    assert.equal(await page.locator('#musicVolume-percent').textContent(),'31.1%')
    if(width===390||!mobile)await page.screenshot({path:out+'/settings-'+width+'.jpg',quality:90})
    await click('close')
    await wait(t=>flight.s.time>t,at)
  }
  await page.keyboard.press(',')
  await wait(()=>document.querySelector('.preferences #quality'))
  await page.locator('#music').uncheck()
  await wait(()=>!mixer.music.current)
  await page.locator('#music').check()
  await wait(()=>mixer.music.current)
  await page.keyboard.press('Escape')
  await click('pause')
  await wait(()=>mixer.ctx.state==='suspended')
  await page.locator('.menu-list [data-do=settings]').click()
  await wait(()=>mixer.ctx.state==='running')
  assert.equal(await level.inputValue(),'0.311')
  await click('close')
  await wait(()=>mixer.ctx.state==='suspended')
  await click('close')
  await wait(()=>mixer.ctx.state==='running')
  await page.reload();await ready()
  await click('settings')
  assert.equal(await level.inputValue(),'0.311')
  assert.equal(await master.inputValue(),'0.58')
  await ctx.close()
  assert.deepEqual(issues,[])
 }
}finally{await browser.close()}
