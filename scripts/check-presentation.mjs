// Present should show the animated path without restoring the flight controls.
// Exercise both entry points and both pause gestures on a fresh offline profile.
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
import {chromium} from 'playwright'
import {PNG} from 'playwright-core/lib/utilsBundle'
import {directStart} from './flight-start.mjs'

const base=process.argv[2]??'http://127.0.0.1:'+(process.env.PORT??4197)+'/'
const dir=process.env.CHECK_DIR??'artifacts/checks/presentation'
mkdirSync(dir,{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true})
async function run(touch){
  const viewport=touch?{width:390,height:844}:{width:1512,height:900}
  const phase=touch?'inward':'outward'
  const ctx=await browser.newContext({viewport,deviceScaleFactor:1,isMobile:touch,hasTouch:touch})
  const pg=await ctx.newPage(),issues=[]
  const wait=fn=>pg.waitForFunction(fn,null,{timeout:75000})
  const click=q=>touch?pg.tap(q):pg.click(q)
  const press=k=>pg.keyboard.press(k)
  const snapshot=name=>pg.screenshot({path:dir+'/'+phase+'-'+name+'.png'})
  const saved=()=>pg.evaluate(()=>localStorage.getItem('apollo11:flight.v1'))
  pg.on('pageerror',e=>issues.push(e.message))
  pg.on('console',e=>{if(['warning','error'].includes(e.type()))issues.push(e.text().slice(0,220))})
  const cdp=await ctx.newCDPSession(pg)
  async function pause(){
    if(touch){
      const point={x:130,y:305}
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]})
      await pg.waitForSelector('.presentation-pause',{timeout:2600})
      await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
    }else await press('Escape')
    await pg.waitForSelector('.presentation-pause',{timeout:3000})
    assert(await pg.locator('.presentation-pause [data-do=quit]').isVisible())
    const focus=await pg.evaluate(()=>[document.activeElement?.dataset.do,document.querySelector('#app').inert])
    assert.deepEqual(focus,['close',true])
    return pg.evaluate(()=>flight.s.time)
  }
  async function measure(tag){
    const frame=await pg.evaluate(()=>{
      const c=document.querySelector('.flight-chart')
      const visible=s=>!!document.querySelector(s)?.checkVisibility({opacityProperty:true,visibilityProperty:true})
      return {get:flight.s.time,autoplay:flight.autoPlay,point:c.querySelector('.pointer').getAttribute('transform'),
        length:c.querySelector('.travelled').getTotalLength(),
        lines:['.planned','.travelled','.pointer'].every(k=>visible('.flight-chart '+k)),
        ui:['.hud-head','.hud-foot','.plot-caption','.epos','.mpos','.earth-pass','.order','.readouts','.inputs'].filter(visible)}
    })
    assert(frame.autoplay&&frame.lines&&frame.length>140,JSON.stringify(frame))
    assert.deepEqual(frame.ui,[])
    const {data}=PNG.sync.read(await snapshot(tag))
    let orange=0
    for(let i=0;i<data.length;i+=4)if(data[i]>190&&data[i+1]>65&&data[i+1]<177&&data[i+2]<130)orange++
    assert(orange>200,'Missing orange path in screenshot')
    return {...frame,orange}
  }
  try{
    await directStart(pg,{presentCaptions:touch,learnHint:false})
    await pg.goto(new URL('?diagnostics&chapter=park',base).href)
    await wait(()=>window.r?.ready&&document.documentElement.dataset.offline==='ready')
    await ctx.setOffline(true)
    await click('.launch')
    await wait(()=>window.flight&&localStorage.getItem('apollo11:flight.v1'))
    await pg.goto(new URL('?diagnostics&chapter='+phase+(touch?'':'&present'),base).href)
    await wait(()=>window.r?.ready&&document.documentElement.dataset.offline==='ready')
    const initial=await saved()
    assert(initial)
    if(touch)await click('.start-present')
    await wait(()=>window.flight?.autoPlay&&document.querySelector('.hud.presentation'))
    assert.equal(await pg.evaluate(()=>flight.s.phase),phase)
    await wait(()=>+getComputedStyle(document.querySelector('.present-clock')).opacity>.65)
    assert.match(await pg.locator('.present-clock').textContent(),/^T\+\d{3}:\d{2}:\d{2}$/)
    await snapshot('clock')
    await wait(()=>+document.querySelector('.flight-chart .plot')?.style.opacity>=.99)
    // The outbound track starts far from Earth. Inbound it starts very close to the Moon.
    await wait(()=>flight.s.time>97000&&document.querySelector('.flight-chart .travelled')?.getTotalLength()>140)
    const a=await measure('early')
    await wait(()=>+getComputedStyle(document.querySelector('.present-speed')).opacity>.65)
    assert.match(await pg.locator('.present-speed').textContent(),/^[\d,.]+×$/)
    assert(await pg.evaluate(()=>flight.indicatedRate>1))
    const t=await pause()
    await snapshot('pause')
    assert(!await pg.locator('.present-time').isVisible())
    for(const key of ['p','n','b','c','v'])await press(key)
    await pg.waitForTimeout(350)
    assert.equal(await pg.evaluate(()=>flight.s.time),t)
    if(touch)await click('.presentation-pause [data-do=close]')
    else await press('Escape')
    await wait(()=>document.body.classList.contains('presenting')&&!document.querySelector('.presentation-pause'))
    await pg.waitForTimeout(1800)
    const b=await measure('late')
    assert(b.get>t&&b.length>a.length+30&&b.point!==a.point&&b.orange>a.orange)
    // Force real time through the existing diagnostic handle in this
    // disposable profile and check the transition in the rendered DOM.
    const fade=await pg.evaluate(async()=>{
      const speed=document.querySelector('.present-speed')
      const values=[+getComputedStyle(speed).opacity]
      const start=performance.now()
      flight.rate=1
      while(performance.now()-start<12000){
        await new Promise(requestAnimationFrame)
        if(flight.indicatedRate!==1||speed.classList.contains('shown'))continue
        const value=+getComputedStyle(speed).opacity
        values.push(value)
        if(!value)break
      }
      return values
    })
    assert(fade[0]>.65&&fade.some(v=>v>0&&v<.76)&&fade.at(-1)===0,'Speed fade '+fade.join(', '))
    await wait(()=>Array.from(document.querySelectorAll('.present-time span')).every(x=>+getComputedStyle(x).opacity===0))
    await snapshot('real-time')
    await pause()
    if(touch)await click('.presentation-pause [data-do=quit]')
    else{
      for(let i=0;i<3&&!await pg.evaluate(()=>document.activeElement?.dataset.do==='quit');i++)await press('Tab')
      assert(await pg.evaluate(()=>document.activeElement?.dataset.do==='quit'))
      await press('Enter')
    }
    await wait(()=>!window.flight&&document.querySelector('.home .start-present'))
    assert(await pg.locator('.home [data-do=resume]').isVisible())
    assert.equal(await saved(),initial)
    assert.deepEqual(issues,[])
    console.log(await pg.evaluate(()=>document.documentElement.dataset.bundle),phase,'path px',a.length.toFixed(1),b.length.toFixed(1),'orange pixels',a.orange,b.orange,'paused, resumed and returned to unchanged save')
  }finally{
    if(issues.length)console.log(issues)
    await ctx.close()
  }
}
try{await run(false);await run(true)}finally{await browser.close()}
