// node scripts/check-sunrise.mjs http://127.0.0.1:4197/ [mobile]
// Check the display and Learn picker after an offline reload. Project
// each observation along the actual solar direction passed to WebGPU.
import {chromium} from 'playwright'
import {directStart} from './flight-start.mjs'
import {mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
const root=process.argv[2]??'http://127.0.0.1:4197/'
const mobile=process.argv.includes('mobile')
const dir=process.env.CHECK_DIR??'artifacts/checks'
mkdirSync(dir,{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true})
const viewport=mobile?{width:390,height:844}:{width:1472,height:848}
const context=await browser.newContext({viewport,hasTouch:mobile,isMobile:mobile,
  deviceScaleFactor:mobile?1.5:1,reducedMotion:'reduce'})
const page=await context.newPage(),errors=[]
page.on('console',e=>{if(['warning','error'].includes(e.type()))errors.push(e.text().slice(0,360))})
page.on('pageerror',e=>errors.push(e.message))
const ready=()=>page.waitForFunction(()=>window.r?.ready&&document.documentElement.dataset.offline==='ready',null,{timeout:60000})
try{
  await directStart(page)
  await page.goto(new URL('?diagnostics&chapter=park',root).href)
  await ready()
  await context.setOffline(true)
  await page.reload();await ready()
  assert.equal(await page.evaluate(()=>navigator.onLine),false)
  await page.locator('[data-do=start]').click()
  await page.waitForFunction(()=>window.flight?.s.phase==='park')
  for(const phase of ['tli','low']){
    await page.evaluate(p=>{
      flight.advance=()=>{}
      flight.s=flight.constructor.start(p,'easy','us').s
      flight.onPhase(flight.s)
      world.reset()
    },phase)
    await page.waitForTimeout(1340)
    const times=phase==='tli'?[10013,10055,10098,10106,10109.5,10111.5,10114,10118,10123,10138,10157,10187]:
      [365812,365860,365895,365904,365912,365914,365916,365921,365924,365926,365928,365930,365932,365937,365962,366033,366207,366439]
    const samples=new Map()
    for(const t of times){
      const data=await page.evaluate(async([t,phase])=>{
        const s=flight.s
        if(phase==='tli'){
          while(s.time<t-1e-6&&s.phase===phase&&!s.failure&&s.running)flight.step(1/60)
        }else flight.step(t-s.time)
        if(Math.abs(s.time-t)>.021)throw Error('clock stopped at '+s.time)
        for(let i=0;i<6;i++)await new Promise(requestAnimationFrame)
        const f=r.frame,c=f.cam,sun=c.ndc(c.eye.clone().addScaledVector(f.sun,1e5))
        const ratio=phase==='tli'?f.earthSize:f.moonSize
        return {t:s.time,phase,w:world.mode,mode:f.mode,light:f.light,
          radius:f.params[131]/Math.tan(c.fov*Math.PI/360)/2,
          dip:(Math.asin(f.sun.y)+Math.acos(ratio))*180/Math.PI,
          x:(sun.x+1)/2,y:(1-sun.y)/2,beam:Array.from(f.params.slice(128,131))}
      },[t,phase])
      const name='sunrise-'+(mobile?'mobile-':'desktop-')+phase+'-'+t
      const png=await page.screenshot({path:process.env.NO_SHOTS?undefined:dir+'/'+name+'.png'})
      const rgb=await page.evaluate(async([bytes,x,y,r])=>{
        const pic=await createImageBitmap(new Blob([Uint8Array.from(atob(bytes),x=>x.charCodeAt(0))],{type:'image/png'}))
        const {width:w,height:h}=pic
        const c=new OffscreenCanvas(w,h).getContext('2d',{willReadFrequently:true})
        c.drawImage(pic,0,0);pic.close()
        const u=x*w,v=y*h,R=r*h
        if(u<R||u>w-R||v<R||v>h-R)return null
        const p=c.getImageData(Math.floor(u-R),Math.floor(v-R),Math.ceil(2*R),Math.ceil(2*R))
        const mean=[0,0,0]
        let n=0
        for(let j=0;j<p.height;j++)for(let i=0;i<p.width;i++){
          if(Math.hypot(i+Math.floor(u-R)+.5-u,j+Math.floor(v-R)+.5-v)>R*.72)continue
          for(let k=0;k<3;k++)mean[k]+=p.data[4*(j*p.width+i)+k]
          n++
        }
        return mean.map(z=>Math.round(z/n))
      },[png.toString('base64'),data.x,data.y,data.radius])
      samples.set(t,{...data,rgb})
      console.log(name,data.x.toFixed(3),data.y.toFixed(3),data.dip.toFixed(2),data.light.toFixed(2),rgb)
      assert.equal(data.w,0)
      assert.equal(data.mode,phase==='tli'?1:2)
      if(t===10118||t===365937){
        await page.keyboard.press('k')
        await page.waitForFunction(()=>window.study?.slug)
        const slug=await page.evaluate(async([x,y])=>(await study.inspect(x,y))?.slug,[data.x,data.y])
        assert.equal(slug,'sun')
        await page.keyboard.press('Escape')
        await page.waitForFunction(()=>!window.study)
      }
      assert.deepEqual(errors,[])
    }
    const tli=phase==='tli'
    const [before,first,half,clear]=(tli?[10098,10106,10109.5,10118]:
      [365921,365924,365928,365937]).map(t=>samples.get(t))
    assert.equal(before.light,0)
    assert.equal(clear.light,1)
    assert(half.light>.46&&half.light<.62)
    assert(before.y>half.y&&half.y>clear.y)
    for(const {x,y,rgb} of [before,first,half,clear]){
      assert(x>.73&&x<.84&&y>.29&&y<.4)
      assert(rgb?.every(Number.isFinite))
    }
    // The Earth's glowing limb is already red before sunrise. Lunar
    // relief is dark and occludes the disc beyond the spherical crossing.
    if(tli){
      assert(before.rgb[0]>before.rgb[2]+10)
      assert(half.beam[0]>half.beam[1]*2)
    }else{
      assert(before.dip>.32&&before.rgb.every(c=>c<40))
      assert(first.light>0&&first.light<.2)
      assert(half.rgb[0]>first.rgb[0]+50)
    }
    assert(clear.rgb.every(c=>c>235))
  }
  console.log('Offline',await page.evaluate(()=>document.documentElement.dataset.bundle))
}finally{await browser.close()}
