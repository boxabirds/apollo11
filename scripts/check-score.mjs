// Verify decoded one-shot performances on the shipping offline client.
import {chromium} from 'playwright'
import {acceptBriefing} from './flight-start.mjs'
import assert from 'node:assert/strict'
import {readdirSync,readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
const base=process.argv[2]??'http://127.0.0.1:'+(process.env.PORT??4197)+'/'
const browser=await chromium.launch({channel:'chrome',headless:true})
try{
  const ctx=await browser.newContext({viewport:{width:978,height:606}})
  const page=await ctx.newPage()
  const issues=[]
  page.on('pageerror',e=>issues.push(e.message))
  page.on('console',e=>{if(['warning','error'].includes(e.type()))issues.push(e.text().slice(0,220))})
  const wait=(fn,arg)=>page.waitForFunction(fn,arg,{timeout:60000})
  const ready=()=>wait(()=>window.r?.ready&&document.documentElement.dataset.offline==='ready')
  await page.goto(new URL('?diagnostics',base).href)
  await ready()
  await ctx.setOffline(true)
  const tracks=new Set(readdirSync('music/landing').filter(p=>/\.(mp3|m4a|ogg|opus|wav|flac|aac)$/i.test(p)).map(p=>
    createHash('sha256').update(readFileSync('music/landing/'+p)).digest('hex')))
  assert(tracks.size>0)
  for(const [query,cue,flag] of [
    ['chapter=landed','landing','touchdown-score'],
    ['eva=contingency','moon-walk',undefined],
    ['chapter=splash','splashdown','splashdown-score']
  ]){
    await page.goto(new URL('?diagnostics&'+query,base).href)
    await ready()
    await page.locator('.launch').click()
    await acceptBriefing(page)
    if(query.startsWith('eva='))await acceptBriefing(page,'walkBriefing')
    await wait(()=>window.flight)
    if(cue==='splashdown'){
      const initial=await page.evaluate(()=>{
        // The earlier landing must not consume the water cue.
        flight.s.flags.push('touchdown-score')
        const result={phase:flight.s.phase,silent:!mixer.music.current}
        window.contact={}
        const observe=()=>{
          const t=performance.now()
          if(flight.s.phase==='splash')window.contact.hit??=t
          if(mixer.music.current)window.contact.start=t
          else requestAnimationFrame(observe)
        }
        observe()
        return result
      })
      assert.deepEqual(initial,{phase:'mains',silent:true})
    }
    await wait(key=>(!key||window.flight.s.flags.includes(key))&&window.mixer.music.current,flag)
    const result=await page.evaluate(()=>{
      const music=mixer.music,c=music.current
      return {cue:music.cue,phase:flight.s.phase,path:c.path,seconds:c.source.buffer.duration,loop:c.source.loop,contact:window.contact}
    })
    console.log(query,result)
    assert.equal(result.cue,cue)
    assert.equal(result.loop,cue==='moon-walk')
    assert(result.seconds>1)
    if(cue==='landing'||cue==='splashdown'){
      // The two performances may be different random picks from the same folder.
      const digest=await page.evaluate(async url=>{
        const bytes=await (await fetch(url)).arrayBuffer()
        const hash=await crypto.subtle.digest('SHA-256',bytes)
        return Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,'0')).join('')
      },result.path)
      assert(tracks.has(digest),cue+' was not an original track from music/landing')
    }
    if(cue==='splashdown'){
      assert.equal(result.phase,'splash')
      assert(result.contact.start>=result.contact.hit&&result.contact.start-result.contact.hit<250)
    }
    if(cue==='splashdown'){
      await page.evaluate(()=>{
        const song=mixer.music.current
        window.finale=song
        song.source.addEventListener('ended',()=>window.ended=mixer.ctx.currentTime,{once:true})
        flight.setAutoPlay(true)
      })
      await wait(()=>flight.s.phase==='complete')
      const report=await page.evaluate(()=>({
        remaining:finale.end-mixer.ctx.currentTime,kept:mixer.music.current===finale,
        playing:mixer.ctx.state==='running',control:!!document.querySelector('[data-do=stop-score]')
      }))
      console.log('Recovery report',report)
      if(report.remaining>.2)assert(report.kept&&report.playing&&report.control)
      await page.waitForFunction(()=>window.ended,undefined,{timeout:result.seconds*1000+4000})
      const drift=await page.evaluate(()=>ended-finale.end)
      console.log('Final note vs planned end',drift)
      assert(drift>-.04&&drift<.15)
      await wait(()=>mixer.ctx.state==='suspended'&&!document.querySelector('[data-do=stop-score]'))
    }else await page.evaluate(()=>mixer.music.current.source.stop())
    await wait(()=>!mixer.music.current)
    await page.waitForTimeout(1510)
    assert(await page.evaluate(key=>!mixer.music.current&&!mixer.music.loading&&flight.s.flags.filter(x=>x===key).length===1,flag))
  }
  assert.deepEqual(issues,[])
}finally{await browser.close()}
