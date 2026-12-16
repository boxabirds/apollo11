// Use a production URL for the offline test. LIVE=1 only for a dev server.
import {chromium} from 'playwright'
import {directStart} from './flight-start.mjs'
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
const url=new URL('?chapter=ready&diagnostics',process.argv[2]||'http://127.0.0.1:4197/')
const out=process.env.CHECK_DIR||'artifacts/checks'
mkdirSync(out,{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true})
async function run(phone){
  const name=phone?'mobile':'desktop'
  const viewport=phone?{width:390,height:844}:{width:1200,height:770}
  const ctx=await browser.newContext({viewport,hasTouch:phone,isMobile:phone,reducedMotion:'reduce'})
  const page=await ctx.newPage()
  const issues=[]
  page.on('pageerror',e=>issues.push(String(e)))
  page.on('console',msg=>{if(['warning','error'].includes(msg.type()))issues.push(msg.text())})
  const ready=()=>page.waitForFunction(live=>window.r?.ready&&(live||document.documentElement.dataset.offline==='ready'),!!process.env.LIVE,{timeout:60000})
  const hit=sel=>phone?page.tap(sel):page.click(sel)
  const press=id=>hit('[data-guide='+id+']')
  const wait=()=>page.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok(0)))))
  const image=async label=>{
    await wait()
    await page.screenshot({path:out+'/learn-'+name+'-'+label+'.jpg',quality:90})
  }
  const show=async()=>{
    await hit((await page.isVisible('.menu-list')?'.menu-list ':'')+'[data-do=learn]')
    await page.waitForSelector('.study h2')
    await wait()
  }
  const select=async(u,v,expected)=>{
    const b=await page.locator('#viewport').boundingBox()
    const x=b.x+b.width*u,y=b.y+b.height*v
    if(phone)await page.touchscreen.tap(x,y)
    else await page.mouse.click(x,y)
    await page.waitForFunction(keys=>(!document.querySelector('.inspect-point')?.hidden||document.querySelector('.marker[aria-current]'))&&keys.includes(window.study?.slug),expected,{timeout:2500}).catch(async e=>{
      console.error('Expected',expected,'got',await page.evaluate(()=>[study.slug,document.querySelector('.inspect-status').textContent]))
      throw e
    })
    // A click on a label marks the label. One beside it leaves a pin.
    assert(await page.isVisible('.inspect-point')||await page.isVisible('.marker[aria-current]'))
  }
  const bounds=async()=>{
    const problems=await page.evaluate(()=>{
      const box=sel=>document.querySelector(sel)?.getBoundingClientRect()
      const v=box('#viewport'),g=box('.study'),scroll=document.querySelector('.study-scroll')
      const result=[]
      if(v.right>g.left+1&&v.bottom>g.top+1&&!document.body.classList.contains('study-expanded'))result.push('camera below panel')
      if(scroll.scrollWidth>scroll.clientWidth+1)result.push('horizontal article overflow')
      for(const b of document.querySelectorAll('.study header button,.inspect-actions button')){
        const r=b.getBoundingClientRect()
        if(r.width&&(r.x<0||r.right>innerWidth+1||r.y<0||r.bottom>innerHeight+1))result.push('clipped '+b.dataset.guide)
      }
      return result
    })
    assert.deepEqual(problems,[])
  }
  try{
    await directStart(page)
    await page.goto(url.href);await ready()
    if(!process.env.LIVE){await ctx.setOffline(true);await page.reload();await ready()}
    await show()
    assert.equal(await page.evaluate(()=>study.slug),'saturn-v')
    await bounds()
    await image('launch')
    await select(.5,.676,['s-ic'])
    await press('technical')
    await page.waitForSelector('.study .katex')
    await image('first')
    await press('photo')
    await page.waitForFunction(()=>document.querySelector('.study-photo img')?.naturalWidth>1)
    await press('magnify')
    await image('archive')
    await page.keyboard.press('Escape')
    assert.equal(await page.evaluate(()=>study.slug),'s-ic')
    await press('library')
    await page.selectOption('#study-section','hands-on')
    assert.deepEqual((await page.locator('.study-results [data-topic]').evaluateAll(rows=>rows.map(r=>r.dataset.topic))).sort(),['dust','grip-test','sample-10072'])
    await bounds()
    await image('activities')
    await page.selectOption('#study-section','Lunar geology')
    assert.equal(await page.locator('.study-results h3').count(),1)
    await page.fill('#study-query','10072')
    await page.keyboard.press('Enter')
    await page.waitForSelector('[data-article="sample-10072"]')
    await image('rock')
    await press('back')
    assert.equal(await page.locator('#study-query').inputValue(),'10072')
    assert.equal(await page.locator('#study-section').inputValue(),'Lunar geology')
    await page.selectOption('#study-section','')
    await page.fill('#study-query','xyz123xyz123')
    assert.equal(await page.locator('.study-results .subject').count(),0)
    await press('back')
    await press('camera')
    await wait()
    await image('command')
    await press('camera')
    await wait()
    await image('eagle')
    await select(.5,.5,['lander','ascent-engine','thermal-blanket','lunar-hatch','rcs','mesa'])
    if(await page.evaluate(()=>study.slug==='mesa')){
      const id=await page.evaluate(async()=>(await study.inspect(.5,.5))?.hit.id)
      assert(['mesaCase','mesaApron','mesaPull'].includes(id),'unexpected bay hit '+id)
    }
    if(phone){
      await press('expand');await bounds()
      await press('expand')
      for(const [width,height] of [[320,639],[667,375],[768,1024],[844,390],[390,844]]){
        await page.setViewportSize({width,height})
        await wait();await bounds()
      }
    }
    await press('close')
    await hit('[data-do=start]')
    await page.waitForSelector('#clock')
    await page.waitForTimeout(1400)
    await show()
    const snapshot=()=>page.evaluate(()=>JSON.stringify([flight.s,flight.checkpoint]))
    const before=await snapshot()
    await press('camera');await press('camera')
    // The camera travels into the cabin. The labels return when it has arrived.
    await page.waitForTimeout(400)
    await page.waitForSelector('.marker',{timeout:20000})
    await image('cabin')
    if(!phone)await select(.33,.617,['fdai'])
    const samples=await page.evaluate(async()=>{
      const found=new Set()
      for(let i=1;i<8;i++)for(let j=2;j<8;j++){
        const got=await study.inspect(i/8,j/9)
        if(!got)throw Error('No cockpit hit '+i+','+j)
        found.add(got.slug)
      }
      return [...found]
    })
    console.log(name,'cabin',samples.join(' '))
    assert(samples.includes('fdai')&&samples.length>=5)
    await press('home')
    await press('readings')
    await wait()
    await page.waitForFunction(()=>document.querySelector('.study-data').getBoundingClientRect().top<innerHeight-80)
    await image('readings')
    await hit('.study-data button')
    await press('technical')
    await bounds()
    assert.equal(await snapshot(),before)
    await page.keyboard.press('k')
    await wait()
    assert.deepEqual(await page.evaluate(()=>[world.mode,world.zoom,!!window.study]),[0,1,false])
    await hit('[data-do=pause]')
    await show()
    await press('close')
    await page.waitForSelector('.menu-list')
    await hit('.menu-list [data-do=close]')
    if(!phone){
      await show()
      await press('library')
      const ids=await page.locator('.study-results [data-topic]').evaluateAll(rows=>rows.map(r=>r.dataset.topic))
      assert(ids.length>=211)
      const {errors,math}=await page.evaluate(async ids=>{
        const errors=[]
        let math=0
        for(const id of ids){
          study.visit(id)
          const root=document.querySelector('.study-scroll')
          if(!root.querySelector('h2')||root.querySelector('.katex-error'))errors.push('article '+id)
          math+=root.querySelectorAll('.katex').length
          const img=root.querySelector('img')
          if(img)try{await img.decode()}catch{errors.push('image '+id)}
          if(root.scrollWidth>root.clientWidth+1)errors.push('width '+id)
        }
        return {errors,math}
      },ids)
      console.log(ids.length,'articles,',math,'expressions')
      assert.deepEqual(errors,[])
      assert(math>=1100)
      await press('close')
      for(const [phase,advance] of [['sic',21],['park',0],['transpose',0],['final',0],['contingency',0],['entry',95],['mains',26],['splash',.6]]){
        // Skip to each simulated checkpoint. Hold the time during the pointer test.
        await page.evaluate(([key,t])=>{
          const C=flight.constructor
          const m=key==='contingency'?C.field('contingency','easy'):C.start(key,'easy')
          if(m.s.hold&&t>0)m.act()
          for(let j=0;j<60*t&&m.s.phase===key;j++)m.step(1/60)
          Object.assign(flight.s,m.s)
          flight.rate=1;flight.fast=false;world.reset()
          document.querySelector('[data-do=learn]').click()
        },[phase,advance])
        await page.waitForSelector('.study h2')
        await page.waitForTimeout(350)
        if(phase==='contingency'){
          // A worker can finish between rAF and an inspect() call. Draws
          // still reference this frame's terrain until the next reset.
          await page.waitForFunction(()=>!r.land.pending)
          const id=await page.evaluate(async()=>{
            const {land,frame}=r
            const old=frame.meshes.get('terrain')
            old.vertices.label='Terrain still on screen'
            old.indices.label='Terrain still on screen'
            await land.build(undefined,land.x,land.z,land.micro)
            if(frame.meshes.get('terrain')===old||!frame.draws.some(p=>p.mesh===old))throw Error('Expected terrain swap between draws')
            return (await study.inspect(.37,.74))?.slug
          })
          assert(id,'Could not inspect the displayed terrain during a worker swap')
        }
        const hits=await page.evaluate(async()=>{
          const hits=new Set()
          for(let i=0;i<7;i++)for(let j=0;j<7;j++){
            const found=await study.inspect((i+.5)/7,(j+.5)/7)
            if(!found)throw Error('No scene selection at '+i+','+j+' phase '+flight.s.phase)
            hits.add(found.slug)
          }
          return [...hits]
        })
        console.log(phase,hits.join(' '))
        assert(hits.length>=2)
        await bounds()
        await image(phase)
        await press('close')
      }
    }
    assert.deepEqual(issues,[])
    console.log(name,'passed',await page.evaluate(()=>document.documentElement.dataset.bundle))
  }catch(e){
    await image('failed').catch(()=>{})
    console.error(issues.slice(0,4))
    throw e
  }finally{await ctx.close()}
}
try{for(const phone of [false,true])await run(phone)}finally{await browser.close()}
