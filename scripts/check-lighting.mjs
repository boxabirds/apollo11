// node --import tsx scripts/check-lighting.mjs http://127.0.0.1:4197/ [mobile]
// Exercise the real WebGPU pipelines after an offline reload. GPU values
// are read back before the display transform. PNGs record the final view.
import {checkColumns} from './check-columns.mjs'
import {chromium} from 'playwright'
import {directStart} from './flight-start.mjs'
import {readFileSync,mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
import {firstLight} from '../src/flight/pace.ts'
import {TLI} from '../src/flight/saturn.ts'
import {slant,measuredSun,tsi} from '../src/flight/daylight.ts'
const base=process.argv[2]??'http://127.0.0.1:4197/'
const mobile=process.argv.includes('mobile')
const offline=!process.env.LIVE
const folder=process.env.CHECK_DIR??'artifacts/checks'
mkdirSync(folder,{recursive:true})
const path=name=>folder+'/light-'+(mobile?'mobile':'desktop')+'-'+name+'.png'
const source=['common','globe'].map(name=>readFileSync('src/gpu/'+name+'.wgsl','utf8')).join('\n')+`
@group(0) @binding(7) var<storage,read_write> result:array<vec4f,256>;
@compute @workgroup_size(32) fn columns(@builtin(global_invocation_id) id:vec3u){
  let p=f32(id.x)/127.;
  let c=p*p;
  let h=97.*p;
  result[id.x]=vec4f(slantMass(c),tangentMass(h),g.beam.w);
  let low=(c+shellOffset(c,lowCloudRadius))/(1.+lowCloudRadius);
  let high=(c+shellOffset(c,highCloudRadius))/(1.+highCloudRadius);
  result[128u+id.x]=vec4f(aboveCloud(low,false),aboveCloud(high,true));
}`
const browser=await chromium.launch({channel:'chrome',headless:true})
const context=await browser.newContext({viewport:mobile?{width:412,height:898}:{width:1440,height:880},
  hasTouch:mobile,isMobile:mobile,deviceScaleFactor:mobile?1.5:1,reducedMotion:'reduce'})
const page=await context.newPage()
const errors=[]
page.on('console',e=>{if(['warning','error'].includes(e.type()))errors.push(e.text())})
page.on('pageerror',e=>errors.push(e.message))
page.setDefaultTimeout(30000)
const near=(x,y,tol,label)=>assert.ok(Math.abs(x-y)<=tol,label+' '+x+' vs '+y+' ±'+tol)
try{
  const ready=()=>page.waitForFunction(offline=>window.r?.ready&&(!offline||document.documentElement.dataset.offline==='ready'),offline)
  await directStart(page)
  await page.goto(new URL('?diagnostics&chapter=ready',base).href)
  await ready()
  if(offline){await context.setOffline(true);await page.reload();await ready()}
  assert.equal(await page.evaluate(()=>navigator.onLine),!offline)
  await page.locator('[data-do=start]').click()
  await page.waitForFunction(()=>window.flight?.s.phase==='ready')
  await checkColumns(page)
  const atmosphere=await page.evaluate(async code=>{
    world.shake=false
    flight.s.running=false
    const d=r.device
    const module=d.createShaderModule({code})
    const pipe=await d.createComputePipelineAsync({layout:'auto',compute:{module,entryPoint:'columns'}})
    const n=256*16
    const gpu=d.createBuffer({size:n,usage:GPUBufferUsage.COPY_SRC|GPUBufferUsage.STORAGE})
    const cpu=d.createBuffer({size:n,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ})
    const bind=d.createBindGroup({layout:pipe.getBindGroupLayout(0),entries:[
      {binding:0,resource:{buffer:r.globals}},{binding:7,resource:{buffer:gpu}}]})
    const enc=d.createCommandEncoder(),p=enc.beginComputePass()
    p.setPipeline(pipe);p.setBindGroup(0,bind);p.dispatchWorkgroups(4);p.end()
    enc.copyBufferToBuffer(gpu,0,cpu,0,n)
    d.queue.submit([enc.finish()])
    await cpu.mapAsync(GPUMapMode.READ)
    const values=Array.from(new Float32Array(cpu.getMappedRange()))
    cpu.unmap();cpu.destroy();gpu.destroy()
    return values
  },source)
  let gas=0,haze=0,limb=0,tau=0,aloft=0
  for(let i=0;i<128;i++){
    const p=i/127,h=p*97000
    const ref=slant(0,p*p)
    const tangent=slant(h,0).gas*2
    const [a,b,c,angle]=atmosphere.slice(i*4,i*4+4)
    gas=Math.max(gas,Math.abs(a/ref.gas-1))
    haze=Math.max(haze,Math.abs(b/ref.haze-1))
    if(h<=60e3)limb=Math.max(limb,Math.abs(c/tangent-1))
    tau=Math.max(tau,Math.abs(Math.exp(-c*.097275)-Math.exp(-tangent*.097275)))
    near(angle,.004575,.00001,'solar radius')
    for(const [height,offset] of [[2400,0],[10500,2]]){
      const mu=Math.sqrt(1-(1-p**4)*(6371000/(6371000+height))**2)
      const ray=slant(height,mu)
      const j=512+i*4+offset
      aloft=Math.max(aloft,Math.abs(atmosphere[j]/ray.gas-1),Math.abs(atmosphere[j+1]/ray.haze-1))
    }
  }
  console.log('WebGPU vs integrated columns, maximum relative errors and green transmission error',{gas,haze,limb,tau,aloft})
  assert(gas<.0005&&haze<.0005&&limb<.034&&tau<.005&&aloft<.0005)
  const states=[
    ['arm',0,'arm'],['ready',0,'ready'],['count',0,'count'],['sic',0,'launch'],['sic',0,'rotated',1.67],
    ['sic',27.3,'inside'],['sic',35,'cabin',0,2],['sic',64,'middle'],['sic',76,'cirrus'],
    ['sic',89,'florida',-.8,0,.42],['sic',97+14/60,'before'],['sic',97.25,'after'],
    ['sic',112,'upper'],['sic',119+27/60,'local'],['sic',119+28/60,'globe'],
    ['park',60,'orbit'],['park',1916.5,'sunset'],['tli',0,'night'],['tli',firstLight-TLI,'grazing'],
    ['tli',256,'red'],['tli',258.8,'amber'],['tli',263,'clear'],['tli',273.8,'sunlit'],
    ['tli',345.9,'endburn'],['tli',258.8,'cabin-dawn',0,2]]
  const samples={}
  for(const args of states){
    const name=args[2]
    const data=await page.evaluate(async([phase,time,,yaw=0,mode=0,pitch=0])=>{
      if(window.phase!==phase){
        window.phase=phase
        window.template=flight.constructor.start(phase,'easy','us').s
      }
      const m=flight
      m.s=structuredClone(window.template)
      m.onPhase(m.s)
      world.reset()
      if(phase==='park')m.step(time)
      else for(let i=0;i<Math.round(time*60);i++)m.step(1/60)
      m.s.running=false
      world.yaw=yaw
      world.mode=mode
      world.pitch=pitch
      for(let i=0;i<5;i++)await new Promise(requestAnimationFrame)
      const f=r.frame,ext=f.outside??f
      const error=f.outside?Math.max(...f.params.slice(128,136).map((v,i)=>Math.abs(v-ext.params[128+i]))):0
      const a={h:ext.altitude,mode:f.mode,light:ext.light,time:m.s.time,sun:ext.sun.toArray(),
        beam:Array.from(ext.params.slice(128,136)),error,air:ext.air,shade:1,cover:0}
      if(phase==='tli'&&mode===0){
        // Follow the lower face of the actual third-stage tank. The
        // tracking camera pans and rolls as it comes back from sunrise.
        const i=f.names.slice(0,f.count).indexOf('third')
        if(i<0)throw Error('S-IVB missing')
        const c=f.cam,m=c.vp.clone().fromArray(f.instances,i*24),inv=m.clone().invert()
        const face=c.eye.clone().applyMatrix4(inv).setY(0).normalize()
        const side=face.clone().set(face.z,0,-face.x)
        const sign=Math.sign(c.up.clone().transformDirection(inv).dot(side))
        const normal=face.multiplyScalar(Math.cos(Math.PI/6)).addScaledVector(side,-sign*.5)
        a.tank=[77.2,78.9,79.8].map(y=>{
          const p=c.ndc(normal.clone().multiplyScalar(3.302).setY(y).applyMatrix4(m))
          return [Math.round((1+p.x)*80),Math.round((1-p.y)*50)]
        })
      }
      if(a.air>.0001){
        const d=r.device,t=r.weather.map
        const out=d.createBuffer({size:768,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ})
        const enc=d.createCommandEncoder()
        enc.copyTextureToBuffer({texture:t,origin:[t.width>>1,t.height>>1,0]},
          {buffer:out,bytesPerRow:256,rowsPerImage:1},[1,1,3])
        d.queue.submit([enc.finish()])
        await out.mapAsync(GPUMapMode.READ)
        const raw=new DataView(out.getMappedRange())
        a.shade=raw.getFloat16(514,true)
        a.cover=raw.getFloat16(6,true)
        out.unmap();out.destroy()
      }
      return a
    },args)
    assert(data.beam.length===8&&data.beam.every(Number.isFinite))
    near(data.error,0,0,'interior and outside illumination')
    near(Math.hypot(...data.sun),1,.000001,'unit direction')
    assert(data.shade>=0&&data.shade<=1&&data.cover>=0&&data.cover<=1)
    const flux=data.beam.slice(0,3).map(x=>x*tsi*data.shade*data.light)
    const png=await page.screenshot({path:process.env.NO_SHOTS?undefined:path(name)})
    // Read the captured image in an isolated analysis canvas only.
    const {mean,hull}=await page.evaluate(async ([bytes,tank])=>{
      const pic=await createImageBitmap(new Blob([Uint8Array.from(atob(bytes),x=>x.charCodeAt(0))],{type:'image/png'}))
      const c=new OffscreenCanvas(160,100).getContext('2d',{willReadFrequently:true})
      c.drawImage(pic,0,0,160,100)
      pic.close()
      const average=rgb=>{
        let sum=0
        for(let i=0;i<rgb.length;i+=4)sum+=.2126*rgb[i]+.7152*rgb[i+1]+.0722*rgb[i+2]
        return sum*4/rgb.length
      }
      const hull=tank?tank.reduce((v,[x,y])=>v+average(c.getImageData(x-1,y-1,3,2).data),0)/3:
        average(c.getImageData(60,51,9,2).data)
      return {mean:average(c.getImageData(36,22,88,56).data),hull}
    },[png.toString('base64'),data.tank])
    samples[name]={...data,flux,mean,hull}
    console.log(name,Math.round(data.h),data.mode,data.light.toFixed(4),flux.map(Math.round),mean.toFixed(2),hull.toFixed(2))
  }
  const s=samples
  near(s.arm.sun[1],Math.sin(3.6026*Math.PI/180),.0001,'crew elevation')
  near(s.launch.sun[1],Math.sin(36.4593*Math.PI/180),.0001,'launch elevation')
  near(s.launch.flux[1],measuredSun(0).normal,4,'direct irradiance')
  near(s.launch.beam[4]*tsi,measuredSun(0).diffuse,.01,'diffuse irradiance')
  near(s.launch.shade,s.rotated.shade,.002,'camera invariance')
  assert(s.inside.shade<s.launch.shade*.65)
  assert(s.before.h<20e3&&s.after.h>20e3&&s.local.h<32800&&s.globe.h>32800)
  assert(s.before.mode!==s.after.mode&&s.globe.air===0)
  for(const [first,second] of [[s.before,s.after],[s.local,s.globe]]){
    near(first.mean,second.mean,3,'neighbouring frames')
    near(first.flux[1],second.flux[1],1,'beam continuity')
  }
  assert(s.cabin.mode===6&&s['cabin-dawn'].mode===6)
  assert(s.night.light===0&&s.grazing.light>.49&&s.grazing.light<.52,'sunrise visible fraction '+s.grazing.light)
  assert(s.red.flux[0]>s.red.flux[1]*1.5&&s.red.flux[1]>s.red.flux[2]*2)
  // At first light we look along the stage into the Sun. Compare the
  // hull again once the camera returns to the illuminated broadside.
  assert(s.night.mean>6&&s.grazing.mean>6&&s.endburn.hull>s.night.hull+10,'hull at ignition and cutoff '+s.night.hull+' '+s.endburn.hull)
  assert(s.sunlit.hull<s.sunlit.mean)
  assert(s.sunlit.flux[2]>1300)
  await page.evaluate(async()=>{
    flight.s=flight.constructor.start('park','easy','us').s
    flight.onPhase(flight.s)
    flight.step(20)
    flight.s.running=false
    world.reset()
    for(let i=0;i<4;i++)await new Promise(requestAnimationFrame)
  })
  await page.keyboard.press('k')
  await page.waitForFunction(()=>window.study?.slug==='earth-orbit')
  const inspected=await page.evaluate(async()=>{
    const found=new Set()
    for(const v of [.28,.36,.72,.86,.6,.52]){
      for(const u of [.23,.31,.12,.44,.71,.85,.93]){
        const hit=await study.inspect(u,v)
        if(hit)found.add(hit.slug)
        if(found.has('clouds')&&found.has('earth'))return [...found]
      }
    }
    return [...found]
  })
  assert(inspected.includes('earth')&&inspected.includes('clouds'),'Learn orbital layers '+inspected)
  await page.keyboard.press('Escape')
  assert.deepEqual(errors,[])
  console.log('Offline launch lighting, slant columns, camera continuity and orbital sunrise passed')
}finally{
  if(errors.length)console.warn(errors.slice(0,4))
  await browser.close()
}
