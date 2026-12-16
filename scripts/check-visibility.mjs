// Compare optimized and unrestricted renders of the exact same WebGPU
// frame. Add readback permission to the test's canvas only.
import {chromium} from 'playwright'
import {directStart} from './flight-start.mjs'
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
const url=process.argv[2]||'http://127.0.0.1:4197/'
const dir=process.env.CHECK_DIR||'artifacts/checks/visibility'
const touch=!!process.env.TOUCH,plasma=!!process.env.PLASMA
mkdirSync(dir,{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true})
const viewport=touch?{width:390,height:844}:{width:1280,height:832}
const page=await browser.newPage({viewport,deviceScaleFactor:2,hasTouch:touch,isMobile:touch})
const issues=[]
page.on('pageerror',e=>issues.push(String(e)))
page.on('console',e=>{if(e.type()==='warning'||e.type()==='error')issues.push(e.text().slice(0,340))})
await page.addInitScript(plasma=>{
  const proto=GPUCanvasContext.prototype,configure=proto.configure
  proto.configure=function(spec){
    return configure.call(this,{...spec,usage:GPUTextureUsage.COPY_SRC|GPUTextureUsage.RENDER_ATTACHMENT})
  }
  if(!plasma)return
  // A separate high-sample shader is compiled only in this test page.
  // Compare both normal renders against the same 128-interval integral.
  const d=GPUDevice.prototype,compile=d.createShaderModule,create=d.createRenderPipelineAsync
  let reference
  d.createShaderModule=function(input){
    const code=input.code.replace(/select\(20,32,g\.screen\.z>\.7\)\+extra/,'128')
    if(code!==input.code)reference=compile.call(this,{...input,code,label:'Dense plasma reference'})
    return compile.call(this,input)
  }
  d.createRenderPipelineAsync=function(input){
    if(input.label==='Exhaust volumes'&&reference){
      const fragment={...input.fragment,module:reference}
      window.densePlasma=create.call(this,{...input,fragment,label:'Dense plasma reference'})
    }
    return create.call(this,input)
  }
},plasma)
try{
  await directStart(page)
  await page.goto(new URL('?diagnostics',url).href)
  await page.waitForFunction(()=>window.r?.ready&&document.documentElement.dataset.offline==='ready',null,{timeout:45000})
  await page.context().setOffline(true)
  await page.click('[data-do=start]')
  await page.waitForFunction(()=>!!window.flight)
  await page.evaluate(()=>{
    const resize=r.resize.bind(r)
    r.resize=(w,h)=>{r.quality=1;resize(w,h,1)}
  })
  const rows=[]
  const wake=[
    ['entry',8],['entry',25],['entry',51],['entry',59,0,.82],['entry',72,0,1.54],
    ['entry',82,0,2.34],['entry',85,1],['entry',87,0,-1.11],['entry',92,0,-2.5],
    ['entry',110],['entry',162,0,.38],['entry',264],['entry',344],['entry',392]
  ]
  for(const [phase,t,mode=0,yaw=0] of plasma?wake:[
    ['arm',0],['arm',7,1],['arm',13,2,.12],['arm',17],
    ['sic',4],['sic',27.7],['sic',60],['sic',67],['sic',73],['sic',80],['sic',94],['sic',104,1,-1.6],
    ['sic',113],['sic',120],['sic',132],['park',3],['transpose',1],['final',8],['eva',3],['entry',67],
    ['entry',395],['entry',447,1,.29],['entry',486],['entry',520,2],['mains',245]
  ]){
    const result=await page.evaluate(async({phase,t,mode,yaw,dump,plasma})=>{
      const m=flight
      if(window.testStart?.phase!==phase)window.testStart=structuredClone(m.constructor.start(phase,'easy').s)
      m.s=structuredClone(window.testStart)
      m.onPhase(m.s)
      world.reset()
      if(phase==='arm')m.s.walk=true
      for(let i=0;i<Math.round(t*60);i++)m.step(1/60)
      m.s.running=false
      world.mode=mode;world.yaw=yaw
      for(let i=0;i<6;i++)await new Promise(done=>requestAnimationFrame(done))
      const d=r.device,canvas=r.canvas,width=canvas.width,height=canvas.height
      const stride=Math.ceil(width/64)*256
      const visible=r.visibility.visible,background=r.farField,launch=r.launch,shock=r.shockPass
      const plumes=r.plumes,dense=plasma?await window.densePlasma:null
      if(plasma&&!dense)throw Error('Missing test-only plasma pipeline')
      function take(native,unrestricted){
        r.blendStart=-10000000;r.captureLast=false
        r.probeCount=-1
        r.visibility.visible=unrestricted&&!plasma?()=>true:visible
        r.plumes=unrestricted&&plasma?dense:plumes
        r.farField=native&&!plasma?()=>undefined:background
        r.launch=native&&!plasma?r.geometry:launch
        r.shockPass=native&&plasma?()=>undefined:shock
        r.render()
        const enc=d.createCommandEncoder(),dst=d.createBuffer({size:stride*height,usage:GPUBufferUsage.MAP_READ|GPUBufferUsage.COPY_DST})
        enc.copyTextureToBuffer({texture:r.context.getCurrentTexture()},{buffer:dst,bytesPerRow:stride},[width,height])
        d.queue.submit([enc.finish()])
        return dst
      }
      // Hold every camera, uniform, clock and piece of geometry fixed.
      const a=take(true,true),b=take(true,false),c=take(false,false)
      r.shockPass=shock
      const alt=r.frame.altitude
      const dataUrl=dump?canvas.toDataURL('image/jpeg',.96):null
      await Promise.all([a,b,c].map(t=>t.mapAsync(GPUMapMode.READ)))
      function compare(p,q){
        let abs=0,square=0,peak=0,changes=0,over8=0
        for(let i=0;i<height;i++)for(let j=0;j<width;j++){
          let top=0
          for(let k=0;k<3;k++){
            const offset=stride*i+4*j+k
            const delta=Math.abs(p[offset]-q[offset])
            abs+=delta;square+=delta*delta;top=Math.max(top,delta)
          }
          if(top>0)changes++
          if(top>8)over8++
          peak=Math.max(peak,top)
        }
        const n=width*height
        return {peak,changes,over8:+(over8/n).toFixed(5),mae:+(abs/n/3).toFixed(4),rms:+Math.sqrt(square/n/3).toFixed(4)}
      }
      const [p,q,u]=[a,b,c].map(t=>new Uint8Array(t.getMappedRange()))
      const clip=compare(p,q),optimized=compare(plasma?p:q,u)
      for(const t of [a,b,c]){t.unmap();t.destroy()}
      return {width,height,alt,clip,optimized,dataUrl}
    },{phase,t,mode,yaw,plasma,dump:!!process.env.SHOTS})
    if(result.dataUrl)writeFileSync(dir+'/'+phase+'-'+t+'.jpg',Buffer.from(result.dataUrl.split(',')[1],'base64'))
    delete result.dataUrl
    rows.push({phase,t,mode,yaw,...result})
    if(plasma)console.log(phase,t,'MAE',result.clip.mae,result.optimized.mae,'RMS',result.clip.rms,result.optimized.rms,'over8',result.clip.over8,result.optimized.over8)
    else console.log(phase,t,result.clip.changes,JSON.stringify(result.optimized))
    assert.deepEqual(issues,[])
  }
  writeFileSync(dir+'/'+(touch?'touch':'desktop')+'.json',JSON.stringify(rows,null,2)+'\n')
  for(const row of rows){
    if(plasma){
      assert(row.optimized.rms<=row.clip.rms+.025,JSON.stringify(row))
      continue
    }
    assert.equal(row.clip.changes,0,JSON.stringify(row))
    assert(row.optimized.mae<=1&&row.optimized.over8<.01,JSON.stringify(row))
  }
}finally{
  if(issues.length)console.error(issues.slice(0,2))
  await browser.close()
}
