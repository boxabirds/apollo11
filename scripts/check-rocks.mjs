// node --import tsx scripts/check-rocks.mjs http://127.0.0.1:4237/
import assert from 'node:assert/strict'
import {mkdirSync,readFileSync} from 'node:fs'
import {chromium} from 'playwright'
import {directStart} from './flight-start.mjs'
import {setTerrain} from '../src/flight/terrain.ts'
import {lunarSurface,rockField} from '../src/flight/rocks.ts'
import {suitRadius} from '../src/flight/surfaceWalk.ts'
import {discContact,sweepDisc} from '../src/flight/surfaceSweep.ts'
import {stance} from '../src/flight/steps.ts'

const root=process.argv[2]??'http://127.0.0.1:4237/'
const output=process.argv[3]??'artifacts/checks/rocks'
mkdirSync(output,{recursive:true})
setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)
// The stones are picked by build, as in tests/surfaceWalk.test.ts: a face
// to stop at, a crest to jump onto and a fragment that
// this walk brings a boot down on.
const pick=(low,high,radius)=>rockField().filter(s=>s.top-s.bed>=low&&s.top-s.bed<high&&s.radius>radius)
  .sort((a,b)=>Math.hypot(a.x,a.z)-Math.hypot(b.x,b.z))[0].id
const face=pick(.46,.6,.5),crest=pick(.32,.36,.6),fragment=pick(.145,.155,.165)
const browser=await chromium.launch({channel:'chrome',headless:true})
async function check(mobile){
  const size=mobile?'portrait':'desktop'
  const viewport=mobile?{width:390,height:844}:{width:1512,height:920}
  const page=await browser.newPage({viewport,isMobile:mobile,hasTouch:mobile,reducedMotion:'reduce'})
  const issues=[]
  page.on('pageerror',err=>issues.push(err.message))
  page.on('console',m=>{if(['warning','error'].includes(m.type()))issues.push(m.text().slice(0,250))})
  await directStart(page,{captions:false})
  await page.goto(new URL('?diagnostics&eva=contingency',root).href)
  await page.waitForFunction(()=>window.r?.ready)
  await page.locator('button[data-do="start"]').first().click()
  await page.waitForFunction(()=>window.flight?.s.phase==='eva')
  const site=await page.evaluate(()=>{
    // Use the game's own fixed-step solver. Only set starting coordinates,
    // the camera and buttons. No skeletal transforms or terrain edits.
    flight.advance=()=>{}
    world.shake=false
    window.scene=structuredClone(flight.s)
    return {x:scene.descent.x,z:scene.descent.z}
  })
  async function pose(id,n,view){
    const b=rockField().find(s=>s.id===id)
    const angle=id===fragment?.1:.2
    const distance=id===fragment?1.29:id===crest?1.961:1.21
    const shift=id===fragment?.187:0
    const u=2*Math.sin(angle),v=2*Math.cos(angle)
    const d=sweepDisc(lunarSurface(),b.x+u,b.z+v,-u,-v,suitRadius,q=>q===b,false)
    const px=b.x+u+d.x,pz=b.z+v+d.z
    const {nx,nz}=discContact(b,px,pz,suitRadius)
    const heading=Math.atan2(-nx,-nz)
    const x=px+nx*distance-nz*shift-site.x,z=pz+nz*distance+nx*shift-site.z
    const feet=stance({x,z,yaw:heading})
    return page.evaluate(({n,initial,view,slow,leap})=>{
      const s=flight.s=structuredClone(scene),a=s.astronaut
      Object.assign(a,initial,{printAt:-1,firstPrint:false,prints:[],soil:null,dx:0,dz:0,move:false,work:0})
      s.running=true;s.hold=false
      const [yaw,pitch,zoom,panX,panY]=view
      Object.assign(world,{mode:0,yaw,pitch,zoom,panX,panY})
      let descending=false
      for(let i=0;i<n;i++){
        flight.step(1/60,{x:0,y:0,yaw:0,turn:0,z:descending?0:-1,run:!slow,jump:leap&&i===47})
        if(a.dy<0)descending=true
      }
      return {x:a.x+s.descent.x,z:a.z+s.descent.z,h:a.h,rise:a.feet.relief??0}
    },{n,initial:{x,z,heading,feet},view,slow:id===fragment,leap:id===crest})
  }
  const view=[-2.41,-.116,.61,-.051,.015]
  await pose(fragment,91,view)
  await page.evaluate(async()=>{
    for(let i=0;i<60;i++)await new Promise(r=>requestAnimationFrame(r))
  })
  await pose(fragment,91,view)
  const measure=await page.evaluate(async()=>{
    const input={x:0,y:0,z:-1,yaw:0,turn:0,run:false,jump:false}
    const frames=[],ticks=[]
    const start=performance.now()
    let t=start,max=0
    for(let i=0;i<180;i++){
      await new Promise(r=>requestAnimationFrame(r))
      const row=performance.now()
      flight.step(1/60,input)
      frames.push(row-t);ticks.push(performance.now()-row)
      max=Math.max(max,flight.s.astronaut.feet.relief??0)
      t=row
    }
    frames.sort((a,b)=>a-b);ticks.sort((a,b)=>a-b)
    return {vendor:r.adapter?.info?.vendor,architecture:r.adapter?.info?.architecture,
      canvas:[r.canvas.width,r.canvas.height],target:[r.target?.width,r.target?.height],
      fps:180000/(t-start),median:frames[90],p95:frames[171],tickMedian:ticks[90],tick95:ticks[171],max}
  })
  console.log(size,measure)
  assert(measure.max>.06,'an actual step over the surface is required')
  if(!mobile)await page.addStyleTag({content:'body>:not(canvas){visibility:hidden!important} canvas{visibility:visible!important}'})
  const options=[
    ['edge',face,166,mobile?[-1.985,-.14,.57,-.08,-.016]:[-2.35,-.15,.59,-.13,-.016]],
    ['step',fragment,195,view],
    ['lift',crest,118,mobile?[-2.99,-.094,.59,-.055,-.032]:[-3.09,-.147,.60,-.083,-.032]],
    ['crest',crest,146,mobile?[-3.02,-.14,.56,0,.015]:[-3.12,-.154,.57,0,.014]],
  ]
  if(!mobile)options.push(['tread',fragment,195,[-2.61,-.091,.4,-.034,-.369]],['release',fragment,240,[-2.48,-.11,.41,0,-.35]])
  for(const [name,id,frame,camera] of options){
    const p=await pose(id,frame,camera)
    if(name==='edge'){
      const obstacle=rockField().find(s=>s.id===id)
      assert(Math.abs(discContact(obstacle,p.x,p.z,suitRadius).gap)<.00001)
    }
    if(name==='lift')assert(p.h>.43)
    if(name==='crest')assert(!p.h&&p.rise>.24)
    if(name==='step')assert(!p.h&&p.rise>.071)
    await page.waitForTimeout(360)
    await page.screenshot({path:output+'/'+size+'-'+name+'.png'})
  }
  await page.close()
  assert.deepEqual(issues,[])
}
try{await check(false);await check(true)}finally{await browser.close()}

