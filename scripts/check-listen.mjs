import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
const url=process.argv[2]||'http://127.0.0.1:4197/listen.html'
const dir=process.env.DEST||'artifacts/checks/listen'
mkdirSync(dir,{recursive:true})
const browser=await chromium.launch({channel:'chrome',args:['--mute-audio','--autoplay-policy=no-user-gesture-required']})
try{
  for(const mobile of [false,true]){
    const viewport=mobile?{width:390,height:844}:{width:1360,height:900}
    const c=await browser.newContext({viewport,isMobile:mobile,hasTouch:mobile})
    const p=await c.newPage(),fail=[]
    p.on('pageerror',e=>fail.push(e.message))
    p.on('response',r=>{if(r.status()>399)fail.push(r.url())})
    await p.addInitScript(()=>{
      window.calls=[]
      const audio=AudioBufferSourceNode.prototype
      const start=audio.start
      audio.start=function(...a){
        const x=this.buffer.getChannelData(0)
        let power=0
        for(let i=0;i<x.length;i++)power+=x[i]*x[i]
        window.calls.push([this.buffer.duration,Math.sqrt(power/x.length)])
        return start.apply(this,a)
      }
    })
    await p.goto(url,{waitUntil:'networkidle'})
    await p.waitForSelector('.pick')
    await p.screenshot({path:dir+'/voices-'+(mobile?'phone':'full')+'.png',fullPage:true})
    const tab=p.locator('.pick'),play=p.locator('.play')
    for(let j=0;j<4;j++){
      await tab.nth(j).click()
      for(let k=0;k<4;k++){
        await play.nth(k).click()
        await p.waitForFunction(n=>window.calls.length===n,4*j+k+1,{timeout:3500})
        const over=await p.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth)
        assert.ok(over<=1)
      }
    }
    await p.keyboard.press('Escape')
    const data=await p.evaluate(()=>window.calls)
    for(const [duration,rms] of data)assert.ok(duration>.6&&duration<9&&rms>.02&&rms<.25,JSON.stringify({duration,rms}))
    await tab.nth(0).click()
    await p.locator('.pair').first().click()
    await p.waitForFunction(()=>window.calls.length===18,null,{timeout:6800})
    await p.locator('.pair').first().click()
    assert.equal(await p.locator('.track.active').count(),0)
    assert.deepEqual(fail,[])
    console.log(mobile?'mobile':'desktop',data.length,'decoded, level and duration checked, sequential playback OK')
    await c.close()
  }
}finally{await browser.close()}
