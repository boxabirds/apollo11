import {chromium} from 'playwright'
import {acceptBriefing} from './flight-start.mjs'
import {mkdirSync} from 'node:fs'
import {strict as assert} from 'node:assert'
const dir='artifacts/checks/'
mkdirSync(dir,{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true})
const ctx=await browser.newContext({viewport:{width:1440,height:900}})
const p=await ctx.newPage()
const bad=[]
p.on('pageerror',e=>bad.push(e))
p.on('console',msg=>{if(['error','warning'].includes(msg.type()))bad.push(msg.text())})
const click=key=>p.locator('[data-do="'+key+'"]').first().click({timeout:4500})
const wait=(fn,param)=>p.waitForFunction(fn,param,{timeout:6500})
const snap=async name=>{await p.waitForTimeout(282);await p.screenshot({path:dir+name+'.png'})}
const load=()=>wait(()=>document.documentElement.dataset.offline==='ready'&&window.r?.ready)
const code=()=>p.evaluate(()=>String.fromCharCode(...r.frame.params.slice(80,83).map(x=>x-16+65)))
try{
  await p.goto('http://127.0.0.1:4196/?diagnostics')
  await load()
  await ctx.setOffline(true)
  await p.reload()
  await load()
  for(const [flag,abbrev] of [['jp','JPN'],['gb','GBR'],['br','BRA']]){
    await click('flags')
    await click('flag:'+flag)
    await wait(s=>r.flag===s,flag)
    await snap('saturn-'+flag)
    assert.equal(await code(),abbrev)
    console.log('Rocket',flag,abbrev)
  }
  await p.reload()
  await load()
  assert.equal(await code(),'BRA')
  await click('settings')
  await p.locator('#music').uncheck()
  assert(await p.locator('[data-slider=musicVolume]').isDisabled())
  await p.locator('#music').check()
  await p.locator('[data-slider=musicVolume]').fill('0.24')
  await snap('music-settings')
  await p.reload()
  await load()
  await click('settings')
  assert.equal(await p.locator('[data-slider=musicVolume]').inputValue(),'0.24')
  await p.locator("button[data-do=close]").first().click()
  await click('chapters')
  await click('chapter:ready')
  await click('start')
  await acceptBriefing(p)
  await click('act')
  for(const [phase,cue,track] of [['count','launch','tardigraves'],['park','orbit','Ebb and flow Extended'],['orbit','orbit','Ebb and flow Extended'],['final','orbit','Ebb and flow Extended'],['landed','landing','amen'],['eva','moon-walk','Lapping in the fog extended']]){
    if(phase!=='count')await p.evaluate(id=>{
      const s=flight.constructor.start(id,'easy',flight.s.flag).s
      flight.s=s;flight.onPhase(s)
    },phase)
    await wait(name=>mixer.music?.cue===name&&mixer.music.current?.source?.buffer,cue)
    await p.waitForTimeout(521)
    const result=await p.evaluate(()=>{
      const music=mixer.music
      const now=music.current
      return [decodeURIComponent(now.path),now.source.buffer.duration,music.level.gain.value,mixer.ctx.state]
    })
    console.log(phase,...result)
    assert(result[0].includes(track))
    assert(result[1]>15&&Math.abs(result[2]-.24)<.001&&result[3]==='running')
    assert.equal(await code(),'BRA')
    if(phase==='orbit'||phase==='final')assert(await p.evaluate(()=>mixer.music.current.source===window.playhead))
    if(phase==='landed'){
      assert(await p.evaluate(()=>!mixer.music.current.source.loop))
      await p.waitForTimeout(Math.ceil(result[1]*1000)+250)
      assert(await p.evaluate(()=>flight.s.flags.includes('touchdown-score')&&!mixer.music.current&&!mixer.music.loading))
    }
    if(phase==='park'){
      await p.evaluate(()=>{
        window.playhead=mixer.music.current.source
        flight.s=flight.constructor.start('tli','easy',flight.s.flag).s
        flight.onPhase(flight.s)
      })
      await p.waitForTimeout(430)
      assert(await p.evaluate(()=>mixer.music.cue==='orbit'&&mixer.music.current.source===window.playhead&&window.playhead.loop))
      console.log('Orbit music continues through translunar injection without restarting')
    }
    if(phase==='count'){
      assert(await p.evaluate(()=>mixer.music.current.source.loop))
      await p.waitForTimeout(572)
      await snap('countdown-br')
      await click('pause')
      await wait(()=>mixer.ctx.state==='suspended')
      const t=await p.evaluate(()=>mixer.ctx.currentTime)
      await p.waitForTimeout(110)
      assert.equal(t,await p.evaluate(()=>mixer.ctx.currentTime))
      await click('settings');await p.locator('#music').uncheck()
      assert.equal(await p.evaluate(()=>!!mixer.music.current),false)
      await p.locator('#music').check()
      await p.locator('button[data-do=close]').first().click()
      await p.locator('button[data-do=close]').last().click()
      await wait(()=>mixer.ctx.state==='running')
    }
  }
  console.log('Offline audio and decals verified')
}finally{
  console.log('Warnings',bad.map(String))
  await browser.close()
}
assert.deepEqual(bad,[])
