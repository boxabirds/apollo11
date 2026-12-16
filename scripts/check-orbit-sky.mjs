// Run against a local game server, optionally specifying URL and "portrait".
// Uses the live WebGPU uniforms and the same WGSL shell functions as the sky.
import {chromium} from 'playwright'
import {directStart} from './flight-start.mjs'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'

const url=new URL(process.argv[2]??'http://127.0.0.1:4196/')
url.searchParams.set('diagnostics','')
const portrait=process.argv.includes('portrait')
const browser=await chromium.launch({channel:'chrome',headless:true})
const ctx=await browser.newContext({viewport:portrait?{width:390,height:844}:{width:1280,height:800},
  isMobile:portrait,hasTouch:portrait})
const p=await ctx.newPage()
p.setDefaultTimeout(24000)
const issues=[]
p.on('pageerror',e=>issues.push(e.message))
p.on('console',m=>{if(['warning','error'].includes(m.type()))issues.push(m.text().slice(0,240))})
const click=k=>p.locator('button[data-do="'+k+'"]').first().click()
const ready=()=>p.waitForFunction(()=>window.r?.ready)
const letters=()=>p.evaluate(()=>String.fromCharCode(...r.frame.params.slice(80,83).map(u=>u+49)))
const shader=['common','globe'].map(name=>readFileSync('src/gpu/'+name+'.wgsl','utf8')).join('\n')+`
@group(0) @binding(7) var<storage,read_write> result:array<vec4f,24>;
@compute @workgroup_size(12) fn observe(@builtin(global_invocation_id) id:vec3u){
  let high=id.x>=6u;
  let h=select(lowCloudRadius,highCloudRadius,high);
  let cosine=f32(id.x%6u)/5.;
  let t=shellOffset(cosine,h);
  let p=advect(vec3f(1.,0.,0.),high);
  result[id.x]=vec4f(t,p.xy,g.eq90.w);
  let width=select(lowThickness,highThickness,high);
  let c=(cosine+t)/(1.+h);
  let ends=chord(c,1.+h,width,1.);
  let clipped=chord(c,1.+h,width,0.);
  result[id.x+12u]=vec4f(t+ends,clipped.y,(ends.y-ends.x)/width);
}`
try{
  await directStart(p)
  await p.goto(url.href)
  await ready()
  if(process.env.OFFLINE){
    await p.waitForFunction(()=>document.documentElement.dataset.offline==='ready')
    await ctx.setOffline(true)
    await p.reload();await ready()
    assert.equal(await p.evaluate(()=>navigator.onLine),false)
  }
  for(const [code,iso] of [['jp','JPN'],['nz','NZL']]){
    await click('flags')
    await click('flag:'+code)
    await p.waitForFunction(c=>r.flag===c,code)
    assert.equal(await letters(),iso)
  }
  await p.reload()
  await ready()
  assert.equal(await letters(),'NZL')
  await click('chapters')
  await click('chapter:park')
  await click('start')
  await p.waitForFunction(()=>window.flight?.s.phase==='park')
  const data=await p.evaluate(async()=>{
    const results=[]
    const raf=()=>new Promise(resolve=>requestAnimationFrame(resolve))
    for(const phase of ['park','orbit']){
      if(phase!==flight.s.phase){
        flight.s=flight.constructor.start(phase,'easy',flight.s.flag).s
        flight.onPhase(flight.s)
      }
      flight.rate=1
      flight.proceed()
      let n=0,elapsed=0,step=0,linear=0,last,slow=Infinity,fast=0
      const points=120
      while(n<points&&step++<points*4){
        await raf()
        const frame=r.frame,g=frame.params,s=flight.s
        if((phase==='park'?1:2)!==frame.mode)continue
        const xyz=phase==='park'?[g[101],g[105],g[109]]:
          [Math.cos(g[63])*Math.cos(g[62]),Math.cos(g[63])*Math.sin(g[62]),Math.sin(g[63])]
        if(Math.abs(g[107]-s.time)>.0313||frame.weatherTime!==s.time)throw Error('Weather clock drift')
        if(s.flag!=='nz'||r.flag!=='nz')throw Error('Lost the selected flag')
        if(last&&s.time>last.t){
          const dt=s.time-last.t
          const angular=2*Math.asin(Math.hypot(...xyz.map((v,i)=>v-last.xyz[i]))/2)
          const v=angular*(phase==='park'?6371000:1737400)/dt
          slow=Math.min(slow,v)
          fast=Math.max(fast,v)
          linear+=v*dt
          elapsed+=dt
          n++
        }
        last={xyz,t:s.time}
      }
      results.push({phase,n,elapsed,mps:linear/elapsed,slow,fast})
    }
    return results
  })
  for(const a of data){
    assert.equal(a.n,120)
    assert(a.phase==='park'?a.mps>7120&&a.mps<7220:a.mps>1530&&a.mps<1590,JSON.stringify(a))
    assert(a.slow>a.mps*.9&&a.fast<a.mps*1.1,JSON.stringify(a))
    console.log(a)
  }
  const out=await p.evaluate(async code=>{
    const d=r.device
    const pipeline=await d.createComputePipelineAsync({layout:'auto',compute:{
      module:d.createShaderModule({code}),entryPoint:'observe'}})
    const size=24*16
    const read=d.createBuffer({size,usage:GPUBufferUsage.MAP_READ|GPUBufferUsage.COPY_DST})
    const buf=d.createBuffer({size,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_SRC})
    const group=d.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:[
      {binding:0,resource:{buffer:r.globals}},{binding:7,resource:{buffer:buf}}]})
    const encoder=d.createCommandEncoder()
    const pass=encoder.beginComputePass()
    pass.setPipeline(pipeline)
    pass.setBindGroup(0,group)
    pass.dispatchWorkgroups(1)
    pass.end()
    encoder.copyBufferToBuffer(buf,0,read,0,size)
    d.queue.submit([encoder.finish()])
    await read.mapAsync(GPUMapMode.READ)
    const values=Array.from(new Float32Array(read.getMappedRange()))
    read.unmap();read.destroy();buf.destroy()
    return values
  },shader)
  const R=6371000
  for(let i=0;i<12;i++){
    const [t,x,y,time]=out.slice(i*4,i*4+4)
    const h=i<6?2400:10500
    const cosine=(i%6)/5
    // Independently recover height with the law of cosines and drift
    // with the signed arc, using the exact uniforms sent to the GPU.
    const actual=R*(Math.sqrt(1+t*t+2*t*cosine)-1)
    assert(Math.abs(actual-h)<.01,'Cloud height '+actual)
    const [lo,hi,clipped,scale]=out.slice(48+i*4,52+i*4)
    const half=i<6?700:1050
    for(const [z,expected] of [[lo,h-half],[hi,h+half]]){
      const radius=R*(Math.sqrt(1+z*z+2*z*cosine)-1)
      assert(Math.abs(radius-expected)<.05,'Layer boundary '+radius+' vs '+expected)
    }
    assert(lo<t&&hi>t&&clipped===0&&scale>=.99999)
    const distance=height=>Math.sqrt((R*cosine)**2+height*(2*R+height))-R*cosine
    const path=distance(h+half)-distance(h-half)
    assert(Math.abs(path-scale*2*half)<.06,'Finite cloud path '+path+' vs '+scale*2*half)
    const wind=-Math.atan2(y,x)*(R+h)/time
    assert(Math.abs(wind-(i<6?-5:22))<.0001,'Zonal drift '+wind)
  }
  assert.equal(await letters(),'NZL')
  assert.deepEqual(issues,[])
  console.log('Both finite WebGPU cloud layers, orbital tracks and country decals passed')
}finally{
  await browser.close()
}
