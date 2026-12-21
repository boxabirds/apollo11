// Against a local Vite development server. Load only the normal renderer,
// transfer, gesture-independent camera geometry and the actual Learn picker.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {chromium} from 'playwright'
import {PNG} from 'playwright-core/lib/utilsBundle'

const url=new URL('__earth_test__.html',process.argv[2]??'http://127.0.0.1:5173/')
const out=process.env.CHECK_DIR??'artifacts/checks/transfer-earth'
mkdirSync(out,{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true})
const records={}
async function run(phone){
  const label=phone?'touch':'desktop'
  const viewport=phone?{width:400,height:848}:{width:1080,height:720}
  const ctx=await browser.newContext({viewport,hasTouch:phone,isMobile:phone,deviceScaleFactor:1})
  const p=await ctx.newPage()
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  p.on('console',m=>{if(['error','warning'].includes(m.type()))errors.push(m.text())})
  await p.route(url.href,route=>route.fulfill({contentType:'text/html',body:'<meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0}</style><canvas></canvas>'}))
  await p.goto(url.href)
  await p.evaluate(async()=>{
    const [{Renderer},{Picker},{M,V},{transferView},{drawMarble,attitude,lightDeparture},{FlightArchive},{earthPhotos}]=await Promise.all([
      '/src/gpu/renderer.ts','/src/gpu/picker.ts','/src/gpu/geometry.ts','/src/world/celestial.ts',
      '/src/world/marble.ts','/src/flight/seek.ts','/src/data/earthPhotos.ts'
    ].map(p=>import(p)))
    const aspect=innerWidth/innerHeight
    const r=await Renderer.open(document.querySelector('canvas'))
    window.r=r
    r.resize(innerWidth,innerHeight,1)
    await r.pending
    r.loadPortrait(11)
    r.loadPortrait(17)
    const archive=new FlightArchive(),picker=new Picker(r)
    const degree=Math.PI/180
    const states=new Map()
    function flight(t){
      if(states.has(t))return states.get(t)
      const g=archive.seek(t,'easy','us')
      let row=g.next()
      while(!row.done)row=g.next()
      states.set(t,row.value)
      return row.value
    }
    const rotate=v=>v.set(v.z,v.x,v.y)
    window.draw=async({time,type='normal',aim='earth',roll=0,zoom=.76,hide=[]})=>{
      const f=r.frame
      f.reset()
      const id=type==='gallery17'?17:11
      if(type.startsWith('tape')){
        // Face the aft side of the cone. Place a lit Earth in the specular
        // direction behind the eye, out of frame except in the tape.
        const w=type==='tapeCabin'?f.beginOutside():f
        transferView(w,flight(time))
        w.earth.set(0,.71,-.71).normalize()
        w.earthSize=.19
        w.sun.copy(w.earth).negate()
        lightDeparture(w,flight(time))
        w.draw('command',M())
        f.cam.eye.set(0,2.24,-6.25)
        f.cam.target.set(0,1.2,-1.46)
        f.cam.fov=10
        if(type==='tapeCabin'){f.mode=6;f.finishOutside(M())}
        f.cam.build(aspect)
      }else if(type.startsWith('gallery')||type.startsWith('registered')){
        drawMarble(f,aspect,id)
        if(type.endsWith('Far')){
          // The reverse hemisphere cannot be visible in a single frame.
          // Its entire surface must come from the flight map.
          f.earth.negate()
          f.sun.negate()
          f.cam.target.negate()
          f.cam.build(aspect)
        }
        if(type.startsWith('registered')){
          f.mode=7
          f.earthSize=6371000/earthPhotos[11].distance
          lightDeparture(f,flight(time))
        }
      }else{
        const s=flight(time)
        const w=type==='cabin'?f.beginOutside():f
        transferView(w,s)
        if(type==='near'){
          const a=w.latitude*degree,b=w.longitude*degree
          const radial=V(Math.cos(a)*Math.cos(b),Math.cos(a)*Math.sin(b),Math.sin(a))
          const west=V(Math.sin(b),-Math.cos(b),0)
          const q=attitude(0,0,0).setFromRotationMatrix(M().makeBasis(west,radial,west.clone().cross(radial)))
          w.params.set(q.toArray(),124)
          w.draws=[]
          w.mode=7
        }
        if(type==='rotated'){
          w.mode=7
          for(const dir of [w.earth,w.moon,w.sun])rotate(dir)
          for(let i=0;i<9;i+=3)rotate(V().fromArray(w.basis,i)).toArray(w.basis,i)
        }
        lightDeparture(w,s)
        const b=w.basis,eye=w.earth
        const obs=V(...[0,3,6].map(i=>-V().fromArray(b,i).dot(eye)))
        const q=attitude(Math.asin(obs.z),Math.atan2(obs.y,obs.x),roll*degree)
        const up=V(0,1,0).applyQuaternion(q)
        f.cam.vertical.set(0,0,0)
        for(let i=0;i<3;i++)f.cam.vertical.addScaledVector(V().fromArray(b,i*3),up.getComponent(i))
        if(aim==='moon')f.cam.vertical.set(0,0,1)
        f.cam.eye.set(0,0,0)
        f.cam.target.copy(aim==='earth'?eye:w.moon)
        const k=aim==='earth'?w.params[202]||w.earthSize:w.moonSize
        f.cam.fov=2*Math.atan(Math.tan(Math.asin(k))/(zoom*Math.min(1,aspect)))/degree
        if(type==='cabin'){f.mode=6;f.finishOutside(M())}
        f.cam.build(aspect)
      }
      const saved=hide.map(key=>[key,r.tex.get(key)])
      for(const key of hide)r.tex.views.set(key,r.tex.get('blank'))
      if(hide.length)r.refresh()
      r.render()
      await r.device.queue.onSubmittedWorkDone()
      for(const [key,view] of saved)r.tex.views.set(key,view)
      if(hide.length)r.refresh()
      const centre=await picker.read(.5,.5),edge=await picker.read(.016,.02)
      const [x,y,z]=centre.local,g=f.outside??f
      return {mode:g.mode,atlas:g.params[200]===-5337?g.params[201]:0,
        samples:r.samples,centre:centre.kind,edge:edge.kind,lat:Math.atan2(z,Math.hypot(x,y))/degree,lon:Math.atan2(y,x)/degree}
    }
  })
  await p.waitForFunction(()=>r.tex.views.has('apolloEarth')&&[11,17].every(k=>r.tex.views.has('portrait'+k)))
  await p.waitForTimeout(420)
  await ctx.setOffline(true)
  const photos={}
  const shot=async(name,opt)=>{
    const data=await p.evaluate(options=>window.draw(options),opt)
    const bytes=await p.screenshot()
    writeFileSync(out+'/'+label+'-'+name+'.png',bytes)
    const {width:w,height:h,data:pixels}=PNG.sync.read(bytes)
    photos[name]=pixels
    let sum=0,n=0,red=0,peak=0,sparks=0
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const at=4*(y*w+x)
      const a=pixels[at],b=pixels[at+1],c=pixels[at+2]
      const radius=Math.hypot(x+.5-w*.5,y+.5-h*.5)*2/Math.min(w,h)
      if(radius<.69){
        sum+=(a+b+c)/3;n++
        if(a>120&&a>b*1.8&&a>c*1.8)red++
        peak=Math.max(peak,Math.min(a,b,c))
      }
      if(radius>1&&Math.max(a,b,c)>30)sparks++
    }
    const record=records[label+'-'+name]={...data,mean:sum/n,red,peak,sparks}
    if(process.env.DEBUG)console.log(name,JSON.stringify(record))
    assert.equal(data.samples,phone?1:4)
    if(opt.type?.startsWith('tape'))return record
    assert.equal(data.edge,-6)
    if(opt.aim!=='moon')assert.equal(sparks,0,'stray stars or lunar image')
    assert(red/n<.001,'saturated twilight ribbon')
    return record
  }
  const diff=(a,b,limit,disk=0,min=-1)=>{
    const {width:w,height:h}=viewport
    let total=0,count=0
    for(let i=0;i<photos[a].length;i+=4){
      if(disk&&Math.hypot((i/4)%w+.5-w/2,Math.floor(i/4/w)+.5-h/2)>disk*Math.min(w,h)/2)continue
      for(let c=i;c<i+3;c++){
        total+=Math.abs(photos[a][c]-photos[b][c]);count++
      }
    }
    console.log(label,a,b,'mean absolute RGB error',(total/count).toFixed(4))
    assert(total/count<limit,'unexpected camera or radiance discontinuity in '+a+' vs '+b)
    assert(total/count>min,'reference texture made no visible contribution to '+a)
  }
  const terrain=await shot('terrain',{time:272000,aim:'moon'})
  const globe=await shot('globe',{time:272000,aim:'moon',type:'near'})
  assert.equal(terrain.mode,2)
  assert.equal(globe.mode,7)
  diff('terrain','globe',1.6)
  const arrival=await shot('arrival',{time:272000})
  assert.equal(arrival.mode,2)
  assert.equal(arrival.atlas,11)
  await shot('distant',{time:272000,type:'near'})
  diff('arrival','distant',.12)
  const equator=await shot('pacific',{time:36012,roll:-15.274})
  assert.equal(equator.atlas,11)
  assert(Math.abs(equator.lon+129.439)<.03)
  await shot('rotated',{time:36012,type:'rotated',roll:-15.274})
  await shot('cabin',{time:36012,type:'cabin',roll:-15.274})
  diff('pacific','rotated',.12)
  diff('pacific','cabin',.12)
  const g=await shot('gallery',{time:82970,type:'gallery11'})
  assert.equal(g.centre,-1)
  assert(Math.abs(g.lon-43.3285)<.02)
  const seventeen=await shot('gallery17',{time:82970,type:'gallery17'})
  assert.equal(seventeen.centre,-1)
  assert(Math.abs(seventeen.lon-37.5)<.02)
  assert.equal((await shot('aligned',{time:82970,type:'registered'})).atlas,11)
  // The gallery shows a single exposure. The flying globe reprojects
  // the same coastlines and lights them from the present Sun.
  // Restrict the comparison to the disc so blank sky cannot hide a
  // different map. At the same time the live camera agrees pixel for pixel.
  diff('gallery','aligned',9,.324)
  await shot('galleryFar',{time:82970,type:'galleryFar'})
  await shot('registeredFar',{time:82970,type:'registeredFar'})
  diff('galleryFar','registeredFar',.12,.324)
  // Disable each texture set independently. The real atlas must be the
  // only source of the reflection, through both exterior passes.
  const tape={time:18360,type:'tape'}
  await shot('tape',tape)
  await shot('tapeCabin',{...tape,type:'tapeCabin'})
  await shot('tapeLegacyOff',{...tape,hide:['earth','clouds']})
  await shot('tapeMapOff',{...tape,hide:['apolloEarth']})
  diff('tape','tapeCabin',.12)
  diff('tape','tapeLegacyOff',.01)
  diff('tape','tapeMapOff',Infinity,0,1)
  const africa=await shot('africa',{time:82970,roll:-22.15})
  assert.equal(africa.atlas,11)
  assert(Math.abs(africa.lon-43.327)<.03)
  const start=await shot('caribbean',{time:18360})
  assert.equal(start.atlas,11)
  assert(start.mean>40&&start.peak>140)
  const tomorrow=await shot('next-day',{time:82970+86400})
  assert.equal(tomorrow.atlas,11)
  for(const [name,time] of [['coast',8*3600],['late',38580],['edge',12*3600],['ocean',15*3600],
      ['asia',17*3600],['india',19*3600],['africa-edge',21*3600]]){
    const view=await shot(name,{time})
    assert.equal(view.atlas,11)
    assert(view.mean>40&&view.peak>140)
  }
  const lunar=await shot('moon',{time:137*3600+60,aim:'moon'})
  assert.equal(lunar.centre,-4)
  assert.equal(lunar.atlas,0)
  assert.deepEqual(errors,[])
  await ctx.close()
}
try{
  await run(false)
  if(!process.env.DESKTOP_ONLY)await run(true)
  writeFileSync(out+'/measurements.json',JSON.stringify(records,null,2))
}finally{await browser.close()}
