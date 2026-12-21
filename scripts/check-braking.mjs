// Run on the offline build with a real keyboard, then two touch contacts.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {directStart} from './flight-start.mjs'
import {mkdirSync} from 'node:fs'
const base=process.argv[2]??'http://127.0.0.1:4197/'
const browser=await chromium.launch({channel:'chrome',headless:true})
const errors=[]
const out=process.env.CHECK_DIR??'artifacts/checks'
mkdirSync(out,{recursive:true})
try{
  for(const mobile of [false,true]){
    const context=await browser.newContext({viewport:mobile?{width:412,height:898}:{width:1512,height:924},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'})
    const page=await context.newPage()
    page.on('pageerror',e=>errors.push(String(e)))
    page.on('console',m=>{if(['error','warning'].includes(m.type()))errors.push(m.text())})
    const wait=fn=>page.waitForFunction(fn,null,{timeout:44000})
    const click=id=>page.locator('button[data-do="'+id+'"]').first().click({timeout:7000})
    const ready=()=>wait(()=>document.documentElement.dataset.offline==='ready'&&window.r?.ready)
    await directStart(page,{looked:true,learnHint:true})
    await page.goto(base+'?diagnostics&chapter=separate&level=medium')
    await ready()
    await context.setOffline(true)
    await page.reload();await ready()
    await click('start')
    await wait(()=>flight.s.phase==='separate')
    await page.keyboard.press('Enter')
    await wait(()=>flight.s.order)
    await page.keyboard.press('n')
    await wait(()=>flight.s.phase==='transpose'&&flight.s.age>.5)
    await page.keyboard.press('n')
    await wait(()=>flight.s.docking.roll===0&&document.querySelector('[data-control="e"]'))
    const controls=page.locator('.inputs [data-control]:visible')
    const checkKeys=async()=>{
      assert.deepEqual(await controls.evaluateAll(all=>all.map(k=>k.dataset.control)),['a','d','w','s','q','e'])
      if(!mobile)assert.equal(await page.locator('.inputs [data-control] kbd:visible').count(),6)
    }
    await wait(()=>document.querySelector('#task-goal').textContent.includes('Forward (E)'))
    assert.match(await page.locator('#task-goal').textContent(),/Back \(Q\)/)
    await checkKeys()
    console.log('translation ready',mobile?'touch':'keys',await page.evaluate(()=>[flight.s.time,flight.s.docking.range]))
    const cdp=await context.newCDPSession(page)
    const touch=new Map()
    const key=async(k,down)=>{
      if(!mobile)return page.keyboard[down?'down':'up'](k)
      // The row moves into place as the last key-moment caption fades.
      // CDP sends coordinates, so wait for actionability as a person would.
      const button=page.locator('[data-control="'+k+'"]')
      if(down&&touch.size===0)await button.tap({trial:true})
      const {x,y,width,height}=await button.boundingBox()
      const point={id:k==='e'?1:2,x:x+width/2,y:y+height/2}
      if(down)touch.set(k,point)
      else touch.delete(k)
      // Chrome dispatches pointerup to the listed contact, or to all
      // contacts if the last finger is lifted.
      await cdp.send('Input.dispatchTouchEvent',{type:down?'touchStart':'touchEnd',touchPoints:down?[...touch.values()]:touch.size?[point]:[]})
    }
    const sample=()=>page.evaluate(()=>{
      const d=flight.s.docking
      return {range:d.range,closing:d.closing,az:d.az,manual:!d.auto,message:document.getElementById('objective').textContent||document.getElementById('task-goal').textContent,speed:document.querySelector('.readouts div:nth-child(2) b').textContent}
    })
    // Let the live input handler and simulator establish the cap. Speed up
    // only the long approach, with normal timing at the reported range.
    await page.evaluate(()=>flight.rate=8)
    await key('e',true)
    if(mobile)await wait(()=>document.querySelector('[data-control="e"]').classList.contains('held'))
    await wait(()=>flight.s.docking.closing>.028)
    await checkKeys()
    await page.screenshot({path:out+'/approach-'+(mobile?'touch':'keyboard')+'.jpg',quality:93,type:'jpeg'})
    await wait(()=>flight.s.docking.range<8)
    await page.evaluate(()=>flight.rate=1)
    await wait(()=>flight.s.docking.range<=5.50)
    const cap=await sample()
    console.log(mobile?'touch':'keys',await page.evaluate(()=>document.documentElement.dataset.bundle),cap)
    assert.equal(cap.closing,.58)
    assert.equal(cap.speed,'0.58 m/s')
    assert.equal(cap.az,0)
    assert.match(cap.message,/limit.*Back \(Q\)/)
    if(!mobile)await key('e',false)
    await key('q',true)
    await wait(()=>flight.s.docking.closing<.54)
    const braking=await sample()
    console.log('braking',braking)
    assert.ok(braking.az<-.0618&&braking.manual&&braking.range>4)
    assert.match(braking.message,/Braking/)
    await checkKeys()
    await page.screenshot({path:out+'/braking-'+(mobile?'touch':'keyboard')+'.png'})
    await key('q',false)
    if(!mobile)await key('e',true)
    await wait(()=>flight.s.docking.az>.06)
    await key('e',false)
    await page.evaluate(()=>{flight.s.docking.closing=.5800000000000016;flight.s.docking.range=6;flight.s.docking.auto=true})
    await key('q',true)
    await wait(()=>!flight.s.docking.auto&&flight.s.docking.az<-.0618)
    await key('q',false)
    assert.ok(!await page.evaluate(()=>flight.s.failure))
    if(!mobile){
      await page.keyboard.press('Escape')
      await wait(()=>document.querySelector('#control-label').textContent==='Computer has control')
      assert(await page.evaluate(()=>flight.autoPlay))
      assert(await page.locator('#cue-line').isHidden())
      await page.screenshot({path:out+'/handback.jpg',quality:90,type:'jpeg'})
    }
    await context.close()
  }
  assert.deepEqual(errors,[])
  console.log('passed docking, braking and handback')
}finally{await browser.close()}
