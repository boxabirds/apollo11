// Run against a packaged build. The context is offline before the reload
// that starts the EVA. Use real jumps for the handoff and cached MP3s to
// reproduce decode races independently of network and processor speed.
// With LIVE=1 any build will do, and the context stays online.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {directStart} from './flight-start.mjs'

const base=process.argv[2]??'http://127.0.0.1:4197/',live=!!process.env.LIVE
const storing=90000 // ms until the whole game is stored for offline use
const browser=await chromium.launch({channel:'chrome',headless:true})
async function check(width,height,captions){
  const mobile=width<760
  const context=await browser.newContext({viewport:{width,height},isMobile:mobile,hasTouch:mobile})
  const p=await context.newPage(),issues=[]
  p.on('pageerror',e=>issues.push(e.message))
  p.on('console',m=>{if(['error','warning'].includes(m.type()))issues.push(m.text().slice(0,220))})
  const wait=(fn,value,timeout=25000)=>p.waitForFunction(fn,value,{timeout})
  const ready=()=>wait(live=>window.r?.ready&&(live||document.documentElement.dataset.offline==='ready'),live,storing)
  const act=name=>p.locator('button[data-do="'+name+'"]').first().click()
  const grounded=()=>wait(()=>flight.s.astronaut.landedAgo>.3&&!flight.s.astronaut.h)
  const silent=()=>p.evaluate(()=>!mixer.pendingJump&&!mixer.current&&!mixer.playing&&!mixer.queue.length&&document.querySelector('#radio').hidden)
  const jump=()=>mobile?p.tap('.jump'):p.keyboard.press('Space')
  try{
    await directStart(p,{captions,jumpLaugh:true})
    await p.goto(new URL('?diagnostics&eva=contingency',base).href)
    await wait(()=>window.r?.ready)
    if(!live){
      // Offline play is the player's choice, and off at first.
      await act('settings')
      await act('offline')
      await ready()
      await context.setOffline(true)
    }
    await p.reload()
    await ready()
    if(mobile){
      await act('sound')
      assert.match(await p.locator('#game-voices .voice-note').innerText(),/Tape replay.+hatch.+AI voices/i)
      // The settings are longer than a phone. They scroll to the last one, and never sideways.
      assert(await p.locator('.sound .panel-main').evaluate(panel=>{
        panel.scrollTop=panel.scrollHeight
        return panel.clientWidth>=panel.scrollWidth&&panel.lastElementChild.getBoundingClientRect().bottom<=panel.getBoundingClientRect().bottom+2
      }))
      await act('close')
    }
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
        return b.width>0&&b.height>0&&getComputedStyle(node).opacity!=='0'&&b.left<rect.right&&b.right>rect.left&&b.top<rect.bottom&&b.bottom>rect.top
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
    // Testing the intercom twice must not stack previews over the tape.
    await act('sound')
    await act('preview')
    await wait(()=>mixer.previewSource?.buffer)
    await act('preview')
    await wait(()=>mixer.previewSource?.buffer)
    assert(await p.evaluate(()=>!mixer.current&&!mixer.playing&&mixer.queue.length===1&&mixer.queue[0].prepared===boots.buffer))
    await act('close')
    await wait(()=>!mixer.previewSource&&mixer.playing?.buffer===boots.buffer)
    assert(await p.evaluate(()=>mixer.music.current.source===score&&!mixer.queue.length))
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
    // A preview requested during the 726 ms replay leaves only the
    // interrupted tape parked. Test its natural end without closing.
    await p.evaluate(()=>flight.say('outside'))
    await wait(()=>mixer.playing?.buffer&&mixer.ctx.currentTime-mixer.voiceStart>.2)
    await act('sound')
    await p.evaluate(async()=>{
      window.original=mixer.playing.buffer
      await mixer.jump(1,()=>{})
      if(mixer.current.tape!=='jumpLaugh')throw Error('replay did not start')
      await mixer.preview()
    })
    assert(await p.evaluate(()=>!!mixer.previewSource&&!mixer.playing&&mixer.queue.length===1&&mixer.queue[0].prepared===original))
    await wait(()=>!mixer.previewSource&&mixer.playing?.buffer===original)
    assert(await p.evaluate(()=>!mixer.queue.length&&mixer.current.offset>.19))
    // Setting the master slider to zero discards the parked source, even
    // if the player raises it again immediately after closing the dialog.
    await act('preview')
    await wait(()=>mixer.previewSource?.buffer)
    const volume=p.locator('#slider-volume')
    await volume.press('Home')
    assert(await silent())
    assert(await p.evaluate(()=>!mixer.previewSource))
    await volume.press('End')
    await act('close')
    assert(await silent())
    await wait(()=>mixer.ctx.currentTime-mixer.lastReaction>4)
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
