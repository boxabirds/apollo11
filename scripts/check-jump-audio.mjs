// Run against a packaged build. The context is offline before the reload
// that starts the EVA. Use real jumps for the handoff and cached MP3s to
// reproduce decode races independently of network and processor speed.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {directStart} from './flight-start.mjs'

const base=process.argv[2]??'http://127.0.0.1:4197/'
const browser=await chromium.launch({channel:'chrome',headless:true})
async function check(width,height,captions){
  const mobile=width<760
  const context=await browser.newContext({viewport:{width,height},isMobile:mobile,hasTouch:mobile})
  const p=await context.newPage(),issues=[]
  p.on('pageerror',e=>issues.push(e.message))
  p.on('console',m=>{if(['error','warning'].includes(m.type()))issues.push(m.text().slice(0,220))})
  const wait=fn=>p.waitForFunction(fn,null,{timeout:25000})
  const ready=()=>wait(()=>window.r?.ready&&document.documentElement.dataset.offline==='ready')
  const act=name=>p.locator('button[data-do="'+name+'"]').first().click()
  const grounded=()=>wait(()=>flight.s.astronaut.landedAgo>.3&&!flight.s.astronaut.h)
  const silent=()=>p.evaluate(()=>!mixer.pendingJump&&!mixer.current&&!mixer.playing&&!mixer.queue.length&&document.querySelector('#radio').hidden)
  const jump=()=>mobile?p.tap('.jump'):p.keyboard.press('Space')
  try{
    await directStart(p,{captions})
    await p.goto(new URL('?diagnostics&eva=contingency',base).href)
    await ready()
    await context.setOffline(true)
    await p.reload()
    await ready()
    await act('start')
    await wait(()=>window.flight?.s.phase==='eva'&&mixer.ctx.state==='running'&&mixer.music?.current)
    await grounded()
    await p.evaluate(()=>{
      window.score=mixer.music.current.source
      flight.say('outside')
    })
    await wait(()=>mixer.current?.line==='outside'&&mixer.playing&&mixer.ctx.currentTime-mixer.voiceStart>.37)
    await p.evaluate(()=>{
      window.boots=mixer.playing
      window.start=mixer.voiceStart
      boots.addEventListener('ended',()=>{window.endedAt=mixer.ctx.currentTime})
    })
    await jump()
    await wait(()=>mixer.current?.tape==='jumpLaugh'&&mixer.playing)
    const handoff=await p.evaluate(()=>{
      const call=mixer.queue[0]
      return {
        score:mixer.music.current.source===score,clip:mixer.playing.buffer.duration,
        radio:document.querySelector('#radio').innerText,offset:call?.offset,
        sampledAt:mixer.lastReaction-start,retained:call?.prepared===boots.buffer,
        airborne:flight.s.astronaut.h>0
      }
    })
    assert(handoff.airborne&&handoff.score&&handoff.retained)
    assert(Math.abs(handoff.clip-.726)<.015)
    assert(Math.abs(handoff.offset-handoff.sampledAt)<.03&&handoff.offset>.36)
    assert.match(handoff.radio,/tape replay · armstrong/i)
    await wait(()=>mixer.current?.line==='outside'&&mixer.playing&&mixer.current.offset>0)
    const resumed=await p.evaluate(()=>{
      const radio=document.querySelector('#radio'),rect=radio.getBoundingClientRect()
      const blocked=[...document.querySelectorAll('.readouts,.jump,#steer,.hud-foot .order')].some(node=>{
        const b=node.getBoundingClientRect()
        return b.width>0&&b.height>0&&b.left<rect.right&&b.right>rect.left&&b.top<rect.bottom&&b.bottom>rect.top
      })
      return {
        radio:radio.innerText,held:radio.querySelector('.prior-reaction')?.innerText,
        fits:!blocked&&rect.left>=0&&rect.top>=0&&rect.right<=innerWidth&&rect.bottom<=innerHeight&&radio.scrollWidth<=radio.clientWidth+1,
        score:mixer.music.current.source===score,same:mixer.playing.buffer===boots.buffer,
        ended:endedAt<mixer.ctx.currentTime,offset:mixer.current.offset,
        repeats:flight.s.log.filter(e=>e.delivered?.some(c=>c.reaction==='laugh')).length
      }
    })
    assert(resumed.fits&&resumed.ended&&resumed.same&&resumed.score,JSON.stringify(resumed))
    assert.equal(resumed.offset,handoff.offset)
    assert.equal(resumed.repeats,1)
    assert.match(resumed.held,/Earlier · Tape replay · Armstrong/i)
    assert.equal(/fine layers/.test(resumed.radio),captions)
    await wait(()=>!document.querySelector('#radio .prior-reaction'))
    const duration=await p.evaluate(()=>mixer.ctx.currentTime-mixer.lastReaction)
    assert(duration>1.84&&duration<3.9,'source visible '+duration+' seconds')
    assert.equal(await p.locator('#radio').isVisible(),captions)
    await grounded()
    await jump()
    await wait(()=>flight.s.astronaut.jumps===2)
    assert(await p.evaluate(()=>!mixer.queue.length&&mixer.playing.buffer===boots.buffer&&mixer.music.current.source===score))
    console.log(width+'x'+height,'same tape and score, resume at',handoff.offset.toFixed(3),'s, label held',duration.toFixed(2),'s')
    if(mobile){
      assert.deepEqual(issues,[])
      return
    }
    // An inaudible second-jump comment is not a fresh instruction on reload.
    await p.reload()
    await ready()
    await act('resume')
    await wait(()=>window.flight?.s.phase==='eva'&&mixer.ctx.state==='running')
    assert.equal(await p.evaluate(()=>flight.s.astronaut.jumps),2)
    assert(await silent())
    await grounded()
    await jump()
    await wait(()=>mixer.current?.reaction==='woo'&&mixer.playing)
    await p.keyboard.press('m')
    await wait(()=>!mixer.current)
    assert(await silent())
    await p.keyboard.press('m')
    assert(await silent())
    await p.evaluate(()=>flight.say('outside'))
    await wait(()=>mixer.current?.line==='outside'&&mixer.playing&&mixer.ctx.currentTime-mixer.lastReaction>4)
    const race=await p.evaluate(async()=>{
      const speaker=mixer.playing
      const original=mixer.load.bind(mixer)
      let heard=0
      const replay=()=>mixer.jump(1,()=>{heard++})
      // Missed or corrupt audio must leave the radio uninterrupted.
      mixer.load=async()=>{throw Error('unavailable')}
      await replay()
      const untouched=mixer.playing===speaker
      mixer.load=async call=>{
        const file=await original(call)
        await new Promise(resolve=>setTimeout(resolve,470))
        return file
      }
      await replay()
      const late=mixer.playing===speaker
      let release
      mixer.load=call=>new Promise(resolve=>{release=()=>resolve(original(call))})
      const pending=replay()
      mixer.clearRadio()
      release()
      await pending
      mixer.load=original
      return {heard,untouched,late}
    })
    assert.deepEqual(race,{heard:0,untouched:true,late:true})
    assert(await silent())
    await p.evaluate(()=>flight.say('smallStep'))
    await wait(()=>mixer.current?.line==='smallStep'&&mixer.playing)
    assert(await p.evaluate(async()=>{
      const original=mixer.playing
      await mixer.jump(1,()=>{throw Error('urgent call preempted')})
      return original===mixer.playing&&!mixer.queue.length
    }))
    await p.evaluate(()=>mixer.clearRadio())
    await p.evaluate(()=>mixer.jump(1,()=>{}))
    await wait(()=>mixer.current?.tape==='jumpLaugh'&&mixer.playing)
    await act('rewind')
    await wait(()=>document.querySelector('.hud.frozen:not(.scrubbing)'))
    assert(await silent())
    await act('play')
    await wait(()=>mixer.ctx.state==='running')
    assert(await silent())
    assert.deepEqual(issues,[])
    console.log('offline reload, mute, unavailable, late, cancelled, protected and interrupted jump audio passed')
  }finally{await context.close()}
}
try{
  await check(1280,800,true)
  await check(320,568,true)
  await check(568,320,false)
}finally{await browser.close()}
