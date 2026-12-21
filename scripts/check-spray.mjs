import {chromium} from 'playwright'
import {directStart} from './flight-start.mjs'
import {createRequire} from 'node:module'
import {fileURLToPath} from 'node:url'
import {mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
const require=createRequire(import.meta.url)
const {PNG}=require(fileURLToPath(new URL('./lib/utilsBundle.js','file://'+require.resolve('playwright-core/package.json'))))
const out=process.env.CHECK_DIR||'artifacts/checks'
mkdirSync(out,{recursive:true})
const url=new URL('?eva=contingency&diagnostics',process.argv[2]||'http://127.0.0.1:4197/')
const browser=await chromium.launch({channel:'chrome',headless:true})
function difference(a,b){
  const {width:w,height:h,data}=PNG.sync.read(a),other=PNG.sync.read(b).data
  let lighter=0,darker=0,total=0,max=0,n=0
  for(let j=Math.ceil(h*.2);j<h*.8;j++)for(let i=Math.ceil(w*.24);i<w*.76;i++){
    const p=4*(j*w+i)
    const d=data[p+1]-other[p+1]
    n++;total+=Math.abs(d)
    lighter+=Number(d>6);darker+=Number(d< -6)
    max=Math.max(max,Math.abs(d))
  }
  return {mean:total/n,lighter,darker,max}
}
async function check(mobile){
  const name=mobile?'mobile':'desktop',issues=[]
  const ctx=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1400,height:850},
    deviceScaleFactor:1,isMobile:mobile,hasTouch:mobile,reducedMotion:'reduce'})
  const page=await ctx.newPage()
  page.on('pageerror',e=>issues.push(String(e)))
  page.on('console',m=>{if(['error','warning'].includes(m.type()))issues.push(m.text())})
  const ready=()=>page.waitForFunction(()=>document.documentElement.dataset.offline==='ready'&&window.r?.ready,null,{timeout:65000})
  const tick=()=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(0))))))
  const snapshot=async label=>{await tick();return page.screenshot({path:out+'/scuff-'+name+'-'+label+'.png'})}
  await directStart(page)
  await page.goto(url.href)
  await ready()
  await ctx.setOffline(true);await page.reload();await ready()
  await page.click('.launch')
  await page.waitForFunction(()=>window.flight?.s.phase==='eva')
  const setup=await page.evaluate(()=>{
    flight.advance=()=>{}
    const a=flight.s.astronaut,soil=a.soil
    const step=()=>flight.step(1/60,{x:0,y:0,z:-1,yaw:Math.PI,jump:false})
    for(let i=0;i<354;i++)step()
    const last=soil.events
    for(let i=0;i<115&&soil.events===last;i++)step()
    for(let i=0;i<9;i++)step()
    // Deterministic cutaway. The game and the simulator still generate
    // the pose, ground contact, lighting, shadows and dust at this time.
    const mark=a.prints.at(-1),g=flight.s.descent
    const ox=mark.x+g.x,oz=mark.z+g.z
    const render=r.render.bind(r),resize=r.resize.bind(r)
    r.resize=(w,h)=>resize(w,h,1)
    window.hideCloud=0
    r.render=()=>{
      const f=r.frame,w=f.cam
      let mean=0,n=0
      for(let i=1;i<f.grainCount*8;i+=8){mean+=f.grains[i];n++}
      const y=mean/Math.max(1,n)
      w.eye.set(ox-.368,y+.191,oz+.539)
      w.target.set(ox+.022,y-.008,oz+.299)
      w.fov=37
      w.build(w.aspect)
      if(window.hideCloud>0)f.params.fill(0,136,140)
      if(window.hideCloud===3){
        // Put a dense test parcel 1 m beneath the camera target along
        // the centre ray. Solid lunar soil must occlude every fragment.
        const q=w.target.clone().addScaledVector(w.forward,1)
        f.grains.set([q.x,q.y,q.z,.085,.2,1,0,0]);f.grainCount=1
      }
      if(window.hideCloud===2)f.grainCount=0
      render()
    }
    return [document.documentElement.dataset.bundle,r.samples,soil.events,soil.last.speed,soil.last.mass]
  })
  assert.equal(setup[1],mobile?1:4)
  await page.waitForFunction(()=>r.frame.grainCount>0&&r.frame.params[136]>0)
  await page.waitForFunction(()=>r.internalScale===1)
  await page.waitForTimeout(1000)
  const before=await page.evaluate(()=>JSON.stringify(flight.s.astronaut.soil))
  // Compare the canvas only. The control handover and task caption
  // fade on wall time even with the physics held at one instant.
  const hide=await page.addStyleTag({content:'body>:not(canvas){visibility:hidden!important} canvas{visibility:visible!important}'})
  const all=await snapshot('spray')
  await page.evaluate(()=>hideCloud=1)
  const noShadow=await snapshot('no-shadow')
  await page.evaluate(()=>hideCloud=2)
  const bed=await snapshot('bed')
  await page.evaluate(()=>hideCloud=3)
  const buried=await snapshot('occluded')
  await hide.evaluate(el=>el.remove())
  const contrast=difference(all,bed),shadow=difference(all,noShadow),occluded=difference(buried,bed)
  console.log(name,setup,{contrast,shadow,occluded})
  assert(occluded.mean<.4,'solid soil must hide grains behind it')
  assert(contrast.mean>.25&&contrast.max>14)
  assert(shadow.darker>120)
  assert.equal(await page.evaluate(()=>JSON.stringify(flight.s.astronaut.soil)),before)
  await page.evaluate(()=>{hideCloud=0;document.querySelector('[data-do=learn]').click()})
  await page.waitForSelector('.study h2')
  await tick()
  const hit=await page.evaluate(async()=>{
    for(let j=-2;j<=3;j++)for(let i=-3;i<=3;i++){
      const part=await study.inspect(.5+i*.049,.5+j*.049)
      if(part?.slug==='dust')return true
    }
    return false
  })
  assert(hit,'Select active dust against the nearby ground')
  await page.locator('#grain-speed').evaluate(el=>{el.value='0.90';el.dispatchEvent(new Event('input',{bubbles:true}))})
  const measures=()=>page.locator('.grain-lab dd').allTextContents()
  const short=await measures()
  assert.deepEqual(short,['0.55 s','6.2 cm','43.2 cm'])
  await page.locator('#grain-angle').focus()
  await page.keyboard.press('ArrowRight')
  assert.notDeepEqual(await measures(),short)
  await page.keyboard.press('ArrowLeft')
  await page.evaluate(()=>document.querySelector('.grain-lab').scrollIntoView({block:'center',behavior:'instant'}))
  await snapshot('lab')
  for(const id of ['dust','residue']){
    await page.evaluate(slug=>study.visit(slug),id)
    await page.click('[data-guide=technical]')
    assert.equal(await page.locator('.katex-error').count(),0)
    assert(await page.locator('.study-data b').count()>=4)
    assert(await page.locator('.study-scroll').evaluate(el=>el.scrollWidth<=el.clientWidth+1))
    await page.evaluate(()=>document.querySelector('.study-data').scrollIntoView({block:'center',behavior:'instant'}))
    if(id==='residue')await snapshot('coating')
  }
  assert.deepEqual(issues,[])
  await ctx.close()
}
try{for(const mobile of [false,true])await check(mobile)}finally{await browser.close()}
