// In-flight and Present photos on disposable profiles, fully offline.
import {chromium} from 'playwright'
import {PNG} from 'playwright-core/lib/utilsBundle'
import {mkdirSync,readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {directStart} from './flight-start.mjs'

const base=process.argv[2]??'http://127.0.0.1:'+(process.env.PORT??4197)+'/'
const dir=process.env.CHECK_DIR??'artifacts/checks/photos'
mkdirSync(dir,{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true})
const rms=(a,b)=>{
  assert.equal(a.length,b.length)
  let total=0
  for(let i=0;i<a.length;i++)total+=(a[i]-b[i])**2
  return Math.sqrt(total/a.length)
}
async function run(touch){
  const viewport=touch?{width:390,height:844}:{width:1440,height:880}
  const dpr=touch?2:1,tag=touch?'phone':'desktop'
  const ctx=await browser.newContext({viewport,deviceScaleFactor:dpr,isMobile:touch,hasTouch:touch,acceptDownloads:true})
  const pg=await ctx.newPage(),issues=[]
  const wait=fn=>pg.waitForFunction(fn,null,{timeout:65000})
  const path=label=>dir+'/'+tag+'-'+label+'.png'
  const press=k=>pg.keyboard.press(k)
  const click=q=>touch?pg.tap(q):pg.click(q)
  const control=tool=>click('[data-photo="'+tool+'"]')
  const shot=key=>pg.screenshot({path:path(key)})
  const time=()=>pg.evaluate(()=>[flight.s.time,flight.s.age,r.frame.clock,world.mode])
  const camera=()=>pg.evaluate(()=>[...r.frame.cam.vp.elements])
  const active=()=>wait(()=>document.querySelector('.photo-mode')&&r.quality===1&&document.querySelector('.photo-factor').textContent)
  const save=async(label,enter=false)=>{
    const pending=pg.waitForEvent('download',{timeout:6000})
    if(enter)await press('Enter')
    else await control('save')
    const download=await pending
    assert.match(download.suggestedFilename(),/^Apollo-11-[a-z]+-T(plus|minus)-\d{3}-\d{2}-\d{2}.*\.png$/)
    await download.saveAs(path(label))
    const {data,width,height}=PNG.sync.read(readFileSync(path(label)))
    assert.equal(width,viewport.width*dpr)
    assert.equal(height,viewport.height*dpr)
    assert(data.some((x,i)=>i%4===1&&x>90))
    console.log(tag,'download',label,download.suggestedFilename(),width,height)
    return data
  }
  pg.on('pageerror',e=>issues.push(e.message))
  pg.on('console',e=>{if(['warning','error'].includes(e.type()))issues.push(e.text().slice(0,200))})
  try{
    await directStart(pg,{learnHint:false,quality:'balanced',fps:true})
    await pg.goto(new URL('?diagnostics',base).href)
    await wait(()=>window.r?.ready&&document.documentElement.dataset.offline==='ready')
    await ctx.setOffline(true)
    await pg.goto(new URL('?diagnostics&present&t=109:24:13',base).href)
    await wait(()=>window.flight?.s.phase==='eva'&&r.frame.count>10)
    await pg.waitForTimeout(490)
    await press('Escape')
    await pg.waitForSelector('.presentation-pause')
    await shot('pause')
    const initial=await time(),saved=await pg.evaluate(()=>localStorage.getItem('apollo11:flight.v1'))
    await click('.presentation-pause [data-do=photo]')
    await active()
    const original=await camera()
    await shot('opening')
    const clean=await save('clean')
    const canvas=PNG.sync.read(await pg.screenshot({style:'.photo-mode{visibility:hidden!important}'}))
    const error=rms(clean,canvas.data)
    console.log(tag,'clean image RMS vs bare canvas',error.toFixed(3))
    assert(error<2)
    assert(!await pg.locator('#fps').isVisible())
    assert(!await pg.locator('#app').isVisible())
    assert(await pg.evaluate(()=>Array.from(document.querySelectorAll('.photo-mode button')).every(b=>{
      const rect=b.getBoundingClientRect()
      return rect.left>=0&&rect.top>=0&&rect.right<=innerWidth&&rect.bottom<=innerHeight
    })))
    await control('grid')
    if(touch){
      const pad=await ctx.newCDPSession(pg)
      const send=(type,list)=>pad.send('Input.dispatchTouchEvent',{type,touchPoints:list.map(([x,y],id)=>({x,y,id}))})
      await send('touchStart',[[144,330],[244,330]])
      await send('touchMove',[[91,341],[301,341]])
      await send('touchEnd',[])
      await send('touchStart',[[191,390]])
      await send('touchMove',[[229,430]])
      await send('touchEnd',[])
    }else{
      await pg.mouse.move(720,440)
      await pg.mouse.wheel(0,-350)
      await pg.mouse.down()
      await pg.mouse.move(650,395,{steps:6})
      await pg.mouse.up()
    }
    await wait(()=>r.frame.cam.fov<40&&parseFloat(document.querySelector('.photo-factor').textContent)>1.4)
    await control('right')
    await shot('framing')
    const framed=await save('framed')
    assert(rms(clean,framed)>5)
    assert.notDeepEqual(await camera(),original)
    for(const key of ['c','v','w','n','p','b','m'])await press(key)
    assert.deepEqual(await time(),initial)
    await control('reset')
    await wait(()=>document.querySelector('.photo-factor').textContent==='1×')
    const reset=await camera()
    assert.deepEqual(reset,original)
    const repeated=await save('same')
    console.log(tag,'RMS after Reset, grid visible',rms(clean,repeated).toFixed(3))
    assert(rms(clean,repeated)<2)
    await click('.photo-mode [data-do=close]')
    await pg.waitForSelector('.presentation-pause')
    assert.deepEqual(await time(),initial)
    await click('.presentation-pause [data-do=close]')
    await wait(()=>document.body.classList.contains('presenting')&&!document.querySelector('.photo-mode'))
    await pg.waitForTimeout(330)
    assert((await time())[1]>initial[1])
    assert.equal(await pg.evaluate(()=>localStorage.getItem('apollo11:flight.v1')),saved)
    await press('h')
    await active()
    await press('Escape')
    await wait(()=>document.body.classList.contains('presenting')&&!document.querySelector('.photo-mode'))
    await press('Escape')
    await click('[data-do=quit]')
    await wait(()=>document.querySelector('.home'))
    await pg.goto(new URL('?diagnostics&chapter=park&view=cockpit',base).href)
    await wait(()=>window.r?.ready)
    await click('.launch')
    await wait(()=>window.flight&&world.mode===2&&!!r.frame.outside)
    await press('p')
    await pg.waitForTimeout(350)
    const stopped=await time()
    await press('h')
    await active()
    for(const key of ['ArrowRight','=','e','g'])await press(key)
    await save('window',true)
    await press('h')
    await pg.waitForTimeout(280)
    assert.deepEqual(await time(),stopped)
    await press('p')
    await pg.waitForTimeout(350)
    assert((await time())[0]>stopped[0])
    await click('.tools [data-do=pause]')
    await click('[data-do=photo]')
    await active()
    await press('Escape')
    assert(await pg.locator('[data-do=quit]').isVisible())
    assert.equal(await pg.locator('.photo-mode').count(),0)
    assert.deepEqual(issues,[])
    console.log(tag,'still time, clean downloads, reset, P pause, menu return and resume passed')
  }catch(e){
    await shot('error').catch(()=>{})
    console.error(await pg.evaluate(()=>[window.flight?.s.phase,document.body.className,window.world?.mode,document.querySelector('.photo-factor')?.textContent]))
    throw e
  }finally{if(issues.length)console.error(issues);await ctx.close()}
}
try{
  if(!process.env.TOUCH)await run(false)
  if(!process.env.DESKTOP)await run(true)
}finally{await browser.close()}
