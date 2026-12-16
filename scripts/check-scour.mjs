// node scripts/check-scour.mjs [URL] [desktop|mobile]
// Private, disposable Chromium profiles. Read back the WebGPU survey
// texture to test stability over time, skimming flight and camera motion.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {directStart} from './flight-start.mjs'
import {mkdirSync} from 'node:fs'

const root=new URL(process.argv[2]??'http://127.0.0.1:4196/')
root.searchParams.set('diagnostics','1')
root.searchParams.set('chapter','final')
const directory='artifacts/checks/scour'
mkdirSync(directory,{recursive:true})

async function prepare(){
  const ship=window.flight
  const marks=window.marks={}
  function land(manual=false){
    const m=ship.constructor.start('final','easy','us')
    const s=m.s,d=s.descent
    if(s.hold)m.act()
    let capture=[41,24,12,1]
    for(let i=0;i<12000&&s.phase==='final';i++){
      if(s.failure)throw Error(s.failure)
      m.step(1/60,manual&&d.h<26&&d.h>18?{x:.7,z:-.45,y:0,yaw:0,jump:false}:undefined)
      if(!manual&&d.h<capture[0])marks['foot'+capture.shift()]=structuredClone(s)
    }
    if(s.phase!=='landed')throw Error('Did not reach the surface')
    if(manual){marks.steered=s;return}
    marks.landed=structuredClone(s)
    m.act()
    for(let i=0;i<6000&&s.astronaut.prints.length<1;i++){
      if(s.failure)throw Error(s.failure)
      if(s.hold)m.act()
      m.step(1/60)
    }
    if(!s.astronaut.prints.length)throw Error('No footprint')
    marks.first=s
  }
  land();land(true)
  const end=ship.constructor.start('return','easy','us')
  marks.closed=structuredClone(end.s)
  end.act()
  for(let k=0;k<420;k++)end.step(1/60)
  if(end.s.phase!=='rise'||end.s.failure)throw Error('Ascent rehearsal failed')
  marks.ascent=end.s
  const d=r.device,field=r.scour.view
  const module=d.createShaderModule({label:'Readback',code:`
    @group(0) @binding(0) var map:texture_2d<f32>;
    @group(0) @binding(1) var<storage,read_write> data:array<vec4f>;
    @compute @workgroup_size(8,8) fn read(@builtin(global_invocation_id) gid:vec3u){
      data[gid.y*textureDimensions(map).x+gid.x]=textureLoad(map,gid.xy,0);
    }`})
  const pipeline=await d.createComputePipelineAsync({layout:'auto',compute:{module,entryPoint:'read'}})
  const dim=320,size=16*dim*dim
  const values=d.createBuffer({size,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_SRC})
  const copy=d.createBuffer({size,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ})
  const bg=d.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:[
    {binding:0,resource:field},{binding:1,resource:{buffer:values}}
  ]})
  async function read(){
    const encoder=d.createCommandEncoder()
    const pass=encoder.beginComputePass()
    pass.setPipeline(pipeline);pass.setBindGroup(0,bg);pass.dispatchWorkgroups(dim/8,dim/8);pass.end()
    encoder.copyBufferToBuffer(values,0,copy,0,size)
    d.queue.submit([encoder.finish()])
    await copy.mapAsync(GPUMapMode.READ)
    const array=new Float32Array(copy.getMappedRange())
    let erosion=0,returned=0,sweep=0,fill=0
    for(let i=0;i<array.length;i+=4){
      if(!Number.isFinite(array[i]+array[i+1]+array[i+2]+array[i+3])||array[i]<0||array[i+1]<0)
        throw Error('Invalid bed record at texel '+i/4)
      erosion=Math.max(erosion,array[i])
      returned=Math.max(returned,array[i+1])
      sweep+=array[i];fill+=array[i+1]
    }
    copy.unmap()
    return {erosion,returned,sweep,fill}
  }
  window.frames=async n=>{for(let i=0;i<n;i++)await new Promise(requestAnimationFrame)}
  window.capture=async(key,yaw=0,pitch=0,zoom=1)=>{
    ship.s=structuredClone(marks[key])
    ship.s.running=false
    world.reset()
    Object.assign(world,{yaw,pitch,zoom})
    await frames(5)
    const p=r.frame.params
    const record=p[258]>0?await read():null
    return {record,position:[p[256],p[257]],pads:p[254],dust:!!r.frame.erosion,
      source:ship.s.descent.scour?.pulses.length}
  }
  window.read=read
  ship.s=structuredClone(marks.foot41)
  ship.s.running=false
  await frames(72)
}

async function check(browser,name){
  const mobile=name==='mobile'
  const page=await browser.newPage({
    viewport:mobile?{width:412,height:898}:{width:1600,height:945},
    hasTouch:mobile,isMobile:mobile,deviceScaleFactor:mobile?1.5:1
  })
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  const shot=label=>page.screenshot({path:directory+'/'+name+'-'+label+'.png'})
  const sample=(...args)=>page.evaluate(args=>capture(...args),args)
  try{
    await directStart(page,{quality:'high',audio:false,radio:false,music:false,captions:false,shake:false})
    await page.goto(root.href)
    await page.waitForFunction(()=>window.r?.ready,null,{timeout:90000})
    const button=page.locator('button[data-do="start"]').first()
    if(mobile)await button.tap();else await button.click()
    await page.waitForFunction(()=>window.flight?.s.phase==='final')
    await page.evaluate(prepare)
    assert.equal((await sample('foot41')).record,null)
    let previous=0
    for(const id of ['foot24','foot12','foot1']){
      const q=await sample(id)
      assert(q.record.erosion>previous&&q.dust)
      previous=q.record.erosion
      await shot(id)
    }
    await sample('landed')
    await page.waitForFunction(()=>!r.frame.erosion&&r.frame.scour?.at-r.frame.scour?.history.elapsed>=2.5)
    const settled=await page.evaluate(()=>read())
    assert(settled.erosion>previous&&settled.erosion<45)
    assert(settled.returned>4&&settled.returned<7)
    // Render the exact same settled scene with just the bed map
    // withheld. A successful texture read alone would miss a shader
    // accidentally bound to another map, or an unused sampler.
    const active=await shot('settled')
    const toggle=enabled=>page.evaluate(async enabled=>{
      const pass=r.scour
      if(!window.install)window.install=pass.update.bind(pass)
      pass.update=f=>{window.install(f);if(!enabled)f.params[258]=0}
      await frames(7)
    },enabled)
    await toggle(false)
    const original=await shot('control')
    const difference=await page.evaluate(async images=>{
      const [a,b]=await Promise.all(images.map(async bytes=>{
        const image=await createImageBitmap(await (await fetch('data:image/png;base64,'+bytes)).blob())
        const w=image.width,h=image.height
        const c=new OffscreenCanvas(w,h).getContext('2d')
        c.drawImage(image,0,0)
        return c.getImageData(.29*w,.61*h,.42*w,.19*h).data
      }))
      let mean=0,substantial=0
      for(let i=1;i<a.length;i+=4){
        const delta=Math.abs(a[i]-b[i])
        mean+=delta
        if(delta>5)substantial++
      }
      return {mean:4*mean/a.length,substantial:4*substantial/a.length}
    },[active,original].map(x=>x.toString('base64')))
    console.log('Survey image difference',name,difference)
    assert(difference.mean>.2&&difference.substantial>.005)
    if(process.env.TIMING){
      for(const enabled of [false,true,true,false]){
        await toggle(enabled)
        const rate=await page.evaluate(async()=>{
          const times=[]
          let t=performance.now()
          for(let i=0;i<100;i++){
            await frames(1)
            const next=performance.now()
            times.push(next-t);t=next
          }
          times.sort((a,b)=>a-b)
          return {fps:1e5/times.reduce((x,y)=>x+y),median:times[50],p95:times[95]}
        })
        console.log('With scour map',enabled,rate)
      }
    }
    await toggle(true)
    for(const [id,angle] of [['landed',2.34],['first',0],['closed',.12],['ascent',0]]){
      const q=await sample(id,angle)
      assert.deepEqual(q.record,settled,id+' changed the settled field')
      assert.equal(q.pads,4)
      assert.equal(q.dust,false)
      await shot(id)
    }
    const alternate=await sample('steered')
    assert(alternate.position[0]>15&&alternate.position[1]< -9)
    assert.notEqual(alternate.record.sweep,settled.sweep)
    await page.waitForFunction(()=>r.frame.scour?.at-r.frame.scour?.history.elapsed>=2.5)
    await shot('translated')
    assert.equal((await sample('foot41')).record,null)
    await sample('landed')
    await page.waitForFunction(()=>r.frame.scour?.at-r.frame.scour?.history.elapsed>=2.5)
    assert.deepEqual(await page.evaluate(()=>read()),settled)
    assert.deepEqual(errors,[])
    console.log(name,{settled,translated:alternate.position,errors})
  }catch(error){console.error(errors);throw error}
  finally{await page.close()}
}
const browser=await chromium.launch({channel:'chrome',headless:true})
try{
  for(const name of process.argv[3]?[process.argv[3]]:['desktop','mobile'])await check(browser,name)
}finally{await browser.close()}
