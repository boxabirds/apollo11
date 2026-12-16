// node scripts/check-cloud-repeat.mjs http://127.0.0.1:4197/
// Looks straight down during the return and asks whether the clouds repeat. The
// measure is the best match of the cloud field with a shifted copy of itself, at
// any shift longer than a large cloud. A tiled field scores near 1.
import {chromium} from 'playwright'
import {directStart} from './flight-start.mjs'
import assert from 'node:assert/strict'

const base=process.argv[2]??'http://127.0.0.1:4197/'
const highestMatch=.45,fov=100,shortestKm=7,bankKm=5
const browser=await chromium.launch({channel:'chrome',headless:true})
const issues=[]
// Take away the mean of the surroundings. Otherwise one broad bank of cloud
// matches itself after any short shift.
function withoutBanks({a,w,h},metres){
  const reach=Math.max(2,Math.round(bankKm*1000/metres))
  return {w,h,a:a.map((v,i)=>{
    const x=i%w,y=Math.floor(i/w)
    let n=0,sum=0
    for(let q=Math.max(0,y-reach);q<=Math.min(h-1,y+reach);q++)
      for(let p=Math.max(0,x-reach);p<=Math.min(w-1,x+reach);p++){n++;sum+=a[q*w+p]}
    return v-sum/n
  })}
}
// Shifts in cells of a grid. Compare the overlap only, with its own mean.
function bestMatch({a,w,h},metres,shortest){
  let best={match:-1}
  for(let dy=0;dy<=h*.6;dy++)for(let dx=-Math.floor(w*.6);dx<=w*.6;dx++){
    const km=Math.hypot(dx,dy)*metres/1000
    if(km<shortest)continue
    let n=0,s=0,t=0,ss=0,tt=0,st=0
    for(let y=0;y<h-dy;y++)for(let x=Math.max(0,-dx);x<Math.min(w,w-dx);x++){
      const p=a[y*w+x],q=a[(y+dy)*w+x+dx]
      n++;s+=p;t+=q;ss+=p*p;tt+=q*q;st+=p*q
    }
    const match=(st-s*t/n)/Math.sqrt(Math.max(1e-9,(ss-s*s/n)*(tt-t*t/n)))
    if(match>best.match)best={match,km}
  }
  return best
}
try{
  const page=await (await browser.newContext({viewport:{width:1280,height:832},reducedMotion:'reduce'})).newPage()
  page.on('pageerror',e=>issues.push(e.message))
  page.on('console',e=>{if(['error','warning'].includes(e.type()))issues.push(e.text())})
  await directStart(page,{quality:'high',music:false,audio:false,radio:false,shake:false})
  await page.goto(new URL('?diagnostics&chapter=ready',base).href)
  await page.waitForFunction(()=>window.r?.ready,null,{timeout:90000})
  await page.locator('[data-do=start]').click()
  await page.waitForFunction(()=>window.flight&&(r.recoveryClouds?.ready??true),null,{timeout:30000})
  for(const km of [30,20,12]){
    const field=await page.evaluate(async([km,fov])=>{
      const m=flight,next=()=>new Promise(f=>requestAnimationFrame(f))
      m.s=m.constructor.start('entry','easy','us').s
      m.onPhase(m.s)
      // After the skip, not on the first way down.
      for(let i=0;i<60*900&&!(m.s.heat.elapsed>250&&m.s.heat.nav.h<km*1000);i++)m.step(1/60)
      m.s.running=false
      world.reset()
      world.look=f=>{f.cam.eye.set(0,0,0);f.cam.target.set(0,-10,0);f.cam.vertical.set(1,0,0);f.cam.fov=fov;f.cam.build(world.aspect)}
      for(let i=0;i<8;i++)await next()
      const d=r.device,t=r.weather.map,W=t.width,H=t.height,cell=8
      const out=d.createBuffer({size:W*8*H,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ}),enc=d.createCommandEncoder()
      enc.copyTextureToBuffer({texture:t},{buffer:out,bytesPerRow:W*8,rowsPerImage:H},[W,H,1])
      d.queue.submit([enc.finish()])
      await out.mapAsync(GPUMapMode.READ)
      const u=new Uint16Array(out.getMappedRange())
      const half=v=>{const e=v>>>10;return e?2**(e-15)*(1+(v&1023)/1024):v*2**-24}
      const w=W/cell,h=H/cell,a=new Array(w*h).fill(0)
      let covered=0
      for(let y=0;y<H;y++)for(let x=0;x<W;x++){
        const v=half(u[4*(y*W+x)+3])
        a[Math.floor(y/cell)*w+Math.floor(x/cell)]+=v/cell/cell
        if(v>.1)covered++
      }
      return {a,w,h,cover:covered/W/H,metres:2*r.frame.altitude*Math.tan(fov*Math.PI/360)/h}
    },[km,fov])
    const {match,km:shift}=bestMatch(withoutBanks(field,field.metres),field.metres,shortestKm)
    console.log(`${km} km up: cloud over ${(100*field.cover).toFixed(0)}%, best match with itself ${match.toFixed(2)} at ${shift.toFixed(1)} km`)
    assert(match<highestMatch,'The clouds repeat every '+shift.toFixed(1)+' km')
    if(km===30)assert(Math.abs(field.cover-.6)<.1,'Six tenths of cloud were reported, not '+field.cover)
  }
  assert.deepEqual(issues,[])
}finally{await browser.close()}
