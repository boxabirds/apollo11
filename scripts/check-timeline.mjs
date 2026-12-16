// Exercise the shipping UI and worker on a real WebGPU canvas. LIVE=1 for
// Vite. The default check reloads offline before the first clock request.
import {chromium} from 'playwright'
import {directStart} from './flight-start.mjs'
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'

const base=new URL('?diagnostics&chapter=ready',process.argv[2]||'http://127.0.0.1:4197/')
const dir=process.env.CHECK_DIR||'artifacts/checks',live=!!process.env.LIVE
mkdirSync(dir,{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true})
async function check(phone){
  const name=phone?'mobile':'desktop',level=phone?'hard':'easy'
  const viewport=phone?{width:390,height:844}:{width:1440,height:900}
  const context=await browser.newContext({viewport,hasTouch:phone,isMobile:phone,reducedMotion:'reduce'})
  const page=await context.newPage()
  page.setDefaultTimeout(30000)
  const issues=[],workers=[]
  page.on('pageerror',e=>issues.push(e.message))
  page.on('worker',w=>workers.push(w.url()))
  page.on('console',e=>{if(['warning','error'].includes(e.type()))issues.push(e.text())})
  const ready=()=>page.waitForFunction(live=>window.r?.ready&&(live||document.documentElement.dataset.offline==='ready'),live,{timeout:60000})
  const capture=async label=>{
    await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(0)))))
    await page.screenshot({path:dir+'/timeline-'+name+'-'+label+'.jpg',quality:91})
  }
  const press=async(selector,pos)=>{
    const button=page.locator(selector)
    if(phone)await button.tap({position:pos})
    else await button.click({position:pos})
  }
  const field=page.locator('#time-get')
  const preview=async phase=>{
    await page.waitForFunction(()=>!document.body.classList.contains('clock-busy')&&document.querySelector('#time-mode')?.textContent==='Simulation preview')
    if(phase)assert.equal(await page.locator('#time-phase').textContent(),phase)
    const view=await page.evaluate(()=>{
      const scene=document.querySelector('.time-scene').getBoundingClientRect()
      return [window.r.width-scene.width*devicePixelRatio,window.r.height-scene.height*devicePixelRatio,
        document.querySelector('.time-body').scrollWidth-document.querySelector('.time-body').clientWidth]
    })
    assert(view.every(x=>Math.abs(x)<=1.5),'Scene dimensions '+view)
  }
  const state=()=>page.evaluate(()=>JSON.stringify({s:flight.s,checkpoint:flight.checkpoint}))
  const saved=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('apollo11:flight.v1')))
  const frozen=async(time,phase)=>{
    await page.waitForSelector('.time-arrival')
    await page.waitForTimeout(125)
    assert.deepEqual(await page.evaluate(()=>[flight.s.time,flight.s.phase,flight.s.level,flight.checkpoint.time]),[time,phase,level,time])
  }

  try{
    await directStart(page)
    await page.goto(base.href);await ready()
    if(!live){await context.setOffline(true);await page.reload();await ready()}
    await press('[data-do="level:'+level+'"]')
    await press('[data-do="start"]')
    await page.waitForSelector('#clock')
    // Playback records its source after the first clip decodes. Include this
    // asynchronous stamp in both snapshots so pause/seek really is bit exact.
    await page.waitForFunction(()=>flight.s.log.at(-1)?.delivered?.length)
    const original=await state()
    if(!phone){
      await page.keyboard.press('r')
      await press('.open-clock')
      await page.keyboard.press('Escape')
      await page.waitForSelector('.open-clock')
      await page.keyboard.press('Escape')
    }
    await press('#clock')
    assert.equal(await field.inputValue(),'T−002:07:11')
    assert.equal(await page.locator('#time-utc').textContent(),'16 Jul 1969 · 11:24:49 UTC')
    for(const wrong of ['102:60:00','T-002:35:01','195:26:15.001']){
      await field.fill(wrong)
      assert(await page.locator('#time-jump').isDisabled())
      assert.equal(await field.getAttribute('aria-invalid'),'true')
    }
    const rail=await page.locator('#time-slider').boundingBox()
    await press('#time-slider',{x:.59*rail.width,y:rail.height/2})
    assert((await field.inputValue()).startsWith('T+'))
    await field.fill('195:26:15')
    await page.waitForTimeout(210) // supersede a long-running seek
    await field.fill('T-000:00:06.250')
    await preview('Terminal count')
    await press('[data-span="60"]')
    await press('[data-delta="1"]')
    await preview('Terminal count')
    assert.equal(await field.inputValue(),'T−000:00:05.25')
    await capture('count')
    await press('.time-body [data-do="close"]')
    assert.equal(await state(),original)
    assert.equal((await saved()).origin,undefined)

    await press('#clock')
    await field.fill('1024540.777')
    await preview('Tranquility Base')
    assert.equal(await page.locator('#time-utc').textContent(),'20 Jul 1969 · 20:17:40.777 UTC')
    await capture('landing')
    await press('#time-jump')
    await frozen(369940.777,'landed')
    // The uploaded LROC map gives 102:45:39.8. Missing it shifts
    // the pad contact to 102:45:40.57 despite identical guidance inputs.
    assert(Math.abs(await page.evaluate(()=>flight.s.stats.touchdown)-369939.8)<.22)
    assert.equal(JSON.stringify((await saved()).origin.s),JSON.stringify(JSON.parse(original).s))

    await press('.time-arrival [data-do="timeline"]')
    await page.selectOption('#time-events',{label:'T+110:09:43 · Flag deployment'})
    await preview('Lunar EVA')
    assert.equal(await field.inputValue(),'T+110:09:43')
    if(phone){
      await page.setViewportSize({width:844,height:390})
      await capture('landscape')
      await page.setViewportSize(viewport)
    }
    await capture('flag')
    await field.fill('195:12:06.900')
    await preview('Drogue descent')
    await capture('drogues')
    await field.fill('195:26:15')
    // Committing before a worker returns must wait for this exact request.
    await field.press('Enter')
    await frozen(703575,'splash')
    assert.equal((await saved()).origin.s.time,-7631)
    await capture('recovery')
    assert(workers.some(u=>u.includes('seek.worker')),'No replay worker')
    await page.reload();await ready()
    await press('[data-do="resume"]')
    await frozen(703575,'splash')
    if(phone){
      await press('.time-arrival [data-do="timeline"]')
      await press('[data-do="returnFlight"]')
    }else{
      await press('.time-arrival [data-do="close"]')
      await press('#act')
      await page.waitForSelector('.panel [data-do="returnFlight"]')
      assert.equal((await saved()).s.time,-7631)
      await press('.panel [data-do="returnFlight"]')
    }
    await frozen(-7631,'ready')
    assert.deepEqual(JSON.parse(await state()),JSON.parse(original))
    assert.equal((await saved()).origin,undefined)
    assert.deepEqual(issues,[])
    console.log('Timeline',name,level,'offline',!live,'passed')
  }catch(error){
    await capture('failure').catch(()=>{})
    console.error(name,issues.slice(0,5))
    throw error
  }finally{await context.close()}
}
try{await check(false);await check(true)}finally{await browser.close()}
