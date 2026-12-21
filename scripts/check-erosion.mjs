// node scripts/check-erosion.mjs [base URL] [desktop|mobile|native]
// SIGHTLINES=1 adds two optional cabin sampling grids on desktop.
// Deterministic moving flight and camera checks on the packaged game.
// Diagnostics only. Each test gets a private, disposable browser profile.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {directStart} from './flight-start.mjs'
import {mkdirSync} from 'node:fs'
import craft from '../src/data/spacecraft.json' with {type:'json'}

const site=new URL(process.argv[2]??'http://127.0.0.1:4196/')
const chosen=process.argv[3]
site.searchParams.set('diagnostics','1')
site.searchParams.set('chapter','final')
const directory='artifacts/checks'
mkdirSync(directory,{recursive:true})
const sizes={desktop:[1812,1046,1],mobile:[412,898,1.5],native:[1280,832,2]}
assert(!chosen||Object.hasOwn(sizes,chosen))
const round=x=>+x.toFixed(3)

// Drive the normal mission class at the physics step through every
// intervening stage, including the first braking attitude and contact.
// A local copy lets the real flight render each requested event exactly.
function rehearse(radius){
  const ship=window.flight
  const m=ship.constructor.start('doi','easy',ship.s.flag)
  const tape=window.cues={}
  const save=key=>{tape[key]=structuredClone(m.s)}
  const until=(test,limit=60000)=>{
    for(let i=0;i<limit;i++){
      if(m.s.failure)throw Error(m.s.failure)
      if(test())return
      m.step(1/60)
    }
    throw Error('Stopped in '+m.s.phase+' at '+m.s.time)
  }
  save('doi')
  until(()=>m.s.phase==='low')
  m.expedite()
  if(m.s.phase!=='pdi')throw Error('No PDI')
  save('pdi')
  m.proceed()
  until(()=>m.s.phase==='brake'&&m.s.age>=10)
  save('brake')
  until(()=>m.s.phase==='approach')
  save('approach')
  until(()=>m.s.phase==='final')
  if(m.s.hold)m.act()
  for(const h of [41,34,24,19,14,12.2,9,6,5,2,1,.1]){
    until(()=>m.s.descent.h<=h)
    save(h)
  }
  until(()=>m.s.phase==='landed',120)
  save('down')
  m.act()
  for(const t of [0,14.4,16,17.6,18.3,19.8,21,25.5]){
    until(()=>m.s.astronaut.exitTime>=t,1200)
    save('crew'+t)
  }
  // Compare both camera shaders on the same stowed, unwrapping and
  // deployed flag, including the two flexible cloth roots.
  const kit=ship.constructor.field('station','easy',ship.s.flag),a=kit.s.astronaut
  let gate
  // The pilot's descent, TV panorama and collector now share the
  // station rehearsal. The planted flag is reached at about 344 s.
  for(let tick=0;tick<420*60&&!tape.planted&&a.done<3;tick++){
    if(kit.s.failure)throw Error(kit.s.failure)
    if(kit.s.hold&&a.work===2&&a.workAt>20)gate=a.workAt
    if(kit.s.hold||tick%30===0&&!a.move&&!a.work)kit.act()
    kit.step(1/60)
    if(a.work===2&&gate&&a.workAt>=gate+9.4&&!tape.liner)tape.liner=structuredClone(kit.s)
    if(a.work===3&&a.workAt>=22.9&&!tape.planted)tape.planted=structuredClone(kit.s)
  }
  if(!tape.liner||!tape.planted)throw Error('Flag rehearsal stopped at job '+a.work+' after '+a.workAt+' s')
  tape.station=ship.constructor.field('flag','easy',ship.s.flag).s
  // A branch under direct control uses real switch and stick inputs.
  // Brief opposing commands produce a small bank, then a lateral drift.
  m.s=structuredClone(tape[14])
  m.toggleManual()
  m.s.level='hard'
  for(let i=0;i<180;i++){
    const x=i<38?1:i<65?-1:0
    m.step(1/60,{x,y:0,z:0,step:0,roll:0,jump:false})
  }
  if(!m.s.descent.manual||m.s.failure)throw Error('Manual rehearsal failed')
  save('manual')
  ship.s=structuredClone(tape[41])
  ship.s.running=false
  window.waitForDraws=async n=>{for(let i=0;i<n;i++)await new Promise(requestAnimationFrame)}
  window.preview=async(id,mode=0,yaw=0,pitch=0,panX=0,panY=0)=>{
    ship.s=structuredClone(tape[id])
    ship.s.running=false
    world.reset()
    Object.assign(world,{mode,yaw,pitch,panX,panY})
    await window.waitForDraws(6)
    const f=r.frame,c=f.cam,q=f.erosion,d=ship.s.descent
    const counts={},rig={}
    for(let i=0;i<f.count;i++){
      const n=f.names[i],k=24*i
      counts[n]=(counts[n]??0)+1
      if(!['shoe','descent','drogue','mesaCase','mesaPull','mesa','hammer','rockBox'].includes(n))continue
      const matrix=Array.from(f.instances.slice(k,k+16))
      const p=c.eye.clone().fromArray(matrix,12)
      if(n==='shoe') for(let j=0;j<3;j++)p.setComponent(j,p.getComponent(j)+radius*matrix[8+j])
      const screen=c.ndc(p)
      ;(rig[n]??=[]).push({matrix,screen:screen.toArray()})
    }
    const soil=q?[q.x,q.y,q.z,q.mass,q.height]:null
    return {phase:ship.s.phase,h:d.h,att:[d.tilt,d.roll],time:ship.s.time,soil,rig,
      manual:d.manual,eye:c.eye.toArray(),target:c.target.toArray(),altitude:-Math.asin(c.forward.y)*180/Math.PI,
      particles:f.particles,flag:counts.flagWrap??0,post:counts.flagpole??0,stem:counts.windPole??0,
      plate:counts.mesaCase??0,apron:counts.mesaApron??0,pull:counts.mesaPull??0,
      pins:counts.flagPin??0,liner:counts.flagLiner??0,nylon:counts.flag??0}
  }
  return {start:tape.doi.time,end:tape.down.time,ordered:tape['crew16'].time,roll:tape.manual.descent.roll}
}

async function profile([id,mode]){
  const m=flight
  await preview(id,mode)
  m.rate=1
  m.s.running=true
  await window.waitForDraws(42)
  const start=await new Promise(requestAnimationFrame)
  let t=start
  const gap=[],walk=m.s.phase==='eva',startH=walk?m.s.age:m.s.descent.h
  for(let j=0;j<180;j++){
    const next=await new Promise(requestAnimationFrame)
    gap.push(next-t)
    t=next
  }
  m.s.running=false
  gap.sort((a,b)=>a-b)
  const submitted=performance.now()
  await r.device.queue.onSubmittedWorkDone()
  return [180000/(t-start),gap[90],gap[171],startH,walk?m.s.age:m.s.descent.h,performance.now()-submitted,r.target.width,r.target.height]
}


// Compare the generic and lunar-specific fragment pipelines using the
// exact same frame, frozen probes and linear RGBA16F target before the
// display tone curve. Includes terrain, crew, flag, cabin and hardware.
async function lunarParity(){
   const d=r.device,pipeline=await d.createComputePipelineAsync({layout:'auto',compute:{module:d.createShaderModule({code:`
   @group(0) @binding(0) var plane:texture_2d<f32>;
   @group(0) @binding(1) var<storage,read_write> result:array<vec4f>;
   @compute @workgroup_size(8,8) fn compare(@builtin(global_invocation_id) i:vec3u){
     let px=(vec2f(i.xy)+.5)/vec2f(320.,200.)*vec2f(textureDimensions(plane));
     result[i.y*320u+i.x]=textureLoad(plane,vec2i(px),0);
   }`}),entryPoint:'compare'}})
   const size=320*200*16
   const gpu=d.createBuffer({size,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_SRC})
   const buffers=[0,1].map(()=>d.createBuffer({size,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ}))
   const sample=cpu=>{
     const enc=d.createCommandEncoder()
     const bg=d.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:[{binding:0,resource:r.target.hdr.createView()},{binding:1,resource:{buffer:gpu}}]})
     const pass=enc.beginComputePass()
     pass.setPipeline(pipeline);pass.setBindGroup(0,bg);pass.dispatchWorkgroups(40,25)
     pass.end()
     enc.copyBufferToBuffer(gpu,0,cpu,0,size)
     d.queue.submit([enc.finish()])
   }
   const read=async cpu=>{
     await cpu.mapAsync(GPUMapMode.READ)
     const a=new Float32Array(cpu.getMappedRange()).slice()
     cpu.unmap()
     return a
   }
   const original=r.render.bind(r),capture=r.capture.bind(r),mare=r.mare,field=r.field
   if(!mare||!field)throw Error('Missing lunar pipelines')
   const metrics=[]
   for(const [key,mode] of [[12.2,0],[1,0],[34,0],[5,2],['crew16',0],['station',0],['liner',0],['planted',0]]){
      await preview(key,mode)
      // Issue both versions without stepping the animation or changing
      // camera, scene packets, uploaded fabrics or the six visor faces.
      r.capture=()=>{}
      r.mare=r.field=r.geometry
      original()
      sample(buffers[0])
      r.mare=mare;r.field=field
      original()
      sample(buffers[1])
      r.capture=capture
      const [a,b]=await Promise.all(buffers.map(read))
      let peak=0,steps=0,rms=0
      for(let i=0;i<a.length;i++){
        const v=Math.abs(a[i]-b[i])
        peak=Math.max(v,peak)
        rms+=v*v
        // A channel brighter than 1 has a wider representable step.
        // Compare in binary16 units including subnormal results.
        const scale=Math.min(Math.abs(a[i]),Math.abs(b[i]))
        const ulp=2**(Math.max(-14,Math.floor(Math.log2(scale)))-10)
        steps=Math.max(steps,v/ulp)
      }
      metrics.push([key,peak,steps,Math.sqrt(rms/a.length)])
   }
   gpu.destroy();buffers.forEach(b=>b.destroy())
   return metrics
}

async function inspectLanding(page,label,action){
  const mobile=label==='mobile'
  await page.evaluate(()=>{
    const m=flight.constructor.start('rise','easy',flight.s.flag)
    for(let i=0;i<180;i++)m.step(1/60)
    if(m.s.failure||m.s.phase!=='rise')throw Error('No powered ascent')
    window.cues.rise=m.s
  })
  const snapshot=()=>page.evaluate(()=>JSON.stringify([flight.s,flight.checkpoint]))
  for(const [key,mode] of [[12.2,0],['approach',0],['rise',0],[34,0],[5,2]]){
    const frame=await page.evaluate(([key,mode])=>preview(key,mode),[key,mode])
    await action('learn')
    await page.waitForFunction(()=>!!window.study?.slug)
    await page.evaluate(()=>window.waitForDraws(12))
    const before=await snapshot()
    const selection=await page.evaluate(async({key,mobile})=>{
      const inspect=async(u,v)=>{
        const pick=await study.inspect(u,v,mobile)
        if(!pick)throw Error('Missing hit at '+u+','+v)
        const {hit,slug}=pick
        return {slug,kind:hit.kind,id:hit.id,info:hit.local[0]}
      }
      if(key==='rise'||key==='approach'){
        const f=r.frame,c=f.cam,j=f.jets
        for(let k=0;k<16*f.jetCount;k+=16){
          if(j[k+3]<.4)continue
          const p=c.eye.clone().fromArray(j,k)
          const axis=c.eye.clone().fromArray(j,k+4)
          const s=c.ndc(p.addScaledVector(axis,1.4))
          return {jet:await inspect((s.x+1)/2,(1-s.y)/2)}
        }
        throw Error('No main engine plume at '+key)
      }
      const object=key===5?await inspect(.79,.71):await inspect(.5,.5)
      const dust=await inspect(.18,.64)
      if(key!==34&&dust.kind!==-106){
        for(const [u,v] of [[.79,.71],[.27,.73],[.18,.57],[.74,.76],[.27,.5]]){
          const test=await inspect(u,v)
          if(test.kind===-106)return {object,dust:test}
        }
      }
      return {object,dust}
    },{key,mobile})
    const {object,jet,dust}=selection
    if(jet){
      assert.equal(jet.kind,-104)
      assert.equal(jet.slug,key==='rise'?'ascent-engine':'descent-engine')
      assert.equal(frame.soil,null)
    }else{
      assert.equal(object.slug,key===5?'lm-console':'lander')
      if(key===34)assert.equal(dust.slug,'regolith')
      else{
        assert.equal(dust.kind,-106)
        assert.equal(dust.slug,'ejecta')
        const article=page.locator('[data-article=ejecta]')
        assert((await article.locator('.study-coordinates').innerText()).endsWith((100*Math.exp(-dust.info)).toFixed(1)+'%'))
        assert.equal(await article.locator('.study-data button').count(),7)
        assert((await article.locator('.study-data').innerText()).includes(frame.soil[3].toFixed(2)+' kg/s'))
        await page.locator('[data-guide=technical]').click()
        await article.locator('img').evaluate(img=>img.decode())
        assert.equal(await article.locator('.katex-error').count(),0)
        assert.equal(await article.evaluate(a=>a.scrollWidth>a.clientWidth+1),false)
        await page.screenshot({path:directory+'/erosion-'+label+'-guide-'+key+'.png'})
      }
    }
    assert.equal(await snapshot(),before)
    await page.keyboard.press('k')
    await page.waitForFunction(()=>!window.study)
    await page.evaluate(()=>window.waitForDraws(5))
    assert.equal(await snapshot(),before)
    console.log(label,key,'Learn',jet?.slug??[object.slug,dust.slug,dust.kind===-106?round(dust.info):'clear'])
  }
}


async function sightlines(page,label,action){
  // Optional SP-214 comparison. Look through a fixed patch inside the
  // commander's front window, with the off-axis guide camera held still.
  for(const h of [34,12.2,2,.1]){
    const {time}=await page.evaluate(h=>preview(h,2),h)
    await action('learn')
    await page.waitForFunction(()=>!!window.study?.slug)
    await page.evaluate(()=>window.waitForDraws(12))
    for(const v0 of [.245,.4]){
      const scan=await page.evaluate(async v0=>{
        const scores=[],other={}
        let clear=0
        for(let j=0;j<8;j++)for(let i=0;i<9;i++){
          const u=.1+.038*i,v=v0+.061*j
          const selection=await study.inspect(u,v)
          if(!selection)throw Error('No sample at '+u+','+v)
          const {slug,hit}=selection
          if(hit.kind===-106)scores.push(Math.exp(-hit.local[0]))
          else if(hit.kind===19||['basalt','breccia','scoria','regolith','crater'].includes(slug))clear++
          else other[slug]=(other[slug]??0)+1
        }
        // A bare ground pick has 82 to 100% direct transmission.
        const sum=scores.reduce((a,b)=>a+b,0)
        const n=scores.length+clear
        return {n,clear,other,low:(sum+.82*clear)/n,high:(sum+clear)/n}
      },v0)
      assert(scan.n>=50)
      assert(scan.low>=0&&scan.high<=1&&scan.low<=scan.high)
      console.log(label,h,time,'cabin transmission bounds',v0,scan)
    }
    await page.keyboard.press('k')
    await page.waitForFunction(()=>!window.study)
    await page.evaluate(()=>window.waitForDraws(5))
  }
}


async function exercise(browser,label){
  const [width,height,deviceScaleFactor]=sizes[label]
  const mobile=label==='mobile'
  const ctx=await browser.newContext({viewport:{width,height},deviceScaleFactor,isMobile:mobile,hasTouch:mobile,reducedMotion:'reduce'})
  const page=await ctx.newPage()
  const issues=[]
  page.on('pageerror',e=>issues.push(e.message))
  page.on('console',m=>{if(['warning','error'].includes(m.type()))issues.push(m.text())})
  const ready=()=>page.waitForFunction(()=>window.r?.ready&&document.documentElement.dataset.offline==='ready'&&!!navigator.serviceWorker.controller,null,{timeout:90000})
  const action=id=>mobile?page.locator('button[data-do="'+id+'"]').first().tap():page.locator('button[data-do="'+id+'"]').first().click()
  const snap=async (name,...args)=>{
    const state=await page.evaluate(args=>preview(...args),args)
    await page.screenshot({path:directory+'/erosion-'+label+'-'+name+'.png'})
    return state
  }
  try{
    await directStart(page,{quality:'high',audio:false,radio:false,music:false,captions:false,shake:false})
    await page.goto(site.href)
    await ready()
    await action('start')
    await page.waitForFunction(()=>window.flight?.s.phase==='final')
    const trial=await page.evaluate(rehearse,craft.socket[1])
    console.log(label,trial)
    assert(trial.start<trial.end&&Math.abs(trial.end-369939.9)<.3&&Math.abs(trial.ordered-393669)<.1)
    assert(Math.abs(trial.roll)>.4)
    await page.evaluate(()=>window.waitForDraws(65))
    if(label!=='native'){
      for(const key of ['doi','pdi','brake','approach',41,34,24,9,2,1,.1]){
        const a=await snap(key,key)
        assert.equal(a.plate,1,'lost MESA at '+key)
        assert.equal(a.apron,1)
        assert.equal(a.pull,1)
        assert.equal(a.flag,1)
        assert.equal(a.pins,2)
        assert.equal(a.post,0)
        if(typeof key==='number'){
          assert.equal(a.particles,0,'unexpected sprites at '+key)
          if(key>=41)assert.equal(a.soil,null)
          else assert(a.soil[3]>0)
        }
      }
    }
    const tracking=await snap('overhead',12.2)
    assert(tracking.altitude>62&&tracking.altitude<72)
    assert(tracking.h>12.17&&tracking.h<=12.2)
    assert(tracking.soil[3]>40&&tracking.soil[3]<60)
    const lateral=await snap('free',12.2,0,.88,-.51,.11,.04)
    assert.deepEqual(lateral.soil,tracking.soil)
    assert.deepEqual(lateral.rig.descent[0].matrix,tracking.rig.descent[0].matrix)
    assert.notDeepEqual(lateral.target,tracking.target)
    assert.notDeepEqual(lateral.eye,tracking.eye)
    const manual=await snap('manual','manual')
    assert(manual.manual&&manual.soil&&manual.altitude>62)
    for(const sample of [tracking,manual]){
      const pads=sample.rig.shoe
      assert.equal(pads.length,4)
      const x=pads.map(p=>p.screen[0])
      const width=(Math.max(...x)-Math.min(...x))*.5
      assert(width>(mobile?.47:.19)&&width<(mobile?.85:.53),'pad spread '+width)
      assert(pads.every(p=>Math.max(...p.screen.slice(0,2).map(Math.abs))<.93),'pad out of frame')
    }
    if(label!=='native'){
      const chase=await snap('chase',9,1)
      assert(chase.altitude>80&&chase.soil)
      const cabin=await snap('cabin',2,2)
      assert(cabin.soil)
    }
    for(const [key,mode] of [[14,0],[5,0],[14,2],['station',0]]){
      const result=await page.evaluate(profile,[key,mode])
      console.log(label,key,mode,'fps median-ms p95-ms',key==='station'?'start-s end-s':'start-m end-m','drain-ms pixels',result.map(round))
    }
    for(const key of ['station','liner','planted']){
      const e=await snap(key,key)
      assert.deepEqual([e.pins,e.liner,e.nylon,e.post],[2,1,1,1])
    }
    const checks=await page.evaluate(lunarParity)
    console.log(label,'lunar HDR check [key,peak,FP16 steps,rms]',checks)
    for(const [h,peak,steps,rms] of checks)assert(Number.isFinite(peak)&&steps<=1&&Number.isFinite(rms),'lunar mismatch at '+h)
    if(label!=='native'){
      await ctx.setOffline(true)
      await inspectLanding(page,label,action)
      if(label==='desktop'&&process.env.SIGHTLINES)await sightlines(page,label,action)
    }
    const before=await snap('stowed','down')
    const seated=await snap('porch','crew0')
    for(const key of ['mesaCase','mesaPull','hammer','rockBox']){
      const a=before.rig[key][0].matrix,b=seated.rig[key][0].matrix
      assert(a.every((v,i)=>Math.abs(b[i]-v)<.00001),'stow mismatch for '+key)
    }
    const pull=await snap('pull','crew16')
    const turn=await snap('turn','crew18.3')
    const down=await snap('deployed','crew19.8')
    const bottom=await snap('descent','crew25.5')
    for(const state of [before,pull,turn,down,bottom]){
      assert(state.plate===1&&state.pull===1&&state.stem===1)
      assert.equal(state.rig.rockBox.length,2)
    }
    const ring=pull.rig.mesaPull[0].screen
    assert(Math.abs(ring[0])<.19&&Math.abs(ring[1])<.19)
    assert.notDeepEqual(turn.rig.mesa[0].matrix,pull.rig.mesa[0].matrix)
    assert.deepEqual(down.rig.mesa[0].matrix,bottom.rig.mesa[0].matrix)
    // Freeze the game at the actual hold. The same simulation and MESA
    // orientation must come back via the public resume path offline.
    await page.evaluate(async ()=>{
      await preview('crew17.6')
      flight.s.running=true
      flight.s.hold=true
      await window.waitForDraws(2)
    })
    const read=()=>page.evaluate(()=>({
      time:flight.s.time,exit:flight.s.astronaut.exitTime,phase:flight.s.phase,
      matrix:Array.from(r.frame.instances.slice(r.frame.names.indexOf('mesaCase')*24,r.frame.names.indexOf('mesaCase')*24+16))
    }))
    const old=await read()
    await action('pause')
    await page.waitForSelector('button[data-do="quit"]')
    await ctx.setOffline(true)
    const response=await page.reload()
    assert(response?.fromServiceWorker())
    await ready()
    await action('resume')
    await page.waitForFunction(()=>window.flight?.s.phase==='eva'&&r.frame.names.includes('mesaCase'))
    const restored=await read()
    assert.deepEqual(restored,old)
    console.log(label,'resumed offline at',restored.time,restored.exit)
    await action('act')
    await page.waitForFunction(()=>flight.s.astronaut.exitTime>19.9)
    assert.equal(await page.evaluate(()=>flight.s.failure),'')
    assert.deepEqual(issues,[])
  }finally{
    if(issues.length)console.error(issues.slice(0,5).map(x=>x.slice(0,140)))
    await ctx.close()
  }
}

const browser=await chromium.launch({channel:'chrome',headless:true})
try{
  for(const label of chosen?[chosen]:['desktop','mobile'])await exercise(browser,label)
}finally{await browser.close()}

