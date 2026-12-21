// PORT=4197 node --import tsx scripts/check-soil-relief.mjs
// Repeat the two close ground views from the family D audit, followed by
// a real print in the recorded bulk-sample chapter, under the same Sun.
import assert from 'node:assert/strict'
import {mkdirSync,readFileSync} from 'node:fs'
import {chromium} from 'playwright'
import {directStart} from './flight-start.mjs'
import {ground,setTerrain} from '../src/flight/terrain.ts'

const dir=process.env.CHECK_DIR||'artifacts/soil'
mkdirSync(dir,{recursive:true})
setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)
const browser=await chromium.launch({channel:'chrome',headless:true})
try{
  const page=await browser.newPage({viewport:{width:1440,height:904}})
  const issues=[]
  page.on('pageerror',e=>issues.push(e.message))
  page.on('console',m=>{if(['warning','error'].includes(m.type()))issues.push(m.text())})
  await directStart(page,{quality:'high',captions:false})
  await page.goto('http://127.0.0.1:'+(process.env.PORT||4197)+'/?diagnostics&eva=bulk')
  await page.waitForFunction(()=>window.r?.ready&&document.documentElement.dataset.offline==='ready',null,{timeout:90000})
  await page.context().setOffline(true)
  await page.locator('[data-do=start]').click()
  await page.waitForFunction(()=>window.flight?.s.phase==='eva'&&window.r.frame.tracks?.marks.length)
  await page.addStyleTag({content:'body>:not(canvas){visibility:hidden!important} canvas{visibility:visible!important}'})
  const [x,z]=await page.evaluate(()=>{
    flight.advance=()=>{}
    world.shake=false
    const draw=r.render.bind(r)
    r.render=()=>{
      const f=r.frame,c=f.cam
      if(window.shot){
        const [eye,target,fov]=window.shot
        c.eye.set(...eye);c.target.set(...target);c.fov=fov
        c.near=.034;c.shift=0;c.build(c.aspect)
        f.shadowAt.copy(c.target)
        f.exposure=1.17;f.macroFocus=0
      }
      draw()
    }
    const {x,z,marks}=r.frame.tracks
    const positions=marks.map(b=>[x+b.x+.05*Math.sin(b.yaw),z+b.z+.05*Math.cos(b.yaw)])
    const distance=([u,v])=>Math.hypot(u-x-5.89,v-z-10.64)
    return positions.sort((a,b)=>distance(a)-distance(b))[0]
  })
  const y=ground(x,z)
  // A centre crop keeps the scale independent of the scene's aspect.
  const metrics=async bytes=>page.evaluate(async data=>{
    const img=await createImageBitmap(new Blob([Uint8Array.from(atob(data),c=>c.charCodeAt(0))]))
    const side=Math.min(img.width,img.height)
    const ctx=new OffscreenCanvas(side,side).getContext('2d')
    ctx.drawImage(img,Math.floor((side-img.width)/2),Math.floor((side-img.height)/2))
    const pixels=ctx.getImageData(0,0,side,side).data
    const n=side*side,luma=new Uint8Array(n)
    for(let i=0;i<n;i++)luma[i]=Math.round(.299*pixels[i*4]+.587*pixels[i*4+1]+.114*pixels[i*4+2])
    luma.sort()
    const median=luma[n>>1],dark=luma.findIndex(v=>v>=median*.45)
    return {median,dark:dark/n,first:luma[Math.floor(.01*n)]}
  },bytes.toString('base64'))
  console.log('AS11-40-5877',await metrics(readFileSync('public/assets/learn/surface-as11-40-5877.jpg')))
  for(const [name,eye,target,fov] of [
    ['fresh',[-12,1.2,14],[-12,0,14.6],48.5],
    ['walked',[5.5,1.15,11],[5.5,0,10.62],48.5],
    ['tread',[x,y+.68,z+.12],[x,y,z],39],
    ['low',[x+.1,y+.28,z+.43],[x,y,z],44]
  ]){
    await page.evaluate(async shot=>{
      window.shot=shot
      for(let i=0;i<4||r.land.pending;i++){
        if(i>240)throw Error('terrain did not settle')
        await new Promise(done=>requestAnimationFrame(done))
      }
    },[eye,target,fov])
    const result=await metrics(await page.screenshot({path:dir+'/'+name+'.png'}))
    console.log(name,result)
    assert(result.median>66&&result.median<200,name+' exposure')
    assert(result.dark>.055&&result.dark<.35,name+' lost shadow detail')
  }
  assert.deepEqual(issues,[])
}finally{await browser.close()}
