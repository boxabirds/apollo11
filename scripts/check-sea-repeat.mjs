// node scripts/check-sea-repeat.mjs http://127.0.0.1:4197/
// Looks straight down at the Pacific from under the parachutes, with no cloud,
// and asks whether the waves repeat and how much of the sea is white. The
// repeat measure is the best match of the picture with a shifted copy of
// itself, beyond the length of a long swell. A tiled sea scores near 1.
import {chromium} from 'playwright'
import {directStart} from './flight-start.mjs'
import assert from 'node:assert/strict'

const base=process.argv[2]??'http://127.0.0.1:4197/'
// The swell is 139 m long (9.4 s), so shifts start beyond it.
const highestMatch=.3,shortestM=200,cell=4,fov=60,surroundM=300
// Monahan and O'Muircheartaigh (1980), W=3.84e-6 U^3.41, gives 0.5 to 0.8% for
// 16 to 18 knots. Allow for a whitecap's grey margin in a picture.
const whitecaps=[.25,1.2]
const browser=await chromium.launch({channel:'chrome',headless:true})
const issues=[]
// Take away the brightness of the surroundings: the sky's reflection changes
// smoothly across the picture and would match itself after any short shift.
function detail(a,w,h,metres){
  const reach=Math.max(2,Math.round(surroundM/metres))
  return a.map((v,i)=>{
    const x=i%w,y=Math.floor(i/w)
    let n=0,sum=0
    for(let q=Math.max(0,y-reach);q<=Math.min(h-1,y+reach);q++)
      for(let p=Math.max(0,x-reach);p<=Math.min(w-1,x+reach);p++){n++;sum+=a[q*w+p]}
    return v-sum/n
  })
}
function bestMatch(a,w,h,metres){
  let best={match:-1}
  for(let dy=0;dy<=h*.6;dy++)for(let dx=-Math.floor(w*.6);dx<=w*.6;dx++){
    const m=Math.hypot(dx,dy)*metres
    if(m<shortestM)continue
    let n=0,s=0,t=0,ss=0,tt=0,st=0
    for(let y=0;y<h-dy;y++)for(let x=Math.max(0,-dx);x<Math.min(w,w-dx);x++){
      const p=a[y*w+x],q=a[(y+dy)*w+x+dx]
      n++;s+=p;t+=q;ss+=p*p;tt+=q*q;st+=p*q
    }
    const match=(st-s*t/n)/Math.sqrt(Math.max(1e-12,(ss-s*s/n)*(tt-t*t/n)))
    if(match>best.match)best={match,m}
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
  await page.waitForFunction(()=>window.flight)
  await page.addStyleTag({content:'body>*:not(canvas):not(:has(canvas)){visibility:hidden!important}'})
  for(const height of [3400,1200,600]){
    const field=await page.evaluate(async([height,fov,cell])=>{
      const m=flight,next=()=>new Promise(f=>requestAnimationFrame(f))
      m.s=m.constructor.start('entry','easy','us').s
      m.onPhase(m.s)
      m.s.running=true
      for(let i=0;i<60*1000&&!(m.s.heat.elapsed>250&&m.s.heat.nav.h<height);i++)m.step(1/60)
      m.s.running=false
      world.reset()
      // Straight down, without the cloud between.
      world.look=f=>{f.cam.eye.set(0,0,0);f.cam.target.set(0,-10,0);f.cam.vertical.set(1,0,0);f.cam.fov=fov;f.cam.build(world.aspect);f.air=.0002}
      for(let i=0;i<20;i++)await next()
      const c=document.querySelector('canvas'),W=c.width,H=c.height
      const image=await createImageBitmap(c),o=new OffscreenCanvas(W,H),x=o.getContext('2d')
      x.drawImage(image,0,0)
      const d=x.getImageData(0,0,W,H).data,lum=new Float32Array(W*H)
      for(let i=0;i<W*H;i++)lum[i]=(.3*d[4*i]+.6*d[4*i+1]+.1*d[4*i+2])/255
      // Whitecaps stand clear of the water around them.
      const reach=20,margin=Math.floor(H/8)
      let white=0,count=0
      for(let y=margin;y<H-margin;y+=2)for(let X=margin;X<W-margin;X+=2){
        let s=0,n=0
        for(let q=-reach;q<=reach;q+=5)for(let p=-reach;p<=reach;p+=5){s+=lum[(y+q)*W+X+p];n++}
        count++
        if(lum[y*W+X]-s/n>.08)white++
      }
      const w=Math.floor((W-2*margin)/cell),h=Math.floor((H-2*margin)/cell),a=new Array(w*h).fill(0)
      for(let y=0;y<h*cell;y++)for(let X=0;X<w*cell;X++)a[Math.floor(y/cell)*w+Math.floor(X/cell)]+=lum[(y+margin)*W+X+margin]/cell/cell
      return {a,w,h,white:white/count,metres:2*r.frame.altitude*Math.tan(fov*Math.PI/360)/H*cell}
    },[height,fov,cell])
    const {match,m}=bestMatch(detail(field.a,field.w,field.h,field.metres),field.w,field.h,field.metres)
    console.log(`${height} m up: whitecaps ${(100*field.white).toFixed(2)}%, best match with itself ${match.toFixed(2)} at ${m.toFixed(0)} m`)
    assert(match<highestMatch,'The sea repeats every '+m.toFixed(0)+' m')
    if(height<=1200)assert(field.white*100>whitecaps[0]&&field.white*100<whitecaps[1],'Whitecaps cover '+(100*field.white).toFixed(2)+'%')
  }
  assert.deepEqual(issues,[])
}finally{await browser.close()}
